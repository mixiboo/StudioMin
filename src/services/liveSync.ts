import { AuditLogEvent, ChannelType, EmbedBuilder, Events, PermissionFlagsBits, escapeMarkdown, type Client, type Guild } from 'discord.js';
import { BOT_NAMES, botIds, guildFor, readsFrom } from '../bots';
import { isFeatureBlocked } from './maintenance';
import { managerGuild, textChannelOf } from './opsShared';
import { logTarget } from './serverLog';
import { roomOf } from './tempVoice';
import { guildStore } from '../utils/jsonStore';
import { dashboardRows } from '../utils/dashboardLink';

// 실시간 변경 알림: 디스코드에서 채널·역할·서버 정보·이모지가 바뀌면 바로 알아채서
//  1) 열려 있는 대시보드가 새로고침 없이 새 정보로 바뀌게 하고(src/web/live.ts가 받아 가요)
//  2) 정해 둔 채널이 있으면 "서버 변경사항을 바로 불러왔어요"를 짧게 한 번 올려요.
// 서버 로그와 다른 점: 서버 로그는 일어난 일 하나마다 자세한 카드를 남기고(누가, 전과 후),
// 여기서는 몇 초 동안 바뀐 것을 모아 "봇과 대시보드에 반영됐다"는 것만 알려요.

export type LiveKind = 'channel' | 'role' | 'server' | 'emoji';
export type LiveOp = 'create' | 'delete' | 'update' | 'order';
export interface LiveChange {
    kind: LiveKind; op: LiveOp; id: string; name: string;
    /** 이름이 바뀌었으면 전 이름 */
    was?: string;
    /** 채널·음성채널·카테고리처럼 무엇인지 */
    noun: string;
    /** 바뀐 설정 이름들 (이름은 was로 따로 봐요) */
    fields: string[];
    /** 바꾼 사람 (봇에 감사 로그 보기 권한이 있을 때만 알 수 있어요) */
    by?: string;
    /** 우리 봇이 직접 바꾼 것 (꾸미기, 음성방 자동 생성 등) */
    byBot?: boolean;
    /** 음성방 자동 생성으로 생기고 사라지는 방. 하루에도 여러 번이라 조용히 넘겨요. */
    room?: boolean;
    at: number;
}
/** 한 번에 모아서 알리는 묶음. changes가 비어 있으면 멤버 수처럼 조용히 바꿀 것만 있어요. */
export interface LiveBatch { guildId: string; rev: number; changes: LiveChange[]; memberId?: string; /** 권한 관리 설정이 바뀌었어요. 맡은 기능이 달라졌을 수 있어요. */ access?: boolean }

export const LIVE_KINDS: Record<LiveKind, string> = { channel: '채널', role: '역할', server: '서버 정보', emoji: '이모지·스티커' };
export const LIVE_COLOR = 0xa7d3f5;
const KIND_ICON: Record<LiveKind, string> = { channel: '#️⃣', role: '🔰', server: '🛡️', emoji: '😊' };

// ── 설정과 최근 기록 (data/live-sync.json) ──
export interface LiveNotice { enabled: boolean; channelId: string | null; kinds: LiveKind[]; skipBot: boolean }
interface Saved { notice: LiveNotice; recent: LiveChange[] }
const RECENT_MAX = 30;
const store = guildStore<Saved>('LIVE_SYNC_FILE', 'data/live-sync.json', () => ({ notice: { enabled: false, channelId: null, kinds: Object.keys(LIVE_KINDS) as LiveKind[], skipBot: true }, recent: [] }));

export const liveNotice = (guildId: string): LiveNotice => structuredClone(store.get(guildId).notice);
export const recentChanges = (guildId: string): LiveChange[] => structuredClone(store.get(guildId).recent);

/** 알림을 올릴 수 있는 채널인지 봐요. 안 되면 이유를 알려 줘요. */
function checkChannel(guild: Guild, channelId: string | null | undefined) {
    const g = managerGuild(guild), ch = textChannelOf(g, channelId);
    if (!ch) throw new Error('알림을 올릴 채팅 채널을 골라주세요.');
    const me = g.members.me;
    if (!me || !ch.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) throw new Error(`봇에 #${ch.name} 채널의 보기, 메시지 보내기, 링크 첨부 권한이 필요해요.`);
    return ch;
}

