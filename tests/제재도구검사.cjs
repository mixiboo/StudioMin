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

// ── 29 골라 지우기 ──
const Pick = load('features/sanction/pick');
const messy = id => {
    const g = fakeGuild(id), ch = g.guild.channels.cache.get('c-chat'); staff(g); const a = g.guild.member('20301', { username: 'spam', globalName: '광고쟁이' }), b = g.guild.member('20302'), bot = g.guild.member('20303', { bot: true });
    const say1 = (m, content, o = {}) => ch.message({ member: m, content, ...o }), pic = { attachments: new Collection([['1', { id: '1', url: 'x' }]]) };
    const made = { old: say1(a, 'https://old.example', { createdTimestamp: Date.now() - 20 * DAY }), link: say1(a, '여기 HTTPS://ad.example 광고'), pin: say1(a, 'https://pin.example 광고', { pinned: true }), pic: say1(a, '', pic), pic2: say1(b, '내 사진', pic), inv: say1(b, 'discord.gg/abcd 놀러 와'), at: say1(b, '<@20301> 안녕'), all: say1(b, '@everyone 모여'), bot: say1(bot, '출석했어요'), talk: say1(b, '그냥 이야기') };
    return { g, ch, made, left: () => Object.keys(made).filter(k => ch.messages.cache.has(made[k].id)) };
};
const pickRun = async (m, b, userId = '1') => { const r = await act(m.g, 'pick.find', { channelId: 'c-chat', scan: 200, ...b }, userId), go = r.show[0].buttons?.[0]; return { r, text: r.show[0].text, done: go ? await act(m.g, go.action, go.data, userId) : null }; };
test('골라 지우기: 먼저 몇 개인지 보여 주고, 고른 것만 지워요', async () => {
    const m = messy('910000000000000031'), found = await act(m.g, 'pick.find', { channelId: 'c-chat', kind: 'link', scan: 200 }); assert.equal(m.left().length, 10, '찾기만 하고 지우지 않아요');
    assert.match(found.title, /1개/); assert.match(found.show[0].text, /ad\[?\.\]?example/); assert.match(found.show[0].text, /14일/); const go = found.show[0].buttons[0]; assert.match(go.label, /1개 지우기/);
    await act(m.g, go.action, go.data); assert.deepEqual(m.left(), ['old', 'pin', 'pic', 'pic2', 'inv', 'at', 'all', 'bot', 'talk'], '고정한 글과 14일 지난 글은 남겨요'); await assert.rejects(act(m.g, go.action, go.data), /다시 찾아/);
    assert.equal(Pick.store.get(m.g.guild.id).log[0].count, 1);
});
test('골라 지우기: 사람, 종류, 단어를 함께 고르면 모두 맞는 것만 지워요', async () => {
    let m = messy('910000000000000032'); await pickRun(m, { userId: '20301', kind: 'file' }); assert.deepEqual(m.left().filter(k => k.startsWith('pic')), ['pic2']);
    await pickRun(m, { kind: 'invite' }); assert.ok(!m.left().includes('inv')); await pickRun(m, { kind: 'mention' }); assert.ok(!m.left().includes('at') && !m.left().includes('all')); await pickRun(m, { kind: 'bot' }); assert.ok(!m.left().includes('bot'));
    await pickRun(m, { word: '이야기' }); assert.deepEqual(m.left(), ['old', 'link', 'pin', 'pic2']); assert.match((await act(m.g, 'pick.find', { channelId: 'c-chat', word: '없는말', scan: 200 })).show[0].text, /없어요/);
    await assert.rejects(act(m.g, 'pick.find', { channelId: 'c-chat', scan: 200 }), /메시지삭제/);
});
test('골라 지우기: 많아도 100개씩 나눠 지우고, 살펴볼 개수를 지켜요', async () => {
    const g = fakeGuild('910000000000000033'), ch = g.guild.channels.cache.get('c-chat'), a = g.guild.member('20301'); for (let k = 0; k < 450; k++) ch.message({ member: a, content: '도배 ' + k });
    const f = await act(g, 'pick.find', { channelId: 'c-chat', userId: '20301', scan: 250 }), b = f.show[0].buttons[0]; assert.match(b.label, /250개/); await act(g, b.action, b.data);
    assert.deepEqual(g.of('bulkDelete').map(x => x[2].length), [100, 100, 50]); assert.equal(ch.messages.cache.size, 200); assert.ok([...ch.messages.cache.values()].every(m => Number(m.content.slice(3)) < 200), '최근 것부터 지워요');
});
test('골라 지우기: 그 채널의 메시지 관리 권한이 있어야 하고, 찾은 사람만 지울 수 있어요', async () => {
    const m = messy('910000000000000034'), { g } = m; g.guild.role('r-mod', '도우미', 10, P.ManageMessages | P.ManageGuild); g.guild.member('30031', { roles: ['r-mod'] }); g.guild.channel('c-secret', '비밀', { overwrites: [[g.guild.id, 0n, P.ViewChannel]] });
    await assert.rejects(act(g, 'pick.find', { channelId: 'c-secret', word: '가', scan: 50 }, '30031'), /메시지 관리/); const f = await act(g, 'pick.find', { channelId: 'c-chat', kind: 'link', scan: 50 }, '30031'), b = f.show[0].buttons[0];
    await assert.rejects(act(g, b.action, b.data, '30001'), /다시 찾아/); await act(g, b.action, b.data, '30031'); assert.ok(!m.left().includes('link'));
});
test('/골라지우기: 찾은 것을 보여 주고 버튼을 누르면 지워요', async () => {
    const m = messy('910000000000000035'), i = await slash(m.g, '골라지우기', { 유저: { id: '20301' }, 종류: 'link' }), row = i.last().components[0].toJSON(); assert.match(textOf(i.last()), /1개를 찾았어요/); assert.equal(m.left().length, 10);
    const press = async id => { const b = fakeInteraction(m.g.guild, m.g.guild.members.cache.get('1'), { customId: id, isButton: () => true }); assert.equal(await features.interact(b), true); return textOf(b.last()); };
    assert.match(await press(row.components[0].custom_id), /1개를 지웠어요/); assert.ok(!m.left().includes('link')); assert.match(await press(row.components[1].custom_id), /그대로/);
    assert.match(await say(m.g, '골라지우기', {}), /메시지삭제/);
});

