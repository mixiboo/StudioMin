import { ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits as P, SlashCommandBuilder, type ChatInputCommandInteraction, type Guild } from 'discord.js';
import { intIn, managerGuild, needPerm, textIn, type Actor } from '../../services/opsShared';
import { noticeSanction } from '../../services/sanctionNotice';
import { withDashboard } from '../../utils/dashboardLink';
import { parseDuration } from '../../utils/duration';
import { F, actorOf, answer, avatarOf, card, defaults, eachGuild, featureStore, fieldViews, formSection, friendly, kstText, loadPeople, minutesLabel, missingPerms, nameOf, stamp, type Command, type Feature, type Item, type Section } from '../kit';
import { actorName, findTarget, logSanction } from './shared';

// 26. 기간 차단: 정한 날이 지나면 저절로 풀리는 차단이에요. 봇이 꺼져 있던 동안 끝난 것은 켜지자마자 풀어요.

export interface TempBan { userId: string; name: string; reason: string; by: string; at: number; until: number; /** 풀지 못한 횟수와 다음에 다시 해 볼 때 */ tries?: number; next?: number; error?: string }
interface Past { userId: string; name: string; reason: string; at: number; endedAt: number; how: 'time' | 'by' | 'other'; by?: string }
export const store = featureStore('tempban', {
    dm: F.toggle(true, '차단하기 전에 본인에게 알리기', { hint: '이유와 풀리는 때를 DM으로 보내요' }),
    invite: F.toggle(false, '풀린 뒤 들어올 초대 주소도 보내기', { hint: '한 번만 쓸 수 있는 주소예요. DM에 함께 보내요' }),
}, () => ({ bans: {} as Record<string, TempBan>, past: [] as Past[] }));
const UNITS = { h: 3_600_000, d: 86_400_000 } as const, MAX = 365 * 86_400_000;
const LENGTH = { amount: F.int(7, 1, 365, '기간'), unit: F.select<keyof typeof UNITS>('d', { d: '일', h: '시간' }, '단위') };
const NEW = { userId: F.member('대상', { must: true, byId: true, hint: '서버에 없는 사람은 ID를 넣어 주세요' }), ...LENGTH, reason: F.text('', 200, '사유', { ph: '본인에게도 보여요' }), deleteDays: F.int(0, 0, 7, '지울 메시지', { unit: '일', hint: '최근 며칠 동안 쓴 메시지를 함께 지울까요? 0이면 두어요' }) };
/** 처리하는 중인 차단. 우리가 풀어서 생긴 '차단 해제' 소식을 다른 사람이 푼 것으로 잘못 보지 않게 해요. */
const working = new Set<string>();
const lengthOf = (b: any) => { const n = intIn(b.amount, 1, 365, '기간'), u = b.unit === 'h' ? 'h' : 'd'; return n * UNITS[u]; };
const label = (ms: number) => minutesLabel(Math.round(ms / 60_000));

