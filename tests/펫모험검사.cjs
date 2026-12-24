const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
fs.mkdirSync('tmp', { recursive: true });
const dir = fs.mkdtempSync(path.resolve('tmp/studio-adv-'));
for (const k of ['PLAY', 'FUN', 'LEVELS', 'PROFANITY', 'MAINTENANCE', 'PETS']) process.env[k + '_FILE'] = path.join(dir, k.toLowerCase() + '.json');
process.env.DISCORD_TOKEN ||= 'test'; process.env.DISCORD_CLIENT_ID ||= '1';
const F = require('../dist/services/fun'), PD = require('../dist/services/playData'), P = require('../dist/services/playPets'), K = require('../dist/services/petCatalog'), D = require('../dist/services/petData'), B = require('../dist/services/petBattle');
const W = require('../dist/services/petWorld'), A = require('../dist/services/petAdventure'), R = require('../dist/services/petRun'), V = require('../dist/services/petViews');
const HOUR = 3_600_000, DAY = 24 * HOUR, T0 = Date.parse('2026-12-22T03:00:00Z');
const rngOf = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const expFor = lv => { let e = 0; for (let l = 1; l < lv; l++) e += P.petNeed(l); return e; };
/** 이틀 전에 데려온 펫(첫날 2배가 끝난 펫) */
const pet = (g, u, lv = 10, species = 'dog') => { P.adoptPet(g, u, species, '펫' + u.slice(-2), T0 - 2 * DAY); Object.assign(PD.peekUser(g, u).pet, { exp: expFor(lv), full: 100, happy: 100, at: T0 }); };
const friend = (g, u, species, lv = 10) => { P.receivePet(g, u, species, T0 - 2 * DAY); PD.peekUser(g, u).pets.find(p => p.species === species).exp = expFor(lv); };
const world = (g, u, regions = [], o = {}) => (D.player(g, u).adv = { stars: Object.fromEntries(regions.map(r => [r, Array(W.STAGES).fill(1)])), gifts: {}, mats: {}, trips: [], wins: 0, crafted: 0, ...o });
const BEST = { guard: 'sneak', sneak: 'rush', rush: 'guard' };

test('모험 목록: 지역·재료·장비·만들기·선물이 서로 맞아요', () => {
    assert.equal(W.REGION_IDS.length, 6); assert.equal(W.REGION_POWER.length, 6);
    assert.deepEqual(W.REGION_IDS.flatMap(r => W.REGIONS[r].home).sort(), Object.keys(P.SPECIES).sort(), '펫 30종 모두 고향이 하나씩 있어요');
    W.REGION_IDS.forEach((id, i) => {
        const r = W.REGIONS[id], lv = Array.from({ length: W.STAGES }, (_, n) => A.stageLevel(id, n + 1)); assert.equal(r.from, i ? W.REGIONS[W.REGION_IDS[i - 1]].to : 3); assert.equal(lv[0], r.from); assert.equal(lv[9], r.to); lv.forEach((x, n) => assert.ok(!n || x >= lv[n - 1]));
        assert.deepEqual(r.mobs.map(m => m.main).sort(), ['guard', 'rush', 'sneak'], id); for (const m of [...r.mobs, r.boss]) assert.ok(K.TRAITS[m.like], m.name);
        for (const t of Object.values(K.TACTICS)) assert.ok(!r.boss.desc.includes(t.name), `${r.boss.name} 힌트에 전술 이름이 그대로 있어요`);
        assert.deepEqual(Object.keys(W.MATS).filter(m => W.MATS[m].region === id), [id + '1', id + '2']); assert.ok(K.gearSetText(id));
        for (const k of ['w', 'a', 'c']) { const x = K.GEAR[`${id}_${k}`]; assert.equal(x.set, id); assert.equal(x.price, null); assert.ok(x.level <= r.to, x.name); assert.equal(W.RECIPES[`${id}_${k}`].id, `${id}_${k}`); }
    });
    for (const [id, r] of Object.entries(W.RECIPES)) { assert.ok(r.kind === 'gear' ? K.GEAR[r.id] : K.ITEMS[r.id], id); for (const m of Object.keys(r.cost)) assert.ok(W.MATS[m], m); }
    for (const x of [...W.STAR_GIFTS, ...W.EVENTS.filter(e => e.item)]) assert.ok(K.ITEMS[x.item], x.item);
    for (const l of Object.values(K.BOXES)) for (const [id] of l) assert.ok(!K.GEAR[id]?.set, '지역 장비는 상자에서 나오지 않아요'); assert.throws(() => D.buyPetItem('x', '10001', 'sea_w'), /살 수 없는/);
});

