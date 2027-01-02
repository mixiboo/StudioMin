import { usageReport } from '../services/featureUsage';
import { myPet } from '../services/playPets';
import { ChannelType, PermissionFlagsBits, type Client, type Guild, type GuildMember } from 'discord.js';
import { DeleteScope, rulesFor, scopeLabels, setRule } from '../services/autoDelete';
import { panelConfig, setPanel } from '../services/ttsSettings';
import { sessions as voiceSessions, TEST_VOICE_TEXT } from '../services/tts';
import { schedulePanel } from '../services/ttsPanel';
import { addWord, filterSettings, removeWord, setFilterEnabled } from '../services/profanity';
import { dictionary, excludedUsers, removePronunciation, setExcluded, setPronunciation } from '../services/ttsDictionary';
import { addWarning, autoModSettings, clearWarnings, setAutoMod, timeoutBlocker, warnedUsers, warningsOf } from '../services/moderation';
import { logLevelChange } from '../services/serverLog';
import { leaderboard, levelInfo, levelSettings, rankOf, setLevelSettings, setUserStats, setXp, userStats, userXp } from '../services/levels';
import { activePolls, createPoll, deletePoll, endedPolls, endPoll, getPoll, KEEP_ENDED_MS, pollButtons, pollEmbed, tally, type Poll } from '../services/polls';
import { addAnnouncement, listAnnouncements, removeAnnouncement, type Repeat } from '../services/announcements';
import { hasPerm, type WebConfig } from './auth';
import { addEnding, basicVoice, cleanEnding, CLEAR_DELAYS, DEFAULT_VOICE, ENDING_MAX, isBasicVoice, isPaidEffect, LIMITS, NUMBER_KEYS, personal, presets, resetPersonal, setPersonal, SHUFFLES, soundOf, type Personal } from '../services/ttsSettings';
import { synthesize } from '../services/speech';
import { speechWav } from '../services/audio';
import { EFFECTS } from '../services/voiceEffects';
import { ttsOptions, setTtsOptions, OPTION_KEYS, type TtsOptions } from '../services/ttsOptions';
import { extraActions, extraDeveloperActions, extraState } from './apiExtra';
import { decorActions, decorState } from './apiDecor';
import { manageTplActions, manageTplState } from './apiManageTpl';
import { opsActions, opsAdminActions, opsState } from './apiOps';
import { opsPlusActions, opsPlusState } from './apiOpsPlus';
import { liveSyncActions, newsDevActions } from './live';
import { liveSyncState } from '../services/liveSync';
import { tempVoiceActions, tempVoiceDevActions, tempVoiceState, tempVoiceUserActions } from './apiTempVoice';
import { funActions, funUserActions } from './apiFun';
import { petActions, petDevActions, petUserActions } from './apiPet';
import { playActions, playAdminActions, playUserActions } from './apiPlay';
import { speakActions, speakDevActions } from './apiSpeak';
import { inquiryActions, inquiryDevActions } from './apiInquiry';
import { healthActions, healthDevActions } from './apiHealth';
import { safeActions, safeDevActions } from './apiSafe';
import { designActions, designDevActions } from './apiDesign';
import { isGranted, levelOf, manageMap, type Level } from '../services/dashboardAccess';
import { commandCatalog } from '../services/commandCatalog';
import { pageCategories } from '../services/permCategories';
import { accessState, changeAccess } from '../services/permAdmin';
import { joinState } from '../services/joinRoles';
import { accessActions, accessAdminActions } from './apiAccess';
import { setViewAsUser } from './devView';
import { perkOpen, setAlways, setVoting, voteAdmin } from '../services/voteUnlock';
import { azureSynthesize, engineStatus, setEngineMode } from '../services/azureSpeech';
import { features } from '../features';
import { typeName } from '../features/support/tickettype';
import { ticketEnding } from '../features/support/transcript';
import { withNotice, type SanctionKind } from '../services/sanctionNotice';
import { recentMod } from '../services/modActivity';

export class WebError extends Error { constructor(message: string, readonly status = 400) { super(message); } }

const ID = /^\d{5,25}$/;
const id = (v: unknown, what = 'ID') => { const s = String(v ?? '').trim(); if (!ID.test(s)) throw new WebError(`${what}를 확인해주세요.`); return s; };
const str = (v: unknown, max: number, what: string, min = 1) => { if (typeof v !== 'string' || v.trim().length < min || v.length > max) throw new WebError(`${what}은(는) ${min}~${max}자로 입력해주세요.`); return v.trim(); };
const bool = (v: unknown, what: string) => { if (typeof v !== 'boolean') throw new WebError(`${what} 값을 확인해주세요.`); return v; };
const int = (v: unknown, lo: number, hi: number, what: string) => { const n = typeof v === 'string' ? Number(v) : v; if (typeof n !== 'number' || !Number.isInteger(n) || n < lo || n > hi) throw new WebError(`${what}은(는) ${lo}~${hi} 사이의 정수로 입력해주세요.`); return n; };

function textChannel(guild: Guild, channelId: unknown) {
    const c = guild.channels.cache.get(String(channelId ?? ''));
    if (!c || (c.type !== ChannelType.GuildText && c.type !== ChannelType.GuildAnnouncement)) throw new WebError('채팅 채널을 선택해주세요.');
    return c;
}
function role(guild: Guild, roleId: unknown) {
    const r = guild.roles.cache.get(String(roleId ?? ''));
    if (!r) throw new WebError('역할을 선택해주세요.');
    return r;
}
async function names(guild: Guild, ids: string[]) {
    const want = [...new Set(ids)].filter(i => ID.test(i) && !guild.members.cache.has(i)).slice(0, 100);
    if (want.length) await guild.members.fetch({ user: want }).catch(() => null);
    const out: Record<string, { name: string; avatar?: string }> = {};
    for (const i of new Set(ids)) {
        const m = guild.members.cache.get(i), u = m?.user || guild.client.users.cache.get(i);
        out[i] = { name: m?.displayName || u?.username || `알 수 없는 사용자`, avatar: (m || u)?.displayAvatarURL({ size: 64 }) };
    }
    return out;
}

