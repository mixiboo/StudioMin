const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'studiomin-public-'));
Object.assign(process.env, {
    DISCORD_TOKEN: 'test-token',
    DISCORD_CLIENT_ID: '100001',
    DISCORD_CLIENT_SECRET: 'test-secret',
    PUBLIC_DASHBOARD_URL: 'https://dash.example.com',
    TTS_SETTINGS_FILE: path.join(tmp, 'tts-settings.json'),
    TTS_ENGINE_FILE: path.join(tmp, 'tts-engine.json'),
    LEVELS_FILE: path.join(tmp, 'levels.json'),
    FUN_FILE: path.join(tmp, 'fun.json'),
    PLAY_FILE: path.join(tmp, 'play.json'),
    PETS_FILE: path.join(tmp, 'pets.json'),
    TIERS_FILE: path.join(tmp, 'tiers.json'),
    BACKUP_DIR: path.join(tmp, 'backups'),
    MTPL_IMAGE_DIR: path.join(tmp, 'mtpl-images'),
    WEB_SESSIONS_FILE: path.join(tmp, 'sessions.json'),
});

const { inviteUrl, MEMBER_INVITE_PERMS, MANAGER_INVITE_PERMS } = require('../dist/bots');
const { devGuildAllowed } = require('../dist/web/auth');
const { setPersonal, personal, recordMessage, messageHistory } = require('../dist/services/ttsSettings');
const { deleteUserData, deleteGuildData } = require('../dist/services/dataCleanup');
const { checkTtsRateLimit, resetTtsRateLimits } = require('../dist/services/tts');
const { recordAzure, azureLimitReached, monthlyCharLimit } = require('../dist/services/azureSpeech');
const { createWebHandler } = require('../dist/webPanel');
const { webConfig } = require('../dist/web/auth');

test('초대 링크가 관리자(8) 대신 역할별 최소 권한을 요청해요', () => {
    const memberLink = new URL(inviteUrl('123', '999', 'member'));
    const managerLink = new URL(inviteUrl('456', '999', 'manager'));
    assert.equal(memberLink.searchParams.get('permissions'), MEMBER_INVITE_PERMS.toString());
    assert.equal(managerLink.searchParams.get('permissions'), MANAGER_INVITE_PERMS.toString());
    assert.notEqual(memberLink.searchParams.get('permissions'), '8');
    assert.notEqual(managerLink.searchParams.get('permissions'), '8');
    // Administrator bit (0x8n)가 포함되지 않아야 해요
    assert.equal(MEMBER_INVITE_PERMS & 8n, 0n);
    assert.equal(MANAGER_INVITE_PERMS & 8n, 0n);
});

test('DASHBOARD_DEV_GUILD_IDS가 설정되면 테스트 서버에서만 개발자 우회가 허용돼요', () => {
    assert.equal(devGuildAllowed('111111111111111111', {}), true);
    assert.equal(devGuildAllowed('111111111111111111', { DASHBOARD_DEV_GUILD_IDS: '111111111111111111,222222222222222222' }), true);
    assert.equal(devGuildAllowed('333333333333333333', { DASHBOARD_DEV_GUILD_IDS: '111111111111111111,222222222222222222' }), false);
});

test('내 정보 삭제와 서버 추방 시 데이터 정리가 동작해요', () => {
    setPersonal('g1', 'u1', { speed: 1.5 });
    recordMessage('g1', 'u1', '안녕');
    recordMessage('g1', 'u2', '다른 사람');

    const res = deleteUserData('g1', 'u1');
    assert.ok(res.deleted.some(x => x.includes('TTS')));
    assert.equal(personal('g1', 'u1').speed, 1); // 기본값으로 돌아감
    assert.equal(messageHistory('g1').length, 1);
    assert.equal(messageHistory('g1')[0].userId, 'u2');

    const cleaned = deleteGuildData('g1');
    assert.ok(cleaned >= 1);
    assert.equal(messageHistory('g1').length, 0);
});

