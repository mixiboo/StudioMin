import { settingChanged } from '../utils/settingWatch';
import fs from 'node:fs';
import path from 'node:path';

// 참여형 기능(출석체크·포인트·상점·미니게임 보상·서버 퀴즈·생일)이 함께 쓰는 저장소예요. data/fun.json
// 디스코드 명령어(src/commands/fun-*.ts)와 웹 대시보드(src/web/apiFun.ts)가 같은 함수를 써요.

export interface FunSettings {
    /** 출석하면 받는 기본 포인트 */
    checkinPoints: number;
    /** 연속 출석 하루마다 더 주는 포인트 */
    streakBonus: number;
    /** 연속 출석 보너스 최대치 */
    streakBonusMax: number;
    /** 미니게임에서 이기면 받는 포인트 */
    gameReward: number;
    /** 하루에 게임 보상을 받을 수 있는 횟수(0이면 제한 없음) */
    gameDailyLimit: number;
    /** 미니게임을 할 수 있는 채널(비우면 어디서나) */
    gameChannels: string[];
    /** 서버 퀴즈 기본 보상과 제한 시간(초) */
    quizReward: number;
    quizSeconds: number;
    /** 생일 축하 채널·역할·메시지·선물 포인트·알림 시각(한국 시간 0~23시) */
    birthdayChannelId: string | null;
    birthdayRoleId: string | null;
    birthdayMessage: string;
    birthdayPoints: number;
    birthdayHour: number;
}
export const DEFAULT_SETTINGS: FunSettings = {
    checkinPoints: 100, streakBonus: 10, streakBonusMax: 100, gameReward: 30, gameDailyLimit: 10, gameChannels: [],
    quizReward: 100, quizSeconds: 60,
    birthdayChannelId: null, birthdayRoleId: null, birthdayMessage: '🎂 오늘은 {멤버}님의 생일이에요! 다 같이 축하해 주세요!', birthdayPoints: 200, birthdayHour: 9,
};
export const GAME_KINDS = ['rps', 'baseball', 'word', 'chosung', 'quiz'] as const;
export type GameKind = typeof GAME_KINDS[number];
export const GAME_NAMES: Record<GameKind, string> = { rps: '가위바위보', baseball: '숫자야구', word: '끝말잇기', chosung: '초성 퀴즈', quiz: '서버 퀴즈' };

export interface FunUser {
    points: number;
    /** 지금까지 모은 포인트(쓴 것도 포함) */
    earned: number;
    lastCheckin?: string;
    streak: number;
    bestStreak: number;
    checkins: number;
    titles: string[];
    title?: string | null;
    birthday?: string; // MM-DD
    wins: Partial<Record<GameKind, number>>;
    rewardDay?: string;
    rewardsToday?: number;
}
export interface ShopItem { id: string; name: string; kind: 'role' | 'title'; roleId?: string; title?: string; price: number; desc?: string; stock: number | null; sold: number }
export interface QuizQuestion { id: string; question: string; answers: string[]; reward: number | null; hint?: string }
export interface QuizLog { at: number; question: string; winnerId: string | null; reward: number }
export interface PointLog { at: number; userId: string; delta: number; reason: string }
interface GuildFun {
    settings?: Partial<FunSettings>;
    users: Record<string, FunUser>;
    shop: ShopItem[];
    quizzes: QuizQuestion[];
    quizLog: QuizLog[];
    log: PointLog[];
    nextId?: number;
    /** 생일 역할을 준 날짜(다음 날 빼요) */
    bdayRole?: Record<string, string>;
    /** 생일 축하를 마친 날짜 */
    bdayDone?: string;
}
type Data = { guilds: Record<string, GuildFun> };

const file = path.resolve(process.env.FUN_FILE || 'data/fun.json');
let data: Data = { guilds: {} };
if (fs.existsSync(file)) {
    const loaded = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.guilds !== 'object') throw new Error('포인트 파일 형식이 잘못되었습니다.');
    data = loaded;
}
export function saveFun() { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(data)); fs.renameSync(file + '.tmp', file); }
function g(guildId: string): GuildFun {
    const x = data.guilds[guildId] ??= { users: {}, shop: [], quizzes: [], quizLog: [], log: [] };
    x.users ??= {}; x.shop ??= []; x.quizzes ??= []; x.quizLog ??= []; x.log ??= [];
    return x;
}
function newId(guildId: string, prefix: string) { const x = g(guildId); x.nextId = (x.nextId || 0) + 1; return prefix + x.nextId; }

