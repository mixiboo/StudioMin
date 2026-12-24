"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.textIn = exports.intIn = exports.isStaff = exports.memberLevel = void 0;
exports.needPerm = needPerm;
exports.needPermIn = needPermIn;
exports.checkAbove = checkAbove;
exports.checkRole = checkRole;
exports.managerGuild = managerGuild;
exports.textChannelOf = textChannelOf;
exports.ensureStaffChannel = ensureStaffChannel;
exports.logOps = logOps;
const discord_js_1 = require("discord.js");
const bots_1 = require("../bots");
const dashboardAccess_1 = require("./dashboardAccess");
const serverLog_1 = require("./serverLog");
const adminIds = () => new Set((process.env.DASHBOARD_ADMIN_IDS || '').split(/[\s,]+/).filter(Boolean));
const memberLevel = (m) => (0, dashboardAccess_1.levelOf)(m, !!m && adminIds().has(m.id));
exports.memberLevel = memberLevel;
const isStaff = (m) => dashboardAccess_1.LEVEL_RANK[(0, exports.memberLevel)(m)] >= dashboardAccess_1.LEVEL_RANK.manager;
exports.isStaff = isStaff;
function needPerm(actor, perm, label) {
    if (actor.member && !adminIds().has(actor.id) && !actor.member.permissions.has(perm))
        throw new Error(`이 작업에는 디스코드 '${label}' 권한이 필요해요.`);
}
function needPermIn(actor, channel, perm, label) {
    if (!actor.member || adminIds().has(actor.id))
        return;
    const m = channel.guild.members.cache.get(actor.id) ?? actor.member;
    if (!channel.permissionsFor(m)?.has([discord_js_1.PermissionFlagsBits.ViewChannel, perm]))
        throw new Error(`이 채널에서 '${label}' 권한이 있어야 할 수 있어요.`);
}
function checkAbove(actor, target) {
    if (target.id === target.guild.ownerId)
        throw new Error('서버 주인은 처리할 수 없어요.');
    if (actor.member && actor.id !== target.guild.ownerId && target.roles.highest.position >= actor.member.roles.highest.position)
        throw new Error('나보다 높거나 같은 역할의 멤버는 처리할 수 없어요.');
}
const DANGEROUS = [
    [discord_js_1.PermissionFlagsBits.Administrator, '관리자'], [discord_js_1.PermissionFlagsBits.ManageGuild, '서버 관리'], [discord_js_1.PermissionFlagsBits.ManageRoles, '역할 관리'],
    [discord_js_1.PermissionFlagsBits.ManageChannels, '채널 관리'], [discord_js_1.PermissionFlagsBits.ManageWebhooks, '웹후크 관리'], [discord_js_1.PermissionFlagsBits.BanMembers, '멤버 차단'],
    [discord_js_1.PermissionFlagsBits.KickMembers, '멤버 추방'], [discord_js_1.PermissionFlagsBits.ModerateMembers, '멤버 타임아웃'], [discord_js_1.PermissionFlagsBits.ManageMessages, '메시지 관리'],
];
function checkRole(guild, roleId, actor, safeOnly = false) {
    const r = guild.roles.cache.get(String(roleId ?? ''));
    if (!r || r.id === guild.id || r.managed)
        throw new Error('줄 수 있는 역할을 골라주세요.');
    const me = guild.members.me;
    if (me && r.position >= me.roles.highest.position)
        throw new Error(`봇이 ${r.name} 역할을 줄 수 없어요. 봇 역할을 더 위로 올려 주세요.`);
    if (actor.member && actor.id !== guild.ownerId && r.position >= actor.member.roles.highest.position)
        throw new Error('나보다 높거나 같은 역할은 정할 수 없어요.');
    if (safeOnly) {
        const bad = DANGEROUS.find(([p]) => r.permissions.has(p));
        if (bad)
            throw new Error(`${r.name} 역할에는 '${bad[1]}' 권한이 있어서 자동으로 줄 수 없어요. 관리 권한이 없는 역할을 골라주세요.`);
    }
    return r;
}
function managerGuild(guild) {
    try {
        return (0, bots_1.botFor)('manager', guild.id).guilds.cache.get(guild.id) ?? guild;
    }
    catch {
        return guild;
    }
}
function textChannelOf(guild, channelId) {
    const c = channelId ? guild.channels.cache.get(channelId) : undefined;
    return c && (c.type === discord_js_1.ChannelType.GuildText || c.type === discord_js_1.ChannelType.GuildAnnouncement) ? c : null;
}
async function ensureStaffChannel(guild, name, topic) {
    const same = guild.channels.cache.find(c => c.type === discord_js_1.ChannelType.GuildText && c.name === name);
    if (same && !same.permissionsFor(guild.roles.everyone)?.has(discord_js_1.PermissionFlagsBits.ViewChannel))
        return { id: same.id, made: false };
    const see = [discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.ReadMessageHistory, discord_js_1.PermissionFlagsBits.EmbedLinks];
    const staff = (0, dashboardAccess_1.guildAccess)(guild.id).managerRoleIds.filter(r => guild.roles.cache.has(r));
    const me = await guild.members.fetchMe();
    const ch = await guild.channels.create({
        name, topic, type: discord_js_1.ChannelType.GuildText, reason: '운영 채널 자동 생성',
        permissionOverwrites: [{ id: guild.id, deny: [discord_js_1.PermissionFlagsBits.ViewChannel] }, { id: me.id, allow: see }, ...staff.map(id => ({ id, allow: see }))],
    }).catch(() => { throw new Error('채널을 만들지 못했어요. 봇에 채널 관리 권한을 주거나, 채널을 직접 골라주세요.'); });
    return { id: ch.id, made: true };
}
async function logOps(guild, key, title, fields) {
    await (0, serverLog_1.sendLog)(guild, key, new discord_js_1.EmbedBuilder().setTitle(title).addFields(fields.map(f => ({ ...f, value: f.value.slice(0, 1000) || '-' })))).catch(() => false);
}
const intIn = (v, lo, hi, what) => { const n = typeof v === 'string' && v.trim() ? Number(v) : v; if (typeof n !== 'number' || !Number.isInteger(n) || n < lo || n > hi)
    throw new Error(`${what}은(는) ${lo}~${hi} 사이의 정수로 입력해주세요.`); return n; };
exports.intIn = intIn;
const textIn = (v, max, what, min = 1) => { if (typeof v !== 'string' || v.trim().length < min || v.trim().length > max)
    throw new Error(`${what}은(는) ${min}~${max}자로 입력해주세요.`); return v.trim(); };
exports.textIn = textIn;
