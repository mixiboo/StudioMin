const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
fs.mkdirSync('tmp', { recursive: true });
const dir = fs.mkdtempSync(path.resolve('tmp/studio-house-'));
for (const k of ['PLAY', 'FUN', 'LEVELS', 'PROFANITY', 'MAINTENANCE', 'PETS']) process.env[k + '_FILE'] = path.join(dir, k.toLowerCase() + '.json');
process.env.DISCORD_TOKEN ||= 'test'; process.env.DISCORD_CLIENT_ID ||= '1';
const F = require('../dist/services/fun'), PD = require('../dist/services/playData'), P = require('../dist/services/playPets'), D = require('../dist/services/petData'), W = require('../dist/services/petWorld'), B = require('../dist/services/petBattle');
const H = require('../dist/services/petHouse'), I = require('../dist/services/petHouseItems'), M = require('../dist/services/petRoom'), R = require('../dist/services/petRun'), V = require('../dist/services/petViews'), HV = require('../dist/services/petHouseViews');
const HOUR = 3_600_000, DAY = 24 * HOUR, T0 = Date.parse('2026-12-22T03:00:00Z');
const expFor = lv => { let e = 0; for (let l = 1; l < lv; l++) e += P.petNeed(l); return e; };
const pet = (g, u, lv = 10, species = 'dog') => { P.adoptPet(g, u, species, '펫' + u.slice(-2), T0 - 2 * DAY); Object.assign(PD.peekUser(g, u).pet, { exp: expFor(lv), full: 50, happy: 50, at: T0 }); };
const rich = (g, u, n = 200_000) => F.addPoints(g, u, n, 't'), points = (g, u) => F.funUser(g, u).points;
const webp = b => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP';
const { HOUSE_ITEMS, SPOTS, KINDS } = I, SALE = Object.keys(HOUSE_ITEMS).filter(id => HOUSE_ITEMS[id].price), KEEPSAKES = Object.keys(HOUSE_ITEMS).filter(id => HOUSE_ITEMS[id].price === null), BAD = ['__proto__', 'constructor', 'toString', '', null, undefined, 3, {}];

test('펫 집 물건: 이름·값·자리가 맞고, 그림이 빠지거나 남지 않아요', () => {
    assert.equal(Object.keys(HOUSE_ITEMS).length, 125); assert.equal(KEEPSAKES.length, 11); assert.equal(new Set(Object.values(HOUSE_ITEMS).map(x => x.name)).size, 125, '이름이 겹치지 않아요');
    const art = new Set(M.EXTRA_ART);
    for (const [id, x] of Object.entries(HOUSE_ITEMS)) {
        assert.ok(KINDS[x.kind], id); assert.ok(x.emoji && x.name.length <= 20, id); if (x.price) assert.ok(x.price >= 100 && x.price <= 10_000 && x.price % 50 === 0, `${id} ${x.price}`); if (x.price === null) assert.ok(x.how, id); if (x.art) art.add(x.art);
    }
    for (const k of Object.keys(KINDS)) { const l = I.itemsOf(k); assert.ok(l.length >= 5 && l.length <= 25, `${k} ${l.length} (디스코드 선택지는 25개까지)`); assert.ok(Object.values(SPOTS).some(s => s.kind === k), k); }
    for (const e of [...Object.keys(M.ANCHORS)]) art.add(e); for (const e of art) assert.ok(M.hasRoomArt(e), `${e} 그림이 없어요`);
    assert.equal(fs.readdirSync(path.join(__dirname, '../assets/room')).filter(f => f.endsWith('.webp')).length, new Set([...art].map(e => e.replace(/\ufe0f/g, ''))).size, '안 쓰는 그림이 없어요');
    assert.ok(fs.readFileSync(path.join(__dirname, '../assets/room/LICENSE.txt'), 'utf8').includes('Apache License'));
    // 펫 30종의 모든 모습에 모자와 목 자리가 있어요.
    for (const s of Object.keys(P.SPECIES)) for (const lv of [1, 3, 5, 12, 25, 35, 45, 55]) { pet('all', '1' + lv + s, lv, 'dog'); const u = PD.peekUser('all', '1' + lv + s); u.pet.species = s; const e = P.petOf('all', '1' + lv + s).emoji; if (e !== '🥚') assert.ok(M.ANCHORS[e], `${s} 레벨 ${lv} ${e}`); assert.ok(M.hasRoomArt(e), e); }
});