/** 한국 시간 날짜(YYYY-MM-DD) */
export function kstDate(now = Date.now()) { return new Date(now + 9 * 3_600_000).toISOString().slice(0, 10); }
export function kstHour(now = Date.now()) { return new Date(now + 9 * 3_600_000).getUTCHours(); }
const prevDay = (d: string) => new Date(Date.parse(d + 'T00:00:00Z') - 86_400_000).toISOString().slice(0, 10);

// 출석·게임 승리·퀴즈 결과를 다른 기능(업적·주간 미션)에 알려요. 듣는 쪽에서 오류가 나도 포인트 처리는 멈추지 않아요.
export type FunEvent = 'checkin' | 'win' | 'quiz';
type FunListener = (event: FunEvent, guildId: string, userId: string) => void;
const listeners: FunListener[] = [];
export function onFun(fn: FunListener) { listeners.push(fn); }
function emit(event: FunEvent, guildId: string, userId: string) { for (const fn of listeners) try { fn(event, guildId, userId); } catch (e) { console.error('참여 기능 알림 처리 실패:', (e as Error)?.message ?? e); } }

export function funSettings(guildId: string): FunSettings { return { ...DEFAULT_SETTINGS, ...data.guilds[guildId]?.settings }; }
const clampInt = (v: unknown, lo: number, hi: number, what: string) => {
    const n = typeof v === 'string' ? Number(v) : v;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < lo || n > hi) throw new Error(`${what}은(는) ${lo}~${hi} 사이의 정수로 입력해 주세요.`);
    return n;
};
/** 설정을 바꿔요. 숫자는 범위를 확인해요. */
export function setFunSettings(guildId: string, patch: Partial<FunSettings>) {
    const cur = funSettings(guildId), next: FunSettings = { ...cur };
    const nums: [keyof FunSettings, number, number, string][] = [
        ['checkinPoints', 0, 100000, '출석 포인트'], ['streakBonus', 0, 100000, '연속 출석 보너스'], ['streakBonusMax', 0, 1000000, '연속 보너스 최대치'],
        ['gameReward', 0, 100000, '게임 보상'], ['gameDailyLimit', 0, 1000, '하루 게임 보상 횟수'], ['quizReward', 0, 1000000, '퀴즈 보상'],
        ['quizSeconds', 10, 600, '퀴즈 제한 시간(초)'], ['birthdayPoints', 0, 1000000, '생일 선물 포인트'], ['birthdayHour', 0, 23, '생일 알림 시각'],
    ];
    for (const [k, lo, hi, what] of nums) if (patch[k] !== undefined) (next as any)[k] = clampInt(patch[k], lo, hi, what);
    if (patch.gameChannels !== undefined) {
        if (!Array.isArray(patch.gameChannels) || patch.gameChannels.length > 25) throw new Error('게임 채널은 25개까지 고를 수 있어요.');
        next.gameChannels = [...new Set(patch.gameChannels.map(String).filter(x => /^\d{5,25}$/.test(x)))];
    }
    for (const k of ['birthdayChannelId', 'birthdayRoleId'] as const) if (patch[k] !== undefined) {
        const v = patch[k]; if (v !== null && !/^\d{5,25}$/.test(String(v))) throw new Error('채널이나 역할을 다시 골라 주세요.');
        next[k] = v ? String(v) : null;
    }
    if (patch.birthdayMessage !== undefined) {
        const m = String(patch.birthdayMessage).trim();
        if (!m || m.length > 500) throw new Error('생일 메시지는 1~500자로 써 주세요.');
        next.birthdayMessage = m;
    }
    g(guildId).settings = next; saveFun(); settingChanged('fun', guildId, cur, next);
    return next;
}

