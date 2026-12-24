"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isGivingOption = exports.DANGEROUS = void 0;
exports.giveRoleBlocker = giveRoleBlocker;
exports.givenRoleIds = givenRoleIds;
exports.webRoleBlocker = webRoleBlocker;
const discord_js_1 = require("discord.js");
exports.DANGEROUS = [
    [discord_js_1.PermissionFlagsBits.Administrator, '관리자'], [discord_js_1.PermissionFlagsBits.ManageGuild, '서버 관리'], [discord_js_1.PermissionFlagsBits.ManageRoles, '역할 관리'],
    [discord_js_1.PermissionFlagsBits.ManageChannels, '채널 관리'], [discord_js_1.PermissionFlagsBits.ManageWebhooks, '웹후크 관리'], [discord_js_1.PermissionFlagsBits.BanMembers, '멤버 차단'],
    [discord_js_1.PermissionFlagsBits.KickMembers, '멤버 추방'], [discord_js_1.PermissionFlagsBits.ModerateMembers, '멤버 타임아웃'], [discord_js_1.PermissionFlagsBits.ManageMessages, '메시지 관리'],
];
function giveRoleBlocker(role, by) {
    const bad = exports.DANGEROUS.find(([p]) => role.permissions.has(p));
    if (bad)
        return `${role.name} 역할에는 '${bad[1]}' 권한이 있어서 정할 수 없어요. 어드민에게 부탁해 주세요.`;
    if (role.position >= by.roles.highest.position)
        return `${role.name} 역할은 내 역할보다 높거나 같아서 정할 수 없어요. 어드민에게 부탁해 주세요.`;
    return null;
}
const NOT_GIVING_ACTIONS = ['logs.', 'updatenotice.', 'recruit.', 'decor.', 'automod.', 'ticket.', 'access.', 'dev.', 'momosetup.'];
const NOT_GIVING_KEYS = /ping|mention|exempt|exclude|staff|recruit/i;
const NOT_GIVING_COMMANDS = new Set(['자동관리', '로그-설정', '티켓-설정', '게임모집', '민쭌봇채널', '반응역할제거', '권한']);
const NOT_GIVING_OPTIONS = /알림|멘션|제외|예외|모집|태그|스태프/;
function givenRoleIds(action, body) {
    if (NOT_GIVING_ACTIONS.some(p => action.startsWith(p)))
        return [];
    const out = new Set();
    const walk = (v, depth) => {
        if (!v || typeof v !== 'object' || depth > 4)
            return;
        for (const [k, x] of Object.entries(v)) {
            if (/roleids?$/i.test(k) && !NOT_GIVING_KEYS.test(k))
                for (const r of Array.isArray(x) ? x : [x]) {
                    if (typeof r === 'string' && r)
                        out.add(r);
                }
            else
                walk(x, depth + 1);
        }
    };
    walk(body, 0);
    return [...out];
}
function webRoleBlocker(guild, action, body, by) {
    for (const id of givenRoleIds(action, body)) {
        const r = guild.roles.cache.get(id), why = r && giveRoleBlocker(r, by);
        if (why)
            return why;
    }
    return null;
}
const isGivingOption = (command, option) => !NOT_GIVING_COMMANDS.has(command) && !NOT_GIVING_OPTIONS.test(option);
exports.isGivingOption = isGivingOption;
