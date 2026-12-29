"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.weekly = exports.store = void 0;
exports.due = due;
exports.report = report;
const discord_js_1 = require("discord.js");
const modActivity_1 = require("../../services/modActivity");
const opsShared_1 = require("../../services/opsShared");
const reports_1 = require("../../services/reports");
const serverStats_1 = require("../../services/serverStats");
const voteUnlock_1 = require("../../services/voteUnlock");
const dashboardLink_1 = require("../../utils/dashboardLink");
const kit_1 = require("../kit");
const boost_1 = require("../members/boost");
const inactive_1 = require("../members/inactive");
const DAYS = { mon: '월요일', tue: '화요일', wed: '수요일', thu: '목요일', fri: '금요일', sat: '토요일', sun: '일요일' }, WD = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
exports.store = (0, kit_1.featureStore)('weekly', {
    enabled: kit_1.F.toggle(false, '매주 보고서 올리기'),
    channelId: kit_1.F.channel('올릴 채널', { auto: { name: '주간-보고서', topic: '한 주 동안의 서버 소식이 올라오는 관리진 채널이에요.', when: s => !!s.enabled }, hint: '비우면 관리진만 보는 채널을 만들어요' }),
    day: kit_1.F.select('mon', DAYS, '요일'), time: kit_1.F.time('09:00', '시각'),
}, () => ({ last: '', log: [] }), {
    after: (guild, next, before) => {
        if (next.enabled && (!before.enabled || next.day !== before.day || next.time !== before.time) && due(next, '')) {
            exports.store.update(guild.id, d => { d.last = (0, kit_1.kstDay)(); });
            return `오늘 ${next.time}은 지나서 다음 주 ${DAYS[next.day]}부터 올려요.`;
        }
    },
});
const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
function due(s, last, now = Date.now()) {
    const late = (0, kit_1.kstMinutes)(now) - minutes(s.time);
    return WD[new Date(now + 9 * 3600000).getUTCDay()] === s.day && last !== (0, kit_1.kstDay)(now) && late >= 0 && late < 720;
}
function report(g, now = Date.now()) {
    const guild = (0, opsShared_1.managerGuild)(g), r = (0, serverStats_1.statsReport)(guild.id, 7, now), from = now - 7 * 86400000, reps = (0, reports_1.listReports)(guild.id).filter(x => x.at >= from && x.at <= now), open = (0, reports_1.listReports)(guild.id).filter(x => x.status === 'open').length, all = (0, modActivity_1.recentMod)(guild.id, 100), mods = all.filter(x => x.at >= from && x.at <= now);
    const diff = (k) => { const p = r.previous?.[k]; if (p === undefined)
        return ''; const d = r.total[k] - p; return d ? ` (지난주보다 ${d > 0 ? '+' : ''}${d.toLocaleString('ko-KR')})` : ' (지난주와 같아요)'; }, n = (x) => x.toLocaleString('ko-KR');
    const kinds = {};
    for (const x of mods)
        kinds[x.label] = (kinds[x.label] ?? 0) + 1;
    const best = [...r.days].sort((a, b) => b.messages - a.messages)[0];
    return (0, kit_1.card)('info', '📊 지난 7일 서버 소식', r.enabled ? '' : '서버 통계가 꺼져 있어서 채팅과 가입 숫자는 새로 세지 않아요.', [
        ['👋 들어온 멤버', `${n(r.total.joins)}명${diff('joins')}`, true], ['🚪 나간 멤버', `${n(r.total.leaves)}명${diff('leaves')}`, true], ['👥 지금 멤버', `${n(guild.memberCount)}명`, true],
        ['💬 채팅', `${n(r.total.messages)}개${diff('messages')}`, true], ['🎧 음성', `${n(Math.round(r.total.voice / 60))}시간`, true], ['🚨 신고', `${reps.length}건${open ? ` · 아직 처리하지 않은 신고 ${open}건` : ''}`, true],
        ['🔨 제재', `${mods.length}건${mods.length && mods.length === all.length && all.length >= 30 ? ' 이상' : ''}${mods.length ? `\n${Object.entries(kinds).map(([k, v]) => `${k} ${v}`).join(' · ')}` : ''}`],
        ...(best?.messages ? [['🔥 가장 활발한 날', `${best.day.slice(5).replace('-', '월 ')}일 · 채팅 ${n(best.messages)}개`]] : []),
        ...(r.channels.length ? [['📌 많이 쓴 채널', r.channels.slice(0, 3).map(c => `<#${c.id}> ${n(c.count)}개`).join('\n')]] : []),
    ]);
}
const payload = (g, now) => ({ embeds: [report(g, now)], components: (0, dashboardLink_1.withDashboard)([], 'operations', g.id) });
async function send(g, now = Date.now()) {
    const guild = (0, opsShared_1.managerGuild)(g), ch = (0, opsShared_1.textChannelOf)(guild, exports.store.settings(guild.id).channelId);
    if (!ch)
        throw new Error('보고서를 올릴 채널을 먼저 정해 주세요.');
    await ch.send(payload(guild, now));
    exports.store.update(guild.id, d => { d.log = [now, ...d.log].slice(0, 20); });
    return ch;
}
const data = new discord_js_1.SlashCommandBuilder().setName('운영').setDescription('서버 운영에 필요한 것을 모아 봐요').setDMPermission(false).setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('주간보고').setDescription('지난 7일의 가입, 채팅, 신고, 제재를 봐요'))
    .addSubcommand(s => s.setName('잠수').setDescription('오래 활동하지 않은 멤버를 봐요'))
    .addSubcommand(s => s.setName('부스트').setDescription('부스트한 멤버를 봐요'))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('부스트선물').setDescription('부스트하면 줄 포인트를 정해요'), boost_1.store.fields));
