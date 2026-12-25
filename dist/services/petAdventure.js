"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tripBonus = exports.tripSlots = exports.tripOf = exports.starsFor = exports.stageLevel = exports.todayRegion = exports.hereOf = exports.topStage = exports.isOpen = exports.clearedCount = exports.isCleared = exports.starsIn = exports.advOf = exports.ADV_EXP = exports.BOSS_ENERGY = exports.ADV_ENERGY = void 0;
exports.stageFoe = stageFoe;
exports.foeTactic = foeTactic;
exports.bossFight = bossFight;
exports.checkRegion = checkRegion;
exports.adventure = adventure;
exports.advBoard = advBoard;
exports.canTrip = canTrip;
exports.sendTrip = sendTrip;
exports.claimTrips = claimTrips;
exports.cancelTrip = cancelTrip;
exports.setTripDm = setTripDm;
exports.dueTrips = dueTrips;
exports.craftInfo = craftInfo;
exports.craft = craft;
const fun_1 = require("./fun");
const playData_1 = require("./playData");
const playPets_1 = require("./playPets");
const petCatalog_1 = require("./petCatalog");
const petBattle_1 = require("./petBattle");
const petArena_1 = require("./petArena");
const petData_1 = require("./petData");
const petWorld_1 = require("./petWorld");
exports.ADV_ENERGY = 2, exports.BOSS_ENERGY = 3, exports.ADV_EXP = { win: 80, lose: 40, bossWin: 160, bossLose: 70 };
const HOUR = 3600000, own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const emptyAdv = () => ({ stars: {}, gifts: {}, mats: {}, trips: [], wins: 0, crafted: 0 });
const advOf = (guildId, userId) => (0, petData_1.peekPlayer)(guildId, userId).adv ?? emptyAdv();
exports.advOf = advOf;
const record = (guildId, userId) => { var _a; return (_a = (0, petData_1.player)(guildId, userId)).adv ?? (_a.adv = emptyAdv()); };
const starsIn = (a, region) => (a.stars[region] ?? []).reduce((n, x) => n + x, 0);
exports.starsIn = starsIn;
const isCleared = (a, region) => (a.stars[region]?.[petWorld_1.STAGES - 1] ?? 0) > 0;
exports.isCleared = isCleared;
const clearedCount = (a) => petWorld_1.REGION_IDS.filter(r => (0, exports.isCleared)(a, r)).length;
exports.clearedCount = clearedCount;
const isOpen = (a, region) => { const i = petWorld_1.REGION_IDS.indexOf(region); return i === 0 || (i > 0 && (0, exports.isCleared)(a, petWorld_1.REGION_IDS[i - 1])); };
exports.isOpen = isOpen;
const topStage = (a, region) => !(0, exports.isOpen)(a, region) ? 0 : Math.min(petWorld_1.STAGES, (a.stars[region]?.length ?? 0) + 1);
exports.topStage = topStage;
const hereOf = (a) => [...petWorld_1.REGION_IDS].reverse().find(r => (0, exports.isOpen)(a, r)) ?? petWorld_1.REGION_IDS[0];
exports.hereOf = hereOf;
const todayRegion = (a, now = Date.now()) => { const open = petWorld_1.REGION_IDS.filter(r => (0, exports.isOpen)(a, r)); return open[Math.floor(Date.parse((0, fun_1.kstDate)(now)) / (24 * HOUR)) % open.length]; };
exports.todayRegion = todayRegion;
const stageLevel = (region, stage) => { const r = petWorld_1.REGIONS[region]; return Math.round(r.from + (r.to - r.from) * (stage - 1) / (petWorld_1.STAGES - 1)); };
exports.stageLevel = stageLevel;
function stageFoe(region, stage) {
    const r = petWorld_1.REGIONS[region], boss = stage === petWorld_1.STAGES, m = boss ? r.boss : r.mobs[(stage - 1) % r.mobs.length], level = (0, exports.stageLevel)(region, stage), s = (0, petBattle_1.baseStats)(m.like, level), k = petWorld_1.REGION_POWER[petWorld_1.REGION_IDS.indexOf(region)], h = 1 + (k - 1) * petWorld_1.REGION_HIT;
    return { main: m.main, boss, hint: boss ? r.boss.desc : `주로 ${petCatalog_1.TACTICS[m.main].emoji} ${petCatalog_1.TACTICS[m.main].name} 전술을 써요.`, foe: { name: m.name, emoji: m.emoji, level, skill: boss ? '온 힘을 다한 일격' : petCatalog_1.TRAITS[m.like].skill, hp: Math.round(s.hp * k * (boss ? petWorld_1.BOSS_HP : 1)), atk: Math.round(s.atk * h), def: Math.round(s.def * h), spd: Math.round(s.spd), crit: s.crit } };
}
function foeTactic(main, habit, rng) { if (rng() < habit)
    return main; const rest = Object.keys(petCatalog_1.TACTICS).filter(t => t !== main); return rest[rng() < 0.5 ? 0 : 1]; }