test('방 그림: 모든 물건과 펫을 그리고, 앞에 그린 방이 묻어나지 않고, 이상한 값에도 멈추지 않아요', async t => {
    const faces = Object.keys(M.ANCHORS), at = (l, n) => l[n % l.length], seen = new Set(), room = n => { const place = {}; for (const [s, x] of Object.entries(SPOTS)) { const id = at(I.itemsOf(x.kind), n + (s === 'wr' || s === 'br' || s === 'sr' ? 11 : s === 'wc' ? 5 : 0)); place[s] = id; seen.add(id); } return { place, owner: '민준', level: 3, hearts: 1234, pets: [0, 1, 2].map(k => { const emoji = at(faces, n * 3 + k); seen.add(emoji); return { emoji, name: '초코', level: 9 }; }) }; };
    const first = await M.renderRoom(room(0)); if (!first) return t.skip('그림 도구가 없는 환경이에요');
    for (let n = 0; n < 22; n++) { const b = await M.renderRoom(room(n)); assert.ok(webp(b)); assert.ok(b.length > 15_000 && b.length < 200_000, `${b.length}`); if (!n) assert.ok(b.equals(first)); }
    assert.ok((await M.renderRoom(room(0))).equals(first), '여러 장을 그린 뒤에도 같은 그림이에요'); assert.equal(seen.size, 125 + faces.length, '하나도 빠짐없이 그려 봤어요');
    const same = await Promise.all([1, 2, 1].map(n => M.renderRoom(room(n)))); assert.ok(same[0].equals(same[2]) && !same[0].equals(same[1]), '동시에 불러도 섞이지 않아요');
    assert.ok(webp(await M.renderRoom({ place: Object.fromEntries(Object.keys(SPOTS).map((s, i) => [s, at(['__proto__', 'constructor', 'nope'], i)])), owner: '', level: 1, hearts: 0, pets: [{ emoji: '없음', name: '', level: 1 }] })));
    assert.ok(webp(await M.renderRoom({ place: {}, owner: '아주아주아주아주아주아주아주아주 긴 이름 😀😀😀', level: 10, hearts: 9_999_999, pets: [] })));
});

test('꾸미기: 사고, 놓고, 옮기고, 치워요. 이상한 값은 막고 포인트도 그대로예요', () => {
    const g = 'deco', u = '10001'; assert.throws(() => H.buyHouseItem(g, u, 'plant'), /펫이 없어요/); assert.throws(() => H.placeHouseItem(g, u, 'wall', 'w_lavender'), /펫이 없어요/); pet(g, u); const poor = points(g, u);
    assert.throws(() => H.buyHouseItem(g, u, 'ferris'), /포인트가 모자라요. 5,000포인트/); for (const b of BAD) { assert.throws(() => H.buyHouseItem(g, u, b), /찾지 못했어요/); assert.throws(() => H.placeHouseItem(g, u, b, 'plant'), /자리를 다시/); } assert.equal(points(g, u), poor); assert.equal(D.peekPlayer(g, u).house, undefined, '실패하면 아무것도 저장하지 않아요');
    rich(g, u); let p = points(g, u); const r = H.buyHouseItem(g, u, 'plant'); assert.deepEqual([r.name, r.cost], ['초록 화분', 200]); assert.equal(points(g, u), p - 200); assert.throws(() => H.buyHouseItem(g, u, 'plant'), /이미 가지고/); assert.equal(points(g, u), p - 200);
    assert.throws(() => H.buyHouseItem(g, u, 'w_lavender'), /처음부터/); assert.throws(() => H.buyHouseItem(g, u, 'k_sky'), /기념품이에요. 얻는 방법: 모험에서 별빛 성 정복/); assert.throws(() => H.placeHouseItem(g, u, 'wc', 'k_sky'), /아직 얻지 못한/); assert.throws(() => H.placeHouseItem(g, u, 'sl', 'cactus'), /먼저 사야/); assert.throws(() => H.placeHouseItem(g, u, 'wall', 'plant'), /초록 화분은 그 자리에/); for (const b of BAD.filter(x => x)) assert.throws(() => H.placeHouseItem(g, u, 'sl', b), /찾지 못했어요/);
    // 물건은 하나씩: 다른 자리로 놓으면 옮겨 가고, 그 자리에 있던 것과 서로 바꿔요.
    H.placeHouseItem(g, u, 'sl', 'plant'); H.buyHouseItem(g, u, 'cactus'); H.placeHouseItem(g, u, 'sr', 'cactus'); assert.equal(H.placeHouseItem(g, u, 'sr', 'plant').moved, true); assert.deepEqual(H.placedOf(g, u), { sl: 'cactus', sr: 'plant' }); H.placeHouseItem(g, u, 'sl', null); assert.equal(H.placeHouseItem(g, u, 'sl', 'plant').moved, true); assert.deepEqual(H.placedOf(g, u), { sl: 'plant' }); assert.equal(H.hasHouseItem(g, u, 'cactus'), true, '치워도 가지고 있어요');
    // 미리 보기는 저장하지 않아요. 저장된 값이 이상해도 그림에는 가진 물건만 나와요.
    assert.equal(H.roomOf(g, u, '민준', { bl: 'ferris' }).place.bl, 'ferris'); assert.equal(H.placedOf(g, u).bl, undefined); Object.assign(D.player(g, u).house.place, { bl: 'ferris', br: 'plant', zz: 'plant', __proto__: null }); assert.deepEqual(H.placedOf(g, u), { sl: 'plant' });
    D.setPetSettings(g, { priceRate: 50 }); assert.equal(H.housePrice(g, 'ferris'), 2500, '서버의 상점 값 비율을 그대로 따라요');
});