test('모험: 잠긴 지역·건너뛰기·이상한 값은 막고 기력도 쓰지 않아요', () => {
    const g = 'av', u = '10001', go = (r, s, t = 'sneak') => A.adventure(g, u, r, s, t, T0, rngOf(3));
    assert.throws(() => go('forest', 1), /펫이 없어요/); pet(g, u, 2); assert.throws(() => go('forest', 1), /알/); PD.peekUser(g, u).pet.exp = expFor(10);
    for (const bad of ['__proto__', 'constructor', '', null, undefined, 3]) assert.throws(() => go(bad, 1), /지역을 다시/);
    for (const bad of [0, 11, 1.5, NaN, -1, '1']) assert.throws(() => go('forest', bad), /단계를 다시/);
    assert.throws(() => go('forest', 1, '__proto__'), /전술/); assert.throws(() => go('forest', 2), /앞 단계/); assert.throws(() => go('sea', 1), /잠겨/);
    assert.equal(D.energyOf(g, u, T0).value, 12); assert.equal(D.peekPlayer(g, u).adv, undefined);
    D.spendEnergy(g, u, 11, T0); assert.throws(() => go('forest', 1), /기력이 모자라요/); assert.equal(D.peekPlayer(g, u).adv, undefined);
});

test('모험 보상: 첫 성공은 한 번만, 별은 오르기만, 오늘의 지역은 재료 2배', () => {
    const g = 'ar', u = '10001', rng = rngOf(5), go = (r, s, t = 'sneak', now = T0) => { D.player(g, u).energy = 12; return A.adventure(g, u, r, s, t, now, rng); }; pet(g, u, 40);
    const p0 = F.funUser(g, u).points, a = go('forest', 1); assert.equal(a.win, true); assert.equal(a.stars, 3); assert.equal(a.first, true); assert.equal(a.points, 20); assert.equal(F.funUser(g, u).points - p0, 20); assert.equal(D.energyOf(g, u, T0).value, 10); assert.equal(a.care.exp, 80);
    assert.equal(a.today, true, '숲만 열려 있으면 늘 오늘의 지역이에요'); assert.ok(a.mats.forest1 >= 6 && a.mats.forest1 <= 8, String(a.mats.forest1)); assert.equal(D.peekPlayer(g, u).adv.mats.forest1, a.mats.forest1);
    const b = go('forest', 1); assert.equal(b.first, false); assert.equal(b.better, false); assert.equal(b.points, 0); assert.ok(b.mats.forest1 >= 4 && b.mats.forest1 <= 6); assert.equal(A.topStage(A.advOf(g, u), 'forest'), 2);
    // 지면 재료와 별이 없고 경험치만 조금 받아요. 다음 단계도 열리지 않아요.
    const w = '10002'; pet(g, w, 3); world(g, w, ['forest', 'sea', 'desert', 'snow', 'volcano']); const c = A.adventure(g, w, 'sky', 1, 'rush', T0, rng); assert.equal(c.win, false); assert.equal(c.stars, 0); assert.deepEqual(c.mats, {}); assert.equal(c.care.exp, 40); assert.equal(A.topStage(A.advOf(g, w), 'sky'), 1); assert.equal(A.advOf(g, w).wins, 0);
    // 더 낮은 별로 이겨도 기록은 내려가지 않아요.
    const x = '10003'; pet(g, x, 4); world(g, x, [], { stars: { forest: [3] } }); let low = null; for (let i = 0; i < 300 && !low; i++) { PD.peekUser(g, x).pet.exp = expFor(4); D.player(g, x).energy = 12; const r = A.adventure(g, x, 'forest', 1, 'guard', T0, rng); if (r.win && r.stars < 3) low = r; } assert.ok(low); assert.equal(low.better, false); assert.equal(A.advOf(g, x).stars.forest[0], 3);
    // 열린 지역이 여럿이면 날마다 차례로 바뀌고, 오늘의 지역이 아니면 1배예요.
    const y = '10004'; pet(g, y, 40); const ad = world(g, y, ['forest', 'sea']), days = [0, 1, 2, 3].map(n => A.todayRegion(ad, T0 + n * DAY)); assert.deepEqual([...new Set(days)].sort(), ['desert', 'forest', 'sea']); assert.equal(days[0], days[3]); const day = days.findIndex(d => d !== 'forest'), z = A.adventure(g, y, 'forest', 1, 'sneak', T0 + day * DAY, rng); assert.equal(z.today, false); assert.ok(z.mats.forest1 >= 2 && z.mats.forest1 <= 3);
});

