const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tempData, load, fakeGuild, fakeInteraction, textOf, P } = require('./도우미/가짜서버.cjs');
tempData('newcomers');
const { features } = load('features/index');
const DAY = 86400000;
const run = (g, event, ...args) => Promise.resolve(features.dispatch('manager', event, args));
const act = (g, name, b = {}, userId = '1', level = 'admin') => features.actions[name]({ guild: g.guild, member: g.guild.members.cache.get(userId) ?? null, userId, client: g.client, level, b });
const as = async (g, userId, o) => { const i = fakeInteraction(g.guild, g.guild.members.cache.get(userId), o); if (o.commandName) await features.commands[o.commandName].execute(i); else await features.interact(i); return i; };
const say = async (...a) => textOf((await as(...a)).last());
const show = async (g, id) => JSON.stringify((await act(g, id + '.info')).sections);

// ── 35 초대 추적 ──
const inviteGuild = async id => {
    const g = fakeGuild(id), list = new Map(); g.guild.member('20001', { username: '초대왕' }); g.guild.member('20002', { username: '둘째' });
    g.guild.invites = { fetch: async () => new Map([...list].map(([k, v]) => [k, { ...v }])) };
    g.inv = (code, inviterId, uses = 0, maxUses = 0) => list.set(code, { code, inviterId, uses, maxUses }); g.list = list;
    g.join = async (uid, code, o) => { if (code) { const v = list.get(code); v.uses++; if (v.maxUses && v.uses >= v.maxUses) list.delete(code); } const m = g.guild.member(uid, { days: 0, ...o }); await run(g, 'guildMemberAdd', m); return m; };
    return g;
};
test('초대 추적: 누구 초대로 왔는지 찾고 순위를 매겨요', async () => {
    const g = await inviteGuild('930000000000000001'); g.inv('aaa', '20001', 3); g.inv('bbb', '20002');
    await act(g, 'invites.save', { enabled: true, channelId: 'c-chat', minDays: 7 });
    await g.join('30001', 'aaa'); await g.join('30002', 'aaa'); await g.join('30003', 'bbb');
    const said = g.guild.channels.cache.get('c-chat').sent.map(textOf); assert.match(said[0], /30001[\s\S]*초대왕/); assert.equal(said.length, 3);
    assert.match(await say(g, '30001', { commandName: '초대', options: { _sub: '순위' } }), /초대왕[\s\S]*2명[\s\S]*둘째[\s\S]*1명/);
    assert.match(await say(g, '20001', { commandName: '초대', options: { _sub: '내초대' } }), /2명/);
});
test('초대 추적: 나간 사람, 막 만든 계정, 다시 들어온 사람은 순위에서 빼요', async () => {
    const g = await inviteGuild('930000000000000002'); g.inv('aaa', '20001'); await act(g, 'invites.save', { enabled: true, minDays: 7 });
    const m = await g.join('30001', 'aaa'); await g.join('30002', 'aaa', { age: 1 }); await g.join('30003', 'aaa');
    g.guild.members.cache.delete('30001'); await run(g, 'guildMemberRemove', m);
    const mine = await say(g, '20001', { commandName: '초대', options: { _sub: '내초대' } }); assert.match(mine, /1명/); assert.match(mine, /나간 사람 1명/); assert.match(mine, /새 계정 1명/);
    await g.join('30003', 'aaa'); assert.match(await say(g, '20001', { commandName: '초대', options: { _sub: '내초대' } }), /\*\*1명\*\*/);
});
test('초대 추적: 한 번만 쓰는 초대도 찾고, 한꺼번에 들어와도 헷갈리지 않아요', async () => {
    const g = await inviteGuild('930000000000000003'); g.inv('one', '20001', 0, 1); g.inv('aaa', '20002'); await act(g, 'invites.save', { enabled: true });
    await g.join('30001', 'one'); assert.match(await show(g, 'invites'), /초대왕/);
    g.list.get('aaa').uses += 2; const a = g.guild.member('30002'), b = g.guild.member('30003'); await Promise.all([run(g, 'guildMemberAdd', a), run(g, 'guildMemberAdd', b)]);
    assert.match(await say(g, '20002', { commandName: '초대', options: { _sub: '내초대' } }), /\*\*2명\*\*/);
    await g.join('30009', null); const staff = await say(g, '1', { commandName: '초대', options: { _sub: '확인', 멤버: g.guild.user('30009') } }); assert.match(staff, /알 수 없어요/);
    assert.match(await say(g, '20001', { commandName: '초대', options: { _sub: '확인', 멤버: g.guild.user('30001') } }), /관리진|권한|매니저/);
});