test('내 정보 삭제가 지원서·건의·투표·일정 같은 기록까지 지우고 다른 사람 것은 남겨요', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studiomin-user-')), dist = path.join(__dirname, '../dist'), G = '1111', U = '555', O = '777';
    fs.mkdirSync(path.join(dir, 'data')); const now = Date.now(), f = d => ({ guilds: { [G]: { s: {}, d } } });
    const files = {
        'data/forms.json': { guilds: { [G]: { forms: [], subs: [U, O].map(userId => ({ id: 'f' + userId, formId: 'a', userId, answers: [], at: now, status: 'pending', cardChannelId: 'c1', cardMessageId: 'm' + userId })) } } },
        'data/polls.json': { polls: { on: { guildId: G, options: ['a'], votes: { [U]: [0], [O]: [0] } }, end: { guildId: G, options: ['a'], votes: { [U]: [0], [O]: [0] }, endedAt: now } } },
        'data/temp-voice.json': { prefs: { [G]: { [U]: { name: '방' }, [O]: { name: '방' } } } },
        'data/play.json': { guilds: { [G]: { users: {}, bonds: [], requests: [], confessBlocked: [], confessions: [{ id: 1, uid: O, text: 'x', at: now, channelId: 'c', messageId: 'm', replies: [{ uid: U, at: now }] }] } } },
        'data/pets.json': { guilds: { [G]: { users: { [O]: { house: { items: {}, place: {}, hearts: 0, book: [{ id: 1, uid: U, text: 'x', at: now }, { id: 2, uid: O, text: 'y', at: now }], gifts: [{ from: U, item: 'plant', at: now }] } } } } }, wars: [] },
        'data/f-suggest.json': f({ next: 4, items: [{ id: 's1', userId: U, channelId: 'c2', msgId: 'mine', up: [], down: [], status: 'open' }, { id: 's2', userId: O, up: [U, O], down: [], status: 'open' }, { id: 's3', userId: O, up: [U], down: [], status: 'rejected' }] }),
        'data/f-readcheck.json': f({ posts: [{ id: 'p', read: { [U]: now, [O]: now } }] }), 'data/f-calendar.json': f({ events: [{ id: 'e', going: [U, O], no: [], came: [U] }] }),
        'data/f-greet.json': f({ hellos: [{ m: 'a', u: U, by: [O] }, { m: 'b', u: O, by: [U] }], waiting: { [U]: now, [O]: now }, total: 2 }),
        'data/f-invites.json': f({ joins: [{ u: U, by: O, code: 'a', at: now }, { u: O, by: U, code: 'b', at: now }] }), 'data/f-inactive.json': f({ since: 1, seen: { [U]: now, [O]: now }, asked: { [U]: now } }),
        'data/f-onboard.json': f({ people: { [U]: { at: now, did: [] }, [O]: { at: now, did: [] } }, panel: null }), 'data/f-boost.json': f({ gifts: [{ u: U, n: 1, at: now }, { u: O, n: 1, at: now }], next: {} }),
        'data/f-capsule.json': f({ letters: [{ id: 'a', from: U, to: O, text: 'x', at: now, openAt: now }, { id: 'b', from: O, to: U, text: 'x', at: now, openAt: now }, { id: 'c', from: O, to: O, text: 'x', at: now, openAt: now }], closed: [U] }),
        'data/f-entrance.json': f({ lines: { [U]: '안녕', [O]: '안녕' }, blocked: [] }), 'data/f-bump.json': f({ next: 0, lastBy: U, months: { '2027-01': { [U]: 2, [O]: 1 } } }),
        'data/f-typing.json': f({ best: { [U]: { n: 300, at: now }, [O]: { n: 200, at: now } } }), 'data/f-story.json': f({ live: [], past: [{ id: 's', title: 't', by: U, goal: 5, lines: [{ u: U, t: 'aaaaa' }, { u: O, t: 'bbbbb' }], at: now }] }), 'data/f-hall.json': f({ months: [{ month: '2026-12', top: { chat: [{ u: U, n: 3 }, { u: O, n: 2 }], voice: [], checkin: [] } }], done: '2026-12', holders: [U] }),
        'data/f-petalbum.json': f({ albums: { [U]: [], [O]: [] } }), 'data/f-diary.json': f({ books: { [U]: { '2027-01-01': { t: 'x', m: 'good' } }, [O]: { '2027-01-01': { t: 'x', m: 'good' } } } }), 'data/f-voicefav.json': f({ favs: { [U]: [], [O]: [] } }), 'data/f-findfriend.json': f({ people: { [U]: { hobby: ['x'], times: [], intro: '', at: now }, [O]: { hobby: ['x'], times: [], intro: '', at: now } } }),
        'data/f-movies.json': f({ list: [{ id: 'm', title: 'x', kind: 'movie', by: U, at: now, want: [U, O] }], seen: [{ id: 'n', title: 'y', kind: 'movie', by: U, at: now }], pick: { id: 'm', by: U } }),
        'data/f-stamps.json': f({ days: { [U]: { '2027-01': [1] }, [O]: { '2027-01': [2] } }, badges: { [U]: ['2026-12'], [O]: ['2026-12'] } }), 'data/f-giftbox.json': f({ next: 0, boxes: [], log: [{ at: now, userId: U, points: 5 }, { at: now, userId: O, points: 5 }] }), 'data/f-bank.json': f({ box: { [U]: { bal: 5, low: 5, at: now, got: 0, log: [] }, [O]: { bal: 5, low: 5, at: now, got: 0, log: [] } } }), 'data/f-auction.json': f({ lots: [{ id: 'a', top: U, bid: 5, endAt: now }, { id: 'b', top: O, bid: 5, endAt: now }] }),
        'data/f-goal.json': f({ goal: { id: 'g', now: 3, who: { [U]: 1, [O]: 2 } }, past: [] }), 'data/f-eventkit.json': f({ events: [{ id: 'e', in: [U, O], won: [U] }] }), 'data/f-privacymask.json': f({ count: 2, log: [{ at: now, userId: U, what: ['phone'] }, { at: now, userId: O, what: ['phone'] }] }),
        'data/f-rating.json': f({ asks: { a: { userId: U, by: O, type: 't', at: now } }, rates: [{ id: 'r', userId: U, by: O, type: 't', n: 5, text: '비밀', at: now }, { id: 'q', userId: O, by: U, type: 't', n: 4, text: '', at: now }] }),
        'data/f-transcript.json': f({ list: [{ id: '1', name: 'a', type: 't', userId: U, by: O, closer: O, count: 1, at: now, channelId: 'c', msgId: 'm' }, { id: '2', name: 'b', type: 't', userId: O, by: '', closer: O, count: 1, at: now, channelId: 'c', msgId: 'm' }] }),
        'data/f-duty.json': f({ shifts: [{ id: 's', days: 'all', start: '20:00', end: '22:00', who: [U, O], note: '' }], turns: [{ key: 'k', shift: 's', at: now, end: now, came: { [U]: now, [O]: now } }] }),
        'data/f-todo.json': f({ items: [{ id: 't', text: 'x', to: U, by: O, doneBy: U, due: 0, at: now, channelId: '', msgId: '', done: now, told: false }] }),
        'data/f-undo.json': f({ list: [{ id: 'a', at: now, by: U, web: true, part: 'phish', old: { enabled: false }, now: { enabled: true } }, { id: 'b', at: now, by: O, web: true, part: 'weekly', old: { who: [] }, now: { who: [U] } }, { id: 'c', at: now, by: O, web: true, part: 'phish', old: { enabled: true }, now: { enabled: false } }] }),
        'data/f-nickrule.json': f({ told: { [U]: now, [O]: now }, ok: [U, O] }), 'data/f-practice.json': f({ until: 0, log: [{ at: now, userId: U, name: 'a', why: 'x', result: 'y', url: '' }, { at: now, userId: O, name: 'b', why: 'x', result: 'y', url: '' }] }),
        'data/f-inviteevent.json': f({ list: [{ id: 'e', by: U, done: true, won: [{ id: U, n: 2 }, { id: O, n: 1 }] }] }), 'data/f-partner.json': f({ list: [{ id: 'p', by: U }, { id: 'q', by: O }] }),
        'data/f-multicast.json': f({ log: [{ id: 'p', by: U, title: 'x', at: now, sent: [] }, { id: 'q', by: O, title: 'y', at: now, sent: [] }] }),
        'ticket_system.json': { [G]: { activeTickets: [{ channelId: '1', userId: U, active: false }, { channelId: '2', userId: U, active: true }, { channelId: '3', userId: O, active: false }] } },
    };
    for (const [n, v] of Object.entries(files)) fs.writeFileSync(path.join(dir, n), JSON.stringify(v));
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/_(FILE|DIR)$/.test(k)));
    const code = `const d = ${JSON.stringify(dist)}; for (const n of ['services/forms', 'services/polls', 'services/tempVoice', 'features/index']) require(d + '/' + n);
        const r = require(d + '/services/dataCleanup').deleteUserData('${G}', '${U}'); require('fs').writeFileSync('result.json', JSON.stringify(r)); process.exit(0);`;
    const out = require('node:child_process').spawnSync(process.execPath, ['-e', code], { cwd: dir, env, encoding: 'utf8' }); assert.equal(out.status, 0, out.stderr);
    const read = n => JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')), r = read('result.json');
    assert.deepEqual(r.posts.sort(), [['c1', 'm555'], ['c2', 'mine']]);
    // 열려 있는 문의(진행 중)만 빼고 어디에도 내 ID가 남지 않아요. 다른 사람 기록은 그대로예요.
    for (const n of Object.keys(files)) { const text = fs.readFileSync(path.join(dir, n), 'utf8'); assert.ok(text.includes(O), n); if (n !== 'ticket_system.json') assert.ok(!text.includes(`"${U}"`), n); }
    assert.deepEqual(read('ticket_system.json')[G].activeTickets.map(t => t.channelId), ['2', '3']);
    const polls = read('data/polls.json').polls; assert.equal(Object.keys(polls.on.votes).length, 1); assert.equal(Object.keys(polls.end.votes).length, 2);
    const sug = read('data/f-suggest.json').guilds[G].d.items; assert.deepEqual(sug.map(s => [s.id, s.up.length]), [['s2', 1], ['s3', 1]]);
});

