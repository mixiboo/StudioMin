import { whyFailed } from '../utils/botPerms';
import { SlashCommandBuilder } from '@discordjs/builders';
import { ChannelType, ChatInputCommandInteraction, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { LIVE_COLOR, LIVE_KINDS, changeText, liveNotice, overlapKinds, recentChanges, setLiveNotice } from '../services/liveSync';
import { dashboardRows } from '../utils/dashboardLink';

// 실시간 변경 알림 설정. 웹 대시보드 '실시간 변경 알림' 화면과 같은 설정을 바꿔요.

export const data = new SlashCommandBuilder()
    .setName('변경알림')
    .setDescription('채널, 역할, 서버 정보가 바뀌면 바로 불러왔다고 알려 줄 채널을 정해요')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('채널').setDescription('알림을 올릴 채널을 정하고 켜요')
        .addChannelOption(o => o.setName('채널').setDescription('관리진만 보는 채널을 추천해요').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true))
        .addBooleanOption(o => o.setName('봇이바꾼것도').setDescription('꾸미기나 음성방처럼 봇이 바꾼 것도 알려요 (기본: 아니요)')))
    .addSubcommand(s => s.setName('끄기').setDescription('디스코드 알림을 그만 올려요. 대시보드는 계속 바로 바뀌어요'))
    .addSubcommand(s => s.setName('확인').setDescription('지금 설정과 최근에 바뀐 것을 봐요'));

export async function execute(i: ChatInputCommandInteraction) {
    if (!i.inCachedGuild()) return i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true });
    const sub = i.options.getSubcommand(), components = dashboardRows([['livesync', '대시보드에서 바꾸기', '🌐']], i.guildId);
    if (sub === '채널') {
        const channelId = i.options.getChannel('채널', true).id, botToo = i.options.getBoolean('봇이바꾼것도');
        try { setLiveNotice(i.guild, { enabled: true, channelId, ...(botToo === null ? {} : { skipBot: !botToo }) }); }
        catch (e) { return i.reply({ content: `❌ ${whyFailed(e)}`, ephemeral: true }); }
        const same = overlapKinds(i.guild).map(k => LIVE_KINDS[k]);
        return i.reply({ content: `✅ 이제 서버가 바뀌면 <#${channelId}>에 모아서 알려 드려요.${same.length ? `\n⚠️ 서버 로그도 이 채널에 ${same.join(', ')} 변경을 남기고 있어서 두 번 올라와요. 채널을 다르게 정하는 걸 추천해요.` : ''}`, components, ephemeral: true });
    }
    if (sub === '끄기') {
        setLiveNotice(i.guild, { enabled: false });
        return i.reply({ content: '✅ 디스코드 알림을 껐어요. 대시보드는 계속 바로 바뀌어요.', ephemeral: true });
    }
    const s = liveNotice(i.guildId), recent = recentChanges(i.guildId).slice(0, 8);
    const e = new EmbedBuilder().setTitle('🔄 실시간 변경 알림').setColor(LIVE_COLOR).addFields(
        { name: '디스코드 알림', value: s.enabled ? '🟢 켜짐' : '⚪ 꺼짐', inline: true },
        { name: '채널', value: s.channelId ? `<#${s.channelId}>` : '없음', inline: true },
        { name: '알리는 것', value: s.kinds.map(k => LIVE_KINDS[k]).join(', ') || '없음', inline: true },
        { name: '최근에 바뀐 것', value: recent.map(c => `<t:${Math.floor(c.at / 1000)}:R> ${changeText(c, true)}`).join('\n').slice(0, 1024) || '아직 없어요.' });
    return i.reply({ embeds: [e], components, ephemeral: true, allowedMentions: { parse: [] } });
}
