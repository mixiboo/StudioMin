"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hall = exports.prevMonth = exports.store = void 0;
exports.rank = rank;
const discord_js_1 = require("discord.js");
const bots_1 = require("../../bots");
const fun_1 = require("../../services/fun");
const opsShared_1 = require("../../services/opsShared");
const playActivity_1 = require("../../services/playActivity");
const playData_1 = require("../../services/playData");
const dashboardLink_1 = require("../../utils/dashboardLink");
const jsonStore_1 = require("../../utils/jsonStore");
const kit_1 = require("../kit");
const stamps_1 = require("../together/stamps");
const KEEP = 24, HOUR = 10;
const KINDS = {
    chat: { name: '채팅왕', emoji: '💬', text: n => `${n.toLocaleString('ko-KR')}번` }, voice: { name: '음성방왕', emoji: '🎙️', text: playActivity_1.minutesText }, checkin: { name: '출석왕', emoji: '📅', text: n => `${n}일` },
};
exports.store = (0, kit_1.featureStore)('hall', {
    channelId: kit_1.F.channel('달마다 결과를 올릴 채널', { slash: '채널', hint: '비우면 올리지 않고 기록만 남겨요. 포인트와 역할도 채널을 정했을 때만 줘요' }),
    reward: kit_1.F.int(300, 0, 100000, '1등이 받는 포인트', { unit: '포인트', slash: '포인트' }),
    roleId: kit_1.F.role('1등에게 줄 역할', { give: true, slash: '역할', hint: '다음 달 1등이 나오면 옮겨 가요' }),
}, () => ({ months: [], done: '', holders: [] }));
const KIND_IDS = Object.keys(KINDS);
const prevMonth = (day) => { const y = Number(day.slice(0, 4)), m = Number(day.slice(5, 7)); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };
exports.prevMonth = prevMonth;
const monthName = (m) => `${m.slice(0, 4)}년 ${Number(m.slice(5))}월`;
function rank(guildId, month) {
    const users = Object.entries((0, playData_1.peekGuild)(guildId)?.users ?? {}), sum = (k) => users.map(([u, x]) => ({ u, n: Object.entries(x.days ?? {}).reduce((t, [d, v]) => t + (d.startsWith(month) ? v[k] : 0), 0) })), top = (x) => x.filter(y => y.n > 0).sort((a, b) => b.n - a.n).slice(0, 15);
    return { voice: top(sum(0)), chat: top(sum(1)), checkin: top(Object.entries(stamps_1.store.get(guildId).days).map(([u, x]) => ({ u, n: x[month]?.length ?? 0 }))) };
}
async function here(guild, all) { const out = {}; for (const k of KIND_IDS) {
    out[k] = [];
    for (const x of all[k]) {
        const m = await guild.members.fetch(x.u).catch(() => null);
        if (m && !m.user.bot)
            out[k].push(x);
        if (out[k].length === 3)
            break;
    }
} return out; }
const lines = (m) => KIND_IDS.filter(k => m.top[k].length).map((k) => [`${KINDS[k].emoji} ${KINDS[k].name}`, m.top[k].map((x, n) => `${['🥇', '🥈', '🥉'][n]} <@${x.u}> ${KINDS[k].text(x.n)}`).join('\n')]);
const skip = new Map();
async function tick(guild, now) {
    const today = (0, kit_1.kstDay)(now), month = (0, exports.prevMonth)(today);
    if (skip.get(guild.id) === month || exports.store.get(guild.id).done >= month || today.endsWith('-01') && (0, kit_1.kstMinutes)(now) < HOUR * 60)
        return;
    skip.set(guild.id, month);
    const m = { month, top: await here(guild, rank(guild.id, month)) };
    if (!KIND_IDS.some(k => m.top[k].length))
        return;
    const s = exports.store.settings(guild.id), old = exports.store.get(guild.id).holders, first = [...new Set(KIND_IDS.map(k => m.top[k][0]?.u).filter(Boolean))];
    exports.store.update(guild.id, d => { d.done = month; d.months = [m, ...d.months.filter(x => x.month !== month)].slice(0, KEEP); });
    const ch = (0, opsShared_1.textChannelOf)(guild, s.channelId);
    if (!ch)
        return;
    if (s.reward)
        for (const k of KIND_IDS)
            if (m.top[k][0])
                (0, fun_1.addPoints)(guild.id, m.top[k][0].u, s.reward, `${monthName(month)} ${KINDS[k].name}`);
    if (s.roleId) {
        for (const u of old.filter(x => !first.includes(x)))
            await (await guild.members.fetch(u).catch(() => null))?.roles.remove(s.roleId, '명예의 전당').catch(() => { });
        for (const u of first)
            await (await guild.members.fetch(u).catch(() => null))?.roles.add(s.roleId, '명예의 전당').catch(() => { });
        exports.store.update(guild.id, d => { d.holders = first; });
    }
    await ch.send({ embeds: [(0, kit_1.card)('pink', `🏆 ${monthName(month)} 명예의 전당`, s.reward ? `1등에게 **${s.reward.toLocaleString('ko-KR')} 포인트**씩 드렸어요. 모두 축하해요.` : '모두 축하해요.', lines(m))], components: (0, dashboardLink_1.withDashboard)([], 'memories', guild.id), allowedMentions: { parse: [] } });
}
const now3 = (guildId) => { const month = (0, kit_1.kstDay)().slice(0, 7), all = rank(guildId, month); return { month, top: Object.fromEntries(KIND_IDS.map(k => [k, all[k].slice(0, 3)])) }; };
const data = new discord_js_1.SlashCommandBuilder().setName('명예의전당').setDescription('달마다 가장 많이 활동한 사람을 봐요').setDMPermission(false)
    .addSubcommand(s => s.setName('보기').setDescription('지난달 1등과 이번 달 순위를 봐요'))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('올릴 채널과 선물을 정해요 (관리진)'), exports.store.fields));
