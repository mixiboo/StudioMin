const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
fs.mkdirSync('tmp', { recursive: true });
const dir = fs.mkdtempSync(path.resolve('tmp/studio-pets-'));
for (const k of ['PLAY', 'FUN', 'LEVELS', 'PROFANITY', 'MAINTENANCE', 'PETS']) process.env[k + '_FILE'] = path.join(dir, k.toLowerCase() + '.json');
process.env.DISCORD_TOKEN ||= 'test'; process.env.DISCORD_CLIENT_ID ||= '1';
const F = require('../dist/services/fun'), PD = require('../dist/services/playData'), P = require('../dist/services/playPets'), K = require('../dist/services/petCatalog');
const D = require('../dist/services/petData'), B = require('../dist/services/petBattle'), A = require('../dist/services/petArena'), C = require('../dist/services/petClubs'), G = require('../dist/services/petGames'), R = require('../dist/services/petRun'), V = require('../dist/services/petViews');
const HOUR = 3_600_000, DAY = 24 * HOUR, T0 = Date.parse('2026-12-22T03:00:00Z');
const rngOf = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const expFor = lv => { let e = 0; for (let l = 1; l < lv; l++) e += P.petNeed(l); return e; };
const pet = (g, u, lv = 10, species = 'dog', now = Date.now()) => { P.adoptPet(g, u, species, '펫' + u.slice(-2), now); PD.peekUser(g, u).pet.exp = expFor(lv); };
const notices = []; const listen = () => { notices.length = 0; D.onPetNotice((g, n) => notices.push([g, n])); };

test('전투: 종류끼리 균형, 레벨·전술·장비 차이, 꼭 끝나요', () => {
    const rng = rngOf(7), kinds = Object.keys(K.TRAITS), wins = Object.fromEntries(kinds.map(k => [k, 0])), mk = (k, lv) => { const s = B.baseStats(k, lv); return { ...s, hp: Math.round(s.hp), name: k, emoji: '', level: lv, skill: '' }; };
    let turns = 0, n = 0;
    for (const a of kinds) for (const b of kinds) if (a !== b) for (let i = 0; i < 150; i++) { const r = B.fight(mk(a, 12), mk(b, 12), 'rush', 'rush', rng); wins[r.win ? a : b]++; turns += r.turns.length; n++; assert.ok(r.turns.length <= 30); }
    const total = 150 * 2 * (kinds.length - 1); for (const k of kinds) { const w = wins[k] / total; console.log(k, w.toFixed(2)); assert.ok(w > 0.38 && w < 0.62, `${k} 승률 ${w}`); }
    console.log('평균 턴', (turns / n).toFixed(1)); assert.ok(turns / n > 6 && turns / n < 26);
    const rate = (a, b, x, y) => { let w = 0; for (let i = 0; i < 1500; i++) if (B.fight(a, b, x, y, rng).win) w++; return w / 1500; };
    const edge = rate(mk('dog', 12), mk('dog', 12), 'rush', 'sneak'), lv = rate(mk('dog', 15), mk('dog', 12), 'rush', 'rush'); console.log('전술 우위', edge, '레벨 +3', lv);
    assert.ok(edge > 0.58 && edge < 0.97); assert.ok(lv > 0.6 && lv < 0.96);
    assert.equal(B.fight(mk('dog', 12), mk('dog', 12), 'guard', 'rush', rng).edge, 0); assert.equal(B.fight(mk('dog', 12), mk('dog', 12), 'rush', 'guard', rng).edge, 1);
});

test('기력: 쓰고, 20분마다 차고, 드링크로 채워요', () => {
    pet('e', '10001'); assert.equal(D.energyOf('e', '10001', T0).value, 12);
    D.spendEnergy('e', '10001', 2, T0); assert.equal(D.energyOf('e', '10001', T0 + 19 * 60_000).value, 10); assert.equal(D.energyOf('e', '10001', T0 + 21 * 60_000).value, 11);
    D.spendEnergy('e', '10001', 11, T0 + 21 * 60_000); assert.equal(D.energyOf('e', '10001', T0 + 40 * 60_000).value, 1); assert.throws(() => D.spendEnergy('e', '10001', 3, T0 + 40 * 60_000), /기력이 모자라요/);
    D.giveItem('e', '10001', 'energy'); D.useItem('e', '10001', 'energy', T0 + 40 * 60_000); assert.equal(D.energyOf('e', '10001', T0 + 40 * 60_000).value, 6); assert.throws(() => D.useItem('e', '10001', 'energy', T0), /없어요/);
});

