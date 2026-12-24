import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { doCheckin } from '../../services/funViews';
import { withDashboard } from '../../utils/dashboardLink';
import { petInvite } from '../../utils/petInvite';

export const data = new SlashCommandBuilder().setName('출석').setDescription('오늘 출석하고 포인트를 받아요. 매일 이어서 출석하면 보너스가 붙어요.').setDMPermission(false);

export async function execute(i: ChatInputCommandInteraction) {
    if (!i.guildId) return i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true });
    return i.reply({ content: doCheckin(i.guildId, i.user.id), components: withDashboard(petInvite(i.guildId, i.user.id), 'points', i.guildId, '내 포인트', '💰'), ephemeral: true });
}
