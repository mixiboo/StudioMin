const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'serverlog-'));
const cwd = process.cwd();
process.chdir(tmp); // config.json은 임시 폴더에
const root = path.join(__dirname, '..');
const { Collection, EmbedBuilder } = require(path.join(root, 'node_modules/discord.js'));
const sl = require(path.join(root, 'dist/services/serverLog'));
const { writeConfig, readConfig } = require(path.join(root, 'dist/utils/configManager'));
const { actions } = require(path.join(root, 'dist/web/api'));
process.on('exit', () => process.chdir(cwd));

function fakeGuild() {
    const sent = {};
    const ch = (id, name, type = 0, parentId = null) => ({ id, name, type, parentId, rawPosition: 0, permissionsFor: () => ({ has: () => true }), send: async m => { (sent[id] ??= []).push(m); return m; } });
    const chans = [ch('100', '로그'), ch('101', '제재로그'), ch('102', '잡담', 0, '200'), { id: '200', name: '카테고리', type: 4, rawPosition: 0 }, ch('103', '음성', 2), ch('12345', '긴아이디')];
    const roles = new Collection([['900', { id: '900', name: '봇', managed: false, position: 1, hexColor: '#fff' }], ['1', { id: '1', name: '@everyone', position: 0 }]]);
    const me = { id: 'bot', permissions: { has: () => false }, roles: { highest: { position: 10 } } };
    const guild = { id: '1', name: '서버', memberCount: 7, channels: { cache: new Collection(chans.map(c => [c.id, c])) }, roles: { cache: roles }, members: { me, cache: new Collection(), fetchMe: async () => me } };
    return { guild, sent };
}
const member = (roles = []) => ({ id: '55', nickname: null, displayName: '민준', roles: { cache: new Collection(roles.map(r => [r, { id: r }])) }, user: { id: '55', username: 'minjun', tag: 'minjun', bot: false, createdTimestamp: Date.now() - 86400_000, displayAvatarURL: () => null } });

test('종류 목록: 21종류, 키 중복 없음, 명령어 선택지 25개 이하', () => {
    assert.equal(sl.LOG_CARDS.length, 21);
    const keys = sl.LOG_EVENTS.map(x => x[0]);
    assert.equal(new Set(keys).size, keys.length);
    assert.ok(sl.LOG_CARDS.length + 1 <= 25);
    for (const c of sl.LOG_CARDS) for (const [t] of c.templates || []) assert.ok(t in sl.TEMPLATE_DEFAULTS, t);
});

test('예전 설정을 이어받음 (memberUpdate → 닉네임·역할, voiceStateUpdate → 음성)', () => {
    writeConfig({ 1: { logChannel: '100', toggles: { memberUpdate: true, voiceStateUpdate: true, messageDelete: false } } });
    const s = sl.logSettings('1');
    assert.equal(s.toggles.memberNick, true); assert.equal(s.toggles.memberRoles, true);
    assert.equal(s.toggles.voiceJoin, true); assert.equal(s.toggles.voiceMute, false);
    assert.equal(s.toggles.memberWarn, true, '경고는 예전처럼 기본으로 남김');
    assert.equal(s.toggles.messageDelete, false);
});

test('종류별 채널, 제외 채널(카테고리 포함)·역할', async () => {
    const f = fakeGuild();
    writeConfig({});
    assert.equal(sl.logTarget(f.guild, 'memberJoin'), null, '설정 없으면 안 보냄');
    sl.setLogChannelFor('1', null, '100');
    sl.setCardToggles('1', 'all', true);
    sl.setLogChannelFor('1', 'ban', '101');
    assert.equal(sl.logTarget(f.guild, 'memberBan').id, '101');
    assert.equal(sl.logTarget(f.guild, 'memberJoin').id, '100');
    sl.setLogIgnore('1', 'channels', ['200']);
    sl.setLogIgnore('1', 'roles', ['900']);
    assert.equal(sl.logTarget(f.guild, 'messageDelete', { channelId: '102' }), null, '카테고리 안 채널 제외');
    assert.ok(sl.logTarget(f.guild, 'messageDelete', { channelId: '100' }));
    assert.equal(sl.logTarget(f.guild, 'memberNick', { member: member(['900']) }), null, '제외 역할');
    assert.ok(sl.logTarget(f.guild, 'memberNick', { member: member([]) }));
    assert.equal(sl.toggleLogIgnore('1', 'roles', '900'), false);
    assert.deepEqual(sl.logSettings('1').ignoreRoles, []);
    sl.setLogChannelFor('1', 'ban', null);
    assert.equal(sl.logTarget(f.guild, 'memberBan').id, '100', '비우면 기본 채널');
    assert.throws(() => sl.setLogToggle('1', 'nope', true), /알 수 없는/);
});

