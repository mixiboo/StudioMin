const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'notice-'));
process.env.UPDATE_NOTICE_FILE = path.join(tmp, 'update-notices.json');
const root = path.join(__dirname, '..');
const { Collection } = require(path.join(root, 'node_modules/discord.js'));
const N = require(path.join(root, 'dist/services/updateNotice'));
const { CHANGELOG, levelOf } = require(path.join(root, 'dist/services/changelog'));
const MAJOR = CHANGELOG.find(e => levelOf(e) === 'major');
const { commands } = require(path.join(root, 'dist/commands'));

function fake() {
    const sent = [];
    const ch = { id: '11', type: 0, permissionsFor: () => ({ has: () => true }), send: async m => { sent.push(m); return {}; } };
    const me = { id: 'bot' };
    const guild = { id: '1', name: '테스트', channels: { cache: new Collection([['11', ch]]), fetch: async () => null }, roles: { cache: new Collection([['5', { id: '5' }]]) }, members: { me, fetchMe: async () => me } };
    const client = { user: { displayAvatarURL: () => 'https://x/a.png' }, guilds: { cache: new Collection([['1', guild]]) } };
    return { sent, guild, client };
}

test('처음 켜면 지난 소식은 건너뛰고, 새 소식만 한 번 올려요', async () => {
    const { sent, client } = fake();
    N.setUpdateNotice('1', { channelId: '11', roleId: '5', enabled: true });
    assert.equal(N.pendingEntries('1').length, 0);
    await N.announcePendingUpdates(client);
    assert.equal(sent.length, 0);

    // 새 배포로 소식이 하나 생긴 것처럼: 최신 소식을 안 올린 상태로 되돌려요.
    const all = JSON.parse(fs.readFileSync(process.env.UPDATE_NOTICE_FILE, 'utf8'));
    all['1'].posted = all['1'].posted.filter(id => id !== MAJOR.id);
    fs.writeFileSync(process.env.UPDATE_NOTICE_FILE, JSON.stringify(all));
    assert.equal(N.pendingEntries('1').length, 1);

    await N.announcePendingUpdates(client);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].embeds.length, 1);
    assert.match(sent[0].content, /<@&5>/);
    assert.deepEqual(sent[0].allowedMentions, { roles: ['5'] });
    const e = sent[0].embeds[0].toJSON();
    assert.equal(e.title, `✨ ${MAJOR.title}`);
    assert.equal(e.author.name, '🛠 민쭌봇 업데이트 안내');

    // 재시작해도 같은 공지를 다시 올리지 않아요.
    await N.announcePendingUpdates(client);
    assert.equal(sent.length, 1);
});

test('끄면 안 올리고, 다시 켜면 그동안의 소식은 건너뛰어요', async () => {
    const { sent, client } = fake();
    N.setUpdateNotice('1', { enabled: false });
    const all = JSON.parse(fs.readFileSync(process.env.UPDATE_NOTICE_FILE, 'utf8'));
    all['1'].posted = [];
    fs.writeFileSync(process.env.UPDATE_NOTICE_FILE, JSON.stringify(all));
    await N.announcePendingUpdates(client);
    assert.equal(sent.length, 0);
    N.setUpdateNotice('1', { channelId: '11', enabled: true });
    assert.equal(N.pendingEntries('1').length, 0);
});

test('지금 올리기는 고른 소식을 올려요', async () => {
    const { sent, client, guild } = fake();
    const pick = N.postableEntries()[1]; // 일반 업데이트는 직접 올릴 수도 없어서 올릴 수 있는 것 중에 골라요
    const e = await N.postUpdateNow(client, guild, pick.id);
    assert.equal(e.id, pick.id);
    assert.equal(sent.length, 1);
    await assert.rejects(N.postUpdateNow(client, guild, 'nope'), /찾지 못했어요/);
});