function bossFight(team, boss, ta, tb, rng = Math.random) {
    const rounds = [], left = team.map(f => f.hp);
    let hp = boss.hp, edge = null;
    for (let i = 0; i < team.length && hp > 0; i++) {
        while (left[i] > 0 && hp > 0) {
            const r = (0, petBattle_1.fight)({ ...team[i], hp: left[i] }, { ...boss, hp }, ta, tb, rng);
            [left[i], hp] = r.hp;
            edge = r.edge;
        }
        rounds.push({ me: i, hp: [left[i], hp] });
    }
    return { win: hp <= 0, rounds, edge, ratio: left.reduce((a, b) => a + b, 0) / team.reduce((a, f) => a + f.hp, 0) };
}
const starsFor = (ratio) => ratio >= petWorld_1.STAR_HP[0] ? 3 : ratio >= petWorld_1.STAR_HP[1] ? 2 : 1;
exports.starsFor = starsFor;
const addMat = (a, id, n, into) => { if (n <= 0)
    return; a.mats[id] = (a.mats[id] || 0) + n; if (into)
    into[id] = (into[id] || 0) + n; };
function checkRegion(region) { if (typeof region !== 'string' || !own(petWorld_1.REGIONS, region))
    throw new Error('지역을 다시 골라 주세요.'); return region; }
