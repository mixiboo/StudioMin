import { addPoints, funUser, kstDate } from './fun';
import { josa, peekUser } from './playData';
import { SPECIES, growPet, petOf, petsOf, setAway, teamOf, trainPet, type CareResult, type PetView } from './playPets';
import { GEAR, ITEMS, MIN_BATTLE_LEVEL, TACTICS, TRAITS, isTactic, type Tactic } from './petCatalog';
import { baseStats, fight, fighterOf, type Fighter, type FightResult } from './petBattle';
import { clubExp, petExp } from './petArena';
import { giveItem, notifyPets, peekPets, peekPlayer, player, priceOf, readyPet, savePets, spendEnergy, type AdvRecord, type Trip, myEffects, petPoints } from './petData';
import { BOSS_GEM, BOSS_HABIT, BOSS_HP, EVENTS, MATS, MOB_HABIT, RECIPES, REGIONS, REGION_HIT, REGION_IDS, REGION_POWER, STAGES, STAR_GIFTS, STAR_HP, TRIPS, TRIP_HOME, TRIP_RARITY, TRIP_SLOTS, clearPoints } from './petWorld';

// 모험(지도 깨기), 탐험(쉬는 펫 보내기), 만들기(재료로 장비 만들기). 전투 규칙은 petBattle.ts를 그대로 써요.

export const ADV_ENERGY = 2, BOSS_ENERGY = 3, ADV_EXP = { win: 80, lose: 40, bossWin: 160, bossLose: 70 };
const HOUR = 3_600_000, own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const emptyAdv = (): AdvRecord => ({ stars: {}, gifts: {}, mats: {}, trips: [], wins: 0, crafted: 0 });
export const advOf = (guildId: string, userId: string): AdvRecord => peekPlayer(guildId, userId).adv ?? emptyAdv();
const record = (guildId: string, userId: string): AdvRecord => player(guildId, userId).adv ??= emptyAdv();

// ── 지도 ──
export const starsIn = (a: AdvRecord, region: string) => (a.stars[region] ?? []).reduce((n, x) => n + x, 0);
export const isCleared = (a: AdvRecord, region: string) => (a.stars[region]?.[STAGES - 1] ?? 0) > 0;
export const clearedCount = (a: AdvRecord) => REGION_IDS.filter(r => isCleared(a, r)).length;
/** 앞 지역의 보스를 이기면 다음 지역이 열려요. */
export const isOpen = (a: AdvRecord, region: string) => { const i = REGION_IDS.indexOf(region); return i === 0 || (i > 0 && isCleared(a, REGION_IDS[i - 1])); };
/** 지금 도전할 수 있는 가장 높은 단계(1~10). 잠긴 지역이면 0이에요. */
export const topStage = (a: AdvRecord, region: string) => !isOpen(a, region) ? 0 : Math.min(STAGES, (a.stars[region]?.length ?? 0) + 1);
/** 지금 하던 지역: 열린 지역 가운데 가장 뒤 */
export const hereOf = (a: AdvRecord) => [...REGION_IDS].reverse().find(r => isOpen(a, r)) ?? REGION_IDS[0];
/** 오늘의 지역: 날마다 열린 지역을 차례로 돌아요. 여기서 이기면 재료를 2배로 받아요. */
export const todayRegion = (a: AdvRecord, now = Date.now()) => { const open = REGION_IDS.filter(r => isOpen(a, r)); return open[Math.floor(Date.parse(kstDate(now)) / (24 * HOUR)) % open.length]; };
export const stageLevel = (region: string, stage: number) => { const r = REGIONS[region]; return Math.round(r.from + (r.to - r.from) * (stage - 1) / (STAGES - 1)); };
export function stageFoe(region: string, stage: number): { foe: Fighter; main: Tactic; boss: boolean; hint: string } {
    const r = REGIONS[region], boss = stage === STAGES, m = boss ? r.boss : r.mobs[(stage - 1) % r.mobs.length], level = stageLevel(region, stage), s = baseStats(m.like, level), k = REGION_POWER[REGION_IDS.indexOf(region)], h = 1 + (k - 1) * REGION_HIT;
    return { main: m.main, boss, hint: boss ? r.boss.desc : `주로 ${TACTICS[m.main].emoji} ${TACTICS[m.main].name} 전술을 써요.`, foe: { name: m.name, emoji: m.emoji, level, skill: boss ? '온 힘을 다한 일격' : TRAITS[m.like].skill, hp: Math.round(s.hp * k * (boss ? BOSS_HP : 1)), atk: Math.round(s.atk * h), def: Math.round(s.def * h), spd: Math.round(s.spd), crit: s.crit } };
}
/** 상대가 낼 전술: 버릇대로 내거나, 가끔 다른 것을 내요. */
export function foeTactic(main: Tactic, habit: number, rng: () => number): Tactic { if (rng() < habit) return main; const rest = (Object.keys(TACTICS) as Tactic[]).filter(t => t !== main); return rest[rng() < 0.5 ? 0 : 1]; }

