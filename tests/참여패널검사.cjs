const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tempData, load, fakeGuild, fakeInteraction, textOf } = require('./도우미/가짜서버.cjs');
tempData('joinpanel');
const { features } = load('features/index'), { JOIN_PANELS, SCREENS } = load('features/meta'), J = load('features/joinpanel/core'), F = load('services/fun'), { playSettings } = load('services/playData');
const act = (g, name, b = {}, userId = '1', level = 'admin') => features.actions[name]({ guild: g.guild, member: g.guild.members.cache.get(userId) ?? null, userId, client: g.client, level, b });
const press = async (g, userId, customId, o = {}) => { const i = fakeInteraction(g.guild, g.guild.members.cache.get(userId), { customId, ...o }); i.message ??= {}; assert.equal(await features.interact(i), true, customId); return i; };
const fields = o => ({ getTextInputValue: k => o[k] ?? '' });
const plain = v => JSON.parse(JSON.stringify({ embeds: v.embeds, components: v.components }));
const ch = (g, id) => g.guild.channels.cache.get(id);
const room = (g, id) => J.store.get(g.guild.id).panels[id];
let no = 0; const make = () => { const g = fakeGuild('97000000000000000' + ++no); for (const u of ['20001', '20002']) g.guild.member(u); g.guild.channel('97100000000000001', '가'); g.guild.channel('97100000000000002', '나'); return g; };

