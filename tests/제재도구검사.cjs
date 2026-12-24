const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tempData, load, fakeGuild, fakeInteraction, textOf, P, DAY, Collection, ChannelType } = require('./도우미/가짜서버.cjs');
tempData('sanction');
const { features } = load('features/index');
const HOUR = 3600000;
const run = (g, event, ...args) => Promise.resolve(features.dispatch('manager', event, args));
const act = (g, name, b, userId = '1', level = 'admin') => features.actions[name]({ guild: g.guild, member: g.guild.members.cache.get(userId) ?? null, userId, client: g.client, level, b });
const slash = async (g, name, options, userId = '1', o = {}) => { const i = fakeInteraction(g.guild, g.guild.members.cache.get(userId), { commandName: name, options, ...o }); await features.commands[name].execute(i); return i; };
const say = async (...a) => textOf((await slash(...a)).last());
const clock = async (t, fn) => { const old = Date.now; Date.now = () => t; try { return await fn(); } finally { Date.now = old; } };
const staff = g => { g.guild.role('r-staff', '스태프', 20, P.ManageGuild | P.BanMembers | P.KickMembers | P.ModerateMembers | P.ManageMessages | P.ManageChannels); return g.guild.member('30001', { roles: ['r-staff'], username: 'staff' }); };

