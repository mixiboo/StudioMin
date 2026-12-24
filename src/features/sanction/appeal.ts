import { randomBytes } from 'node:crypto';
import { ButtonBuilder, ButtonStyle, PermissionFlagsBits as P, SlashCommandBuilder, escapeMarkdown, type ChatInputCommandInteraction, type Client, type Guild } from 'discord.js';
import { guildFor } from '../../bots';
import { clearWarnings, warningsOf } from '../../services/moderation';
import { managerGuild, needPerm, textChannelOf, textIn, type Actor } from '../../services/opsShared';
import { onSanction, type Notice, type SanctionKind } from '../../services/sanctionNotice';
import { publicUrl, withDashboard } from '../../utils/dashboardLink';
import { F, actorOf, addOptions, answer, avatarOf, btn, card, defaults, eachGuild, featureStore, fieldViews, formSection, kstText, linkRow, loadPeople, modal, nameOf, needStaff, paused, row, settingsReply, stamp, type Command, type Feature, type Item, type Section } from '../kit';
import { KIND_NAME, NEED, actorName, logSanction } from './shared';
import { store as sanctionStore, stepKind, undo } from './sanction';
import { endTempBan, makeInvite, store as tempStore } from './tempban';

// 28. 이의 제기: 제재할 때 본인에게 주소를 DM으로 보내요. 그 주소(public/appeal.html)에서 사정을 적으면 관리진 채널에 카드가 올라오고,
// 받아들이면 그 제재만 풀어요. 주소는 제재마다 다르고 추측할 수 없어요. 처리한 사람이 누구인지는 본인에게 알려 주지 않아요.

type State = 'open' | 'sent' | 'accepted' | 'rejected' | 'void';
interface Case {
    id: string; token: string; userId: string; name: string; kind: SanctionKind; reason: string; by: string; at: number; /** 이때까지 낼 수 있어요 */ due: number; until?: number; warnAt?: number; /** 주소를 DM으로 보냈나요 */ dm?: boolean;
    state: State; text?: string; sentAt?: number; reply?: string; doneBy?: string; doneAt?: number; invite?: string; card?: { channelId: string; messageId: string };
}
const DAY = 86_400_000, KEEP = 90 * DAY, MAX = 500, MIN_TEXT = 10, MAX_TEXT = 1000;
export const store = featureStore('appeal', {
    enabled: F.toggle(false, '이의 제기 사용', { slash: '사용', hint: '제재할 때 본인에게 주소를 DM으로 보내요' }),
    channelId: F.channel('이의 제기를 받을 채널', { slash: '채널', hint: '비우면 관리진만 보는 채널을 만들어요', auto: { name: '📨이의제기', topic: '제재받은 사람이 보낸 이의 제기가 올라와요.', when: s => s.enabled } }),
    days: F.int(14, 1, 90, '받는 기간', { slash: '기간', unit: '일', hint: '제재한 날부터 세요' }),
    warns: F.toggle(true, '경고에도 받기', { slash: '경고' }),
    invite: F.toggle(true, '추방·차단을 풀어 줄 때 초대 주소 주기', { hint: '결과 페이지에 한 번만 쓸 수 있는 주소가 나와요' }),
    guide: F.area('', 500, '페이지에 보여 줄 안내', { ph: '예: 하루 안에 답해 드려요. 사진이 있으면 주소를 적어 주세요.' }),
}, () => ({ list: [] as Case[] }), { check: n => { if (n.enabled && !publicUrl('/appeal')) throw new Error('봇의 웹 주소가 없어서 켤 수 없어요. 서버의 PUBLIC_DASHBOARD_URL을 확인해 주세요.'); } });

const change = (guildId: string, id: string, p: Partial<Case>) => store.update(guildId, d => { d.list = d.list.map(c => c.id === id ? { ...c, ...p } : c); });
const linkOf = (c: Case) => { const u = publicUrl('/appeal'); u?.searchParams.set('t', c.token); return u?.toString() ?? null; };
const what = (c: Case) => `${KIND_NAME[c.kind]}${c.until && c.until > c.at ? ` (${stamp(c.until, 'f')}까지)` : ''}`;

