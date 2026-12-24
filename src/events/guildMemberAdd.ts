import { GuildMember } from 'discord.js';
import { db } from '../services/database';
import { sendMemberMessage, sendWelcomeDm } from '../services/manageTemplates';

export async function handleGuildMemberAdd(member: GuildMember): Promise<void> {
    // 서버 로그(입장·퇴장·강퇴)는 src/services/serverLog.ts에서 보내요.
    // 환영 글이 실패해도(채널 권한 등) 환영 DM과 자동 역할은 그대로 해요.
    await sendMemberMessage('welcome', member).catch(error => console.error('환영 메시지 보내기 실패:', (error as Error)?.message));
    await sendWelcomeDm(member).catch(error => console.error('환영 DM 보내기 실패:', (error as Error)?.message));

    try {
        const guildConfig = await db.guild.findUnique({ where: { id: member.guild.id } });
        const role = guildConfig?.autoRoleId ? member.guild.roles.cache.get(guildConfig.autoRoleId) : undefined;
        if (role) await member.roles.add(role);
    } catch (error) {
        console.error('자동 역할 지급 실패:', error);
    }
}
