import { SlashCommandBuilder, type ChatInputCommandInteraction, type Guild } from 'discord.js';
import { addPoints } from '../../services/fun';
import { managerGuild, textChannelOf, type Actor } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { onUserDelete, shortId } from '../../utils/jsonStore';
import { ensureNoRace } from '../lock';
import { F, actorOf, addOptions, answer, avatarOf, btn, card, defaults, eachGuild, featureStore, fieldViews, kstText, loadPeople, nameOf, needStaff, paused, readFields, readOptions, row, stamp, type Command, type Feature, type Item, type Section } from '../kit';
import { store as invites, tally } from './invites';

// 초대 이벤트: 기간을 정해 초대를 많이 한 사람에게 상품을 줘요. 사람 세는 일은 초대 추적이 하고, 나간 사람·새 계정·다시 들어온 사람은 빼요.

const HOUR = 3_600_000, TOP = 10;
interface Rank { id: string; n: number }
interface Ev { id: string; title: string; prize: string; winners: number; least: number; points: number; channelId: string; start: number; end: number; by: string; msgId: string; done?: boolean; off?: boolean; won: Rank[]; drawn?: number }
const NEW = {
    title: F.text('초대 이벤트', 60, '이벤트 이름', { min: 1, slash: '이름' }), prize: F.text('', 200, '상품', { slash: '상품', ph: '예: 1등 기프티콘' }),
    days: F.int(7, 1, 60, '며칠 동안 할까요', { unit: '일', slash: '기간' }), winners: F.int(3, 1, 10, '몇 등까지 줄까요', { unit: '등', slash: '등수' }), least: F.int(1, 1, 100, '적어도 몇 명을 초대해야 하나요', { unit: '명', slash: '최소초대' }),
    points: F.int(0, 0, 100_000, '받을 포인트', { unit: '포인트', slash: '포인트', hint: '등수에 든 사람 모두에게 줘요. 0이면 주지 않아요' }), channelId: F.channel('올릴 채널', { must: true, slash: '채널' }),
};
export const store = featureStore('inviteevent', {}, () => ({ list: [] as Ev[] }));
const live = (guildId: string) => store.get(guildId).list.find(e => !e.done);
/** 이 기간에 초대한 순위. 나간 사람과 새 계정은 이미 빠져 있어요. */
export function ranks(guildId: string, e: Pick<Ev, 'start' | 'end'>, now = Date.now()): Rank[] { return [...tally(guildId, e.start, Math.min(e.end, now))].filter(([, t]) => t.n).map(([id, t]) => ({ id, n: t.n })).sort((a, b) => b.n - a.n); }
/** 등수에 든 사람. 마지막 등수에 동점이 있으면 모두 함께 줘요. */
export function winnersOf(list: Rank[], e: Pick<Ev, 'winners' | 'least'>): Rank[] { const ok = list.filter(r => r.n >= e.least), cut = ok[e.winners - 1]?.n ?? 0; return ok.filter(r => r.n >= cut).slice(0, 30); }
const gift = (e: Ev) => [e.prize, e.points ? `${e.points.toLocaleString('ko-KR')} 포인트` : ''].filter(Boolean).join(' + ');
const board = (l: Rank[]) => l.slice(0, TOP).map(r => `**${l.findIndex(x => x.n === r.n) + 1}등** <@${r.id}> · ${r.n}명`).join('\n');
function view(guildId: string, e: Ev) {
    const l = e.done ? e.won : ranks(guildId, e), head = e.off ? '취소된 이벤트예요.' : e.done ? '끝난 이벤트예요. 고마워요.' : `친구를 초대하고 순위에 올라 보세요. **${e.winners}등**까지 상품을 드려요.`;
    const c = card(e.done ? 'warn' : 'pink', `📨 ${e.title}`, head, [['끝나는 때', stamp(e.end, 'f'), true], ...(gift(e) ? [['상품', gift(e), true] as [string, string, boolean]] : []), ['적어도', `${e.least}명 초대`, true], [e.done ? '결과' : '지금 순위', board(l) || '아직 초대한 사람이 없어요.']]);
    return { embeds: [c.setFooter({ text: '나간 사람, 새 계정, 다시 들어온 사람은 세지 않아요' })], components: e.done ? [] : withDashboard([row(btn('inviteevent:me', '내 초대 보기', 'green'))], 'newcomers', guildId), allowedMentions: { parse: [] } } as any;
}
const edit = (guildId: string, id: string, p: Partial<Ev>) => store.update(guildId, d => { d.list = d.list.map(e => e.id === id ? { ...e, ...p } : e); return d.list.find(e => e.id === id)!; });
async function redraw(guild: Guild, e: Ev) { const ch = textChannelOf(guild, e.channelId); if (ch && e.msgId) await ch.messages.edit(e.msgId, view(guild.id, e)).catch(() => {}); }
export async function start(guild: Guild, input: any, a: Actor, now = Date.now()) {
    const v = readFields(NEW, input, guild, a, true), ch = textChannelOf(guild, v.channelId)!; if (!invites.settings(guild.id).enabled) throw new Error('초대 추적이 꺼져 있어요. 초대 추적 메뉴에서 먼저 켜 주세요.');
    return ensureNoRace(`inviteevent:${guild.id}`, async () => {
        if (live(guild.id)) throw new Error('이미 하고 있는 초대 이벤트가 있어요. 끝난 뒤에 새로 열어 주세요.'); const { days, ...rest } = v, e: Ev = { ...rest, id: shortId(), start: now, end: now + days * 24 * HOUR, by: a.id, msgId: '', won: [] };
        const m = await ch.send(view(guild.id, e)).catch(() => { throw new Error('그 채널에 글을 올리지 못했어요. 봇 권한을 확인해 주세요.'); }); store.update(guild.id, d => { d.list = [{ ...e, msgId: m.id }, ...d.list].slice(0, 20); }); return ch.id;
    });
}
export async function finish(guild: Guild, x: Ev, now = Date.now()) {
    const won = winnersOf(ranks(guild.id, x, now), x), e = edit(guild.id, x.id, { done: true, end: Math.min(x.end, now), won }); // 먼저 끝났다고 적어서 포인트를 두 번 주지 않아요
    if (e.points) for (const w of won) addPoints(guild.id, w.id, e.points, `초대 이벤트: ${e.title}`);
    await redraw(guild, e); const ids = won.map(w => w.id);
    await textChannelOf(guild, e.channelId)?.send({ content: ids.map(x => `<@${x}>`).join(' ') || undefined, embeds: [card('ok', `🏆 ${e.title} 결과`, won.length ? `${board(won)}\n\n${gift(e) ? `상품은 **${gift(e)}**이에요. ` : ''}축하해요!` : '이번에는 순위에 오른 사람이 없어요.')], components: withDashboard([], 'newcomers', guild.id), allowedMentions: { users: ids } }).catch(() => {}); return won.length;
}
async function tick(guild: Guild, now: number) {
    const e = live(guild.id); if (!e) return; if (now >= e.end) { await finish(guild, e, now); return; }
    if (now - (e.drawn ?? 0) >= 600_000) { edit(guild.id, e.id, { drawn: now }); await redraw(guild, e); }
}
const need = (guildId: string) => { const e = live(guildId); if (!e) throw new Error('지금 하고 있는 초대 이벤트가 없어요.'); return e; };
function mine(guildId: string, userId: string) {
    const e = need(guildId), l = ranks(guildId, e), me = l.find(r => r.id === userId), t = tally(guildId, e.start, e.end).get(userId), out = [t?.left && `나간 사람 ${t.left}명`, t?.young && `새 계정 ${t.young}명`, t?.again && `다시 들어온 사람 ${t.again}명`].filter(Boolean).join(' · ');
    return card('info', '📨 내 이벤트 초대', `${me ? `지금까지 **${me.n}명**을 초대해서 **${l.findIndex(r => r.n === me.n) + 1}등**이에요.` : '아직 초대한 사람이 없어요.'}${out ? `\n${out}은 세지 않았어요.` : ''}\n\n서버 이름을 누르고 초대하기에서 내 초대 링크를 만들어 보내 주세요.`);
}
const data = new SlashCommandBuilder().setName('초대이벤트').setDescription('기간을 정해 초대를 많이 한 사람에게 상품을 줘요').setDMPermission(false)
    .addSubcommand(s => s.setName('순위').setDescription('지금 순위와 내 초대를 봐요')).addSubcommand(s => addOptions(s.setName('시작').setDescription('초대 이벤트를 열어요 (관리진)'), NEW))
    .addSubcommand(s => s.setName('끝내기').setDescription('지금 끝내고 결과를 발표해요 (관리진)'));