test('랭크전: 트로피, 같은 상대 제한, 보호막, 포인트 하루 제한', () => {
    pet('p', '10001', 20); pet('p', '10002', 5); pet('p', '10003', 2); const rng = rngOf(3);
    Object.assign(D.player('p', '10001'), { gear: { w4: 5, a4: 5 }, equip: { weapon: 'w4', armor: 'a4' } }); // 레벨 차이는 3까지만 반영하니 장비로 확실히 이기게 해요.
    assert.throws(() => A.duel('p', '10003', null, 'rush', T0), /알은 아직/); assert.throws(() => A.duel('p', '10001', '10001', 'rush', T0), /나와는/); assert.throws(() => A.duel('p', '10001', '10003', 'rush', T0), /아직 알/); assert.throws(() => A.duel('p', '10001', null, '__proto__', T0), /전술/);
    assert.equal(D.energyOf('p', '10001', T0).value, 12, '실패한 대결은 기력을 쓰지 않아요');
    const r = A.duel('p', '10001', null, 'rush', T0, rng); assert.equal(r.foe, '10002'); assert.equal(r.result.win, true); assert.equal(r.delta, 16); assert.equal(D.peekPlayer('p', '10002').trophy, 992); assert.equal(r.points, 20);
    D.giveItem('p', '10002', 'shield'); D.useItem('p', '10002', 'shield', T0); A.duel('p', '10001', '10002', 'rush', T0, rng); assert.equal(D.peekPlayer('p', '10002').trophy, 992);
    A.duel('p', '10001', '10002', 'rush', T0, rng); const t = D.peekPlayer('p', '10001').trophy, x = A.duel('p', '10001', '10002', 'rush', T0, rng); assert.match(x.note, /연습 경기/); assert.equal(x.delta, 0); assert.equal(D.peekPlayer('p', '10001').trophy, t);
    assert.equal(A.trophyRank('p', '10001'), 1); assert.equal(D.peekPlayer('p', '10002').log[0].attack, false);
});

test('시즌: 달이 바뀌면 한 번만 보상하고 트로피를 반쯤 되돌려요', () => {
    listen(); pet('s', '10001'); A.rollSeason('s', T0); const p = D.player('s', '10001'); p.trophy = 1200; p.season = 3; D.player('s', '10002').trophy = 1500;
    const before = F.funUser('s', '10001').points; assert.equal(A.rollSeason('s', T0 + 12 * DAY), 1); assert.equal(p.trophy, 1100); assert.equal(F.funUser('s', '10001').points - before, 400); assert.equal(p.items.box1, 1);
    assert.equal(A.rollSeason('s', T0 + 13 * DAY), null); assert.equal(notices.length, 1);
});

test('상점·부스터·장비·강화·상자', () => {
    const g = 'i', u = '10001'; pet(g, u, 10); assert.throws(() => D.buyPetItem(g, u, 'atk1'), /모자라요/); F.addPoints(g, u, 100000, 't');
    for (const bad of ['__proto__', 'constructor', 'nope']) assert.throws(() => D.buyPetItem(g, u, bad), /찾지 못했어요/); assert.throws(() => D.buyPetItem(g, u, 'box2'), /살 수 없는/); assert.throws(() => D.buyPetItem(g, u, 'atk1', -5), /1~20개/); assert.throws(() => D.buyPetItem(g, u, 'atk1', 1.5), /1~20개/);
    const base = B.myFighter(g, u); D.buyPetItem(g, u, 'atk1', 2); D.useItem(g, u, 'atk1'); const up = B.myFighter(g, u); assert.ok(up.atk > base.atk * 1.1); assert.equal(up.def, base.def); assert.equal(B.myFighter(g, u, Date.now() + 2 * HOUR).atk, base.atk);
    D.useItem(g, u, 'atk1'); assert.ok(D.peekPlayer(g, u).buffs.atk.until > Date.now() + 1.9 * HOUR); D.buyPetItem(g, u, 'def2'); D.useItem(g, u, 'def2'); D.buyPetItem(g, u, 'def1'); assert.throws(() => D.useItem(g, u, 'def1'), /더 센/); assert.equal(D.peekPlayer(g, u).items.def1, 1);
    D.buyPetItem(g, u, 'w2'); assert.equal(D.peekPlayer(g, u).equip.weapon, 'w2'); assert.throws(() => D.buyPetItem(g, u, 'w2'), /이미/); D.buyPetItem(g, u, 'w3'); assert.throws(() => D.toggleGear(g, u, 'w3'), /레벨 14/); assert.throws(() => D.toggleGear(g, u, 'a1'), /가지고 있는/);
    assert.equal(D.enhanceGear(g, u, 'w2', () => 0).plus, 1); D.player(g, u).gear.w2 = 9; const pts = F.funUser(g, u).points, f = D.enhanceGear(g, u, 'w2', () => 0.99); assert.equal(f.ok, false); assert.equal(f.plus, 9); assert.equal(pts - F.funUser(g, u).points, 2500); D.enhanceGear(g, u, 'w2', () => 0); assert.throws(() => D.enhanceGear(g, u, 'w2'), /끝까지/);
    D.giveItem(g, u, 'box2', 40); const rng = rngOf(5); for (let i = 0; i < 40; i++) D.useItem(g, u, 'box2', Date.now(), rng); assert.ok(!D.peekPlayer(g, u).items.box2); assert.ok(Object.keys(D.peekPlayer(g, u).gear).length >= 6);
    for (const l of Object.values(K.BOXES)) { assert.equal(l.reduce((a, x) => a + x[1], 0), 100); for (const [id] of l) assert.ok(K.ITEMS[id] || K.GEAR[id], id); }
});

