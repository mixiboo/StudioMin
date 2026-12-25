'use strict';
// 추천하고 열기: 잠금, 추천 확인, 쌓이는 시간, 항상 열어 둘 서버를 검사해요. 추천 사이트는 가짜로 대신해요.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'votes-'));
process.chdir(dir);
process.env.VOTES_FILE = path.join(dir, 'votes.json');
process.env.DISCORD_CLIENT_ID = '111111111111111111'; process.env.MANAGER_CLIENT_ID = '222222222222222222';
delete process.env.KOREANBOTS_TOKEN_MEMBER; delete process.env.KOREANBOTS_TOKEN_MANAGER;
const root = path.resolve(__dirname, '..'), load = p => require(path.join(root, 'dist', p));
const bots = load('bots'), V = load('services/voteUnlock'), F = load('features/vote'), H = V.HOUR;
const HOME = '900000000000000001', NEW = '900000000000000002', NEW2 = '900000000000000003';
const T0 = Date.now();

let answer, calls = [];
const real = globalThis.fetch;
globalThis.fetch = async (url, o = {}) => { calls.push({ url: String(url), o }); return typeof answer === 'function' ? answer(url) : { ok: true, status: 200, json: async () => answer }; };
const voted = at => ({ code: 200, data: { voted: true, lastVote: at }, version: 2 }), notVoted = { code: 200, data: { voted: false, lastVote: null }, version: 2 };
test.after(() => { globalThis.fetch = real; });

test('처음에는 꺼져 있어서 모든 서버에 다 열려 있어요', async () => {
    assert.deepEqual(V.publicVotes(), { member: false, manager: false });
    for (const p of Object.keys(V.PERKS)) assert.ok(V.perkOpen(p, NEW), p);
    await assert.rejects(V.setVoting('member', true, '1'), /토큰이 없어요/);
    assert.equal(calls.length, 0);
});

test('켜기 전에 토큰을 확인하고, 그때 있던 서버는 항상 열어 둬요', async () => {
    process.env.KOREANBOTS_TOKEN_MEMBER = 'token-member'; process.env.KOREANBOTS_TOKEN_MANAGER = 'token-manager';
    bots.setBots({ guilds: { cache: new Map([[HOME, { id: HOME, name: '우리 서버' }]]) }, isReady: () => true });
    answer = () => ({ ok: false, status: 401, json: async () => ({ code: 401 }) });
    await assert.rejects(V.setVoting('member', true, '1'), /켜지 않았어요/);
    assert.equal(V.votingOn('member'), false);
    answer = notVoted;
    await V.setVoting('member', true, '1'); await V.setVoting('manager', true, '1');
    assert.deepEqual(V.publicVotes(), { member: true, manager: true });
    assert.ok(V.perkOpen('voice', HOME)); assert.ok(V.perkOpen('backup', HOME));
    assert.ok(!V.perkOpen('voice', NEW)); assert.ok(!V.perkOpen('stats', NEW));
    // 봇마다 자기 토큰과 자기 주소로 물어봐요
    const [a, b] = calls.slice(-2);
    assert.ok(a.url.includes('/bots/111111111111111111/vote?userID=1') && a.o.headers.Authorization === 'token-member');
    assert.ok(b.url.includes('/bots/222222222222222222/vote') && b.o.headers.Authorization === 'token-manager');
});

test('추천하면 고른 서버만, 그 봇의 기능만 12시간 열려요', async () => {
    answer = notVoted; await assert.rejects(V.claimVote('member', NEW, '10', T0), /추천이 보이지 않아요/);
    answer = voted(T0 - 1000);
    const r = await V.claimVote('member', NEW, '10', T0);
    assert.equal(r.until, T0 + 12 * H);
    assert.ok(V.perkOpen('voice', NEW, T0)); assert.ok(!V.perkOpen('backup', NEW, T0)); assert.ok(!V.perkOpen('voice', NEW2, T0));
    assert.ok(!V.perkOpen('voice', NEW, T0 + 12 * H), '시간이 지나면 닫혀요');
    await assert.rejects(V.claimVote('member', NEW2, '10', T0), /이미 썼어요. 12시간쯤 뒤/, '같은 추천을 다른 서버에 또 쓸 수 없어요');
    await assert.rejects(V.claimVote('member', HOME, '11', T0), /항상 열려 있어요/);
});

