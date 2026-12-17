const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tv-'));
process.env.TEMP_VOICE_FILE = path.join(tmp, 'tv.json');
const root = path.join(__dirname, '..');
const { Collection } = require(path.join(root, 'node_modules/discord.js'));
const T = require(path.join(root, 'dist/services/tempVoice'));
const { CHANGELOG } = require(path.join(root, 'dist/services/changelog'));
const { commands } = require(path.join(root, 'dist/commands'));
const { actions, actionLevel } = require(path.join(root, 'dist/web/api'));

// 음성 상태까지 흉내 내는 가짜 서버
function world() {
    let next = 500;
    const channels = new Collection(), members = new Collection(), voiceStates = new Collection(), log = [];
    const guild = { id: 'g1', name: '테스트', maximumBitrate: 128000, channels: { cache: channels }, members: { cache: members }, voiceStates: { cache: voiceStates } };
    const everyone = { id: 'g1', name: '@everyone' };
    guild.roles = { everyone, cache: new Collection([['g1', everyone]]) };
    const overwrites = () => ({ cache: new Collection(), edit: async (id, v) => { log.push(['perm', typeof id === 'string' ? id : id.id, v]); } });
    const mkChannel = (o) => {
        const id = String(next++);
        const c = { id, name: o.name, type: o.type, parentId: o.parent ?? null, userLimit: o.userLimit ?? 0, bitrate: o.bitrate ?? 64000, rtcRegion: o.rtcRegion ?? null, rawPosition: 0,
            members: new Collection(), permissionOverwrites: overwrites(), created: o,
            setName: async n => { c.name = n; return c; }, setUserLimit: async n => { c.userLimit = n; return c; }, setBitrate: async b => { c.bitrate = b; return c; }, setRTCRegion: async r => { c.rtcRegion = r; return c; },
            delete: async () => { channels.delete(id); log.push(['delete', id]); },
            permissionsFor: () => ({ has: () => true }), send: async m => ({ id: String(next++), ...m }), messages: { fetch: async () => { throw new Error('없음'); } } };
        channels.set(id, c); return c;
    };
    guild.channels.create = async o => mkChannel(o);
    const me = { id: 'bot', permissions: { has: () => true }, user: { bot: true, username: '민쭌봇' } };
    guild.members.me = me; guild.members.fetchMe = async () => me;
    // 사람 한 명: voice.setChannel이 실제로 채널을 옮기고 handleTempVoice를 불러요.
    const person = (id, name) => {
        const m = { id, displayName: name, user: { id, username: name.toLowerCase(), bot: false }, guild, displayAvatarURL: () => null };
        const vs = { id, guild, member: m, channelId: null, serverMute: false, serverDeaf: false,
            setMute: async v => { vs.serverMute = v; }, setDeaf: async v => { vs.serverDeaf = v; },
            disconnect: async () => move(m, null), setChannel: async to => move(m, to) };
        m.voice = { get channelId() { return vs.channelId; }, get serverMute() { return vs.serverMute; }, get serverDeaf() { return vs.serverDeaf; },
            setMute: async v => { vs.serverMute = v; }, setDeaf: async v => { vs.serverDeaf = v; },
            setChannel: async ch => move(m, ch ? (typeof ch === 'string' ? ch : ch.id) : null), disconnect: async () => move(m, null) };
        members.set(id, m); voiceStates.set(id, vs); return m;
    };
    const move = async (m, to) => {
        const vs = voiceStates.get(m.id), old = { ...vs, channelId: vs.channelId };
        if (vs.channelId) channels.get(vs.channelId)?.members.delete(m.id);
        vs.channelId = to;
        if (to) channels.get(to).members.set(m.id, m);
        await T.handleTempVoice(old, vs);
    };
    return { guild, channels, log, person, move, mkChannel };
}