const command: Command = {
    data,
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        const guild = managerGuild(i.guild!), sub = i.options.getSubcommand(), a = actorOf(i as any); if (sub === '순위') { const e = need(guild.id); return { embeds: [view(guild.id, e).embeds[0], mine(guild.id, i.user.id)] }; }
        needStaff(a, 'welcome'); if (sub === '끝내기') { const n = await finish(guild, need(guild.id)); return n ? `이벤트를 끝내고 ${n}명을 발표했어요.` : '이벤트를 끝냈어요. 순위에 오른 사람은 없었어요.'; }
        return `<#${await start(guild, { ...defaults(NEW), channelId: i.channelId, ...readOptions(i, NEW) }, a)}>에 초대 이벤트를 올렸어요. 순위는 10분마다 바뀌어요.`;
    }),
};
export const inviteevent: Feature = {
    id: 'inviteevent', store, commands: [command], isOn: g => live(g) ? true : null,
    interact: (i, [what]) => answer(i, () => { if (what !== 'me') throw new Error('알 수 없는 버튼이에요.'); return mine(i.guildId, i.user.id); }),
    tick: (client, now) => paused('inviteevent') ? undefined : eachGuild(store, 'manager', client, g => tick(g, now)),
    actions: {
        start: async c => { await start(managerGuild(c.guild), c.b, actorOf(c)); return { toast: '초대 이벤트를 올렸어요.' }; }, finish: async c => { await finish(managerGuild(c.guild), need(c.guild.id)); return { toast: '이벤트를 끝내고 결과를 올렸어요.' }; },
        cancel: async c => { const g = managerGuild(c.guild), e = edit(g.id, need(g.id).id, { done: true, off: true, end: Date.now() }); await redraw(g, e); return { toast: '이벤트를 취소했어요.' }; },
    },
    sections: async c => {
        const guild = managerGuild(c.guild), e = live(guild.id), past = store.get(guild.id).list.filter(x => x.done), l = e ? ranks(guild.id, e) : [], on = invites.settings(guild.id).enabled; await loadPeople(guild, [...l.slice(0, 20).map(r => r.id), ...past.slice(0, 10).flatMap(x => x.won.map(w => w.id))]);
        return [
            { kind: 'intro', on: !!e, text: '기간을 정해 초대를 많이 한 멤버에게 상품을 줘요. 끝나면 저절로 순위를 발표하고 포인트도 줘요.', commands: ['/초대이벤트 시작', '/초대이벤트 순위'], warn: on ? [] : ['초대 추적이 꺼져 있어요. 초대 추적 메뉴에서 먼저 켜 주세요.'] },
            ...(e ? [{ kind: 'stats' as const, items: [{ label: '끝나는 때', value: kstText(e.end) }, { label: '초대한 멤버', value: `${l.length}명` }, { label: '들어온 멤버', value: `${l.reduce((n, r) => n + r.n, 0)}명` }] },
                { kind: 'note' as const, title: e.title, text: `${gift(e) || '상품은 적지 않았어요.'}\n${e.winners}등까지, 적어도 ${e.least}명을 초대해야 해요.`, buttons: [{ label: '지금 끝내고 발표하기', action: 'inviteevent.finish', confirm: '지금 순위로 결과를 발표할까요? 되돌릴 수 없어요.' }, { label: '취소하기', action: 'inviteevent.cancel', tone: 'danger' as const, confirm: '상품 없이 이벤트를 취소할까요?' }] },
                { kind: 'bars' as const, title: '지금 순위', note: '나간 사람, 새 계정, 다시 들어온 사람은 빼고 세요.', empty: '아직 초대한 사람이 없어요.', items: l.slice(0, 20).map(r => ({ label: nameOf(guild, r.id), value: r.n, text: `${r.n}명` })) }]
                : [{ kind: 'form' as const, title: '이벤트 열기', note: '지금부터 들어온 멤버만 세요. 마지막 등수에 동점이 있으면 모두 함께 줘요.', action: 'inviteevent.start', button: '올리기', fresh: true, fields: fieldViews(NEW, defaults(NEW), guild) }]),
            { kind: 'list', title: '지난 이벤트', empty: '아직 없어요.', items: past.slice(0, 10).map((x): Item => ({ title: x.title, sub: `${kstText(x.start)} ~ ${kstText(x.end)}`, text: x.off ? '취소했어요' : x.won.map((w, n) => `${n + 1}. ${nameOf(guild, w.id)} ${w.n}명`).join('\n') || '순위에 오른 사람이 없어요', avatar: x.won[0] ? avatarOf(guild, x.won[0].id) : null })) },
        ] as Section[];
    },
};
onUserDelete('초대 이벤트 결과', (guildId, userId) => { if (!store.get(guildId).list.some(e => e.by === userId || e.won.some(w => w.id === userId))) return false; store.update(guildId, d => { d.list = d.list.map(e => ({ ...e, by: e.by === userId ? '' : e.by, won: e.won.filter(w => w.id !== userId) })); }); return true; });
