import { funUser } from '../services/fun';
import { josa } from '../services/playData';
import { bondView, bondsOf } from '../services/playBonds';
import { activeEffects, itemEffectText } from '../services/petEffects';
import { firstCareExp, petOf } from '../services/playPets';
import { myEffects, type HouseNote } from '../services/petData';
import { BOOK_MAX, HEART_HOST, HEART_HOSTS, HEART_VISITOR, HEART_VISITS, HOUSE_MAX, NOTE_MAX, buyHouseItem, checkSpot, eraseNote, giftHouseItem, hasHouseItem, heartHouse, houseBoard, houseDay, houseItem, houseLevel, houseOf, housePrice, openHouse, ownedHouseItems, placeHouseItem, placedOf, randomHouse, roomOf, seeHouse, setHouseBook, setHouseDoor, shareReadyAt, writeNote } from '../services/petHouse';
import { HOUSE_ITEMS, KINDS, SPOTS, itemsOf, type AnySpot, type HouseKind } from '../services/petHouseItems';
import { renderRoom } from '../services/petRoom';
import { shareHouse } from '../services/petRun';
import { hasLeft, learnNames } from '../services/petViews';
import { people } from './apiPlay';
import { done, uid, type Ctx } from './apiPetShared';

// 웹 대시보드 '펫 키우기' 화면의 펫 집 탭. 디스코드 화면(petHouseViews.ts)과 같은 함수를 써요.

/** 방 그림. 그릴 수 없는 환경이면 null이고, 화면이 글로 대신 알려 줘요. */
async function picture(c: Ctx, host: string, trial: Partial<Record<AnySpot, string>> = {}) {
    const img = await renderRoom(roomOf(c.guild.id, host, (await people(c.guild, [host]))[host].name, trial)).catch(e => { console.error('펫 집 그림을 그리지 못했어요:', e?.message ?? e); return null; });
    return img && `data:image/webp;base64,${img.toString('base64')}`;
}
const note = (n: HouseNote) => ({ id: n.id, uid: n.uid, text: n.text, at: n.at });
const spotIds = Object.keys(SPOTS) as AnySpot[];

/** 내 집 */
async function mine(c: Ctx) {
    const g = c.guild.id, u = c.userId, pet = petOf(g, u), h = houseOf(g, u), news = seeHouse(g, u), day = houseDay(g, u), now = placedOf(g, u), have = new Set(ownedHouseItems(g, u)), all = houseBoard(g, 50, id => id === u);
    await learnNames(c.guild, all.map(x => x.id)); const homes = all.filter(x => !hasLeft(c.guild, x.id)), bonds = new Map(bondsOf(g, u).map(b => { const v = bondView(g, b, u); return [v.partner, v.type] as const; }));
    return {
        pet: pet && { name: pet.name, emoji: pet.emoji, level: pet.level }, image: pet ? await picture(c, u) : null, level: { ...houseLevel(g, u), max: HOUSE_MAX }, care: firstCareExp(g, u), points: funUser(g, u).points,
        hearts: h.hearts, today: day.got, left: Math.max(0, HEART_VISITS - day.hearts.length), closed: !!h.closed, noBook: !!h.noBook, shareAt: shareReadyAt(g, u),
        news: { hearts: news.hearts, notes: news.notes, gifts: news.gifts.map(x => ({ from: x.from, name: houseItem(x.item).name, emoji: houseItem(x.item).emoji })) },
        kinds: KINDS, effects: activeEffects(myEffects(g, u)), spots: spotIds.map(id => ({ id, name: SPOTS[id].name, emoji: SPOTS[id].emoji, kind: SPOTS[id].kind, wear: !!SPOTS[id].wear, item: now[id] ?? null })),
        items: (Object.keys(KINDS) as HouseKind[]).flatMap(itemsOf).map(id => { const x = HOUSE_ITEMS[id]; return { id, kind: x.kind, name: x.name, emoji: x.emoji, price: x.price === null ? null : housePrice(g, id), how: x.how, effect: itemEffectText(id), have: have.has(id) }; }),
        book: h.book.map(note), homes: homes.map(x => ({ ...x, bond: bonds.get(x.id), done: day.hearts.includes(x.id) })), rules: { visitor: HEART_VISITOR, visits: HEART_VISITS, host: HEART_HOST, hosts: HEART_HOSTS, note: NOTE_MAX, book: BOOK_MAX },
        people: await people(c.guild, [u, ...h.book.map(n => n.uid), ...news.gifts.map(x => x.from), ...homes.map(x => x.id)]),
    };
}
/** 다른 멤버의 집 */
async function visit(c: Ctx, host: string) {
    const g = c.guild.id; if (host === c.userId) throw new Error('여기는 내 집이에요. 다른 집을 골라 주세요.'); openHouse(g, host);
    const p = petOf(g, host)!, h = houseOf(g, host), day = houseDay(g, c.userId), book = h.noBook ? [] : h.book;
    return { id: host, image: await picture(c, host), pet: { name: p.name, emoji: p.emoji, level: p.level }, level: houseLevel(g, host).level, hearts: h.hearts, hearted: day.hearts.includes(host), wrote: day.notes.includes(host), noBook: !!h.noBook, book: book.map(note), have: ownedHouseItems(g, host), people: await people(c.guild, [host, ...book.map(n => n.uid)]) };
}
/** 놓을 자리. 고르지 않았으면 비어 있는 자리부터 골라요. */
function spotFor(c: Ctx, host: string, id: string): AnySpot {
    const { kind } = houseItem(id); if (c.b.spot) { const s = checkSpot(c.b.spot); if (SPOTS[s].kind !== kind) throw new Error('꾸밀 자리를 다시 골라 주세요.'); return s; }
    const now = placedOf(c.guild.id, host), spots = spotIds.filter(s => SPOTS[s].kind === kind); return spots.find(s => !now[s]) ?? spots[0];
}
const up = (c: Ctx, n: number | null) => (n ? `🎊 집 레벨 ${n} 달성! 하루 첫 돌봄 경험치가 +${firstCareExp(c.guild.id, c.userId)}으로 늘었어요.` : '');

