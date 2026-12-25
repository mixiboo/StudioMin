"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const credits_1 = require("../utils/credits");
exports.data = new discord_js_1.SlashCommandBuilder().setName('핑').setDescription('봇의 응답 속도를 확인합니다.');
async function execute(i) { return i.reply({ content: `🏓 응답 지연: ${i.client.ws.ping}ms\n-# ${(0, credits_1.sourceLine)()}`, flags: ['Ephemeral', 'SuppressEmbeds'] }); }
