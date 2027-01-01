"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.bump = exports.store = exports.DISBOARD = void 0;
exports.readBump = readBump;
const discord_js_1 = require("discord.js");
const fun_1 = require("../../services/fun");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const jsonStore_1 = require("../../utils/jsonStore");
const kit_1 = require("../kit");
exports.DISBOARD = '302050872383242240';
const WAIT_MIN = 120, DONE = /bump done|갱신 완료|表示順をアップ/i, LEFT = /(\d{1,3})\s*(?:minutes?|분|分)/i;
exports.store = (0, kit_1.featureStore)('bump', {
    enabled: kit_1.F.toggle(false, 'bump 알림 사용', { slash: '켜기' }),
    channelId: kit_1.F.channel('알림을 올릴 채널', { slash: '채널', hint: '비우면 마지막으로 bump한 채널에 올려요' }),
    roleId: kit_1.F.role('함께 부를 역할', { slash: '역할', hint: '비우면 아무도 부르지 않아요' }),
    message: kit_1.F.text('서버를 다시 올릴 시간이에요. /bump를 입력해 주세요!', 200, '알림 글', { min: 1, slash: '글' }),
    points: kit_1.F.int(0, 0, 100000, 'bump한 사람에게 줄 포인트', { unit: '포인트', slash: '포인트', hint: '0이면 주지 않아요' }),
    thanks: kit_1.F.toggle(true, 'bump하면 고맙다고 답하기', { slash: '감사' }),
}, () => ({ next: 0, where: '', lastBy: '', lastAt: 0, seen: '', told: true, months: {} }));
const keepMonths = (m) => Object.fromEntries(Object.entries(m).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12));
function readBump(m) {
    const text = [m.content, ...m.embeds.flatMap(e => [e.title, e.description])].filter(Boolean).join('\n');
    if (DONE.test(text) || m.embeds.some(e => /image-bump/i.test(e.image?.url ?? '')))
        return 'done';
    const left = text.match(LEFT), n = left ? Number(left[1]) : 0;
    return /bump|갱신|up/i.test(text) && n >= 1 && n <= WAIT_MIN ? n : null;
}
function record(guild, userId, channelId, seen, now) {
    const s = exports.store.settings(guild.id), month = (0, kit_1.kstDay)(now).slice(0, 7);
    exports.store.update(guild.id, d => { var _a; Object.assign(d, { next: now + WAIT_MIN * 60000, where: channelId, lastBy: userId, lastAt: now, seen, told: false }); if (userId) {
        const m = (_a = d.months)[month] ?? (_a[month] = {});
        m[userId] = (m[userId] ?? 0) + 1;
    } d.months = keepMonths(d.months); });
    if (userId && s.points)
        (0, fun_1.addPoints)(guild.id, userId, s.points, 'DISBOARD bump');
    return s;
}
async function heard(m) {
    if (!m.guild || m.author?.id !== exports.DISBOARD || !exports.store.settings(m.guild.id).enabled || exports.store.get(m.guild.id).seen === m.id)
        return;
    const r = readBump(m), now = Date.now(), d = exports.store.get(m.guild.id);
    if (r === null)
        return;
    if (r !== 'done') {
        exports.store.update(m.guild.id, x => { Object.assign(x, { next: now + r * 60000, where: m.channelId, told: false }); });
        return;
    }
    if (now - d.lastAt < 60000)
        return;
    const user = m.interactionMetadata?.user ?? m.interaction?.user, s = record(m.guild, user?.id ?? '', m.channelId, m.id, now);
    if (s.thanks)
        await m.channel.send({ embeds: [(0, kit_1.card)('ok', '📣 서버를 올렸어요', `${user ? `<@${user.id}> 님, 고마워요. ` : ''}${(0, kit_1.stamp)(now + WAIT_MIN * 60000)}에 다시 알려 드릴게요.${user && s.points ? `\n**${s.points.toLocaleString('ko-KR')} 포인트**를 드렸어요.` : ''}`)], components: (0, dashboardLink_1.withDashboard)([], 'promo', m.guild.id), allowedMentions: { parse: [] } }).catch(() => { });
}
async function remind(guild, now) {
    const s = exports.store.settings(guild.id), d = exports.store.get(guild.id);
    if (!s.enabled || d.told || !d.next || now < d.next)
        return;
    exports.store.update(guild.id, x => { x.told = true; });
    const ch = (0, opsShared_1.textChannelOf)(guild, s.channelId) ?? (0, opsShared_1.textChannelOf)(guild, d.where), role = s.roleId && guild.roles.cache.has(s.roleId) ? s.roleId : '';
    await ch?.send({ content: role ? `<@&${role}>` : undefined, embeds: [(0, kit_1.card)('info', '⏰ 서버를 올릴 시간이에요', s.message)], components: (0, dashboardLink_1.withDashboard)([], 'promo', guild.id), allowedMentions: { parse: [], roles: role ? [role] : [] } }).catch(e => console.error('[bump] 알림을 올리지 못함:', e?.message));
}
function manual(guild, userId, channelId, now = Date.now()) {
    if (!exports.store.settings(guild.id).enabled)
        throw new Error('bump 알림을 먼저 켜 주세요.');
    const d = exports.store.get(guild.id);
    if (d.next > now)
        throw new Error(`이미 적혀 있어요. ${(0, kit_1.minutesLabel)(Math.ceil((d.next - now) / 60000))} 뒤에 다시 올릴 수 있어요.`);
    record(guild, userId, channelId, '', now);
}
function board(guildId, month = (0, kit_1.kstDay)().slice(0, 7)) { return Object.entries(exports.store.get(guildId).months[month] ?? {}).sort((a, b) => b[1] - a[1]); }
const nextText = (d, now = Date.now()) => !d.lastAt && !d.next ? '아직 bump한 기록이 없어요.' : d.next > now ? `${(0, kit_1.stamp)(d.next)} 다시 올릴 수 있어요.` : '지금 올릴 수 있어요.';
const data = new discord_js_1.SlashCommandBuilder().setName('범프').setDescription('DISBOARD에 서버를 다시 올릴 시간을 알려 줘요').setDMPermission(false)
    .addSubcommand(s => s.setName('상태').setDescription('언제 다시 올릴 수 있는지와 이번 달 순위를 봐요'))
    .addSubcommand(s => s.setName('기록').setDescription('봇이 알아채지 못했을 때 방금 bump했다고 적어요 (관리진)'))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('알림을 켜고 채널을 정해요 (관리진)'), exports.store.fields));