function adventure(guildId, userId, regionId, stage, tactic, now = Date.now(), rng = Math.random) {
    var _a;
    const region = checkRegion(regionId), r = petWorld_1.REGIONS[region], i = petWorld_1.REGION_IDS.indexOf(region);
    if (!(0, petCatalog_1.isTactic)(tactic))
        throw new Error('전술을 골라 주세요.');
    if (!Number.isInteger(stage) || stage < 1 || stage > petWorld_1.STAGES)
        throw new Error('단계를 다시 골라 주세요.');
    const pet = (0, petData_1.readyPet)(guildId, userId, now), before = (0, exports.advOf)(guildId, userId);
    if (!(0, exports.isOpen)(before, region))
        throw new Error(`${r.name}, 아직 잠겨 있어요. 앞 지역의 보스를 이기면 열려요.`);
    if (stage > (0, exports.topStage)(before, region))
        throw new Error('앞 단계를 먼저 깨 주세요.');
    const { foe, main, boss } = stageFoe(region, stage), today = (0, exports.todayRegion)(before, now) === region;
    (0, petData_1.spendEnergy)(guildId, userId, boss ? exports.BOSS_ENERGY : exports.ADV_ENERGY, now);
    const team = boss ? (0, playPets_1.teamOf)(guildId, userId, now).filter(p => p.level >= petCatalog_1.MIN_BATTLE_LEVEL) : [pet], me = team.map(p => (0, petBattle_1.fighterOf)(guildId, userId, p, now)), tb = foeTactic(main, boss ? petWorld_1.BOSS_HABIT : petWorld_1.MOB_HABIT, rng);
    let win, ratio, single = null, rounds = [], edge;
    if (boss) {
        const f = bossFight(me, foe, tactic, tb, rng);
        ({ win, ratio, rounds, edge } = f);
    }
    else {
        single = (0, petBattle_1.fight)(me[0], foe, tactic, tb, rng);
        win = single.win;
        edge = single.edge;
        ratio = single.hp[0] / single.max[0];
    }
    const a = record(guildId, userId), list = (_a = a.stars)[region] ?? (_a[region] = []), old = list[stage - 1] ?? 0, stars = win ? (0, exports.starsFor)(ratio) : 0, first = win && !old, mats = {}, items = [];
    let points = 0, opened = null;
    if (win) {
        a.wins++;
        const k = today ? 2 : 1;
        addMat(a, `${region}1`, (1 + (rng() < 0.5 ? 1 : 0) + (stars === 3 ? 1 : 0)) * k + (first ? 2 : 0), mats);
        if (boss)
            addMat(a, `${region}2`, first ? 2 : rng() < petWorld_1.BOSS_GEM ? k : 0, mats);
        if (stars > old)
            list[stage - 1] = stars;
        if (first) {
            points = (0, petData_1.petPoints)(guildId, userId, (0, petWorld_1.clearPoints)(i, boss));
            if (boss) {
                items.push(i < 3 ? 'box1' : 'box2');
                opened = petWorld_1.REGION_IDS[i + 1] ?? null;
            }
        }
        const sum = (0, exports.starsIn)(a, region);
        for (const g of petWorld_1.STAR_GIFTS.slice(a.gifts[region] ?? 0)) {
            if (sum < g.n)
                break;
            a.gifts[region] = (a.gifts[region] ?? 0) + 1;
            items.push(g.item);
        }
        for (const id of items)
            (0, petData_1.giveItem)(guildId, userId, id);
    }
    (0, petArena_1.clubExp)(guildId, userId, win ? 3 : 1);
    (0, petData_1.savePets)();
    if (points)
        (0, fun_1.addPoints)(guildId, userId, points, `펫 모험: ${r.name} ${stage}단계`);
    const care = (0, playPets_1.trainPet)(guildId, userId, (0, petArena_1.petExp)(guildId, userId, boss ? (win ? exports.ADV_EXP.bossWin : exports.ADV_EXP.bossLose) : win ? exports.ADV_EXP.win : exports.ADV_EXP.lose, now), 2, now);
    if (first && boss)
        (0, petData_1.notifyPets)(guildId, { title: `${r.emoji} ${r.name} 정복!`, text: `<@${userId}>님의 ${me.map(f => f.emoji).join('')} 펫이 **${foe.name}** 보스를 이겼어요. 다 함께 축하해 주세요!`, color: 0x8fd19e });
    return { region, stage, boss, me, foe, single, rounds, tactics: [tactic, tb], edge, win, stars, better: stars > old, first, today, points, mats, items, opened, care };
}
function advBoard(guildId, limit = 10) {
    return Object.entries((0, petData_1.peekPets)(guildId).users).flatMap(([id, p]) => { const a = p.adv, pet = (0, playPets_1.petOf)(guildId, id); if (!a || !pet)
        return []; const stars = petWorld_1.REGION_IDS.reduce((n, r) => n + (0, exports.starsIn)(a, r), 0), here = [...petWorld_1.REGION_IDS].reverse().find(r => a.stars[r]?.length); return stars && here ? [{ id, stars, region: here, stage: a.stars[here].length, emoji: pet.emoji, pet: pet.name }] : []; })
        .sort((a, b) => b.stars - a.stars || petWorld_1.REGION_IDS.indexOf(b.region) - petWorld_1.REGION_IDS.indexOf(a.region)).slice(0, limit);
}
const tripOf = (a, species) => a.trips.find(t => t.species === species) ?? null;
exports.tripOf = tripOf;
const tripSlots = (a) => 1 + petWorld_1.TRIP_SLOTS.filter(n => (0, exports.clearedCount)(a) >= n).length;
exports.tripSlots = tripSlots;
(0, playPets_1.setAway)((guildId, userId, species) => !!(0, exports.tripOf)((0, exports.advOf)(guildId, userId), species));
const tripBonus = (species, region) => petWorld_1.TRIP_RARITY[playPets_1.SPECIES[species]?.rarity ?? 0] + (petWorld_1.REGIONS[region].home.includes(species) ? petWorld_1.TRIP_HOME : 0);
exports.tripBonus = tripBonus;
function canTrip(guildId, userId, now = Date.now()) {
    const a = (0, exports.advOf)(guildId, userId), team = new Set((0, playData_1.peekUser)(guildId, userId).team ?? []);
    return (0, playPets_1.petsOf)(guildId, userId, now).slice(1).filter(p => p.level >= petCatalog_1.MIN_BATTLE_LEVEL && !team.has(p.species) && !(0, exports.tripOf)(a, p.species));
}
function sendTrip(guildId, userId, species, regionId, hours, now = Date.now()) {
    const region = checkRegion(regionId), a0 = (0, exports.advOf)(guildId, userId), pets = (0, playPets_1.petsOf)(guildId, userId, now), pet = pets.find(p => p.species === species);
    if (!own(petWorld_1.TRIPS, String(hours)))
        throw new Error('탐험 시간을 골라 주세요.');
    if (!pet)
        throw new Error('탐험 보낼 펫을 골라 주세요.');
    if (!(0, exports.isOpen)(a0, region))
        throw new Error('아직 잠긴 지역이에요. 앞 지역의 보스를 이기면 열려요.');
    if ((0, exports.tripOf)(a0, pet.species))
        throw new Error(`${(0, playData_1.josa)(pet.name, '은', '는')} 이미 탐험 중이에요.`);
    if (pet === pets[0])
        throw new Error('대표 펫은 탐험을 갈 수 없어요. 쉬는 펫을 골라 주세요.');
    if ((0, playData_1.peekUser)(guildId, userId).team?.includes(pet.species))
        throw new Error('팀에 있는 펫이에요. 먼저 팀에서 빼 주세요.');
    if (pet.level < petCatalog_1.MIN_BATTLE_LEVEL)
        throw new Error('알은 아직 탐험을 갈 수 없어요. 팀에 넣어 두면 대표 펫 경험치의 절반을 받아서 곧 태어나요.');
    if (a0.trips.length >= (0, exports.tripSlots)(a0))
        throw new Error(`한 번에 ${(0, exports.tripSlots)(a0)}마리까지 보낼 수 있어요. 돌아온 펫을 먼저 맞아 주세요.`);
    const t = { species: pet.species, region, hours, at: now, until: now + hours * HOUR };
    record(guildId, userId).trips.push(t);
    (0, petData_1.savePets)();
    return { ...t, name: pet.name };
}
function claimTrips(guildId, userId, now = Date.now(), rng = Math.random) {
    if (!(0, exports.advOf)(guildId, userId).trips.some(t => t.until <= now))
        return [];
    const a = record(guildId, userId), done = a.trips.filter(t => t.until <= now), out = [];
    a.trips = a.trips.filter(t => t.until > now);
    for (const t of done) {
        const x = petWorld_1.TRIPS[t.hours] ?? petWorld_1.TRIPS[1], k = 1 + (0, exports.tripBonus)(t.species, t.region) + (0, petData_1.myEffects)(guildId, userId).mat / 100, mats = {};
        let event = null, points = 0, item = null;
        const whole = (n) => Math.floor(n) + (rng() < n % 1 ? 1 : 0);
        addMat(a, `${t.region}1`, whole(x.mat * k), mats);
        if (rng() < x.gem * k)
            addMat(a, `${t.region}2`, 1, mats);
        if (rng() < x.event) {
            let w = rng() * petWorld_1.EVENTS.reduce((n, e) => n + e.w, 0);
            const e = petWorld_1.EVENTS.find(e => (w -= e.w) < 0) ?? petWorld_1.EVENTS[0];
            event = e.text;
            if (e.mat)
                addMat(a, `${t.region}1`, e.mat, mats);
            if (e.gem)
                addMat(a, `${t.region}2`, e.gem, mats);
            if (e.points) {
                points = (0, petData_1.petPoints)(guildId, userId, e.points);
                (0, fun_1.addPoints)(guildId, userId, points, '펫 탐험에서 받은 포인트');
            }
            if (e.item) {
                item = e.item;
                (0, petData_1.giveItem)(guildId, userId, item);
            }
        }
        const g = (0, playPets_1.growPet)(guildId, userId, t.species, (0, petArena_1.petExp)(guildId, userId, x.exp, now), now);
        out.push({ species: t.species, name: g?.pet.name ?? playPets_1.SPECIES[t.species]?.name ?? '펫', emoji: g?.pet.emoji ?? '🐾', region: t.region, hours: t.hours, mats, exp: g?.exp ?? 0, level: g?.pet.level ?? 0, leveled: g?.leveled ?? false, event, points, item });
    }
    (0, petData_1.savePets)();
    return out;
}
function cancelTrip(guildId, userId, species, now = Date.now()) {
    const t = (0, exports.tripOf)((0, exports.advOf)(guildId, userId), species);
    if (!t)
        throw new Error('탐험 중인 펫이 아니에요.');
    if (t.until <= now)
        throw new Error('이미 돌아왔어요! 맞이하기를 눌러 주세요.');
    const a = record(guildId, userId);
    a.trips = a.trips.filter(x => x.species !== species);
    (0, petData_1.savePets)();
}
function setTripDm(guildId, userId, on) { record(guildId, userId).dm = on; (0, petData_1.savePets)(); return on; }
function dueTrips(guildId, now = Date.now()) {
    const out = [];
    for (const [id, p] of Object.entries((0, petData_1.peekPets)(guildId).users)) {
        if (!p.adv?.dm)
            continue;
        const l = p.adv.trips.filter(t => t.until <= now && !t.told);
        if (l.length) {
            for (const t of l)
                t.told = true;
            out.push({ id, trips: l });
        }
    }
    if (out.length)
        (0, petData_1.savePets)();
    return out;
}
function craftInfo(guildId, userId, id) {
    if (!own(petWorld_1.RECIPES, id))
        throw new Error('만들 것을 다시 골라 주세요.');
    const r = petWorld_1.RECIPES[id], p = (0, petData_1.peekPlayer)(guildId, userId), a = (0, exports.advOf)(guildId, userId), points = r.points ? (0, petData_1.priceOf)(guildId, r.points) : 0, have = r.kind === 'gear' && own(p.gear, r.id), g = petCatalog_1.GEAR[r.id];
    const cost = Object.entries(r.cost).map(([mat, need]) => ({ mat, need, have: a.mats[mat] || 0 }));
    return { ...r, recipe: id, name: r.kind === 'gear' ? g.name : petCatalog_1.ITEMS[r.id].name, cost, points, have, ok: !have && cost.every(c => c.have >= c.need) && (0, fun_1.funUser)(guildId, userId).points >= points };
}
function craft(guildId, userId, id) {
    const r = craftInfo(guildId, userId, id);
    if (r.have)
        throw new Error('이미 가지고 있는 장비예요.');
    const lack = r.cost.filter(c => c.have < c.need);
    if (lack.length)
        throw new Error(`재료가 모자라요. ${lack.map(c => `${petWorld_1.MATS[c.mat].emoji} ${petWorld_1.MATS[c.mat].name} ${c.need - c.have}개`).join(', ')} 더 필요해요.`);
    if ((0, fun_1.funUser)(guildId, userId).points < r.points)
        throw new Error(`포인트가 모자라요. ${r.points.toLocaleString()}포인트가 필요해요.`);
    const p = (0, petData_1.player)(guildId, userId), a = record(guildId, userId);
    let worn = false;
    for (const c of r.cost)
        if ((a.mats[c.mat] -= c.need) <= 0)
            delete a.mats[c.mat];
    if (r.kind === 'gear') {
        p.gear[r.id] = 0;
        const g = petCatalog_1.GEAR[r.id];
        if (!p.equip[g.slot] && ((0, playPets_1.petOf)(guildId, userId)?.level ?? 0) >= g.level) {
            p.equip[g.slot] = r.id;
            worn = true;
        }
    }
    else
        (0, petData_1.giveItem)(guildId, userId, r.id);
    a.crafted++;
    (0, petData_1.savePets)();
    if (r.points)
        (0, fun_1.addPoints)(guildId, userId, -r.points, `펫 만들기: ${r.name}`);
    return { name: r.name, kind: r.kind, worn };
}
