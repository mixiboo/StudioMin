"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.pressGranted = exports.canPress = exports.commandAllowed = exports.hasAnyGrant = exports.minLevel = exports.memberLevel = exports.accessHistory = exports.MAX_TARGETS = exports.LEVEL_RANK = void 0;
exports.onAccessChange = onAccessChange;
exports.guildAccess = guildAccess;
exports.tidyAccess = tidyAccess;
exports.saveAccess = saveAccess;
exports.undoAccess = undoAccess;
exports.setManagerRoles = setManagerRoles;
exports.setCommandTier = setCommandTier;
exports.levelOf = levelOf;
exports.isGranted = isGranted;
exports.canManage = canManage;
exports.manageMap = manageMap;
exports.commandDecision = commandDecision;
const jsonStore_1 = require("../utils/jsonStore");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const discord_js_1 = require("discord.js");
const permCategories_1 = require("./permCategories");
const commandCatalog_1 = require("./commandCatalog");
exports.LEVEL_RANK = { user: 0, manager: 1, admin: 2 };
exports.MAX_TARGETS = 25;
const MAX_HISTORY = 20;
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
const listeners = new Set();
function onAccessChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function guildAccess(guildId) {
    const g = load().guilds[guildId];
    const categories = {};
    for (const [k, r] of Object.entries(g?.categories || {}))
        categories[k] = { ...(r.min ? { min: r.min } : {}), roles: [...(r.roles || [])], users: [...(r.users || [])] };
    return {
        managerRoleIds: [...(g?.managerRoleIds || [])], commands: { ...(g?.commands || {}) }, categories,
        commandRoles: Object.fromEntries(Object.entries(g?.commandRoles || {}).map(([k, v]) => [k, [...v]])),
        showOpened: g?.showOpened !== false,
    };
}
const accessHistory = (guildId) => (load().guilds[guildId]?.history || []).map(h => ({ ...h, lines: [...h.lines] }));
exports.accessHistory = accessHistory;
const uniq = (v) => [...new Set(v)].slice(0, exports.MAX_TARGETS);
function tidyAccess(a) {
    const categories = {}, commandRoles = {}, commands = {};
    for (const [k, r] of Object.entries(a.categories)) {
        const def = (0, permCategories_1.permCategory)(k);
        if (!def)
            continue;
        const min = r.min && r.min !== def.base ? r.min : undefined, roles = uniq(r.roles), users = uniq(r.users);
        if (min || roles.length || users.length)
            categories[k] = { ...(min ? { min } : {}), roles, users };
    }
    for (const [k, v] of Object.entries(a.commandRoles))
        if (v.length)
            commandRoles[k] = uniq(v);
    for (const [k, v] of Object.entries(a.commands))
        if (v === 'manager' || v === 'admin')
            commands[k] = v;
    return { managerRoleIds: uniq(a.managerRoleIds), commands, categories, commandRoles, showOpened: a.showOpened !== false };
}
function write(guildId, next, history) {
    const d = load(), old = d.guilds[guildId], h = history ?? old?.history;
    d.guilds[guildId] = { ...tidyAccess(next), ...(h?.length ? { history: h } : {}) };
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
    for (const fn of listeners) {
        try {
            fn(guildId);
        }
        catch {
            console.error('권한 변경 알림 처리 실패');
        }
    }
}
function saveAccess(guildId, next, info) {
    if (!info)
        return write(guildId, next);
    const before = guildAccess(guildId), id = Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
    write(guildId, next, [{ id, at: Date.now(), by: info.by, via: info.via, lines: info.lines.slice(0, 40), before }, ...(0, exports.accessHistory)(guildId)].slice(0, MAX_HISTORY));
}
function undoAccess(guildId) {
    const h = (0, exports.accessHistory)(guildId), last = h.find(x => !x.undone);
    if (!last)
        return null;
    last.undone = true;
    write(guildId, { ...last.before, showOpened: last.before.showOpened !== false }, h);
    return last;
}
function setManagerRoles(guildId, roleIds) {
    write(guildId, { ...guildAccess(guildId), managerRoleIds: roleIds });
}
function setCommandTier(guildId, command, tier) {
    const g = guildAccess(guildId);
    if (tier === 'default')
        delete g.commands[command];
    else
        g.commands[command] = tier;
    write(guildId, g);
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
const envAdmins = () => new Set((process.env.DASHBOARD_ADMIN_IDS || '').split(/[\s,]+/).filter(Boolean));
const memberLevel = (m) => levelOf(m, !!m && envAdmins().has(m.id));
exports.memberLevel = memberLevel;
const hasRole = (m, ids) => ids.some(r => m.roles.cache?.has(r));
function isGranted(m, cat) {
    if (!m)
        return false;
    const r = guildAccess(m.guild.id).categories[cat];
    return !!r && (r.users.includes(m.id) || hasRole(m, r.roles));
}
const minLevel = (guildId, cat) => guildAccess(guildId).categories[cat]?.min ?? (0, permCategories_1.permCategory)(cat)?.base ?? 'manager';
exports.minLevel = minLevel;
function canManage(m, cat, level = (0, exports.memberLevel)(m)) {
    if (level === 'admin')
        return true;
    if (!m)
        return false;
    return isGranted(m, cat) || exports.LEVEL_RANK[level] >= exports.LEVEL_RANK[(0, exports.minLevel)(m.guild.id, cat)];
}
function manageMap(guildId, m, level, grants = true) {
    return Object.fromEntries(permCategories_1.PERM_CATEGORIES.map(c => [c.id, level === 'admin' || exports.LEVEL_RANK[level] >= exports.LEVEL_RANK[(0, exports.minLevel)(guildId, c.id)] || (grants && isGranted(m, c.id))]));
}
const hasAnyGrant = (m) => !!m && permCategories_1.PERM_CATEGORIES.some(c => isGranted(m, c.id));
exports.hasAnyGrant = hasAnyGrant;
function commandDecision(m, command) {
    const a = guildAccess(m.guild.id), level = (0, exports.memberLevel)(m), tier = a.commands[command], info = (0, commandCatalog_1.commandInfo)(command), cat = info?.category ?? null;
    const roles = a.commandRoles[command] || [];
    const adminCommand = !!info?.defaultPerm;
    if (level === 'admin')
        return { allow: tier ? true : null, granted: false, why: 'admin' };
    if (hasRole(m, roles))
        return { allow: true, granted: adminCommand, why: 'command-role' };
    if (tier === 'admin')
        return { allow: false, granted: false, why: 'tier' };
    const granted = !!cat && isGranted(m, cat);
    if (tier === 'manager') {
        const ok = granted || level === 'manager';
        return { allow: ok, granted: ok, why: granted ? 'granted' : 'tier' };
    }
    if (roles.length && !adminCommand)
        return { allow: granted || level === 'manager', granted, why: granted ? 'granted' : 'command-locked' };
    if (granted)
        return { allow: true, granted: true, why: 'granted' };
    if (cat && adminCommand) {
        const min = a.categories[cat]?.min;
        if (min === 'admin')
            return { allow: false, granted: false, why: 'locked' };
        if (min === 'manager' && (0, permCategories_1.permCategory)(cat)?.base === 'admin' && level === 'manager')
            return { allow: true, granted: true, why: 'lowered' };
    }
    return { allow: null, granted: false, why: 'default' };
}
const commandAllowed = (member, command) => commandDecision(member, command).allow;
exports.commandAllowed = commandAllowed;
const holdsCommandIn = (m, cat) => Object.entries(guildAccess(m.guild.id).commandRoles).some(([name, roles]) => { const c = (0, commandCatalog_1.commandInfo)(name); return c?.category === cat && !!c.defaultPerm && hasRole(m, roles); });
const canPress = (m, cat) => canManage(m, cat) || (!!m && holdsCommandIn(m, cat));
exports.canPress = canPress;
const pressGranted = (m, cat) => isGranted(m, cat) || holdsCommandIn(m, cat);
exports.pressGranted = pressGranted;
(0, jsonStore_1.cleanOnLeave)(id => (0, jsonStore_1.dropKey)(load().guilds, id) && (save(), true));
