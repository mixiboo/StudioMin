"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.eventkit = exports.store = void 0;
const discord_js_1 = require("discord.js");
const announcements_1 = require("../../services/announcements");
const fun_1 = require("../../services/fun");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const jsonStore_1 = require("../../utils/jsonStore");
const kit_1 = require("../kit");
const HOUR = 3600000, LIVE_MAX = 20;
const NEW = {
    title: kit_1.F.text('', 80, '이벤트 이름', { min: 1, ph: '예: 새해 그림 그리기' }), text: kit_1.F.area('', 1500, '설명', { ph: '어떻게 참여하는지 적어 주세요' }),
    prize: kit_1.F.text('', 100, '상품', { ph: '예: 기프티콘 1장' }), winners: kit_1.F.int(1, 0, 20, '뽑을 사람', { unit: '명', hint: '0이면 뽑지 않고 끝났다고만 알려요' }), points: kit_1.F.int(0, 0, 100000, '당첨자에게 줄 포인트', { unit: '포인트' }),
    channelId: kit_1.F.channel('올릴 채널', { must: true }), roleId: kit_1.F.role('공지할 때 부를 역할'), noticeHours: kit_1.F.int(0, 0, 336, '시작 몇 시간 전에 공지할까요', { unit: '시간 전', hint: '0이면 지금 바로 공지해요' }),
    startAt: kit_1.F.datetime('시작'), endAt: kit_1.F.datetime('끝나고 발표하는 때'),
};
exports.store = (0, kit_1.featureStore)('eventkit', {}, () => ({ events: [] }));
const find = (guildId, id) => { const e = exports.store.get(guildId).events.find(x => x.id === id); if (!e)
    throw new Error('이벤트를 찾지 못했어요. 지워졌거나 오래된 이벤트예요.'); return e; };
