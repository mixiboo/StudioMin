// 펫 대결·레이드에서 쓰는 아이템, 장비, 전술, 보스, 등급 목록이에요. 숫자를 바꾸고 싶으면 여기만 고치면 돼요.

export const MIN_BATTLE_LEVEL = 3;
/** 레벨업 보상 포인트: 레벨 × 10, 이 값까지만 줘요. */
export const LEVEL_POINTS_MAX = 300;
export const ENERGY_MAX = 12;
export const ENERGY_REGEN = 20 * 60_000;

// ── 전술: 돌격 > 기습 > 방어 > 돌격 (가위바위보처럼 이기는 쪽이 피해를 20% 더 줘요) ──
export const TACTICS = {
    rush: { name: '돌격', emoji: '⚔️', beats: 'sneak' },
    sneak: { name: '기습', emoji: '💨', beats: 'guard' },
    guard: { name: '방어', emoji: '🛡️', beats: 'rush' },
} as const;
export type Tactic = keyof typeof TACTICS;
export const isTactic = (v: unknown): v is Tactic => typeof v === 'string' && Object.prototype.hasOwnProperty.call(TACTICS, v);

// ── 펫 종류마다 다른 능력치와 필살기 ──
export interface Trait { hp: number; atk: number; def: number; spd: number; crit: number; skill: string; type: string }
export const TRAITS: Record<string, Trait> = {
    dog: { hp: 1.05, atk: 1, def: 1.05, spd: 0.95, crit: 0, skill: '왕왕 돌진', type: '든든형' },
    cat: { hp: 0.95, atk: 1.02, def: 0.95, spd: 1.2, crit: 0.05, skill: '냥냥 펀치', type: '치명타형' },
    rabbit: { hp: 0.97, atk: 0.97, def: 0.97, spd: 1.25, crit: 0.04, skill: '깡충 발차기', type: '속도형' },
    hamster: { hp: 1, atk: 1, def: 1, spd: 1.1, crit: 0.02, skill: '도토리 폭탄', type: '균형형' },
    penguin: { hp: 1.13, atk: 0.97, def: 1.1, spd: 0.8, crit: 0, skill: '배치기 슬라이딩', type: '방어형' },
    fox: { hp: 0.96, atk: 1.05, def: 0.95, spd: 1.1, crit: 0.03, skill: '여우불', type: '공격형' },
    unicorn: { hp: 1.08, atk: 0.98, def: 1.02, spd: 1, crit: 0.01, skill: '무지개 뿔', type: '체력형' },
    dragon: { hp: 1.02, atk: 1.1, def: 1, spd: 0.85, crit: 0, skill: '화염 숨결', type: '공격형' },
    chick: { hp: 0.97, atk: 0.97, def: 0.97, spd: 1.25, crit: 0.04, skill: '삐약 돌격', type: '속도형' },
    pig: { hp: 1.08, atk: 0.98, def: 1.02, spd: 1, crit: 0.01, skill: '꿀꿀 박치기', type: '체력형' },
    mouse: { hp: 1, atk: 1, def: 1, spd: 1.1, crit: 0.02, skill: '치즈 던지기', type: '균형형' },
    frog: { hp: 0.97, atk: 0.97, def: 0.97, spd: 1.25, crit: 0.04, skill: '혀 채찍', type: '속도형' },
    panda: { hp: 1.13, atk: 0.97, def: 1.1, spd: 0.8, crit: 0, skill: '대나무 휘두르기', type: '방어형' },
    koala: { hp: 1.08, atk: 0.98, def: 1.02, spd: 1, crit: 0.01, skill: '유칼립투스 낮잠', type: '체력형' },
    bear: { hp: 1.05, atk: 1, def: 1.05, spd: 0.95, crit: 0, skill: '꿀단지 펀치', type: '든든형' },
    duck: { hp: 1, atk: 1, def: 1, spd: 1.1, crit: 0.02, skill: '물장구 폭풍', type: '균형형' },
    turtle: { hp: 1.13, atk: 0.97, def: 1.1, spd: 0.8, crit: 0, skill: '등껍질 회전', type: '방어형' },
    hedgehog: { hp: 1.05, atk: 1, def: 1.05, spd: 0.95, crit: 0, skill: '가시 구르기', type: '든든형' },
    sheep: { hp: 1.08, atk: 0.98, def: 1.02, spd: 1, crit: 0.01, skill: '폭신폭신 돌진', type: '체력형' },
    monkey: { hp: 0.96, atk: 1.05, def: 0.95, spd: 1.1, crit: 0.03, skill: '바나나 던지기', type: '공격형' },
    tiger: { hp: 1.02, atk: 1.1, def: 1, spd: 0.85, crit: 0, skill: '호랑이 발톱', type: '공격형' },
    lion: { hp: 1.05, atk: 1, def: 1.05, spd: 0.95, crit: 0, skill: '사자후', type: '든든형' },
    wolf: { hp: 0.96, atk: 1.05, def: 0.95, spd: 1.1, crit: 0.03, skill: '달밤의 울음', type: '공격형' },
    owl: { hp: 0.95, atk: 1.02, def: 0.95, spd: 1.2, crit: 0.05, skill: '밤의 눈', type: '치명타형' },
    dolphin: { hp: 1, atk: 1, def: 1, spd: 1.1, crit: 0.02, skill: '초음파', type: '균형형' },
    shark: { hp: 1.02, atk: 1.1, def: 1, spd: 0.85, crit: 0, skill: '심해의 이빨', type: '공격형' },
    peacock: { hp: 0.95, atk: 1.02, def: 0.95, spd: 1.2, crit: 0.05, skill: '오색 깃털', type: '치명타형' },
    trex: { hp: 1.02, atk: 1.1, def: 1, spd: 0.85, crit: 0, skill: '공룡 포효', type: '공격형' },
    whale: { hp: 1.13, atk: 0.97, def: 1.1, spd: 0.8, crit: 0, skill: '거대한 물기둥', type: '방어형' },
    ghost: { hp: 0.96, atk: 1.05, def: 0.95, spd: 1.1, crit: 0.03, skill: '깜짝 놀래키기', type: '공격형' },
    butterfly: { hp: 0.97, atk: 0.97, def: 0.97, spd: 1.25, crit: 0.04, skill: '꽃가루 바람', type: '속도형' },
    flamingo: { hp: 1, atk: 1, def: 1, spd: 1.1, crit: 0.02, skill: '한 발 회전', type: '균형형' },
    raccoon: { hp: 0.95, atk: 1.02, def: 0.95, spd: 1.2, crit: 0.05, skill: '단풍 속 기습', type: '치명타형' },
    snowman: { hp: 1.13, atk: 0.97, def: 1.1, spd: 0.8, crit: 0, skill: '눈덩이 굴리기', type: '방어형' },
};

