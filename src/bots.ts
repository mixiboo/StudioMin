import { PermissionFlagsBits as P, type Client } from 'discord.js';
import { FEATURE_COMMAND, tabOf } from './features/meta';

// 봇 두 개(민쭌봇·관리봇)를 한 프로그램에서 같이 돌려요.
// - 민쭌봇(member): TTS, 음성방, 레벨·랭킹, 게임 모집·티어, 투표·추첨 같은 멤버용 기능
// - 관리봇(manager): 서버 로그, 환영·퇴장, 반응 역할, 티켓, 관리 명령어, 꾸미기, 관리 템플릿, 공지 같은 운영 기능
// 두 봇은 같은 코드와 같은 data/ 파일을 써요. 디스코드 연결은 따로라서 한쪽 연결이 끊겨도 다른 쪽은 그대로 돌아가요.
// 관리봇 토큰(.env MANAGER_DISCORD_TOKEN)이 없거나, 관리봇이 아직 그 서버에 없으면 민쭌봇이 예전처럼 모든 기능을 맡아요.

export type BotRole = 'member' | 'manager';
// 봇 이름은 여기 한 곳에서만 바꾸면 돼요(웹 대시보드도 이 이름을 받아서 보여 줘요).
export const BOT_NAMES: Record<BotRole, string> = { member: '민쭌봇', manager: '만준봇' };
/** 이름 뒤에 붙는 '이/가'를 받침에 맞춰 골라요. */
export function withGa(name: string) {
    const c = name.charCodeAt(name.length - 1);
    const batchim = c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0;
    return name + (batchim ? '이' : '가');
}

/** 명령어 이름 → 맡는 봇. 'both'는 두 봇 모두 등록해요. */
export const COMMAND_BOT: Record<string, BotRole | 'both'> = {
    // 민쭌봇
    '음성': 'member', '욕설필터': 'member', '발음사전': 'member', '읽기제외': 'member',
    '레벨': 'member', '순위': 'member', '실시간-랭킹': 'member', '레벨설정': 'member',
    '투표': 'member', '추첨': 'member', '게임모집': 'member', '티어': 'member', '음성방': 'member',
    '민쭌봇채널': 'member', '유저정보': 'member', '서버정보': 'member', '메시지꾸미기': 'member', '내정보삭제': 'member',
    '출석': 'member', '포인트': 'member', '상점': 'member', '게임': 'member', '퀴즈': 'member', '생일': 'member',
    '펫': 'member', '펫관리': 'member', '업적': 'member', '프로필': 'member', '단짝': 'member', '미션': 'member', '고민': 'member', '활동': 'member',
    // 관리봇
    '자동삭제': 'manager', '로그-설정': 'manager', '환영설정': 'manager', '퇴장설정': 'manager',
    '반응역할추가': 'manager', '반응역할제거': 'manager', '반응역할목록': 'manager', '반응역할패널': 'manager',
    '메시지삭제': 'manager', '킥': 'manager', '밴': 'manager', '티켓': 'manager', '티켓-설정': 'manager',
    '메시지': 'manager', '임베드': 'manager', '자동관리': 'manager', '경고': 'manager', '타임아웃': 'manager',
    '예약공지': 'manager', '꾸미기': 'manager', '업데이트공지': 'manager', '관리템플릿': 'manager',
    '입장인증': 'manager', '고정메시지': 'manager', '서버백업': 'manager',
    '변경알림': 'manager',
    '신고함': 'manager', '레이드방어': 'manager', '서버통계': 'manager', '메모': 'manager', '자동역할': 'manager', '지원서': 'manager',
    '권한': 'manager',
    // 둘 다
    '핑': 'both', '대시보드': 'both', '가이드': 'both', '도움말': 'both', '약관': 'both', '추천': 'both', '문의': 'both', '상태': 'both',
    // 12-24부터 넣은 기능은 src/features/meta.ts 표에서 가져와요
    ...Object.fromEntries(Object.entries(FEATURE_COMMAND).map(([name, x]) => [name, x.bot])),
};

