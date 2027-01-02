"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dday = exports.store = void 0;
exports.readDay = readDay;
exports.count = count;
exports.news = news;
const discord_js_1 = require("discord.js");
const bots_1 = require("../../bots");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const jsonStore_1 = require("../../utils/jsonStore");
const kit_1 = require("../kit");
const DAY = 86400000, MAX = 20;
const KINDS = { until: '그날까지 세기', yearly: '해마다 오는 날', since: '그날부터 며칠째인지 세기' };
exports.store = (0, kit_1.featureStore)('dday', {
    channelId: kit_1.F.channel('그날 알림을 올릴 채널', { slash: '채널', hint: '비우면 알리지 않아요' }), time: kit_1.F.time('09:00', '알리는 시각'),
    early: kit_1.F.toggle(true, '7일 전과 하루 전에도 알리기', { slash: '미리알림' }),
}, () => ({ days: [], told: '', board: null }));
const memberGuild = (g) => (0, bots_1.guildFor)('member', g.id, g.client) ?? g;
const at = (d) => Date.parse(d + 'T00:00:00Z'), diff = (a, b) => Math.round((at(a) - at(b)) / DAY);
const real = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(at(d)) && new Date(at(d)).toISOString().slice(0, 10) === d;
function readDay(raw, today = (0, kit_1.kstDay)()) {
    const m = String(raw ?? '').trim().match(/^(?:(\d{4})[-./년]\s?)?(\d{1,2})[-./월]\s?(\d{1,2})일?$/), pad = (x) => x.padStart(2, '0');
    if (!m)
        throw new Error('날짜를 2027-12-25나 12-25처럼 적어 주세요.');
    const tail = `${pad(m[2])}-${pad(m[3])}`;
    if (m[1]) {
        if (!real(`${m[1]}-${tail}`))
            throw new Error('달력에 없는 날짜예요.');
        return `${m[1]}-${tail}`;
    }
    for (let y = Number(today.slice(0, 4)), k = 0; k < 9; k++) {
        const d = `${y + k}-${tail}`;
        if (real(d) && d >= today)
            return d;
    }
    throw new Error('달력에 없는 날짜예요.');
}
const nextYearly = (date, today) => { for (let y = Number(today.slice(0, 4));; y++) {
    let d = `${y}-${date.slice(5)}`;
    if (!real(d))
        d = `${y}-02-28`;
    if (d >= today)
        return d;
} };
function count(d, today = (0, kit_1.kstDay)()) { if (d.kind === 'since')
    return { left: null, nth: diff(today, d.date) + 1 }; return { left: diff(d.kind === 'yearly' ? nextYearly(d.date, today) : d.date, today), nth: null }; }
const label = (d, today = (0, kit_1.kstDay)()) => { const c = count(d, today); return c.nth !== null ? c.nth > 0 ? `${c.nth.toLocaleString('ko-KR')}일째` : `D-${1 - c.nth}` : c.left === 0 ? 'D-DAY' : c.left > 0 ? `D-${c.left}` : `D+${-c.left}`; };
const sorted = (guildId, today = (0, kit_1.kstDay)()) => { const k = (d) => { const c = count(d, today); return c.left === null ? 1e6 : c.left < 0 ? 2e6 : c.left; }; return [...exports.store.get(guildId).days].sort((a, b) => k(a) - k(b)); };
const listCard = (guildId) => (0, kit_1.card)('info', '📆 우리 서버 디데이', sorted(guildId).map(d => `**${label(d)}** · ${d.name} (${d.kind === 'yearly' ? d.date.slice(5) : d.date})`).join('\n') || '아직 적어 둔 날이 없어요.');
function news(d, today, early) {
    const c = count(d, today);
    if (c.nth !== null) {
        const years = Number(today.slice(0, 4)) - Number(d.date.slice(0, 4));
        if (years > 0 && nextYearly(d.date, today) === today)
            return `**${d.name}** ${years}주년이에요.`;
        return c.nth > 0 && c.nth % 100 === 0 ? `**${d.name}** ${c.nth.toLocaleString('ko-KR')}일째예요.` : null;
    }
    return c.left === 0 ? `기다리던 **${d.name}** 날이 왔어요.` : early && (c.left === 7 || c.left === 1) ? `**${d.name}**까지 ${c.left === 1 ? '하루' : '7일'} 남았어요.` : null;
}
async function drawBoard(guild, today = (0, kit_1.kstDay)()) { const b = exports.store.get(guild.id).board; if (!b)
    return; const ok = await (0, opsShared_1.textChannelOf)(guild, b.channelId)?.messages.edit(b.msgId, { embeds: [listCard(guild.id)], components: (0, dashboardLink_1.withDashboard)([], 'memories', guild.id) }).then(() => true, (e) => e?.code !== 10008); exports.store.update(guild.id, d => { d.board = ok ? { ...b, day: today } : null; }); }
