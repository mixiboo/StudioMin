const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tempData, load, fakeGuild, fakeInteraction, textOf } = require('./도우미/가짜서버.cjs');
tempData('operations');
const { features } = load('features/index');
const HOUR = 3600000, DAY = 24 * HOUR;
const act = (g, name, b = {}, userId = '1', level = 'admin') => features.actions[name]({ guild: g.guild, member: g.guild.members.cache.get(userId) ?? null, userId, client: g.client, level, b });
const as = async (g, userId, o) => { const i = fakeInteraction(g.guild, g.guild.members.cache.get(userId), o); if (o.commandName) await features.commands[o.commandName].execute(i); else await features.interact(i); return i; };
const say = async (...a) => textOf((await as(...a)).last());
const kst = at => new Date(at + 9 * HOUR).toISOString().slice(0, 16);

// ── 39 주간 보고서 ──
/** 다음에 올 월요일 09:00(한국). 날짜를 못박으면 그날이 지난 뒤 '켠 날 이미 지난 시각'으로 잡혀 검사가 깨져요. */
const nextMonday = () => { let at = Date.parse(new Date(Date.now() + 9 * HOUR).toISOString().slice(0, 10) + 'T09:00:00+09:00') + DAY; while (new Date(at + 9 * HOUR).getUTCDay() !== 1) at += DAY; return at; };
test('주간 보고서: 정한 요일과 시각에 한 번만 올리고, 지난 한 주 숫자를 담아요', async () => {
    const g = fakeGuild('940000000000000001'), stats = load('services/serverStats'), monday = nextMonday();
    for (let n = 0; n < 5; n++) stats.countChat(g.guild.id, 'c-chat', '20001', monday - DAY); stats.countJoin(g.guild.id, 10, monday - 2 * DAY);
    await act(g, 'weekly.save', { enabled: true, channelId: 'c-game', day: 'mon', time: '09:00' }); const ch = g.guild.channels.cache.get('c-game');
    // 검사를 돌리는 날이 마침 그 월요일이면 '오늘은 지나서 다음 주부터'로 저장돼요. 날짜와 상관없이 같은 결과가 나오게 비워요.
    load('features/ops/weekly').store.update(g.guild.id, d => { d.last = ''; });
    await features.tick(g.client, monday - HOUR); assert.equal(ch.sent.length, 0);
    await features.tick(g.client, monday + 60000); await features.tick(g.client, monday + 120000); assert.equal(ch.sent.length, 1);
    const t = textOf(ch.sent[0]); assert.match(t, /들어온 멤버[\s\S]*1명/); assert.match(t, /채팅[\s\S]*5개/); assert.match(JSON.stringify(ch.sent[0].components.map(c => c.toJSON?.() ?? c)), /#operations/);
    await features.tick(g.client, monday + 7 * DAY); assert.equal(ch.sent.length, 2);
});
test('주간 보고서: 봇이 잠깐 꺼져 있어도 그날 안에는 올리고, 켠 날 이미 지난 시각이면 다음 주부터 올려요', async () => {
    const g = fakeGuild('940000000000000002'), ch = g.guild.channels.cache.get('c-game'), weekly = load('features/ops/weekly'), monday = Date.parse('2026-12-28T09:00:00+09:00');
    assert.equal(weekly.due({ day: 'mon', time: '09:00' }, '', monday + 5 * HOUR), true); assert.equal(weekly.due({ day: 'mon', time: '09:00' }, '2026-12-28', monday + 5 * HOUR), false); assert.equal(weekly.due({ day: 'mon', time: '09:00' }, '', monday + 20 * HOUR), false);
    const today = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(Date.now() + 9 * HOUR).getUTCDay()]; await act(g, 'weekly.save', { enabled: true, channelId: 'c-game', day: today, time: '00:00' }); await features.tick(g.client, Date.now()); assert.equal(ch.sent.length, 0);
    await act(g, 'weekly.now'); assert.equal(ch.sent.length, 1);
});
test('/운영: 처음에는 서버 관리 권한이 있는 사람에게만 보이고, 지난 7일을 보여 줘요', async () => {
    const g = fakeGuild('940000000000000003'); assert.match(await say(g, '1', { commandName: '운영', options: { _sub: '주간보고' } }), /지난 7일/);
    assert.equal(features.commands['운영'].data.toJSON().default_member_permissions, '32');
});