test('기념품: 이룬 것을 그때그때 확인해서 전에 이룬 것도 바로 받아요', () => {
    const g = 'keep', u = '10001'; pet(g, u, 5); for (const id of KEEPSAKES) assert.equal(H.hasHouseItem(g, u, id), false, id); assert.equal(H.houseLevel(g, u).level, 1);
    const x = D.player(g, u); x.adv = { stars: { forest: Array(9).fill(3) }, gifts: {}, mats: {}, trips: [], wins: 0, crafted: 0 }; assert.equal(H.hasHouseItem(g, u, 'k_forest'), false, '보스까지 이겨야 해요'); x.adv.stars = Object.fromEntries(W.REGION_IDS.map(r => [r, Array(10).fill(1)])); for (const r of W.REGION_IDS) assert.equal(H.hasHouseItem(g, u, 'k_' + r), true, r);
    x.raids = 9; x.wins = 29; assert.equal(H.hasHouseItem(g, u, 'k_shield') || H.hasHouseItem(g, u, 'k_sword'), false); x.raids = 10; x.wins = 30; assert.equal(H.hasHouseItem(g, u, 'k_shield') && H.hasHouseItem(g, u, 'k_sword'), true);
    x.rewarded = 30; assert.equal(H.hasHouseItem(g, u, 'k_rocket'), true); assert.equal(H.hasHouseItem(g, u, 'k_planet'), false); x.rewarded = 50; assert.equal(H.hasHouseItem(g, u, 'k_planet'), true); for (const s of Object.keys(P.SPECIES).slice(0, 20)) P.receivePet(g, u, s, T0); assert.equal(H.hasHouseItem(g, u, 'k_trophy'), true);
    H.placeHouseItem(g, u, 'wc', 'k_sky'); assert.equal(H.placedOf(g, u).wc, 'k_sky'); assert.equal(H.houseLevel(g, u).cozy, KEEPSAKES.length * 20);
});

test('집 레벨: 모을수록 오르고, 하루 첫 돌봄 경험치만 늘어나요', () => {
    const g = 'lv', u = '10001', v = '10002'; pet(g, u); pet(g, v); rich(g, u); const power = JSON.stringify(B.myFighter(g, u, T0)); assert.deepEqual(H.houseLevel(g, u), { level: 1, cozy: 0, from: 0, next: 10, care: 0 }); assert.equal(P.firstCareExp(g, u), 100);
    const ups = []; for (const id of SALE) { const r = H.buyHouseItem(g, u, id); if (r.up) ups.push(r.up); } const top = H.houseLevel(g, u); assert.equal(top.level, 10); assert.equal(top.next, null); assert.equal(top.care, 90); assert.deepEqual(ups, [...ups].sort((a, b) => a - b)); assert.equal(ups.at(-1), 10); assert.equal(P.firstCareExp(g, u), 190);
    assert.equal(H.COZY_STEPS.length, H.HOUSE_MAX); H.COZY_STEPS.forEach((n, i) => assert.ok(!i || n > H.COZY_STEPS[i - 1])); console.log('상점 물건 모두', SALE.reduce((n, id) => n + HOUSE_ITEMS[id].price, 0).toLocaleString(), '포인트');
    const gain = who => { const a = PD.peekUser(g, who).pet.exp; P.feedPet(g, who, who, 'basic', T0); return PD.peekUser(g, who).pet.exp - a; }; rich(g, v, 1000); const base = gain(v), more = gain(u); assert.equal(more - base, 90, '첫 돌봄에 집 레벨만큼 더 받아요'); assert.equal(gain(u), gain(v), '두 번째부터는 같아요');
    D.peekPlayer(g, u); PD.peekUser(g, u).pet.exp = expFor(10); assert.equal(JSON.stringify({ ...B.myFighter(g, u, T0), id: 0 }), JSON.stringify({ ...JSON.parse(power), id: 0 }), '대결에서 세지지는 않아요');
});

test('하트: 한 집에 하루 한 번, 포인트는 하루 정해진 만큼만', () => {
    const g = 'heart', host = '20000', ids = Array.from({ length: 12 }, (_, i) => String(10001 + i)); pet(g, host); for (const u of ids) pet(g, u);
    const p = points(g, host), q = points(g, ids[0]); assert.deepEqual(H.heartHouse(g, ids[0], host, T0), { hearts: 1, points: 10 }); assert.equal(points(g, ids[0]) - q, 10); assert.equal(points(g, host) - p, 5); assert.throws(() => H.heartHouse(g, ids[0], host, T0 + HOUR), /이미 하트/); assert.throws(() => H.heartHouse(g, host, host, T0), /내 집에는/);
    for (const u of ids.slice(1)) H.heartHouse(g, u, host, T0); assert.equal(H.houseOf(g, host).hearts, 12); assert.equal(points(g, host) - p, 50, '받는 포인트는 하루 10번까지'); assert.equal(H.houseDay(g, host, T0).got, 12);
    const v = '30000', before = points(g, v), got = ids.slice(0, 7).map(h => H.heartHouse(g, v, h, T0).points); assert.deepEqual(got, [10, 10, 10, 10, 10, 0, 0], '펫이 없어도 구경하고 하트를 누를 수 있어요'); assert.equal(points(g, v) - before, 50);
    assert.equal(H.heartHouse(g, ids[0], host, T0 + DAY).points, 10, '다음 날에는 또 누를 수 있어요'); assert.equal(H.houseDay(g, host, T0 + DAY).got, 1); assert.equal(H.houseDay(g, host, T0 + 2 * DAY).got, 0);
    for (const b of [...BAD, '99999']) assert.throws(() => H.heartHouse(g, ids[0], b, T0), /집이 없어요/);
});

