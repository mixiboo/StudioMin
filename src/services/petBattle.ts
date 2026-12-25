import type { PetView } from './playPets';
import { petOf } from './playPets';
import { peekPets, peekPlayer } from './petData';
import { effectsOf } from './petEffects';
import { ENHANCE_STEP, GEAR, GEAR_SETS, GUILD_BONUS, STAR_BONUS, TACTICS, TRAITS, guildLevel, type Slot, type Tactic } from './petCatalog';

// 펫 능력치 계산과 자동 전투. 여기서는 아무것도 저장하지 않아서 대결·대항전·레이드가 똑같은 규칙을 써요.

export interface Stats { hp: number; atk: number; def: number; spd: number; crit: number }
export interface Fighter extends Stats { name: string; emoji: string; level: number; skill: string }

/** 레벨과 종류만 본 기본 능력치 */
export function baseStats(species: string, level: number): Stats {
    const t = TRAITS[species] ?? TRAITS.dog;
    return { hp: (140 + 9 * level) * t.hp, atk: (20 + 1.6 * level) * t.atk, def: (12 + level) * t.def, spd: (12 + 0.3 * level) * t.spd, crit: 0.08 + t.crit };
}
export const clubOf = (guildId: string, userId: string) => peekPets(guildId).clubs.find(c => c.members.includes(userId)) ?? null;

/** 같은 지역 장비 세 개를 모두 끼고 있고 레벨도 되면 그 세트 id를 돌려줘요. */
export function wornSet(equip: Partial<Record<Slot, string>>, level: number): string | null {
    const l = Object.values(equip).map(id => (id && GEAR[id] && level >= GEAR[id].level ? GEAR[id].set : undefined));
    return l.length === 3 && l[0] && l.every(x => x === l[0]) ? l[0] : null;
}
/** 사람끼리 겨룰 때는 옷 효과를 절반만 써요. 포인트로 산 옷만으로 승패가 갈리지 않게 해요. */
export const PVP_WEAR = 0.5;
/** 장비, 펫 옷, 길드, 부스터, 배부름과 기분까지 모두 더한 능력치 */
export function fighterOf(guildId: string, userId: string, pet: PetView, now = Date.now(), statLevel = pet.level, wearRate = 1): Fighter {
    const s = baseStats(pet.species, statLevel), p = peekPlayer(guildId, userId);
    for (const id of Object.values(p.equip)) {
        const g = id ? GEAR[id] : undefined; if (!g || pet.level < g.level) continue; // 레벨이 모자란 펫으로 바꾸면 그 장비는 잠시 쉬어요.
        const m = 1 + (p.gear[id!] || 0) * ENHANCE_STEP;
        s.hp += (g.hp || 0) * m; s.atk += (g.atk || 0) * m; s.def += (g.def || 0) * m; s.spd += (g.spd || 0) * m; s.crit += (g.crit || 0) * m;
    }
    const buff = (k: 'atk' | 'def' | 'hp' | 'crit') => { const b = p.buffs[k]; return b && b.until > now ? b.power : 0; };
    const club = clubOf(guildId, userId), cb = club ? guildLevel(club.exp).level * GUILD_BONUS : 0, sb = pet.stars * STAR_BONUS, set = GEAR_SETS[wornSet(p.equip, pet.level) ?? ''], wear = effectsOf(p.house), wr = wearRate / 100;
    // 배가 고프면 힘이 빠지고, 기분이 좋으면 조금 더 잘 싸워요.
    const mood = (pet.full < 15 ? 0.8 : 1) * (pet.happy >= 70 ? 1.05 : 1);
    return {
        name: pet.name, emoji: pet.emoji, level: pet.level, skill: (TRAITS[pet.species] ?? TRAITS.dog).skill,
        hp: Math.round(s.hp * (1 + buff('hp') + cb + sb + (set?.hp || 0) + wear.hp * wr)), atk: Math.round(s.atk * (1 + buff('atk') + cb + sb + (set?.atk || 0) + wear.atk * wr) * mood), def: Math.round(s.def * (1 + buff('def') + cb + sb + (set?.def || 0) + wear.def * wr)),
        spd: Math.round(s.spd * (1 + wear.spd * wr)), crit: Math.min(0.6, s.crit + buff('crit') + (set?.crit || 0) + wear.crit * wr),
    };
}
export function myFighter(guildId: string, userId: string, now = Date.now()) { const p = petOf(guildId, userId, now); return p ? fighterOf(guildId, userId, p, now) : null; }
/** 한 숫자로 보는 전투력 */
export const powerOf = (f: Stats) => Math.round(f.hp * 0.35 + f.atk * 3 * (1 + f.crit) + f.def * 2 + f.spd);

