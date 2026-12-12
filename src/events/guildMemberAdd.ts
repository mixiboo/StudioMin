import { GuildMember, TextChannel } from 'discord.js';
import { db } from '../services/database';
import { memberEmbed } from '../services/manageTemplates';

export async function handleGuildMemberAdd(member: GuildMember): Promise<void> {
    const guildId = member.guild.id;

    // 서버 로그(입장·퇴장·강퇴)는 src/services/serverLog.ts에서 보내요.

    // =========================
    // 2. 환영 / 자동 역할
    // =========================
    try {
        const guildConfig = await db.guild.findUnique({
            where: { id: guildId },
        });

        if (!guildConfig) return;

        // 환영 메시지
        if (guildConfig.welcomeChannelId) {
            const channel = member.guild.channels.cache.get(
                guildConfig.welcomeChannelId
            ) as TextChannel;

            if (channel) {
                const embed = memberEmbed('welcome', guildConfig, {
                    mention: member.toString(), username: member.user.username, avatar: member.user.displayAvatarURL(),
                    server: member.guild.name, memberCount: member.guild.memberCount,
                });
                await channel.send({ embeds: [embed] });
            }
        }

        // 자동 역할
        if (guildConfig.autoRoleId) {
            const role = member.guild.roles.cache.get(guildConfig.autoRoleId);

            if (role) {
                try {
                    await member.roles.add(role);
                } catch (error) {
                    console.error('자동 역할 지급 실패:', error);
                }
            }
        }
    } catch (error) {
        console.error('welcome system 처리 오류:', error);
    }
}
