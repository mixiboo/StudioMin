import { ChannelType, ChatInputCommandInteraction, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { liveRanking, refreshRanking, setLiveRanking } from '../services/liveRanking';

export const data = new SlashCommandBuilder()
    .setName('실시간-랭킹')
    .setDescription('이 채널에 음성 채널 총 시간·채팅 총 횟수·레벨 실시간 랭킹을 띄웁니다.')
    .addBooleanOption(o => o.setName('끄기').setDescription('실시간 랭킹을 끕니다.'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false);

export async function execute(i: ChatInputCommandInteraction) {
    if (!i.guild || !i.channel) return i.reply({ content: '서버 채널에서만 사용할 수 있어요.', ephemeral: true });
    if (i.options.getBoolean('끄기')) {
        const old = liveRanking(i.guild.id);
        setLiveRanking(i.guild.id, undefined);
        return i.reply({ content: old ? '실시간 랭킹을 껐어요. 올라가 있던 메시지는 그대로 두었어요.' : '실시간 랭킹이 켜져 있지 않아요.', ephemeral: true });
    }
    if (i.channel.type !== ChannelType.GuildText && i.channel.type !== ChannelType.GuildAnnouncement) return i.reply({ content: '일반 채팅 채널에서 써 주세요.', ephemeral: true });
    const me = await i.guild.members.fetchMe();
    if (!i.channel.permissionsFor(me).has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.ReadMessageHistory]))
        return i.reply({ content: '봇에 이 채널의 보기·메시지 보내기·임베드·기록 보기 권한이 필요해요.', ephemeral: true });
    await i.deferReply({ ephemeral: true });
    const old = liveRanking(i.guild.id);
    setLiveRanking(i.guild.id, { channelId: i.channel.id, messageId: old?.channelId === i.channel.id ? old.messageId : undefined });
    await refreshRanking(i.client, i.guild.id);
    return i.editReply('✅ 이 채널에 실시간 랭킹을 띄웠어요. 5분마다 새로 고쳐져요. 음성 시간과 채팅 횟수는 기록을 시작한 뒤부터 쌓여요.');
}
