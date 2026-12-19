const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..');
fs.mkdirSync('tmp', { recursive: true });
const dir = fs.mkdtempSync(path.resolve('tmp/studio-ops-'));
process.env.AUTOMOD_FILE = path.join(dir, 'automod.json');
process.env.PROFANITY_FILE = path.join(dir, 'p.json');
process.env.VERIFY_FILE = path.join(dir, 'verify.json');
process.env.STICKY_FILE = path.join(dir, 'sticky.json');
process.env.BACKUP_DIR = path.join(dir, 'backups');
process.env.ANNOUNCEMENTS_FILE = path.join(dir, 'ann.json');
const m = require(path.join(root, 'dist/services/moderation'));
const V = require(path.join(root, 'dist/services/verification'));
const S = require(path.join(root, 'dist/services/sticky'));
const B = require(path.join(root, 'dist/services/serverBackup'));
const A = require(path.join(root, 'dist/services/announcements'));

test('자동 검열: 멘션 폭탄, 모든 링크(허용 도메인), 글자 도배, 제외 채널', () => {
    m.setAutoMod('g', { enabled: true, mentionLimit: 4, allLinks: true, allowedDomains: ['https://www.YouTube.com/x'], caps: true, ignoredChannelIds: ['999999'] });
    assert.deepEqual(m.autoModSettings('g').allowedDomains, ['youtube.com']);
    assert.match(m.checkMessage('g', 'a', '다들 봐', Date.now(), { mentions: 4 }), /멘션 폭탄/);
    assert.equal(m.checkMessage('g', 'b', '안녕', Date.now(), { mentions: 3 }), undefined);
    assert.equal(m.checkMessage('g', 'c', 'https://youtu.be.evil.com/a'), '허용되지 않은 링크');
    assert.equal(m.checkMessage('g', 'd', 'https://m.youtube.com/watch?v=1'), undefined);
    assert.equal(m.checkMessage('g', 'e', 'HELLO EVERYONE LOOK AT THIS'), '대문자 도배');
    assert.equal(m.checkMessage('g', 'f', 'ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ'), '같은 글자 도배');
    assert.equal(m.checkMessage('g', 'h', 'https://bad.com', Date.now(), { channelId: '999999' }), undefined, '제외 채널');
    assert.throws(() => m.setAutoMod('g', { mentionLimit: 1 }));
    assert.throws(() => m.setAutoMod('g', { allowedDomains: ['아무거나'] }));
});

test('경고 누적 제재 단계: 타임아웃 → 추방, 경고 만료', async () => {
    m.setAutoMod('p', { punishments: [{ count: 3, action: 'kick' }, { count: 2, action: 'timeout', minutes: 30 }], dmNotice: false });
    assert.deepEqual(m.autoModSettings('p').punishments.map(x => x.count), [2, 3], '횟수 순으로 정리');
    assert.throws(() => m.setAutoMod('p', { punishments: [{ count: 2, action: 'timeout', minutes: 5 }, { count: 2, action: 'ban' }] }), /이미/);
    assert.throws(() => m.setAutoMod('p', { punishments: [{ count: 2, action: 'timeout' }] }), /타임아웃 시간/);
    const done = [];
    const me = { permissions: { has: () => true }, roles: { highest: { position: 10 } } };
    const guild = { id: 'p', name: '테스트', ownerId: 'owner', client: { user: { id: 'bot' } }, channels: { cache: new Map() }, members: { fetchMe: async () => me } };
    const member = { id: 'u', guild, kickable: true, bannable: true, user: { bot: false }, permissions: { has: () => false }, roles: { highest: { position: 1 } }, send: async () => {}, timeout: async d => done.push('timeout:' + d), kick: async () => done.push('kick'), ban: async () => done.push('ban') };
    let r = await m.addWarning(member, '1', 'mod'); assert.equal(r.punishment, undefined); assert.equal(r.next.count, 2);
    r = await m.addWarning(member, '2', 'mod'); assert.equal(r.punished, true); assert.equal(r.timedOut, true);
    r = await m.addWarning(member, '3', 'mod'); assert.equal(r.punishment.action, 'kick'); assert.equal(r.punished, true);
    assert.deepEqual(done, ['timeout:1800000', 'kick']);
    assert.match(m.warnResultText(r), /추방/);
    m.setAutoMod('p', { warnExpireDays: 1 });
    assert.equal(m.activeWarnings('p', 'u').length, 3);
    assert.equal(m.activeWarnings('p', 'u', Date.now() + 2 * 86400000).length, 0, '하루 지나면 만료');
    // 제재 단계가 없으면 예전 방식(경고 한도마다 타임아웃)
    m.setAutoMod('q', { warnLimit: 2, timeoutMinutes: 7 });
    assert.deepEqual(m.punishmentFor('q', 4), { count: 4, action: 'timeout', minutes: 7 });
    assert.equal(m.punishmentFor('q', 3), undefined);
});

