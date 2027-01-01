const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tempData, load, fakeGuild, fakeInteraction, textOf, P } = require('./도우미/가짜서버.cjs');
tempData('batch1');
const { features } = load('features/index');
const HOUR = 3600000, DAY = 24 * HOUR;
const act = (g, name, b = {}, userId = '1', level = 'admin') => features.actions[name]({ guild: g.guild, member: g.guild.members.cache.get(userId) ?? null, userId, client: g.client, level, b });
const as = async (g, userId, o) => { const i = fakeInteraction(g.guild, g.guild.members.cache.get(userId), o); if (o.commandName) await features.commands[o.commandName].execute(i); else await features.interact(i); return i; };
const say = async (...a) => textOf((await as(...a)).last());
const fields = o => ({ getTextInputValue: k => o[k] });
const kst = at => new Date(at + 9 * HOUR).toISOString().slice(0, 16);

// ── 타임캡슐 ──
test('타임캡슐: 여는 날을 여러 모양으로 읽고, 없는 날은 받지 않아요', () => {
    const { parseDay } = load('features/memory/capsule'), now = Date.parse('2027-01-31T12:00:00+09:00'), at = s => Date.parse(s + ':00+09:00');
    for (const [t, want] of [['1년 뒤', '2028-01-31T09:00'], ['30일뒤', '2027-03-02T09:00'], ['2주 후', '2027-02-14T09:00'], ['1달 뒤', '2027-02-28T09:00'], ['12-25', '2027-12-25T09:00'], ['1-5', '2028-01-05T09:00'], ['2027-12-25 20:00', '2027-12-25T20:00'], ['12월 25일', '2027-12-25T09:00'], ['2-29', '2028-02-29T09:00']]) assert.equal(parseDay(t, now), at(want), t);
    for (const t of ['언젠가', '13-01', '2027-02-30', '12-25 25:00', '']) assert.ok(Number.isNaN(parseDay(t, now)), t);
});
test('타임캡슐: 정한 날 DM으로 한 번만 열리고, 그전에는 아무 화면에도 내용이 없어요', async () => {
    const g = fakeGuild('950000000000000001'), C = load('features/memory/capsule'); g.guild.member('20001'); g.guild.member('20002');
    await as(g, '20001', { customId: 'capsule:send:20002', fields: fields({ day: '30일 뒤', text: '비밀 편지' }) });
    const l = C.store.get(g.guild.id).letters[0]; assert.deepEqual([l.from, l.to], ['20001', '20002']);
    for (const u of ['1', '20001', '20002']) assert.doesNotMatch(JSON.stringify((await act(g, 'capsule.info', {}, u)).sections), /비밀 편지/, u);
    assert.match(await say(g, '20002', { customId: `capsule:open:${l.id}` }), /받는 사람만/);
    const u = g.guild.members.cache.get('20002').user;
    await features.tick(g.client, l.openAt - 1000); assert.equal(u.dms.length, 0);
    await features.tick(g.client, l.openAt + 1000); await features.tick(g.client, l.openAt + 2000); assert.equal(u.dms.length, 1); assert.match(textOf(u.dms[0]), /비밀 편지/);
    assert.match(JSON.stringify((await act(g, 'capsule.info', {}, '20002', 'user')).sections), /비밀 편지/); assert.doesNotMatch(JSON.stringify((await act(g, 'capsule.info', {}, '1')).sections), /비밀 편지/);
});
test('타임캡슐: DM이 막혔으면 채널에는 내용 없이 부르고, 본인만 열 수 있어요', async () => {
    const g = fakeGuild('950000000000000002'), C = load('features/memory/capsule'); g.guild.member('20001', { noDm: true }); g.guild.member('20002'); await act(g, 'capsule.save', { channelId: 'c-game' });
    await act(g, 'capsule.write', { v: { to: '', when: kst(Date.now() + 2 * DAY), text: '나에게 쓴 글' } }, '20001', 'user'); const l = C.store.get(g.guild.id).letters[0], ch = g.guild.channels.cache.get('c-game');
    await features.tick(g.client, l.openAt + 60000); assert.equal(ch.sent.length, 1); assert.doesNotMatch(JSON.stringify(ch.sent[0]), /나에게 쓴 글/); assert.deepEqual(ch.sent[0].allowedMentions.users, ['20001']);
    assert.match(await say(g, '20001', { customId: `capsule:open:${l.id}` }), /나에게 쓴 글/); assert.doesNotMatch(await say(g, '20002', { customId: `capsule:open:${l.id}` }), /나에게 쓴 글/);
});
test('타임캡슐: 친구 편지 거부, 욕설 필터, 10통과 3년 제한을 지켜요', async () => {
    const g = fakeGuild('950000000000000003'); g.guild.member('20001'); g.guild.member('20002'); g.guild.member('20003', { bot: true });
    const w = (to, d = 2, text = '안녕') => act(g, 'capsule.write', { v: { to, when: kst(Date.now() + d * DAY), text } }, '20001', 'user');
    await as(g, '20002', { commandName: '타임캡슐', options: { _sub: '친구편지', 받기: false } }); await assert.rejects(w('20002'), /받지 않/); await as(g, '20002', { commandName: '타임캡슐', options: { _sub: '친구편지', 받기: true } });
    await assert.rejects(w('20003'), /멤버/); await assert.rejects(w('', 1200), /3년/); await assert.rejects(w('', 0), /한 시간/); await assert.rejects(w('', 2, '  '), /내용/);
    for (let n = 0; n < 10; n++) await w(n % 2 ? '20002' : ''); await assert.rejects(w(''), /10통/);
    const C = load('features/memory/capsule'), id = C.store.get(g.guild.id).letters[0].id; await assert.rejects(async () => act(g, 'capsule.drop', { id }, '20002', 'user'), /찾지 못/); await act(g, 'capsule.drop', { id }, '20001', 'user'); await w('');
    await act(g, 'capsule.save', { friends: false }); await act(g, 'capsule.drop', { id: C.store.get(g.guild.id).letters[0].id }, '20001', 'user'); await assert.rejects(w('20002'), /나에게만/);
    assert.match(await say(g, '20001', { commandName: '타임캡슐', options: { _sub: '설정', 켜기: false } }), /맡은 사람|매니저/);
});

