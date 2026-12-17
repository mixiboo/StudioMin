const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'notice-'));
process.env.UPDATE_NOTICE_FILE = path.join(tmp, 'update-notices.json');
const root = path.join(__dirname, '..');
const { Collection } = require(path.join(root, 'node_modules/discord.js'));
const N = require(path.join(root, 'dist/services/updateNotice'));
const { CHANGELOG } = require(path.join(root, 'dist/services/changelog'));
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
    all['1'].posted = all['1'].posted.filter(id => id !== CHANGELOG[0].id);
    fs.writeFileSync(process.env.UPDATE_NOTICE_FILE, JSON.stringify(all));
    assert.equal(N.pendingEntries('1').length, 1);

    await N.announcePendingUpdates(client);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].embeds.length, 1);
    assert.match(sent[0].content, /<@&5>/);
    assert.deepEqual(sent[0].allowedMentions, { roles: ['5'] });
    const e = sent[0].embeds[0].toJSON();
    assert.equal(e.title, `✨ ${CHANGELOG[0].title}`);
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
    const e = await N.postUpdateNow(client, guild, CHANGELOG[1].id);
    assert.equal(e.id, CHANGELOG[1].id);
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
