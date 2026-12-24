import { GuildMember } from 'discord.js';
import { handleJoinRoles } from '../services/joinRoles';
import { sendMemberMessage, sendWelcomeDm } from '../services/manageTemplates';

export async function handleGuildMemberAdd(member: GuildMember): Promise<void> {
    // 서버 로그(입장·퇴장·강퇴)는 src/services/serverLog.ts에서 보내요.
    // 환영 글이 실패해도(채널 권한 등) 환영 DM과 자동 역할은 그대로 해요.
    await sendMemberMessage('welcome', member).catch(error => console.error('환영 메시지 보내기 실패:', (error as Error)?.message));
    await sendWelcomeDm(member).catch(error => console.error('환영 DM 보내기 실패:', (error as Error)?.message));

    await handleJoinRoles(member).catch(error => console.error('들어올 때 줄 역할 지급 실패:', (error as Error)?.message));
}
