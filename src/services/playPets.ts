import { addPoints, funUser, kstDate } from './fun';
import { josa, peekGuild, peekUser, playSettings, playUser, savePlay, savePlaySoon, type Pet } from './playData';
import { findProfanity } from './profanity';

// 펫 키우기: 포인트로 먹이를 사서 주고, 놀아 주면 경험치가 올라 알 → 아기 → 어른 → 전설로 자라요.
// 배부름은 1시간에 2씩, 기분은 1시간에 1씩 내려가요. 돌보지 않아도 펫이 떠나지는 않아요.

export const SPECIES: Record<string, { name: string; baby: string; adult: string }> = {
    dog: { name: '강아지', baby: '🐶', adult: '🐕' },
    cat: { name: '고양이', baby: '🐱', adult: '🐈' },
    rabbit: { name: '토끼', baby: '🐰', adult: '🐇' },
    hamster: { name: '다람쥐', baby: '🐹', adult: '🐿️' },
    penguin: { name: '펭귄', baby: '🐥', adult: '🐧' },
    fox: { name: '여우', baby: '🦊', adult: '🦊' },
    unicorn: { name: '유니콘', baby: '🐴', adult: '🦄' },
    dragon: { name: '용', baby: '🐲', adult: '🐉' },
};
export const FOODS = {
    basic: { name: '사료', emoji: '🥣', full: 25, happy: 0, exp: 30, price: 'foodBasic' },
    snack: { name: '간식', emoji: '🍪', full: 15, happy: 20, exp: 70, price: 'foodSnack' },
    feast: { name: '특식', emoji: '🍖', full: 60, happy: 25, exp: 180, price: 'foodFeast' },
} as const;
export type Food = keyof typeof FOODS;
export const PLAY_COOLDOWN = 2 * 3_600_000;
const FULL_PER_HOUR = 2, HAPPY_PER_HOUR = 1, PLAY_EXP = 40;
/** 하루 첫 돌봄(밥 주기·놀아 주기) 보너스 */
export const FIRST_CARE_EXP = 100;
/** 데려온 뒤 하루 동안은 경험치를 2배로 받아요. */
export const FIRST_DAY = 24 * 3_600_000;
/** 채팅·음성방·출석·게임으로도 펫이 자라요. 도배로 키우지 못하게 채팅·음성·게임은 하루에 ACTIVITY_CAP까지만 줘요. */
export const ACTIVITY_EXP = { chat: 2, voice: 1, win: 15, checkin: 30 } as const;
export type PetActivity = keyof typeof ACTIVITY_EXP;
export const ACTIVITY_CAP = 150;

export const petNeed = (level: number) => 40 + 20 * level;
export function petLevel(exp: number) { let level = 1, rest = exp; while (rest >= petNeed(level)) { rest -= petNeed(level); level++; } return { level, current: rest, needed: petNeed(level) }; }
export function petStage(level: number) { return level >= 50 ? 'cosmos' : level >= 40 ? 'myth' : level >= 30 ? 'star' : level >= 20 ? 'legend' : level >= 10 ? 'adult' : level >= 3 ? 'baby' : 'egg'; }
export const STAGE_NAMES: Record<string, string> = { egg: '알', baby: '아기', adult: '어른', legend: '전설', star: '별빛', myth: '신화', cosmos: '우주' };
export const STAGE_CROWNS: Record<string, string> = { legend: '👑', star: '🌟', myth: '🔱', cosmos: '🌌' };
export function petEmoji(species: string, level: number) {
    const s = SPECIES[species] ?? SPECIES.dog, st = petStage(level);
    return st === 'egg' ? '🥚' : st === 'baby' ? s.baby : s.adult;
}
function moodOf(full: number, happy: number) { return full < 15 ? '배가 고파요' : happy < 25 ? '심심해해요' : happy >= 70 && full >= 50 ? '아주 행복해요' : '잘 지내고 있어요'; }