// ── 26 기간 차단 ──
const Temp = load('features/sanction/tempban');
test('기간 차단: 먼저 이유와 끝나는 때를 알리고 차단한 뒤, 시간이 되면 풀어요', async () => {
    const g = fakeGuild('910000000000000001'), u = g.guild.member('20001', { username: '말썽' }).user, t0 = Date.now();
    await act(g, 'tempban.add', { userId: '20001', amount: 3, unit: 'd', reason: '도배' });
    assert.match(textOf(u.dms[0]), /도배[\s\S]*<t:\d+:F>/); assert.equal(g.of('ban').length, 1); assert.match(g.of('ban')[0][2].reason, /도배/);
    assert.match(JSON.stringify((await act(g, 'tempban.info', {})).sections), /말썽/);
    await features.tick(g.client, t0 + 3 * DAY - HOUR); assert.equal(g.of('unban').length, 0);
    await features.tick(g.client, t0 + 3 * DAY + 5000); assert.deepEqual(g.of('unban').map(x => x[1]), ['20001']); assert.deepEqual(Object.keys(Temp.store.get(g.guild.id).bans), []);
    await features.tick(g.client, t0 + 4 * DAY); assert.equal(g.of('unban').length, 1);
});
test('기간 차단: 서버에 없는 사람도 되고, 이미 차단한 사람은 기간만 정하고, 다른 곳에서 풀면 기록도 지워요', async () => {
    const g = fakeGuild('910000000000000002'), t0 = Date.now();
    await act(g, 'tempban.add', { userId: '20002', amount: 5, unit: 'h', reason: '' }); assert.equal(g.of('ban').length, 1);
    await g.guild.members.ban('20003', { reason: '예전 차단' }); g.clear(); await act(g, 'tempban.add', { userId: '20003', amount: 1, unit: 'd', reason: '' }); assert.equal(g.of('ban').length, 0);
    await run(g, 'guildBanRemove', { guild: g.guild, user: { id: '20003' } }); assert.deepEqual(Object.keys(Temp.store.get(g.guild.id).bans), ['20002']);
    // 봇이 꺼진 사이 누가 풀었으면 그냥 끝난 것으로 봐요
    g.guild.bans.cache.delete('20002'); await features.tick(g.client, t0 + 6 * HOUR); assert.deepEqual(Object.keys(Temp.store.get(g.guild.id).bans), []);
});
test('기간 차단: 풀지 못하면 이유를 보여 주고 다시 해 봐요', async () => {
    const g = fakeGuild('910000000000000003'), t0 = Date.now(), real = g.guild.members.unban;
    await act(g, 'tempban.add', { userId: '20004', amount: 1, unit: 'h', reason: '' });
    g.guild.members.unban = async () => { throw Object.assign(new Error('Missing Permissions'), { code: 50013 }); };
    await features.tick(g.client, t0 + HOUR + 1000); assert.match(JSON.stringify((await act(g, 'tempban.info', {})).sections), /권한/);
    g.guild.members.unban = real; await features.tick(g.client, t0 + HOUR + 60000); assert.equal(g.of('unban').length, 0, '바로 다시 하지 않고 조금 기다려요'); await features.tick(g.client, t0 + HOUR + 6 * 60000); assert.equal(g.of('unban').length, 1);
});
test('기간 차단: 권한과 역할 순서를 지키고, 틀린 값은 막아요', async () => {
    const g = fakeGuild('910000000000000004'); staff(g); g.guild.role('r-mgr', '매니저', 19, P.ManageGuild); g.guild.member('30002', { roles: ['r-mgr'] }); g.guild.member('30003', { roles: ['r-staff'] }); g.guild.member('20005');
    const add = (userId, by, o = {}) => act(g, 'tempban.add', { userId, amount: 1, unit: 'd', reason: '', ...o }, by);
    await assert.rejects(add('20005', '30002'), /멤버 차단/); await assert.rejects(add('30003', '30001'), /나보다 높거나 같은/); await assert.rejects(add('1', '30001'), /서버 주인/); await assert.rejects(add('30001', '30001'), /나 자신/); await assert.rejects(add('2', '1'), /봇/);
    await assert.rejects(add('20005', '1', { amount: 0 }), /1~/); await assert.rejects(add('20005', '1', { amount: 400 }), /365/); await assert.rejects(add('', '1'), /골라/); assert.equal(g.of('ban').length, 0);
    await add('20005', '30001'); assert.equal(g.of('ban').length, 1);
});
test('/기간차단: 걸기, 목록, 풀기, 기간 바꾸기', async () => {
    const g = fakeGuild('910000000000000005'), u = g.guild.member('20006', { username: '말썽' }).user, t0 = Date.now();
    assert.match(await say(g, '기간차단', { _sub: '걸기', 유저: u, 기간: '아무거나' }), /7일/);
    assert.match(await say(g, '기간차단', { _sub: '걸기', 유저: u, 기간: '2일', 사유: '욕설' }), /말썽[\s\S]*욕설/); assert.equal(g.of('ban').length, 1);
    assert.match(await say(g, '기간차단', { _sub: '목록' }), /말썽/);
    await act(g, 'tempban.change', { userId: '20006', amount: 10, unit: 'd' }); await features.tick(g.client, t0 + 3 * DAY); assert.equal(g.of('unban').length, 0);
    assert.match(await say(g, '기간차단', { _sub: '풀기', 유저: u }), /풀었어요/); assert.equal(g.of('unban').length, 1); assert.match(await say(g, '기간차단', { _sub: '풀기', 유저: u }), /기간 차단 중이 아니에요/); assert.match(await say(g, '기간차단', { _sub: '목록' }), /없어요/);
    // 들어올 주소를 켜면 DM에 함께 보내요
    await act(g, 'tempban.save', { invite: true }); const w = g.guild.member('20007').user; await act(g, 'tempban.add', { userId: '20007', amount: 1, unit: 'd', reason: '' }); assert.match(textOf(w.dms[0]), /discord\.gg/); assert.deepEqual(g.of('invite')[0][2].maxUses, 1);
});

