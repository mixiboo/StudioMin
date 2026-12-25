import { funUser } from './fun';
import { FOODS, foodPrice, petOf, teamOf, type CareResult, type PetView } from './playPets';
import { doFeed, doPlayPet } from './playRun';
import { GEAR, ITEMS, MIN_BATTLE_LEVEL, SLOTS, TACTICS, type Slot, type Tactic } from './petCatalog';
import { fight, fighterOf, myFighter, powerOf, type Fighter } from './petBattle';
import { energyOf, myEffects, peekPlayer, player, savePets, settleEnergy } from './petData';
import { ADV_ENERGY, BOSS_ENERGY, adventure, advOf, bossFight, claimTrips, foeTactic, hereOf, isOpen, stageFoe, todayRegion, topStage, type AdvResult, type TripResult } from './petAdventure';
import { MOB_HABIT, BOSS_HABIT, REGION_IDS, STAGES } from './petWorld';
import { hasHouseItem, ownedHouseItems, placedOf } from './petHouse';
import { HOUSE_ITEMS, SPOTS, WEAR_SPOTS, type AnySpot } from './petHouseItems';
import { effectsOf, itemEffect } from './petEffects';
import { currentRaid, PVP_ENERGY } from './petArena';

// 쉽게 키우고 쉽게 싸우기: 버튼 한 번으로 돌보고, 장비와 옷을 골라 주고, 이길 만한 상대를 찾아 줘요.
// 규칙은 새로 만들지 않고, 원래 있던 밥 주기·모험 함수를 차례로 불러요.

// ── 한 번에 돌보기 ──
/** 밥은 이만큼 배부를 때까지만 줘요. */
export const CARE_FULL = 70;
export interface CarePlan { meals: number; cost: number; play: boolean; trips: number; /** 할 일이 하나라도 있는지 */ any: boolean }
/** 지금 돌보면 무엇을 하는지 미리 알려 줘요. 버튼에 드는 포인트를 적을 때 써요. */
export function carePlan(guildId: string, userId: string, now = Date.now()): CarePlan {
    const p = petOf(guildId, userId, now); if (!p) return { meals: 0, cost: 0, play: false, trips: 0, any: false };
    const price = foodPrice(guildId, userId, 'basic'), have = funUser(guildId, userId).points, want = Math.max(0, Math.ceil((CARE_FULL - p.full) / FOODS.basic.full));
    const meals = price > 0 ? Math.min(want, Math.floor(have / price)) : want, play = p.playAt <= now && (p.full >= 10 || meals > 0), trips = advOf(guildId, userId).trips.filter(t => t.until <= now).length;
    return { meals, cost: meals * price, play, trips, any: meals > 0 || play || trips > 0 };
}
export interface CareAll { pet: PetView; meals: number; played: boolean; exp: number; points: number; cost: number; leveled: boolean; evolved: boolean; trips: TripResult[] }
/** 배고프면 사료를 주고, 놀아 주고, 돌아온 탐험을 맞이해요. */
export function careAll(guildId: string, userId: string): CareAll {
    if (!petOf(guildId, userId)) throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!');
    const plan = carePlan(guildId, userId), out: CareAll = { pet: petOf(guildId, userId)!, meals: 0, played: false, exp: 0, points: 0, cost: 0, leveled: false, evolved: false, trips: [] };
    if (!plan.any) throw new Error(out.pet.full < CARE_FULL ? '사료를 살 포인트가 모자라요. 출석이나 미니게임, 대결로 포인트를 모아 보세요.' : '지금은 돌볼 것이 없어요. 배도 부르고 방금 놀았어요. 모험을 떠나 볼까요?');
    const add = (r: CareResult) => { out.exp += r.exp; out.points += r.points ?? 0; out.cost += r.cost; out.leveled ||= r.leveled; out.evolved ||= r.evolved; };
    for (let i = 0; i < plan.meals; i++) { add(doFeed(guildId, userId, userId, 'basic')); out.meals++; }
    if (plan.play) { add(doPlayPet(guildId, userId)); out.played = true; }
    if (plan.trips) out.trips = claimTrips(guildId, userId);
    out.pet = petOf(guildId, userId)!; return out;
}

