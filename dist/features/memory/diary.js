"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.diary = exports.store = void 0;
exports.write = write;
exports.flashback = flashback;
exports.streak = streak;
const discord_js_1 = require("discord.js");
const dashboardLink_1 = require("../../utils/dashboardLink");
const jsonStore_1 = require("../../utils/jsonStore");
const kit_1 = require("../kit");
const KEEP = 730, LINE = 300;
const MOODS = { good: '😊 좋았어요', fun: '🤩 신났어요', calm: '😌 편안했어요', soso: '😐 그저 그랬어요', tired: '😴 피곤했어요', sad: '😢 슬펐어요', angry: '😤 화났어요' };
exports.store = (0, kit_1.featureStore)('diary', {}, () => ({ books: {} }));
const book = (guildId, userId) => exports.store.get(guildId).books[userId] ?? {};
const nice = (day) => `${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일`, face = (l) => MOODS[l.m].split(' ')[0];
function write(guildId, userId, raw, mood, day = (0, kit_1.kstDay)()) {
    const t = String(raw ?? '').trim();
    if (!t || t.length > LINE)
        throw new Error(`일기는 1~${LINE}자로 적어 주세요.`);
    const m = (Object.prototype.hasOwnProperty.call(MOODS, String(mood)) ? mood : 'good');
    return exports.store.update(guildId, d => { const b = d.books[userId] ?? {}, again = !!b[day]; b[day] = { t, m }; d.books[userId] = Object.fromEntries(Object.entries(b).sort((x, y) => y[0].localeCompare(x[0])).slice(0, KEEP)); return again; });
}
function drop(guildId, userId, day) { if (!Object.prototype.hasOwnProperty.call(book(guildId, userId), String(day)))
    throw new Error('그날 쓴 일기가 없어요.'); exports.store.update(guildId, d => { delete d.books[userId][String(day)]; if (!Object.keys(d.books[userId]).length)
    delete d.books[userId]; }); }
function flashback(guildId, userId, today = (0, kit_1.kstDay)()) {
    const b = book(guildId, userId), y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)), month = `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, '0')}-${today.slice(8)}`;
    return [[month, '한 달 전'], [`${y - 1}-${today.slice(5)}`, '1년 전'], [`${y - 2}-${today.slice(5)}`, '2년 전']].filter(([d]) => b[d]).map(([d, when]) => ({ when, ...b[d] }));
}
function streak(guildId, userId, today = (0, kit_1.kstDay)()) { const b = book(guildId, userId), at = (k) => new Date(Date.parse(today + 'T00:00:00Z') - k * 86400000).toISOString().slice(0, 10); let n = 0, k = b[today] ? 0 : 1; while (b[at(k)]) {
    n++;
    k++;
} return n; }
const monthOf = (guildId, userId, month) => Object.entries(book(guildId, userId)).filter(([d]) => d.startsWith(month)).sort((a, b) => b[0].localeCompare(a[0]));
const readMonth = (v) => { const now = (0, kit_1.kstDay)(), y = Number(now.slice(0, 4)); return v ? `${v > Number(now.slice(5, 7)) ? y - 1 : y}-${String(v).padStart(2, '0')}` : now.slice(0, 7); };
function view(guildId, userId, month) {
    const list = monthOf(guildId, userId, month);
    let text = '';
    for (const [d, l] of list) {
        const s = `**${Number(d.slice(8))}일** ${face(l)} ${l.t}\n`;
        if (text.length + s.length > 3800) {
            text += '-# 나머지는 대시보드에서 볼 수 있어요.';
            break;
        }
        text += s;
    }
    const back = flashback(guildId, userId);
    return { embeds: [(0, kit_1.card)('pink', `📔 ${Number(month.slice(5))}월 한 줄 일기`, text || '이달에 쓴 일기가 없어요.', back.map(x => [`${x.when} 오늘`, `${face(x)} ${x.t}`]))], components: (0, dashboardLink_1.withDashboard)([], 'memories', guildId) };
}
const data = new discord_js_1.SlashCommandBuilder().setName('일기').setDescription('하루에 한 줄, 나만 보는 일기를 써요').setDMPermission(false)
    .addSubcommand(s => s.setName('쓰기').setDescription('오늘 일기를 써요. 또 쓰면 고쳐져요').addStringOption(o => o.setName('한줄').setDescription('오늘은 어땠나요').setRequired(true).setMaxLength(LINE)).addStringOption(o => o.setName('기분').setDescription('비우면 좋았어요').addChoices(...Object.entries(MOODS).map(([value, name]) => ({ name, value })))))
    .addSubcommand(s => s.setName('보기').setDescription('내 일기를 달마다 모아 봐요').addIntegerOption(o => o.setName('월').setDescription('비우면 이번 달').setMinValue(1).setMaxValue(12)))
    .addSubcommand(s => s.setName('지우기').setDescription('오늘 쓴 일기를 지워요'));
