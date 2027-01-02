"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.bank = exports.interestOf = exports.store = void 0;
exports.put = put;
exports.take = take;
const discord_js_1 = require("discord.js");
const fun_1 = require("../../services/fun");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const jsonStore_1 = require("../../utils/jsonStore");
const kit_1 = require("../kit");
const DAY = 86400000, LOG_MAX = 10;
exports.store = (0, kit_1.featureStore)('bank', {
    enabled: kit_1.F.toggle(true, '저금통 사용', { slash: '켜기', hint: '끄면 이자가 멈추고 꺼내기만 할 수 있어요' }),
    rate: kit_1.F.int(1, 0, 10, '하루 이자', { unit: '%', slash: '이자' }),
    cap: kit_1.F.int(300, 0, 100000, '한 사람이 하루에 받을 수 있는 이자', { unit: '포인트까지', slash: '이자한도' }),
    max: kit_1.F.int(100000, 100, 100000000, '한 사람이 넣을 수 있는 포인트', { unit: '포인트까지', slash: '저금한도' }),
}, () => ({ box: {} }));
const n = (x) => x.toLocaleString('ko-KR');
const mine = (guildId, userId) => exports.store.get(guildId).box[userId] ?? { bal: 0, low: 0, at: 0, got: 0, log: [] };
const WHAT = { in: '넣었어요', out: '꺼냈어요', interest: '이자가 붙었어요' };
const note = (b, at, v, what) => { b.log = [{ at, n: v, what }, ...b.log].slice(0, LOG_MAX); };
const interestOf = (b, s) => Math.max(0, Math.min(Math.floor(b.low * s.rate / 100), s.cap, s.max - b.bal));
exports.interestOf = interestOf;
function put(guildId, userId, raw, now = Date.now()) {
    const s = exports.store.settings(guildId), v = (0, opsShared_1.intIn)(raw, 1, 100000000, '넣을 포인트'), have = (0, fun_1.funUser)(guildId, userId).points, b = mine(guildId, userId);
    if (!s.enabled)
        throw new Error('이 서버는 저금통을 꺼 두었어요. 꺼내기만 할 수 있어요.');
    if (have < v)
        throw new Error(`포인트가 모자라요. 지금 ${n(have)} 포인트가 있어요.`);
    if (b.bal + v > s.max)
        throw new Error(`저금통에는 ${n(s.max)} 포인트까지 넣을 수 있어요. 지금 ${n(b.bal)} 포인트가 들어 있어요.`);
    (0, fun_1.addPoints)(guildId, userId, -v, '저금통에 넣기');
    exports.store.update(guildId, d => { var _a; const x = (_a = d.box)[userId] ?? (_a[userId] = { bal: 0, low: 0, at: now, got: 0, log: [] }); if (!x.bal) {
        x.at = now;
        x.low = v;
    } x.bal += v; note(x, now, v, 'in'); });
    return v;
}
function take(guildId, userId, raw, now = Date.now()) {
    const b = mine(guildId, userId), v = (0, opsShared_1.intIn)(raw, 1, 100000000, '꺼낼 포인트');
    if (b.bal < v)
        throw new Error(`저금통에는 ${n(b.bal)} 포인트가 들어 있어요.`);
    exports.store.update(guildId, d => { const x = d.box[userId]; x.bal -= v; x.low = Math.min(x.low, x.bal); note(x, now, v, 'out'); });
    (0, fun_1.returnPoints)(guildId, userId, v, '저금통에서 꺼내기');
    return v;
}
function pay(guildId, now) {
    const s = exports.store.settings(guildId);
    if (!s.enabled)
        return;
    const due = Object.entries(exports.store.get(guildId).box).filter(([, b]) => b.bal > 0 && now - b.at >= DAY);
    if (!due.length)
        return;
    exports.store.update(guildId, d => { for (const [id] of due) {
        const x = d.box[id], v = (0, exports.interestOf)(x, s);
        x.at = now;
        if (v) {
            x.bal += v;
            x.got += v;
            note(x, now, v, 'interest');
        }
        x.low = x.bal;
    } });
}
function view(guildId, userId, head = '') {
    const b = mine(guildId, userId), s = exports.store.settings(guildId), next = b.bal && s.enabled && s.rate ? `${(0, kit_1.stamp)(b.at + DAY)} **${n((0, exports.interestOf)(b, s))} 포인트**가 붙어요.` : '포인트를 넣으면 하루마다 이자가 붙어요.';
    return { embeds: [(0, kit_1.card)(head ? 'ok' : 'info', '🐷 내 저금통', `${head ? head + '\n\n' : ''}들어 있는 포인트: **${n(b.bal)}**\n가진 포인트: **${n((0, fun_1.funUser)(guildId, userId).points)}**\n\n${next}`, b.log.length ? [['최근 기록', b.log.slice(0, 5).map(x => `${(0, kit_1.stamp)(x.at)} ${n(x.n)} 포인트 ${WHAT[x.what]}`).join('\n')]] : [])], components: (0, dashboardLink_1.withDashboard)([], 'together', guildId) };
}
const data = new discord_js_1.SlashCommandBuilder().setName('저금통').setDescription('포인트를 넣어 두면 하루마다 이자가 붙어요').setDMPermission(false)
    .addSubcommand(s => s.setName('보기').setDescription('내 저금통을 봐요'))
    .addSubcommand(s => s.setName('넣기').setDescription('포인트를 넣어요').addIntegerOption(o => o.setName('포인트').setDescription('넣을 포인트').setRequired(true).setMinValue(1)))
    .addSubcommand(s => s.setName('꺼내기').setDescription('포인트를 꺼내요').addIntegerOption(o => o.setName('포인트').setDescription('꺼낼 포인트').setRequired(true).setMinValue(1)))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('이자와 한도를 정해요 (관리진)'), exports.store.fields));