// ── 소모품 ──
export type BuffKind = 'atk' | 'def' | 'hp' | 'crit' | 'exp' | 'shield';
export interface Consumable { name: string; emoji: string; desc: string; /** null이면 상점에서 팔지 않아요 */ price: number | null; buff?: { kind: BuffKind; power: number; minutes: number }; energy?: number; box?: 'silver' | 'gold'; egg?: 'basic' | 'shiny' }
export const ITEMS: Record<string, Consumable> = {
    atk1: { name: '공격력 부스터', emoji: '🔥', desc: '1시간 동안 공격력 +15%', price: 150, buff: { kind: 'atk', power: 0.15, minutes: 60 } },
    atk2: { name: '고급 공격력 부스터', emoji: '🌋', desc: '1시간 동안 공격력 +30%', price: 400, buff: { kind: 'atk', power: 0.3, minutes: 60 } },
    def1: { name: '방어력 부스터', emoji: '🧱', desc: '1시간 동안 방어력 +20%', price: 150, buff: { kind: 'def', power: 0.2, minutes: 60 } },
    def2: { name: '고급 방어력 부스터', emoji: '🏰', desc: '1시간 동안 방어력 +40%', price: 400, buff: { kind: 'def', power: 0.4, minutes: 60 } },
    hp1: { name: '체력 부스터', emoji: '💗', desc: '1시간 동안 체력 +20%', price: 200, buff: { kind: 'hp', power: 0.2, minutes: 60 } },
    crit1: { name: '행운 부스터', emoji: '🍀', desc: '1시간 동안 치명타 확률 +15%', price: 250, buff: { kind: 'crit', power: 0.15, minutes: 60 } },
    exp1: { name: '경험치 부스터', emoji: '📚', desc: '1시간 동안 대결·레이드·모험·미니게임 경험치 2배', price: 500, buff: { kind: 'exp', power: 1, minutes: 60 } },
    shield: { name: '트로피 보호막', emoji: '🔰', desc: '24시간 동안 누가 도전해서 져도 트로피가 줄지 않아요', price: 300, buff: { kind: 'shield', power: 1, minutes: 1440 } },
    energy: { name: '기력 드링크', emoji: '⚡', desc: '기력을 5 채워요', price: 200, energy: 5 },
    egg1: { name: '펫 알', emoji: '🥚', desc: '새 펫이 태어나요 (일반 70% 희귀 24% 영웅 5% 전설 1%)', price: 1000, egg: 'basic' },
    egg2: { name: '반짝이는 알', emoji: '🌟', desc: '희귀 62% 영웅 30% 전설 8%. 도감·레벨·시즌·모험 보상이에요', price: null, egg: 'shiny' },
    box1: { name: '은빛 상자', emoji: '🎁', desc: '부스터나 일반~영웅 장비가 하나 나와요. 레이드·대항전·모험 보상이에요', price: null, box: 'silver' },
    box2: { name: '황금 상자', emoji: '👑', desc: '희귀~전설 장비가 하나 나와요. 레이드 1등·시즌·모험 보상이에요', price: null, box: 'gold' },
};