// ── 입장 멘트 ──
test('입장 멘트: 봇이 있는 방에서만 읽고, 정한 시간 안에는 한 번만 읽어요', async () => {
    const g = fakeGuild('950000000000000011'), E = load('features/voice/entrance'), { sessions } = load('services/tts'), said = []; const m = g.guild.member('20001');
    await as(g, '20001', { commandName: '입장멘트', options: { _sub: '정하기', 말: '오늘도 즐겁게' } }); const t0 = Date.now();
    assert.equal(await E.greet(m, 'v1', t0), false, '봇이 없으면 읽지 않아요');
    sessions.set(g.guild.id, { voiceChannelId: 'v1', add: x => said.push(x) });
    try {
        assert.equal(await E.greet(m, 'v2', t0), false); assert.equal(await E.greet(m, 'v1', t0), true); assert.equal(await E.greet(m, 'v1', t0 + 9 * 60000), false); assert.equal(await E.greet(m, 'v1', t0 + 11 * 60000), true);
        assert.deepEqual(said.map(x => [x.text, x.userId]), [['오늘도 즐겁게', '20001'], ['오늘도 즐겁게', '20001']]);
        await act(g, 'entrance.save', { enabled: false }); assert.equal(await E.greet(m, 'v1', t0 + DAY), false); await act(g, 'entrance.save', { enabled: true });
        await act(g, 'entrance.remove', { id: '20001', block: true }); await assert.rejects(async () => act(g, 'entrance.mine', { v: { line: '다시' } }, '20001', 'user'), /쓰지 못하게/);
        await act(g, 'entrance.unblock', { id: '20001' }); await act(g, 'entrance.mine', { v: { line: '다시' } }, '20001', 'user'); assert.equal(E.store.get(g.guild.id).lines['20001'], '다시');
        await act(g, 'entrance.mine', { v: { line: ' ' } }, '20001', 'user'); assert.equal(E.store.get(g.guild.id).lines['20001'], undefined);
    } finally { sessions.delete(g.guild.id); }
});
test('입장 멘트: 욕설 필터가 켜져 있으면 저장도, 읽기도 하지 않고 다른 멤버 멘트는 관리진만 봐요', async () => {
    const g = fakeGuild('950000000000000012'), E = load('features/voice/entrance'), { sessions } = load('services/tts'), prof = load('services/profanity'); const m = g.guild.member('20001'); g.guild.member('20002');
    await act(g, 'entrance.mine', { v: { line: '바보야안녕' } }, '20001', 'user'); prof.addWord(g.guild.id, 'blocked', '바보야안녕'); prof.setFilter?.(g.guild.id, { enabled: true });
    if (prof.findProfanity('바보야안녕', g.guild.id)) { sessions.set(g.guild.id, { voiceChannelId: 'v1', add: () => assert.fail('읽으면 안 돼요') }); assert.equal(await E.greet(m, 'v1'), false); sessions.delete(g.guild.id); await assert.rejects(async () => act(g, 'entrance.mine', { v: { line: '바보야안녕' } }, '20002', 'user'), /욕설/); } else assert.fail('욕설 필터를 켜지 못했어요');
    assert.doesNotMatch(JSON.stringify((await act(g, 'entrance.info', {}, '20002', 'user')).sections), /바보야안녕/); assert.match(JSON.stringify((await act(g, 'entrance.info')).sections), /바보야안녕/);
});

