import {
    GuildMember,
    PartialGuildMember,
    EmbedBuilder,
    TextChannel,
} from 'discord.js';
import { db } from '../services/database';
import { t } from '../services/localization';
import { createEmbed } from '../utils/embed';

export async function handleGuildMemberRemove(
    member: GuildMember | PartialGuildMember
): Promise<void> {
    const guildId = member.guild.id;

    // 서버 로그(입장·퇴장·강퇴)는 src/services/serverLog.ts에서 보내요.

    // =========================
    // 2. 퇴장 메시지
    // =========================
    try {
        const guildConfig = await db.guild.findUnique({
            where: { id: guildId },
        });

        if (!guildConfig?.leaveChannelId) return;

        const channel = member.guild.channels.cache.get(
            guildConfig.leaveChannelId
        ) as TextChannel;

        if (!channel) return;

        const message = (guildConfig.leaveMessage || '{user} has left the server.')
            .replace(/{user}/g, member.toString())
            .replace(/{username}/g, member.user.username)
            .replace(/{server}/g, member.guild.name)
            .replace(/{memberCount}/g, member.guild.memberCount.toString());

        const embed = createEmbed('error')
            .setTitle('👋 멤버 퇴장')
            .setDescription(message)
            .setThumbnail(member.user.displayAvatarURL());

        await channel.send({ embeds: [embed] });
    } catch (error) {
        console.error('leave system 처리 오류:', error);
    }
}
