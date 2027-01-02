const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { EventEmitter } = require('node:events');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'safe-')), root = path.join(__dirname, '..');
process.chdir(tmp); process.env.DISCORD_TOKEN ||= 'test'; process.env.DISCORD_CLIENT_ID ||= '1';
process.env.DASHBOARD_DEVELOPER_IDS = '900000'; process.env.DASHBOARD_DEV_GUILD_IDS = '800000'; delete process.env.PUBLIC_DASHBOARD_URL; delete process.env.DASHBOARD_ADMIN_IDS;
const load = f => require(path.join(root, 'dist', f)), { setBots } = load('bots'), HOUR = 3_600_000, DAY = 24 * HOUR;
const C = load('services/crashGuard'), L = load('services/blocklist'), K = load('services/consent'), B = load('services/dataBackup'), H = load('services/firstHello'), Q = load('services/inquiry'), S = load('commands/status');
const text = p => JSON.stringify([p.content, ...(p.embeds || []).map(e => e.toJSON()), ...(p.components || []).map(r => r.toJSON())]);

test('오류 하나로는 꺼지지 않고, 1분 안에 아주 많이 나면 한 번만 다시 켜요', () => {
    const real = console.error; console.error = () => {}; let gone = 0; const out = () => gone++;
    try {
        C.resetCrashGuard(); const bot = new EventEmitter(), had = ['unhandledRejection', 'uncaughtException'].map(e => [e, process.listeners(e)]);
        C.guardCrashes([bot, null], out); bot.emit('error', new Error('x')); assert.equal(gone, 0);
        for (const [e, l] of had) for (const f of process.listeners(e)) if (!l.includes(f)) process.off(e, f);
        C.resetCrashGuard(); for (let n = 0; n < 60; n++) C.noteCrash('t', new Error('x'), out, n * 10_000); assert.equal(gone, 0, '드문드문 나면 계속 일해요');
        C.resetCrashGuard(); for (let n = 0; n < C.LIMIT + 5; n++) C.noteCrash('t', new Error('x'), out, 1e9 + n); assert.equal(gone, 1);
    } finally { console.error = real; }
});

const press = async o => { const out = [], i = { user: { id: o.user }, isAutocomplete: () => !!o.auto, isRepliable: () => !o.auto, reply: async p => { out.push(p); }, respond: async p => { out.push(p); }, ...(o.command ? { commandName: o.command } : { customId: o.id }) }; return [await L.blockGate(i), out]; };
test('막은 사람은 명령어와 기록에서 빠지고, 도움을 청하는 버튼은 그대로 써요', async () => {
    K.agree('100001', 'discord'); assert.equal(K.active('100001'), true);
    L.block('users', '100001', '도배했어요', '이름'); assert.equal(K.active('100001'), false); assert.equal(K.mayRecord({ id: '100001' }), false); assert.equal(K.agreed('100001'), true);
    const [stop, out] = await press({ user: '100001', command: '레벨' }); assert.equal(stop, true); assert.match(out[0].content, /도배했어요/); assert.equal(out[0].ephemeral, true);
    assert.deepEqual(await press({ user: '100001', command: '레벨', auto: true }), [true, [[]]]);
    for (const command of ['문의', '상태', '내정보삭제', '이의제기']) assert.equal((await press({ user: '100001', command }))[0], false);
    for (const id of ['verify:start', 'create-ticket-menu', 'consent:withdraw', 'delete-my-data:yes', 'dm:start']) assert.equal((await press({ user: '100001', id }))[0], false, id);
    assert.equal((await press({ user: '100001', id: 'tts:voice' }))[0], true); assert.equal((await press({ user: '100002', command: '레벨' }))[0], false);
    L.resetBlocklist(); assert.equal(L.userBlock('100001').reason, '도배했어요', '다시 켜도 남아요'); assert.equal(L.userBlock('constructor'), null);
    L.unblock('users', '100001'); assert.equal(K.active('100001'), true);
});
test('개발자와 개발자 서버는 막을 수 없고, 막은 서버에서는 나와요', async () => {
    assert.throws(() => L.block('users', '900000', 'x', 'n'), /개발자 계정/); assert.throws(() => L.block('guilds', '800000', 'x', 'n'), /테스트 서버/);
    assert.throws(() => L.block('users', 'abc', 'x', 'n'), /숫자/); assert.throws(() => L.block('users', '100003', ' ', 'n'), /사유/);
    const left = [], guild = id => ({ id, name: 's', leave: async () => { left.push(id); } }); L.block('guilds', '700001', '악용', 's');
    assert.equal(await L.leaveIfBlocked(guild('700002')), false); await L.leaveBlocked({ guilds: { cache: new Map([['700001', guild('700001')], ['700002', guild('700002')]]) } }); assert.deepEqual(left, ['700001']);
    assert.equal(fs.statSync('data/blocklist.json').mode & 0o777, 0o600);
});