// ── 서버 건강 진단 ──
test('건강 진단: 위험한 권한을 주면 점수가 떨어지고, 보안 기능을 켜면 올라가요', async () => {
    const g = fakeGuild('950000000000000021'), { diagnose } = load('features/health/checkup'), ok = id => diagnose(g.guild).findings.find(f => f.id === id).ok, base = diagnose(g.guild).score;
    await act(g, 'phish.save', { enabled: true }); const better = diagnose(g.guild).score; assert.ok(better > base); assert.equal(ok('phish'), true);
    assert.equal(ok('everyone'), true); await g.guild.roles.everyone.setPermissions(P.Administrator); assert.equal(ok('everyone'), false); assert.ok(diagnose(g.guild).score < base); await g.guild.roles.everyone.setPermissions(P.ViewChannel);
    g.guild.role('r-adm', '관리자봇', 5, P.Administrator); g.guild.member('30001', { bot: true, username: '낯선봇', roles: ['r-adm'] }); assert.match(diagnose(g.guild).findings.find(f => f.id === 'bots').text, /낯선봇/); assert.equal(ok('admins'), true);
    for (let n = 0; n < 4; n++) g.guild.member('3100' + n, { roles: ['r-adm'] }); assert.equal(ok('admins'), false);
    await g.guild.channels.cache.get('c-chat').permissionOverwrites.edit(g.guild.id, { MentionEveryone: true }); assert.match(diagnose(g.guild).findings.find(f => f.id === 'channels').text, /#일반/);
    for (const s of [0, 1]) { const r = diagnose(g.guild, Date.now() + s).score; assert.ok(r >= 0 && r <= 100); }
    assert.match(await say(g, '1', { commandName: '서버진단', options: { _sub: '보기' } }), /점/);
});
test('건강 진단: 날마다 한 번만 보고, 점수가 떨어졌을 때만 알려요', async () => {
    const g = fakeGuild('950000000000000022'), C = load('features/health/checkup'), day = Date.parse('2027-02-01T10:30:00+09:00'); await act(g, 'checkup.save', { daily: true, channelId: 'c-game' }); const ch = g.guild.channels.cache.get('c-game');
    await features.tick(g.client, day - 2 * HOUR); assert.equal(C.store.get(g.guild.id).log.length, 0); await features.tick(g.client, day); await features.tick(g.client, day + HOUR); assert.equal(C.store.get(g.guild.id).log.length, 1); assert.equal(ch.sent.length, 0);
    await features.tick(g.client, day + DAY); assert.equal(ch.sent.length, 0); await g.guild.roles.everyone.setPermissions(P.ViewChannel | P.ManageRoles); await features.tick(g.client, day + 2 * DAY); assert.equal(ch.sent.length, 1); assert.match(textOf(ch.sent[0]), /떨어졌어요[\s\S]*모두에게 준 권한/);
});

// ── bump 알림 ──
const disboard = (g, o) => g.guild.channels.cache.get('c-chat').message({ author: g.guild.user('302050872383242240', { bot: true, username: 'DISBOARD' }), ...o });
const DONE = [{ title: 'DISBOARD', description: '서버 갱신 완료!', image: null }];
test('bump: 올리면 2시간 뒤에 한 번만 알리고, 누가 올렸는지 세요', async () => {
    const g = fakeGuild('950000000000000031'), B = load('features/promo/bump'), ch = g.guild.channels.cache.get('c-chat'), fun = load('services/fun'); g.guild.member('20001'); g.guild.role('r-bump', '홍보', 3); const user = g.guild.user('20001');
    const hear = m => features.dispatch('manager', 'messageCreate', [m]);
    await hear(disboard(g, { embeds: DONE, interactionMetadata: { user } })); assert.equal(B.store.get(g.guild.id).next, 0, '꺼져 있으면 세지 않아요');
    await act(g, 'bump.save', { enabled: true, roleId: 'r-bump', points: 50 }); const m = disboard(g, { embeds: DONE, interactionMetadata: { user } }), before = fun.funUser(g.guild.id, '20001').points;
    await hear(m); await features.dispatch('manager', 'messageUpdate', [m, m]); const d = B.store.get(g.guild.id); assert.deepEqual(Object.values(d.months), [{ 20001: 1 }]); assert.equal(fun.funUser(g.guild.id, '20001').points - before, 50); assert.equal(ch.sent.length, 1);
    await features.tick(g.client, d.next - 1000); assert.equal(ch.sent.length, 1); await features.tick(g.client, d.next + 1000); await features.tick(g.client, d.next + 20000); assert.equal(ch.sent.length, 2); assert.deepEqual(ch.sent[1].allowedMentions.roles, ['r-bump']);
    assert.match(await say(g, '20001', { commandName: '범프', options: { _sub: '상태' } }), /1번/); assert.match(await say(g, '20001', { commandName: '범프', options: { _sub: '기록' } }), /맡은 사람|매니저/);
});
test('bump: 아직이라는 답은 남은 시간만 맞추고, 다른 봇이나 상관없는 글은 넘겨요', async () => {
    const g = fakeGuild('950000000000000032'), { readBump, store } = load('features/promo/bump'); const e = (description, url) => ({ content: '', embeds: [{ description, image: url ? { url } : null }] });
    assert.equal(readBump(e('Bump done! :thumbsup:')), 'done'); assert.equal(readBump(e('ok', 'https://disboard.org/images/bot-command-image-bump.png')), 'done'); assert.equal(readBump(e('Please wait another 87 minutes until the server can be bumped')), 87); assert.equal(readBump(e('서버를 갱신하려면 45분 더 기다려 주세요')), 45); assert.equal(readBump(e('도움말이에요')), null);
    await act(g, 'bump.save', { enabled: true }); await features.dispatch('manager', 'messageCreate', [g.guild.channels.cache.get('c-chat').message({ author: g.guild.user('20009'), embeds: DONE })]); assert.equal(store.get(g.guild.id).next, 0);
    await features.dispatch('manager', 'messageCreate', [disboard(g, { embeds: e('Please wait another 30 minutes until the server can be bumped').embeds })]); const d = store.get(g.guild.id); assert.ok(Math.abs(d.next - Date.now() - 30 * 60000) < 5000); assert.deepEqual(d.months, {});
    await assert.rejects(async () => act(g, 'bump.now'), /이미/);
});
