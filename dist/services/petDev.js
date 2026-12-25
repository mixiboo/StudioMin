"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEV_GIFTS = exports.DEV_NAMES = exports.DEV_LIMITS = void 0;
exports.devView = devView;
exports.devSetPet = devSetPet;
exports.devGift = devGift;
const fun_1 = require("./fun");
const playData_1 = require("./playData");
const playPets_1 = require("./playPets");
const petCatalog_1 = require("./petCatalog");
const petData_1 = require("./petData");
const petWorld_1 = require("./petWorld");
const petHouseItems_1 = require("./petHouseItems");
const petRun_1 = require("./petRun");
exports.DEV_LIMITS = { points: 100000000, level: 100, stars: playPets_1.MAX_STARS, full: 100, happy: 100, energy: 99, trophy: 5000 };
exports.DEV_NAMES = { points: '포인트', level: '레벨', stars: '별', full: '배부름', happy: '기분', energy: '기력', trophy: '트로피' };
exports.DEV_GIFTS = { fill: ['가득 채우기', '배부름과 기분, 기력을 채우고 기다리는 시간을 없애요'], items: ['아이템 10개씩', '부스터와 드링크, 알, 상자를 종류마다 10개씩 받아요'], mats: ['재료 50개씩', '모험 재료를 종류마다 50개씩 받아요'], gear: ['모든 장비', '아직 없는 장비를 모두 받아요'], house: ['모든 가구와 옷', '상점에서 파는 물건을 모두 받아요'] };
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function mine(guildId, userId) { const p = (0, playData_1.peekUser)(guildId, userId).pet; if (!p)
    throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!'); return p; }
function devView(guildId, userId) {
    const p = (0, playPets_1.petOf)(guildId, userId), me = (0, petData_1.peekPlayer)(guildId, userId);
    return p && { points: (0, fun_1.funUser)(guildId, userId).points, level: p.level, stars: p.stars, full: p.full, happy: p.happy, energy: me.energy, trophy: me.trophy };
}
function devSetPet(guildId, userId, patch, now = Date.now()) {
    const pet = mine(guildId, userId), next = {};
    for (const k of Object.keys(exports.DEV_LIMITS)) {
        const raw = patch[k];
        if (raw === undefined || raw === null || String(raw).trim() === '')
            continue;
        const n = Number(String(raw).replace(/,/g, '').trim()), low = k === 'level' ? 1 : 0;
        if (!Number.isInteger(n) || n < low || n > exports.DEV_LIMITS[k])
            throw new Error(`${exports.DEV_NAMES[k]}: ${low}~${exports.DEV_LIMITS[k].toLocaleString()} 사이의 정수로 적어 주세요.`);
        next[k] = n;
    }
    const keys = Object.keys(next);
    if (!keys.length)
        throw new Error('바꿀 값을 하나 이상 적어 주세요.');
    const p = (0, petData_1.player)(guildId, userId);
    if (next.level !== undefined && next.level !== (0, playPets_1.petLevel)(pet.exp).level) {
        let exp = 0;
        for (let l = 1; l < next.level; l++)
            exp += (0, playPets_1.petNeed)(l);
        pet.exp = exp;
        p.rewarded = Math.max(p.rewarded, next.level);
    }
    if (next.stars !== undefined)
        pet.stars = next.stars;
    if (next.full !== undefined || next.happy !== undefined) {
        const v = (0, playPets_1.petOf)(guildId, userId, now);
        pet.full = next.full ?? v.full;
        pet.happy = next.happy ?? v.happy;
        pet.at = now;
    }
    if (next.energy !== undefined) {
        p.energy = next.energy;
        p.energyAt = now;
    }
    if (next.trophy !== undefined)
        p.trophy = next.trophy;
    (0, playData_1.savePlay)();
    (0, petData_1.savePets)();
    if (next.points !== undefined)
        (0, fun_1.setPoints)(guildId, userId, next.points, '개발자 조절');
    (0, petRun_1.touchPanel)(guildId);
    return keys.map(k => `${exports.DEV_NAMES[k]} ${next[k].toLocaleString()}`);
}
function devGift(guildId, userId, kind, now = Date.now()) {
    var _a, _b;
    if (typeof kind !== 'string' || !own(exports.DEV_GIFTS, kind))
        throw new Error('받을 것을 다시 골라 주세요.');
    const pet = mine(guildId, userId), p = (0, petData_1.player)(guildId, userId);
    if (kind === 'fill') {
        pet.full = pet.happy = 100;
        pet.at = now;
        delete pet.lastPlay;
        p.energy = Math.max(p.energy, petCatalog_1.ENERGY_MAX);
        p.energyAt = now;
        (0, playData_1.savePlay)();
        const hit = (0, petData_1.peekPets)(guildId).raid?.hits[userId];
        if (hit)
            hit.at = 0;
    }
    else if (kind === 'items')
        for (const id of Object.keys(petCatalog_1.ITEMS))
            p.items[id] = (p.items[id] || 0) + 10;
    else if (kind === 'mats') {
        const a = (p.adv ?? (p.adv = { stars: {}, gifts: {}, mats: {}, trips: [], wins: 0, crafted: 0 }));
        for (const id of Object.keys(petWorld_1.MATS))
            a.mats[id] = (a.mats[id] || 0) + 50;
    }
    else if (kind === 'gear') {
        for (const id of Object.keys(petCatalog_1.GEAR))
            (_a = p.gear)[id] ?? (_a[id] = 0);
    }
    else {
        const h = (p.house ?? (p.house = { items: {}, place: {}, hearts: 0, book: [], gifts: [] }));
        for (const [id, x] of Object.entries(petHouseItems_1.HOUSE_ITEMS))
            if (x.price)
                (_b = h.items)[id] ?? (_b[id] = now);
    }
    (0, petData_1.savePets)();
    (0, petRun_1.touchPanel)(guildId);
    return `${exports.DEV_GIFTS[kind][0]} 완료!`;
}