test('참여 패널: 29가지가 모두 디스코드 규칙에 맞고, 버튼마다 할 일과 권한과 점검 기능이 있어요', () => {
    const g = make(), { featureForCustomId } = load('services/maintenance'), { categoryForCustomId } = load('services/permCategories'), { usageForCustomId } = load('services/featureUsage'), { panelFeature } = load('services/panelNotice');
    assert.equal(JOIN_PANELS.length, 29); assert.equal(new Set(JOIN_PANELS.map(p => p.id)).size, 29); assert.deepEqual([...load('features/joinpanel/joinpanel').GROUPED].sort(), JOIN_PANELS.map(p => p.id).sort());
    for (const p of J.panels()) {
        const v = plain(p.view(g.guild)); assert.ok(v.components.length <= 5 && v.components.length, p.id); assert.ok(v.embeds.length, p.id);
        for (const r of v.components) assert.ok(r.components.length >= 1 && r.components.length <= 5, p.id);
        const ids = v.components.flatMap(r => r.components).map(c => c.custom_id).filter(Boolean); assert.equal(new Set(ids).size, ids.length, p.id); assert.ok(ids.length, p.id);
        for (const id of ids) {
            assert.ok(id.length <= 100); if (!id.includes(':p:')) continue; const [pre, , pid, what] = id.split(':'); assert.equal(pre, p.prefix); assert.equal(pid, p.id); assert.equal(typeof p.press[what], 'function', id);
            assert.deepEqual(featureForCustomId(id), { role: 'member', feature: p.maint }, id); assert.equal(categoryForCustomId(id), p.cat, id);
            const use = usageForCustomId(id); assert.ok(use && (use === p.page || use === SCREENS.find(s => s.id === p.page)?.id), `${id} → ${use}`);
        }
        const hit = panelFeature({ components: v.components.map(r => ({ components: r.components.map(c => ({ customId: c.custom_id, label: c.label })) })) }); assert.ok(hit && hit.feature === p.maint, p.id);
    }
});
test('참여 패널: 올리고, 옮기면 예전 글을 지우고, 비우면 내려요', async () => {
    const g = make(); await act(g, 'joinpanel.set', { id: 'diary', channelId: '97100000000000001' }); const first = room(g, 'diary'); assert.equal(first.channelId, '97100000000000001'); assert.equal(ch(g, '97100000000000001').sent.length, 1);
    await act(g, 'joinpanel.set', { id: 'diary', channelId: '97100000000000001' }); assert.equal(ch(g, '97100000000000001').sent.length, 1, '같은 채널이면 다시 올리지 않아요');
    await act(g, 'joinpanel.again', { id: 'diary' }); assert.equal(ch(g, '97100000000000001').sent.length, 2); assert.equal(ch(g, '97100000000000001').messages.cache.has(first.msgId), false);
    await act(g, 'joinpanel.set', { v: { channelId: '97100000000000002' }, id: 'diary' }); assert.equal(room(g, 'diary').channelId, '97100000000000002'); assert.equal(ch(g, '97100000000000001').messages.cache.size, 0);
    await act(g, 'joinpanel.set', { id: 'diary', channelId: '' }); assert.equal(room(g, 'diary'), undefined); assert.equal(ch(g, '97100000000000002').messages.cache.size, 0);
    await assert.rejects(act(g, 'joinpanel.set', { id: 'diary', channelId: '없는 채널' }), /채널을 골라/); await assert.rejects(act(g, 'joinpanel.set', { id: 'constructor', channelId: '97100000000000001' }), /없는 패널/); await assert.rejects(async () => act(g, 'joinpanel.again', { id: 'diary' }), /아직/);
});
test('참여 패널: 관리진이 아니면 올릴 수도, 지금 값을 볼 수도 없어요', async () => {
    const g = make(); await assert.rejects(act(g, 'joinpanel.set', { id: 'birthdays', channelId: '97100000000000001' }, '20001', 'user')); await assert.rejects(async () => act(g, 'joinpanel.one.info', { id: 'confess' }, '20001', 'user')); assert.equal(ch(g, '97100000000000001').sent.length, 0);
    assert.doesNotMatch(JSON.stringify((await act(g, 'capsule.info', {}, '20001', 'user')).sections), /패널 올리기/); const s = (await act(g, 'capsule.info')).sections; assert.match(s[1].title, /패널 올리기/); assert.equal(s[1].action, 'joinpanel.set'); assert.equal(s[1].data.id, 'capsule');
    assert.equal(JSON.stringify((await act(g, 'joinpanel.info')).sections).match(/joinpanel\.set/g).length, 29);
});
test('생일 패널: 다가오는 생일을 보여 주고, 버튼으로 등록하면 바로 고쳐요', async () => {
    const g = make(); await act(g, 'joinpanel.set', { id: 'birthdays', channelId: '97100000000000001', homeId: '97100000000000002' }); assert.equal(F.funSettings(g.guild.id).birthdayChannelId, '97100000000000002'); assert.match(textOf(ch(g, '97100000000000001').sent[0]), /아직 없어요/);
    const t = new Date(Date.now() + 9 * 3600000 + 5 * 86400000), m = t.getUTCMonth() + 1, d = t.getUTCDate();
    const i = await press(g, '20001', 'fun:p:birthdays:save', { fields: fields({ m: `${m}월`, d: String(d) }) }); assert.match(textOf(i.last()), /등록했어요/);
    const e = g.log.filter(x => x[0] === 'edit').at(-1); assert.ok(e, '패널을 고쳐요'); assert.match(textOf(e[3]), /5일 뒤.*20001/s);
    assert.match(textOf((await press(g, '20001', 'fun:p:birthdays:save', { fields: fields({ m: '13', d: '1' }) })).last()), /./); assert.match(textOf((await press(g, '20001', 'fun:p:birthdays:save', { fields: fields({ m: '', d: '1' }) })).last()), /숫자로/);
    assert.match(textOf((await press(g, '20001', 'fun:p:birthdays:off')).last()), /지웠어요/); assert.equal(F.funUser(g.guild.id, '20001').birthday ?? null, null);
    await act(g, 'joinpanel.set', { id: 'birthdays', channelId: '97100000000000001', homeId: '' }); assert.equal(F.funSettings(g.guild.id).birthdayChannelId ?? null, null);
});
test('고민함 패널: 처음 올리면 고민이 올라갈 채널도 정하고, 이미 정했으면 그대로 둬요', async () => {
    const g = make(), r = await act(g, 'joinpanel.set', { id: 'confess', channelId: '97100000000000001' }); assert.equal(playSettings(g.guild.id).confessChannelId, '97100000000000001'); assert.match(r.notes.join(), /#가/);
    await act(g, 'joinpanel.set', { id: 'confess', channelId: '97100000000000001', homeId: '97100000000000002' }); await act(g, 'joinpanel.again', { id: 'confess' }); assert.equal(playSettings(g.guild.id).confessChannelId, '97100000000000002'); assert.equal(room(g, 'confess').channelId, '97100000000000001');
    const i = await press(g, '20001', 'confess:p:confess:write'); assert.match(JSON.stringify(i.out), /modal.*confess/);
});
test('게임 패널: 게임 채널을 정해 둔 서버면 그 채널도 더해요', async () => {
    const g = make(); await act(g, 'joinpanel.set', { id: 'games', channelId: '97100000000000001' }); assert.deepEqual(F.funSettings(g.guild.id).gameChannels, []);
    F.setFunSettings(g.guild.id, { gameChannels: ['97100000000000002'] }); await act(g, 'joinpanel.set', { id: 'typing', channelId: '97100000000000001' }); assert.deepEqual(F.funSettings(g.guild.id).gameChannels, ['97100000000000002', '97100000000000001']);
});
test('패널 버튼: 나만 보이는 답은 패널 글을 바꾸지 않고, 모르는 버튼은 안내해요', async () => {
    const g = make(), S = load('features/memory/diary').store;
    await press(g, '20001', 'diary:p:diary:save', { fields: fields({ t: '비밀 하루' }) }); await press(g, '20001', 'diary:p:diary:mood', { values: ['sad'] }); const b = Object.values(S.get(g.guild.id).books['20001'])[0]; assert.deepEqual(b, { t: '비밀 하루', m: 'sad' });
    await act(g, 'joinpanel.set', { id: 'diary', channelId: '97100000000000001' }); assert.doesNotMatch(JSON.stringify(ch(g, '97100000000000001').sent), /비밀 하루/);
    await press(g, '20001', 'movies:p:movies:save', { fields: fields({ t: '인셉션' }) }); const w = load('features/hangout/movies').store.get(g.guild.id).list[0]; await press(g, '20001', `movies:p:movies:kind:${w.id}`, { values: ['anime'] }); assert.equal(load('features/hangout/movies').store.get(g.guild.id).list[0].kind, 'anime');
    await press(g, '20002', 'movies:p:movies:want', { values: [w.id] }); assert.deepEqual(load('features/hangout/movies').store.get(g.guild.id).list[0].want, ['20001', '20002']);
    await press(g, '20001', 'movies:p:movies:draw'); assert.match(textOf((await press(g, '20002', 'movies:p:movies:draw')).last()), /초 뒤에/);
    for (const id of ['diary:p:diary:none', 'diary:p:없음:x', 'diary:p:diary:constructor'].slice(0, 1).concat('diary:p:diary:constructor')) assert.match(textOf((await press(g, '20001', id)).last()), /지금은 쓰지 않는/);
    assert.match(textOf((await press(g, '20001', 'dday:p:dday:save', { fields: fields({ name: '몰래', date: '12-25' }) })).last()), /관리진|맡은|매니저/);
});
test('패널은 바뀐 것만 고치고, 글이 지워졌으면 잊어요', async () => {
    const g = make(); await act(g, 'joinpanel.set', { id: 'dday', channelId: '97100000000000001' }); const edits = () => g.log.filter(x => x[0] === 'edit').length, n = edits(), now = Date.now();
    await J.tick(g.guild, now + 3600000); assert.equal(edits(), n); await act(g, 'dday.add', { name: '소풍', date: '2030-05-05', kind: 'until' }); await J.tick(g.guild, now + 7200000); assert.equal(edits(), n + 1); await J.tick(g.guild, now + 10800000); assert.equal(edits(), n + 1);
    const x = room(g, 'dday'); await features.dispatch('member', 'messageDelete', [{ guildId: g.guild.id, id: x.msgId }]); assert.equal(room(g, 'dday'), undefined);
    await act(g, 'joinpanel.set', { id: 'dday', channelId: '97100000000000002' }); ch(g, '97100000000000002').messages.edit = async () => { throw Object.assign(new Error('x'), { code: 10008 }); }; await act(g, 'dday.add', { name: '생일', date: '2030-06-05', kind: 'until' }); await J.tick(g.guild, now + 20000000); assert.equal(room(g, 'dday'), undefined);
});
test('디데이: 패널을 올리면 예전 날짜판은 지워요', async () => {
    const g = make(), S = load('features/memory/dday').store; await act(g, 'dday.board', { channelId: '97100000000000002' }); assert.ok(S.get(g.guild.id).board); await act(g, 'joinpanel.set', { id: 'dday', channelId: '97100000000000001' }); assert.equal(S.get(g.guild.id).board, null); assert.equal(ch(g, '97100000000000002').messages.cache.size, 0);
});
test('추천해야 열리는 놀이는 패널에서도 똑같이 잠겨요', () => {
    const { perkForCustomId: p } = load('services/voteUnlock'); assert.equal(p('fun:p:games:rps'), 'play'); for (const x of ['stop', 'board']) assert.equal(p('fun:p:games:' + x), null); assert.equal(p('play:p:profile:me'), 'card'); assert.equal(p('fun:p:birthdays:add'), null);
});
test('/참여패널: 올리기, 목록, 내리기와 자동 완성', async () => {
    const g = make(), run = async o => { const i = fakeInteraction(g.guild, g.guild.members.cache.get('1'), { commandName: '참여패널', options: o, channelId: '97100000000000001' }); await features.commands['참여패널'].execute(i); return textOf(i.last()); };
    assert.match(await run({ _sub: '올리기', 기능: 'capsule' }), /타임캡슐.*올렸어요/s); assert.match(await run({ _sub: '목록' }), /타임캡슐/); assert.match(await run({ _sub: '내리기', 기능: '타임캡슐' }), /내렸어요/); assert.match(await run({ _sub: '목록' }), /아직/);
});
test('대시보드: 예전 화면 11개에도 패널 칸이 있어요', () => {
    const fs = require('node:fs'), { root } = require('./도우미/가짜서버.cjs'), js = fs.readFileSync(root + '/public/js/join-panel.js', 'utf8'), own = new Set(SCREENS.map(s => s.id));
    for (const p of JOIN_PANELS.filter(x => !own.has(x.page))) assert.match(js, new RegExp(`\\b${p.page}: \\{`), p.page); assert.ok(fs.readFileSync(root + '/public/admin.html', 'utf8').includes('/js/join-panel.js'));
});
test('새 채널 만들기: 이름과 카테고리를 정해 만들고 패널까지 올려요', async () => {
    const g = make(), { PermissionFlagsBits: P, ChannelType } = require('discord.js'), { funSettings } = F;
    const r = await act(g, 'joinpanel.make', { v: { name: '생일-축하방', parentId: '', chat: false }, id: 'birthdays' }), a = ch(g, room(g, 'birthdays').channelId);
    assert.equal(a.name, '생일-축하방'); assert.equal(a.sent.length, 1); assert.equal(funSettings(g.guild.id).birthdayChannelId, a.id); assert.match(r.toast, /생일-축하방/); assert.match(r.notes.join(), /축하 글/);
    assert.ok(a.permissionOverwrites.cache.get(g.guild.id).deny.has(P.SendMessages)); assert.ok(a.permissionOverwrites.cache.get(g.guild.members.me.id).allow.has(P.SendMessages));
    await assert.rejects(act(g, 'joinpanel.make', { id: 'capsule', name: '생일-축하방' }), /이미 있어요/); await assert.rejects(act(g, 'joinpanel.make', { id: 'capsule', name: '새방', parentId: '97100000000000001' }), /카테고리/);
    // 숨긴 카테고리 안에 만들면 새 채널도 숨겨져요. 멤버 역할에 채팅이 열려 있어도 버튼만 누르는 채널이면 닫아요.
    g.guild.channel('97100000000000009', '비밀', { type: ChannelType.GuildCategory, overwrites: [[g.guild.id, 0n, P.ViewChannel], ['777', P.ViewChannel | P.SendMessages, 0n]] });
    await act(g, 'joinpanel.make', { id: 'capsule', name: '타임캡슐', parentId: '97100000000000009', chat: false }); const b = ch(g, room(g, 'capsule').channelId), o = b.permissionOverwrites.cache; assert.equal(b.parentId, '97100000000000009'); assert.ok(o.get(g.guild.id).deny.has(P.ViewChannel)); assert.ok(o.get('777').allow.has(P.ViewChannel)); assert.ok(!o.get('777').allow.has(P.SendMessages));
    await act(g, 'joinpanel.make', { id: 'games', name: '게임방', parentId: '97100000000000009', chat: true }); assert.ok(ch(g, room(g, 'games').channelId).permissionOverwrites.cache.get('777').allow.has(P.SendMessages));
    // 이미 있던 패널은 새 채널로 옮겨요
    await act(g, 'joinpanel.make', { id: 'birthdays', name: '새-생일' }); assert.equal(a.messages.cache.size, 0); assert.equal(funSettings(g.guild.id).birthdayChannelId, a.id, '따로 정한 채널은 그대로 둬요');
});
test('새 채널 만들기: 못 올리면 만든 채널을 지우고, 권한이 없으면 만들지 않아요', async () => {
    const g = make(), size = () => g.guild.channels.cache.size, n = size(), create = g.guild.channels.create;
    await assert.rejects(act(g, 'joinpanel.make', { id: 'diary', name: '일기' }, '20001', 'user')); assert.equal(size(), n);
    g.guild.channels.create = async o => { const c = await create(o); c.send = async () => { throw new Error('보내기 실패'); }; return c; }; await assert.rejects(act(g, 'joinpanel.make', { id: 'diary', name: '일기' }), /보내기 실패/); assert.equal(size(), n); assert.equal(room(g, 'diary'), undefined);
    g.guild.channels.create = async () => { throw Object.assign(new Error('Missing Permissions'), { code: 50013 }); }; await assert.rejects(act(g, 'joinpanel.make', { id: 'diary', name: '일기' }), /채널 관리/); g.guild.channels.create = create;
    const i = fakeInteraction(g.guild, g.guild.members.cache.get('1'), { commandName: '참여패널', options: { _sub: '만들기', 기능: 'story' }, channelId: '97100000000000001' }); await features.commands['참여패널'].execute(i); assert.match(textOf(i.last()), /만들고/); assert.equal(ch(g, room(g, 'story').channelId).permissionOverwrites.cache.get(g.guild.id)?.deny.has(require('discord.js').PermissionFlagsBits.SendMessages) ?? false, false);
});
