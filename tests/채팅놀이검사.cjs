const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tempData, load, fakeGuild, fakeInteraction, textOf } = require('./도우미/가짜서버.cjs');
tempData('batch4');
const { features } = load('features/index'), fun = load('services/fun'), play = load('services/playData');
const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const act = async (g, name, b = {}, userId = '1', level = 'admin') => features.actions[name]({ guild: g.guild, member: g.guild.members.cache.get(userId) ?? null, userId, client: g.client, level, b });
const as = async (g, userId, o) => { const i = fakeInteraction(g.guild, g.guild.members.cache.get(userId), o); if (o.commandName) await features.commands[o.commandName].execute(i); else await features.interact(i); return i; };
const say = async (...a) => textOf((await as(...a)).last());
const pts = (g, u) => fun.funUser(g.guild.id, u).points, chat = (g, ch, u, content, at = Date.now()) => features.dispatch('member', 'messageCreate', [ch.message({ author: g.guild.user(u), content, createdTimestamp: at })]);
const E = load('features/chatplay/emojiquiz'), T = load('features/chatplay/typing'), S = load('features/chatplay/story'), C = load('features/chatplay/topic'), D = load('features/memory/dday'), H = load('features/memory/hall'), { chatGame } = load('services/chatGames');

test('이모지 퀴즈: 먼저 맞힌 사람만 받고, 시간이 지나면 다음 문제로 가요', async t => {
    const g = fakeGuild('962000000000000001'), ch = g.guild.channels.cache.get('c-chat'); g.guild.member('20001'); g.guild.member('20002');
    assert.ok(E.QUESTIONS.length > 60); for (const q of E.QUESTIONS) assert.ok(q.e && q.a.every(Boolean), JSON.stringify(q)); assert.equal(new Set(E.QUESTIONS.map(q => q.e)).size, E.QUESTIONS.length);
    await assert.rejects(act(g, 'emojiquiz.save', { base: false }), /하나 이상/); await act(g, 'emojiquiz.save', { base: false, own: [{ e: '🐟🍞', a: '붕어빵 / 잉어빵' }, { e: '🌙', a: '달' }], seconds: 20 });
    t.mock.timers.enable({ apis: ['setTimeout'] }); const flush = async () => { for (let n = 0; n < 20; n++) await Promise.resolve(); await new Promise(r => setImmediate(r)); };
    await E.startQuiz(g.guild, ch, '20001', 2, 'mix'); await assert.rejects(E.startQuiz(g.guild, ch, '20001', 2, 'mix'), /게임을 하고 있어요/); await assert.rejects(T.startTyping(g.guild, ch, '20001'), /하고 있어요/);
    const first = textOf(ch.sent[0]).includes('🐟') ? '잉어 빵' : '달'; await chat(g, ch, '20001', '모르겠어요'); await chat(g, ch, '20001', first); await chat(g, ch, '20002', first); assert.deepEqual([pts(g, '20001'), pts(g, '20002')], [30, 0]);
    t.mock.timers.tick(3000); await flush(); assert.match(textOf(ch.sent.at(-1)), /2\/2/); t.mock.timers.tick(10000); await flush(); assert.match(textOf(ch.sent.at(-1)), /힌트/); t.mock.timers.tick(10000); await flush(); assert.match(textOf(ch.sent.at(-1)), /정답은/); t.mock.timers.tick(3000); await flush(); assert.match(textOf(ch.sent.at(-1)), /결과/); assert.equal(chatGame(ch.id), null);
    await E.startQuiz(g.guild, ch, '20001', 1, 'mix'); assert.match(await say(g, '20002', { commandName: '이모지퀴즈', channelId: ch.id, channel: ch, options: { _sub: '그만' } }), /맡은 사람/); await chatGame(ch.id).stop(); assert.equal(chatGame(ch.id), null);
});
test('타자 대결: 똑같이 쓴 순서대로 세고, 복사한 글은 받지 않아요', async t => {
    const g = fakeGuild('962000000000000002'), ch = g.guild.channels.cache.get('c-chat'); for (const u of ['20001', '20002', '20003']) g.guild.member(u); assert.equal(T.strokes('값'), 4); assert.equal(T.strokes('왜 a'), 5);
    await act(g, 'typing.save', { base: false, own: [{ t: '오늘은 눈이 펑펑 와요' }] }); t.mock.timers.enable({ apis: ['setTimeout'] }); await T.startTyping(g.guild, ch, '20001'); const at = Date.now();
    const shown = ch.sent[0].embeds[0].data?.description ?? ch.sent[0].embeds[0].toJSON().description, copied = shown.split('## ')[1].split('\n')[0]; assert.notEqual(copied, '오늘은 눈이 펑펑 와요');
    await chat(g, ch, '20003', copied, at + 9000); await chat(g, ch, '20002', '오늘은 눈이 펑펑 와용', at + 9000); await chat(g, ch, '20001', '오늘은  눈이 펑펑 와요', at + 10000); await chat(g, ch, '20002', '오늘은 눈이 펑펑 와요', at + 12000);
    t.mock.timers.tick(10000); await new Promise(r => setImmediate(r)); assert.match(textOf(ch.sent.at(-1)), /1\. <@20001>[\s\S]*2\. <@20002>/); assert.deepEqual(['20001', '20002', '20003'].map(u => pts(g, u)), [50, 0, 0]); assert.equal(Object.keys(T.store.get(g.guild.id).best).length, 2);
});
test('이어 쓰기: 같은 사람이 연달아 못 쓰고, 다 채우면 완성본을 올려요', async () => {
    const g = fakeGuild('962000000000000003'), id = g.guild.id, ch = g.guild.channels.cache.get('c-chat'); for (const u of ['20001', '20002']) g.guild.member(u); await act(g, 'story.save', { goal: 5 });
    await act(g, 'story.start', { title: '눈 오는 밤', first: '눈이 조용히 내렸다.', channelId: 'c-chat' }, '20001', 'user'); const s = () => S.store.get(id).live[0], w = (u, t) => act(g, 'story.write', { id: s().id, t }, u, 'user'), sid = s().id;
    await assert.rejects(w('20001', '또 내가 쓴다.'), /방금 내가/); await assert.rejects(w('20002', '야 시발'), /욕설|5~/); await w('20002', '누군가 문을 두드렸다.'); await assert.rejects(act(g, 'story.end', { id: sid, how: 'undo' }, '20001', 'user'), /맡은 사람/); await act(g, 'story.end', { id: sid, how: 'undo' }); assert.equal(s().lines.length, 1);
    await w('20002', '고양이가 들어왔다.'); await w('20001', '고양이는 말을 했다.'); await w('20002', '배가 고프다고 했다.'); await w('20001', '둘은 라면을 끓였다.'); assert.equal(S.store.get(id).live.length, 0); assert.equal(S.store.get(id).past[0].lines.length, 5); assert.match(textOf(ch.sent.at(-1)), /완성[\s\S]*라면/);
});
test('대화 주제: 뽑은 것은 바로 또 나오지 않고, 조용할 때 한 번만 먼저 꺼내요', async () => {
    const g = fakeGuild('962000000000000004'), id = g.guild.id, ch = g.guild.channels.cache.get('c-chat'); g.guild.member('20001'); const got = Array.from({ length: 30 }, () => C.draw(id)); assert.equal(new Set(got).size, 30);
    await assert.rejects(act(g, 'topic.save', { enabled: true }), /채널/); await act(g, 'topic.save', { enabled: true, channelId: 'c-chat', quiet: 2, from: '00:00', to: '00:00' }); const t = Date.now() + HOUR; await chat(g, ch, '20001', '안녕', t);
    await features.tick(g.client, t + HOUR); assert.equal(ch.sent.length, 0); await features.tick(g.client, t + 2 * HOUR); assert.equal(ch.sent.length, 1); await features.tick(g.client, t + 9 * HOUR); assert.equal(ch.sent.length, 1, '아무도 답하지 않으면 또 꺼내지 않아요');
});
test('디데이: 날짜를 읽고, 남은 날과 며칠째를 세고, 하루에 한 번만 알려요', async () => {
    assert.equal(D.readDay('12-25', '2027-01-01'), '2027-12-25'); assert.equal(D.readDay('2026년 12월 7일', '2027-01-01'), '2026-12-07'); assert.equal(D.readDay('2-29', '2027-03-01'), '2028-02-29'); for (const x of ['13-01', '2027-02-30', '내일']) assert.throws(() => D.readDay(x, '2027-01-01'));
    const d = (kind, date) => ({ id: 'x', name: '그날', kind, date }); assert.equal(D.count(d('until', '2027-01-08'), '2027-01-01').left, 7); assert.equal(D.count(d('yearly', '2020-01-01'), '2027-01-02').left, 364); assert.equal(D.count(d('since', '2027-01-01'), '2027-01-01').nth, 1);
    assert.match(D.news(d('since', '2026-12-07'), '2027-03-16', true), /100일째/); assert.match(D.news(d('since', '2026-12-07'), '2027-12-07', true), /1주년/); assert.match(D.news(d('until', '2027-01-08'), '2027-01-01', true), /7일/); assert.equal(D.news(d('until', '2027-01-08'), '2027-01-01', false), null); assert.match(D.news(d('until', '2027-01-08'), '2027-01-08', false), /날이 왔어요/); assert.equal(D.news(d('until', '2027-01-08'), '2027-01-09', true), null);
    const g = fakeGuild('962000000000000005'), ch = g.guild.channels.cache.get('c-game'), now = Date.now(), day = new Date(now + 9 * HOUR + 3 * DAY).toISOString().slice(0, 10); await act(g, 'dday.add', { name: '정모', date: day, kind: 'until' }); await assert.rejects(act(g, 'dday.add', { name: '시작', date: '12-07', kind: 'since' }), /해까지/);
    await act(g, 'dday.save', { channelId: 'c-game', time: '00:00', early: false }); await act(g, 'dday.board', { channelId: 'c-game' }); await features.tick(g.client, now + 3 * DAY); await features.tick(g.client, now + 3 * DAY + 1000); assert.equal(ch.sent.length, 2); assert.match(textOf(ch.sent[1]), /정모/);
});
test('명예의 전당: 지난달 기록으로 한 번만 뽑고, 채널을 정했을 때만 포인트를 줘요', async () => {
    const g = fakeGuild('962000000000000006'), id = g.guild.id, ch = g.guild.channels.cache.get('c-game'); g.guild.member('20001'); g.guild.member('20002'); assert.equal(H.prevMonth('2027-01-05'), '2026-12');
    play.playUser(id, '20001').days = { '2030-04-03': [10, 5], '2030-05-01': [0, 900] }; play.playUser(id, '20002').days = { '2030-04-03': [70, 2] }; play.playUser(id, '29999').days = { '2030-04-03': [999, 999] };
    await act(g, 'hall.save', { channelId: 'c-game', reward: 40 }); await features.tick(g.client, Date.parse('2030-05-01T00:30:00Z')); assert.equal(H.store.get(id).months.length, 0, '1일 오전 10시부터 뽑아요'); for (let n = 0; n < 2; n++) await features.tick(g.client, Date.parse('2030-05-01T01:30:00Z') + n * MIN);
    const m = H.store.get(id).months[0]; assert.equal(m.month, '2030-04'); assert.deepEqual([m.top.chat[0].u, m.top.voice[0].u], ['20001', '20002']); assert.deepEqual([pts(g, '20001'), pts(g, '20002')], [40, 40]); assert.equal(ch.sent.length, 1);
});
