// 1-1에 넣은 만준봇 기능 8가지(문의 만족도, 대화 보관, 규칙 퀴즈, 근무표, 할 일, 조용한 채널, 빈 역할, 설정 복사)를 가짜 서버에서 돌려 봐요.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { tempData, load, fakeGuild, fakeInteraction, textOf, P, DAY, ChannelType } = require('./도우미/가짜서버.cjs');
const dir = tempData('staff');
const { features } = load('features/index');
const { ticketSystem } = load('utils/ticketSystem');
const MIN = 60000;
const act = (g, name, b = {}, userId = '1', level = 'admin') => features.actions[name]({ guild: g.guild, member: g.guild.members.cache.get(userId) ?? null, userId, client: g.client, level, b });
const as = async (g, userId, o) => { const i = fakeInteraction(g.guild, g.guild.members.cache.get(userId), o); if (o.commandName) await features.commands[o.commandName].execute(i); else await features.interact(i); return i; };
const say = async (...a) => textOf((await as(...a)).last());
const info = async (g, tab, ...a) => JSON.stringify((await act(g, tab + '.info', {}, ...a)).sections);
const kst = (day, hm) => Date.parse(`${day}T${hm}:00+09:00`);

// ── 문의 만족도와 대화 보관 ──
const ticket = (id) => {
    const g = fakeGuild(id); g.guild.member('20001'); g.guild.member('20002'); g.guild.role('r-staff', '스태프', 5); g.guild.channel('c-log', '문의로그'); const ch = g.guild.channel('c-t1', '문의-멤버');
    ticketSystem.setSetup(g.guild.id, { panelChannel: 'c-chat', staffRole: 'r-staff', categoryParent: '', logChannel: 'c-log' }); ticketSystem.addTicket(g.guild.id, { channelId: 'c-t1', userId: '20001', category: '일반 문의', active: true }); return { g, ch, log: g.guild.channels.cache.get('c-log') };
};
test('대화 보관: 100개가 넘어도 처음부터 모두 담고, 나쁜 글자가 문서를 깨뜨리지 못해요', async () => {
    const { g, ch, log } = ticket('960000000000000001'), T = load('features/support/transcript'), u = g.guild.members.cache.get('20001');
    for (let n = 0; n < 250; n++) ch.message({ member: u, content: n === 0 ? '첫 글 <script>alert(1)</script> <@20002>' : '글 ' + n });
    assert.deepEqual(await Promise.all([T.ticketEnding(g.guild, 'c-t1', '1'), T.ticketEnding(g.guild, 'c-t1', '1')]), [true, false], '두 번 눌러도 한 번만');
    assert.equal(log.sent.length, 1); assert.match(textOf(log.sent[0]), /티켓 종료/); const [html, txt] = log.sent[0].files.map(f => ({ name: f.name, text: f.attachment.toString() }));
    assert.match(html.name, /\.html$/); assert.match(txt.name, /\.txt$/); assert.ok(!html.text.includes('<script>')); assert.match(html.text, /첫 글/); assert.match(txt.text, /첫 글[\s\S]*글 249/); assert.match(txt.text, /@user20002/); assert.match(html.text, /글 250개/);
    assert.equal(T.store.get(g.guild.id).list[0].count, 250); assert.ok(!JSON.stringify(T.store.get(g.guild.id)).includes('첫 글'), '대화 내용은 저장하지 않아요'); assert.match(await info(g, 'transcript'), /문의-멤버/);
    await act(g, 'transcript.remove', { id: 'c-t1' }); assert.equal(g.of('delete').length, 1); assert.equal(T.store.get(g.guild.id).list.length, 0);
});
test('대화 보관: 끄면 닫은 기록만 남기고, 보관 기간이 지나면 파일을 지워요', async () => {
    const a = ticket('960000000000000002'), T = load('features/support/transcript'); await act(a.g, 'transcript.save', { enabled: false }); a.ch.id = 'c-t1'; await new Promise(r => setTimeout(r, 1));
    const other = a.g.guild.channel('c-t2', '문의-둘'); ticketSystem.addTicket(a.g.guild.id, { channelId: 'c-t2', userId: '20001', category: 'general', active: true }); other.message({ member: a.g.guild.members.cache.get('20001'), content: '안녕' });
    await T.ticketEnding(a.g.guild, 'c-t2', '1'); assert.equal(a.log.sent[0].files, undefined); assert.equal(T.store.get(a.g.guild.id).list.length, 0);
    await act(a.g, 'transcript.save', { enabled: true, keep: 7, send: true }); a.g.guild.channel('c-t3', '문의-셋'); ticketSystem.addTicket(a.g.guild.id, { channelId: 'c-t3', userId: '20001', category: 'general', active: true });
    await T.ticketEnding(a.g.guild, 'c-t3', '1'); assert.equal(a.g.guild.members.cache.get('20001').user.dms.length, 1); const now = Date.now();
    await features.tick(a.g.client, now + 6 * DAY); assert.equal(T.store.get(a.g.guild.id).list.length, 1); await features.tick(a.g.client, now + 8 * DAY); assert.equal(T.store.get(a.g.guild.id).list.length, 0);
});
test('대시보드에서 닫아도 대화가 보관되고 별점을 물어봐요', async () => {
    const { g, ch, log } = ticket('960000000000000003'), { runAction } = load('web/api'); globalThis.__studioTicketSystem = ticketSystem; ch.id = 'c-t9'; g.guild.channels.cache.set('c-t9', ch); ticketSystem.addTicket(g.guild.id, { channelId: 'c-t9', userId: '20001', category: 'general', active: true });
    await act(g, 'rating.save', { enabled: true }); const fn = load('web/api').actions?.['ticket.close']; if (!fn) return assert.equal(typeof runAction, 'undefined');
    await fn({ guild: g.guild, userId: '1', member: g.guild.members.cache.get('1'), user: { name: '주인', username: 'owner' }, client: g.client, b: { channelId: 'c-t9' } }); assert.equal(log.sent.length, 1); assert.equal(g.guild.members.cache.get('20001').user.dms.length, 1);
});
test('문의 만족도: DM으로 한 번만 받고, 다른 사람은 누를 수 없고, 낮은 점수만 알려요', async () => {
    const g = fakeGuild('960000000000000011'), R = load('features/support/rating'), u = g.guild.member('20001').user; g.guild.member('20002'); g.guild.channel('c-star', '별점'); const ask = () => R.askRating(g.guild, { userId: '20001', by: '20002', type: '일반 문의' });
    assert.equal(await ask(), false, '처음에는 꺼져 있어요'); await act(g, 'rating.save', { enabled: true, channelId: 'c-star', only: 2 }); assert.equal(await ask(), true); assert.equal(u.dms.length, 1);
    const id = Object.keys(R.store.get(g.guild.id).asks)[0], dm = { guild: null, guildId: null, member: null }, press = (who, n) => say(g, who, { ...dm, customId: `rating:s:${g.guild.id}:${id}:${n}` });
    assert.match(await press('20002', 5), /이미 남겼어요|지났거나/); assert.match(await press('20001', 2), /고마워요/); assert.match(await press('20001', 5), /이미 남겼어요/); const star = g.guild.channels.cache.get('c-star'); assert.equal(star.sent.length, 1);
    const text = { ...dm, customId: `rating:t:${g.guild.id}:${id}`, isModalSubmit: () => true, fields: { getTextInputValue: () => '답이 늦었어요' } }; await as(g, '20001', text); assert.match(textOf(star.sent[1]), /답이 늦었어요/); assert.match(await say(g, '20001', text), /이미 한마디/);
    await ask(); const two = Object.keys(R.store.get(g.guild.id).asks)[0]; await say(g, '20001', { ...dm, customId: `rating:s:${g.guild.id}:${two}:5` }); assert.equal(star.sent.length, 2, '높은 점수는 알리지 않아요');
    assert.match(await info(g, 'rating'), /3\.5점/); g.guild.member('20003', { noDm: true }); assert.equal(await R.askRating(g.guild, { userId: '20003', by: '', type: 'x' }), false); assert.equal(Object.keys(R.store.get(g.guild.id).asks).length, 0);
});

