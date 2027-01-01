const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http'), crypto = require('node:crypto');

// 데이터 파일은 임시 폴더에 두고, 기다리는 시간은 짧게 줄여요.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'livesync-'));
Object.assign(process.env, { LIVE_PUSH_MS: '40', LIVE_POST_MS: '60', LIVE_PEOPLE_MS: '30', LIVE_PING_MS: '60', PUBLIC_DASHBOARD_URL: 'https://dash.example.com', WEB_SESSIONS_FILE: path.join(tmp, 'sessions.json') });
const token = who => 'tok-' + who, hash = s => crypto.createHash('sha256').update(s).digest('hex');
const [OWNER, MANAGER, MEMBER, OUTSIDER] = ['100001', '100002', '100003', '100009'];
fs.writeFileSync(process.env.WEB_SESSIONS_FILE, JSON.stringify(Object.fromEntries([OWNER, MANAGER, MEMBER, OUTSIDER].map(u => [hash(token(u)), { userId: u, username: 'u' + u, expires: Date.now() + 3_600_000 }]))));
process.chdir(tmp);
const root = path.join(__dirname, '..');
const { Client, ClientUser, Events, AuditLogEvent, ChannelType, PermissionFlagsBits } = require(path.join(root, 'node_modules/discord.js'));
const live = require(path.join(root, 'dist/services/liveSync'));
const { setBots } = require(path.join(root, 'dist/bots'));
const { createWebHandler } = require(path.join(root, 'dist/webPanel'));
const { webConfig } = require(path.join(root, 'dist/web/auth'));
const { actions, actionLevel, stateFor } = require(path.join(root, 'dist/web/api'));
const { data: command } = require(path.join(root, 'dist/commands/live-sync'));
const sleep = ms => new Promise(r => setTimeout(r, ms));

const G = '700001', BOT = '900001', TEXT = 0;
const perm = (...p) => String(p.reduce((a, b) => a | b, 0n));
const roleData = (id, name, position, permissions = '0') => ({ id, name, position, permissions, color: 0, colors: { primary_color: 0, secondary_color: null, tertiary_color: null }, hoist: false, managed: false, mentionable: false, flags: 0 });
const channelData = (id, name, position, extra = {}) => ({ id, name, type: TEXT, position, guild_id: G, topic: null, nsfw: false, rate_limit_per_user: 0, parent_id: null, permission_overwrites: [], ...extra });
const guildData = () => ({
    id: G, name: '스튜디오 민', icon: null, owner_id: OWNER, member_count: 4, verification_level: 1, explicit_content_filter: 0, default_message_notifications: 0, premium_tier: 0, features: [], emojis: [], stickers: [], voice_states: [], presences: [], threads: [], stage_instances: [], guild_scheduled_events: [],
    roles: [roleData(G, '@everyone', 0, perm(PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages)), roleData('500001', '봇', 9, perm(PermissionFlagsBits.Administrator)), roleData('500002', '매니저', 5, perm(PermissionFlagsBits.ManageGuild)), roleData('500003', '회원', 1)],
    channels: [channelData('800001', '일반', 0), channelData('800002', '공지', 1), channelData('800009', '관리실', 2)],
    members: [[BOT, ['500001'], true], [OWNER, []], [MANAGER, ['500002']], [MEMBER, ['500003']]].map(([id, roles, bot]) => ({ user: { id, username: 'u' + id, discriminator: '0', bot: !!bot }, roles, joined_at: '2026-01-01T00:00:00Z', flags: 0 })),
});
/** 진짜 discord.js 구조에 디스코드가 보내는 것과 같은 데이터를 넣어요(네트워크 없이). */
function bot() {
    const c = new Client({ intents: [] });
    c.user = new ClientUser(c, { id: BOT, username: 'minjunbot', discriminator: '0', bot: true });
    const g = c.guilds._add(guildData());
    g.members.fetch = async q => { if (typeof q === 'string') { const m = g.members.cache.get(q); if (!m) throw new Error('Unknown Member'); return m; } return q === undefined ? g.members.cache : new Map(); };
    const sent = [];
    for (const ch of g.channels.cache.values()) ch.send = async m => { sent.push({ to: ch.id, ...m, embeds: m.embeds.map(e => e.toJSON()) }); };
    return { c, g, sent };
}
const { c, g, sent } = bot();
c.isReady = () => true;
setBots(c, null);
live.registerLiveSync(c);
const batches = [];
live.onLive(b => batches.push(b));
const settle = async () => { await sleep(90); return batches.splice(0); };
const texts = b => b.flatMap(x => x.changes.map(y => live.changeText(y)));
const A = c.actions;
const editChannel = d => { const r = A.ChannelUpdate.handle(d); c.emit(Events.ChannelUpdate, r.old, r.updated); };