export interface AdvRound { me: number; hp: [number, number] }
/** 보스전: 팀 펫이 차례로 나와서 보스의 남은 체력을 이어서 깎아요. */
export function bossFight(team: Fighter[], boss: Fighter, ta: Tactic, tb: Tactic, rng: () => number = Math.random) {
    const rounds: AdvRound[] = [], left = team.map(f => f.hp); let hp = boss.hp, edge: 0 | 1 | null = null;
    for (let i = 0; i < team.length && hp > 0; i++) {
        while (left[i] > 0 && hp > 0) { const r = fight({ ...team[i], hp: left[i] }, { ...boss, hp }, ta, tb, rng); [left[i], hp] = r.hp; edge = r.edge; }
        rounds.push({ me: i, hp: [left[i], hp] });
    }
    return { win: hp <= 0, rounds, edge, ratio: left.reduce((a, b) => a + b, 0) / team.reduce((a, f) => a + f.hp, 0) };
}
export const starsFor = (ratio: number) => ratio >= STAR_HP[0] ? 3 : ratio >= STAR_HP[1] ? 2 : 1;
export interface AdvResult {
    region: string; stage: number; boss: boolean; me: Fighter[]; foe: Fighter; /** 보통 단계의 전투 기록 */ single: FightResult | null; rounds: AdvRound[]; tactics: [Tactic, Tactic]; edge: 0 | 1 | null;
    win: boolean; stars: number; /** 이 단계의 별이 늘었는지 */ better: boolean; first: boolean; today: boolean; points: number; mats: Record<string, number>; items: string[]; /** 새로 열린 지역 */ opened: string | null; care: CareResult;
}
const addMat = (a: AdvRecord, id: string, n: number, into?: Record<string, number>) => { if (n <= 0) return; a.mats[id] = (a.mats[id] || 0) + n; if (into) into[id] = (into[id] || 0) + n; };
export function checkRegion(region: unknown): string { if (typeof region !== 'string' || !own(REGIONS, region)) throw new Error('지역을 다시 골라 주세요.'); return region; }
export function adventure(guildId: string, userId: string, regionId: unknown, stage: number, tactic: unknown, now = Date.now(), rng: () => number = Math.random): AdvResult {
    const region = checkRegion(regionId), r = REGIONS[region], i = REGION_IDS.indexOf(region);
    if (!isTactic(tactic)) throw new Error('전술을 골라 주세요.');
    if (!Number.isInteger(stage) || stage < 1 || stage > STAGES) throw new Error('단계를 다시 골라 주세요.');
    const pet = readyPet(guildId, userId, now), before = advOf(guildId, userId);
    if (!isOpen(before, region)) throw new Error(`${r.name}, 아직 잠겨 있어요. 앞 지역의 보스를 이기면 열려요.`);
    if (stage > topStage(before, region)) throw new Error('앞 단계를 먼저 깨 주세요.');
    const { foe, main, boss } = stageFoe(region, stage), today = todayRegion(before, now) === region;
    spendEnergy(guildId, userId, boss ? BOSS_ENERGY : ADV_ENERGY, now);
    // 보스전에는 팀 펫도 함께 가요. 알은 빠져요.
    const team: PetView[] = boss ? teamOf(guildId, userId, now).filter(p => p.level >= MIN_BATTLE_LEVEL) : [pet], me = team.map(p => fighterOf(guildId, userId, p, now)), tb = foeTactic(main, boss ? BOSS_HABIT : MOB_HABIT, rng);
    let win: boolean, ratio: number, single: FightResult | null = null, rounds: AdvRound[] = [], edge: 0 | 1 | null;
    if (boss) { const f = bossFight(me, foe, tactic, tb, rng); ({ win, ratio, rounds, edge } = f); }
    else { single = fight(me[0], foe, tactic, tb, rng); win = single.win; edge = single.edge; ratio = single.hp[0] / single.max[0]; }
    const a = record(guildId, userId), list = a.stars[region] ??= [], old = list[stage - 1] ?? 0, stars = win ? starsFor(ratio) : 0, first = win && !old, mats: Record<string, number> = {}, items: string[] = []; let points = 0, opened: string | null = null;
    if (win) {
        a.wins++; const k = today ? 2 : 1;
        addMat(a, `${region}1`, (1 + (rng() < 0.5 ? 1 : 0) + (stars === 3 ? 1 : 0)) * k + (first ? 2 : 0), mats);
        if (boss) addMat(a, `${region}2`, first ? 2 : rng() < BOSS_GEM ? k : 0, mats);
        if (stars > old) list[stage - 1] = stars;
        if (first) { points = petPoints(guildId, userId, clearPoints(i, boss)); if (boss) { items.push(i < 3 ? 'box1' : 'box2'); opened = REGION_IDS[i + 1] ?? null; } }
        const sum = starsIn(a, region); for (const g of STAR_GIFTS.slice(a.gifts[region] ?? 0)) { if (sum < g.n) break; a.gifts[region] = (a.gifts[region] ?? 0) + 1; items.push(g.item); }
        for (const id of items) giveItem(guildId, userId, id);
    }
    clubExp(guildId, userId, win ? 3 : 1); savePets();
    if (points) addPoints(guildId, userId, points, `펫 모험: ${r.name} ${stage}단계`);
    const care = trainPet(guildId, userId, petExp(guildId, userId, boss ? (win ? ADV_EXP.bossWin : ADV_EXP.bossLose) : win ? ADV_EXP.win : ADV_EXP.lose, now), 2, now);
    if (first && boss) notifyPets(guildId, { title: `${r.emoji} ${r.name} 정복!`, text: `<@${userId}>님의 ${me.map(f => f.emoji).join('')} 펫이 **${foe.name}** 보스를 이겼어요. 다 함께 축하해 주세요!`, color: 0x8fd19e });
    return { region, stage, boss, me, foe, single, rounds, tactics: [tactic, tb], edge, win, stars, better: stars > old, first, today, points, mats, items, opened, care };
}
export function advBoard(guildId: string, limit = 10) {
    return Object.entries(peekPets(guildId).users).flatMap(([id, p]) => { const a = p.adv, pet = petOf(guildId, id); if (!a || !pet) return []; const stars = REGION_IDS.reduce((n, r) => n + starsIn(a, r), 0), here = [...REGION_IDS].reverse().find(r => a.stars[r]?.length); return stars && here ? [{ id, stars, region: here, stage: a.stars[here].length, emoji: pet.emoji, pet: pet.name }] : []; })
        .sort((a, b) => b.stars - a.stars || REGION_IDS.indexOf(b.region) - REGION_IDS.indexOf(a.region)).slice(0, limit);
}

