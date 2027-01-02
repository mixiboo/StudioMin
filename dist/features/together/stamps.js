"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.stamps = exports.badgeName = exports.store = void 0;
exports.stamp = stamp;
exports.calendar = calendar;
const discord_js_1 = require("discord.js");
const fun_1 = require("../../services/fun");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const jsonStore_1 = require("../../utils/jsonStore");
const kit_1 = require("../kit");
const MONTH_BADGE = ['❄️ 눈꽃', '💌 러브레터', '🌱 새싹', '🌸 벚꽃', '🎈 풍선', '☔ 장마', '🌊 파도', '🍉 수박', '🌾 들판', '🍁 단풍', '🍂 낙엽', '🎄 트리'], KEEP = 12;
exports.store = (0, kit_1.featureStore)('stamps', {
    need: kit_1.F.int(20, 3, 28, '한정 뱃지에 필요한 도장', { unit: '개', slash: '도장' }),
    reward: kit_1.F.int(300, 0, 100000, '뱃지와 함께 줄 포인트', { unit: '포인트', slash: '포인트' }),
}, () => ({ days: {}, badges: {} }));
const badgeName = (month) => `${MONTH_BADGE[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}.${Number(month.slice(5))}`;
exports.badgeName = badgeName;
const DAY = 86400000, dayBefore = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') - k * DAY).toISOString().slice(0, 10);
function stamp(guildId, userId) {
    const u = (0, fun_1.funUser)(guildId, userId), today = u.lastCheckin;
    if (!today)
        return;
    const s = exports.store.settings(guildId), month = today.slice(0, 7);
    let won = false;
    exports.store.update(guildId, d => {
        var _a, _b;
        const mine = (_a = d.days)[userId] ?? (_a[userId] = {}), put = (x) => { var _a; const m = mine[_a = x.slice(0, 7)] ?? (mine[_a] = []), n = Number(x.slice(8)); if (!m.includes(n))
            m.push(n); };
        if (!Object.keys(mine).length)
            for (let k = 1; k < Math.min(u.streak, 62); k++)
                put(dayBefore(today, k));
        put(today);
        d.days[userId] = Object.fromEntries(Object.entries(mine).sort((a, b) => b[0].localeCompare(a[0])).slice(0, KEEP));
        const b = (_b = d.badges)[userId] ?? (_b[userId] = []);
        if (mine[month].length >= s.need && !b.includes(month)) {
            b.push(month);
            won = true;
        }
        if (!b.length)
            delete d.badges[userId];
    });
    if (won) {
        (0, fun_1.giveTitle)(guildId, userId, (0, exports.badgeName)(month));
        if (s.reward)
            (0, fun_1.addPoints)(guildId, userId, s.reward, `${Number(month.slice(5))}월 출석 도장`);
    }
}
(0, fun_1.onFun)((event, guildId, userId) => { if (event === 'checkin' && !(0, kit_1.paused)('stamps'))
    stamp(guildId, userId); });
function weeks(month) { const first = new Date(month + '-01T00:00:00Z').getUTCDay(), last = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate(), cells = [...Array(first).fill(0), ...Array.from({ length: last }, (_, k) => k + 1)]; while (cells.length % 7)
    cells.push(0); return Array.from({ length: cells.length / 7 }, (_, k) => cells.slice(k * 7, k * 7 + 7)); }
const daysOf = (guildId, userId, month) => exports.store.get(guildId).days[userId]?.[month] ?? [];
function calendar(guildId, userId, month = (0, kit_1.kstDay)().slice(0, 7)) {
    const got = daysOf(guildId, userId, month);
    return ['일 월 화 수 목 금 토'.split(' ').join('  '), ...weeks(month).map(w => w.map(d => !d ? '   ' : got.includes(d) ? ' ● ' : String(d).padStart(2) + ' ').join(' '))].join('\n');
}
function progress(guildId, userId, month) { const s = exports.store.settings(guildId), n = daysOf(guildId, userId, month).length, name = (0, exports.badgeName)(month); return n >= s.need ? `도장 **${n}개**를 모아서 **${name}** 뱃지를 받았어요.` : `도장 **${n}개** · ${s.need - n}개 더 모으면 **${name}** 뱃지${s.reward ? `와 ${s.reward.toLocaleString('ko-KR')} 포인트` : ''}를 받아요.`; }
function view(guildId, userId, month) {
    const now = month === (0, kit_1.kstDay)().slice(0, 7), mine = exports.store.get(guildId).badges[userId] ?? [];
    return { embeds: [(0, kit_1.card)('info', `📅 ${Number(month.slice(5))}월 출석 달력`, `\`\`\`\n${calendar(guildId, userId, month)}\n\`\`\`\n${progress(guildId, userId, month)}`, mine.length ? [['모은 한정 뱃지', mine.slice(-12).map(exports.badgeName).join(' · ')]] : [])], components: (0, dashboardLink_1.withDashboard)(now && !(0, fun_1.checkedInToday)(guildId, userId) ? [(0, kit_1.row)((0, kit_1.btn)('stamps:go', '오늘 출석하기', 'blue'))] : [], 'together', guildId) };
}
const readMonth = (v) => { const now = (0, kit_1.kstDay)(), y = Number(now.slice(0, 4)), m = Number(now.slice(5, 7)); if (!v)
    return now.slice(0, 7); return `${v > m ? y - 1 : y}-${String(v).padStart(2, '0')}`; };
