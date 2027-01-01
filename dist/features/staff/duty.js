"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.duty = exports.onDuty = exports.store = void 0;
exports.starts = starts;
const discord_js_1 = require("discord.js");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const jsonStore_1 = require("../../utils/jsonStore");
const kit_1 = require("../kit");
const shared_1 = require("./shared");
const DAY = 86400000, MIN = 60000;
const DAYS = { all: '매일', weekday: '평일', weekend: '주말', d1: '월요일', d2: '화요일', d3: '수요일', d4: '목요일', d5: '금요일', d6: '토요일', d0: '일요일' };
const NEW = {
    days: kit_1.F.select('all', DAYS, '요일', { slash: '요일' }), start: kit_1.F.time('20:00', '시작', { slash: '시작' }), end: kit_1.F.time('22:00', '끝', { slash: '끝', hint: '시작보다 이르면 다음 날까지로 봐요' }),
    who: kit_1.F.members(10, '담당', { min: 1 }), note: kit_1.F.text('', 100, '할 일', { slash: '할일', ph: '예: 음성방 돌아보기' }),
};
exports.store = (0, kit_1.featureStore)('duty', {
    enabled: kit_1.F.toggle(false, '근무 알림 사용', { slash: '켜기' }),
    channelId: kit_1.F.channel('알림을 올릴 채널', { slash: '채널', hint: '비우면 관리진만 보는 채널을 만들어요', auto: { name: '운영진-근무', topic: '근무가 시작될 때 담당을 불러요.', when: s => s.enabled } }),
    before: kit_1.F.int(10, 0, 120, '몇 분 전에 부르기', { unit: '분 전', slash: '미리' }),
    late: kit_1.F.int(15, 0, 180, '안 오면 다시 알리기', { unit: '분 뒤', slash: '재알림', hint: '0이면 다시 알리지 않아요' }),
    roleId: kit_1.F.role('안 왔을 때 함께 부를 역할', { slash: '역할', hint: '비우면 담당만 불러요' }),
}, () => ({ shifts: [], turns: [] }));
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)), length = (s) => (mins(s.end) - mins(s.start) + 1440) % 1440 || 1440;
const hits = (d, wd) => d === 'all' || (d === 'weekday' ? wd >= 1 && wd <= 5 : d === 'weekend' ? wd === 0 || wd === 6 : Number(d[1]) === wd);
const clean = (s) => s.replace(/[|\n]/g, ' ');
function starts(s, now, ahead = 1) {
    const out = [], today = Date.parse((0, kit_1.kstDay)(now) + 'T00:00:00+09:00');
    for (let n = -1; n <= ahead; n++) {
        const day = today + n * DAY;
        if (hits(s.days, new Date(day + 9 * 3600000).getUTCDay()))
            out.push(day + mins(s.start) * MIN);
    }
    return out;
}
const onDuty = (guildId, now = Date.now()) => exports.store.get(guildId).shifts.filter(s => starts(s, now).some(at => now >= at && now < at + length(s) * MIN));
exports.onDuty = onDuty;
const label = (s) => `${DAYS[s.days]} ${s.start}~${s.end}`;
const turnView = (guildId, s, t) => ({ embeds: [(0, kit_1.card)('info', '🗓️ 근무 시간이에요', `${s.note ? `${s.note}\n` : ''}${s.who.map(u => `${t.came[u] ? '✅' : '⬜'} <@${u}>`).join('\n')}`, [['시간', `${(0, kit_1.stamp)(t.at, 't')} ~ ${(0, kit_1.stamp)(t.end, 't')}`, true]])], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.btn)(`duty:here:${t.key}`, '왔어요', 'green', { emoji: '✋' }))], 'staffroom', guildId) });
async function tick(guild, now) {
    const s = exports.store.settings(guild.id);
    if (!s.enabled)
        return;
    const ch = (0, opsShared_1.textChannelOf)(guild, s.channelId);
    if (!ch)
        return;
    for (const x of exports.store.get(guild.id).shifts)
        for (const at of starts(x, now)) {
            const key = `${x.id}-${Math.floor(at / MIN).toString(36)}`, had = exports.store.get(guild.id).turns.find(t => t.key === key), people = x.who.filter(u => guild.members.cache.has(u) || /^\d+$/.test(u)), end = at + length(x) * MIN;
            if (!had && now >= at - s.before * MIN && now < Math.min(end, at + 30 * MIN)) {
                const t = { key, shift: x.id, at, end, came: {} };
                exports.store.update(guild.id, d => { d.turns = [t, ...d.turns].slice(0, 300); });
                await ch.send({ content: people.map(u => `<@${u}>`).join(' '), ...turnView(guild.id, x, t), allowedMentions: { users: people } }).catch(e => console.error('[근무표] 알림을 올리지 못함:', e?.message));
            }
            else if (had && s.late && !had.late && now >= at + s.late * MIN && now < end) {
                exports.store.update(guild.id, d => { d.turns = d.turns.map(t => t.key === key ? { ...t, late: true } : t); });
                const miss = people.filter(u => !had.came[u]), role = s.roleId && guild.roles.cache.has(s.roleId) ? s.roleId : '';
                if (!miss.length)
                    continue;
                await ch.send({ content: `${role ? `<@&${role}> ` : ''}${miss.map(u => `<@${u}>`).join(' ')} 아직 "왔어요"를 누르지 않았어요. (${label(x)})`, allowedMentions: { users: miss, roles: role ? [role] : [] } }).catch(() => { });
            }
        }
}
function here(guildId, key, userId, now = Date.now()) {
    const t = exports.store.get(guildId).turns.find(x => x.key === key), s = t && exports.store.get(guildId).shifts.find(x => x.id === t.shift);
    if (!t || !s)
        throw new Error('없어진 근무예요.');
    if (!s.who.includes(userId))
        throw new Error('이 시간의 담당만 누를 수 있어요.');
    if (now >= t.end)
        throw new Error('이미 끝난 근무예요.');
    const came = { ...t.came, [userId]: t.came[userId] ?? now };
    exports.store.update(guildId, d => { d.turns = d.turns.map(x => x.key === key ? { ...x, came } : x); });
    return turnView(guildId, s, { ...t, came });
}
function add(guild, input, a) {
    const n = (0, kit_1.readFields)(NEW, input, guild, a, true);
    if (n.start === n.end)
        throw new Error('시작과 끝 시각이 같아요.');
    const s = { ...n, note: clean(n.note), id: (0, jsonStore_1.shortId)() };
    exports.store.update(guild.id, d => { if (d.shifts.length >= 60)
        throw new Error('근무는 60개까지 만들 수 있어요.'); d.shifts.push(s); });
    return s;
}
const order = (l) => { const k = Object.keys(DAYS); return [...l].sort((a, b) => k.indexOf(a.days) - k.indexOf(b.days) || a.start.localeCompare(b.start)); };
const data = new discord_js_1.SlashCommandBuilder().setName('근무표').setDescription('운영진 담당 시간을 정하고 봐요 (관리진)').setDMPermission(false)
    .addSubcommand(s => s.setName('보기').setDescription('지금 담당과 이번 주 근무표를 봐요'))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('추가').setDescription('담당 시간을 더해요').addUserOption(o => o.setName('담당').setDescription('맡을 사람').setRequired(true)), NEW))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('근무 알림을 켜고 채널을 정해요'), exports.store.fields));
