import { isFeatureBlocked } from './maintenance';
import { botFor, onFor } from '../bots';
import {
    AttachmentBuilder, AuditLogEvent, ChannelType, EmbedBuilder, Events, PermissionFlagsBits, PermissionsBitField,
    type AutoModerationActionExecution, type Client, type Guild, type GuildBasedChannel, type GuildMember,
    type GuildScheduledEvent, type Message, type MessageReaction, type PartialGuildMember, type PartialMessage,
    type PartialMessageReaction, type PartialUser, type StageInstance, type User, type VoiceState,
} from 'discord.js';
import { getDefaultToggles, getGuildConfig, readConfig, writeConfig, type GuildConfig } from '../utils/configManager';
import { recordMod } from './modActivity';

// 서버 로그: 멤버·제재·메시지·음성·서버 관리·레벨 변경을 종류(카드)별 채널로 보내요.
// 설정은 config.json(길드별 GuildConfig)에 있고, 웹 대시보드 '서버 로그' 화면과 /로그-설정이 같은 값을 바꿔요.

export type LogGroup = 'member' | 'mod' | 'message' | 'voice' | 'server' | 'economy';
export interface LogCard {
    id: string; group: LogGroup; icon: string; color: number; title: string; desc: string;
    events: [key: string, label: string, desc: string][];
    templates?: [key: string, label: string][];
}

export const LOG_GROUPS: [LogGroup, string][] = [
    ['member', '멤버 활동'], ['mod', '제재·보안'], ['message', '메시지·채팅'], ['voice', '음성·스테이지'], ['server', '서버 관리·구조'], ['economy', '레벨·경험치 관리'],
];

export const LOG_CARDS: LogCard[] = [
    { id: 'join', group: 'member', icon: '📥', color: 0x9fe3c4, title: '멤버 입장', desc: '새 멤버가 들어오면 계정 생성일, 몇 번째 멤버인지와 함께 알려요.',
        events: [['memberJoin', '멤버 입장 알림', '들어온 시각과 계정 정보를 남겨요. 만든 지 7일이 안 된 계정은 따로 표시해요.']], templates: [['join', '입장 메시지']] },
    { id: 'leave', group: 'member', icon: '📤', color: 0xf29a9a, title: '멤버 퇴장', desc: '멤버가 나가면 머문 시간과 갖고 있던 역할을 남겨요.',
        events: [['memberLeave', '멤버 퇴장 알림', '스스로 나간 경우예요. 강퇴는 제재 로그로 따로 가요.']], templates: [['leave', '퇴장 메시지']] },
    { id: 'nick', group: 'member', icon: '🏷️', color: 0xa7d3f5, title: '닉네임 변경', desc: '서버 닉네임이 바뀌면 바꾸기 전과 후를 남겨요.',
        events: [['memberNick', '닉네임 변경 알림', '누가 바꿨는지도 함께 기록해요.']] },
    { id: 'roles', group: 'member', icon: '🎭', color: 0xb9a7f5, title: '역할 부여·제거', desc: '멤버에게 역할이 생기거나 빠지면 알려요.',
        events: [['memberRoles', '역할 부여·제거 알림', '관리자나 봇이 준 역할, 뺀 역할을 기록해요.']] },

    { id: 'kick', group: 'mod', icon: '👢', color: 0xf3cf8a, title: '강퇴(Kick)', desc: '관리자가 멤버를 내보내면 처리자와 사유를 남겨요.',
        events: [['memberKick', '강퇴 알림', '감사 로그 보기 권한이 있어야 처리자와 사유를 알 수 있어요.']], templates: [['kick', '강퇴 메시지']] },
    { id: 'ban', group: 'mod', icon: '⛔', color: 0xf29a9a, title: '차단(Ban)', desc: '차단과 차단 해제를 처리자·사유와 함께 남겨요.',
        events: [['memberBan', '차단 알림', '영구 차단된 순간을 기록해요.'], ['memberUnban', '차단 해제 알림', '차단이 풀린 순간을 기록해요.']], templates: [['ban', '차단 메시지']] },
    { id: 'timeout', group: 'mod', icon: '⏳', color: 0xf3cf8a, title: '타임아웃·경고', desc: '타임아웃 적용·해제와 민쭌봇이 준 경고를 남겨요.',
        events: [['memberTimeout', '타임아웃 적용·해제', '끝나는 시각과 사유를 기록해요.'], ['memberWarn', '민쭌봇 경고·자동 타임아웃', '/경고, 자동 관리가 준 경고예요.']] },
    { id: 'automod', group: 'mod', icon: '🤖', color: 0xf29a9a, title: '디스코드 AutoMod', desc: '디스코드 기본 AutoMod 규칙이 메시지를 막으면 알려요.',
        events: [['automod', 'AutoMod 실행 알림', '걸린 규칙, 단어, 원래 메시지를 남겨요.']] },

    { id: 'ops', group: 'mod', icon: '🧰', color: 0x97c9f0, title: '운영 기능', desc: '신고 처리, 레이드 잠금, 보안 지킴이, 제재 도구, 자동·기간제 역할, 지원서 결과, 관리자 메모를 남겨요.',
        events: [['opsReport', '신고 처리', '누가 어떤 신고를 끝냈는지 남겨요.'], ['opsRaid', '레이드 잠금·해제', '자동으로 잠기거나 풀린 때도 남겨요.'], ['opsSecurity', '보안 지킴이', '피싱 링크, 해킹된 계정, 관리자 보호, 사칭, 야간 모드예요.'], ['opsSanction', '제재 도구', '기준표 제재, 기간 차단, 이의 제기, 골라 지우기, 채널 잠금이에요.'], ['opsRole', '자동·기간제 역할', '조건을 채워 받은 역할과 만료된 역할이에요.'], ['opsForm', '지원서 결과', '합격·불합격 처리예요.'], ['opsNote', '관리자 메모', '누가 누구에게 남겼는지만 적고 내용은 적지 않아요.']] },

    { id: 'msgDelete', group: 'message', icon: '🗑️', color: 0xf29a9a, title: '메시지 삭제', desc: '삭제된 메시지 원문과 대량 삭제(청소) 내역을 남겨요.',
        events: [['messageDelete', '메시지 삭제', '지운 사람을 알 수 있으면 함께 적어요.'], ['messageDeleteBulk', '대량 삭제(청소)', '지워진 메시지를 텍스트 파일로 붙여요.']] },
    { id: 'attach', group: 'message', icon: '🖼️', color: 0xf7c6a5, title: '사진·첨부파일 삭제', desc: '사진, 영상, 파일이 있던 메시지가 지워지면 파일을 다시 올려 보관해요.',
        events: [['attachmentDelete', '첨부파일 삭제', '8MB 이하 파일 5개까지 다시 올려요. 이미 지워진 파일은 이름만 남아요.']] },
    { id: 'msgEdit', group: 'message', icon: '✏️', color: 0xa7d3f5, title: '메시지 수정', desc: '메시지 내용이 바뀌면 수정 전과 후를 나란히 남겨요.',
        events: [['messageUpdate', '메시지 수정', '봇 메시지는 기록하지 않아요.']] },
    { id: 'reaction', group: 'message', icon: '👍', color: 0xf3cf8a, title: '이모지 반응', desc: '메시지에 반응을 달거나 빼면 남겨요. 활발한 서버는 양이 많을 수 있어요.',
        events: [['reactionAdd', '반응 추가', '새 반응을 단 순간이에요.'], ['reactionRemove', '반응 제거', '반응을 뺀 순간이에요.']] },

    { id: 'voice', group: 'voice', icon: '🎧', color: 0x9fe3c4, title: '음성 활동', desc: '음성 채널 입장, 퇴장, 이동과 마이크·헤드셋 상태를 남겨요.',
        events: [['voiceJoin', '음성 채널 입장', '음성 채널에 들어온 순간이에요.'], ['voiceLeave', '음성 채널 퇴장', '머문 시간도 함께 적어요.'], ['voiceMove', '음성 채널 이동', 'A 채널에서 B 채널로 옮긴 경로예요.'], ['voiceMute', '마이크·헤드셋 상태', '음소거, 헤드셋 끄기, 서버 음소거를 기록해요.']],
        templates: [['voiceJoin', '입장 메시지'], ['voiceLeave', '퇴장 메시지'], ['voiceMove', '이동 메시지']] },
    { id: 'stage', group: 'voice', icon: '📡', color: 0xb9a7f5, title: '스테이지', desc: '스테이지 방송 시작, 종료, 주제 변경을 알려요.',
        events: [['stageStart', '스테이지 시작', ''], ['stageEnd', '스테이지 종료', ''], ['stageUpdate', '스테이지 주제 변경', '']] },

    { id: 'guild', group: 'server', icon: '🛡️', color: 0xb9a7f5, title: '서버 설정·초대', desc: '서버 이름, 아이콘, 보안 수준 변경과 초대 링크를 남겨요.',
        events: [['guildUpdate', '서버 설정 변경', '이름, 아이콘, 보안 수준 등이에요.'], ['inviteCreate', '초대 링크 생성', '만든 사람과 만료 시간이에요.'], ['inviteDelete', '초대 링크 삭제', '지워지거나 만료된 링크예요.']] },
    { id: 'channel', group: 'server', icon: '#️⃣', color: 0xa7d3f5, title: '채널 관리', desc: '텍스트·음성·카테고리 채널의 생성, 삭제, 설정 변경을 남겨요.',
        events: [['channelCreate', '채널 생성', ''], ['channelDelete', '채널 삭제', ''], ['channelUpdate', '채널 설정 변경', '이름, 주제, 슬로우 모드, 권한 등이에요.']] },
    { id: 'thread', group: 'server', icon: '🧵', color: 0x9fe3c4, title: '스레드', desc: '스레드와 포럼 글의 생성, 삭제, 보관·잠금을 남겨요.',
        events: [['threadCreate', '스레드 생성', ''], ['threadDelete', '스레드 삭제', ''], ['threadUpdate', '스레드 상태 변경', '이름, 보관, 잠금이에요.']] },
    { id: 'role', group: 'server', icon: '🔰', color: 0xb9a7f5, title: '역할 관리', desc: '역할 생성, 삭제와 이름·색·권한 변경을 남겨요.',
        events: [['roleCreate', '역할 생성', ''], ['roleDelete', '역할 삭제', ''], ['roleUpdate', '역할 설정 변경', '바뀐 권한도 하나씩 적어요.']] },
    { id: 'emoji', group: 'server', icon: '😊', color: 0xf3cf8a, title: '이모지·스티커', desc: '커스텀 이모지와 스티커가 추가, 삭제, 수정되면 남겨요.',
        events: [['emojiCreate', '이모지 추가', ''], ['emojiDelete', '이모지 삭제', ''], ['emojiUpdate', '이모지 이름 변경', ''], ['stickerCreate', '스티커 추가', ''], ['stickerDelete', '스티커 삭제', ''], ['stickerUpdate', '스티커 수정', '']] },
    { id: 'event', group: 'server', icon: '📅', color: 0xf7c6a5, title: '서버 이벤트', desc: '예약 이벤트의 생성, 취소, 변경과 관심 등록을 남겨요.',
        events: [['scheduledCreate', '이벤트 생성', ''], ['scheduledDelete', '이벤트 취소·삭제', ''], ['scheduledUpdate', '이벤트 정보 변경', '시간, 장소, 상태예요.'], ['scheduledUserAdd', '관심 등록', ''], ['scheduledUserRemove', '관심 취소', '']] },

    { id: 'levels', group: 'economy', icon: '🏆', color: 0xf3cf8a, title: '레벨·경험치 관리', desc: '관리자가 대시보드나 명령어로 멤버의 레벨, 경험치를 바꾸면 누가 얼마나 바꿨는지 남겨요.',
        events: [['levelAdmin', '레벨·경험치 변경 알림', '처리자, 대상, 바뀌기 전과 후 값을 남겨요.']] },
];

