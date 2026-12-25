import { funUser, setPoints } from './fun';
import { peekUser, savePlay } from './playData';
import { MAX_STARS, petLevel, petNeed, petOf } from './playPets';
import { ENERGY_MAX, GEAR, ITEMS } from './petCatalog';
import { peekPets, peekPlayer, player, savePets } from './petData';
import { MATS } from './petWorld';
import { HOUSE_ITEMS } from './petHouseItems';
import { touchPanel } from './petRun';

// 개발자 계정이 자기 펫을 시험할 때 쓰는 조절 기능이에요.
// 늘 부른 사람 본인의 것만 바꾸고, 다른 멤버를 고르는 길은 만들지 않아요. 개발자인지는 부르는 쪽에서 확인해요.

export const DEV_LIMITS = { points: 100_000_000, level: 100, stars: MAX_STARS, full: 100, happy: 100, energy: 99, trophy: 5000 } as const;
export type DevField = keyof typeof DEV_LIMITS;
export const DEV_NAMES: Record<DevField, string> = { points: '포인트', level: '레벨', stars: '별', full: '배부름', happy: '기분', energy: '기력', trophy: '트로피' };
export const DEV_GIFTS = { fill: ['가득 채우기', '배부름과 기분, 기력을 채우고 기다리는 시간을 없애요'], items: ['아이템 10개씩', '부스터와 드링크, 알, 상자를 종류마다 10개씩 받아요'], mats: ['재료 50개씩', '모험 재료를 종류마다 50개씩 받아요'], gear: ['모든 장비', '아직 없는 장비를 모두 받아요'], house: ['모든 가구와 옷', '상점에서 파는 물건을 모두 받아요'] } as const;
export type DevGift = keyof typeof DEV_GIFTS;

const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
function mine(guildId: string, userId: string) { const p = peekUser(guildId, userId).pet; if (!p) throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!'); return p; }
export function devView(guildId: string, userId: string) {
    const p = petOf(guildId, userId), me = peekPlayer(guildId, userId);
    return p && { points: funUser(guildId, userId).points, level: p.level, stars: p.stars, full: p.full, happy: p.happy, energy: me.energy, trophy: me.trophy };
}
/** 적은 값만 바꿔요. 하나라도 틀리면 아무것도 바꾸지 않아요. */
export function devSetPet(guildId: string, userId: string, patch: Partial<Record<DevField, unknown>>, now = Date.now()): string[] {
    const pet = mine(guildId, userId), next: Partial<Record<DevField, number>> = {};
    for (const k of Object.keys(DEV_LIMITS) as DevField[]) {
        const raw = patch[k]; if (raw === undefined || raw === null || String(raw).trim() === '') continue;
        const n = Number(String(raw).replace(/,/g, '').trim()), low = k === 'level' ? 1 : 0;
        if (!Number.isInteger(n) || n < low || n > DEV_LIMITS[k]) throw new Error(`${DEV_NAMES[k]}: ${low}~${DEV_LIMITS[k].toLocaleString()} 사이의 정수로 적어 주세요.`);
        next[k] = n;
    }
    const keys = Object.keys(next) as DevField[]; if (!keys.length) throw new Error('바꿀 값을 하나 이상 적어 주세요.');
    const p = player(guildId, userId);
    if (next.level !== undefined && next.level !== petLevel(pet.exp).level) { let exp = 0; for (let l = 1; l < next.level; l++) exp += petNeed(l); pet.exp = exp; p.rewarded = Math.max(p.rewarded, next.level); /* 건너뛴 레벨의 보상이 한꺼번에 나오지 않게 해요. */ }
    if (next.stars !== undefined) pet.stars = next.stars;
    // 배부름과 기분은 지금 시각 기준으로 적어요. 하나만 바꿔도 다른 하나는 그대로예요.
    if (next.full !== undefined || next.happy !== undefined) { const v = petOf(guildId, userId, now)!; pet.full = next.full ?? v.full; pet.happy = next.happy ?? v.happy; pet.at = now; }
    if (next.energy !== undefined) { p.energy = next.energy; p.energyAt = now; }
    if (next.trophy !== undefined) p.trophy = next.trophy;
    savePlay(); savePets(); if (next.points !== undefined) setPoints(guildId, userId, next.points, '개발자 조절');
    touchPanel(guildId); return keys.map(k => `${DEV_NAMES[k]} ${next[k]!.toLocaleString()}`);
}
export function devGift(guildId: string, userId: string, kind: unknown, now = Date.now()): string {
    if (typeof kind !== 'string' || !own(DEV_GIFTS, kind)) throw new Error('받을 것을 다시 골라 주세요.');
    const pet = mine(guildId, userId), p = player(guildId, userId);
    if (kind === 'fill') {
        pet.full = pet.happy = 100; pet.at = now; delete pet.lastPlay; p.energy = Math.max(p.energy, ENERGY_MAX); p.energyAt = now; savePlay();
        const hit = peekPets(guildId).raid?.hits[userId]; if (hit) hit.at = 0;
    } else if (kind === 'items') for (const id of Object.keys(ITEMS)) p.items[id] = (p.items[id] || 0) + 10;
    else if (kind === 'mats') { const a = (p.adv ??= { stars: {}, gifts: {}, mats: {}, trips: [], wins: 0, crafted: 0 }); for (const id of Object.keys(MATS)) a.mats[id] = (a.mats[id] || 0) + 50; }
    else if (kind === 'gear') { for (const id of Object.keys(GEAR)) p.gear[id] ??= 0; }
    else { const h = (p.house ??= { items: {}, place: {}, hearts: 0, book: [], gifts: [] }); for (const [id, x] of Object.entries(HOUSE_ITEMS)) if (x.price) h.items[id] ??= now; }
    savePets(); touchPanel(guildId); return `${DEV_GIFTS[kind as DevGift][0]} 완료!`;
}