test('채널·역할·서버·이모지 변경을 알아채고 한 묶음으로 모아요', async () => {
    A.ChannelCreate.handle(channelData('800003', '새소식', 3));
    editChannel(channelData('800001', '수다방', 0, { topic: '편하게 얘기해요' }));
    A.GuildRoleCreate.handle({ guild_id: G, role: roleData('500004', '손님', 2) });
    A.GuildRoleUpdate.handle({ guild_id: G, role: { ...roleData('500003', '회원', 1, perm(PermissionFlagsBits.AttachFiles)), color: 255 } });
    const { channels: _c, members: _m, roles: _r, ...info } = guildData(); // 서버 변경 신호에는 채널과 멤버가 없어요. 역할은 지금 그대로라서 뺐어요
    A.GuildUpdate.handle({ ...info, name: '스튜디오 민준', verification_level: 2 });
    A.GuildEmojiCreate.handle(g, { id: '600001', name: 'wave', roles: [], animated: false, available: true, managed: false, require_colons: true });
    const b = await settle();
    assert.equal(b.length, 1);
    assert.deepEqual(texts(b), ['채널 추가 · #새소식', '채널 이름 변경 · #일반 → #수다방 (주제)', '역할 추가 · @손님', '역할 설정 변경 · @회원 (권한, 색)', '서버 이름 변경 · 스튜디오 민 → 스튜디오 민준 (보안 수준)', '이모지 추가 · wave']);
    assert.equal(b[0].rev, live.liveRev(G));
    assert.deepEqual(live.recentChanges(G).map(x => x.name)[0], 'wave');
    // 권한만 바뀐 것도 알아채요
    editChannel(channelData('800002', '공지', 1, { permission_overwrites: [{ id: '500003', type: 0, allow: '0', deny: '2048' }] }));
    assert.deepEqual(texts(await settle()), ['채널 설정 변경 · #공지 (권한)']);
    A.ChannelDelete.handle(channelData('800003', '새소식', 3));
    assert.deepEqual(texts(await settle()), ['채널 삭제 · #새소식']);
});

test('같은 것이 여러 번 바뀌면 합치고, 되돌리거나 볼 필요 없는 것은 빼요', async () => {
    editChannel(channelData('800001', '하나', 0, { topic: '편하게 얘기해요' }));
    editChannel(channelData('800001', '둘', 0, { topic: '편하게 얘기해요' }));
    assert.deepEqual(texts(await settle()), ['채널 이름 변경 · #수다방 → #둘']);
    editChannel(channelData('800001', '셋', 0, { topic: '편하게 얘기해요' }));
    editChannel(channelData('800001', '둘', 0, { topic: '편하게 얘기해요' }));
    A.ChannelCreate.handle(channelData('800004', '잠깐', 4)); A.ChannelDelete.handle(channelData('800004', '잠깐', 4));
    assert.deepEqual(texts(await settle()), []);
    // 순서를 옮기면 밀린 채널까지 하나로 알려요
    editChannel(channelData('800001', '둘', 1, { topic: '편하게 얘기해요' }));
    editChannel(channelData('800009', '관리실', 3));
    assert.deepEqual(texts(await settle()), ['채널 순서 변경']);
    // 만들면서 밀린 순서는 따로 알리지 않아요
    A.GuildRoleCreate.handle({ guild_id: G, role: roleData('500005', '새 역할', 1) });
    A.GuildRoleUpdate.handle({ guild_id: G, role: { ...roleData('500003', '회원', 2, perm(PermissionFlagsBits.AttachFiles)), color: 255 } });
    assert.deepEqual(texts(await settle()), ['역할 추가 · @새 역할']);
    // 이름이 바뀐 뒤 지워지면 원래 이름으로 알려요
    A.GuildRoleUpdate.handle({ guild_id: G, role: roleData('500005', '바뀐 역할', 1) }); A.GuildRoleDelete.handle({ guild_id: G, role_id: '500005' });
    assert.deepEqual(texts(await settle()), ['역할 삭제 · @새 역할']);
});