// ── 탐험 ──
export const tripOf = (a: AdvRecord, species: string): Trip | null => a.trips.find(t => t.species === species) ?? null;
export const tripSlots = (a: AdvRecord) => 1 + TRIP_SLOTS.filter(n => clearedCount(a) >= n).length;
setAway((guildId, userId, species) => !!tripOf(advOf(guildId, userId), species));
/** 희귀도와 고향 때문에 재료를 더 찾는 비율(0.5면 50% 더) */
export const tripBonus = (species: string, region: string) => TRIP_RARITY[SPECIES[species]?.rarity ?? 0] + (REGIONS[region].home.includes(species) ? TRIP_HOME : 0);
export function canTrip(guildId: string, userId: string, now = Date.now()): PetView[] {
    const a = advOf(guildId, userId), team = new Set(peekUser(guildId, userId).team ?? []);
    return petsOf(guildId, userId, now).slice(1).filter(p => p.level >= MIN_BATTLE_LEVEL && !team.has(p.species) && !tripOf(a, p.species));
}
export function sendTrip(guildId: string, userId: string, species: unknown, regionId: unknown, hours: number, now = Date.now()): Trip & { name: string } {
    const region = checkRegion(regionId), a0 = advOf(guildId, userId), pets = petsOf(guildId, userId, now), pet = pets.find(p => p.species === species);
    if (!own(TRIPS, String(hours))) throw new Error('탐험 시간을 골라 주세요.');
    if (!pet) throw new Error('탐험 보낼 펫을 골라 주세요.');
    if (!isOpen(a0, region)) throw new Error('아직 잠긴 지역이에요. 앞 지역의 보스를 이기면 열려요.');
    if (tripOf(a0, pet.species)) throw new Error(`${josa(pet.name, '은', '는')} 이미 탐험 중이에요.`);
    if (pet === pets[0]) throw new Error('대표 펫은 탐험을 갈 수 없어요. 쉬는 펫을 골라 주세요.');
    if (peekUser(guildId, userId).team?.includes(pet.species)) throw new Error('팀에 있는 펫이에요. 먼저 팀에서 빼 주세요.');
    if (pet.level < MIN_BATTLE_LEVEL) throw new Error('알은 아직 탐험을 갈 수 없어요. 팀에 넣어 두면 대표 펫 경험치의 절반을 받아서 곧 태어나요.');
    if (a0.trips.length >= tripSlots(a0)) throw new Error(`한 번에 ${tripSlots(a0)}마리까지 보낼 수 있어요. 돌아온 펫을 먼저 맞아 주세요.`);
    const t: Trip = { species: pet.species, region, hours, at: now, until: now + hours * HOUR }; record(guildId, userId).trips.push(t); savePets();
    return { ...t, name: pet.name };
}
export interface TripResult { species: string; name: string; emoji: string; region: string; hours: number; mats: Record<string, number>; exp: number; level: number; leveled: boolean; event: string | null; points: number; item: string | null }
/** 돌아온 펫을 모두 맞아요. 돌아온 펫이 없으면 빈 목록이에요. */
export function claimTrips(guildId: string, userId: string, now = Date.now(), rng: () => number = Math.random): TripResult[] {
    if (!advOf(guildId, userId).trips.some(t => t.until <= now)) return [];
    const a = record(guildId, userId), done = a.trips.filter(t => t.until <= now), out: TripResult[] = [];
    // 먼저 목록에서 빼서, 중간에 멈춰도 두 번 받지 않게 해요.
    a.trips = a.trips.filter(t => t.until > now);
    for (const t of done) {
        const x = TRIPS[t.hours] ?? TRIPS[1], k = 1 + tripBonus(t.species, t.region) + myEffects(guildId, userId).mat / 100, mats: Record<string, number> = {}; let event: string | null = null, points = 0, item: string | null = null;
        const whole = (n: number) => Math.floor(n) + (rng() < n % 1 ? 1 : 0);
        addMat(a, `${t.region}1`, whole(x.mat * k), mats); if (rng() < x.gem * k) addMat(a, `${t.region}2`, 1, mats);
        if (rng() < x.event) {
            let w = rng() * EVENTS.reduce((n, e) => n + e.w, 0); const e = EVENTS.find(e => (w -= e.w) < 0) ?? EVENTS[0]; event = e.text;
            if (e.mat) addMat(a, `${t.region}1`, e.mat, mats); if (e.gem) addMat(a, `${t.region}2`, e.gem, mats);
            if (e.points) { points = petPoints(guildId, userId, e.points); addPoints(guildId, userId, points, '펫 탐험에서 받은 포인트'); } if (e.item) { item = e.item; giveItem(guildId, userId, item); }
        }
        const g = growPet(guildId, userId, t.species, petExp(guildId, userId, x.exp, now), now);
        out.push({ species: t.species, name: g?.pet.name ?? SPECIES[t.species]?.name ?? '펫', emoji: g?.pet.emoji ?? '🐾', region: t.region, hours: t.hours, mats, exp: g?.exp ?? 0, level: g?.pet.level ?? 0, leveled: g?.leveled ?? false, event, points, item });
    }
    savePets(); return out;
}
/** 도중에 불러들여요. 재료와 경험치는 받지 못해요. */
export function cancelTrip(guildId: string, userId: string, species: string, now = Date.now()) {
    const t = tripOf(advOf(guildId, userId), species); if (!t) throw new Error('탐험 중인 펫이 아니에요.');
    if (t.until <= now) throw new Error('이미 돌아왔어요! 맞이하기를 눌러 주세요.');
    const a = record(guildId, userId); a.trips = a.trips.filter(x => x.species !== species); savePets();
}
export function setTripDm(guildId: string, userId: string, on: boolean) { record(guildId, userId).dm = on; savePets(); return on; }
/** 돌아왔는데 아직 알려 주지 않은 탐험. 한 번 돌려준 것은 다시 나오지 않아요. */
export function dueTrips(guildId: string, now = Date.now()): { id: string; trips: Trip[] }[] {
    const out: { id: string; trips: Trip[] }[] = [];
    for (const [id, p] of Object.entries(peekPets(guildId).users)) { if (!p.adv?.dm) continue; const l = p.adv.trips.filter(t => t.until <= now && !t.told); if (l.length) { for (const t of l) t.told = true; out.push({ id, trips: l }); } }
    if (out.length) savePets(); return out;
}

