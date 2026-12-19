const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
fs.mkdirSync('tmp', { recursive: true });
const dir = fs.mkdtempSync(path.resolve('tmp/studio-fun-'));
process.env.FUN_FILE = path.join(dir, 'fun.json');
const F = require('../dist/services/fun');
const W = require('../dist/services/funWords');
const Gm = require('../dist/services/funGames');
const DAY = 86_400_000, T0 = Date.parse('2026-12-19T03:00:00Z'); // 한국 12시

test('출석: 하루 한 번, 연속 보너스, 건너뛰면 다시 1일', () => {
    const a = F.checkin('g', 'u', T0);
    assert.equal(a.gained, 100); assert.equal(a.streak, 1);
    assert.equal(F.checkin('g', 'u', T0 + 3_600_000).already, true);
    const b = F.checkin('g', 'u', T0 + DAY); assert.equal(b.streak, 2); assert.equal(b.gained, 110);
    // 한국 시간 자정 직후(15:00 UTC)는 다음 날
    const c = F.checkin('g', 'u', Date.parse('2026-12-20T15:30:00Z')); assert.equal(c.streak, 3); assert.equal(c.gained, 120);
    const d = F.checkin('g', 'u', T0 + 5 * DAY); assert.equal(d.streak, 1); assert.equal(F.funUser('g', 'u').bestStreak, 3);
    F.setFunSettings('g', { streakBonus: 50, streakBonusMax: 60 });
    F.checkin('g', 'u', T0 + 6 * DAY); const e = F.checkin('g', 'u', T0 + 7 * DAY); assert.equal(e.bonus, 60);
    assert.ok(JSON.parse(fs.readFileSync(process.env.FUN_FILE, 'utf8')).guilds.g.users.u.points > 0);
    assert.throws(() => F.setFunSettings('g', { birthdayHour: 30 }), /0~23/);
});

test('포인트: 주기·빼기는 0 밑으로 안 내려가고, 선물은 잔액 확인', () => {
    F.addPoints('g', 'p', 500, '테스트');
    assert.equal(F.addPoints('g', 'p', -9999, '회수'), 0);
    F.addPoints('g', 'p', 300, '테스트');
    assert.throws(() => F.transferPoints('g', 'p', 'q', 301), /모자라/);
    assert.throws(() => F.transferPoints('g', 'p', 'p', 1), /나에게/);
    assert.deepEqual(F.transferPoints('g', 'p', 'q', 100), { from: 200, to: 100 });
    assert.equal(F.pointBoard('g', 50).find(x => x.id === 'q').points, 100);
    assert.ok(F.pointLog('g').some(l => l.reason === '선물 받음'));
});

test('상점: 칭호 사기·중복 막기·재고·포인트 부족', () => {
    F.addPoints('g', 'buyer', 1000, '테스트');
    const t = F.addShopItem('g', { name: '고인물', price: 400, stock: 1 });
    assert.equal(t.kind, 'title'); assert.equal(t.title, '고인물');
    F.checkPurchase('g', 'buyer', t.id);
    const r = F.finishPurchase('g', 'buyer', t.id);
    assert.equal(r.points, 600); assert.equal(F.funUser('g', 'buyer').title, '고인물');
    assert.throws(() => F.checkPurchase('g', 'buyer', t.id), /다 팔렸/);
    const role = F.addShopItem('g', { name: '보라색', price: 5000, roleId: '123456789' });
    assert.throws(() => F.checkPurchase('g', 'buyer', role.id), /모자라/);
    assert.throws(() => F.checkPurchase('g', 'buyer', role.id, () => true), /이미/);
    assert.throws(() => F.addShopItem('g', { name: '또', price: 1, roleId: '123456789' }), /이미/);
    assert.throws(() => F.setTitle('g', 'buyer', '없는칭호'), /가지고/);
    assert.equal(F.setTitle('g', 'buyer', null), null);
    F.removeShopItem('g', role.id); assert.equal(F.shopItems('g').length, 1);
});

test('게임 보상: 하루 횟수 제한, 퀴즈는 제한 없음', () => {
    F.setFunSettings('g2', { gameReward: 10, gameDailyLimit: 2 });
    assert.equal(F.rewardGame('g2', 'w', 'rps', undefined, T0), 10);
    assert.equal(F.rewardGame('g2', 'w', 'word', undefined, T0), 10);
    assert.equal(F.rewardGame('g2', 'w', 'rps', undefined, T0), 0);
    assert.equal(F.rewardGame('g2', 'w', 'quiz', 500, T0), 500);
    assert.equal(F.rewardGame('g2', 'w', 'rps', undefined, T0 + DAY), 10);
    assert.equal(F.funUser('g2', 'w').wins.rps, 3);
    assert.equal(F.gameBoard('g2')[0].wins, 5);
    F.setFunSettings('g2', { gameChannels: ['11111', '22222'] });
    assert.equal(F.gameAllowed('g2', '11111'), true); assert.equal(F.gameAllowed('g2', '33333'), false);
});