/** 웹 대시보드 작업 이름 앞부분 → 맡는 봇. 없는 작업(내 설정·개발자·권한)은 민쭌봇으로 처리해요. */
const MANAGER_ACTION_PREFIXES = ['message.', 'embed.', 'autoDelete.', 'automod.', 'member.', 'warn.', 'announcement.', 'ticket.', 'decor.', 'welcome.', 'leave.', 'logs.', 'reactionRole.', 'updatenotice.', 'mtpl.', 'verify.', 'sticky.', 'backup.', 'report.', 'raid.', 'stats.', 'note.', 'autorole.', 'form.', 'livesync.'];
export function actionBot(action: string): BotRole {
    const tab = tabOf(action, '.'); if (tab) return tab.bot;
    return MANAGER_ACTION_PREFIXES.some(p => action.startsWith(p)) ? 'manager' : 'member';
}

let main: Client | null = null;
let manager: Client | null = null;

export function setBots(member: Client, mgr?: Client | null) { main = member; manager = mgr ?? null; }
export function memberClient(): Client { if (!main) throw new Error('민쭌봇이 아직 준비되지 않았어요.'); return main; }
export function managerClient(): Client | null { return manager; }
/** 관리봇 토큰이 있고 디스코드에 연결된 상태인가요? */
export function managerOnline() { return !!manager?.isReady(); }

/** 이 서버에서 그 역할을 맡을 봇. 관리봇이 없거나 그 서버에 없으면 민쭌봇이 대신해요. */
export function botFor(role: BotRole, guildId?: string | null, fallback?: Client): Client {
    if (!main && fallback) return fallback;
    const m = memberClient();
    if (role === 'manager' && manager?.isReady() && guildId && manager.guilds.cache.has(guildId)) return manager;
    return m;
}
/** 이 봇(client)이 이 서버의 그 역할을 맡나요? 이벤트를 한 봇만 처리하게 해요. */
export function handles(client: Client, role: BotRole, guildId?: string | null) {
    if (!main) return true; // 테스트처럼 봇을 등록하지 않았으면 예전처럼 처리
    if (role === 'member') return client === main;
    return client === botFor('manager', guildId);
}

/** 대시보드가 이 서버 정보를 이 봇에서 읽나요? (guildFor('member')와 같은 봇이에요) */
export function readsFrom(client: Client, guildId: string) {
    return !main || client === main || !main.guilds.cache.has(guildId);
}
/** 켜져 있는 우리 봇들의 사용자 ID. 봇이 스스로 바꾼 일인지 볼 때 써요. */
export function botIds() {
    return new Set([main?.user?.id, manager?.user?.id].filter((x): x is string => !!x));
}

/** 채널 ID로 그 역할을 맡을 봇을 골라요(예약 공지·자동 삭제처럼 채널만 아는 작업). */
export function botForChannel(role: BotRole, channelId: string, fallback: Client): Client {
    if (!main) return fallback;
    if (role === 'manager' && manager?.isReady()) {
        const ch = manager.channels.cache.get(channelId) as { guildId?: string } | undefined;
        if (ch?.guildId) return manager;
    }
    return main;
}

/** 이벤트 인자에서 서버 ID를 찾아요. */
export function guildIdOf(args: unknown[]): string | null {
    for (const a of args as any[]) {
        if (!a || typeof a !== 'object') continue;
        if (typeof a.guildId === 'string') return a.guildId;
        if (a.guild?.id) return a.guild.id;
        if (a.message?.guildId) return a.message.guildId;
        if (typeof a.first === 'function') { const f = a.first(); if (f?.guildId) return f.guildId; }
        if (a.constructor?.name === 'Guild' && typeof a.id === 'string') return a.id;
    }
    return null;
}

/** client.on과 같지만, 이 봇이 그 서버에서 그 역할을 맡을 때만 실행해요. */
export function onFor(client: Client, role: BotRole, event: string, fn: (...args: any[]) => unknown) {
    client.on(event, (...args: any[]) => { if (handles(client, role, guildIdOf(args))) return fn(...args); });
}

