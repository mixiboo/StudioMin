import { whyFailed } from '../utils/botPerms';
import { SlashCommandBuilder } from '@discordjs/builders';
import { ChannelType, ChatInputCommandInteraction, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { CHANGELOG } from '../services/changelog';
import { NOTICE_COLOR, pendingEntries, postUpdateNow, setUpdateNotice, updateNotice } from '../services/updateNotice';

// 업데이트 공지 채널 설정. 웹 대시보드 '업데이트 공지' 화면과 같은 설정을 바꿔요.
const ENTRY_CHOICES = CHANGELOG.slice(0, 25).map(e => ({ name: `${e.date} ${e.title}`.slice(0, 100), value: e.id }));

export const data = new SlashCommandBuilder()
    .setName('업데이트공지')
    .setDescription('민쭌봇이 업데이트될 때마다 새 기능 공지를 올릴 채널을 정해요')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('채널').setDescription('업데이트 공지를 올릴 채널을 정하고 켜요')
        .addChannelOption(o => o.setName('채널').setDescription('공지 채널').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true))
        .addRoleOption(o => o.setName('멘션역할').setDescription('공지할 때 함께 부를 역할 (선택)')))
    .addSubcommand(s => s.setName('끄기').setDescription('업데이트 공지를 그만 올려요'))
    .addSubcommand(s => s.setName('올리기').setDescription('소식을 지금 바로 공지 채널에 올려요')
        .addStringOption(o => o.setName('소식').setDescription('비우면 가장 최근 소식이에요').addChoices(...ENTRY_CHOICES)))
    .addSubcommand(s => s.setName('확인').setDescription('지금 업데이트 공지 설정을 봐요'));

export async function execute(i: ChatInputCommandInteraction) {
    if (!i.guildId || !i.guild) return i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true });
    const sub = i.options.getSubcommand();
    if (sub === '채널') {
        const ch = i.options.getChannel('채널', true), role = i.options.getRole('멘션역할');
        if (role && role.id === i.guildId) return i.reply({ content: '@everyone은 멘션 역할로 고를 수 없어요.', ephemeral: true });
        const me = i.guild.members.me ?? await i.guild.members.fetchMe();
        const real = i.guild.channels.cache.get(ch.id);
        if (!real || !real.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks]))
            return i.reply({ content: `봇에 <#${ch.id}>의 보기·메시지 보내기·임베드 권한이 필요해요.`, ephemeral: true });
        setUpdateNotice(i.guildId, { channelId: ch.id, roleId: role?.id ?? null, enabled: true });
        return i.reply({ content: `✅ 이제 민쭌봇이 업데이트되면 <#${ch.id}>에 새 기능 공지를 임베드로 올려요.${role ? ` <@&${role.id}> 역할도 함께 불러요.` : ''}\n지금 소식을 바로 올려 보려면 \`/업데이트공지 올리기\`를 써 주세요.`, ephemeral: true, allowedMentions: { parse: [] } });
    }
    if (sub === '끄기') {
        setUpdateNotice(i.guildId, { enabled: false });
        return i.reply({ content: '✅ 업데이트 공지를 껐어요. 다시 켜면 그다음 업데이트부터 올려요.', ephemeral: true });
    }
    if (sub === '올리기') {
        await i.deferReply({ ephemeral: true });
        try {
            const e = await postUpdateNow(i.client, i.guild, i.options.getString('소식') || undefined);
            return i.editReply(`✅ "${e.title}" 소식을 <#${updateNotice(i.guildId).channelId}>에 올렸어요.`);
        } catch (err) {
            return i.editReply(`❌ ${whyFailed(err)}`);
        }
    }
    const s = updateNotice(i.guildId);
    const e = new EmbedBuilder().setTitle('🛠 업데이트 공지 설정').setColor(NOTICE_COLOR)
        .addFields(
            { name: '상태', value: s.enabled && s.channelId ? '🟢 켜짐' : '⚪ 꺼짐', inline: true },
            { name: '채널', value: s.channelId ? `<#${s.channelId}>` : '없음', inline: true },
            { name: '멘션 역할', value: s.roleId ? `<@&${s.roleId}>` : '없음', inline: true },
            { name: '아직 안 올린 소식', value: `${s.enabled ? pendingEntries(i.guildId).length : 0}개 (봇이 다시 켜질 때 올라가요)` },
        )
        .setFooter({ text: '대시보드 > 업데이트 공지에서도 바꿀 수 있어요.' });
    return i.reply({ embeds: [e], ephemeral: true, allowedMentions: { parse: [] } });
}
