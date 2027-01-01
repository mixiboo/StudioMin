const { test } = require('node:test');
const assert = require('node:assert/strict');
const { tempData, load, fakeGuild, fakeInteraction, textOf, P } = require('./도우미/가짜서버.cjs');
tempData('feature-perm');
const { features } = load('features/index');
const { SCREENS } = load('features/meta');
const C = load('services/permCategories'), A = load('services/dashboardAccess');
const { commandInfo } = load('services/commandCatalog');
const { actorOf } = load('features/kit');

const HELPER = '20001', BAD = '20002';
let n = 0;
const setup = patch => {
    const g = fakeGuild('97000000000000000' + ++n); g.guild.role('r-help', '도우미', 5);
    g.guild.member(HELPER, { roles: ['r-help'] }); g.guild.member(BAD, { username: '말썽' });
    A.saveAccess(g.guild.id, { ...A.guildAccess(g.guild.id), ...patch }); return g;
};
const grant = (...cats) => ({ categories: Object.fromEntries(cats.map(c => [c, { roles: ['r-help'], users: [] }])) });
const who = g => g.guild.members.cache.get(HELPER);
const web = (g, name, b) => features.actions[name]({ guild: g.guild, member: who(g), userId: HELPER, client: g.client, level: 'user', b });
// 누구나 보는 화면(추천하고 열기, 타임캡슐 등)은 빼고, 맡아야 보이는 탭만 봐요.
const OPEN = new Set(SCREENS.filter(s => s.level === 'user').map(s => s.id));
const shown = g => features.state(g.guild.id, A.manageMap(g.guild.id, who(g), 'user'));
const tabs = g => shown(g).filter(s => !OPEN.has(s.id)).flatMap(s => s.tabs.map(t => t.id));

test('모든 새 관리 기능은 권한 묶음이 정해져 있어요', () => {
    for (const s of SCREENS.filter(x => x.level === 'manager')) {
        assert.ok(C.pageCategories()[s.id]?.length, s.id);
        for (const t of s.tabs) for (const c of C.categoriesForAction(t.id + '.save') ?? [null]) {
            assert.ok(C.permCategory(c), t.id); assert.ok(C.pageCategories()[s.id].includes(c), `${t.id}: ${c}만 맡아도 화면에 들어갈 수 있어야 해요`);
        }
        for (const c of s.commands ?? []) assert.ok(commandInfo(c)?.category, c);
    }
    assert.deepEqual([C.categoriesForAction('phish.save'), C.categoriesForAction('tempban.add'), C.categoriesForAction('chlock.lock')], [['safety'], ['kickban'], ['automod']]);
    assert.deepEqual(['제재', '기간차단', '골라지우기', '보안'].map(C.categoryForCommand), ['members', 'kickban', 'automod', 'safety']);
    for (const m of features.menus) assert.ok(features.commands[m.command], m.data.name);
});

test('맡은 묶음의 탭만 보여요', () => {
    assert.deepEqual(tabs(setup({})), []);
    assert.deepEqual(tabs(setup(grant('kickban'))), ['sanction', 'tempban', 'appeal', 'inactive']);
    assert.deepEqual(tabs(setup(grant('safety'))), ['checkup', 'phish', 'hacked', 'adminguard', 'impersonate', 'privacymask', 'night', 'seclog']);
    // 누구나 보는 화면은 맡은 것이 없어도 보이지만, 켜짐 상태는 알려 주지 않아요.
    const open = shown(setup({})); assert.deepEqual(open.map(s => s.id), [...OPEN]); assert.ok(open.every(s => s.tabs.every(t => t.on === null)));
    const g = setup({ categories: { kickban: { min: 'admin', roles: [], users: [] } } });
    assert.equal(features.state(g.guild.id, A.manageMap(g.guild.id, null, 'manager')).flatMap(s => s.tabs.map(t => t.id)).includes('tempban'), false);
});

test('추방·차단을 맡은 사람만 디스코드 권한 없이 기간 차단을 걸어요', async () => {
    const b = { userId: BAD, amount: 1, unit: 'd', reason: '도배' };
    const yes = setup(grant('kickban')); await web(yes, 'tempban.add', b); assert.equal(yes.of('ban').length, 1);
    const no = setup(grant('safety', 'members')); await assert.rejects(async () => web(no, 'tempban.add', b), /멤버 차단/); assert.equal(no.of('ban').length, 0);
});

test('명령어 하나만 따로 맡아도 그 명령어를 쓸 수 있어요', async () => {
    const g = setup({ commandRoles: { 기간차단: ['r-help'] } });
    const i = fakeInteraction(g.guild, who(g), { commandName: '기간차단', options: { _sub: '걸기', 유저: g.guild.members.cache.get(BAD).user, 기간: '1일' } });
    assert.deepEqual(actorOf(i).cats, ['kickban']); await features.commands['기간차단'].execute(i);
    assert.equal(g.of('ban').length, 1); assert.match(textOf(i.last()), /말썽/);
    assert.deepEqual(actorOf(fakeInteraction(g.guild, who(g), { commandName: '제재' })).cats, []);
});

test('보안 알림 버튼은 신고·레이드를 맡은 사람도 누르고, 추방은 추방·차단까지 맡아야 해요', async () => {
    const press = async (g, id) => { const i = fakeInteraction(g.guild, who(g), { customId: id }); await features.interact(i); return textOf(i.last()); };
    assert.match(await press(setup({}), 'phish:ok:example.com'), /맡은 사람이나 매니저/);
    const g = setup(grant('safety')); assert.match(await press(g, 'phish:ok:example.com'), /이제 지우지 않을게요/);
    assert.match(await press(g, `phish:kick:${BAD}`), /멤버 추방/); assert.equal(g.of('kick').length, 0);
});
