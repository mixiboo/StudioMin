import { ChatInputCommandInteraction, EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { leaderboard } from '../../services/levels';

export const data = new SlashCommandBuilder()
    .setName('순위')
    .setDescription('서버 레벨 순위 상위 10명을 보여줍니다.')
    .setDMPermission(false);

export async function execute(i: ChatInputCommandInteraction) {
    if (!i.guildId) return i.reply({ content: '서버에서만 사용할 수 있습니다.', ephemeral: true });
    const top = leaderboard(i.guildId, 10);
    const medal = ['🥇', '🥈', '🥉'];
    const e = new EmbedBuilder().setColor(0xF1C40F).setTitle(`🏆 ${i.guild?.name || ''} 레벨 순위`)
        .setDescription(top.length ? top.map((u, n) => `${medal[n] || `${n + 1}.`} <@${u.id}> · 레벨 **${u.level}** · ${u.xp.toLocaleString('ko-KR')} XP`).join('\n') : '아직 경험치를 얻은 멤버가 없어요.');
    return i.reply({ embeds: [e], allowedMentions: { parse: [] } });
}
