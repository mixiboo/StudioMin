"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.todo = exports.store = void 0;
const discord_js_1 = require("discord.js");
const announcements_1 = require("../../services/announcements");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const jsonStore_1 = require("../../utils/jsonStore");
const kit_1 = require("../kit");
const shared_1 = require("./shared");
const HOUR = 3600000;
const NEW = { text: kit_1.F.area('', 500, '할 일', { min: 1, ph: '예: 이벤트 포스터 만들기' }), to: kit_1.F.member('맡을 사람', { hint: '비우면 아무나 맡을 수 있어요' }), when: kit_1.F.select('none', { none: '정하지 않음', d1: '하루 뒤', d3: '3일 뒤', d7: '일주일 뒤', d14: '2주 뒤', d30: '한 달 뒤' }, '마감') };
exports.store = (0, kit_1.featureStore)('todo', {
    channelId: kit_1.F.channel('할 일을 올릴 채널', { slash: '채널', hint: '비우면 대시보드와 /할일 목록에서만 봐요' }),
    remind: kit_1.F.int(24, 0, 168, '마감 몇 시간 전에 부르기', { unit: '시간 전', slash: '미리', hint: '0이면 마감 시각에 불러요' }),
}, () => ({ items: [] }));
const find = (guildId, id) => { const t = exports.store.get(guildId).items.find(x => x.id === id); if (!t)
    throw new Error('할 일을 찾지 못했어요. 이미 지워졌을 수 있어요.'); return t; };
const edit = (guildId, id, p) => exports.store.update(guildId, d => { d.items = d.items.map(t => t.id === id ? { ...t, ...p } : t); return d.items.find(t => t.id === id); });
const view = (guildId, t) => ({
    embeds: [(0, kit_1.card)(t.done ? 'ok' : 'info', t.done ? '✅ 끝낸 할 일' : '📝 새 할 일', t.done ? `~~${t.text}~~` : t.text, [['맡은 사람', t.to ? `<@${t.to}>` : '아직 없어요', true], ...(t.due ? [['마감', `${(0, kit_1.stamp)(t.due, 'f')} (${(0, kit_1.stamp)(t.due)})`, true]] : []), ...(t.done ? [['끝낸 사람', `<@${t.doneBy}>`, true]] : [])])],
    components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)(...(t.done ? [(0, kit_1.btn)(`todo:undo:${t.id}`, '다시 열기')] : [(0, kit_1.btn)(`todo:take:${t.id}`, t.to ? '제가 할게요' : '맡을게요', 'blue', { emoji: '🙋' }), (0, kit_1.btn)(`todo:done:${t.id}`, '끝냈어요', 'green', { emoji: '✅' })]))], 'staffroom', guildId), allowedMentions: { parse: [] },
});
const redraw = (guild, t) => t.msgId ? (0, opsShared_1.textChannelOf)(guild, t.channelId)?.messages.edit(t.msgId, view(guild.id, t)).catch(() => { }) : undefined;
async function add(guild, n, by) {
    const ch = (0, opsShared_1.textChannelOf)(guild, exports.store.settings(guild.id).channelId), t = { ...n, id: (0, jsonStore_1.shortId)(), by, at: Date.now(), channelId: ch?.id ?? '', msgId: '', done: 0, doneBy: '', told: false };
    exports.store.update(guild.id, d => { const live = d.items.filter(x => !x.done); if (live.length >= 100)
        throw new Error('끝내지 않은 할 일은 100개까지 둘 수 있어요.'); d.items = [t, ...live, ...d.items.filter(x => x.done).sort((a, b) => b.done - a.done).slice(0, 100)]; });
    if (ch) {
        const m = await ch.send({ ...view(guild.id, t), ...(t.to ? { content: `<@${t.to}>`, allowedMentions: { users: [t.to] } } : {}) }).catch(() => null);
        if (m)
            return edit(guild.id, t.id, { msgId: m.id });
    }
    return t;
}
async function act(guild, id, what, a) {
    const t = find(guild.id, id);
    if (a.id !== t.to)
        (0, shared_1.needAnyStaff)(a);
    let n = t;
    if (what === 'take') {
        if (t.done)
            throw new Error('이미 끝낸 할 일이에요.');
        if (t.to === a.id)
            throw new Error('이미 맡고 있어요.');
        n = edit(guild.id, id, { to: a.id, told: false });
    }
    else if (what === 'done') {
        if (t.done)
            throw new Error('이미 끝낸 할 일이에요.');
        n = edit(guild.id, id, { done: Date.now(), doneBy: a.id, to: t.to || a.id });
    }
    else if (what === 'undo') {
        if (!t.done)
            throw new Error('아직 끝내지 않은 할 일이에요.');
        n = edit(guild.id, id, { done: 0, doneBy: '', told: false });
    }
    return n;
}
async function remove(guild, id, a) {
    const t = find(guild.id, id);
    if (t.by !== a.id && !(0, opsShared_1.isStaff)(a.member, 'logs') && !a.cats?.includes('logs'))
        throw new Error('할 일을 적은 사람이나 이 기능을 맡은 사람만 지울 수 있어요.');
    exports.store.update(guild.id, d => { d.items = d.items.filter(x => x.id !== t.id); });
    if (t.msgId)
        await (0, opsShared_1.textChannelOf)(guild, t.channelId)?.messages.delete(t.msgId).catch(() => { });
    return t;
}
async function tick(guild, now) {
    const s = exports.store.settings(guild.id);
    for (const t of exports.store.get(guild.id).items) {
        if (t.done || t.told || !t.due || now < t.due - s.remind * HOUR)
            continue;
        edit(guild.id, t.id, { told: true });
        const ch = (0, opsShared_1.textChannelOf)(guild, s.channelId) ?? (0, opsShared_1.textChannelOf)(guild, t.channelId);
        await ch?.send({ content: `${t.to ? `<@${t.to}> ` : ''}마감이 ${now >= t.due ? '지났어요' : `${(0, kit_1.stamp)(t.due)}예요`}: ${t.text.slice(0, 200)}${t.to ? '' : '\n아직 맡은 사람이 없어요.'}`, allowedMentions: { users: t.to ? [t.to] : [] } }).catch(() => { });
    }
}
const live = (guildId) => exports.store.get(guildId).items.filter(t => !t.done).sort((a, b) => (a.due || Infinity) - (b.due || Infinity) || a.at - b.at);
const pick = (o, text) => o.setName('할일').setDescription(text).setRequired(true).setAutocomplete(true);
const data = new discord_js_1.SlashCommandBuilder().setName('할일').setDescription('운영진 할 일을 나누고 끝났는지 봐요 (관리진)').setDMPermission(false)
    .addSubcommand(s => s.setName('목록').setDescription('남은 할 일을 봐요').addBooleanOption(o => o.setName('내것만').setDescription('내가 맡은 것만 봐요')))
    .addSubcommand(s => s.setName('추가').setDescription('할 일을 적어요').addStringOption(o => o.setName('내용').setDescription('할 일').setRequired(true).setMaxLength(500)).addUserOption(o => o.setName('담당').setDescription('비우면 아무나 맡을 수 있어요')).addStringOption(o => o.setName('마감').setDescription('예: 내일 20:00, 1-15 18:00')))
    .addSubcommand(s => s.setName('완료').setDescription('할 일을 끝냈어요').addStringOption(o => pick(o, '끝낸 할 일')))
    .addSubcommand(s => s.setName('삭제').setDescription('할 일을 지워요').addStringOption(o => pick(o, '지울 할 일')))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('할 일을 올릴 채널을 정해요'), exports.store.fields));