test('방명록: 하루 한 번, 60자, 링크·욕설은 막고, 지울 수 있는 사람만 지워요', () => {
    const g = 'book', a = '10001', b = '10002', c = '10003'; for (const u of [a, b, c]) pet(g, u); const say = (u, h, t, now = T0) => H.writeNote(g, u, h, t, now);
    for (const t of ['', '   ', 'ㅋ'.repeat(61)]) assert.throws(() => say(b, a, t), /1~60자/); for (const t of ['https://x.y 와 봐요', 'discord.gg/abc', '여기 example.com']) assert.throws(() => say(b, a, t), /링크/); assert.throws(() => say(b, a, '시발 집이네'), /욕설/); assert.throws(() => say(a, a, '안녕'), /놀러 온/); assert.equal(H.houseOf(g, a).book.length, 0); assert.deepEqual(H.houseDay(g, b, T0).notes, []);
    const n = say(b, a, '  집이\n너무   예뻐요  '); assert.equal(n.text, '집이 너무 예뻐요'); assert.throws(() => say(b, a, '또 왔어요'), /하루에 한 번/); assert.equal(say(b, c, '여기도요').id, 1, '다른 집에는 쓸 수 있어요'); assert.equal(say(b, a, '😀'.repeat(60), T0 + DAY).id, 2); assert.deepEqual(H.houseOf(g, a).book.map(x => x.id), [2, 1], '새 글이 앞이에요');
    assert.throws(() => H.eraseNote(g, c, a, 1), /내가 쓴 글이나/); H.eraseNote(g, b, a, 2); H.eraseNote(g, a, a, 1); assert.throws(() => H.eraseNote(g, a, a, 1), /이미 지워진/); const m = say(b, a, '세 번째', T0 + 2 * DAY); assert.equal(m.id, 3, '지운 번호를 다시 쓰지 않아요'); H.eraseNote(g, c, a, 3, true); assert.equal(H.houseOf(g, a).book.length, 0);
    for (let i = 0; i < 45; i++) say(String(50000 + i), a, '왔어요 ' + i); assert.equal(H.houseOf(g, a).book.length, H.BOOK_MAX); assert.equal(H.houseOf(g, a).book[0].text, '왔어요 44');
    H.setHouseBook(g, a, true); assert.throws(() => say(c, a, '안녕'), /방명록을 닫아/); H.setHouseBook(g, a, false); say(c, a, '안녕');
});

test('선물과 소식: 보내는 사람이 내고, 받는 집에 들어가고, 한 번 보면 읽은 것이 돼요', () => {
    const g = 'gift', a = '10001', b = '10002'; pet(g, a); pet(g, b); rich(g, a); const p = points(g, a), q = points(g, b), T = Date.now();
    for (const x of BAD) assert.throws(() => H.giftHouseItem(g, a, b, x), /찾지 못했어요/); assert.throws(() => H.giftHouseItem(g, a, a, 'plant'), /나에게는/); assert.throws(() => H.giftHouseItem(g, a, '99999', 'plant'), /집이 없어요/); assert.throws(() => H.giftHouseItem(g, a, b, 'k_sky'), /살 수 없는/); assert.throws(() => H.giftHouseItem(g, a, b, 'w_cloud'), /처음부터|이미/); assert.throws(() => H.giftHouseItem(g, b, a, 'ferris'), /포인트가 모자라요/); assert.equal(points(g, a), p);
    const r = H.giftHouseItem(g, a, b, 'bear', T); assert.equal(r.cost, HOUSE_ITEMS.bear.price); assert.equal(points(g, a), p - r.cost); assert.equal(points(g, b), q); assert.equal(H.hasHouseItem(g, b, 'bear'), true); assert.equal(H.hasHouseItem(g, a, 'bear'), false); assert.throws(() => H.giftHouseItem(g, a, b, 'bear'), /이미 가지고/); H.heartHouse(g, a, b, T); H.writeNote(g, a, b, '선물이에요', T);
    assert.deepEqual(H.houseNews(g, b), { hearts: 1, notes: 1, gifts: [{ from: a, item: 'bear', at: T }] }); assert.equal(H.seeHouse(g, b, T + 1).notes, 1); assert.deepEqual(H.houseNews(g, b), { hearts: 0, notes: 0, gifts: [] }); assert.equal(H.houseNews(g, a).hearts, 0); H.placeHouseItem(g, b, 'sl', 'bear');
    for (const id of I.itemsOf('hat').filter(i => HOUSE_ITEMS[i].price).slice(0, 11)) H.giftHouseItem(g, a, b, id, T + 5); assert.equal(H.houseOf(g, b).gifts.length, H.GIFTS_MAX); H.setHouseDoor(g, b, true); assert.throws(() => H.giftHouseItem(g, a, b, 'cactus'), /문을 닫아/);
});

test('놀러 갈 집: 문을 닫으면 어디에도 안 나오고, 아무 집은 오늘 안 간 집부터', () => {
    const g = 'visit', me = '10001', ids = ['10002', '10003', '10004']; pet(g, me); for (const u of ids) pet(g, u); const mine = id => id === me; assert.deepEqual(H.houseBoard(g, 10, mine).map(x => x.id).sort(), ids, '집을 한 번도 안 연 멤버의 집에도 갈 수 있어요'); H.heartHouse(g, '10002', '10004', T0); H.heartHouse(g, '10003', '10004', T0); assert.equal(H.houseBoard(g, 1, mine)[0].id, '10004'); assert.deepEqual(H.houseBoard(g, 10, id => mine(id) || id === '10004').map(x => x.id).sort(), ['10002', '10003'], '나간 멤버는 빼요'); assert.equal(D.peekPlayer(g, '10002').house.day !== undefined, true);
    H.setHouseDoor(g, '10003', true); assert.throws(() => H.openHouse(g, '10003'), /문을 닫아/); assert.throws(() => H.heartHouse(g, me, '10003', T0), /문을 닫아/); assert.throws(() => H.writeNote(g, me, '10003', '안녕', T0), /문을 닫아/); assert.ok(!H.houseBoard(g, 10).some(x => x.id === '10003'));
    const go = skip => new Set(Array.from({ length: 20 }, (_, i) => H.randomHouse(g, me, skip, undefined, T0, () => i / 20))); assert.deepEqual([...go()].sort(), ['10002', '10004']); assert.deepEqual([...go('10002')], ['10004']); H.heartHouse(g, me, '10004', T0); assert.deepEqual([...go()], ['10002'], '오늘 안 간 집부터'); H.setHouseDoor(g, '10002', true); assert.deepEqual([...go('10004')], ['10004'], '한 집뿐이면 그 집'); H.setHouseDoor(g, '10004', true); assert.equal(H.randomHouse(g, me, undefined, undefined, T0), null); H.setHouseDoor(g, '10003', false); assert.equal(H.openHouse(g, '10003'), '10003');
});