export async function addTempBan(g: Guild, userId: unknown, ms: number, why: string, actor: Actor, deleteDays = 0): Promise<{ name: string; until: number; dm: boolean; already: boolean }> {
    const guild = managerGuild(g); needPerm(actor, P.BanMembers, '멤버 차단');
    if (!Number.isFinite(ms) || ms < 60_000 || ms > MAX) throw new Error('기간은 1분부터 365일까지, 7일이나 12시간처럼 적어 주세요.');
    const { user, member } = await findTarget(guild, userId, actor), reason = why.trim() || '사유 없음', until = Date.now() + ms, name = member?.displayName ?? user.username;
    if (member && !member.bannable) throw new Error('봇이 이 멤버를 차단할 수 없어요. 봇 권한과 역할 순서를 확인해 주세요.');
    const already = !member && !!await guild.bans.fetch(user.id).catch(() => null), s = store.settings(guild.id), notice = already ? null : await noticeSanction(guild, { kind: 'tempban', userId: user.id, reason, by: actor.id, until }, false);
    let dm = false;
    if (s.dm && !already) {
        const invite = s.invite ? await makeInvite(guild) : null;
        const link = notice ? [new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('이의 제기하기').setURL(notice.url))] : [];
        dm = await user.send({ embeds: [card('alarm', `${guild.name} 서버에서 차단되었어요`, `사유: ${reason}\n풀리는 때: ${stamp(until, 'F')} (${stamp(until)})${invite ? `\n\n풀린 뒤에는 이 주소로 다시 들어올 수 있어요: ${invite}` : ''}`)], components: link }).then(() => true, () => false);
    }
    const old = store.get(guild.id).bans[user.id], put = (v: TempBan | undefined) => store.update(guild.id, d => { d.bans = { ...d.bans }; if (v) d.bans[user.id] = v; else delete d.bans[user.id]; });
    put({ userId: user.id, name, reason, by: actor.id, at: Date.now(), until }); // 차단한 뒤에 꺼져도 풀 수 있게 먼저 적어요
    if (!already) try { await guild.members.ban(user.id, { reason: `${label(ms)} 차단: ${reason} (처리: ${actorName(actor)})`.slice(0, 500), deleteMessageSeconds: deleteDays * 86_400 }); } catch (e) { put(old); notice?.drop(); throw e; }
    logSanction(guild, '⏳ 기간 차단', 'tempban', { id: user.id, name }, actor.id, `${label(ms)} · ${reason}`);
    return { name, until, dm, already };
}
async function makeInvite(guild: Guild): Promise<string | null> {
    const ch: any = guild.rulesChannel ?? guild.systemChannel ?? guild.channels.cache.find(c => c.isTextBased() && !c.isThread() && !!c.permissionsFor(guild.roles.everyone)?.has(P.ViewChannel));
    return ch?.createInvite?.({ maxUses: 1, maxAge: 0, unique: true, reason: '기간 차단이 풀린 뒤 들어올 주소' }).then((x: any) => x.url, () => null) ?? null;
}
/** 차단을 풀고 기록해요. 이미 풀려 있으면 끝난 것으로 봐요. */
export async function endTempBan(guild: Guild, userId: string, how: Past['how'], by?: string): Promise<TempBan> {
    const b = store.get(guild.id).bans[userId], key = `${guild.id}:${userId}`; if (!b) throw new Error('기간 차단 중이 아니에요.');
    working.add(key);
    try { await guild.members.unban(userId, how === 'time' ? '정한 기간이 끝남' : `기간 차단 풀기 (처리: ${by ?? '봇'})`).catch(e => { if (e?.code !== 10026) throw e; }); finish(guild.id, b, how, by); return b; } finally { working.delete(key); }
}
function finish(guildId: string, b: TempBan, how: Past['how'], by?: string) {
    store.update(guildId, d => { d.bans = { ...d.bans }; delete d.bans[b.userId]; d.past = [{ userId: b.userId, name: b.name, reason: b.reason, at: b.at, endedAt: Date.now(), how, by }, ...d.past].slice(0, 50); });
}
async function release(guild: Guild, id: string, actor: Actor) {
    needPerm(actor, P.BanMembers, '멤버 차단'); const b = await endTempBan(guild, id, 'by', actor.id);
    logSanction(guild, '🔓 기간 차단 풀기', 'unban', { id, name: b.name }, actor.id, `원래는 ${kstText(b.until)}에 풀릴 차단이었어요.`); return b;
}
async function tick(guild: Guild, now: number) {
    for (const b of Object.values(store.get(guild.id).bans)) {
        if (b.until > now || (b.next ?? 0) > now) continue;
        try { await endTempBan(guild, b.userId, 'time'); logSanction(guild, '🔓 기간 차단이 끝났어요', 'unban', { id: b.userId, name: b.name }, guild.client.user!.id, `사유: ${b.reason}`); } catch (e) {
            const tries = (b.tries ?? 0) + 1; // 5분, 10분, 20분… 길게는 6시간마다 다시 해 봐요
            store.update(guild.id, d => { d.bans = { ...d.bans, [b.userId]: { ...b, tries, next: now + Math.min(360, 5 * 2 ** Math.min(tries - 1, 10)) * 60_000, error: friendly(e, '차단을 풀지 못했어요.') } }; });
        }
    }
}

const data = new SlashCommandBuilder().setName('기간차단').setDescription('정한 날이 지나면 저절로 풀리는 차단이에요').setDMPermission(false).setDefaultMemberPermissions(P.BanMembers)
    .addSubcommand(s => s.setName('걸기').setDescription('기간을 정해서 차단해요')
        .addUserOption(o => o.setName('유저').setDescription('차단할 사람(서버에 없으면 ID)').setRequired(true))
        .addStringOption(o => o.setName('기간').setDescription('예: 7일, 12시간, 2주').setRequired(true).setMaxLength(20))
        .addStringOption(o => o.setName('사유').setDescription('본인에게도 보여요').setMaxLength(200))
        .addIntegerOption(o => o.setName('삭제일수').setDescription('최근 며칠 동안 쓴 메시지를 함께 지워요').setMinValue(0).setMaxValue(7)))
    .addSubcommand(s => s.setName('목록').setDescription('기간 차단 중인 사람을 봐요'))
    .addSubcommand(s => s.setName('풀기').setDescription('기간이 남았어도 지금 풀어요').addUserOption(o => o.setName('유저').setDescription('풀어 줄 사람(ID도 돼요)').setRequired(true)));