test('생성 채널에 들어가면 내 방이 생기고, 모두 나가면 지워져요', async () => {
    const w = world();
    const cat = w.mkChannel({ name: '음성', type: 4 });
    const creator = w.mkChannel({ name: '➕ 음성채널 만들기', type: 2, parent: cat.id });
    T.setTvSettings('g1', { enabled: true, creatorIds: [creator.id] });
    const a = w.person('u1', '민트');
    await w.move(a, creator.id);
    const room = T.roomsIn('g1').find(r => r.ownerId === 'u1');
    assert.ok(room, '방이 만들어져요');
    const ch = w.channels.get(room.channelId);
    assert.equal(ch.name, '민트의 방');
    assert.equal(ch.parentId, cat.id);
    assert.equal(a.voice.channelId, ch.id, '만든 사람을 방으로 옮겨요');
    // 방에 사람이 남아 있으면 다시 생성 채널에 들어가도 방이 하나 더 생기지 않고 원래 방으로 돌아가요.
    const b = w.person('u2', '두리');
    await w.move(b, ch.id);
    await w.move(a, creator.id);
    assert.equal(T.roomsIn('g1').filter(r => r.ownerId === 'u1').length, 1);
    assert.equal(a.voice.channelId, ch.id);
    await w.move(a, null);
    assert.ok(T.roomOf(ch.id), '한 명이라도 있으면 남아요');
    await w.move(b, null);
    assert.equal(T.roomOf(ch.id), undefined);
    assert.ok(!w.channels.has(ch.id), '빈 방은 지워요');
});

test('관리자만 관리하고, 음소거는 방을 나가면 풀려요', async () => {
    const w = world();
    const creator = w.mkChannel({ name: '만들기', type: 2 });
    const lobby = w.mkChannel({ name: '로비', type: 2 });
    T.setTvSettings('g1', { enabled: true, creatorIds: [creator.id], categoryId: null });
    const a = w.person('a', '하나'), b = w.person('b', '두리');
    await w.move(a, creator.id);
    const room = T.roomsIn('g1').find(r => r.ownerId === 'a');
    await w.move(b, room.channelId);
    // 관리자가 아닌 사람
    await assert.rejects(T.roomOp(w.guild, 'b', { op: 'limit', limit: 3 }), /관리자는 <@a>님이에요.*바꿀 수 없어요/);
    await assert.rejects(T.roomOp(w.guild, 'a', { op: 'mute', targetId: 'a' }), /본인/);
    assert.match(await T.roomOp(w.guild, 'a', { op: 'mute', targetId: 'b' }), /음소거했어요/);
    assert.equal(b.voice.serverMute, true);
    assert.match(await T.roomOp(w.guild, 'a', { op: 'deaf', targetId: 'b' }), /헤드셋/);
    // 다른 채널로 가면 바로 풀려요.
    await w.move(b, lobby.id);
    assert.equal(b.voice.serverMute, false); assert.equal(b.voice.serverDeaf, false);
    // 연결을 끊은 채 나가면 다음에 들어올 때 풀려요.
    await w.move(b, room.channelId);
    await T.roomOp(w.guild, 'a', { op: 'mute', targetId: 'b' });
    assert.match(await T.roomOp(w.guild, 'a', { op: 'kick', targetId: 'b' }), /연결을 끊었어요/);
    assert.equal(b.voice.channelId, null);
    assert.equal(b.voice.serverMute, true);
    await w.move(b, lobby.id);
    assert.equal(b.voice.serverMute, false);
    await w.move(a, null);
});