test('레이드: 자동 등장, 간격, 성공 보상 한 번, 실패하면 약해져요', () => {
    const g = 'r'; listen(); for (let i = 1; i <= 4; i++) pet(g, '1000' + i, 8 + i, 'cat', T0);
    A.tickRaid(g, T0 + 9 * HOUR); assert.equal(A.currentRaid(g, T0 + 9 * HOUR), null, '채널이 없으면 나오지 않아요');
    D.setPetSettings(g, { channelId: '55555' }); A.tickRaid(g, T0 + 7 * HOUR); assert.equal(A.currentRaid(g, T0 + 7 * HOUR), null); const S = T0 + 8 * HOUR; A.tickRaid(g, S); const r = A.currentRaid(g, S); assert.ok(r); A.tickRaid(g, S); assert.equal(notices.length, 1);
    A.raidAttack(g, '10001', 'rush', S); assert.throws(() => A.raidAttack(g, '10001', 'rush', S + 60_000), /4분 뒤/);
    let t = S, n = 1, killed = false; const rng = rngOf(11);
    while (!killed && n < 100) { t += 41 * 60_000; for (const u of ['10001', '10002', '10003', '10004']) { if (killed) break; const x = A.raidAttack(g, u, K.bossOf(r.boss).weak, t, rng); n++; killed = x.killed; } }
    console.log('레이드 도전 횟수(4명)', n); assert.ok(killed); assert.ok(n >= 6 && n <= 24, String(n));
    assert.equal(Object.values(r.hits).reduce((a, x) => a + x.dmg, 0), r.max); assert.equal(D.peekPlayer(g, A.raidRanking(r)[0].id).items.box2, 1); assert.equal(D.peekPets(g).raidLevel, 2); assert.throws(() => A.raidAttack(g, '10002', 'rush', t + HOUR), /보스가 없어요/);
    A.tickRaid(g, t); assert.equal(A.currentRaid(g, t), null, '하루에 한 번만 나와요');
    A.startRaid(g, t + DAY); A.tickRaid(g, t + DAY + 24 * HOUR); assert.equal(D.peekPets(g).raidLog[0].killed, false); assert.ok(D.peekPets(g).raidScale < 1);
});

test('서버 대항전: 켠 서버끼리만, 3번씩, 결과와 기권', () => {
    listen(); const name = x => '서버' + x; for (const g of ['w1', 'w2', 'w3']) for (const u of ['10001', '10002']) pet(g, u + (g === 'w2' ? '9' : ''), g === 'w1' ? 20 : 6, 'fox', T0);
    D.setPetSettings('w1', { war: true }); A.tickWars(() => true, D.petGuilds(), name, T0); assert.equal(A.warOf('w1'), null);
    D.setPetSettings('w2', { war: true }); A.tickWars(x => x !== 'w2', D.petGuilds(), name, T0); assert.equal(A.warOf('w1'), null); A.tickWars(() => true, D.petGuilds(), name, T0); const w = A.warOf('w1'); assert.ok(w); assert.equal(w.limit, 6); assert.equal(A.warOf('w3'), null);
    assert.throws(() => A.warAttack('w3', '10001', 'rush', T0), /대항전이 없어요/); const rng = rngOf(2);
    for (let i = 0; i < 3; i++) A.warAttack('w1', '10001', 'rush', T0, rng); assert.throws(() => A.warAttack('w1', '10001', 'rush', T0), /모두 겨뤘어요/); assert.ok(w.score.w1 >= 2); assert.equal(D.peekPlayer('w1', '10001').log[0].foe, '');
    const before = F.funUser('w1', '10001').points; A.tickWars(() => true, D.petGuilds(), name, T0 + DAY); assert.equal(A.warOf('w1'), null); assert.equal(D.peekPets('w1').war.wins, 1); assert.equal(D.peekPets('w2').war.losses, 1); assert.equal(F.funUser('w1', '10001').points - before, 200); assert.equal(A.serverBoard(['w1', 'w2', 'w3'], name)[0].id, 'w1');
    A.tickWars(() => true, D.petGuilds(), name, T0 + DAY + HOUR); assert.equal(A.warOf('w1'), null); A.tickWars(() => true, D.petGuilds(), name, T0 + DAY + 7 * HOUR); assert.ok(A.warOf('w1')); R.setWarJoin('w1', false); assert.equal(A.warOf('w2'), null); assert.equal(D.peekPets('w2').war.wins, 1);
});

