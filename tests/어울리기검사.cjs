const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tempData, load, fakeGuild, fakeInteraction, textOf } = require('./도우미/가짜서버.cjs');
tempData('batch5');
const { features } = load('features/index'), tts = load('services/ttsSettings'), P = load('services/playPets'), PD = load('services/petData');
const DAY = 86400000;
const act = async (g, name, b = {}, userId = '1', level = 'admin') => features.actions[name]({ guild: g.guild, member: g.guild.members.cache.get(userId) ?? null, userId, client: g.client, level, b });
const as = async (g, userId, o) => { const i = fakeInteraction(g.guild, g.guild.members.cache.get(userId), o); if (o.commandName) await features.commands[o.commandName].execute(i); else await features.interact(i); return i; };
const say = async (...a) => textOf((await as(...a)).last());
const V = load('features/voice/voicefav'), D = load('features/memory/diary'), A = load('features/memory/petalbum'), N = load('features/hangout/findfriend'), M = load('features/hangout/movies');
const sections = (f, g, userId) => f.sections({ guild: g.guild, member: g.guild.members.cache.get(userId), userId, client: g.client, level: 'user', b: {} });

test('계절 펫: 제철에만 알에서 나오고 확률 표는 그대로예요', () => {
    const at = m => Date.parse(`2027-${m}-15T00:00:00Z`); assert.deepEqual(['01', '03', '06', '09', '12'].map(m => P.seasonOf(at(m))), ['winter', 'spring', 'summer', 'autumn', 'winter']); assert.equal(P.seasonOf(Date.parse('2027-02-28T15:00:00Z')), 'spring', '한국 시각으로 3월 1일');
    for (const [m, id] of [['01', 'snowman'], ['04', 'butterfly'], ['07', 'flamingo'], ['10', 'raccoon']]) { const pool = P.eggPool(1, at(m)); assert.equal(pool.filter(x => P.SPECIES[x].season).join(), `${id},${id}`); assert.equal(pool.length, 10); }
    for (const r of [0, 2, 3]) assert.ok(P.eggPool(r, at('01')).every(x => !P.SPECIES[x].season)); assert.ok(P.STARTERS.every(([, s]) => !s.season));
    P.adoptPet('season', '20001', 'dog', '초코', at('07') - 2 * DAY); PD.giveItem('season', '20001', 'egg1', 400); const got = new Set(); let n = 0; for (let k = 0; k < 400; k++) { PD.player('season', '20001').pity = 0; const t = PD.useItem('season', '20001', 'egg1', at('07')); if (t.includes('홍학')) n++; for (const x of ['나비', '너구리', '꼬마 눈사람']) if (t.includes(x)) got.add(x); } assert.ok(n > 2 && n < 50, String(n)); assert.equal(got.size, 0);
});
test('목소리 즐겨찾기: 지금 목소리를 저장하고 바꾸고, 5개까지예요', async () => {
    const g = fakeGuild('963000000000000001'), id = g.guild.id; g.guild.member('20001'); tts.setPersonal(id, '20001', { preset: '인준', speed: 1.2, pitch: 5, volume: 70, announce: true });
    assert.match(await say(g, '20001', { commandName: '목소리', options: { _sub: '저장', 이름: '낮' } }), /저장했어요/); tts.setPersonal(id, '20001', { preset: '선히', speed: 1, pitch: 0, volume: 80 }); const fav = V.store.get(id).favs['20001'][0];
    await as(g, '20001', { customId: `voicefav:use:${fav.id}` }); const now = tts.personal(id, '20001'); assert.deepEqual([now.preset, now.speed, now.pitch, now.volume, now.announce], ['인준', 1.2, 5, 70, true]);
    for (const n of ['a', 'b', 'c', 'd']) await act(g, 'voicefav.add', { name: n }, '20001', 'user'); await assert.rejects(act(g, 'voicefav.add', { name: 'e' }, '20001', 'user'), /5개/); await act(g, 'voicefav.add', { name: '낮' }, '20001', 'user'); assert.equal(V.store.get(id).favs['20001'].length, 5); await assert.rejects(act(g, 'voicefav.use', { id: fav.id }, '1'), /지운/, '남의 것은 못 써요'); V.voicefav.sections({ guild: g.guild, userId: '20001', b: {} });
});
test('한 줄 일기: 하루 한 줄, 이어 쓴 날과 한 달 전을 세고, 본인 화면에만 나와요', async () => {
    const g = fakeGuild('963000000000000002'), id = g.guild.id; g.guild.member('20001'); for (const d of ['2026-12-10', '2027-01-08', '2027-01-09', '2026-01-10']) D.write(id, '20001', `${d} 비밀`, 'fun', d); assert.equal(D.streak(id, '20001', '2027-01-10'), 2); assert.equal(D.write(id, '20001', '오늘', 'x', '2027-01-10'), false); assert.equal(D.write(id, '20001', '고침', 'sad', '2027-01-10'), true); assert.equal(D.streak(id, '20001', '2027-01-10'), 3);
    assert.deepEqual(D.flashback(id, '20001', '2027-01-10').map(x => x.when), ['한 달 전', '1년 전']); assert.ok(JSON.stringify(D.diary.sections({ guild: g.guild, userId: '20001' })).includes('비밀')); assert.ok(!JSON.stringify(D.diary.sections({ guild: g.guild, userId: '1' })).includes('비밀'), '어드민도 볼 수 없어요');
    const i = await as(g, '20001', { commandName: '일기', options: { _sub: '쓰기', 한줄: '좋은 하루' } }); assert.match(textOf(i.last()), /나만 볼 수/); await assert.rejects(act(g, 'diary.drop', { day: '2026-12-10' }, '1'), /없어요/); await act(g, 'diary.drop', { day: '2026-12-10' }, '20001', 'user'); await assert.rejects(act(g, 'diary.drop', { day: 'constructor' }, '20001', 'user'), /없어요/);
});
test('펫 사진첩: 찍은 뒤 펫이 자라도 사진은 그대로고, 남의 사진은 못 만져요', async () => {
    const g = fakeGuild('963000000000000003'), id = g.guild.id, ch = g.guild.channels.cache.get('c-chat'); g.guild.member('20001'); await assert.rejects(act(g, 'petalbum.shoot', {}, '20001', 'user'), /펫이 없어요/); P.adoptPet(id, '20001', 'dog', '초코');
    await act(g, 'petalbum.shoot', { memo: '첫날' }, '20001', 'user'); const p = A.store.get(id).albums['20001'][0], level = p.room.pets[0].level; load('services/playData').peekUser(id, '20001').pet.exp = 5000; assert.equal(A.store.get(id).albums['20001'][0].room.pets[0].level, level);
    const r = await as(g, '20001', { commandName: '펫사진첩', options: { _sub: '찍기', 한마디: '많이 컸어요' } }), m = r.last(); assert.match(textOf(m), /1\/2/); assert.equal(m.files.length, 1); await as(g, '20001', { customId: 'petalbum:go:1:n' }); const open = await act(g, 'petalbum.open', { id: p.id }, '20001', 'user'); assert.match(open.show[0].src, /^data:image\/webp/);
    await act(g, 'petalbum.show', { id: p.id, channelId: 'c-chat' }, '20001', 'user'); assert.match(textOf(ch.sent.at(-1)), /첫날/); await assert.rejects(act(g, 'petalbum.drop', { id: p.id }, '1'), /지운/); await act(g, 'petalbum.memo', { id: p.id, t: '바꿈' }, '20001', 'user'); assert.equal((await sections(A.petalbum, g, '20001')).length, 4); await act(g, 'petalbum.drop', { id: p.id }, '20001', 'user'); assert.equal(A.store.get(id).albums['20001'].length, 1);
});
test('친구 찾기: 적은 사람끼리 겹치는 순서로 나오고, 나간 사람은 빠져요', async () => {
    const g = fakeGuild('963000000000000004'), id = g.guild.id; for (const u of ['20001', '20002', '20003']) g.guild.member(u); const set = (u, hobby, b = {}) => act(g, 'findfriend.set', { hobby, intro: `${u} 소개`, ...b }, u, 'user');
    assert.match(await say(g, '20001', { commandName: '친구찾기', options: { _sub: '찾기' } }), /먼저 적어/); await set('20001', ['발로란트', '영화 보기'], { night: true }); await set('20002', ['베이킹'], { night: true }); await set('20003', ['영화보기', '발로란트'], {}); N.store.update(id, d => { d.people['29999'] = { ...d.people['20003'] }; });
    assert.deepEqual(N.matches(id, '20001').map(m => m.u).slice(-1), ['20002']); const t = await say(g, '20001', { commandName: '친구찾기', options: { _sub: '찾기' } }); assert.ok(t.indexOf('<@20003>') < t.indexOf('<@20002>')); assert.ok(!t.includes('29999'));
    await assert.rejects(set('20001', []), /하나 이상/); await assert.rejects(set('20001', ['시발']), /욕설/); await as(g, '20001', { customId: 'findfriend:times', values: ['dawn'] }); assert.deepEqual(N.store.get(id).people['20001'].times, ['dawn']); await act(g, 'findfriend.leave', {}, '20001', 'user'); assert.equal(N.store.get(id).people['20001'], undefined); assert.ok(!JSON.stringify(await sections(N.findfriend, g, '20001')).includes('20002 소개'), '일반 멤버에게는 전체 명단이 안 보여요');
});
test('같이 볼 영화: 표가 많을수록 잘 뽑히고, 담은 사람이나 관리진만 빼요', async () => {
    const g = fakeGuild('963000000000000005'), id = g.guild.id; for (const u of ['20001', '20002', '20003']) g.guild.member(u); const add = (title, u = '20001', kind = 'movie') => act(g, 'movies.add', { title, kind }, u, 'user'), w = t => M.store.get(id).list.find(x => x.title === t);
    await assert.rejects(act(g, 'movies.draw', {}, '20001', 'user'), /뽑을 작품/); await add('라라랜드'); await add('코코', '20002'); await add('무한도전', '20002', 'show'); await assert.rejects(add('라라 랜드', '20003'), /이미 목록/); await act(g, 'movies.want', { id: w('코코').id }, '20001', 'user'); await act(g, 'movies.want', { id: w('코코').id }, '20003', 'user');
    const setPick = p => M.store.update(id, d => { d.pick = p; }), n = {}; for (let k = 0; k < 1200; k++) { setPick(null); const t = M.draw(id, '20001').title; n[t] = (n[t] || 0) + 1; } assert.ok(n['코코'] > n['라라랜드'] * 1.5, JSON.stringify(n)); assert.equal(M.draw(id, '20001', 'show').title, '무한도전');
    for (let k = 0; k < 20; k++) { setPick({ id: w('코코').id, by: '20001' }); assert.notEqual(M.draw(id, '20001').title, '코코', '방금 뽑은 것은 빼요'); }
    await assert.rejects(act(g, 'movies.drop', { id: w('코코').id }, '20001', 'user'), /맡은 사람/); setPick(null); await assert.rejects(act(g, 'movies.saw', { id: w('코코').id }, '20003', 'user'), /맡은 사람/); await act(g, 'movies.saw', { id: w('코코').id }, '20002', 'user'); assert.equal(M.store.get(id).seen[0].title, '코코'); assert.match(await say(g, '20001', { commandName: '영화목록', options: { _sub: '뽑기' } }), /라라랜드|무한도전/); await sections(M.movies, g, '20001');
});
