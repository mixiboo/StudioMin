"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.birthdayText = birthdayText;
exports.runBirthdays = runBirthdays;
exports.startBirthdays = startBirthdays;
const maintenance_1 = require("./maintenance");
const discord_js_1 = require("discord.js");
const fun_1 = require("./fun");
const dashboardLink_1 = require("../utils/dashboardLink");
function birthdayText(template, mentions, names) {
    return template.replace(/\{멤버\}/g, mentions).replace(/\{이름\}/g, names);
}
async function runBirthdays(guild, now = Date.now(), force = false) {
    const s = (0, fun_1.funSettings)(guild.id), today = (0, fun_1.kstDate)(now), st = (0, fun_1.birthdayState)(guild.id);
    for (const [uid, date] of Object.entries(st.roles)) {
        if (date === today)
            continue;
        if (s.birthdayRoleId)
            await guild.members.fetch(uid).then(m => m.roles.remove(s.birthdayRoleId, '생일이 지나서 생일 역할 빼기')).catch(() => { });
        (0, fun_1.setBirthdayRole)(guild.id, uid, null);
    }
    const already = st.done === today;
    if (!force && (already || (0, fun_1.kstHour)(now) < s.birthdayHour))
        return 0;
    const ids = (0, fun_1.birthdaysOn)(guild.id, today);
    (0, fun_1.markBirthdayDone)(guild.id, today);
    if (!ids.length)
        return 0;
    const members = (await Promise.all(ids.map(id => guild.members.fetch(id).catch(() => null)))).filter(m => m !== null);
    if (!members.length)
        return 0;
    for (const m of members) {
        if (already)
            break;
        if (s.birthdayPoints > 0)
            (0, fun_1.addPoints)(guild.id, m.id, s.birthdayPoints, '생일 선물');
        if (s.birthdayRoleId) {
            await m.roles.add(s.birthdayRoleId, '생일 축하 역할').catch(e => console.error('생일 역할 주기 실패:', e?.message || e));
            (0, fun_1.setBirthdayRole)(guild.id, m.id, today);
        }
    }
    if (s.birthdayChannelId) {
        const ch = guild.channels.cache.get(s.birthdayChannelId);
        if (ch?.isTextBased() && 'send' in ch) {
            const text = birthdayText(s.birthdayMessage, members.map(m => `<@${m.id}>`).join(', '), members.map(m => m.displayName).join(', '));
            await ch.send({ content: members.map(m => `<@${m.id}>`).join(' '), embeds: [new discord_js_1.EmbedBuilder().setColor(0xf7a8c8).setTitle('🎂 생일 축하해요!').setDescription(text + (s.birthdayPoints > 0 ? `\n\n🎁 생일 선물로 **${s.birthdayPoints.toLocaleString()}포인트**를 드렸어요.` : ''))],
                components: (0, dashboardLink_1.withDashboard)([], 'birthdays', guild.id, '생일 등록하기', '🎂'), allowedMentions: { users: members.map(m => m.id) } }).catch(e => console.error('생일 축하 메시지 실패:', e?.message || e));
        }
    }
    return members.length;
}
function startBirthdays(client) {
    const tick = async () => {
        if ((0, maintenance_1.isFeatureBlocked)('member', 'fun'))
            return;
        for (const id of (0, fun_1.funGuildIds)()) {
            const guild = client.guilds.cache.get(id);
            if (guild)
                await runBirthdays(guild).catch(() => console.error('생일 알림 처리 실패'));
        }
    };
    void tick();
    setInterval(() => { void tick(); }, 600000).unref();
}
