import { PermissionFlagsBits as P, SlashCommandBuilder, type ChatInputCommandInteraction, type Guild } from 'discord.js';
import { guildFor } from '../../bots';
import { addPoints, funUser, giveTitle, returnPoints } from '../../services/fun';
import { intIn, isStaff, needPermIn, textChannelOf, type Actor } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { onUserDelete, shortId } from '../../utils/jsonStore';
import { F, actorOf, answer, btn, card, defaults, eachGuild, featureStore, fieldViews, kstText, loadPeople, minutesLabel, missingPerms, modal, nameOf, needStaff, paused, readFields, row, stamp, type Command, type Feature, type Item, type Section, pbtn, PanelBody } from '../kit';

// 포인트 경매: 역할이나 칭호를 걸고 포인트로 겨뤄요. 부른 포인트는 바로 맡아 두고, 더 높게 부른 사람이 나오면 곧바로 돌려줘요.

const MIN = 60_000, LIVE_MAX = 5, TAIL = 2 * MIN;
type Kind = 'role' | 'title' | 'etc';
const KINDS: Record<Kind, string> = { role: '역할', title: '칭호', etc: '그 밖의 상품(관리진이 직접 전달)' };
interface Lot { id: string; name: string; kind: Kind; roleId: string; text: string; start: number; step: number; channelId: string; msgId: string; by: string; endAt: number; top: string; bid: number; count: number; done?: 'sold' | 'none' | 'stop' | 'fail' }
const NEW = {
    name: F.text('', 30, '상품 이름', { min: 1, ph: '예: 새해 첫 부자', hint: '칭호를 고르면 이 이름이 그대로 칭호가 돼요' }), kind: F.select<Kind>('title', KINDS, '무엇을 걸까요'), roleId: F.role('걸 역할', { give: true, hint: '역할을 고른 때만 적어요' }),
    text: F.area('', 500, '설명'), start: F.int(100, 1, 10_000_000, '시작 포인트'), step: F.int(10, 1, 1_000_000, '한 번에 올릴 가장 적은 포인트'), minutes: F.int(60, 5, 10_080, '경매 시간', { unit: '분' }), channelId: F.channel('올릴 채널', { must: true }),
};
export const store = featureStore('auction', {}, () => ({ lots: [] as Lot[] }));
const n = (x: number) => x.toLocaleString('ko-KR');
const memberGuild = (g: Guild) => guildFor('member', g.id, g.client) ?? g;
const find = (guildId: string, id: unknown) => { const x = store.get(guildId).lots.find(l => l.id === id); if (!x) throw new Error('경매를 찾지 못했어요. 지워졌거나 오래된 경매예요.'); return x; };
const edit = (guildId: string, id: string, p: Partial<Lot>) => store.update(guildId, d => { d.lots = d.lots.map(l => l.id === id ? { ...l, ...p } : l); return d.lots.find(l => l.id === id)!; });
const least = (l: Lot) => l.top ? l.bid + l.step : l.start;
const END: Record<NonNullable<Lot['done']>, string> = { sold: '낙찰됐어요.', none: '아무도 부르지 않아서 끝났어요.', stop: '관리진이 경매를 멈췄어요.', fail: '상품을 주지 못해서 포인트를 돌려줬어요.' };
function view(guildId: string, l: Lot) {
    return { embeds: [card(l.done ? 'warn' : 'pink', `🔨 ${l.name}`, [l.done ? END[l.done] : '', l.text].filter(Boolean).join('\n\n'), [['상품', l.kind === 'role' ? `<@&${l.roleId}> 역할` : l.kind === 'title' ? `'${l.name}' 칭호` : l.name, true], ['지금 가격', l.top ? `**${n(l.bid)} 포인트**\n<@${l.top}>` : `${n(l.start)} 포인트부터`, true], ['끝나는 때', stamp(l.endAt), true]])],
        components: l.done ? [] : withDashboard([row(btn(`auction:bid:${l.id}`, '가격 부르기', 'green', { emoji: '🙋' }), btn(`auction:min:${l.id}`, `${n(least(l))} 부르기`, 'blue'))], 'together', guildId), allowedMentions: { parse: [] } };
}
const redraw = (guild: Guild, l: Lot) => textChannelOf(guild, l.channelId)?.messages.edit(l.msgId, view(guild.id, l) as any).catch(() => {});
async function start(g: Guild, input: any, a: Actor, now = Date.now()) {
    const guild = memberGuild(g), { minutes, ...v } = readFields(NEW, input, guild, a, true), ch = textChannelOf(guild, v.channelId)!; needPermIn(a, ch, P.SendMessages, '메시지 보내기', ['fun']); if (v.kind === 'role' && !v.roleId) throw new Error('걸 역할을 골라주세요.');
    const l: Lot = { ...v, id: shortId(), msgId: '', by: a.id, endAt: now + minutes * MIN, top: '', bid: 0, count: 0 };
    store.update(guild.id, d => { const live = d.lots.filter(x => !x.done); if (live.length >= LIVE_MAX) throw new Error(`경매는 한 번에 ${LIVE_MAX}개까지 열 수 있어요.`); d.lots = [...d.lots.filter(x => x.done).slice(-30), ...live, l]; });
    try { const m = await ch.send(view(guild.id, l) as any); edit(guild.id, l.id, { msgId: m.id }); } catch (e) { store.update(guild.id, d => { d.lots = d.lots.filter(x => x.id !== l.id); }); throw e; }
}
/** 가격을 불러요. 먼저 내 포인트를 맡고, 밀린 사람에게는 바로 돌려줘요. 사이에 기다리는 일이 없어서 두 사람이 동시에 눌러도 꼬이지 않아요. */
export function bid(guildId: string, id: unknown, userId: string, raw: unknown, now = Date.now()) {
    const l = find(guildId, id); if (l.done || now >= l.endAt) throw new Error('이미 끝난 경매예요.'); const v = intIn(raw, 1, 100_000_000, '부를 포인트');
    if (l.top === userId) throw new Error('지금 내가 가장 높게 불렀어요. 다른 사람이 부르면 다시 부를 수 있어요.'); if (v < least(l)) throw new Error(`${n(least(l))} 포인트부터 부를 수 있어요.`); const have = funUser(guildId, userId).points; if (have < v) throw new Error(`포인트가 모자라요. 지금 ${n(have)} 포인트가 있어요.`);
    addPoints(guildId, userId, -v, `경매: ${l.name}`); if (l.top) returnPoints(guildId, l.top, l.bid, `경매에서 돌려받기: ${l.name}`);
    return { lot: edit(guildId, l.id, { top: userId, bid: v, count: l.count + 1, endAt: Math.max(l.endAt, now + TAIL) }), beaten: l.top };
}
async function close(guild: Guild, id: string) {
    let l = find(guild.id, id); if (l.done) return; l = edit(guild.id, id, { done: l.top ? 'sold' : 'none' }); let why = '';
    if (l.top) {
        if (l.kind === 'title') { if (!giveTitle(guild.id, l.top, l.name)) why = '이미 그 칭호를 가지고 있어요.'; }
        if (l.kind === 'role') { const m = await guild.members.fetch(l.top).catch(() => null); why = !m ? '서버를 나갔어요.' : await m.roles.add(l.roleId, `경매 낙찰: ${l.name}`).then(() => '', () => '봇이 그 역할을 줄 수 없어요.'); }
        if (why) { returnPoints(guild.id, l.top, l.bid, `경매 취소: ${l.name}`); l = edit(guild.id, id, { done: 'fail' }); }
    }
    await redraw(guild, l); const tail = l.kind === 'title' ? '`/상점 칭호`에서 달 수 있어요.' : l.kind === 'etc' ? '관리진이 곧 상품을 전해 드릴게요.' : '역할을 바로 드렸어요.';
    await textChannelOf(guild, l.channelId)?.send({ content: l.done === 'sold' ? `<@${l.top}>${l.kind === 'etc' ? ` <@${l.by}>` : ''}` : undefined, embeds: [l.done === 'sold' ? card('ok', `🔨 ${l.name} 낙찰`, `<@${l.top}> 님이 **${n(l.bid)} 포인트**에 받았어요. 축하해요!\n${tail}`) : card('warn', `🔨 ${l.name} 경매가 끝났어요`, l.done === 'fail' ? `<@${l.top}> 님에게 상품을 주지 못했어요. ${why} 포인트는 돌려드렸어요.` : '아무도 부르지 않았어요.')], components: withDashboard([], 'together', guild.id), allowedMentions: { parse: [], users: l.done === 'sold' ? [...new Set([l.top, ...(l.kind === 'etc' ? [l.by] : [])])] : [] } } as any).catch(() => {});
}
async function stop(g: Guild, id: unknown) { const guild = memberGuild(g), l = find(guild.id, id); if (l.done) throw new Error('이미 끝난 경매예요.'); if (l.top) returnPoints(guild.id, l.top, l.bid, `경매 취소: ${l.name}`); await redraw(guild, edit(guild.id, l.id, { done: 'stop' })); return l; }
/** 밀린 사람에게만 짧게 알려요(DM을 막아 두었으면 넘어가요). */
async function after(guild: Guild, r: { lot: Lot; beaten: string }) { await redraw(guild, r.lot); if (r.beaten) { const m = await guild.members.fetch(r.beaten).catch(() => null); await m?.send({ embeds: [card('warn', '🔨 더 높은 가격이 나왔어요', `**${guild.name}** 서버의 **${r.lot.name}** 경매에서 **${n(r.lot.bid)} 포인트**가 나왔어요. 맡긴 포인트는 돌려드렸어요.\nhttps://discord.com/channels/${guild.id}/${r.lot.channelId}/${r.lot.msgId}`)] }).catch(() => {}); } }
const live = (guildId: string) => store.get(guildId).lots.filter(l => !l.done).sort((a, b) => a.endAt - b.endAt);
const data = new SlashCommandBuilder().setName('경매').setDescription('역할이나 칭호를 포인트로 겨뤄서 받아요').setDMPermission(false)
    .addSubcommand(s => s.setName('목록').setDescription('지금 열린 경매를 봐요'))
    .addSubcommand(s => s.setName('열기').setDescription('경매를 열어요 (관리진)').addStringOption(o => o.setName('이름').setDescription('상품 이름. 칭호면 이 이름이 칭호가 돼요').setRequired(true).setMaxLength(30)).addRoleOption(o => o.setName('역할').setDescription('역할을 걸 때만 골라요')).addStringOption(o => o.setName('종류').setDescription('역할을 안 골랐을 때 (처음 칭호)').addChoices({ name: '칭호', value: 'title' }, { name: '그 밖의 상품', value: 'etc' }))
        .addIntegerOption(o => o.setName('시작').setDescription('시작 포인트 (처음 100)').setMinValue(1)).addIntegerOption(o => o.setName('올리기').setDescription('한 번에 올릴 가장 적은 포인트 (처음 10)').setMinValue(1)).addIntegerOption(o => o.setName('시간').setDescription('몇 분 동안 (처음 60)').setMinValue(5).setMaxValue(10_080)).addStringOption(o => o.setName('설명').setDescription('함께 보여 줄 글').setMaxLength(500)).addChannelOption(o => o.setName('채널').setDescription('비우면 이 채널').addChannelTypes(0, 5)))
    .addSubcommand(s => s.setName('멈추기').setDescription('경매를 멈추고 포인트를 돌려줘요 (관리진)').addStringOption(o => o.setName('경매').setDescription('멈출 경매').setRequired(true).setAutocomplete(true)));