// ── 36 새 멤버 길잡이 ──
const guideGuild = async (id, extra = {}) => {
    const g = fakeGuild(id); g.guild.role('r-game', '게임', 2); g.guild.role('r-draw', '그림', 2); g.guild.role('r-done', '정식 멤버', 3); g.guild.channel('c-intro', '자기소개'); g.guild.member('20001', { username: '새멤버' });
    await act(g, 'onboard.save', { enabled: true, channelId: 'c-chat', rules: '서로 존중해요', roles: ['r-game', 'r-draw'], introId: 'c-intro', doneRole: 'r-done', ...extra }); return g;
};
test('길잡이: 규칙, 역할, 자기소개를 차례로 하면 역할을 줘요', async () => {
    const g = await guideGuild('930000000000000011'), m = g.guild.members.cache.get('20001'); await act(g, 'onboard.panel');
    assert.match(JSON.stringify(g.guild.channels.cache.get('c-chat').sent[0]), /onboard:start/);
    assert.match(await say(g, '20001', { customId: 'onboard:start' }), /서로 존중해요/);
    const roles = await as(g, '20001', { customId: 'onboard:agree' }); assert.match(JSON.stringify(roles.last()), /게임[\s\S]*그림/);
    await as(g, '20001', { customId: 'onboard:roles', values: ['r-game'] }); assert.ok(m.roles.cache.has('r-game')); assert.ok(!m.roles.cache.has('r-done'));
    const i = await as(g, '20001', { customId: 'onboard:intro' }); assert.equal(i.out.at(-1)[0], 'modal');
    await as(g, '20001', { customId: 'onboard:say', isModalSubmit: () => true, fields: { getTextInputValue: () => '안녕하세요' } });
    assert.match(textOf(g.guild.channels.cache.get('c-intro').sent[0]), /안녕하세요/); assert.ok(m.roles.cache.has('r-done')); assert.match(await show(g, 'onboard'), /새멤버/);
    assert.match(await say(g, '20001', { customId: 'onboard:start' }), /이미|모두/);
});
test('길잡이: 순서를 건너뛸 수 없고, 정하지 않은 역할은 받을 수 없어요', async () => {
    const g = await guideGuild('930000000000000012'), m = g.guild.members.cache.get('20001'); g.guild.role('r-x', '비밀', 2);
    await as(g, '20001', { customId: 'onboard:say', isModalSubmit: () => true, fields: { getTextInputValue: () => '안녕' } }); assert.ok(!m.roles.cache.has('r-done')); assert.equal(g.guild.channels.cache.get('c-intro').sent.length, 0);
    await as(g, '20001', { customId: 'onboard:agree' }); await as(g, '20001', { customId: 'onboard:roles', values: ['r-x'] }); assert.ok(!m.roles.cache.has('r-x'));
});
test('길잡이: 관리 권한이 있는 역할은 정할 수 없고, 나중에 권한이 생겨도 주지 않아요', async () => {
    const g = await guideGuild('930000000000000013', { roles: [], introId: '' }), m = g.guild.members.cache.get('20001'); g.guild.role('r-adm', '운영자', 4, P.ManageGuild);
    await assert.rejects(async () => act(g, 'onboard.save', { doneRole: 'r-adm' }), /자동으로 줄 수 없어요/);
    g.guild.role('r-done', '정식 멤버', 3, P.BanMembers); await as(g, '20001', { customId: 'onboard:start' }); assert.doesNotMatch(await say(g, '20001', { customId: 'onboard:agree' }), /역할을 받았어요/); assert.ok(!m.roles.cache.has('r-done'));
});