// ── 장비 ──
export type Slot = 'weapon' | 'armor' | 'charm';
export const SLOTS: Record<Slot, { name: string; emoji: string }> = { weapon: { name: '무기', emoji: '🗡️' }, armor: { name: '방어구', emoji: '🦺' }, charm: { name: '장신구', emoji: '💍' } };
export const RARITY = [{ name: '일반', emoji: '⚪' }, { name: '희귀', emoji: '🔵' }, { name: '영웅', emoji: '🟣' }, { name: '전설', emoji: '🟡' }] as const;
export interface Gear { name: string; slot: Slot; rarity: number; level: number; price: number | null; /** 지역 장비면 그 지역 */ set?: string; atk?: number; def?: number; hp?: number; spd?: number; crit?: number }
export const GEAR: Record<string, Gear> = {
    w1: { name: '나무 막대기', slot: 'weapon', rarity: 0, level: 3, price: 600, atk: 5 },
    w2: { name: '강철 발톱', slot: 'weapon', rarity: 1, level: 8, price: 2000, atk: 11 },
    w3: { name: '번개 송곳니', slot: 'weapon', rarity: 2, level: 14, price: 6000, atk: 19, crit: 0.03 },
    w4: { name: '별을 가르는 검', slot: 'weapon', rarity: 3, level: 20, price: null, atk: 30, crit: 0.06 },
    a1: { name: '포근한 조끼', slot: 'armor', rarity: 0, level: 3, price: 600, def: 4, hp: 15 },
    a2: { name: '가죽 갑옷', slot: 'armor', rarity: 1, level: 8, price: 2000, def: 9, hp: 35 },
    a3: { name: '기사단 갑옷', slot: 'armor', rarity: 2, level: 14, price: 6000, def: 15, hp: 65 },
    a4: { name: '용비늘 갑옷', slot: 'armor', rarity: 3, level: 20, price: null, def: 23, hp: 110 },
    c1: { name: '방울 목걸이', slot: 'charm', rarity: 0, level: 3, price: 600, spd: 3, hp: 10 },
    c2: { name: '네잎클로버 목걸이', slot: 'charm', rarity: 1, level: 8, price: 2000, spd: 5, crit: 0.04 },
    c3: { name: '달빛 펜던트', slot: 'charm', rarity: 2, level: 14, price: 6000, spd: 8, crit: 0.06, atk: 5 },
    c4: { name: '왕의 인장', slot: 'charm', rarity: 3, level: 20, price: null, spd: 12, crit: 0.09, atk: 10, def: 6 },
    // 모험 재료로 만드는 지역 장비. 같은 지역 세 개를 모두 끼면 GEAR_SETS 효과를 받아요.
    forest_w: { name: '나뭇가지 창', slot: 'weapon', rarity: 0, level: 5, price: null, set: 'forest', atk: 8 },
    forest_a: { name: '덩굴 조끼', slot: 'armor', rarity: 0, level: 5, price: null, set: 'forest', def: 6, hp: 22 },
    forest_c: { name: '도토리 목걸이', slot: 'charm', rarity: 0, level: 5, price: null, set: 'forest', hp: 15, spd: 4 },
    sea_w: { name: '산호 작살', slot: 'weapon', rarity: 1, level: 10, price: null, set: 'sea', atk: 14 },
    sea_a: { name: '조개 갑옷', slot: 'armor', rarity: 1, level: 10, price: null, set: 'sea', def: 11, hp: 45 },
    sea_c: { name: '진주 목걸이', slot: 'charm', rarity: 1, level: 10, price: null, set: 'sea', spd: 6, crit: 0.05 },
    desert_w: { name: '태양 단검', slot: 'weapon', rarity: 2, level: 17, price: null, set: 'desert', atk: 23, crit: 0.03 },
    desert_a: { name: '모래바람 망토', slot: 'armor', rarity: 2, level: 17, price: null, set: 'desert', def: 18, hp: 80 },
    desert_c: { name: '호박 부적', slot: 'charm', rarity: 2, level: 17, price: null, set: 'desert', atk: 6, spd: 9, crit: 0.07 },
    snow_w: { name: '고드름 창', slot: 'weapon', rarity: 2, level: 24, price: null, set: 'snow', atk: 33, crit: 0.04 },
    snow_a: { name: '눈꽃 갑옷', slot: 'armor', rarity: 2, level: 24, price: null, set: 'snow', def: 26, hp: 125 },
    snow_c: { name: '얼음 왕관', slot: 'charm', rarity: 2, level: 24, price: null, set: 'snow', atk: 10, def: 6, spd: 13, crit: 0.09 },
    volcano_w: { name: '용암 도끼', slot: 'weapon', rarity: 3, level: 32, price: null, set: 'volcano', atk: 43, crit: 0.06 },
    volcano_a: { name: '흑요석 갑옷', slot: 'armor', rarity: 3, level: 32, price: null, set: 'volcano', def: 34, hp: 170 },
    volcano_c: { name: '불씨 반지', slot: 'charm', rarity: 3, level: 32, price: null, set: 'volcano', atk: 14, def: 9, spd: 16, crit: 0.11 },
    sky_w: { name: '혜성 지팡이', slot: 'weapon', rarity: 3, level: 42, price: null, set: 'sky', atk: 55, crit: 0.08 },
    sky_a: { name: '은하수 망토', slot: 'armor', rarity: 3, level: 42, price: null, set: 'sky', def: 44, hp: 225 },
    sky_c: { name: '초승달 귀걸이', slot: 'charm', rarity: 3, level: 42, price: null, set: 'sky', atk: 19, def: 13, spd: 20, crit: 0.13 },
};
/** 같은 지역 장비 세 개를 모두 끼면 받는 효과(비율). crit만 확률을 그대로 더해요. */
export const GEAR_SETS: Record<string, { name: string; hp?: number; atk?: number; def?: number; crit?: number }> = {
    forest: { name: '숲지기 세트', hp: 0.08 }, sea: { name: '바다 세트', def: 0.12 }, desert: { name: '사막 세트', crit: 0.06 },
    snow: { name: '설산 세트', hp: 0.06, def: 0.08 }, volcano: { name: '화산 세트', atk: 0.1 }, sky: { name: '별빛 세트', hp: 0.06, atk: 0.06, def: 0.06 },
};
export function gearSetText(id: string) { const s = GEAR_SETS[id], p = (n?: number) => Math.round((n || 0) * 100); return [s.hp && `체력 +${p(s.hp)}%`, s.atk && `공격 +${p(s.atk)}%`, s.def && `방어 +${p(s.def)}%`, s.crit && `치명타 +${p(s.crit)}%`].filter(Boolean).join(' · '); }
export const ENHANCE_MAX = 10;
/** 강화 한 단계마다 장비 능력치가 8%씩 올라요. */
export const ENHANCE_STEP = 0.08;
/** +n에서 +(n+1)로 갈 때 성공 확률. 실패해도 단계는 내려가지 않아요. */
export const ENHANCE_RATE = [1, 1, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3];
export const enhanceCost = (rarity: number, plus: number) => (100 + 150 * rarity) * (plus + 1);
export function gearStatText(g: Gear, plus = 0) {
    const m = 1 + plus * ENHANCE_STEP, out: string[] = [];
    if (g.atk) out.push(`공격 +${Math.round(g.atk * m)}`); if (g.def) out.push(`방어 +${Math.round(g.def * m)}`); if (g.hp) out.push(`체력 +${Math.round(g.hp * m)}`);
    if (g.spd) out.push(`속도 +${Math.round(g.spd * m)}`); if (g.crit) out.push(`치명타 +${Math.round(g.crit * m * 100)}%`);
    return out.join(' · ');
}
/** 상자에서 나오는 것. 숫자는 뽑힐 비율이에요. */
export const BOXES: Record<'silver' | 'gold', [string, number][]> = {
    silver: [['atk1', 14], ['def1', 14], ['hp1', 12], ['crit1', 10], ['energy', 12], ['exp1', 8], ['w1', 5], ['a1', 5], ['c1', 5], ['w2', 4], ['a2', 4], ['c2', 4], ['w3', 1], ['a3', 1], ['c3', 1]],
    gold: [['atk2', 8], ['def2', 8], ['exp1', 9], ['w2', 11], ['a2', 11], ['c2', 11], ['w3', 11], ['a3', 11], ['c3', 11], ['w4', 3], ['a4', 3], ['c4', 3]],
};

