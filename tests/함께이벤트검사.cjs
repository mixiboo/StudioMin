const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tempData, load, fakeGuild, fakeInteraction, textOf, ChannelType, P } = require('./도우미/가짜서버.cjs');
tempData('batch2');
const { features } = load('features/index'), fun = load('services/fun');
const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const act = (g, name, b = {}, userId = '1', level = 'admin') => features.actions[name]({ guild: g.guild, member: g.guild.members.cache.get(userId) ?? null, userId, client: g.client, level, b });
const as = async (g, userId, o) => { const i = fakeInteraction(g.guild, g.guild.members.cache.get(userId), o); if (o.commandName) await features.commands[o.commandName].execute(i); else await features.interact(i); return i; };
const say = async (...a) => textOf((await as(...a)).last());
const kst = at => new Date(at + 9 * HOUR).toISOString().slice(0, 16);
const pts = (g, u) => fun.funUser(g.guild.id, u).points;

// ── 공동 목표 ──
const G = load('features/together/goal');
test('공동 목표: 채팅으로 채우면 가장 적은 양을 넘긴 사람만 한 번씩 받아요', async () => {
    const g = fakeGuild('960000000000000001'), ch = g.guild.channels.cache.get('c-chat'); for (const u of ['20001', '20002']) g.guild.member(u); g.guild.member('20003', { bot: true });
    await act(g, 'goal.start', { v: { title: '채팅 5번', kind: 'chat', target: 5, reward: 70, min: 2, days: 3, channelId: 'c-game' } }); await assert.rejects(act(g, 'goal.start', { v: { title: 'x', channelId: 'c-game' } }), /이미 진행/);
    const t = Date.now(), chat = (u, at) => features.dispatch('member', 'messageCreate', [ch.message({ author: g.guild.user(u), content: 'ㅎㅇ', createdTimestamp: at })]);
    await chat('20003', t); await chat('20001', t); await chat('20001', t + 1000); assert.equal(G.store.get(g.guild.id).goal.now, 1, '3초 안에 또 쓴 글과 봇은 세지 않아요');
    for (let n = 1; n < 4; n++) await chat('20001', t + n * 4000); await chat('20002', t + 20000); assert.equal(G.store.get(g.guild.id).goal.now, 5);
    await features.tick(g.client, t + 30000); await features.tick(g.client, t + 60000); assert.equal(pts(g, '20001'), 70); assert.equal(pts(g, '20002'), 0); assert.equal(G.store.get(g.guild.id).goal, null);
    const game = g.guild.channels.cache.get('c-game'); assert.equal(game.sent.length, 2); assert.match(textOf(game.sent[1]), /1명/); assert.match(await say(g, '20001', { customId: 'goal:mine' }), /진행 중인 공동 목표가 없어요/);
});
test('공동 목표: 음성방은 두 명부터 1분마다 세고, 반복이면 이어서 시작해요', async () => {
    const g = fakeGuild('960000000000000002'), v = g.guild.channel('v1', '수다방', { type: ChannelType.GuildVoice }), a = g.guild.member('20001'), b = g.guild.member('20002'), t = Date.now(); a.voice.channelId = 'v1';
    await act(g, 'goal.start', { v: { title: '음성', kind: 'voice', target: 4, reward: 10, repeat: true, channelId: 'c-game' } }); await features.tick(g.client, t + MIN); assert.equal(G.store.get(g.guild.id).goal.now, 0);
    b.voice.channelId = 'v1'; await features.tick(g.client, t + 2 * MIN); await features.tick(g.client, t + 2 * MIN + 15000); assert.equal(G.store.get(g.guild.id).goal.now, 2); const id = G.store.get(g.guild.id).goal.id;
    await features.tick(g.client, t + 3 * MIN); assert.deepEqual([pts(g, '20001'), pts(g, '20002')], [10, 10]); const n = G.store.get(g.guild.id).goal; assert.ok(n && n.id !== id && n.now === 0);
});
test('공동 목표: 기부는 남은 만큼만 받고, 실패하거나 멈추면 돌려줘요', async () => {
    const g = fakeGuild('960000000000000003'); g.guild.member('20001'); g.guild.member('20002'); fun.addPoints(g.guild.id, '20001', 500, '검사'); fun.addPoints(g.guild.id, '20002', 50, '검사');
    const start = () => act(g, 'goal.start', { v: { title: '모금', kind: 'donate', target: 300, reward: 5, channelId: 'c-game' } }), give = (u, n) => act(g, 'goal.give', { v: { amount: n } }, u, 'user');
    await start(); await give('20001', 100); await assert.rejects(give('20002', 60), /모자라요/); await assert.rejects(give('20002', -5), /기부할 포인트/); assert.equal(pts(g, '20001'), 400);
    await features.tick(g.client, Date.now() + 8 * DAY); assert.equal(pts(g, '20001'), 500); assert.equal(G.store.get(g.guild.id).past[0].done, false);
    await start(); await give('20001', 50); await act(g, 'goal.stop'); assert.equal(pts(g, '20001'), 500);
    await start(); await give('20001', 400); assert.equal(pts(g, '20001'), 500 - 300 + 5, '넘치는 만큼은 받지 않고 바로 끝나요');
    assert.match(await say(g, '20001', { commandName: '공동목표', options: { _sub: '멈추기' } }), /맡은 사람/);
});