/** 모든 로그 항목 [키, 이름] */
export const LOG_EVENTS: [string, string][] = LOG_CARDS.flatMap(c => c.events.map(([k, n]) => [k, n] as [string, string]));
const CARD_OF = new Map(LOG_CARDS.flatMap(c => c.events.map(([k]) => [k, c] as const)));
export const cardOf = (key: string) => CARD_OF.get(key);

/** 예전 설정(하나로 묶여 있던 항목)을 새 항목으로 이어 받아요. */
const LEGACY: Record<string, string> = { memberNick: 'memberUpdate', memberRoles: 'memberUpdate', voiceJoin: 'voiceStateUpdate', voiceLeave: 'voiceStateUpdate', voiceMove: 'voiceStateUpdate' };
/** 정한 적이 없을 때 켜져 있는 항목 (예전에도 로그 채널만 있으면 늘 보냈던 것) */
const DEFAULT_ON = new Set(['memberWarn']);

export const TEMPLATE_DEFAULTS: Record<string, string> = {
    join: '{mention} ({tag}) 님이 서버에 들어왔어요. {memberCount}번째 멤버예요.',
    leave: '{mention} ({tag}) 님이 서버를 나갔어요.',
    kick: '{mention} ({tag}) 님이 강퇴됐어요. 사유: {reason}',
    ban: '{mention} ({tag}) 님이 서버에서 차단됐어요. 사유: {reason}',
    voiceJoin: '{mention} ({tag}) 님이 {channelName} 음성 채널에 들어왔어요.',
    voiceLeave: '{mention} ({tag}) 님이 {channelName} 음성 채널에서 나갔어요.',
    voiceMove: '{mention} ({tag}) 님이 {oldChannelName}에서 {newChannelName}(으)로 옮겼어요.',
};
const BASE_TAGS = ['{username}', '{nickname}', '{tag}', '{mention}', '{id}'];
export const TEMPLATE_TAGS: Record<string, string[]> = {
    join: [...BASE_TAGS, '{server}', '{memberCount}'], leave: [...BASE_TAGS, '{server}', '{memberCount}'],
    kick: [...BASE_TAGS, '{reason}'], ban: [...BASE_TAGS, '{reason}'],
    voiceJoin: [...BASE_TAGS, '{channel}', '{channelName}'], voiceLeave: [...BASE_TAGS, '{channel}', '{channelName}'],
    voiceMove: [...BASE_TAGS, '{oldChannel}', '{oldChannelName}', '{newChannel}', '{newChannelName}'],
};

// ── 설정 읽기·쓰기 ──

export function logSettings(guildId: string) {
    const cfg = getGuildConfig(guildId);
    const toggles: Record<string, boolean> = {};
    for (const [k] of LOG_EVENTS) toggles[k] = toggleOf(cfg, k);
    const templates: Record<string, string> = {};
    for (const k of Object.keys(TEMPLATE_DEFAULTS)) templates[k] = cfg?.templates?.[k] || TEMPLATE_DEFAULTS[k];
    return { channelId: cfg?.logChannel || null, channels: { ...(cfg?.channels || {}) }, toggles, templates, ignoreChannels: [...(cfg?.ignoreChannels || [])], ignoreRoles: [...(cfg?.ignoreRoles || [])] };
}

function toggleOf(cfg: GuildConfig | undefined, key: string) {
    const t = cfg?.toggles || {};
    if (typeof t[key] === 'boolean') return t[key];
    if (LEGACY[key] && typeof t[LEGACY[key]] === 'boolean') return t[LEGACY[key]];
    return DEFAULT_ON.has(key);
}

function update(guildId: string, fn: (g: GuildConfig) => void) {
    const all = readConfig();
    const g = all[guildId] ??= { toggles: getDefaultToggles() };
    g.toggles ??= getDefaultToggles();
    fn(g);
    writeConfig(all);
}