export function funUser(guildId: string, userId: string): FunUser {
    const u = data.guilds[guildId]?.users[userId];
    const base: FunUser = { points: 0, earned: 0, streak: 0, bestStreak: 0, checkins: 0, titles: [], wins: {} };
    return { ...base, ...u, titles: [...(u?.titles || [])], wins: { ...(u?.wins || {}) } };
}
function mut(guildId: string, userId: string): FunUser {
    const users = g(guildId).users;
    const u = users[userId] ??= { points: 0, earned: 0, streak: 0, bestStreak: 0, checkins: 0, titles: [], wins: {} };
    u.titles ??= []; u.wins ??= {};
    return u;
}
function log(guildId: string, userId: string, delta: number, reason: string) {
    const l = g(guildId).log; l.unshift({ at: Date.now(), userId, delta, reason }); if (l.length > 100) l.length = 100;
}

/** 포인트를 더하거나 빼요. 0 밑으로는 내려가지 않아요. 바뀐 뒤 포인트를 돌려줘요. */
export function addPoints(guildId: string, userId: string, delta: number, reason: string): number {
    if (!Number.isInteger(delta) || Math.abs(delta) > 100_000_000) throw new Error('포인트는 정수로 입력해 주세요.');
    const u = mut(guildId, userId), before = u.points;
    u.points = Math.max(0, u.points + delta);
    if (delta > 0) u.earned = (u.earned || 0) + delta;
    log(guildId, userId, u.points - before, reason);
    saveFun();
    return u.points;
}
/** 채팅 놀이 보상. 미니게임과 하루 보상 횟수를 함께 써요. 받은 포인트를 돌려줘요(다 받았으면 0). */
export function rewardPlay(guildId: string, userId: string, amount: number, reason: string, now = Date.now()): number {
    const limit = funSettings(guildId).gameDailyLimit, u = mut(guildId, userId), today = kstDate(now); if (amount <= 0) return 0;
    if (u.rewardDay !== today) { u.rewardDay = today; u.rewardsToday = 0; } if (limit && (u.rewardsToday || 0) >= limit) return 0;
    u.rewardsToday = (u.rewardsToday || 0) + 1; addPoints(guildId, userId, amount, reason); return amount;
}
/** 맡아 둔 포인트를 돌려줘요(저금통에서 꺼내기, 경매에서 밀림, 기부 취소). 새로 번 것이 아니라서 모은 포인트에는 더하지 않아요. */
export function returnPoints(guildId: string, userId: string, amount: number, reason: string): number {
    if (!Number.isInteger(amount) || amount < 0 || amount > 100_000_000) throw new Error('포인트는 정수로 입력해 주세요.');
    const u = mut(guildId, userId); u.points += amount; log(guildId, userId, amount, reason); saveFun(); return u.points;
}
/** 개발자가 자기 포인트를 시험용으로 정해요. 번 포인트로 세지 않아서 뱃지나 순위 기록에는 들어가지 않아요. */
export function setPoints(guildId: string, userId: string, value: number, reason: string): number {
    if (!Number.isInteger(value) || value < 0 || value > 100_000_000) throw new Error('포인트는 0~100,000,000 사이의 정수로 입력해 주세요.');
    const u = mut(guildId, userId), before = u.points; u.points = value; log(guildId, userId, value - before, reason); saveFun(); return value;
}
/** 내 포인트를 다른 멤버에게 보내요. */
export function transferPoints(guildId: string, from: string, to: string, amount: number) {
    if (from === to) throw new Error('나에게는 보낼 수 없어요.');
    if (!Number.isInteger(amount) || amount < 1 || amount > 100_000_000) throw new Error('보낼 포인트는 1 이상의 정수로 입력해 주세요.');
    const a = mut(guildId, from);
    if (a.points < amount) throw new Error(`포인트가 모자라요. 지금 ${a.points.toLocaleString()}포인트가 있어요.`);
    const b = mut(guildId, to);
    a.points -= amount; b.points += amount;
    log(guildId, from, -amount, '선물 보냄'); log(guildId, to, amount, '선물 받음');
    saveFun();
    return { from: a.points, to: b.points };
}