export function guildSummary(g: Guild) { return { id: g.id, name: g.name, icon: g.iconURL({ size: 64 }), memberCount: g.memberCount }; }

/** 서버 하나의 모든 설정과 현황 */
export async function guildState(guild: Guild) {
    const lb = leaderboard(guild.id, 50), warned = warnedUsers(guild.id), excluded = excludedUsers(guild.id);
    const tm = (globalThis as any).__studioTicketSystem;
    const tickets = (tm?.getActiveTickets?.(guild.id) || []) as { channelId: string; userId: string; category?: string }[];
    const extra = await extraState(guild);
    const people = await names(guild, [...lb.map(x => x.id), ...warned.map(x => x.userId), ...excluded, ...tickets.map(t => t.userId), ...extra.userIds]);
    const session = voiceSessions.get(guild.id), cfg = panelConfig(guild.id);
    const me = guild.members.me;
    return {
        ...guildSummary(guild),
        channels: guild.channels.cache.filter(c => c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement).sort((a: any, b: any) => a.rawPosition - b.rawPosition).map(c => ({ id: c.id, name: c.name })),
        roles: guild.roles.cache.filter(r => !r.managed).sort((a, b) => b.position - a.position).map(r => ({ id: r.id, name: r.id === guild.id ? '@everyone' : r.name, color: r.hexColor, position: r.position, assignable: !!me && r.id !== guild.id && r.position < me.roles.highest.position })),
        bot: { canTimeout: !!me?.permissions.has(PermissionFlagsBits.ModerateMembers), canManageRoles: !!me?.permissions.has(PermissionFlagsBits.ManageRoles), highestRole: me?.roles.highest.name },
        people,
        autoDelete: rulesFor(guild.id).map(([channelId, rule]) => ({ channelId, ...rule, scope: rule.scope || 'humans' })),
        tts: { config: cfg, voiceChannelName: guild.channels.cache.get(session?.voiceChannelId || '')?.name, phase: session?.phase, queueLength: session?.queue.length || 0 },
        profanity: filterSettings(guild.id),
        dictionary: Object.entries(dictionary(guild.id)).map(([word, reading]) => ({ word, reading })),
        excluded,
        automod: autoModSettings(guild.id),
        warnings: warned,
        levels: { settings: levelSettings(guild.id), leaderboard: lb },
        polls: activePolls(guild.id).map(([pid, p]) => ({ id: pid, channelId: p.channelId, question: p.question, options: p.options, counts: tally(p).counts, voters: tally(p).voters, multi: p.multi, endsAt: p.endsAt })),
        endedPolls: endedPolls(guild.id).slice(0, 50).map(([pid, p]) => ({ id: pid, channelId: p.channelId, question: p.question, options: p.options, counts: tally(p).counts, voters: tally(p).voters, multi: p.multi, endedAt: p.endedAt, deleteAt: (p.endedAt || 0) + KEEP_ENDED_MS })),
        announcements: listAnnouncements(guild.id),
        tickets: tickets.map(t => ({ channelId: t.channelId, channelName: guild.channels.cache.get(t.channelId)?.name || t.channelId, userId: t.userId, category: typeName(t.category || '문의') })),
        ...extra.state,
    };
}

/** 민쭌봇 개요: 지금 사람이 있는 음성채널 (모든 멤버가 볼 수 있음) */
export function activeVoice(guild: Guild) {
    return guild.channels.cache
        .filter(c => (c.type === ChannelType.GuildVoice || c.type === ChannelType.GuildStageVoice) && (c as any).members?.some((m: GuildMember) => !m.user.bot))
        .sort((a: any, b: any) => a.rawPosition - b.rawPosition)
        .map((c: any) => {
            const people = [...c.members.values()].filter((m: GuildMember) => !m.user.bot);
            return { id: c.id, name: c.name, count: people.length, members: people.slice(0, 8).map((m: GuildMember) => ({ name: m.displayName, avatar: m.displayAvatarURL({ size: 64 }) })) };
        });
}

const lastFetch = new Map<string, number>();
/** 만준봇 개요: 활동이 많은·적은 멤버와 최근 관리 행동 (매니저 이상) */
export async function managerOverview(guild: Guild) {
    // 멤버 목록은 10분에 한 번만 새로 받아요.
    if (Date.now() - (lastFetch.get(guild.id) || 0) > 600_000) { lastFetch.set(guild.id, Date.now()); await guild.members.fetch().catch(() => null); }
    const now = Date.now();
    const rows = [...guild.members.cache.values()].filter(m => !m.user.bot).map(m => {
        const st = userStats(guild.id, m.id);
        return { id: m.id, name: m.displayName, avatar: m.displayAvatarURL({ size: 64 }), messages: st.messages, voiceMinutes: st.voiceMinutes, level: st.level, score: st.messages + st.voiceMinutes, days: m.joinedTimestamp ? Math.floor((now - m.joinedTimestamp) / 86400e3) : null };
    });
    const most = [...rows].sort((a, b) => b.score - a.score).filter(r => r.score > 0).slice(0, 5);
    const least = [...rows].sort((a, b) => a.score - b.score || (b.days ?? 0) - (a.days ?? 0)).slice(0, 5);
    const humans = rows.length;
    return { humans, bots: guild.memberCount - humans, most, least, modActivity: recentMod(guild.id, 10) };
}

/** 내 TTS 설정 (모든 멤버가 볼 수 있음) */
export function myTts(guild: Guild, userId: string) {
    const session = voiceSessions.get(guild.id), settings = personal(guild.id, userId), open = perkOpen('voice', guild.id, userId), now = basicVoice(settings.preset);
    return {
        settings, readsAs: open || now.id === settings.preset || settings.shuffle === 'all' ? null : now.label,
        presets: presets.map(p => ({ id: p.id, label: p.label, azureOnly: !!p.edgeVoice, locked: !open && !isBasicVoice(p) })),
        effects: EFFECTS.map(x => ({ id: x.id, label: !open && isPaidEffect(x.id) ? `${x.label} (추천하면 열려요)` : x.label })), effectOff: !open && isPaidEffect(settings.effect), shuffles: SHUFFLES.map(x => ({ id: x.id, label: !open && x.id === 'funny' ? `${x.label} (추천하면 열려요)` : x.label })), limits: LIMITS, endingMax: ENDING_MAX,
        engine: open ? engineStatus().active : 'edge',
        botVoiceChannel: guild.channels.cache.get(session?.voiceChannelId || '')?.name || null,
    };
}