// ── 자동으로 골라 주기 ──
const slots = Object.keys(SLOTS) as Slot[];
/** 가진 장비 가운데 전투력이 가장 높아지는 조합을 껴요. 세트 효과까지 계산해요. 바뀐 장비 이름을 돌려줘요. */
export function autoEquip(guildId: string, userId: string): { names: string[]; before: number; after: number } {
    const pet = petOf(guildId, userId); if (!pet) throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!');
    const p = player(guildId, userId), old = { ...p.equip }, before = powerOf(myFighter(guildId, userId)!), can = slots.map(s => [undefined, ...Object.keys(p.gear).filter(id => GEAR[id]?.slot === s && pet.level >= GEAR[id].level)]);
    let best = { ...old }, top = before;
    const wear = (ids: (string | undefined)[]) => Object.fromEntries(slots.flatMap((s, i) => (ids[i] ? [[s, ids[i]!]] : []))) as Partial<Record<Slot, string>>;
    const go = (i: number, ids: (string | undefined)[]) => {
        if (i < slots.length) { for (const id of can[i]) go(i + 1, [...ids, id]); return; }
        p.equip = wear(ids); const n = powerOf(myFighter(guildId, userId)!); if (n > top) { top = n; best = p.equip; }
    };
    try { go(0, []); } finally { p.equip = best; }
    const names = slots.filter(s => best[s] && best[s] !== old[s]).map(s => GEAR[best[s]!].name); if (names.length) savePets();
    return { names, before, after: top };
}
/** 가진 옷 가운데 전투력이 가장 높아지는 것을 입히고, 방의 빈 자리에는 효과가 큰 가구를 놓아요. 이미 놓은 가구는 그대로 둬요. */
export function autoDress(guildId: string, userId: string, now = Date.now()): { clothes: string[]; furniture: string[] } {
    if (!petOf(guildId, userId)) throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!');
    const h = (player(guildId, userId).house ??= { items: {}, place: {}, hearts: 0, book: [], gifts: [] }), owned = ownedHouseItems(guildId, userId), clothes: string[] = [], furniture: string[] = [];
    settleEnergy(guildId, userId, now);
    const power = () => powerOf(myFighter(guildId, userId)!);
    // 레벨이 낮으면 효과가 반올림돼 전투력이 그대로일 수 있어서, 빈자리에는 같은 전투력이라도 입혀요.
    // 자리마다 가장 나은 옷을 고르기를 두 번 해서, 한도 때문에 겹치는 것도 피해요.
    const first = { ...h.place };
    for (let round = 0; round < 2; round++) for (const s of WEAR_SPOTS) {
        let best = h.place[s], top = power();
        for (const id of owned) if (HOUSE_ITEMS[id].kind === SPOTS[s].kind) { h.place[s] = id; const n = power(); if (n > top || (!best && n === top)) { top = n; best = id; } }
        if (best) h.place[s] = best; else delete h.place[s];
    }
    for (const s of WEAR_SPOTS) if (h.place[s] && h.place[s] !== first[s]) clothes.push(HOUSE_ITEMS[h.place[s]].name);
    const now2 = placedOf(guildId, userId), used = new Set(Object.values(now2));
    for (const s of Object.keys(SPOTS) as AnySpot[]) {
        if (SPOTS[s].wear || now2[s]) continue;
        const sum = effectsOf(h), id = owned.filter(x => HOUSE_ITEMS[x].kind === SPOTS[s].kind && !used.has(x) && hasHouseItem(guildId, userId, x)).sort((a, b) => gain(b, sum) - gain(a, sum))[0];
        if (id) { h.place[s] = id; used.add(id); furniture.push(HOUSE_ITEMS[id].name); }
    }
    savePets(); return { clothes, furniture };
}
/** 이미 많이 받은 효과보다 아직 없는 효과를 먼저 골라요. */
const gain = (id: string, sum: ReturnType<typeof effectsOf>) => { const e = itemEffect(id); return e ? e.value / (1 + sum[e.kind]) : 0; };

