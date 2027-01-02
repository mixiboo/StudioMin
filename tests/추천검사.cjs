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
    for (const p of Object.keys(V.PERKS)) assert.ok(V.perkOpen(p, NEW, 'u'), p);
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
    assert.ok(V.perkOpen('voice', HOME, 'u')); assert.ok(V.perkOpen('backup', HOME, 'u'));
    assert.ok(!V.perkOpen('voice', NEW, 'u')); assert.ok(!V.perkOpen('stats', NEW, 'u'));
    // 봇마다 자기 토큰과 자기 주소로 물어봐요
    const [a, b] = calls.slice(-2);
    assert.ok(a.url.includes('/bots/111111111111111111/vote?userID=1') && a.o.headers.Authorization === 'token-member');
    assert.ok(b.url.includes('/bots/222222222222222222/vote') && b.o.headers.Authorization === 'token-manager');
});

test('추천한 계정에만, 그 봇의 기능만 12시간 열리고 어느 서버에서나 써요', async () => {
    answer = notVoted; await assert.rejects(V.claimVote('member', '10', T0), /추천이 보이지 않아요/);
    answer = voted(T0 - 1000);
    assert.equal((await V.claimVote('member', '10', T0)).until, T0 + 12 * H);
    assert.ok(V.perkOpen('voice', NEW, '10', T0)); assert.ok(V.perkOpen('play', NEW2, '10', T0), '다른 서버에서도 열려요');
    assert.ok(!V.perkOpen('voice', NEW, '11', T0), '추천하지 않은 사람에게는 닫혀 있어요'); assert.ok(!V.perkOpen('backup', NEW, '10', T0));
    assert.ok(!V.perkOpen('voice', NEW, '10', T0 + 12 * H), '시간이 지나면 닫혀요');
    await assert.rejects(V.claimVote('member', '10', T0), /이미 썼어요. 12시간쯤 뒤/, '같은 추천을 또 쓸 수 없어요');
    answer = voted(T0 + 12 * H); assert.equal((await V.claimVote('member', '10', T0 + 13 * H)).until, T0 + 25 * H, '다시 추천하면 또 열려요');
});

