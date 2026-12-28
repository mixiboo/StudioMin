import { ChannelType, PermissionFlagsBits as P, PermissionsBitField, type ChatInputCommandInteraction, type GuildBasedChannel } from 'discord.js';

// 봇에 권한이 모자랄 때 무엇이 필요한지 알려 줘요.
// - permProblem: 명령어를 실행하기 전에 필요한 권한을 봐요(임베드 권한이 없으면 디스코드가 오류 없이 빈 글을 올려서, 미리 봐야 알 수 있어요).
// - whyFailed: 실행하다 난 오류를 사용자에게 보여 줄 글로 바꿔요. 명령어·버튼·대시보드가 모두 이 함수를 써요.

export const PERM_NAME: Record<string, string> = {
    ViewChannel: '채널 보기', SendMessages: '메시지 보내기', EmbedLinks: '링크 첨부(임베드)', AttachFiles: '파일 첨부', ReadMessageHistory: '메시지 기록 보기', AddReactions: '반응 추가하기',
    ManageMessages: '메시지 관리', ModerateMembers: '멤버 타임아웃', KickMembers: '멤버 추방', BanMembers: '멤버 차단', ManageRoles: '역할 관리', ManageChannels: '채널 관리', ManageGuild: '서버 관리',
    ViewAuditLog: '감사 로그 보기', CreateGuildExpressions: '표현 만들기', ManageNicknames: '별명 관리', MoveMembers: '멤버 이동', CreateInstantInvite: '초대 코드 만들기', MentionEveryone: '모두 멘션하기', ManageThreads: '스레드 관리', Connect: '연결', Speak: '말하기',
};
type Name = keyof typeof P;
const WRITE: Name[] = ['ViewChannel', 'SendMessages', 'EmbedLinks'];
const quote = (names: string[]) => names.map(n => `'${PERM_NAME[n] ?? n}'`).join(', ');

/** 명령어(필요하면 '명령어 하위명령')마다 필요한 권한. here는 명령어를 쓴 채널, guild는 서버 전체예요. */
const NEEDS: Record<string, { guild?: Name[]; here?: Name[] }> = {
    '킥': { guild: ['KickMembers'] }, '밴': { guild: ['BanMembers'] }, '타임아웃': { guild: ['ModerateMembers'] },
    '메시지삭제': { here: ['ViewChannel', 'ReadMessageHistory', 'ManageMessages'] },
    '반응역할추가': { guild: ['ManageRoles'], here: ['ViewChannel', 'ReadMessageHistory', 'AddReactions'] }, '반응역할패널': { here: WRITE },
    '티켓-설정': { guild: ['ManageChannels'] },
    '추첨 시작': { here: [...WRITE, 'ReadMessageHistory', 'AddReactions'] },
    '게임 숫자야구': { here: WRITE }, '게임 끝말잇기': { here: WRITE }, '게임 초성퀴즈': { here: WRITE }, '퀴즈 출제': { here: WRITE },
    '포인트 패널': { here: WRITE }, '건의함 안내': { here: WRITE }, '투표 만들기': { here: WRITE },
    '기간차단 걸기': { guild: ['BanMembers'] }, '기간차단 풀기': { guild: ['BanMembers'] },
};
/** 고른 채널에 봇이 글을 쓰지 않거나, 스스로 권한을 확인하는 명령어 */
const NO_WRITE = new Set(['자동삭제 설정', '자동삭제 해제', '로그-설정 제외채널', '자동관리 제외채널', '고정메시지 삭제', '고정메시지 켜고끄기', '골라지우기', '채널잠금 잠그기', '채널잠금 풀기', '관리템플릿 적용']);
const TEXT = [ChannelType.GuildText, ChannelType.GuildAnnouncement];

const lack = (have: Readonly<PermissionsBitField> | null | undefined, need: Name[]) => have ? need.filter(n => !have.has(P[n])) : [];
/** 봇에 모자란 권한이 있으면 안내 글을, 없으면 null을 줘요. */
export function permProblem(i: ChatInputCommandInteraction): string | null {
    const me = i.guild?.members.me; if (!me) return null;
    const sub = i.options.getSubcommand(false), key = sub ? `${i.commandName} ${sub}` : i.commandName, need = NEEDS[key] ?? NEEDS[i.commandName] ?? {};
    const lines: string[] = [], add = (where: string, miss: string[]) => { if (miss.length) lines.push(`• ${where}: ${quote(miss)}`); };
    add('서버 전체', lack(me.permissions, need.guild ?? []));
    // 고른 채널: 글을 올릴 곳이니 보기, 메시지 보내기, 임베드가 있어야 해요.
    const flat = (list: readonly any[]): any[] => list.flatMap(o => o.options ? flat(o.options) : [o]);
    const picked = NO_WRITE.has(key) ? [] : flat(i.options.data).filter(o => o.channel).map(o => i.guild!.channels.cache.get(o.channel.id)).filter((c): c is GuildBasedChannel => !!c && TEXT.includes(c.type as ChannelType.GuildText));
    const extra = key === '추첨 시작' ? need.here! : WRITE;
    for (const c of new Map(picked.map(c => [c.id, c])).values()) add(`<#${c.id}>`, lack(c.permissionsFor(me), extra));
    if (need.here && !(key === '추첨 시작' && picked.length)) add('이 채널', lack(i.appPermissions, need.here));
    return lines.length ? `🔒 봇에 권한이 모자라서 할 수 없어요.\n${lines.join('\n')}\n서버 설정 → 역할(채널이면 채널 편집 → 권한)에서 봇에 켜 준 뒤 다시 해 주세요.` : null;
}

