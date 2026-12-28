const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
fs.mkdirSync('tmp', { recursive: true });
const dir = fs.mkdtempSync(path.resolve('tmp/studio-effect-'));
for (const k of ['PLAY', 'FUN', 'LEVELS', 'PROFANITY', 'MAINTENANCE', 'PETS']) process.env[k + '_FILE'] = path.join(dir, k.toLowerCase() + '.json');
process.env.DISCORD_TOKEN ||= 'test'; process.env.DISCORD_CLIENT_ID ||= '1'; process.env.OWNER_ID = '90001';
const F = require('../dist/services/fun'), PD = require('../dist/services/playData'), P = require('../dist/services/playPets'), D = require('../dist/services/petData'), B = require('../dist/services/petBattle'), C = require('../dist/services/petCatalog');
const E = require('../dist/services/petEffects'), X = require('../dist/services/petEasy'), V = require('../dist/services/petDev'), H = require('../dist/services/petHouse'), A = require('../dist/services/petAdventure'), I = require('../dist/services/petHouseItems');
const { HOUSE_ITEMS, SPOTS, WEAR_SPOTS } = I, MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const pet = (g, u, lv = 10, species = 'dog', now = Date.now()) => { P.adoptPet(g, u, species, '펫', now - 2 * DAY); let exp = 0; for (let l = 1; l < lv; l++) exp += P.petNeed(l); Object.assign(PD.peekUser(g, u).pet, { exp, full: 50, happy: 50, at: now }); D.player(g, u).rewarded = 100; /* 레벨 보상 포인트가 섞이지 않게 */ };
const house = (g, u, place) => { D.player(g, u).house = { items: Object.fromEntries(Object.values(place).map(id => [id, 1])), place: { ...place }, hearts: 0, book: [], gifts: [] }; };
const points = (g, u) => F.funUser(g, u).points;
const rng = seed => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

test('효과: 물건마다 하나씩 있고, 옷은 싸울 때 가구는 키울 때, 비쌀수록 커요', () => {
    assert.deepEqual(Object.keys(E.ITEM_EFFECT).sort(), Object.keys(HOUSE_ITEMS).sort(), '새 물건에는 효과도 적어 주세요(petEffects.ts ITEM_EFFECT)');
    const wear = new Set(WEAR_SPOTS.map(s => SPOTS[s].kind));
    for (const [id, x] of Object.entries(HOUSE_ITEMS)) { const e = E.itemEffect(id); assert.ok(e.value > 0, id); assert.equal(!!E.EFFECTS[e.kind].battle, wear.has(x.kind), id); assert.match(E.itemEffectText(id), /\d%p?$/, id); }
    for (const k of E.EFFECT_KINDS) { const l = Object.keys(HOUSE_ITEMS).filter(id => E.ITEM_EFFECT[id] === k && HOUSE_ITEMS[id].price).sort((a, b) => HOUSE_ITEMS[a].price - HOUSE_ITEMS[b].price); for (let i = 1; i < l.length; i++) assert.ok(E.itemEffect(l[i]).value >= E.itemEffect(l[i - 1]).value, l[i]); }
    for (const bad of ['__proto__', 'constructor', '', undefined]) assert.equal(E.itemEffect(bad), null);
});

test('효과 더하기: 가지고 놓은 것만 세고, 한도를 넘지 않아요', () => {
    const none = E.effectsOf(undefined); assert.ok(E.EFFECT_KINDS.every(k => none[k] === 0));
    const at = kind => Object.keys(SPOTS).find(s => SPOTS[s].kind === kind), id = 'cactus', spot = at(HOUSE_ITEMS[id].kind), h = { items: {}, place: { [spot]: id } };
    assert.equal(E.effectsOf(h).mat, 0, '안 산 물건은 세지 않아요'); h.items[id] = 1; assert.equal(E.effectsOf(h).mat, E.itemEffect(id).value);
    assert.equal(E.effectsOf({ items: { [id]: 1 }, place: { wall: id, __proto__: null } }).mat, 0, '자리에 안 맞으면 세지 않아요'); assert.equal(E.effectsOf({ items: { [id]: 1 }, place: {} }).mat, 0, '넣어 두면 효과가 없어요');
    // 자리마다 어떤 물건을 놓아도 한도 안이에요.
    for (const k of E.EFFECT_KINDS) { const place = {}, items = {}; for (const s of Object.keys(SPOTS)) { const best = Object.keys(HOUSE_ITEMS).filter(x => HOUSE_ITEMS[x].kind === SPOTS[s].kind && E.ITEM_EFFECT[x] === k).sort((a, b) => E.itemEffect(b).value - E.itemEffect(a).value)[0]; if (best) { place[s] = best; items[best] = 1; } } const v = E.effectsOf({ items, place })[k]; assert.ok(v > 0 && v <= E.EFFECTS[k].cap, `${k} ${v}`); }
});

