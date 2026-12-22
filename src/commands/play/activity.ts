import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { activityBoardEmbed, activityMessage } from '../../services/playViews';
import { withDashboard } from '../../utils/dashboardLink';
import { guarded } from './common';

export const data = new SlashCommandBuilder().setName('활동').setDescription('이번 주에 음성방에서 얼마나 놀았는지 봐요.').setDMPermission(false)
    .addSubcommand(s => s.setName('보기').setDescription('내 이번 주 음성방 활동을 그래프로 봐요.').addBooleanOption(o => o.setName('공개').setDescription('채널에 모두 보이게 올려요 (기본: 나만 보기)')))
    .addSubcommand(s => s.setName('순위').setDescription('이번 주 음성방 순위 10명을 봐요.'));

export const execute = (raw: ChatInputCommandInteraction) => guarded(raw, async i => {
    if (i.options.getSubcommand() === '순위') return i.reply({ embeds: [activityBoardEmbed(i.guild)], components: withDashboard([], 'activity', i.guildId, '활동 화면', '📊'), allowedMentions: { parse: [] } });
    await i.deferReply({ ephemeral: i.options.getBoolean('공개') !== true });
    return i.editReply(await activityMessage(i.guild, i.user.id));
});
