"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.expectedCommands = exports.shownToAll = exports.commandBody = void 0;
exports.commandsFor = commandsFor;
exports.menusFor = menusFor;
exports.openedCommands = openedCommands;
exports.deployCommands = deployCommands;
exports.deployManagerCommands = deployManagerCommands;
exports.redeployCommands = redeployCommands;
exports.refreshOpenedCommands = refreshOpenedCommands;
const discord_js_1 = require("discord.js");
const config_1 = require("./config");
const commands_1 = require("./commands");
const context_1 = require("./commands/context");
const features_1 = require("./features");
const bots_1 = require("./bots");
const dashboardAccess_1 = require("./services/dashboardAccess");
const commandCatalog_1 = require("./services/commandCatalog");
const permCategories_1 = require("./services/permCategories");
function commandsFor(role, split) {
    const over = split ? null : (0, commandCatalog_1.overCommands)();
    return Object.values(commands_1.commands).filter(c => {
        if (over)
            return role === 'member' && !over.has(c.data.name);
        const owner = bots_1.COMMAND_BOT[c.data.name] ?? 'member';
        return owner === 'both' || owner === role;
    });
}
function menusFor(role, split) {
    const own = (bot) => split ? bot === role : role === 'member';
    return [...(own('manager') ? context_1.contextCommands : []), ...features_1.features.menus.filter(m => own(m.bot))];
}
function openedCommands(guilds = (0, bots_1.allGuilds)()) {
    const out = new Set(), list = (0, commandCatalog_1.commandCatalog)().filter(c => c.defaultPerm);
    for (const g of guilds) {
        const a = (0, dashboardAccess_1.guildAccess)(g.id);
        if (!a.showOpened)
            continue;
        const lacks = (id, bits) => { const r = g.roles.cache.get(id); return !!r && !r.permissions.has(bits); };
        for (const c of list) {
            if (out.has(c.name))
                continue;
            const bits = BigInt(c.defaultPerm), cat = c.category ? (0, permCategories_1.permCategory)(c.category) : undefined, rule = c.category ? a.categories[c.category] : undefined, tier = a.commands[c.name];
            const roles = [...(a.commandRoles[c.name] || []), ...(tier === 'admin' ? [] : rule?.roles || []), ...(tier === 'manager' || (!tier && cat?.base === 'admin' && rule?.min === 'manager') ? a.managerRoleIds : [])];
            const users = tier === 'admin' ? [] : rule?.users || [];
            if (roles.some(r => lacks(r, bits)) || users.some(u => !g.members.cache.get(u)?.permissions.has(bits)))
                out.add(c.name);
        }
    }
    return out;
}
const commandBody = (list, opened) => list.map(c => {
    const j = c.data.toJSON();
    return opened.has(c.command ?? c.data.name) ? { ...j, default_member_permissions: null } : j;
});
exports.commandBody = commandBody;
const signature = (list, opened) => list.map(c => c.command ?? c.data.name).filter(n => opened.has(n)).sort().join(',');
const last = {};
const shown = {};
const shownToAll = (role, name) => !shown[role] || shown[role].has(name);
exports.shownToAll = shownToAll;
let isSplit = false;
const listOf = (role) => { const split = role === 'manager' || isSplit; return [...commandsFor(role, split), ...menusFor(role, split)]; };
async function put(role, token, clientId) {
    const rest = new discord_js_1.REST({ version: "10" }).setToken(token), list = listOf(role), opened = openedCommands();
    if (shown[role])
        shown[role] = new Set([...shown[role], ...opened]);
    await rest.put(discord_js_1.Routes.applicationCommands(clientId), { body: (0, exports.commandBody)(list, opened) });
    last[role] = signature(list, opened);
    shown[role] = opened;
}
async function deployCommands(split = false) {
    isSplit = split;
    console.log(`민쭌봇 전역 슬래시 명령어 ${commandsFor('member', split).length}개를 등록합니다.`);
    await put('member', config_1.config.DISCORD_TOKEN, config_1.config.DISCORD_CLIENT_ID);
    console.log("민쭌봇 전역 슬래시 명령어 등록을 완료했습니다.");
}
async function deployManagerCommands() {
    if (!config_1.config.MANAGER_DISCORD_TOKEN || !config_1.config.MANAGER_CLIENT_ID)
        return;
    console.log(`${bots_1.BOT_NAMES.manager} 전역 슬래시 명령어 ${commandsFor('manager', true).length}개를 등록합니다.`);
    await put('manager', config_1.config.MANAGER_DISCORD_TOKEN, config_1.config.MANAGER_CLIENT_ID);
    console.log(`${bots_1.BOT_NAMES.manager} 전역 슬래시 명령어 등록을 완료했습니다.`);
}
const expectedCommands = (role) => (0, exports.commandBody)(listOf(role), new Set()).map((c) => String(c.name));
exports.expectedCommands = expectedCommands;
async function redeployCommands() { await deployCommands(isSplit); await deployManagerCommands(); }
let timer;
function refreshOpenedCommands(delay = 5000) {
    clearTimeout(timer);
    timer = setTimeout(async () => {
        const opened = openedCommands();
        for (const role of ['member', 'manager']) {
            if (last[role] === undefined || last[role] === signature(listOf(role), opened))
                continue;
            try {
                await (role === 'member' ? deployCommands(isSplit) : deployManagerCommands());
            }
            catch (e) {
                console.error(`❌ ${bots_1.BOT_NAMES[role]} 명령어 보이기 설정 실패:`, e?.message);
            }
        }
    }, delay);
    timer.unref?.();
}