test('지역 정복: 보스, 다음 지역 열기, 별 선물과 소식은 한 번만', () => {
    const g = 'boss', u = '10001', rng = rngOf(6), notices = []; D.onPetNotice((id, n) => notices.push([id, n])); pet(g, u, 50); friend(g, u, 'cat', 12); friend(g, u, 'panda', 2); P.toggleTeam(g, u, 'cat'); P.toggleTeam(g, u, 'panda');
    const go = s => { D.player(g, u).energy = 12; return A.adventure(g, u, 'forest', s, 'sneak', T0, rng); }, got = []; let last; for (let s = 1; s <= 10; s++) { if (s === 10) PD.peekUser(g, u).pets.find(p => p.species === 'panda').exp = 0; /* 팀 경험치로 태어난 펫을 다시 알로 */ last = go(s); assert.equal(last.win, true, `${s}단계`); assert.equal(last.stars, 3); got.push(...last.items); }
    assert.equal(last.boss, true); assert.equal(last.opened, 'sea'); assert.equal(last.points, 220); assert.equal(last.mats.forest2, 2); assert.equal(D.energyOf(g, u, T0).value, 9, '보스는 기력 3'); assert.deepEqual(last.me.map(f => f.emoji), ['🐕', '🐈'], '알은 빠져요'); assert.ok(last.rounds.length >= 1 && last.rounds.length <= 2);
    assert.deepEqual(got.sort(), ['box1', 'box1', 'egg1', 'egg2']); assert.equal(D.peekPlayer(g, u).items.box1, 2); assert.equal(A.starsIn(A.advOf(g, u), 'forest'), 30); assert.equal(notices.length, 1); assert.match(notices[0][1].title, /속삭이는 숲 정복/); assert.equal(A.hereOf(A.advOf(g, u)), 'sea'); assert.equal(A.clearedCount(A.advOf(g, u)), 1);
    const again = go(10); assert.equal(again.win, true); assert.equal(again.opened, null); assert.deepEqual(again.items, []); assert.equal(again.points, 0); assert.equal(notices.length, 1);
    pet(g, '10002', 20); A.adventure(g, '10002', 'forest', 1, 'sneak', T0, rng); pet(g, '10003', 20); assert.deepEqual(A.advBoard(g).map(x => [x.id, x.stars, x.stage]), [[u, 30, 10], ['10002', 3, 1]]);
});

test('모험 난이도: 앞 지역 장비로 할 만하고, 맨몸으로는 막히고, 보스는 함께 가야 쉬워요', () => {
    const g = 'bal', rng = rngOf(12), N = 160, now = T0; let n = 0;
    const team = (lv, set, plus, size = 1) => { const u = String(20000 + n++); pet(g, u, lv); if (set) Object.assign(D.player(g, u), set === 'shop' ? { gear: { w1: plus, a1: plus, c1: plus }, equip: { weapon: 'w1', armor: 'a1', charm: 'c1' } } : { gear: { [set + '_w']: plus, [set + '_a']: plus, [set + '_c']: plus }, equip: { weapon: set + '_w', armor: set + '_a', charm: set + '_c' } }); for (const s of ['cat', 'panda'].slice(0, size - 1)) { friend(g, u, s, Math.max(3, lv - 3)); P.toggleTeam(g, u, s); } return P.teamOf(g, u, now).map(p => B.fighterOf(g, u, p, now)); };
    const rate = (me, r, s) => { const { foe, main, boss } = A.stageFoe(r, s); let w = 0; for (let i = 0; i < N; i++) { const t = A.foeTactic(main, boss ? W.BOSS_HABIT : W.MOB_HABIT, rng); if (boss ? A.bossFight(me, foe, BEST[main], t, rng).win : B.fight(me[0], foe, BEST[main], t, rng).win) w++; } return w / N; };
    W.REGION_IDS.forEach((r, i) => {
        const prev = i ? W.REGION_IDS[i - 1] : 'shop', L = s => A.stageLevel(r, s), mob = [2, 6, 9].map(s => rate(team(L(s), prev, 3), r, s)), bare = [2, 6, 9].map(s => rate(team(L(s)), r, s)), boss = [1, 2, 3].map(k => rate(team(L(10), prev, 3, k), r, 10)), own = rate(team(L(10), r, 3), r, 10);
        console.log(r.padEnd(8), '앞 장비 +3', mob.map(x => x.toFixed(2)).join(' '), '| 맨몸', bare.map(x => x.toFixed(2)).join(' '), '| 보스 1·2·3마리', boss.map(x => x.toFixed(2)).join(' '), '| 이 지역 장비로 혼자', own.toFixed(2));
        for (const x of mob) assert.ok(x > 0.8, `${r} ${x}`); if (i >= 2) for (const x of bare) assert.ok(x < 0.3, `${r} 맨몸 ${x}`); assert.ok(boss[0] < 0.6 || !i, `${r} 보스 혼자 ${boss[0]}`); assert.ok(boss[2] > 0.9, `${r} 보스 셋 ${boss[2]}`); assert.ok(own > boss[0] - 0.05, `${r} 이 지역 장비`);
    });
});