// ── 효과음 ──
test('효과음: 소리 20가지가 모두 만들어지고 길이와 크기가 알맞아요', () => {
    const { SOUNDS, soundPcm } = load('services/soundFx'); assert.equal(SOUNDS.length, 20); assert.equal(new Set(SOUNDS.map(x => x.id)).size, 20); assert.ok(SOUNDS.every(x => !!x.draw !== !!x.say));
    for (const s of SOUNDS.filter(x => x.draw)) { const b = soundPcm(s.id); let peak = 0, sum = 0; for (let i = 0; i < b.length; i += 4) { const v = Math.abs(b.readInt16LE(i)); peak = Math.max(peak, v); sum += v; } assert.ok(Math.abs(b.length / 192000 - s.sec) < 0.01 && s.sec <= 3, s.id); assert.ok(peak > 20000 && peak < 32767 && sum / (b.length / 4) > 100, `${s.id} ${peak}`); }
    assert.throws(() => soundPcm('없음'), /없는/);
});
test('효과음: 같은 방에 있을 때만 나오고, 글을 읽는 중이거나 너무 자주 누르면 막아요', async () => {
    const g = fakeGuild('960000000000000011'), S = load('features/voice/soundboard'), { sessions } = load('services/tts'), m = g.guild.member('20001'), b = g.guild.member('20002'), heard = []; g.guild.role('r-dj', '디제이', 3);
    const real = S.speaker.play, realSay = S.speaker.say; S.speaker.play = async (_s, sound, vol) => { heard.push([sound, vol]); }; const t = Date.now(), wait = () => new Promise(r => setImmediate(r));
    try {
        await assert.rejects(S.playSound(m, 'pipe', t), /음성방에 들어간/); m.voice.channelId = b.voice.channelId = 'v1'; await assert.rejects(S.playSound(m, 'pipe', t), /봇이 음성방에 없어요/);
        const s = { voiceChannelId: 'v2', speaking: false, queue: [], visiting: false }; sessions.set(g.guild.id, s); await assert.rejects(S.playSound(m, 'pipe', t), /다른 음성방/); s.voiceChannelId = 'v1'; s.speaking = true; await assert.rejects(S.playSound(m, 'pipe', t), /읽고 있어요/); s.speaking = false;
        assert.match(await S.playSound(m, 'pipe', t), /쇠파이프/); await assert.rejects(S.playSound(b, 'boom', t), /다른 효과음/); await wait(); await assert.rejects(S.playSound(m, 'boom', t + 1000), /4초/); await S.playSound(m, 'boom', t + 6000); await wait(); assert.equal(heard.length, 2); assert.equal(heard[0][1], 60);
        let made = 0; S.speaker.say = async () => { made++; throw new Error('막힘'); }; await assert.rejects(S.playSound(m, 'takel', t + 12000), /만들지 못했어요/);
        S.speaker.say = async text => { made++; assert.match(text, /가져가/); return Buffer.from('webm'); }; await S.playSound(m, 'takel', t + 12000); await wait(); await S.playSound(m, 'takel', t + 18000); await wait(); assert.equal(made, 2, '한 번 만든 목소리는 다시 만들지 않아요'); assert.equal(String(heard.at(-1)[0].speech), 'webm');
        await act(g, 'soundboard.save', { roleId: 'r-dj' }); await assert.rejects(S.playSound(b, 'pipe', t + 20000), /정해진 역할/); await act(g, 'soundboard.save', { enabled: false }); await assert.rejects(S.playSound(m, 'pipe', t + 20000), /꺼 두었어요/);
        await act(g, 'soundboard.panel', { v: { channelId: 'c-game' } }); const p = g.guild.channels.cache.get('c-game').sent[0]; assert.equal(p.components.flatMap(r => r.toJSON().components).filter(c => c.custom_id?.startsWith('soundboard:play:')).length, 20);
        assert.equal(load('services/panelNotice').panelFeature({ components: p.components.map(r => ({ components: r.toJSON().components.map(c => ({ customId: c.custom_id, label: c.label })) })) }).name, '효과음');
        let edited; const old = await say(g, '20001', { customId: 'soundboard:play:clap', message: { edit: async v => { edited = v; } } }); assert.equal(edited.components.length, 5); assert.match(old, /새로 바뀌어서/);
    } finally { S.speaker.play = real; S.speaker.say = realSay; sessions.delete(g.guild.id); }
});

