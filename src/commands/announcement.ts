import { whyFailed } from '../utils/botPerms';
import { ChannelType, ChatInputCommandInteraction, PermissionFlagsBits, SlashCommandBuilder, TextChannel, NewsChannel, escapeMarkdown } from 'discord.js';
import { addAnnouncement, announcementPayload, pauseAnnouncement, sendAnnouncementNow, formatKst, listAnnouncements, parseColor, parseWhen, removeAnnouncement, repeatLabels, type Repeat } from '../services/announcements';

export const data = new SlashCommandBuilder()
    .setName('예약공지')
    .setDescription('정해진 시간에 임베드 공지를 자동으로 올립니다. (한국 시간 기준)')
    .setDMPermission(false)
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('추가').setDescription('예약 공지를 만듭니다.')
        .addChannelOption(o => o.setName('채널').setDescription('올릴 채널').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true))
        .addStringOption(o => o.setName('시간').setDescription('예: 18:00, 내일 9:00, 12-25 18:00, 2026-12-25 18:00, 30분 뒤').setRequired(true).setMaxLength(30))
        .addStringOption(o => o.setName('내용').setDescription('공지 내용. 줄바꿈은 \\n 으로 씁니다.').setRequired(true).setMaxLength(2000))
        .addStringOption(o => o.setName('제목').setDescription('임베드 제목').setMaxLength(200))
        .addStringOption(o => o.setName('반복').setDescription('반복 (기본: 한 번)').addChoices({ name: '한 번', value: 'once' }, { name: '매일', value: 'daily' }, { name: '매주', value: 'weekly' }))
        .addRoleOption(o => o.setName('멘션').setDescription('함께 알릴 역할 (@everyone 선택 가능)'))
        .addStringOption(o => o.setName('색상').setDescription('#5865F2 또는 빨강·주황·노랑·초록·파랑·보라·분홍').setMaxLength(10)))
    .addSubcommand(s => s.setName('목록').setDescription('예약된 공지를 봅니다.'))
    .addSubcommand(s => s.setName('삭제').setDescription('예약 공지를 지웁니다.')
        .addStringOption(o => o.setName('공지id').setDescription('목록에 나온 ID').setRequired(true).setMaxLength(10)))
    .addSubcommand(s => s.setName('일시정지').setDescription('예약 공지를 멈추거나 다시 켭니다. 다시 실행하면 바뀝니다.')
        .addStringOption(o => o.setName('공지id').setDescription('목록에 나온 ID').setRequired(true).setMaxLength(10)))
    .addSubcommand(s => s.setName('지금보내기').setDescription('예약은 그대로 두고 지금 한 번 올립니다.')
        .addStringOption(o => o.setName('공지id').setDescription('목록에 나온 ID').setRequired(true).setMaxLength(10)))
    .addSubcommand(s => s.setName('미리보기').setDescription('예약 공지가 어떻게 보이는지 나에게만 보여줍니다.')
        .addStringOption(o => o.setName('공지id').setDescription('목록에 나온 ID').setRequired(true).setMaxLength(10)));

export async function execute(i: ChatInputCommandInteraction) {
    await i.deferReply({ ephemeral: true });
    try {
        if (!i.guild) throw new Error('서버에서만 사용할 수 있습니다.');
        const sub = i.options.getSubcommand();
        if (sub === '추가') {
            const channel = await i.guild.channels.fetch(i.options.getChannel('채널', true).id);
            if (!(channel instanceof TextChannel || channel instanceof NewsChannel)) throw new Error('채팅 채널을 골라주세요.');
            const me = await i.guild.members.fetchMe();
            if (!channel.permissionsFor(me).has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) throw new Error('봇에 그 채널의 보기·메시지 보내기·임베드 권한이 필요해요.');
            const role = i.options.getRole('멘션');
            if (role && (role.id === i.guild.id || !role.mentionable) && !i.memberPermissions?.has(PermissionFlagsBits.MentionEveryone)) throw new Error('이 역할을 멘션하려면 @everyone 멘션 권한이 필요해요.');
            if (role && (role.id === i.guild.id || !role.mentionable) && !channel.permissionsFor(me).has(PermissionFlagsBits.MentionEveryone)) throw new Error('봇에 그 채널의 @everyone 멘션 권한이 필요해요.');
            const at = parseWhen(i.options.getString('시간', true));
            if (!Number.isFinite(at)) throw new Error('시간을 알아보지 못했어요. 예: 18:00, 내일 9:00, 12-25 18:00, 30분 뒤');
            const a = addAnnouncement({ guildId: i.guild.id, channelId: channel.id, title: i.options.getString('제목') || '', content: i.options.getString('내용', true), color: parseColor(i.options.getString('색상')), mentionRoleId: role?.id, nextAt: at, repeat: (i.options.getString('반복') || 'once') as Repeat, creatorId: i.user.id });
            return i.editReply({ content: `✅ 예약했어요. ID \`${a.id}\` · <#${channel.id}> · ${formatKst(a.nextAt)} (<t:${Math.floor(a.nextAt / 1000)}:R>) · ${repeatLabels[a.repeat]}`, ...{ embeds: announcementPayload(a).embeds } });
        }
        if (sub === '목록') {
            const list = listAnnouncements(i.guild.id);
            return i.editReply(list.length ? list.map(a => `\`${a.id}\` · <#${a.channelId}> · ${formatKst(a.nextAt)} · ${repeatLabels[a.repeat]}${a.paused ? ' · ⏸ 멈춤' : ''} · ${escapeMarkdown((a.title || a.content).slice(0, 40))}`).join('\n') : '예약된 공지가 없어요.');
        }
        const id = i.options.getString('공지id', true).trim();
        if (sub === '삭제') { removeAnnouncement(i.guild.id, id); return i.editReply(`✅ 예약 공지 \`${id}\`를 지웠어요.`); }
        if (sub === '일시정지') {
            const cur = listAnnouncements(i.guild.id).find(x => x.id === id);
            if (!cur) throw new Error('그 ID의 예약 공지가 없어요.');
            const a = pauseAnnouncement(i.guild.id, id, !cur.paused);
            return i.editReply(a.paused ? `⏸ 예약 공지 \`${id}\`를 멈췄어요. 다시 실행하면 켜져요.` : `▶️ 예약 공지 \`${id}\`를 다시 켰어요. 다음: ${formatKst(a.nextAt)}`);
        }
        if (sub === '지금보내기') { await sendAnnouncementNow(i.client, i.guild.id, id); return i.editReply(`📣 예약 공지 \`${id}\`를 지금 올렸어요. 예약은 그대로예요.`); }
        const a = listAnnouncements(i.guild.id).find(x => x.id === id);
        if (!a) throw new Error('그 ID의 예약 공지가 없어요.');
        const p = announcementPayload(a);
        return i.editReply({ content: `미리보기 · ${formatKst(a.nextAt)} · ${repeatLabels[a.repeat]}${p.content ? ` · ${p.content} 멘션` : ''}`, embeds: p.embeds, allowedMentions: { parse: [] } });
    } catch (error) { return i.editReply(whyFailed(error, '예약 공지 처리에 실패했습니다.')); }
}
