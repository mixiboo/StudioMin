"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.itemNames = exports.chanceText = exports.EASY_MAX = exports.anyTactic = exports.GOOD_CHANCE = exports.counterOf = exports.CARE_FULL = void 0;
exports.carePlan = carePlan;
exports.careAll = careAll;
exports.autoEquip = autoEquip;
exports.autoDress = autoDress;
exports.pickStage = pickStage;
exports.easyBattle = easyBattle;
exports.nextStep = nextStep;
exports.easyInfo = easyInfo;
const fun_1 = require("./fun");
const playPets_1 = require("./playPets");
const playRun_1 = require("./playRun");
const petCatalog_1 = require("./petCatalog");
const petBattle_1 = require("./petBattle");
const petData_1 = require("./petData");
const petAdventure_1 = require("./petAdventure");
const petWorld_1 = require("./petWorld");
const petHouse_1 = require("./petHouse");
const petHouseItems_1 = require("./petHouseItems");
const petEffects_1 = require("./petEffects");
const petArena_1 = require("./petArena");
exports.CARE_FULL = 70;
function carePlan(guildId, userId, now = Date.now()) {
    const p = (0, playPets_1.petOf)(guildId, userId, now);
    if (!p)
        return { meals: 0, cost: 0, play: false, trips: 0, any: false };
    const price = (0, playPets_1.foodPrice)(guildId, userId, 'basic'), have = (0, fun_1.funUser)(guildId, userId).points, want = Math.max(0, Math.ceil((exports.CARE_FULL - p.full) / playPets_1.FOODS.basic.full));
    const meals = price > 0 ? Math.min(want, Math.floor(have / price)) : want, play = p.playAt <= now && (p.full >= 10 || meals > 0), trips = (0, petAdventure_1.advOf)(guildId, userId).trips.filter(t => t.until <= now).length;
    return { meals, cost: meals * price, play, trips, any: meals > 0 || play || trips > 0 };
}
function careAll(guildId, userId) {
    if (!(0, playPets_1.petOf)(guildId, userId))
        throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!');
    const plan = carePlan(guildId, userId), out = { pet: (0, playPets_1.petOf)(guildId, userId), meals: 0, played: false, exp: 0, points: 0, cost: 0, leveled: false, evolved: false, trips: [] };
    if (!plan.any)
        throw new Error(out.pet.full < exports.CARE_FULL ? '사료를 살 포인트가 모자라요. 출석이나 미니게임, 대결로 포인트를 모아 보세요.' : '지금은 돌볼 것이 없어요. 배도 부르고 방금 놀았어요. 모험을 떠나 볼까요?');
    const add = (r) => { out.exp += r.exp; out.points += r.points ?? 0; out.cost += r.cost; out.leveled || (out.leveled = r.leveled); out.evolved || (out.evolved = r.evolved); };
    for (let i = 0; i < plan.meals; i++) {
        add((0, playRun_1.doFeed)(guildId, userId, userId, 'basic'));
        out.meals++;
    }
    if (plan.play) {
        add((0, playRun_1.doPlayPet)(guildId, userId));
        out.played = true;
    }
    if (plan.trips)
        out.trips = (0, petAdventure_1.claimTrips)(guildId, userId);
    out.pet = (0, playPets_1.petOf)(guildId, userId);
    return out;
}
const slots = Object.keys(petCatalog_1.SLOTS);
function autoEquip(guildId, userId) {
    const pet = (0, playPets_1.petOf)(guildId, userId);
    if (!pet)
        throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!');
    const p = (0, petData_1.player)(guildId, userId), old = { ...p.equip }, before = (0, petBattle_1.powerOf)((0, petBattle_1.myFighter)(guildId, userId)), can = slots.map(s => [undefined, ...Object.keys(p.gear).filter(id => petCatalog_1.GEAR[id]?.slot === s && pet.level >= petCatalog_1.GEAR[id].level)]);
    let best = { ...old }, top = before;
    const wear = (ids) => Object.fromEntries(slots.flatMap((s, i) => (ids[i] ? [[s, ids[i]]] : [])));
    const go = (i, ids) => {
        if (i < slots.length) {
            for (const id of can[i])
                go(i + 1, [...ids, id]);
            return;
        }
        p.equip = wear(ids);
        const n = (0, petBattle_1.powerOf)((0, petBattle_1.myFighter)(guildId, userId));
        if (n > top) {
            top = n;
            best = p.equip;
        }
    };
    try {
        go(0, []);
    }
    finally {
        p.equip = best;
    }
    const names = slots.filter(s => best[s] && best[s] !== old[s]).map(s => petCatalog_1.GEAR[best[s]].name);
    if (names.length)
        (0, petData_1.savePets)();
    return { names, before, after: top };
}
function autoDress(guildId, userId, now = Date.now()) {
    var _a;
    if (!(0, playPets_1.petOf)(guildId, userId))
        throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!');
    const h = ((_a = (0, petData_1.player)(guildId, userId)).house ?? (_a.house = { items: {}, place: {}, hearts: 0, book: [], gifts: [] })), owned = (0, petHouse_1.ownedHouseItems)(guildId, userId), clothes = [], furniture = [];
    (0, petData_1.settleEnergy)(guildId, userId, now);
    const power = () => (0, petBattle_1.powerOf)((0, petBattle_1.myFighter)(guildId, userId));
    const first = { ...h.place };
    for (let round = 0; round < 2; round++)
        for (const s of petHouseItems_1.WEAR_SPOTS) {
            let best = h.place[s], top = power();
            for (const id of owned)
                if (petHouseItems_1.HOUSE_ITEMS[id].kind === petHouseItems_1.SPOTS[s].kind) {
                    h.place[s] = id;
                    const n = power();
                    if (n > top || (!best && n === top)) {
                        top = n;
                        best = id;
                    }
                }
            if (best)
                h.place[s] = best;
            else
                delete h.place[s];
        }
    for (const s of petHouseItems_1.WEAR_SPOTS)
        if (h.place[s] && h.place[s] !== first[s])
            clothes.push(petHouseItems_1.HOUSE_ITEMS[h.place[s]].name);
    const now2 = (0, petHouse_1.placedOf)(guildId, userId), used = new Set(Object.values(now2));
    for (const s of Object.keys(petHouseItems_1.SPOTS)) {
        if (petHouseItems_1.SPOTS[s].wear || now2[s])
            continue;
        const sum = (0, petEffects_1.effectsOf)(h), id = owned.filter(x => petHouseItems_1.HOUSE_ITEMS[x].kind === petHouseItems_1.SPOTS[s].kind && !used.has(x) && (0, petHouse_1.hasHouseItem)(guildId, userId, x)).sort((a, b) => gain(b, sum) - gain(a, sum))[0];
        if (id) {
            h.place[s] = id;
            used.add(id);
            furniture.push(petHouseItems_1.HOUSE_ITEMS[id].name);
        }
    }
    (0, petData_1.savePets)();
    return { clothes, furniture };
}
const gain = (id, sum) => { const e = (0, petEffects_1.itemEffect)(id); return e ? e.value / (1 + sum[e.kind]) : 0; };
const counterOf = (t) => Object.keys(petCatalog_1.TACTICS).find(k => petCatalog_1.TACTICS[k].beats === t);
exports.counterOf = counterOf;
function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const TRIES = 80;
function chanceOf(me, team, region, stage) {
    const { foe, main, boss } = (0, petAdventure_1.stageFoe)(region, stage), rng = seeded(stage * 97 + petWorld_1.REGION_IDS.indexOf(region) * 1009), all = Object.keys(petCatalog_1.TACTICS);
    let win = 0;
    for (let i = 0; i < TRIES; i++)
        win += Number(boss ? (0, petAdventure_1.bossFight)(team, foe, all[i % 3], (0, petAdventure_1.foeTactic)(main, petWorld_1.BOSS_HABIT, rng), rng).win : (0, petBattle_1.fight)(me, foe, (0, exports.counterOf)(main), (0, petAdventure_1.foeTactic)(main, petWorld_1.MOB_HABIT, rng), rng).win);
    return win / TRIES;
}
exports.GOOD_CHANCE = 0.55;
function pickStage(guildId, userId, now = Date.now()) {
    const pet = (0, playPets_1.petOf)(guildId, userId, now);
    if (!pet || pet.level < petCatalog_1.MIN_BATTLE_LEVEL)
        return null;
    const a = (0, petAdventure_1.advOf)(guildId, userId), me = (0, petBattle_1.fighterOf)(guildId, userId, pet, now), team = (0, playPets_1.teamOf)(guildId, userId, now).filter(p => p.level >= petCatalog_1.MIN_BATTLE_LEVEL).map(p => (0, petBattle_1.fighterOf)(guildId, userId, p, now));
    const make = (region, stage, chance = chanceOf(me, team, region, stage)) => { const { foe, main, boss } = (0, petAdventure_1.stageFoe)(region, stage); return { region, stage, boss, name: foe.name, emoji: foe.emoji, level: foe.level, power: (0, petBattle_1.powerOf)(foe), chance, cost: boss ? petAdventure_1.BOSS_ENERGY : petAdventure_1.ADV_ENERGY, fresh: !a.stars[region]?.[stage - 1], tactic: boss ? null : (0, exports.counterOf)(main) }; };
    const here = (0, petAdventure_1.hereOf)(a), next = (0, petAdventure_1.topStage)(a, here), fresh = !a.stars[here]?.[next - 1] ? make(here, next) : null;
    if (fresh && fresh.chance >= exports.GOOD_CHANCE)
        return fresh;
    let best = null;
    const today = (0, petAdventure_1.todayRegion)(a, now);
    for (const r of [today, ...[...petWorld_1.REGION_IDS].reverse().filter(x => x !== today && (0, petAdventure_1.isOpen)(a, x))])
        for (let n = Math.min(petWorld_1.STAGES - 1, a.stars[r]?.length ?? 0); n >= 1; n--) {
            const x = make(r, n);
            if (x.chance >= 0.8)
                return x;
            if (!best || x.chance > best.chance)
                best = x;
        }
    return best && (!fresh || best.chance > fresh.chance) ? best : fresh;
}
const anyTactic = (rng = Math.random) => Object.keys(petCatalog_1.TACTICS)[Math.floor(rng() * 3)];
exports.anyTactic = anyTactic;
exports.EASY_MAX = 6;
function easyBattle(guildId, userId, times = 1, now = Date.now(), rng = Math.random) {
    if (!(0, playPets_1.petOf)(guildId, userId, now))
        throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!');
    if (!pickStage(guildId, userId, now))
        throw new Error(`아직 알이에요. 레벨 ${petCatalog_1.MIN_BATTLE_LEVEL}이 되면 싸울 수 있어요. 먼저 돌봐 주세요!`);
    const max = Math.max(1, Math.min(exports.EASY_MAX, Math.floor(times) || 1)), out = { fights: [], wins: 0, exp: 0, points: 0, mats: {}, items: [], stars: 0, stop: 'done', leveled: false, pet: (0, playPets_1.petOf)(guildId, userId, now) };
    while (out.fights.length < max) {
        const p = pickStage(guildId, userId, now);
        if (out.fights.length && (0, petData_1.energyOf)(guildId, userId, now).value < p.cost) {
            out.stop = 'energy';
            break;
        }
        const r = (0, petAdventure_1.adventure)(guildId, userId, p.region, p.stage, p.tactic ?? (0, exports.anyTactic)(rng), now, rng);
        out.fights.push(r);
        out.exp += r.care.exp;
        out.points += r.points;
        out.items.push(...r.items);
        out.leveled || (out.leveled = r.care.leveled);
        out.stars += r.stars;
        for (const [k, n] of Object.entries(r.mats))
            out.mats[k] = (out.mats[k] || 0) + n;
        if (!r.win) {
            out.stop = 'lose';
            break;
        }
        out.wins++;
    }
    out.pet = (0, playPets_1.petOf)(guildId, userId, now);
    return out;
}
function nextStep(guildId, userId, now = Date.now()) {
    const p = (0, playPets_1.petOf)(guildId, userId, now);
    if (!p)
        return { id: 'adopt', emoji: '🥚', text: '무료로 펫 한 마리를 데려올 수 있어요.', button: '펫 데려오기' };
    const plan = carePlan(guildId, userId, now), me = (0, petData_1.peekPlayer)(guildId, userId), egg = p.level < petCatalog_1.MIN_BATTLE_LEVEL;
    if (plan.trips)
        return { id: 'care', emoji: '🎉', text: '탐험 간 펫이 돌아왔어요. 맞이해 주세요!', button: '맞이하고 돌보기' };
    if (p.full < 30 && !plan.meals)
        return { id: 'points', emoji: '💰', text: '배가 고픈데 사료를 살 포인트가 모자라요. 출석이나 미니게임으로 모아 보세요.', button: '미니게임 하기' };
    if (plan.meals && p.full < 50)
        return { id: 'care', emoji: '🥣', text: '배가 고파요. 밥을 주면 싸울 힘이 나요.', button: '한 번에 돌보기' };
    if (p.firstCare && plan.any)
        return { id: 'care', emoji: '💛', text: '오늘 첫 돌봄을 하면 경험치를 더 받아요.', button: '한 번에 돌보기' };
    if (me.items.egg1 || me.items.egg2)
        return { id: 'egg', emoji: '🥚', text: '아직 안 연 펫 알이 있어요. 새 친구를 만나 보세요!', button: '알 열러 가기' };
    if (egg)
        return plan.play ? { id: 'care', emoji: '🧶', text: '레벨 3이 되면 알에서 태어나요. 놀아 줘 볼까요?', button: '한 번에 돌보기' } : { id: 'points', emoji: '🎮', text: '레벨 3이 되면 알에서 태어나요. 미니게임이 가장 빨라요.', button: '미니게임 하기' };
    const e = (0, petData_1.energyOf)(guildId, userId, now), raid = (0, petArena_1.currentRaid)(guildId, now);
    if (raid && !raid.hits[userId] && e.value >= 2)
        return { id: 'raid', emoji: '🐲', text: '레이드 보스가 나타났어요. 한 번만 도전해도 보상을 받아요.', button: '레이드 가기' };
    if (e.value >= petAdventure_1.ADV_ENERGY)
        return { id: 'fight', emoji: '⚡', text: `기력이 ${e.value} 있어요. 이길 만한 상대를 골라 뒀어요.`, button: '쉬운 전투' };
    if (plan.play)
        return { id: 'care', emoji: '🧶', text: '놀아 줄 수 있어요. 경험치를 받아요.', button: '한 번에 돌보기' };
    return { id: 'rest', emoji: '🌙', text: '펫이 쉬고 있어요. 기력이 차는 동안 집을 꾸미거나 놀러 가 보세요.', button: '펫 집 가기' };
}
function easyInfo(guildId, userId, now = Date.now()) {
    const f = (0, petBattle_1.myFighter)(guildId, userId, now), pick = pickStage(guildId, userId, now), e = (0, petData_1.energyOf)(guildId, userId, now);
    return { power: f ? (0, petBattle_1.powerOf)(f) : 0, pick, energy: e, runs: pick ? Math.min(exports.EASY_MAX, Math.floor(e.value / pick.cost)) : 0, duelCost: petArena_1.PVP_ENERGY, effects: (0, petData_1.myEffects)(guildId, userId) };
}
const chanceText = (n) => (n >= 0.85 ? '아주 쉬워요' : n >= 0.65 ? '이길 만해요' : n >= 0.45 ? '비슷해요' : '어려워요');
exports.chanceText = chanceText;
const itemNames = (ids) => ids.map(id => `${petCatalog_1.ITEMS[id].emoji} ${petCatalog_1.ITEMS[id].name}`).join(' · ');
exports.itemNames = itemNames;