// ── 이벤트 도우미 ──
test('이벤트 도우미: 공지, 시작 알림, 당첨 발표가 차례로 한 번씩 올라가요', async () => {
    const g = fakeGuild('960000000000000021'), E = load('features/promo/eventkit'), ch = g.guild.channels.cache.get('c-chat'), t = Date.now(); for (const u of ['20001', '20002', '20003']) g.guild.member(u); g.guild.role('r-ev', '이벤트', 3);
    await act(g, 'eventkit.add', { v: { title: '그림', prize: '스티커', winners: 2, points: 30, channelId: 'c-chat', roleId: 'r-ev', noticeHours: 1, startAt: kst(t + 3 * HOUR), endAt: kst(t + 5 * HOUR) } }); const ev = () => E.store.get(g.guild.id).events[0];
    await features.tick(g.client, t + HOUR); assert.equal(ch.sent.length, 0); await features.tick(g.client, t + 2 * HOUR + MIN); assert.equal(ch.sent.length, 1); assert.deepEqual(ch.sent[0].allowedMentions.roles, ['r-ev']);
    for (const u of ['20001', '20002', '20003', '20003']) await as(g, u, { customId: `eventkit:in:${ev().id}` }); assert.deepEqual(ev().in, ['20001', '20002'], '한 번 더 누르면 빠져요');
    await features.tick(g.client, t + 3 * HOUR + MIN); await features.tick(g.client, t + 3 * HOUR + 2 * MIN); assert.equal(ch.sent.length, 2); assert.deepEqual(ch.sent[1].allowedMentions.users, ['20001', '20002']);
    await features.tick(g.client, t + 5 * HOUR + MIN); await features.tick(g.client, t + 6 * HOUR); assert.equal(ch.sent.length, 3); assert.deepEqual([...ev().won].sort(), ['20001', '20002']); assert.equal(pts(g, '20001'), 30); assert.match(await say(g, '20003', { customId: `eventkit:in:${ev().id}` }), /이미 끝난/);
    await assert.rejects(act(g, 'eventkit.again', { id: ev().id, who: '20001' }), /더 뽑을/);
});
test('이벤트 도우미: 바로 공지하기, 취소, 봇이 꺼진 사이 지나간 이벤트', async () => {
    const g = fakeGuild('960000000000000022'), E = load('features/promo/eventkit'), ch = g.guild.channels.cache.get('c-chat'), t = Date.now(), v = { title: '퀴즈', winners: 1, channelId: 'c-chat', startAt: kst(t + 2 * HOUR), endAt: kst(t + 3 * HOUR) };
    await act(g, 'eventkit.add', { v }); assert.equal(ch.sent.length, 1); await assert.rejects(act(g, 'eventkit.add', { v: { ...v, endAt: v.startAt } }), /뒤여야/); await assert.rejects(act(g, 'eventkit.add', { v: { ...v, startAt: kst(t - HOUR) } }), /지난 시각/);
    await act(g, 'eventkit.cancel', { id: E.store.get(g.guild.id).events[0].id }); await features.tick(g.client, t + 4 * HOUR); assert.equal(ch.sent.length, 1);
    await act(g, 'eventkit.add', { v: { ...v, noticeHours: 1 } }); await features.tick(g.client, t + DAY); assert.equal(ch.sent.length, 1); assert.equal(E.store.get(g.guild.id).events.at(-1).off, true);
    await act(g, 'eventkit.add', { v }); await features.tick(g.client, t + DAY); assert.match(textOf(ch.sent.at(-1)), /참여한 사람이 없어서/);
});