test('탐험: 자리 수, 갈 수 있는 펫, 돌아오기, 한 번만 받기', () => {
    const g = 'trip', u = '10001', rng = rngOf(8); pet(g, u, 20); for (const [s, lv] of [['rabbit', 10], ['cat', 10], ['owl', 10], ['panda', 2], ['trex', 10]]) friend(g, u, s, lv); P.toggleTeam(g, u, 'cat');
    const send = (s, r = 'forest', h = 4, now = T0) => A.sendTrip(g, u, s, r, h, now); assert.deepEqual(A.canTrip(g, u, T0).map(p => p.species), ['rabbit', 'owl', 'trex']);
    assert.throws(() => send('dog'), /대표 펫은/); assert.throws(() => send('cat'), /팀에서 빼/); assert.throws(() => send('panda'), /알은/); assert.throws(() => send('lion'), /골라 주세요/); assert.throws(() => send('rabbit', 'sea'), /잠긴/); for (const h of [0, 2, NaN, '__proto__', 'constructor']) assert.throws(() => send('rabbit', 'forest', h), /시간을/); assert.throws(() => send('rabbit', 'toString'), /지역을/); assert.equal(D.peekPlayer(g, u).adv, undefined);
    const energy = D.energyOf(g, u, T0).value, t = send('rabbit'); assert.equal(t.until, T0 + 4 * HOUR); assert.equal(D.energyOf(g, u, T0).value, energy, '탐험은 기력을 안 써요'); assert.throws(() => send('rabbit'), /이미 탐험/); assert.throws(() => send('owl'), /1마리까지/);
    assert.throws(() => P.switchPet(g, u, 'rabbit', T0), /탐험 중/); assert.throws(() => P.toggleTeam(g, u, 'rabbit'), /탐험 중/);
    assert.deepEqual(A.claimTrips(g, u, T0 + 4 * HOUR - 1, rng), []); const exp = PD.peekUser(g, u).pets.find(p => p.species === 'rabbit').exp, [r] = A.claimTrips(g, u, T0 + 4 * HOUR, rng); assert.equal(r.species, 'rabbit'); assert.equal(r.exp, 120); assert.equal(PD.peekUser(g, u).pets.find(p => p.species === 'rabbit').exp - exp, 120); assert.ok(r.mats.forest1 >= 9, '고향이라 6개에서 50% 더'); assert.deepEqual(A.claimTrips(g, u, T0 + 5 * HOUR, rng), []); P.switchPet(g, u, 'rabbit', T0 + 5 * HOUR); P.switchPet(g, u, 'dog', T0 + 5 * HOUR);
    world(g, u, ['forest']); assert.equal(A.tripSlots(A.advOf(g, u)), 2); world(g, u, ['forest', 'sea', 'desert']); assert.equal(A.tripSlots(A.advOf(g, u)), 3); for (const s of ['rabbit', 'owl', 'trex']) send(s, 'desert', 1); assert.equal(A.claimTrips(g, u, T0 + HOUR, rng).length, 3); assert.equal(A.advOf(g, u).trips.length, 0);
    send('owl'); const m = JSON.stringify(A.advOf(g, u).mats); assert.throws(() => A.cancelTrip(g, u, 'trex', T0), /탐험 중인/); assert.throws(() => A.cancelTrip(g, u, 'owl', T0 + 4 * HOUR), /이미 돌아왔/); A.cancelTrip(g, u, 'owl', T0 + HOUR); assert.equal(JSON.stringify(A.advOf(g, u).mats), m); assert.equal(A.advOf(g, u).trips.length, 0);
    // 다른 펫이 모두 탐험 중일 때 대표를 보내도 탐험한 몫을 받을 수 있어요.
    const v = '10002'; pet(g, v, 10); friend(g, v, 'fox', 10); A.sendTrip(g, v, 'fox', 'forest', 1, T0); P.releasePet(g, v); assert.equal(P.petOf(g, v).species, 'fox'); assert.equal(A.claimTrips(g, v, T0 + HOUR, rng)[0].exp, 40);
});