test('길드: 만들기, 가입·승인, 기부, 길드장 넘어가기', () => {
    const g = 'c', [a, b, c] = ['10001', '10002', '10003']; for (const u of [a, b, c]) { pet(g, u); F.addPoints(g, u, 5000, 't'); }
    const x = C.createClub(g, a, '달빛'); assert.equal(F.funUser(g, a).points, 4000); assert.throws(() => C.createClub(g, b, '달빛'), /같은 이름/); assert.throws(() => C.createClub(g, a, '둘'), /이미 길드/); assert.throws(() => C.createClub(g, b, '가'.repeat(13)), /12자/);
    assert.equal(C.joinClub(g, b, x.id).joined, true); C.setClubOpen(g, a, false); assert.equal(C.joinClub(g, c, x.id).joined, false); assert.throws(() => C.answerRequest(g, b, c, true), /길드장만/); C.answerRequest(g, a, c, true); assert.equal(x.members.length, 3);
    const p0 = B.myFighter(g, b).atk; assert.throws(() => C.donate(g, b, 15), /10포인트/); assert.throws(() => C.donate(g, b, -100), /10포인트/); const d = C.donate(g, b, 3000); assert.equal(d.exp, 300); assert.equal(d.level, 2); assert.ok(B.myFighter(g, b).atk >= p0);
    const r = C.leaveClub(g, a); assert.equal(r.leader, b); C.kickMember(g, b, c); assert.equal(C.leaveClub(g, b).gone, true); assert.equal(D.peekPets(g).clubs.length, 0);
});

test('미니게임: 만점·실패, 정답이 새지 않고, 레벨업 보상은 한 번만', () => {
    const g = 'm', u = '10001'; P.adoptPet(g, u, 'cat', '나비', T0); const rng = rngOf(9); let best = 0;
    let v = G.startPetGame(g, u, 'math', T0, rng); assert.equal(D.energyOf(g, u, T0).value, 11);
    while (!v.done) { assert.equal(new Set(v.buttons.map(x => x.v)).size, 4); const q = v.text.split('\n')[1].replace(' = ?', '').replace('×', '*'), ans = Function(`return ${q}`)(); assert.ok(v.buttons.some(x => x.v === String(ans))); v = G.playPetGame(g, u, v.token, String(ans), T0, rng); } assert.equal(v.care.exp, 90, '첫날은 2배'); best += 90;
    v = G.startPetGame(g, u, 'memory', T0, rng); const seq = [...v.text.split('\n')[1].split(' ')], icons = ['🍖', '🐟', '🥕', '🍪']; v = G.playPetGame(g, u, v.token, 'go', T0, rng); assert.ok(!v.text.includes(seq.join(' '))); for (const s of seq) v = G.playPetGame(g, u, v.token, String(icons.indexOf(s)), T0, rng); assert.equal(v.done, true); assert.equal(v.care.exp, 90);
    v = G.startPetGame(g, u, 'dig', T0, rng); const old = v.token; for (let i = 0; !v.done; i++) v = G.playPetGame(g, u, v.token, String(i), T0, rng); assert.throws(() => G.playPetGame(g, u, old, '0', T0), /이미 끝난/); assert.throws(() => G.startPetGame(g, u, 'constructor', T0), /골라/);
    const lv = P.petOf(g, u, T0).level; assert.ok(lv >= 2); assert.equal(D.peekPlayer(g, u).rewarded, lv); const pts = F.funUser(g, u).points; assert.ok(pts >= 20);
    P.releasePet(g, u); P.adoptPet(g, u, 'dog', '새펫', T0 - 2 * DAY); P.trainPet(g, u, expFor(lv), 0, T0); assert.equal(F.funUser(g, u).points, pts);
    P.trainPet(g, u, 5000, 0, T0); assert.ok(D.peekPlayer(g, u).items.box1 >= 4);
});

