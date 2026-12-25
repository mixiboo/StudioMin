import { nobody } from '../utils/jsonStore';
import fs from 'node:fs';
import path from 'node:path';
import { kstDate } from './fun';

// 함께 놀기 기능(펫·업적·프로필 카드·단짝·주간 미션·고민함·음성 활동)이 함께 쓰는 저장소예요. data/play.json
// 포인트는 여기 저장하지 않고 항상 src/services/fun.ts(data/fun.json)의 포인트를 써요.

export const MISSION_KINDS = ['voice', 'chat', 'checkin', 'win', 'feed', 'petplay', 'help'] as const;
export type MissionKind = typeof MISSION_KINDS[number];
export interface Mission { kind: MissionKind; target: number; reward: number }

export interface PlaySettings {
    /** 뱃지 획득·미션 완료 소식을 올릴 채널(비우면 올리지 않아요) */
    noticeChannelId: string | null;
    /** 펫 먹이 값 */
    foodBasic: number; foodSnack: number; foodFeast: number;
    /** 자동: 매주 월요일에 5개를 골라요. custom: 관리자가 정한 미션을 매주 써요. */
    missionMode: 'auto' | 'custom';
    missionReward: number;
    missionBonus: number;
    customMissions: Mission[];
    /** 단짝 기념일을 올릴 채널과 시각(한국 시간). 채널이 없으면 bondDm을 켰을 때만 두 사람에게 DM을 보내요. */
    bondChannelId: string | null;
    bondHour: number;
    bondDm: boolean;
    /** 익명 고민함 */
    confessChannelId: string | null;
    confessFilter: boolean;
    confessReplies: boolean;
}
export const PLAY_DEFAULTS: PlaySettings = {
    noticeChannelId: null, foodBasic: 30, foodSnack: 80, foodFeast: 200,
    missionMode: 'auto', missionReward: 150, missionBonus: 300, customMissions: [],
    bondChannelId: null, bondHour: 9, bondDm: false, confessChannelId: null, confessFilter: true, confessReplies: true,
};

export interface Pet { species: string; name: string; exp: number; full: number; happy: number; at: number; bornAt: number; lastPlay?: number; fed: number; /** 같은 종류가 또 나와서 오른 별(0~5) */ stars?: number; /** 오늘(한국 날짜) 첫 돌봄을 했는지, 활동으로 받은 경험치, 놀아 준 횟수 */ day?: { d: string; care: boolean; act: number; play?: number } }
export interface WeekProgress { week: string; counts: Partial<Record<MissionKind, number>>; done: MissionKind[]; bonus?: boolean }
export interface CardStyle { bg?: string; bio?: string; owned?: string[] }
export interface PlayUser {
    /** 대표 펫. 대결·레이드·밥 주기는 모두 이 펫이 해요. */
    pet?: Pet;
    /** 쉬고 있는 다른 펫들(종류마다 한 마리). 쉬는 동안 배부름은 줄지 않아요. */
    pets?: Pet[];
    /** 대표 펫과 함께 팀 대결에 나가는 펫의 종류(2마리까지) */
    team?: string[];
    /** 도감: 종류 → 처음 만난 시각 */
    dex?: Record<string, number>;
    /** 뱃지 id → 얻은 시각 */
    badges: Record<string, number>;
    featured?: string[];
    card?: CardStyle;
    week?: WeekProgress;
    missionsDone?: number;
    /** 한 주 미션을 모두 끝낸 횟수 */
    perfectWeeks?: number;
    /** 다른 멤버 펫에게 밥을 준 횟수 */
    helped?: number;
    /** 날짜 → [음성(분), 채팅 수] */
    days?: Record<string, [number, number]>;
}
export type BondType = 'couple' | 'friend';
export interface Bond { id: string; type: BondType; a: string; b: string; since: string; at: number; /** 맺을 때 두 사람이 모은 포인트 */ ea: number; eb: number; noticed?: string }
export interface BondRequest { id: string; type: BondType; from: string; to: string; at: number }
export interface ConfessReply { uid: string; at: number; messageId?: string }
export interface Confession { id: number; uid: string; text: string; at: number; channelId: string; messageId: string; deleted?: boolean; replies: ConfessReply[]; viewed?: { by: string; at: number }[] }

export interface GuildPlay {
    settings?: Partial<PlaySettings>;
    users: Record<string, PlayUser>;
    bonds: Bond[];
    requests: BondRequest[];
    /** 거절당한 신청("보낸이:받는이" → 시각). 하루 동안 다시 보내지 못해요. */
    declined?: Record<string, number>;
    confessions: Confession[];
    confessBlocked: string[];
    nextId: number;
    nextConfess: number;
}
type Data = { guilds: Record<string, GuildPlay> };

const file = path.resolve(process.env.PLAY_FILE || 'data/play.json');
let data: Data = { guilds: {} };
if (fs.existsSync(file)) {
    const loaded = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.guilds !== 'object') throw new Error('함께 놀기 파일(data/play.json) 형식이 잘못되었습니다.');
    data = loaded;
}
let dirty = false;
/** 바로 저장해요(버튼·명령어로 바꾼 것). */
export function savePlay() { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(data)); fs.renameSync(file + '.tmp', file); dirty = false; }
/** 채팅·음성처럼 자주 바뀌는 것은 모아서 30초마다 저장해요. */
export function savePlaySoon() { dirty = true; }
export function flushPlay() { if (dirty) savePlay(); }