export interface CheckinResult { already: boolean; gained: number; bonus: number; streak: number; points: number; checkins: number }
/** 오늘 출석해요. 하루 한 번, 어제도 출석했으면 연속 보너스를 줘요. */
export function checkin(guildId: string, userId: string, now = Date.now()): CheckinResult {
    const s = funSettings(guildId), today = kstDate(now), u = mut(guildId, userId);
    if (u.lastCheckin === today) return { already: true, gained: 0, bonus: 0, streak: u.streak, points: u.points, checkins: u.checkins };
    u.streak = u.lastCheckin === prevDay(today) ? u.streak + 1 : 1;
    u.bestStreak = Math.max(u.bestStreak || 0, u.streak);
    u.lastCheckin = today; u.checkins = (u.checkins || 0) + 1;
    const bonus = Math.min(s.streakBonus * (u.streak - 1), s.streakBonusMax), gained = s.checkinPoints + bonus;
    u.points += gained; u.earned = (u.earned || 0) + gained;
    log(guildId, userId, gained, `출석 (${u.streak}일 연속)`);
    saveFun();
    const points = u.points;
    emit('checkin', guildId, userId);
    return { already: false, gained, bonus, streak: u.streak, points, checkins: u.checkins };
}
export function checkedInToday(guildId: string, userId: string, now = Date.now()) { return data.guilds[guildId]?.users[userId]?.lastCheckin === kstDate(now); }

/** 게임에서 이기면 보상을 줘요. 하루 보상 횟수를 넘으면 승리만 기록하고 0을 돌려줘요. */
export function rewardGame(guildId: string, userId: string, kind: GameKind, amount?: number, now = Date.now()): number {
    const s = funSettings(guildId), u = mut(guildId, userId), today = kstDate(now);
    u.wins[kind] = (u.wins[kind] || 0) + 1;
    const reward = amount ?? s.gameReward;
    if (kind !== 'quiz') {
        if (u.rewardDay !== today) { u.rewardDay = today; u.rewardsToday = 0; }
        if (s.gameDailyLimit && (u.rewardsToday || 0) >= s.gameDailyLimit) { saveFun(); emit('win', guildId, userId); return 0; }
        u.rewardsToday = (u.rewardsToday || 0) + 1;
    }
    if (reward > 0) { u.points += reward; u.earned = (u.earned || 0) + reward; log(guildId, userId, reward, `${GAME_NAMES[kind]} 승리`); }
    saveFun();
    emit('win', guildId, userId);
    return reward;
}
export function gameAllowed(guildId: string, channelId: string) { const c = funSettings(guildId).gameChannels; return !c.length || c.includes(channelId); }

export function pointRank(guildId: string, userId: string) {
    const list = Object.entries(data.guilds[guildId]?.users || {}).filter(([, u]) => u.points > 0).sort((a, b) => b[1].points - a[1].points);
    const i = list.findIndex(([id]) => id === userId);
    return { rank: i < 0 ? null : i + 1, total: list.length };
}
export function pointBoard(guildId: string, limit = 10) {
    return Object.entries(data.guilds[guildId]?.users || {}).filter(([, u]) => u.points > 0).sort((a, b) => b[1].points - a[1].points).slice(0, limit)
        .map(([id, u]) => ({ id, points: u.points, streak: u.streak, title: u.title || null }));
}
export function gameBoard(guildId: string, limit = 10) {
    return Object.entries(data.guilds[guildId]?.users || {}).map(([id, u]) => ({ id, wins: Object.values(u.wins || {}).reduce((a, b) => a + (b || 0), 0), byGame: u.wins || {} }))
        .filter(x => x.wins > 0).sort((a, b) => b.wins - a.wins).slice(0, limit);
}
export function pointLog(guildId: string, limit = 30) { return (data.guilds[guildId]?.log || []).slice(0, limit); }

