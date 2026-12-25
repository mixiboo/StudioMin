"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.shareReadyAt = exports.housePrice = exports.ownedHouseItems = exports.houseOf = exports.SOUVENIR_COZY = exports.COZY_STEPS = exports.SHARE_COOLDOWN = exports.GIFTS_MAX = exports.BOOK_MAX = exports.NOTE_MAX = exports.HEART_HOSTS = exports.HEART_HOST = exports.HEART_VISITS = exports.HEART_VISITOR = exports.CARE_PER_LEVEL = exports.HOUSE_MAX = void 0;
exports.houseDay = houseDay;
exports.houseItem = houseItem;
exports.hasHouseItem = hasHouseItem;
exports.checkSpot = checkSpot;
exports.placedOf = placedOf;
exports.houseLevel = houseLevel;
exports.buyHouseItem = buyHouseItem;
exports.placeHouseItem = placeHouseItem;
exports.openHouse = openHouse;
exports.heartHouse = heartHouse;
exports.writeNote = writeNote;
exports.eraseNote = eraseNote;
exports.giftHouseItem = giftHouseItem;
exports.houseBoard = houseBoard;
exports.randomHouse = randomHouse;
exports.setHouseDoor = setHouseDoor;
exports.setHouseBook = setHouseBook;
exports.houseNews = houseNews;
exports.seeHouse = seeHouse;
exports.markShared = markShared;
exports.roomOf = roomOf;
const fun_1 = require("./fun");
const playData_1 = require("./playData");
const playPets_1 = require("./playPets");
const profanity_1 = require("./profanity");
const petAdventure_1 = require("./petAdventure");
const petWorld_1 = require("./petWorld");
const petData_1 = require("./petData");
const petHouseItems_1 = require("./petHouseItems");
exports.HOUSE_MAX = 10, exports.CARE_PER_LEVEL = 10, exports.HEART_VISITOR = 10, exports.HEART_VISITS = 5, exports.HEART_HOST = 5, exports.HEART_HOSTS = 10;
exports.NOTE_MAX = 60, exports.BOOK_MAX = 40, exports.GIFTS_MAX = 10, exports.SHARE_COOLDOWN = 6 * 3600000;
exports.COZY_STEPS = [0, 10, 30, 60, 100, 160, 240, 340, 470, 640], exports.SOUVENIR_COZY = 20;
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const emptyHouse = () => ({ items: {}, place: {}, hearts: 0, book: [], gifts: [] });
const houseOf = (guildId, userId) => (0, petData_1.peekPlayer)(guildId, userId).house ?? emptyHouse();
exports.houseOf = houseOf;
const record = (guildId, userId) => { var _a; return (_a = (0, petData_1.player)(guildId, userId)).house ?? (_a.house = emptyHouse()); };
function today(h, now) { const date = (0, fun_1.kstDate)(now); return h.day?.date === date ? h.day : (h.day = { date, hearts: [], notes: [], got: 0 }); }
function houseDay(guildId, userId, now = Date.now()) { const d = (0, exports.houseOf)(guildId, userId).day; return d?.date === (0, fun_1.kstDate)(now) ? d : { date: (0, fun_1.kstDate)(now), hearts: [], notes: [], got: 0 }; }
const topLevel = (g, u) => Math.max((0, petData_1.peekPlayer)(g, u).rewarded, ...(0, playPets_1.petsOf)(g, u).map(p => p.level));
const EARN = {
    ...Object.fromEntries(petWorld_1.REGION_IDS.map(r => [`k_${r}`, (g, u) => (0, petAdventure_1.isCleared)((0, petAdventure_1.advOf)(g, u), r)])),
    k_shield: (g, u) => (0, petData_1.peekPlayer)(g, u).raids >= 10, k_sword: (g, u) => (0, petData_1.peekPlayer)(g, u).wins >= 30, k_trophy: (g, u) => (0, playPets_1.dexOf)(g, u).length >= 20,
    k_rocket: (g, u) => topLevel(g, u) >= 30, k_planet: (g, u) => topLevel(g, u) >= 50,
};
function houseItem(id) { if (typeof id !== 'string' || !own(petHouseItems_1.HOUSE_ITEMS, id))
    throw new Error('그 물건을 찾지 못했어요. 목록에서 다시 골라 주세요.'); return petHouseItems_1.HOUSE_ITEMS[id]; }