test('퀴즈 문제와 생일', () => {
    const q = F.addQuiz('g', { question: '수도는?', answers: '서울, 서울특별시', hint: '서' });
    assert.deepEqual(q.answers, ['서울', '서울특별시']);
    assert.throws(() => F.addQuiz('g', { question: '', answers: 'a' }));
    F.removeQuiz('g', q.id); assert.equal(F.quizList('g').length, 0);
    assert.equal(F.setBirthday('g', 'b1', 12, 19), '12-19');
    F.setBirthday('g', 'b2', 2, 29);
    assert.throws(() => F.setBirthday('g', 'b3', 2, 30), /29일/);
    assert.deepEqual(F.birthdaysOn('g', '2026-12-19'), ['b1']);
    assert.deepEqual(F.birthdaysOn('g', '2027-02-28'), ['b2']);
    assert.deepEqual(F.birthdaysOn('g', '2028-02-28'), []);
    const up = F.upcomingBirthdays('g', 365, T0); assert.equal(up[0].id, 'b1'); assert.equal(up[0].inDays, 0);
    assert.equal(F.clearBirthday('g', 'b1'), true);
});

test('한글 도구: 초성, 두음법칙, 정답 비교', () => {
    assert.equal(W.toChosung('떡볶이'), 'ㄸㅂㅇ');
    assert.deepEqual(W.startOptions('력'), ['력', '역']);
    assert.deepEqual(W.startOptions('락'), ['락', '낙']);
    assert.deepEqual(W.startOptions('녀'), ['녀', '여']);
    assert.deepEqual(W.startOptions('기'), ['기']);
    assert.equal(W.normalizeAnswer(' Seoul 특별시! '), 'seoul특별시');
    for (const [t, list] of Object.entries(W.CHOSUNG_WORDS)) assert.ok(list.length >= 20, t);
});

test('숫자야구·가위바위보 판정', () => {
    assert.deepEqual(Gm.baseballScore('123', '123'), { s: 3, b: 0 });
    assert.deepEqual(Gm.baseballScore('123', '132'), { s: 1, b: 2 });
    assert.deepEqual(Gm.baseballScore('123', '456'), { s: 0, b: 0 });
    const s = Gm.makeSecret(); assert.match(s, /^[1-9]{3}$/); assert.equal(new Set(s).size, 3);
    assert.equal(Gm.rpsResult('rock', 'scissors'), 1); assert.equal(Gm.rpsResult('rock', 'paper'), -1); assert.equal(Gm.rpsResult('paper', 'paper'), 0);
});

test('채팅 게임: 끝말잇기 규칙과 초성 퀴즈 정답', async () => {
    const sent = [];
    const ch = { id: 'c1', guildId: 'g3', send: async o => { sent.push(o); return {}; } };
    await Gm.startWordChain(ch, 'host', 30);
    await assert.rejects(Gm.startChosung(ch, 'host'), /끝말잇기/);
    const first = sent[0].embeds[0].toJSON().description.match(/\*\*(.+?)\*\*/)[1];
    const replies = [];
    const msg = (author, content) => ({ author: { id: author, bot: false }, inGuild: () => true, channelId: 'c1', content, react: async () => {}, reply: async o => { replies.push(o.content); return { delete: async () => {} }; } });
    const last = first[first.length - 1];
    const word = W.startOptions(last)[0] + '가나';
    await Gm.handleFunMessage(msg('a', word));
    assert.match(replies.pop(), /다음 글자/);
    await Gm.handleFunMessage(msg('a', '아무말'));
    assert.match(replies.pop(), /연달아/);
    await Gm.handleFunMessage(msg('b', '틀린시작'));
    assert.match(replies.pop(), /시작해야/);
    assert.match(await Gm.stopGame('c1', 'b', false).catch(e => e.message), /시작한 사람/);
    await Gm.stopGame('c1', 'host', false);
    assert.equal(Gm.channelGame('c1'), null);
    await Gm.startQuiz(ch, 'host', { question: '1+1?', answers: ['2', '이'] }, 77, 30);
    await Gm.handleFunMessage(msg('z', ' 2 '));
    assert.equal(Gm.channelGame('c1'), null);
    assert.equal(F.funUser('g3', 'z').points, 77);
    assert.equal(F.quizLog('g3')[0].winnerId, 'z');
    Gm.resetGames();
});

test('명령어·웹 작업·대시보드 화면 연결', () => {
    const { commands } = require('../dist/commands');
    const names = Object.values(commands).map(c => c.data.name);
    for (const n of ['출석', '포인트', '상점', '게임', '퀴즈', '생일']) assert.ok(names.includes(n), n);
    for (const c of Object.values(commands).filter(c => ['출석', '포인트', '상점', '게임', '퀴즈', '생일'].includes(c.data.name))) assert.ok(JSON.stringify(c.data.toJSON()).length < 8000, c.data.name);
    const { actions, actionLevel } = require('../dist/web/api');
    for (const a of ['fun.me.info', 'fun.me.checkin', 'fun.me.buy', 'fun.me.birthday', 'fun.admin.info', 'fun.settings', 'fun.shop.add', 'fun.quiz.start', 'fun.game.start']) assert.equal(typeof actions[a], 'function', a);
    assert.equal(actionLevel['fun.me.buy'], 'user'); assert.equal(actionLevel['fun.settings'], undefined);
    const html = fs.readFileSync(path.join(__dirname, '..', 'public/admin.html'), 'utf8');
    for (const p of ['points', 'shop', 'games', 'quiz', 'birthdays']) { assert.ok(html.includes(`['${p}',`), p); assert.ok(html.includes(`FXV.${p}=`), p); }
});
