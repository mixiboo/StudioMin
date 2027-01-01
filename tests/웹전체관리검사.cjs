const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

// 데이터 파일은 임시 폴더에 둡니다.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'webextra-'));
for (const [k, f] of Object.entries({ STATUS_FILE: 'status.json', TIERS_FILE: 'tiers.json', RECRUITS_FILE: 'recruits.json', LIVE_RANKING_FILE: 'live.json', LEVELS_FILE: 'levels.json' })) process.env[k] = path.join(tmp, f);
const cwd = process.cwd();
process.chdir(tmp);
const root = path.join(__dirname, '..');
const { Collection } = require(path.join(root, 'node_modules/discord.js'));
const { actions, actionLevel, developerActions, guildState, stateFor } = require(path.join(root, 'dist/web/api'));
const status = require(path.join(root, 'dist/services/statusRotator'));
process.chdir(cwd);

function fakeGuild() {
    const sent = [];
    const msgs = new Map();
    const channel = { id: '800001', name: '일반', type: 0, rawPosition: 0, permissionsFor: () => ({ has: () => true }),
        send: async (m) => { const msg = { id: String(810000 + sent.length), ...m, edit: async (x) => Object.assign(msg, x), react: async () => {} }; sent.push(msg); msgs.set(msg.id, msg); return msg; },
        messages: { fetch: async (id) => { if (!msgs.has(id)) throw Object.assign(new Error('Unknown Message'), { code: 10008 }); return msgs.get(id); } } };
    const category = { id: '800002', name: '티켓', type: 4, rawPosition: 1 };
    const me = { id: 'bot', permissions: { has: () => true }, roles: { highest: { position: 10, name: '민쭌봇' } } };
    const roles = new Collection([['700001', { id: '700001', name: '@everyone', managed: false, position: 0, hexColor: '#000000', mentionable: true }], ['900001', { id: '900001', name: '게임', managed: false, permissions: { has: () => false }, position: 1, hexColor: '#00ff00', mentionable: true }]]);
    const member = { id: '555555', displayName: '민준', user: { id: '555555', username: 'minjun', bot: false }, displayAvatarURL: () => null };
    const guild = {
        id: '700001', name: '스튜디오 민', ownerId: '1', memberCount: 3, iconURL: () => null,
        channels: { cache: new Collection([[channel.id, channel], [category.id, category]]) },
        roles: { cache: roles, fetch: async (id) => roles.get(id) },
        members: { me, cache: new Collection([[member.id, member]]), fetch: async (q) => { if (q === '555555' || q?.user) return q === '555555' ? member : new Collection(); throw new Error('Unknown Member'); }, fetchMe: async () => me },
        client: { users: { cache: new Collection() } },
    };
    const client = { user: { id: 'bot' }, channels: { fetch: async (id) => (id === channel.id ? channel : null) } };
    return { guild, client, channel, sent };
}
const run = (f, name, b = {}) => actions[name]({ client: f.client, guild: f.guild, member: null, userId: '555555', b });

test('새로 추가된 기능도 웹 화면 데이터에 들어감', async () => {
    const f = fakeGuild();
    const s = await guildState(f.guild);
    for (const k of ['welcome', 'logs', 'reactionRoles', 'giveaways', 'ticketSetup', 'recruits', 'tiers', 'liveRanking', 'gamePresets', 'categories']) assert.ok(k in s, k);
    assert.equal(s.categories[0].name, '티켓');
    assert.ok(s.logs.events.length >= 40); assert.ok(s.logs.cards.length >= 20);
});

test('환영·퇴장, 서버 로그', async () => {
    const f = fakeGuild();
    await run(f, 'welcome.set', { channelId: '800001', message: '{user} 어서 와요', autoRoleId: '900001' });
    await run(f, 'leave.set', { channelId: '800001', message: '{username} 님이 나갔어요' });
    let s = await guildState(f.guild);
    assert.deepEqual([s.welcome.channelId, s.welcome.message, s.welcome.autoRoleId, s.welcome.leaveChannelId], ['800001', '{user} 어서 와요', '900001', '800001']);
    await run(f, 'welcome.set', { channelId: '', message: '' });
    s = await guildState(f.guild);
    assert.equal(s.welcome.channelId, null); assert.equal(s.welcome.message, '{user} 어서 와요');
    await run(f, 'logs.channel', { channelId: '800001' });
    await run(f, 'logs.toggle', { event: 'messageDelete', enabled: false });
    s = await guildState(f.guild);
    assert.equal(s.logs.channelId, '800001'); assert.equal(s.logs.toggles.messageDelete, false);
    await assert.rejects(async () => run(f, 'logs.toggle', { event: 'nope', enabled: true }), /알 수 없는/);
});

