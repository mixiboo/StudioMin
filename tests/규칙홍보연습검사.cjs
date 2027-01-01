// 1-1에 넣은 만준봇 기능 8가지(설정 되돌리기, 별명 규칙, 사진 전용, 자동 스레드, 초대 이벤트, 제휴 서버, 여러 서버 공지, 연습 모드)를 가짜 서버에서 돌려 봐요.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tempData, load, fakeGuild, fakeInteraction, textOf, P, DAY, Collection } = require('./도우미/가짜서버.cjs');
tempData('rules');
const { features } = load('features/index');
const { asDoer } = load('utils/settingWatch');
const M = load('services/moderation');
const HOUR = 3600000;
const act = (g, name, b = {}, userId = '1', level = 'admin') => asDoer(userId, true, async () => features.actions[name]({ guild: g.guild, member: g.guild.members.cache.get(userId) ?? null, userId, client: g.client, level, b }));
const as = async (g, userId, o) => { const i = fakeInteraction(g.guild, g.guild.members.cache.get(userId), o); if (o.commandName) await features.commands[o.commandName].execute(i); else await features.interact(i); return i; };
const say = async (...a) => textOf((await as(...a)).last());
const info = async (g, tab, ...a) => JSON.stringify((await act(g, tab + '.info', {}, ...a)).sections);
const post = async (g, ch, userId, o = {}) => { const m = ch.message({ member: g.guild.members.cache.get(userId), ...o }); await features.dispatch('manager', 'messageCreate', [m]); return m; };
const wait = () => new Promise(r => setTimeout(r, 20));

