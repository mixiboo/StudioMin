const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studiomin-speed-')), root = path.join(__dirname, '..'); process.chdir(tmp);
const { MessageFlags, LimitedCollection } = require('discord.js');
const { saver } = require('../dist/utils/saver');
const cfg = require('../dist/utils/configManager');
const { forgetOldMessages, KEEP } = require('../dist/services/memoryCare');
const { guardSlow, speedReport, resetSpeed } = require('../dist/services/commandSpeed');
const wait = ms => new Promise(r => setTimeout(r, ms));

test('모아서 저장하기: 첫 번째는 바로, 몰리면 한 번만, 꺼질 때는 남은 것까지 저장해요', async () => {
    let n = 0; const s = saver('검사', () => n++, 40);
    s.soon(); assert.equal(n, 1); for (let i = 0; i < 50; i++) s.soon(); assert.equal(n, 1); await wait(80); assert.equal(n, 2);
    s.later(); assert.equal(n, 2); s.flush(); assert.equal(n, 3); s.flush(); assert.equal(n, 3);
    const f = path.join(tmp, 'exit.txt');
    execFileSync(process.execPath, ['-e', `const {saver}=require(${JSON.stringify(path.join(root, 'dist/utils/saver.js'))});saver('x',()=>require('fs').writeFileSync(${JSON.stringify(f)},'ok'),60000).later();process.exit(0)`]);
    assert.equal(fs.readFileSync(f, 'utf8'), 'ok');
});

test('모아서 저장하기: 저장에 실패하면 다시 해요', async () => {
    let n = 0; const err = console.error; console.error = () => {};
    try { saver('검사', () => { if (!n++) throw new Error('꽉 참'); }, 20).soon(); await wait(60); } finally { console.error = err; }
    assert.equal(n, 2);
});

test('서버 로그 설정은 파일이 바뀔 때만 다시 읽고, 복사본을 고쳐도 원래 값은 그대로예요', () => {
    cfg.writeConfig({ g: { logChannel: '1', toggles: { messageDelete: true } } });
    const same = cfg.getGuildConfig('g'); assert.equal(cfg.getGuildConfig('g'), same);
    const copy = cfg.readConfig(); copy.g.logChannel = '9'; assert.equal(cfg.getGuildConfig('g').logChannel, '1');
    cfg.writeConfig(copy); assert.equal(cfg.getGuildConfig('g').logChannel, '9');
    fs.writeFileSync('config.json', JSON.stringify({ g: { logChannel: '12345', toggles: {} } })); assert.equal(cfg.getGuildConfig('g').logChannel, '12345');
});

test('지난 메시지는 로그를 쓰는 서버만 오래 기억하고, 봇 패널은 남겨요', () => {
    cfg.writeConfig({ log: { logChannel: '1', toggles: { messageDelete: true } }, off: { logChannel: '1', toggles: {} } });
    const now = Date.now(), msg = (id, age, extra = {}) => [id, { id, createdTimestamp: now - age, author: { id: 'u' }, components: [], ...extra }];
    const channel = guildId => { const cache = new LimitedCollection({ maxSize: 200 }); for (const [k, v] of [msg('new', 1000), msg('old', KEEP + 1000), msg('week', 8 * 86400000), msg('panel', 9 * 86400000, { author: { id: 'me' }, components: [{}] })]) cache.set(k, v); return { guildId, messages: { cache } }; };
    const a = channel('log'), b = channel('off'), client = { user: { id: 'me' }, channels: { cache: new Map([['a', a], ['b', b], ['v', { guildId: 'off' }]]) } };
    assert.equal(forgetOldMessages(client, now), 3);
    assert.deepEqual([...a.messages.cache.keys()], ['new', 'old', 'panel']); assert.deepEqual([...b.messages.cache.keys()], ['new', 'panel']);
});