export function playGuild(guildId: string): GuildPlay {
    return data.guilds[guildId] ??= { users: {}, bonds: [], requests: [], confessions: [], confessBlocked: [], nextId: 1, nextConfess: 1 };
}
/** 읽기 전용으로 볼 때(없으면 만들지 않아요). */
export function peekGuild(guildId: string): GuildPlay | undefined { return data.guilds[guildId]; }
export function playGuildIds() { return Object.keys(data.guilds); }
export function playUser(guildId: string, userId: string): PlayUser { const u = playGuild(guildId).users[userId] ??= { badges: {} }; u.badges ??= {}; return u; }
export function peekUser(guildId: string, userId: string): PlayUser { return data.guilds[guildId]?.users[userId] ?? { badges: {} }; }

export function playSettings(guildId: string): PlaySettings { return { ...PLAY_DEFAULTS, ...data.guilds[guildId]?.settings }; }
const int = (v: unknown, lo: number, hi: number, what: string) => {
    const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < lo || n > hi) throw new Error(`${what}: ${lo.toLocaleString()}~${hi.toLocaleString()} 사이의 정수로 입력해 주세요.`);
    return n;
};
/** 미션마다 정할 수 있는 최대 목표 */
export const MISSION_MAX: Record<MissionKind, number> = { voice: 6000, chat: 5000, checkin: 7, win: 200, feed: 50, petplay: 42, help: 50 };
export function setPlaySettings(guildId: string, patch: Partial<Record<keyof PlaySettings, unknown>>) {
    const next: PlaySettings = { ...playSettings(guildId) };
    const nums: ['foodBasic' | 'foodSnack' | 'foodFeast' | 'missionReward' | 'missionBonus' | 'bondHour', number, string][] = [
        ['foodBasic', 100_000, '사료 값'], ['foodSnack', 100_000, '간식 값'], ['foodFeast', 100_000, '특식 값'],
        ['missionReward', 100_000, '미션 보상'], ['missionBonus', 100_000, '모두 완료 보너스'], ['bondHour', 23, '기념일 알림 시각'],
    ];
    for (const [k, hi, what] of nums) if (patch[k] !== undefined) next[k] = int(patch[k], 0, hi, what);
    for (const k of ['noticeChannelId', 'bondChannelId', 'confessChannelId'] as const) if (patch[k] !== undefined) {
        const v = patch[k]; if (v && !/^\d{5,25}$/.test(String(v))) throw new Error('채널을 다시 골라 주세요.');
        next[k] = v ? String(v) : null;
    }
    for (const k of ['confessFilter', 'confessReplies', 'bondDm'] as const) if (patch[k] !== undefined) next[k] = patch[k] === true;
    if (patch.missionMode !== undefined) { if (patch.missionMode !== 'auto' && patch.missionMode !== 'custom') throw new Error('미션 방식을 다시 골라 주세요.'); next.missionMode = patch.missionMode; }
    if (patch.customMissions !== undefined) {
        const list = patch.customMissions;
        if (!Array.isArray(list) || list.length > MISSION_KINDS.length) throw new Error('미션을 다시 골라 주세요.');
        next.customMissions = list.map(m => {
            const kind = m?.kind as MissionKind;
            if (!MISSION_KINDS.includes(kind)) throw new Error('미션 종류를 다시 골라 주세요.');
            return { kind, target: int(m.target, 1, MISSION_MAX[kind], '미션 목표'), reward: int(m.reward, 0, 100_000, '미션 보상') };
        });
        if (new Set(next.customMissions.map(m => m.kind)).size !== list.length) throw new Error('같은 종류의 미션은 하나만 넣을 수 있어요.');
    }
    if (next.missionMode === 'custom' && !next.customMissions.length) throw new Error('직접 정하기를 쓰려면 미션을 하나 이상 골라 주세요.');
    playGuild(guildId).settings = next; savePlay();
    return next;
}

// ── 날짜(한국 시간) ──
export const DAY_MS = 86_400_000;
export const dayNum = (date: string) => Math.round(Date.parse(date + 'T00:00:00Z') / DAY_MS);
export const addDays = (date: string, n: number) => new Date(Date.parse(date + 'T00:00:00Z') + n * DAY_MS).toISOString().slice(0, 10);
/** 그 주의 월요일 날짜(한국 시간). 주간 미션과 활동 통계가 같은 주를 써요. */
export function weekStart(now = Date.now()) { const d = kstDate(now), wd = new Date(d + 'T00:00:00Z').getUTCDay(); return addDays(d, -((wd + 6) % 7)); }
export { josa } from '../utils/josa';

export function deleteUserPlayData(guildId: string, userId: string): boolean {
    const gd = data.guilds[guildId];
    if (!gd) return false;
    let changed = false;
    if (userId in gd.users) { delete gd.users[userId]; changed = true; }
    const beforeBonds = gd.bonds.length;
    gd.bonds = gd.bonds.filter(b => b.a !== userId && b.b !== userId);
    if (gd.bonds.length !== beforeBonds) changed = true;
    const beforeConf = gd.confessions.length;
    gd.confessions = gd.confessions.filter(c => c.uid !== userId);
    if (gd.confessions.length !== beforeConf) changed = true;
    // 다른 고민에 단 익명 답글은 '익명 1' 같은 번호가 밀리지 않게 누구인지만 지워요.
    for (const c of gd.confessions) {
        const mine = c.replies.filter(r => r.uid === userId); if (!mine.length) continue;
        const x = nobody(); for (const r of mine) r.uid = x; changed = true;
    }
    if (changed) savePlay();
    return changed;
}
export function deleteGuildPlayData(guildId: string): boolean {
    if (!(guildId in data.guilds)) return false;
    delete data.guilds[guildId];
    savePlay();
    return true;
}