const command: Command = {
    data,
    execute: (i: ChatInputCommandInteraction) => {
        const sub = i.options.getSubcommand(), guild = i.guild!;
        return answer(i, async () => {
            if (sub === '목록') {
                const list = Object.values(store.get(guild.id).bans).sort((a, b) => a.until - b.until);
                return { embeds: [card('info', '⏳ 기간 차단 중인 사람', list.slice(0, 30).map(b => `• **${b.name}** (<@${b.userId}>) · ${stamp(b.until)}에 풀려요 · ${b.reason.slice(0, 60)}${b.error ? `\n  ⚠️ ${b.error}` : ''}`).join('\n') || '지금은 없어요.')], components: withDashboard([], 'sanctions', guild.id) };
            }
            const user = i.options.getUser('유저', true), a = actorOf(i as any);
            if (sub === '풀기') return `🔓 ${(await release(managerGuild(guild), user.id, a)).name} 님의 차단을 풀었어요.`;
            const ms = parseDuration(i.options.getString('기간', true)), reason = i.options.getString('사유') ?? '', r = await addTempBan(guild, user.id, ms, reason, a, i.options.getInteger('삭제일수') ?? 0);
            return `⏳ **${r.name}** 님${r.already ? '은 이미 차단 중이라서 기간만 정했어요.' : `을 ${label(ms)} 동안 차단했어요.`} ${stamp(r.until)}에 저절로 풀려요.\n사유: ${reason || '사유 없음'}${r.already || !store.settings(guild.id).dm ? '' : r.dm ? '\n본인에게 DM으로 알렸어요.' : '\nDM이 막혀 있어서 본인에게 알리지 못했어요.'}`;
        }, { public: sub !== '목록' });
    },
};

export const tempban: Feature = {
    id: 'tempban', store, commands: [command],
    on: { guildBanRemove: (x: { guild: Guild; user: { id: string } }) => { const b = store.get(x.guild.id).bans[x.user.id]; if (b && !working.has(`${x.guild.id}:${x.user.id}`)) finish(x.guild.id, b, 'other'); } },
    tick: (client, now) => eachGuild(store, 'manager', client, g => tick(g, now)),
    actions: {
        add: async c => { const r = await addTempBan(c.guild, c.b.userId, lengthOf(c.b), c.b.reason ? textIn(c.b.reason, 200, '사유', 0) : '', actorOf(c), c.b.deleteDays ? intIn(c.b.deleteDays, 0, 7, '지울 메시지') : 0); return { notes: [r.already ? '이미 차단 중인 사람이라서 기간만 정했어요.' : store.settings(c.guild.id).dm ? r.dm ? '본인에게 DM으로 알렸어요.' : 'DM이 막혀 있어서 본인에게 알리지 못했어요.' : ''].filter(Boolean) }; },
        change: c => {
            needPerm(actorOf(c), P.BanMembers, '멤버 차단'); const id = String(c.b.userId ?? ''), b = store.get(c.guild.id).bans[id], ms = lengthOf(c.b); if (!b) throw new Error('기간 차단 중이 아니에요.');
            store.update(c.guild.id, d => { d.bans = { ...d.bans, [id]: { ...b, until: Date.now() + ms, tries: 0, next: 0, error: undefined } }; });
            logSanction(managerGuild(c.guild), '⏳ 차단 기간 바꾸기', 'tempban', { id, name: b.name }, c.userId, `지금부터 ${label(ms)}`);
        },
        release: async c => { await release(managerGuild(c.guild), String(c.b.userId ?? ''), actorOf(c)); },
    },
    sections: async c => {
        const s = store.settings(c.guild.id), d = store.get(c.guild.id), list = Object.values(d.bans).sort((a, b) => a.until - b.until); await loadPeople(c.guild, [...list, ...d.past.slice(0, 20)].map(x => x.by));
        const how = { time: '기간이 끝나서 풀림', by: '직접 풂', other: '다른 곳에서 풀림' };
        return [
            { kind: 'intro', text: '정한 날이 지나면 저절로 풀리는 차단이에요. 서버에 없는 사람도 ID로 차단할 수 있고, 이미 차단한 사람에게 기간만 정할 수도 있어요.', commands: ['/기간차단'], warn: missingPerms(c.guild, 'BanMembers') },
            { kind: 'form', title: '기간을 정해서 차단하기', fields: fieldViews(NEW, defaults(NEW), c.guild), action: 'tempban.add', button: '차단하기', ok: '차단했어요', fresh: true },
            {
                kind: 'list', title: '기간 차단 중인 사람', empty: '지금은 없어요.', items: list.map((b): Item => ({
                    title: b.name, sub: `${kstText(b.until)}에 풀려요 · 처리: ${nameOf(c.guild, b.by)}`, text: b.error ? `${b.reason}\n${b.error}` : b.reason, avatar: avatarOf(c.guild, b.userId), badge: b.error ? '풀지 못함' : `${label(Math.max(60_000, b.until - Date.now()))} 남음`, tone: b.error ? 'warn' : undefined,
                    buttons: [{ label: '기간 바꾸기', action: 'tempban.change', data: { userId: b.userId }, ask: fieldViews(LENGTH, defaults(LENGTH), c.guild), askTitle: `${b.name} 님의 차단 기간`, ok: '지금부터 다시 세요' }, { label: '지금 풀기', action: 'tempban.release', data: { userId: b.userId }, confirm: `${b.name} 님의 차단을 지금 풀까요?`, ok: '차단을 풀었어요' }],
                })),
            },
            formSection('설정', store.fields, s, c.guild, { action: 'tempban.save' }),
            { kind: 'list', title: '지난 기록', empty: '아직 없어요.', items: d.past.slice(0, 20).map(x => ({ title: x.name, sub: `${kstText(x.at)} ~ ${kstText(x.endedAt)}`, text: x.reason, badge: how[x.how], tone: 'off' as const })) },
        ] as Section[];
    },
};