test('버튼을 동시에 여러 번 눌러도 한 번만 쳐요', async () => {
    answer = voted(T0 - 500);
    const rs = await Promise.allSettled([1, 2, 3].map(() => V.claimVote('member', NEW2, '20', T0)));
    assert.equal(rs.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(V.voteState('member', NEW2, T0).until, T0 + 12 * H);
});

test('여러 명이 추천하면 72시간까지 쌓이고, 가득 차면 추천을 쓰지 않아요', async () => {
    answer = voted(T0 - 1000);
    for (const u of ['31', '32', '33', '34', '35']) await V.claimVote('member', NEW, u, T0);
    assert.equal(V.voteState('member', NEW, T0).until, T0 + 72 * H);
    await assert.rejects(V.claimVote('member', NEW, '36', T0), /가득 찼어요/);
    const later = await V.claimVote('member', NEW, '36', T0 + 2 * H);
    assert.equal(later.until, T0 + 74 * H); assert.equal(later.added, 2 * H);
});

test('추천 사이트가 답하지 않으면 그대로 두고 알려 줘요', async () => {
    const before = fs.readFileSync(process.env.VOTES_FILE, 'utf8');
    for (const a of [() => { throw new Error('끊김'); }, () => ({ ok: false, status: 500, json: async () => { throw new Error('x'); } }), {}]) { answer = a; await assert.rejects(V.claimVote('manager', NEW, '40', T0), /연결하지 못했어요/); }
    assert.equal(fs.readFileSync(process.env.VOTES_FILE, 'utf8'), before);
});

test('지난 기록은 지우고, 항상 열어 둘 서버는 고칠 수 있어요', async () => {
    V.pruneVotes(T0 + 14 * H);
    assert.deepEqual(JSON.parse(fs.readFileSync(process.env.VOTES_FILE, 'utf8')).member.used, {});
    V.setAlways('manager', NEW, true); assert.ok(V.perkOpen('decor', NEW));
    V.setAlways('manager', NEW, false); assert.ok(!V.perkOpen('decor', NEW));
    assert.throws(() => V.setAlways('manager', '<x>', true)); assert.throws(() => V.setAlways('누구', NEW, true));
    // 껐다 켜도 목록을 다시 적지 않아요
    V.setAlways('manager', HOME, false); await V.setVoting('manager', false, '1'); assert.ok(V.perkOpen('decor', NEW));
    answer = notVoted; await V.setVoting('manager', true, '1'); assert.ok(!V.perkOpen('decor', HOME));
    // 토큰이 빠지면 확인할 방법이 없으니 모두 열어 둬요
    const t = process.env.KOREANBOTS_TOKEN_MANAGER; delete process.env.KOREANBOTS_TOKEN_MANAGER; assert.ok(V.perkOpen('decor', HOME)); process.env.KOREANBOTS_TOKEN_MANAGER = t;
});

test('잠그는 명령어와 작업이 실제로 있고, 끄기·복원·안전 기능은 잠그지 않아요', () => {
    assert.equal(V.perkForCommand('서버백업', '만들기'), 'backup'); assert.equal(V.perkForCommand('서버백업', '자동'), 'backup');
    assert.equal(V.perkForCommand('서버백업', '자동', true), null); assert.equal(V.perkForCommand('서버백업', '복원'), null);
    assert.equal(V.perkForCommand('서버통계', null), 'stats'); assert.equal(V.perkForCommand('꾸미기', '템플릿'), 'decor'); assert.equal(V.perkForCommand('꾸미기', '되돌리기'), null);
    for (const n of ['경고', '신고', 'toString']) assert.equal(V.perkForCommand(n, null), null);
    assert.equal(V.perkForAction('backup.create'), 'backup'); assert.equal(V.perkForAction('backup.auto', { auto: true }), 'backup'); assert.equal(V.perkForAction('backup.auto', { auto: false }), null);
    assert.equal(V.perkForAction('backup.restore'), null); assert.equal(V.perkForAction('decor.undo'), null);
    const { commands } = load('commands');
    for (const [n, subs] of [['서버백업', ['만들기', '자동']], ['꾸미기', ['템플릿', '다시만들기']], ['서버통계', []]]) { const o = Object.values(commands).find(c => c.data.name === n).data.toJSON().options.map(x => x.name); for (const s of subs) assert.ok(o.includes(s), `${n} ${s}`); }
    const names = Object.keys({ ...load('web/api').actions });
    for (const p of ['backup.create', 'backup.auto', 'stats.info']) assert.ok(names.includes(p), p);
    for (const p of ['decor.template.', 'decor.rebuild.']) assert.ok(names.some(n => n.startsWith(p)), p);
});

test('추천 글과 대시보드 카드: 봇마다 자기 주소와 자기 기능만 보여 줘요', () => {
    const btns = m => m.components.flatMap(r => r.toJSON().components);
    const a = F.voteMessage('member', NEW2), b = F.voteMessage('manager', NEW2);
    assert.ok(btns(a).some(x => x.url === 'https://koreanbots.dev/bots/111111111111111111/vote')); assert.ok(btns(a).some(x => x.custom_id === 'votemember:claim'));
    assert.ok(btns(b).some(x => x.url === 'https://koreanbots.dev/bots/222222222222222222/vote'));
    assert.deepEqual(a.embeds[0].toJSON().fields.map(f => f.name), ['고급 음성']); assert.deepEqual(b.embeds[0].toJSON().fields.map(f => f.name), ['서버 백업', '서버 통계', '꾸미기 고급 기능']);
    assert.ok(!btns(F.voteMessage('member', HOME)).some(x => x.custom_id), '항상 열린 서버에는 누를 버튼이 없어요');
    const s = F.votemanager.sections({ guild: { id: NEW2 } });
    assert.equal(s[0].kind, 'intro'); assert.equal(s[1].title, '지금은 닫혀 있어요'); assert.ok(s[1].buttons.some(x => x.action === 'votemanager.claim'));
});