const command = {
    data,
    execute: (i) => (0, kit_1.answer)(i, async () => {
        const sub = i.options.getSubcommand(), guild = (0, opsShared_1.managerGuild)(i.guild);
        if (sub !== '상태')
            (0, kit_1.needStaff)((0, kit_1.actorOf)(i), 'announce');
        if (sub === '설정')
            return (0, kit_1.settingsReply)(i, 'bump', exports.store);
        if (sub === '기록') {
            manual(guild, i.user.id, i.channelId);
            return '방금 bump한 것으로 적었어요. 2시간 뒤에 알려 드릴게요.';
        }
        const list = board(guild.id).slice(0, 10);
        return { embeds: [(0, kit_1.card)('info', '📣 bump 알림', `${exports.store.settings(guild.id).enabled ? nextText(exports.store.get(guild.id)) : 'bump 알림이 꺼져 있어요.'}`, [['이번 달에 많이 올린 멤버', list.map(([id, n], k) => `**${k + 1}.** <@${id}> · ${n}번`).join('\n') || '아직 없어요.']])], components: (0, dashboardLink_1.withDashboard)([], 'promo', guild.id), allowedMentions: { parse: [] } };
    }),
};
exports.bump = {
    id: 'bump', store: exports.store, commands: [command],
    on: { messageCreate: (m) => m.author?.id === exports.DISBOARD ? heard(m) : undefined, messageUpdate: (_, m) => m.author?.id === exports.DISBOARD ? heard(m) : undefined },
    tick: (client, now) => (0, kit_1.paused)('bump') ? undefined : (0, kit_1.eachGuild)(exports.store, 'manager', client, g => remind(g, now)),
    actions: { now: c => { manual((0, opsShared_1.managerGuild)(c.guild), c.userId, exports.store.get(c.guild.id).where); } },
    sections: async (c) => {
        const guild = (0, opsShared_1.managerGuild)(c.guild), s = exports.store.settings(guild.id), d = exports.store.get(guild.id), list = board(guild.id).slice(0, 10), now = Date.now();
        await (0, kit_1.loadPeople)(guild, [...list.map(x => x[0]), d.lastBy]);
        return [
            { kind: 'intro', on: s.enabled, text: 'DISBOARD에서 /bump를 쓰면 2시간 뒤에 다시 올릴 수 있다고 알려 드려요.', commands: ['/범프 상태', '/범프 설정'], warn: (0, kit_1.missingPerms)(guild, 'SendMessages', 'EmbedLinks') },
            { kind: 'stats', items: [{ label: '다음 bump', value: !d.next ? '기록 없음' : d.next > now ? `${(0, kit_1.minutesLabel)(Math.ceil((d.next - now) / 60000))} 뒤` : '지금 가능' }, { label: '마지막으로 올린 사람', value: d.lastBy ? (0, kit_1.nameOf)(guild, d.lastBy) : '-', hint: d.lastAt ? (0, kit_1.kstText)(d.lastAt) : undefined }, { label: '이번 달', value: `${list.reduce((a, x) => a + x[1], 0)}번` }] },
            (0, kit_1.formSection)('설정', exports.store.fields, s, guild, { action: 'bump.save' }),
            { kind: 'note', title: '봇이 알아채지 못했나요?', text: '만준봇이 볼 수 있는 채널에서 /bump를 써야 해요. 놓쳤으면 직접 적을 수 있어요. bump는 DISBOARD 규칙에 따라 사람이 직접 눌러야 해서 봇이 대신 올리지는 않아요.', buttons: s.enabled ? [{ label: '방금 bump했어요', action: 'bump.now', ok: '적었어요' }] : [] },
            { kind: 'bars', title: '이번 달에 많이 올린 멤버', empty: '아직 없어요.', items: list.map(([id, value]) => ({ label: (0, kit_1.nameOf)(guild, id), value, text: `${value}번` })) },
        ];
    },
};
(0, jsonStore_1.onUserDelete)('bump 기록', (guildId, userId) => {
    const d = exports.store.get(guildId);
    if (d.lastBy !== userId && !Object.values(d.months).some(m => m[userId]))
        return false;
    exports.store.update(guildId, x => { if (x.lastBy === userId)
        x.lastBy = ''; for (const m of Object.values(x.months))
        (0, jsonStore_1.dropKey)(m, userId); });
    return true;
});