test('게임 모집 패널·보내기·마감', async () => {
    const f = fakeGuild();
    await run(f, 'recruit.panel', { channelId: '800001', roleId: '900001', description: '같이 해요' });
    assert.equal(f.sent[0].components[0].components[0].data.custom_id, 'recruit:open:900001');
    await run(f, 'recruit.send', { channelId: '800001', roleId: '900001', game: 'other', custom: '테스트 게임', needed: '2' });
    let s = await guildState(f.guild);
    assert.equal(s.recruits[0].game, '테스트 게임'); assert.equal(s.recruits[0].needed, 2);
    await run(f, 'recruit.close', { messageId: s.recruits[0].messageId });
    s = await guildState(f.guild);
    assert.equal(s.recruits[0].closed, true);
    await assert.rejects(() => run(f, 'recruit.close', { messageId: s.recruits[0].messageId }), /이미 마감/);
});

test('게임 티어 대신 등록·수정·삭제와 패널', async () => {
    const f = fakeGuild();
    await run(f, 'tier.panel', { channelId: '800001' });
    await run(f, 'tier.set', { userId: '555555', game: 'other', custom: '테스트 게임', current: '골드', best: '다이아' });
    let s = await guildState(f.guild);
    const g = s.tiers.find(x => x.game === '테스트 게임');
    assert.equal(g.entries[0].nick, '민준'); assert.equal(g.entries[0].current, '골드');
    await run(f, 'tier.set', { userId: '555555', game: 'other', custom: '테스트 게임', current: '플래티넘', nick: '민준짱' });
    s = await guildState(f.guild);
    const e = s.tiers.find(x => x.key === g.key).entries[0];
    assert.deepEqual([e.current, e.best, e.nick], ['플래티넘', '다이아', '민준짱']);
    await assert.rejects(() => run(f, 'tier.set', { userId: '555555', game: 'other', custom: '테스트 게임', current: '골드', best: '골드', create: true }), /이미 그 게임에 등록/);
    await run(f, 'tier.set', { userId: '555555', key: g.key, nick: '', current: '실버', best: '다이아', server: 'none' });
    s = await guildState(f.guild);
    const e2 = s.tiers.find(x => x.key === g.key).entries[0];
    assert.deepEqual([e2.current, e2.nick, e2.server], ['실버', '민준', undefined]);
    await run(f, 'tier.remove', { userId: '555555', key: g.key });
    s = await guildState(f.guild);
    assert.ok(!s.tiers.some(x => x.key === g.key));
});

test('실시간 랭킹 끄기 안내', async () => {
    const f = fakeGuild();
    await assert.rejects(async () => run(f, 'ranking.off'), /켜져 있지 않아요/);
});

test('상태 멘트는 개발자만, 저장하면 저장 파일에 남음', async () => {
    const f = fakeGuild();
    assert.ok(developerActions.has('dev.status.set'));
    assert.equal(run(f, 'dev.status.get').isDefault, true);
    const r = run(f, 'dev.status.set', { messages: ['하나', ' ', '둘 {servers}'], intervalSec: 30 });
    assert.deepEqual(r.messages, ['하나', '둘 {servers}']); assert.equal(r.intervalSec, 30);
    assert.ok(fs.existsSync(path.join(tmp, 'status.json')));
    assert.throws(() => run(f, 'dev.status.set', { messages: ['a'], intervalSec: 1 }), /5~3600/);
    assert.equal(r.showServers, true);
    assert.equal(run(f, 'dev.status.set', { messages: ['하나'], intervalSec: 30, showServers: false }).showServers, false);
    assert.equal(JSON.parse(fs.readFileSync(path.join(tmp, 'status.json'), 'utf8')).showServers, false);
    assert.equal(run(f, 'dev.status.set', { reset: true }).isDefault, true);
    assert.equal(status.statusSettings().showServers, true);
    assert.equal(status.statusSettings().messages.length, status.STATUS_MESSAGES.length);
});

test('유저 등급: 모두가 보는 기능만, 내 티어만 바꿈', async () => {
    const f = fakeGuild();
    const s = await stateFor(f.guild, '555555', 'user');
    for (const k of ['tiers', 'recruits', 'polls', 'levels', 'channels']) assert.ok(k in s, k);
    for (const k of ['warnings', 'automod', 'welcome', 'logs', 'tickets', 'access']) assert.ok(!(k in s), k);
    assert.equal(actionLevel['me.tier.set'], 'user'); assert.equal(actionLevel['tier.set'], undefined);
    await run(f, 'me.tier.set', { userId: '999999', game: 'other', custom: '유저 게임', current: '골드', best: '골드', create: true });
    let st = await guildState(f.guild);
    const g = st.tiers.find(x => x.game === '유저 게임');
    assert.equal(g.entries[0].userId, '555555');
    await run(f, 'me.tier.remove', { userId: '999999', key: g.key });
    st = await guildState(f.guild);
    assert.ok(!st.tiers.some(x => x.key === g.key));
});