onSanction(async (g, info, dm): Promise<Notice | null> => {
    const guild = managerGuild(g), s = store.settings(guild.id);
    if (!s.enabled || (info.kind === 'warn' && !s.warns) || paused('appeal')) return null;
    const user = await guild.client.users.fetch(info.userId).catch(() => null); if (!user || user.bot) return null;
    const now = Date.now(), c: Case = { id: randomBytes(6).toString('hex'), token: randomBytes(24).toString('base64url'), userId: user.id, name: guild.members.cache.get(user.id)?.displayName ?? user.username, kind: info.kind, reason: info.reason.trim().slice(0, 300) || '사유 없음', by: info.by, at: now, due: now + s.days * DAY, until: info.until, warnAt: info.warnAt, state: 'open' };
    const url = linkOf(c); if (!url) return null;
    store.update(guild.id, d => { d.list = [c, ...d.list].slice(0, MAX); });
    const n: Notice = { url, sent: false, drop: () => change(guild.id, c.id, { state: 'void' }) };
    if (dm) {
        const text = `제재: **${KIND_NAME[c.kind]}**${c.until ? ` · ${stamp(c.until)}에 풀려요` : ''}\n사유: ${c.reason}\n\n잘못된 제재라고 생각하면 아래 버튼을 눌러 사정을 적어 주세요. ${stamp(c.due, 'D')}까지 받아요.`;
        n.sent = await user.send({ embeds: [card('warn', `${guild.name} 서버에서 알려요`, text)], components: linkRow('이의 제기하기', url) }).then(() => true, () => false);
        change(guild.id, c.id, { dm: n.sent });
    }
    return n;
});

// ── 본인이 여는 페이지(src/webPanel.ts가 불러요) ─────────
function lookup(client: Client, token: unknown): { guild: Guild; c: Case } | null {
    if (typeof token !== 'string' || !/^[\w-]{32}$/.test(token)) return null;
    for (const id of store.ids()) {
        const c = store.get(id).list.find(x => x.token === token); if (!c) continue;
        const guild = guildFor('manager', id, client); return guild ? { guild, c } : null;
    }
    return null;
}
type Shown = State | 'late' | 'off';
const shownState = (guildId: string, c: Case): Shown => c.state !== 'open' ? c.state : !store.settings(guildId).enabled ? 'off' : Date.now() > c.due ? 'late' : 'open';
/** 페이지에 보여 줄 내용. 주소가 틀리면 null이에요. 처리한 사람이나 ID는 넣지 않아요. */
export function viewAppeal(client: Client, token: unknown) {
    const f = lookup(client, token); if (!f) return null; const { guild, c } = f;
    return {
        state: shownState(guild.id, c), server: { name: guild.name, icon: guild.iconURL({ size: 128, extension: 'png' }) }, kind: KIND_NAME[c.kind], reason: c.reason, at: c.at, until: c.until, deadline: c.due,
        guide: store.settings(guild.id).guide, text: c.text, sentAt: c.sentAt, reply: c.reply, doneAt: c.doneAt, invite: c.invite, min: MIN_TEXT, max: MAX_TEXT,
    };
}
export async function sendAppeal(client: Client, token: unknown, text: unknown) {
    const f = lookup(client, token); if (!f) return null; const { guild, c } = f, state = shownState(guild.id, c);
    if (state === 'sent' || state === 'accepted' || state === 'rejected') throw new Error('이미 이의 제기를 냈어요. 한 번만 낼 수 있어요.');
    if (state === 'late') throw new Error('이의 제기를 낼 수 있는 기한이 지났어요.');
    if (state !== 'open') throw new Error('지금은 이의 제기를 받지 않아요.');
    if (paused('appeal')) throw new Error('지금은 점검 중이에요. 잠시 뒤 다시 보내 주세요.');
    change(guild.id, c.id, { state: 'sent', text: textIn(text, MAX_TEXT, '사정', MIN_TEXT), sentAt: Date.now() });
    const ch = textChannelOf(guild, store.settings(guild.id).channelId), m = await ch?.send({ ...cardOf(guild, caseOf(guild.id, c.id)), allowedMentions: { parse: [] } }).catch(e => { console.error('이의 제기 카드 전송 실패:', e?.message); return null; });
    if (m) change(guild.id, c.id, { card: { channelId: m.channelId, messageId: m.id } });
    return viewAppeal(client, token);
}