function settle(p: Pet, now: number) {
    const h = Math.max(0, now - p.at) / 3_600_000;
    p.full = Math.max(0, p.full - h * FULL_PER_HOUR); p.happy = Math.max(0, p.happy - h * HAPPY_PER_HOUR); p.at = Math.max(p.at, now);
}
export type PetView = ReturnType<typeof viewPet>;
function viewPet(p: Pet, now: number) {
    const c = { ...p }; settle(c, now);
    const l = petLevel(c.exp), stage = petStage(l.level);
    return { species: c.species, speciesName: SPECIES[c.species]?.name ?? '펫', name: c.name, exp: c.exp, ...l, stage, stageName: STAGE_NAMES[stage], crown: STAGE_CROWNS[stage] ?? '', emoji: petEmoji(c.species, l.level),
        full: Math.round(c.full), happy: Math.round(c.happy), mood: moodOf(c.full, c.happy), fed: c.fed, bornAt: c.bornAt, firstCare: c.day?.d !== kstDate(now) || !c.day.care, firstDay: now - c.bornAt < FIRST_DAY, playAt: (c.lastPlay || 0) + PLAY_COOLDOWN };
}
export function petOf(guildId: string, userId: string, now = Date.now()) { const p = peekUser(guildId, userId).pet; return p ? viewPet(p, now) : null; }

function petName(guildId: string, raw: unknown) {
    const n = String(raw ?? '').replace(/\s+/g, ' ').trim();
    if (!n || [...n].length > 12) throw new Error('펫 이름은 1~12자로 지어 주세요.');
    if (findProfanity(n, guildId, true)) throw new Error('펫 이름에 욕설은 쓸 수 없어요.');
    return n;
}
export function adoptPet(guildId: string, userId: string, species: string, name: string, now = Date.now()) {
    if (!Object.prototype.hasOwnProperty.call(SPECIES, species)) throw new Error('데려올 펫을 골라 주세요.');
    const nm = petName(guildId, name), u = playUser(guildId, userId);
    if (u.pet) throw new Error(`이미 ${josa(u.pet.name, '과', '와')} 함께 살고 있어요. 펫은 한 마리만 키울 수 있어요.`);
    u.pet = { species, name: nm, exp: 0, full: 60, happy: 60, at: now, bornAt: now, fed: 0 };
    savePlay();
    return viewPet(u.pet, now);
}
export function renamePet(guildId: string, userId: string, name: string) { const p = need(guildId, userId, userId); p.name = petName(guildId, name); savePlay(); return p.name; }
export function releasePet(guildId: string, userId: string) { const p = need(guildId, userId, userId), n = p.name; delete playUser(guildId, userId).pet; savePlay(); return n; }
function need(guildId: string, ownerId: string, userId: string) {
    const p = peekUser(guildId, ownerId).pet;
    if (!p) throw new Error(ownerId === userId ? '아직 펫이 없어요. /펫 입양 이나 대시보드에서 먼저 데려와 주세요!' : '그 멤버는 아직 펫을 키우지 않아요.');
    return p;
}

