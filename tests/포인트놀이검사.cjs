const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tempData, load, fakeGuild, fakeInteraction, textOf } = require('./도우미/가짜서버.cjs');
tempData('batch3');
const { features } = load('features/index'), fun = load('services/fun');
const MIN = 60000, DAY = 24 * 60 * MIN;
const act = async (g, name, b = {}, userId = '1', level = 'admin') => features.actions[name]({ guild: g.guild, member: g.guild.members.cache.get(userId) ?? null, userId, client: g.client, level, b });
const as = async (g, userId, o) => { const i = fakeInteraction(g.guild, g.guild.members.cache.get(userId), o); if (o.commandName) await features.commands[o.commandName].execute(i); else await features.interact(i); return i; };
const say = async (...a) => textOf((await as(...a)).last());
const U = (g, u) => fun.funUser(g.guild.id, u), pts = (g, u) => U(g, u).points;
const S = load('features/together/stamps'), B = load('features/together/bank'), A = load('features/together/auction'), X = load('features/together/giftbox');

test('출석 달력: 도장을 다 모으면 그달 뱃지와 포인트를 한 번만 줘요', async () => {
    const g = fakeGuild('961000000000000001'), id = g.guild.id; g.guild.member('20001'); await act(g, 'stamps.save', { need: 3, reward: 50 });
    const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10), month = today.slice(0, 7);
    S.store.update(id, d => { d.days['20001'] = { [month]: [29, 30] .filter(n => n !== Number(today.slice(8))) }; d.days['20001'][month].push(28); });
    await act(g, 'stamps.go', {}, '20001', 'user'); const after = pts(g, '20001'); assert.ok(U(g, '20001').titles.includes(S.badgeName(month))); assert.deepEqual(S.store.get(id).badges['20001'], [month]);
    S.stamp(id, '20001'); assert.equal(pts(g, '20001'), after); await assert.rejects(act(g, 'stamps.go', {}, '20001', 'user'), /이미 출석/); assert.match(await say(g, '20001', { commandName: '출석달력', options: { _sub: '보기' } }), /뱃지를 받았어요/);
});
test('깜짝 상자: 가장 먼저 연 사람만 받고, 시간이 지나면 사라져요', async () => {
    const g = fakeGuild('961000000000000002'), id = g.guild.id, ch = g.guild.channels.cache.get('c-game'); g.guild.member('20001'); g.guild.member('20002');
    assert.equal(X.store.settings(id).enabled, false); await assert.rejects(act(g, 'giftbox.save', { enabled: true }), /채널을 하나/); await act(g, 'giftbox.save', { enabled: true, channels: ['c-game'], low: 10, high: 10, from: '00:00', to: '00:00', busy: true });
    await act(g, 'giftbox.drop'); const b = X.store.get(id).boxes[0]; await as(g, '20001', { customId: `giftbox:open:${b.id}` }); assert.equal(pts(g, '20001'), 10); assert.match(await say(g, '20002', { customId: `giftbox:open:${b.id}` }), /이미 열렸거나/); assert.equal(pts(g, '20002'), 0);
    const t = Date.now(); await features.tick(g.client, t); await features.tick(g.client, t + 10 * DAY); assert.equal(ch.sent.length, 1, '대화가 없으면 나오지 않아요');
    await features.dispatch('member', 'messageCreate', [ch.message({ author: g.guild.user('20001'), content: 'ㅎㅇ', createdTimestamp: t + 10 * DAY })]); await features.tick(g.client, t + 10 * DAY + MIN); assert.equal(X.store.get(id).boxes.length, 1);
    await features.tick(g.client, t + 10 * DAY + 20 * MIN); assert.equal(X.store.get(id).boxes.length, 0);
});
test('저금통: 하루 내내 있던 만큼만 이자가 붙고, 넣고 빼도 모은 포인트는 늘지 않아요', async () => {
    const g = fakeGuild('961000000000000003'), id = g.guild.id; g.guild.member('20001'); fun.addPoints(id, '20001', 1000, '검사'); const earned = U(g, '20001').earned, t = Date.now();
    assert.throws(() => B.put(id, '20001', 2000), /모자라요/); assert.throws(() => B.put(id, '20001', -5), /넣을 포인트/); B.put(id, '20001', 1000, t); B.take(id, '20001', 400, t + 1000); B.put(id, '20001', 400, t + 2000);
    await features.tick(g.client, t + DAY + 1); const b = () => B.store.get(id).box['20001']; assert.equal(b().bal, 1006, '가장 적었던 600의 1%'); await features.tick(g.client, t + DAY + MIN); assert.equal(b().bal, 1006); await features.tick(g.client, t + 2 * DAY + 2); assert.equal(b().bal, 1016);
    assert.throws(() => B.take(id, '20001', 5000), /들어 있어요/); B.take(id, '20001', 1016); assert.equal(pts(g, '20001'), 1016); assert.equal(U(g, '20001').earned, earned); assert.match(await say(g, '20001', { commandName: '저금통', options: { _sub: '보기' } }), /내 저금통/);
});
const open = async (g, v) => { await act(g, 'auction.start', { v: { start: 100, step: 10, minutes: 10, channelId: 'c-game', ...v } }); return A.store.get(g.guild.id).lots.at(-1); };
test('경매: 밀린 사람은 바로 돌려받고, 끝나기 직전에는 늘어나고, 낙찰되면 칭호를 줘요', async () => {
    const g = fakeGuild('961000000000000004'), id = g.guild.id; for (const u of ['20001', '20002']) { g.guild.member(u); fun.addPoints(id, u, 500, '검사'); } const earned = U(g, '20001').earned, l = await open(g, { name: '새해 부자', kind: 'title' });
    const bid = (u, n) => act(g, 'auction.bid', { id: l.id, v: { amount: n }, amount: n }, u, 'user'); await assert.rejects(bid('20001', 50), /100 포인트부터/); await bid('20001', 100); await assert.rejects(bid('20001', 200), /가장 높게/); await assert.rejects(bid('20002', 105), /110 포인트부터/); await assert.rejects(bid('20002', 900), /모자라요/);
    await as(g, '20002', { customId: `auction:min:${l.id}` }); assert.deepEqual([pts(g, '20001'), pts(g, '20002')], [500, 390]); assert.equal(U(g, '20001').earned, earned);
    const late = l.endAt - 1000; A.bid(id, l.id, '20001', 200, late); await features.tick(g.client, l.endAt); assert.ok(!A.store.get(id).lots[0].done); await features.tick(g.client, late + 2 * MIN); assert.equal(A.store.get(id).lots[0].done, 'sold');
    assert.ok(U(g, '20001').titles.includes('새해 부자')); assert.deepEqual([pts(g, '20001'), pts(g, '20002')], [300, 500]); await assert.rejects(bid('20002', 300), /끝난 경매/);
});
test('경매: 멈추거나 상품을 못 주면 포인트를 돌려주고, 멤버는 열 수 없어요', async () => {
    const g = fakeGuild('961000000000000005'), id = g.guild.id; g.guild.member('20001'); fun.addPoints(id, '20001', 500, '검사'); await assert.rejects(open(g, { name: '역할', kind: 'role' }), /걸 역할/);
    let l = await open(g, { name: '멈출 것', kind: 'etc' }); A.bid(id, l.id, '20001', 100); await act(g, 'auction.stop', { id: l.id }); assert.equal(pts(g, '20001'), 500); await assert.rejects(act(g, 'auction.stop', { id: l.id }), /이미 끝난/);
    l = await open(g, { name: '나간 사람', kind: 'title' }); A.bid(id, l.id, '20001', 100); fun.giveTitle(id, '20001', '나간 사람'); await features.tick(g.client, l.endAt + 1); assert.equal(A.store.get(id).lots.at(-1).done, 'fail'); assert.equal(pts(g, '20001'), 500);
    assert.match(await say(g, '20001', { commandName: '경매', options: { _sub: '열기', 이름: 'x' } }), /맡은 사람/);
});