// ── 37 잠수 멤버 ──
test('잠수 멤버: 오래 조용한 사람만 모으고, 안부를 물은 뒤에만 내보내요', async () => {
    const g = fakeGuild('930000000000000021'), t0 = Date.now(), inactive = load('features/members/inactive'); g.guild.role('r-vip', '휴가', 2);
    for (const [id, o] of [['20001', {}], ['20002', {}], ['20003', { roles: ['r-vip'] }], ['20004', { noDm: true }]]) g.guild.member(id, { username: '멤버' + id.slice(-1), ...o });
    await act(g, 'inactive.save', { enabled: true, days: 30, exempt: ['r-vip'], wait: 7 });
    assert.deepEqual(inactive.quiet(g.guild, t0 + 10 * DAY).map(x => x.id), []);
    await run(g, 'messageCreate', g.guild.channels.cache.get('c-chat').message({ member: g.guild.members.cache.get('20002'), content: '안녕' }));
    inactive.store.update(g.guild.id, d => { d.since = t0 - 40 * DAY; d.seen['20001'] = t0 - 35 * DAY; });
    assert.deepEqual(inactive.quiet(g.guild, t0).map(x => x.id).sort(), ['20001', '20004']);
    await assert.rejects(async () => act(g, 'inactive.kick', {}), /안부/);
    const r = await act(g, 'inactive.greet', {}); assert.match(JSON.stringify(r), /1명/); assert.equal(g.guild.user('20001').dms.length, 1);
    inactive.store.update(g.guild.id, d => { for (const k in d.asked) d.asked[k] -= 8 * DAY; });
    await act(g, 'inactive.kick', {}); assert.ok(!g.guild.members.cache.has('20001')); assert.ok(!g.guild.members.cache.has('20004')); assert.ok(g.guild.members.cache.has('20002')); assert.ok(g.guild.members.cache.has('20003'));
});
test('잠수 멤버: 안부를 물은 뒤 다시 활동하면 내보내지 않아요', async () => {
    const g = fakeGuild('930000000000000022'), inactive = load('features/members/inactive'), now = Date.now(); g.guild.member('20001'); await act(g, 'inactive.save', { enabled: true, days: 30, wait: 7 });
    inactive.store.update(g.guild.id, d => { d.since = now - 60 * DAY; d.seen['20001'] = now - 50 * DAY; d.asked['20001'] = now - 8 * DAY; });
    await run(g, 'messageCreate', g.guild.channels.cache.get('c-chat').message({ member: g.guild.members.cache.get('20001'), content: '저 있어요' }));
    await assert.rejects(async () => act(g, 'inactive.kick', {}), /안부/); assert.ok(g.guild.members.cache.has('20001'));
});

// ── 38 부스트 선물 ──
test('부스트 감사: 부스트하면 포인트를 한 번 주고, 다달이 선물은 30일마다 줘요', async () => {
    const g = fakeGuild('930000000000000031'), { funUser } = load('services/fun'), boost = load('features/members/boost'), t0 = Date.now(), m = g.guild.member('20001', { boost: new Date(t0) }), pts = () => funUser(g.guild.id, '20001').points, base = pts();
    await run(g, 'guildMemberUpdate', { premiumSinceTimestamp: null }, m); assert.equal(pts(), base);
    await act(g, 'boost.save', { enabled: true, points: 500, monthly: 100, dm: true });
    await run(g, 'guildMemberUpdate', { premiumSinceTimestamp: null }, m); await run(g, 'guildMemberUpdate', { premiumSinceTimestamp: null }, m); assert.equal(pts(), base + 500); assert.match(textOf(g.guild.user('20001').dms[0]), /500/);
    await features.tick(g.client, t0 + 29 * DAY); assert.equal(pts(), base + 500); await features.tick(g.client, t0 + 31 * DAY); await features.tick(g.client, t0 + 32 * DAY); assert.equal(pts(), base + 600);
    assert.equal(boost.boostGift(g.guild.id), 500); assert.equal(g.guild.channels.cache.get('c-chat').sent.length, 0); assert.match(await show(g, 'boost'), /mtemplates/);
});