async function tick(guild, now) {
    const d = exports.store.get(guild.id), today = (0, kit_1.kstDay)(now), s = exports.store.settings(guild.id);
    if (d.board && d.board.day !== today)
        await drawBoard(guild, today);
    if (d.told === today || (0, kit_1.kstMinutes)(now) < Number(s.time.slice(0, 2)) * 60 + Number(s.time.slice(3)))
        return;
    exports.store.update(guild.id, x => { x.told = today; });
    const say = d.days.map(x => news(x, today, s.early)).filter(Boolean);
    if (say.length)
        await (0, opsShared_1.textChannelOf)(guild, s.channelId)?.send({ embeds: [(0, kit_1.card)('pink', '📆 오늘의 디데이', say.join('\n'))], components: (0, dashboardLink_1.withDashboard)([], 'memories', guild.id) });
}
async function add(g, name, date, kind) {
    const n = String(name ?? '').trim(), k = (Object.prototype.hasOwnProperty.call(KINDS, String(kind)) ? kind : 'until');
    if (!n || n.length > 40)
        throw new Error('이름은 1~40자로 적어 주세요.');
    if (k === 'since' && !/^\d{4}/.test(String(date).trim()))
        throw new Error('시작한 날은 2026-12-07처럼 해까지 적어 주세요.');
    const d = { id: (0, jsonStore_1.shortId)(), name: n, date: readDay(date), kind: k };
    exports.store.update(g.id, x => { if (x.days.length >= MAX)
        throw new Error(`디데이는 ${MAX}개까지 적을 수 있어요.`); x.days.push(d); });
    await drawBoard(memberGuild(g));
    return d;
}
async function drop(g, id) { const d = exports.store.get(g.id).days.find(x => x.id === id); if (!d)
    throw new Error('이미 지운 날이에요.'); exports.store.update(g.id, x => { x.days = x.days.filter(y => y.id !== id); }); await drawBoard(memberGuild(g)); return d; }
async function post(g, a, channelId) {
    const guild = memberGuild(g), ch = (0, opsShared_1.textChannelOf)(guild, String(channelId ?? ''));
    if (!ch)
        throw new Error('날짜판을 올릴 채팅 채널을 골라주세요.');
    (0, opsShared_1.needPermIn)(a, ch, discord_js_1.PermissionFlagsBits.SendMessages, '메시지 보내기', ['play']);
    const old = exports.store.get(guild.id).board;
    const m = await ch.send({ embeds: [listCard(guild.id)], components: (0, dashboardLink_1.withDashboard)([], 'memories', guild.id) });
    exports.store.update(guild.id, d => { d.board = { channelId: ch.id, msgId: m.id, day: (0, kit_1.kstDay)() }; });
    if (old)
        await (0, opsShared_1.textChannelOf)(guild, old.channelId)?.messages.delete(old.msgId).catch(() => { });
}
const data = new discord_js_1.SlashCommandBuilder().setName('디데이').setDescription('우리 서버가 기다리는 날을 세요').setDMPermission(false)
    .addSubcommand(s => s.setName('목록').setDescription('적어 둔 날을 모두 봐요'))
    .addSubcommand(s => s.setName('추가').setDescription('날을 더해요 (관리진)').addStringOption(o => o.setName('이름').setDescription('예: 서버 1주년').setRequired(true).setMaxLength(40)).addStringOption(o => o.setName('날짜').setDescription('2027-12-25 또는 12-25').setRequired(true).setMaxLength(20)).addStringOption(o => o.setName('종류').setDescription('비우면 그날까지 세요').addChoices(...Object.entries(KINDS).map(([value, name]) => ({ name, value })))))
    .addSubcommand(s => s.setName('지우기').setDescription('날을 지워요 (관리진)').addStringOption(o => o.setName('디데이').setDescription('지울 날').setRequired(true).setAutocomplete(true)))
    .addSubcommand(s => s.setName('날짜판').setDescription('날마다 바뀌는 날짜판을 이 채널에 올려요 (관리진)'))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('알림 채널을 정해요 (관리진)'), exports.store.fields));
