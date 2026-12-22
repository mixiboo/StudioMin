import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { cardEditor, cardMessage } from '../../services/playViews';
import { progress } from '../../services/playRun';
import { guarded, human } from './common';

export const data = new SlashCommandBuilder().setName('프로필').setDescription('레벨·뱃지·펫을 한 장에 담은 프로필 카드를 봐요.').setDMPermission(false)
    .addSubcommand(s => s.setName('보기').setDescription('프로필 카드를 채널에 보여 줘요.').addUserOption(o => o.setName('멤버').setDescription('비우면 나')))
    .addSubcommand(s => s.setName('꾸미기').setDescription('내 카드의 배경, 대표 뱃지, 한마디를 바꿔요.'));

export const execute = (raw: ChatInputCommandInteraction) => guarded(raw, async i => {
    if (i.options.getSubcommand() === '꾸미기') return i.reply({ ...cardEditor(i.guildId, i.user.id), ephemeral: true });
    const id = human(i, '멤버', false).id;
    await i.deferReply(); progress(i.guildId, id);
    return i.editReply(await cardMessage(i.guild, id));
});