export function setLogToggle(guildId: string, key: string, on: boolean) {
    if (!CARD_OF.has(key)) throw new Error('알 수 없는 로그 종류예요.');
    update(guildId, g => { g.toggles[key] = on; });
}
export function setCardToggles(guildId: string, cardId: string | 'all', on: boolean) {
    const cards = cardId === 'all' ? LOG_CARDS : LOG_CARDS.filter(c => c.id === cardId);
    if (!cards.length) throw new Error('알 수 없는 로그 종류예요.');
    update(guildId, g => { for (const c of cards) for (const [k] of c.events) g.toggles[k] = on; });
    return cards;
}
/** cardId가 없으면 기본 채널, channelId가 없으면 끄기(기본 채널) 또는 기본 채널 사용(종류별). */
export function setLogChannelFor(guildId: string, cardId: string | null, channelId: string | null) {
    if (cardId && !LOG_CARDS.some(c => c.id === cardId)) throw new Error('알 수 없는 로그 종류예요.');
    update(guildId, g => {
        if (!cardId) { if (channelId) g.logChannel = channelId; else delete g.logChannel; return; }
        g.channels ??= {};
        if (channelId) g.channels[cardId] = channelId; else delete g.channels[cardId];
    });
}
export function setLogTemplate(guildId: string, key: string, text: string | null) {
    if (!(key in TEMPLATE_DEFAULTS)) throw new Error('알 수 없는 템플릿이에요.');
    update(guildId, g => { g.templates ??= {}; if (text && text !== TEMPLATE_DEFAULTS[key]) g.templates[key] = text; else delete g.templates[key]; });
}
export function setLogIgnore(guildId: string, kind: 'channels' | 'roles', ids: string[]) {
    const list = [...new Set(ids)].slice(0, 500);
    update(guildId, g => { if (kind === 'channels') g.ignoreChannels = list; else g.ignoreRoles = list; });
}
export function toggleLogIgnore(guildId: string, kind: 'channels' | 'roles', id: string) {
    const cur = logSettings(guildId)[kind === 'channels' ? 'ignoreChannels' : 'ignoreRoles'];
    const has = cur.includes(id);
    setLogIgnore(guildId, kind, has ? cur.filter(x => x !== id) : [...cur, id]);
    return !has;
}

// ── 보내기 ──

type Sendable = { id: string; send: (o: any) => Promise<any> };
type Ctx = { channelId?: string | null; parentId?: string | null; member?: GuildMember | PartialGuildMember | null };

/** 지운 글이나 고친 글을 로그로 남기는 서버인가요? 그러면 예전 글을 더 오래 기억해 둬야 해요. */
export function keepsOldMessages(guildId: string) {
    const cfg = getGuildConfig(guildId);
    return !!cfg && ['messageDelete', 'messageUpdate', 'attachmentDelete', 'messageDeleteBulk'].some(k => toggleOf(cfg, k));
}

/** 이 로그를 보낼 채널. 꺼져 있거나, 제외 채널·역할이면 null */
export function logTarget(guild: Guild, key: string, ctx: Ctx = {}): Sendable | null {
    const cfg = getGuildConfig(guild.id);
    if (!cfg || !toggleOf(cfg, key)) return null;
    const card = CARD_OF.get(key); if (!card) return null;
    const id = cfg.channels?.[card.id] || cfg.logChannel;
    if (!id) return null;
    const ignoreCh = cfg.ignoreChannels || [];
    if (ctx.channelId && ignoreCh.length) {
        const c = guild.channels.cache.get(ctx.channelId) as any;
        const parents = [ctx.channelId, ctx.parentId, c?.parentId, c?.parent?.parentId].filter(Boolean);
        if (parents.some(p => ignoreCh.includes(p))) return null;
    }
    const ignoreRoles = cfg.ignoreRoles || [];
    if (ctx.member && ignoreRoles.length && ignoreRoles.some(r => (ctx.member as any).roles?.cache?.has?.(r))) return null;
    const ch = guild.channels.cache.get(id) as any;
    if (!ch || typeof ch.send !== 'function') return null;
    return ch;
}

export async function sendLog(guild: Guild, key: string, embed: EmbedBuilder, ctx: Ctx = {}, files: AttachmentBuilder[] = []) {
    if (isFeatureBlocked('manager', 'logs')) return false;
    // 로그는 관리봇이 올려요(관리봇이 그 서버에 없으면 민쭌봇이 올려요).
    try { const g = botFor('manager', guild.id).guilds.cache.get(guild.id); if (g) guild = g; } catch { /* 봇 등록 전(테스트) */ }
    try { recordMod(guild, key, embed); } catch { /* 기록 실패는 로그 전송과 상관없어요 */ }
    const ch = logTarget(guild, key, ctx); if (!ch) return false;
    const card = CARD_OF.get(key)!;
    if (embed.data.color === undefined) embed.setColor(card.color);
    if (!embed.data.timestamp) embed.setTimestamp();
    if (!embed.data.footer) embed.setFooter({ text: `${card.title} 로그` });
    try { await ch.send({ embeds: [embed], files, allowedMentions: { parse: [] } }); return true; }
    catch (e) {
        if (files.length) { try { await ch.send({ embeds: [embed], allowedMentions: { parse: [] } }); return true; } catch { /* 아래 */ } }
        console.error(`서버 로그 전송 실패(${key})`);
        return false;
    }
}

export function renderTemplate(text: string, vars: Record<string, string | number | null | undefined>) {
    return text.replace(/\{(\w+)\}/g, (all, k) => (k in vars ? String(vars[k] ?? '') : all)).slice(0, 4000);
}

function userVars(user: User | PartialUser | null | undefined, member?: GuildMember | PartialGuildMember | null) {
    const id = user?.id || member?.id || '';
    return { username: user?.username || '알 수 없음', nickname: member?.nickname || (member as any)?.displayName || user?.globalName || user?.username || '알 수 없음', tag: user?.tag || user?.username || id, mention: id ? `<@${id}>` : '', id };
}

function templ(guild: Guild, key: string) { return getGuildConfig(guild.id)?.templates?.[key] || TEMPLATE_DEFAULTS[key]; }