// ── 규칙 퀴즈 ──
const QS = [1, 2, 3].map(n => ({ q: `문제${n}`, right: `정답${n}`, w1: `오답${n}`, w2: '', w3: '' }));
test('규칙 퀴즈: 입장 인증이 꺼져 있으면 켤 수 없고, 모두 맞히면 인증 역할을 받아요', async () => {
    const g = fakeGuild('960000000000000021'), V = load('services/verification'); g.guild.role('r-ok', '인증', 3); g.guild.member('20001');
    await assert.rejects(act(g, 'rulequiz.save', { enabled: true, questions: QS }), /입장 인증/); V.setVerify(g.guild.id, { enabled: true, channelId: 'c-chat', roleId: 'r-ok' }); await assert.rejects(act(g, 'rulequiz.save', { enabled: true, questions: [] }), /하나 이상/);
    await act(g, 'rulequiz.save', { enabled: true, questions: QS, count: 3, wait: 5 });
    const start = async () => { const i = fakeInteraction(g.guild, g.guild.members.cache.get('20001'), { customId: 'verify:start', isButton: () => true }); await V.handleVerifyInteraction(i); return i.last(); };
    const choose = async (view, right) => { const list = view.components.flatMap(r => r.toJSON().components), b = list.find(x => x.label.startsWith(right ? '정답' : '오답')); return (await as(g, '20001', { customId: b.custom_id })).last(); };
    let v = await start(); assert.equal(v.ephemeral, true); assert.match(textOf(v), /1\/3/); v = await choose(v, true); v = await choose(v, true); v = await choose(v, true); assert.match(textOf(v), /통과했어요/); assert.ok(g.guild.members.cache.get('20001').roles.cache.has('r-ok'));
    g.guild.members.cache.get('20001').roles.cache.delete('r-ok'); v = await start(); v = await choose(v, false); assert.match(textOf(v), /떨어졌어요/); assert.equal(g.guild.members.cache.get('20001').roles.cache.has('r-ok'), false); assert.match(textOf(await start()), /조금 뒤에/);
    const quiz = load('features/members/rulequiz').store; assert.deepEqual([quiz.get(g.guild.id).passed, quiz.get(g.guild.id).failed], [1, 1]);
});
test('규칙 퀴즈: 연습은 역할을 주지 않고, 지난 문제를 다시 눌러도 점수가 바뀌지 않아요', async () => {
    const g = fakeGuild('960000000000000022'), V = load('services/verification'), R = load('features/members/rulequiz'); g.guild.role('r-ok', '인증', 3); const m = g.guild.members.cache.get('1'); V.setVerify(g.guild.id, { enabled: true, channelId: 'c-chat', roleId: 'r-ok' }); await act(g, 'rulequiz.save', { questions: QS, count: 2 });
    let v = R.begin(g.guild.id, '1', true); const pick = (x, ok) => { const b = x.components.flatMap(r => r.toJSON().components).find(y => y.label.startsWith(ok ? '정답' : '오답')); return b.custom_id.split(':').slice(2); };
    const [id, s, n] = pick(v, true); v = await R.press(m, id, +s, +n); assert.match(textOf(v), /2\/2/); const again = await R.press(m, id, 0, 1 - +n); assert.match(textOf(again), /2\/2/); const [, s2, n2] = pick(v, true); assert.match(textOf(await R.press(m, id, +s2, +n2)), /모두 풀었어요/); assert.equal(g.of('roleAdd').length, 0);
    assert.match(textOf(await R.press(m, id, 0, 0)), /시간이 지났어요/);
});