// DM을 받는 가짜 개발자예요.
function dev(o = {}) { const sent = [], gone = []; setBots({ isReady: () => true, users: { cache: new Map(), fetch: async () => ({ send: async p => { if (o.closed) throw new Error('닫힘'); sent.push(p); return { id: 'm' + sent.length, channelId: 'c' }; } }) }, channels: { fetch: async () => ({ isTextBased: () => true, messages: { delete: async id => { gone.push(id); } } }) } }, null); return { sent, gone }; }
test('기록을 잠가서 백업하고, 열쇠로 그대로 되살려요', async () => {
    fs.mkdirSync('data/sub', { recursive: true }); fs.writeFileSync('data/fake.json', '{"레벨":"비밀값"}'); fs.writeFileSync('data/sub/a.json', '[1]'); fs.writeFileSync('data/.env.bak', 'TOKEN'); fs.writeFileSync('data/web-sessions.json', '{}'); fs.writeFileSync('data/x.json.tmp', ''); fs.writeFileSync('giveaways.json', '[]');
    const d = dev(), now = Date.parse('2027-01-02T20:00:00Z'); await B.runBackup(now);
    const f = 'backup/studiomin-2027-01-03.smbk', box = fs.readFileSync(f), key = B.backupKey(); assert.equal(fs.statSync(f).mode & 0o777, 0o600); assert.equal(fs.statSync('backup/key').mode & 0o777, 0o600);
    assert.ok(!box.includes('비밀값')); assert.equal(d.sent.length, 1); assert.ok(box.equals(d.sent[0].files[0].attachment)); assert.ok(!text({ content: d.sent[0].content }).includes(key), '열쇠는 DM으로 보내지 않아요');
    const { restore } = require(path.join(root, 'scripts/restore-backup.cjs')), r = restore([f], key, 'out'); assert.equal(r.at, now);
    assert.equal(fs.readFileSync('out/data/fake.json', 'utf8'), '{"레벨":"비밀값"}'); assert.equal(fs.readFileSync('out/data/sub/a.json', 'utf8'), '[1]'); assert.ok(fs.existsSync('out/giveaways.json'));
    for (const no of ['data/.env.bak', 'data/web-sessions.json', 'data/x.json.tmp', 'backup/key']) assert.ok(!fs.existsSync('out/' + no), no);
    assert.throws(() => restore([f], key, 'out'), /비어 있지 않은/); assert.throws(() => restore([f], Buffer.alloc(32).toString('base64url'), 'out2'), /열쇠/);
    // 조각으로 나눠 받은 것도 이어 붙여요.
    fs.writeFileSync('p.1', box.subarray(0, 100)); fs.writeFileSync('p.2', box.subarray(100)); assert.equal(restore(['p.1', 'p.2'], key, 'out3').count, r.count);
    const evil = B.seal(require('node:zlib').gzipSync(JSON.stringify({ at: 1, files: { '../밖.txt': '' } })), key); fs.writeFileSync('evil', evil); assert.throws(() => restore(['evil'], key, 'out4'), /이상한 파일/);
    assert.equal(B.backupInfo(now).ok, true); assert.equal(B.backupInfo(now).keySaved, false); B.markKeySaved(); assert.equal(B.backupInfo(now).keySaved, true); assert.equal(B.backupKey(), key);
});
test('14일이 지난 백업은 파일과 DM을 지우고, DM을 못 보내면 알려 줘요', async () => {
    const d = dev(), now = Date.parse('2027-01-20T20:00:00Z'); fs.utimesSync('backup/studiomin-2027-01-03.smbk', new Date(now - 15 * DAY), new Date(now - 15 * DAY)); await B.runBackup(now);
    assert.ok(!fs.existsSync('backup/studiomin-2027-01-03.smbk')); assert.deepEqual(d.gone, ['m1']);
    const real = console.error; console.error = () => {}; try { dev({ closed: true }); await B.runBackup(now + DAY); } finally { console.error = real; }
    const i = B.backupInfo(now + DAY); assert.equal(i.ok, false); assert.match(i.sendError, /DM으로 보내지 못했어요/); assert.equal(i.at, now + DAY);
});
test('백업은 한국 시간 새벽 4시가 지나면 하루에 한 번 해요', () => {
    const four = Date.parse('2027-01-03T04:00:00+09:00'), s = (at, sentAt = at, tried = at) => ({ at, sentAt, tried });
    assert.equal(B.backupDue(four + 1000, s(four - HOUR * 2)), true); assert.equal(B.backupDue(four - 1000, s(four - HOUR * 2)), false); assert.equal(B.backupDue(four + 20 * HOUR, s(four + 60_000)), false);
    assert.equal(B.backupDue(four + 2 * HOUR, s(four + 60_000, 0)), true, 'DM을 못 보냈으면 다시 해요'); assert.equal(B.backupDue(four + 10 * 60_000, s(0, 0, four + 60_000)), false, '실패하면 한 시간 뒤에'); assert.equal(B.backupDue(four, s(0)), true);
});