test('처리방침에 쿠키·파기 방법이 있고, 로그인 화면과 대시보드에 약관 링크가 있어요', () => {
    const at = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    for (const f of ['public/privacy.html', 'docs/개인정보처리방침.md']) for (const w of ['studio_session', '거부하는 방법', '파기 절차와 방법', '건의', '경고 만료 기간']) assert.ok(at(f).includes(w), `${f}: ${w}`);
    const ask = at('public/js/ask.js'); assert.match(ask, /만 14세 미만/); assert.match(ask, /ak-legal[^\n]*\/privacy[^\n]*\/terms/);
});

test('TTS 요청 제한과 Azure 월간 글자 수 하드 캡이 동작해요', () => {
    resetTtsRateLimits();
    const t0 = 1_700_000_000_000;
    for (let i = 0; i < 10; i++) checkTtsRateLimit('g-rate', 'u-rate', t0 + i * 100);
    assert.throws(() => checkTtsRateLimit('g-rate', 'u-rate', t0 + 1500), /빠르게 요청/);
    resetTtsRateLimits();

    assert.equal(monthlyCharLimit({}), 480_000);
    assert.equal(monthlyCharLimit({ AZURE_MONTHLY_CHAR_LIMIT: '0' }), 0);
    recordAzure(true, 100);
    assert.equal(azureLimitReached({ AZURE_MONTHLY_CHAR_LIMIT: '50' }), true);
    assert.equal(azureLimitReached({ AZURE_MONTHLY_CHAR_LIMIT: '0' }), false);
});

