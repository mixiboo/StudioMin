"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deployCommands = deployCommands;
const discord_js_1 = require("discord.js");
const config_1 = require("./config");
const commands_1 = require("./commands");
const commandsData = Object.values(commands_1.commands).map((command) => command.data.toJSON());
const rest = new discord_js_1.REST({ version: "10" }).setToken(config_1.config.DISCORD_TOKEN);
async function deployCommands() {
    console.log("전역 슬래시 명령어를 등록합니다.");
    await rest.put(discord_js_1.Routes.applicationCommands(config_1.config.DISCORD_CLIENT_ID), { body: commandsData });
    console.log("전역 슬래시 명령어 등록을 완료했습니다.");
}
