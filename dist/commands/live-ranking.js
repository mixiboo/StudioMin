"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const liveRanking_1 = require("../services/liveRanking");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('실시간-랭킹')
    .setDescription('이 채널에 음성 채널 총 시간·채팅 총 횟수·레벨 실시간 랭킹을 띄웁니다.')
    .addBooleanOption(o => o.setName('끄기').setDescription('실시간 랭킹을 끕니다.'))
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .setDMPermission(false);
async function execute(i) {
    if (!i.guild || !i.channel)
        return i.reply({ content: '서버 채널에서만 사용할 수 있어요.', ephemeral: true });
    if (i.options.getBoolean('끄기')) {
        const old = (0, liveRanking_1.liveRanking)(i.guild.id);
        (0, liveRanking_1.setLiveRanking)(i.guild.id, undefined);
        return i.reply({ content: old ? '실시간 랭킹을 껐어요. 올라가 있던 메시지는 그대로 두었어요.' : '실시간 랭킹이 켜져 있지 않아요.', ephemeral: true });
    }
    if (i.channel.type !== discord_js_1.ChannelType.GuildText && i.channel.type !== discord_js_1.ChannelType.GuildAnnouncement)
        return i.reply({ content: '일반 채팅 채널에서 써 주세요.', ephemeral: true });
    const me = await i.guild.members.fetchMe();
    if (!i.channel.permissionsFor(me).has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.EmbedLinks, discord_js_1.PermissionFlagsBits.ReadMessageHistory]))
        return i.reply({ content: '봇에 이 채널의 보기·메시지 보내기·임베드·기록 보기 권한이 필요해요.', ephemeral: true });
    await i.deferReply({ ephemeral: true });
    const old = (0, liveRanking_1.liveRanking)(i.guild.id);
    (0, liveRanking_1.setLiveRanking)(i.guild.id, { channelId: i.channel.id, messageId: old?.channelId === i.channel.id ? old.messageId : undefined });
    await (0, liveRanking_1.refreshRanking)(i.client, i.guild.id);
    return i.editReply('✅ 이 채널에 실시간 랭킹을 띄웠어요. 5분마다 새로 고쳐져요. 음성 시간과 채팅 횟수는 기록을 시작한 뒤부터 쌓여요.');
}