// ── 디스코드 ──
const guildOf = (id, members = {}) => {
    let n = 0; const sent = [], ch = { id: '11111', name: '펫', isTextBased: () => true, permissionsFor: () => ({ has: () => true }), send: async o => { if (ch.fail) throw Object.assign(new Error('Missing Permissions'), { code: 50013 }); sent.push(o); return { id: 'm' + ++n }; }, messages: { edit: async () => {}, delete: async () => {} } };
    const g = { id, name: '서버', ownerId: '1', channels: { cache: new Map([['11111', ch]]) }, members: { me: { id: '1' }, cache: new Map(Object.entries(members).map(([i, [name, manager]]) => [i, { id: i, displayName: name, permissions: { has: () => !!manager }, roles: { cache: new Map() } }])), fetch: async () => null }, client: { users: { cache: new Map() }, guilds: { cache: new Map() } } }; g.client.guilds.cache.set(id, g); for (const m of g.members.cache.values()) m.guild = g; return { g, ch, sent };
};
const text = m => JSON.stringify([m.content, m.embeds?.map(e => e.toJSON()), m.components?.map(r => r.toJSON())]);
const check = m => {
    assert.ok(m.components.length <= 5, '줄 5개까지'); const ids = [];
    for (const r of m.components) { const j = r.toJSON(); assert.ok(j.components.length >= 1 && j.components.length <= 5); for (const x of j.components) { if (x.options) { assert.ok(x.options.length >= 1 && x.options.length <= 25); assert.equal(new Set(x.options.map(o => o.value)).size, x.options.length); for (const o of x.options) assert.ok(o.label.length >= 1 && o.label.length <= 100 && (o.description ?? '').length <= 100); } if (x.custom_id) { ids.push(x.custom_id); assert.ok(x.custom_id.length <= 100); } } }
    assert.equal(new Set(ids).size, ids.length, ids.join()); let size = 0; for (const e of m.embeds) { const j = e.toJSON(); size += (j.title ?? '').length + (j.description ?? '').length + (j.footer?.text ?? '').length + (j.fields ?? []).reduce((n, f) => n + f.name.length + f.value.length, 0); assert.doesNotMatch(JSON.stringify(j), /undefined|NaN|\[object/); if (j.image) assert.equal(m.files.length, 1, '그림을 가리키면 파일도 함께 있어요'); } assert.ok(size <= 6000);
};
/** 버튼 하나를 눌러요. 디스코드처럼 답은 한 번만 하고, 미뤄 둔 답은 editReply로만 채울 수 있어요. */
const clicker = guild => async (customId, uid, o = {}) => {
    const out = []; let state = 'new'; const rec = (k, from, to) => async x => { assert.equal(state, from, `${customId}: ${k}`); state = to; if (x?.embeds) check(x); out.push([k, x]); }, value = typeof o === 'string' ? o : o.value;
    const i = { customId, user: { id: uid }, guildId: guild.id, guild, channel: o.channel ?? null, values: value ? [value] : [], users: new Map(o.bot ? [['5', { bot: true }]] : []), get deferred() { return state === 'deferred'; }, get replied() { return state === 'done'; }, message: { flags: { has: () => !o.fresh } }, isButton: () => !value && !o.text, isStringSelectMenu: () => !!value && !o.member, isUserSelectMenu: () => !!o.member, isModalSubmit: () => !!o.text, isFromMessage: () => true, fields: { getTextInputValue: () => o.text }, inCachedGuild: () => true, reply: rec('reply', 'new', 'done'), update: rec('update', 'new', 'done'), showModal: rec('modal', 'new', 'done'), deferUpdate: async () => { assert.equal(state, 'new'); state = 'deferred'; i.kind = 'update'; }, deferReply: async x => { assert.equal(state, 'new'); assert.equal(x.ephemeral, true); state = 'deferred'; i.kind = 'reply'; }, editReply: async x => { assert.equal(state, 'deferred'); state = 'done'; check(x); out.push([i.kind, x]); }, followUp: async x => { out.push(['followUp', x]); } };
    i.users.first = () => i.users.values().next().value; assert.equal(await V.handlePetInteraction(i), true); assert.equal(out.length, 1, `${customId} ${out.map(x => x[0])}`); return out[0];
};
test('디스코드 화면: 펫 집을 처음부터 끝까지 눌러 봐요', async t => {
    process.env.PUBLIC_DASHBOARD_URL = 'https://example.com'; t.after(() => { delete process.env.PUBLIC_DASHBOARD_URL; });
    const { g: guild, ch, sent } = guildOf('91001', { 10001: ['민준'], 10002: ['하*늘'], 10003: ['관리자', true] }), g = guild.id, a = '10001', b = '10002', m = '10003', click = clicker(guild), ok = async (id, u = a, o) => { const [k, x] = await click(id, u, o); assert.equal(k, 'update', `${id}: ${x.content}`); return x; }, no = async (id, u, o) => { const [k, x] = await click(id, u, o); assert.ok(k === 'reply' || k === 'followUp', k); assert.equal(x.embeds, undefined, id); return x.content; };
    const drawn = !!(await M.renderRoom({ place: {}, owner: '', level: 1, hearts: 0, pets: [] })), pic = x => { assert.equal(x.files?.length ?? 0, drawn ? 1 : 0); assert.deepEqual(x.attachments, []); return x; };
    assert.match(text(await ok('pet:go:house')), /데려올까요/); assert.match(text(await ok('pet:hdeco')), /데려올까요/); assert.match(text(await ok('pet:hbook')), /데려올까요/); pet(g, a, 12); pet(g, b, 9, 'cat'); rich(g, a);
    let [k, x] = await click('pet:open:house', a, { fresh: true }); assert.equal(k, 'reply'); pic(x); assert.match(text(x), /내 펫 집 · 집 레벨 1/); assert.match(text(await ok('pet:go:home')), /pet:go:house/);
    // 꾸미기: 모든 자리와 모든 물건
    for (const [menu, spots] of [['hspot', I.ROOM_SPOTS], ['hwspot', I.WEAR_SPOTS]]) for (const s of spots) { pic(await ok(`pet:${menu}`, a, s)); }
    for (const id of Object.keys(HOUSE_ITEMS)) { const s = Object.keys(SPOTS).find(q => SPOTS[q].kind === HOUSE_ITEMS[id].kind); if (id === H.placedOf(g, a)[s]) continue; const y = HV.actHouse(guild, a, 'hitem', s, '', id); check({ ...y, files: [1] }); assert.match(text(y), /미리 보기/, id); assert.ok(y.room.place[s] === id); }
    x = pic(await ok('pet:hitem:bl', a, 'sofa')); assert.match(text(x), /사서 놓기 \(1,000P\)/); assert.equal(H.placedOf(g, a).bl, undefined); x = pic(await ok('pet:hput:bl:sofa')); assert.match(x.content, /구매 완료! \(-1,000포인트\)[\s\S]*집 레벨 \*\*2\*\* 달성![\s\S]*놓았어요/); assert.equal(H.placedOf(g, a).bl, 'sofa'); assert.match((await ok('pet:hput:br:sofa')).content, /옮겨 왔어요/); assert.match(text(x), /pet:hoff:bl/); assert.match((await ok('pet:hoff:br')).content, /치웠어요/); assert.deepEqual(H.placedOf(g, a), {});
    assert.match((await ok('pet:hput:hat:h_crown')).content, /옷차림이 바뀌었어요/); assert.match((await ok('pet:hoff:hat')).content, /벗겼어요/); await ok('pet:hput:hat:h_crown'); assert.match(text(await ok('pet:hitem:wc', a, 'k_sky')), /아직 못 얻었어요[^}]*"disabled":true|"disabled":true[^}]*아직 못 얻었어요/); const p = points(g, a);
    assert.match(await no('pet:hput:wc:k_sky', a), /살 수 없는 기념품/); assert.match(await no('pet:hput:wall:plant', a), /자리를 다시/); assert.match(await no('pet:hput:__proto__:plant', a), /자리를 다시/); assert.match(await no('pet:hitem:bl', a, '__proto__'), /찾지 못했어요/); assert.match(await no('pet:hspot', a, 'constructor'), /자리를 다시/); assert.equal(points(g, a), p, '잘못 눌러도 포인트는 그대로예요');
    // 놀러 가기, 하트, 방명록, 선물
    x = await ok('pet:hout'); assert.match(text(x), /하\\\\\*늘/, '이름의 꾸밈 글자는 그대로 보여요'); pic(await ok('pet:hvisit', a, { value: b, member: true })); assert.match(await no('pet:hvisit', a, { value: '5', member: true, bot: true }), /봇 말고/); assert.match(await no('pet:hvisit', a, { value: '77777', member: true }), /집이 없어요/); pic(await ok('pet:hlist', a, b)); assert.match(text(await ok('pet:hvisit', a, { value: a, member: true })), /내 펫 집/); pic(await ok('pet:hrand'));
    x = pic(await ok(`pet:hheart:${b}`)); assert.match(x.content, /\+10포인트/); assert.match(text(x), /오늘 하트 완료/); assert.match(await no(`pet:hheart:${b}`, a), /이미 하트/); [k] = await click(`pet:hwrite:${b}`, a); assert.equal(k, 'modal'); x = pic(await ok(`pet:hnote:${b}`, a, { text: '나비 **귀여워요**!' })); assert.match(text(x), /오늘 방명록 완료/); assert.match(await no(`pet:hwrite:${b}`, a), /하루에 한 번/); assert.match(await no(`pet:hnote:${b}`, a, { text: '또' }), /하루에 한 번/);
    x = await ok(`pet:hdel:${b}`, a, '1'); assert.match(x.content, /정말|지울까요/); assert.equal(H.houseOf(g, b).book.length, 1, '한 번 더 물어보기 전에는 지우지 않아요'); assert.doesNotMatch(text(await ok(`pet:hin:${b}`, '10009')), /지울 글/, '남의 글은 못 골라요'); assert.match(await no(`pet:hdelgo:${b}:1`, '10009'), /내가 쓴 글이나/); assert.match(text(await ok(`pet:hin:${b}`, m)), /지울 글/); await ok(`pet:hdelgo:${b}:1`, m); assert.equal(H.houseOf(g, b).book.length, 0, '서버 관리자는 지울 수 있어요');
    pic(await ok(`pet:hgift:${b}`)); for (const kind of Object.keys(KINDS)) await ok(`pet:hgk:${b}`, a, kind); pic(await ok(`pet:hgi:${b}`, a, 'cake')); x = await ok(`pet:hgo:${b}:cake`); assert.match(x.content, /딸기 케이크를\*\* 선물했어요! \(-400포인트\)/); assert.match(await no(`pet:hgo:${b}:cake`, a), /이미 가지고/); assert.match(await no(`pet:hgo:${b}:none`, a), /찾지 못했어요/); assert.match(text(await ok('pet:go:home', b)), /펫 집에 새 소식/); x = await ok('pet:go:house', b); assert.match(x.content, /새 하트 1개[\s\S]*딸기 케이크/); assert.doesNotMatch((await ok('pet:go:house', b)).content ?? '', /새 하트/);
    // 방명록 관리와 문
    H.writeNote(g, b, a, '안녕하세요'); x = await ok('pet:hbook'); assert.match(text(x), /안녕하세요/); await ok(`pet:hdel:${a}`, a, '1'); await ok(`pet:hdelgo:${a}:1`); assert.equal(H.houseOf(g, a).book.length, 0); assert.match((await ok('pet:hbk:n')).content, /닫았어요/); assert.match(await no(`pet:hwrite:${a}`, m), /닫아 둔/); await ok('pet:hbk:y'); assert.match((await ok('pet:hdoor:n')).content, /닫았어요/); assert.match(await no(`pet:hin:${a}`, b), /문을 닫아/); assert.match(await no('pet:hshare', a), /문을 열어/); await ok('pet:hdoor:y');
    // 자랑하기: 실패하면 다시 할 수 있고, 올리면 6시간 뒤에 다시
    assert.match(await no('pet:hshare', a), /올릴 채널이 없어요/); assert.equal(H.shareReadyAt(g, a), 0); D.setPetSettings(g, { raidAuto: false }); await R.setPetChannel(guild, ch); ch.fail = true; assert.match(await no('pet:hshare', a), /올리지 못했어요/); assert.equal(H.shareReadyAt(g, a), 0); ch.fail = false; const had = sent.length; x = pic(await ok('pet:hshare')); assert.match(x.content, /<#11111> 채널에/); const post = sent.slice(had).find(o => /놀러 오세요/.test(JSON.stringify(o.embeds))); assert.ok(post); check(post); assert.equal(post.files.length, drawn ? 1 : 0); assert.match(text(post), new RegExp(`pet:hin:${a}`)); assert.deepEqual(post.allowedMentions, { parse: [] }); assert.ok(H.shareReadyAt(g, a) > Date.now()); assert.match(await no('pet:hshare', a), /6시간에 한 번/); assert.match(text(x), /자랑 완료/);
    [k, x] = await click(`pet:hin:${a}`, b, { fresh: true }); assert.equal(k, 'reply', '채널에 올린 글의 버튼은 나만 보이는 새 화면으로 열려요'); assert.match(text(x), /민준님의 펫 집/); H.heartHouse(g, b, a); check(V.panelMessage(guild)); assert.match(text(V.panelMessage(guild)), /대시보드에서 키우기/); assert.match(text(await ok('pet:rank:house')), /펫 집 순위/);
});

