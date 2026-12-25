"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.houseActions = void 0;
const fun_1 = require("../services/fun");
const playData_1 = require("../services/playData");
const playBonds_1 = require("../services/playBonds");
const petEffects_1 = require("../services/petEffects");
const playPets_1 = require("../services/playPets");
const petData_1 = require("../services/petData");
const petHouse_1 = require("../services/petHouse");
const petHouseItems_1 = require("../services/petHouseItems");
const petRoom_1 = require("../services/petRoom");
const petRun_1 = require("../services/petRun");
const petViews_1 = require("../services/petViews");
const apiPlay_1 = require("./apiPlay");
const apiPetShared_1 = require("./apiPetShared");
async function picture(c, host, trial = {}) {
    const img = await (0, petRoom_1.renderRoom)((0, petHouse_1.roomOf)(c.guild.id, host, (await (0, apiPlay_1.people)(c.guild, [host]))[host].name, trial)).catch(e => { console.error('펫 집 그림을 그리지 못했어요:', e?.message ?? e); return null; });
    return img && `data:image/webp;base64,${img.toString('base64')}`;
}
const note = (n) => ({ id: n.id, uid: n.uid, text: n.text, at: n.at });
const spotIds = Object.keys(petHouseItems_1.SPOTS);
async function mine(c) {
    const g = c.guild.id, u = c.userId, pet = (0, playPets_1.petOf)(g, u), h = (0, petHouse_1.houseOf)(g, u), news = (0, petHouse_1.seeHouse)(g, u), day = (0, petHouse_1.houseDay)(g, u), now = (0, petHouse_1.placedOf)(g, u), have = new Set((0, petHouse_1.ownedHouseItems)(g, u)), all = (0, petHouse_1.houseBoard)(g, 50, id => id === u);
    await (0, petViews_1.learnNames)(c.guild, all.map(x => x.id));
    const homes = all.filter(x => !(0, petViews_1.hasLeft)(c.guild, x.id)), bonds = new Map((0, playBonds_1.bondsOf)(g, u).map(b => { const v = (0, playBonds_1.bondView)(g, b, u); return [v.partner, v.type]; }));
    return {
        pet: pet && { name: pet.name, emoji: pet.emoji, level: pet.level }, image: pet ? await picture(c, u) : null, level: { ...(0, petHouse_1.houseLevel)(g, u), max: petHouse_1.HOUSE_MAX }, care: (0, playPets_1.firstCareExp)(g, u), points: (0, fun_1.funUser)(g, u).points,
        hearts: h.hearts, today: day.got, left: Math.max(0, petHouse_1.HEART_VISITS - day.hearts.length), closed: !!h.closed, noBook: !!h.noBook, shareAt: (0, petHouse_1.shareReadyAt)(g, u),
        news: { hearts: news.hearts, notes: news.notes, gifts: news.gifts.map(x => ({ from: x.from, name: (0, petHouse_1.houseItem)(x.item).name, emoji: (0, petHouse_1.houseItem)(x.item).emoji })) },
        kinds: petHouseItems_1.KINDS, effects: (0, petEffects_1.activeEffects)((0, petData_1.myEffects)(g, u)), spots: spotIds.map(id => ({ id, name: petHouseItems_1.SPOTS[id].name, emoji: petHouseItems_1.SPOTS[id].emoji, kind: petHouseItems_1.SPOTS[id].kind, wear: !!petHouseItems_1.SPOTS[id].wear, item: now[id] ?? null })),
        items: Object.keys(petHouseItems_1.KINDS).flatMap(petHouseItems_1.itemsOf).map(id => { const x = petHouseItems_1.HOUSE_ITEMS[id]; return { id, kind: x.kind, name: x.name, emoji: x.emoji, price: x.price === null ? null : (0, petHouse_1.housePrice)(g, id), how: x.how, effect: (0, petEffects_1.itemEffectText)(id), have: have.has(id) }; }),
        book: h.book.map(note), homes: homes.map(x => ({ ...x, bond: bonds.get(x.id), done: day.hearts.includes(x.id) })), rules: { visitor: petHouse_1.HEART_VISITOR, visits: petHouse_1.HEART_VISITS, host: petHouse_1.HEART_HOST, hosts: petHouse_1.HEART_HOSTS, note: petHouse_1.NOTE_MAX, book: petHouse_1.BOOK_MAX },
        people: await (0, apiPlay_1.people)(c.guild, [u, ...h.book.map(n => n.uid), ...news.gifts.map(x => x.from), ...homes.map(x => x.id)]),
    };
}
async function visit(c, host) {
    const g = c.guild.id;
    if (host === c.userId)
        throw new Error('여기는 내 집이에요. 다른 집을 골라 주세요.');
    (0, petHouse_1.openHouse)(g, host);
    const p = (0, playPets_1.petOf)(g, host), h = (0, petHouse_1.houseOf)(g, host), day = (0, petHouse_1.houseDay)(g, c.userId), book = h.noBook ? [] : h.book;
    return { id: host, image: await picture(c, host), pet: { name: p.name, emoji: p.emoji, level: p.level }, level: (0, petHouse_1.houseLevel)(g, host).level, hearts: h.hearts, hearted: day.hearts.includes(host), wrote: day.notes.includes(host), noBook: !!h.noBook, book: book.map(note), have: (0, petHouse_1.ownedHouseItems)(g, host), people: await (0, apiPlay_1.people)(c.guild, [host, ...book.map(n => n.uid)]) };
}
function spotFor(c, host, id) {
    const { kind } = (0, petHouse_1.houseItem)(id);
    if (c.b.spot) {
        const s = (0, petHouse_1.checkSpot)(c.b.spot);
        if (petHouseItems_1.SPOTS[s].kind !== kind)
            throw new Error('꾸밀 자리를 다시 골라 주세요.');
        return s;
    }
    const now = (0, petHouse_1.placedOf)(c.guild.id, host), spots = spotIds.filter(s => petHouseItems_1.SPOTS[s].kind === kind);
    return spots.find(s => !now[s]) ?? spots[0];
}
const up = (c, n) => (n ? `🎊 집 레벨 ${n} 달성! 하루 첫 돌봄 경험치가 +${(0, playPets_1.firstCareExp)(c.guild.id, c.userId)}으로 늘었어요.` : '');
exports.houseActions = {
    'pet.me.house.info': mine,
    'pet.me.house.visit.info': c => { const id = c.b.userId ? (0, apiPetShared_1.uid)(c.b.userId) : (0, petHouse_1.randomHouse)(c.guild.id, c.userId, c.b.here ? String(c.b.here) : undefined, x => (0, petViews_1.hasLeft)(c.guild, x)); if (!id)
        throw new Error('아직 놀러 갈 수 있는 집이 없어요.'); return visit(c, id); },
    'pet.me.house.look.info': async (c) => { const host = c.b.userId ? (0, petHouse_1.openHouse)(c.guild.id, (0, apiPetShared_1.uid)(c.b.userId)) : c.userId, id = String(c.b.id ?? ''); if (!(0, playPets_1.petOf)(c.guild.id, host))
        throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!'); return { image: await picture(c, host, { [spotFor(c, host, id)]: id }) }; },
    'pet.me.house.put': c => {
        const g = c.guild.id, u = c.userId, id = c.b.id ? String(c.b.id) : null;
        if (!id) {
            const r = (0, petHouse_1.placeHouseItem)(g, u, c.b.spot, null);
            return (0, apiPetShared_1.done)(c, [petHouseItems_1.SPOTS[r.spot].wear ? '🧹 옷을 벗겼어요. 옷장에 그대로 있어요.' : '🧹 물건을 치웠어요. 언제든 다시 놓을 수 있어요.']);
        }
        const spot = spotFor(c, u, id), got = c.b.buy === true && !(0, petHouse_1.hasHouseItem)(g, u, id) ? (0, petHouse_1.buyHouseItem)(g, u, id) : null, r = (0, petHouse_1.placeHouseItem)(g, u, spot, id);
        return (0, apiPetShared_1.done)(c, [got ? `🛒 ${got.name} 구매 완료! (-${got.cost.toLocaleString()}포인트)` : '', petHouseItems_1.SPOTS[spot].wear ? `✨ ${(0, playPets_1.petOf)(g, u).name} 옷차림이 바뀌었어요.` : `✨ ${petHouseItems_1.SPOTS[spot].name}에 놓았어요.${r.moved ? ' 전에 있던 자리에서 옮겨 왔어요.' : ''}`, up(c, got?.up ?? null)]);
    },
    'pet.me.house.heart': c => { const r = (0, petHouse_1.heartHouse)(c.guild.id, c.userId, (0, apiPetShared_1.uid)(c.b.userId)); return (0, apiPetShared_1.done)(c, [`💗 하트를 눌렀어요!${r.points ? ` +${r.points}포인트` : ''}`]); },
    'pet.me.house.note': c => { (0, petHouse_1.writeNote)(c.guild.id, c.userId, (0, apiPetShared_1.uid)(c.b.userId), c.b.text); return (0, apiPetShared_1.done)(c, ['📖 방명록을 남겼어요.']); },
    'pet.me.house.erase': c => { (0, petHouse_1.eraseNote)(c.guild.id, c.userId, (0, apiPetShared_1.uid)(c.b.userId), Number(c.b.id)); return { message: '🗑️ 글을 지웠어요.' }; },
    'pet.me.house.gift': async (c) => { const to = (0, apiPetShared_1.uid)(c.b.userId), r = (0, petHouse_1.giftHouseItem)(c.guild.id, c.userId, to, c.b.id); return (0, apiPetShared_1.done)(c, [`🎁 ${(await (0, apiPlay_1.people)(c.guild, [to]))[to].name}님께 ${(0, playData_1.josa)(r.name, '을', '를')} 선물했어요! (-${r.cost.toLocaleString()}포인트)`]); },
    'pet.me.house.set': c => {
        const g = c.guild.id, u = c.userId;
        if (c.b.closed !== undefined)
            return (0, apiPetShared_1.done)(c, [(0, petHouse_1.setHouseDoor)(g, u, c.b.closed === true) ? '🔒 문을 닫았어요. 이제 아무도 놀러 올 수 없고, 목록에도 보이지 않아요.' : '🔓 문을 열었어요. 이제 친구들이 놀러 올 수 있어요!']);
        return { message: (0, petHouse_1.setHouseBook)(g, u, c.b.noBook === true) ? '🔒 방명록을 닫았어요. 전에 쓴 글은 나만 볼 수 있어요.' : '🔓 방명록을 열었어요.' };
    },
    'pet.me.house.share': async (c) => { const id = await (0, petRun_1.shareHouse)(c.guild, c.userId, null); return { message: `📣 #${c.guild.channels.cache.get(id)?.name ?? '펫'} 채널에 내 펫 집을 자랑했어요!` }; },
    'pet.house.erase': c => { (0, petHouse_1.eraseNote)(c.guild.id, c.userId, (0, apiPetShared_1.uid)(c.b.userId), Number(c.b.id), true); return { message: '🗑️ 글을 지웠어요.' }; },
};