// ── 근무표와 할 일 ──
test('근무표: 시작 전에 담당을 한 번만 부르고, 안 온 사람만 다시 불러요', async () => {
    const g = fakeGuild('960000000000000031'), D = load('features/staff/duty'); g.guild.member('20001'); g.guild.member('20002'); g.guild.channel('c-duty', '근무'); const ch = g.guild.channels.cache.get('c-duty');
    await act(g, 'duty.save', { enabled: true, channelId: 'c-duty', before: 10, late: 15 }); await act(g, 'duty.add', { days: 'd5', start: '23:00', end: '01:00', who: ['20001', '20002'], note: '음성방' });
    const at = kst('2027-01-08', '23:00'); // 금요일
    for (const t of [at - 11 * MIN, at - DAY]) { await features.tick(g.client, t); assert.equal(ch.sent.length, 0); }
    await features.tick(g.client, at - 9 * MIN); await features.tick(g.client, at); assert.equal(ch.sent.length, 1); assert.deepEqual(ch.sent[0].allowedMentions.users, ['20001', '20002']);
    const key = D.store.get(g.guild.id).turns[0].key; D.store.update(g.guild.id, d => { d.turns[0].end = Date.now() + DAY; }); await as(g, '20001', { customId: `duty:here:${key}` }); assert.match(await say(g, '1', { customId: `duty:here:${key}` }), /담당만/);
    await features.tick(g.client, at + 16 * MIN); await features.tick(g.client, at + 20 * MIN); assert.equal(ch.sent.length, 2); assert.deepEqual(ch.sent[1].allowedMentions.users, ['20002']);
    assert.equal(D.onDuty(g.guild.id, kst('2027-01-09', '00:30')).length, 1, '자정을 넘겨도 근무 중'); assert.equal(D.onDuty(g.guild.id, kst('2027-01-09', '01:00')).length, 0); assert.equal(D.onDuty(g.guild.id, kst('2027-01-08', '00:30')).length, 0);
    await assert.rejects(async () => act(g, 'duty.add', { days: 'all', start: '20:00', end: '20:00', who: ['20001'] }), /같아요/); await assert.rejects(async () => act(g, 'duty.add', { days: 'all', start: '20:00', end: '21:00', who: [] }), /담당/);
});
test('근무표: 봇이 늦게 켜지면 오래된 근무는 부르지 않아요', async () => {
    const g = fakeGuild('960000000000000032'); g.guild.member('20001'); await act(g, 'duty.save', { enabled: true, channelId: 'c-chat' }); await act(g, 'duty.add', { days: 'all', start: '10:00', end: '18:00', who: ['20001'] });
    await features.tick(g.client, kst('2027-01-08', '12:00')); assert.equal(g.guild.channels.cache.get('c-chat').sent.length, 0);
});
test('할 일: 운영진만 쓰고, 맡고 끝낸 사람이 남고, 마감은 한 번만 알려요', async () => {
    const g = fakeGuild('960000000000000041'), T = load('features/staff/todo'); g.guild.member('20001'); g.guild.role('r-adm', '운영', 10, P.Administrator); g.guild.member('20002', { roles: ['r-adm'] }); const ch = g.guild.channel('c-todo', '할일'); await act(g, 'todo.save', { channelId: 'c-todo', remind: 24 });
    await act(g, 'todo.add', { text: '포스터 만들기', to: '', when: 'd3' }); const t = T.store.get(g.guild.id).items[0]; assert.equal(ch.sent.length, 1);
    assert.match(await say(g, '20001', { customId: `todo:take:${t.id}` }), /운영진만/); await as(g, '20002', { customId: `todo:take:${t.id}` }); assert.equal(T.store.get(g.guild.id).items[0].to, '20002');
    await features.tick(g.client, t.due - 25 * 3600000); assert.equal(ch.sent.length, 1); await features.tick(g.client, t.due - 3600000); await features.tick(g.client, t.due); assert.equal(ch.sent.length, 2); assert.deepEqual(ch.sent[1].allowedMentions.users, ['20002']);
    await as(g, '20002', { customId: `todo:done:${t.id}` }); assert.equal(T.store.get(g.guild.id).items[0].doneBy, '20002'); assert.match(await say(g, '20002', { customId: `todo:done:${t.id}` }), /이미 끝낸/); assert.match(await say(g, '20001', { commandName: '할일', options: { _sub: '목록' } }), /운영진만/);
    await as(g, '1', { commandName: '할일', options: { _sub: '추가', 내용: '멤버에게 맡긴 일', 담당: g.guild.members.cache.get('20001').user } }); const mine = T.store.get(g.guild.id).items[0]; await as(g, '20001', { customId: `todo:done:${mine.id}` }); assert.equal(T.store.get(g.guild.id).items.find(x => x.id === mine.id).doneBy, '20001', '맡은 사람은 끝낼 수 있어요');
});