// ── 28 이의 제기 ──
const Appeal = load('features/sanction/appeal'), { withNotice } = load('services/sanctionNotice');
const linkIn = dm => (dm?.components ?? []).flatMap(r => (r.toJSON?.() ?? r).components).find(x => x.url?.includes('/appeal?'))?.url ?? String(dm?.content ?? '').match(/https:\/\/\S+\/appeal\?t=[\w-]+/)?.[0];
const tokenOf = dm => new URL(linkIn(dm)).searchParams.get('t');
const court = async (id, o = {}) => {
    const g = fakeGuild(id); staff(g); const m = g.guild.member('20401', { username: 'dana', globalName: '단아' }), on = await act(g, 'appeal.save', { enabled: true, ...o });
    return { g, m, on, dms: m.user.dms, room: g.guild.channels.cache.find(c => c.name === '📨이의제기'), view: t => Appeal.viewAppeal(g.client, t ?? tokenOf(m.user.dms.at(-1))), send: (text, t) => Appeal.sendAppeal(g.client, t ?? tokenOf(m.user.dms.at(-1)), text) };
};
const web = (g, name, b, userId = '30001') => load('web/api').actions[name]({ cfg: { adminIds: new Set() }, client: g.client, guild: g.guild, member: g.guild.members.cache.get(userId), userId, level: 'manager', b });
const old = async (g, file, name, options, userId = '30001') => { const i = fakeInteraction(g.guild, g.guild.members.cache.get(userId), { commandName: name, options }); await load(`commands/moderation/${file}`).execute(i); return i; };
const press = async (g, customId, userId = '30001', extra = {}) => { const i = fakeInteraction(g.guild, g.guild.members.cache.get(userId), { customId, isButton: () => true, ...extra }); assert.equal(await features.interact(i), true); return i; };
/** 관리진 카드의 버튼을 누르고, 뜬 창에 답장을 적어서 보내요 */
const judge = async (x, yes, reply = '', userId = '30001') => {
    const ids = x.room.sent.at(-1).components[0].toJSON().components.map(c => c.custom_id), i = await press(x.g, ids[yes ? 0 : 1], userId), form = i.last(); if (!form.custom_id) return i;
    return press(x.g, form.custom_id, userId, { isButton: () => false, isModalSubmit: () => true, fields: { getTextInputValue: () => reply } });
};
test('이의 제기: 꺼 두면 지금까지와 똑같고, 켜면 제재하기 전에 이유와 주소를 DM으로 보내요', async () => {
    const off = fakeGuild('910000000000000041'); staff(off); const quiet = off.guild.member('20402'); await old(off, 'kick', '킥', { 유저: { id: '20402', tag: 'x' }, 사유: '도배' }); assert.equal(quiet.user.dms.length, 0); assert.equal(off.of('kick').length, 1);
    const x = await court('910000000000000042'); assert.match(x.on.notes.join(), /📨이의제기/); assert.ok(x.room);
    await old(x.g, 'timeout', '타임아웃', { _sub: '걸기', 유저: { id: '20401' }, 시간: '1시간', 사유: '욕설' }); assert.equal(x.dms.length, 1); assert.match(textOf(x.dms[0]), /타임아웃[\s\S]*욕설/); assert.doesNotMatch(textOf(x.dms[0]), /staff|30001/, '누가 처리했는지는 알리지 않아요'); assert.match(linkIn(x.dms[0]), /^https:\/\/bot\.example\.com\/appeal\?t=[\w-]{32,}$/);
    await web(x.g, 'member.timeout', { userId: '20401', minutes: 5, reason: '또 욕설' }); assert.match(textOf(x.dms[1]), /또 욕설/); await web(x.g, 'member.timeout', { userId: '20401', minutes: 0 }); assert.equal(x.dms.length, 2, '풀 때는 보내지 않아요');
    const order = []; x.m.user.send = async d => { order.push('dm'); x.dms.push(d); }; for (const [k, fn] of [['kick', () => old(x.g, 'kick', '킥', { 유저: { id: '20401', tag: 'x' }, 사유: '광고' })], ['ban', () => old(x.g, 'ban', '밴', { 유저: { id: '20401', tag: 'x' }, 사유: '광고' })]]) { x.g.guild.members.cache.set('20401', x.m); order.length = 0; const real = k === 'kick' ? x.m.kick : x.g.guild.members.ban; const spy = async (...a) => { order.push(k); return real(...a); }; if (k === 'kick') x.m.kick = spy; else x.g.guild.members.ban = spy; await fn(); assert.deepEqual(order, ['dm', k]); }
    assert.equal(new Set(x.dms.map(linkIn)).size, 4, '제재마다 주소가 달라요');
});
test('이의 제기: 경고 DM에 주소를 덧붙이고, DM은 한 번만 보내요', async () => {
    const x = await court('910000000000000043'); Mod.setAutoMod('910000000000000043', { dmNotice: true }); await Mod.addWarning(x.m, '도배', '30001'); assert.equal(x.dms.length, 1); assert.ok(linkIn(x.dms[0])); assert.match(textOf(x.dms[0]), /도배/);
    await act(x.g, 'sanction.give', { userId: '20401', rule: '도배·광고', memo: '' }, '30001'); assert.equal(x.dms.length, 2); assert.ok(linkIn(x.dms[1])); assert.match(textOf(x.dms[1]), /도배·광고/);
    await Mod.addWarning(x.m, '세 번째 도배', '30001'); assert.equal(x.dms.length, 3); assert.match(textOf(x.dms[2]), /3회 쌓여[\s\S]*appeal\?t=/, '경고가 쌓여 나간 타임아웃도 낼 수 있어요');
    const n = x.g.guild.member('20405'); await act(x.g, 'appeal.save', { warns: false }); await Mod.addWarning(n, '도배', '30001'); assert.equal(n.user.dms.length, 1); assert.equal(linkIn(n.user.dms[0]), undefined, '경고는 받지 않기로 하면 주소를 붙이지 않아요');
});
test('이의 제기: 페이지에는 필요한 것만 보여 주고, 한 번만 낼 수 있어요', async () => {
    const x = await court('910000000000000044', { guide: '하루 안에 답해요' }); await web(x.g, 'member.timeout', { userId: '20401', minutes: 60, reason: '욕설' }); const v = x.view();
    assert.equal(v.state, 'open'); assert.equal(v.server.name, '테스트 서버'); assert.match(v.kind, /타임아웃/); assert.equal(v.reason, '욕설'); assert.equal(v.guide, '하루 안에 답해요'); assert.ok(v.deadline > Date.now() + 13 * DAY); assert.doesNotMatch(JSON.stringify(v), /30001|staff|20401/);
    assert.equal(x.view('없는주소'), null); assert.equal(x.view(''), null); assert.equal(x.view(undefined + 'x'), null);
    await assert.rejects(x.send('짧아'), /10/); await assert.rejects(x.send('가'.repeat(1001)), /1,?000/); await x.send('  제가 한 게 아니에요. 확인해 주세요.  '); assert.equal(x.view().state, 'sent'); assert.equal(x.view().text, '제가 한 게 아니에요. 확인해 주세요.');
    const card = textOf(x.room.sent[0]); for (const w of ['단아', '타임아웃', '욕설', '제가 한 게 아니에요']) assert.ok(card.includes(w), w); await assert.rejects(x.send('한 번 더 보낼게요. 봐 주세요.'), /이미/); assert.equal(x.room.sent.length, 1);
});
test('이의 제기: 받아들이면 제재를 풀고, 결과를 페이지와 DM으로 알려요', async () => {
    const x = await court('910000000000000045'); await web(x.g, 'member.timeout', { userId: '20401', minutes: 60, reason: '욕설' }); await x.send('제가 한 게 아니에요. 확인해 주세요.'); const t = tokenOf(x.dms[0]);
    await judge(x, true, '확인했어요. 미안해요.'); assert.equal(x.m.isCommunicationDisabled(), false); assert.equal(x.view(t).state, 'accepted'); assert.equal(x.view(t).reply, '확인했어요. 미안해요.'); assert.match(textOf(x.dms.at(-1)), /받아들였어요[\s\S]*미안해요/);
    const edit = x.g.of('edit').at(-1)[3]; assert.match(textOf(edit), /받아들임/); assert.ok(!JSON.stringify(edit.components.map(c => c.toJSON())).includes('appeal:'), '처리한 카드에는 버튼이 없어요'); assert.match(textOf((await judge(x, false)).last()), /이미/);
});
test('이의 제기: 경고는 그 경고만, 차단은 차단을 풀고 초대 주소를 줘요', async () => {
    const x = await court('910000000000000046'); await Mod.addWarning(x.m, '첫째', '30001'); await Mod.addWarning(x.m, '둘째', '30001'); await x.send('첫째 경고는 잘못된 것 같아요.', tokenOf(x.dms[0])); await judge(x, true); assert.deepEqual(Mod.warningsOf(x.g.guild.id, '20401').map(w => w.reason), ['둘째']);
    await web(x.g, 'member.ban', { userId: '20401', reason: '광고' }); const t = tokenOf(x.dms.at(-1)); await x.send('광고가 아니라 과제 자료였어요.', t); assert.equal(x.g.guild.bans.cache.size, 1); await judge(x, true); assert.equal(x.g.guild.bans.cache.size, 0); assert.match(x.view(t).invite, /^https:\/\/discord\.gg\//);
    x.g.guild.members.cache.set('20401', x.m); await act(x.g, 'tempban.add', { userId: '20401', amount: 7, unit: 'd', reason: '싸움' }, '30001'); const t2 = tokenOf(x.dms.at(-1)); assert.match(x.view(t2).kind, /기간 차단/); await x.send('싸움을 말리려던 거였어요.', t2); await judge(x, true); assert.deepEqual(Temp.store.get(x.g.guild.id).bans, {}); assert.equal(x.g.guild.bans.cache.size, 0);
});
test('이의 제기: 그사이 새로 받은 제재는 풀지 않고, 기준표 횟수에서도 빼요', async () => {
    const x = await court('910000000000000047'); await act(x.g, 'sanction.give', { userId: '20401', rule: '부적절한 사진·글', memo: '' }, '30001'); const t = tokenOf(x.dms.at(-1)); await x.send('제가 올린 사진이 아니에요. 봐 주세요.', t);
    await web(x.g, 'member.timeout', { userId: '20401', minutes: 10000, reason: '다른 일' }); await judge(x, true); assert.equal(x.m.isCommunicationDisabled(), true, '다른 제재는 그대로예요'); assert.equal(load('features/sanction/sanction').nextStep(x.g.guild.id, '20401', '부적절한 사진·글').n, 1);
});
test('이의 제기: 거절하면 제재는 그대로고, 권한이 없으면 풀 수 없어요', async () => {
    const x = await court('910000000000000048'); x.g.guild.role('r-lite', '도우미', 10, P.ManageGuild | P.ModerateMembers); x.g.guild.member('30041', { roles: ['r-lite'] }); await web(x.g, 'member.ban', { userId: '20401', reason: '광고' }); const t = tokenOf(x.dms.at(-1)); await x.send('광고가 아니라 과제 자료였어요.', t);
    assert.match(textOf((await judge(x, true, '', '30041')).last()), /멤버 차단/); assert.equal(x.g.guild.bans.cache.size, 1); await judge(x, false, '기록을 다시 봤지만 광고였어요.'); assert.equal(x.g.guild.bans.cache.size, 1); assert.equal(x.view(t).state, 'rejected'); assert.match(x.view(t).reply, /다시 봤지만/); assert.equal(x.view(t).invite, undefined);
});
test('이의 제기: 제재에 실패하면 주소를 없애고, 기한이 지나거나 끄면 받지 않아요', async () => {
    const x = await court('910000000000000049', { days: 3 }), info = { kind: 'timeout', userId: '20401', reason: '욕설', by: '30001' }; await assert.rejects(withNotice(x.g.guild, info, async () => { throw new Error('실패'); }), /실패/); assert.equal(x.view().state, 'void'); await assert.rejects(x.send('제가 한 게 아니에요. 확인해 주세요.'), /받지 않아요/);
    await withNotice(x.g.guild, info, async () => {}); const t = tokenOf(x.dms.at(-1)); await clock(Date.now() + 4 * DAY, async () => { assert.equal(x.view(t).state, 'late'); await assert.rejects(x.send('제가 한 게 아니에요. 확인해 주세요.', t), /기한|지났/); });
    await act(x.g, 'appeal.save', { enabled: false }); assert.equal(x.view(t).state, 'off'); await assert.rejects(x.send('제가 한 게 아니에요. 확인해 주세요.', t), /받지 않아요/); await act(x.g, 'appeal.save', { enabled: true }); await x.send('제가 한 게 아니에요. 확인해 주세요.', t);
    await withNotice(x.g.guild, { ...info, userId: '2' }, async () => {}); assert.equal(Appeal.store.get(x.g.guild.id).list.length, 2, '봇에게는 만들지 않아요');
    await clock(Date.now() + 91 * DAY, () => features.tick(x.g.client, Date.now() + 91 * DAY)); assert.equal(x.view(t), null, '90일이 지나면 지워요');
});
test('/이의제기: 내가 받은 제재에 낼 수 있는 주소를 나에게만 보여 줘요', async () => {
    const x = await court('910000000000000050'); await web(x.g, 'member.timeout', { userId: '20401', minutes: 60, reason: '욕설' }); const mine = await slash(x.g, '이의제기', { _sub: '내기' }, '20401'); assert.equal(mine.out[0][1].ephemeral, true); assert.ok(JSON.stringify(mine.last().components.map(c => c.toJSON())).includes(linkIn(x.dms[0])));
    assert.match(await say(x.g, '이의제기', { _sub: '내기' }, '30001'), /없어요/); assert.match(await say(x.g, '이의제기', { _sub: '설정', 기간: 7 }, '20401'), /매니저/); assert.match(await say(x.g, '이의제기', { _sub: '설정', 기간: 7 }), /저장했어요/); assert.equal(Appeal.store.settings(x.g.guild.id).days, 7);
});
test('이의 제기 페이지: 로그인 없이 열리고, 다른 사이트·큰 요청·잦은 요청은 막아요', async () => {
    const http = require('node:http'), x = await court('910000000000000051'), srv = http.createServer(), port = await new Promise(r => srv.listen(0, '127.0.0.1', () => r(srv.address().port))), base = `http://127.0.0.1:${port}`;
    const cfg = load('web/auth').webConfig({ DISCORD_CLIENT_ID: '123456789', DISCORD_CLIENT_SECRET: 's', PUBLIC_DASHBOARD_URL: base }); srv.on('request', load('webPanel').createWebHandler(x.g.client, cfg));
    const post = (b, h = {}) => fetch(base + '/appeal/send', { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: typeof b === 'string' ? b : JSON.stringify(b) });
    try {
        await web(x.g, 'member.timeout', { userId: '20401', minutes: 60, reason: '<img src=x onerror=alert(1)>' }); const t = tokenOf(x.dms[0]), page = await fetch(`${base}/appeal?t=${t}`), html = await page.text();
        assert.equal(page.status, 200); assert.match(page.headers.get('content-security-policy'), /default-src 'self'/); assert.doesNotMatch(html, /innerHTML|insertAdjacentHTML|document\.write|onerror/); new (require('node:vm').Script)(html.match(/<script>([\s\S]*)<\/script>/)[1]);
        const info = await (await fetch(`${base}/appeal/info?t=${t}`)).json(); assert.equal(info.reason, '<img src=x onerror=alert(1)>'); assert.equal((await fetch(`${base}/appeal/info?t=nope`)).status, 404); assert.equal((await fetch(`${base}/appeal/info`)).status, 404);
        assert.equal((await post({ t, text: '제가 한 게 아니에요. 확인해 주세요.' }, { Origin: 'https://evil.example' })).status, 403); assert.equal((await post({ t, text: 5 })).status, 400); assert.equal((await post({ t: { $ne: 1 }, text: '제가 한 게 아니에요. 확인해 주세요.' })).status, 404);
        assert.equal(await post({ t, text: 'a'.repeat(70000) }).then(r => r.status, () => 413), 413); const ok = await post({ t, text: '제가 한 게 아니에요. 확인해 주세요.' }); assert.equal(ok.status, 200); assert.equal((await ok.json()).state, 'sent');
        let last = 200; for (let k = 0; k < 80 && last !== 429; k++) last = (await fetch(`${base}/appeal/info?t=nope${k}`)).status; assert.equal(last, 429);
        assert.equal((await fetch(`${base}/appeal/info?t=${t}`, { headers: { 'X-Forwarded-For': '203.0.113.9' } })).status, 200, '다른 사람은 계속 쓸 수 있어요');
    } finally { srv.close(); srv.closeAllConnections?.(); }
});
