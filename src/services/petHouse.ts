import { addPoints, funUser, kstDate } from './fun';
import { josa, peekGuild } from './playData';
import { dexOf, petOf, petsOf, setCareBonus, setCarePerk, teamOf } from './playPets';
import { findProfanity } from './profanity';
import { advOf, isCleared, tripOf } from './petAdventure';
import { REGION_IDS } from './petWorld';
import { myEffects, peekPlayer, player, settleEnergy, priceOf, savePets, type HouseNote, type HouseRecord } from './petData';
import { HOUSE_ITEMS, SPOTS, type AnySpot, type HouseItem } from './petHouseItems';
import type { RoomInput } from './petRoom';

// 펫 집: 가구와 옷을 사서 꾸미고, 서로 놀러 가서 하트와 방명록과 선물을 남겨요.
// 집 레벨은 모은 물건으로 정해져요. 하루 첫 돌봄 경험치가 늘어나요.
// 놓아 둔 가구와 입힌 옷은 저마다 효과가 있어요(petEffects.ts).

export const HOUSE_MAX = 10, CARE_PER_LEVEL = 10, HEART_VISITOR = 10, HEART_VISITS = 5, HEART_HOST = 5, HEART_HOSTS = 10;
export const NOTE_MAX = 60, BOOK_MAX = 40, GIFTS_MAX = 10, SHARE_COOLDOWN = 6 * 3_600_000;
/** 집 레벨마다 필요한 아늑함. 값 100포인트가 아늑함 1이고, 기념품은 하나에 20이에요. */
export const COZY_STEPS = [0, 10, 30, 60, 100, 160, 240, 340, 470, 640], SOUVENIR_COZY = 20;

const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const emptyHouse = (): HouseRecord => ({ items: {}, place: {}, hearts: 0, book: [], gifts: [] });
export const houseOf = (guildId: string, userId: string): HouseRecord => peekPlayer(guildId, userId).house ?? emptyHouse();
const record = (guildId: string, userId: string): HouseRecord => player(guildId, userId).house ??= emptyHouse();
function today(h: HouseRecord, now: number) { const date = kstDate(now); return h.day?.date === date ? h.day : (h.day = { date, hearts: [], notes: [], got: 0 }); }
/** 읽기만 할 때 쓰는 오늘 기록 */
export function houseDay(guildId: string, userId: string, now = Date.now()) { const d = houseOf(guildId, userId).day; return d?.date === kstDate(now) ? d : { date: kstDate(now), hearts: [] as string[], notes: [] as string[], got: 0 }; }

// ── 물건 ──
/** 지금까지 가장 높았던 펫 레벨. 펫을 보내도 기념품은 남아요. */
const topLevel = (g: string, u: string) => Math.max(peekPlayer(g, u).rewarded, ...petsOf(g, u).map(p => p.level));
/** 상점에서 안 파는 기념품을 얻는 조건. 저장하지 않고 그때그때 확인해서, 전에 이룬 것도 바로 받아요. */
const EARN: Record<string, (g: string, u: string) => boolean> = {
    ...Object.fromEntries(REGION_IDS.map(r => [`k_${r}`, (g: string, u: string) => isCleared(advOf(g, u), r)])),
    k_shield: (g, u) => peekPlayer(g, u).raids >= 10, k_sword: (g, u) => peekPlayer(g, u).wins >= 30, k_trophy: (g, u) => dexOf(g, u).length >= 20,
    k_rocket: (g, u) => topLevel(g, u) >= 30, k_planet: (g, u) => topLevel(g, u) >= 50,
};
export function houseItem(id: unknown): HouseItem { if (typeof id !== 'string' || !own(HOUSE_ITEMS, id)) throw new Error('그 물건을 찾지 못했어요. 목록에서 다시 골라 주세요.'); return HOUSE_ITEMS[id]; }
export function hasHouseItem(guildId: string, userId: string, id: string) {
    if (!own(HOUSE_ITEMS, id)) return false;
    const { price } = HOUSE_ITEMS[id]; return price === 0 || (price === null ? !!EARN[id]?.(guildId, userId) : own(houseOf(guildId, userId).items, id));
}
export const ownedHouseItems = (guildId: string, userId: string) => Object.keys(HOUSE_ITEMS).filter(id => hasHouseItem(guildId, userId, id));
export const housePrice = (guildId: string, id: string) => { const { price } = houseItem(id); return price ? priceOf(guildId, price) : 0; };
export function checkSpot(spot: unknown): AnySpot { if (typeof spot !== 'string' || !own(SPOTS, spot)) throw new Error('꾸밀 자리를 다시 골라 주세요.'); return spot as AnySpot; }
/** 지금 놓여 있는 물건(가지고 있고 자리에 맞는 것만) */
export function placedOf(guildId: string, userId: string): Partial<Record<AnySpot, string>> {
    return Object.fromEntries(Object.entries(houseOf(guildId, userId).place).filter(([s, id]) => own(SPOTS, s) && hasHouseItem(guildId, userId, id) && HOUSE_ITEMS[id].kind === SPOTS[s as AnySpot].kind));
}

