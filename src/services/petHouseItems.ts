// 펫 집의 가구, 벽지, 펫 옷 목록이에요. 값이나 이름을 바꾸고 싶으면 여기만 고치면 돼요.
// art가 이모지면 assets/room의 그림을 쓰고(scripts/펫집그림만들기.cjs로 만들어요), 없으면 petRoom.ts가 직접 그려요.

export type HouseKind = 'wall' | 'floor' | 'rug' | 'ceil' | 'deco' | 'big' | 'small' | 'hat' | 'neck' | 'hold' | 'aura';
/** 방에서 꾸밀 수 있는 자리 */
export type Spot = 'wall' | 'floor' | 'rug' | 'ceil' | 'wl' | 'wc' | 'wr' | 'bl' | 'br' | 'sl' | 'sr';
export type WearSpot = 'hat' | 'neck' | 'hold' | 'aura';
export type AnySpot = Spot | WearSpot;
export const KINDS: Record<HouseKind, string> = { wall: '벽지', floor: '바닥', rug: '깔개', ceil: '천장 장식', deco: '벽 장식', big: '큰 가구', small: '작은 가구', hat: '모자', neck: '목에 두르는 것', hold: '소품', aura: '등 뒤 효과' };
export const SPOTS: Record<AnySpot, { name: string; emoji: string; kind: HouseKind; wear?: true }> = {
    wall: { name: '벽지', emoji: '🖌️', kind: 'wall' }, floor: { name: '바닥', emoji: '🪵', kind: 'floor' }, rug: { name: '깔개', emoji: '🧶', kind: 'rug' }, ceil: { name: '천장 장식', emoji: '🎏', kind: 'ceil' },
    wl: { name: '벽 왼쪽', emoji: '🖼️', kind: 'deco' }, wc: { name: '벽 가운데', emoji: '🖼️', kind: 'deco' }, wr: { name: '벽 오른쪽', emoji: '🖼️', kind: 'deco' },
    bl: { name: '큰 가구 왼쪽', emoji: '🛋️', kind: 'big' }, br: { name: '큰 가구 오른쪽', emoji: '🛋️', kind: 'big' }, sl: { name: '작은 가구 왼쪽', emoji: '🪴', kind: 'small' }, sr: { name: '작은 가구 오른쪽', emoji: '🪴', kind: 'small' },
    hat: { name: '모자', emoji: '🎩', kind: 'hat', wear: true }, neck: { name: '목', emoji: '🧣', kind: 'neck', wear: true }, hold: { name: '소품', emoji: '🎈', kind: 'hold', wear: true }, aura: { name: '등 뒤 효과', emoji: '✨', kind: 'aura', wear: true },
};
export const ROOM_SPOTS = (Object.keys(SPOTS) as AnySpot[]).filter((s): s is Spot => !SPOTS[s].wear);
export const WEAR_SPOTS = (Object.keys(SPOTS) as AnySpot[]).filter((s): s is WearSpot => !!SPOTS[s].wear);