const fake = (name = '밴') => { const sent = []; const i = { commandName: name, replied: false, deferred: false, async reply(o) { if (i.deferred || i.replied) throw new Error('이미 대답함'); i.replied = true; sent.push(['reply', o]); return 'r'; }, async deferReply(o) { await wait(5); i.deferred = true; sent.push(['defer', o]); }, async editReply(o) { sent.push(['edit', o]); return 'e'; }, async showModal() { sent.push(['modal']); } }; return { i, sent }; };
test('늦는 명령어는 먼저 기다려 달라고 하고, 진짜 대답을 그 자리에 넣어요', async () => {
    resetSpeed(); const { i, sent } = fake(); guardSlow(i, 20); await wait(22);
    assert.equal(await i.reply({ content: '했어요', ephemeral: true, flags: MessageFlags.SuppressEmbeds | MessageFlags.Ephemeral }), 'e');
    assert.deepEqual(sent, [['defer', { flags: MessageFlags.Ephemeral }], ['edit', { content: '했어요', flags: MessageFlags.SuppressEmbeds }]]);
    await assert.rejects(i.showModal(), /다시 한 번/);
    const r = speedReport(); assert.equal(r.n, 1); assert.equal(r.slow[0].name, '밴');
});
test('빠른 명령어와 스스로 기다려 달라고 한 명령어는 그대로예요', async () => {
    resetSpeed(); const a = fake(), b = fake('꾸미기'), c = fake('지원서'); const done = guardSlow(a.i, 20); guardSlow(b.i, 20); guardSlow(c.i, 20);
    await a.i.reply('바로'); await b.i.deferReply({ ephemeral: true }); await c.i.showModal(); done(); await wait(40); await b.i.editReply('끝');
    assert.deepEqual(a.sent, [['reply', '바로']]); assert.deepEqual(b.sent, [['defer', { ephemeral: true }], ['edit', '끝']]); assert.deepEqual(c.sent, [['modal']]);
    const r = speedReport(); assert.equal(r.n, 3); assert.equal(r.slow.length, 0);
});

test('대시보드 화면 파일은 작게 줄여서 보내고, 이미 받은 것은 다시 보내지 않아요', async () => {
    const http = require('node:http'), { createWebHandler } = require('../dist/webPanel');
    const web = http.createServer(createWebHandler({ isReady: () => true }, { publicUrl: 'http://127.0.0.1' })); await new Promise(r => web.listen(0, '127.0.0.1', r));
    const get = (p, headers = {}) => new Promise((ok, no) => http.get({ host: '127.0.0.1', port: web.address().port, path: p, headers }, r => { const b = []; r.on('data', d => b.push(d)); r.on('end', () => ok({ status: r.statusCode, h: r.headers, body: Buffer.concat(b) })); }).on('error', no));
    try {
        for (const p of ['/admin', '/js/ask.js', '/css/cloud.css']) {
            const plain = await get(p), br = await get(p, { 'accept-encoding': 'gzip, br' });
            assert.equal(plain.h['content-encoding'], undefined, p); assert.equal(br.h['content-encoding'], 'br', p); assert.match(br.h['content-type'], /charset=utf-8/);
            assert.ok(br.body.length < plain.body.length / 2, p); assert.ok(require('node:zlib').brotliDecompressSync(br.body).equals(plain.body), p);
            for (const tag of [plain.h.etag, br.h.etag, plain.h.etag.replace(/"$/, '-gzip"')]) { const r = await get(p, { 'if-none-match': tag }); assert.equal(r.status, 304, p); assert.equal(r.body.length, 0); }
            assert.equal((await get(p, { 'if-none-match': '"other"' })).status, 200);
        }
        assert.equal((await get('/js/ask.js', { 'accept-encoding': 'br;q=0, gzip' })).h['content-encoding'], undefined);
        assert.equal((await get('/fonts/Jua.woff2', { 'accept-encoding': 'br' })).h['content-encoding'], undefined);
    } finally { web.close(); web.closeAllConnections(); }
});

test('서버 시작 파일이 코드 기억하기를 켜요', () => assert.match(fs.readFileSync(path.join(root, 'scripts/start.cjs'), 'utf8'), /enableCompileCache/));
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));
