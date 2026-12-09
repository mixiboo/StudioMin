"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.LEVEL_RANK = void 0;
exports.guildAccess = guildAccess;
exports.setManagerRoles = setManagerRoles;
exports.setCommandTier = setCommandTier;
exports.levelOf = levelOf;
exports.commandAllowed = commandAllowed;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const discord_js_1 = require("discord.js");
exports.LEVEL_RANK = { user: 0, manager: 1, admin: 2 };
const file = () => node_path_1.default.resolve(process.env.DASHBOARD_ACCESS_FILE || 'data/dashboard-access.json');
let data;
function load() {
    if (data)
        return data;
    const f = file();
    if (node_fs_1.default.existsSync(f)) {
        const loaded = JSON.parse(node_fs_1.default.readFileSync(f, 'utf8'));
        if (!loaded || typeof loaded.guilds !== 'object')
            throw new Error('대시보드 권한 파일 형식이 잘못되었습니다. 원본을 백업하고 확인해주세요.');
        data = loaded;
    }
    else
        data = { guilds: {} };
    return data;
}
function save() { const f = file(); node_fs_1.default.mkdirSync(node_path_1.default.dirname(f), { recursive: true }); node_fs_1.default.writeFileSync(f + '.tmp', JSON.stringify(load(), null, 2)); node_fs_1.default.renameSync(f + '.tmp', f); }
function guildAccess(guildId) {
    const g = load().guilds[guildId];
    return { managerRoleIds: [...(g?.managerRoleIds || [])], commands: { ...(g?.commands || {}) } };
}
function update(guildId, next) {
    const d = load(), old = d.guilds[guildId];
    d.guilds[guildId] = next;
    try {
        save();
    }
    catch (e) {
        if (old)
            d.guilds[guildId] = old;
        else
            delete d.guilds[guildId];
        throw e;
    }
}
function setManagerRoles(guildId, roleIds) {
    update(guildId, { ...guildAccess(guildId), managerRoleIds: [...new Set(roleIds)].slice(0, 25) });
}
function setCommandTier(guildId, command, tier) {
    const g = guildAccess(guildId);
    if (tier === 'default')
        delete g.commands[command];
    else
        g.commands[command] = tier;
    update(guildId, g);
}
function levelOf(member, extraAdmin = false) {
    if (extraAdmin)
        return 'admin';
    if (!member)
        return 'user';
    if (member.guild.ownerId === member.id || member.permissions.has(discord_js_1.PermissionFlagsBits.Administrator))
        return 'admin';
    if (member.permissions.has(discord_js_1.PermissionFlagsBits.ManageGuild))
        return 'manager';
    const roles = guildAccess(member.guild.id).managerRoleIds;
    if (roles.length && roles.some(r => member.roles.cache?.has(r)))
        return 'manager';
    return 'user';
}
function commandAllowed(member, command) {
    const tier = guildAccess(member.guild.id).commands[command];
    if (!tier || tier === 'default')
        return null;
    const adminIds = new Set((process.env.DASHBOARD_ADMIN_IDS || '').split(/[\s,]+/).filter(Boolean));
    return exports.LEVEL_RANK[levelOf(member, adminIds.has(member.id))] >= exports.LEVEL_RANK[tier];
}