const command = {
    data,
    execute: (i) => (0, kit_1.answer)(i, () => {
        const sub = i.options.getSubcommand(), g = i.guildId, u = i.user.id;
        if (sub === '설정') {
            (0, kit_1.needStaff)((0, kit_1.actorOf)(i), 'fun');
            return (0, kit_1.settingsReply)(i, 'bank', exports.store);
        }
        if (sub === '넣기')
            return view(g, u, `**${n(put(g, u, i.options.getInteger('포인트', true)))} 포인트**를 넣었어요.`);
        if (sub === '꺼내기')
            return view(g, u, `**${n(take(g, u, i.options.getInteger('포인트', true)))} 포인트**를 꺼냈어요.`);
        return view(g, u);
    }),
};
const amount = (label, hint) => ({ amount: kit_1.F.int(100, 1, 100000000, label, { hint }) });
const JOIN = {
    view: g => { const s = exports.store.settings(g.id); return { embeds: [(0, kit_1.card)('info', '🐷 포인트 저금통', s.enabled ? `포인트를 넣어 두면 하루마다 **${s.rate}%** 이자가 붙어요. 언제든 꺼낼 수 있어요.` : '지금은 저금통을 꺼 두어서 꺼내기만 할 수 있어요.')], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)(...(s.enabled ? [(0, kit_1.pbtn)('bank', 'put', '넣기', '📥', 'blue')] : []), (0, kit_1.pbtn)('bank', 'take', '꺼내기', '📤'), (0, kit_1.pbtn)('bank', 'mine', '내 저금통 보기', '🐷'))], 'together', g.id) }; },
    press: {
        put: i => i.showModal((0, kit_1.modal)((0, kit_1.panelId)('bank', 'putin'), '저금통에 넣기', [{ id: 'n', label: '넣을 포인트', max: 9, ph: `지금 ${n((0, fun_1.funUser)(i.guildId, i.user.id).points)} 포인트가 있어요` }])),
        take: i => i.showModal((0, kit_1.modal)((0, kit_1.panelId)('bank', 'takeout'), '저금통에서 꺼내기', [{ id: 'n', label: '꺼낼 포인트', max: 9, ph: `${n(mine(i.guildId, i.user.id).bal)} 포인트가 들어 있어요` }])),
        putin: i => (0, kit_1.answer)(i, () => view(i.guildId, i.user.id, `**${n(put(i.guildId, i.user.id, i.fields.getTextInputValue('n')))} 포인트**를 넣었어요.`)),
        takeout: i => (0, kit_1.answer)(i, () => view(i.guildId, i.user.id, `**${n(take(i.guildId, i.user.id, i.fields.getTextInputValue('n')))} 포인트**를 꺼냈어요.`)),
        mine: i => (0, kit_1.answer)(i, () => view(i.guildId, i.user.id)),
    },
};
exports.bank = {
    id: 'bank', store: exports.store, panel: JOIN, commands: [command],
    tick: (_c, now) => { if (!(0, kit_1.paused)('bank'))
        for (const id of exports.store.ids())
            pay(id, now); },
    userActions: { put: c => ({ toast: `${n(put(c.guild.id, c.userId, c.b.amount))} 포인트를 넣었어요.` }), take: c => ({ toast: `${n(take(c.guild.id, c.userId, c.b.amount))} 포인트를 꺼냈어요.` }) },
    sections: c => {
        const g = c.guild.id, s = exports.store.settings(g), b = mine(g, c.userId), have = (0, fun_1.funUser)(g, c.userId).points;
        return [
            { kind: 'intro', on: s.enabled, text: `포인트를 넣어 두면 하루마다 이자 ${s.rate}%가 붙어요. 언제든 꺼낼 수 있어요.`, commands: ['/저금통 넣기', '/저금통 꺼내기'] },
            { kind: 'stats', items: [{ label: '저금통', value: n(b.bal), hint: `${n(s.max)}까지 넣을 수 있어요` }, { label: '다음 이자', value: b.bal && s.enabled ? n((0, exports.interestOf)(b, s)) : '-', hint: b.bal && s.enabled ? (0, kit_1.kstText)(b.at + DAY) : '넣고 하루 뒤부터' }, { label: '지금까지 받은 이자', value: n(b.got) }] },
            { kind: 'form', title: '넣기', action: 'bank.put', button: '넣기', fresh: true, fields: (0, kit_1.fieldViews)(amount('넣을 포인트', `지금 ${n(have)} 포인트가 있어요`), {}, c.guild) },
            ...(b.bal ? [{ kind: 'form', title: '꺼내기', action: 'bank.take', button: '꺼내기', fresh: true, fields: (0, kit_1.fieldViews)(amount('꺼낼 포인트', `${n(b.bal)} 포인트까지 꺼낼 수 있어요`), { amount: b.bal }, c.guild) }] : []),
            { kind: 'list', title: '최근 기록', empty: '아직 없어요.', items: b.log.map(x => ({ title: `${n(x.n)} 포인트`, sub: (0, kit_1.kstText)(x.at), badge: WHAT[x.what], tone: x.what === 'interest' ? 'ok' : 'off' })) },
            { kind: 'note', title: '이자는 어떻게 계산해요?', text: '하루 내내 들어 있던 금액으로 계산해요. 새로 넣은 포인트는 다음 이자부터 들어가요. 저금통에 든 포인트는 포인트 순위에 나오지 않아요.' },
            ...((0, opsShared_1.isStaff)(c.member, 'fun') ? [(0, kit_1.formSection)('서버 설정', exports.store.fields, s, c.guild, { action: 'bank.save' })] : []),
        ];
    },
};
(0, jsonStore_1.onUserDelete)('저금통', (guildId, userId) => { if (!exports.store.get(guildId).box[userId])
    return false; exports.store.update(guildId, d => { (0, jsonStore_1.dropKey)(d.box, userId); }); return true; });
