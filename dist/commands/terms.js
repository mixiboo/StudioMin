"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const consentGate_1 = require("../services/consentGate");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('약관')
    .setDescription('이용약관과 개인정보 처리방침을 보고, 동의하거나 취소해요.')
    .setDMPermission(false);
async function execute(i) {
    return i.reply({ ...(0, consentGate_1.termsMessage)(i.user.id), ephemeral: true });
}