export interface HouseItem {
    name: string; kind: HouseKind; /** 상점에서 안 팔면 null */ price: number | null;
    /** 그림으로 쓸 이모지. 없으면 petRoom.ts가 그려요. */ art?: string;
    /** 목록에 보여 줄 이모지 */ emoji: string;
    /** 상점에서 안 파는 것: 어떻게 얻는지 */ how?: string;
}
const it = (kind: HouseKind, list: [id: string, name: string, emoji: string, price: number][], drawn = false): [string, HouseItem][] => list.map(([id, name, emoji, price]) => [id, { name, kind, price, emoji, ...(drawn ? {} : { art: emoji }) }]);
const keep = (kind: HouseKind, id: string, name: string, emoji: string, how: string): [string, HouseItem] => [id, { name, kind, price: null, art: emoji, emoji, how }];
export const HOUSE_ITEMS: Record<string, HouseItem> = Object.fromEntries([
    ...it('wall', [['w_lavender', '라벤더 벽지', '💜', 0], ['w_cloud', '구름 벽지', '☁️', 0], ['w_mint', '민트 줄무늬 벽지', '💚', 300], ['w_heart', '하트 벽지', '💗', 500], ['w_clover', '클로버 벽지', '🍀', 500], ['w_brick', '벽돌 벽', '🧱', 800], ['w_wood', '통나무 벽', '🪵', 800], ['w_sakura', '벚꽃 벽지', '🌸', 1000], ['w_snow', '눈 오는 벽지', '❄️', 1200], ['w_night', '밤하늘 벽지', '🌃', 1200], ['w_aurora', '오로라 벽지', '🌌', 2500]], true),
    ...it('floor', [['f_oak', '밝은 나무 바닥', '🟫', 0], ['f_walnut', '짙은 나무 바닥', '🟤', 300], ['f_tile', '체크 타일', '🔲', 500], ['f_carpet', '분홍 카펫', '💗', 600], ['f_grass', '잔디 바닥', '🌿', 600], ['f_sand', '모래사장', '🏖️', 800], ['f_snow', '눈밭', '⛄', 1000], ['f_cloud', '구름 바닥', '☁️', 2000]], true),
    ...it('rug', [['r_round', '동그란 깔개', '🟣', 200], ['r_heart', '하트 깔개', '💗', 400], ['r_star', '별 깔개', '⭐', 400], ['r_flower', '꽃 깔개', '🌼', 500], ['r_paw', '발바닥 깔개', '🐾', 600], ['r_rainbow', '무지개 깔개', '🌈', 1000]], true),
    ...it('ceil', [['c_flag', '색종이 가랜드', '🎏', 300], ['c_light', '알전구', '💡', 500], ['c_balloon', '풍선 장식', '🎈', 600], ['c_lantern', '홍등', '🏮', 700], ['c_star', '별 모빌', '⭐', 900]], true),
    ...it('deco', [['window', '창문', '🪟', 300], ['chime', '풍경', '🎐', 400], ['picture', '풍경화', '🖼️', 400], ['mirror', '거울', '🪞', 500], ['dart', '다트판', '🎯', 500], ['map', '세계 지도', '🗺️', 600], ['kite', '연', '🪁', 600], ['forestwin', '숲이 보이는 창', '🏞️', 800], ['citywin', '노을 도시 창', '🌇', 800], ['guitarw', '벽걸이 기타', '🎸', 900], ['noteneon', '음표 장식', '🎶', 1000], ['heartneon', '하트 장식', '💕', 1200], ['rainbow', '무지개 장식', '🌈', 1500], ['galaxywin', '은하수 창', '🌌', 2000]]),
    ...it('big', [['chair', '나무 의자', '🪑', 300], ['toilet', '반짝이는 변기', '🚽', 500], ['bed', '포근한 침대', '🛏️', 800], ['tent', '캠핑 텐트', '⛺', 900], ['sofa', '소파와 조명', '🛋️', 1000], ['xmastree', '크리스마스트리', '🎄', 1000], ['tv', '텔레비전', '📺', 1200], ['palm', '야자수', '🌴', 1200], ['bath', '거품 욕조', '🛁', 1500], ['slide', '미끄럼틀', '🛝', 1800], ['pc', '게임 컴퓨터', '🖥️', 2000], ['fountain', '분수', '⛲', 2500], ['carousel', '회전목마', '🎠', 3500], ['ferris', '대관람차', '🎡', 5000]]),
    ...it('small', [['plant', '초록 화분', '🪴', 200], ['yarn', '털실 뭉치', '🧶', 200], ['candle', '향초', '🕯️', 200], ['tulip', '튤립', '🌷', 200], ['ball', '축구공', '⚽', 200], ['basket', '바구니', '🧺', 250], ['books', '책 더미', '📚', 300], ['cactus', '선인장', '🌵', 300], ['teapot', '찻주전자', '🫖', 350], ['cake', '딸기 케이크', '🎂', 400], ['giftbox', '선물 상자', '🎁', 400], ['bear', '곰 인형', '🧸', 500], ['pumpkin', '호박 등', '🎃', 600], ['radio', '라디오', '📻', 700], ['clock', '탁상시계', '🕰️', 700], ['doll', '마트료시카', '🪆', 900], ['drum', '드럼', '🥁', 1200], ['orb', '수정 구슬', '🔮', 1500]]),
    ...it('hat', [['h_sprout', '새싹', '🌱', 200], ['h_flower', '벚꽃 핀', '🌸', 300], ['h_ribbon', '리본', '🎀', 400], ['h_cap', '야구 모자', '🧢', 500], ['h_straw', '밀짚모자', '👒', 600], ['h_top', '신사 모자', '🎩', 800], ['h_grad', '학사모', '🎓', 1000], ['h_crown', '왕관', '👑', 5000]]),
    ...it('hat', [['h_party', '고깔모자', '🎉', 300], ['h_santa', '산타 모자', '🎅', 500], ['h_bunny', '토끼 귀 머리띠', '🐰', 700], ['h_halo', '천사 고리', '😇', 2500]], true),
    ...it('neck', [['n_bell', '방울 목걸이', '🔔', 300], ['n_scarf', '빨간 목도리', '🧣', 400], ['n_bluescarf', '하늘색 목도리', '🧣', 400], ['n_bow', '나비넥타이', '🎀', 400], ['n_tie', '넥타이', '👔', 500], ['n_lei', '꽃목걸이', '🌺', 600], ['n_pearl', '진주 목걸이', '📿', 1500]], true),
    ...it('hold', [['balloon', '풍선', '🎈', 200], ['carrot', '당근', '🥕', 200], ['bone', '뼈다귀', '🦴', 200], ['lolli', '막대사탕', '🍭', 300], ['boba', '버블티', '🧋', 400], ['bouquet', '꽃다발', '💐', 500], ['umbrella', '우산', '☂️', 500], ['rod', '낚싯대', '🎣', 600], ['mic', '마이크', '🎤', 700], ['camera', '카메라', '📷', 800], ['pad', '게임기', '🎮', 900], ['wand', '마법 지팡이', '🪄', 1500]]),
    ...it('aura', [['a_note', '음표', '🎵', 700], ['a_heart', '하트', '💕', 800], ['a_spark', '반짝이', '✨', 800], ['a_snow', '눈송이', '❄️', 900], ['a_petal', '꽃잎', '🌸', 1000], ['a_rainbow', '무지개', '🌈', 2000], ['a_wing', '천사 날개', '🕊️', 3500]], true),
    // 상점에서 팔지 않는 기념품. 조건은 petHouse.ts의 EARN에 있어요.
    keep('small', 'k_forest', '숲의 버섯 의자', '🍄', '모험에서 속삭이는 숲 정복'), keep('small', 'k_sea', '바다의 산호', '🪸', '모험에서 반짝이는 바다 정복'), keep('small', 'k_desert', '사막의 항아리', '🏺', '모험에서 모래바람 사막 정복'),
    keep('big', 'k_snow', '설산의 눈사람', '⛄', '모험에서 얼음 설산 정복'), keep('big', 'k_volcano', '미니 화산', '🌋', '모험에서 불꽃 화산 정복'), keep('deco', 'k_sky', '별빛 성의 달', '🌙', '모험에서 별빛 성 정복'),
    keep('deco', 'k_shield', '레이드 방패', '🛡️', '레이드 10번 참가'), keep('deco', 'k_sword', '대결의 검', '⚔️', '랭크전 30승'), keep('small', 'k_trophy', '도감 트로피', '🏆', '펫 도감 20종'), keep('big', 'k_rocket', '우주 로켓', '🚀', '펫 레벨 30'), keep('deco', 'k_planet', '행성 모빌', '🪐', '펫 레벨 50'),
] as [string, HouseItem][]);
/** 한 종류의 물건을 값이 싼 것부터, 기념품은 맨 뒤에 돌려줘요. */
export const itemsOf = (kind: HouseKind) => Object.keys(HOUSE_ITEMS).filter(id => HOUSE_ITEMS[id].kind === kind).sort((a, b) => (HOUSE_ITEMS[a].price ?? 1e9) - (HOUSE_ITEMS[b].price ?? 1e9));
