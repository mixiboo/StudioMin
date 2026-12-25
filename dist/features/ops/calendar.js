"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.calendar = exports.store = void 0;
const discord_js_1 = require("discord.js");
const announcements_1 = require("../../services/announcements");
const opsShared_1 = require("../../services/opsShared");
const discord_js_2 = require("discord.js");
const dashboardLink_1 = require("../../utils/dashboardLink");
const jsonStore_1 = require("../../utils/jsonStore");
const kit_1 = require("../kit");
const END = 3 * 3600000;
const NEW = {
    title: kit_1.F.text('', 100, '제목', { min: 1, ph: '예: 금요 내전' }), at: kit_1.F.datetime('시작 시각'), channelId: kit_1.F.channel('올릴 채널', { must: true }), text: kit_1.F.area('', 1500, '설명'),
    remind: kit_1.F.int(30, 0, 1440, '시작 전에 참석자 부르기', { unit: '분 전', hint: '0이면 부르지 않아요' }), weekly: kit_1.F.toggle(false, '매주 같은 요일에 다시 올리기'),
};
exports.store = (0, kit_1.featureStore)('calendar', {}, () => ({ events: [] }));
const find = (guildId, id) => { const e = exports.store.get(guildId).events.find(x => x.id === id); if (!e)
    throw new Error('일정을 찾지 못했어요. 지워졌거나 오래된 일정이에요.'); return e; };
const edit = (guildId, id, p) => exports.store.update(guildId, d => { d.events = d.events.map(e => e.id === id ? { ...e, ...p } : e); return d.events.find(e => e.id === id); });
const people = (ids) => ids.length ? ids.slice(0, 30).map(x => `<@${x}>`).join(' ') + (ids.length > 30 ? ` 외 ${ids.length - 30}명` : '') : '아직 없어요';
function view(guildId, e) {
    const over = !!e.started;
    return { embeds: [(0, kit_1.card)(over ? 'warn' : 'info', `📅 ${e.title}`, e.text, [['시작', `${(0, kit_1.stamp)(e.at, 'F')}\n${(0, kit_1.stamp)(e.at)}`, true], ...(e.weekly ? [['반복', '매주', true]] : []), [`참석 ${e.going.length}명`, people(e.going)]])], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.btn)(`calendar:go:${e.id}`, `참석 ${e.going.length}`, 'green', { emoji: '🙋', off: over }), (0, kit_1.btn)(`calendar:no:${e.id}`, `못 가요 ${e.no.length}`, 'gray', { off: over }))], 'operations', guildId), allowedMentions: { parse: [] } };
}
const link = (guildId, e) => `https://discord.com/channels/${guildId}/${e.channelId}/${e.msgId}`;
async function add(g, n, by) {
    const guild = (0, opsShared_1.managerGuild)(g), ch = (0, opsShared_1.textChannelOf)(guild, n.channelId);
    if (!ch)
        throw new Error('일정을 올릴 채널을 골라주세요.');
    const e = { ...n, id: (0, jsonStore_1.shortId)(), msgId: '', by, going: [], no: [], came: [] };
    exports.store.update(guild.id, d => { const past = d.events.filter(x => x.ended).sort((a, b) => b.at - a.at).slice(0, 50), live = d.events.filter(x => !x.ended); if (live.length >= 50)
        throw new Error('일정은 50개까지 올려 둘 수 있어요. 끝난 일정을 지워 주세요.'); d.events = [e, ...live, ...past]; });
    try {
        const m = await ch.send(view(guild.id, e));
        return edit(guild.id, e.id, { msgId: m.id });
    }
    catch (x) {
        exports.store.update(guild.id, d => { d.events = d.events.filter(y => y.id !== e.id); });
        throw x;
    }
}
async function create(g, input, a) {
    const guild = (0, opsShared_1.managerGuild)(g), n = (0, kit_1.readFields)(NEW, input, guild, a, true), at = Date.parse(n.at + ':00+09:00');
    if (at <= Date.now())
        throw new Error('이미 지난 시각이에요. 시작 시각을 다시 골라주세요.');
    if (at > Date.now() + 366 * 86400000)
        throw new Error('일정은 1년 안으로 정해 주세요.');
    (0, opsShared_1.needPermIn)(a, (0, opsShared_1.textChannelOf)(guild, n.channelId), discord_js_2.PermissionFlagsBits.SendMessages, '메시지 보내기', ['announce']);
    return add(guild, { ...n, at }, a.id);
}
async function tick(g, now) {
    for (const e of exports.store.get(g.id).events) {
        if (e.ended)
            continue;
        const ch = (0, opsShared_1.textChannelOf)(g, e.channelId), users = e.going.slice(0, 80), call = users.map(x => `<@${x}>`).join(' ');
        if (e.remind && !e.told && !e.started && now >= e.at - e.remind * 60000 && now < e.at) {
            edit(g.id, e.id, { told: true });
            if (users.length)
                await ch?.send({ content: `${call}\n**${e.title}** 시작까지 ${(0, kit_1.minutesLabel)(Math.max(1, Math.round((e.at - now) / 60000)))} 남았어요. ${link(g.id, e)}`, allowedMentions: { users } }).catch(() => { });
        }
        if (!e.started && now >= e.at) {
            const x = edit(g.id, e.id, { started: true });
            await ch?.messages.edit(e.msgId, view(g.id, x)).catch(() => { });
            if (now < e.at + END)
                await ch?.send({ content: call || undefined, embeds: [(0, kit_1.card)('ok', `🎬 ${e.title} 시작했어요`, '온 분은 아래 버튼을 눌러 주세요. 참석 기록이 남아요.')], components: [(0, kit_1.row)((0, kit_1.btn)(`calendar:here:${e.id}`, '왔어요', 'green', { emoji: '✋' }))], allowedMentions: { users } }).catch(() => { });
        }
        if (now >= e.at + END) {
            edit(g.id, e.id, { ended: true });
            if (!e.weekly)
                continue;
            const { title, text, channelId, remind, weekly, by } = e;
            let at = e.at;
            while (at <= now)
                at += 7 * 86400000;
            await add(g, { title, text, channelId, remind, weekly, at }, by).catch(x => console.error('[일정표] 다음 주 일정을 올리지 못함:', x?.message));
        }
    }
}
function press(guildId, id, userId, what) {
    const e = find(guildId, id);
    if (e.started)
        throw new Error('이미 시작한 일정이에요.');
    const k = what === 'go' ? 'going' : 'no', had = e[k].includes(userId), going = e.going.filter(x => x !== userId), no = e.no.filter(x => x !== userId);
    if (!had)
        (what === 'go' ? going : no).push(userId);
    return edit(guildId, id, { going, no });
}
const coming = (guildId) => exports.store.get(guildId).events.filter(e => !e.ended).sort((a, b) => a.at - b.at);
const data = new discord_js_1.SlashCommandBuilder().setName('일정').setDescription('서버 일정을 보고 올려요').setDMPermission(false)
    .addSubcommand(s => s.setName('목록').setDescription('다가오는 일정을 봐요'))
    .addSubcommand(s => s.setName('등록').setDescription('일정을 올리고 참석을 받아요 (관리진)').addStringOption(o => o.setName('제목').setDescription('예: 금요 내전').setRequired(true).setMaxLength(100)).addStringOption(o => o.setName('시각').setDescription('예: 내일 20:00, 12-31 21:00').setRequired(true))
    .addStringOption(o => o.setName('설명').setDescription('함께 보여 줄 글').setMaxLength(1500)).addChannelOption(o => o.setName('채널').setDescription('비우면 이 채널').addChannelTypes(0, 5)).addIntegerOption(o => o.setName('미리알림').setDescription('몇 분 전에 참석자를 부를까요? 비우면 30분').setMinValue(0).setMaxValue(1440)).addBooleanOption(o => o.setName('매주').setDescription('매주 같은 요일에 다시 올려요')))
    .addSubcommand(s => s.setName('삭제').setDescription('일정을 지워요 (관리진)').addStringOption(o => o.setName('일정').setDescription('지울 일정').setRequired(true).setAutocomplete(true)));
