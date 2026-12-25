"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.verb = exports.TACTIC_BONUS = exports.powerOf = exports.PVP_WEAR = exports.clubOf = void 0;
exports.baseStats = baseStats;
exports.wornSet = wornSet;
exports.fighterOf = fighterOf;
exports.myFighter = myFighter;
exports.fight = fight;
exports.raidFight = raidFight;
const playPets_1 = require("./playPets");
const petData_1 = require("./petData");
const petEffects_1 = require("./petEffects");
const petCatalog_1 = require("./petCatalog");
function baseStats(species, level) {
    const t = petCatalog_1.TRAITS[species] ?? petCatalog_1.TRAITS.dog;
    return { hp: (140 + 9 * level) * t.hp, atk: (20 + 1.6 * level) * t.atk, def: (12 + level) * t.def, spd: (12 + 0.3 * level) * t.spd, crit: 0.08 + t.crit };
}
const clubOf = (guildId, userId) => (0, petData_1.peekPets)(guildId).clubs.find(c => c.members.includes(userId)) ?? null;
exports.clubOf = clubOf;
function wornSet(equip, level) {
    const l = Object.values(equip).map(id => (id && petCatalog_1.GEAR[id] && level >= petCatalog_1.GEAR[id].level ? petCatalog_1.GEAR[id].set : undefined));
    return l.length === 3 && l[0] && l.every(x => x === l[0]) ? l[0] : null;
}
exports.PVP_WEAR = 0.5;
function fighterOf(guildId, userId, pet, now = Date.now(), statLevel = pet.level, wearRate = 1) {
    const s = baseStats(pet.species, statLevel), p = (0, petData_1.peekPlayer)(guildId, userId);
    for (const id of Object.values(p.equip)) {
        const g = id ? petCatalog_1.GEAR[id] : undefined;
        if (!g || pet.level < g.level)
            continue;
        const m = 1 + (p.gear[id] || 0) * petCatalog_1.ENHANCE_STEP;
        s.hp += (g.hp || 0) * m;
        s.atk += (g.atk || 0) * m;
        s.def += (g.def || 0) * m;
        s.spd += (g.spd || 0) * m;
        s.crit += (g.crit || 0) * m;
    }
    const buff = (k) => { const b = p.buffs[k]; return b && b.until > now ? b.power : 0; };
    const club = (0, exports.clubOf)(guildId, userId), cb = club ? (0, petCatalog_1.guildLevel)(club.exp).level * petCatalog_1.GUILD_BONUS : 0, sb = pet.stars * petCatalog_1.STAR_BONUS, set = petCatalog_1.GEAR_SETS[wornSet(p.equip, pet.level) ?? ''], wear = (0, petEffects_1.effectsOf)(p.house), wr = wearRate / 100;
    const mood = (pet.full < 15 ? 0.8 : 1) * (pet.happy >= 70 ? 1.05 : 1);
    return {
        name: pet.name, emoji: pet.emoji, level: pet.level, skill: (petCatalog_1.TRAITS[pet.species] ?? petCatalog_1.TRAITS.dog).skill,
        hp: Math.round(s.hp * (1 + buff('hp') + cb + sb + (set?.hp || 0) + wear.hp * wr)), atk: Math.round(s.atk * (1 + buff('atk') + cb + sb + (set?.atk || 0) + wear.atk * wr) * mood), def: Math.round(s.def * (1 + buff('def') + cb + sb + (set?.def || 0) + wear.def * wr)),
        spd: Math.round(s.spd * (1 + wear.spd * wr)), crit: Math.min(0.6, s.crit + buff('crit') + (set?.crit || 0) + wear.crit * wr),
    };
}
function myFighter(guildId, userId, now = Date.now()) { const p = (0, playPets_1.petOf)(guildId, userId, now); return p ? fighterOf(guildId, userId, p, now) : null; }
const powerOf = (f) => Math.round(f.hp * 0.35 + f.atk * 3 * (1 + f.crit) + f.def * 2 + f.spd);
exports.powerOf = powerOf;
exports.TACTIC_BONUS = 1.2;
const reduce = (def) => 100 / (100 + def * 2);
function strike(a, d, rng) {
    const dodge = Math.max(0.03, Math.min(0.2, 0.05 + (d.spd - a.spd) * 0.006));
    if (rng() < dodge)
        return { kind: 'miss', dmg: 0 };
    const skill = rng() < 0.18, crit = !skill && rng() < a.crit;
    return { kind: skill ? 'skill' : crit ? 'crit' : 'hit', dmg: Math.max(1, Math.round(a.atk * (0.85 + rng() * 0.3) * reduce(d.def) * (skill ? 1.7 : crit ? 1.6 : 1))) };
}
function fight(a, b, ta, tb, rng = Math.random) {
    const edge = petCatalog_1.TACTICS[ta].beats === tb ? 0 : petCatalog_1.TACTICS[tb].beats === ta ? 1 : null, hp = [a.hp, b.hp], turns = [];
    const mood = (x) => ({ ...x, atk: x.atk * (0.8 + rng() * 0.4) }), f = [mood(a), mood(b)];
    let who = a.spd > b.spd || (a.spd === b.spd && rng() < 0.5) ? 0 : 1;
    while (hp[0] > 0 && hp[1] > 0 && turns.length < 30) {
        const o = who ? 0 : 1, s = strike(f[who], f[o], rng), dmg = Math.round(s.dmg * (edge === who ? exports.TACTIC_BONUS : 1));
        hp[o] = Math.max(0, hp[o] - dmg);
        turns.push({ by: who, kind: s.kind, dmg, hp: [hp[0], hp[1]] });
        who = o;
    }
    const win = hp[1] <= 0 ? true : hp[0] <= 0 ? false : hp[0] / a.hp > hp[1] / b.hp;
    return { win, turns, hp, max: [a.hp, b.hp], edge };
}
function raidFight(a, boss, weak, rng = Math.random) {
    const b = { hp: 0, atk: boss.atk, def: boss.def, spd: 12, crit: 0.05 };
    let hp = a.hp, dmg = 0, turns = 0, skills = 0, crits = 0;
    while (turns < 10 && hp > 0) {
        const s = strike(a, b, rng);
        turns++;
        dmg += Math.round(s.dmg * (weak ? 1.3 : 1));
        if (s.kind === 'skill')
            skills++;
        if (s.kind === 'crit')
            crits++;
        hp -= strike(b, a, rng).dmg;
    }
    return { dmg, turns, fainted: hp <= 0, skills, crits };
}
const verb = (t, skill) => t.kind === 'skill' ? `필살기 '${skill}'` : t.kind === 'crit' ? '치명타' : t.kind === 'miss' ? '빗나감' : '공격';
exports.verb = verb;