test('랭크전 보정: 레벨 차이는 3까지만 반영해요', () => {
    pet('gap', '10001', 20); pet('gap', '10002', 10); const r = A.duel('gap', '10001', '10002', 'rush', T0, rngOf(4)); assert.equal(r.me.level, 20);
    const s = B.baseStats('dog', 13); assert.equal(r.me.hp, Math.round(s.hp)); assert.equal(r.you.hp, Math.round(B.baseStats('dog', 10).hp));
    assert.ok(B.myFighter('gap', '10001').hp > r.me.hp, '랭크전 밖에서는 원래 능력치예요');
});
test('레벨업 보상: 31부터는 레벨마다 300, 30·40·50은 황금 상자', () => {
    const g = 'rw', u = '10001'; P.adoptPet(g, u, 'dog', '초코', T0 - 2 * DAY); P.trainPet(g, u, expFor(30), 0, T0); assert.equal(F.funUser(g, u).points, 4640); assert.equal(D.peekPlayer(g, u).items.box2, 1); assert.equal(D.peekPlayer(g, u).items.box1, 5);
    P.trainPet(g, u, expFor(50) - expFor(30), 0, T0); assert.equal(F.funUser(g, u).points, 4640 + 6000); assert.equal(D.peekPlayer(g, u).items.box2, 3);
});
test('진화 카드: 모든 단계를 그리고, 처음 진화할 때만 펫 채널에 올려요', async () => {
    const Card = require('../dist/services/playCard'), f = fakeGuild('66677'), g = f.g.id, u = '10001'; for (const c of Object.values(P.STAGE_CROWNS)) assert.ok(Card.hasEmojiAsset(c), c);
    P.adoptPet(g, u, 'dragon', '용용이', Date.now() - 2 * DAY); D.setPetSettings(g, { channelId: '11111', raidAuto: false }); R.startPets({ guilds: { cache: new Map([[g, f.g]]) } });
    const wait = (ms = 400) => new Promise(r => setTimeout(r, ms)), cards = () => f.sent.filter(x => x.files?.length);
    const posted = async n => { for (let i = 0; i < 200 && cards().length < n; i++) await wait(50); assert.equal(cards().length, n); }; // 컴퓨터가 바쁘면 그림이 늦게 나와서, 올라올 때까지 기다려요
    P.trainPet(g, u, expFor(3)); await posted(1); check(cards()[0]); assert.match(cards()[0].embeds[0].data.title, /알에서 태어났어요/);
    P.trainPet(g, u, expFor(5) - expFor(3)); await wait(); assert.equal(cards().length, 1); P.releasePet(g, u); P.adoptPet(g, u, 'cat', '나비', Date.now() - 2 * DAY); P.trainPet(g, u, expFor(4)); await wait(); assert.equal(cards().length, 1, '다시 키워도 같은 소식은 안 올려요');
    P.trainPet(g, u, expFor(50) - expFor(4)); await posted(2); assert.match(cards()[1].embeds[0].data.title, /우주 단계/);
});