export function setLiveNotice(guild: Guild, patch: Partial<LiveNotice>): LiveNotice {
    const next = { ...liveNotice(guild.id), ...patch };
    next.kinds = (Object.keys(LIVE_KINDS) as LiveKind[]).filter(k => next.kinds.includes(k));
    if (next.enabled) {
        checkChannel(guild, next.channelId);
        if (!next.kinds.length) throw new Error('알릴 변경을 하나 이상 골라주세요.');
    }
    store.update(guild.id, s => { s.notice = next; });
    return next;
}

/** 서버 로그가 같은 채널에 같은 변경을 이미 남기고 있는 종류. 두 번 올라오는 걸 미리 알려 주려고 봐요. */
export function overlapKinds(guild: Guild): LiveKind[] {
    const { channelId, kinds } = liveNotice(guild.id);
    const keys: Record<LiveKind, string> = { channel: 'channelUpdate', role: 'roleUpdate', server: 'guildUpdate', emoji: 'emojiCreate' };
    return channelId ? kinds.filter(k => (logTarget(guild, keys[k]) as { id?: string } | null)?.id === channelId) : [];
}

// ── 문구 ──
/** 변경 하나를 한 줄로. md면 디스코드 멘션과 서식을 써요. */
export function changeText(c: LiveChange, md = false): string {
    const hash = c.kind === 'channel' && c.noun === '채널' ? '#' : c.kind === 'role' ? '@' : '';
    const plain = (n: string) => (c.kind === 'role' && n.startsWith('@') ? '' : hash) + n;
    const show = (n: string) => md ? `**${escapeMarkdown(plain(n))}**` : plain(n);
    const now = md && c.op !== 'delete' && c.kind === 'channel' ? `<#${c.id}>` : show(c.name);
    if (c.op === 'order') return `${c.noun} 순서 변경`;
    if (c.op === 'create') return `${c.noun} 추가 · ${now}`;
    if (c.op === 'delete') return `${c.noun} 삭제 · ${now}`;
    const more = c.fields.length ? ` (${c.fields.join(', ')})` : '';
    if (c.was !== undefined) return `${c.noun} 이름 변경 · ${show(c.was)} → ${now}${more}`;
    return c.kind === 'server' ? `서버 설정 변경${more}` : `${c.noun} 설정 변경 · ${now}${more}`;
}

// ── 무엇이 바뀌었는지 비교 ──
const NOUN: Partial<Record<ChannelType, string>> = { [ChannelType.GuildCategory]: '카테고리', [ChannelType.GuildVoice]: '음성채널', [ChannelType.GuildStageVoice]: '스테이지', [ChannelType.GuildForum]: '포럼', [ChannelType.GuildMedia]: '미디어 채널' };
const channelNoun = (c: any) => NOUN[c.type as ChannelType] ?? '채널';
const overwrites = (c: any) => [...(c.permissionOverwrites?.cache?.values?.() ?? [])].map((x: any) => `${x.id}:${x.allow?.bitfield}:${x.deny?.bitfield}`).sort().join('|');
type Rule = [label: string, read: (x: any) => unknown];
const CHANNEL_RULES: Rule[] = [
    ['종류', c => c.type], ['주제', c => c.topic || ''], ['카테고리', c => c.parentId ?? null], ['권한', overwrites], ['연령 제한', c => !!c.nsfw],
    ['슬로우 모드', c => c.rateLimitPerUser || 0], ['인원 제한', c => c.userLimit || 0], ['음질', c => c.bitrate || 0], ['지역', c => c.rtcRegion ?? null],
    ['태그', c => JSON.stringify(c.availableTags ?? [])],
];
const ROLE_RULES: Rule[] = [
    ['권한', r => String(r.permissions?.bitfield ?? '')], ['색', r => `${r.color}|${JSON.stringify(r.colors ?? null)}`], ['따로 표시', r => !!r.hoist],
    ['멘션 허용', r => !!r.mentionable], ['아이콘', r => `${r.icon}|${r.unicodeEmoji}`],
];
const GUILD_RULES: Rule[] = [
    ['아이콘', g => g.icon ?? null], ['배너', g => g.banner ?? null], ['초대 배경', g => g.splash ?? null], ['설명', g => g.description ?? null],
    ['보안 수준', g => g.verificationLevel], ['유해 미디어 필터', g => g.explicitContentFilter], ['기본 알림', g => g.defaultMessageNotifications],
    ['잠수 채널', g => `${g.afkChannelId ?? null}|${g.afkTimeout ?? null}`], ['시스템 메시지 채널', g => g.systemChannelId ?? null], ['규칙 채널', g => g.rulesChannelId ?? null],
    ['고유 초대 주소', g => g.vanityURLCode ?? null], ['부스트 단계', g => g.premiumTier], ['서버 주인', g => g.ownerId],
];
const diff = (rules: Rule[], o: any, n: any) => rules.filter(([, read]) => read(o) !== read(n)).map(([label]) => label);