const data = new discord_js_1.SlashCommandBuilder().setName('출석달력').setDescription('출석 도장을 모아 그달에만 나오는 뱃지를 받아요').setDMPermission(false)
    .addSubcommand(s => s.setName('보기').setDescription('내 출석 달력을 봐요').addIntegerOption(o => o.setName('월').setDescription('비우면 이번 달').setMinValue(1).setMaxValue(12)))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('필요한 도장과 포인트를 정해요 (관리진)'), exports.store.fields));
const command = { data, execute: (i) => (0, kit_1.answer)(i, () => { if (i.options.getSubcommand() === '설정') {
        (0, kit_1.needStaff)((0, kit_1.actorOf)(i), 'fun');
        return (0, kit_1.settingsReply)(i, 'stamps', exports.store);
    } return view(i.guildId, i.user.id, readMonth(i.options.getInteger('월'))); }) };
const go = (guildId, userId) => { const r = (0, fun_1.checkin)(guildId, userId); if (r.already)
    throw new Error('오늘은 이미 출석했어요. 내일 또 만나요.'); return r; };
const JOIN = {
    view: g => { const s = exports.store.settings(g.id), m = (0, kit_1.kstDay)().slice(0, 7); return { embeds: [(0, kit_1.card)('info', `📅 ${Number(m.slice(5))}월 출석 달력`, `출석할 때마다 도장이 찍혀요. 이번 달에 **${s.need}개**를 모으면 **${(0, exports.badgeName)(m)}** 뱃지${s.reward ? `와 ${s.reward.toLocaleString('ko-KR')} 포인트` : ''}를 드려요.`)], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.pbtn)('stamps', 'go', '오늘 출석하기', '✅', 'blue'), (0, kit_1.pbtn)('stamps', 'mine', '내 달력 보기', '📅'))], 'together', g.id) }; },
    press: { go: i => (0, kit_1.answer)(i, () => { go(i.guildId, i.user.id); return view(i.guildId, i.user.id, (0, kit_1.kstDay)().slice(0, 7)); }), mine: i => (0, kit_1.answer)(i, () => view(i.guildId, i.user.id, (0, kit_1.kstDay)().slice(0, 7))) },
};
exports.stamps = {
    id: 'stamps', store: exports.store, panel: JOIN, commands: [command], isOn: () => null,
    interact: i => (0, kit_1.answer)(i, () => { go(i.guildId, i.user.id); return view(i.guildId, i.user.id, (0, kit_1.kstDay)().slice(0, 7)); }, { update: true }),
    userActions: { go: c => ({ toast: `출석했어요. ${go(c.guild.id, c.userId).gained.toLocaleString('ko-KR')} 포인트를 받았어요.` }) },
    sections: async (c) => {
        const id = c.guild.id, month = (0, kit_1.kstDay)().slice(0, 7), got = daysOf(id, c.userId, month), d = exports.store.get(id), s = exports.store.settings(id), today = (0, fun_1.checkedInToday)(id, c.userId);
        const top = Object.entries(d.days).map(([u, m]) => [u, m[month]?.length ?? 0]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 10);
        await (0, kit_1.loadPeople)(c.guild, top.map(x => x[0]));
        return [
            { kind: 'intro', text: `한 달에 도장 ${s.need}개를 모으면 그달에만 나오는 뱃지를 받아요. 받은 뱃지는 칭호로 달 수 있어요.`, commands: ['/출석달력 보기'], buttons: today ? [] : [{ label: '오늘 출석하기', tone: 'primary', action: 'stamps.go' }] },
            { kind: 'table', title: `${Number(month.slice(5))}월 달력`, note: progress(id, c.userId, month).replace(/\*\*/g, ''), head: '일월화수목금토'.split(''), rows: weeks(month).map(w => w.map(x => !x ? '' : got.includes(x) ? '✅' : String(x))), empty: '' },
            { kind: 'list', title: '모은 한정 뱃지', grid: true, empty: '아직 없어요.', items: (d.badges[c.userId] ?? []).slice().reverse().map(m => ({ title: (0, exports.badgeName)(m), sub: `${m.slice(0, 4)}년 ${Number(m.slice(5))}월`, buttons: [{ label: '칭호로 달기', go: 'shop' }] })) },
            { kind: 'bars', title: '이번 달에 도장이 많은 멤버', empty: '아직 없어요.', items: top.map(([u, value]) => ({ label: (0, kit_1.nameOf)(c.guild, u), value, text: `${value}개`, mine: u === c.userId })) },
            ...((0, opsShared_1.isStaff)(c.member, 'fun') ? [(0, kit_1.formSection)('서버 설정', exports.store.fields, s, c.guild, { action: 'stamps.save' })] : []),
        ];
    },
};
(0, jsonStore_1.onUserDelete)('출석 달력', (guildId, userId) => { const d = exports.store.get(guildId); if (!d.days[userId] && !d.badges[userId])
    return false; exports.store.update(guildId, x => { (0, jsonStore_1.dropKey)(x.days, userId); (0, jsonStore_1.dropKey)(x.badges, userId); }); return true; });