// ── 개인정보 가리기 ──
const M = load('features/safety/privacymask'), ALL = { phone: true, rrn: true, card: true, token: true, email: true };
const TOKEN = [Buffer.from('123456789012345678').toString('base64'), 'GabcDe', 'x'.repeat(38)].join('.');
test('개인정보 가리기: 전화번호, 주민번호, 카드, 토큰, 이메일을 찾아요', () => {
    const f = t => M.maskText(t, ALL);
    for (const t of ['010-1234-5678', '01012345678', '010 1234 5678', '+82 10-1234-5678', '번호는 010.1234.5678이야']) { const r = f(t); assert.deepEqual(r.what, ['phone'], t); assert.doesNotMatch(r.text, /5678/); }
    assert.deepEqual(f('900101-1234567').what, ['rrn']); assert.deepEqual(f('4111 1111 1111 1111').what, ['card']); assert.deepEqual(f(`토큰 ${TOKEN}`).what, ['token']); assert.ok(!f(TOKEN).text.includes('xxxx')); assert.deepEqual(f('https://discord.com/api/webhooks/123456789012345678/' + 'a'.repeat(60)).what, ['token']); assert.deepEqual(f('a.b@example.com').what, ['email']);
    for (const t of ['<@010123456780101234>', '<@01012345678>', '302050872383242240', '1234 5678 1234 5678', '2027-01-01', '1798792825400', '010', '가격은 10,000원', '010-1234-56789', '991332-1234567', 'aaaaaaaaaaaaaaaaaaaaaaaa.bbbbbb.cccccccccccccccccccccccccccc']) assert.deepEqual(f(t).what, [], t);
    assert.deepEqual(M.maskText('010-1234-5678', { phone: false }).what, []);
});
test('개인정보 가리기: 지우고 가린 글로 올리되, 기록과 알림에는 내용을 남기지 않아요', async () => {
    const g = fakeGuild('960000000000000031'), ch = g.guild.channels.cache.get('c-chat'), log = g.guild.channels.cache.get('c-game'); g.guild.member('20001'); const msg = content => ch.message({ author: g.guild.user('20001'), content }), hear = m => features.dispatch('manager', 'messageCreate', [m]);
    await hear(msg('010-1234-5678')); assert.equal(g.of('delete').length, 0, '처음에는 꺼져 있어요'); await act(g, 'privacymask.save', { enabled: true, channelId: 'c-game', skip: [] });
    await hear(msg('연락처 010-1234-5678')); assert.equal(g.of('delete').length, 1); assert.match(textOf(ch.sent[0]), /연락처 010-\*{4}-\*{4}/); for (const x of [ch.sent, log.sent, M.store.get(g.guild.id)]) assert.doesNotMatch(JSON.stringify(x), /1234-5678/); assert.equal(log.sent.length, 1);
    const old = msg('안녕'), now = msg('내 번호 01098765432'); await features.dispatch('manager', 'messageUpdate', [old, now]); assert.equal(g.of('delete').length, 2, '고쳐 쓴 글도 봐요');
    await act(g, 'privacymask.save', { repost: false, skip: ['c-chat'] }); await hear(msg('010-1234-5678')); assert.equal(g.of('delete').length, 2);
    assert.match(await say(g, '1', { commandName: '보안', options: { _sub: '상태' } }), /개인정보 가리기: \*\*켜짐/);
});