const DRESSED = () => { const place = {}; for (const s of WEAR_SPOTS) { place[s] = Object.keys(HOUSE_ITEMS).filter(id => HOUSE_ITEMS[id].kind === SPOTS[s].kind && HOUSE_ITEMS[id].price).sort((a, b) => HOUSE_ITEMS[b].price - HOUSE_ITEMS[a].price)[0]; } return place; };
test('싸울 때: 옷을 입으면 세지지만, 멤버끼리는 한쪽으로 기울지 않아요', () => {
    const g = 'balance', now = Date.now(); for (const u of ['1', '2']) pet(g, u, 20, 'dog', now); const bare = B.myFighter(g, '1', now);
    // 가장 비싼 옷과, 가진 옷을 모두 놓고 자동으로 고른 옷 가운데 센 쪽으로 견줘요.
    let top = 0, best; house(g, '1', DRESSED()); top = B.powerOf(B.myFighter(g, '1', now)); best = { ...D.player(g, '1').house.place };
    const all = D.player(g, '1').house; for (const [id, x] of Object.entries(HOUSE_ITEMS)) if (x.price) all.items[id] = 1; X.autoDress(g, '1', now); const auto = B.powerOf(B.myFighter(g, '1', now)); assert.ok(auto >= top, '자동 꾸미기가 비싼 순서보다 약하지 않아요'); best = all.place;
    assert.ok(auto > B.powerOf(bare)); assert.ok(best); const p = P.petOf(g, '1', now), half = B.fighterOf(g, '1', p, now, p.level, B.PVP_WEAR), T = Object.keys(C.TACTICS), r = rng(7); let win = 0; const N = 6000;
    for (let i = 0; i < N; i++) { const side = i % 2, a = T[Math.floor(r() * 3)], b = T[Math.floor(r() * 3)]; win += Number(side ? !B.fight(bare, half, a, b, r).win : B.fight(half, bare, a, b, r).win); }
    assert.ok(win / N > 0.5 && win / N <= 0.68, `가장 센 옷을 입은 펫이 옷 없는 펫을 이기는 비율 ${(win / N * 100).toFixed(1)}%`);
});

test('키울 때: 밥값 할인, 밥 경험치, 놀아주기, 기력 회복, 추가 포인트', () => {
    const g = 'care', now = Date.now(); for (const u of ['1', '2']) { pet(g, u, 10, 'dog', now); F.addPoints(g, u, 1000, 't'); PD.peekUser(g, u).pet.firstCare = undefined; }
    const put = kinds => { const place = {}, items = {}; for (const s of Object.keys(SPOTS)) { if (SPOTS[s].wear) continue; const id = Object.keys(HOUSE_ITEMS).filter(x => HOUSE_ITEMS[x].kind === SPOTS[s].kind && kinds.includes(E.ITEM_EFFECT[x])).sort((a, b) => E.itemEffect(b).value - E.itemEffect(a).value)[0]; if (id) { place[s] = id; items[id] = 1; } } Object.assign(D.player(g, '1').house ??= { hearts: 0, book: [], gifts: [] }, { items, place }); return E.effectsOf({ items, place }); };
    let e = put(['save']); assert.ok(e.save > 0); assert.equal(P.foodPrice(g, '1', 'basic'), Math.max(1, Math.round(P.foodPrice(g, '2', 'basic') * (1 - e.save / 100)))); assert.equal(P.foodPrice(g, '2', 'basic'), PD.playSettings(g).foodBasic); let had = points(g, '1'); const price = P.foodPrice(g, '1', 'basic'); P.feedPet(g, '1', '1', 'basic', now); assert.equal(points(g, '1'), had - price); P.feedPet(g, '2', '2', 'basic', now);
    e = put(['food']); const a = P.feedPet(g, '1', '1', 'basic', now), b = P.feedPet(g, '2', '2', 'basic', now); assert.ok(a.exp - a.bonus > b.exp - b.bonus, '밥 경험치');
    e = put(['play']); const pa = P.playWithPet(g, '1', now), pb = P.playWithPet(g, '2', now); assert.ok(pa.exp > pb.exp && pa.points > pb.points, '놀아주기'); assert.equal(pb.points, P.PLAY_POINTS);
    e = put(['point']); assert.equal(D.petPoints(g, '1', 100), Math.round(100 + e.point)); assert.equal(D.petPoints(g, '2', 100), 100); assert.equal(D.petPoints(g, '1', 0), 0);
    e = put(['rest']); assert.ok(D.energyRegen(g, '1') < C.ENERGY_REGEN); assert.equal(D.energyRegen(g, '2'), C.ENERGY_REGEN);
    // 기력이 차는 중에 가구를 바꿔도 이미 찬 기력은 그대로예요.
    for (const u of ['1', '2']) Object.assign(D.player(g, u), { energy: 0, energyAt: now }); const later = now + 3 * C.ENERGY_REGEN, had2 = D.energyOf(g, '1', later).value; assert.ok(had2 >= 3); D.settleEnergy(g, '1', later); put([]); assert.equal(D.energyOf(g, '1', later).value, had2);
});