test('펫 모으기: 30종, 알 확률, 별, 도감 보상, 전설 보장', () => {
    const S = P.SPECIES, ids = Object.keys(S), all = ids.filter(i => !S[i].season), Card = require('../dist/services/playCard'); assert.equal(all.length, 30); assert.equal(ids.length, 34); assert.equal(P.STARTERS.length, 8); for (const id of ids) { assert.ok(K.TRAITS[id], id); assert.ok(Card.hasEmojiAsset(S[id].baby) && Card.hasEmojiAsset(S[id].adult), id); }
    assert.equal(new Set(ids.map(i => K.TRAITS[i].skill)).size, 34); assert.equal(new Set(ids.map(i => S[i].adult)).size, 34);
    for (const [id, k] of [['egg1', 'basic'], ['egg2', 'shiny']]) { const r = K.EGG_RATES[k]; assert.equal(r.reduce((a, b) => a + b), 100); r.forEach((n, i) => { if (n) assert.ok(K.ITEMS[id].desc.includes(`${K.RARITY[i].name} ${n}%`), id); }); }
    const g = 'col', u = '10001'; assert.equal(D.giftEgg(g, u), false); assert.throws(() => P.adoptPet(g, u, 'trex', '티라', T0), /골라/); pet(g, u, 5); assert.equal(D.giftEgg(g, u), true); assert.equal(D.giftEgg(g, u), false); assert.equal(D.peekPlayer(g, u).items.egg1, 1);
    const seq = (...a) => () => a.shift(); assert.match(D.useItem(g, u, 'egg1', T0, seq(0.995, 0)), /전설 펫 .*공작/); assert.throws(() => D.useItem(g, u, 'egg1', T0), /없어요/); assert.equal(P.petsOf(g, u).length, 2); assert.equal(P.petOf(g, u).species, 'dog');
    for (let i = 1; i <= 6; i++) { D.giveItem(g, u, 'egg1'); const m = D.useItem(g, u, 'egg1', T0, seq(0, 0)); assert.match(m, i <= 5 ? /별이 올랐어요/ : /300포인트/); } assert.equal(P.petOf(g, u).stars, 5);
    const before = F.funUser(g, u).points; for (const r of [0.2, 0.3, 0.4]) { D.giveItem(g, u, 'egg1'); D.useItem(g, u, 'egg1', T0, seq(0, r)); } assert.equal(P.dexOf(g, u).length, 5); assert.equal(F.funUser(g, u).points - before, 500); assert.equal(D.claimDex(g, u), ''); assert.equal(D.peekPlayer(g, u).items.egg1, 1);
    D.player(g, u).pity = K.EGG_PITY; assert.match(D.useItem(g, u, 'egg1', T0, seq(0, 0)), /전설/); assert.equal(D.peekPlayer(g, u).pity, 0);
    const rng = rngOf(21), n = [0, 0, 0, 0]; D.giveItem('odds', u, 'egg1', 4000); for (let i = 0; i < 1500; i++) { D.player('odds', u).pity = 0; const m = D.useItem('odds', u, 'egg1', T0, rng); n[['일반', '희귀', '영웅', '전설'].findIndex(x => m.includes(x + ' 펫'))]++; } console.log('알 1500개', n.join()); assert.ok(Math.abs(n[0] / 1500 - 0.7) < 0.05 && Math.abs(n[1] / 1500 - 0.24) < 0.05 && n[3] < 40);
});
test('여러 마리: 대표 바꾸기, 팀 경험치, 보내주기, 장비 레벨', () => {
    const g = 'multi', u = '10001', now = Date.now(); pet(g, u, 20, 'dog', now - 2 * DAY); for (const s of ['cat', 'panda', 'lion']) P.receivePet(g, u, s, now - 2 * DAY);
    P.toggleTeam(g, u, 'cat'); P.toggleTeam(g, u, 'panda'); assert.throws(() => P.toggleTeam(g, u, 'lion'), /3마리/); assert.throws(() => P.toggleTeam(g, u, 'dog'), /늘 팀/); assert.throws(() => P.toggleTeam(g, u, 'trex'), /가지고 있는/);
    PD.peekUser(g, u).pet.full = 100; PD.peekUser(g, u).pet.at = now; P.trainPet(g, u, 200, 0, now); const by = s => P.petsOf(g, u).find(p => p.species === s); assert.equal(by('cat').exp, 100); assert.equal(by('lion').exp, 0);
    Object.assign(D.player(g, u), { gear: { w4: 0 }, equip: { weapon: 'w4' } }); const strong = B.myFighter(g, u).atk; P.playWithPet(g, u, now);
    assert.throws(() => P.switchPet(g, u, 'dog'), /이미 대표/); P.switchPet(g, u, 'cat', now); assert.equal(P.petOf(g, u).species, 'cat'); assert.deepEqual(P.teamOf(g, u).map(p => p.species), ['cat', 'dog', 'panda']); assert.throws(() => P.playWithPet(g, u, now), /숨을 고르고/); assert.equal(P.petOf(g, u, now).firstCare, false, '펫을 바꿔도 첫 돌봄은 하루 한 번');
    assert.ok(B.myFighter(g, u).atk < strong - 20, '레벨이 모자란 펫은 장비를 못 써요'); assert.equal(by('dog').level, 20);
    P.releasePet(g, u); assert.equal(P.petsOf(g, u).length, 3); assert.ok(P.petOf(g, u)); assert.ok(P.dexOf(g, u).includes('cat'), '보내도 도감에는 남아요');
});
test('여러 마리: 뱃지와 레벨 순위는 가장 많이 자란 펫으로, 밥은 대표 펫이', () => {
    const BG = require('../dist/services/playBadges'), g = 'best', u = '10001', now = Date.now(), have = id => BG.badgeList(g, u).find(b => b.id === id); pet(g, u, 20, 'dog', now - 40 * DAY); pet(g, '10002', 12, 'cat', now - DAY);
    PD.peekUser(g, u).pet.fed = 7; P.receivePet(g, u, 'panda', now); P.switchPet(g, u, 'panda', now); PD.peekUser(g, u).pet.fed = 4;
    BG.checkBadges(g, u, now); for (const id of ['pet20', 'fed10', 'petdays30']) assert.ok(have(id).at, id); assert.ok(!have('pet30').at);
    const [top, next] = P.petBoard(g, 10, now); assert.equal(top.id, u); assert.equal(top.species, 'dog'); assert.equal(top.level, 20); assert.equal(next.id, '10002'); assert.equal(top.full, P.petOf(g, u, now).full, '순위의 밥 주기 단추는 대표 펫 배부름을 봐요');
});
test('팀 대결: 야생 팀, 트로피, 하루 제한', () => {
    const g = 'team', now = T0, mk = (u, lv) => { pet(g, u, lv, 'dog', T0 - 2 * DAY); for (const s of ['cat', 'panda']) { P.receivePet(g, u, s, T0 - 2 * DAY); P.toggleTeam(g, u, s); } }; const rng = rngOf(8);
    pet(g, '10009', 10); assert.throws(() => A.teamDuel(g, '10009', false, 'rush', now), /3마리 필요/); mk('10001', 12); assert.throws(() => A.teamDuel(g, '10001', false, 'rush', now), /아직 알/); assert.equal(D.energyOf(g, '10001', now).value, 12);
    const grow = u => { for (const p of PD.peekUser(g, u).pets) p.exp = expFor(12); }; grow('10001'); const w = A.teamDuel(g, '10001', false, 'rush', now, rng); assert.equal(w.foe, null); assert.equal(w.delta, 0); assert.match(w.you[0].name, /야생/); assert.ok(w.rounds.length >= 3 && w.rounds.length <= 5); assert.equal(D.energyOf(g, '10001', now).value, 9);
    mk('10002', 12); grow('10002'); const r = A.teamDuel(g, '10001', false, 'rush', now, rng); assert.equal(r.foe, '10002'); assert.ok(r.delta !== 0); assert.equal(r.trophy, 1000 + r.delta); assert.equal(A.teamBoard(g)[0].id, '10001');
    let win = 0; for (let i = 0; i < 1000; i++) if (A.teamFight(r.me, r.me, 'rush', 'rush', rng).win) win++; console.log('같은 팀끼리 승률', win / 1000); assert.ok(win > 420 && win < 580);
    D.player(g, '10001').energy = 12; A.teamDuel(g, '10001', false, 'rush', now, rng); A.teamDuel(g, '10001', false, 'rush', now, rng); assert.match(A.teamDuel(g, '10001', false, 'rush', now, rng).note, /연습/);
});