test('이름: 봇이 아직 모르는 멤버는 불러오고, 서버를 나간 멤버의 집은 목록에서 빼요', async () => {
    const { g: guild } = guildOf('91002', { 10001: ['민준'] }), g = guild.id, asked = [], click = clicker(guild); for (const u of ['10001', '10002', '10003']) pet(g, u);
    guild.members.fetch = async ({ user }) => { asked.push(user); if (user.includes('10002')) guild.members.cache.set('10002', { id: '10002', displayName: '하늘', guild, roles: { cache: new Map() }, permissions: { has: () => false } }); };
    let [, x] = await click('pet:hout', '10001'); assert.match(text(x), /하늘님 집/); assert.doesNotMatch(text(x), /알 수 없는 멤버/); assert.deepEqual(asked, [['10002', '10003']]); await click('pet:hout', '10001'); assert.equal(asked.length, 1, '나간 멤버를 자꾸 묻지 않아요'); assert.equal(H.houseBoard(g).length, 3); [, x] = await click('pet:hrand:10002', '10001'); assert.match(text(x), /하늘님의 펫 집/);
    guild.members.fetch = () => new Promise(() => {}); const t = Date.now(); await V.learnNames(guild, ['10009']); assert.ok(Date.now() - t < 2500, '디스코드가 늦어도 1초까지만 기다려요'); assert.equal(V.hasLeft(guild, '10009'), false); assert.equal(V.hasLeft(guild, '10003'), true);
});

