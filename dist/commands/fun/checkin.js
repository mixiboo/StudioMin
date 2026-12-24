"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const funViews_1 = require("../../services/funViews");
const dashboardLink_1 = require("../../utils/dashboardLink");
const petInvite_1 = require("../../utils/petInvite");
exports.data = new discord_js_1.SlashCommandBuilder().setName('출석').setDescription('오늘 출석하고 포인트를 받아요. 매일 이어서 출석하면 보너스가 붙어요.').setDMPermission(false);
async function execute(i) {
    if (!i.guildId)
        return i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true });
    return i.reply({ content: (0, funViews_1.doCheckin)(i.guildId, i.user.id), components: (0, dashboardLink_1.withDashboard)((0, petInvite_1.petInvite)(i.guildId, i.user.id), 'points', i.guildId, '내 포인트', '💰'), ephemeral: true });
}