// ── 환영 인사 ──
const greetGuild = async (id, extra = {}) => { const g = fakeGuild(id); for (const n of ['1', '2', '3']) g.guild.member('2000' + n); await act(g, 'greet.save', { enabled: true, channelId: 'c-chat', ...extra }); g.chat = g.guild.channels.cache.get('c-chat'); g.join = async (uid, o) => { const m = g.guild.member(uid, { days: 0, ...o }); await run(g, 'guildMemberAdd', m); return m; }; g.hi = uid => { const message = [...g.chat.messages.cache.values()].at(-1); return as(g, uid, { customId: 'greet:hi', message }); }; return g; };
test('환영 인사: 꺼져 있으면 조용하고, 켜면 새 멤버만 부르고, 누른 사람이 글에 보여요', async () => {
    const off = fakeGuild('930000000000000041'); await run(off, 'guildMemberAdd', off.guild.member('30001', { days: 0 })); assert.equal(off.guild.channels.cache.get('c-chat').sent.length, 0);
    const g = await greetGuild('930000000000000042', { lines: '@everyone {server}에 {user} 님이 왔어요' }); await g.join('30001'); await g.join('30009', { bot: true });
    assert.equal(g.chat.sent.length, 1); const m = g.chat.sent[0]; assert.match(textOf(m), /테스트 서버에 <@30001> 님이 왔어요[\s\S]*인사하기/); assert.deepEqual(m.allowedMentions, { users: ['30001'], roles: [] });
    assert.match(textOf((await g.hi('20001')).last()), /<@20001> 님이 인사했어요[\s\S]*인사하기 1/); assert.match(textOf((await g.hi('20002')).last()), /<@20001>, <@20002> 님이/);
    assert.match(textOf((await g.hi('20001')).last()), /이미 인사했어요/); assert.match(textOf((await g.hi('30001')).last()), /첫인사/); assert.match(await show(g, 'greet'), /2명이 인사했어요/);
});
test('환영 인사: 역할을 기다리면 받은 뒤에 한 번만 인사하고, 오래 있던 멤버는 부르지 않아요', async () => {
    const g = await greetGuild('930000000000000043'); g.guild.role('r-ok', '인증', 2); await act(g, 'greet.save', { waitRole: 'r-ok' });
    const m = await g.join('30001'); assert.equal(g.chat.sent.length, 0); await run(g, 'guildMemberUpdate', m, m); assert.equal(g.chat.sent.length, 0);
    await m.roles.add('r-ok'); await run(g, 'guildMemberUpdate', m, m); await run(g, 'guildMemberUpdate', m, m); assert.equal(g.chat.sent.length, 1);
    const old = g.guild.members.cache.get('20001'); await old.roles.add('r-ok'); await run(g, 'guildMemberUpdate', old, old); assert.equal(g.chat.sent.length, 1);
    const gone = await g.join('30002'); await run(g, 'guildMemberRemove', gone); await gone.roles.add('r-ok'); await run(g, 'guildMemberUpdate', gone, gone); assert.equal(g.chat.sent.length, 1);
});
test('환영 인사: 한꺼번에 몰리거나 바로 다시 들어오면 대화방을 덮지 않아요', async () => {
    const g = await greetGuild('930000000000000044'); await g.join('30001'); await g.join('30001'); assert.equal(g.chat.sent.length, 1);
    await Promise.all(Array.from({ length: 9 }, (_, n) => g.join('3100' + n))); assert.equal(g.chat.sent.length, 5);
});
test('환영 인사: 모양 5가지가 모두 올라가고, 채널을 비우면 대화하는 채널을 찾아요', async () => {
    const G = load('features/members/greet'); let n = 0;
    for (const look of Object.keys(G.store.fields.look.opts)) {
        const g = await greetGuild('93000000000000005' + n++, { look }); await g.join('30001'); const s = g.chat.sent[0]; assert.match(textOf(s), /<@30001>/, look); assert.match(textOf((await g.hi('20001')).last()), /인사했어요/, look);
        if (look === 'picture') assert.equal(s.files.length, 1); if (look === 'card') assert.ok(s.embeds.length); if (look === 'question') assert.match(s.content, /첫 질문/);
        assert.match(await say(g, '1', { commandName: '환영인사', options: { _sub: '미리보기' } }), /<@1>/); assert.equal(g.chat.sent.length, 1);
    }
    const g = fakeGuild('930000000000000061'); g.guild.channel('c-n', '공지-채팅'); g.guild.channel('c-t', '💬︱수다방'); g.guild.member('20001');
    assert.match(JSON.stringify(await act(g, 'greet.save', { enabled: true })), /수다방/); assert.equal(G.store.settings(g.guild.id).channelId, 'c-t');
    assert.match(await say(g, '20001', { commandName: '환영인사', options: { _sub: '설정' } }), /맡은 사람/);
});