/** 슬래시 명령어 목록 (권한 탭용) */
export const commandList = commandCatalog;

// 설정 값마다 어느 권한 묶음의 것인지. 맡지 않은 묶음의 설정은 화면에 내려보내지 않아요.
// 새 설정 값을 넣고 여기에 적지 않으면 매니저 등급 이상에게만 보여요.
const STATE_CATS: Record<string, string[]> = {
    autoDelete: ['automod'], automod: ['automod'], warnings: ['members', 'automod'],
    tts: ['tts'], ttsOptions: ['tts'], profanity: ['tts'], dictionary: ['tts'], excluded: ['tts', 'members'],
    announcements: ['announce'], updateNotice: ['announce'], tickets: ['tickets'], ticketSetup: ['tickets'],
    welcome: ['welcome', 'decor'], logs: ['logs'], liveSync: ['logs'], reactionRoles: ['roles'], giveaways: ['events'],
    decor: ['decor', 'setup'], manageTpl: ['decor'], tempVoice: ['tempvoice'],
};
const SUB_CATS: Record<string, Record<string, string[]>> = {
    ops: { verify: ['welcome'], stickies: ['announce'], backups: ['backup'], backupAuto: ['backup'], restore: ['backup'] },
    opsPlus: { report: ['safety'], raid: ['safety'], stats: ['logs'], notes: ['members'], autoroles: ['roles'], forms: ['forms'] },
};
// 관리 화면을 하나라도 볼 수 있으면 필요한 기본 정보(설정 값이 아니에요)
const SHARED_KEYS = ['bot', 'categories'];
/** 맡은 묶음의 설정만 남겨요. base는 그대로 두고 볼 수 있는 것만 더해요. */
function pickState(full: Record<string, any>, base: Record<string, any>, can: Record<string, boolean>, manager: boolean) {
    const ok = (cats?: string[]) => cats ? cats.some(c => can[c]) : manager, out: Record<string, any> = { ...base };
    for (const [k, v] of Object.entries(full)) {
        if (k === 'levels') { out.levels = can.levels ? v : { leaderboard: v.leaderboard }; continue; }
        if (SUB_CATS[k]) { out[k] = Object.fromEntries(Object.entries(v as object).filter(([x]) => x === 'botPerms' || ok(SUB_CATS[k][x]))); continue; }
        if (SHARED_KEYS.includes(k) || k in base || ok(STATE_CATS[k])) out[k] = v;
    }
    return out;
}

/** 등급에 맞는 화면 데이터 */
/** grants가 false면 맡은 묶음은 빼고 등급만 봐요(개발자의 '유저 시점으로 보기'). */
export async function stateFor(guild: Guild, userId: string, level: Level, member: GuildMember | null = null, grants = true) {
    const can = manageMap(guild.id, member, level, grants), partial = level === 'user' && Object.values(can).some(Boolean);
    const perm = { can, pages: pageCategories(), partial };
    // 많이 쓰는 기능: 매니저용 기능은 그 화면을 볼 수 있는 사람에게만 보여요.
    const usage = usageReport(p => level === 'admin' || (p !== 'permissions' && (level === 'manager' || !!pageCategories()[p]?.some(c => can[c]))));
    const mine = { perm, usage, ...guildSummary(guild), level, features: features.state(guild.id, can), myTts: myTts(guild, userId), activeVoice: activeVoice(guild), myPet: myPet(guild.id, userId) };
    // 내 레벨: 개요의 네잎클로버 별자리와 레벨 화면에 써요.
    const xp = userXp(guild.id, userId), myLevel = { ...levelInfo(xp), xp, ...rankOf(guild.id, userId) }, withMe = (s: Record<string, any>) => ({ ...s, levels: { ...s.levels, me: myLevel } });
    if (level === 'user') {
        // 유저는 서버 설정 없이 모두가 보는 기능(게임 티어·모집, 레벨 순위, 투표, 랭킹)만 봐요.
        const g = await guildState(guild);
        const base = {
            ...mine,
            channels: g.channels, roles: g.roles.map(r => ({ id: r.id, name: r.name, color: r.color })), people: g.people,
            levels: { leaderboard: g.levels.leaderboard }, polls: g.polls, endedPolls: g.endedPolls,
            tiers: g.tiers, recruits: g.recruits, gamePresets: g.gamePresets, tierServers: g.tierServers, liveRanking: g.liveRanking,
        };
        if (!partial) return withMe(base);
        // 기능 일부를 맡은 사람: 맡은 묶음의 설정만 더 보여 줘요.
        const more = pickState(await managerState(guild, g), base, can, false);
        return withMe({ ...more, ...mine, roles: g.roles });
    }
    const base = await guildState(guild), full = { ...(await managerState(guild, base)), ...mine, managerOverview: await managerOverview(guild) };
    if (level !== 'admin') return withMe(pickState(full, { ...mine, managerOverview: full.managerOverview }, can, true));
    const access = { ...accessState(guild), join: await joinState(guild) };
    return withMe({ ...full, people: { ...(await names(guild, access.userIds)), ...full.people }, access });
}
/** 관리 화면에 필요한 모든 설정 */
async function managerState(guild: Guild, base: Awaited<ReturnType<typeof guildState>>) {
    const plus = opsPlusState(guild), live = liveSyncState(guild);
    return { ...base, people: { ...(await names(guild, [...plus.userIds, ...live.userIds])), ...base.people }, opsPlus: plus.state, liveSync: live.state, ttsOptions: ttsOptions(guild.id), decor: decorState(guild), manageTpl: manageTplState(guild), tempVoice: tempVoiceState(guild), ops: opsState(guild) };
}

