"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.commandsFor = commandsFor;
exports.menusFor = menusFor;
exports.deployCommands = deployCommands;
exports.deployManagerCommands = deployManagerCommands;
const discord_js_1 = require("discord.js");
const config_1 = require("./config");
const commands_1 = require("./commands");
const context_1 = require("./commands/context");
const features_1 = require("./features");
const bots_1 = require("./bots");
function commandsFor(role, split) {
    return Object.values(commands_1.commands).filter(c => {
        if (!split)
            return role === 'member';
        const owner = bots_1.COMMAND_BOT[c.data.name] ?? 'member';
        return owner === 'both' || owner === role;
    });
}
function menusFor(role, split) {
    const own = (bot) => split ? bot === role : role === 'member';
    return [...(own('manager') ? context_1.contextCommands : []), ...features_1.features.menus.filter(m => own(m.bot))];
}
async function put(token, clientId, list) {
    const rest = new discord_js_1.REST({ version: "10" }).setToken(token);
    await rest.put(discord_js_1.Routes.applicationCommands(clientId), { body: list.map(c => c.data.toJSON()) });
}
async function deployCommands(split = false) {
    const list = commandsFor('member', split);
    console.log(`민쭌봇 전역 슬래시 명령어 ${list.length}개를 등록합니다.`);
    await put(config_1.config.DISCORD_TOKEN, config_1.config.DISCORD_CLIENT_ID, [...list, ...menusFor('member', split)]);
    console.log("민쭌봇 전역 슬래시 명령어 등록을 완료했습니다.");
}
async function deployManagerCommands() {
    if (!config_1.config.MANAGER_DISCORD_TOKEN || !config_1.config.MANAGER_CLIENT_ID)
        return;
    const list = commandsFor('manager', true);
    console.log(`${bots_1.BOT_NAMES.manager} 전역 슬래시 명령어 ${list.length}개를 등록합니다.`);
    await put(config_1.config.MANAGER_DISCORD_TOKEN, config_1.config.MANAGER_CLIENT_ID, [...list, ...menusFor('manager', true)]);
    console.log(`${bots_1.BOT_NAMES.manager} 전역 슬래시 명령어 등록을 완료했습니다.`);
}