async function remove(g, id) { const guild = (0, opsShared_1.managerGuild)(g), e = find(guild.id, id); exports.store.update(guild.id, d => { d.events = d.events.filter(x => x.id !== e.id); }); await (0, opsShared_1.textChannelOf)(guild, e.channelId)?.messages.delete(e.msgId).catch(() => { }); return e; }
const command = {
    data,
    autocomplete: async (i) => { const q = String(i.options.getFocused()); await i.respond(coming(i.guildId).filter(e => e.title.includes(q)).slice(0, 25).map(e => ({ name: `${e.title} (${(0, kit_1.kstText)(e.at)})`.slice(0, 100), value: e.id }))); },
    execute: (i) => (0, kit_1.answer)(i, async () => {
        const guild = i.guild, sub = i.options.getSubcommand(), a = (0, kit_1.actorOf)(i);
        if (sub === '목록')
            return { embeds: [(0, kit_1.card)('info', '📅 다가오는 일정', coming(guild.id).slice(0, 15).map(e => `• [${e.title}](${link(guild.id, e)}) · ${(0, kit_1.stamp)(e.at, 'f')} (${(0, kit_1.stamp)(e.at)}) · 참석 ${e.going.length}명`).join('\n') || '아직 없어요.')], components: (0, dashboardLink_1.withDashboard)([], 'operations', guild.id) };
        (0, kit_1.needStaff)(a, 'announce');
        if (sub === '삭제')
            return `**${(await remove(guild, i.options.getString('일정', true))).title}** 일정을 지웠어요.`;
        const at = (0, announcements_1.parseWhen)(i.options.getString('시각', true));
        if (!Number.isFinite(at))
            throw new Error('시각을 "내일 20:00"이나 "12-31 21:00"처럼 적어 주세요.');
        const e = await create(guild, { title: i.options.getString('제목', true), text: i.options.getString('설명') ?? '', at: new Date(at + 9 * 3600000).toISOString().slice(0, 16), channelId: i.options.getChannel('채널')?.id ?? i.channelId, remind: i.options.getInteger('미리알림') ?? 30, weekly: i.options.getBoolean('매주') ?? false }, a);
        return `일정을 올렸어요. ${(0, kit_1.stamp)(e.at, 'f')} ${link(guild.id, e)}`;
    }),
};
exports.calendar = {
    id: 'calendar', store: exports.store, commands: [command], isOn: () => null,
    interact: async (i, [what, id]) => {
        if (what === 'go' || what === 'no')
            return (0, kit_1.answer)(i, () => view(i.guildId, press(i.guildId, id, i.user.id, what)), { update: true });
        if (what === 'here')
            return (0, kit_1.answer)(i, () => { const e = find(i.guildId, id), now = Date.now(); if (now < e.at)
                throw new Error('아직 시작하지 않았어요.'); if (now > e.at + END)
                throw new Error('참석 확인이 끝난 일정이에요.'); if (e.came.includes(i.user.id))
                return '이미 확인했어요.'; edit(i.guildId, id, { came: [...e.came, i.user.id] }); return '참석을 기록했어요. 즐거운 시간 보내세요.'; });
    },
    tick: (client, now) => (0, kit_1.paused)('calendar') ? undefined : (0, kit_1.eachGuild)(exports.store, 'manager', client, g => tick(g, now)),
    actions: {
        add: async (c) => { await create(c.guild, c.b, (0, kit_1.actorOf)(c)); },
        remove: async (c) => { await remove(c.guild, c.b.id); },
        who: async (c) => { const e = find(c.guild.id, c.b.id); await (0, kit_1.loadPeople)(c.guild, [...e.going, ...e.came]); const list = (title, ids) => ({ kind: 'list', title, empty: '없어요.', items: ids.slice(0, 200).map(id => ({ title: (0, kit_1.nameOf)(c.guild, id) })) }); return { title: e.title, show: [list(`온 사람 ${e.came.length}명`, e.came), list(`참석한다고 했지만 확인하지 않은 사람`, e.started ? e.going.filter(x => !e.came.includes(x)) : []), list(`참석을 누른 사람 ${e.going.length}명`, e.going)] }; },
    },
    sections: async (c) => {
        const guild = (0, opsShared_1.managerGuild)(c.guild), all = exports.store.get(guild.id).events, past = all.filter(e => e.ended), came = {};
        for (const e of all)
            for (const u of e.came)
                came[u] = (came[u] ?? 0) + 1;
        const top = Object.entries(came).sort((a, b) => b[1] - a[1]).slice(0, 10);
        await (0, kit_1.loadPeople)(guild, top.map(x => x[0]));
        const item = (e) => ({ title: e.title, sub: `${(0, kit_1.kstText)(e.at)} · #${guild.channels.cache.get(e.channelId)?.name ?? '없는 채널'}${e.weekly ? ' · 매주' : ''}`, text: e.text || undefined, badge: e.started ? `온 사람 ${e.came.length}명` : `참석 ${e.going.length}명`, tone: e.ended ? 'off' : 'ok', buttons: [{ label: '명단 보기', action: 'calendar.who', data: { id: e.id } }, { label: '지우기', tone: 'danger', action: 'calendar.remove', data: { id: e.id }, confirm: e.weekly && !e.ended ? '지우면 다음 주부터 다시 올라오지 않아요. 지울까요?' : '일정과 참석 기록을 지울까요?', ok: '지웠어요' }] });
        return [
            { kind: 'intro', text: '일정을 올리면 멤버가 참석을 눌러요. 시작 전에 참석자를 부르고, 시작하면 온 사람을 기록해요.', commands: ['/일정 목록', '/일정 등록'] },
            { kind: 'form', title: '일정 올리기', fields: (0, kit_1.fieldViews)(NEW, (0, kit_1.defaults)(NEW), guild), action: 'calendar.add', button: '올리기', ok: '일정을 올렸어요', fresh: true },
            { kind: 'list', title: '다가오는 일정', empty: '아직 없어요.', items: coming(guild.id).map(item) },
            { kind: 'bars', title: '자주 온 멤버', empty: '아직 기록이 없어요.', items: top.map(([id, value]) => ({ label: (0, kit_1.nameOf)(guild, id), value, text: `${value}번` })) },
            { kind: 'list', title: '지난 일정', empty: '아직 없어요.', items: past.slice(0, 30).map(item) },
        ];
    },
};
(0, jsonStore_1.onUserDelete)('일정 참석 기록', (guildId, userId) => {
    const has = (e) => [e.going, e.no, e.came].some(x => x.includes(userId));
    if (!exports.store.get(guildId).events.some(has))
        return false;
    exports.store.update(guildId, d => { for (const e of d.events)
        for (const k of ['going', 'no', 'came'])
            e[k] = e[k].filter(x => x !== userId); });
    return true;
});