// ── 이길 만한 상대 찾기 ──
/** 상대 전술을 이기는 전술 */
export const counterOf = (t: Tactic) => (Object.keys(TACTICS) as Tactic[]).find(k => TACTICS[k].beats === t)!;
/** 늘 같은 답이 나오는 난수. 화면을 다시 열어도 예상 승률이 흔들리지 않아요. */
function seeded(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const TRIES = 80;
export interface Pick { region: string; stage: number; boss: boolean; name: string; emoji: string; level: number; power: number; /** 예상 승률 0~1 */ chance: number; cost: number; /** 아직 못 깬 단계인지 */ fresh: boolean; /** 자동으로 낼 전술. 보스는 약점을 알려 주지 않으려고 비워 둬요. */ tactic: Tactic | null }
/** 이 단계를 자동으로 싸웠을 때의 예상 승률. 보스는 어떤 전술이 좋은지 모르는 채로 계산해요. */
function chanceOf(me: Fighter, team: Fighter[], region: string, stage: number) {
    const { foe, main, boss } = stageFoe(region, stage), rng = seeded(stage * 97 + REGION_IDS.indexOf(region) * 1009), all = Object.keys(TACTICS) as Tactic[]; let win = 0;
    for (let i = 0; i < TRIES; i++) win += Number(boss ? bossFight(team, foe, all[i % 3], foeTactic(main, BOSS_HABIT, rng), rng).win : fight(me, foe, counterOf(main), foeTactic(main, MOB_HABIT, rng), rng).win);
    return win / TRIES;
}
export const GOOD_CHANCE = 0.55;
/** 지금 도전하기 좋은 모험 단계를 골라요. 새 단계가 할 만하면 새 단계를, 아니면 확실히 이길 수 있는 곳을 골라요. */
export function pickStage(guildId: string, userId: string, now = Date.now()): Pick | null {
    const pet = petOf(guildId, userId, now); if (!pet || pet.level < MIN_BATTLE_LEVEL) return null;
    const a = advOf(guildId, userId), me = fighterOf(guildId, userId, pet, now), team = teamOf(guildId, userId, now).filter(p => p.level >= MIN_BATTLE_LEVEL).map(p => fighterOf(guildId, userId, p, now));
    const make = (region: string, stage: number, chance = chanceOf(me, team, region, stage)): Pick => { const { foe, main, boss } = stageFoe(region, stage); return { region, stage, boss, name: foe.name, emoji: foe.emoji, level: foe.level, power: powerOf(foe), chance, cost: boss ? BOSS_ENERGY : ADV_ENERGY, fresh: !a.stars[region]?.[stage - 1], tactic: boss ? null : counterOf(main) }; };
    const here = hereOf(a), next = topStage(a, here), fresh = !a.stars[here]?.[next - 1] ? make(here, next) : null;
    if (fresh && fresh.chance >= GOOD_CHANCE) return fresh;
    // 새 단계가 아직 어려우면: 오늘의 지역(재료 2배)부터, 넉넉히 이길 수 있는 가장 높은 단계
    let best: Pick | null = null; const today = todayRegion(a, now);
    for (const r of [today, ...[...REGION_IDS].reverse().filter(x => x !== today && isOpen(a, x))]) for (let n = Math.min(STAGES - 1, a.stars[r]?.length ?? 0); n >= 1; n--) {
        const x = make(r, n); if (x.chance >= 0.8) return x; if (!best || x.chance > best.chance) best = x;
    }
    return best && (!fresh || best.chance > fresh.chance) ? best : fresh;
}
/** 아무 전술이나 골라요. 보스와 사람의 전술은 숨겨져 있어서, 자동으로 싸울 때도 답을 알려 주지 않아요. */
export const anyTactic = (rng: () => number = Math.random): Tactic => (Object.keys(TACTICS) as Tactic[])[Math.floor(rng() * 3)];

// ── 쉬운 전투 ──
export const EASY_MAX = 6;
export interface EasyRun { fights: AdvResult[]; wins: number; exp: number; points: number; mats: Record<string, number>; items: string[]; stars: number; stop: 'done' | 'energy' | 'lose'; leveled: boolean; pet: PetView }
/** 추천 단계를 자동으로 싸워요. times가 1보다 크면 기력이 떨어지거나 질 때까지(최대 6번) 이어서 싸워요. */
export function easyBattle(guildId: string, userId: string, times = 1, now = Date.now(), rng: () => number = Math.random): EasyRun {
    if (!petOf(guildId, userId, now)) throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!');
    if (!pickStage(guildId, userId, now)) throw new Error(`아직 알이에요. 레벨 ${MIN_BATTLE_LEVEL}이 되면 싸울 수 있어요. 먼저 돌봐 주세요!`);
    const max = Math.max(1, Math.min(EASY_MAX, Math.floor(times) || 1)), out: EasyRun = { fights: [], wins: 0, exp: 0, points: 0, mats: {}, items: [], stars: 0, stop: 'done', leveled: false, pet: petOf(guildId, userId, now)! };
    while (out.fights.length < max) {
        const p = pickStage(guildId, userId, now)!;
        if (out.fights.length && energyOf(guildId, userId, now).value < p.cost) { out.stop = 'energy'; break; }
        const r = adventure(guildId, userId, p.region, p.stage, p.tactic ?? anyTactic(rng), now, rng); // 첫 판에 기력이 모자라면 여기서 알려 줘요.
        out.fights.push(r); out.exp += r.care.exp; out.points += r.points; out.items.push(...r.items); out.leveled ||= r.care.leveled; out.stars += r.stars;
        for (const [k, n] of Object.entries(r.mats)) out.mats[k] = (out.mats[k] || 0) + n;
        if (!r.win) { out.stop = 'lose'; break; } out.wins++;
    }
    out.pet = petOf(guildId, userId, now)!; return out;
}

// ── 다음에 할 일 ──
export type StepId = 'adopt' | 'care' | 'trip' | 'raid' | 'fight' | 'gear' | 'egg' | 'points' | 'rest';
export interface Step { id: StepId; emoji: string; text: string; button: string }
/** 지금 하면 가장 좋은 일 하나를 골라 줘요. */
export function nextStep(guildId: string, userId: string, now = Date.now()): Step {
    const p = petOf(guildId, userId, now); if (!p) return { id: 'adopt', emoji: '🥚', text: '무료로 펫 한 마리를 데려올 수 있어요.', button: '펫 데려오기' };
    const plan = carePlan(guildId, userId, now), me = peekPlayer(guildId, userId), egg = p.level < MIN_BATTLE_LEVEL;
    if (plan.trips) return { id: 'care', emoji: '🎉', text: '탐험 간 펫이 돌아왔어요. 맞이해 주세요!', button: '맞이하고 돌보기' };
    if (p.full < 30 && !plan.meals) return { id: 'points', emoji: '💰', text: '배가 고픈데 사료를 살 포인트가 모자라요. 출석이나 미니게임으로 모아 보세요.', button: '미니게임 하기' };
    if (plan.meals && p.full < 50) return { id: 'care', emoji: '🥣', text: '배가 고파요. 밥을 주면 싸울 힘이 나요.', button: '한 번에 돌보기' };
    if (p.firstCare && plan.any) return { id: 'care', emoji: '💛', text: '오늘 첫 돌봄을 하면 경험치를 더 받아요.', button: '한 번에 돌보기' };
    if (me.items.egg1 || me.items.egg2) return { id: 'egg', emoji: '🥚', text: '아직 안 연 펫 알이 있어요. 새 친구를 만나 보세요!', button: '알 열러 가기' };
    if (egg) return plan.play ? { id: 'care', emoji: '🧶', text: '레벨 3이 되면 알에서 태어나요. 놀아 줘 볼까요?', button: '한 번에 돌보기' } : { id: 'points', emoji: '🎮', text: '레벨 3이 되면 알에서 태어나요. 미니게임이 가장 빨라요.', button: '미니게임 하기' };
    const e = energyOf(guildId, userId, now), raid = currentRaid(guildId, now);
    if (raid && !raid.hits[userId] && e.value >= 2) return { id: 'raid', emoji: '🐲', text: '레이드 보스가 나타났어요. 한 번만 도전해도 보상을 받아요.', button: '레이드 가기' };
    if (e.value >= ADV_ENERGY) return { id: 'fight', emoji: '⚡', text: `기력이 ${e.value} 있어요. 이길 만한 상대를 골라 뒀어요.`, button: '쉬운 전투' };
    if (plan.play) return { id: 'care', emoji: '🧶', text: '놀아 줄 수 있어요. 경험치를 받아요.', button: '한 번에 돌보기' };
    return { id: 'rest', emoji: '🌙', text: '펫이 쉬고 있어요. 기력이 차는 동안 집을 꾸미거나 놀러 가 보세요.', button: '펫 집 가기' };
}
/** 화면에 보여 줄 쉬운 전투 정보 */
export function easyInfo(guildId: string, userId: string, now = Date.now()) {
    const f = myFighter(guildId, userId, now), pick = pickStage(guildId, userId, now), e = energyOf(guildId, userId, now);
    return { power: f ? powerOf(f) : 0, pick, energy: e, runs: pick ? Math.min(EASY_MAX, Math.floor(e.value / pick.cost)) : 0, duelCost: PVP_ENERGY, effects: myEffects(guildId, userId) };
}
export const chanceText = (n: number) => (n >= 0.85 ? '아주 쉬워요' : n >= 0.65 ? '이길 만해요' : n >= 0.45 ? '비슷해요' : '어려워요');
export const itemNames = (ids: string[]) => ids.map(id => `${ITEMS[id].emoji} ${ITEMS[id].name}`).join(' · ');