const command = {
    data,
    execute: (i) => (0, kit_1.answer)(i, () => {
        const a = (0, kit_1.actorOf)(i), sub = i.options.getSubcommand(), guild = (0, opsShared_1.managerGuild)(i.guild);
        if (sub === '보기')
            (0, shared_1.needAnyStaff)(a);
        else
            (0, kit_1.needStaff)(a, 'logs');
        if (sub === '설정')
            return (0, kit_1.settingsReply)(i, 'duty', exports.store);
        if (sub === '추가') {
            const o = i.options, s = add(guild, { who: [o.getUser('담당', true).id], days: o.getString('요일') ?? undefined, start: o.getString('시작') ?? undefined, end: o.getString('끝') ?? undefined, note: o.getString('할일') ?? undefined }, a);
            return `근무를 더했어요. ${label(s)} <@${s.who[0]}>${exports.store.settings(guild.id).enabled ? '' : '\n근무 알림이 꺼져 있어요. /근무표 설정에서 켜 주세요.'}`;
        }
        const now = (0, exports.onDuty)(guild.id), all = order(exports.store.get(guild.id).shifts);
        return { embeds: [(0, kit_1.card)('info', '🗓️ 운영진 근무표', `지금 담당: ${now.flatMap(s => s.who).map(u => `<@${u}>`).join(' ') || '없어요'}`, all.length ? [['근무표', all.slice(0, 20).map(s => `• ${label(s)} · ${s.who.map(u => `<@${u}>`).join(' ')}${s.note ? ` · ${s.note}` : ''}`).join('\n')]] : [])], components: (0, dashboardLink_1.withDashboard)([], 'staffroom', guild.id) };
    }),
};
exports.duty = {
    id: 'duty', store: exports.store, commands: [command],
    interact: async (i, [what, key]) => { if (what === 'here')
        await (0, kit_1.answer)(i, () => here(i.guildId, key, i.user.id), { update: true }); },
    tick: (client, now) => (0, kit_1.paused)('duty') ? undefined : (0, kit_1.eachGuild)(exports.store, 'manager', client, g => tick(g, now)),
    actions: { add: c => { add((0, opsShared_1.managerGuild)(c.guild), c.b, (0, kit_1.actorOf)(c)); }, remove: c => { exports.store.update(c.guild.id, d => { d.shifts = d.shifts.filter(s => s.id !== c.b.id); }); } },
    sections: async (c) => {
        const guild = (0, opsShared_1.managerGuild)(c.guild), s = exports.store.settings(guild.id), d = exports.store.get(guild.id), now = Date.now(), cur = (0, exports.onDuty)(guild.id, now), month = d.turns.filter(t => now - t.at < 30 * DAY && t.at <= now);
        await (0, kit_1.loadPeople)(guild, [...d.shifts.flatMap(x => x.who), ...month.flatMap(t => Object.keys(t.came))]);
        const came = {};
        for (const t of month)
            for (const u of Object.keys(t.came))
                came[u] = (came[u] ?? 0) + 1;
        const next = d.shifts.flatMap(x => starts(x, now, 7).filter(at => at > now).slice(0, 1).map(at => ({ x, at }))).sort((a, b) => a.at - b.at)[0], names = (x) => x.who.map(u => (0, kit_1.nameOf)(guild, u)).join(', ');
        return [
            { kind: 'intro', on: s.enabled, text: '요일과 시간마다 담당을 정해 두면 시작할 때 불러요. 담당이 "왔어요"를 누르지 않으면 한 번 더 알려요.', commands: ['/근무표 보기', '/근무표 추가'], warn: s.enabled && !(0, opsShared_1.textChannelOf)(guild, s.channelId) ? ['알림 채널이 없어졌어요. 아래에서 다시 골라 주세요.'] : [] },
            { kind: 'stats', items: [{ label: '지금 담당', value: cur.length ? cur.map(names).join(', ') : '없어요' }, { label: '다음 근무', value: next ? (0, kit_1.kstText)(next.at) : '-', hint: next ? names(next.x) : undefined }] },
            { kind: 'form', title: '근무 더하기', fields: (0, kit_1.fieldViews)(NEW, (0, kit_1.defaults)(NEW), guild), action: 'duty.add', button: '더하기', ok: '근무를 더했어요', fresh: true },
            { kind: 'list', title: '근무표', empty: '아직 정한 근무가 없어요.', items: order(d.shifts).map(x => ({ title: label(x), sub: names(x), text: x.note || undefined, ...(cur.includes(x) ? { badge: '지금', tone: 'ok' } : {}), buttons: [{ label: '지우기', tone: 'danger', action: 'duty.remove', data: { id: x.id }, confirm: '이 근무를 지울까요?', ok: '지웠어요' }] })) },
            (0, kit_1.formSection)('알림 설정', exports.store.fields, s, guild, { action: 'duty.save' }),
            { kind: 'bars', title: '최근 30일 출근', empty: '아직 기록이 없어요.', items: Object.entries(came).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([id, value]) => ({ label: (0, kit_1.nameOf)(guild, id), value, text: `${value}번` })) },
            { kind: 'list', title: '최근 근무 기록', empty: '아직 기록이 없어요.', items: month.slice(0, 20).map(t => { const x = d.shifts.find(y => y.id === t.shift), miss = (x?.who ?? []).filter(u => !t.came[u]); return { title: (0, kit_1.kstText)(t.at), sub: Object.keys(t.came).map(u => (0, kit_1.nameOf)(guild, u)).join(', ') || '온 사람이 없어요', badge: miss.length ? `안 온 사람 ${miss.length}명` : '모두 왔어요', tone: miss.length ? 'warn' : 'ok' }; }) },
        ];
    },
};
(0, jsonStore_1.onUserDelete)('운영진 근무 기록', (guildId, userId) => {
    const d = exports.store.get(guildId);
    if (!d.shifts.some(s => s.who.includes(userId)) && !d.turns.some(t => t.came[userId]))
        return false;
    exports.store.update(guildId, x => { x.shifts = x.shifts.map(s => ({ ...s, who: s.who.filter(u => u !== userId) })).filter(s => s.who.length); for (const t of x.turns)
        delete t.came[userId]; });
    return true;
});