test('이름·인원·음질·지역·잠금·관리자 넘기기', async () => {
    const w = world();
    const creator = w.mkChannel({ name: '만들기', type: 2 });
    T.setTvSettings('g1', { enabled: true, creatorIds: [creator.id] });
    const a = w.person('a', '하나'), b = w.person('b', '두리');
    await w.move(a, creator.id);
    const room = T.roomsIn('g1').find(r => r.ownerId === 'a'), ch = w.channels.get(room.channelId);
    await w.move(b, ch.id);
    await T.roomOp(w.guild, 'a', { op: 'name', name: '{name}꺼' });
    assert.equal(ch.name, '하나꺼');
    await T.roomOp(w.guild, 'a', { op: 'name', name: '🎮 {name}의 게임방' });
    await assert.rejects(T.roomOp(w.guild, 'a', { op: 'name', name: '{name}의 방' }), /10분에 두 번/);
    await T.roomOp(w.guild, 'a', { op: 'limit', limit: 5 }); assert.equal(ch.userLimit, 5);
    await T.roomOp(w.guild, 'a', { op: 'bitrate', kbps: 96 }); assert.equal(ch.bitrate, 96000);
    await assert.rejects(T.roomOp(w.guild, 'a', { op: 'bitrate', kbps: 384 }), /128kbps까지/);
    await T.roomOp(w.guild, 'a', { op: 'region', region: 'south-korea' }); assert.equal(ch.rtcRegion, 'south-korea');
    assert.match(await T.roomOp(w.guild, 'a', { op: 'lock', locked: true }), /잠갔어요/);
    assert.ok(w.log.some(([k, id, v]) => k === 'perm' && id === 'g1' && v.Connect === false));
    assert.match(await T.roomOp(w.guild, 'a', { op: 'transfer', targetId: 'b' }), /두리님이/);
    await assert.rejects(T.roomOp(w.guild, 'a', { op: 'limit', limit: 2 }), /관리자는 <@b>님/);
    // 바꾼 설정은 다음 방에 그대로 써요.
    assert.deepEqual(T.prefOf('g1', 'a'), { name: '🎮 {name}의 게임방', limit: 5, bitrate: 96, region: 'south-korea' });
    await w.move(a, null);
    // 관리자가 방을 비우면 남은 사람이 가져올 수 있어요 (지금은 b가 관리자, a가 다시 들어와서 가져오기)
    await w.move(a, ch.id); await w.move(b, null);
    assert.match(await T.claimRoom(w.guild, 'a'), /관리자예요/);
    await w.move(a, null);
    await w.move(a, creator.id);
    const again = w.channels.get(T.roomsIn('g1').find(r => r.ownerId === 'a').channelId);
    assert.equal(again.name, '🎮 하나의 게임방'); assert.equal(again.userLimit, 5); assert.equal(again.bitrate, 96000);
    await w.move(a, null);
});

test('설치: 생성 채널과 패널 채널을 따로 만들어요', async () => {
    const w = world();
    const r = await T.setupTempVoice(w.guild, {}, '테스트');
    const creator = w.channels.get(r.creatorId), panel = w.channels.get(r.panelChannelId);
    assert.equal(creator.type, 2); assert.equal(panel.type, 0);
    assert.notEqual(creator.id, panel.id);
    assert.ok(T.tvSettings('g1').enabled && T.tvSettings('g1').creatorIds.includes(creator.id));
    const rows = T.panelRows().map(x => x.toJSON().components.map(c => c.custom_id)).flat();
    for (const id of ['tv:mute', 'tv:deaf', 'tv:kick', 'tv:name', 'tv:limit', 'tv:bitrate', 'tv:region']) assert.ok(rows.includes(id), id);
    assert.match(T.panelEmbed(w.guild).toJSON().description, /관리자\)만 설정을 바꿀 수 있어요/);
});

test('이름 모양 목록 정리', () => {
    assert.deepEqual(T.cleanTemplates(['  a ', '', 'a', 'b']), ['a', 'b']);
    assert.deepEqual(T.cleanTemplates([]), T.DEFAULT_TEMPLATES);
    assert.ok(['{name}의 음성채널', '{name}의 방', '{name}꺼'].every(t => T.DEFAULT_TEMPLATES.includes(t)));
});

test('명령어·웹 작업·새 소식·대시보드 메뉴', () => {
    assert.ok(Object.values(commands).some(c => c.data.name === '음성방'));
    for (const a of ['tv.me.state', 'tv.me.op', 'tv.me.claim']) { assert.ok(actions[a]); assert.equal(actionLevel[a], 'user'); }
    for (const a of ['tv.settings', 'tv.setup', 'tv.panel', 'tv.room.op', 'tv.room.delete']) { assert.ok(actions[a]); assert.equal(actionLevel[a], undefined); }
    assert.ok(CHANGELOG.some(e => e.page === 'tempvoice'));
    const html = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8');
    assert.ok(html.includes("['tempvoice','음성채널 자동 생성','manager']"));
    assert.ok(html.includes("['myvoice','내 음성채널','user']"));
    assert.ok(html.includes('VIEWS.tempvoice=') && html.includes('VIEWS.myvoice='));
});