const edit = (guildId, id, p) => exports.store.update(guildId, d => { d.events = d.events.map(e => e.id === id ? { ...e, ...p } : e); return d.events.find(e => e.id === id); });
const gift = (e) => [e.prize, e.points ? `${e.points.toLocaleString('ko-KR')} 포인트` : ''].filter(Boolean).join(' + ');
const tags = (ids) => ids.map(x => `<@${x}>`).join(' ');
const link = (guildId, e) => e.msgId ? `https://discord.com/channels/${guildId}/${e.channelId}/${e.msgId}` : '';
function view(guildId, e) {
    const over = e.step === 3, state = e.off ? '취소된 이벤트예요.' : over ? '끝난 이벤트예요.' : '';
    const c = (0, kit_1.card)(over ? 'warn' : 'pink', `🎊 ${e.title}`, [state, e.text].filter(Boolean).join('\n\n'), [['시작', (0, kit_1.stamp)(e.startAt, 'f'), true], [e.winners ? '발표' : '끝', (0, kit_1.stamp)(e.endAt, 'f'), true], ...(gift(e) ? [['상품', `${gift(e)}${e.winners ? ` · ${e.winners}명` : ''}`, true]] : []), ['참여', `${e.in.length}명`, true], ...(e.won.length ? [['당첨', tags(e.won)]] : [])]);
    return { embeds: [c], components: over ? [] : (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.btn)(`eventkit:in:${e.id}`, '참여하기', 'green', { emoji: '🙋' }))], 'promo', guildId), allowedMentions: { parse: [] } };
}
async function add(g, n, a, now = Date.now()) {
    const guild = (0, opsShared_1.managerGuild)(g), ch = (0, opsShared_1.textChannelOf)(guild, n.channelId);
    if (n.startAt <= now)
        throw new Error('이미 지난 시각이에요. 시작 시각을 다시 골라주세요.');
    if (n.endAt <= n.startAt)
        throw new Error('끝나는 시각은 시작보다 뒤여야 해요.');
    if (n.endAt > now + 366 * 24 * HOUR)
        throw new Error('이벤트는 1년 안까지만 예약할 수 있어요.');
    (0, opsShared_1.needPermIn)(a, ch, discord_js_1.PermissionFlagsBits.SendMessages, '메시지 보내기', ['events', 'announce']);
    const e = { ...n, id: (0, jsonStore_1.shortId)(), msgId: '', in: [], won: [], step: 0 };
    exports.store.update(guild.id, d => { const done = d.events.filter(x => x.step === 3).slice(-30), live = d.events.filter(x => x.step !== 3); if (live.length >= LIVE_MAX)
        throw new Error(`이벤트는 ${LIVE_MAX}개까지 예약할 수 있어요.`); d.events = [...done, ...live, e]; });
    if (e.noticeAt <= now) {
        try {
            await notice(guild, e);
        }
        catch (x) {
            exports.store.update(guild.id, d => { d.events = d.events.filter(y => y.id !== e.id); });
            throw x;
        }
    }
    return find(guild.id, e.id);
}
async function create(g, input, a) {
    const v = (0, kit_1.readFields)(NEW, input, (0, opsShared_1.managerGuild)(g), a, true), at = (s) => Date.parse(s + ':00+09:00'), { noticeHours, startAt, endAt, ...rest } = v, start = at(startAt);
    return add(g, { ...rest, startAt: start, endAt: at(endAt), noticeAt: noticeHours ? start - noticeHours * HOUR : 0, by: a.id }, a);
}
async function notice(guild, e) {
    const ch = (0, opsShared_1.textChannelOf)(guild, e.channelId);
    if (!ch)
        throw new Error('이벤트를 올릴 채널을 찾지 못했어요.');
    const role = e.roleId && guild.roles.cache.has(e.roleId) ? e.roleId : '';
    edit(guild.id, e.id, { step: 1 });
    const m = await ch.send({ ...view(guild.id, { ...e, step: 1 }), content: role ? `<@&${role}>` : undefined, allowedMentions: { parse: [], roles: role ? [role] : [] } });
    edit(guild.id, e.id, { msgId: m.id });
}
async function draw(guild, ids, count) {
    const pool = [...ids], won = [];
    while (pool.length && won.length < count) {
        const id = pool.splice(Math.floor(Math.random() * pool.length), 1)[0], m = await guild.members.fetch(id).catch(() => null);
        if (m && !m.user.bot)
            won.push(id);
    }
    return won;
}
async function end(guild, x) {
    let e = edit(guild.id, x.id, { step: 3 });
    const won = e.winners ? await draw(guild, e.in, e.winners) : [];
    e = edit(guild.id, e.id, { won });
    if (e.points)
        for (const id of won)
            (0, fun_1.addPoints)(guild.id, id, e.points, `이벤트 당첨: ${e.title}`);
    const ch = (0, opsShared_1.textChannelOf)(guild, e.channelId);
    await ch?.messages.edit(e.msgId, view(guild.id, e)).catch(() => { });
    const text = won.length ? `${tags(won)} 님, 축하해요!${gift(e) ? `\n상품은 **${gift(e)}**이에요.` : ''}` : e.winners ? '참여한 사람이 없어서 당첨자를 뽑지 못했어요.' : `모두 **${e.in.length}명**이 함께했어요. 고마워요.`;
    await ch?.send({ content: won.length ? tags(won) : undefined, embeds: [(0, kit_1.card)('ok', won.length ? `🏆 ${e.title} 당첨자 발표` : `🎬 ${e.title} 끝났어요`, text)], components: (0, dashboardLink_1.withDashboard)([], 'promo', guild.id), allowedMentions: { parse: [], users: won } });
}
async function tick(guild, now) {
    for (const { id } of exports.store.get(guild.id).events.filter(e => e.step !== 3))
        try {
            let e = find(guild.id, id);
            if (e.step === 0 && now >= e.endAt) {
                edit(guild.id, id, { step: 3, off: true });
                continue;
            }
            if (e.step === 0 && now >= e.noticeAt) {
                await notice(guild, e);
                e = find(guild.id, id);
            }
            if (e.step === 1 && now >= e.startAt) {
                edit(guild.id, id, { step: 2 });
                const users = e.in.slice(0, 80);
                if (now < e.endAt)
                    await (0, opsShared_1.textChannelOf)(guild, e.channelId)?.send({ content: tags(users) || undefined, embeds: [(0, kit_1.card)('ok', `🚀 ${e.title} 시작했어요`, `${(0, kit_1.stamp)(e.endAt, 'f')}까지예요. 아직 참여하지 않았다면 [공지](${link(guild.id, e)})에서 눌러 주세요.`)], components: (0, dashboardLink_1.withDashboard)([], 'promo', guild.id), allowedMentions: { parse: [], users } });
                e = find(guild.id, id);
            }
            if (e.step === 2 && now >= e.endAt)
                await end(guild, e);
        }
        catch (x) {
            console.error('[이벤트 도우미] 처리 실패:', x?.message);
        }
}
async function cancel(g, id) { const guild = (0, opsShared_1.managerGuild)(g), e = find(guild.id, id); if (e.step === 3)
    throw new Error('이미 끝난 이벤트예요.'); const x = edit(guild.id, e.id, { step: 3, off: true }); if (x.msgId)
    await (0, opsShared_1.textChannelOf)(guild, x.channelId)?.messages.edit(x.msgId, view(guild.id, x)).catch(() => { }); return x; }