test('웹 대시보드가 로그인 없이 /privacy 와 /terms 를 보여 줘요', async () => {
    const cfg = webConfig();
    assert.equal(typeof cfg, 'object');
    const fakeClient = { isReady: () => true, guilds: { cache: new Map() }, user: { id: '100001' } };
    const server = http.createServer(createWebHandler(fakeClient, cfg));
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    try {
        for (const [p, keyword] of [['/privacy', '개인정보 처리방침'], ['/terms', '이용약관']]) {
            const r = await fetch(`http://127.0.0.1:${port}${p}`);
            assert.equal(r.status, 200);
            const html = await r.text();
            assert.ok(html.includes(keyword), p);
            assert.ok(html.includes('its.unxlo@gmail.com'), p);
            assert.ok(html.includes('https://discord.gg/593ju2EKsn'), p);
        }
    } finally {
        server.close();
    }
});

test('서버별 데이터를 저장하는 코드는 모두 봇이 나갈 때 정리를 등록해요', () => {
    // 새 저장소를 만들고 정리를 빠뜨리면 여기서 알려 줘요. 서버별 데이터가 없는 파일만 예외로 둬요.
    // 막은 서버 목록(blocklist)은 나간 뒤에도 남아야 다시 초대해도 막히고, 백업(dataBackup)은 14일 뒤에 저절로 지워져요.
    const notPerGuild = new Set(['azureSpeech.ts', 'newDesign.ts', 'statusRotator.ts', 'maintenance.ts', 'consent.ts', 'auth.ts', 'ticket.ts', 'botHealth.ts', 'blocklist.ts', 'dataBackup.ts']);
    const cleanup = fs.readFileSync(path.join(__dirname, '../src/services/dataCleanup.ts'), 'utf8');
    const missing = [];
    const walk = dir => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const f = path.join(dir, e.name);
        if (e.isDirectory()) { walk(f); continue; }
        const code = fs.readFileSync(f, 'utf8');
        if (!/writeFileSync/.test(code) || notPerGuild.has(e.name) || /cleanOnLeave\(/.test(code)) continue;
        // dataCleanup.ts가 직접 지우는 저장소(그림 폴더는 MTPL_IMAGE_DIR로 지워요)
        if (cleanup.includes(`/${e.name.replace('.ts', '')}'`) || (e.name === 'mtplImages.ts' && cleanup.includes('MTPL_IMAGE_DIR'))) continue;
        missing.push(e.name);
    } };
    walk(path.join(__dirname, '../src'));
    assert.deepEqual(missing, []);
});