/** 디스코드가 거절한 일에 필요한 권한. 오류에는 권한 이름이 없어서 하려던 일로 알아내요. */
function permOf(e: { method?: string; url?: string; requestBody?: { json?: any } }): Name[] {
    const path = String(e.url ?? '').replace(/^https?:\/\/[^/]+\/api(\/v\d+)?/, '').split('?')[0], m = e.method ?? '', body = e.requestBody?.json ?? {};
    if (/^\/guilds\/\d+\/bans/.test(path)) return ['BanMembers'];
    if (/^\/guilds\/\d+\/members\/[^/]+\/roles\//.test(path) || /^\/guilds\/\d+\/roles/.test(path)) return ['ManageRoles'];
    if (/^\/guilds\/\d+\/members\/@me/.test(path)) return [];
    if (/^\/guilds\/\d+\/members\/\d+$/.test(path)) return m === 'DELETE' ? ['KickMembers'] : 'communication_disabled_until' in body ? ['ModerateMembers'] : 'nick' in body ? ['ManageNicknames'] : 'channel_id' in body ? ['MoveMembers'] : 'roles' in body ? ['ManageRoles'] : [];
    if (/^\/guilds\/\d+\/channels/.test(path)) return ['ManageChannels'];
    if (/^\/guilds\/\d+\/(emojis|stickers)/.test(path)) return ['CreateGuildExpressions'];
    if (/^\/guilds\/\d+\/audit-logs/.test(path)) return ['ViewAuditLog'];
    if (/^\/guilds\/\d+\/invites/.test(path) || (/^\/guilds\/\d+$/.test(path) && m === 'PATCH')) return ['ManageGuild'];
    if (/^\/channels\/\d+\/messages\/bulk-delete/.test(path) || /^\/channels\/\d+\/pins/.test(path)) return ['ManageMessages'];
    if (/\/reactions\//.test(path)) return m === 'PUT' ? ['AddReactions', 'ReadMessageHistory'] : ['ManageMessages'];
    if (/^\/channels\/\d+\/messages\/\d+$/.test(path) && m === 'DELETE') return ['ManageMessages'];
    if (/^\/channels\/\d+\/messages/.test(path)) return m === 'GET' ? ['ViewChannel', 'ReadMessageHistory'] : WRITE;
    if (/^\/channels\/\d+\/permissions/.test(path)) return ['ManageRoles'];
    if (/^\/channels\/\d+$/.test(path) && m !== 'GET') return ['ManageChannels'];
    return [];
}
/** 사용자에게 보여 줄 오류. 우리가 쓴 한국어 안내는 그대로, 권한 오류는 필요한 권한과 함께, 나머지는 fallback으로 보여 주고 기록에 남겨요. */
export function whyFailed(e: unknown, fallback = '처리하지 못했어요. 잠시 뒤 다시 해 주세요.'): string {
    const code = (e as { code?: unknown } | null)?.code;
    if (code === 50013 || code === 50001) {
        const need = permOf(e as object);
        const names = code === 50001 && !need.includes('ViewChannel') ? ['ViewChannel' as Name, ...need] : need;
        const roles = need.some(n => ['ManageRoles', 'KickMembers', 'BanMembers', 'ModerateMembers', 'ManageNicknames'].includes(n));
        console.warn('[권한] 봇 권한이 모자라요:', (e as { method?: string }).method ?? '', names.join(', '));
        return `🔒 봇에 권한이 모자라서 할 수 없어요. ${names.length ? `${quote(names)} 권한이 있는지` : '봇 역할의 권한과 채널 권한을'} 확인해 주세요.${roles ? ' 봇 역할이 대상보다 위에 있어야 해요.' : ''}`;
    }
    if (code === 10003) return '채널을 찾지 못했어요. 지워졌는지 확인해 주세요.';
    if (code === 10007 || code === 10013) return '이 서버에서 그 멤버를 찾지 못했어요.';
    if (code === 10008) return '메시지를 찾지 못했어요. 지워졌는지 확인해 주세요.';
    if (e instanceof Error && typeof code !== 'number' && /[가-힣]/.test(e.message)) return e.message;
    console.error('처리 오류:', e);
    return fallback;
}