// ── 40 서버 일정표 ──
test('일정표: 참석을 누른 사람을 시작 전에 부르고, 시작한 뒤 온 사람을 기록해요', async () => {
    const g = fakeGuild('940000000000000011'), t0 = Date.now(), at = t0 + 2 * HOUR; for (const id of ['20001', '20002']) g.guild.member(id, { username: '멤버' + id.slice(-1) });
    await act(g, 'calendar.add', { title: '금요 내전', text: '8시에 모여요', at: kst(at), channelId: 'c-chat', remind: 30 }); const ch = g.guild.channels.cache.get('c-chat'), cal = load('features/ops/calendar'), e = cal.store.get(g.guild.id).events[0];
    assert.match(textOf(ch.sent[0]), /금요 내전/); await as(g, '20001', { customId: `calendar:go:${e.id}` }); await as(g, '20002', { customId: `calendar:go:${e.id}` }); await as(g, '20002', { customId: `calendar:no:${e.id}` });
    assert.deepEqual(cal.store.get(g.guild.id).events[0].going, ['20001']); assert.match(await say(g, '20001', { customId: `calendar:here:${e.id}` }), /시작/);
    await features.tick(g.client, e.at - 31 * 60000); assert.equal(ch.sent.length, 1); await features.tick(g.client, e.at - 29 * 60000); await features.tick(g.client, e.at - 28 * 60000); assert.equal(ch.sent.length, 2); assert.deepEqual(ch.sent[1].allowedMentions.users, ['20001']);
    await features.tick(g.client, e.at + 1000); assert.equal(ch.sent.length, 3); assert.match(JSON.stringify(ch.sent[2]), /calendar:here/);
    cal.store.update(g.guild.id, d => { d.events[0].at = Date.now() - 1000; }); await as(g, '20002', { customId: `calendar:here:${e.id}` }); assert.deepEqual(cal.store.get(g.guild.id).events[0].came, ['20002']);
    assert.match(JSON.stringify((await act(g, 'calendar.info')).sections), /금요 내전/);
});
test('일정표: 매주 하는 일정은 다음 주 것을 새로 올리고, 지난 시각은 넣을 수 없어요', async () => {
    const g = fakeGuild('940000000000000012'), cal = load('features/ops/calendar'), at = Date.now() + HOUR; await assert.rejects(async () => act(g, 'calendar.add', { title: '가', at: kst(Date.now() - DAY), channelId: 'c-chat' }), /지난/);
    await act(g, 'calendar.add', { title: '정기 모임', at: kst(at), channelId: 'c-chat', remind: 0, weekly: true }); const first = cal.store.get(g.guild.id).events[0];
    await features.tick(g.client, first.at + 1000); assert.equal(cal.store.get(g.guild.id).events.length, 1); await features.tick(g.client, first.at + 4 * HOUR); const list = cal.store.get(g.guild.id).events; assert.equal(list.length, 2); assert.equal(Math.max(...list.map(x => x.at)), first.at + 7 * DAY);
});
test('/일정: 목록은 누구나, 등록은 관리진만', async () => {
    const g = fakeGuild('940000000000000013'); g.guild.member('20001'); assert.match(await say(g, '20001', { commandName: '일정', options: { _sub: '등록', 제목: '영화', 시각: '내일 20:00' } }), /관리진|권한|매니저/);
    assert.match(await say(g, '1', { commandName: '일정', options: { _sub: '등록', 제목: '영화', 시각: '내일 20:00' } }), /올렸어요/); assert.match(await say(g, '20001', { commandName: '일정', options: { _sub: '목록' } }), /영화/);
});