test('개발자: 남의 음성방도 패널로 관리하고, 모든 음성채널을 바꿔요', async () => {
    process.env.DASHBOARD_DEVELOPER_IDS = 'dev1';
    const w = world();
    const creator = w.mkChannel({ name: '만들기', type: 2 });
    const lobby = w.mkChannel({ name: '로비', type: 2 });
    T.setTvSettings('g1', { enabled: true, creatorIds: [creator.id] });
    const a = w.person('a', '하나'), b = w.person('b', '두리'), dev = w.person('dev1', '개발자');
    await w.move(a, creator.id);
    const room = T.roomsIn('g1').find(r => r.ownerId === 'a'), ch = w.channels.get(room.channelId);
    await w.move(b, ch.id); await w.move(dev, ch.id);
    // 일반 멤버는 막히고, 개발자는 관리자가 아니어도 돼요.
    await assert.rejects(T.roomOp(w.guild, 'b', { op: 'limit', limit: 3 }), /관리자가 아니라서/);
    assert.match(await T.roomOp(w.guild, 'dev1', { op: 'limit', limit: 3 }), /3명/);
    assert.match(await T.roomOp(w.guild, 'dev1', { op: 'mute', targetId: 'a' }), /음소거했어요/, '개발자는 관리자도 음소거할 수 있어요');
    assert.equal(T.myVoiceState(w.guild, 'dev1').room.channelId, ch.id);
    // 개발자 설정: 아무 채널이나
    assert.match(await T.devEditVoiceChannel(w.guild, lobby.id, { name: '수다방', limit: 7, bitrate: 96, region: 'japan' }), /수다방/);
    assert.equal(lobby.name, '수다방'); assert.equal(lobby.userLimit, 7); assert.equal(lobby.bitrate, 96000); assert.equal(lobby.rtcRegion, 'japan');
    await w.move(b, lobby.id);
    assert.match(await T.devVoiceMember(w.guild, 'b', 'deaf'), /켰어요/); assert.equal(b.voice.serverDeaf, true);
    assert.match(await T.devVoiceMember(w.guild, 'b', 'deaf'), /풀었어요/); assert.equal(b.voice.serverDeaf, false);
    assert.match(await T.devVoiceMember(w.guild, 'b', 'move', ch.id), /옮겼어요/); assert.equal(b.voice.channelId, ch.id);
    assert.match(T.devSetRoomOwner(w.guild, ch.id, 'b'), /두리/); assert.equal(T.roomOf(ch.id).ownerId, 'b');
    assert.match(await T.devVoiceMember(w.guild, 'b', 'kick'), /끊었어요/); assert.equal(b.voice.channelId, null);
    const st = T.devVoiceState(w.guild);
    assert.ok(st.channels.some(c => c.id === ch.id && c.room) && st.channels.some(c => c.id === creator.id && c.creator));
    // 일반 채널을 음성방으로 등록·해제
    assert.match(T.devAdoptRoom(w.guild, lobby.id, 'a'), /등록/); assert.equal(T.roomOf(lobby.id).ownerId, 'a');
    assert.match(T.devAdoptRoom(w.guild, lobby.id, null), /뺐어요/); assert.equal(T.roomOf(lobby.id), undefined);
    assert.throws(() => T.devAdoptRoom(w.guild, creator.id, 'a'), /생성 채널/);
    // 개인 설정
    T.setPref('g1', 'b', { limit: 4 }); assert.equal(T.prefOf('g1', 'b').limit, 4);
    T.resetPref('g1', 'b'); assert.deepEqual(T.prefOf('g1', 'b'), {});
    for (const x of [a, dev]) await w.move(x, null);
    delete process.env.DASHBOARD_DEVELOPER_IDS;
});

test('개발자 음성 관리 작업은 개발자 전용이고, 새 소식에는 올리지 않아요', () => {
    const { developerActions } = require(path.join(root, 'dist/web/api'));
    for (const a of ['dev.voice.state', 'dev.voice.settings', 'dev.voice.channel', 'dev.voice.member', 'dev.voice.room', 'dev.voice.delete', 'dev.voice.pref']) { assert.ok(actions[a], a); assert.ok(developerActions.has(a), a); }
    assert.ok(!CHANGELOG.some(e => /개발자.*음성|음성.*개발자/.test(e.title + e.summary)));
    const html = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8');
    assert.ok(html.includes('음성채널 전체 관리') && html.includes("act('dev.voice.state')"));
});