test('탐험 보상: 시간·희귀도·고향만큼 늘고, 사건도 생겨요', () => {
    const g = 'tb', u = '10001', rng = rngOf(10); pet(g, u, 20); for (const s of ['cat', 'rabbit', 'peacock']) friend(g, u, s); world(g, u, ['forest', 'sea', 'desert', 'snow', 'volcano', 'sky']);
    assert.equal(A.tripBonus('cat', 'forest'), 0); assert.equal(A.tripBonus('rabbit', 'forest'), W.TRIP_HOME); const legend = Object.keys(P.SPECIES).find(s => P.SPECIES[s].rarity === 3); assert.ok(A.tripBonus(legend, W.REGION_IDS.find(r => !W.REGIONS[r].home.includes(legend))) >= 0.3);
    const avg = (s, h, n = 400) => { let mat = 0, gem = 0, ev = 0; for (let i = 0; i < n; i++) { A.advOf(g, u).mats = {}; A.sendTrip(g, u, s, 'forest', h, T0); const [r] = A.claimTrips(g, u, T0 + h * HOUR, rng); mat += r.mats.forest1 || 0; gem += r.mats.forest2 || 0; if (r.event) ev++; } return [mat / n, gem / n, ev / n]; };
    const a = avg('cat', 1), b = avg('cat', 4), c = avg('cat', 8), h = avg('rabbit', 8); console.log('탐험 평균(재료, 귀한 재료, 사건)', [a, b, c, h].map(x => x.map(y => y.toFixed(2)).join('/')).join(' · '));
    assert.ok(a[0] < b[0] && b[0] < c[0] && c[0] < h[0]); assert.ok(a[1] < b[1] && b[1] < c[1] && c[1] < h[1]); assert.ok(Math.abs(a[2] - 0.2) < 0.08 && Math.abs(c[2] - 0.8) < 0.08);
});

test('탐험 알림: 켠 사람에게만 DM을 한 번 보내고, DM을 막아도 멈추지 않아요', async () => {
    const g = 'dm', sent = [], client = { guilds: { cache: new Map([[g, { id: g, name: '서버' }]]) }, users: { send: async (id, o) => { sent.push([id, o]); if (id === '10002') throw new Error('Cannot send messages to this user'); } } };
    for (const u of ['10001', '10002', '10003']) { pet(g, u, 10); friend(g, u, 'owl', 10); A.sendTrip(g, u, 'owl', 'forest', 1, T0); if (u !== '10003') A.setTripDm(g, u, true); }
    await R.remindTrips(client, T0 + 59 * 60_000); assert.equal(sent.length, 0); await R.remindTrips(client, T0 + HOUR); assert.deepEqual(sent.map(x => x[0]), ['10001', '10002']); assert.match(sent[0][1].embeds[0].data.description, /부엉이가\*\* 속삭이는 숲에서 돌아왔어요/); await R.remindTrips(client, T0 + 2 * HOUR); assert.equal(sent.length, 2);
    assert.equal(A.claimTrips(g, '10001', T0 + 2 * HOUR).length, 1, '알린 뒤에도 맞이할 수 있어요');
});