// ── 상점 ──
export function shopItems(guildId: string) { return [...(data.guilds[guildId]?.shop || [])]; }
export function addShopItem(guildId: string, item: { name: string; price: number; roleId?: string | null; title?: string | null; desc?: string | null; stock?: number | null }) {
    const shop = g(guildId).shop;
    if (shop.length >= 25) throw new Error('상점 물건은 25개까지 올릴 수 있어요.');
    const name = String(item.name || '').trim();
    if (!name || name.length > 50) throw new Error('물건 이름은 1~50자로 써 주세요.');
    const price = clampInt(item.price, 0, 100_000_000, '가격');
    const roleId = item.roleId ? String(item.roleId) : null;
    if (roleId && !/^\d{5,25}$/.test(roleId)) throw new Error('역할을 다시 골라 주세요.');
    if (roleId && shop.some(x => x.roleId === roleId)) throw new Error('그 역할은 이미 상점에 있어요.');
    const title = roleId ? undefined : (String(item.title || '').trim() || name);
    if (title && title.length > 30) throw new Error('칭호는 30자까지 쓸 수 있어요.');
    const stock = item.stock === null || item.stock === undefined || (item.stock as unknown) === '' ? null : clampInt(item.stock, 1, 100000, '재고');
    const desc = item.desc ? String(item.desc).trim().slice(0, 100) : undefined;
    const it: ShopItem = { id: newId(guildId, 's'), name, kind: roleId ? 'role' : 'title', ...(roleId ? { roleId } : { title }), price, ...(desc ? { desc } : {}), stock, sold: 0 };
    shop.push(it); saveFun();
    return it;
}
export function removeShopItem(guildId: string, id: string) {
    const shop = g(guildId).shop, i = shop.findIndex(x => x.id === id);
    if (i < 0) throw new Error('그 물건을 찾지 못했어요.');
    const [it] = shop.splice(i, 1); saveFun(); return it;
}
/** 물건 사기 준비: 살 수 있는지 확인해요. 역할을 준 뒤 finishPurchase로 포인트를 빼요. */
export function checkPurchase(guildId: string, userId: string, itemId: string, hasRole?: (roleId: string) => boolean) {
    const it = data.guilds[guildId]?.shop.find(x => x.id === itemId);
    if (!it) throw new Error('그 물건을 찾지 못했어요. 상점을 다시 열어 주세요.');
    const u = funUser(guildId, userId);
    if (it.stock !== null && it.sold >= it.stock) throw new Error('다 팔렸어요.');
    if (it.kind === 'title' && u.titles.includes(it.title!)) throw new Error('이미 가지고 있는 칭호예요. /상점 칭호에서 바꿔 달 수 있어요.');
    if (it.kind === 'role' && hasRole?.(it.roleId!)) throw new Error('이미 그 역할을 가지고 있어요.');
    if (u.points < it.price) throw new Error(`포인트가 모자라요. ${it.price.toLocaleString()}포인트가 필요하고 지금 ${u.points.toLocaleString()}포인트가 있어요.`);
    return it;
}
export function finishPurchase(guildId: string, userId: string, itemId: string) {
    const it = g(guildId).shop.find(x => x.id === itemId)!, u = mut(guildId, userId);
    u.points -= it.price; it.sold++;
    if (it.kind === 'title') { u.titles.push(it.title!); u.title = it.title!; }
    log(guildId, userId, -it.price, `상점: ${it.name}`);
    saveFun();
    return { item: it, points: u.points };
}
/** 상품으로 칭호를 줘요. 새로 받았으면 true예요. 지금 달고 있는 칭호는 바꾸지 않아요. */
export function giveTitle(guildId: string, userId: string, title: string) {
    const u = mut(guildId, userId); if (u.titles.includes(title)) return false; u.titles.push(title); saveFun(); return true;
}
export function setTitle(guildId: string, userId: string, title: string | null) {
    const u = mut(guildId, userId);
    if (title && !u.titles.includes(title)) throw new Error('가지고 있는 칭호만 달 수 있어요.');
    u.title = title || null; saveFun();
    return u.title;
}