export async function searchMembers(guild: Guild, q: string) {
    const query = q.trim().toLowerCase().slice(0, 50);
    let found: GuildMember[];
    if (ID.test(query)) { const m = await guild.members.fetch(query).catch(() => null); found = m ? [m] : []; }
    else if (query) found = [...(await guild.members.search({ query, limit: 25 }).catch(() => new Map<string, GuildMember>())).values()];
    else found = [...guild.members.cache.values()].slice(0, 25);
    return found.filter(m => !m.user.bot).map(m => memberInfo(m));
}
export function memberInfo(m: GuildMember) {
    const xp = userXp(m.guild.id, m.id);
    return {
        id: m.id, name: m.displayName, username: m.user.username, avatar: m.displayAvatarURL({ size: 64 }),
        joinedAt: m.joinedTimestamp, timeoutUntil: m.communicationDisabledUntilTimestamp && m.communicationDisabledUntilTimestamp > Date.now() ? m.communicationDisabledUntilTimestamp : null,
        warnings: warningsOf(m.guild.id, m.id), level: { xp, ...levelInfo(xp), rank: rankOf(m.guild.id, m.id).rank },
        excluded: excludedUsers(m.guild.id).includes(m.id),
    };
}

type Ctx = { cfg: WebConfig; client: Client; guild: Guild; member: GuildMember | null; userId: string; level: Level; b: any };
/** cats 중 하나를 맡은 사람은 디스코드 권한이 없어도 통과해요. */
const need = (c: Ctx, perm: bigint, label: string, cats: string[] = []) => { if (!hasPerm(c.cfg, c.member, c.userId, perm) && !cats.some(x => isGranted(c.member, x))) throw new WebError(`이 작업에는 디스코드 '${label}' 권한이 필요해요.`, 403); };
async function target(c: Ctx) {
    const m = await c.guild.members.fetch(id(c.b.userId, '사용자')).catch(() => null);
    if (!m) throw new WebError('서버에서 그 사용자를 찾지 못했어요.');
    return m;
}
function above(c: Ctx, m: GuildMember) {
    if (c.member && c.member.id !== c.guild.ownerId && !c.cfg.adminIds.has(c.userId) && m.roles.highest.position >= c.member.roles.highest.position) throw new WebError('나보다 높거나 같은 역할의 멤버는 처리할 수 없어요.', 403);
}
const who = (c: Ctx) => `웹 패널(${c.userId})`;
/** 이의 제기를 켠 서버에서 본인에게 보낼 안내 */
const notice = (c: Ctx, m: GuildMember, kind: SanctionKind) => ({ kind, userId: m.id, reason: String(c.b.reason ?? '').trim().slice(0, 200) || '사유 없음', by: c.userId });

/** 작업별 필요한 등급. 여기 없는 작업은 매니저부터예요. */
/** 개발자 계정(.env DASHBOARD_DEVELOPER_IDS)만 쓸 수 있는 작업 */
export const developerActions = new Set(['dev.members', 'dev.user', 'dev.tts.reset', 'dev.stats.set', 'dev.tts.set', 'dev.stats.reset', 'dev.exclude', 'dev.warn.clear', 'dev.bulk', 'dev.viewas', 'dev.tts.engine', 'dev.tts.engine.set', 'dev.tts.engine.test', 'dev.vote.get', 'dev.vote.set', 'dev.vote.always', ...extraDeveloperActions, ...tempVoiceDevActions, ...speakDevActions, ...inquiryDevActions, ...designDevActions, ...healthDevActions, ...safeDevActions, ...Object.keys(petDevActions), ...Object.keys(newsDevActions)]);

/** 개발자 작업 가운데 테스트 서버(DASHBOARD_DEV_GUILD_IDS)에서만 되는 것: 멤버 기록을 보거나 바꾸는 작업과 내 펫 조절 */
export const devGuildOnlyActions = new Set(['dev.members', 'dev.user', 'dev.stats.set', 'dev.stats.reset', 'dev.tts.set', 'dev.tts.reset', 'dev.exclude', 'dev.warn.clear', 'dev.bulk', ...Object.keys(petDevActions)]);

/** 지금 '듣기'를 준비하는 사람. 한 사람이 한 번에 하나씩만 만들어요. */
const listening = new Set<string>();
export const actionLevel: Record<string, Level> = { 'me.tts.set': 'user', 'me.tts.reset': 'user', 'me.tts.preview': 'user', 'me.tts.listen': 'user', 'me.tier.set': 'user', 'me.tier.remove': 'user', 'recruit.send': 'user', 'access.roles': 'admin', 'access.command': 'admin', ...Object.fromEntries(accessAdminActions.map(a => [a, 'admin' as Level])), ...Object.fromEntries(tempVoiceUserActions.map(a => [a, 'user' as Level])), ...Object.fromEntries(funUserActions.map(a => [a, 'user' as Level])), ...Object.fromEntries(petUserActions.map(a => [a, 'user' as Level])), ...Object.fromEntries(playUserActions.map(a => [a, 'user' as Level])), ...Object.fromEntries(playAdminActions.map(a => [a, 'admin' as Level])), ...Object.fromEntries(opsAdminActions.map(a => [a, 'admin' as Level])), ...features.level };

