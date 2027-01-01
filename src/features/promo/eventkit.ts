import { PermissionFlagsBits as P, SlashCommandBuilder, type ChatInputCommandInteraction, type Guild } from 'discord.js';
import { parseWhen } from '../../services/announcements';
import { addPoints } from '../../services/fun';
import { managerGuild, needPermIn, textChannelOf, type Actor } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { onUserDelete, shortId } from '../../utils/jsonStore';
import { F, actorOf, answer, avatarOf, btn, card, defaults, eachGuild, featureStore, fieldViews, kstText, loadPeople, missingPerms, nameOf, needStaff, paused, readFields, row, stamp, type Command, type Feature, type Item, type Section } from '../kit';

// 이벤트 도우미: 공지, 시작 알림, 당첨 발표를 한 번에 예약해요. 공지에 붙은 참여하기 버튼을 누른 사람 중에서 뽑아요.

/** 0 공지 전, 1 공지함, 2 시작함, 3 끝남 */
type Step = 0 | 1 | 2 | 3;
interface Ev { id: string; title: string; text: string; prize: string; winners: number; points: number; channelId: string; roleId: string; noticeAt: number; startAt: number; endAt: number; by: string; msgId: string; in: string[]; won: string[]; step: Step; off?: boolean }
const HOUR = 3_600_000, LIVE_MAX = 20;
const NEW = {
    title: F.text('', 80, '이벤트 이름', { min: 1, ph: '예: 새해 그림 그리기' }), text: F.area('', 1500, '설명', { ph: '어떻게 참여하는지 적어 주세요' }),
    prize: F.text('', 100, '상품', { ph: '예: 기프티콘 1장' }), winners: F.int(1, 0, 20, '뽑을 사람', { unit: '명', hint: '0이면 뽑지 않고 끝났다고만 알려요' }), points: F.int(0, 0, 100_000, '당첨자에게 줄 포인트', { unit: '포인트' }),
    channelId: F.channel('올릴 채널', { must: true }), roleId: F.role('공지할 때 부를 역할'), noticeHours: F.int(0, 0, 336, '시작 몇 시간 전에 공지할까요', { unit: '시간 전', hint: '0이면 지금 바로 공지해요' }),
    startAt: F.datetime('시작'), endAt: F.datetime('끝나고 발표하는 때'),
};
export const store = featureStore('eventkit', {}, () => ({ events: [] as Ev[] }));
const find = (guildId: string, id: unknown) => { const e = store.get(guildId).events.find(x => x.id === id); if (!e) throw new Error('이벤트를 찾지 못했어요. 지워졌거나 오래된 이벤트예요.'); return e; };
const edit = (guildId: string, id: string, p: Partial<Ev>) => store.update(guildId, d => { d.events = d.events.map(e => e.id === id ? { ...e, ...p } : e); return d.events.find(e => e.id === id)!; });
const gift = (e: Ev) => [e.prize, e.points ? `${e.points.toLocaleString('ko-KR')} 포인트` : ''].filter(Boolean).join(' + ');
const tags = (ids: string[]) => ids.map(x => `<@${x}>`).join(' ');
const link = (guildId: string, e: Ev) => e.msgId ? `https://discord.com/channels/${guildId}/${e.channelId}/${e.msgId}` : '';
function view(guildId: string, e: Ev) {
    const over = e.step === 3, state = e.off ? '취소된 이벤트예요.' : over ? '끝난 이벤트예요.' : '';
    const c = card(over ? 'warn' : 'pink', `🎊 ${e.title}`, [state, e.text].filter(Boolean).join('\n\n'), [['시작', stamp(e.startAt, 'f'), true], [e.winners ? '발표' : '끝', stamp(e.endAt, 'f'), true], ...(gift(e) ? [['상품', `${gift(e)}${e.winners ? ` · ${e.winners}명` : ''}`, true] as [string, string, boolean]] : []), ['참여', `${e.in.length}명`, true], ...(e.won.length ? [['당첨', tags(e.won)] as [string, string]] : [])]);
    return { embeds: [c], components: over ? [] : withDashboard([row(btn(`eventkit:in:${e.id}`, '참여하기', 'green', { emoji: '🙋' }))], 'promo', guildId), allowedMentions: { parse: [] } };
}
async function add(g: Guild, n: Omit<Ev, 'id' | 'msgId' | 'in' | 'won' | 'step'>, a: Actor, now = Date.now()) {
    const guild = managerGuild(g), ch = textChannelOf(guild, n.channelId)!;
    if (n.startAt <= now) throw new Error('이미 지난 시각이에요. 시작 시각을 다시 골라주세요.'); if (n.endAt <= n.startAt) throw new Error('끝나는 시각은 시작보다 뒤여야 해요.'); if (n.endAt > now + 366 * 24 * HOUR) throw new Error('이벤트는 1년 안까지만 예약할 수 있어요.');
    needPermIn(a, ch, P.SendMessages, '메시지 보내기', ['events', 'announce']);
    const e: Ev = { ...n, id: shortId(), msgId: '', in: [], won: [], step: 0 };
    store.update(guild.id, d => { const done = d.events.filter(x => x.step === 3).slice(-30), live = d.events.filter(x => x.step !== 3); if (live.length >= LIVE_MAX) throw new Error(`이벤트는 ${LIVE_MAX}개까지 예약할 수 있어요.`); d.events = [...done, ...live, e]; });
    if (e.noticeAt <= now) { try { await notice(guild, e); } catch (x) { store.update(guild.id, d => { d.events = d.events.filter(y => y.id !== e.id); }); throw x; } } return find(guild.id, e.id);
}
async function create(g: Guild, input: any, a: Actor) {
    const v = readFields(NEW, input, managerGuild(g), a, true), at = (s: string) => Date.parse(s + ':00+09:00'), { noticeHours, startAt, endAt, ...rest } = v, start = at(startAt);
    return add(g, { ...rest, startAt: start, endAt: at(endAt), noticeAt: noticeHours ? start - noticeHours * HOUR : 0, by: a.id }, a);
}
async function notice(guild: Guild, e: Ev) {
    const ch = textChannelOf(guild, e.channelId); if (!ch) throw new Error('이벤트를 올릴 채널을 찾지 못했어요.'); const role = e.roleId && guild.roles.cache.has(e.roleId) ? e.roleId : '';
    edit(guild.id, e.id, { step: 1 }); const m = await ch.send({ ...view(guild.id, { ...e, step: 1 }), content: role ? `<@&${role}>` : undefined, allowedMentions: { parse: [], roles: role ? [role] : [] } } as any); edit(guild.id, e.id, { msgId: m.id });
}
/** 아직 서버에 있는 사람 중에서 겹치지 않게 뽑아요. */
async function draw(guild: Guild, ids: string[], count: number) {
    const pool = [...ids], won: string[] = [];
    while (pool.length && won.length < count) { const id = pool.splice(Math.floor(Math.random() * pool.length), 1)[0], m = await guild.members.fetch(id).catch(() => null); if (m && !m.user.bot) won.push(id); } return won;
}
async function end(guild: Guild, x: Ev) {
    let e = edit(guild.id, x.id, { step: 3 }); const won = e.winners ? await draw(guild, e.in, e.winners) : []; e = edit(guild.id, e.id, { won });
    if (e.points) for (const id of won) addPoints(guild.id, id, e.points, `이벤트 당첨: ${e.title}`);
    const ch = textChannelOf(guild, e.channelId); await ch?.messages.edit(e.msgId, view(guild.id, e) as any).catch(() => {});
    const text = won.length ? `${tags(won)} 님, 축하해요!${gift(e) ? `\n상품은 **${gift(e)}**이에요.` : ''}` : e.winners ? '참여한 사람이 없어서 당첨자를 뽑지 못했어요.' : `모두 **${e.in.length}명**이 함께했어요. 고마워요.`;
    await ch?.send({ content: won.length ? tags(won) : undefined, embeds: [card('ok', won.length ? `🏆 ${e.title} 당첨자 발표` : `🎬 ${e.title} 끝났어요`, text)], components: withDashboard([], 'promo', guild.id), allowedMentions: { parse: [], users: won } } as any);
}
async function tick(guild: Guild, now: number) {
    for (const { id } of store.get(guild.id).events.filter(e => e.step !== 3)) try {
        let e = find(guild.id, id);
        // 봇이 꺼져 있는 동안 통째로 지나간 이벤트는 뒤늦게 올리지 않아요.
        if (e.step === 0 && now >= e.endAt) { edit(guild.id, id, { step: 3, off: true }); continue; }
        if (e.step === 0 && now >= e.noticeAt) { await notice(guild, e); e = find(guild.id, id); }
        if (e.step === 1 && now >= e.startAt) {
            edit(guild.id, id, { step: 2 }); const users = e.in.slice(0, 80);
            if (now < e.endAt) await textChannelOf(guild, e.channelId)?.send({ content: tags(users) || undefined, embeds: [card('ok', `🚀 ${e.title} 시작했어요`, `${stamp(e.endAt, 'f')}까지예요. 아직 참여하지 않았다면 [공지](${link(guild.id, e)})에서 눌러 주세요.`)], components: withDashboard([], 'promo', guild.id), allowedMentions: { parse: [], users } } as any); e = find(guild.id, id);
        }
        if (e.step === 2 && now >= e.endAt) await end(guild, e);
    } catch (x) { console.error('[이벤트 도우미] 처리 실패:', (x as Error)?.message); }
}
async function cancel(g: Guild, id: unknown) { const guild = managerGuild(g), e = find(guild.id, id); if (e.step === 3) throw new Error('이미 끝난 이벤트예요.'); const x = edit(guild.id, e.id, { step: 3, off: true }); if (x.msgId) await textChannelOf(guild, x.channelId)?.messages.edit(x.msgId, view(guild.id, x) as any).catch(() => {}); return x; }
/** 연락이 안 되는 당첨자를 다른 사람으로 바꿔요. 준 포인트는 돌려받지 않아요. */
async function again(g: Guild, id: unknown, who: string) {
    const guild = managerGuild(g), e = find(guild.id, id); if (!e.won.includes(who)) throw new Error('당첨자 중에서 골라주세요.'); const [next] = await draw(guild, e.in.filter(x => !e.won.includes(x)), 1); if (!next) throw new Error('더 뽑을 참여자가 없어요.');
    const x = edit(guild.id, e.id, { won: e.won.map(y => y === who ? next : y) }); if (e.points) addPoints(guild.id, next, e.points, `이벤트 당첨: ${e.title}`); const ch = textChannelOf(guild, e.channelId);
    await ch?.messages.edit(e.msgId, view(guild.id, x) as any).catch(() => {}); await ch?.send({ content: `<@${next}>`, embeds: [card('ok', `🏆 ${e.title} 당첨자 발표`, `다시 뽑았어요. <@${next}> 님, 축하해요!${gift(e) ? `\n상품은 **${gift(e)}**이에요.` : ''}`)], components: withDashboard([], 'promo', guild.id), allowedMentions: { parse: [], users: [next] } } as any);
}
const live = (guildId: string) => store.get(guildId).events.filter(e => e.step !== 3).sort((a, b) => a.startAt - b.startAt);
const STEP = ['공지 기다리는 중', '참여 받는 중', '진행 중', '끝남'];
const data = new SlashCommandBuilder().setName('이벤트').setDescription('이벤트 공지, 시작 알림, 당첨 발표를 한 번에 예약해요').setDMPermission(false)
    .addSubcommand(s => s.setName('목록').setDescription('예약한 이벤트를 봐요'))
    .addSubcommand(s => s.setName('만들기').setDescription('이벤트를 예약해요 (관리진)').addStringOption(o => o.setName('이름').setDescription('이벤트 이름').setRequired(true).setMaxLength(80)).addStringOption(o => o.setName('시작').setDescription('예: 내일 20:00, 1-5 21:00').setRequired(true)).addStringOption(o => o.setName('끝').setDescription('끝나고 발표하는 때. 예: 1-7 21:00').setRequired(true))
        .addStringOption(o => o.setName('설명').setDescription('어떻게 참여하는지').setMaxLength(1500)).addStringOption(o => o.setName('상품').setDescription('예: 기프티콘 1장').setMaxLength(100)).addIntegerOption(o => o.setName('당첨').setDescription('뽑을 사람 수 (처음 1명)').setMinValue(0).setMaxValue(20)).addIntegerOption(o => o.setName('포인트').setDescription('당첨자에게 줄 포인트').setMinValue(0).setMaxValue(100_000))
        .addChannelOption(o => o.setName('채널').setDescription('비우면 이 채널').addChannelTypes(0, 5)).addRoleOption(o => o.setName('역할').setDescription('공지할 때 부를 역할')).addIntegerOption(o => o.setName('공지').setDescription('시작 몇 시간 전에 공지할까요 (0은 지금)').setMinValue(0).setMaxValue(336)))
    .addSubcommand(s => s.setName('취소').setDescription('이벤트를 취소해요 (관리진)').addStringOption(o => o.setName('이벤트').setDescription('취소할 이벤트').setRequired(true).setAutocomplete(true)));