test('대시보드: 펫 집 정보와 작업, 미리 보기는 저장하지 않고, 남의 글은 매니저만 지워요', async () => {
    const { g: guild, ch } = guildOf('91003', { 10001: ['민준'], 10002: ['하늘'], 10003: ['보라'] }), g = guild.id, a = '10001', b = '10002', api = require('../dist/web/apiPet').petActions, { actionLevel } = require('../dist/web/api'), html = fs.readFileSync(path.join(__dirname, '../public/admin.html'), 'utf8');
    for (const m of guild.members.cache.values()) m.displayAvatarURL = () => ''; const call = async (n, body = {}, u = a) => api[n]({ client: guild.client, guild, member: null, userId: u, b: body }), names = Object.keys(api).filter(n => n.includes('.house.')); assert.equal(names.length, 11);
    for (const n of names) { assert.ok(html.includes(`'${n}'`), `${n} 단추가 대시보드에 있어요`); assert.equal(actionLevel[n], n.startsWith('pet.me.') ? 'user' : undefined, n); }
    let h = await call('pet.me.house.info'); assert.equal(h.pet, null); assert.equal(h.image, null); await assert.rejects(call('pet.me.house.look.info', { spot: 'sl', id: 'plant' }), /펫이 없어요/); await assert.rejects(call('pet.me.house.visit.info'), /집이 없어요/);
    pet(g, a, 12); pet(g, b, 9, 'cat'); rich(g, a); const drawn = !!(await M.renderRoom({ place: {}, owner: '', level: 1, hearts: 0, pets: [] })), pic = x => drawn ? assert.match(x, /^data:image\/webp;base64,/) : assert.equal(x, null);
    h = await call('pet.me.house.info'); pic(h.image); assert.equal(h.items.length, 125); assert.deepEqual(h.spots.map(s => s.id), Object.keys(SPOTS)); assert.deepEqual(h.homes.map(x => x.id), [b]); assert.equal(h.people[b].name, '하늘'); for (const id of Object.keys(HOUSE_ITEMS)) assert.ok(h.items.find(x => x.id === id));
    require('../dist/services/playRun').progress(g, a); /* 뱃지 포인트를 미리 받아 둬요 */ const p = points(g, a); pic((await call('pet.me.house.look.info', { spot: 'bl', id: 'ferris' })).image); assert.equal(points(g, a), p); assert.equal(H.hasHouseItem(g, a, 'ferris'), false); await assert.rejects(call('pet.me.house.look.info', { spot: 'wall', id: 'ferris' }), /자리를/); await assert.rejects(call('pet.me.house.look.info', { id: '__proto__' }), /찾지 못했어요/);
    await assert.rejects(call('pet.me.house.put', { spot: 'bl', id: 'sofa' }), /먼저 사야/); assert.equal(points(g, a), p, '산다고 하지 않으면 사지 않아요'); assert.match((await call('pet.me.house.put', { spot: 'bl', id: 'sofa', buy: true })).message, /구매 완료[\s\S]*놓았어요[\s\S]*집 레벨 2 달성/); assert.equal(points(g, a), p - 1000); await call('pet.me.house.put', { spot: 'br', id: 'sofa', buy: true }); assert.equal(points(g, a), p - 1000, '두 번 사지 않아요'); assert.deepEqual(H.placedOf(g, a), { br: 'sofa' }); await call('pet.me.house.put', { spot: 'br', id: null }); assert.deepEqual(H.placedOf(g, a), {});
    let v = await call('pet.me.house.visit.info', { userId: b }); pic(v.image); assert.equal(v.pet.name, '펫02'); assert.equal((await call('pet.me.house.visit.info')).id, b); await assert.rejects(call('pet.me.house.visit.info', { userId: a }), /내 집/); await assert.rejects(call('pet.me.house.visit.info', { userId: 'x' }), /멤버를/); assert.match((await call('pet.me.house.heart', { userId: b })).message, /\+10포인트/); await call('pet.me.house.note', { userId: b, text: '안녕 <b>' });
    assert.match((await call('pet.me.house.gift', { userId: b, id: 'cake' })).message, /하늘님께 딸기 케이크를 선물했어요/); v = await call('pet.me.house.visit.info', { userId: b }); assert.equal(v.hearted && v.wrote, true); assert.ok(v.have.includes('cake')); assert.equal(v.book[0].text, '안녕 <b>'); assert.equal((await call('pet.me.info', {}, b)).house.news, 3); assert.equal((await call('pet.me.house.info', {}, b)).news.gifts[0].name, '딸기 케이크'); assert.equal((await call('pet.me.info', {}, b)).house.news, 0); assert.equal((await call('pet.me.info')).house.board[0].id, b);
    await assert.rejects(call('pet.me.house.erase', { userId: b, id: 1 }, '10003'), /내가 쓴 글이나/); await call('pet.house.erase', { userId: b, id: 1 }, '10003'); assert.equal(H.houseOf(g, b).book.length, 0);
    await call('pet.me.house.set', { closed: true }, b); await assert.rejects(call('pet.me.house.visit.info', { userId: b }), /문을 닫아/); await assert.rejects(call('pet.me.house.look.info', { userId: b, id: 'cake' }), /문을 닫아/); await call('pet.me.house.set', { closed: false }, b); await call('pet.me.house.set', { noBook: true }, b); v = await call('pet.me.house.visit.info', { userId: b }); assert.equal(v.noBook, true); assert.deepEqual(v.book, []);
    await assert.rejects(call('pet.me.house.share'), /올릴 채널이 없어요/); D.setPetSettings(g, { raidAuto: false }); await R.setPetChannel(guild, ch); assert.match((await call('pet.me.house.share')).message, /#펫 채널에/);
    assert.equal(P.myPet(g, a).careExp, P.firstCareExp(g, a));
});