/** 화면에서 보낸 TTS 개인 설정을 확인해서 저장할 모양으로 바꿔요. 나머지 확인은 setPersonal이 해요. */
function ttsPatch(b: any): Partial<Personal> {
    const patch: Partial<Personal> = {};
    if (b.preset !== undefined) { if (!presets.some(p => p.id === b.preset)) throw new WebError('목소리를 다시 골라주세요.'); patch.preset = b.preset; }
    for (const k of NUMBER_KEYS) if (b[k] !== undefined) {
        const { lo, hi, name } = LIMITS[k], n = typeof b[k] === 'string' && b[k].trim() ? Number(b[k]) : b[k];
        if (typeof n !== 'number' || !Number.isFinite(n) || n < lo || n > hi) throw new WebError(`${name}은(는) ${lo}~${hi} 사이로 정해주세요.`);
        patch[k] = k === 'speed' ? Math.round(n * 100) / 100 : Math.round(n);
    }
    if (b.effect !== undefined) { const e = EFFECTS.find(x => x.id === b.effect); if (!e) throw new WebError('효과를 다시 골라주세요.'); patch.effect = e.id; }
    if (b.shuffle !== undefined) { const e = SHUFFLES.find(x => x.id === b.shuffle); if (!e) throw new WebError('글마다 목소리 바꾸기를 다시 골라주세요.'); patch.shuffle = e.id; }
    if (b.ending !== undefined) { if (typeof b.ending !== 'string') throw new WebError('말끝을 다시 적어주세요.'); patch.ending = b.ending; }
    if (b.enabled !== undefined) patch.enabled = bool(b.enabled, '내 읽기');
    if (b.announce !== undefined) patch.announce = bool(b.announce, '이름 읽기');
    return patch;
}