function hasHouseItem(guildId, userId, id) {
    if (!own(petHouseItems_1.HOUSE_ITEMS, id))
        return false;
    const { price } = petHouseItems_1.HOUSE_ITEMS[id];
    return price === 0 || (price === null ? !!EARN[id]?.(guildId, userId) : own((0, exports.houseOf)(guildId, userId).items, id));
}
const ownedHouseItems = (guildId, userId) => Object.keys(petHouseItems_1.HOUSE_ITEMS).filter(id => hasHouseItem(guildId, userId, id));
exports.ownedHouseItems = ownedHouseItems;
const housePrice = (guildId, id) => { const { price } = houseItem(id); return price ? (0, petData_1.priceOf)(guildId, price) : 0; };
exports.housePrice = housePrice;
function checkSpot(spot) { if (typeof spot !== 'string' || !own(petHouseItems_1.SPOTS, spot))
    throw new Error('꾸밀 자리를 다시 골라 주세요.'); return spot; }
function placedOf(guildId, userId) {
    return Object.fromEntries(Object.entries((0, exports.houseOf)(guildId, userId).place).filter(([s, id]) => own(petHouseItems_1.SPOTS, s) && hasHouseItem(guildId, userId, id) && petHouseItems_1.HOUSE_ITEMS[id].kind === petHouseItems_1.SPOTS[s].kind));
}
const cozyPoint = (x) => (x.price === null ? exports.SOUVENIR_COZY : Math.ceil(x.price / 100));
function houseLevel(guildId, userId) {
    const cozy = (0, exports.ownedHouseItems)(guildId, userId).reduce((n, id) => n + cozyPoint(petHouseItems_1.HOUSE_ITEMS[id]), 0), level = exports.COZY_STEPS.filter(n => cozy >= n).length;
    return { level, cozy, from: exports.COZY_STEPS[level - 1], next: exports.COZY_STEPS[level] ?? null, care: (level - 1) * exports.CARE_PER_LEVEL };
}
(0, playPets_1.setCareBonus)((guildId, userId) => houseLevel(guildId, userId).care);
(0, playPets_1.setCarePerk)(petData_1.myEffects);
function needPoints(guildId, userId, cost) { const have = (0, fun_1.funUser)(guildId, userId).points; if (have < cost)
    throw new Error(`포인트가 모자라요. ${cost.toLocaleString()}포인트가 필요하고 지금 ${have.toLocaleString()}포인트가 있어요.`); }
function forSale(id) { const x = houseItem(id); if (x.price === null)
    throw new Error(`상점에서는 살 수 없는 기념품이에요. 얻는 방법: ${x.how}`); if (x.price === 0)
    throw new Error('처음부터 가지고 있는 물건이에요.'); return x; }