test('입장 인증: 설정 검사, 계정 나이, 계산 문제', () => {
    assert.equal(V.verifySettings('g').enabled, false);
    assert.throws(() => V.setVerify('g', { enabled: true }), /인증 채널/);
    V.setVerify('g', { enabled: true, channelId: '1', roleId: '2', mode: 'math', minAccountDays: 7 });
    assert.equal(V.verifySettings('g').mode, 'math');
    assert.throws(() => V.setVerify('g', { unverifiedRoleId: '2' }), /서로 달라야/);
    assert.equal(V.accountTooNew(Date.now() - 3 * 86400000, 7), true);
    assert.equal(V.accountTooNew(Date.now() - 8 * 86400000, 7), false);
    assert.equal(V.accountTooNew(Date.now(), 0), false);
    for (let n = 0; n < 50; n++) { const q = V.makeQuestion(); assert.equal(eval(q.text), q.answer); assert.ok(q.answer >= 0); }
    const p = V.verifyPanel(V.verifySettings('g'));
    assert.equal(p.components[0].components[0].data.custom_id, 'verify:start');
});

test('고정 메시지: 만들기, 개수 제한, 끄기, 내리기', () => {
    S.setSticky({ guildId: 'g', channelId: 'c1', title: '안내', content: '질문은 여기에', color: 0x5865f2, creatorId: 'u' });
    assert.equal(S.listStickies('g').length, 1);
    S.setSticky({ guildId: 'g', channelId: 'c1', title: '', content: '바뀐 내용', color: 1, creatorId: 'u' });
    assert.equal(S.listStickies('g').length, 1); assert.equal(S.stickyOf('c1').content, '바뀐 내용');
    for (let n = 2; n <= S.STICKY_MAX; n++) S.setSticky({ guildId: 'g', channelId: 'c' + n, title: '', content: 'x', color: 1, creatorId: 'u' });
    assert.throws(() => S.setSticky({ guildId: 'g', channelId: 'c99', title: '', content: 'x', color: 1, creatorId: 'u' }), /15개/);
    assert.equal(S.toggleSticky('g', 'c1', false).enabled, false);
    assert.throws(() => S.removeSticky('other', 'c1'));
    S.removeSticky('g', 'c1'); assert.equal(S.stickyOf('c1'), undefined);
    assert.equal(S.stickyPayload({ title: 'T', content: 'a\\nb', color: 1 }).embeds[0].data.description, 'a\nb');
});

function fakeGuild() {
    const mk = (arr) => { const c = new Map(arr.map(x => [x.id, x])); c.filter = f => { const o = new Map([...c].filter(([, v]) => f(v))); o.sort = s => [...o.values()].sort(s); o.map = fn => [...o.values()].map(fn); return o; }; c.find = f => [...c.values()].find(f); c.map = fn => [...c.values()].map(fn); return c; };
    const bits = n => ({ bitfield: BigInt(n) });
    const everyone = { id: 'G', name: '@everyone', color: 0, hoist: false, mentionable: false, managed: false, permissions: bits(1024), position: 0 };
    const roles = mk([everyone, { id: 'r1', name: '관리자', color: 5, hoist: true, mentionable: false, managed: false, permissions: bits(8), position: 2 }, { id: 'r2', name: '봇역할', managed: true, permissions: bits(0), position: 3 }]);
    const ow = (id, type, a, d) => ({ id, type, allow: bits(a), deny: bits(d) });
    const cat = { id: 'k1', name: '커뮤니티', type: 4, rawPosition: 0, parent: null, permissionOverwrites: { cache: new Map([['G', ow('G', 0, 0, 1024)]]) } };
    const ch = { id: 'c1', name: '잡담', type: 0, rawPosition: 1, parent: cat, topic: '자유롭게', nsfw: false, rateLimitPerUser: 0, permissionOverwrites: { cache: new Map([['r1', ow('r1', 0, 1024, 0)]]) } };
    const vc = { id: 'v1', name: '음성', type: 2, rawPosition: 2, parent: cat, bitrate: 64000, userLimit: 0, permissionOverwrites: { cache: new Map() } };
    const guild = { id: 'G', name: '테스트 서버', roles: { cache: roles, everyone }, channels: { cache: mk([cat, ch, vc]) }, members: { me: { roles: { highest: { position: 5 } } }, cache: new Map() }, maximumBitrate: 96000 };
    return guild;
}