export const actions: Record<string, (c: Ctx) => Promise<unknown> | unknown> = {
    'me.tts.set': c => {
        return setPersonal(c.guild.id, c.userId, ttsPatch(c.b));
    },
    'me.tts.reset': c => resetPersonal(c.guild.id, c.userId),
    'dev.members': async c => {
        // 서버 멤버 전원(봇 제외)을 활동 기록·등급·경고·TTS 상태와 함께 돌려줍니다.
        const all = await c.guild.members.fetch().catch(() => c.guild.members.cache);
        const excluded = new Set(excludedUsers(c.guild.id));
        return [...all.values()].filter(m => !m.user.bot).slice(0, 5000).map(m => {
            const st = userStats(c.guild.id, m.id), tts = personal(c.guild.id, m.id), top = m.roles?.highest;
            return {
                id: m.id, name: m.displayName, username: m.user.username, avatar: m.displayAvatarURL({ size: 64 }),
                level: st.level, xp: st.xp, messages: st.messages, voiceMinutes: st.voiceMinutes,
                tier: m.id === c.guild.ownerId ? 'owner' : levelOf(m, c.cfg.adminIds.has(m.id)),
                joinedAt: m.joinedTimestamp, createdAt: m.user.createdTimestamp,
                warnings: warningsOf(c.guild.id, m.id).length, excluded: excluded.has(m.id), ttsOn: tts.enabled,
                timeout: !!(m.communicationDisabledUntilTimestamp && m.communicationDisabledUntilTimestamp > Date.now()),
                topRole: top && top.id !== c.guild.id ? { name: top.name, color: top.hexColor } : null,
            };
        }).sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name, 'ko'));
    },
    'dev.user': async c => {
        const userId = id(c.b.userId, '사용자');
        const m = await c.guild.members.fetch(userId).catch(() => null);
        return {
            id: userId, name: m?.displayName || m?.user.username || userId, username: m?.user.username, avatar: m?.displayAvatarURL({ size: 64 }) || null,
            tts: personal(c.guild.id, userId), stats: userStats(c.guild.id, userId), rank: rankOf(c.guild.id, userId).rank,
            inServer: !!m, tier: !m ? null : m.id === c.guild.ownerId ? 'owner' : levelOf(m, c.cfg.adminIds.has(m.id)),
            joinedAt: m?.joinedTimestamp ?? null, createdAt: m?.user?.createdTimestamp ?? null,
            timeoutUntil: m?.communicationDisabledUntilTimestamp && m.communicationDisabledUntilTimestamp > Date.now() ? m.communicationDisabledUntilTimestamp : null,
            roles: m?.roles?.cache ? [...m.roles.cache.values()].filter(r => r.id !== c.guild.id).sort((a, b) => b.position - a.position).map(r => ({ id: r.id, name: r.name, color: r.hexColor })) : [],
            warnings: warningsOf(c.guild.id, userId), excluded: excludedUsers(c.guild.id).includes(userId),
            voice: m?.voice?.channel?.name || null,
        };
    },
    'dev.tts.reset': c => resetPersonal(c.guild.id, id(c.b.userId, '사용자')),
    'dev.tts.set': c => {
        // 내 TTS 설정과 같은 검사를 거쳐 다른 멤버의 TTS 개인 설정을 바꿔요.
        const patch = ttsPatch(c.b);
        if (!Object.keys(patch).length) throw new WebError('바꿀 설정이 없어요.');
        return setPersonal(c.guild.id, id(c.b.userId, '사용자'), patch);
    },
    'dev.stats.set': c => {
        const n = (v: unknown, what: string) => v === undefined || v === '' || v === null ? undefined : int(v, 0, 100_000_000, what);
        const uid = id(c.b.userId, '사용자'), before = userStats(c.guild.id, uid);
        const res = setUserStats(c.guild.id, uid, { level: n(c.b.level, '레벨'), xp: n(c.b.xp, '경험치'), messages: n(c.b.messages, '채팅 횟수'), voiceMinutes: n(c.b.voiceMinutes, '음성 시간(분)') });
        const after = userStats(c.guild.id, uid);
        void logLevelChange(c.guild, c.userId, uid, before, after, '대시보드 개발자 설정').catch(() => {});
        return res;
    },
    'dev.stats.reset': c => setUserStats(c.guild.id, id(c.b.userId, '사용자'), { xp: 0, messages: 0, voiceMinutes: 0 }),
    'dev.exclude': c => setExcluded(c.guild.id, id(c.b.userId, '사용자'), bool(c.b.excluded, '읽기 제외')),
    'dev.warn.clear': c => clearWarnings(c.guild.id, id(c.b.userId, '사용자')),
    'dev.bulk': c => {
        // 여러 멤버에게 한 번에 같은 작업을 해요. 실패한 멤버는 건너뛰고 개수를 알려 줘요.
        const ops: Record<string, (u: string) => unknown> = {
            'tts.reset': u => resetPersonal(c.guild.id, u),
            'stats.reset': u => setUserStats(c.guild.id, u, { xp: 0, messages: 0, voiceMinutes: 0 }),
            'exclude': u => setExcluded(c.guild.id, u, true),
            'include': u => setExcluded(c.guild.id, u, false),
            'warn.clear': u => { if (warningsOf(c.guild.id, u).length) clearWarnings(c.guild.id, u); },
        };
        const op = ops[String(c.b.op)];
        if (!op) throw new WebError('할 작업을 골라주세요.');
        if (!Array.isArray(c.b.userIds) || !c.b.userIds.length) throw new WebError('멤버를 한 명 이상 골라주세요.');
        if (c.b.userIds.length > 500) throw new WebError('한 번에 500명까지 할 수 있어요.');
        const ids = [...new Set(c.b.userIds.map((u: unknown) => id(u, '사용자')))] as string[];
        let done = 0, failed = 0;
        for (const u of ids) { try { op(u); done++; } catch { failed++; } }
        return { done, failed };
    },
    'dev.viewas': c => setViewAsUser(c.userId, bool(c.b.enabled, '유저 시점 보기')),
    'dev.tts.engine': () => engineStatus(),
    'dev.vote.get': () => voteAdmin(),
    'dev.vote.set': async c => { await setVoting(c.b.role, c.b.on, c.userId); return voteAdmin(); },
    'dev.vote.always': c => { setAlways(c.b.role, c.b.id, c.b.on); return voteAdmin(); },
    'dev.tts.engine.set': c => { setEngineMode(String(c.b.mode || '')); return engineStatus(); },
    'dev.tts.engine.test': async c => {
        const p = presets.find(x => x.id === String(c.b.preset || '선히')) || presets[0];
        const started = Date.now();
        try { const audio = await azureSynthesize('안녕하세요. 민쭌봇의 Azure 음성 검사예요.', p.voice, 1, 0); return { ok: true, ms: Date.now() - started, bytes: audio.length, voice: p.voice }; }
        catch (e) { throw new WebError(e instanceof Error ? e.message : String(e)); }
    },
    // 목소리 화면의 '듣기'. 음성 채널에 들어가지 않아도 브라우저에서 바로 들려요. 정해진 한 문장(과 내 말끝)만 읽어요.
    'me.tts.listen': async c => {
        if (!presets.some(x => x.id === c.b.preset)) throw new WebError('목소리를 다시 골라주세요.');
        // 화면에서 바꾼 값을 저장하지 않고 들려줘요. 안 보낸 값은 처음 값이에요.
        const v = { ...DEFAULT_VOICE, ...ttsPatch(c.b), ending: cleanEnding(c.b.ending) };
        if (listening.has(c.userId)) throw new WebError('앞에 누른 목소리를 준비하고 있어요. 잠깐만 기다려 주세요.');
        listening.add(c.userId);
        try {
            // 음성 채널에서 읽는 글이 먼저예요.
            const audio = await synthesize(addEnding(TEST_VOICE_TEXT, v.ending), v.preset, v.speed, v.pitch, perkOpen('voice', c.guild.id, c.userId), { urgent: false, cancelled: false });
            return { wav: (await speechWav(audio, soundOf(v))).toString('base64') };
        } catch (e) {
            console.warn(`[TTS] 대시보드 듣기 실패(${v.preset}): ${e instanceof Error ? e.message : e}`);
            throw new WebError('지금은 이 목소리를 들려줄 수 없어요. 잠시 뒤 다시 눌러 주세요.');
        } finally { listening.delete(c.userId); }
    },
    'me.tts.preview': async c => {
        const s = voiceSessions.get(c.guild.id);
        if (!s) throw new WebError('봇이 음성 채널에 있을 때 들어볼 수 있어요. 디스코드에서 먼저 봇을 불러 주세요.');
        const m = c.member || await c.guild.members.fetch(c.userId).catch(() => null);
        if (m?.voice.channelId !== s.voiceChannelId) throw new WebError('봇과 같은 음성 채널에 들어가 있을 때 들어볼 수 있어요.');
        s.enqueue(TEST_VOICE_TEXT, panelConfig(c.guild.id)?.channelId || s.textChannelId || '', c.userId);
    },
    'tts.options': c => {
        const patch: Partial<TtsOptions> = {};
        for (const k of OPTION_KEYS) if (c.b[k] !== undefined) patch[k] = bool(c.b[k], '설정');
        if (!Object.keys(patch).length) throw new WebError('바꿀 설정이 없어요.');
        return setTtsOptions(c.guild.id, patch);
    },
    'access.roles': c => {
        const ids = Array.isArray(c.b.roleIds) ? c.b.roleIds.map((r: unknown) => role(c.guild, r).id) : null;
        if (!ids) throw new WebError('역할 목록을 확인해주세요.');
        if (ids.includes(c.guild.id)) throw new WebError('@everyone은 매니저 역할로 정할 수 없어요.');
        changeAccess(c.guild, { managerRoleIds: ids }, c.userId, 'web');
    },
    'access.command': c => {
        const name = str(c.b.command, 40, '명령어');
        if (!commandList().some(x => x.name === name)) throw new WebError('그런 명령어가 없어요.');
        if (!['default', 'manager', 'admin'].includes(c.b.tier)) throw new WebError('등급을 골라주세요.');
        changeAccess(c.guild, { commands: { [name]: { tier: c.b.tier } } }, c.userId, 'web');
    },
    'message.send': async c => {
        const ch = textChannel(c.guild, c.b.channelId);
        await ch.send({ content: str(c.b.content, 2000, '메시지'), allowedMentions: { parse: [] } });
    },
    'embed.send': async c => {
        const ch = textChannel(c.guild, c.b.channelId);
        const color = String(c.b.color || '5865F2').replace(/^#/, '');
        if (!/^[0-9a-fA-F]{6}$/.test(color)) throw new WebError('색상은 #5865F2 같은 6자리 값으로 입력해주세요.');
        const url = (v: unknown) => { if (!v) return undefined; if (typeof v !== 'string' || !/^https:\/\/\S+$/i.test(v) || v.length > 1000) throw new WebError('이미지 주소는 https로 시작해야 해요.'); return v; };
        const e: any = { title: str(c.b.title, 256, '제목'), description: str(c.b.content, 4096, '내용'), color: parseInt(color, 16) };
        if (c.b.footer) e.footer = { text: str(c.b.footer, 2048, '푸터') };
        if (url(c.b.thumbnail)) e.thumbnail = { url: c.b.thumbnail };
        if (url(c.b.image)) e.image = { url: c.b.image };
        await ch.send({ embeds: [e], allowedMentions: { parse: [] } });
    },
    'autoDelete.set': async c => {
        const ch = c.guild.channels.cache.get(String(c.b.channelId));
        if (!ch || ch.type !== ChannelType.GuildText) throw new WebError('일반 채팅 채널을 선택해주세요.');
        if (c.b.disable === true) { setRule(c.guild.id, ch.id, undefined); return; }
        const seconds = int(c.b.seconds, 1, 604800, '삭제 시간(초)');
        if (!Object.prototype.hasOwnProperty.call(scopeLabels, c.b.scope)) throw new WebError('삭제 범위를 선택해주세요.');
        const me = await c.guild.members.fetchMe();
        if (!ch.permissionsFor(me).has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageMessages])) throw new WebError('봇에 채널 보기, 기록 보기, 메시지 관리 권한이 필요해요.', 403);
        setRule(c.guild.id, ch.id, seconds, c.b.scope as DeleteScope);
    },
    'tts.set': c => {
        const cfg = panelConfig(c.guild.id);
        if (!cfg) throw new WebError('디스코드에서 /tts 로 TTS 채널을 먼저 설정해주세요.');
        const clearDelay = c.b.clearDelay === undefined ? (cfg.clearDelay || 0) : Number(c.b.clearDelay);
        if (!CLEAR_DELAYS.includes(clearDelay)) throw new WebError('자동삭제 간격을 골라주세요.');
        setPanel(c.guild.id, { ...cfg, automatic: bool(c.b.automatic, '자동 읽기'), showText: bool(c.b.showText, '문장 표시'), clearChat: bool(c.b.clearChat, '채팅 삭제'), clearDelay });
        schedulePanel(c.guild.id);
    },
    'profanity.enabled': c => { setFilterEnabled(c.guild.id, bool(c.b.enabled, '욕설 필터')); },
    'profanity.add': c => { if (c.b.list !== 'blocked' && c.b.list !== 'allowed') throw new WebError('목록을 선택해주세요.'); addWord(c.guild.id, c.b.list, str(c.b.word, 30, '단어')); },
    'profanity.remove': c => { if (c.b.list !== 'blocked' && c.b.list !== 'allowed') throw new WebError('목록을 선택해주세요.'); removeWord(c.guild.id, c.b.list, str(c.b.word, 30, '단어')); },
    'dictionary.set': c => { setPronunciation(c.guild.id, str(c.b.word, 30, '단어'), str(c.b.reading, 50, '읽는 법')); },
    'dictionary.remove': c => { removePronunciation(c.guild.id, str(c.b.word, 30, '단어')); },
    'exclude.set': async c => { const m = await target(c); setExcluded(c.guild.id, m.id, bool(c.b.excluded, '읽기 제외')); },
    'automod.set': c => {
        const roles = Array.isArray(c.b.exemptRoleIds) ? c.b.exemptRoleIds.map((r: unknown) => role(c.guild, r).id) : [];
        setAutoMod(c.guild.id, { enabled: bool(c.b.enabled, '자동 관리'), profanity: bool(c.b.profanity, '욕설 감지'), links: bool(c.b.links, '링크 차단'), spam: bool(c.b.spam, '도배 감지'), warnLimit: int(c.b.warnLimit, 1, 20, '경고 한도'), timeoutMinutes: int(c.b.timeoutMinutes, 1, 40320, '타임아웃 시간(분)'), exemptRoleIds: roles });
    },
    'member.info': async c => memberInfo(await target(c)),
    'warn.add': async c => {
        need(c, PermissionFlagsBits.ModerateMembers, '멤버 타임아웃', ['members']);
        const m = await target(c); above(c, m);
        if (m.user.bot) throw new WebError('봇에게는 경고를 줄 수 없어요.');
        return addWarning(m, str(c.b.reason, 200, '사유'), c.userId, c.member || undefined);
    },
    'warn.clear': async c => {
        need(c, PermissionFlagsBits.ModerateMembers, '멤버 타임아웃', ['members']);
        const userId = id(c.b.userId, '사용자');
        return clearWarnings(c.guild.id, userId, c.b.index === undefined || c.b.index === null ? undefined : int(c.b.index, 1, 50, '경고 번호'));
    },
    'member.timeout': async c => {
        need(c, PermissionFlagsBits.ModerateMembers, '멤버 타임아웃', ['members']);
        const m = await target(c), minutes = int(c.b.minutes, 0, 40320, '타임아웃 시간(분)');
        const blocker = timeoutBlocker(m, await c.guild.members.fetchMe(), c.member || undefined);
        if (blocker) throw new WebError(blocker, 403);
        if (!c.member) above(c, m);
        const set = () => m.timeout(minutes ? minutes * 60_000 : null, `${who(c)} ${c.b.reason ? String(c.b.reason).slice(0, 200) : ''}`.trim());
        if (minutes) await withNotice(c.guild, { ...notice(c, m, 'timeout'), until: Date.now() + minutes * 60_000 }, set); else await set();
    },
    'member.kick': async c => {
        need(c, PermissionFlagsBits.KickMembers, '멤버 추방', ['kickban']);
        const m = await target(c); above(c, m);
        if (!m.kickable) throw new WebError('봇이 이 사용자를 추방할 수 없어요. 봇 역할 순서를 확인해주세요.', 403);
        await withNotice(c.guild, notice(c, m, 'kick'), () => m.kick(`${who(c)} ${c.b.reason ? String(c.b.reason).slice(0, 200) : ''}`.trim()));
    },
    'member.ban': async c => {
        need(c, PermissionFlagsBits.BanMembers, '멤버 차단', ['kickban']);
        const m = await target(c); above(c, m);
        if (!m.bannable) throw new WebError('봇이 이 사용자를 차단할 수 없어요. 봇 역할 순서를 확인해주세요.', 403);
        await withNotice(c.guild, notice(c, m, 'ban'), () => m.ban({ reason: `${who(c)} ${c.b.reason ? String(c.b.reason).slice(0, 200) : ''}`.trim() }));
    },
    'levels.set': c => {
        const announce = c.b.announceChannelId ? textChannel(c.guild, c.b.announceChannelId).id : undefined;
        setLevelSettings(c.guild.id, { enabled: bool(c.b.enabled, '레벨 시스템'), announceChannelId: announce });
    },
    'levels.reward': c => {
        const lv = String(int(c.b.level, 1, 1000, '레벨')), rewards = { ...levelSettings(c.guild.id).rewards };
        if (c.b.roleId) {
            const r = role(c.guild, c.b.roleId);
            if (r.id === c.guild.id) throw new WebError('@everyone은 보상으로 줄 수 없어요.');
            rewards[lv] = r.id;
        } else if (!rewards[lv]) throw new WebError('그 레벨에는 보상이 없어요.');
        else delete rewards[lv];
        setLevelSettings(c.guild.id, { rewards });
    },
    'levels.xp': c => {
        const uid = id(c.b.userId, '사용자'), before = userStats(c.guild.id, uid);
        setXp(c.guild.id, uid, int(c.b.xp, 0, 100_000_000, '경험치'));
        const after = userStats(c.guild.id, uid);
        void logLevelChange(c.guild, c.userId, uid, { level: before.level, xp: before.xp }, { level: after.level, xp: after.xp }, '대시보드 레벨 화면').catch(() => {});
    },
    'poll.create': async c => {
        const ch = textChannel(c.guild, c.b.channelId);
        const options = [...new Set((Array.isArray(c.b.options) ? c.b.options : []).map((o: unknown) => String(o).trim()).filter(Boolean))] as string[];
        if (options.length < 2 || options.length > 10) throw new WebError('선택지는 서로 다른 2~10개를 입력해주세요.');
        if (options.some(o => o.length > 70)) throw new WebError('선택지는 하나당 70자까지 쓸 수 있어요.');
        const minutes = int(c.b.minutes, 1, 43200, '투표 시간(분)');
        const poll: Poll = { guildId: c.guild.id, channelId: ch.id, question: str(c.b.question, 200, '질문'), options, votes: {}, multi: c.b.multi === true, endsAt: Date.now() + minutes * 60_000, hostId: c.userId };
        const msg = await ch.send({ embeds: [pollEmbed(poll)], components: pollButtons(poll), allowedMentions: { parse: [] } });
        try { createPoll(msg.id, poll); } catch (e) { await msg.delete().catch(() => {}); throw e; }
    },
    'poll.end': async c => {
        const pid = id(c.b.id, '투표');
        if (!activePolls(c.guild.id).some(([x]) => x === pid)) throw new WebError('진행 중인 투표를 찾지 못했어요.');
        const ended = await endPoll(pid, c.client);
        if (!ended) throw new WebError('투표를 끝내지 못했어요.');
        return { notice: ended.notice || null };
    },
    'poll.delete': c => {
        const pid = id(c.b.id, '투표'), p = getPoll(pid);
        if (!p || p.guildId !== c.guild.id) throw new WebError('투표를 찾지 못했어요.');
        deletePoll(pid);
    },
    'announcement.add': c => {
        const ch = textChannel(c.guild, c.b.channelId);
        const when = String(c.b.when || '');
        if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when)) throw new WebError('날짜와 시각을 선택해주세요.');
        const at = Date.parse(when + ':00+09:00');
        if (!['once', 'daily', 'weekly'].includes(c.b.repeat)) throw new WebError('반복 방식을 선택해주세요.');
        const color = String(c.b.color || '5865F2').replace(/^#/, '');
        if (!/^[0-9a-fA-F]{6}$/.test(color)) throw new WebError('색상은 6자리 값으로 입력해주세요.');
        const mention = c.b.mentionRoleId ? role(c.guild, c.b.mentionRoleId).id : undefined;
        return addAnnouncement({ guildId: c.guild.id, channelId: ch.id, title: c.b.title ? str(c.b.title, 256, '제목') : '', content: str(c.b.content, 4000, '내용'), color: parseInt(color, 16), mentionRoleId: mention, nextAt: at, repeat: c.b.repeat as Repeat, creatorId: c.userId });
    },
    'announcement.remove': c => { removeAnnouncement(c.guild.id, str(c.b.id, 20, 'ID')); },
    'ticket.close': async c => {
        const tm = (globalThis as any).__studioTicketSystem, chId = String(c.b.channelId || '');
        const ticket = tm?.getTicketByChannel(c.guild.id, chId), ch = c.guild.channels.cache.get(chId);
        if (!ticket?.active || !ch || ch.type !== ChannelType.GuildText) throw new WebError('열려 있는 티켓 채널을 찾지 못했어요.');
        if (!await ticketEnding(c.guild, ch.id, c.userId)) throw new WebError('이미 닫고 있는 티켓이에요.');
        await ch.delete(`${who(c)} 티켓 종료`);
        tm.closeTicket(c.guild.id, ch.id);
    },
    ...accessActions,
    ...extraActions,
    ...decorActions,
    ...manageTplActions,
    ...tempVoiceActions,
    ...funActions,
    ...playActions,
    ...petActions, ...petDevActions,
    ...opsActions,
    ...opsPlusActions,
    ...liveSyncActions,
    ...newsDevActions,
    ...speakActions,
    ...inquiryActions,
    ...healthActions,
    ...safeActions,
    ...designActions,
    ...(features.actions as Record<string, (c: Ctx) => unknown>),
};