// ── 집 레벨 ──
const cozyPoint = (x: HouseItem) => (x.price === null ? SOUVENIR_COZY : Math.ceil(x.price / 100));
export function houseLevel(guildId: string, userId: string) {
    const cozy = ownedHouseItems(guildId, userId).reduce((n, id) => n + cozyPoint(HOUSE_ITEMS[id]), 0), level = COZY_STEPS.filter(n => cozy >= n).length;
    return { level, cozy, from: COZY_STEPS[level - 1], next: COZY_STEPS[level] ?? null, care: (level - 1) * CARE_PER_LEVEL };
}
setCareBonus((guildId, userId) => houseLevel(guildId, userId).care);
setCarePerk(myEffects);

function needPoints(guildId: string, userId: string, cost: number) { const have = funUser(guildId, userId).points; if (have < cost) throw new Error(`포인트가 모자라요. ${cost.toLocaleString()}포인트가 필요하고 지금 ${have.toLocaleString()}포인트가 있어요.`); }
function forSale(id: unknown) { const x = houseItem(id); if (x.price === null) throw new Error(`상점에서는 살 수 없는 기념품이에요. 얻는 방법: ${x.how}`); if (x.price === 0) throw new Error('처음부터 가지고 있는 물건이에요.'); return x; }
export interface HouseBuy { id: string; name: string; cost: number; /** 집 레벨이 올랐으면 새 레벨 */ up: number | null }
export function buyHouseItem(guildId: string, userId: string, id: unknown, now = Date.now()): HouseBuy {
    const x = forSale(id), key = id as string; needPet(guildId, userId);
    if (hasHouseItem(guildId, userId, key)) throw new Error('이미 가지고 있는 물건이에요.');
    const cost = housePrice(guildId, key); needPoints(guildId, userId, cost);
    const before = houseLevel(guildId, userId).level; record(guildId, userId).items[key] = now; savePets(); addPoints(guildId, userId, -cost, `펫 집: ${x.name}`);
    const { level } = houseLevel(guildId, userId); return { id: key, name: x.name, cost, up: level > before ? level : null };
}
/** 자리에 물건을 놓아요. id가 null이면 비워요. 물건은 하나씩이라서, 다른 자리에 있던 것은 옮겨 오고 두 자리를 서로 바꿔요. */
export function placeHouseItem(guildId: string, userId: string, spotId: unknown, id: unknown, now = Date.now()): { spot: AnySpot; name: string | null; moved: boolean } {
    const spot = checkSpot(spotId); needPet(guildId, userId);
    settleEnergy(guildId, userId, now); // 쉬는 가구를 옮기면 기력이 차는 빠르기가 바뀌어요.
    if (id === null || id === undefined || id === '') { delete record(guildId, userId).place[spot]; savePets(); return { spot, name: null, moved: false }; }
    const x = houseItem(id), key = id as string;
    if (x.kind !== SPOTS[spot].kind) throw new Error(`${josa(x.name, '은', '는')} 그 자리에 놓을 수 없어요.`);
    if (!hasHouseItem(guildId, userId, key)) throw new Error(x.price === null ? `아직 얻지 못한 기념품이에요. 얻는 방법: ${x.how}` : '먼저 사야 놓을 수 있어요.');
    const { place } = record(guildId, userId); let moved = false;
    const from = Object.keys(place).find(s => place[s] === key && s !== spot); if (from) { moved = true; if (place[spot]) place[from] = place[spot]; else delete place[from]; }
    place[spot] = key; savePets(); return { spot, name: x.name, moved };
}

