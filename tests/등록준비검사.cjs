// 봇 목록 사이트(한국 디스코드 리스트) 등록 규칙: 도움말의 만든 사람 표시, 오픈소스 출처, 저절로 보내는 DM은 기본 꺼짐
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studiomin-list-'));
for (const k of ['PLAY', 'FUN', 'LEVELS', 'AUTOMOD', 'MAINTENANCE']) process.env[k + '_FILE'] = path.join(dir, k.toLowerCase() + '.json');
fs.writeFileSync(process.env.AUTOMOD_FILE, JSON.stringify({ guilds: { old: { enabled: true }, off: { enabled: true, dmNotice: false } }, warnings: {} }));
Object.assign(process.env, { DISCORD_TOKEN: 'test', DISCORD_CLIENT_ID: '1', PUBLIC_DASHBOARD_URL: 'https://dash.example.com' });
const { commandsFor } = require('../dist/deploy-commands');
const help = require('../dist/commands/help'), ping = require('../dist/commands/ping');
const { developerTag, OPEN_SOURCE } = require('../dist/utils/credits');
const D = require('../dist/services/playData'), Bd = require('../dist/services/playBonds'), { runAnniversaries } = require('../dist/services/playRun');
const { autoModSettings, setAutoMod } = require('../dist/services/moderation');

test('/도움말: 봇마다 맡은 명령어가 빠짐없이 나오고 만든 사람과 출처가 있어요', async () => {
    for (const [role, split] of [['member', true], ['manager', true], ['member', false]]) {
        const names = commandsFor(role, split).map(c => c.data.name).sort();
        assert.deepEqual(help.helpGroups(role, split).flatMap(x => x[1]).sort(), names);
        const m = await help.helpMessage(role, split, '_unxlo (123)', '1'), e = m.embeds[0].toJSON(), text = JSON.stringify(e);
        for (const n of names) assert.ok(text.includes('`/' + n + '`'), n);
        assert.match(text, /_unxlo \(123\)/); for (const v of [OPEN_SOURCE.name, OPEN_SOURCE.author, OPEN_SOURCE.url]) assert.ok(text.includes(v), v);
        assert.ok(e.fields.length <= 25 && text.length < 6000);
        assert.equal(m.components[0].components.length, 3);
    }
});

test('만든 사람은 디스코드의 봇 주인에게서 읽고, 못 읽으면 적어 둔 이름을 써요', async () => {
    assert.equal(await developerTag({ application: { fetch: async () => ({ owner: { id: '9', username: 'minjun' } }) } }), 'minjun (9)');
    assert.equal(await developerTag({ application: { fetch: async () => ({ owner: { ownerId: '9', members: new Map([['9', { user: { id: '9', username: 'team' } }]]) } }) } }), 'team (9)');
    assert.equal(await developerTag({ application: { fetch: async () => { throw new Error('x'); } } }), '_unxlo');
});

test('/핑과 약관에도 출처가 있어요', async () => {
    let sent; await ping.execute({ client: { ws: { ping: 5 } }, reply: async o => { sent = o; } });
    assert.match(sent.content, /5ms/); assert.ok(sent.content.includes(OPEN_SOURCE.url));
    for (const f of ['public/terms.html', 'docs/이용약관.md', 'README.md']) assert.ok(fs.readFileSync(path.join(__dirname, '..', f), 'utf8').includes(OPEN_SOURCE.url), f);
});

test('단짝 기념일: 처음에는 DM을 보내지 않고, 켜거나 채널을 정하면 보내요', async () => {
    const NOW = Date.parse('2026-12-22T03:00:00Z'), got = [], ch = [];
    const guild = id => ({ id, members: { fetch: async u => ({ id: u, send: async () => { got.push(u); } }) }, channels: { cache: new Map([['55555', { isTextBased: () => true, send: async () => { ch.push(1); } }]]) } });
    const pair = g => { const b = Bd.acceptBond(g, Bd.requestBond(g, 'friend', 'a', 'b', NOW).id, 'b', NOW); Bd.setBondDate(g, b.id, 'a', '2025-12-22', NOW); };
    pair('x'); assert.equal(await runAnniversaries(guild('x'), NOW), 0); assert.deepEqual(got, []);
    D.setPlaySettings('x', { bondDm: true }); assert.equal(await runAnniversaries(guild('x'), NOW), 2); assert.deepEqual(got, ['a', 'b']);
    assert.equal(await runAnniversaries(guild('x'), NOW), 0, '하루에 한 번만 보내요');
    pair('y'); D.setPlaySettings('y', { bondChannelId: '55555' }); assert.equal(await runAnniversaries(guild('y'), NOW), 1); assert.equal(ch.length, 1); assert.equal(got.length, 2);
});

test('저절로 보내는 DM은 처음에 꺼져 있고, 예전에 저장한 서버는 그대로예요', () => {
    assert.equal(autoModSettings('new').dmNotice, false); assert.equal(autoModSettings('old').dmNotice, true); assert.equal(autoModSettings('off').dmNotice, false);
    setAutoMod('new', { enabled: true }); assert.equal(autoModSettings('new').dmNotice, false, '다른 설정을 저장해도 켜지지 않아요');
    for (const f of ['members/boost', 'safety/hacked', 'support/suggest']) {
        const src = fs.readFileSync(path.join(__dirname, '..', 'src/features', f + '.ts'), 'utf8'); assert.match(src, /dm: F\.toggle\(false/, f);
    }
});
