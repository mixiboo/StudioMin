import type { Tactic } from './petCatalog';

// 모험 지도, 재료, 탐험, 만들기 목록이에요. 숫자를 바꾸고 싶으면 여기만 고치면 돼요. 지역 장비의 능력치는 petCatalog.ts의 GEAR에 있어요.

/** like: 능력치를 빌려 올 펫 종류, main: 주로 쓰는 전술 */
export interface Mob { name: string; emoji: string; like: string; main: Tactic }
export interface Region { name: string; emoji: string; desc: string; /** 1단계와 10단계의 상대 레벨 */ from: number; to: number; mobs: Mob[]; boss: Mob & { desc: string }; /** 이 지역이 고향인 펫. 탐험에서 재료를 더 찾아요. */ home: string[] }
/** 지역마다 단계 수. 마지막 단계는 보스예요. */
export const STAGES = 10;
export const REGIONS: Record<string, Region> = {
    forest: { name: '속삭이는 숲', emoji: '🌲', desc: '나뭇잎이 바람에 이야기를 들려줘요.', from: 3, to: 9, home: ['rabbit', 'panda', 'koala', 'hedgehog', 'owl', 'butterfly', 'raccoon'],
        mobs: [{ name: '꼬물 애벌레', emoji: '🐛', like: 'hedgehog', main: 'guard' }, { name: '그늘 박쥐', emoji: '🦇', like: 'cat', main: 'sneak' }, { name: '성난 멧돼지', emoji: '🐗', like: 'fox', main: 'rush' }],
        boss: { name: '천 년 고목', emoji: '🌳', like: 'turtle', main: 'guard', desc: '굵은 뿌리로 단단히 버텨요. 정면으로는 잘 뚫리지 않아요.' } },
    sea: { name: '반짝이는 바다', emoji: '🌊', desc: '물결 아래에 오래된 배가 잠들어 있어요.', from: 9, to: 16, home: ['duck', 'turtle', 'dolphin', 'shark', 'whale', 'flamingo'],
        mobs: [{ name: '집게발 꽃게', emoji: '🦀', like: 'bear', main: 'guard' }, { name: '전기 해파리', emoji: '🪼', like: 'mouse', main: 'sneak' }, { name: '뾰족 복어', emoji: '🐡', like: 'monkey', main: 'rush' }],
        boss: { name: '대왕 문어', emoji: '🐙', like: 'pig', main: 'sneak', desc: '먹물 뒤에 숨어 있다가 조용히 다가와요.' } },
    desert: { name: '모래바람 사막', emoji: '🏜️', desc: '밤이 되면 모래가 노래해요.', from: 16, to: 23, home: ['hamster', 'mouse', 'lion', 'chick', 'trex'],
        mobs: [{ name: '모래 전갈', emoji: '🦂', like: 'cat', main: 'sneak' }, { name: '바위 뱀', emoji: '🐍', like: 'fox', main: 'rush' }, { name: '걷는 선인장', emoji: '🌵', like: 'hedgehog', main: 'guard' }],
        boss: { name: '황금 풍뎅이', emoji: '🪲', like: 'lion', main: 'rush', desc: '큰 뿔을 앞세우고 망설임 없이 달려들어요.' } },
    snow: { name: '얼음 설산', emoji: '🏔️', desc: '숨을 쉬면 입김이 별처럼 반짝여요.', from: 23, to: 31, home: ['penguin', 'wolf', 'sheep', 'bear', 'fox', 'snowman'],
        mobs: [{ name: '미끄럼 순록', emoji: '🦌', like: 'dragon', main: 'rush' }, { name: '하품하는 물범', emoji: '🦭', like: 'panda', main: 'guard' }, { name: '장난꾸러기 눈사람', emoji: '☃️', like: 'chick', main: 'sneak' }],
        boss: { name: '서리 곰 대장', emoji: '🐻‍❄️', like: 'bear', main: 'rush', desc: '커다란 앞발로 온 힘을 다해 내리쳐요.' } },
    volcano: { name: '불꽃 화산', emoji: '🌋', desc: '땅이 따뜻해서 발이 시리지 않아요.', from: 31, to: 40, home: ['dragon', 'tiger', 'monkey', 'pig', 'peacock'],
        mobs: [{ name: '불도마뱀', emoji: '🦎', like: 'chick', main: 'sneak' }, { name: '용암 바위', emoji: '🪨', like: 'turtle', main: 'guard' }, { name: '춤추는 불씨', emoji: '🔥', like: 'monkey', main: 'rush' }],
        boss: { name: '잿빛 화산룡', emoji: '🐲', like: 'dragon', main: 'guard', desc: '두꺼운 비늘을 웅크리고 때를 기다려요.' } },
    sky: { name: '별빛 성', emoji: '🌌', desc: '구름 위, 별이 태어나는 곳이에요.', from: 40, to: 50, home: ['unicorn', 'ghost', 'cat', 'dog', 'frog'],
        mobs: [{ name: '별 먹는 외계인', emoji: '👾', like: 'mouse', main: 'sneak' }, { name: '고장 난 로봇', emoji: '🤖', like: 'bear', main: 'guard' }, { name: '꼬마 혜성', emoji: '☄️', like: 'fox', main: 'rush' }],
        boss: { name: '그림자 달', emoji: '🌑', like: 'owl', main: 'sneak', desc: '빛이 닿지 않는 뒤쪽에서 나타나요.' } },
};
export const REGION_IDS = Object.keys(REGIONS);
/** 지역마다 상대가 얼마나 센지(1이면 장비 없는 같은 레벨 펫만큼). 뒤로 갈수록 앞 지역 장비가 있어야 이기기 쉬워요. 체력에는 그대로, 공격과 방어에는 REGION_HIT만큼만 더해요. */
export const REGION_POWER = [0.95, 1.12, 1.3, 1.5, 1.7, 1.9], REGION_HIT = 0.6, BOSS_HP = 2;
/** 상대가 주로 쓰는 전술을 실제로 낼 확률. 나머지는 다른 두 전술을 반씩 써요. */
export const MOB_HABIT = 0.7, BOSS_HABIT = 0.6;
/** 남은 체력이 이만큼 이상이면 별 3개, 2개예요. 이기기만 하면 1개예요. */
export const STAR_HP = [0.65, 0.3];
/** 한 지역에서 모은 별 수마다 한 번씩 받는 선물 */
export const STAR_GIFTS = [{ n: 10, item: 'box1' }, { n: 20, item: 'egg1' }, { n: 30, item: 'egg2' }];
/** 처음 깬 단계의 포인트(지역이 뒤로 갈수록 늘어요) */
export const clearPoints = (region: number, boss: boolean) => boss ? 220 + 110 * region : 20 + 10 * region;

