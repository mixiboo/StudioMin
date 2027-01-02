"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.execute = exports.data = void 0;
const discord_js_1 = require("discord.js");
const bots_1 = require("../bots");
const inquiry_1 = require("../services/inquiry");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('문의')
    .setDescription('봇에 대해 궁금한 점이나 불편한 점을 개발자에게 물어봐요.')
    .setDMPermission(false);
const execute = (i) => (0, inquiry_1.openInquiry)(i, (0, bots_1.managerClient)() && i.client === (0, bots_1.managerClient)() ? 'manager' : 'member');
exports.execute = execute;