test('버튼을 동시에 여러 번 눌러도 한 번만 쳐요', async () => {
    answer = voted(T0 - 500);
    const rs = await Promise.allSettled([1, 2, 3].map(() => V.claimVote('member', '20', T0)));
    assert.equal(rs.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(V.voteState('member', NEW2, '20', T0).until, T0 + 12 * H);
});

test('예전에 서버마다 열린 시간은 끝날 때까지 모두에게 열려 있어요', () => {
    const f = process.env.VOTES_FILE, key = require.resolve(path.join(root, 'dist/services/voteUnlock')); process.env.VOTES_FILE = path.join(dir, 'old.json');
    const old = () => ({ on: true, since: 1, always: [], until: { [NEW]: T0 + H }, used: {} }); fs.writeFileSync(process.env.VOTES_FILE, JSON.stringify({ member: old(), manager: old() }));
    const keep = require.cache[key]; delete require.cache[key]; const W = require(key);
    assert.ok(W.perkOpen('play', NEW, '77', T0)); assert.ok(!W.perkOpen('play', NEW2, '77', T0)); assert.ok(!W.perkOpen('play', NEW, '77', T0 + 2 * H));
    W.pruneVotes(T0 + 2 * H); assert.deepEqual(JSON.parse(fs.readFileSync(process.env.VOTES_FILE, 'utf8')).member.until, {});
    require.cache[key] = keep; process.env.VOTES_FILE = f;
});

test('추천 사이트가 답하지 않으면 그대로 두고 알려 줘요', async () => {
    const before = fs.readFileSync(process.env.VOTES_FILE, 'utf8');
    for (const a of [() => { throw new Error('끊김'); }, () => ({ ok: false, status: 500, json: async () => { throw new Error('x'); } }), {}]) { answer = a; await assert.rejects(V.claimVote('manager', '40', T0), /연결하지 못했어요/); }
    assert.equal(fs.readFileSync(process.env.VOTES_FILE, 'utf8'), before);
});

test('지난 기록은 지우고, 항상 열어 둘 서버는 고칠 수 있어요', async () => {
    V.pruneVotes(T0 + 30 * H);
    const m = JSON.parse(fs.readFileSync(process.env.VOTES_FILE, 'utf8')).member; assert.deepEqual([m.used, m.people], [{}, {}]);
    V.setAlways('manager', NEW, true); assert.ok(V.perkOpen('decor', NEW, 'u'));
    V.setAlways('manager', NEW, false); assert.ok(!V.perkOpen('decor', NEW, 'u'));
    assert.throws(() => V.setAlways('manager', '<x>', true)); assert.throws(() => V.setAlways('누구', NEW, true));
    // 껐다 켜도 목록을 다시 적지 않아요
    V.setAlways('manager', HOME, false); await V.setVoting('manager', false, '1'); assert.ok(V.perkOpen('decor', NEW, 'u'));
    answer = notVoted; await V.setVoting('manager', true, '1'); assert.ok(!V.perkOpen('decor', HOME, 'u'));
    // 토큰이 빠지면 확인할 방법이 없으니 모두 열어 둬요
    const t = process.env.KOREANBOTS_TOKEN_MANAGER; delete process.env.KOREANBOTS_TOKEN_MANAGER; assert.ok(V.perkOpen('decor', HOME, 'u')); process.env.KOREANBOTS_TOKEN_MANAGER = t;
});

test('잠그는 명령어와 작업이 실제로 있고, 끄기·복원·안전 기능은 잠그지 않아요', () => {
    assert.equal(V.perkForCommand('서버백업', '만들기'), 'backup'); assert.equal(V.perkForCommand('서버백업', '자동'), 'backup');
    assert.equal(V.perkForCommand('서버백업', '자동', true), null); assert.equal(V.perkForCommand('서버백업', '복원'), null);
    assert.equal(V.perkForCommand('서버통계', null), 'stats'); assert.equal(V.perkForCommand('꾸미기', '템플릿'), 'decor'); assert.equal(V.perkForCommand('꾸미기', '되돌리기'), null);
    for (const [n, sub, want] of [['프로필', '보기', 'card'], ['게임', '끝말잇기', 'play'], ['게임', '그만', null], ['퀴즈', '출제', 'play'], ['퀴즈', '등록', null], ['펫', '메뉴', 'play'], ['펫', '보내주기', null], ['펫관리', '레이드', 'play'], ['꾸미기', '채널이름', 'decor'], ['꾸미기', '이모지묶음', 'emoji'], ['꾸미기', '다시시도', null], ['운영', '주간보고', 'weekly'], ['운영', '잠수', null], ['출석', null, null], ['포인트', '보기', null], ['상점', '보기', null]]) assert.equal(V.perkForCommand(n, sub), want, `${n} ${sub}`);
    for (const [id, want] of [['pet:open:home', 'play'], ['play:feed:rice:1', 'play'], ['play:card:edit', 'card'], ['play:featured', 'card'], ['play:bond:y:1:2', null], ['fun:checkin', null], ['rps:3:1', null], ['pet:dvset', null], ['confess:open', null], ['votemember:claim', null]]) assert.equal(V.perkForCustomId(id), want, id);
    for (const [a, body, want] of [['pet.me.duel', {}, 'play'], ['pet.me.info', {}, null], ['play.me.adopt', {}, 'play'], ['play.me.release', {}, null], ['play.me.bg', {}, 'card'], ['fun.game.start', {}, 'play'], ['fun.game.stop', {}, null], ['fun.quiz.start', {}, 'play'], ['fun.me.checkin', {}, null], ['play.me.bond.request', {}, null], ['weekly.now', {}, 'weekly'], ['weekly.save', { v: { enabled: true } }, 'weekly'], ['weekly.save', { v: { enabled: false } }, null], ['decor.pack.apply', {}, 'emoji'], ['decor.channels.apply', {}, 'decor']]) { assert.equal(V.perkForAction(a, body), want, a); assert.ok(Object.keys(load('web/api').actions).includes(a), a); }
    for (const n of ['경고', '신고', 'toString']) assert.equal(V.perkForCommand(n, null), null);
    assert.equal(V.perkForAction('backup.create'), 'backup'); assert.equal(V.perkForAction('backup.auto', { auto: true }), 'backup'); assert.equal(V.perkForAction('backup.auto', { auto: false }), null);
    assert.equal(V.perkForAction('backup.restore'), null); assert.equal(V.perkForAction('decor.undo'), null);
    const { commands } = load('commands');
    for (const [n, subs] of [['서버백업', ['만들기', '자동']], ['꾸미기', ['되돌리기', '진행상황', '다시시도', '이모지묶음']], ['서버통계', []], ['프로필', []], ['게임', ['그만', '전적']], ['퀴즈', ['출제']], ['펫', ['설정', '보내주기']], ['펫관리', ['설정']], ['운영', ['주간보고']]]) { const o = Object.values(commands).find(c => c.data.name === n).data.toJSON().options.map(x => x.name); for (const s of subs) assert.ok(o.includes(s), `${n} ${s}`); }
    const names = Object.keys({ ...load('web/api').actions });
    for (const p of ['backup.create', 'backup.auto', 'stats.info']) assert.ok(names.includes(p), p);
    for (const p of ['decor.template.', 'decor.rebuild.']) assert.ok(names.some(n => n.startsWith(p)), p);
});

test('여성·남성 기본 목소리 말고는 추천해야 쓰고, 이미 골라 둔 사람은 기본 목소리로 읽어요', () => {
    const P = load('services/ttsSettings'), G = NEW2, U = '60';
    assert.equal(P.BASIC_COUNT, 20); assert.ok(!V.perkOpen('voice', G, U));
    for (const p of P.presets) assert.equal(V.voicePerk(G, U, { preset: p.id }), /^(여성|남성) ·/.test(p.label) ? null : 'voice', p.id);
    assert.equal(V.voicePerk(G, U, { shuffle: 'funny' }), 'voice'); assert.equal(V.voicePerk(G, U, { shuffle: 'all' }), null); assert.equal(V.voicePerk(G, U, { speed: 2 }), null);
    P.setPersonal(G, U, { preset: '대마왕', speed: 1.5 }); assert.equal(V.voicePerk(G, U, { preset: '대마왕', speed: 1 }), null, '그대로 다시 저장하는 것은 돼요');
    const mine = P.personal(G, U), closed = P.pickVoice(mine, Math.random, false);
    assert.equal(closed.preset, '인준'); assert.equal(closed.speed, 1.5); assert.equal(P.personal(G, U).preset, '대마왕', '저장한 설정은 그대로예요'); assert.equal(P.pickVoice(mine, Math.random, true).preset, '대마왕');
    for (const p of P.presets) for (const shuffle of ['none', 'funny', 'all']) assert.match(P.presetById(P.pickVoice({ ...mine, preset: p.id, shuffle }, Math.random, false).preset).label, /^(여성|남성) ·/, p.id + shuffle);
    for (const [id, want] of [['도윤', '인준'], ['하린', '선히'], ['서현', '선히'], ['국민', '인준'], ['곰', '현수'], ['선히-밝음', '선히-밝음']]) assert.equal(P.basicVoice(id).id, want, id);
    for (const { id } of load('services/voiceEffects').EFFECTS) {
        const free = ['auto', 'none'].includes(id); assert.equal(V.voicePerk(G, U, { effect: id }), free ? null : 'voice', id);
        for (const shuffle of ['none', 'all']) assert.equal(P.pickVoice({ ...mine, effect: id, shuffle }, Math.random, false).effect, free ? id : 'auto');
        assert.equal(P.pickVoice({ ...mine, effect: id }, Math.random, true).effect, id);
    }
    assert.equal(V.voicePerk(G, U, { shift: 5, bass: 3, treble: 3, pitch: 9 }), null); assert.equal(P.pickVoice({ ...mine, shift: 5, bass: 3 }, Math.random, false).shift, 5);
    P.setPersonal(G, U, { effect: 'echo' }); assert.equal(V.voicePerk(G, U, { effect: 'echo' }), null); assert.equal(V.voicePerk(G, U, { effect: 'bath' }), 'voice'); P.setPersonal(G, U, { effect: 'auto' });
    const W = load('features/voice/voicefav').voicefav, c = { guild: { id: G }, userId: U, b: { name: '마왕' } };
    W.userActions.add(c); P.setPersonal(G, U, { preset: '선히' }); const id = W.store.get(G).favs[U][0].id;
    assert.throws(() => W.userActions.use({ ...c, b: { id } }), /추천/); assert.equal(P.personal(G, U).preset, '선히');
});

test('추천해야 열리는 것은 대시보드에서 회색으로 보여요', () => {
    const html = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8'), js = fs.readFileSync(path.join(root, 'public/js/votelock.js'), 'utf8'), panel = fs.readFileSync(path.join(root, 'src/webPanel.ts'), 'utf8');
    for (const f of ['/js/votelock.js', '/css/votelock.css']) { assert.ok(panel.includes(f), f); assert.ok(html.includes(f), f); }
    const noted = Object.keys(new Function(html.match(/^const VOTE_NOTE=(.*);$/m)[1].replace(/^/, 'return '))()), rules = new Set([...js.matchAll(/\{ page: '(\w+)'/g)].map(m => m[1]));
    for (const p of noted) if (p !== 'mytts') assert.ok(rules.has(p), p + ' 화면에서 회색으로 할 것을 votelock.js에 적어 주세요');
    for (const [, id] of js.matchAll(/[',]#((?:pl|pt|hm|bk)_\w+)/g)) assert.ok(html.includes(id), id + '가 화면에 없어요');
    for (const a of js.match(/PET_FREE = \[(.*?)\]/)[1].match(/[\w.]+/g)) assert.equal(V.perkForAction(a), null, a);
});

test('추천 글과 대시보드 카드: 봇마다 자기 주소와 자기 기능만 보여 줘요', () => {
    const btns = m => m.components.flatMap(r => r.toJSON().components);
    const a = F.voteMessage('member', NEW2, 'u'), b = F.voteMessage('manager', NEW2, 'u');
    assert.ok(btns(a).some(x => x.url === 'https://koreanbots.dev/bots/111111111111111111/vote')); assert.ok(btns(a).some(x => x.custom_id === 'votemember:claim'));
    assert.ok(btns(b).some(x => x.url === 'https://koreanbots.dev/bots/222222222222222222/vote'));
    assert.deepEqual(a.embeds[0].toJSON().fields.map(f => f.name), ['특별한 목소리와 효과', '프로필 카드', '놀이']); assert.deepEqual(b.embeds[0].toJSON().fields.map(f => f.name), ['서버 백업', '서버 꾸미기', '서버 통계', '주간 보고서', '이모지 묶음']);
    assert.ok(btns(F.voteMessage('member', HOME, 'u')).some(x => x.custom_id), '항상 열린 서버에서도 추천해 두면 다른 서버에서 써요');
    const s = F.votemanager.sections({ guild: { id: NEW2 }, userId: 'u' });
    assert.equal(s[0].kind, 'intro'); assert.equal(s[1].title, '지금은 닫혀 있어요'); assert.ok(s[1].buttons.some(x => x.action === 'votemanager.claim'));
});

test('민쭌봇은 토큰이 있으면 처음 한 번 저절로 켜지고, 끈 뒤에는 다시 켜지 않아요. 만준봇은 안내만 해요', async () => {
    const f = process.env.VOTES_FILE; process.env.VOTES_FILE = path.join(dir, 'auto.json');
    const key = require.resolve(path.join(root, 'dist/services/voteUnlock')); delete require.cache[key]; const W = require(key);
    answer = () => ({ ok: false, status: 401, json: async () => ({}) }); await W.autoStart(); assert.equal(W.votingOn('member'), false, '확인하지 못하면 켜지 않아요');
    answer = notVoted; await W.autoStart();
    assert.ok(W.votingOn('member')); assert.ok(!W.votingOn('manager'), '만준봇은 저절로 켜지 않아요');
    assert.ok(W.perkOpen('play', HOME, 'u')); assert.ok(!W.perkOpen('play', NEW, 'u')); assert.ok(W.perkOpen('decor', NEW, 'u'));
    await W.setVoting('member', false, '1'); await W.autoStart(); assert.equal(W.votingOn('member'), false);
    process.env.VOTES_FILE = f;
    await V.setVoting('manager', false, '1');
    const m = F.voteMessage('manager', NEW, 'u'); assert.match(m.embeds[0].toJSON().description, /바뀔 예정/); assert.equal(m.components.length, 0);
    assert.match(F.votemanager.sections({ guild: { id: NEW }, userId: 'u' })[1].text, /바뀔 예정/);
});
