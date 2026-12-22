import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { badgeMessage } from '../../services/playViews';
import { progress, takeNews } from '../../services/playRun';
import { guarded, human } from './common';

export const data = new SlashCommandBuilder().setName('업적').setDescription('내가 얻은 뱃지와 곧 얻을 수 있는 뱃지를 봐요.').setDMPermission(false)
    .addUserOption(o => o.setName('멤버').setDescription('비우면 나'));

export const execute = (raw: ChatInputCommandInteraction) => guarded(raw, async i => {
    const id = human(i, '멤버', false).id, mine = id === i.user.id;
    progress(i.guildId, id);
    const news = mine ? takeNews(i.guildId, id) : [];
    return i.reply({ ...badgeMessage(i.guild, id, mine), content: news.join('\n'), ephemeral: true });
});