test('만들기: 재료와 포인트를 쓰고, 세트 효과를 받고, 이상한 값은 막아요', () => {
    const g = 'craft', u = '10001'; pet(g, u, 9); for (const bad of ['__proto__', 'constructor', '', 'nope']) assert.throws(() => A.craft(g, u, bad), /다시 골라/); assert.throws(() => A.craft(g, u, 'forest_w'), /재료가 모자라요.*속삭이는 잎 14개.*숲의 심장 2개/); assert.equal(D.peekPlayer(g, u).adv, undefined);
    world(g, u, ['forest'], { mats: { forest1: 60, forest2: 6, sea1: 40, sea2: 8 } }); const poor = F.funUser(g, u).points; assert.ok(poor < 300); assert.throws(() => A.craft(g, u, 'forest_w'), /포인트가 모자라요/); assert.equal(A.advOf(g, u).mats.forest1, 60); F.addPoints(g, u, 10000, 't');
    const base = B.myFighter(g, u, T0), p0 = F.funUser(g, u).points, w = A.craft(g, u, 'forest_w'); assert.equal(w.worn, true, '빈 자리면 바로 끼워요'); assert.equal(p0 - F.funUser(g, u).points, 300); assert.equal(A.advOf(g, u).mats.forest1, 46); assert.equal(A.advOf(g, u).mats.forest2, 4); assert.throws(() => A.craft(g, u, 'forest_w'), /이미 가지고/);
    A.craft(g, u, 'forest_a'); const two = B.myFighter(g, u, T0); assert.equal(B.wornSet(D.peekPlayer(g, u).equip, 9), null); A.craft(g, u, 'forest_c'); assert.equal(B.wornSet(D.peekPlayer(g, u).equip, 9), 'forest'); assert.equal(A.advOf(g, u).mats.forest2, undefined, '다 쓴 재료는 목록에서 빠져요');
    const full = B.myFighter(g, u, T0); assert.ok(full.atk > base.atk && full.def > base.def); assert.ok(full.hp > (two.hp + 15) * 1.05, '숲지기 세트 체력 +8%'); assert.equal(B.wornSet(D.peekPlayer(g, u).equip, 4), null, '레벨이 모자라면 세트 효과도 없어요');
    const s = A.craft(g, u, 'sea_w'); assert.equal(s.worn, false); assert.equal(D.peekPlayer(g, u).equip.weapon, 'forest_w'); assert.throws(() => D.toggleGear(g, u, 'sea_w'), /레벨 10/); PD.peekUser(g, u).pet.exp = expFor(10); D.toggleGear(g, u, 'sea_w'); assert.equal(B.wornSet(D.peekPlayer(g, u).equip, 10), null);
    assert.equal(D.enhanceGear(g, u, 'sea_w', () => 0).plus, 1); A.craft(g, u, 'sea_p'); assert.equal(D.peekPlayer(g, u).items.def1, 1); A.advOf(g, u).mats.forest2 = 2; A.craft(g, u, 'mix_egg1'); assert.equal(D.peekPlayer(g, u).items.egg1, 1); assert.equal(A.advOf(g, u).crafted, 6);
});