const command = {
    data,
    execute: (i) => (0, kit_1.answer)(i, async () => {
        const sub = i.options.getSubcommand();
        if (sub === '잠수')
            return (0, inactive_1.inactiveCard)(i.guild);
        if (sub === '부스트')
            return (0, boost_1.boostCard)(i.guild);
        if (sub === '부스트선물')
            return (0, kit_1.settingsReply)(i, 'boost', boost_1.store);
        return payload(i.guild);
    }),
};
exports.weekly = {
    id: 'weekly', store: exports.store, commands: [command],
    tick: (client, now) => (0, kit_1.paused)('weekly') ? undefined : (0, kit_1.eachGuild)(exports.store, 'manager', client, async (g) => {
        const s = exports.store.settings(g.id);
        if (!s.enabled || !(0, voteUnlock_1.perkOpen)('weekly', g.id, now) || !due(s, exports.store.get(g.id).last, now))
            return;
        exports.store.update(g.id, d => { d.last = (0, kit_1.kstDay)(now); });
        await send(g, now);
    }),
    actions: { now: async (c) => ({ toast: `#${(await send(c.guild)).name}에 올렸어요.` }) },
    sections: c => {
        const s = exports.store.settings(c.guild.id), e = report(c.guild).toJSON(), log = exports.store.get(c.guild.id).log, plain = (t) => t.replace(/<#(\d+)>/g, (_, id) => '#' + (c.guild.channels.cache.get(id)?.name ?? '없는 채널'));
        return [
            { kind: 'intro', on: s.enabled, text: '한 주 동안의 가입, 퇴장, 채팅, 신고, 제재를 정리해서 관리진 채널에 올려요.', commands: ['/운영 주간보고'], buttons: s.channelId ? [{ label: '지금 올리기', action: 'weekly.now', confirm: '지금 보고서를 채널에 올릴까요?' }] : [] },
            (0, kit_1.formSection)('설정', exports.store.fields, s, c.guild, { action: 'weekly.save' }),
            { kind: 'table', title: '지난 7일 미리 보기', head: ['항목', '숫자'], rows: (e.fields ?? []).map(f => [f.name, plain(f.value).replace(/\n/g, ' · ')]), empty: '아직 없어요.' },
            { kind: 'table', title: '올린 기록', head: ['언제'], rows: log.map(x => [(0, kit_1.kstText)(x)]), empty: '아직 올린 적이 없어요.' },
        ];
    },
};