const command = {
    data, execute: (i) => (0, kit_1.answer)(i, () => {
        const sub = i.options.getSubcommand(), g = i.guildId, u = i.user.id;
        if (sub === '보기')
            return view(g, u, readMonth(i.options.getInteger('월')));
        if (sub === '지우기') {
            drop(g, u, (0, kit_1.kstDay)());
            return '오늘 일기를 지웠어요.';
        }
        const again = write(g, u, i.options.getString('한줄', true), i.options.getString('기분')), n = streak(g, u);
        return `${again ? '오늘 일기를 고쳤어요.' : '오늘 일기를 썼어요.'} ${n > 1 ? `${n}일째 이어서 쓰고 있어요. ` : ''}나만 볼 수 있어요.`;
    }),
};
const JOIN = {
    view: g => ({ embeds: [(0, kit_1.card)('pink', '📔 한 줄 일기', '오늘 하루를 한 줄로 남겨 보세요.\n여기에서 써도 나만 볼 수 있어요. 관리진에게도 보이지 않아요.')], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.pbtn)('diary', 'write', '오늘 일기 쓰기', '✏️', 'blue'), (0, kit_1.pbtn)('diary', 'read', '내 일기 보기', '📖'))], 'memories', g.id) }),
    press: {
        write: i => i.showModal((0, kit_1.modal)((0, kit_1.panelId)('diary', 'save'), '오늘 일기 쓰기', [{ id: 't', label: '오늘은 어땠나요', value: book(i.guildId, i.user.id)[(0, kit_1.kstDay)()]?.t, max: LINE, para: true }])),
        save: i => (0, kit_1.answer)(i, () => {
            const g = i.guildId, u = i.user.id, had = book(g, u)[(0, kit_1.kstDay)()]?.m, again = write(g, u, i.fields.getTextInputValue('t'), had);
            return { embeds: [(0, kit_1.card)('ok', again ? '📔 오늘 일기를 고쳤어요' : '📔 오늘 일기를 썼어요', '오늘 기분도 골라 주세요. 나만 볼 수 있어요.')], components: [new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.StringSelectMenuBuilder().setCustomId((0, kit_1.panelId)('diary', 'mood')).setPlaceholder('오늘 기분').addOptions(Object.entries(MOODS).map(([value, label]) => ({ value, label, default: value === had }))))] };
        }),
        mood: i => (0, kit_1.answer)(i, () => { const g = i.guildId, u = i.user.id, l = book(g, u)[(0, kit_1.kstDay)()]; if (!l)
            throw new Error('오늘 쓴 일기가 없어요. 먼저 일기를 써 주세요.'); write(g, u, l.t, i.values[0]); return { embeds: [(0, kit_1.card)('ok', '📔 저장했어요', `${MOODS[i.values[0]]}\n${l.t}`)], components: [] }; }, { update: true }),
        read: i => (0, kit_1.answer)(i, () => view(i.guildId, i.user.id, readMonth(null))),
    },
};
exports.diary = {
    id: 'diary', store: exports.store, panel: JOIN, commands: [command], isOn: () => null,
    userActions: { write: c => { write(c.guild.id, c.userId, c.b.t, c.b.m); }, drop: c => { drop(c.guild.id, c.userId, c.b.day); } },
    sections: c => {
        const g = c.guild.id, b = book(g, c.userId), today = (0, kit_1.kstDay)(), all = Object.entries(b), months = [...new Set(all.map(([d]) => d.slice(0, 7)))].sort().reverse(), count = Object.keys(MOODS).map(m => ({ label: MOODS[m], value: all.filter(([d, l]) => d.startsWith(today.slice(0, 7)) && l.m === m).length })).filter(x => x.value);
        return [
            { kind: 'intro', text: '하루에 한 줄씩 적어요. 나만 볼 수 있고 관리진에게도 보이지 않아요.', commands: ['/일기 쓰기', '/일기 보기'] },
            { kind: 'stats', items: [{ label: '모은 일기', value: `${all.length}개` }, { label: '이어서 쓴 날', value: `${streak(g, c.userId)}일` }] },
            { kind: 'form', title: b[today] ? '오늘 일기 고치기' : '오늘 일기 쓰기', fields: (0, kit_1.fieldViews)({ t: kit_1.F.area('', LINE, '오늘은 어땠나요', { min: 1 }), m: kit_1.F.select('good', MOODS, '기분') }, b[today] ? { ...b[today] } : {}, c.guild), action: 'diary.write', button: b[today] ? '고치기' : '쓰기', ok: '저장했어요' },
            ...flashback(g, c.userId).map(x => ({ kind: 'note', title: `${x.when} 오늘`, text: `${face(x)} ${x.t}` })),
            ...(count.length ? [{ kind: 'bars', title: '이번 달 기분', items: count.map(x => ({ ...x, text: `${x.value}일` })) }] : []),
            ...(months.length ? months : [today.slice(0, 7)]).map(m => ({ kind: 'list', title: `${m.slice(0, 4)}년 ${Number(m.slice(5))}월`, empty: '아직 쓴 일기가 없어요.', items: monthOf(g, c.userId, m).map(([day, l]) => ({ title: `${nice(day)} ${face(l)}`, text: l.t, buttons: [{ label: '지우기', tone: 'danger', action: 'diary.drop', data: { day }, confirm: '이 일기를 지울까요? 되돌릴 수 없어요.', ok: '지웠어요' }] })) })),
        ];
    },
};
(0, jsonStore_1.onUserDelete)('한 줄 일기', (guildId, userId) => { if (!exports.store.get(guildId).books[userId])
    return false; exports.store.update(guildId, d => { (0, jsonStore_1.dropKey)(d.books, userId); }); return true; });
