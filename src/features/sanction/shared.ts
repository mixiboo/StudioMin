import { PermissionFlagsBits as P, type Guild, type GuildMember, type User } from 'discord.js';
import { db } from '../../services/database';
import { checkAbove, logOps, type Actor } from '../../services/opsShared';
import type { SanctionKind } from '../../services/sanctionNotice';
import { ownBots } from '../safety/shared';

// 제재 도구 다섯 기능(기준표, 기간 차단, 이의 제기, 골라 지우기, 채널 잠금)이 함께 쓰는 도구예요.

export const KIND_NAME: Record<SanctionKind, string> = { warn: '경고', timeout: '타임아웃', kick: '추방', ban: '차단', tempban: '기간 차단' };
/** 이 제재를 하거나 푸는 데 필요한 디스코드 권한 */
export const NEED: Record<SanctionKind, [bigint, string, string[]]> = { warn: [P.ModerateMembers, '멤버 타임아웃', ['members']], timeout: [P.ModerateMembers, '멤버 타임아웃', ['members']], kick: [P.KickMembers, '멤버 추방', ['kickban']], ban: [P.BanMembers, '멤버 차단', ['kickban']], tempban: [P.BanMembers, '멤버 차단', ['kickban']] };
/** 제재할 사람을 찾고, 처리해도 되는 사람인지 봐요. 서버에 없으면 member가 null이에요. */
export async function findTarget(guild: Guild, id: unknown, actor: Actor): Promise<{ user: User; member: GuildMember | null }> {
    const s = String(id ?? '').replace(/[<@!>\s]/g, '');
    if (!/^\d{5,25}$/.test(s) && !guild.members.cache.has(s)) throw new Error('멤버를 골라주세요.');
    if (s === actor.id) throw new Error('나 자신은 제재할 수 없어요.');
    if (s === guild.ownerId) throw new Error('서버 주인은 제재할 수 없어요.');
    if (ownBots(guild).has(s)) throw new Error('민쭌봇과 만준봇은 제재할 수 없어요.');
    const member = await guild.members.fetch(s).catch(() => null);
    const user = member?.user ?? await guild.client.users.fetch(s).catch(() => { throw new Error('그런 사용자가 없어요. ID를 확인해 주세요.'); });
    if (member) checkAbove(actor, member);
    return { user, member };
}
export const actorName = (a: Actor) => a.member?.user.username ?? a.id;
/** 처리 기록을 서버 로그와 관리 기록에 남겨요. */
export function logSanction(guild: Guild, title: string, action: string, who: { id: string; name: string }, by: string, text: string) {
    void db.moderationLog.create({ data: { guildId: guild.id, moderatorId: by, targetId: who.id, action, reason: text.slice(0, 200) } }).catch(() => {});
    void logOps(guild, 'opsSanction', title, [{ name: '대상', value: `<@${who.id}> (${who.name})`, inline: true }, { name: '처리자', value: by === guild.client.user?.id ? '자동' : `<@${by}>`, inline: true }, { name: '내용', value: text }]);
}