test('처음 초대하면 봇이 쓸 수 있는 채널에 한 번 안내해요', async () => {
    const perms = (...no) => () => ({ has: p => [].concat(p).every(x => !no.includes(x)) }), { PermissionFlagsBits: P } = require(path.join(root, 'node_modules/discord.js')), sent = [];
    const ch = (id, pos, f) => ({ id, type: 0, rawPosition: pos, permissionsFor: f, send: async p => { sent.push([id, p]); } });
    setBots({ isReady: () => true, guilds: { cache: new Map() } }, null);
    const g = { id: '600000', members: { me: {} }, systemChannel: ch('sys', 9, perms(P.SendMessages)), channels: { cache: new Map([['b', ch('b', 2, perms(P.EmbedLinks))], ['a', ch('a', 1, perms(P.SendMessages))], ['c', ch('c', 3, perms())]]) } };
    assert.equal(await H.sayHello(g, 'member'), true); assert.equal(sent[0][0], 'b'); assert.match(sent[0][1].content, /민쭌봇채널 세팅/, '임베드를 못 쓰면 글로 보내요');
    g.systemChannel = ch('sys', 9, perms()); await H.sayHello(g, 'manager'); assert.equal(sent[1][0], 'sys'); assert.match(text(sent[1][1]), /관리템플릿 시작/); assert.doesNotMatch(text(sent[1][1]), /민쭌봇채널/);
    g.systemChannel = null; g.channels.cache.clear(); assert.equal(await H.sayHello(g, 'member'), false);
    // 안내에 적은 명령어가 정말 있는지 봐요.
    const names = new Set(Object.values(load('commands').commands).map(c => c.data.name)); for (const r of ['member', 'manager']) for (const [, n] of text(H.helloMessage(r, '600000')).matchAll(/`\/([^ `]+)/g)) assert.ok(names.has(n), n);
});

test('/문의는 먼저 안내하고, 동의한 뒤에 쓴 글만 개발자에게 전달해요', async () => {
    const d = dev(), out = [], i = (o = {}) => { const x = { client: {}, user: { id: '100010', username: 'u', globalName: '이름', displayAvatarURL: () => '' }, isButton: () => !o.text, isModalSubmit: () => !!o.text, fields: { getTextInputValue: () => o.text }, ...o }; for (const k of ['reply', 'update', 'showModal', 'deferReply', 'editReply']) x[k] = async p => { out.push([k, p]); }; return x; };
    await Q.openInquiry(i(), 'member'); assert.equal(out[0][0], 'reply'); assert.equal(out[0][1].ephemeral, true); assert.match(text(out[0][1]), /개발자가 대화 내용을 볼 수 있어요/); assert.match(text(out[0][1]), /dm:write/); assert.ok(!fs.existsSync('data/inquiries.json'));
    await Q.handleInquiryInteraction(i({ customId: 'dm:write' })); assert.equal(out.at(-1)[0], 'showModal'); assert.equal(d.sent.length, 0);
    await Q.handleInquiryInteraction(i({ customId: 'dm:ask', text: '소리가 안 나요' })); assert.match(out.at(-1)[1].content, /전달했어요/); assert.equal(d.sent.length, 1); assert.match(text(d.sent[0]), /소리가 안 나요/);
    await Q.openInquiry(i(), 'member'); assert.equal(out.at(-1)[0], 'showModal', '문의 중이면 바로 글을 써요');
    Q.blockPerson(Q.inquiryBoard().list[0].id, true); await Q.openInquiry(i(), 'member'); assert.match(out.at(-1)[1].content, /받지 않아요/);
});
test('/상태는 두 봇의 연결과 점검을 그대로 보여 줘요', () => {
    const M = load('services/maintenance'), c = (ready, ping = 50) => ({ isReady: () => ready, ws: { ping }, readyTimestamp: 1e12 });
    setBots(c(true), c(true)); assert.match(text(S.statusMessage()), /모두 잘 돌아가고 있어요/); setBots(c(true, 900), null); assert.match(text(S.statusMessage()), /조금 느려요/);
    setBots(c(true), c(false)); assert.match(text(S.statusMessage()), /연결이 끊긴 봇/);
    setBots(c(true), c(true)); M.setFeatureMaintenance(['tts'], { urgent: false, startAt: Date.now() - 1000, endAt: Date.now() + HOUR, reason: '' }); assert.match(text(S.statusMessage()), /점검하는 기능이 있어요/); M.setFeatureMaintenance(['tts'], { off: true });
});
test('봇이 꺼졌을 때 개발자에게 바로 DM을 보내요', async () => {
    const { tell } = require(path.join(root, 'scripts/tell-developer.cjs')), calls = [], get = async (url, o) => { calls.push([url, JSON.parse(o.body)]); return { ok: true, json: async () => ({ id: '5' }) }; };
    await tell('down', { DISCORD_TOKEN: 't', DASHBOARD_DEVELOPER_IDS: '1, 2' }, get); assert.equal(calls.length, 4); assert.match(calls[1][0], /channels\/5\/messages$/); assert.match(calls[1][1].content, /꺼졌거나/);
    await assert.rejects(tell('x; rm', {}, get), /골라 주세요/); await assert.rejects(tell('up', { DASHBOARD_DEVELOPER_IDS: '' }, get), /없어요/);
});