async function again(g, id, who) {
    const guild = (0, opsShared_1.managerGuild)(g), e = find(guild.id, id);
    if (!e.won.includes(who))
        throw new Error('당첨자 중에서 골라주세요.');
    const [next] = await draw(guild, e.in.filter(x => !e.won.includes(x)), 1);
    if (!next)
        throw new Error('더 뽑을 참여자가 없어요.');
    const x = edit(guild.id, e.id, { won: e.won.map(y => y === who ? next : y) });
    if (e.points)
        (0, fun_1.addPoints)(guild.id, next, e.points, `이벤트 당첨: ${e.title}`);
    const ch = (0, opsShared_1.textChannelOf)(guild, e.channelId);
    await ch?.messages.edit(e.msgId, view(guild.id, x)).catch(() => { });
    await ch?.send({ content: `<@${next}>`, embeds: [(0, kit_1.card)('ok', `🏆 ${e.title} 당첨자 발표`, `다시 뽑았어요. <@${next}> 님, 축하해요!${gift(e) ? `\n상품은 **${gift(e)}**이에요.` : ''}`)], components: (0, dashboardLink_1.withDashboard)([], 'promo', guild.id), allowedMentions: { parse: [], users: [next] } });
}
const live = (guildId) => exports.store.get(guildId).events.filter(e => e.step !== 3).sort((a, b) => a.startAt - b.startAt);
const STEP = ['공지 기다리는 중', '참여 받는 중', '진행 중', '끝남'];
const data = new discord_js_1.SlashCommandBuilder().setName('이벤트').setDescription('이벤트 공지, 시작 알림, 당첨 발표를 한 번에 예약해요').setDMPermission(false)
    .addSubcommand(s => s.setName('목록').setDescription('예약한 이벤트를 봐요'))
    .addSubcommand(s => s.setName('만들기').setDescription('이벤트를 예약해요 (관리진)').addStringOption(o => o.setName('이름').setDescription('이벤트 이름').setRequired(true).setMaxLength(80)).addStringOption(o => o.setName('시작').setDescription('예: 내일 20:00, 1-5 21:00').setRequired(true)).addStringOption(o => o.setName('끝').setDescription('끝나고 발표하는 때. 예: 1-7 21:00').setRequired(true))
    .addStringOption(o => o.setName('설명').setDescription('어떻게 참여하는지').setMaxLength(1500)).addStringOption(o => o.setName('상품').setDescription('예: 기프티콘 1장').setMaxLength(100)).addIntegerOption(o => o.setName('당첨').setDescription('뽑을 사람 수 (처음 1명)').setMinValue(0).setMaxValue(20)).addIntegerOption(o => o.setName('포인트').setDescription('당첨자에게 줄 포인트').setMinValue(0).setMaxValue(100000))
    .addChannelOption(o => o.setName('채널').setDescription('비우면 이 채널').addChannelTypes(0, 5)).addRoleOption(o => o.setName('역할').setDescription('공지할 때 부를 역할')).addIntegerOption(o => o.setName('공지').setDescription('시작 몇 시간 전에 공지할까요 (0은 지금)').setMinValue(0).setMaxValue(336)))
    .addSubcommand(s => s.setName('취소').setDescription('이벤트를 취소해요 (관리진)').addStringOption(o => o.setName('이벤트').setDescription('취소할 이벤트').setRequired(true).setAutocomplete(true)));
