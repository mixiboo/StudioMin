import { HOUSE_ITEMS, SPOTS, type AnySpot } from './petHouseItems';
import type { HouseRecord } from './petData';

// 펫 집 가구와 펫 옷이 주는 효과예요. 숫자를 바꾸고 싶으면 여기만 고치면 돼요.
// 규칙은 하나예요. 옷은 싸울 때, 가구는 키울 때 도움이 되고, 놓거나 입고 있는 동안에만 효과가 나요.
// 비싼 물건일수록 단계가 높아요. 같은 효과는 더해지고, 종류마다 정한 한도(cap)까지만 받아요.

export type EffectKind = 'atk' | 'def' | 'hp' | 'spd' | 'crit' | 'food' | 'save' | 'play' | 'train' | 'point' | 'rest' | 'mat';
export type Effects = Record<EffectKind, number>;
/** unit은 한 단계마다 오르는 양(%), cap은 모두 더했을 때의 한도(%) */
export const EFFECTS: Record<EffectKind, { name: string; emoji: string; desc: string; unit: number; cap: number; battle?: true }> = {
    atk: { name: '공격력', emoji: '⚔️', desc: '대결, 모험, 레이드에서 더 세게 때려요', unit: 1, cap: 10, battle: true },
    def: { name: '방어력', emoji: '🛡️', desc: '맞을 때 피해를 덜 받아요', unit: 1, cap: 10, battle: true },
    hp: { name: '체력', emoji: '❤️', desc: '싸울 때 더 오래 버텨요', unit: 1, cap: 10, battle: true },
    spd: { name: '속도', emoji: '💨', desc: '먼저 때리고 공격을 더 잘 피해요', unit: 2, cap: 20, battle: true },
    crit: { name: '치명타', emoji: '🎯', desc: '치명타가 더 자주 나와요', unit: 0.5, cap: 5, battle: true },
    food: { name: '밥 경험치', emoji: '🍚', desc: '밥을 먹을 때 경험치를 더 받아요', unit: 2, cap: 50 },
    save: { name: '밥값 할인', emoji: '🧺', desc: '내가 사 주는 밥이 싸져요', unit: 2, cap: 40 },
    play: { name: '놀아주기 보상', emoji: '🧶', desc: '놀아 줄 때 경험치와 포인트를 더 받아요', unit: 4, cap: 100 },
    train: { name: '훈련 경험치', emoji: '📚', desc: '대결, 모험, 레이드, 미니게임 경험치를 더 받아요', unit: 1.5, cap: 30 },
    point: { name: '추가 포인트', emoji: '💰', desc: '대결, 모험, 탐험, 레이드 포인트를 더 받아요', unit: 2, cap: 30 },
    rest: { name: '기력 회복', emoji: '⚡', desc: '기력이 더 빨리 차요', unit: 2, cap: 30 },
    mat: { name: '탐험 재료', emoji: '🧭', desc: '탐험 보낸 펫이 재료를 더 찾아와요', unit: 3, cap: 50 },
};
export const EFFECT_KINDS = Object.keys(EFFECTS) as EffectKind[];

const list = (kind: EffectKind, ids: string) => ids.split(' ').map((id): [string, EffectKind] => [id, kind]);
/** 물건마다 어떤 효과를 주는지. 새 물건을 만들면 여기에도 적어 주세요(tests/펫효과검사.cjs가 확인해요). */
export const ITEM_EFFECT: Record<string, EffectKind> = Object.fromEntries([
    // 옷: 싸울 때
    ...list('atk', 'h_cap h_grad h_crown n_tie bone mic wand a_wing'),
    ...list('def', 'h_flower h_straw h_halo n_scarf n_pearl bouquet umbrella a_snow'),
    ...list('hp', 'h_sprout h_ribbon h_santa n_bluescarf n_lei carrot lolli a_heart a_rainbow'),
    ...list('spd', 'h_party h_bunny n_bell balloon boba pad a_note a_petal'),
    ...list('crit', 'h_top n_bow rod camera a_spark'),
    // 가구: 키울 때
    ...list('food', 'w_mint f_oak f_grass r_flower picture heartneon plant tulip cake pumpkin k_sea'),
    ...list('save', 'f_walnut toilet basket teapot'),
    ...list('play', 'w_lavender w_heart w_sakura f_carpet r_heart c_flag c_balloon kite guitarw noteneon tv slide carousel yarn bear k_rocket'),
    ...list('train', 'w_brick w_night f_tile r_star c_light dart galaxywin pc ferris ball books clock drum k_volcano k_sky k_sword'),
    ...list('point', 'w_clover w_aurora f_cloud r_rainbow c_lantern mirror citywin rainbow xmastree fountain giftbox doll k_desert k_trophy k_planet'),
    ...list('rest', 'w_cloud w_snow f_snow r_round c_star window chime chair bed sofa bath candle radio k_snow k_shield'),
    ...list('mat', 'w_wood f_sand r_paw map forestwin tent palm cactus orb k_forest'),
]);
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
/** 물건의 단계(1~6). 값으로 정하고, 기념품은 4단계예요. */
export const itemTier = (price: number | null) => (price === null ? 4 : price === 0 ? 1 : price <= 400 ? 2 : price <= 900 ? 3 : price <= 1800 ? 4 : price < 5000 ? 5 : 6);
export function itemEffect(id: string): { kind: EffectKind; value: number } | null {
    if (!own(HOUSE_ITEMS, id) || !own(ITEM_EFFECT, id)) return null;
    const x = HOUSE_ITEMS[id], kind = ITEM_EFFECT[id]; return { kind, value: EFFECTS[kind].unit * itemTier(x.price) };
}
export const effectText = (kind: EffectKind, value: number) => `${EFFECTS[kind].name} ${kind === 'save' ? '' : '+'}${value}%${kind === 'crit' ? 'p' : ''}`;
/** 물건 하나의 효과를 짧은 글로. 예: 공격력 +3% */
export const itemEffectText = (id: string) => { const e = itemEffect(id); return e ? effectText(e.kind, e.value) : ''; };

/** 자리마다 놓인 물건의 효과를 더해요(단위 %). 산 적 없거나 자리에 안 맞는 물건은 세지 않아요. */
export function effectsOf(house: HouseRecord | undefined): Effects {
    const sum = Object.fromEntries(EFFECT_KINDS.map(k => [k, 0])) as Effects;
    for (const [spot, id] of Object.entries(house?.place ?? {})) {
        if (!own(SPOTS, spot) || !own(HOUSE_ITEMS, id) || HOUSE_ITEMS[id].kind !== SPOTS[spot as AnySpot].kind) continue;
        // 기념품은 조건을 이뤄야만 놓을 수 있어서, 놓여 있으면 얻은 거예요.
        if (HOUSE_ITEMS[id].price && !own(house!.items, id)) continue;
        const e = itemEffect(id); if (e) sum[e.kind] += e.value;
    }
    for (const k of EFFECT_KINDS) sum[k] = Math.min(EFFECTS[k].cap, Math.round(sum[k] * 10) / 10);
    return sum;
}
/** 켜져 있는 효과만 [종류, 값]으로. 큰 것이 앞이에요. */
export const activeEffects = (e: Effects) => EFFECT_KINDS.filter(k => e[k] > 0).map(k => ({ kind: k, value: e[k], name: EFFECTS[k].name, emoji: EFFECTS[k].emoji, desc: EFFECTS[k].desc, cap: EFFECTS[k].cap, battle: !!EFFECTS[k].battle, text: effectText(k, e[k]) }));
