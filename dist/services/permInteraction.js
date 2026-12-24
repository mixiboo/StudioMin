"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.canManageHere = void 0;
exports.applyButtonPerms = applyButtonPerms;
exports.commandRefusal = commandRefusal;
exports.applyCommandPerms = applyCommandPerms;
const discord_js_1 = require("discord.js");
const dashboardAccess_1 = require("./dashboardAccess");
const commandCatalog_1 = require("./commandCatalog");
const permCategories_1 = require("./permCategories");
const permRoleGuard_1 = require("./permRoleGuard");
const HELD = discord_js_1.PermissionFlagsBits.ManageGuild | discord_js_1.PermissionFlagsBits.ManageMessages | discord_js_1.PermissionFlagsBits.ManageChannels;
function setPerms(i, change) {
    const now = i.memberPermissions?.bitfield ?? 0n;
    i.memberPermissions = new discord_js_1.PermissionsBitField(change(now)).freeze();
}
const raise = (i, bits = 0n) => setPerms(i, b => b | HELD | bits);
const lower = (i, bits = 0n) => setPerms(i, b => b & ~(HELD | bits | discord_js_1.PermissionFlagsBits.Administrator));
const isAdmin = (m) => (0, dashboardAccess_1.memberLevel)(m) === 'admin';
const locked = (m, cat) => (0, dashboardAccess_1.guildAccess)(m.guild.id).categories[cat]?.min === 'admin';
function applyButtonPerms(i, customId) {
    if (!i.inCachedGuild())
        return;
    const cat = (0, permCategories_1.categoryForCustomId)(customId), m = i.member;
    if (!cat || isAdmin(m))
        return;
    if ((0, dashboardAccess_1.pressGranted)(m, cat) || ((0, permCategories_1.permCategory)(cat)?.base === 'admin' && (0, dashboardAccess_1.canManage)(m, cat)))
        raise(i);
    else if (locked(m, cat))
        lower(i);
}
function commandRefusal(m, command, d) {
    const info = (0, commandCatalog_1.commandInfo)(command), cat = info?.category ? (0, permCategories_1.permCategory)(info.category) : undefined, a = (0, dashboardAccess_1.guildAccess)(m.guild.id);
    if (d.why === 'command-locked')
        return `/${command}은(는) 정해 둔 역할만 쓸 수 있어요. (${(a.commandRoles[command] || []).map(r => `<@&${r}>`).join(' ')})`;
    const tag = cat ? ` (${cat.emoji} ${cat.label})` : '';
    if (d.why === 'tier')
        return `이 명령어는 ${a.commands[command] === 'admin' ? '어드민만' : '매니저부터'} 쓸 수 있어요.${tag}`;
    if (cat && (0, dashboardAccess_1.minLevel)(m.guild.id, cat.id) === 'admin')
        return `이 명령어는 어드민이나 이 기능을 맡은 사람만 쓸 수 있어요.${tag}`;
    return `이 명령어를 쓸 권한이 없어요.${cat ? ` 필요하면 어드민에게 **${cat.emoji} ${cat.label}** 기능을 맡겨 달라고 부탁해 주세요.` : ''}`;
}
function applyCommandPerms(i, command, defaultPerm, checkDefault = true) {
    const bits = defaultPerm ? BigInt(defaultPerm) : 0n;
    if (!i.inCachedGuild())
        return checkDefault && bits && !i.memberPermissions?.has(bits) ? '이 명령어를 쓸 권한이 없어요.' : null;
    const m = i.member, d = (0, dashboardAccess_1.commandDecision)(m, command), cat = (0, commandCatalog_1.commandInfo)(command)?.category ?? null;
    if (d.allow === false)
        return commandRefusal(m, command, d);
    if (d.allow === null && checkDefault && bits && !i.memberPermissions.has(bits))
        return commandRefusal(m, command, d);
    if (d.granted)
        raise(i, bits);
    else if (cat && !isAdmin(m) && locked(m, cat))
        lower(i);
    return d.granted && (0, dashboardAccess_1.memberLevel)(m) === 'user' && i.isChatInputCommand() ? givenRoleBlocker(i, m) : null;
}
function givenRoleBlocker(i, m) {
    const walk = (list) => {
        for (const o of list) {
            if (o.options) {
                const why = walk(o.options);
                if (why)
                    return why;
            }
            if (o.type === discord_js_1.ApplicationCommandOptionType.Role && (0, permRoleGuard_1.isGivingOption)(i.commandName, o.name)) {
                const r = m.guild.roles.cache.get(o.role?.id ?? ''), why = r && (0, permRoleGuard_1.giveRoleBlocker)(r, m);
                if (why)
                    return why;
            }
        }
        return null;
    };
    return walk(i.options.data);
}
const canManageHere = (m, cat, own) => isAdmin(m) || (0, dashboardAccess_1.pressGranted)(m, cat) || (own && !locked(m, cat));
exports.canManageHere = canManageHere;