const kst = (at) => new Date(at + 9 * HOUR).toISOString().slice(0, 16);
const command = {
    data,
    autocomplete: async (i) => { const q = String(i.options.getFocused()); await i.respond(live(i.guildId).filter(e => e.title.includes(q)).slice(0, 25).map(e => ({ name: `${e.title} (${(0, kit_1.kstText)(e.startAt)})`.slice(0, 100), value: e.id }))); },
    execute: (i) => (0, kit_1.answer)(i, async () => {
        const sub = i.options.getSubcommand(), guild = i.guild, a = (0, kit_1.actorOf)(i), o = i.options;
        if (sub === '목록')
            return { embeds: [(0, kit_1.card)('info', '🎊 예약한 이벤트', live(guild.id).filter(e => e.step).map(e => `• [${e.title}](${link(guild.id, e)}) · ${(0, kit_1.stamp)(e.startAt, 'f')} · 참여 ${e.in.length}명`).join('\n') || '지금은 이벤트가 없어요.')], components: (0, dashboardLink_1.withDashboard)([], 'promo', guild.id) };
        (0, kit_1.needStaff)(a, 'events', 'announce');
        if (sub === '취소')
            return `**${(await cancel(guild, o.getString('이벤트', true))).title}** 이벤트를 취소했어요.`;
        const from = (0, announcements_1.parseWhen)(o.getString('시작', true)), to = (0, announcements_1.parseWhen)(o.getString('끝', true));
        if (!Number.isFinite(from) || !Number.isFinite(to))
            throw new Error('시각을 "내일 20:00"이나 "12-31 21:00"처럼 적어 주세요.');
        const e = await create(guild, { title: o.getString('이름', true), text: o.getString('설명') ?? '', prize: o.getString('상품') ?? '', winners: o.getInteger('당첨') ?? undefined, points: o.getInteger('포인트') ?? undefined, channelId: o.getChannel('채널')?.id ?? i.channelId, roleId: o.getRole('역할')?.id ?? '', noticeHours: o.getInteger('공지') ?? undefined, startAt: kst(from), endAt: kst(to) }, a);
        return `**${e.title}** 이벤트를 예약했어요. ${e.step ? `공지를 올렸어요. ${link(guild.id, e)}` : `공지는 ${(0, kit_1.stamp)(e.noticeAt, 'f')}에 올라가요.`}`;
    }),
};
exports.eventkit = {
    id: 'eventkit', store: exports.store, commands: [command], isOn: () => null,
    interact: (i, [, id]) => (0, kit_1.answer)(i, () => { const e = find(i.guildId, id); if (e.step === 3)
        throw new Error('이미 끝난 이벤트예요.'); const was = e.in.includes(i.user.id); if (!was && e.in.length >= 5000)
        throw new Error('참여자가 너무 많아서 더 받을 수 없어요.'); return view(i.guildId, edit(i.guildId, id, { in: was ? e.in.filter(x => x !== i.user.id) : [...e.in, i.user.id] })); }, { update: true }),
    tick: (client, now) => (0, kit_1.paused)('eventkit') ? undefined : (0, kit_1.eachGuild)(exports.store, 'manager', client, g => tick(g, now)),
    actions: {
        add: async (c) => { await create(c.guild, c.b, (0, kit_1.actorOf)(c)); }, cancel: async (c) => { await cancel(c.guild, c.b.id); }, again: async (c) => { await again(c.guild, c.b.id, String(c.b.who ?? '')); },
        who: async (c) => { const e = find(c.guild.id, c.b.id); await (0, kit_1.loadPeople)(c.guild, [...e.won, ...e.in.slice(0, 200)]); return { title: e.title, show: [...(e.won.length ? [{ kind: 'list', title: '당첨자', empty: '', items: e.won.map(id => ({ title: (0, kit_1.nameOf)(c.guild, id), avatar: (0, kit_1.avatarOf)(c.guild, id), buttons: [{ label: '다시 뽑기', action: 'eventkit.again', data: { id: e.id, who: id }, confirm: '이 사람 대신 다른 참여자를 뽑을까요? 이미 준 포인트는 그대로예요.', ok: '다시 뽑았어요' }] })) }] : []), { kind: 'list', title: `참여한 사람 ${e.in.length}명`, empty: '아직 없어요.', items: e.in.slice(0, 200).map(id => ({ title: (0, kit_1.nameOf)(c.guild, id), avatar: (0, kit_1.avatarOf)(c.guild, id) })) }] }; },
    },
    sections: c => {
        const guild = (0, opsShared_1.managerGuild)(c.guild), done = exports.store.get(guild.id).events.filter(e => e.step === 3).reverse();
        const item = (e) => ({ title: e.title, sub: `${(0, kit_1.kstText)(e.startAt)} ~ ${(0, kit_1.kstText)(e.endAt)} · #${guild.channels.cache.get(e.channelId)?.name ?? '없는 채널'}`, text: [gift(e), `참여 ${e.in.length}명`].filter(Boolean).join(' · '), badge: e.off ? '취소' : STEP[e.step], tone: e.step === 3 ? 'off' : 'ok', buttons: [{ label: '참여자 보기', action: 'eventkit.who', data: { id: e.id } }, ...(e.step === 3 ? [] : [{ label: '취소', tone: 'danger', action: 'eventkit.cancel', data: { id: e.id }, confirm: '이벤트를 취소할까요? 되돌릴 수 없어요.', ok: '취소했어요' }])] });
        return [
            { kind: 'intro', text: '이벤트 하나를 만들면 공지, 시작 알림, 당첨 발표가 정한 때에 저절로 올라가요.', commands: ['/이벤트 만들기', '/이벤트 목록'], warn: (0, kit_1.missingPerms)(guild, 'SendMessages', 'EmbedLinks') },
            { kind: 'form', title: '이벤트 만들기', note: '시각은 한국 시간이에요.', fields: (0, kit_1.fieldViews)(NEW, (0, kit_1.defaults)(NEW), guild), action: 'eventkit.add', button: '예약하기', ok: '이벤트를 예약했어요', fresh: true },
            { kind: 'list', title: '예약한 이벤트', empty: '아직 없어요.', items: live(guild.id).map(item) }, { kind: 'list', title: '지난 이벤트', empty: '아직 없어요.', items: done.slice(0, 15).map(item) },
        ];
    },
};
(0, jsonStore_1.onUserDelete)('이벤트 참여 기록', (guildId, userId) => {
    if (!exports.store.get(guildId).events.some(e => e.in.includes(userId) || e.won.includes(userId)))
        return false;
    exports.store.update(guildId, d => { d.events = d.events.map(e => ({ ...e, in: e.in.filter(x => x !== userId), won: e.won.filter(x => x !== userId) })); });
    return true;
});