export interface CareResult { pet: PetView; exp: number; /** 하루 첫 돌봄 보너스로 더 받은 경험치 */ bonus: number; /** 첫날이라 2배로 받았는지 */ doubled: boolean; leveled: boolean; evolved: boolean; cost: number }
type LevelListener = (guildId: string, ownerId: string, level: number) => void;
let levelListener: LevelListener | null = null;
/** 펫 레벨이 오를 때 알려 줘요(레벨업 보상은 petRun.ts에서 줘요). */
export function onPetLevel(fn: LevelListener) { levelListener = fn; }
/** 펫마다 하루에 한 번 비우는 기록 */
function today(p: Pet, now: number) { const d = kstDate(now); return p.day?.d === d ? p.day : (p.day = { d, care: false, act: 0 }); }
/** 하루에 처음 돌보면 보너스를 줘요. */
function firstCare(p: Pet, now: number) { const t = today(p, now); if (t.care) return 0; t.care = true; return FIRST_CARE_EXP; }
function gain(guildId: string, ownerId: string, p: Pet, base: number, now: number, cost: number, bonus = 0): CareResult {
    const doubled = now - p.bornAt < FIRST_DAY, exp = Math.round(base * (doubled ? 2 : 1)) + bonus;
    const before = petLevel(p.exp).level; p.exp += exp; const after = petLevel(p.exp).level;
    if (after > before) try { levelListener?.(guildId, ownerId, after); } catch (e) { console.error('펫 레벨업 처리 실패:', (e as Error)?.message ?? e); }
    return { pet: viewPet(p, now), exp, bonus, doubled, leveled: after > before, evolved: petStage(after) !== petStage(before), cost };
}
/** 먹이 주기. userId가 포인트를 내고 ownerId의 펫이 먹어요(친구 펫에게도 줄 수 있어요). */
export function feedPet(guildId: string, userId: string, ownerId: string, food: Food, now = Date.now()): CareResult {
    if (!Object.prototype.hasOwnProperty.call(FOODS, food)) throw new Error('먹이를 골라 주세요.');
    const p = need(guildId, ownerId, userId), f = FOODS[food], price = playSettings(guildId)[f.price];
    settle(p, now);
    if (p.full >= 95) throw new Error(`${josa(p.name, '은', '는')} 지금 배가 불러요. 조금 뒤에 다시 주세요.`);
    const have = funUser(guildId, userId).points;
    if (have < price) throw new Error(`포인트가 모자라요. ${josa(f.name, '은', '는')} ${price.toLocaleString()}포인트이고 지금 ${have.toLocaleString()}포인트가 있어요.`);
    if (price > 0) addPoints(guildId, userId, -price, `펫 ${f.name}: ${p.name}`);
    // 기분이 좋을 때 먹으면 경험치를 20% 더 받아요.
    const exp = Math.round(f.exp * (p.happy >= 70 ? 1.2 : 1));
    p.full = Math.min(100, p.full + f.full); p.happy = Math.min(100, p.happy + f.happy); p.fed++;
    if (ownerId !== userId) { const me = playUser(guildId, userId); me.helped = (me.helped || 0) + 1; }
    const r = gain(guildId, ownerId, p, exp, now, price, ownerId === userId ? firstCare(p, now) : 0); savePlay(); return r;
}
export function playWithPet(guildId: string, userId: string, now = Date.now()): CareResult {
    const p = need(guildId, userId, userId); settle(p, now);
    const wait = (p.lastPlay || 0) + PLAY_COOLDOWN - now;
    if (wait > 0) { const m = Math.ceil(wait / 60_000); throw new Error(`${josa(p.name, '은', '는')} 쉬고 있어요. ${m >= 60 ? `${Math.floor(m / 60)}시간 ` : ''}${m % 60 ? `${m % 60}분 ` : ''}뒤에 다시 놀 수 있어요.`); }
    if (p.full < 10) throw new Error(`${josa(p.name, '은', '는')} 배가 고파서 놀 힘이 없어요. 먼저 밥을 주세요.`);
    p.lastPlay = now; p.happy = Math.min(100, p.happy + 25); p.full = Math.max(0, p.full - 3);
    const r = gain(guildId, userId, p, PLAY_EXP, now, 0, firstCare(p, now)); savePlay(); return r;
}
/** 대결·레이드·미니게임으로 경험치를 줘요. 움직인 만큼 배가 조금 고파져요. */
export function trainPet(guildId: string, userId: string, exp: number, hunger = 0, now = Date.now()): CareResult {
    const p = need(guildId, userId, userId); settle(p, now); p.full = Math.max(0, p.full - hunger);
    const r = gain(guildId, userId, p, exp, now, 0); savePlay(); return r;
}
/** 채팅·음성방·출석·게임을 하면 펫도 조금씩 자라요. 배부름은 줄지 않아요. 펫이 없거나 하루 한도를 채웠으면 null이에요. */
export function growByActivity(guildId: string, userId: string, kind: PetActivity, now = Date.now()): CareResult | null {
    const p = peekUser(guildId, userId).pet; if (!p) return null;
    const t = today(p, now), exp = kind === 'checkin' ? ACTIVITY_EXP.checkin : Math.min(ACTIVITY_EXP[kind], ACTIVITY_CAP - t.act);
    if (exp <= 0) return null;
    if (kind !== 'checkin') t.act += exp;
    const r = gain(guildId, userId, p, exp, now, 0); savePlaySoon(); return r;
}
export function petBoard(guildId: string, limit = 10, now = Date.now()) {
    return Object.entries(peekGuild(guildId)?.users || {}).filter(([, u]) => u.pet).sort((a, b) => b[1].pet!.exp - a[1].pet!.exp || a[1].pet!.bornAt - b[1].pet!.bornAt)
        .slice(0, limit).map(([id, u]) => ({ id, ...viewPet(u.pet!, now) }));
}
