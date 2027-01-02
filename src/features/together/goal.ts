import { ChannelType, SlashCommandBuilder, type ChatInputCommandInteraction, type Guild, type Message } from 'discord.js';
import { guildFor } from '../../bots';
import { addPoints, funUser, returnPoints } from '../../services/fun';
import { intIn, isStaff, needPermIn, textChannelOf, type Actor } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { dropKey, onUserDelete, shortId } from '../../utils/jsonStore';
import { PermissionFlagsBits as P } from 'discord.js';
import { F, actorOf, answer, avatarOf, btn, card, defaults, eachGuild, featureStore, fieldViews, kstText, loadPeople, missingPerms, modal, nameOf, needStaff, paused, readFields, row, stamp, type Command, type Feature, type Section, pbtn, PanelBody } from '../kit';

// 서버 공동 목표: 다 같이 게이지를 채우면 함께한 사람 모두가 포인트를 받아요. 기간 안에 못 채우면 기부한 포인트는 돌려줘요.

export type Kind = 'chat' | 'voice' | 'donate';
const KINDS: Record<Kind, string> = { chat: '채팅 수', voice: '음성방 시간(분)', donate: '포인트 기부' };
const UNIT: Record<Kind, string> = { chat: '번', voice: '분', donate: '포인트' };
const HOW: Record<Kind, string> = { chat: '채팅을 하면 게이지가 차요. 빠르게 이어 쓴 글은 3초에 한 번만 세요.', voice: '두 명 이상 모인 음성방에 있으면 1분마다 게이지가 차요.', donate: '아래 기부하기를 눌러 포인트를 모아요. 실패하면 모두 돌려드려요.' };
const DAY = 86_400_000, CHAT_GAP = 3000, EDIT_GAP = 30_000;
interface Goal { id: string; title: string; kind: Kind; target: number; reward: number; min: number; days: number; repeat: boolean; channelId: string; msgId: string; by: string; from: number; until: number; now: number; who: Record<string, number> }
interface Past { title: string; kind: Kind; target: number; got: number; people: number; done: boolean; at: number }
interface Data { goal: Goal | null; past: Past[] }
const NEW = {
    title: F.text('', 60, '목표 이름', { min: 1, ph: '예: 이번 주말에 다 같이 채우기' }),
    kind: F.select<Kind>('chat', KINDS, '무엇을 모을까요'),
    target: F.int(1000, 1, 100_000_000, '목표 숫자', { hint: '채팅은 번, 음성은 모두 더한 분, 기부는 포인트예요' }),
    days: F.int(7, 1, 60, '기간', { unit: '일' }),
    reward: F.int(100, 1, 100_000, '한 사람에게 줄 포인트', { unit: '포인트' }),
    min: F.int(1, 1, 1_000_000, '받으려면 이만큼은 함께해야 해요', { hint: '채팅 10번처럼 가장 적은 참여량이에요' }),
    channelId: F.channel('게이지를 올릴 채널', { must: true }),
    repeat: F.toggle(false, '채우면 같은 목표를 이어서 새로 시작'),
};
export const store = featureStore('goal', {}, (): Data => ({ goal: null, past: [] }));
const n = (x: number) => x.toLocaleString('ko-KR');
const lastChat = new Map<string, number>(), lastVoice = new Map<string, number>(), lastEdit = new Map<string, { at: number; now: number }>();
export const bar = (now: number, target: number) => { const k = Math.min(10, Math.floor(now / target * 10)); return '🟪'.repeat(k) + '⬜'.repeat(10 - k); };
const pct = (g: Goal) => Math.min(100, Math.floor(g.now / g.target * 100));
const top = (g: Goal, k: number) => Object.entries(g.who).sort((a, b) => b[1] - a[1]).slice(0, k);