/** 바뀐 것이 없으면(우리가 보지 않는 값만 바뀌었으면) null */
function compare(kind: LiveKind, noun: string, rules: Rule[], o: any, n: any): Omit<LiveChange, 'at'> | null {
    const fields = diff(rules, o, n), was = o.name !== n.name ? String(o.name) : undefined;
    if (fields.length || was !== undefined) return { kind, op: 'update', id: n.id, name: n.name, was, noun, fields };
    // 채널이나 역할 하나를 옮기면 밑에 있던 것들도 함께 바뀌었다고 와서, '순서' 하나로 묶어요.
    if ((o.rawPosition ?? null) !== (n.rawPosition ?? null)) return { kind, op: 'order', id: kind, name: '', noun: LIVE_KINDS[kind], fields: [] };
    return null;
}

// ── 모으기 ──
const wait = (key: string, ms: number) => { const v = Number(process.env[key]); return Number.isFinite(v) && v > 0 ? v : ms; };
/** 마지막 변경 뒤 이만큼 조용하면 대시보드에 알려요. 계속 바뀌어도 max마다 한 번은 알려요. */
const PUSH = { quiet: wait('LIVE_PUSH_MS', 1200), max: 4 };
const POST = { quiet: wait('LIVE_POST_MS', 6000), max: 5 };
const PEOPLE_MS = wait('LIVE_PEOPLE_MS', 5000);

interface Queue { changes: Map<string, LiveChange>; timer?: NodeJS.Timeout; since: number }
const pushes = new Map<string, Queue>(), posts = new Map<string, Queue>();
const people = new Map<string, NodeJS.Timeout>();
const revs = new Map<string, number>();
/** 봇이 다시 켜지면 바뀌는 값. 대시보드가 끊긴 사이에 봇이 다시 켜졌는지 알아봐요. */
export const LIVE_BOOT = Date.now().toString(36);
export const liveRev = (guildId: string) => revs.get(guildId) ?? 0;