// ── 놀러 가기 ──
function needPet(guildId: string, userId: string) { if (!petOf(guildId, userId)) throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!'); }
/** 놀러 갈 수 있는 집인지 확인해요. */
export function openHouse(guildId: string, host: unknown): string {
    if (typeof host !== 'string' || !petOf(guildId, host)) throw new Error('그 멤버는 아직 펫을 키우지 않아서 집이 없어요.');
    if (houseOf(guildId, host).closed) throw new Error('지금은 문을 닫아 둔 집이에요. 다음에 놀러 가 주세요.');
    return host;
}
export function heartHouse(guildId: string, visitor: string, hostId: unknown, now = Date.now()) {
    const host = openHouse(guildId, hostId); if (host === visitor) throw new Error('내 집에는 하트를 누를 수 없어요. 친구 집에 놀러 가 보세요!');
    if (houseDay(guildId, visitor, now).hearts.includes(host)) throw new Error('오늘은 이미 하트를 눌렀어요. 내일 또 놀러 와 주세요!');
    const h = record(guildId, host), mine = today(record(guildId, visitor), now), theirs = today(h, now);
    mine.hearts.push(host); h.hearts++; theirs.got++;
    const got = mine.hearts.length <= HEART_VISITS ? HEART_VISITOR : 0, gave = theirs.got <= HEART_HOSTS ? HEART_HOST : 0; savePets();
    if (got) addPoints(guildId, visitor, got, '펫 집 놀러 가기'); if (gave) addPoints(guildId, host, gave, '펫 집에 받은 하트');
    return { hearts: h.hearts, points: got };
}
export function writeNote(guildId: string, visitor: string, hostId: unknown, raw: unknown, now = Date.now()): HouseNote {
    const host = openHouse(guildId, hostId), text = String(raw ?? '').replace(/\s+/g, ' ').trim();
    if (host === visitor) throw new Error('내 집 방명록은 놀러 온 친구들이 쓰는 곳이에요.');
    if (houseOf(guildId, host).noBook) throw new Error('방명록을 닫아 둔 집이에요.');
    if (!text || [...text].length > NOTE_MAX) throw new Error(`방명록은 1~${NOTE_MAX}자로 써 주세요.`);
    if (/https?:|www\.|discord\.gg|\.(?:com|net|kr|gg|io|me|xyz)\b/i.test(text)) throw new Error('방명록에는 링크를 쓸 수 없어요.');
    if (findProfanity(text, guildId, true)) throw new Error('방명록에 욕설은 쓸 수 없어요.');
    if (houseDay(guildId, visitor, now).notes.includes(host)) throw new Error('이 집 방명록은 하루에 한 번 쓸 수 있어요. 내일 또 남겨 주세요!');
    const h = record(guildId, host), note: HouseNote = { id: h.lastNote = (h.lastNote ?? 0) + 1, uid: visitor, text, at: now };
    today(record(guildId, visitor), now).notes.push(host); h.book = [note, ...h.book].slice(0, BOOK_MAX); savePets(); return note;
}
/** 방명록을 지워요. 집주인, 쓴 사람, 서버 관리자만 할 수 있어요. */
export function eraseNote(guildId: string, userId: string, host: string, id: number, manager = false): HouseNote {
    const note = houseOf(guildId, host).book.find(x => x.id === id); if (!note) throw new Error('이미 지워진 글이에요.');
    if (host !== userId && note.uid !== userId && !manager) throw new Error('내가 쓴 글이나 내 집에 있는 글만 지울 수 있어요.');
    const h = record(guildId, host); h.book = h.book.filter(x => x !== note); savePets(); return note;
}
/** 내 포인트로 물건을 사서 선물해요. 문을 닫아 둔 집에는 보낼 수 없어요. */
export function giftHouseItem(guildId: string, from: string, hostId: unknown, id: unknown, now = Date.now()): HouseBuy {
    const to = openHouse(guildId, hostId); if (from === to) throw new Error('나에게는 선물할 수 없어요. 꾸미기에서 바로 살 수 있어요.');
    const x = forSale(id), key = id as string; if (hasHouseItem(guildId, to, key)) throw new Error('이미 가지고 있는 물건이에요. 다른 것을 골라 주세요.');
    const cost = housePrice(guildId, key); needPoints(guildId, from, cost);
    const h = record(guildId, to), before = houseLevel(guildId, to).level; h.items[key] = now; h.gifts = [{ from, item: key, at: now }, ...h.gifts].slice(0, GIFTS_MAX); savePets(); addPoints(guildId, from, -cost, `펫 집 선물: ${x.name}`);
    const { level } = houseLevel(guildId, to); return { id: key, name: x.name, cost, up: level > before ? level : null };
}
type Skip = (id: string) => boolean;
/** 놀러 갈 수 있는 집들(펫을 키우는 멤버 모두). 하트가 많은 집부터 보여 줘요. skip은 빼고 볼 멤버예요. */
export function houseBoard(guildId: string, limit = 10, skip: Skip = () => false) {
    return Object.entries(peekGuild(guildId)?.users ?? {}).flatMap(([id, x]) => { const h = houseOf(guildId, id); return x.pet && !h.closed && !skip(id) ? [{ id, hearts: h.hearts, level: houseLevel(guildId, id).level, items: Object.keys(placedOf(guildId, id)).length }] : []; })
        .sort((a, b) => b.hearts - a.hearts || b.level - a.level || b.items - a.items).slice(0, limit)
        .map(x => { const p = petOf(guildId, x.id)!; return { ...x, emoji: p.emoji, pet: p.name }; });
}
/** 아무 집이나 하나. 오늘 하트를 안 누른 집을 먼저 고르고, 지금 있는 집(here)은 되도록 빼요. */
export function randomHouse(guildId: string, visitor: string, here?: string, skip: Skip = () => false, now = Date.now(), rng: () => number = Math.random): string | null {
    const all = houseBoard(guildId, Infinity, id => id === visitor || skip(id)).map(x => x.id), seen = new Set(houseDay(guildId, visitor, now).hearts), rest = all.filter(id => id !== here), fresh = rest.filter(id => !seen.has(id)), from = fresh.length ? fresh : rest.length ? rest : all;
    return from[Math.min(from.length - 1, Math.floor(rng() * from.length))] ?? null;
}

// ── 내 집 ──
export function setHouseDoor(guildId: string, userId: string, closed: boolean) { needPet(guildId, userId); record(guildId, userId).closed = closed; savePets(); return closed; }
export function setHouseBook(guildId: string, userId: string, off: boolean) { needPet(guildId, userId); record(guildId, userId).noBook = off; savePets(); return off; }
/** 지난번에 내 집을 본 뒤에 생긴 소식 */
export function houseNews(guildId: string, userId: string) {
    const h = houseOf(guildId, userId), at = h.seen?.at ?? 0;
    return { hearts: h.hearts - (h.seen?.hearts ?? 0), notes: h.book.filter(x => x.at > at).length, gifts: h.gifts.filter(x => x.at > at) };
}
/** 내 집 소식을 읽은 것으로 해요. 새 소식이 없으면 아무것도 바꾸지 않아요. */
export function seeHouse(guildId: string, userId: string, now = Date.now()) {
    const n = houseNews(guildId, userId); if (!n.hearts && !n.notes && !n.gifts.length) return n;
    const h = record(guildId, userId); h.seen = { at: now, hearts: h.hearts }; savePets(); return n;
}
/** 자랑하기를 다시 할 수 있는 시각(지금 할 수 있으면 0) */
export const shareReadyAt = (guildId: string, userId: string, now = Date.now()) => { const at = (houseOf(guildId, userId).sharedAt ?? -SHARE_COOLDOWN) + SHARE_COOLDOWN; return at > now ? at : 0; };
export function markShared(guildId: string, userId: string, at: number | undefined) { const h = record(guildId, userId), old = h.sharedAt; if (at === undefined) delete h.sharedAt; else h.sharedAt = at; savePets(); return old; }
/** 방 그림에 그릴 것. trial은 아직 놓지 않고 미리 보는 물건이에요. */
export function roomOf(guildId: string, userId: string, owner: string, trial: Partial<Record<AnySpot, string>> = {}): RoomInput {
    const team = teamOf(guildId, userId), a = advOf(guildId, userId), rest = petsOf(guildId, userId).filter(p => !team.some(t => t.species === p.species) && !tripOf(a, p.species));
    return { place: { ...placedOf(guildId, userId), ...trial }, owner, level: houseLevel(guildId, userId).level, hearts: houseOf(guildId, userId).hearts, pets: [...team, ...rest].slice(0, 3).map(p => ({ emoji: p.emoji, name: p.name, level: p.level })) };
}
