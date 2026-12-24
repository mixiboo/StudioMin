import type { GuildMember, PartialGuildMember } from 'discord.js';
import { sendMemberMessage } from '../services/manageTemplates';

export async function handleGuildMemberRemove(member: GuildMember | PartialGuildMember): Promise<void> {
    // 서버 로그(입장·퇴장·강퇴)는 src/services/serverLog.ts에서 보내요.
    await sendMemberMessage('leave', member).catch(error => console.error('퇴장 메시지 보내기 실패:', (error as Error)?.message));
}