test('서버 백업: 저장 모양, 복원 미리보기, 개수 제한', () => {
    const g = fakeGuild();
    const snap = B.snapshot(g);
    assert.deepEqual(snap.roles.map(r => r.name), ['관리자'], '@everyone·봇 역할은 빼요');
    assert.deepEqual(snap.channels.map(c => c.name), ['커뮤니티', '잡담', '음성'], '카테고리 먼저');
    assert.deepEqual(snap.channels[1].overwrites[0], { kind: 'role', target: '관리자', allow: '1024', deny: '0' });
    assert.equal(snap.channels[1].parent, '커뮤니티');
    const b = B.createBackup(g, '테스트', 'u');
    assert.equal(B.listBackups('G').length, 1);
    let plan = B.planRestore(g, b, 'missing');
    assert.equal(B.planTotal(plan), 0, '그대로면 바꿀 게 없어요');
    // 역할과 채널이 사라졌다고 치기
    g.roles.cache.delete('r1'); g.channels.cache.delete('c1');
    plan = B.planRestore(g, b, 'missing');
    assert.deepEqual(plan.createRoles, ['관리자']);
    assert.deepEqual(plan.createChannels, ['채팅 커뮤니티 / 잡담']);
    plan = B.planRestore(g, b, 'full');
    assert.equal(plan.updateChannels.length, 2, '남은 채널은 설정 맞추기');
    for (let n = 1; n < B.MANUAL_MAX; n++) B.createBackup(g, 'b' + n, 'u');
    assert.throws(() => B.createBackup(g, '넘침', 'u'), /10개/);
    for (let n = 0; n < 5; n++) B.createBackup(g, '자동', 'auto', true);
    assert.equal(B.listBackups('G').filter(x => x.auto).length, B.AUTO_KEEP, '자동 백업은 3개만');
    B.removeBackup('G', b.id); assert.throws(() => B.getBackup('G', b.id));
    assert.ok(fs.readdirSync(process.env.BACKUP_DIR).length > 0, '파일로 저장');
});

test('예약 공지: 멈추면 안 올리고, 다시 켜면 다음 회차로', async () => {
    const now = Date.now();
    const a = A.addAnnouncement({ guildId: 'g', channelId: 'c', title: '', content: '공지', color: 1, nextAt: now + 60_000, repeat: 'daily', creatorId: 'u' });
    A.pauseAnnouncement('g', a.id, true);
    const sent = [];
    const client = { channels: { fetch: async () => ({ isTextBased: () => true, send: async p => sent.push(p) }) } };
    await A.runDue(client, now + 120_000);
    assert.equal(sent.length, 0, '멈춘 공지는 안 올려요');
    const back = A.pauseAnnouncement('g', a.id, false, undefined, now + 120_000);
    assert.ok(back.nextAt > now + 120_000 && !back.paused);
    const once = A.addAnnouncement({ guildId: 'g', channelId: 'c', title: '', content: '한 번', color: 1, nextAt: now + 60_000, repeat: 'once', creatorId: 'u' });
    A.pauseAnnouncement('g', once.id, true);
    assert.throws(() => A.pauseAnnouncement('g', once.id, false, undefined, now + 120_000), /지났어요/);
    await A.sendAnnouncementNow(client, 'g', a.id);
    assert.equal(sent.length, 1);
});

test('명령어·웹 작업·대시보드 메뉴가 연결되어 있어요', () => {
    const { commands } = require(path.join(root, 'dist/commands'));
    const { COMMAND_BOT, actionBot } = require(path.join(root, 'dist/bots'));
    const { actions, actionLevel } = require(path.join(root, 'dist/web/api'));
    for (const name of ['입장인증', '고정메시지', '서버백업']) {
        const c = Object.values(commands).find(x => x.data.name === name);
        assert.ok(c, name); assert.equal(COMMAND_BOT[name], 'manager');
        assert.ok(JSON.stringify(c.data.toJSON()).length < 8000);
    }
    const am = Object.values(commands).find(x => x.data.name === '자동관리');
    for (const sub of ['검열', '허용도메인', '제외채널', '제재추가', '제재삭제', '경고만료']) assert.ok(am.data.toJSON().options.some(o => o.name === sub), sub);
    for (const a of ['automod.filters', 'automod.punish', 'verify.set', 'verify.panel', 'sticky.set', 'sticky.toggle', 'sticky.remove', 'backup.create', 'backup.preview', 'backup.restore', 'backup.remove', 'backup.auto', 'announcement.pause', 'announcement.send']) {
        assert.equal(typeof actions[a], 'function', a); assert.equal(actionBot(a), 'manager', a);
    }
    assert.equal(actionLevel['backup.restore'], 'admin');
    const html = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8');
    for (const p of ['verify', 'sticky', 'backup']) { assert.ok(html.includes(`['${p}',`), p); assert.ok(html.includes(`VIEWS.${p}=`), p); }
});
