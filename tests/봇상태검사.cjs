const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bot-health-')), root = path.join(__dirname, '..');
process.chdir(tmp); delete process.env.BOT_HEALTH_FILE; delete process.env.pm_id;
process.env.DISCORD_TOKEN ||= 'x'; process.env.DISCORD_CLIENT_ID ||= '1';
const load = f => require(path.join(root, 'dist', f)), H = load('services/botHealth'), { setBots } = load('bots'), { sessions } = load('services/tts'), { expectedCommands } = load('deploy-commands');
const person = (id, bot = false) => [id, { id, user: { bot } }];
const guild = (id, memberCount, people) => ({ id, name: '서버' + id, memberCount, members: { list: async ({ after, limit, cache }) => {
    assert.equal(cache, false); // 램을 아끼려고 남기지 않아요
    if (!people) throw new Error('권한 없음');
    return new Map(people.filter(([x]) => !after || BigInt(x) > BigInt(after)).slice(0, limit)); } } });
const bot = (guilds, role, o = {}) => ({ isReady: () => o.ready !== false, ws: { ping: o.ping ?? 40 }, readyTimestamp: Date.now(), guilds: { cache: new Map(guilds.map(g => [g.id, g])) }, channels: { cache: new Map() },
    application: { commands: { fetch: async () => new Map(expectedCommands(role).slice(o.miss || 0).map((name, i) => [i, { name }])) } } });
const A = guild('1', 1500, Array.from({ length: 1500 }, (_, i) => person(String(1000 + i), i === 0))), B = guild('2', 3, [person('1001'), person('1000', true), person('9000')]), C = guild('3', 7, null);
const fresh = (m = {}, g = {}) => { H.resetHealthMemory(); sessions.clear(); setBots(bot([A, B], 'member', m), bot([B, C], 'manager', g)); };
const one = (list, id) => list.find(x => x.id === id);

test('서버는 한 번만 세고, 인원은 더한 수와 겹치지 않게 센 수를 따로 알려 줘요', async () => {
    fresh(); let i = await H.healthInfo();
    assert.equal(i.servers, 3); assert.equal(i.both, 1); assert.equal(i.members, 1510); assert.equal(i.people, null);
    assert.deepEqual(i.bots.map(b => [b.servers, b.members]), [[2, 1503], [2, 10]]);
    await H.countPeople(); i = await H.healthInfo();
    assert.equal(i.people.people, 1500); assert.equal(i.people.bots, 1); assert.equal(i.people.failed, 1); // 1001은 두 서버에 있지만 한 번만
    const text = fs.readFileSync('data/bot-health.json', 'utf8'); assert.ok(!text.includes('"1001"') && !text.includes('9000'), '사용자 ID는 저장하지 않아요');
});

test('컴퓨터 숫자를 읽어요', () => {
    const m = H.memory('MemTotal:  1000 kB\nMemFree: 10 kB\nMemAvailable: 400 kB\nSwapTotal: 200 kB\nSwapFree: 150 kB\n');
    assert.equal(m.used, 600 * 1024); assert.equal(m.swapUsed, 50 * 1024);
    assert.equal(H.netBytes('Inter-|\n lo: 9 0 0 0 0 0 0 0 9 0\n  ens3: 100 1 0 0 0 0 0 0 50 1 0\n'), 150); assert.equal(H.netBytes(''), null);
});

test('인터넷 사용량: 처음 값은 세지 않고, 컴퓨터를 다시 켜도 이어서 더해요', async () => {
    fresh(); fs.rmSync('data/bot-health.json', { force: true });
    H.addNet(1000); H.addNet(1500); H.addNet(200); H.addPoint();
    const at = b => H.healthInfo(Date.now(), [], 0, b), i = await at(200); assert.equal(i.net.month, 700);
    assert.equal((await at(260)).net.today, 760); assert.equal((await at(50)).net.today, 750); // 저장하기 전에 쓴 양도 보여요 assert.equal(i.points.at(-1).net, 700);
    H.flushHealth(); H.resetHealthMemory(); H.addNet(300); assert.equal((await at(300)).net.month, 800);
});

test('점검: 괜찮으면 모두 괜찮고, 문제가 있으면 맨 위에 고치는 방법과 함께 나와요', async () => {
    fresh(); let r = await H.runChecks();
    for (const id of ['bot-member', 'bot-manager', 'data', 'commands', 'voice', 'errors']) assert.equal(one(r, id).state, 'ok', id);
    fresh({ miss: 2 }, { ready: false }); fs.mkdirSync('data', { recursive: true }); fs.writeFileSync('data/a.json.tmp', '{'); fs.utimesSync('data/a.json.tmp', 1, 1);
    r = await H.runChecks();
    assert.equal(r[0].state, 'bad'); assert.equal(one(r, 'bot-manager').fix, 'restart'); assert.equal(one(r, 'commands').fix, 'commands'); assert.equal(one(r, 'data').fix, 'tidy');
    await H.fixes.tidy(); assert.ok(!fs.existsSync('data/a.json.tmp'));
    fs.writeFileSync('data/broken.json', '{'); r = await H.runChecks(); assert.equal(one(r, 'data').state, 'bad'); assert.equal(one(r, 'data').fix, undefined); assert.ok(fs.existsSync('data/broken.json')); fs.rmSync('data/broken.json');
});