const command = {
    data, autocomplete: async (i) => { const q = String(i.options.getFocused()); await i.respond(exports.store.get(i.guildId).days.filter(d => d.name.includes(q)).slice(0, 25).map(d => ({ name: `${d.name} (${label(d)})`, value: d.id }))); },
    execute: (i) => (0, kit_1.answer)(i, async () => {
        const sub = i.options.getSubcommand(), g = i.guild, a = (0, kit_1.actorOf)(i);
        if (sub === '목록')
            return { embeds: [listCard(g.id)], components: (0, dashboardLink_1.withDashboard)([], 'memories', g.id) };
        (0, kit_1.needStaff)(a, 'play');
        if (sub === '설정')
            return (0, kit_1.settingsReply)(i, 'dday', exports.store);
        if (sub === '날짜판') {
            await post(g, a, i.channelId);
            return '날짜판을 올렸어요. 날마다 저절로 바뀌어요.';
        }
        if (sub === '지우기')
            return `**${(await drop(g, i.options.getString('디데이', true))).name}** 디데이를 지웠어요.`;
        const d = await add(g, i.options.getString('이름', true), i.options.getString('날짜', true), i.options.getString('종류'));
        return `**${d.name}** 디데이를 더했어요. 오늘은 **${label(d)}**예요.`;
    }),
};
const NEW = { name: kit_1.F.text('', 40, '이름', { min: 1, ph: '예: 서버 1주년' }), date: kit_1.F.text('', 20, '날짜', { min: 3, ph: '2027-12-25 또는 12-25' }), kind: kit_1.F.select('until', KINDS, '어떻게 셀까요') };
const JOIN = {
    view: g => ({ embeds: [listCard(g.id)], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.pbtn)('dday', 'add', '날 더하기 (관리진)', '➕'))], 'memories', g.id) }),
    press: {
        add: i => { try {
            (0, kit_1.needStaff)((0, kit_1.actorOf)(i), 'play');
        }
        catch (e) {
            return (0, kit_1.answer)(i, () => { throw e; });
        } return i.showModal((0, kit_1.modal)((0, kit_1.panelId)('dday', 'save'), '디데이 더하기', [{ id: 'name', label: '이름', max: 40, ph: '예: 서버 1주년' }, { id: 'date', label: '날짜', max: 20, ph: '2027-12-25 또는 12-25' }])); },
        save: i => (0, kit_1.answer)(i, async () => { (0, kit_1.needStaff)((0, kit_1.actorOf)(i), 'play'); const d = await add(i.guild, i.fields.getTextInputValue('name'), i.fields.getTextInputValue('date'), 'until'); return `**${d.name}** 디데이를 더했어요. 오늘은 **${label(d)}**예요.`; }),
    },
    placed: async (g) => { const old = exports.store.get(g.id).board; if (!old)
        return; exports.store.update(g.id, d => { d.board = null; }); await (0, opsShared_1.textChannelOf)(g, old.channelId)?.messages.delete(old.msgId).catch(() => { }); },
};
exports.dday = {
    id: 'dday', store: exports.store, panel: JOIN, commands: [command], isOn: () => null,
    tick: (client, now) => (0, kit_1.paused)('dday') ? undefined : (0, kit_1.eachGuild)(exports.store, 'member', client, g => tick(g, now)),
    actions: { add: async (c) => { await add(c.guild, c.b.name, c.b.date, c.b.kind); }, drop: async (c) => { await drop(c.guild, c.b.id); }, board: async (c) => { await post(c.guild, (0, kit_1.actorOf)(c), c.b.channelId); } },
    sections: c => {
        const g = c.guild.id, staff = (0, opsShared_1.isStaff)(c.member, 'play'), s = exports.store.settings(g);
        return [
            { kind: 'intro', text: '기다리는 날, 해마다 오는 날, 시작한 날을 적어 두면 며칠 남았는지 세어 드려요.', commands: ['/디데이 목록', '/디데이 추가'], warn: staff && s.channelId ? (0, kit_1.missingPerms)(c.guild, 'SendMessages', 'EmbedLinks') : [] },
            { kind: 'list', title: '우리 서버 디데이', empty: '아직 적어 둔 날이 없어요.', items: sorted(g).map((d) => ({ title: d.name, sub: `${d.kind === 'yearly' ? `해마다 ${d.date.slice(5)}` : d.date} · ${KINDS[d.kind]}`, badge: label(d), tone: count(d).left === 0 ? 'ok' : 'off', buttons: staff ? [{ label: '지우기', tone: 'danger', action: 'dday.drop', data: { id: d.id }, confirm: '이 디데이를 지울까요?', ok: '지웠어요' }] : [] })) },
            ...(staff ? [{ kind: 'form', title: '날 더하기', fields: (0, kit_1.fieldViews)(NEW, {}, c.guild), action: 'dday.add', button: '더하기', ok: '더했어요', fresh: true }, (0, kit_1.formSection)('알림 설정', exports.store.fields, s, c.guild, { action: 'dday.save' })] : []),
        ];
    },
};
