const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studiomin-maint-'));
process.env.MAINTENANCE_FILE = path.join(tmpDir, 'maintenance.json');
process.env.DASHBOARD_DEVELOPER_IDS = '999999999999999999';

const {
    featureForAction,
    featureForCommand,
    featureForCustomId,
    isFeatureBlocked,
    isMaintenanceActive,
    maintenanceMessage,
    maintenanceSettings,
    maintenanceStatus,
    resetMaintenanceCache,
    setMaintenance,
} = require('../dist/services/maintenance');

test('민쭌봇과 만준봇 점검 설정이 서로 독립적으로 동작해요', () => {
    resetMaintenanceCache();
    const now = Date.now();
    setMaintenance('member', {
        enabled: true,
        startAt: now - 60_000,
        endAt: now + 3_600_000,
        reason: 'TTS 업데이트 중이에요.',
        allowedFeatures: ['tts'],
        allowDeveloperBypass: true,
    });
    setMaintenance('manager', { reset: true });

    assert.equal(isMaintenanceActive('member', now), true);
    assert.equal(isMaintenanceActive('manager', now), false);

    // 민쭌봇: 허용한 tts는 통과, 허용하지 않은 levels는 차단
    assert.equal(isFeatureBlocked('member', 'tts', { userId: '111', now }), false);
    assert.equal(isFeatureBlocked('member', 'levels', { userId: '111', now }), true);
    // 만준봇: 점검 중이 아니므로 모두 통과
    assert.equal(isFeatureBlocked('manager', 'moderation', { userId: '111', now }), false);
});

test('점검 시작 전에는 예정 상태, 종료 시각이 지나면 자동으로 풀려요', () => {
    resetMaintenanceCache();
    const t0 = 1_700_000_000_000;
    setMaintenance('manager', {
        enabled: true,
        startAt: t0 + 10_000,
        endAt: t0 + 70_000,
        reason: '서버 로그 점검',
        allowedFeatures: ['tickets'],
    });

    assert.equal(maintenanceStatus('manager', t0), 'scheduled');
    assert.equal(isFeatureBlocked('manager', 'logs', { userId: '111', now: t0 }), false);

    assert.equal(maintenanceStatus('manager', t0 + 30_000), 'active');
    assert.equal(isFeatureBlocked('manager', 'logs', { userId: '111', now: t0 + 30_000 }), true);
    assert.equal(isFeatureBlocked('manager', 'tickets', { userId: '111', now: t0 + 30_000 }), false);

    assert.equal(maintenanceStatus('manager', t0 + 70_000), 'off');
    assert.equal(isFeatureBlocked('manager', 'logs', { userId: '111', now: t0 + 70_000 }), false);
});

test('개발자 우회 옵션을 켜면 개발자는 통과하고, 끄면 개발자도 차단돼요', () => {
    resetMaintenanceCache();
    const now = Date.now();
    setMaintenance('member', {
        enabled: true,
        startAt: now - 10_000,
        endAt: now + 60_000,
        allowedFeatures: [],
        allowDeveloperBypass: true,
    });
    assert.equal(isFeatureBlocked('member', 'fun', { userId: '999999999999999999', now }), false);
    assert.equal(isFeatureBlocked('member', 'fun', { userId: '111111111111111111', now }), true);

    setMaintenance('member', { allowDeveloperBypass: false });
    assert.equal(isFeatureBlocked('member', 'fun', { userId: '999999999999999999', now }), true);
});

test('점검 안내 문구에 봇 이름, 사유, 나중에 다시 시도 안내가 들어가요', () => {
    resetMaintenanceCache();
    const now = Date.now();
    setMaintenance('member', {
        enabled: true,
        startAt: now - 10_000,
        endAt: now + 1_800_000,
        reason: '음성 서버 점검',
    });
    const msg = maintenanceMessage('member', now);
    assert.match(msg, /민쭌봇/);
    assert.match(msg, /점검 중이에요/);
    assert.match(msg, /음성 서버 점검/);
    assert.match(msg, /나중에 다시 시도해 주세요/);
});

test('명령어·커스텀ID·웹 액션이 올바른 봇과 기능으로 연결돼요', () => {
    assert.deepEqual(featureForCommand('음성'), { role: 'member', feature: 'tts' });
    assert.deepEqual(featureForCommand('꾸미기'), { role: 'manager', feature: 'decor' });
    assert.deepEqual(featureForCommand('핑', 'manager'), { role: 'manager', feature: 'basic' });
    assert.deepEqual(featureForCustomId('tts:join'), { role: 'member', feature: 'tts' });
    assert.deepEqual(featureForCustomId('verify:start'), { role: 'manager', feature: 'welcome' });
    assert.deepEqual(featureForAction('decor.channels.apply'), { role: 'manager', feature: 'decor' });
    assert.equal(featureForAction('dev.maintenance.set'), null);
    assert.equal(featureForAction('access.roles'), null);
});

test('종료 시각이 시작 시각보다 빠르면 저장을 막아요', () => {
    const t = Date.now();
    assert.throws(() => setMaintenance('member', { enabled: true, startAt: t + 60_000, endAt: t }), /뒤여야/);
    const state = maintenanceSettings();
    assert.ok(state.features.member.length > 0 && state.features.manager.length > 0);
});