// ── 랭크(트로피) ──
export const START_TROPHY = 1000;
export interface Tier { id: string; name: string; emoji: string; min: number; points: number; box?: string }
export const TIERS: Tier[] = [
    { id: 'bronze', name: '브론즈', emoji: '🥉', min: 0, points: 100 },
    { id: 'silver', name: '실버', emoji: '🥈', min: 1080, points: 200, box: 'box1' },
    { id: 'gold', name: '골드', emoji: '🥇', min: 1180, points: 400, box: 'box1' },
    { id: 'platinum', name: '플래티넘', emoji: '💠', min: 1300, points: 700, box: 'box1' },
    { id: 'diamond', name: '다이아', emoji: '💎', min: 1450, points: 1200, box: 'box2' },
    { id: 'master', name: '마스터', emoji: '🔮', min: 1650, points: 2000, box: 'box2' },
    { id: 'challenger', name: '챌린저', emoji: '👑', min: 1900, points: 3000, box: 'box2' },
];
export function tierOf(trophy: number) { let t = TIERS[0]; for (const x of TIERS) if (trophy >= x.min) t = x; return t; }
export function nextTier(trophy: number) { return TIERS.find(x => x.min > trophy) ?? null; }

// ── 레이드 보스 ──
export interface Boss { id: string; name: string; emoji: string; desc: string; weak: Tactic; atk: number; def: number }
export const BOSSES: Boss[] = [
    { id: 'slime', name: '왕 슬라임', emoji: '🟢', desc: '말랑말랑하지만 엄청나게 커요.', weak: 'rush', atk: 0.9, def: 0.8 },
    { id: 'golem', name: '바위 골렘', emoji: '🗿', desc: '단단한 몸 뒤쪽에 틈이 있어요.', weak: 'sneak', atk: 0.95, def: 1.3 },
    { id: 'kraken', name: '심해 크라켄', emoji: '🦑', desc: '여덟 다리를 마구 휘둘러요. 버티면 지쳐요.', weak: 'guard', atk: 1.2, def: 0.9 },
    { id: 'phoenix', name: '불꽃 피닉스', emoji: '🐦‍🔥', desc: '하늘에서 내려올 때가 기회예요.', weak: 'sneak', atk: 1.15, def: 0.9 },
    { id: 'yeti', name: '눈보라 예티', emoji: '❄️', desc: '느리지만 한 방이 무거워요.', weak: 'rush', atk: 1.1, def: 1.1 },
    { id: 'reaper', name: '그림자 사신', emoji: '💀', desc: '방패로 낫을 막으면 빈틈이 생겨요.', weak: 'guard', atk: 1.25, def: 1 },
];
export const bossOf = (id: string) => BOSSES.find(b => b.id === id) ?? BOSSES[0];

