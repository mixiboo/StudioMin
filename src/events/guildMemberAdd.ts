import { GuildMember, EmbedBuilder, TextChannel } from 'discord.js';
import { db } from '../services/database';
import { t } from '../services/localization';
import { createEmbed } from '../utils/embed';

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
                const message = (guildConfig.welcomeMessage || t('events.member_join.default_message'))
                    .replace(/{user}/g, member.toString())
                    .replace(/{username}/g, member.user.username)
                    .replace(/{server}/g, member.guild.name)
                    .replace(/{memberCount}/g, member.guild.memberCount.toString());

                const embed = createEmbed('success')
                    .setTitle('Welcome! 🎉')
                    .setDescription(message)
                    .setThumbnail(member.user.displayAvatarURL());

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