test('템플릿과 입장 로그 보내기', async () => {
    const f = fakeGuild();
    writeConfig({}); sl.setLogChannelFor('1', null, '100'); sl.setLogToggle('1', 'memberJoin', true);
    sl.setLogTemplate('1', 'join', '{mention} 어서 와요 ({memberCount}번째, {nope})');
    const m = { ...member(), guild: f.guild };
    await sl.__test.onMemberAdd(m);
    const e = f.sent['100'][0].embeds[0].data;
    assert.equal(e.description, '<@55> 어서 와요 (7번째, {nope})');
    assert.ok(e.fields.some(x => x.name.includes('새 계정')));
    assert.deepEqual(f.sent['100'][0].allowedMentions, { parse: [] });
    sl.setLogTemplate('1', 'join', '');
    assert.equal(sl.logSettings('1').templates.join, sl.TEMPLATE_DEFAULTS.join);
});

test('봇이 스스로 지운 메시지는 삭제 로그에서 빠짐', async () => {
    const f = fakeGuild();
    writeConfig({}); sl.setLogChannelFor('1', null, '100'); sl.setLogToggle('1', 'messageDelete', true);
    const msg = id => ({ id, guild: f.guild, channelId: '100', content: '안녕', author: { id: '55', tag: 'minjun' }, member: null, client: { user: { id: 'bot' } }, attachments: new Collection(), createdTimestamp: Date.now() });
    sl.quietDelete('m1');
    await sl.__test.onMessageDelete(msg('m1'));
    assert.equal(f.sent['100'], undefined);
    await sl.__test.onMessageDelete(msg('m2'));
    assert.equal(f.sent['100'].length, 1);
    assert.equal(f.sent['100'][0].embeds[0].data.description, '안녕');
});

test('레벨·경험치 변경 기록', async () => {
    const f = fakeGuild();
    writeConfig({}); sl.setLogChannelFor('1', 'levels', '101'); sl.setLogToggle('1', 'levelAdmin', true);
    assert.equal(await sl.logLevelChange(f.guild, '9', '55', { xp: 10, level: 1 }, { xp: 10, level: 1 }, '테스트'), false);
    assert.equal(await sl.logLevelChange(f.guild, '9', '55', { xp: 10, level: 1, next: 3 }, { xp: 500, level: 4, next: 9 }, '테스트'), true);
    assert.match(f.sent['101'][0].embeds[0].data.description, /경험치\*\* 10 → 500 \(\+490\)/);
});

test('웹 작업: 종류 채널·묶음 켜기·템플릿·제외 목록', async () => {
    const f = fakeGuild();
    writeConfig({});
    const run = (name, b) => actions[name]({ client: {}, guild: f.guild, member: null, userId: '55', b });
    await run('logs.channel', { channelId: '100' });
    await run('logs.channel', { card: 'voice', channelId: '101' });
    await run('logs.card', { card: 'voice', enabled: true });
    await run('logs.template', { key: 'voiceJoin', text: '{mention} 입장' });
    await run('logs.ignore', { kind: 'channels', ids: ['12345', '999999'] });
    const s = sl.logSettings('1');
    assert.equal(s.channels.voice, '101'); assert.equal(s.toggles.voiceMute, true); assert.equal(s.toggles.memberJoin, false);
    assert.equal(s.templates.voiceJoin, '{mention} 입장');
    assert.deepEqual(s.ignoreChannels, ['12345'], '없는 채널은 빠짐');
    await assert.rejects(async () => run('logs.channel', { card: 'nope', channelId: '100' }), /알 수 없는/);
    await assert.rejects(async () => run('logs.template', { key: 'nope', text: 'x' }), /알 수 없는/);
    await assert.rejects(async () => run('logs.ignore', { kind: 'x', ids: [] }), /제외 종류/);
    assert.ok(readConfig()['1']);
});