const kst = (at: number) => new Date(at + 9 * HOUR).toISOString().slice(0, 16);
const command: Command = {
    data,
    autocomplete: async i => { const q = String(i.options.getFocused()); await i.respond(live(i.guildId).filter(e => e.title.includes(q)).slice(0, 25).map(e => ({ name: `${e.title} (${kstText(e.startAt)})`.slice(0, 100), value: e.id }))); },
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        const sub = i.options.getSubcommand(), guild = i.guild!, a = actorOf(i as any), o = i.options;
        if (sub === '목록') return { embeds: [card('info', '🎊 예약한 이벤트', live(guild.id).filter(e => e.step).map(e => `• [${e.title}](${link(guild.id, e)}) · ${stamp(e.startAt, 'f')} · 참여 ${e.in.length}명`).join('\n') || '지금은 이벤트가 없어요.')], components: withDashboard([], 'promo', guild.id) };
        needStaff(a, 'events', 'announce'); if (sub === '취소') return `**${(await cancel(guild, o.getString('이벤트', true))).title}** 이벤트를 취소했어요.`;
        const from = parseWhen(o.getString('시작', true)), to = parseWhen(o.getString('끝', true)); if (!Number.isFinite(from) || !Number.isFinite(to)) throw new Error('시각을 "내일 20:00"이나 "12-31 21:00"처럼 적어 주세요.');
        const e = await create(guild, { title: o.getString('이름', true), text: o.getString('설명') ?? '', prize: o.getString('상품') ?? '', winners: o.getInteger('당첨') ?? undefined, points: o.getInteger('포인트') ?? undefined, channelId: o.getChannel('채널')?.id ?? i.channelId, roleId: o.getRole('역할')?.id ?? '', noticeHours: o.getInteger('공지') ?? undefined, startAt: kst(from), endAt: kst(to) }, a);
        return `**${e.title}** 이벤트를 예약했어요. ${e.step ? `공지를 올렸어요. ${link(guild.id, e)}` : `공지는 ${stamp(e.noticeAt, 'f')}에 올라가요.`}`;
    }),
};
export const eventkit: Feature = {
    id: 'eventkit', store, commands: [command], isOn: () => null,
    interact: (i, [, id]) => answer(i, () => { const e = find(i.guildId, id); if (e.step === 3) throw new Error('이미 끝난 이벤트예요.'); const was = e.in.includes(i.user.id); if (!was && e.in.length >= 5000) throw new Error('참여자가 너무 많아서 더 받을 수 없어요.'); return view(i.guildId, edit(i.guildId, id, { in: was ? e.in.filter(x => x !== i.user.id) : [...e.in, i.user.id] })); }, { update: true }),
    tick: (client, now) => paused('eventkit') ? undefined : eachGuild(store, 'manager', client, g => tick(g, now)),
    actions: {
        add: async c => { await create(c.guild, c.b, actorOf(c)); }, cancel: async c => { await cancel(c.guild, c.b.id); }, again: async c => { await again(c.guild, c.b.id, String(c.b.who ?? '')); },
        who: async c => { const e = find(c.guild.id, c.b.id); await loadPeople(c.guild, [...e.won, ...e.in.slice(0, 200)]); return { title: e.title, show: [...(e.won.length ? [{ kind: 'list', title: '당첨자', empty: '', items: e.won.map(id => ({ title: nameOf(c.guild, id), avatar: avatarOf(c.guild, id), buttons: [{ label: '다시 뽑기', action: 'eventkit.again', data: { id: e.id, who: id }, confirm: '이 사람 대신 다른 참여자를 뽑을까요? 이미 준 포인트는 그대로예요.', ok: '다시 뽑았어요' }] })) }] : []), { kind: 'list', title: `참여한 사람 ${e.in.length}명`, empty: '아직 없어요.', items: e.in.slice(0, 200).map(id => ({ title: nameOf(c.guild, id), avatar: avatarOf(c.guild, id) })) }] as Section[] }; },
    },
    sections: c => {
        const guild = managerGuild(c.guild), done = store.get(guild.id).events.filter(e => e.step === 3).reverse();
        const item = (e: Ev): Item => ({ title: e.title, sub: `${kstText(e.startAt)} ~ ${kstText(e.endAt)} · #${guild.channels.cache.get(e.channelId)?.name ?? '없는 채널'}`, text: [gift(e), `참여 ${e.in.length}명`].filter(Boolean).join(' · '), badge: e.off ? '취소' : STEP[e.step], tone: e.step === 3 ? 'off' : 'ok', buttons: [{ label: '참여자 보기', action: 'eventkit.who', data: { id: e.id } }, ...(e.step === 3 ? [] : [{ label: '취소', tone: 'danger' as const, action: 'eventkit.cancel', data: { id: e.id }, confirm: '이벤트를 취소할까요? 되돌릴 수 없어요.', ok: '취소했어요' }])] });
        return [
            { kind: 'intro', text: '이벤트 하나를 만들면 공지, 시작 알림, 당첨 발표가 정한 때에 저절로 올라가요.', commands: ['/이벤트 만들기', '/이벤트 목록'], warn: missingPerms(guild, 'SendMessages', 'EmbedLinks') },
            { kind: 'form', title: '이벤트 만들기', note: '시각은 한국 시간이에요.', fields: fieldViews(NEW, defaults(NEW), guild), action: 'eventkit.add', button: '예약하기', ok: '이벤트를 예약했어요', fresh: true },
            { kind: 'list', title: '예약한 이벤트', empty: '아직 없어요.', items: live(guild.id).map(item) }, { kind: 'list', title: '지난 이벤트', empty: '아직 없어요.', items: done.slice(0, 15).map(item) },
        ] as Section[];
    },
};
onUserDelete('이벤트 참여 기록', (guildId, userId) => {
    if (!store.get(guildId).events.some(e => e.in.includes(userId) || e.won.includes(userId))) return false;
    store.update(guildId, d => { d.events = d.events.map(e => ({ ...e, in: e.in.filter(x => x !== userId), won: e.won.filter(x => x !== userId) })); }); return true;
});