test('놀아 주기: 3분마다 할 수 있고, 포인트는 하루 10번까지예요', () => {
    const g = 'play', u = '1', t0 = Date.parse('2026-12-23T03:00:00Z'); assert.equal(P.PLAY_COOLDOWN, 3 * MIN); pet(g, u, 10, 'dog', t0); const had = points(g, u); let got = 0;
    for (let i = 0; i < 12; i++) { PD.peekUser(g, u).pet.full = 100; PD.peekUser(g, u).pet.at = t0 + i * 3 * MIN; const r = P.playWithPet(g, u, t0 + i * 3 * MIN); assert.ok(r.exp > 0, '경험치는 늘 받아요'); got += r.points || 0; assert.equal(!!r.points, i < P.PLAY_PAID, `${i + 1}번째`); if (!i) assert.throws(() => P.playWithPet(g, u, t0 + 3 * MIN - 1), /뒤에/); }
    assert.equal(got, P.PLAY_PAID * P.PLAY_POINTS); assert.equal(points(g, u), had + got); PD.peekUser(g, u).pet.full = 100; PD.peekUser(g, u).pet.at = t0 + DAY; assert.ok(P.playWithPet(g, u, t0 + DAY).points, '다음 날 다시 받아요');
});

test('한 번에 돌보기: 필요한 것만 하고, 미리 알려 준 값만 써요', () => {
    const g = 'all', u = '1'; assert.throws(() => X.careAll(g, u), /아직 펫이 없어요/); assert.equal(X.nextStep(g, u).id, 'adopt'); pet(g, u); PD.peekUser(g, u).pet.full = 5; F.setPoints(g, u, 0, 't'); assert.equal(X.nextStep(g, u).id, 'points'); assert.throws(() => X.careAll(g, u), /포인트가 모자라요/);
    F.setPoints(g, u, 500, 't'); X.careAll(g, u); /* 처음 받는 뱃지 포인트를 먼저 받아 둬요. */ Object.assign(PD.peekUser(g, u).pet, { full: 5, at: Date.now(), lastPlay: undefined }); F.setPoints(g, u, 500, 't'); const plan = X.carePlan(g, u); assert.ok(plan.meals > 0 && plan.play); const r = X.careAll(g, u); assert.equal(r.meals, plan.meals); assert.equal(r.cost, plan.cost); assert.equal(points(g, u), 500 - plan.cost + r.points); assert.ok(r.pet.full >= X.CARE_FULL - 5); assert.throws(() => X.careAll(g, u), /돌볼 것이 없어요/);
});

test('쉬운 전투: 이길 만한 곳을 골라 기력만큼 싸우고, 지면 멈춰요', () => {
    const g = 'easy', u = '1', now = Date.now(); assert.throws(() => X.easyBattle(g, u), /아직 펫이 없어요/); pet(g, u, 1); assert.equal(X.pickStage(g, u), null); assert.throws(() => X.easyBattle(g, u), /아직 알이에요/);
    pet(g, '2', 12); const k = X.pickStage(g, '2', now); assert.ok(k.chance >= X.GOOD_CHANCE); assert.deepEqual(X.pickStage(g, '2', now), k, '다시 열어도 같은 상대예요'); D.player(g, '2').energy = 5; D.player(g, '2').energyAt = now;
    const r = X.easyBattle(g, '2', 99, now, rng(3)); assert.ok(r.fights.length <= X.EASY_MAX); assert.ok(D.energyOf(g, '2', now).value >= 0); assert.equal(r.wins, r.fights.filter(f => f.win).length); assert.ok(r.stop !== 'done'); D.player(g, '2').energy = 0; D.player(g, '2').energyAt = now; assert.throws(() => X.easyBattle(g, '2', 1, now), /기력/);
    // 보스는 답이 되는 전술을 알려 주지 않아요.
    pet(g, '3', 60); A.advOf(g, '3'); D.player(g, '3').adv = { stars: { forest: Array(9).fill(3) }, gifts: {}, mats: {}, trips: [], wins: 0, crafted: 0 }; const boss = X.pickStage(g, '3', now); assert.equal(boss.boss, true); assert.equal(boss.tactic, null);
    for (const t of Object.keys(C.TACTICS)) assert.equal(C.TACTICS[X.counterOf(t)].beats, t);
});

