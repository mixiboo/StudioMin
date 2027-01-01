import { addPoints, funUser, kstDate } from './fun';
import { josa, peekGuild, peekUser, playSettings, playUser, savePlay, savePlaySoon, type Pet, type PlayUser } from './playData';
import { findProfanity } from './profanity';

// 펫 키우기: 포인트로 먹이를 사서 주고, 놀아 주면 경험치가 올라 알 → 아기 → 어른 → 전설로 자라요.
// 배부름은 1시간에 2씩, 기분은 1시간에 1씩 내려가요. 돌보지 않아도 펫이 떠나지는 않아요.

/** rarity: 0 일반, 1 희귀, 2 영웅, 3 전설. 세기는 비슷하고 만나기 어려운 정도만 달라요. starter는 처음에 무료로 고를 수 있는 펫이에요. */
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export interface Species { name: string; baby: string; adult: string; rarity: 0 | 1 | 2 | 3; starter?: boolean; /** 이 계절에만 알에서 나와요 */ season?: Season }
export const SPECIES: Record<string, Species> = {
    dog: { name: '강아지', baby: '🐶', adult: '🐕', rarity: 0, starter: true },
    cat: { name: '고양이', baby: '🐱', adult: '🐈', rarity: 0, starter: true },
    rabbit: { name: '토끼', baby: '🐰', adult: '🐇', rarity: 0, starter: true },
    hamster: { name: '다람쥐', baby: '🐹', adult: '🐿️', rarity: 0, starter: true },
    penguin: { name: '펭귄', baby: '🐥', adult: '🐧', rarity: 0, starter: true },
    fox: { name: '여우', baby: '🦊', adult: '🦊', rarity: 0, starter: true },
    unicorn: { name: '유니콘', baby: '🐴', adult: '🦄', rarity: 0, starter: true },
    dragon: { name: '용', baby: '🐲', adult: '🐉', rarity: 0, starter: true },
    chick: { name: '병아리', baby: '🐤', adult: '🐓', rarity: 0 },
    pig: { name: '돼지', baby: '🐷', adult: '🐖', rarity: 0 },
    mouse: { name: '생쥐', baby: '🐭', adult: '🐁', rarity: 0 },
    frog: { name: '개구리', baby: '🐸', adult: '🐸', rarity: 0 },
    panda: { name: '판다', baby: '🐼', adult: '🐼', rarity: 1 },
    koala: { name: '코알라', baby: '🐨', adult: '🐨', rarity: 1 },
    bear: { name: '곰', baby: '🐻', adult: '🐻', rarity: 1 },
    duck: { name: '오리', baby: '🐣', adult: '🦆', rarity: 1 },
    turtle: { name: '거북이', baby: '🐢', adult: '🐢', rarity: 1 },
    hedgehog: { name: '고슴도치', baby: '🦔', adult: '🦔', rarity: 1 },
    sheep: { name: '양', baby: '🐑', adult: '🐏', rarity: 1 },
    monkey: { name: '원숭이', baby: '🐵', adult: '🐒', rarity: 1 },
    tiger: { name: '호랑이', baby: '🐯', adult: '🐅', rarity: 2 },
    lion: { name: '사자', baby: '🦁', adult: '🦁', rarity: 2 },
    wolf: { name: '늑대', baby: '🐺', adult: '🐺', rarity: 2 },
    owl: { name: '부엉이', baby: '🦉', adult: '🦉', rarity: 2 },
    dolphin: { name: '돌고래', baby: '🐬', adult: '🐬', rarity: 2 },
    shark: { name: '상어', baby: '🦈', adult: '🦈', rarity: 2 },
    peacock: { name: '공작', baby: '🦚', adult: '🦚', rarity: 3 },
    trex: { name: '티라노', baby: '🦕', adult: '🦖', rarity: 3 },
    whale: { name: '고래', baby: '🐳', adult: '🐋', rarity: 3 },
    ghost: { name: '꼬마 유령', baby: '👻', adult: '👻', rarity: 3 },
    // 계절 한정 펫: 그 계절에만 알에서 나와요. 한번 데려오면 계속 함께 살아요.
    butterfly: { name: '나비', baby: '🐛', adult: '🦋', rarity: 1, season: 'spring' },
    flamingo: { name: '홍학', baby: '🦩', adult: '🦩', rarity: 1, season: 'summer' },
    raccoon: { name: '너구리', baby: '🦝', adult: '🦝', rarity: 1, season: 'autumn' },
    snowman: { name: '꼬마 눈사람', baby: '⛄', adult: '⛄', rarity: 1, season: 'winter' },
};
export const SEASONS: Record<Season, string> = { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' };
/** 한국 시각으로 3~5월 봄, 6~8월 여름, 9~11월 가을, 12~2월 겨울 */
export const seasonOf = (now = Date.now()): Season => (['winter', 'spring', 'summer', 'autumn'] as const)[Math.floor((new Date(now + 9 * 3_600_000).getUTCMonth() + 1) % 12 / 3)];
/** 지금 알에서 나올 수 있는 종. 계절 펫은 제철에만 나오고, 다른 희귀 펫보다 두 배 잘 나와요. */
export const eggPool = (rarity: number, now = Date.now()) => Object.entries(SPECIES).filter(([, s]) => s.rarity === rarity && (!s.season || s.season === seasonOf(now))).flatMap(([id, s]) => s.season ? [id, id] : [id]);
export const STARTERS = Object.entries(SPECIES).filter(([, s]) => s.starter);
export const MAX_STARS = 5;
/** 팀 펫은 대표 펫이 받은 경험치의 절반을 함께 받아요. */
export const TEAM_SHARE = 0.5;
export const FOODS = {
    basic: { name: '사료', emoji: '🥣', full: 25, happy: 0, exp: 30, price: 'foodBasic' },
    snack: { name: '간식', emoji: '🍪', full: 15, happy: 20, exp: 70, price: 'foodSnack' },
    feast: { name: '특식', emoji: '🍖', full: 60, happy: 25, exp: 180, price: 'foodFeast' },
} as const;
export type Food = keyof typeof FOODS;
/** 놀아 주기는 3분마다 한 번 할 수 있어요. */
export const PLAY_COOLDOWN = 3 * 60_000;
/** 놀아 줄 때 받는 포인트와, 포인트를 받는 하루 횟수. 경험치는 횟수와 상관없이 늘 받아요. */
export const PLAY_POINTS = 10, PLAY_PAID = 10;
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
    return { species: c.species, rarity: SPECIES[c.species]?.rarity ?? 0, stars: c.stars ?? 0, speciesName: SPECIES[c.species]?.name ?? '펫', name: c.name, exp: c.exp, ...l, stage, stageName: STAGE_NAMES[stage], crown: STAGE_CROWNS[stage] ?? '', emoji: petEmoji(c.species, l.level),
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
    if (!Object.prototype.hasOwnProperty.call(SPECIES, species) || !SPECIES[species].starter) throw new Error('데려올 펫을 골라 주세요.');
    const nm = petName(guildId, name), u = playUser(guildId, userId);
    if (u.pet) throw new Error(`이미 ${josa(u.pet.name, '과', '와')} 함께 살고 있어요. 다른 펫은 알에서 만날 수 있어요.`);
    u.pet = { species, name: nm, exp: 0, full: 60, happy: 60, at: now, bornAt: now, fed: 0 };
    meet(u, species, now); savePlay();
    return viewPet(u.pet, now);
}
export function renamePet(guildId: string, userId: string, name: string) { const p = need(guildId, userId, userId); p.name = petName(guildId, name); savePlay(); return p.name; }
export function releasePet(guildId: string, userId: string) {
    const p = need(guildId, userId, userId), n = p.name, u = playUser(guildId, userId), i = Math.max(0, u.pets?.findIndex(x => !isAway(guildId, userId, x.species)) ?? 0), next = u.pets?.splice(i, 1)[0];
    meet(u, p.species, p.bornAt); delete u.pet;
    // 다른 펫이 있으면 그중 하나가 대표가 돼요.
    if (next) wake(u, next, p, Date.now());
    u.team = u.team?.filter(s => s !== u.pet?.species); savePlay(); return n;
}

// ── 여러 마리 키우기: 종류마다 한 마리, 대표 한 마리와 팀 두 마리 ──
type AwayCheck = (guildId: string, userId: string, species: string) => boolean;
let isAway: AwayCheck = () => false;
/** 탐험 간 펫인지 알려 줄 함수를 정해요(petAdventure.ts). 탐험 중에는 대표나 팀이 될 수 없어요. */
export function setAway(fn: AwayCheck) { isAway = fn; }
function mustBeHome(guildId: string, userId: string, p: Pet) { if (isAway(guildId, userId, p.species)) throw new Error(`${josa(p.name, '은', '는')} 지금 탐험 중이에요. 돌아온 뒤에 다시 해 주세요.`); }
function meet(u: PlayUser, species: string, now: number) { (u.dex ??= {})[species] ??= now; }
/** 쉬던 펫을 대표로 세워요. 하루 첫 돌봄과 놀기 간격은 펫을 바꿔도 이어져요. */
function wake(u: PlayUser, p: Pet, before: Pet | undefined, now: number) { p.at = now; if (before) { p.day = before.day; p.lastPlay = before.lastPlay; } u.pet = p; }
/** 대표를 맨 앞에 두고 가진 펫을 모두 보여 줘요. */
export function petsOf(guildId: string, userId: string, now = Date.now()): PetView[] {
    const u = peekUser(guildId, userId); return u.pet ? [viewPet(u.pet, now), ...(u.pets ?? []).map(p => viewPet(p, p.at))] : [];
}
export function dexOf(guildId: string, userId: string): string[] {
    const u = peekUser(guildId, userId); return Object.keys(SPECIES).filter(s => u.dex?.[s] || u.pet?.species === s || u.pets?.some(p => p.species === s));
}
/** 대표와 팀 두 마리 */
export function teamOf(guildId: string, userId: string, now = Date.now()): PetView[] {
    const team = peekUser(guildId, userId).team ?? [], [lead, ...rest] = petsOf(guildId, userId, now);
    return lead ? [lead, ...team.map(s => rest.find(p => p.species === s)).filter((p): p is PetView => !!p)] : [];
}
export function switchPet(guildId: string, userId: string, species: string, now = Date.now()): PetView {
    const p = need(guildId, userId, userId), u = playUser(guildId, userId), i = u.pets?.findIndex(x => x.species === species) ?? -1;
    if (p.species === species) throw new Error('이미 대표 펫이에요.');
    if (i < 0) throw new Error('가지고 있는 펫만 대표로 세울 수 있어요.');
    settle(p, now); const next = u.pets![i]; mustBeHome(guildId, userId, next); u.pets![i] = p; wake(u, next, p, now);
    // 팀에 있던 펫이 대표가 되면 그 자리에 전 대표가 들어가요.
    u.team = u.team?.map(s => (s === species ? p.species : s)); savePlay();
    return viewPet(next, now);
}
export function toggleTeam(guildId: string, userId: string, species: string): { name: string; on: boolean } {
    const p = need(guildId, userId, userId), u = playUser(guildId, userId), x = u.pets?.find(z => z.species === species), team = u.team ?? [];
    if (p.species === species) throw new Error('대표 펫은 늘 팀에 들어가 있어요.');
    if (!x) throw new Error('가지고 있는 펫만 팀에 넣을 수 있어요.');
    const on = !team.includes(species); if (on && team.length >= 2) throw new Error('팀은 대표까지 3마리예요. 먼저 한 마리를 빼 주세요.');
    if (on) mustBeHome(guildId, userId, x);
    u.team = on ? [...team, species] : team.filter(s => s !== species); savePlay();
    return { name: x.name, on };
}
/** 알에서 나온 펫을 받아요. 이미 있는 종류면 별이 오르고, 별이 가득이면 full이에요. */
export function receivePet(guildId: string, userId: string, species: string, now = Date.now()): { result: 'new' | 'star' | 'full'; stars: number } {
    const u = playUser(guildId, userId), have = u.pet?.species === species ? u.pet : u.pets?.find(p => p.species === species);
    meet(u, species, now);
    if (have) { const full = (have.stars ?? 0) >= MAX_STARS; if (!full) have.stars = (have.stars ?? 0) + 1; savePlay(); return { result: full ? 'full' : 'star', stars: have.stars! }; }
    const p: Pet = { species, name: SPECIES[species].name, exp: 0, full: 60, happy: 60, at: now, bornAt: now, fed: 0 };
    if (u.pet) (u.pets ??= []).push(p); else u.pet = p;
    savePlay(); return { result: 'new', stars: 0 };
}
function need(guildId: string, ownerId: string, userId: string) {
    const p = peekUser(guildId, ownerId).pet;
    if (!p) throw new Error(ownerId === userId ? '아직 펫이 없어요. /펫 입양 이나 대시보드에서 먼저 데려와 주세요!' : '그 멤버는 아직 펫을 키우지 않아요.');
    return p;
}

export interface CareResult { pet: PetView; exp: number; /** 하루 첫 돌봄 보너스로 더 받은 경험치 */ bonus: number; /** 첫날이라 2배로 받았는지 */ doubled: boolean; leveled: boolean; evolved: boolean; cost: number; /** 놀아 주고 받은 포인트 */ points?: number }
type LevelListener = (guildId: string, ownerId: string, level: number) => void;
let levelListener: LevelListener | null = null;
/** 펫 레벨이 오를 때 알려 줘요(레벨업 보상은 petRun.ts에서 줘요). */
export function onPetLevel(fn: LevelListener) { levelListener = fn; }
/** 펫마다 하루에 한 번 비우는 기록 */
function today(p: Pet, now: number) { const d = kstDate(now); return p.day?.d === d ? p.day : (p.day = { d, care: false, act: 0 }); }
type CareBonus = (guildId: string, userId: string) => number;
let extraCare: CareBonus = () => 0;
/** 첫 돌봄 보너스에 더 붙는 경험치를 정해요(petHouse.ts의 집 레벨). */
export function setCareBonus(fn: CareBonus) { extraCare = fn; }
export const firstCareExp = (guildId: string, userId: string) => FIRST_CARE_EXP + extraCare(guildId, userId);
/** 가구 효과(%): 밥 경험치, 밥값 할인, 놀아 주기 보상 */
type CarePerk = (guildId: string, userId: string) => { food: number; save: number; play: number };
let perk: CarePerk = () => ({ food: 0, save: 0, play: 0 });
export function setCarePerk(fn: CarePerk) { perk = fn; }
/** 할인까지 계산한 밥값. 밥값은 사 주는 사람의 가구 효과를 봐요. */
export const foodPrice = (guildId: string, userId: string, food: Food) => { const price = playSettings(guildId)[FOODS[food].price]; return price > 0 ? Math.max(1, Math.round(price * (1 - perk(guildId, userId).save / 100))) : 0; };
/** 내 펫 화면에 쓰는 정보. 첫 돌봄에 받을 경험치까지 담아요. */
export function myPet(guildId: string, userId: string) { const p = petOf(guildId, userId); return p && { ...p, careExp: firstCareExp(guildId, userId) }; }
/** 하루에 처음 돌보면 보너스를 줘요. */
function firstCare(guildId: string, userId: string, p: Pet, now: number) { const t = today(p, now); if (t.care) return 0; t.care = true; return firstCareExp(guildId, userId); }
function gain(guildId: string, ownerId: string, p: Pet, base: number, now: number, cost: number, bonus = 0): CareResult {
    const doubled = now - p.bornAt < FIRST_DAY, exp = Math.round(base * (doubled ? 2 : 1)) + bonus;
    const before = petLevel(p.exp).level; p.exp += exp;
    const u = peekUser(guildId, ownerId); for (const x of u.pets ?? []) if (u.team?.includes(x.species)) x.exp += Math.round((exp - bonus) * TEAM_SHARE);
    const after = petLevel(p.exp).level;
    if (after > before) try { levelListener?.(guildId, ownerId, after); } catch (e) { console.error('펫 레벨업 처리 실패:', (e as Error)?.message ?? e); }
    return { pet: viewPet(p, now), exp, bonus, doubled, leveled: after > before, evolved: petStage(after) !== petStage(before), cost };
}
/** 먹이 주기. userId가 포인트를 내고 ownerId의 펫이 먹어요(친구 펫에게도 줄 수 있어요). */
export function feedPet(guildId: string, userId: string, ownerId: string, food: Food, now = Date.now()): CareResult {
    if (!Object.prototype.hasOwnProperty.call(FOODS, food)) throw new Error('먹이를 골라 주세요.');
    const p = need(guildId, ownerId, userId), f = FOODS[food], price = foodPrice(guildId, userId, food);
    settle(p, now);
    if (p.full >= 95) throw new Error(`${josa(p.name, '은', '는')} 지금 배가 불러요. 조금 뒤에 다시 주세요.`);
    const have = funUser(guildId, userId).points;
    if (have < price) throw new Error(`포인트가 모자라요. ${josa(f.name, '은', '는')} ${price.toLocaleString()}포인트이고 지금 ${have.toLocaleString()}포인트가 있어요.`);
    if (price > 0) addPoints(guildId, userId, -price, `펫 ${f.name}: ${p.name}`);
    // 기분이 좋을 때 먹으면 경험치를 20% 더 받아요.
    const exp = Math.round(f.exp * (p.happy >= 70 ? 1.2 : 1) * (1 + perk(guildId, ownerId).food / 100));
    p.full = Math.min(100, p.full + f.full); p.happy = Math.min(100, p.happy + f.happy); p.fed++;
    if (ownerId !== userId) { const me = playUser(guildId, userId); me.helped = (me.helped || 0) + 1; }
    const r = gain(guildId, ownerId, p, exp, now, price, ownerId === userId ? firstCare(guildId, userId, p, now) : 0); savePlay(); return r;
}
export function playWithPet(guildId: string, userId: string, now = Date.now()): CareResult {
    const p = need(guildId, userId, userId); settle(p, now);
    const wait = (p.lastPlay || 0) + PLAY_COOLDOWN - now;
    if (wait > 0) { const s = Math.ceil(wait / 1000); throw new Error(`${josa(p.name, '은', '는')} 숨을 고르고 있어요. ${s >= 60 ? `${Math.floor(s / 60)}분 ` : ''}${s % 60 ? `${s % 60}초 ` : ''}뒤에 다시 놀 수 있어요.`); }
    if (p.full < 10) throw new Error(`${josa(p.name, '은', '는')} 배가 고파서 놀 힘이 없어요. 먼저 밥을 주세요.`);
    p.lastPlay = now; p.happy = Math.min(100, p.happy + 25); p.full = Math.max(0, p.full - 3);
    const k = 1 + perk(guildId, userId).play / 100, t = today(p, now), n = t.play = (t.play ?? 0) + 1, points = n <= PLAY_PAID ? Math.round(PLAY_POINTS * k) : 0;
    const r = gain(guildId, userId, p, Math.round(PLAY_EXP * k), now, 0, firstCare(guildId, userId, p, now)); savePlay();
    if (points) addPoints(guildId, userId, points, `펫과 놀기: ${p.name}`);
    return { ...r, points };
}
/** 대결·레이드·미니게임으로 경험치를 줘요. 움직인 만큼 배가 조금 고파져요. */
export function trainPet(guildId: string, userId: string, exp: number, hunger = 0, now = Date.now()): CareResult {
    const p = need(guildId, userId, userId); settle(p, now); p.full = Math.max(0, p.full - hunger);
    const r = gain(guildId, userId, p, exp, now, 0); savePlay(); return r;
}
/** 쉬는 펫이 탐험에서 받은 경험치를 줘요. 그 사이 대표가 됐으면 대표 펫으로 줘요. 이제 없는 펫이면 null이에요. */
export function growPet(guildId: string, userId: string, species: string, exp: number, now = Date.now()): { pet: PetView; exp: number; leveled: boolean } | null {
    const u = peekUser(guildId, userId); if (u.pet?.species === species) return trainPet(guildId, userId, exp, 0, now);
    const p = u.pets?.find(x => x.species === species); if (!p) return null;
    const before = petLevel(p.exp).level; p.exp += exp; savePlay(); return { pet: viewPet(p, p.at), exp, leveled: petLevel(p.exp).level > before };
}
/** 채팅·음성방·출석·게임을 하면 펫도 조금씩 자라요. 배부름은 줄지 않아요. 펫이 없거나 하루 한도를 채웠으면 null이에요. */
export function growByActivity(guildId: string, userId: string, kind: PetActivity, now = Date.now()): CareResult | null {
    const p = peekUser(guildId, userId).pet; if (!p) return null;
    const t = today(p, now), exp = kind === 'checkin' ? ACTIVITY_EXP.checkin : Math.min(ACTIVITY_EXP[kind], ACTIVITY_CAP - t.act);
    if (exp <= 0) return null;
    if (kind !== 'checkin') t.act += exp;
    const r = gain(guildId, userId, p, exp, now, 0); savePlaySoon(); return r;
}
/** 레벨 순위. 여러 마리를 키우면 가장 많이 자란 펫으로 겨루고, 배부름은 밥을 먹는 대표 펫 것을 보여 줘요. */
export function petBoard(guildId: string, limit = 10, now = Date.now()) {
    return Object.entries(peekGuild(guildId)?.users || {}).flatMap(([id, u]) => (u.pet ? [{ id, lead: u.pet, best: (u.pets ?? []).reduce((a, b) => (b.exp > a.exp ? b : a), u.pet) }] : []))
        .sort((a, b) => b.best.exp - a.best.exp || a.best.bornAt - b.best.bornAt).slice(0, limit)
        .map(({ id, lead, best }) => ({ id, ...viewPet(best, best === lead ? now : best.at), full: viewPet(lead, now).full }));
}