// ── 재료: 지역마다 흔한 재료와 귀한 재료가 하나씩 ──
export interface Mat { name: string; emoji: string; region: string; rare: boolean }
export const MATS: Record<string, Mat> = {
    forest1: { name: '속삭이는 잎', emoji: '🍃', region: 'forest', rare: false }, forest2: { name: '숲의 심장', emoji: '💚', region: 'forest', rare: true },
    sea1: { name: '반짝이는 조개', emoji: '🐚', region: 'sea', rare: false }, sea2: { name: '바다의 눈물', emoji: '💧', region: 'sea', rare: true },
    desert1: { name: '노래하는 모래', emoji: '⏳', region: 'desert', rare: false }, desert2: { name: '태양석', emoji: '🔶', region: 'desert', rare: true },
    snow1: { name: '눈꽃 조각', emoji: '❄️', region: 'snow', rare: false }, snow2: { name: '만년 얼음', emoji: '🧊', region: 'snow', rare: true },
    volcano1: { name: '따뜻한 용암석', emoji: '🪨', region: 'volcano', rare: false }, volcano2: { name: '꺼지지 않는 불씨', emoji: '❤️‍🔥', region: 'volcano', rare: true },
    sky1: { name: '별가루', emoji: '✨', region: 'sky', rare: false }, sky2: { name: '별똥별 조각', emoji: '🌠', region: 'sky', rare: true },
};
/** 보스를 다시 이겼을 때 귀한 재료가 나올 확률 */
export const BOSS_GEM = 0.35;