const guildOf = id => { const g = { id, name: '서버', ownerId: '1', channels: { cache: new Map() }, members: { me: { id: '1' }, cache: new Map(), fetch: async () => null }, client: { users: { cache: new Map() }, guilds: { cache: new Map() } } }; g.client.guilds.cache.set(id, g); return g; };
const check = m => { assert.ok(m.components.length <= 5, '줄 5개까지'); const ids = []; for (const r of m.components) { const j = r.toJSON(); assert.ok(j.components.length >= 1 && j.components.length <= 5); for (const x of j.components) { if (x.options) { assert.ok(x.options.length >= 1 && x.options.length <= 25); assert.equal(new Set(x.options.map(o => o.value)).size, x.options.length); } if (x.custom_id) { ids.push(x.custom_id); assert.ok(x.custom_id.length <= 100); } } } assert.equal(new Set(ids).size, ids.length, ids.join()); let size = 0; for (const e of m.embeds) { const j = e.toJSON(); size += (j.title ?? '').length + (j.description ?? '').length + (j.footer?.text ?? '').length + (j.fields ?? []).reduce((n, f) => n + f.name.length + f.value.length, 0); assert.doesNotMatch(JSON.stringify(j), /undefined|NaN|\[object/); } assert.ok(size <= 6000, `글자 ${size}`); };
const clicker = guild => async (customId, uid, value) => { const out = []; const rec = k => async x => { out.push([k, x]); if (x.embeds) check(x); }; await V.handlePetInteraction({ customId, user: { id: uid }, guildId: guild.id, guild, values: value ? [value] : [], users: new Map(), message: { flags: { has: () => true } }, isButton: () => !value, isStringSelectMenu: () => !!value, isUserSelectMenu: () => false, isModalSubmit: () => false, inCachedGuild: () => true, reply: rec('reply'), update: rec('update'), followUp: rec('followUp'), showModal: rec('modal') }); assert.equal(out.length, 1, customId); return out[0]; };
test('디스코드 화면: 모험·탐험·만들기를 처음부터 끝까지 눌러 봐요', async () => {
    process.env.PUBLIC_DASHBOARD_URL = 'https://example.com'; const guild = guildOf('90001'), g = guild.id, u = '10001', click = clicker(guild), ok = async (...a) => { const [k, x] = await click(...a); assert.equal(k, 'update', `${a[0]}: ${x.content}`); return x; };
    for (const p of ['adv', 'trip', 'craft']) assert.match((await ok('pet:nav', u, p)).embeds[0].data.title, /데려올까요/); pet(g, u, 2); assert.match(JSON.stringify((await ok('pet:go:adv', u)).embeds), /아직 알이에요/); assert.match(JSON.stringify(await ok('pet:go:trip', u)), /보낼 수 있는 펫이 없어요/);
    PD.peekUser(g, u).pet.exp = expFor(40); let x = await ok('pet:adv:sneak:forest-1', u); assert.match(x.embeds[0].data.title, /속삭이는 숲 1단계 성공/); assert.match(x.embeds[1].data.fields[0].name, /2단계/); assert.match((await click('pet:adv:sneak:forest-5', u))[1].content, /앞 단계/); assert.match((await click('pet:adv:sneak:sea-1', u))[1].content, /잠겨/);
    await ok('pet:astg:forest', u, '1'); assert.match(JSON.stringify((await ok('pet:areg', u, 'sky')).components), /"disabled":true/); world(g, u, [], { stars: { forest: Array(9).fill(3) } }); D.player(g, u).energy = 12; for (const s of ['owl', 'rabbit', 'trex', 'lion']) friend(g, u, s, 12); P.toggleTeam(g, u, 'lion');
    x = await ok('pet:adv:sneak:forest-10', u); assert.match(x.embeds[0].data.title, /10단계 성공/); assert.match(x.embeds[0].data.description, /반짝이는 바다/); assert.match(x.embeds[0].data.description, /은빛 상자/); assert.doesNotMatch(x.embeds[0].data.description, /🎁 🎁|\n /); assert.match(x.embeds[1].data.title, /반짝이는 바다/); D.player(g, u).energy = 0; assert.match((await click('pet:adv:rush:sea-1', u))[1].content, /기력이 모자라요/); D.player(g, u).energy = 12; PD.peekUser(g, u).pet.exp = expFor(3); assert.match((await ok('pet:adv:rush:sea-1', u)).embeds[0].data.title, /졌어요/); PD.peekUser(g, u).pet.exp = expFor(40);
    friend(g, u, 'duck', 12); x = await ok('pet:tpet:forest', u, 'duck'); assert.match(JSON.stringify(x.embeds), /반짝이는 바다","value":"재료 .*고향이라/, '고향이 열려 있으면 고향부터 골라요'); assert.match(JSON.stringify((await ok('pet:tpet:forest', u, 'trex')).embeds), /→ 🌲 속삭이는 숲/, '고향이 잠겨 있으면 보던 지역 그대로예요'); x = await ok('pet:tpet:sea', u, 'owl'); assert.match(JSON.stringify(x.embeds), /고향이라/); await ok('pet:treg:owl', u, 'sea'); assert.match((await ok('pet:tgo:owl:forest-1', u)).content, /부엉이가.*숲으로 떠났어요/); assert.match((await click('pet:lead:owl', u))[1].content, /탐험 중/); x = await ok('pet:dexa', u, 'owl'); assert.match(JSON.stringify(x.embeds), /탐험\*\* 중/); await ok('pet:tgo:rabbit:sea-4', u); assert.match((await click('pet:tgo:trex:sea-4', u))[1].content, /2마리까지/);
    x = await ok('pet:tcall', u, 'rabbit'); assert.match(JSON.stringify(x.components), /tcallgo:rabbit/); await ok('pet:tcallgo:rabbit', u); assert.equal(A.advOf(g, u).trips.length, 1); assert.match((await ok('pet:tback', u)).content, /아직 돌아온/); await ok('pet:tdm:y', u); assert.equal(A.advOf(g, u).dm, true); await ok('pet:tdm:n', u); A.advOf(g, u).trips[0].until = Date.now() - 1; assert.match((await ok('pet:tback', u)).content, /부엉이가\*\* 속삭이는 숲에서 돌아왔어요/);
    F.addPoints(g, u, 5000, 't'); D.player(g, u).adv.mats = Object.fromEntries(Object.keys(W.MATS).map(m => [m, 999])); for (const r of [...W.REGION_IDS, 'mix']) await ok('pet:kreg', u, r); for (const id of Object.keys(W.RECIPES)) await ok('pet:krec', u, id); assert.match((await ok('pet:kdo:forest_w', u)).content, /나뭇가지 창을\*\* 만들었어요! 바로 끼웠어요/); await ok('pet:kdo:forest_a', u); await ok('pet:kdo:forest_c', u); assert.match(JSON.stringify((await ok('pet:nav', u, 'bag')).embeds), /숲지기 세트/); assert.match((await click('pet:kdo:none', u))[1].content, /다시 골라/);
    for (const id of Object.keys(K.GEAR)) D.player(g, u).gear[id] = 0; x = await ok('pet:nav', u, 'bag'); const menu = x.components.flatMap(r => r.toJSON().components).find(c => c.custom_id === 'pet:gear'); assert.deepEqual(menu.options.slice(0, 3).map(o => o.value).sort(), ['forest_a', 'forest_c', 'forest_w'], '낀 장비가 먼저 나와요'); world(g, u, W.REGION_IDS); for (const r of W.REGION_IDS) for (const s of ['1', '10']) await ok(`pet:astg:${r}`, u, s); for (const k of ['adv', 'trophy']) await ok(`pet:rank:${k}`, u); check(V.panelMessage(guild)); delete process.env.PUBLIC_DASHBOARD_URL;
});

test('대시보드: 모험 정보와 작업, 보스의 전술은 알려 주지 않아요', async () => {
    const guild = guildOf('90002'), g = guild.id, u = '10001', api = require('../dist/web/apiPet').petActions, call = (a, b = {}) => api[a]({ client: guild.client, guild, member: null, userId: u, b }), html = fs.readFileSync(path.join(__dirname, '..', 'public/admin.html'), 'utf8'); pet(g, u, 40); friend(g, u, 'owl', 12); friend(g, u, 'lion', 12);
    for (const a of Object.keys(api).filter(x => /^pet\.me\.(adv|craft)/.test(x))) assert.ok(html.includes(`'${a}'`), `${a} 단추가 대시보드에 있어요`); let { adv } = await call('pet.me.info'); assert.equal(adv.regions.length, 6); assert.deepEqual(adv.regions.map(r => r.open), [true, false, false, false, false, false]); assert.equal(adv.regions[0].stages.length, 10); assert.equal(adv.recipes.length, Object.keys(W.RECIPES).length); assert.deepEqual(adv.free.map(p => p.species), ['owl', 'lion']); assert.equal(adv.free[0].home, 'forest');
    for (const r of adv.regions) { const b = r.stages[9]; assert.ok(b.boss); assert.deepEqual(Object.keys(b).sort(), ['boss', 'emoji', 'hint', 'level', 'name', 'power']); assert.equal(b.hint, W.REGIONS[r.id].boss.desc); }
    const w = await call('pet.me.adv.fight', { region: 'forest', stage: 1, tactic: 'sneak' }); assert.match(w.message, /1단계 성공! ⭐⭐⭐/); assert.equal(w.fight.win, true); assert.equal(w.first, true); assert.throws(() => call('pet.me.adv.fight', { region: 'forest', stage: 'x', tactic: 'sneak' }), /단계를/); assert.throws(() => call('pet.me.adv.fight', { region: 'sky', stage: 1, tactic: 'sneak' }), /잠겨/);
    D.player(g, u).adv.stars.forest = Array(9).fill(3); D.player(g, u).energy = 12; const b = await call('pet.me.adv.fight', { region: 'forest', stage: 10, tactic: 'sneak' }); assert.equal(b.bossFight.win, true); assert.equal(b.opened, 'sea'); assert.equal(b.fight, undefined); assert.match(b.message, /새 지역 반짝이는 바다 열림/);
    assert.match((await call('pet.me.adv.send', { species: 'owl', region: 'forest', hours: 1 })).message, /부엉이가 속삭이는 숲으로 떠났어요/); await call('pet.me.adv.send', { species: 'lion', region: 'sea', hours: 8 }); assert.match((await call('pet.me.adv.call', { species: 'lion' })).message, /빈손/); ({ adv } = await call('pet.me.info')); assert.equal(adv.trips.length, 1); assert.equal(adv.slots, 2); assert.equal((await call('pet.me.info')).pets.find(p => p.species === 'owl').away, true);
    A.advOf(g, u).trips[0].until = Date.now() - 1; assert.match((await call('pet.me.adv.back')).message, /부엉이가 돌아왔어요/); assert.match((await call('pet.me.adv.back')).message, /아직 돌아온 펫이 없어요/, '두 번 눌러도 빈 알림이 뜨지 않아요'); await call('pet.me.adv.dm', { on: true }); assert.equal(A.advOf(g, u).dm, true); await call('pet.me.adv.dm', { on: 'no' }); assert.equal(A.advOf(g, u).dm, false);
    F.addPoints(g, u, 5000, 't'); Object.assign(D.player(g, u).adv.mats, { forest1: 50, forest2: 9 }); assert.match((await call('pet.me.craft', { id: 'forest_w' })).message, /나뭇가지 창을 만들었어요! 바로 끼웠어요/); for (const id of ['forest_a', 'forest_c']) await call('pet.me.craft', { id }); ({ adv } = await call('pet.me.info')); assert.equal(adv.sets.forest.on, true); assert.equal(adv.recipes.find(r => r.id === 'forest_w').have, true); assert.throws(() => call('pet.me.craft', { id: '__proto__' }), /다시 골라/);
});