const command = {
    data,
    autocomplete: async (i) => { const q = String(i.options.getFocused()); await i.respond(live(i.guildId).filter(t => t.text.includes(q)).slice(0, 25).map(t => ({ name: t.text.replace(/\n/g, ' ').slice(0, 100), value: t.id }))); },
    execute: (i) => (0, kit_1.answer)(i, async () => {
        const a = (0, kit_1.actorOf)(i), sub = i.options.getSubcommand(), guild = (0, opsShared_1.managerGuild)(i.guild), o = i.options;
        if (sub === '설정') {
            (0, kit_1.needStaff)(a, 'logs');
            return (0, kit_1.settingsReply)(i, 'todo', exports.store);
        }
        (0, shared_1.needAnyStaff)(a);
        if (sub === '추가') {
            const w = o.getString('마감'), due = w ? (0, announcements_1.parseWhen)(w) : 0;
            if (!Number.isFinite(due))
                throw new Error('마감을 "내일 20:00"이나 "1-15 18:00"처럼 적어 주세요.');
            if (w && due <= Date.now())
                throw new Error('이미 지난 시각이에요.');
            const t = await add(guild, { text: o.getString('내용', true).trim(), to: o.getUser('담당')?.id ?? '', due }, a.id);
            return view(guild.id, t);
        }
        if (sub === '완료') {
            const t = await act(guild, o.getString('할일', true), 'done', a);
            await redraw(guild, t);
            return `끝낸 일로 옮겼어요: ${t.text.slice(0, 200)}`;
        }
        if (sub === '삭제')
            return `지웠어요: ${(await remove(guild, o.getString('할일', true), a)).text.slice(0, 200)}`;
        const l = live(guild.id).filter(t => !o.getBoolean('내것만') || t.to === a.id);
        return { embeds: [(0, kit_1.card)('info', '📝 남은 할 일', l.slice(0, 20).map(t => `• ${t.text.replace(/\n/g, ' ').slice(0, 120)} · ${t.to ? `<@${t.to}>` : '맡을 사람을 찾아요'}${t.due ? ` · ${(0, kit_1.stamp)(t.due)}` : ''}`).join('\n') || '남은 할 일이 없어요.')], components: (0, dashboardLink_1.withDashboard)([], 'staffroom', guild.id) };
    }),
};
exports.todo = {
    id: 'todo', store: exports.store, commands: [command], isOn: () => null,
    interact: async (i, [what, id]) => { await (0, kit_1.answer)(i, async () => view(i.guildId, await act((0, opsShared_1.managerGuild)(i.guild), id, what, (0, kit_1.actorOf)(i))), { update: true }); },
    tick: (client, now) => (0, kit_1.paused)('todo') ? undefined : (0, kit_1.eachGuild)(exports.store, 'manager', client, g => tick(g, now)),
    actions: {
        add: async (c) => { const g = (0, opsShared_1.managerGuild)(c.guild), n = (0, kit_1.readFields)(NEW, c.b, g, (0, kit_1.actorOf)(c), true); await add(g, { text: n.text, to: n.to, due: n.when === 'none' ? 0 : Date.now() + Number(n.when.slice(1)) * 24 * HOUR }, c.userId); },
        set: async (c) => { const g = (0, opsShared_1.managerGuild)(c.guild); await redraw(g, await act(g, String(c.b.id), String(c.b.what), (0, kit_1.actorOf)(c))); }, remove: async (c) => { await remove((0, opsShared_1.managerGuild)(c.guild), c.b.id, (0, kit_1.actorOf)(c)); },
    },
    sections: async (c) => {
        const guild = (0, opsShared_1.managerGuild)(c.guild), all = exports.store.get(guild.id).items, now = Date.now(), open = live(guild.id), done = all.filter(t => t.done).sort((a, b) => b.done - a.done), by = {};
        for (const t of done)
            if (t.doneBy && now - t.done < 30 * 24 * HOUR)
                by[t.doneBy] = (by[t.doneBy] ?? 0) + 1;
        await (0, kit_1.loadPeople)(guild, [...all.flatMap(t => [t.to, t.doneBy]), ...Object.keys(by)]);
        const b = (t, what, label) => ({ label, action: 'todo.set', data: { id: t.id, what } });
        const item = (t) => ({ title: t.text.slice(0, 120), avatar: t.to ? (0, kit_1.avatarOf)(guild, t.to) : null, sub: t.done ? `${(0, kit_1.nameOf)(guild, t.doneBy)} · ${(0, kit_1.kstText)(t.done)}에 끝냄` : `${t.to ? (0, kit_1.nameOf)(guild, t.to) : '맡을 사람을 찾아요'}${t.due ? ` · ${(0, kit_1.kstText)(t.due)}까지` : ''}`, ...(t.text.length > 120 ? { text: t.text } : {}), badge: t.done ? '끝' : t.due && t.due < now ? '마감 지남' : t.to ? '하는 중' : '비어 있음', tone: t.done ? 'off' : t.due && t.due < now ? 'warn' : 'ok', buttons: [...(t.done ? [b(t, 'undo', '다시 열기')] : [...(t.to === c.userId ? [] : [b(t, 'take', '제가 할게요')]), b(t, 'done', '끝냈어요')]), { label: '지우기', tone: 'danger', action: 'todo.remove', data: { id: t.id }, confirm: '이 할 일을 지울까요?', ok: '지웠어요' }] });
        return [
            { kind: 'intro', text: '운영진이 할 일을 적어 나누고, 누가 맡아서 끝냈는지 봐요. 마감이 다가오면 맡은 사람을 불러요.', commands: ['/할일 목록', '/할일 추가'] },
            { kind: 'stats', items: [{ label: '남은 할 일', value: `${open.length}개` }, { label: '맡은 사람이 없는 일', value: `${open.filter(t => !t.to).length}개` }, { label: '마감이 지난 일', value: `${open.filter(t => t.due && t.due < now).length}개` }] },
            { kind: 'form', title: '할 일 적기', fields: (0, kit_1.fieldViews)(NEW, (0, kit_1.defaults)(NEW), guild), action: 'todo.add', button: '더하기', ok: '할 일을 더했어요', fresh: true },
            { kind: 'list', title: '남은 할 일', empty: '남은 할 일이 없어요.', items: open.map(item) }, { kind: 'list', title: '끝낸 할 일', empty: '아직 없어요.', items: done.slice(0, 20).map(item) },
            { kind: 'bars', title: '최근 30일 동안 끝낸 일', empty: '아직 없어요.', items: Object.entries(by).sort((x, y) => y[1] - x[1]).slice(0, 15).map(([id, value]) => ({ label: (0, kit_1.nameOf)(guild, id), value, text: `${value}개` })) },
            (0, kit_1.formSection)('설정', exports.store.fields, exports.store.settings(guild.id), guild, { action: 'todo.save' }),
        ];
    },
};
(0, jsonStore_1.onUserDelete)('운영진 할 일', (guildId, userId) => {
    if (!exports.store.get(guildId).items.some(t => [t.to, t.by, t.doneBy].includes(userId)))
        return false;
    exports.store.update(guildId, d => { d.items = d.items.map(t => ({ ...t, to: t.to === userId ? '' : t.to, by: t.by === userId ? '' : t.by, doneBy: t.doneBy === userId ? '' : t.doneBy })); });
    return true;
});