const command: Command = {
    data,
    autocomplete: async i => { const q = String(i.options.getFocused()); await i.respond(live(i.guildId).filter(l => l.name.includes(q)).slice(0, 25).map(l => ({ name: l.name, value: l.id }))); },
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        const sub = i.options.getSubcommand(), g = i.guild!, o = i.options, a = actorOf(i as any);
        if (sub === '목록') return { embeds: [card('info', '🔨 열린 경매', live(g.id).map(l => `• [${l.name}](https://discord.com/channels/${g.id}/${l.channelId}/${l.msgId}) · ${l.top ? `${n(l.bid)} 포인트` : `${n(l.start)} 포인트부터`} · ${stamp(l.endAt)}`).join('\n') || '지금은 열린 경매가 없어요.')], components: withDashboard([], 'together', g.id) };
        needStaff(a, 'fun'); if (sub === '멈추기') return `**${(await stop(g, o.getString('경매', true))).name}** 경매를 멈췄어요. 맡긴 포인트는 돌려드렸어요.`; const role = o.getRole('역할');
        await start(g, { name: o.getString('이름', true), kind: role ? 'role' : o.getString('종류') ?? 'title', roleId: role?.id ?? '', text: o.getString('설명') ?? '', start: o.getInteger('시작') ?? undefined, step: o.getInteger('올리기') ?? undefined, minutes: o.getInteger('시간') ?? undefined, channelId: o.getChannel('채널')?.id ?? i.channelId }, a); return '경매를 열었어요.';
    }),
};
/** 채널에 올리는 참여 패널 */
const JOIN: PanelBody = {
    view: g => ({ embeds: [card('pink', '🔨 열린 경매', live(g.id).map(l => `**[${l.name}](https://discord.com/channels/${g.id}/${l.channelId}/${l.msgId})** · ${l.top ? `지금 ${n(l.bid)} 포인트` : `${n(l.start)} 포인트부터`} · ${stamp(l.endAt)}`).join('\n') || '지금은 열린 경매가 없어요. 경매가 열리면 여기에 나타나요.')], components: withDashboard([row(pbtn('auction', 'bid', '가격 부르기', '🙋', 'blue').setDisabled(!live(g.id).length))], 'together', g.id) }),
    press: { bid: i => answer(i, () => { const l = live(i.guildId); if (!l.length) throw new Error('지금은 열린 경매가 없어요.'); return { content: `어느 경매에 부를까요? 지금 ${n(funUser(i.guildId, i.user.id).points)} 포인트가 있어요.`, components: [row(...l.map(x => btn(`auction:bid:${x.id}`, `${x.name} (${n(least(x))}부터)`, 'blue')))] }; }) },
};
export const auction: Feature = {
    id: 'auction', store, panel: JOIN, commands: [command], isOn: id => live(id).length ? true : null,
    interact: async (i, [what, id]) => {
        const g = i.guildId; if (what === 'bid' && i.isButton()) { const l = store.get(g).lots.find(x => x.id === id); if (l && !l.done) return i.showModal(modal(`auction:bid:${id}`, '가격 부르기', [{ id: 'n', label: `부를 포인트 (${n(least(l))}부터)`, max: 9, ph: `지금 ${n(funUser(g, i.user.id).points)} 포인트가 있어요` }])); }
        return answer(i, async () => { const l = find(g, id), r = bid(g, id, i.user.id, what === 'min' ? least(l) : i.fields?.getTextInputValue('n') ?? ''); await after(memberGuild(i.guild), r); return `**${n(r.lot.bid)} 포인트**를 불렀어요. 더 높은 가격이 나오면 바로 돌려드려요.`; });
    },
    tick: (client, now) => paused('auction') ? undefined : eachGuild(store, 'member', client, async g => { for (const l of live(g.id)) if (now >= l.endAt) await close(g, l.id); }),
    userActions: { bid: async c => { const r = bid(c.guild.id, c.b.id, c.userId, c.b.amount); await after(memberGuild(c.guild), r); return { toast: `${n(r.lot.bid)} 포인트를 불렀어요.` }; } },
    actions: { start: async c => { await start(c.guild, c.b, actorOf(c)); }, stop: async c => { await stop(c.guild, c.b.id); } },
    sections: async c => {
        const g = memberGuild(c.guild), staff = isStaff(c.member, 'fun'), open = live(g.id), done = store.get(g.id).lots.filter(l => l.done).reverse().slice(0, 15), now = Date.now(); await loadPeople(g, [...open, ...done].map(l => l.top).filter(Boolean));
        const what = (l: Lot) => l.kind === 'role' ? `@${g.roles.cache.get(l.roleId)?.name ?? '없는 역할'} 역할` : l.kind === 'title' ? '칭호' : '직접 전달';
        return [
            { kind: 'intro', text: '역할이나 칭호를 포인트로 겨뤄요. 더 높은 가격이 나오면 맡긴 포인트를 바로 돌려드려요.', commands: ['/경매 목록', '/경매 열기'], warn: staff ? missingPerms(g, 'SendMessages', 'EmbedLinks', 'ManageRoles') : [] },
            ...open.map(l => ({ kind: 'form', title: `🔨 ${l.name}`, note: `${what(l)} · ${l.top ? `지금 ${n(l.bid)} 포인트 (${nameOf(g, l.top)})` : '아직 아무도 부르지 않았어요'} · ${minutesLabel(Math.max(1, Math.ceil((l.endAt - now) / MIN)))} 남았어요`, action: 'auction.bid', data: { id: l.id }, button: l.top === c.userId ? '내가 가장 높아요' : '부르기', fresh: true, fields: fieldViews({ amount: F.int(least(l), 1, 100_000_000, '부를 포인트', { hint: `지금 ${n(funUser(g.id, c.userId).points)} 포인트가 있어요` }) }, {}, g) })),
            ...(open.length ? staff ? [{ kind: 'list', title: '경매 멈추기', empty: '', items: open.map((l): Item => ({ title: l.name, sub: what(l), buttons: [{ label: '멈추기', tone: 'danger', action: 'auction.stop', data: { id: l.id }, confirm: '경매를 멈출까요? 맡긴 포인트는 돌려줘요.', ok: '멈췄어요' }] })) }] : [] : [{ kind: 'note', text: '지금은 열린 경매가 없어요.' }]),
            ...(staff ? [{ kind: 'form', title: '경매 열기', fields: fieldViews(NEW, defaults(NEW), g), action: 'auction.start', button: '열기', ok: '경매를 열었어요', fresh: true }] : []),
            { kind: 'list', title: '끝난 경매', empty: '아직 없어요.', items: done.map(l => ({ title: l.name, sub: `${kstText(l.endAt)} · ${what(l)}`, text: l.done === 'sold' ? `${nameOf(g, l.top)} · ${n(l.bid)} 포인트` : END[l.done!], badge: l.done === 'sold' ? '낙찰' : '끝남', tone: l.done === 'sold' ? 'ok' : 'off' })) },
        ] as Section[];
    },
};
// 진행 중인 경매에서 가장 높게 부른 사람이 지우면 그 경매는 처음 가격으로 돌아가요.
onUserDelete('경매 기록', (guildId, userId) => { if (!store.get(guildId).lots.some(l => l.top === userId)) return false; store.update(guildId, d => { d.lots = d.lots.map(l => l.top === userId ? { ...l, top: '', bid: 0 } : l); }); return true; });