const ts = (ms: number | null | undefined, style = 'R') => ms ? `<t:${Math.floor(ms / 1000)}:${style}>` : '알 수 없음';
const cut = (s: string | null | undefined, n = 1000) => { const v = (s ?? '').trim(); return !v ? '(내용 없음)' : v.length > n ? v.slice(0, n - 1) + '…' : v; };
const who = (u?: { id: string; tag?: string; username?: string } | null) => u ? `<@${u.id}> (${u.tag || u.username || u.id})` : '알 수 없음';
function fmtDur(ms: number) {
    const m = Math.max(0, Math.round(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
    return [d && `${d}일`, h && `${h}시간`, `${mm}분`].filter(Boolean).join(' ');
}

/** 감사 로그에서 방금 일어난 일을 찾아요. 권한이 없거나 못 찾으면 null */
async function audit(guild: Guild, type: AuditLogEvent, targetId?: string | null, withinMs = 10_000) {
    try {
        const me = guild.members.me; if (!me?.permissions.has(PermissionFlagsBits.ViewAuditLog)) return null;
        const logs = await guild.fetchAuditLogs({ type, limit: 6 });
        const now = Date.now();
        return logs.entries.find(e => now - e.createdTimestamp < withinMs && (!targetId || (e as any).targetId === targetId || (e.target as any)?.id === targetId)) || null;
    } catch { return null; }
}
const byLine = (e: any) => e?.executor ? who(e.executor) : null;

// 봇이 스스로 지우는 메시지(TTS 자동 삭제 등)는 삭제 로그에서 빼요.
const quiet = new Map<string, number>();
/** 봇이 스스로 지우기로 한 메시지인가요? 다른 기능이 같은 메시지를 두 번 처리하지 않게 해요. */
export const isQuietDeleted = (messageId: string) => quiet.has(messageId);
export function quietDelete(messageId: string) {
    const now = Date.now(); quiet.set(messageId, now);
    if (quiet.size > 500) for (const [k, t] of quiet) if (now - t > 60_000) quiet.delete(k);
}

// ── 각 이벤트 ──

async function onMemberAdd(m: GuildMember) {
    const g = m.guild, v = { ...userVars(m.user, m), server: g.name, memberCount: g.memberCount };
    const age = Date.now() - m.user.createdTimestamp;
    const e = new EmbedBuilder().setTitle('📥 멤버 입장').setThumbnail(m.user.displayAvatarURL()).setDescription(renderTemplate(templ(g, 'join'), v))
        .addFields({ name: '유저', value: who(m.user), inline: true }, { name: '계정 생성', value: `${ts(m.user.createdTimestamp, 'D')} (${ts(m.user.createdTimestamp)})`, inline: true }, { name: '멤버 수', value: `${g.memberCount}명`, inline: true });
    if (age < 7 * 86400_000) e.addFields({ name: '⚠️ 새 계정', value: `만든 지 ${fmtDur(age)}밖에 안 된 계정이에요.` });
    if (m.user.bot) e.addFields({ name: '봇', value: '봇 계정이에요.' });
    await sendLog(g, 'memberJoin', e);
}

async function onMemberRemove(m: GuildMember | PartialGuildMember) {
    const g = m.guild;
    const kick = logTarget(g, 'memberKick') ? await audit(g, AuditLogEvent.MemberKick, m.id) : null;
    const roles = m.roles?.cache?.filter(r => r.id !== g.id).map(r => `<@&${r.id}>`) || [];
    if (kick) {
        const v = { ...userVars(m.user, m), reason: kick.reason || '사유 없음' };
        const e = new EmbedBuilder().setTitle('👢 멤버 강퇴').setThumbnail(m.user?.displayAvatarURL() || null).setDescription(renderTemplate(templ(g, 'kick'), v))
            .addFields({ name: '대상', value: who(m.user), inline: true }, { name: '처리자', value: byLine(kick) || '알 수 없음', inline: true }, { name: '사유', value: cut(kick.reason || '사유 없음', 500) });
        if (roles.length) e.addFields({ name: '갖고 있던 역할', value: cut(roles.join(' '), 1000) });
        await sendLog(g, 'memberKick', e);
        return;
    }
    const v = { ...userVars(m.user, m), server: g.name, memberCount: g.memberCount };
    const e = new EmbedBuilder().setTitle('📤 멤버 퇴장').setThumbnail(m.user?.displayAvatarURL() || null).setDescription(renderTemplate(templ(g, 'leave'), v))
        .addFields({ name: '유저', value: who(m.user), inline: true }, { name: '머문 시간', value: m.joinedTimestamp ? `${fmtDur(Date.now() - m.joinedTimestamp)} (${ts(m.joinedTimestamp, 'D')} 입장)` : '알 수 없음', inline: true }, { name: '멤버 수', value: `${g.memberCount}명`, inline: true });
    if (roles.length) e.addFields({ name: '갖고 있던 역할', value: cut(roles.join(' '), 1000) });
    await sendLog(g, 'memberLeave', e);
}

async function onMemberUpdate(o: GuildMember | PartialGuildMember, n: GuildMember) {
    const g = n.guild;
    if (!o.partial && o.nickname !== n.nickname && logTarget(g, 'memberNick', { member: n })) {
        const a = await audit(g, AuditLogEvent.MemberUpdate, n.id);
        const e = new EmbedBuilder().setTitle('🏷️ 닉네임 변경').setThumbnail(n.displayAvatarURL())
            .addFields({ name: '멤버', value: who(n.user), inline: true }, { name: '바꾼 사람', value: a && a.executor?.id !== n.id ? byLine(a)! : '본인', inline: true },
                { name: '이전', value: cut(o.nickname || `(없음) ${n.user.globalName || n.user.username}`, 200), inline: false }, { name: '이후', value: cut(n.nickname || `(없음) ${n.user.globalName || n.user.username}`, 200), inline: false });
        await sendLog(g, 'memberNick', e, { member: n });
    }
    if (!o.partial) {
        const added = n.roles.cache.filter(r => !o.roles.cache.has(r.id)), removed = o.roles.cache.filter(r => !n.roles.cache.has(r.id));
        if ((added.size || removed.size) && logTarget(g, 'memberRoles', { member: o })) {
            const a = await audit(g, AuditLogEvent.MemberRoleUpdate, n.id);
            const e = new EmbedBuilder().setTitle('🎭 역할 변경').setThumbnail(n.displayAvatarURL()).addFields({ name: '멤버', value: who(n.user), inline: true }, { name: '처리자', value: byLine(a) || '알 수 없음', inline: true });
            if (added.size) e.addFields({ name: '➕ 부여', value: cut(added.map(r => `<@&${r.id}>`).join(' '), 1000) });
            if (removed.size) e.addFields({ name: '➖ 제거', value: cut(removed.map(r => `<@&${r.id}>`).join(' '), 1000) });
            e.setColor(added.size && !removed.size ? 0x9fe3c4 : !added.size ? 0xf29a9a : 0xb9a7f5);
            await sendLog(g, 'memberRoles', e, { member: o });
        }
    }
    const before = o.partial ? null : o.communicationDisabledUntilTimestamp, after = n.communicationDisabledUntilTimestamp;
    const wasOn = !!before && before > Date.now(), isOn = !!after && after > Date.now();
    if (!o.partial && wasOn !== isOn && logTarget(g, 'memberTimeout')) {
        const a = await audit(g, AuditLogEvent.MemberUpdate, n.id);
        const e = new EmbedBuilder().setTitle(isOn ? '⏳ 타임아웃 적용' : '✅ 타임아웃 해제').setColor(isOn ? 0xf3cf8a : 0x9fe3c4).setThumbnail(n.displayAvatarURL())
            .addFields({ name: '대상', value: who(n.user), inline: true }, { name: '처리자', value: byLine(a) || '알 수 없음', inline: true });
        if (isOn) e.addFields({ name: '끝나는 시각', value: `${ts(after, 'f')} (${ts(after)})`, inline: true });
        e.addFields({ name: '사유', value: cut(a?.reason || '사유 없음', 500) });
        await sendLog(g, 'memberTimeout', e);
    }
}

async function onBan(ban: { guild: Guild; user: User; reason?: string | null }, added: boolean) {
    const g = ban.guild, key = added ? 'memberBan' : 'memberUnban';
    if (!logTarget(g, key)) return;
    const a = await audit(g, added ? AuditLogEvent.MemberBanAdd : AuditLogEvent.MemberBanRemove, ban.user.id);
    const reason = ban.reason || a?.reason || '사유 없음';
    const e = new EmbedBuilder().setTitle(added ? '⛔ 멤버 차단' : '🔓 차단 해제').setColor(added ? 0xf29a9a : 0x9fe3c4).setThumbnail(ban.user.displayAvatarURL());
    if (added) e.setDescription(renderTemplate(templ(g, 'ban'), { ...userVars(ban.user), reason }));
    e.addFields({ name: '대상', value: who(ban.user), inline: true }, { name: '처리자', value: byLine(a) || '알 수 없음', inline: true });
    if (added || a?.reason) e.addFields({ name: '사유', value: cut(reason, 500) });
    await sendLog(g, key, e);
}

const automodSeen = new Map<string, number>();
async function onAutoMod(x: AutoModerationActionExecution) {
    const g = x.guild;
    const k = `${x.userId}:${x.ruleId}:${x.messageId || x.alertSystemMessageId || x.content}`;
    const now = Date.now();
    if ((automodSeen.get(k) || 0) > now - 5000) return;
    automodSeen.set(k, now); if (automodSeen.size > 200) for (const [a, t] of automodSeen) if (now - t > 60_000) automodSeen.delete(a);
    const rule = await g.autoModerationRules.fetch(x.ruleId).catch(() => null);
    const e = new EmbedBuilder().setTitle('🤖 AutoMod 차단').addFields(
        { name: '멤버', value: `<@${x.userId}> (${x.userId})`, inline: true },
        { name: '채널', value: x.channelId ? `<#${x.channelId}>` : '알 수 없음', inline: true },
        { name: '규칙', value: cut(rule?.name || x.ruleId, 200), inline: true });
    if (x.matchedKeyword) e.addFields({ name: '걸린 단어', value: cut(x.matchedKeyword, 200), inline: true });
    if (x.content) e.addFields({ name: '원래 메시지', value: cut(x.content, 1000) });
    await sendLog(g, 'automod', e, { channelId: x.channelId, member: x.member });
}

async function onMessageDelete(msg: Message | PartialMessage) {
    if (!msg.guild || quiet.has(msg.id)) return;
    if (msg.author?.id && msg.author.id === msg.client.user?.id) return;
    const g = msg.guild, ctx = { channelId: msg.channelId, member: msg.member };
    const files = [...(msg.attachments?.values() || [])];
    const wantText = !!logTarget(g, 'messageDelete', ctx), wantFiles = files.length > 0 && !!logTarget(g, 'attachmentDelete', ctx);
    if (!wantText && !wantFiles) return;
    const a = msg.author ? await audit(g, AuditLogEvent.MessageDelete, msg.author.id, 6000) : null;
    const by = a && (a.extra as any)?.channel?.id === msg.channelId ? byLine(a) : null;
    const base = () => new EmbedBuilder().addFields(
        { name: '작성자', value: msg.author ? who(msg.author) : '알 수 없음 (봇이 켜지기 전 메시지)', inline: true },
        { name: '채널', value: `<#${msg.channelId}>`, inline: true },
        { name: '지운 사람', value: by || '작성자 본인 또는 알 수 없음', inline: true });
    if (wantText && (msg.content || !wantFiles)) {
        const e = base().setTitle('🗑️ 메시지 삭제').setDescription(msg.partial && !msg.content ? '내용을 알 수 없어요. 봇이 켜지기 전에 올라온 메시지예요.' : cut(msg.content, 3900));
        if (msg.createdTimestamp) e.addFields({ name: '작성 시각', value: ts(msg.createdTimestamp, 'f'), inline: true });
        if (files.length && !wantFiles) e.addFields({ name: '첨부파일', value: cut(files.map(f => f.name).join('\n'), 500) });
        await sendLog(g, 'messageDelete', e, ctx);
    }
    if (wantFiles) {
        const keep = files.filter(f => f.size <= 8 * 1024 * 1024).slice(0, 5);
        const up = keep.map(f => new AttachmentBuilder(f.proxyURL || f.url, { name: f.name || 'file' }));
        const e = base().setTitle('🖼️ 첨부파일 삭제').addFields({ name: `파일 ${files.length}개`, value: cut(files.map(f => `${f.name} · ${Math.ceil(f.size / 1024)}KB`).join('\n'), 1000) });
        if (msg.content) e.setDescription(cut(msg.content, 2000));
        const img = keep.find(f => f.contentType?.startsWith('image/'));
        if (img) e.setImage(`attachment://${img.name}`);
        await sendLog(g, 'attachmentDelete', e, ctx, up);
    }
}

async function onBulkDelete(list: Map<string, Message | PartialMessage>, channel: GuildBasedChannel) {
    const g = channel.guild;
    if (!logTarget(g, 'messageDeleteBulk', { channelId: channel.id })) return;
    const msgs = [...list.values()].filter(m => !quiet.has(m.id)).sort((a, b) => (a.createdTimestamp || 0) - (b.createdTimestamp || 0));
    if (!msgs.length) return;
    const a = await audit(g, AuditLogEvent.MessageBulkDelete, channel.id, 8000);
    const lines = msgs.map(m => `[${m.createdTimestamp ? new Date(m.createdTimestamp).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' }) : '?'}] ${m.author?.tag || '알 수 없음'}: ${m.content || ''}${m.attachments?.size ? ` (첨부 ${[...m.attachments.values()].map(x => x.name).join(', ')})` : ''}`);
    const file = new AttachmentBuilder(Buffer.from('﻿' + lines.join('\n'), 'utf8'), { name: `deleted-${channel.id}.txt` });
    const e = new EmbedBuilder().setTitle('🧹 메시지 대량 삭제').setColor(0xf29a9a).addFields(
        { name: '채널', value: `<#${channel.id}>`, inline: true }, { name: '개수', value: `${msgs.length}개`, inline: true }, { name: '처리자', value: byLine(a) || '알 수 없음', inline: true });
    await sendLog(g, 'messageDeleteBulk', e, { channelId: channel.id }, [file]);
}

async function onMessageUpdate(o: Message | PartialMessage, n: Message | PartialMessage) {
    if (!n.guild || n.author?.bot || n.webhookId) return;
    if (o.partial && !o.content) { /* 예전 내용을 모르면 이후만 남겨요 */ }
    else if (o.content === n.content) return;
    const ctx = { channelId: n.channelId, member: n.member };
    if (!logTarget(n.guild, 'messageUpdate', ctx)) return;
    if (n.partial) n = await n.fetch().catch(() => n);
    const g = n.guild; if (!g) return;
    const e = new EmbedBuilder().setTitle('✏️ 메시지 수정').setURL(n.url).addFields(
        { name: '작성자', value: n.author ? who(n.author) : '알 수 없음', inline: true }, { name: '채널', value: `<#${n.channelId}>`, inline: true }, { name: '바로 가기', value: `[메시지로 이동](${n.url})`, inline: true },
        { name: '수정 전', value: o.content ? cut(o.content, 1000) : '(알 수 없어요. 봇이 켜지기 전 메시지예요)' }, { name: '수정 후', value: cut(n.content, 1000) });
    await sendLog(g, 'messageUpdate', e, ctx);
}

async function onReaction(r: MessageReaction | PartialMessageReaction, u: User | PartialUser, added: boolean) {
    if (u.bot) return;
    const msg = r.message, g = msg.guild; if (!g) return;
    const key = added ? 'reactionAdd' : 'reactionRemove';
    const member = g.members.cache.get(u.id) || null;
    const ctx = { channelId: msg.channelId, member };
    if (!logTarget(g, key, ctx)) return;
    const emoji = r.emoji.id ? `<${r.emoji.animated ? 'a' : ''}:${r.emoji.name}:${r.emoji.id}> \`:${r.emoji.name}:\`` : r.emoji.name || '?';
    const e = new EmbedBuilder().setTitle(added ? '👍 반응 추가' : '👋 반응 제거').setColor(added ? 0xf3cf8a : 0xa19cae).addFields(
        { name: '멤버', value: `<@${u.id}> (${u.tag || u.username || u.id})`, inline: true }, { name: '이모지', value: emoji, inline: true }, { name: '메시지', value: `[이동](${msg.url}) · <#${msg.channelId}>`, inline: true });
    if (r.emoji.id) e.setThumbnail(`https://cdn.discordapp.com/emojis/${r.emoji.id}.${r.emoji.animated ? 'gif' : 'png'}?size=64`);
    await sendLog(g, key, e, ctx);
}

const voiceSince = new Map<string, number>();
async function onVoice(o: VoiceState, n: VoiceState) {
    const g = n.guild, m = n.member || o.member; if (!m || m.user.bot) return;
    const k = `${g.id}:${m.id}`, base = userVars(m.user, m);
    if (!o.channelId && n.channelId) {
        voiceSince.set(k, Date.now());
        const ctx = { channelId: n.channelId, member: m };
        if (!logTarget(g, 'voiceJoin', ctx)) return;
        const e = new EmbedBuilder().setTitle('🎧 음성 채널 입장').setColor(0x9fe3c4).setDescription(renderTemplate(templ(g, 'voiceJoin'), { ...base, channel: `<#${n.channelId}>`, channelName: n.channel?.name || '' }));
        await sendLog(g, 'voiceJoin', e, ctx);
    } else if (o.channelId && !n.channelId) {
        const since = voiceSince.get(k); voiceSince.delete(k);
        const ctx = { channelId: o.channelId, member: m };
        if (!logTarget(g, 'voiceLeave', ctx)) return;
        const e = new EmbedBuilder().setTitle('🔇 음성 채널 퇴장').setColor(0xf29a9a).setDescription(renderTemplate(templ(g, 'voiceLeave'), { ...base, channel: `<#${o.channelId}>`, channelName: o.channel?.name || '' }));
        if (since) e.addFields({ name: '머문 시간', value: fmtDur(Date.now() - since), inline: true });
        await sendLog(g, 'voiceLeave', e, ctx);
    } else if (o.channelId && n.channelId && o.channelId !== n.channelId) {
        const ctx = { channelId: n.channelId, member: m };
        if (!logTarget(g, 'voiceMove', { channelId: o.channelId, member: m }) || !logTarget(g, 'voiceMove', ctx)) return;
        const e = new EmbedBuilder().setTitle('🔀 음성 채널 이동').setColor(0xa7d3f5).setDescription(renderTemplate(templ(g, 'voiceMove'), { ...base, oldChannel: `<#${o.channelId}>`, oldChannelName: o.channel?.name || '', newChannel: `<#${n.channelId}>`, newChannelName: n.channel?.name || '' }));
        await sendLog(g, 'voiceMove', e, ctx);
    } else if (n.channelId) {
        const ch: string[] = [];
        if (o.selfMute !== n.selfMute) ch.push(n.selfMute ? '🎙️ 마이크 끔' : '🎙️ 마이크 켬');
        if (o.selfDeaf !== n.selfDeaf) ch.push(n.selfDeaf ? '🎧 헤드셋 끔' : '🎧 헤드셋 켬');
        if (o.serverMute !== n.serverMute) ch.push(n.serverMute ? '🔇 서버 음소거됨' : '🔈 서버 음소거 풀림');
        if (o.serverDeaf !== n.serverDeaf) ch.push(n.serverDeaf ? '🔇 서버 헤드셋 차단됨' : '🔈 서버 헤드셋 차단 풀림');
        if (o.streaming !== n.streaming) ch.push(n.streaming ? '📺 화면 공유 시작' : '📺 화면 공유 끝');
        if (o.selfVideo !== n.selfVideo) ch.push(n.selfVideo ? '📷 카메라 켬' : '📷 카메라 끔');
        if (!ch.length) return;
        const e = new EmbedBuilder().setTitle('🎙️ 음성 상태 변경').setColor(0xa19cae).setDescription(`${base.mention} · <#${n.channelId}>\n${ch.join('\n')}`);
        await sendLog(g, 'voiceMute', e, { channelId: n.channelId, member: m });
    }
}

async function onStage(s: StageInstance, kind: 'stageStart' | 'stageEnd' | 'stageUpdate', old?: StageInstance | null) {
    const g = s.guild; if (!g) return;
    const title = { stageStart: '📡 스테이지 시작', stageEnd: '📴 스테이지 종료', stageUpdate: '📝 스테이지 주제 변경' }[kind];
    const e = new EmbedBuilder().setTitle(title).addFields({ name: '채널', value: `<#${s.channelId}>`, inline: true }, { name: '주제', value: cut(s.topic, 300), inline: true });
    if (old && old.topic !== s.topic) e.addFields({ name: '이전 주제', value: cut(old.topic, 300) });
    await sendLog(g, kind, e, { channelId: s.channelId });
}

const VERIFY = ['없음', '낮음', '중간', '높음', '매우 높음'];
async function onGuildUpdate(o: Guild, n: Guild) {
    if (!logTarget(n, 'guildUpdate')) return;
    const ch: [string, string][] = [];
    if (o.name !== n.name) ch.push(['서버 이름', `${o.name} → ${n.name}`]);
    if (o.icon !== n.icon) ch.push(['아이콘', n.icon ? '새 아이콘으로 바뀌었어요.' : '아이콘을 지웠어요.']);
    if (o.banner !== n.banner) ch.push(['배너', n.banner ? '새 배너로 바뀌었어요.' : '배너를 지웠어요.']);
    if (o.splash !== n.splash) ch.push(['초대 배경', '바뀌었어요.']);
    if (o.description !== n.description) ch.push(['설명', `${cut(o.description, 200)} → ${cut(n.description, 200)}`]);
    if (o.verificationLevel !== n.verificationLevel) ch.push(['보안 수준', `${VERIFY[o.verificationLevel]} → ${VERIFY[n.verificationLevel]}`]);
    if (o.explicitContentFilter !== n.explicitContentFilter) ch.push(['유해 미디어 필터', `${o.explicitContentFilter} → ${n.explicitContentFilter}단계`]);
    if (o.afkChannelId !== n.afkChannelId) ch.push(['잠수 채널', `${o.afkChannelId ? `<#${o.afkChannelId}>` : '없음'} → ${n.afkChannelId ? `<#${n.afkChannelId}>` : '없음'}`]);
    if (o.systemChannelId !== n.systemChannelId) ch.push(['시스템 메시지 채널', `${o.systemChannelId ? `<#${o.systemChannelId}>` : '없음'} → ${n.systemChannelId ? `<#${n.systemChannelId}>` : '없음'}`]);
    if (o.vanityURLCode !== n.vanityURLCode) ch.push(['고유 초대 주소', `${o.vanityURLCode || '없음'} → ${n.vanityURLCode || '없음'}`]);
    if (o.ownerId !== n.ownerId) ch.push(['서버 주인', `<@${o.ownerId}> → <@${n.ownerId}>`]);
    if (!ch.length) return;
    const a = await audit(n, AuditLogEvent.GuildUpdate);
    const e = new EmbedBuilder().setTitle('🛡️ 서버 설정 변경').setThumbnail(n.iconURL()).addFields(...ch.map(([name, value]) => ({ name, value: cut(value, 1000) })), { name: '처리자', value: byLine(a) || '알 수 없음' });
    await sendLog(n, 'guildUpdate', e);
}

async function onInvite(inv: any, created: boolean) {
    const g: Guild | null = inv.guild && 'members' in inv.guild ? inv.guild : null; if (!g) return;
    const key = created ? 'inviteCreate' : 'inviteDelete';
    const e = new EmbedBuilder().setTitle(created ? '🔗 초대 링크 생성' : '✂️ 초대 링크 삭제').setColor(created ? 0x9fe3c4 : 0xf29a9a).addFields(
        { name: '코드', value: `discord.gg/${inv.code}`, inline: true }, { name: '채널', value: inv.channelId ? `<#${inv.channelId}>` : '알 수 없음', inline: true });
    if (created) e.addFields({ name: '만든 사람', value: inv.inviter ? who(inv.inviter) : '알 수 없음', inline: true }, { name: '만료', value: inv.maxAge ? ts(Date.now() + inv.maxAge * 1000) : '만료 없음', inline: true }, { name: '사용 횟수 제한', value: inv.maxUses ? `${inv.maxUses}번` : '제한 없음', inline: true });
    await sendLog(g, key, e);
}

const CH_TYPE: Record<number, string> = { [ChannelType.GuildText]: '텍스트', [ChannelType.GuildVoice]: '음성', [ChannelType.GuildCategory]: '카테고리', [ChannelType.GuildAnnouncement]: '공지', [ChannelType.GuildStageVoice]: '스테이지', [ChannelType.GuildForum]: '포럼', [ChannelType.GuildMedia]: '미디어' };
async function onChannel(c: any, kind: 'channelCreate' | 'channelDelete', ) {
    if (!c.guild || c.isThread?.()) return;
    const g: Guild = c.guild;
    if (!logTarget(g, kind, { channelId: c.id, parentId: c.parentId })) return;
    const a = await audit(g, kind === 'channelCreate' ? AuditLogEvent.ChannelCreate : AuditLogEvent.ChannelDelete, c.id);
    const e = new EmbedBuilder().setTitle(kind === 'channelCreate' ? '➕ 채널 생성' : '➖ 채널 삭제').setColor(kind === 'channelCreate' ? 0x9fe3c4 : 0xf29a9a).addFields(
        { name: '채널', value: kind === 'channelCreate' ? `<#${c.id}> (${c.name})` : `#${c.name}`, inline: true }, { name: '종류', value: CH_TYPE[c.type] || '기타', inline: true },
        { name: '카테고리', value: c.parent?.name || '없음', inline: true }, { name: '처리자', value: byLine(a) || '알 수 없음', inline: true });
    await sendLog(g, kind, e, { channelId: c.id, parentId: c.parentId });
}
async function onChannelUpdate(o: any, n: any) {
    if (!n.guild || n.isThread?.()) return;
    const g: Guild = n.guild;
    if (!logTarget(g, 'channelUpdate', { channelId: n.id, parentId: n.parentId })) return;
    const ch: [string, string][] = [];
    if (o.name !== n.name) ch.push(['이름', `${o.name} → ${n.name}`]);
    if ((o.topic || '') !== (n.topic || '')) ch.push(['주제', `${cut(o.topic, 300)} → ${cut(n.topic, 300)}`]);
    if (!!o.nsfw !== !!n.nsfw) ch.push(['연령 제한', n.nsfw ? '켬' : '끔']);
    if ((o.rateLimitPerUser || 0) !== (n.rateLimitPerUser || 0)) ch.push(['슬로우 모드', `${o.rateLimitPerUser || 0}초 → ${n.rateLimitPerUser || 0}초`]);
    if (o.parentId !== n.parentId) ch.push(['카테고리', `${o.parent?.name || '없음'} → ${n.parent?.name || '없음'}`]);
    if (o.bitrate !== n.bitrate && n.bitrate) ch.push(['비트레이트', `${Math.round((o.bitrate || 0) / 1000)}kbps → ${Math.round(n.bitrate / 1000)}kbps`]);
    if (o.userLimit !== n.userLimit && n.userLimit !== undefined) ch.push(['인원 제한', `${o.userLimit || '무제한'} → ${n.userLimit || '무제한'}`]);
    const ow = (c: any) => c.permissionOverwrites?.cache ? [...c.permissionOverwrites.cache.values()].map((x: any) => `${x.id}:${x.allow?.bitfield}:${x.deny?.bitfield}`).sort().join('|') : '';
    if (ow(o) !== ow(n)) ch.push(['권한 설정', '채널 권한(역할·멤버별 허용/거부)이 바뀌었어요.']);
    if (!ch.length) return;
    const a = await audit(g, n.permissionOverwrites && ow(o) !== ow(n) && ch.length === 1 ? AuditLogEvent.ChannelOverwriteUpdate : AuditLogEvent.ChannelUpdate, n.id);
    const e = new EmbedBuilder().setTitle('🛠️ 채널 설정 변경').addFields({ name: '채널', value: `<#${n.id}>`, inline: true }, { name: '처리자', value: byLine(a) || '알 수 없음', inline: true }, ...ch.map(([name, value]) => ({ name, value: cut(value, 1000) })));
    await sendLog(g, 'channelUpdate', e, { channelId: n.id, parentId: n.parentId });
}

async function onThread(t: any, kind: 'threadCreate' | 'threadDelete' | 'threadUpdate', old?: any) {
    const g: Guild = t.guild; if (!g) return;
    const ctx = { channelId: t.id, parentId: t.parentId };
    if (!logTarget(g, kind, ctx)) return;
    const e = new EmbedBuilder();
    if (kind === 'threadUpdate') {
        const ch: string[] = [];
        if (old.name !== t.name) ch.push(`이름: ${old.name} → ${t.name}`);
        if (old.archived !== t.archived) ch.push(t.archived ? '📦 보관됨' : '📂 보관 해제');
        if (old.locked !== t.locked) ch.push(t.locked ? '🔒 잠김' : '🔓 잠금 해제');
        if (!ch.length) return;
        e.setTitle('🧵 스레드 상태 변경').setDescription(ch.join('\n'));
    } else e.setTitle(kind === 'threadCreate' ? '🧵 스레드 생성' : '🧵 스레드 삭제').setColor(kind === 'threadCreate' ? 0x9fe3c4 : 0xf29a9a);
    e.addFields({ name: '스레드', value: kind === 'threadDelete' ? cut(t.name, 200) : `<#${t.id}> (${cut(t.name, 100)})`, inline: true }, { name: '상위 채널', value: t.parentId ? `<#${t.parentId}>` : '알 수 없음', inline: true });
    if (kind === 'threadCreate' && t.ownerId) e.addFields({ name: '만든 사람', value: `<@${t.ownerId}>`, inline: true });
    await sendLog(g, kind, e, ctx);
}

const PERM_KO: Record<string, string> = { Administrator: '관리자', ManageGuild: '서버 관리', ManageRoles: '역할 관리', ManageChannels: '채널 관리', KickMembers: '멤버 추방', BanMembers: '멤버 차단', ModerateMembers: '멤버 타임아웃', ManageMessages: '메시지 관리', MentionEveryone: '@everyone 멘션', ManageWebhooks: '웹후크 관리', ManageNicknames: '닉네임 관리', ViewAuditLog: '감사 로그 보기', ManageGuildExpressions: '이모지·스티커 관리', SendMessages: '메시지 보내기', ViewChannel: '채널 보기', Connect: '음성 연결', Speak: '말하기', MuteMembers: '멤버 음소거', DeafenMembers: '멤버 헤드셋 차단', MoveMembers: '멤버 이동', AttachFiles: '파일 첨부', EmbedLinks: '링크 첨부', AddReactions: '반응 추가', ManageThreads: '스레드 관리', ManageEvents: '이벤트 관리' };
const permName = (p: string) => PERM_KO[p] || p;
async function onRole(r: any, kind: 'roleCreate' | 'roleDelete') {
    const g: Guild = r.guild; if (!logTarget(g, kind)) return;
    const a = await audit(g, kind === 'roleCreate' ? AuditLogEvent.RoleCreate : AuditLogEvent.RoleDelete, r.id);
    const e = new EmbedBuilder().setTitle(kind === 'roleCreate' ? '🔰 역할 생성' : '🗑️ 역할 삭제').setColor(r.color || (kind === 'roleCreate' ? 0x9fe3c4 : 0xf29a9a)).addFields(
        { name: '역할', value: kind === 'roleCreate' ? `<@&${r.id}> (${r.name})` : r.name, inline: true }, { name: '색상', value: r.hexColor || '#000000', inline: true }, { name: '처리자', value: byLine(a) || '알 수 없음', inline: true });
    await sendLog(g, kind, e);
}
async function onRoleUpdate(o: any, n: any) {
    const g: Guild = n.guild; if (!logTarget(g, 'roleUpdate')) return;
    const ch: [string, string][] = [];
    if (o.name !== n.name) ch.push(['이름', `${o.name} → ${n.name}`]);
    if (o.color !== n.color) ch.push(['색상', `${o.hexColor} → ${n.hexColor}`]);
    if (o.hoist !== n.hoist) ch.push(['따로 표시', n.hoist ? '켬' : '끔']);
    if (o.mentionable !== n.mentionable) ch.push(['멘션 허용', n.mentionable ? '켬' : '끔']);
    if (o.icon !== n.icon || o.unicodeEmoji !== n.unicodeEmoji) ch.push(['역할 아이콘', '바뀌었어요.']);
    if (o.permissions.bitfield !== n.permissions.bitfield) {
        const before = new PermissionsBitField(o.permissions.bitfield), after = new PermissionsBitField(n.permissions.bitfield);
        const add = after.toArray().filter(p => !before.has(p)), rem = before.toArray().filter(p => !after.has(p));
        if (add.length) ch.push(['➕ 추가된 권한', add.map(permName).join(', ')]);
        if (rem.length) ch.push(['➖ 빠진 권한', rem.map(permName).join(', ')]);
    }
    if (!ch.length) return; // 순서만 바뀐 건 기록하지 않아요
    const a = await audit(g, AuditLogEvent.RoleUpdate, n.id);
    const e = new EmbedBuilder().setTitle('🔧 역할 설정 변경').setColor(n.color || 0xb9a7f5).addFields({ name: '역할', value: `<@&${n.id}>`, inline: true }, { name: '처리자', value: byLine(a) || '알 수 없음', inline: true }, ...ch.map(([name, value]) => ({ name, value: cut(value, 1000) })));
    await sendLog(g, 'roleUpdate', e);
}

async function onEmoji(x: any, kind: string, old?: any) {
    const g: Guild = x.guild; if (!g || !logTarget(g, kind)) return;
    const sticker = kind.startsWith('sticker');
    const titles: Record<string, string> = { emojiCreate: '😊 이모지 추가', emojiDelete: '🗑️ 이모지 삭제', emojiUpdate: '✏️ 이모지 이름 변경', stickerCreate: '🏷️ 스티커 추가', stickerDelete: '🗑️ 스티커 삭제', stickerUpdate: '✏️ 스티커 수정' };
    const e = new EmbedBuilder().setTitle(titles[kind]).addFields({ name: '이름', value: old && old.name !== x.name ? `${old.name} → ${x.name}` : `:${x.name}:`, inline: true });
    if (sticker && old && old.description !== x.description) e.addFields({ name: '설명', value: `${cut(old.description, 200)} → ${cut(x.description, 200)}` });
    if (sticker && old && old.tags !== x.tags) e.addFields({ name: '태그', value: `${old.tags || '없음'} → ${x.tags || '없음'}` });
    if (old && old.name === x.name && !sticker) return;
    const url = sticker ? `https://media.discordapp.net/stickers/${x.id}.png?size=128` : `https://cdn.discordapp.com/emojis/${x.id}.${x.animated ? 'gif' : 'png'}?size=128`;
    e.setThumbnail(url);
    await sendLog(g, kind, e);
}

const EV_STATUS: Record<number, string> = { 1: '예정', 2: '진행 중', 3: '종료', 4: '취소' };
async function onScheduled(ev: GuildScheduledEvent | any, kind: string, old?: any, user?: User) {
    const g: Guild = ev.guild; if (!g || !logTarget(g, kind)) return;
    const titles: Record<string, string> = { scheduledCreate: '📅 이벤트 생성', scheduledDelete: '🗑️ 이벤트 취소·삭제', scheduledUpdate: '📝 이벤트 정보 변경', scheduledUserAdd: '⭐ 이벤트 관심 등록', scheduledUserRemove: '☆ 이벤트 관심 취소' };
    const e = new EmbedBuilder().setTitle(titles[kind]).addFields({ name: '이벤트', value: cut(ev.name, 200), inline: true });
    if (user) e.addFields({ name: '멤버', value: who(user), inline: true });
    if (kind === 'scheduledCreate') e.addFields({ name: '시작', value: ts(ev.scheduledStartTimestamp, 'f'), inline: true }, { name: '장소', value: ev.channelId ? `<#${ev.channelId}>` : cut(ev.entityMetadata?.location, 200), inline: true });
    if (kind === 'scheduledUpdate' && old) {
        const ch: string[] = [];
        if (old.name !== ev.name) ch.push(`이름: ${old.name} → ${ev.name}`);
        if (old.scheduledStartTimestamp !== ev.scheduledStartTimestamp) ch.push(`시작: ${ts(old.scheduledStartTimestamp, 'f')} → ${ts(ev.scheduledStartTimestamp, 'f')}`);
        if (old.status !== ev.status) ch.push(`상태: ${EV_STATUS[old.status] || old.status} → ${EV_STATUS[ev.status] || ev.status}`);
        if ((old.description || '') !== (ev.description || '')) ch.push('설명이 바뀌었어요.');
        if (old.channelId !== ev.channelId || old.entityMetadata?.location !== ev.entityMetadata?.location) ch.push('장소가 바뀌었어요.');
        if (!ch.length) return;
        e.setDescription(ch.join('\n'));
    }
    await sendLog(g, kind, e);
}

/** 대시보드·명령어에서 레벨/경험치를 바꿨을 때 불러요. */
export async function logLevelChange(guild: Guild, actorId: string, targetId: string, before: Record<string, number>, after: Record<string, number>, via: string) {
    const names: Record<string, string> = { level: '레벨', xp: '경험치', messages: '채팅 횟수', voiceMinutes: '음성 시간(분)' };
    const rows = Object.keys(names).filter(k => k in after && before[k] !== after[k]).map(k => { const d = after[k] - (before[k] || 0); return `**${names[k] || k}** ${before[k] ?? 0} → ${after[k]} (${d > 0 ? '+' : ''}${d})`; });
    if (!rows.length) return false;
    const e = new EmbedBuilder().setTitle('🏆 레벨·경험치 변경').setDescription(rows.join('\n')).addFields({ name: '대상', value: `<@${targetId}> (${targetId})`, inline: true }, { name: '처리자', value: `<@${actorId}>`, inline: true }, { name: '방법', value: via, inline: true });
    return sendLog(guild, 'levelAdmin', e);
}

/** 민쭌봇 경고·자동 타임아웃 (moderation.ts) */
export async function logWarning(guild: Guild, title: string, fields: { name: string; value: string; inline?: boolean }[]) {
    return sendLog(guild, 'memberWarn', new EmbedBuilder().setTitle(title).setColor(0xf3cf8a).addFields(fields));
}

const safe = <A extends any[]>(name: string, fn: (...a: A) => Promise<unknown>) => (...a: A) => { void fn(...a).catch(() => console.error(`서버 로그 처리 실패(${name})`)); };

export function registerServerLog(client: Client) {
    // 관리봇이 그 서버에 있으면 관리봇만, 없으면 민쭌봇이 로그를 처리해요(두 번 올라가지 않게).
    const on = (ev: string, fn: (...a: any[]) => unknown) => onFor(client, 'manager', ev, fn);
    on(Events.GuildMemberAdd, safe('입장', onMemberAdd));
    on(Events.GuildMemberRemove, safe('퇴장', onMemberRemove));
    on(Events.GuildMemberUpdate, safe('멤버 변경', onMemberUpdate));
    on(Events.GuildBanAdd, safe('차단', (b: any) => onBan(b, true)));
    on(Events.GuildBanRemove, safe('차단 해제', (b: any) => onBan(b, false)));
    on(Events.AutoModerationActionExecution, safe('AutoMod', onAutoMod));
    on(Events.MessageDelete, safe('메시지 삭제', onMessageDelete));
    on(Events.MessageBulkDelete, safe('대량 삭제', (l: any, c: any) => onBulkDelete(l, c)));
    on(Events.MessageUpdate, safe('메시지 수정', onMessageUpdate));
    on(Events.MessageReactionAdd, safe('반응 추가', (r: any, u: any) => onReaction(r, u, true)));
    on(Events.MessageReactionRemove, safe('반응 제거', (r: any, u: any) => onReaction(r, u, false)));
    on(Events.VoiceStateUpdate, safe('음성', onVoice));
    on(Events.StageInstanceCreate, safe('스테이지', (s: StageInstance) => onStage(s, 'stageStart')));
    on(Events.StageInstanceDelete, safe('스테이지', (s: StageInstance) => onStage(s, 'stageEnd')));
    on(Events.StageInstanceUpdate, safe('스테이지', (o: StageInstance | null, n: StageInstance) => onStage(n, 'stageUpdate', o)));
    on(Events.GuildUpdate, safe('서버 설정', onGuildUpdate));
    on(Events.InviteCreate, safe('초대', (i: any) => onInvite(i, true)));
    on(Events.InviteDelete, safe('초대', (i: any) => onInvite(i, false)));
    on(Events.ChannelCreate, safe('채널', (c: any) => onChannel(c, 'channelCreate')));
    on(Events.ChannelDelete, safe('채널', (c: any) => onChannel(c, 'channelDelete')));
    on(Events.ChannelUpdate, safe('채널', onChannelUpdate));
    on(Events.ThreadCreate, safe('스레드', (t: any, isNew: boolean) => isNew ? onThread(t, 'threadCreate') : Promise.resolve()));
    on(Events.ThreadDelete, safe('스레드', (t: any) => onThread(t, 'threadDelete')));
    on(Events.ThreadUpdate, safe('스레드', (o: any, n: any) => onThread(n, 'threadUpdate', o)));
    on(Events.GuildRoleCreate, safe('역할', (r: any) => onRole(r, 'roleCreate')));
    on(Events.GuildRoleDelete, safe('역할', (r: any) => onRole(r, 'roleDelete')));
    on(Events.GuildRoleUpdate, safe('역할', onRoleUpdate));
    on(Events.GuildEmojiCreate, safe('이모지', (x: any) => onEmoji(x, 'emojiCreate')));
    on(Events.GuildEmojiDelete, safe('이모지', (x: any) => onEmoji(x, 'emojiDelete')));
    on(Events.GuildEmojiUpdate, safe('이모지', (o: any, n: any) => onEmoji(n, 'emojiUpdate', o)));
    on(Events.GuildStickerCreate, safe('스티커', (x: any) => onEmoji(x, 'stickerCreate')));
    on(Events.GuildStickerDelete, safe('스티커', (x: any) => onEmoji(x, 'stickerDelete')));
    on(Events.GuildStickerUpdate, safe('스티커', (o: any, n: any) => onEmoji(n, 'stickerUpdate', o)));
    on(Events.GuildScheduledEventCreate, safe('이벤트', (e: any) => onScheduled(e, 'scheduledCreate')));
    on(Events.GuildScheduledEventDelete, safe('이벤트', (e: any) => onScheduled(e, 'scheduledDelete')));
    on(Events.GuildScheduledEventUpdate, safe('이벤트', (o: any, n: any) => onScheduled(n, 'scheduledUpdate', o)));
    on(Events.GuildScheduledEventUserAdd, safe('이벤트', (e: any, u: User) => onScheduled(e, 'scheduledUserAdd', undefined, u)));
    on(Events.GuildScheduledEventUserRemove, safe('이벤트', (e: any, u: User) => onScheduled(e, 'scheduledUserRemove', undefined, u)));
}

/** 테스트용 */
export const __test = { onMemberAdd, onMemberRemove, onMessageDelete, onVoice, onMessageUpdate, onLevel: logLevelChange };