test('명령어와 새 소식이 등록돼 있어요', () => {
    assert.ok(Object.values(commands).some(c => c.data.name === '업데이트공지'));
    assert.ok(CHANGELOG.some(e => e.page === 'updatenotice'));
    const html = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8');
    assert.match(html, /\['updatenotice','업데이트 공지','manager'\]/);
    assert.match(html, /VIEWS\.updatenotice=/);
});

// 알림 단계(주요·소소한·일반)를 보려고 시험용 소식을 잠깐 맨 위에 넣어요.
const entry = (level, page = 'tts') => ({ id: 'test-' + level + '-' + page, date: '2099-01-01', level, title: level + ' 소식', summary: '시험', items: [], page });
async function withEntries(list, fn) { CHANGELOG.unshift(...list); try { return await fn(); } finally { CHANGELOG.splice(0, list.length); } }

test('서버 공지는 주요 업데이트만 올리고, 소소한·일반 업데이트는 올리지 않아요', async () => {
    const { sent, client, guild } = fake();
    N.setUpdateNotice('1', { enabled: false });
    N.setUpdateNotice('1', { channelId: '11', enabled: true });
    await withEntries([entry('normal'), entry('minor')], async () => {
        assert.equal(N.pendingEntries('1').length, 0);
        await N.announcePendingUpdates(client);
        assert.equal(sent.length, 0);
        assert.equal((await N.postUpdateNow(client, guild)).id, MAJOR.id, '고르지 않으면 최근 주요 업데이트');
        assert.ok(N.postableEntries().some(e => e.id === 'test-minor-tts'));
        await assert.rejects(N.postUpdateNow(client, guild, 'test-normal-tts'), /찾지 못했어요/);
    });
    sent.length = 0;
    await withEntries([entry('normal'), entry('major'), entry('minor')], async () => {
        await N.announcePendingUpdates(client);
        assert.deepEqual(sent.map(m => m.embeds.map(e => e.toJSON().title)), [['✨ major 소식']]);
    });
});

test('대시보드는 일반 업데이트를 알리지 않고 NEW만 붙이고, 전에 본 메뉴라도 새 기능이면 다시 붙여요', () => {
    const html = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8');
    const from = html.indexOf("const UPD_SEEN="), to = html.indexOf('const updCard=');
    assert.ok(from > 0 && to > from);
    const goLine = html.split('\n').find(l => l.startsWith('{const _go=go;go=function(p){const v=lsList(UPD_VISIT)'));
    assert.ok(goLine);
    const today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), e = (l, p) => ({ ...entry(l, p), date: today });
    const store = { visitedNew: '["tts"]' };
    const ui = new Function('me', 'localStorage', `let go=()=>{};const updBell=()=>{};${html.slice(from, to)}\n${goLine}\nreturn {updList,updUnseen,updNewPages,go:p=>go(p)}`)(
        { changelog: [e('normal', 'tts'), e('normal', undefined), e('minor', 'polls'), e('major', 'decor'), { ...e('normal', 'voices'), id: 'old', date: '2026-01-01' }] },
        { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } });
    assert.deepEqual(ui.updList().map(u => u.level), ['minor', 'major']);
    assert.deepEqual(ui.updUnseen().map(u => u.level), ['minor', 'major']);
    assert.deepEqual([...ui.updNewPages()], ['tts', 'polls', 'decor']);
    ui.go('tts');
    assert.deepEqual([...ui.updNewPages()], ['polls', 'decor']);
});

test('새로 더한 소식에는 알림 단계가 꼭 적혀 있어요', () => {
    const start = CHANGELOG.findIndex(e => e.id === '2027-01-01-update-levels');
    assert.ok(start >= 0);
    for (const e of CHANGELOG.slice(0, start + 1)) assert.ok(['major', 'minor', 'normal'].includes(e.level), `${e.id}: level을 적어 주세요 (major 주요, minor 소소한, normal 일반)`);
});
