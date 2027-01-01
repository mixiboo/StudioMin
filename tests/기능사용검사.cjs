const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { tempData, load, root, fakeGuild } = require('./도우미/가짜서버.cjs');
const dir = tempData('usage');
const U = load('services/featureUsage');
const { COMMAND_BOT } = load('bots');
const { deleteGuildData } = load('services/dataCleanup');
const { stateFor } = load('web/api');
const DAY = 86400000, NOW = Date.parse('2027-01-20T03:00:00Z');

test('모든 명령어가 기능 표에 있거나 세지 않는 목록에 있어요', () => {
    for (const c of Object.keys(COMMAND_BOT)) assert.ok(U.usageForCommand(c) || U.NOT_COUNTED.includes(c), `/${c} 명령어를 featureUsage.ts USAGE에 적어 주세요`);
    assert.equal(new Set(U.USAGE.map(d => d.id)).size, U.USAGE.length);
    const html = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8');
    for (const d of U.USAGE) if (d.page) assert.ok(html.includes(`'${d.page}'`), `${d.page} 화면이 없어요`);
});

test('버튼과 대시보드 작업을 알맞은 기능으로 나눠요', () => {
    const id = { 'tts:voice': 'tts', 'fun:shop:1': 'shop', 'fun:checkin': 'points', 'play:bond:y': 'friends', 'play:feed': 'pet', 'create-ticket-menu': 'tickets', 'phish:ok:1': 'security', 'guide:x': null };
    for (const [k, v] of Object.entries(id)) assert.equal(U.usageForCustomId(k), v, k);
    const ac = { 'me.tts.set': 'tts', 'fun.me.buy': 'shop', 'fun.me.checkin': 'points', 'fun.me.info': null, 'tv.me.state': null, 'tv.me.op': 'tempvoice', 'dev.tts.set': null, 'pet.me.care': 'pet', 'decor.roles.preview': null, 'decor.roles.apply': 'decor', 'phish.save': 'security', 'fun.settings': null };
    for (const [k, v] of Object.entries(ac)) assert.equal(U.usageForAction(k), v, k);
    assert.equal(U.usageForMenu('메시지 신고'), 'reports'); assert.equal(U.usageForMenu('기준표로 제재'), 'sanctions');
});

test('같은 사람이 1분 안에 여러 번 써도 한 번이고, 사람 ID는 저장하지 않아요', () => {
    const g = '910000000000000001', who = '123456789012345678';
    assert.equal(U.countUse(g, 'pet', who, NOW), true); assert.equal(U.countUse(g, 'pet', who, NOW + 5000), false);
    assert.equal(U.countUse(g, 'pet', '2', NOW + 5000), true); assert.equal(U.countUse(g, 'pet', who, NOW + 61000), true);
    assert.equal(U.countUse(null, 'pet', who, NOW), false); assert.equal(U.countUse(g, null, who, NOW), false);
    U.flushUsage();
    const file = fs.readFileSync(process.env.FEATURE_USAGE_FILE || path.join(dir, 'data/feature-usage.json'), 'utf8');
    assert.ok(!file.includes(who)); assert.equal(JSON.parse(file).guilds[g].days['2027-01-20'].pet, 3);
    assert.ok(deleteGuildData(g) > 0); assert.deepEqual(U.usageReport(() => true, NOW).periods[7], []);
});

test('모든 서버를 더한 기간별 순위와 90일 지난 기록 지우기', () => {
    const g = '910000000000000002'; let n = 0;
    const use = (f, ago, c) => { for (let i = 0; i < c; i++) U.countUse(g, f, `u${n++}`, NOW - ago * DAY); };
    use('tts', 100, 9); use('tts', 10, 4); use('pet', 10, 1); use('tts', 1, 2); use('pet', 0, 3); for (let i = 0; i < 2; i++) U.countUse('910000000000000009', 'pet', `v${i}`, NOW); use('reports', 0, 7);
    const all = U.usageReport(() => true, NOW), mine = U.usageReport(() => false, NOW);
    assert.deepEqual(all.periods[7].map(r => [r.id, r.count]), [['reports', 7], ['pet', 5], ['tts', 2]]);
    assert.deepEqual(mine.periods[7].map(r => r.id), ['pet', 'tts']); // 매니저용 기능은 볼 수 있는 사람에게만
    assert.equal(mine.periods[30].find(r => r.id === 'tts').count, 6);
    U.flushUsage(); const days = JSON.parse(fs.readFileSync(process.env.FEATURE_USAGE_FILE || path.join(dir, 'data/feature-usage.json'), 'utf8')).guilds[g].days;
    assert.ok(!days['2026-10-12']); assert.ok(days['2027-01-10']);
});

test('대시보드는 등급에 맞는 순위만 보내요', async () => {
    const f = fakeGuild('910000000000000003'); f.guild.member('500000000000000001'); load('bots').setBots(f.client);
    U.countUse(f.guild.id, 'logs', 'a'); U.countUse(f.guild.id, 'permissions', 'a'); U.countUse(f.guild.id, 'levels', 'a');
    const ids = async lv => (await stateFor(f.guild, '500000000000000001', lv, f.guild.members.cache.get('500000000000000001'))).usage.periods[7].map(r => r.id).sort();
    assert.deepEqual(await ids('user'), ['levels']); assert.deepEqual(await ids('manager'), ['levels', 'logs']); assert.deepEqual(await ids('admin'), ['levels', 'logs', 'permissions']);
});

test('처리방침에 적혀 있고, 막힌 명령어는 세지 않아요', () => {
    for (const f of ['public/privacy.html', 'docs/개인정보처리방침.md']) assert.match(fs.readFileSync(path.join(root, f), 'utf8'), /날짜별 기능 사용 횟수\(누가 썼는지는 저장하지 않음\)/);
    const src = fs.readFileSync(path.join(root, 'src/index.ts'), 'utf8');
    assert.ok(src.indexOf('const lack = permProblem') < src.indexOf('usageForCommand(interaction.commandName)')); assert.ok(src.indexOf('await consentGate') < src.indexOf('usageForCustomId(interaction.customId)'));
});

test('홈 카드와 메뉴 목록에 순위가 나와요', () => {
    const ask = fs.readFileSync(path.join(root, 'public/js/ask.js'), 'utf8'), css = fs.readFileSync(path.join(root, 'public/css/ask.css'), 'utf8');
    assert.match(ask, /topCards\(\) \+ \(more\.length/); assert.match(ask, /box\.innerHTML = topMenu\(\)/);
    assert.match(ask, /closest\('\[data-w\] \.ak-ch button'\)/); // 기간 버튼이 설정 바꾸기로 잘못 눌리지 않아요
    assert.match(css, /\.ak-tc/); assert.match(css, /\.ak-ti/);
});