/** 민쭌봇(멤버용) 최소 초대 권한 */
export const MEMBER_INVITE_PERMS =
    P.ViewChannel | P.SendMessages | P.SendMessagesInThreads | P.EmbedLinks | P.AttachFiles |
    P.ReadMessageHistory | P.AddReactions | P.ManageMessages | P.Connect | P.Speak |
    P.MoveMembers | P.ManageChannels | P.ManageRoles;

/** 만준봇(관리용) 최소 초대 권한 */
export const MANAGER_INVITE_PERMS =
    P.ViewChannel | P.SendMessages | P.SendMessagesInThreads | P.EmbedLinks | P.AttachFiles |
    P.ReadMessageHistory | P.AddReactions | P.ManageMessages | P.ManageRoles | P.ManageChannels |
    P.KickMembers | P.BanMembers | P.ModerateMembers | P.ManageNicknames | P.ManageGuild |
    P.ViewAuditLog | P.CreateInstantInvite | P.CreateGuildExpressions;

/** 봇 초대 주소(그 서버를 미리 골라 둬요). 관리자(8) 대신 역할별 최소 권한만 요청해요. */
export function inviteUrl(clientId: string, guildId?: string, role: BotRole = 'member') {
    const perms = role === 'manager' ? MANAGER_INVITE_PERMS : MEMBER_INVITE_PERMS;
    const q = new URLSearchParams({ client_id: clientId, scope: 'bot applications.commands', permissions: perms.toString() });
    if (guildId) { q.set('guild_id', guildId); q.set('disable_guild_select', 'true'); }
    return `https://discord.com/oauth2/authorize?${q}`;
}

/** 웹 대시보드에 보여 줄 두 봇 정보. */
export function botsInfo() {
    const one = (role: BotRole, c: Client | null, configured: boolean) => ({
        role, name: BOT_NAMES[role], nameGa: withGa(BOT_NAMES[role]), configured, online: !!c?.isReady(),
        id: c?.user?.id ?? null, tag: c?.user?.username ?? null,
        avatar: c?.user ? c.user.displayAvatarURL({ size: 64 }) : null,
    });
    return {
        split: !!manager, // 관리봇 토큰이 있으면 기능을 나눠요
        member: one('member', main, true),
        manager: one('manager', manager, !!manager),
    };
}

/** 서버 하나에 두 봇이 들어와 있는지와 초대 주소. */
export function guildBots(guildId: string) {
    const m = main, g = manager;
    const managerId = g?.user?.id ?? process.env.MANAGER_CLIENT_ID?.trim() ?? null;
    const memberId = m?.user?.id ?? process.env.DISCORD_CLIENT_ID?.trim() ?? null;
    return {
        member: { in: !!m?.guilds.cache.has(guildId), invite: memberId ? inviteUrl(memberId, guildId, 'member') : null },
        manager: { in: !!(g?.isReady() && g.guilds.cache.has(guildId)), invite: g && managerId ? inviteUrl(managerId, guildId, 'manager') : null },
    };
}

/** 두 봇이 들어가 있는 서버를 모두(같은 서버는 한 번만). 민쭌봇 쪽 서버 정보를 먼저 써요. */
export function allGuilds(fallback?: Client) {
    const base = main ?? fallback;
    const out = new Map<string, import('discord.js').Guild>();
    for (const g of base?.guilds.cache.values() ?? []) out.set(g.id, g);
    if (manager?.isReady()) for (const g of manager.guilds.cache.values()) if (!out.has(g.id)) out.set(g.id, g);
    return [...out.values()];
}
/** 그 역할을 맡은 봇 쪽의 서버 정보. 그 봇이 없으면 다른 봇 쪽 정보라도 돌려줘요. */
export function guildFor(role: BotRole, guildId: string, fallback?: Client) {
    if (!main) return fallback?.guilds.cache.get(guildId);
    return botFor(role, guildId).guilds.cache.get(guildId) ?? main.guilds.cache.get(guildId) ?? (manager?.isReady() ? manager.guilds.cache.get(guildId) : undefined);
}