// ── 27 제재 기준표 ──
const Table = load('features/sanction/sanction'), Mod = load('services/moderation');
const rule = (name, s1, s2 = '', s3 = '', s4 = '', days = 90) => ({ name, desc: '', days, s1, s2, s3, s4 });
test('기준표: 같은 규칙을 어길수록 정해 둔 다음 제재가 나가요', async () => {
    const g = fakeGuild('910000000000000011'), m = g.guild.member('20101', { username: '말썽' }), t0 = Date.now(); m.kickable; staff(g);
    await act(g, 'sanction.save', { rules: [rule('도배', 'warn', 't60', 'b7'), rule('욕설', 't10', 'kick', '', '', 30)] });
    const give = (r, by = '1') => act(g, 'sanction.give', { userId: '20101', rule: r, memo: '채팅방 도배' }, by);
    await give('도배', '30001'); assert.equal(Mod.warningsOf(g.guild.id, '20101').length, 1); assert.equal(Mod.warningsOf(g.guild.id, '20101')[0].moderatorId, '30001');
    await give('도배'); assert.equal(g.of('timeout').at(-1)[2], 60 * 60000); assert.match(textOf(m.user.dms.at(-1)), /도배[\s\S]*2번째[\s\S]*1시간 타임아웃/);
    await give('욕설'); assert.equal(g.of('timeout').at(-1)[2], 10 * 60000, '규칙마다 따로 세요');
    await give('도배'); assert.equal(g.of('ban').length, 1); assert.ok(Temp.store.get(g.guild.id).bans['20101'], '기간 차단은 저절로 풀려요');
    const log = Table.store.get(g.guild.id).log; assert.deepEqual(log.map(x => [x.rule, x.n, x.step]), [['도배', 3, 'b7'], ['욕설', 1, 't10'], ['도배', 2, 't60'], ['도배', 1, 'warn']]);
    // 마지막 단계 다음부터는 마지막 제재를 되풀이하고, 기간이 지난 것은 세지 않아요
    assert.equal(Table.nextStep(g.guild.id, '20101', '도배').key, 'b7'); assert.equal(Table.nextStep(g.guild.id, '20101', '도배', t0 + 91 * DAY).key, 'warn'); assert.equal(Table.nextStep(g.guild.id, '20101', '욕설', t0 + 31 * DAY).n, 1);
});
test('기준표: 미리 보기, 되돌리기, 권한', async () => {
    const g = fakeGuild('910000000000000012'), m = g.guild.member('20102', { username: '말썽' }); g.guild.role('r-lite', '도우미', 10, P.ManageGuild | P.ModerateMembers); g.guild.member('30011', { roles: ['r-lite'] }); g.guild.member('20103');
    await act(g, 'sanction.save', { rules: [rule('도배', 't60', 'ban'), rule('광고', 'warn')] });
    assert.match(JSON.stringify((await act(g, 'sanction.preview', { userId: '20102', rule: '도배' })).show), /1번째[\s\S]*1시간 타임아웃/); assert.equal(g.of('timeout').length, 0);
    await act(g, 'sanction.give', { userId: '20102', rule: '도배', memo: '' }, '30011'); assert.ok(m.isCommunicationDisabled());
    await assert.rejects(act(g, 'sanction.give', { userId: '20102', rule: '도배', memo: '' }, '30011'), /멤버 차단/, '다음 제재가 차단이면 차단 권한이 있어야 해요'); assert.equal(Table.store.get(g.guild.id).log.length, 1);
    await act(g, 'sanction.undo', { id: Table.store.get(g.guild.id).log[0].id }); assert.ok(!m.isCommunicationDisabled()); assert.equal(Table.nextStep(g.guild.id, '20102', '도배').n, 1, '되돌린 것은 세지 않아요'); await assert.rejects(act(g, 'sanction.undo', { id: Table.store.get(g.guild.id).log[0].id }), /이미/);
    await act(g, 'sanction.give', { userId: '20102', rule: '광고', memo: '' }); assert.equal(Mod.warningsOf(g.guild.id, '20102').length, 1); await act(g, 'sanction.undo', { id: Table.store.get(g.guild.id).log[0].id }); assert.equal(Mod.warningsOf(g.guild.id, '20102').length, 0);
    await assert.rejects(act(g, 'sanction.give', { userId: '20102', rule: '없는 규칙' }), /규칙/);
    // 못 하면 기록하지 않아요
    g.guild.role('r-adm', '어드민', 30, P.Administrator); g.guild.member('30012', { roles: ['r-adm'] }); await assert.rejects(act(g, 'sanction.give', { userId: '30012', rule: '도배' }), /관리자 권한/); assert.equal(Table.store.get(g.guild.id).log.length, 2);
    for (const [r, why] of [[[rule('도배', 't60'), rule('도배', 'warn')], /같은 이름/], [[rule('', 'warn')], /규칙 이름/], [[rule('가', '')], /첫 번째/]]) await assert.rejects(act(g, 'sanction.save', { rules: r }), why);
});
test('기준표: 표를 올리고, 규칙을 바꾸면 올린 표도 바뀌어요', async () => {
    const g = fakeGuild('910000000000000013'); assert.ok(Table.store.settings(g.guild.id).rules.length >= 4, '처음부터 쓸 만한 규칙이 들어 있어요');
    await act(g, 'sanction.post', { channelId: 'c-game' }); const m = g.guild.channels.cache.get('c-game').sent[0]; assert.match(textOf(m), /욕설[\s\S]*1번째/);
    await act(g, 'sanction.save', { rules: [rule('도배', 'warn', 'kick')] }); assert.match(textOf(g.of('edit').at(-1)[3]), /도배[\s\S]*추방/); await act(g, 'sanction.post', { channelId: 'c-game' }); assert.equal(g.guild.channels.cache.get('c-game').sent.length, 2, '다시 올리면 새 글로 올려요'); assert.equal(g.of('delete').length, 1, '예전 표는 지워요');
});
test('/제재: 규칙을 고를 때 무슨 제재인지 보여 주고, 기록과 취소도 돼요', async () => {
    const g = fakeGuild('910000000000000014'), u = g.guild.member('20104', { username: '말썽' }).user; await act(g, 'sanction.save', { rules: [rule('도배·광고', 't60', 'b3'), rule('욕설', 'warn')] });
    const auto = async o => { const i = fakeInteraction(g.guild, g.guild.members.cache.get('1'), { isAutocomplete: () => true, commandName: '제재', options: o }); await features.interact(i); return i.last(); };
    assert.deepEqual(await auto({ _sub: '주기', _focus: '규칙', 규칙: '', 유저: '20104' }), [{ name: '도배·광고 · 이번이 1번째, 1시간 타임아웃', value: '도배·광고' }, { name: '욕설 · 이번이 1번째, 경고', value: '욕설' }]);
    assert.match(await say(g, '제재', { _sub: '주기', 유저: u, 규칙: '도배·광고', 메모: '광고 3번' }), /말썽[\s\S]*1시간 타임아웃/);
    assert.match((await auto({ _sub: '주기', _focus: '규칙', 규칙: '도배', 유저: '20104' }))[0].name, /2번째, 3일 차단/);
    assert.match(await say(g, '제재', { _sub: '기록', 유저: u }), /도배·광고[\s\S]*광고 3번/); assert.match(await say(g, '제재', { _sub: '기준표' }), /1번째 1시간 타임아웃/);
    assert.match(await say(g, '제재', { _sub: '취소', 유저: u }), /되돌렸어요/); assert.match(await say(g, '제재', { _sub: '취소', 유저: u }), /없어요/);
});
test('기준표: 멤버를 우클릭해서 규칙을 고르고 메모를 적어요', async () => {
    const g = fakeGuild('910000000000000015'), t = g.guild.member('20105', { username: '말썽' }), me = g.guild.members.cache.get('1'); await act(g, 'sanction.save', { rules: [rule('도배', 't60')] });
    const menu = fakeInteraction(g.guild, me, { isContextMenuCommand: () => true, commandName: '기준표로 제재', targetUser: t.user, targetId: '20105' }); assert.equal(await features.interact(menu), true); assert.match(textOf(menu.last()), /말썽/);
    const pick = fakeInteraction(g.guild, me, { customId: 'sanction:pick:20105', values: ['도배'], isAnySelectMenu: () => true, isStringSelectMenu: () => true }); await features.interact(pick); const modal = pick.last(); assert.match(modal.custom_id, /^sanction:give:20105:/);
    const done = fakeInteraction(g.guild, me, { customId: modal.custom_id, isModalSubmit: () => true, fields: { getTextInputValue: () => '계속 도배해요' } }); await features.interact(done); assert.match(textOf(done.last()), /1시간 타임아웃/); assert.equal(Table.store.get(g.guild.id).log[0].memo, '계속 도배해요');
    const no = fakeInteraction(g.guild, g.guild.member('20106'), { isContextMenuCommand: () => true, commandName: '기준표로 제재', targetUser: t.user, targetId: '20105' }); await features.interact(no); assert.match(textOf(no.last()), /매니저/);
});