test('계속 바뀌어도 오래 미루지 않아요', async () => {
    batches.length = 0;
    for (let n = 0; n < 12; n++) { editChannel(channelData('800009', '관리실', 3, { topic: '글 ' + n })); await sleep(25); }
    assert.ok(batches.length >= 1, '바뀌는 중에도 알려야 해요');
    await settle();
});

test('디스코드 알림: 채널·종류·봇이 바꾼 것 고르기, 누가 바꿨는지', async () => {
    const act = (name, b) => actions[name]({ guild: g, client: c, member: null, userId: OWNER, b });
    assert.throws(() => act('livesync.set', { enabled: true, channelId: '', kinds: ['channel'], skipBot: true }), /채팅 채널/);
    assert.throws(() => act('livesync.set', { enabled: true, channelId: '800009', kinds: [], skipBot: true }), /하나 이상/);
    assert.throws(() => act('livesync.set', { enabled: true, channelId: '800009', kinds: ['constructor'], skipBot: true }), /다시 골라/);
    await assert.rejects(async () => act('livesync.test', {}), /먼저 켜고/);
    act('livesync.set', { enabled: true, channelId: '800009', kinds: ['channel'], skipBot: true });
    assert.equal(actionLevel['livesync.set'], undefined); // 매니저부터
    // 느린 컴퓨터에서는 알림이 늦게 나올 수 있어요. 와야 하는 알림은 3초까지 기다려요.
    const wait = async (want = 0) => { await sleep(260); for (let n = 0; n < 55 && sent.length < want; n++) await sleep(50); batches.length = 0; return sent.splice(0); };

    editChannel(channelData('800001', '*광장*', 1));
    c.emit(Events.GuildAuditLogEntryCreate, { action: AuditLogEvent.ChannelUpdate, targetId: '800001', executorId: MANAGER }, g);
    A.GuildRoleCreate.handle({ guild_id: G, role: roleData('500006', '빼는 종류', 1) });
    let m = await wait(1);
    assert.equal(m.length, 1); assert.equal(m[0].to, '800009');
    const e = m[0].embeds[0];
    assert.match(e.title, /서버 변경사항을 바로 불러왔어요/);
    assert.equal(e.description, `#️⃣ 채널 이름 변경 · **#둘** → <#800001> (주제) · <@${MANAGER}>`);
    assert.deepEqual(m[0].allowedMentions, { parse: [] });
    assert.match(JSON.stringify(m[0].components.map(x => x.toJSON())), /guild=700001#livesync/);
    assert.equal(live.recentChanges(G).find(x => x.id === '800001').by, MANAGER);

    // 봇이 바꾼 것은 기본으로 빼고, 켜면 알려요
    const byBot = name => { editChannel(channelData('800001', name, 1)); c.emit(Events.GuildAuditLogEntryCreate, { action: AuditLogEvent.ChannelUpdate, targetId: '800001', executorId: BOT }, g); };
    byBot('봇이 바꿈'); assert.equal((await wait()).length, 0);
    assert.notEqual(live.recentChanges(G)[0].name, '봇이 바꿈');
    act('livesync.set', { enabled: true, channelId: '800009', kinds: ['channel'], skipBot: false });
    byBot('또 바꿈'); assert.equal((await wait(1)).length, 1);

    await act('livesync.test', {}); m = sent.splice(0);
    assert.match(m[0].embeds[0].footer.text, /시험/);
    // 많이 바뀌면 10줄까지만
    const many = live.noticeEmbed(Array.from({ length: 13 }, (_, n) => ({ kind: 'role', op: 'create', id: String(n), name: 'r' + n, noun: '역할', fields: [], at: 0 }))).toJSON();
    assert.equal(many.description.split('\n').length, 11); assert.match(many.description, /3건이 더/);
    act('livesync.set', { enabled: false, channelId: '800009', kinds: ['channel'], skipBot: true });
    editChannel(channelData('800001', '꺼짐', 1)); assert.equal((await wait()).length, 0);
});

test('대시보드 연결: 로그인·서버 멤버만, 등급별로 보여 주는 만큼만 보내요', async () => {
    const web = http.createServer(); await new Promise(r => web.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${web.address().port}`;
    const cfg = webConfig({ DISCORD_CLIENT_ID: '1234567', DISCORD_CLIENT_SECRET: 's', PUBLIC_DASHBOARD_URL: base });
    web.on('request', createWebHandler(c, cfg));
    after(() => { web.closeAllConnections(); web.close(); });
    const head = who => { require(path.join(root, 'dist/services/consent')).agree(String(who), 'dashboard'); return { Cookie: 'studio_session=' + token(who) }; };
    const connect = async who => {
        const ctl = new AbortController(), res = await fetch(`${base}/api/live?guildId=${G}`, { headers: head(who), signal: ctl.signal });
        const got = []; let raw = '', closed = false;
        if (res.status === 200) void (async () => { const dec = new TextDecoder(); try { for await (const x of res.body) { raw += dec.decode(x, { stream: true }); let at; while ((at = raw.indexOf('\n\n')) >= 0) { const part = raw.slice(0, at); raw = raw.slice(at + 2); if (part.startsWith('event:')) { const [ev, d] = part.split('\n'); got.push([ev.slice(7), JSON.parse(d.slice(6))]); } else got.push(['ping']); } } } catch { /* 끊음 */ } closed = true; })();
        return { res, got, stop: () => ctl.abort(), take: async ev => { await sleep(120); return got.splice(0).filter(x => x[0] === ev).map(x => x[1]); }, isClosed: () => closed };
    };
    assert.equal((await fetch(`${base}/api/live?guildId=${G}`)).status, 401);
    assert.equal((await connect(OUTSIDER)).res.status, 403);
    const boss = await connect(MANAGER), user = await connect(MEMBER);
    assert.match(boss.res.headers.get('content-type'), /text\/event-stream/);
    assert.match(boss.res.headers.get('cache-control'), /no-transform/);
    await sleep(100);
    assert.equal(boss.got[0][0], 'hello'); assert.equal(boss.got[0][1].rev, live.liveRev(G));
    // 열어 둔 화면이 새 기능을 알아채는 소식 번호. 일반 멤버도 받아요
    const { CHANGELOG } = require(path.join(root, 'dist/services/changelog'));
    for (const who of [boss, user]) assert.equal(who.got[0][1].news[0], CHANGELOG[0].id);
    assert.ok(boss.got.some(x => x[0] === 'ping')); boss.got.length = user.got.length = 0;

    editChannel(channelData('800009', '비밀 회의', 3));
    const [m] = await boss.take('change'), [u] = await user.take('change');
    assert.equal(m.count, 1); assert.equal(m.first, '채널 이름 변경 · #관리실 → #비밀 회의 (주제)'); assert.equal(m.minor, false);
    assert.equal(u.count, 0); assert.ok(!JSON.stringify(u).includes('비밀'), '일반 멤버에게 채널 이름을 보내면 안 돼요');
    // 새로 불러온 정보에 번호가 들어 있어서 화면이 이미 최신인지 알 수 있어요
    const fresh = await (await fetch(`${base}/api/guild?guildId=${G}`, { headers: head(MANAGER) })).json();
    assert.deepEqual(fresh.live, { boot: m.boot, rev: m.rev });
    assert.ok(fresh.channels.some(x => x.name === '비밀 회의')); assert.equal(fresh.liveSync.recent[0].text, m.first);

    // 멤버 수는 알림 없이
    A.GuildMemberRemove.handle({ guild_id: G, user: { id: OWNER, username: 'x', discriminator: '0' } }, { status: 0 });
    const [p] = await boss.take('change'); assert.equal(p.count, 0); assert.equal(p.minor, true); assert.equal(p.guild.memberCount, 3);

    // 내 역할이 바뀌면 내 화면에만 등급을 알려요
    const roles = (id, list) => c.actions.GuildMemberUpdate.handle({ guild_id: G, user: { id, username: 'u' + id, discriminator: '0' }, roles: list, joined_at: '2026-01-01T00:00:00Z', flags: 0 }, { status: 0 });
    user.got.length = 0; roles(MEMBER, ['500002']);
    const mine = await user.take('change'); assert.equal(mine.length, 1); assert.equal(mine[0].level, 'manager');
    assert.equal((await boss.take('change')).length, 0);

    // 서버에서 나가면 다음 신호 때 끊겨요
    g.members.cache.delete(MEMBER); editChannel(channelData('800009', '비밀 회의 2', 3));
    assert.equal((await user.take('gone')).length, 1); assert.ok(user.isClosed());
    // 로그아웃하면 끊겨요
    await fetch(base + '/auth/logout', { method: 'POST', headers: { ...head(MANAGER), 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal((await boss.take('gone')).length, 1); assert.ok(boss.isClosed());
});

test('한 사람이 여는 연결 수를 제한하고, 끊으면 다시 열 수 있어요', async () => {
    const { openLive } = require(path.join(root, 'dist/web/live'));
    const { EventEmitter } = require('node:events');
    const fake = () => Object.assign(new EventEmitter(), { writableEnded: false, writeHead() {}, write() {}, end() { this.writableEnded = true; } });
    const list = Array.from({ length: 10 }, fake), view = { guildId: G, userId: '1', level: 'user', alive: () => true, check: async () => null };
    for (const r of list) assert.equal(openLive(new EventEmitter(), r, {}, view), true);
    assert.equal(openLive(new EventEmitter(), fake(), {}, view), false);
    list[0].emit('close'); const again = fake();
    assert.equal(openLive(new EventEmitter(), again, {}, view), true);
    for (const r of [...list, again]) r.emit('close');
});

test('개발자가 업데이트 소식을 접속 중인 사람에게 다시 띄워요', async () => {
    const { openLive } = require(path.join(root, 'dist/web/live')), { EventEmitter } = require('node:events');
    const { developerActions } = require(path.join(root, 'dist/web/api')), { CHANGELOG } = require(path.join(root, 'dist/services/changelog'));
    for (const k of ['dev.news.info', 'dev.news.replay']) assert.ok(developerActions.has(k) && actions[k], k);
    const run = b => actions['dev.news.replay']({ client: c, guild: g, member: null, userId: OWNER, b });
    const entryId = CHANGELOG[1].id;
    assert.throws(() => run({ entryId, scope: 'all' }), /열어 둔 사람이 없어요/);
    const fake = () => Object.assign(new EventEmitter(), { writableEnded: false, out: '', writeHead() {}, write(s) { this.out += s; }, end() { this.writableEnded = true; } });
    const [a, b, other] = [fake(), fake(), fake()], view = (guildId, userId) => ({ guildId, userId, level: 'user', alive: () => true, check: async () => null });
    openLive(new EventEmitter(), a, {}, view(G, '1')); openLive(new EventEmitter(), b, {}, view(G, '1')); openLive(new EventEmitter(), other, {}, view('700002', '2'));
    assert.deepEqual(actions['dev.news.info']({ guild: g }), { all: 2, here: 1 });
    assert.throws(() => run({ entryId: '없는소식', scope: 'all' }), /소식을 골라/);
    assert.throws(() => run({ entryId, scope: '아무나' }), /누구에게/);
    assert.deepEqual(run({ entryId, scope: 'here' }), { count: 1 });
    for (const r of [a, b]) assert.match(r.out, new RegExp('event: news\\ndata: {"id":"' + entryId));
    assert.ok(!other.out.includes('event: news'));
    assert.throws(() => run({ entryId, scope: 'all' }), /초 뒤에/);
    for (const r of [a, b, other]) r.emit('close');
});

test('화면 데이터는 매니저부터, 명령어는 서버 관리 권한', async () => {
    const full = await stateFor(g, MANAGER, 'manager');
    assert.deepEqual(Object.keys(full.liveSync.kinds), ['channel', 'role', 'server', 'emoji']);
    assert.ok(!('liveSync' in await stateFor(g, MANAGER, 'user')));
    const j = command.toJSON();
    assert.equal(j.name, '변경알림'); assert.equal(j.default_member_permissions, String(PermissionFlagsBits.ManageGuild));
    assert.equal(ChannelType.GuildText, TEXT);
});
