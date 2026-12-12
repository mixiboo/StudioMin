import {
    GuildMember,
    PartialGuildMember,
    TextChannel,
} from 'discord.js';
import { db } from '../services/database';
import { memberEmbed } from '../services/manageTemplates';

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

        const embed = memberEmbed('leave', guildConfig, {
            mention: member.toString(), username: member.user?.username ?? '알 수 없는 멤버', avatar: member.user?.displayAvatarURL(),
            server: member.guild.name, memberCount: member.guild.memberCount,
        });

        await channel.send({ embeds: [embed] });
    } catch (error) {
        console.error('leave system 처리 오류:', error);
    }
}