// ── 만들기 ──
export function craftInfo(guildId: string, userId: string, id: string) {
    if (!own(RECIPES, id)) throw new Error('만들 것을 다시 골라 주세요.');
    const r = RECIPES[id], p = peekPlayer(guildId, userId), a = advOf(guildId, userId), points = r.points ? priceOf(guildId, r.points) : 0, have = r.kind === 'gear' && own(p.gear, r.id), g = GEAR[r.id];
    const cost = Object.entries(r.cost).map(([mat, need]) => ({ mat, need, have: a.mats[mat] || 0 }));
    return { ...r, recipe: id, name: r.kind === 'gear' ? g.name : ITEMS[r.id].name, cost, points, have, ok: !have && cost.every(c => c.have >= c.need) && funUser(guildId, userId).points >= points };
}
export function craft(guildId: string, userId: string, id: string) {
    const r = craftInfo(guildId, userId, id);
    if (r.have) throw new Error('이미 가지고 있는 장비예요.');
    const lack = r.cost.filter(c => c.have < c.need); if (lack.length) throw new Error(`재료가 모자라요. ${lack.map(c => `${MATS[c.mat].emoji} ${MATS[c.mat].name} ${c.need - c.have}개`).join(', ')} 더 필요해요.`);
    if (funUser(guildId, userId).points < r.points) throw new Error(`포인트가 모자라요. ${r.points.toLocaleString()}포인트가 필요해요.`);
    const p = player(guildId, userId), a = record(guildId, userId); let worn = false;
    for (const c of r.cost) if ((a.mats[c.mat] -= c.need) <= 0) delete a.mats[c.mat];
    if (r.kind === 'gear') { p.gear[r.id] = 0; const g = GEAR[r.id]; if (!p.equip[g.slot] && (petOf(guildId, userId)?.level ?? 0) >= g.level) { p.equip[g.slot] = r.id; worn = true; } } else giveItem(guildId, userId, r.id);
    a.crafted++; savePets(); if (r.points) addPoints(guildId, userId, -r.points, `펫 만들기: ${r.name}`);
    return { name: r.name, kind: r.kind, worn };
}