// ── 서버 정리 ──
const snow = at => String(BigInt(at - 1420070400000) << 22n);
test('조용한 채널: 오래 글이 없는 채널만 찾고, 보관했다가 권한까지 그대로 되돌려요', async () => {
    const g = fakeGuild('960000000000000051'), Q = load('features/tidy/quietch'), now = Date.now(); g.guild.role('r-vip', '단골', 5); for (const c of g.guild.channels.cache.values()) c.lastMessageId = snow(now);
    const ch = g.guild.channel('c-old', '옛날방', { parentId: 'p1', overwrites: [['r-vip', P.SendMessages | P.ViewChannel, 0n]] }); g.guild.channel('p1', '놀이', { type: ChannelType.GuildCategory }); ch.lastMessageId = snow(now - 40 * DAY); ch.setParent = async id => { ch.parentId = id; return ch; }; g.guild.channel('c-rule', '규칙').lastMessageId = snow(now - 90 * DAY); g.guild.rulesChannelId = 'c-rule';
    assert.deepEqual(Q.quiet(g.guild).map(x => x.ch.id), ['c-old']); await act(g, 'quietch.keep', { id: 'c-old' }); const box = g.guild.channels.cache.find(c => c.name === '📦 보관함'); assert.equal(ch.parentId, box.id);
    const can = id => ch.permissionsFor(g.guild.roles.cache.get(id)).has(P.SendMessages); assert.equal(can('r-vip'), false); assert.equal(can(g.guild.id), false); assert.equal(Q.quiet(g.guild).length, 0); await assert.rejects(act(g, 'quietch.keep', { id: 'c-old' }), /이미/);
    await act(g, 'quietch.back', { id: 'c-old' }); assert.equal(ch.parentId, 'p1'); assert.equal(can('r-vip'), true); assert.equal(can(g.guild.id), true); assert.equal(Q.store.get(g.guild.id).kept.length, 0);
    await act(g, 'quietch.skip', { id: 'c-old' }); assert.equal(Q.quiet(g.guild).length, 0);
});
test('조용한 채널: 옮기지 못하면 기록도 남기지 않아요', async () => {
    const g = fakeGuild('960000000000000052'), Q = load('features/tidy/quietch'), ch = g.guild.channel('c-x', '막힌방', { fail: true }); ch.lastMessageId = snow(Date.now() - 40 * DAY); ch.setParent = async id => { ch.parentId = id; return ch; };
    await assert.rejects(act(g, 'quietch.keep', { id: 'c-x' }), /옮기지 못했어요/); assert.equal(Q.store.get(g.guild.id).kept.length, 0); assert.equal(ch.parentId, null);
});
test('빈 역할: 쓰이는 역할은 표시하고, 지우기 직전에 다시 확인하고, 다시 만들 수 있어요', async () => {
    const g = fakeGuild('960000000000000061'), R = load('features/tidy/rolesweep'), made = []; const role = (id, n, pos, perms) => { const r = g.guild.role(id, n, pos, perms); r.delete = async () => { g.guild.roles.cache.delete(id); }; return r; }; g.guild.roles.create = async o => { made.push(o); return { id: 'new' }; };
    role('r-empty', '빈역할', 3, P.ManageMessages); role('r-used', '있는역할', 4); role('r-chan', '채널역할', 5); role('r-cfg900000', '설정역할', 6); role('r-high', '높은역할', 60); g.guild.member('20001', { roles: ['r-used'] }); g.guild.channel('c-p', '권한', { overwrites: [['r-chan', P.ViewChannel, 0n]] });
    fs.writeFileSync(path.join(dir, 'some-setting.json'), '{"role":"r-cfg900000"}'); const l = await R.empties(g.guild, true), get = id => l.find(x => x.role.id === id); assert.equal(get('r-used'), undefined); assert.equal(get('r-chan').channels, 1); assert.equal(get('r-cfg900000').bot, true); assert.deepEqual([get('r-empty').bot, get('r-empty').channels], [false, 0]);
    g.guild.members.cache.get('20001').roles.cache.set('r-empty', g.guild.roles.cache.get('r-empty')); await assert.rejects(act(g, 'rolesweep.drop', { id: 'r-empty' }), /그사이/); g.guild.members.cache.get('20001').roles.cache.delete('r-empty');
    const out = await act(g, 'rolesweep.all'); assert.match(out.toast, /1개/); assert.equal(g.guild.roles.cache.has('r-empty'), false); for (const id of ['r-chan', 'r-cfg900000', 'r-high', 'r-used']) assert.ok(g.guild.roles.cache.has(id), id); assert.match(out.notes.join(), /높은역할/);
    await act(g, 'rolesweep.remake', { id: 'r-empty' }); assert.equal(made[0].name, '빈역할'); assert.equal(made[0].permissions, P.ManageMessages); assert.equal(R.store.get(g.guild.id).gone.length, 0);
    g.guild.memberCount = 99; await assert.rejects(R.empties(g.guild), /다 불러오지 못했어요/); assert.match(await info(g, 'rolesweep'), /다 불러오지 못했어요/);
});