// ── 탐험: 쉬는 펫을 몇 시간 보내면 재료를 찾아 와요 ──
export const TRIPS: Record<number, { mat: number; /** 귀한 재료를 찾을 확률 */ gem: number; exp: number; /** 작은 사건이 생길 확률 */ event: number }> = {
    1: { mat: 2, gem: 0.05, exp: 40, event: 0.2 },
    4: { mat: 6, gem: 0.25, exp: 120, event: 0.5 },
    8: { mat: 10, gem: 0.5, exp: 200, event: 0.8 },
};
/** 희귀도마다 재료를 더 찾는 비율, 고향일 때 더해지는 비율 */
export const TRIP_RARITY = [0, 0.1, 0.2, 0.3], TRIP_HOME = 0.5;
/** 이만큼 지역을 정복하면 한 번에 보낼 수 있는 펫이 한 마리씩 늘어요(처음에는 1마리). */
export const TRIP_SLOTS = [1, 3];
export const EVENTS: { text: string; w: number; mat?: number; gem?: number; points?: number; item?: string }[] = [
    { text: '시냇물을 따라가다가 재료를 더 찾았어요.', w: 24, mat: 3 },
    { text: '길 잃은 아기 새를 둥지에 데려다줬더니 포인트를 물어다 줬어요.', w: 20, points: 50 },
    { text: '친구가 된 나비가 귀한 재료가 있는 곳을 알려 줬어요.', w: 14, gem: 1 },
    { text: '따뜻한 바위 밑에서 기력 드링크를 주웠어요.', w: 14, item: 'energy' },
    { text: '낡은 보물 상자를 끌고 왔어요!', w: 10, item: 'box1' },
    { text: '여행자의 짐을 들어 주고 포인트를 받았어요.', w: 14, points: 80 },
    { text: '풀숲에서 주인 없는 알을 발견했어요!', w: 4, item: 'egg1' },
];

// ── 만들기 ──
export interface Recipe { kind: 'gear' | 'item'; id: string; region: string | null; cost: Record<string, number>; points: number }
const gearSet = (region: string, i: number): [string, Recipe][] => (['w', 'a', 'c'] as const).map(k => [`${region}_${k}`, { kind: 'gear', id: `${region}_${k}`, region, cost: { [`${region}1`]: k === 'w' ? 14 : 12, [`${region}2`]: 2 }, points: 300 + 300 * i }]);
const potion = (region: string, id: string): [string, Recipe] => [`${region}_p`, { kind: 'item', id, region, cost: { [`${region}1`]: 5 }, points: 0 }];
export const RECIPES: Record<string, Recipe> = Object.fromEntries([
    ...REGION_IDS.flatMap(gearSet),
    potion('forest', 'hp1'), potion('sea', 'def1'), potion('desert', 'crit1'), potion('snow', 'energy'), potion('volcano', 'atk2'), potion('sky', 'exp1'),
    ['mix_egg1', { kind: 'item', id: 'egg1', region: null, cost: { forest2: 2, sea2: 2 }, points: 0 }],
    ['mix_box2', { kind: 'item', id: 'box2', region: null, cost: { desert2: 2, snow2: 2 }, points: 0 }],
    ['mix_egg2', { kind: 'item', id: 'egg2', region: null, cost: { volcano2: 3, sky2: 3 }, points: 0 }],
] as [string, Recipe][]);