function buyHouseItem(guildId, userId, id, now = Date.now()) {
    const x = forSale(id), key = id;
    needPet(guildId, userId);
    if (hasHouseItem(guildId, userId, key))
        throw new Error('이미 가지고 있는 물건이에요.');
    const cost = (0, exports.housePrice)(guildId, key);
    needPoints(guildId, userId, cost);
    const before = houseLevel(guildId, userId).level;
    record(guildId, userId).items[key] = now;
    (0, petData_1.savePets)();
    (0, fun_1.addPoints)(guildId, userId, -cost, `펫 집: ${x.name}`);
    const { level } = houseLevel(guildId, userId);
    return { id: key, name: x.name, cost, up: level > before ? level : null };
}
function placeHouseItem(guildId, userId, spotId, id, now = Date.now()) {
    const spot = checkSpot(spotId);
    needPet(guildId, userId);
    (0, petData_1.settleEnergy)(guildId, userId, now);
    if (id === null || id === undefined || id === '') {
        delete record(guildId, userId).place[spot];
        (0, petData_1.savePets)();
        return { spot, name: null, moved: false };
    }
    const x = houseItem(id), key = id;
    if (x.kind !== petHouseItems_1.SPOTS[spot].kind)
        throw new Error(`${(0, playData_1.josa)(x.name, '은', '는')} 그 자리에 놓을 수 없어요.`);
    if (!hasHouseItem(guildId, userId, key))
        throw new Error(x.price === null ? `아직 얻지 못한 기념품이에요. 얻는 방법: ${x.how}` : '먼저 사야 놓을 수 있어요.');
    const { place } = record(guildId, userId);
    let moved = false;
    const from = Object.keys(place).find(s => place[s] === key && s !== spot);
    if (from) {
        moved = true;
        if (place[spot])
            place[from] = place[spot];
        else
            delete place[from];
    }
    place[spot] = key;
    (0, petData_1.savePets)();
    return { spot, name: x.name, moved };
}
function needPet(guildId, userId) { if (!(0, playPets_1.petOf)(guildId, userId))
    throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!'); }
function openHouse(guildId, host) {
    if (typeof host !== 'string' || !(0, playPets_1.petOf)(guildId, host))
        throw new Error('그 멤버는 아직 펫을 키우지 않아서 집이 없어요.');
    if ((0, exports.houseOf)(guildId, host).closed)
        throw new Error('지금은 문을 닫아 둔 집이에요. 다음에 놀러 가 주세요.');
    return host;
}
function heartHouse(guildId, visitor, hostId, now = Date.now()) {
    const host = openHouse(guildId, hostId);
    if (host === visitor)
        throw new Error('내 집에는 하트를 누를 수 없어요. 친구 집에 놀러 가 보세요!');
    if (houseDay(guildId, visitor, now).hearts.includes(host))
        throw new Error('오늘은 이미 하트를 눌렀어요. 내일 또 놀러 와 주세요!');
    const h = record(guildId, host), mine = today(record(guildId, visitor), now), theirs = today(h, now);
    mine.hearts.push(host);
    h.hearts++;
    theirs.got++;
    const got = mine.hearts.length <= exports.HEART_VISITS ? exports.HEART_VISITOR : 0, gave = theirs.got <= exports.HEART_HOSTS ? exports.HEART_HOST : 0;
    (0, petData_1.savePets)();
    if (got)
        (0, fun_1.addPoints)(guildId, visitor, got, '펫 집 놀러 가기');
    if (gave)
        (0, fun_1.addPoints)(guildId, host, gave, '펫 집에 받은 하트');
    return { hearts: h.hearts, points: got };
}
function writeNote(guildId, visitor, hostId, raw, now = Date.now()) {
    const host = openHouse(guildId, hostId), text = String(raw ?? '').replace(/\s+/g, ' ').trim();
    if (host === visitor)
        throw new Error('내 집 방명록은 놀러 온 친구들이 쓰는 곳이에요.');
    if ((0, exports.houseOf)(guildId, host).noBook)
        throw new Error('방명록을 닫아 둔 집이에요.');
    if (!text || [...text].length > exports.NOTE_MAX)
        throw new Error(`방명록은 1~${exports.NOTE_MAX}자로 써 주세요.`);
    if (/https?:|www\.|discord\.gg|\.(?:com|net|kr|gg|io|me|xyz)\b/i.test(text))
        throw new Error('방명록에는 링크를 쓸 수 없어요.');
    if ((0, profanity_1.findProfanity)(text, guildId, true))
        throw new Error('방명록에 욕설은 쓸 수 없어요.');
    if (houseDay(guildId, visitor, now).notes.includes(host))
        throw new Error('이 집 방명록은 하루에 한 번 쓸 수 있어요. 내일 또 남겨 주세요!');
    const h = record(guildId, host), note = { id: h.lastNote = (h.lastNote ?? 0) + 1, uid: visitor, text, at: now };
    today(record(guildId, visitor), now).notes.push(host);
    h.book = [note, ...h.book].slice(0, exports.BOOK_MAX);
    (0, petData_1.savePets)();
    return note;
}
function eraseNote(guildId, userId, host, id, manager = false) {
    const note = (0, exports.houseOf)(guildId, host).book.find(x => x.id === id);
    if (!note)
        throw new Error('이미 지워진 글이에요.');
    if (host !== userId && note.uid !== userId && !manager)
        throw new Error('내가 쓴 글이나 내 집에 있는 글만 지울 수 있어요.');
    const h = record(guildId, host);
    h.book = h.book.filter(x => x !== note);
    (0, petData_1.savePets)();
    return note;
}
function giftHouseItem(guildId, from, hostId, id, now = Date.now()) {
    const to = openHouse(guildId, hostId);
    if (from === to)
        throw new Error('나에게는 선물할 수 없어요. 꾸미기에서 바로 살 수 있어요.');
    const x = forSale(id), key = id;
    if (hasHouseItem(guildId, to, key))
        throw new Error('이미 가지고 있는 물건이에요. 다른 것을 골라 주세요.');
    const cost = (0, exports.housePrice)(guildId, key);
    needPoints(guildId, from, cost);
    const h = record(guildId, to), before = houseLevel(guildId, to).level;
    h.items[key] = now;
    h.gifts = [{ from, item: key, at: now }, ...h.gifts].slice(0, exports.GIFTS_MAX);
    (0, petData_1.savePets)();
    (0, fun_1.addPoints)(guildId, from, -cost, `펫 집 선물: ${x.name}`);
    const { level } = houseLevel(guildId, to);
    return { id: key, name: x.name, cost, up: level > before ? level : null };
}
function houseBoard(guildId, limit = 10, skip = () => false) {
    return Object.entries((0, playData_1.peekGuild)(guildId)?.users ?? {}).flatMap(([id, x]) => { const h = (0, exports.houseOf)(guildId, id); return x.pet && !h.closed && !skip(id) ? [{ id, hearts: h.hearts, level: houseLevel(guildId, id).level, items: Object.keys(placedOf(guildId, id)).length }] : []; })
        .sort((a, b) => b.hearts - a.hearts || b.level - a.level || b.items - a.items).slice(0, limit)
        .map(x => { const p = (0, playPets_1.petOf)(guildId, x.id); return { ...x, emoji: p.emoji, pet: p.name }; });
}
function randomHouse(guildId, visitor, here, skip = () => false, now = Date.now(), rng = Math.random) {
    const all = houseBoard(guildId, Infinity, id => id === visitor || skip(id)).map(x => x.id), seen = new Set(houseDay(guildId, visitor, now).hearts), rest = all.filter(id => id !== here), fresh = rest.filter(id => !seen.has(id)), from = fresh.length ? fresh : rest.length ? rest : all;
    return from[Math.min(from.length - 1, Math.floor(rng() * from.length))] ?? null;
}
function setHouseDoor(guildId, userId, closed) { needPet(guildId, userId); record(guildId, userId).closed = closed; (0, petData_1.savePets)(); return closed; }
function setHouseBook(guildId, userId, off) { needPet(guildId, userId); record(guildId, userId).noBook = off; (0, petData_1.savePets)(); return off; }
function houseNews(guildId, userId) {
    const h = (0, exports.houseOf)(guildId, userId), at = h.seen?.at ?? 0;
    return { hearts: h.hearts - (h.seen?.hearts ?? 0), notes: h.book.filter(x => x.at > at).length, gifts: h.gifts.filter(x => x.at > at) };
}
function seeHouse(guildId, userId, now = Date.now()) {
    const n = houseNews(guildId, userId);
    if (!n.hearts && !n.notes && !n.gifts.length)
        return n;
    const h = record(guildId, userId);
    h.seen = { at: now, hearts: h.hearts };
    (0, petData_1.savePets)();
    return n;
}
const shareReadyAt = (guildId, userId, now = Date.now()) => { const at = ((0, exports.houseOf)(guildId, userId).sharedAt ?? -exports.SHARE_COOLDOWN) + exports.SHARE_COOLDOWN; return at > now ? at : 0; };
exports.shareReadyAt = shareReadyAt;
function markShared(guildId, userId, at) { const h = record(guildId, userId), old = h.sharedAt; if (at === undefined)
    delete h.sharedAt;
else
    h.sharedAt = at; (0, petData_1.savePets)(); return old; }
function roomOf(guildId, userId, owner, trial = {}) {
    const team = (0, playPets_1.teamOf)(guildId, userId), a = (0, petAdventure_1.advOf)(guildId, userId), rest = (0, playPets_1.petsOf)(guildId, userId).filter(p => !team.some(t => t.species === p.species) && !(0, petAdventure_1.tripOf)(a, p.species));
    return { place: { ...placedOf(guildId, userId), ...trial }, owner, level: houseLevel(guildId, userId).level, hearts: (0, exports.houseOf)(guildId, userId).hearts, pets: [...team, ...rest].slice(0, 3).map(p => ({ emoji: p.emoji, name: p.name, level: p.level })) };
}