// ── 설정 복사 ──
test('설정 복사: 두 서버 모두 어드민이어야 하고, 채널과 역할은 이름으로 잇고, 되돌릴 수 있어요', async () => {
    const a = fakeGuild('960000000000000071'), b = fakeGuild('960000000000000072', { ownerId: '1' }), c = fakeGuild('960000000000000073', { ownerId: '9' }), K = load('features/config/copycfg'), { store: bump } = load('features/promo/bump'), M = load('services/moderation'), F = load('services/fun');
    c.guild.member('1'); b.guild.name = '둘째'; c.guild.name = '남의 서버'; for (const g of [a, b, c]) { a.client.guilds.cache.set(g.guild.id, g.guild); g.client = a.client; g.guild.client = Object.assign(a.client, {}); }
    load('bots').setBots(a.client, null);
    a.guild.channel('a-bump', '홍보'); b.guild.channel('b-bump', '홍보'); a.guild.role('a-r', '알림', 3); b.guild.role('b-r', '알림', 3); a.guild.role('a-x', '없는역할', 4); await act(a, 'bump.save', { enabled: true, channelId: 'a-bump', roleId: 'a-r', points: 70 }); await act(b, 'bump.save', { message: '원래 글' });
    M.setAutoMod(a.guild.id, { enabled: true, exemptRoleIds: ['a-r', 'a-x'], ignoredChannelIds: [] }); F.setFunSettings(a.guild.id, { checkinPoints: 77 });
    assert.match(await info(a, 'copycfg'), /둘째/); assert.doesNotMatch(await info(a, 'copycfg'), /남의 서버/); await assert.rejects(act(a, 'copycfg.run', { to: c.guild.id, ops: true }), /어드민/); await assert.rejects(act(a, 'copycfg.run', { to: a.guild.id, ops: true }), /다른 서버/); await assert.rejects(act(a, 'copycfg.run', { to: b.guild.id }), /하나 이상/);
    const r = await act(a, 'copycfg.run', { to: b.guild.id, ops: true, mod: true, member: true }), s = bump.settings(b.guild.id); assert.deepEqual([s.enabled, s.channelId, s.roleId, s.points], [true, 'b-bump', 'b-r', 70]); assert.deepEqual(M.autoModSettings(b.guild.id).exemptRoleIds, ['b-r']); assert.equal(F.funSettings(b.guild.id).checkinPoints, 77); assert.match(r.notes.join('\n'), /@없는역할/); assert.doesNotMatch(r.notes.join('\n'), /복사하지 못한 것/);
    assert.match(await info(b, 'copycfg'), /되돌리기/); await act(b, 'copycfg.undo'); assert.deepEqual([bump.settings(b.guild.id).enabled, bump.settings(b.guild.id).message, M.autoModSettings(b.guild.id).enabled], [false, '원래 글', false]); await assert.rejects(async () => act(b, 'copycfg.undo'), /되돌릴/);
    for (const [k, g] of Object.entries(K.GROUPS)) assert.ok(g.parts.length, k); assert.equal(features.level['copycfg.run'], 'admin');
});
test('새 화면마다 내용이 나오고, 맡지 않은 멤버는 설정할 수 없어요', async () => {
    const g = fakeGuild('960000000000000081'); g.guild.member('20001'); for (const t of ['rating', 'transcript', 'rulequiz', 'duty', 'todo', 'quietch', 'rolesweep', 'copycfg']) assert.match(await info(g, t), /"kind":"intro"/, t);
    for (const [name, options] of [['문의만족도', { _sub: '보기' }], ['문의기록', { _sub: '찾기' }], ['규칙퀴즈', { _sub: '연습' }], ['근무표', { _sub: '보기' }], ['할일', { _sub: '목록' }], ['조용한채널', { _sub: '찾기' }], ['빈역할', {}]]) assert.match(await say(g, '20001', { commandName: name, options }), /맡은 사람|운영진만/, name);
});