// ── 서버 퀴즈 문제 ──
export function quizList(guildId: string) { return [...(data.guilds[guildId]?.quizzes || [])]; }
export function addQuiz(guildId: string, q: { question: string; answers: string[] | string; reward?: number | null; hint?: string | null }) {
    const list = g(guildId).quizzes;
    if (list.length >= 200) throw new Error('퀴즈 문제는 200개까지 등록할 수 있어요.');
    const question = String(q.question || '').trim();
    if (!question || question.length > 300) throw new Error('문제는 1~300자로 써 주세요.');
    const answers = [...new Set((Array.isArray(q.answers) ? q.answers : String(q.answers || '').split(',')).map(a => String(a).trim()).filter(Boolean))];
    if (!answers.length || answers.length > 10 || answers.some(a => a.length > 50)) throw new Error('정답은 쉼표로 나눠서 1~10개, 하나에 50자까지 써 주세요.');
    const reward = q.reward === null || q.reward === undefined || (q.reward as unknown) === '' ? null : clampInt(q.reward, 0, 1_000_000, '보상');
    const hint = q.hint ? String(q.hint).trim().slice(0, 100) : undefined;
    const it: QuizQuestion = { id: newId(guildId, 'q'), question, answers, reward, ...(hint ? { hint } : {}) };
    list.push(it); saveFun();
    return it;
}
export function removeQuiz(guildId: string, id: string) {
    const list = g(guildId).quizzes, i = list.findIndex(x => x.id === id);
    if (i < 0) throw new Error('그 문제를 찾지 못했어요.');
    const [it] = list.splice(i, 1); saveFun(); return it;
}
export function logQuiz(guildId: string, entry: QuizLog) { const l = g(guildId).quizLog; l.unshift(entry); if (l.length > 20) l.length = 20; saveFun(); if (entry.winnerId) emit('quiz', guildId, entry.winnerId); }
export function quizLog(guildId: string) { return [...(data.guilds[guildId]?.quizLog || [])]; }

// ── 생일 ──
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export function setBirthday(guildId: string, userId: string, month: number, day: number) {
    clampInt(month, 1, 12, '월');
    if (!Number.isInteger(day) || day < 1 || day > DAYS[month - 1]) throw new Error(`${month}월은 1~${DAYS[month - 1]}일 중에서 골라 주세요.`);
    const u = mut(guildId, userId); u.birthday = `${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`; saveFun();
    return u.birthday;
}
export function clearBirthday(guildId: string, userId: string) { const u = mut(guildId, userId); const had = !!u.birthday; delete u.birthday; saveFun(); return had; }
/** 오늘 생일인 사람(2월 29일생은 윤년이 아니면 2월 28일에 축하해요). */
export function birthdaysOn(guildId: string, date: string) {
    const md = date.slice(5), y = Number(date.slice(0, 4)), leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return Object.entries(data.guilds[guildId]?.users || {}).filter(([, u]) => u.birthday === md || (!leap && md === '02-28' && u.birthday === '02-29')).map(([id]) => id);
}
/** 앞으로 다가오는 생일(오늘 포함), 가까운 순서 */
export function upcomingBirthdays(guildId: string, days = 60, now = Date.now()) {
    const today = Date.parse(kstDate(now) + 'T00:00:00Z'), y = new Date(today).getUTCFullYear(), out: { id: string; birthday: string; inDays: number }[] = [];
    for (const [id, u] of Object.entries(data.guilds[guildId]?.users || {})) {
        if (!u.birthday) continue;
        const [m, d] = u.birthday.split('-').map(Number);
        let t = Date.UTC(y, m - 1, d); if (t < today) t = Date.UTC(y + 1, m - 1, d);
        const inDays = Math.round((t - today) / 86_400_000);
        if (inDays <= days) out.push({ id, birthday: u.birthday, inDays });
    }
    return out.sort((a, b) => a.inDays - b.inDays);
}
export function birthdayState(guildId: string) { const x = g(guildId); return { done: x.bdayDone || null, roles: { ...(x.bdayRole || {}) } }; }
export function markBirthdayDone(guildId: string, date: string) { g(guildId).bdayDone = date; saveFun(); }
export function setBirthdayRole(guildId: string, userId: string, date: string | null) {
    const x = g(guildId); x.bdayRole ??= {};
    if (date) x.bdayRole[userId] = date; else delete x.bdayRole[userId];
    saveFun();
}
export function funGuildIds() { return Object.keys(data.guilds); }
export function deleteUserFunData(guildId: string, userId: string): boolean {
    const gd = data.guilds[guildId];
    if (!gd) return false;
    let changed = false;
    if (userId in gd.users) { delete gd.users[userId]; changed = true; }
    if (gd.bdayRole && userId in gd.bdayRole) { delete gd.bdayRole[userId]; changed = true; }
    const beforeLog = gd.log.length;
    gd.log = gd.log.filter(l => l.userId !== userId);
    if (gd.log.length !== beforeLog) changed = true;
    if (changed) saveFun();
    return changed;
}
export function deleteGuildFunData(guildId: string): boolean {
    if (!(guildId in data.guilds)) return false;
    delete data.guilds[guildId];
    saveFun();
    return true;
}