// ── 관리진이 처리하기 ────────────────────────────────────
const caseOf = (guildId: string, id: unknown): Case => { const c = store.get(guildId).list.find(x => x.id === id); if (!c) throw new Error('이의 제기를 찾을 수 없어요.'); return c; };
function cardOf(guild: Guild, c: Case) {
    const done = c.state === 'accepted' || c.state === 'rejected';
    const e = card(c.state === 'accepted' ? 'ok' : done ? 'info' : 'warn', done ? '📨 처리한 이의 제기' : '📨 이의 제기가 왔어요', escapeMarkdown(c.text ?? '', { maskedLink: true, heading: true }), [
        ['누가', `<@${c.userId}> (${c.name})`, true], ['받은 제재', `${what(c)}\n${stamp(c.at)}`, true], ['처리한 사람', c.by === guild.client.user?.id ? '자동' : `<@${c.by}>`, true], ['제재 사유', c.reason],
        ...(done ? [['결과', `${c.state === 'accepted' ? '받아들임' : '거절'} · <@${c.doneBy}>${c.reply ? `\n${c.reply}` : ''}`] as [string, string]] : []),
    ]);
    return { embeds: [e], components: withDashboard(done ? [] : [row(btn(`appeal:yes:${c.id}`, '받아들이기', 'green'), btn(`appeal:no:${c.id}`, '거절하기', 'red'))], 'sanctions', guild.id) };
}
function ready(guildId: string, id: unknown, actor: Actor): Case {
    const c = caseOf(guildId, id); if (c.state !== 'sent') throw new Error(c.state === 'open' ? '아직 본인이 이의 제기를 내지 않았어요.' : '이미 처리한 이의 제기예요.');
    needPerm(actor, ...NEED[c.kind]); return c;
}
const working = new Set<string>();
export async function decide(g: Guild, id: unknown, yes: boolean, reply: string, actor: Actor): Promise<string> {
    const guild = managerGuild(g), c = ready(guild.id, id, actor), key = `${guild.id}:${c.id}`; if (working.has(key)) throw new Error('다른 관리자가 지금 처리하고 있어요.');
    working.add(key);
    try {
        const r = yes ? await lift(guild, c, actor) : { notes: [] as string[] };
        change(guild.id, c.id, { state: yes ? 'accepted' : 'rejected', reply: reply || undefined, doneBy: actor.id, doneAt: Date.now(), invite: r.invite });
        const now = caseOf(guild.id, c.id); if (now.card) await textChannelOf(guild, now.card.channelId)?.messages.edit(now.card.messageId, cardOf(guild, now)).catch(() => {});
        const url = linkOf(now), text = `**${guild.name}** 서버에서 받은 ${KIND_NAME[c.kind]}에 낸 이의 제기예요.${reply ? `\n\n답장: ${reply}` : ''}${r.invite ? `\n\n다시 들어오는 주소: ${r.invite}` : ''}`;
        const told = await guild.client.users.fetch(c.userId).then(u => u.send({ embeds: [card(yes ? 'ok' : 'info', yes ? '이의 제기를 받아들였어요' : '이의 제기를 받아들이지 않았어요', text)], components: linkRow('결과 보기', url) })).then(() => true, () => false);
        logSanction(guild, yes ? '📨 이의 제기 받아들임' : '📨 이의 제기 거절', yes ? 'appeal-accept' : 'appeal-reject', { id: c.userId, name: c.name }, actor.id, `${KIND_NAME[c.kind]} · ${c.reason}${reply ? `\n답장: ${reply}` : ''}`);
        return [yes ? `${c.name} 님의 이의 제기를 받아들였어요.` : `${c.name} 님의 이의 제기를 거절했어요. 제재는 그대로예요.`, ...r.notes, told ? '결과를 DM으로 알렸어요.' : 'DM을 보낼 수 없어서, 본인이 받은 주소를 열면 결과가 보여요.'].join('\n');
    } finally { working.delete(key); }
}
/** 그 제재만 풀어요. 그사이 새로 받은 제재는 건드리지 않아요. */
async function lift(guild: Guild, c: Case, actor: Actor): Promise<{ invite?: string; notes: string[] }> {
    const notes: string[] = [], near = (a?: number, b?: number) => Math.abs((a ?? 0) - (b ?? 0)) < 60_000, why = `이의 제기 받아들임 (처리: ${actorName(actor)})`;
    const newer = (c.kind === 'ban' || c.kind === 'tempban') && store.get(guild.id).list.some(x => x.userId === c.userId && x.at > c.at && (x.kind === 'ban' || x.kind === 'tempban') && x.state !== 'void' && x.state !== 'accepted');
    const e = sanctionStore.get(guild.id).log.find(x => x.userId === c.userId && !x.undone && (c.warnAt ? x.warnAt === c.warnAt : stepKind(x.step) === c.kind && near(x.at, c.at)));
    if (e && !newer) await undo(guild, e.id, actor);
    else if (c.warnAt) { const n = warningsOf(guild.id, c.userId).findIndex(w => w.at === c.warnAt); if (n >= 0) clearWarnings(guild.id, c.userId, n + 1); }
    if (c.kind === 'timeout') {
        const m = await guild.members.fetch(c.userId).catch(() => null), end = m?.communicationDisabledUntilTimestamp ?? 0;
        if (m && end > Date.now()) { if (!c.until || near(end, c.until)) await m.timeout(null, why); else notes.push('지금 걸려 있는 타임아웃은 나중에 받은 다른 제재라서 그대로 두었어요.'); }
    } else if (newer) notes.push('나중에 다시 차단된 기록이 있어서 지금 차단은 그대로 두었어요.');
    else if (c.kind === 'tempban') { if (near(tempStore.get(guild.id).bans[c.userId]?.at, c.at)) await endTempBan(guild, c.userId, 'by', actor.id); }
    else if (c.kind === 'ban') await guild.members.unban(c.userId, why).catch(x => { if (x?.code !== 10026) throw x; });
    const out = ['kick', 'ban', 'tempban'].includes(c.kind) && !newer && !await guild.members.fetch(c.userId).catch(() => null);
    const invite = out && store.settings(guild.id).invite ? await makeInvite(guild, '이의 제기를 받아들여서 다시 들어올 주소') : null;
    if (out && !invite) notes.push('초대 주소는 직접 보내 주세요.'); else if (invite) notes.push('본인의 결과 페이지에 초대 주소를 넣었어요.');
    return { invite: invite ?? undefined, notes };
}