export interface Turn { by: 0 | 1; kind: 'hit' | 'crit' | 'skill' | 'miss'; dmg: number; /** 맞은 뒤 두 쪽의 남은 체력 */ hp: [number, number] }
export interface FightResult { win: boolean; turns: Turn[]; hp: [number, number]; max: [number, number]; /** 전술에서 이긴 쪽(비기면 null) */ edge: 0 | 1 | null }
export const TACTIC_BONUS = 1.2;
const reduce = (def: number) => 100 / (100 + def * 2);
function strike(a: Stats, d: Stats, rng: () => number): { kind: Turn['kind']; dmg: number } {
    const dodge = Math.max(0.03, Math.min(0.2, 0.05 + (d.spd - a.spd) * 0.006));
    if (rng() < dodge) return { kind: 'miss', dmg: 0 };
    const skill = rng() < 0.18, crit = !skill && rng() < a.crit;
    return { kind: skill ? 'skill' : crit ? 'crit' : 'hit', dmg: Math.max(1, Math.round(a.atk * (0.85 + rng() * 0.3) * reduce(d.def) * (skill ? 1.7 : crit ? 1.6 : 1))) };
}
/** 두 펫이 자동으로 싸워요. 30번 안에 안 끝나면 남은 체력 비율로 정하고, 같으면 지키는 쪽이 이겨요. */
export function fight(a: Fighter, b: Fighter, ta: Tactic, tb: Tactic, rng: () => number = Math.random): FightResult {
    const edge = TACTICS[ta].beats === tb ? 0 : TACTICS[tb].beats === ta ? 1 : null, hp: [number, number] = [a.hp, b.hp], turns: Turn[] = [];
    // 그날의 컨디션: 대결마다 공격력이 ±20% 안에서 달라져서, 약한 펫도 가끔 이길 수 있어요.
    const mood = (x: Fighter) => ({ ...x, atk: x.atk * (0.8 + rng() * 0.4) }), f = [mood(a), mood(b)];
    let who: 0 | 1 = a.spd > b.spd || (a.spd === b.spd && rng() < 0.5) ? 0 : 1;
    while (hp[0] > 0 && hp[1] > 0 && turns.length < 30) {
        const o = who ? 0 : 1, s = strike(f[who], f[o], rng), dmg = Math.round(s.dmg * (edge === who ? TACTIC_BONUS : 1));
        hp[o] = Math.max(0, hp[o] - dmg); turns.push({ by: who, kind: s.kind, dmg, hp: [hp[0], hp[1]] });
        who = o;
    }
    const win = hp[1] <= 0 ? true : hp[0] <= 0 ? false : hp[0] / a.hp > hp[1] / b.hp;
    return { win, turns, hp, max: [a.hp, b.hp], edge };
}
export interface RaidFight { dmg: number; turns: number; fainted: boolean; skills: number; crits: number }
/** 레이드: 보스에게 최대 10번 공격해요. 그 전에 쓰러지면 거기까지 준 피해만 남아요. */
export function raidFight(a: Fighter, boss: { atk: number; def: number }, weak: boolean, rng: () => number = Math.random): RaidFight {
    const b: Stats = { hp: 0, atk: boss.atk, def: boss.def, spd: 12, crit: 0.05 }; let hp = a.hp, dmg = 0, turns = 0, skills = 0, crits = 0;
    while (turns < 10 && hp > 0) {
        const s = strike(a, b, rng); turns++; dmg += Math.round(s.dmg * (weak ? 1.3 : 1)); if (s.kind === 'skill') skills++; if (s.kind === 'crit') crits++;
        hp -= strike(b, a, rng).dmg;
    }
    return { dmg, turns, fainted: hp <= 0, skills, crits };
}
export const verb = (t: Turn, skill: string) => t.kind === 'skill' ? `필살기 '${skill}'` : t.kind === 'crit' ? '치명타' : t.kind === 'miss' ? '빗나감' : '공격';
