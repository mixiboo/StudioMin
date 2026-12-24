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
            assert.ok(html.includes('https://discord.gg/szMETvFdu'), p);
        }
    } finally {
        server.close();
    }
});