function view(guildId: string, g: Goal, end?: 'done' | 'fail' | 'stop') {
    const head = end === 'done' ? '다 채웠어요. 모두 고마워요!' : end === 'fail' ? '기간이 끝났어요.' : end === 'stop' ? '관리진이 목표를 멈췄어요.' : HOW[g.kind];
    const e = card(end === 'done' ? 'ok' : end ? 'warn' : 'info', `🎯 ${g.title}`, `${head}\n\n${bar(g.now, g.target)} **${pct(g)}%**\n${n(g.now)} / ${n(g.target)}${UNIT[g.kind]}`, [
        ['선물', `${n(g.reward)} 포인트씩`, true], ['끝나는 때', stamp(g.until), true], ['함께한 사람', `${Object.keys(g.who).length}명`, true], ...(Object.keys(g.who).length ? [['많이 채운 사람', top(g, 5).map(([id, v], i) => `**${i + 1}.** <@${id}> · ${n(v)}${UNIT[g.kind]}`).join('\n')] as [string, string]] : []),
    ]);
    return { embeds: [e], components: end ? [] : withDashboard([row(btn('goal:mine', '내가 채운 양', 'blue'), ...(g.kind === 'donate' ? [btn('goal:give', '기부하기', 'green')] : []))], 'together', guildId), allowedMentions: { parse: [] } };
}
const memberGuild = (g: Guild) => guildFor('member', g.id, g.client) ?? g;
async function redraw(guild: Guild, g: Goal, end?: 'done' | 'fail' | 'stop') { await textChannelOf(guild, g.channelId)?.messages.edit(g.msgId, view(guild.id, g, end) as any).catch(() => {}); }

