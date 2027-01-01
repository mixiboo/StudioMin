"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.foodPrice = exports.firstCareExp = exports.STAGE_CROWNS = exports.STAGE_NAMES = exports.petNeed = exports.ACTIVITY_CAP = exports.ACTIVITY_EXP = exports.FIRST_DAY = exports.FIRST_CARE_EXP = exports.PLAY_PAID = exports.PLAY_POINTS = exports.PLAY_COOLDOWN = exports.FOODS = exports.TEAM_SHARE = exports.MAX_STARS = exports.STARTERS = exports.eggPool = exports.seasonOf = exports.SEASONS = exports.SPECIES = void 0;
exports.petLevel = petLevel;
exports.petStage = petStage;
exports.petEmoji = petEmoji;
exports.petOf = petOf;
exports.adoptPet = adoptPet;
exports.renamePet = renamePet;
exports.releasePet = releasePet;
exports.setAway = setAway;
exports.petsOf = petsOf;
exports.dexOf = dexOf;
exports.teamOf = teamOf;
exports.switchPet = switchPet;
exports.toggleTeam = toggleTeam;
exports.receivePet = receivePet;
exports.onPetLevel = onPetLevel;
exports.setCareBonus = setCareBonus;
exports.setCarePerk = setCarePerk;
exports.myPet = myPet;
exports.feedPet = feedPet;
exports.playWithPet = playWithPet;
exports.trainPet = trainPet;
exports.growPet = growPet;
exports.growByActivity = growByActivity;
exports.petBoard = petBoard;
const fun_1 = require("./fun");
const playData_1 = require("./playData");
const profanity_1 = require("./profanity");
exports.SPECIES = {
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
    butterfly: { name: '나비', baby: '🐛', adult: '🦋', rarity: 1, season: 'spring' },
    flamingo: { name: '홍학', baby: '🦩', adult: '🦩', rarity: 1, season: 'summer' },
    raccoon: { name: '너구리', baby: '🦝', adult: '🦝', rarity: 1, season: 'autumn' },
    snowman: { name: '꼬마 눈사람', baby: '⛄', adult: '⛄', rarity: 1, season: 'winter' },
};
exports.SEASONS = { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' };
const seasonOf = (now = Date.now()) => ['winter', 'spring', 'summer', 'autumn'][Math.floor((new Date(now + 9 * 3600000).getUTCMonth() + 1) % 12 / 3)];
exports.seasonOf = seasonOf;
const eggPool = (rarity, now = Date.now()) => Object.entries(exports.SPECIES).filter(([, s]) => s.rarity === rarity && (!s.season || s.season === (0, exports.seasonOf)(now))).flatMap(([id, s]) => s.season ? [id, id] : [id]);
exports.eggPool = eggPool;
exports.STARTERS = Object.entries(exports.SPECIES).filter(([, s]) => s.starter);
exports.MAX_STARS = 5;
exports.TEAM_SHARE = 0.5;
exports.FOODS = {
    basic: { name: '사료', emoji: '🥣', full: 25, happy: 0, exp: 30, price: 'foodBasic' },
    snack: { name: '간식', emoji: '🍪', full: 15, happy: 20, exp: 70, price: 'foodSnack' },
    feast: { name: '특식', emoji: '🍖', full: 60, happy: 25, exp: 180, price: 'foodFeast' },
};
exports.PLAY_COOLDOWN = 3 * 60000;
exports.PLAY_POINTS = 10, exports.PLAY_PAID = 10;
const FULL_PER_HOUR = 2, HAPPY_PER_HOUR = 1, PLAY_EXP = 40;
exports.FIRST_CARE_EXP = 100;
exports.FIRST_DAY = 24 * 3600000;
exports.ACTIVITY_EXP = { chat: 2, voice: 1, win: 15, checkin: 30 };
exports.ACTIVITY_CAP = 150;
const petNeed = (level) => 40 + 20 * level;
exports.petNeed = petNeed;
function petLevel(exp) { let level = 1, rest = exp; while (rest >= (0, exports.petNeed)(level)) {
    rest -= (0, exports.petNeed)(level);
    level++;
} return { level, current: rest, needed: (0, exports.petNeed)(level) }; }
function petStage(level) { return level >= 50 ? 'cosmos' : level >= 40 ? 'myth' : level >= 30 ? 'star' : level >= 20 ? 'legend' : level >= 10 ? 'adult' : level >= 3 ? 'baby' : 'egg'; }
exports.STAGE_NAMES = { egg: '알', baby: '아기', adult: '어른', legend: '전설', star: '별빛', myth: '신화', cosmos: '우주' };
exports.STAGE_CROWNS = { legend: '👑', star: '🌟', myth: '🔱', cosmos: '🌌' };
function petEmoji(species, level) {
    const s = exports.SPECIES[species] ?? exports.SPECIES.dog, st = petStage(level);
    return st === 'egg' ? '🥚' : st === 'baby' ? s.baby : s.adult;
}
function moodOf(full, happy) { return full < 15 ? '배가 고파요' : happy < 25 ? '심심해해요' : happy >= 70 && full >= 50 ? '아주 행복해요' : '잘 지내고 있어요'; }
function settle(p, now) {
    const h = Math.max(0, now - p.at) / 3600000;
    p.full = Math.max(0, p.full - h * FULL_PER_HOUR);
    p.happy = Math.max(0, p.happy - h * HAPPY_PER_HOUR);
    p.at = Math.max(p.at, now);
}
function viewPet(p, now) {
    const c = { ...p };
    settle(c, now);
    const l = petLevel(c.exp), stage = petStage(l.level);
    return { species: c.species, rarity: exports.SPECIES[c.species]?.rarity ?? 0, stars: c.stars ?? 0, speciesName: exports.SPECIES[c.species]?.name ?? '펫', name: c.name, exp: c.exp, ...l, stage, stageName: exports.STAGE_NAMES[stage], crown: exports.STAGE_CROWNS[stage] ?? '', emoji: petEmoji(c.species, l.level),
        full: Math.round(c.full), happy: Math.round(c.happy), mood: moodOf(c.full, c.happy), fed: c.fed, bornAt: c.bornAt, firstCare: c.day?.d !== (0, fun_1.kstDate)(now) || !c.day.care, firstDay: now - c.bornAt < exports.FIRST_DAY, playAt: (c.lastPlay || 0) + exports.PLAY_COOLDOWN };
}
function petOf(guildId, userId, now = Date.now()) { const p = (0, playData_1.peekUser)(guildId, userId).pet; return p ? viewPet(p, now) : null; }
function petName(guildId, raw) {
    const n = String(raw ?? '').replace(/\s+/g, ' ').trim();
    if (!n || [...n].length > 12)
        throw new Error('펫 이름은 1~12자로 지어 주세요.');
    if ((0, profanity_1.findProfanity)(n, guildId, true))
        throw new Error('펫 이름에 욕설은 쓸 수 없어요.');
    return n;
}
function adoptPet(guildId, userId, species, name, now = Date.now()) {
    if (!Object.prototype.hasOwnProperty.call(exports.SPECIES, species) || !exports.SPECIES[species].starter)
        throw new Error('데려올 펫을 골라 주세요.');
    const nm = petName(guildId, name), u = (0, playData_1.playUser)(guildId, userId);
    if (u.pet)
        throw new Error(`이미 ${(0, playData_1.josa)(u.pet.name, '과', '와')} 함께 살고 있어요. 다른 펫은 알에서 만날 수 있어요.`);
    u.pet = { species, name: nm, exp: 0, full: 60, happy: 60, at: now, bornAt: now, fed: 0 };
    meet(u, species, now);
    (0, playData_1.savePlay)();
    return viewPet(u.pet, now);
}
function renamePet(guildId, userId, name) { const p = need(guildId, userId, userId); p.name = petName(guildId, name); (0, playData_1.savePlay)(); return p.name; }
function releasePet(guildId, userId) {
    const p = need(guildId, userId, userId), n = p.name, u = (0, playData_1.playUser)(guildId, userId), i = Math.max(0, u.pets?.findIndex(x => !isAway(guildId, userId, x.species)) ?? 0), next = u.pets?.splice(i, 1)[0];
    meet(u, p.species, p.bornAt);
    delete u.pet;
    if (next)
        wake(u, next, p, Date.now());
    u.team = u.team?.filter(s => s !== u.pet?.species);
    (0, playData_1.savePlay)();
    return n;
}
let isAway = () => false;
function setAway(fn) { isAway = fn; }
function mustBeHome(guildId, userId, p) { if (isAway(guildId, userId, p.species))
    throw new Error(`${(0, playData_1.josa)(p.name, '은', '는')} 지금 탐험 중이에요. 돌아온 뒤에 다시 해 주세요.`); }
function meet(u, species, now) { var _a; (_a = (u.dex ?? (u.dex = {})))[species] ?? (_a[species] = now); }
function wake(u, p, before, now) { p.at = now; if (before) {
    p.day = before.day;
    p.lastPlay = before.lastPlay;
} u.pet = p; }
function petsOf(guildId, userId, now = Date.now()) {
    const u = (0, playData_1.peekUser)(guildId, userId);
    return u.pet ? [viewPet(u.pet, now), ...(u.pets ?? []).map(p => viewPet(p, p.at))] : [];
}
function dexOf(guildId, userId) {
    const u = (0, playData_1.peekUser)(guildId, userId);
    return Object.keys(exports.SPECIES).filter(s => u.dex?.[s] || u.pet?.species === s || u.pets?.some(p => p.species === s));
}
function teamOf(guildId, userId, now = Date.now()) {
    const team = (0, playData_1.peekUser)(guildId, userId).team ?? [], [lead, ...rest] = petsOf(guildId, userId, now);
    return lead ? [lead, ...team.map(s => rest.find(p => p.species === s)).filter((p) => !!p)] : [];
}
function switchPet(guildId, userId, species, now = Date.now()) {
    const p = need(guildId, userId, userId), u = (0, playData_1.playUser)(guildId, userId), i = u.pets?.findIndex(x => x.species === species) ?? -1;
    if (p.species === species)
        throw new Error('이미 대표 펫이에요.');
    if (i < 0)
        throw new Error('가지고 있는 펫만 대표로 세울 수 있어요.');
    settle(p, now);
    const next = u.pets[i];
    mustBeHome(guildId, userId, next);
    u.pets[i] = p;
    wake(u, next, p, now);
    u.team = u.team?.map(s => (s === species ? p.species : s));
    (0, playData_1.savePlay)();
    return viewPet(next, now);
}
function toggleTeam(guildId, userId, species) {
    const p = need(guildId, userId, userId), u = (0, playData_1.playUser)(guildId, userId), x = u.pets?.find(z => z.species === species), team = u.team ?? [];
    if (p.species === species)
        throw new Error('대표 펫은 늘 팀에 들어가 있어요.');
    if (!x)
        throw new Error('가지고 있는 펫만 팀에 넣을 수 있어요.');
    const on = !team.includes(species);
    if (on && team.length >= 2)
        throw new Error('팀은 대표까지 3마리예요. 먼저 한 마리를 빼 주세요.');
    if (on)
        mustBeHome(guildId, userId, x);
    u.team = on ? [...team, species] : team.filter(s => s !== species);
    (0, playData_1.savePlay)();
    return { name: x.name, on };
}
function receivePet(guildId, userId, species, now = Date.now()) {
    const u = (0, playData_1.playUser)(guildId, userId), have = u.pet?.species === species ? u.pet : u.pets?.find(p => p.species === species);
    meet(u, species, now);
    if (have) {
        const full = (have.stars ?? 0) >= exports.MAX_STARS;
        if (!full)
            have.stars = (have.stars ?? 0) + 1;
        (0, playData_1.savePlay)();
        return { result: full ? 'full' : 'star', stars: have.stars };
    }
    const p = { species, name: exports.SPECIES[species].name, exp: 0, full: 60, happy: 60, at: now, bornAt: now, fed: 0 };
    if (u.pet)
        (u.pets ?? (u.pets = [])).push(p);
    else
        u.pet = p;
    (0, playData_1.savePlay)();
    return { result: 'new', stars: 0 };
}
function need(guildId, ownerId, userId) {
    const p = (0, playData_1.peekUser)(guildId, ownerId).pet;
    if (!p)
        throw new Error(ownerId === userId ? '아직 펫이 없어요. /펫 입양 이나 대시보드에서 먼저 데려와 주세요!' : '그 멤버는 아직 펫을 키우지 않아요.');
    return p;
}
let levelListener = null;
function onPetLevel(fn) { levelListener = fn; }
function today(p, now) { const d = (0, fun_1.kstDate)(now); return p.day?.d === d ? p.day : (p.day = { d, care: false, act: 0 }); }
let extraCare = () => 0;
function setCareBonus(fn) { extraCare = fn; }
const firstCareExp = (guildId, userId) => exports.FIRST_CARE_EXP + extraCare(guildId, userId);
exports.firstCareExp = firstCareExp;
let perk = () => ({ food: 0, save: 0, play: 0 });
function setCarePerk(fn) { perk = fn; }
const foodPrice = (guildId, userId, food) => { const price = (0, playData_1.playSettings)(guildId)[exports.FOODS[food].price]; return price > 0 ? Math.max(1, Math.round(price * (1 - perk(guildId, userId).save / 100))) : 0; };
exports.foodPrice = foodPrice;
function myPet(guildId, userId) { const p = petOf(guildId, userId); return p && { ...p, careExp: (0, exports.firstCareExp)(guildId, userId) }; }
function firstCare(guildId, userId, p, now) { const t = today(p, now); if (t.care)
    return 0; t.care = true; return (0, exports.firstCareExp)(guildId, userId); }
function gain(guildId, ownerId, p, base, now, cost, bonus = 0) {
    const doubled = now - p.bornAt < exports.FIRST_DAY, exp = Math.round(base * (doubled ? 2 : 1)) + bonus;
    const before = petLevel(p.exp).level;
    p.exp += exp;
    const u = (0, playData_1.peekUser)(guildId, ownerId);
    for (const x of u.pets ?? [])
        if (u.team?.includes(x.species))
            x.exp += Math.round((exp - bonus) * exports.TEAM_SHARE);
    const after = petLevel(p.exp).level;
    if (after > before)
        try {
            levelListener?.(guildId, ownerId, after);
        }
        catch (e) {
            console.error('펫 레벨업 처리 실패:', e?.message ?? e);
        }
    return { pet: viewPet(p, now), exp, bonus, doubled, leveled: after > before, evolved: petStage(after) !== petStage(before), cost };
}
function feedPet(guildId, userId, ownerId, food, now = Date.now()) {
    if (!Object.prototype.hasOwnProperty.call(exports.FOODS, food))
        throw new Error('먹이를 골라 주세요.');
    const p = need(guildId, ownerId, userId), f = exports.FOODS[food], price = (0, exports.foodPrice)(guildId, userId, food);
    settle(p, now);
    if (p.full >= 95)
        throw new Error(`${(0, playData_1.josa)(p.name, '은', '는')} 지금 배가 불러요. 조금 뒤에 다시 주세요.`);
    const have = (0, fun_1.funUser)(guildId, userId).points;
    if (have < price)
        throw new Error(`포인트가 모자라요. ${(0, playData_1.josa)(f.name, '은', '는')} ${price.toLocaleString()}포인트이고 지금 ${have.toLocaleString()}포인트가 있어요.`);
    if (price > 0)
        (0, fun_1.addPoints)(guildId, userId, -price, `펫 ${f.name}: ${p.name}`);
    const exp = Math.round(f.exp * (p.happy >= 70 ? 1.2 : 1) * (1 + perk(guildId, ownerId).food / 100));
    p.full = Math.min(100, p.full + f.full);
    p.happy = Math.min(100, p.happy + f.happy);
    p.fed++;
    if (ownerId !== userId) {
        const me = (0, playData_1.playUser)(guildId, userId);
        me.helped = (me.helped || 0) + 1;
    }
    const r = gain(guildId, ownerId, p, exp, now, price, ownerId === userId ? firstCare(guildId, userId, p, now) : 0);
    (0, playData_1.savePlay)();
    return r;
}
function playWithPet(guildId, userId, now = Date.now()) {
    const p = need(guildId, userId, userId);
    settle(p, now);
    const wait = (p.lastPlay || 0) + exports.PLAY_COOLDOWN - now;
    if (wait > 0) {
        const s = Math.ceil(wait / 1000);
        throw new Error(`${(0, playData_1.josa)(p.name, '은', '는')} 숨을 고르고 있어요. ${s >= 60 ? `${Math.floor(s / 60)}분 ` : ''}${s % 60 ? `${s % 60}초 ` : ''}뒤에 다시 놀 수 있어요.`);
    }
    if (p.full < 10)
        throw new Error(`${(0, playData_1.josa)(p.name, '은', '는')} 배가 고파서 놀 힘이 없어요. 먼저 밥을 주세요.`);
    p.lastPlay = now;
    p.happy = Math.min(100, p.happy + 25);
    p.full = Math.max(0, p.full - 3);
    const k = 1 + perk(guildId, userId).play / 100, t = today(p, now), n = t.play = (t.play ?? 0) + 1, points = n <= exports.PLAY_PAID ? Math.round(exports.PLAY_POINTS * k) : 0;
    const r = gain(guildId, userId, p, Math.round(PLAY_EXP * k), now, 0, firstCare(guildId, userId, p, now));
    (0, playData_1.savePlay)();
    if (points)
        (0, fun_1.addPoints)(guildId, userId, points, `펫과 놀기: ${p.name}`);
    return { ...r, points };
}
function trainPet(guildId, userId, exp, hunger = 0, now = Date.now()) {
    const p = need(guildId, userId, userId);
    settle(p, now);
    p.full = Math.max(0, p.full - hunger);
    const r = gain(guildId, userId, p, exp, now, 0);
    (0, playData_1.savePlay)();
    return r;
}
function growPet(guildId, userId, species, exp, now = Date.now()) {
    const u = (0, playData_1.peekUser)(guildId, userId);
    if (u.pet?.species === species)
        return trainPet(guildId, userId, exp, 0, now);
    const p = u.pets?.find(x => x.species === species);
    if (!p)
        return null;
    const before = petLevel(p.exp).level;
    p.exp += exp;
    (0, playData_1.savePlay)();
    return { pet: viewPet(p, p.at), exp, leveled: petLevel(p.exp).level > before };
}
function growByActivity(guildId, userId, kind, now = Date.now()) {
    const p = (0, playData_1.peekUser)(guildId, userId).pet;
    if (!p)
        return null;
    const t = today(p, now), exp = kind === 'checkin' ? exports.ACTIVITY_EXP.checkin : Math.min(exports.ACTIVITY_EXP[kind], exports.ACTIVITY_CAP - t.act);
    if (exp <= 0)
        return null;
    if (kind !== 'checkin')
        t.act += exp;
    const r = gain(guildId, userId, p, exp, now, 0);
    (0, playData_1.savePlaySoon)();
    return r;
}
function petBoard(guildId, limit = 10, now = Date.now()) {
    return Object.entries((0, playData_1.peekGuild)(guildId)?.users || {}).flatMap(([id, u]) => (u.pet ? [{ id, lead: u.pet, best: (u.pets ?? []).reduce((a, b) => (b.exp > a.exp ? b : a), u.pet) }] : []))
        .sort((a, b) => b.best.exp - a.best.exp || a.best.bornAt - b.best.bornAt).slice(0, limit)
        .map(({ id, lead, best }) => ({ id, ...viewPet(best, best === lead ? now : best.at), full: viewPet(lead, now).full }));
}
