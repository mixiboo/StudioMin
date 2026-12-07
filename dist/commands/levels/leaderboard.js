"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const levels_1 = require("../../services/levels");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('순위')
    .setDescription('서버 레벨 순위 상위 10명을 보여줍니다.')
    .setDMPermission(false);
async function execute(i) {
    if (!i.guildId)
        return i.reply({ content: '서버에서만 사용할 수 있습니다.', ephemeral: true });
    const top = (0, levels_1.leaderboard)(i.guildId, 10);
    const medal = ['🥇', '🥈', '🥉'];
    const e = new discord_js_1.EmbedBuilder().setColor(0xF1C40F).setTitle(`🏆 ${i.guild?.name || ''} 레벨 순위`)
        .setDescription(top.length ? top.map((u, n) => `${medal[n] || `${n + 1}.`} <@${u.id}> · 레벨 **${u.level}** · ${u.xp.toLocaleString('ko-KR')} XP`).join('\n') : '아직 경험치를 얻은 멤버가 없어요.');
    return i.reply({ embeds: [e], allowedMentions: { parse: [] } });
}