const command = { data, execute: (i) => (0, kit_1.answer)(i, () => {
        const g = i.guildId;
        if (i.options.getSubcommand() === '설정') {
            (0, kit_1.needStaff)((0, kit_1.actorOf)(i), 'play');
            return (0, kit_1.settingsReply)(i, 'hall', exports.store);
        }
        const last = exports.store.get(g).months[0], cur = now3(g);
        return { embeds: [...(last ? [(0, kit_1.card)('pink', `🏆 ${monthName(last.month)} 명예의 전당`, '', lines(last))] : []), (0, kit_1.card)('info', '🏃 이번 달 순위', lines(cur).length ? '다음 달 1일에 이 순위로 뽑아요.' : '아직 기록이 없어요.', lines(cur))], components: (0, dashboardLink_1.withDashboard)([], 'memories', g) };
    }) };
const JOIN = {
    every: 10,
    view: g => { const last = exports.store.get(g.id).months[0], cur = now3(g.id), list = lines(cur); return { embeds: [...(last ? [(0, kit_1.card)('pink', `🏆 ${monthName(last.month)} 명예의 전당`, '', lines(last))] : []), (0, kit_1.card)('info', '🏃 이번 달 순위', list.length ? '다음 달 1일에 이 순위로 뽑아요.' : '아직 기록이 없어요. 채팅, 음성방, 출석으로 함께해 주세요.', list)], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.pbtn)('hall', 'me', '내 기록 보기', '🏃', 'blue'))], 'memories', g.id) }; },
    press: { me: i => (0, kit_1.answer)(i, () => {
            const month = (0, kit_1.kstDay)().slice(0, 7), u = i.user.id, days = Object.entries((0, playData_1.peekGuild)(i.guildId)?.users?.[u]?.days ?? {}).filter(([d]) => d.startsWith(month)), all = rank(i.guildId, month), sum = (k) => days.reduce((t, [, v]) => t + v[k], 0);
            const n = { voice: sum(0), chat: sum(1), checkin: stamps_1.store.get(i.guildId).days[u]?.[month]?.length ?? 0 };
            return (0, kit_1.card)('info', '🏃 이번 달 내 기록', KIND_IDS.map(k => { const at = all[k].findIndex(x => x.u === u); return `${KINDS[k].emoji} ${KINDS[k].text(n[k])}${at >= 0 ? ` · 지금 **${at + 1}위**` : ''}`; }).join('\n'));
        }) },
};
exports.hall = {
    id: 'hall', store: exports.store, panel: JOIN, commands: [command], isOn: () => null,
    tick: (client, now) => (0, kit_1.paused)('hall') ? undefined : (0, kit_1.eachGuild)({ ids: () => [...new Set([...exports.store.ids(), ...client.guilds.cache.keys()])] }, 'member', client, g => tick(g, now)),
    sections: async (c) => {
        const g = (0, bots_1.guildFor)('member', c.guild.id, c.client) ?? c.guild, d = exports.store.get(g.id), cur = now3(g.id), staff = (0, opsShared_1.isStaff)(c.member, 'play');
        await (0, kit_1.loadPeople)(g, [cur, ...d.months].flatMap(m => KIND_IDS.flatMap(k => m.top[k].map(x => x.u))));
        return [
            { kind: 'intro', text: '지난달에 채팅, 음성방, 출석을 가장 많이 한 사람을 달마다 1일에 뽑아요.', commands: ['/명예의전당 보기'], warn: staff && exports.store.settings(g.id).channelId ? (0, kit_1.missingPerms)(g, 'SendMessages', 'EmbedLinks', 'ManageRoles') : [] },
            ...KIND_IDS.map(k => ({ kind: 'bars', title: `${KINDS[k].emoji} 이번 달 ${KINDS[k].name}`, empty: '아직 기록이 없어요.', items: cur.top[k].map(x => ({ label: (0, kit_1.nameOf)(g, x.u), value: x.n, text: KINDS[k].text(x.n), mine: x.u === c.userId })) })),
            { kind: 'list', title: '지난 1등', grid: true, empty: '다음 달 1일부터 쌓여요.', items: d.months.flatMap(m => KIND_IDS.filter(k => m.top[k][0]).map((k) => ({ title: (0, kit_1.nameOf)(g, m.top[k][0].u), avatar: (0, kit_1.avatarOf)(g, m.top[k][0].u), sub: monthName(m.month), text: KINDS[k].text(m.top[k][0].n), badge: `${KINDS[k].emoji} ${KINDS[k].name}`, tone: 'ok' }))) },
            ...(staff ? [(0, kit_1.formSection)('설정', exports.store.fields, exports.store.settings(g.id), g, { action: 'hall.save' })] : []),
        ];
    },
};
(0, jsonStore_1.onUserDelete)('명예의 전당', (guildId, userId) => { const d = exports.store.get(guildId); if (!d.holders.includes(userId) && !d.months.some(m => KIND_IDS.some(k => m.top[k]?.some(x => x.u === userId))))
    return false; exports.store.update(guildId, x => { x.holders = x.holders.filter(u => u !== userId); x.months = x.months.map(m => ({ ...m, top: Object.fromEntries(KIND_IDS.map(k => [k, (m.top[k] ?? []).filter(y => y.u !== userId)])) })); }); return true; });