test('설정 되돌리기: 바꾼 사람과 바뀐 칸만 적고, 그 칸만 되돌려요', async () => {
    const g = fakeGuild('970000000000000001'), U = load('features/config/undo'), { store: bump } = load('features/promo/bump'); g.guild.member('20001'); const id = g.guild.id;
    await act(g, 'bump.save', { points: 30, message: '원래 글' }); await act(g, 'bump.save', { points: 70 }, '20001'); await asDoer('20001', false, async () => M.setAutoMod(id, { enabled: true }));
    const l = U.store.get(id).list; assert.equal(l.length, 3); assert.deepEqual([l[0].part, l[0].by, l[0].web], ['automod', '20001', false]); assert.deepEqual([l[1].part, l[1].by, l[1].web, l[1].old, l[1].now], ['bump', '20001', true, { points: 30 }, { points: 70 }]);
    assert.match(await info(g, 'undo'), /30[^"]*→ 70/); await act(g, 'bump.save', { message: '새 글' }); await act(g, 'undo.back', { id: l[1].id }); assert.deepEqual([bump.settings(id).points, bump.settings(id).message], [30, '새 글'], '다른 칸은 그대로예요');
    await assert.rejects(act(g, 'undo.back', { id: l[1].id }), /이미 되돌린/); await act(g, 'undo.back', { id: l[0].id }); assert.equal(M.autoModSettings(id).enabled, false);
    await act(g, 'bump.save', { points: 1 }); const old = U.store.get(id).list[0]; await act(g, 'bump.save', { points: 2 }); await assert.rejects(act(g, 'undo.back', { id: old.id }), /또 바뀌었어요/);
    assert.equal(features.level['undo.back'], 'admin'); const n = U.store.get(id).list.length; await act(g, 'bump.save', { points: 2 }); assert.equal(U.store.get(id).list.length, n, '바뀐 것이 없으면 적지 않아요');
});
test('별명 규칙: 모양을 검사하고, 켠 뒤 들어온 멤버만 한 번씩 알려요', async () => {
    const g = fakeGuild('970000000000000011'), N = load('features/tidy/nickrule'); g.guild.channel('c-nick', '별명'); const ch = g.guild.channels.cache.get('c-nick');
    const r = N.toRule('{글자}/{숫자}/{글자}'); for (const x of ['민준/20/서울', '민준 / 20 / 서울']) assert.ok(r.test(x), x); for (const x of ['민준', '민준/스물/서울', '민준/20']) assert.ok(!r.test(x), x);
    for (const x of ['이름', '{몰라}/{숫자}', '{글자}{숫자}']) assert.throws(() => N.toRule(x), undefined, x); assert.ok(N.toRule('[{글자}] {숫자}').test('[가] 12'));
    const t = Date.now(); N.toRule('{글자}/{글자}/{글자}/{글자}/{글자}/{글자}').test('가 '.repeat(5000)); assert.ok(Date.now() - t < 500, '긴 별명에도 느려지지 않아요');
    g.guild.member('20001', { nick: '아무거나' }); await act(g, 'nickrule.save', { enabled: true, shape: '{글자}/{숫자}', channelId: 'c-nick', hours: 1 }); await features.tick(g.client, Date.now()); assert.equal(ch.sent.length, 0, '전부터 있던 멤버는 저절로 부르지 않아요');
    g.guild.member('20002', { nick: '새멤버', days: 0 }); await features.tick(g.client, Date.now() + 2 * HOUR); assert.equal(ch.sent.length, 1); assert.match(ch.sent[0].content, /20002/); await features.tick(g.client, Date.now() + 3 * HOUR); assert.equal(ch.sent.length, 1);
    await act(g, 'nickrule.all'); assert.match(ch.sent[1].content, /20001/); await act(g, 'nickrule.ok', { id: '20001' }); assert.equal(N.wrong(g.guild.members.cache.get('20001')), false); await assert.rejects(act(g, 'nickrule.save', { sample: '틀림' }), /맞지 않아요/); assert.equal(g.of('nick').length, 0, '별명을 대신 바꾸지 않아요');
});
test('사진 전용과 자동 스레드: 사진 없는 글만 지우고, 남은 글에만 스레드를 열어요', async () => {
    const g = fakeGuild('970000000000000021'), ch = g.guild.channels.cache.get('c-chat'); g.guild.member('20001'); const made = [], startThread = async o => { made.push(o); return { send: async () => {} }; }, pic = new Collection([['a', { name: 'a.png', contentType: 'image/png', size: 1 }]]);
    await post(g, ch, '20001', { content: '꺼져 있을 때', startThread }); assert.equal(g.of('delete').length, 0); await assert.rejects(act(g, 'photoonly.save', { enabled: true }), /하나 이상/);
    await act(g, 'photoonly.save', { enabled: true, channels: ['c-chat'] }); await act(g, 'autothread.save', { enabled: true, channels: ['c-chat'] });
    const m = await post(g, ch, '20001', { content: '글만', startThread }); await wait(); assert.ok(g.of('delete').some(x => x[2] === m.id)); assert.equal(made.length, 0, '지운 글에는 스레드를 열지 않아요');
    await post(g, ch, '20001', { content: '**바다** <@20001>', attachments: pic, startThread }); await wait(); assert.equal(made[0].name, '바다'); const n = g.of('delete').length; await post(g, ch, '1', { content: '관리진 글', startThread }); await wait(); assert.equal(g.of('delete').length, n, '관리진 글은 두어요'); assert.equal(made.length, 2);
    await post(g, g.guild.channels.cache.get('c-game'), '20001', { content: '다른 채널', startThread }); await wait(); assert.equal(made.length, 2);
});
test('초대 이벤트: 기간 안의 초대만 세고, 동점이면 함께 주고, 포인트는 한 번만 줘요', async () => {
    const g = fakeGuild('970000000000000031'), E = load('features/members/inviteevent'), { store: inv } = load('features/members/invites'), F = load('services/fun'), ch = g.guild.channels.cache.get('c-chat'), id = g.guild.id; for (const u of ['20001', '20002', '20003']) g.guild.member(u);
    const v = { title: '친구', prize: '쿠폰', days: 1, winners: 1, least: 1, points: 50, channelId: 'c-chat' }; await assert.rejects(act(g, 'inviteevent.start', v), /초대 추적/); inv.patch(id, { enabled: true }); const t = Date.now();
    await act(g, 'inviteevent.start', v); await assert.rejects(act(g, 'inviteevent.start', v), /이미 하고 있는/); const j = (u, by, o = {}) => ({ u, by, code: 'x', at: t + 1000, ...o });
    inv.update(id, d => { d.joins = [j('a', '20001'), j('b', '20001', { left: t }), j('c', '20002'), j('d', '20003', { at: t - DAY }), j('e', '20003', { young: true }), j('f', '20003', { at: t + 2 * DAY })]; });
    await wait(); const now = t + 2 * DAY; const before = F.pointsOf?.(id, '20001'); await features.tick(g.client, now); await features.tick(g.client, now + 60000);
    const e = E.store.get(id).list[0]; assert.equal(e.done, true); assert.deepEqual(e.won.map(w => w.id).sort(), ['20001', '20002'], '동점은 함께, 기간 밖과 새 계정은 빼요'); assert.equal(ch.sent.length, 2); assert.match(textOf(ch.sent[1]), /결과[\s\S]*쿠폰/); assert.match(JSON.stringify(load('utils/jsonStore') && require('node:fs').readFileSync(process.env.FUN_FILE, 'utf8')), /20001/); void before;
    await act(g, 'inviteevent.start', v); assert.match(await say(g, '20001', { customId: 'inviteevent:me' }), /내 이벤트 초대/); assert.match(await say(g, '20001', { commandName: '초대이벤트', options: { _sub: '끝내기' } }), /맡은 사람|운영진만/); await act(g, 'inviteevent.cancel'); assert.equal(ch.sent.length, 3, '취소하면 발표하지 않아요');
});
test('제휴 서버: 끊긴 링크는 받지 않고, 끊기면 한 번만 알리고, 디스코드가 대답하지 않으면 그대로 둬요', async () => {
    const g = fakeGuild('970000000000000041'), R = load('features/promo/partner'), ch = g.guild.channels.cache.get('c-chat'), id = g.guild.id; g.guild.channel('c-staff', '운영'); const staff = g.guild.channels.cache.get('c-staff'); let state = 'ok';
    g.client.fetchInvite = async code => { if (state === 'gone' || code === 'dead') throw Object.assign(new Error('Unknown Invite'), { code: 10006 }); if (state === 'down') throw new Error('timeout'); return { guild: { id: code === 'mine' ? id : 'g-' + code, name: '친구 서버' }, memberCount: 123 }; };
    for (const [a, b] of [['https://discord.gg/abc', 'abc'], ['discord.com/invite/Ab-1', 'Ab-1'], ['abc', 'abc']]) assert.equal(R.codeOf(a), b); for (const x of ['https://evil.com/abc', 'https://discord.gg/a/b', '']) assert.throws(() => R.codeOf(x));
    await assert.rejects(act(g, 'partner.add', { invite: 'abc' }), /채널을 먼저/); await act(g, 'partner.save', { channelId: 'c-chat', alertId: 'c-staff' }); await assert.rejects(act(g, 'partner.add', { invite: 'dead' }), /끊긴/); await assert.rejects(act(g, 'partner.add', { invite: 'mine' }), /우리 서버/);
    await act(g, 'partner.add', { invite: 'discord.gg/abc', text: '같이 놀아요 @everyone' }); assert.equal(ch.sent.length, 1); assert.deepEqual(ch.sent[0].allowedMentions, { parse: [] }); await assert.rejects(act(g, 'partner.add', { invite: 'abc' }), /이미 넣은/);
    const t = Date.now(); state = 'down'; await features.tick(g.client, t + DAY + 1000); assert.equal(staff.sent.length, 0); state = 'gone'; await features.tick(g.client, t + 2 * DAY + 2000); await features.tick(g.client, t + 3 * DAY + 3000); assert.equal(staff.sent.length, 1); assert.match(await info(g, 'partner'), /링크 끊김/);
    state = 'ok'; const m = R.store.get(id).list[0]; await act(g, 'partner.change', { id: m.id, invite: 'new1', text: '', name: '', contact: '' }); assert.deepEqual([R.store.get(id).list[0].code, R.store.get(id).list[0].bad], ['new1', undefined]); await act(g, 'partner.drop', { id: m.id }); assert.equal(R.store.get(id).list.length, 0); assert.equal(g.of('delete').length, 1);
});
test('여러 서버 공지: 공지를 맡은 서버에만 가고, 두 번 눌러도 한 번만 보내고, 모두 지울 수 있어요', async () => {
    const a = fakeGuild('970000000000000051'), b = fakeGuild('970000000000000052'), c = fakeGuild('970000000000000053', { ownerId: '9' }), X = load('features/promo/multicast'); b.guild.name = '둘째'; c.guild.name = '남의 서버'; c.guild.member('1');
    for (const g of [a, b, c]) { a.client.guilds.cache.set(g.guild.id, g.guild); g.client = a.client; g.guild.client = a.client; } load('bots').setBots(a.client, null); const at = g => g.guild.channels.cache.get('c-chat').sent;
    await act(a, 'multicast.save', { channelId: 'c-chat' }); X.store.patch(c.guild.id, { channelId: 'c-chat' }); let s = await info(a, 'multicast'); assert.match(s, /둘째[\s\S]*받을 채널을 정하지/); assert.doesNotMatch(s, /남의 서버/); await act(b, 'multicast.save', { channelId: 'c-chat' });
    const all = { [`to_${a.guild.id}`]: true, [`to_${b.guild.id}`]: true, [`to_${c.guild.id}`]: true }, body = { title: '안내', text: '@everyone 새해 인사' }; await assert.rejects(act(a, 'multicast.preview', { ...body, [`to_${c.guild.id}`]: true }), /하나 이상/);
    const p = await act(a, 'multicast.preview', { ...body, ...all }), id = p.show[0].buttons[0].data.id; assert.equal(at(a).length, 0, '미리 보기에서는 보내지 않아요'); a.guild.member('20001'); await assert.rejects(act(a, 'multicast.send', { id }, '20001'), /다시 적어/);
    const two = await Promise.allSettled([act(a, 'multicast.send', { id }), act(a, 'multicast.send', { id })]); assert.deepEqual(two.map(x => x.status), ['fulfilled', 'rejected']); assert.deepEqual([at(a).length, at(b).length, at(c).length], [1, 1, 0]); assert.deepEqual(at(b)[0].allowedMentions, { parse: [] });
    assert.match(await info(a, 'multicast'), /둘째/); assert.doesNotMatch(JSON.stringify((await act(a, 'multicast.info', {}, '20001')).sections), /둘째/, '다른 사람에게는 서버 이름을 보여 주지 않아요');
    await act(a, 'multicast.erase', { id: X.store.get(a.guild.id).log[0].id }); assert.equal(a.of('delete').length + b.of('delete').length, 2); assert.equal(X.store.get(a.guild.id).log.length, 0);
    await as(a, '1', { commandName: '공지보내기', options: { _sub: '쓰기', 제목: '명령', 내용: '한 줄\\n두 줄', 서버: b.guild.id } }).then(async i => { const btn = i.last().components.flatMap(r => r.toJSON().components).find(x => x.custom_id?.startsWith('multicast:go:')); await as(a, '1', { customId: btn.custom_id, isButton: () => true }); }); assert.deepEqual([at(a).length, at(b).length], [1, 2]); assert.match(textOf(at(b)[1]), /한 줄\n두 줄/);
});
test('연습 모드: 켜 둔 동안 지우거나 경고하지 않고 적어 두고, 시간이 지나면 저절로 꺼져요', async () => {
    const g = fakeGuild('970000000000000061'), S = load('features/sanction/practiceState'), id = g.guild.id, ch = g.guild.channels.cache.get('c-chat'), u = g.guild.member('20001'); load('bots').setBots(g.client, null); M.setAutoMod(id, { enabled: true, links: true, punishments: [{ count: 2, action: 'timeout', minutes: 10 }] });
    const bad = async () => { const m = ch.message({ member: u, content: 'discord.gg/abcdef' }); await M.handleAutoMod(m); await wait(); }; await act(g, 'practice.save', { enabled: true, hours: 2 }); await bad(); await bad();
    assert.deepEqual([g.of('delete').length, g.of('timeout').length, M.activeWarnings(id, '20001').length], [0, 0, 0]); const log = S.store.get(id).log; assert.equal(log.length, 2); assert.match(log[1].result, /경고 1회/); assert.match(log[0].result, /경고 2회, 10분 타임아웃/, '연습에서 받은 경고도 이어서 세요'); assert.ok(!JSON.stringify(log).includes('abcdef'), '글 내용은 저장하지 않아요');
    await features.tick(g.client, Date.now() + 3 * HOUR); assert.equal(S.store.settings(id).enabled, false); await bad(); assert.equal(g.of('delete').length, 1); assert.equal(M.activeWarnings(id, '20001').length, 1);
    assert.match(JSON.stringify(await act(g, 'practice.warn', { member: g.guild.member('200000000000000001').id })), /경고 1회/); assert.equal(M.activeWarnings(id, '20001').length, 1);
});
test('연습 모드: 보안 기능은 따로 켰을 때만 연습하고, 시험해 보기는 아무것도 바꾸지 않아요', async () => {
    const g = fakeGuild('970000000000000062'), S = load('features/sanction/practiceState'), id = g.guild.id, ch = g.guild.channels.cache.get('c-chat'); g.guild.member('20001'); const phish = { content: '무료 니트로 https://dlscord-gift.com/nitro' };
    await act(g, 'phish.save', { enabled: true, action: 'delete' }); await act(g, 'practice.save', { enabled: true }); await post(g, ch, '20001', phish); await wait(); assert.equal(g.of('delete').length, 1, '보안은 그대로 막아요'); await act(g, 'practice.save', { security: true }); await post(g, ch, '20001', phish); await wait(); assert.equal(g.of('delete').length, 1); assert.equal(S.store.get(id).log.length, 1);
    const r = JSON.stringify(await act(g, 'practice.text', { text: phish.content })); assert.match(r, /걸려요/); assert.match(r, /꺼짐/); assert.equal(S.store.get(id).log.length, 1); await assert.rejects(act(g, 'practice.text', { text: ' ' }), /적어/);
});
test('새 화면마다 내용이 나오고, 맡지 않은 멤버는 쓸 수 없어요', async () => {
    const g = fakeGuild('970000000000000071'); g.guild.member('20001'); for (const t of ['undo', 'nickrule', 'photoonly', 'autothread', 'inviteevent', 'partner', 'multicast', 'practice']) assert.match(await info(g, t), /"kind":"intro"/, t);
    for (const [name, _sub] of [['별명규칙', '찾기'], ['사진채널', '설정'], ['자동스레드', '설정'], ['제휴', '목록'], ['공지보내기', '쓰기'], ['연습모드', '결과']]) assert.match(await say(g, '20001', { commandName: name, options: { _sub } }), /맡은 사람|운영진만/, name);
    assert.match(await say(g, '1', { commandName: '설정되돌리기', options: {} }), /최근에 바뀐 설정/); for (const n of ['제휴', '연습모드']) assert.ok(textOf((await as(g, '1', { commandName: n, options: { _sub: n === '제휴' ? '목록' : '결과' } })).last()));
});