// ── 명령어와 화면 ────────────────────────────────────────
const command: Command = {
    data: new SlashCommandBuilder().setName('이의제기').setDescription('받은 제재가 잘못됐다고 생각하면 사정을 적어서 내요').setDMPermission(false)
        .addSubcommand(s => s.setName('내기').setDescription('내가 받은 제재를 보고 이의 제기를 내요(나에게만 보여요)'))
        .addSubcommand(s => addOptions(s.setName('설정').setDescription('이의 제기를 켜고 끄거나 받는 방법을 정해요(매니저)'), store.fields)),
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        if (i.options.getSubcommand() === '설정') { needStaff(actorOf(i as any), 'members', 'kickban'); return settingsReply(i, 'appeal', store); }
        const guild = managerGuild(i.guild!), mine = store.get(guild.id).list.filter(c => c.userId === i.user.id && ['open', 'sent', 'accepted', 'rejected'].includes(shownState(guild.id, c))).slice(0, 5);
        if (!mine.length) return '이의 제기를 낼 수 있는 제재가 없어요.';
        const label: Partial<Record<State, string>> = { open: '아직 내지 않았어요', sent: '관리진이 보고 있어요', accepted: '받아들여졌어요', rejected: '받아들여지지 않았어요' };
        return {
            embeds: [card('info', '📨 내가 받은 제재', mine.map((c, n) => `**${n + 1}. ${what(c)}** · ${stamp(c.at)}\n사유: ${c.reason}\n${label[c.state]}`).join('\n\n'))],
            components: [row(...mine.map((c, n) => new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(`${n + 1}번 ${c.state === 'open' ? '이의 제기하기' : '결과 보기'}`).setURL(linkOf(c)!)))],
        };
    }),
};
const REPLY = { reply: F.area('', 500, '본인에게 보여 줄 답장', { ph: '비워 두어도 돼요' }) };
const replyIn = (v: unknown) => v ? textIn(v, 500, '답장', 0) : '';