function fakeGuild(id = '99999') {
    let n = 0; const sent = [], edits = [], deleted = [];
    const ch = { id: '11111', name: '펫', isTextBased: () => true, permissionsFor: () => ({ has: () => true }), send: async o => { sent.push(o); return { id: 'm' + ++n }; }, messages: { edit: async (i, o) => { edits.push(o); }, delete: async i => { deleted.push(i); } } };
    const g = { id, name: '서버', ownerId: '1', channels: { cache: new Map([['11111', ch]]) }, members: { me: { id: '1' }, cache: new Map(), fetch: async () => null }, client: { users: { cache: new Map() }, guilds: { cache: new Map() } } }; g.client.guilds.cache.set(id, g);
    return { g, ch, sent, edits, deleted };
}
const check = m => { assert.ok(m.components.length <= 5, '줄 5개까지'); const ids = []; for (const r of m.components) { const j = r.toJSON(); assert.ok(j.components.length >= 1 && j.components.length <= 5); for (const x of j.components) if (x.custom_id) { ids.push(x.custom_id); assert.ok(x.custom_id.length <= 100); } } assert.equal(new Set(ids).size, ids.length, ids.join()); for (const e of m.embeds) e.toJSON(); };
test('디스코드 화면: 모든 화면 모양, 패널에서 열고 그 자리에서 바꾸기', async () => {
    process.env.PUBLIC_DASHBOARD_URL = 'https://example.com'; const { g } = fakeGuild('88888'), u = '10001', u2 = '10002';
    check(V.panelMessage(g)); for (const p of Object.keys(V.PAGES)) check(V.petScreen(g, u, p));
    pet(g.id, u, 12); pet(g.id, u2, 12, 'dragon'); F.addPoints(g.id, u, 50000, 't'); F.addPoints(g.id, u2, 50000, 't');
    const click = async (customId, uid, o = {}) => { const out = [], rec = k => async x => { out.push([k, x]); if (x.embeds) check(x); }, i = { customId, user: { id: uid }, guildId: g.id, guild: g, values: o.value ? [o.value] : [], users: new Map(), message: { flags: { has: () => !o.panel } }, isButton: () => !o.value, isStringSelectMenu: () => !!o.value, isUserSelectMenu: () => false, isModalSubmit: () => false, inCachedGuild: () => true, reply: rec('reply'), update: rec('update'), followUp: rec('followUp'), showModal: rec('modal'), /* 펫 집은 그림을 그리기 전에 먼저 답해 두고 나중에 채워요 */ deferUpdate: async () => { i.deferred = true; i.editReply = rec('update'); }, deferReply: async () => { i.deferred = true; i.editReply = rec('reply'); } }; await V.handlePetInteraction(i); return out; };
    assert.equal((await click('pet:open:home', u, { panel: true }))[0][0], 'reply'); assert.equal((await click('pet:open:home', u, { panel: true }))[0][1].ephemeral, true);
    for (const p of Object.keys(V.PAGES)) assert.equal((await click('pet:nav', u, { value: p }))[0][0], 'update');
    for (const k of ['trophy', 'level', 'power', 'raid', 'club', 'server']) assert.equal((await click(`pet:rank:${k}`, u))[0][0], 'update');
    assert.match((await click('pet:duel:rush:r', u))[0][1].embeds[0].data.title, /이겼어요|졌어요/); assert.equal((await click('pet:feed:basic', u))[0][0], 'update');
    for (const s of ['atk1', 'w1']) await click(s === 'w1' ? 'pet:sgear' : 'pet:sitem', u, { value: s }); await click('pet:buy:atk1:5', u); await click('pet:buy:w1:1', u); D.giveItem(g.id, u, 'box1', 3); await click('pet:use', u, { value: 'atk1' }); await click('pet:gear', u, { value: 'w1' }); await click('pet:enh:w1', u); await click('pet:equip:w1', u); await click('pet:nav', u, { value: 'bag' });
    let o = await click('pet:game:memory', u); const tok = o[0][1].components[0].components[0].data.custom_id; o = await click(tok, u); assert.equal(o[0][0], 'update'); assert.equal((await click('pet:game:dig', u))[0][1].components.length, 3);
    A.startRaid(g.id); check(V.panelMessage(g)); assert.equal((await click('pet:raid:rush', u))[0][0], 'update'); assert.match((await click('pet:raid:rush', u))[0][1].content, /뒤에 다시/);
    C.createClub(g.id, u, '달빛'); C.setClubOpen(g.id, u, false); await click('pet:cjoin', u2, { value: D.peekPets(g.id).clubs[0].id }); await click('pet:nav', u, { value: 'club' }); await click('pet:creq', u, { value: `y:${u2}` }); assert.equal(B.clubOf(g.id, u2).name, '달빛'); await click('pet:cmem', u, { value: u2 }); await click('pet:cask', u); await click('pet:cgive:100', u); await click(`pet:cpass:${u2}`, u); await click('pet:cleave', u); assert.equal(B.clubOf(g.id, u), null);
    P.receivePet(g.id, u, 'panda'); P.receivePet(g.id, u, 'trex'); await click('pet:nav', u, { value: 'dex' }); await click('pet:dexb', u, { value: 'panda' }); await click('pet:tm:panda', u); await click('pet:tm:trex', u); await click('pet:egg:egg1', u); await click('pet:eggbuy', u);
    for (const p of PD.peekUser(g.id, u).pets) p.exp = expFor(5); D.player(g.id, u).energy = 12; assert.match((await click('pet:team:guard:r', u))[0][1].embeds[0].data.title, /우리 팀/); await click('pet:team:rush:w', u); await click('pet:lead:trex', u); assert.equal(P.petOf(g.id, u).species, 'trex'); for (const s of Object.keys(P.SPECIES)) P.receivePet(g.id, u, s); D.giveItem(g.id, u, 'egg2'); await click('pet:dexa', u, { value: 'cat' }); await click('pet:nav', u, { value: 'team' });
    assert.match((await click('pet:nope', u))[0][1].content, /다시 열어/); assert.equal((await click('pet:rename', u))[0][0], 'modal'); assert.equal((await click('pet:adopt', '10009', { value: 'cat' }))[0][0], 'modal');
    delete process.env.PUBLIC_DASHBOARD_URL;
});