// ── 30 채널 잠금 ──
const Lock = load('features/sanction/chlock');
const can = (g, ch, ...who) => who.map(x => g.guild.channels.cache.get(ch).permissionsFor(g.guild.members.cache.get(x)).has(P.SendMessages));
const lockRoom = id => {
    const g = fakeGuild(id); staff(g); g.guild.member('20201'); g.guild.role('r-vip', 'VIP', 5); g.guild.member('20202', { roles: ['r-vip'] }); g.guild.role('r-mute', '채금', 6, 0n);
    const ch = g.guild.channel('c-lock', '잠글방', { overwrites: [['r-vip', P.SendMessages | P.ViewChannel, 0n], ['r-mute', 0n, P.AddReactions]] }); return { g, ch };
};
test('채널 잠금: 잠그면 관리진만 쓰고, 풀면 원래 권한 그대로 돌아가요', async () => {
    const { g, ch } = lockRoom('910000000000000021'), who = ['20201', '20202', '30001', '2'], before = JSON.stringify([...ch.permissionOverwrites.cache.values()].map(o => [o.id, String(o.allow.bitfield), String(o.deny.bitfield)]));
    await act(g, 'chlock.lock', { channelId: 'c-lock', minutes: 0, reason: '싸움이 나서' }); assert.deepEqual(can(g, 'c-lock', ...who), [false, false, true, true]);
    assert.match(textOf(ch.sent[0]), /잠갔어요[\s\S]*싸움이 나서/); assert.ok(ch.permissionOverwrites.cache.get('r-vip').allow.has(P.ViewChannel), '다른 권한은 그대로');
    await assert.rejects(act(g, 'chlock.lock', { channelId: 'c-lock', minutes: 0, reason: '' }), /이미/); await features.tick(g.client, Date.now() + 30 * DAY); assert.equal(can(g, 'c-lock', '20201')[0], false, '시간을 안 정하면 직접 풀 때까지예요');
    await act(g, 'chlock.unlock', { channelId: 'c-lock' }); assert.deepEqual(can(g, 'c-lock', ...who), [true, true, true, true]); assert.equal(JSON.stringify([...ch.permissionOverwrites.cache.values()].map(o => [o.id, String(o.allow.bitfield), String(o.deny.bitfield)])), before);
    await assert.rejects(act(g, 'chlock.unlock', { channelId: 'c-lock' }), /잠근 채널이 아니에요/);
});
test('채널 잠금: 시간이 되면 저절로 풀고, 그사이 직접 바꾼 권한은 건드리지 않아요', async () => {
    const { g, ch } = lockRoom('910000000000000022'), t0 = Date.now(); await act(g, 'chlock.lock', { channelId: 'c-lock', minutes: 30, reason: '' });
    await ch.permissionOverwrites.edit('r-vip', { SendMessages: false }); await features.tick(g.client, t0 + 29 * 60000); assert.equal(can(g, 'c-lock', '20201')[0], false);
    await features.tick(g.client, t0 + 31 * 60000); assert.deepEqual(can(g, 'c-lock', '20201', '20202'), [true, false], 'VIP 권한은 관리진이 바꾼 그대로예요'); assert.match(textOf(ch.sent.at(-1)), /다시 열/); assert.deepEqual(Lock.store.get(g.guild.id).locks, {});
});
test('채널 잠금: 봇이 바꿀 수 없으면 기록하지 않고 알려 주고, 채널이 지워지면 잊어요', async () => {
    const { g } = lockRoom('910000000000000023'); g.guild.channel('c-no', '못 바꾸는 방', { fail: true }); await assert.rejects(act(g, 'chlock.lock', { channelId: 'c-no', minutes: 0, reason: '' }), e => e.code === 50013); assert.deepEqual(Lock.store.get(g.guild.id).locks, {});
    await act(g, 'chlock.lock', { channelId: 'c-lock', minutes: 0, reason: '' }); g.guild.channels.cache.delete('c-lock'); await features.tick(g.client, Date.now()); assert.deepEqual(Lock.store.get(g.guild.id).locks, {});
    g.guild.role('r-lite', '도우미', 10, P.ManageGuild); g.guild.member('30021', { roles: ['r-lite'] }); await assert.rejects(act(g, 'chlock.lock', { channelId: 'c-chat', minutes: 0, reason: '' }, '30021'), /채널 관리/);
});
test('자동 느린 모드: 채팅이 너무 빠르면 켜고, 잠잠해지면 풀어요', async () => {
    const g = fakeGuild('910000000000000024'), ch = g.guild.channels.cache.get('c-chat'); g.guild.member('20211'); let t = Date.now();
    const talk = (n, gap, id = 'c-chat') => { for (let k = 0; k < n; k++) { t += gap; clock(t, () => run(g, 'messageCreate', g.guild.channels.cache.get(id).message({ member: g.guild.members.cache.get('20211'), content: '하이' }))); } return new Promise(r => setImmediate(r)); };
    await talk(10, 200); assert.equal(ch.rateLimitPerUser, 0, '처음에는 꺼져 있어요'); await act(g, 'chlock.save', { enabled: true, msgs: 8, secs: 10, slow: 5, calm: 10 });
    await talk(7, 1500); await talk(7, 1500); assert.equal(ch.rateLimitPerUser, 0, '느긋한 채팅'); t += 60000; await talk(8, 500); assert.equal(ch.rateLimitPerUser, 5); assert.match(ch.sent[0].content, /느린 모드/);
    t += 5 * 60000; await talk(8, 500); await features.tick(g.client, t + 9 * 60000); assert.equal(ch.rateLimitPerUser, 5, '다시 빨라지면 그때부터 세요'); await features.tick(g.client, t + 11 * 60000); assert.equal(ch.rateLimitPerUser, 0);
    t += 60 * 60000; await talk(8, 500); assert.equal(ch.rateLimitPerUser, 5); await act(g, 'chlock.save', { enabled: false }); assert.equal(ch.rateLimitPerUser, 0, '끄면 바로 풀어요');
    await act(g, 'chlock.save', { enabled: true, ignored: ['c-game'] }); await talk(9, 300, 'c-game'); assert.equal(g.guild.channels.cache.get('c-game').rateLimitPerUser, 0);
});
test('/채널잠금: 잠그기, 목록, 풀기, 자동', async () => {
    const { g, ch } = lockRoom('910000000000000025'), here = { channel: ch, channelId: 'c-lock' };
    assert.match(await say(g, '채널잠금', { _sub: '잠그기', 시간: '10분', 사유: '정리 중' }, '1', here), /잠갔어요/); assert.equal(can(g, 'c-lock', '20201')[0], false); assert.match(await say(g, '채널잠금', { _sub: '목록' }), /c-lock[\s\S]*정리 중/);
    assert.match(await say(g, '채널잠금', { _sub: '풀기', 채널: { id: 'c-lock' } }), /열었어요/); assert.equal(can(g, 'c-lock', '20201')[0], true); assert.match(await say(g, '채널잠금', { _sub: '잠그기', 시간: '언젠가' }, '1', here), /10분/);
    assert.match(await say(g, '채널잠금', { _sub: '자동', 사용: true, 느린모드: 7 }), /저장했어요/); assert.equal(Lock.store.settings(g.guild.id).slow, 7);
});
