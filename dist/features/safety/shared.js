"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.defang = exports.unlink = exports.ACTION_NAMES = exports.isTrusted = exports.recordsOf = exports.alertChannel = exports.secStore = exports.SEC_NAMES = void 0;
exports.readyAlerts = readyAlerts;
exports.sendAlert = sendAlert;
exports.record = record;
exports.ownBots = ownBots;
exports.autoPunish = autoPunish;
exports.flash = flash;
const discord_js_1 = require("discord.js");
const bots_1 = require("../../bots");
const moderation_1 = require("../../services/moderation");
const opsShared_1 = require("../../services/opsShared");
const raidGuard_1 = require("../../services/raidGuard");
const sanctionNotice_1 = require("../../services/sanctionNotice");
const dashboardLink_1 = require("../../utils/dashboardLink");
const kit_1 = require("../kit");
exports.SEC_NAMES = { phish: '피싱 링크', hacked: '해킹 계정', adminguard: '관리자 보호', impersonate: '사칭', night: '야간 모드' };
const ALERT = '🛡️보안알림';
exports.secStore = (0, kit_1.featureStore)('security', {
    channelId: kit_1.F.channel('알림 채널', { slash: '채널', hint: '비우면 레이드 방어 알림 채널에 올려요' }),
    pingRoleId: kit_1.F.role('알림 때 부를 역할', { slash: '역할' }),
}, () => ({ log: [] }));
const alertChannel = (guild) => (0, opsShared_1.textChannelOf)(guild, exports.secStore.settings(guild.id).channelId) ?? (0, opsShared_1.textChannelOf)(guild, (0, raidGuard_1.raidSettings)(guild.id).channelId);
exports.alertChannel = alertChannel;
async function readyAlerts(guild) {
    if ((0, exports.alertChannel)(guild))
        return undefined;
    const r = await (0, opsShared_1.ensureStaffChannel)(guild, ALERT, '보안 지킴이와 레이드 방어 알림이 올라와요.');
    exports.secStore.patch(guild.id, { channelId: r.id });
    return r.made ? `관리진만 보는 ${ALERT} 채널을 만들었어요.` : `알림은 ${ALERT} 채널에 올릴게요.`;
}
async function sendAlert(guild, embed, rows = [], ping = true) {
    const g = (0, opsShared_1.managerGuild)(guild), ch = (0, exports.alertChannel)(g), role = exports.secStore.settings(guild.id).pingRoleId;
    if (!ch)
        return null;
    return ch.send({ embeds: [embed], components: (0, dashboardLink_1.withDashboard)(rows, 'security', guild.id), ...(ping && role ? { content: `<@&${role}>`, allowedMentions: { roles: [role] } } : { allowedMentions: { parse: [] } }) })
        .catch(e => { console.error('보안 알림 전송 실패:', e?.message); return null; });
}
function record(guild, kind, text, who) {
    exports.secStore.update(guild.id, d => { d.log.push({ at: Date.now(), kind, text: text.slice(0, 300), ...(who ? { userId: who.id, name: who.name } : {}) }); d.log = d.log.slice(-60); });
    void (0, opsShared_1.logOps)(guild, 'opsSecurity', `🛡️ ${exports.SEC_NAMES[kind]}`, [...(who ? [{ name: '대상', value: `<@${who.id}> (${who.id})`, inline: true }] : []), { name: '내용', value: text }]);
}
const recordsOf = (guildId, kind) => exports.secStore.get(guildId).log.filter(r => !kind || r.kind === kind).reverse();
exports.recordsOf = recordsOf;
const isTrusted = (m) => !!m && ((0, opsShared_1.isStaff)(m) || m.permissions.has(discord_js_1.PermissionFlagsBits.ManageMessages));
exports.isTrusted = isTrusted;
function ownBots(guild) {
    const ids = new Set();
    if (guild.members.me)
        ids.add(guild.members.me.id);
    try {
        const m = (0, bots_1.memberClient)().user?.id;
        if (m)
            ids.add(m);
    }
    catch { }
    const x = (0, bots_1.managerClient)()?.user?.id;
    if (x)
        ids.add(x);
    return ids;
}
exports.ACTION_NAMES = { delete: '메시지만 지우기', timeout: '타임아웃', kick: '추방', ban: '차단' };
async function autoPunish(member, action, minutes, reason, o = {}) {
    if (action === 'delete')
        return {};
    const me = await member.guild.members.fetchMe(), why = o.by ? `${reason} (처리: ${o.by.username})` : reason;
    const run = async (done, fail, fn) => {
        const n = await (0, sanctionNotice_1.noticeSanction)(member.guild, { kind: action, userId: member.id, reason, by: o.by?.id ?? me.id, until: action === 'timeout' ? Date.now() + minutes * 60000 : undefined }, !o.quiet);
        try {
            await fn();
            return { done, url: n?.url };
        }
        catch {
            n?.drop();
            return { problem: fail };
        }
    };
    if (action === 'timeout') {
        const no = (0, moderation_1.timeoutBlocker)(member, me);
        if (no)
            return { problem: no };
        return run(`${(0, kit_1.minutesLabel)(minutes)} 타임아웃`, '타임아웃하지 못했어요. 봇 권한과 역할 순서를 확인해주세요.', () => member.timeout(minutes * 60000, why));
    }
    if (member.id === member.guild.ownerId || member.permissions.has(discord_js_1.PermissionFlagsBits.Administrator))
        return { problem: '서버 주인이나 관리자는 자동으로 처리하지 않아요.' };
    if (action === 'kick')
        return member.kickable ? run('추방', '추방하지 못했어요. 봇 권한을 확인해주세요.', () => member.kick(why)) : { problem: '봇이 이 멤버를 추방할 수 없어요. 역할 순서를 확인해주세요.' };
    return member.bannable ? run('차단', '차단하지 못했어요. 봇 권한을 확인해주세요.', () => member.ban({ reason: why })) : { problem: '봇이 이 멤버를 차단할 수 없어요. 역할 순서를 확인해주세요.' };
}
async function flash(channel, content, userId) {
    if (!channel || !('send' in channel))
        return;
    const n = await channel.send({ content, allowedMentions: { users: userId ? [userId] : [] } }).catch(() => null);
    if (n) {
        const t = setTimeout(() => { void n.delete().catch(() => { }); }, 8000);
        t.unref();
    }
}
const unlink = (text) => text.replace(/https?:[\\/]+/gi, '').replace(/([^\s.])\.(?=[^\s.])/g, '$1[.]').replace(/`/g, "'").trim();
exports.unlink = unlink;
const defang = (text, max = 600) => { const s = (0, exports.unlink)(text); return s ? '```\n' + s.slice(0, max) + '\n```' : ''; };
exports.defang = defang;