test('패널: 올리기, 소식 뒤에는 맨 아래로, 지워지면 다시', async () => {
    const x = fakeGuild('77777'), client = { guilds: { cache: new Map([['77777', x.g]]) } }; pet('77777', '10001'); D.setPetSettings('77777', { raidAuto: false }); /* 20시 이후에 검사하면 보스가 저절로 나와요 */ await R.setPetChannel(x.g, x.ch); assert.equal(x.sent.length, 1); assert.equal(D.peekPets('77777').panelId, 'm1');
    await R.setPetChannel(x.g, x.ch); assert.deepEqual(x.deleted, ['m1']);
    R.startPets(client); A.startRaid('77777'); await new Promise(r => setTimeout(r, 30)); assert.match(x.sent[x.sent.length - 2].embeds[0].data.title, /등장/); const panel = x.sent[x.sent.length - 1]; assert.ok(panel.components.length <= 1, '채널을 덜 차지하게 버튼은 한 줄이에요'); assert.match(panel.embeds[0].data.description, /레이드 진행 중/, '레이드 중에는 보스 소식도 보여요'); assert.equal(x.deleted.length, 2);
});

test('명령어·웹 작업·점검 모드·대시보드 탭 연결, 다른 서버 멤버는 새지 않아요', async () => {
    const { commands } = require('../dist/commands'), S = require('../dist/services/maintenance'), c = Object.values(commands).find(z => z.data.name === '펫관리'); assert.ok(c); assert.equal(S.featureForCommand('펫관리').feature, 'play'); assert.equal(S.featureForCustomId('pet:open:home').feature, 'play');
    const { actions, actionLevel } = require('../dist/web/api'), W = require('../dist/web/apiPet'); for (const a of Object.keys(W.petActions)) { assert.equal(typeof actions[a], 'function'); assert.equal(actionLevel[a], a.startsWith('pet.me.') ? 'user' : undefined, a); assert.equal(S.featureForAction(a).feature, 'play'); }
    const html = fs.readFileSync(path.join(__dirname, '..', 'public/admin.html'), 'utf8'), used = [...html.matchAll(/'(pet\.[a-z.]+)'/g)].map(m => m[1]); assert.ok(used.length > 15); for (const a of used) assert.ok(W.petActions[a], a);
    const x = fakeGuild('66666'), y = fakeGuild('65555'); y.g.name = '상대'; x.g.client.guilds.cache.set('65555', y.g); pet('66666', '10001'); pet('65555', '20002'); D.setPetSettings('66666', { war: true }); D.setPetSettings('65555', { war: true }); A.startWar('66666', '65555', () => '상대');
    const ctx = { client: x.g.client, guild: x.g, member: null, userId: '10001', b: { tactic: 'rush' } }, r = await W.petActions['pet.me.war'](ctx), info = await W.petActions['pet.me.info'](ctx); assert.doesNotMatch(JSON.stringify([r, info]), /20002/); assert.doesNotMatch(JSON.stringify(V.warScreen(x.g, '10001').embeds), /20002/); A.startRaid('66666'); assert.doesNotMatch(JSON.stringify((await W.petActions['pet.me.info'](ctx)).raid), /weak/);
});