export const houseActions: Record<string, (c: Ctx) => Promise<unknown> | unknown> = {
    'pet.me.house.info': mine,
    'pet.me.house.visit.info': c => { const id = c.b.userId ? uid(c.b.userId) : randomHouse(c.guild.id, c.userId, c.b.here ? String(c.b.here) : undefined, x => hasLeft(c.guild, x)); if (!id) throw new Error('아직 놀러 갈 수 있는 집이 없어요.'); return visit(c, id); },
    /** 물건을 놓았을 때의 모습. 내 집이거나 선물할 집이에요. */
    'pet.me.house.look.info': async c => { const host = c.b.userId ? openHouse(c.guild.id, uid(c.b.userId)) : c.userId, id = String(c.b.id ?? ''); if (!petOf(c.guild.id, host)) throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!'); return { image: await picture(c, host, { [spotFor(c, host, id)]: id }) }; },
    'pet.me.house.put': c => {
        const g = c.guild.id, u = c.userId, id = c.b.id ? String(c.b.id) : null; if (!id) { const r = placeHouseItem(g, u, c.b.spot, null); return done(c, [SPOTS[r.spot].wear ? '🧹 옷을 벗겼어요. 옷장에 그대로 있어요.' : '🧹 물건을 치웠어요. 언제든 다시 놓을 수 있어요.']); }
        const spot = spotFor(c, u, id), got = c.b.buy === true && !hasHouseItem(g, u, id) ? buyHouseItem(g, u, id) : null, r = placeHouseItem(g, u, spot, id);
        return done(c, [got ? `🛒 ${got.name} 구매 완료! (-${got.cost.toLocaleString()}포인트)` : '', SPOTS[spot].wear ? `✨ ${petOf(g, u)!.name} 옷차림이 바뀌었어요.` : `✨ ${SPOTS[spot].name}에 놓았어요.${r.moved ? ' 전에 있던 자리에서 옮겨 왔어요.' : ''}`, up(c, got?.up ?? null)]);
    },
    'pet.me.house.heart': c => { const r = heartHouse(c.guild.id, c.userId, uid(c.b.userId)); return done(c, [`💗 하트를 눌렀어요!${r.points ? ` +${r.points}포인트` : ''}`]); },
    'pet.me.house.note': c => { writeNote(c.guild.id, c.userId, uid(c.b.userId), c.b.text); return done(c, ['📖 방명록을 남겼어요.']); },
    'pet.me.house.erase': c => { eraseNote(c.guild.id, c.userId, uid(c.b.userId), Number(c.b.id)); return { message: '🗑️ 글을 지웠어요.' }; },
    'pet.me.house.gift': async c => { const to = uid(c.b.userId), r = giftHouseItem(c.guild.id, c.userId, to, c.b.id); return done(c, [`🎁 ${(await people(c.guild, [to]))[to].name}님께 ${josa(r.name, '을', '를')} 선물했어요! (-${r.cost.toLocaleString()}포인트)`]); },
    'pet.me.house.set': c => {
        const g = c.guild.id, u = c.userId;
        if (c.b.closed !== undefined) return done(c, [setHouseDoor(g, u, c.b.closed === true) ? '🔒 문을 닫았어요. 이제 아무도 놀러 올 수 없고, 목록에도 보이지 않아요.' : '🔓 문을 열었어요. 이제 친구들이 놀러 올 수 있어요!']);
        return { message: setHouseBook(g, u, c.b.noBook === true) ? '🔒 방명록을 닫았어요. 전에 쓴 글은 나만 볼 수 있어요.' : '🔓 방명록을 열었어요.' };
    },
    'pet.me.house.share': async c => { const id = await shareHouse(c.guild, c.userId, null); return { message: `📣 #${c.guild.channels.cache.get(id)?.name ?? '펫'} 채널에 내 펫 집을 자랑했어요!` }; },
    // 아래는 매니저 이상
    'pet.house.erase': c => { eraseNote(c.guild.id, c.userId, uid(c.b.userId), Number(c.b.id), true); return { message: '🗑️ 글을 지웠어요.' }; },
};