test('경고·투표·예약 공지 같은 기록은 나간 서버 것만 지워져요', () => {
    // 실제 데이터를 건드리지 않게 새 임시 폴더에서 따로 돌려요.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studiomin-leave-')), dist = path.join(__dirname, '../dist');
    const A = '1111', B = '2222';
    fs.mkdirSync(path.join(dir, 'data/backups'), { recursive: true });
    const both = v => ({ [A]: v, [B]: v }), rows = (x = {}) => [A, B].map(guildId => ({ guildId, ...x }));
    const keyed = (x = {}) => ({ x1: { guildId: A, channelId: 'x1', ...x }, x2: { guildId: B, channelId: 'x2', ...x } });
    const files = {
        'data/automod.json': { guilds: both({}), warnings: both({ u: [{ reason: 'r', moderatorId: 'm', at: 1 }] }) },
        'data/auto-delete.json': { rules: keyed({ seconds: 5 }), pending: [{ channelId: 'x1', messageId: '1', due: 9e15 }, { channelId: 'x2', messageId: '2', due: 9e15 }] },
        'data/announcements.json': { items: rows({ id: 'a' }) },
        'data/polls.json': { polls: keyed({ votes: {}, options: [] }) },
        'data/sticky.json': { items: keyed() },
        'data/verification.json': { guilds: both({}) }, 'data/profanity.json': { guilds: both({}) },
        'data/tts-dictionary.json': { guilds: both({ words: {}, excluded: ['u'] }) }, 'data/tts-options.json': { guilds: both({}) },
        'data/dashboard-access.json': { guilds: both({}) }, 'data/live-ranking.json': { guilds: both({ channelId: 'c' }) },
        'data/recruits.json': { recruits: keyed({ at: Date.now() }) }, 'data/mod-activity.json': both([]),
        'data/decor.json': { guilds: both({}) }, 'data/momo-setup.json': both({}), 'data/update-notices.json': both({}),
        'data/temp-voice.json': { settings: both({}), rooms: keyed(), prefs: both({ u: {} }), pending: both({}) },
        'data/guilds.json': [{ id: A }, { id: B }], 'data/reaction-roles.json': rows({ id: 1 }), 'data/moderation-logs.json': rows({ id: 1 }),
        'giveaways.json': rows({ messageId: 'm' }),
        [`data/backups/${A}.json`]: { backups: [], auto: true }, [`data/backups/${B}.json`]: { backups: [], auto: true },
    };
    for (const [f, v] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), JSON.stringify(v));
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/_(FILE|DIR)$/.test(k)));
    const names = ['moderation', 'autoDelete', 'announcements', 'polls', 'sticky', 'verification', 'profanity', 'ttsDictionary', 'ttsOptions', 'dashboardAccess', 'liveRanking', 'gameRecruit', 'modActivity', 'serverDecor', 'momoSetup', 'updateNotice', 'tempVoice', 'database', 'serverBackup'];
    // 관리 기록은 2초 뒤에 저장돼서 잠깐 기다려요.
    const code = `const d = ${JSON.stringify(dist)}; for (const n of ${JSON.stringify(names)}) require(d + '/services/' + n);
        require(d + '/giveaway-utils'); require(d + '/services/dataCleanup').deleteGuildData('${A}'); setTimeout(() => process.exit(0), 2300);`;
    const r = require('node:child_process').spawnSync(process.execPath, ['-e', code], { cwd: dir, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr); assert.doesNotMatch(r.stderr, /지우지 못했어요/);
    for (const f of Object.keys(files).filter(f => !f.startsWith('data/backups'))) {
        const text = fs.readFileSync(path.join(dir, f), 'utf8');
        assert.ok(!text.includes(A), `${f}에 나간 서버 데이터가 남았어요: ${text}`);
        assert.ok(text.includes(B) || f === 'data/auto-delete.json' && text.includes('x2'), `${f}에서 다른 서버 데이터까지 지웠어요: ${text}`);
    }
    assert.deepEqual(fs.readdirSync(path.join(dir, 'data/backups')), [`${B}.json`]);
});