export const appeal: Feature = {
    id: 'appeal', store, commands: [command],
    interact: (i, [step, a, b]) => {
        if (step === 'done') return answer(i, () => decide(i.guild, b, a === 'yes', replyIn(i.fields.getTextInputValue('reply').trim()), actorOf(i)));
        try { ready(i.guildId, a, actorOf(i)); needStaff(actorOf(i), 'members', 'kickban'); } catch (e) { return answer(i, () => { throw e; }); }
        return i.showModal(modal(`appeal:done:${step}:${a}`, step === 'yes' ? '이의 제기 받아들이기' : '이의 제기 거절하기', [{ id: 'reply', label: '본인에게 보여 줄 답장(비워도 돼요)', para: true, max: 500, optional: true }]));
    },
    tick: (client, now) => eachGuild(store, 'manager', client, g => { const l = store.get(g.id).list; if (l.length && l[l.length - 1].at < now - KEEP) store.update(g.id, d => { d.list = d.list.filter(c => c.at >= now - KEEP); }); }),
    actions: {
        yes: async c => ({ notes: [await decide(c.guild, c.b.id, true, replyIn(c.b.reply), actorOf(c))] }),
        no: async c => ({ notes: [await decide(c.guild, c.b.id, false, replyIn(c.b.reply), actorOf(c))] }),
    },
    sections: async c => {
        const guild = managerGuild(c.guild), s = store.settings(guild.id), { list } = store.get(guild.id), ch = textChannelOf(guild, s.channelId);
        const wait = list.filter(x => x.state === 'sent'), open = list.filter(x => shownState(guild.id, x) === 'open').slice(0, 20), done = list.filter(x => x.state === 'accepted' || x.state === 'rejected').slice(0, 20);
        await loadPeople(guild, [...wait, ...open, ...done].flatMap(x => [x.by, x.userId, x.doneBy]));
        const item = (x: Case, rest: Partial<Item>): Item => ({ title: x.name, sub: `${KIND_NAME[x.kind]} · ${kstText(x.at)} · 처리: ${nameOf(guild, x.by)}`, avatar: avatarOf(guild, x.userId), ...rest });
        const ask = (x: Case, yes: boolean) => ({ label: yes ? '받아들이기' : '거절하기', action: yes ? 'appeal.yes' : 'appeal.no', data: { id: x.id }, tone: yes ? 'primary' as const : undefined, ask: fieldViews(REPLY, defaults(REPLY), guild), askTitle: `${x.name} 님의 이의 제기 ${yes ? '받아들이기' : '거절하기'}`, ok: yes ? '받아들였어요' : '거절했어요' });
        return [
            { kind: 'intro', on: s.enabled, text: '제재할 때 본인에게 이의 제기 주소를 DM으로 보내요. 본인이 웹 페이지에 사정을 적으면 여기와 관리진 채널에 올라오고, 받아들이면 그 제재만 풀어요. 누가 처리했는지는 본인에게 보이지 않아요.', commands: ['/이의제기 내기', '/이의제기 설정'], warn: s.enabled && !ch ? ['이의 제기를 받을 채널이 없어졌어요. 채널을 다시 골라주세요.'] : [] },
            { kind: 'list', title: '답을 기다리는 이의 제기', empty: '지금은 없어요.', items: wait.map(x => item(x, { text: `제재 사유: ${x.reason}\n\n${x.text}`, badge: `${kstText(x.sentAt!)}에 냄`, tone: 'warn', buttons: [ask(x, true), ask(x, false)] })) },
            formSection('설정', store.fields, s, guild, { action: 'appeal.save' }),
            { kind: 'list', title: '주소를 보낸 제재', note: 'DM이 막혀 있는 사람에게는 주소를 복사해서 직접 보내 주세요. 주소를 가진 사람은 누구나 낼 수 있으니 본인에게만 보내 주세요.', empty: '아직 없어요.', items: open.map(x => item(x, { text: x.reason, ...(x.dm === false ? { badge: 'DM 막힘', tone: 'warn' as const } : { badge: `${kstText(x.due)}까지` }), buttons: [{ label: '주소 복사', copy: linkOf(x) ?? '' }] })) },
            { kind: 'list', title: '처리한 이의 제기', empty: '아직 없어요.', items: done.map(x => item(x, { sub: `${KIND_NAME[x.kind]} · ${kstText(x.doneAt!)} · 처리: ${nameOf(guild, x.doneBy!)}`, text: `${x.text}${x.reply ? `\n\n답장: ${x.reply}` : ''}`, badge: x.state === 'accepted' ? '받아들임' : '거절', tone: x.state === 'accepted' ? 'ok' : 'off' })) },
        ] as Section[];
    },
};