async function open(guild: Guild, base: Omit<Goal, 'id' | 'msgId' | 'from' | 'until' | 'now' | 'who'>, now = Date.now()) {
    const ch = textChannelOf(guild, base.channelId); if (!ch) throw new Error('게이지를 올릴 채널을 골라주세요.');
    const g: Goal = { ...base, id: shortId(), msgId: '', from: now, until: now + base.days * DAY, now: 0, who: {} };
    store.update(guild.id, d => { if (d.goal) throw new Error('이미 진행 중인 목표가 있어요. 끝나거나 멈춘 다음에 새로 만들어 주세요.'); d.goal = g; });
    try { const m = await ch.send(view(guild.id, g) as any); store.update(guild.id, d => { if (d.goal?.id === g.id) d.goal.msgId = m.id; }); }
    catch (e) { store.update(guild.id, d => { if (d.goal?.id === g.id) d.goal = null; }); throw e; }
}
async function create(guild: Guild, input: any, a: Actor) {
    const v = readFields(NEW, input, guild, a, true), ch = textChannelOf(guild, v.channelId)!; needPermIn(a, ch, P.SendMessages, '메시지 보내기', ['fun']);
    if (v.min > v.target) throw new Error('받으려면 필요한 양은 목표 숫자보다 클 수 없어요.'); await open(guild, { ...v, by: a.id });
}
/** 목표를 끝내요. 먼저 기록에서 빼서 두 번 끝나지 않게 해요. */
async function finish(guild: Guild, end: 'done' | 'fail' | 'stop', now = Date.now()) {
    const g = store.update(guild.id, d => { const x = d.goal; if (!x) return null; d.goal = null; d.past = [{ title: x.title, kind: x.kind, target: x.target, got: x.now, people: Object.keys(x.who).length, done: end === 'done', at: now }, ...d.past].slice(0, 30); return x; });
    if (!g) return; lastEdit.delete(guild.id);
    const paid = end === 'done' ? Object.entries(g.who).filter(([, v]) => v >= g.min).map(x => x[0]) : [];
    for (const id of paid) addPoints(guild.id, id, g.reward, `공동 목표: ${g.title}`);
    if (end !== 'done' && g.kind === 'donate') for (const [id, v] of Object.entries(g.who)) returnPoints(guild.id, id, v, `공동 목표 기부 돌려받기: ${g.title}`);
    await redraw(guild, g, end);
    const back = g.kind === 'donate' && g.now ? ' 기부한 포인트는 모두 돌려드렸어요.' : '';
    if (end !== 'stop') await textChannelOf(guild, g.channelId)?.send({ embeds: [end === 'done' ? card('ok', '🎉 공동 목표를 이뤘어요', `**${g.title}** 게이지를 다 채웠어요.\n함께한 **${paid.length}명**에게 **${n(g.reward)} 포인트**씩 드렸어요.`, paid.length ? [['많이 채운 사람', top(g, 3).map(([id, v]) => `<@${id}> · ${n(v)}${UNIT[g.kind]}`).join('\n')]] : []) : card('warn', '⌛ 공동 목표가 끝났어요', `**${g.title}** 게이지를 **${pct(g)}%**까지 채웠어요. 다음에 또 도전해 봐요.${back}`)], components: withDashboard([], 'together', guild.id), allowedMentions: { parse: [] } } as any).catch(() => {});
    if (end === 'done' && g.repeat) await open(guild, { title: g.title, kind: g.kind, target: g.target, reward: g.reward, min: g.min, days: g.days, repeat: true, channelId: g.channelId, by: g.by }, now).catch(e => console.error('[공동 목표] 이어서 시작하지 못함:', (e as Error)?.message));
}
function fill(guildId: string, userId: string, amount: number) { store.touch(guildId, d => { const g = d.goal; if (!g) return; g.now += amount; g.who[userId] = (g.who[userId] ?? 0) + amount; }); }
function heard(m: Message) {
    if (!m.guild || m.author.bot || store.get(m.guild.id).goal?.kind !== 'chat') return;
    const key = `${m.guild.id}:${m.author.id}`, now = m.createdTimestamp; if (now - (lastChat.get(key) ?? 0) < CHAT_GAP) return;
    lastChat.set(key, now); if (lastChat.size > 3000) for (const [k, t] of lastChat) if (now - t > 60_000) lastChat.delete(k); fill(m.guild.id, m.author.id, 1);
}
function countVoice(guild: Guild, now: number) {
    if (now - (lastVoice.get(guild.id) ?? 0) < 60_000) return; lastVoice.set(guild.id, now);
    for (const ch of guild.channels.cache.values()) {
        if ((ch.type !== ChannelType.GuildVoice && ch.type !== ChannelType.GuildStageVoice) || ch.id === guild.afkChannelId) continue;
        const people = [...ch.members.values()].filter(m => !m.user.bot); if (people.length > 1) for (const m of people) fill(guild.id, m.id, 1);
    }
}
async function tick(guild: Guild, now: number) {
    let g = store.get(guild.id).goal; if (!g) return;
    if (g.kind === 'voice' && now < g.until) { countVoice(guild, now); g = store.get(guild.id).goal!; }
    if (g.now >= g.target) return finish(guild, 'done', now); if (now >= g.until) return finish(guild, 'fail', now);
    const last = lastEdit.get(guild.id); if (last && (last.now === g.now || now - last.at < EDIT_GAP)) return;
    lastEdit.set(guild.id, { at: now, now: g.now }); if (last) await redraw(guild, g);
}
const live = (guildId: string) => { const g = store.get(guildId).goal; if (!g) throw new Error('지금은 진행 중인 공동 목표가 없어요.'); return g; };
/** 남은 만큼만 받아요. 게이지가 다 차면 바로 끝내요. */
async function give(guild: Guild, userId: string, raw: unknown) {
    const g = live(guild.id); if (g.kind !== 'donate') throw new Error('포인트를 기부하는 목표가 아니에요.'); const ask = intIn(raw, 1, 100_000_000, '기부할 포인트'), amount = Math.min(ask, g.target - g.now), have = funUser(guild.id, userId).points;
    if (amount < 1) throw new Error('이미 다 채웠어요. 곧 선물을 드릴게요.'); if (have < amount) throw new Error(`포인트가 모자라요. 지금 ${n(have)} 포인트가 있어요.`);
    addPoints(guild.id, userId, -amount, `공동 목표 기부: ${g.title}`); store.update(guild.id, d => { const x = d.goal!; x.now += amount; x.who[userId] = (x.who[userId] ?? 0) + amount; });
    if (store.get(guild.id).goal!.now >= g.target) await finish(guild, 'done'); return amount;
}
function mine(guildId: string, userId: string) { const g = live(guildId), v = g.who[userId] ?? 0; return `**${g.title}**에 **${n(v)}${UNIT[g.kind]}** 채웠어요. ${v >= g.min ? '게이지가 다 차면 선물을 받아요.' : `${n(g.min - v)}${UNIT[g.kind]} 더 채우면 선물을 받을 수 있어요.`}`; }
const data = new SlashCommandBuilder().setName('공동목표').setDescription('다 같이 게이지를 채우면 모두 포인트를 받아요').setDMPermission(false)
    .addSubcommand(s => s.setName('보기').setDescription('지금 게이지와 내가 채운 양을 봐요'))
    .addSubcommand(s => s.setName('기부').setDescription('포인트를 기부해서 게이지를 채워요').addIntegerOption(o => o.setName('포인트').setDescription('기부할 포인트').setRequired(true).setMinValue(1)))
    .addSubcommand(s => s.setName('시작').setDescription('새 목표를 시작해요 (관리진)').addStringOption(o => o.setName('이름').setDescription('목표 이름').setRequired(true).setMaxLength(60))
        .addStringOption(o => o.setName('종류').setDescription('무엇을 모을까요').setRequired(true).addChoices(...Object.entries(KINDS).map(([value, name]) => ({ name, value })))).addIntegerOption(o => o.setName('목표').setDescription('채울 숫자').setRequired(true).setMinValue(1))
        .addIntegerOption(o => o.setName('선물').setDescription('한 사람에게 줄 포인트 (처음 100)').setMinValue(1).setMaxValue(100_000)).addIntegerOption(o => o.setName('기간').setDescription('며칠 동안 할까요 (처음 7일)').setMinValue(1).setMaxValue(60))
        .addIntegerOption(o => o.setName('최소참여').setDescription('선물을 받으려면 채워야 하는 양').setMinValue(1)).addChannelOption(o => o.setName('채널').setDescription('비우면 이 채널').addChannelTypes(0, 5)).addBooleanOption(o => o.setName('반복').setDescription('채우면 이어서 새로 시작해요')))
    .addSubcommand(s => s.setName('멈추기').setDescription('진행 중인 목표를 멈춰요 (관리진)'));