const listeners = new Set<(b: LiveBatch) => void>();
export function onLive(fn: (b: LiveBatch) => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
function emit(b: LiveBatch) { for (const fn of [...listeners]) { try { fn(b); } catch (e) { console.error('실시간 변경 전달 실패:', (e as Error)?.message); } } }

/** 같은 것이 여러 번 바뀌면 하나로 합쳐요. 만들었다가 바로 지운 것은 없던 일로 해요. */
export function mergeChange(map: Map<string, LiveChange>, c: LiveChange) {
    const key = `${c.kind}:${c.op === 'order' ? 'order' : c.id}`, old = map.get(key);
    if (!old) { map.set(key, c); return; }
    if (old.op === 'create' && c.op === 'delete') { map.delete(key); return; }
    if (old.op === 'create' && c.op === 'update') { Object.assign(old, { name: c.name, noun: c.noun, at: c.at }); return; }
    if (old.op === 'update' && c.op === 'update') {
        const was = old.was ?? c.was;
        Object.assign(old, { name: c.name, noun: c.noun, at: c.at, was: was === c.name ? undefined : was, fields: [...new Set([...old.fields, ...c.fields])] });
        if (old.was === undefined && !old.fields.length) map.delete(key); // 이름을 바꿨다가 되돌린 경우
        return;
    }
    map.set(key, old.op === 'update' && c.op === 'delete' ? { ...c, name: old.was ?? c.name } : c);
}

function enqueue(all: Map<string, Queue>, t: typeof PUSH, guildId: string, list: LiveChange[], flush: (guildId: string, changes: LiveChange[]) => void) {
    let q = all.get(guildId);
    if (!q) all.set(guildId, q = { changes: new Map(), since: Date.now() });
    for (const c of list) mergeChange(q.changes, c);
    clearTimeout(q.timer);
    const left = q.since + t.quiet * t.max - Date.now();
    q.timer = setTimeout(() => { const cur = all.get(guildId); all.delete(guildId); if (cur) flush(guildId, [...cur.changes.values()]); }, Math.max(0, Math.min(t.quiet, left)));
    q.timer.unref?.();
}

// ── 누가 바꿨는지 ── 감사 로그 알림이 변경 알림보다 조금 늦게 올 때도 있어서 잠깐 기억해 둬요.
const actors = new Map<string, { by: string; at: number }>();
const ACTOR_KEEP = 60_000;
function auditKind(action: number): LiveKind | null {
    if (action === AuditLogEvent.GuildUpdate) return 'server';
    if (action >= AuditLogEvent.ChannelCreate && action <= AuditLogEvent.ChannelOverwriteDelete) return 'channel';
    if (action >= AuditLogEvent.RoleCreate && action <= AuditLogEvent.RoleDelete) return 'role';
    if ((action >= AuditLogEvent.EmojiCreate && action <= AuditLogEvent.EmojiDelete) || (action >= AuditLogEvent.StickerCreate && action <= AuditLogEvent.StickerDelete)) return 'emoji';
    return null;
}
export function noteAudit(entry: { action: number; targetId?: string | null; executorId?: string | null }) {
    const kind = auditKind(entry.action);
    if (!kind || !entry.targetId || !entry.executorId) return;
    const now = Date.now();
    actors.set(`${kind}:${entry.targetId}`, { by: entry.executorId, at: now });
    if (actors.size > 300) for (const [k, v] of actors) if (now - v.at > ACTOR_KEEP) actors.delete(k);
}
function fillActors(list: LiveChange[]) {
    const bots = botIds(), now = Date.now();
    for (const c of list) {
        const a = actors.get(`${c.kind}:${c.id}`);
        if (a && now - a.at < ACTOR_KEEP) c.by = a.by;
        if (c.kind === 'channel' && roomOf(c.id)) c.room = true;
        if ((c.by && bots.has(c.by)) || c.room) c.byBot = true;
    }
    return list;
}

function change(guild: Guild, c: Omit<LiveChange, 'at'> | null) {
    if (!c) return;
    const full: LiveChange = { ...c, name: String(c.name ?? ''), at: Date.now() };
    // 음성방은 지워질 때 기록이 먼저 사라지기도 해서, 일이 일어난 순간에도 봐 둬요.
    if (c.kind === 'channel' && roomOf(c.id)) full.room = true;
    enqueue(pushes, PUSH, guild.id, [full], flushPush);
}

function flushPush(guildId: string, raw: LiveChange[]) {
    // 만들거나 지우면 다른 것들의 자리도 밀려요. 그건 '순서 변경'으로 따로 알리지 않아요.
    const changes = fillActors(raw.filter(c => c.op !== 'order' || !raw.some(x => x.kind === c.kind && (x.op === 'create' || x.op === 'delete'))));
    revs.set(guildId, liveRev(guildId) + 1);
    // 음성방 자동 생성처럼 봇이 늘 하는 일로 최근 기록이 꽉 차지 않게, 봇이 바꾼 것은 빼요.
    const keep = changes.filter(c => !c.byBot);
    if (keep.length) {
        try { store.update(guildId, s => { s.recent = [...keep].reverse().concat(s.recent).slice(0, RECENT_MAX); }); }
        catch (e) { console.error('최근 변경 기록 저장 실패:', (e as Error)?.message); }
    }
    emit({ guildId, rev: liveRev(guildId), changes });
    if (changes.length && store.get(guildId).notice.enabled) enqueue(posts, POST, guildId, structuredClone(changes), (id, list) => { void postNotice(id, list).catch(e => console.error('실시간 변경 알림 올리기 실패:', (e as Error)?.message)); });
}

/** 멤버가 들어오거나 나가면 알림 없이 대시보드 숫자만 바꿔요. */
function peopleChanged(guildId: string) {
    if (people.has(guildId)) return;
    const t = setTimeout(() => { people.delete(guildId); revs.set(guildId, liveRev(guildId) + 1); emit({ guildId, rev: liveRev(guildId), changes: [] }); }, PEOPLE_MS);
    t.unref?.(); people.set(guildId, t);
}

/** 권한 관리에서 누가 무엇을 맡는지 바뀌면 열려 있는 대시보드에 바로 알려요. */
export function accessChanged(guildId: string) { revs.set(guildId, liveRev(guildId) + 1); emit({ guildId, rev: liveRev(guildId), changes: [], access: true }); }

// ── 디스코드 알림 ──
let anyClient: Client | undefined;
const MAX_LINES = 10;
export function noticeEmbed(changes: LiveChange[], at = Date.now()) {
    const lines = changes.slice(0, MAX_LINES).map(c => `${KIND_ICON[c.kind]} ${changeText(c, true)}${c.by ? ` · <@${c.by}>` : ''}`);
    if (changes.length > MAX_LINES) lines.push(`그 밖에 ${changes.length - MAX_LINES}건이 더 있어요.`);
    return new EmbedBuilder().setColor(LIVE_COLOR).setTitle('🔄 서버 변경사항을 바로 불러왔어요')
        .setDescription(lines.join('\n').slice(0, 4000)).setFooter({ text: `${BOT_NAMES.member}·${BOT_NAMES.manager}과 대시보드에 반영됐어요` }).setTimestamp(at);
}
export async function postNotice(guildId: string, raw: LiveChange[]) {
    const s = liveNotice(guildId);
    if (!s.enabled || isFeatureBlocked('manager', 'logs')) return false;
    const list = fillActors(raw).filter(c => s.kinds.includes(c.kind) && !(s.skipBot && c.byBot));
    const guild = guildFor('member', guildId, anyClient);
    if (!list.length || !guild) return false;
    const ch = textChannelOf(managerGuild(guild), s.channelId);
    if (!ch) return false; // 알림 채널이 지워졌어요. 대시보드가 '삭제된 채널'로 보여 줘요.
    await ch.send({ embeds: [noticeEmbed(list)], components: dashboardRows([['livesync', '대시보드에서 보기', '🌐']], guildId), allowedMentions: { parse: [] } });
    return true;
}
/** 시험 알림: 정한 채널에 예시를 하나 올려요. */
export async function testNotice(guild: Guild) {
    const ch = checkChannel(guild, liveNotice(guild.id).channelId);
    const e = noticeEmbed([{ kind: 'channel', op: 'update', id: ch.id, name: ch.name, noun: '채널', fields: ['주제'], at: Date.now() }]).setFooter({ text: '시험으로 올린 알림이에요. 실제로 바뀐 것은 없어요.' });
    await ch.send({ embeds: [e], components: dashboardRows([['livesync', '대시보드에서 보기', '🌐']], guild.id), allowedMentions: { parse: [] } });
}

// ── 이벤트 연결 ──
export function registerLiveSync(client: Client) {
    anyClient ??= client;
    // 대시보드가 읽는 봇의 이벤트만 써요. 다른 봇 이벤트로 알리면 아직 바뀌기 전 정보를 읽을 수 있어요.
    const on = (ev: string, guildOf: (...a: any[]) => Guild | null | undefined, fn: (g: Guild, ...a: any[]) => void) => client.on(ev, (...a: any[]) => {
        try { const g = guildOf(...a); if (g && readsFrom(client, g.id)) fn(g, ...a); } catch (e) { console.error(`실시간 변경 처리 실패(${ev}):`, (e as Error)?.message); }
    });
    const real = (c: any) => c?.guild && !c.isThread?.() ? c.guild as Guild : null;
    on(Events.ChannelCreate, real, (g, c) => change(g, { kind: 'channel', op: 'create', id: c.id, name: c.name, noun: channelNoun(c), fields: [] }));
    on(Events.ChannelDelete, real, (g, c) => change(g, { kind: 'channel', op: 'delete', id: c.id, name: c.name, noun: channelNoun(c), fields: [] }));
    on(Events.ChannelUpdate, (_o, n) => real(n), (g, o, n) => change(g, compare('channel', channelNoun(n), CHANNEL_RULES, o, n)));
    on(Events.GuildRoleCreate, r => r.guild, (g, r) => change(g, { kind: 'role', op: 'create', id: r.id, name: r.name, noun: '역할', fields: [] }));
    on(Events.GuildRoleDelete, r => r.guild, (g, r) => change(g, { kind: 'role', op: 'delete', id: r.id, name: r.name, noun: '역할', fields: [] }));
    on(Events.GuildRoleUpdate, (_o, n) => n.guild, (g, o, n) => change(g, compare('role', '역할', ROLE_RULES, o, n)));
    on(Events.GuildUpdate, (_o, n) => n, (g, o, n) => change(g, compare('server', '서버', GUILD_RULES, o, n)));
    for (const [noun, made, gone, edited] of [['이모지', Events.GuildEmojiCreate, Events.GuildEmojiDelete, Events.GuildEmojiUpdate], ['스티커', Events.GuildStickerCreate, Events.GuildStickerDelete, Events.GuildStickerUpdate]] as const) {
        on(made, x => x.guild, (g, x) => change(g, { kind: 'emoji', op: 'create', id: x.id, name: x.name, noun, fields: [] }));
        on(gone, x => x.guild, (g, x) => change(g, { kind: 'emoji', op: 'delete', id: x.id, name: x.name, noun, fields: [] }));
        on(edited, (_o, n) => n.guild, (g, o, n) => change(g, compare('emoji', noun, [], o, n)));
    }
    on(Events.GuildMemberAdd, m => m.guild, g => peopleChanged(g.id));
    on(Events.GuildMemberRemove, m => m.guild, g => peopleChanged(g.id));
    // 역할이 바뀌면 그 사람의 대시보드 등급이 달라질 수 있어요. 그 사람 화면에만 알려요.
    on(Events.GuildMemberUpdate, (_o, n) => n.guild, (g, _o, n) => emit({ guildId: g.id, rev: liveRev(g.id), changes: [], memberId: n.id }));
    // 감사 로그 보기 권한은 두 봇 중 하나만 있을 수도 있어서 둘 다 들어요.
    client.on(Events.GuildAuditLogEntryCreate, entry => { try { noteAudit(entry as any); } catch { /* 누가 바꿨는지만 못 보여 줘요 */ } });
}

/** 대시보드 화면 데이터 */
export function liveSyncState(guild: Guild) {
    const recent = recentChanges(guild.id).map(c => ({ kind: c.kind, op: c.op, text: changeText(c), by: c.by ?? null, at: c.at }));
    const me = managerGuild(guild).members.me;
    return {
        state: { notice: liveNotice(guild.id), kinds: LIVE_KINDS, recent, overlap: overlapKinds(managerGuild(guild)).map(k => LIVE_KINDS[k]), audit: !!me?.permissions.has(PermissionFlagsBits.ViewAuditLog) },
        userIds: [...new Set(recent.map(r => r.by).filter((x): x is string => !!x))],
    };
}