test('자동 장비와 자동 꾸미기: 더 약해지지 않고, 놓아 둔 가구는 그대로 둬요', () => {
    const g = 'auto', u = '1'; pet(g, u, 60); const p = D.player(g, u); for (const id of Object.keys(C.GEAR)) p.gear[id] = 0; const r = X.autoEquip(g, u); assert.ok(r.after > r.before && r.names.length); assert.equal(X.autoEquip(g, u).names.length, 0);
    house(g, u, { sl: 'plant' }); Object.assign(p.house.items, { cactus: 1, h_cap: 1, n_scarf: 1 }); const d = X.autoDress(g, u); assert.equal(d.clothes.length, 2); assert.equal(H.placedOf(g, u).sl, 'plant'); assert.equal(H.placedOf(g, u).sr, 'cactus'); const again = X.autoDress(g, u); assert.deepEqual([again.clothes, again.furniture], [[], []]);
});

test('개발자 조절: 개발자만, 본인 것만, 범위 안에서만 바뀌어요', () => {
    const g = 'dev', u = '90001'; assert.throws(() => V.devSetPet(g, u, { level: 5 }), /아직 펫이 없어요/); pet(g, u, 5); pet(g, '2', 5);
    for (const [k, v] of [['level', 0], ['level', 101], ['points', -1], ['points', 1.5], ['energy', 'abc'], ['stars', 99], ['full', 101]]) assert.throws(() => V.devSetPet(g, u, { points: 777, [k]: v }), /사이의 정수/, k); assert.notEqual(points(g, u), 777, '하나라도 틀리면 모두 그대로예요'); assert.throws(() => V.devSetPet(g, u, { userId: '2' }), /하나 이상/);
    const other = JSON.stringify([PD.peekUser(g, '2').pet, F.funUser(g, '2')]); V.devSetPet(g, u, { points: '1,234', level: 30, stars: 3, full: 90, happy: 80, energy: 50, trophy: 1500, userId: '2' }); assert.deepEqual(V.devView(g, u), { points: 1234, level: 30, stars: 3, full: 90, happy: 80, energy: 50, trophy: 1500 });
    for (const k of Object.keys(V.DEV_GIFTS)) V.devGift(g, u, k); for (const b of ['__proto__', 'toString', '', null, {}]) assert.throws(() => V.devGift(g, u, b), /다시 골라/); assert.equal(JSON.stringify([PD.peekUser(g, '2').pet, F.funUser(g, '2')]), other, '다른 멤버는 그대로예요');
    const { actions, actionLevel } = require('../dist/web/api'); for (const a of ['dev.pet.info', 'dev.pet.set', 'dev.pet.gift']) { assert.equal(typeof actions[a], 'function'); assert.equal(actionLevel[a], actionLevel[Object.keys(actionLevel).find(k => k.startsWith('dev.') && !k.startsWith('dev.pet'))]); } for (const a of ['pet.me.care', 'pet.me.easy.fight', 'pet.me.easy.duel', 'pet.me.easy.equip', 'pet.me.easy.dress']) assert.equal(typeof actions[a], 'function', a);
    // 디스코드 버튼도 개발자가 아니면 막혀요.
    const Y = require('../dist/services/petEasyViews'); assert.equal(Y.isDev('2', g), false); const guild = { id: g }; assert.throws(() => Y.actEasy(guild, '2', 'dvgift', '', 'fill'), /개발자 계정만/); assert.throws(() => Y.actEasy(guild, '2', 'dev', '', ''), /개발자/); assert.throws(() => Y.devSubmit(guild, '2', () => '5'), /개발자 계정만/);
    // 개발자여도 테스트 서버가 아니면 버튼이 안 보이고, 예전 버튼을 눌러도 막혀요.
    const old = [process.env.DASHBOARD_DEVELOPER_IDS, process.env.DASHBOARD_DEV_GUILD_IDS]; process.env.DASHBOARD_DEVELOPER_IDS = u; process.env.DASHBOARD_DEV_GUILD_IDS = '111111111111111111';
    try {
        assert.equal(Y.isDev(u, g), false); assert.equal(Y.isDev(u, '111111111111111111'), true); const was = JSON.stringify(V.devView(g, u));
        for (const f of [() => Y.actEasy(guild, u, 'dev', '', ''), () => Y.actEasy(guild, u, 'dvgift', '', 'fill'), () => Y.devModal(g, u), () => Y.devSubmit(guild, u, () => '5')]) assert.throws(f, /테스트 서버/);
        assert.equal(JSON.stringify(V.devView(g, u)), was);
    } finally { ['DASHBOARD_DEVELOPER_IDS', 'DASHBOARD_DEV_GUILD_IDS'].forEach((k, n) => { if (old[n] === undefined) delete process.env[k]; else process.env[k] = old[n]; }); }
});