const command: Command = {
    data,
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        const sub = i.options.getSubcommand(), guild = memberGuild(i.guild!), o = i.options;
        if (sub === '보기') { const g = live(guild.id), v = view(guild.id, g); return { ...v, content: mine(guild.id, i.user.id) }; }
        if (sub === '기부') return `**${n(await give(guild, i.user.id, o.getInteger('포인트', true)))} 포인트**를 기부했어요. 고마워요.`;
        const a = actorOf(i as any); needStaff(a, 'fun'); if (sub === '멈추기') { live(guild.id); await finish(guild, 'stop'); return '목표를 멈췄어요. 기부한 포인트가 있으면 모두 돌려드렸어요.'; }
        await create(guild, { title: o.getString('이름', true), kind: o.getString('종류', true), target: o.getInteger('목표', true), reward: o.getInteger('선물') ?? undefined, days: o.getInteger('기간') ?? undefined, min: o.getInteger('최소참여') ?? undefined, channelId: o.getChannel('채널')?.id ?? i.channelId, repeat: o.getBoolean('반복') ?? undefined }, a);
        return '공동 목표를 시작했어요.';
    }),
};
/** 채널에 올리는 참여 패널 */
const JOIN: PanelBody = {
    every: 3,
    view: g => { const x = store.get(g.id).goal; return x ? { embeds: view(g.id, x).embeds, components: withDashboard([row(pbtn('goal', 'mine', '내가 채운 양', '🙋', 'blue'), ...(x.kind === 'donate' ? [pbtn('goal', 'give', '기부하기', '🎁', 'green')] : []))], 'together', g.id) } : { embeds: [card('info', '🎯 공동 목표', '지금은 진행 중인 목표가 없어요. 새 목표가 시작되면 여기에 게이지가 나타나요.')], components: withDashboard([row(pbtn('goal', 'mine', '내가 채운 양', '🙋', 'gray').setDisabled(true))], 'together', g.id) }; },
    press: { mine: i => goal.interact!(i, ['mine']), give: i => goal.interact!(i, ['give']) },
};
export const goal: Feature = {
    id: 'goal', store, panel: JOIN, commands: [command], isOn: id => !!store.get(id).goal,
    on: { messageCreate: (m: Message) => { heard(m); } },
    interact: async (i, [what]) => {
        if (what === 'give' && i.isButton()) { const g = store.get(i.guildId).goal; if (g?.kind === 'donate') return i.showModal(modal('goal:give', '공동 목표에 기부하기', [{ id: 'n', label: `기부할 포인트 (지금 ${n(funUser(i.guildId, i.user.id).points)})`, max: 9, ph: '예: 100' }])); }
        return answer(i, async () => what === 'give' ? `**${n(await give(memberGuild(i.guild), i.user.id, i.fields?.getTextInputValue('n') ?? ''))} 포인트**를 기부했어요. 고마워요.` : mine(i.guildId, i.user.id));
    },
    tick: (client, now) => paused('goal') ? undefined : eachGuild(store, 'member', client, g => tick(g, now)),
    flush: () => store.flush(),
    userActions: { give: async c => ({ toast: `${n(await give(memberGuild(c.guild), c.userId, Number(c.b.amount)))} 포인트를 기부했어요.` }) },
    actions: { start: async c => { await create(memberGuild(c.guild), c.b, actorOf(c)); }, stop: async c => { live(c.guild.id); await finish(memberGuild(c.guild), 'stop'); } },
    sections: async c => {
        const d = store.get(c.guild.id), g = d.goal, staff = isStaff(c.member, 'fun'), list = g ? top(g, 15) : []; await loadPeople(c.guild, list.map(x => x[0]));
        return [
            { kind: 'intro', on: !!g, text: '다 같이 게이지를 채우면 함께한 사람 모두가 포인트를 받아요.', commands: ['/공동목표 보기', '/공동목표 시작'], warn: staff ? missingPerms(c.guild, 'SendMessages', 'EmbedLinks') : [] },
            ...(g ? [
                { kind: 'stats', title: g.title, items: [{ label: '게이지', value: `${pct(g)}%`, hint: `${n(g.now)} / ${n(g.target)}${UNIT[g.kind]}` }, { label: '내가 채운 양', value: `${n(g.who[c.userId] ?? 0)}${UNIT[g.kind]}`, hint: `${n(g.min)}${UNIT[g.kind]}부터 선물을 받아요` }, { label: '선물', value: `${n(g.reward)} 포인트`, hint: `${kstText(g.until)}까지` }] },
                { kind: 'note', text: HOW[g.kind], buttons: staff ? [{ label: '목표 멈추기', tone: 'danger', action: 'goal.stop', confirm: '목표를 멈출까요? 기부한 포인트는 모두 돌려줘요.', ok: '멈췄어요' }] : [] },
                ...(g.kind === 'donate' ? [{ kind: 'form', title: '기부하기', action: 'goal.give', button: '기부하기', fresh: true, fields: fieldViews({ amount: F.int(100, 1, 100_000_000, '기부할 포인트', { hint: `지금 ${n(funUser(c.guild.id, c.userId).points)} 포인트가 있어요` }) }, {}, c.guild) }] : []),
                { kind: 'bars', title: '많이 채운 사람', empty: '아직 없어요.', items: list.map(([id, value]) => ({ label: nameOf(c.guild, id), value, text: `${n(value)}${UNIT[g.kind]}`, mine: id === c.userId })) },
            ] : [staff ? { kind: 'form', title: '새 목표 시작하기', fields: fieldViews(NEW, defaults(NEW), c.guild), action: 'goal.start', button: '시작하기', ok: '목표를 시작했어요', fresh: true } : { kind: 'note', text: '지금은 진행 중인 목표가 없어요. 관리진이 시작하면 여기에 게이지가 보여요.' }]),
            { kind: 'list', title: '지난 목표', empty: '아직 없어요.', items: d.past.slice(0, 15).map(x => ({ title: x.title, sub: `${kstText(x.at)} · ${x.people}명`, text: `${n(x.got)} / ${n(x.target)}${UNIT[x.kind]}`, badge: x.done ? '이뤘어요' : '아쉬워요', tone: x.done ? 'ok' : 'off' })) },
        ] as Section[];
    },
};
// 게이지 숫자는 이름 없이 남겨요. 기부한 포인트는 포인트 기록과 함께 지워져요.
onUserDelete('공동 목표 참여', (guildId, userId) => { if (!store.get(guildId).goal?.who[userId]) return false; store.update(guildId, d => { dropKey(d.goal!.who, userId); }); return true; });