test('멈춘 음성 연결만 끊어요', async () => {
    fresh(); const gone = [], s = (id, status) => sessions.set(id, { connection: { state: { status } }, destroy() { gone.push(id); sessions.delete(id); } });
    s('1', 'ready'); s('2', 'connecting');
    await H.runChecks(Date.now() - 60000); const r = await H.runChecks(); assert.equal(one(r, 'voice').fix, 'voice');
    await H.fixes.voice(); assert.deepEqual(gone, ['2']); sessions.clear();
});

test('로그는 최근 것만 남기고, 오류에 들어간 토큰은 가려요', async () => {
    const f = path.join(tmp, 'out.log'); fs.writeFileSync(f, 'a'.repeat(3 * 1048576) + '끝'); process.env.pm_out_log_path = f;
    await H.fixes.logs(); assert.equal(fs.statSync(f).size, 1048576); assert.ok(fs.readFileSync(f, 'utf8').endsWith('끝')); delete process.env.pm_out_log_path;
    fresh(); const t = 'M'.repeat(26) + '.Gabcde.' + 'x'.repeat(38); H.noteError(['로그인 실패', new Error('token=' + t + ' https://discord.com/api/webhooks/123/abcDEF')]);
    const e = (await H.healthInfo()).errors[0].text; assert.ok(!e.includes(t) && !e.includes('abcDEF')); assert.match(e, /로그인 실패/);
});

test('pm2가 돌보지 않으면 다시 켜지 않고, 모든 작업은 개발자만 해요', () => {
    assert.throws(() => H.fixes.restart(), /pm2/); assert.ok(H.canRestart({ pm_id: '0' })); assert.ok(!H.isFix('constructor'));
    const { developerActions, actions } = load('web/api'), names = Object.keys(actions).filter(a => a.startsWith('dev.health.'));
    assert.equal(names.length, 4); for (const a of names) assert.ok(developerActions.has(a), a);
});

test('우리 서버를 빼면 서버 수, 인원, 횟수, 목록에서 모두 빠져요', async () => {
    const { clove, support } = H.OWN_SERVERS, U = load('services/featureUsage');
    const c = guild(clove, 3, [person('1'), person('2'), person('3')]), s = guild(support, 2, [person('3'), person('4')]), o = guild('50', 2, [person('1'), person('5')]);
    H.resetHealthMemory(); setBots(bot([c, s, o], 'member'), bot([c, o], 'manager')); await H.countPeople();
    U.countUse(clove, 'tts', '1'); U.countUse('50', 'tts', '5');
    const see = async skip => { const i = await H.healthInfo(Date.now(), H.ownList(skip)); return [i.servers, i.members, i.both, i.people.people, i.bots[0].servers, i.bots[0].members, i.bots[0].today, i.bots[1].servers, i.list.length]; };
    assert.deepEqual(await see([]), [3, 7, 2, 5, 3, 7, 2, 2, 3]);
    assert.deepEqual(await see(['clove']), [2, 4, 1, 4, 2, 4, 1, 1, 2]);
    assert.deepEqual(await see(['support']), [2, 5, 2, 4, 2, 5, 2, 2, 2]);
    assert.deepEqual(await see(['support', 'clove']), [1, 2, 1, 2, 1, 2, 1, 1, 1]);
    assert.deepEqual(H.ownList(['constructor', 3]), []); assert.deepEqual(H.ownList('clove'), []);
    // 일주일 전과 견줄 때도 같은 서버를 빼요. 그때 우리 서버 인원을 적어 두지 않았으면 견주지 않아요.
    const at = Date.now() + 7 * 864e5; H.addPoint(); let i = await H.healthInfo(at, ['clove']); assert.deepEqual(i.week, { servers: 0, members: 0 });
    H.flushHealth(); const f = 'data/bot-health.json', d = JSON.parse(fs.readFileSync(f, 'utf8')); for (const x of Object.values(d.days)) delete x.own; delete d.people.except; fs.writeFileSync(f, JSON.stringify(d)); H.resetHealthMemory();
    i = await H.healthInfo(at, ['clove']); assert.equal(i.week, null); assert.equal(i.people, null); assert.ok((await H.healthInfo(at)).week);
});

test('실시간: 새 점이 없으면 그래프를 다시 보내지 않아요', async () => {
    fresh(); H.addPoint(); const a = await H.healthInfo(), last = a.points.at(-1).at;
    assert.equal((await H.healthInfo(Date.now(), [], last)).points, null); assert.ok((await H.healthInfo(Date.now(), [], last - 1)).points.length);
    for (const v of [a.cpu.now, (await H.healthInfo()).cpu.now]) assert.ok(v >= 0 && v <= 100);
});