// ── 길드 ──
export const GUILD_COST = 1000, GUILD_MAX = 20, GUILD_MAX_LEVEL = 10;
/** 길드 레벨 1마다 길드원 펫의 공격·방어·체력이 1%씩 올라요. */
export const GUILD_BONUS = 0.01;
export const guildNeed = (level: number) => 200 * level;
export function guildLevel(exp: number) { let level = 1, rest = exp; while (level < GUILD_MAX_LEVEL && rest >= guildNeed(level)) { rest -= guildNeed(level); level++; } return { level, current: rest, needed: level >= GUILD_MAX_LEVEL ? 0 : guildNeed(level) }; }
export const GUILD_EMOJIS = ['🌙', '⭐', '🔥', '🌊', '🌸', '🍀', '⚡', '🐾', '🦴', '👑', '🛡️', '🎀'];

// ── 알과 도감 ──
/** 알에서 나올 희귀도 비율(%): 일반, 희귀, 영웅, 전설. 같은 희귀도 안에서는 모두 똑같은 확률이에요. 바꾸면 ITEMS의 설명도 같이 바꿔 주세요. */
export const EGG_RATES: Record<'basic' | 'shiny', [number, number, number, number]> = { basic: [70, 24, 5, 1], shiny: [0, 62, 30, 8] };
/** 전설 없이 이만큼 열면 다음 알은 꼭 전설이에요. */
export const EGG_PITY = 40;
/** 별이 가득한 펫이 또 나오면 돌려주는 포인트(희귀도별) */
export const EGG_REFUND = [300, 500, 1000, 3000];
/** 별 하나마다 공격·방어·체력이 1%씩 올라요. */
export const STAR_BONUS = 0.01;
export const DEX_REWARDS: { n: number; points: number; egg?: 'egg1' | 'egg2' }[] = [{ n: 5, points: 500, egg: 'egg1' }, { n: 10, points: 1000, egg: 'egg2' }, { n: 15, points: 1500, egg: 'egg2' }, { n: 20, points: 2500, egg: 'egg2' }, { n: 25, points: 4000, egg: 'egg2' }, { n: 30, points: 10000 }];
