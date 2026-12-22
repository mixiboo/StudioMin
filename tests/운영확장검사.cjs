const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..');
fs.mkdirSync('tmp', { recursive: true });
const dir = fs.mkdtempSync(path.resolve('tmp/studio-plus-'));
for (const [k, f] of Object.entries({ REPORTS_FILE: 'r', RAID_FILE: 'raid', SERVER_STATS_FILE: 's', MEMBER_NOTES_FILE: 'n', AUTO_ROLES_FILE: 'a', FORMS_FILE: 'f', AUTOMOD_FILE: 'am', PROFANITY_FILE: 'p' })) process.env[k] = path.join(dir, f + '.json');
const load = f => require(path.join(root, 'dist', f));
const { PermissionFlagsBits: P, ChannelType, Collection } = require('discord.js');
const R = load('services/reports'), D = load('services/raidGuard'), S = load('services/serverStats'), N = load('services/memberNotes'), A = load('services/autoRoles'), F = load('services/forms');
const DAY = 86400000;

/** 디스코드 대신 쓰는 가짜 서버 */
function fakeGuild(id) {
    const all = { has: () => true };
    const role = (rid, position, perms = []) => ({ id: rid, name: rid, position, managed: false, permissions: { has: p => perms.includes(p) } });
    const roles = new Collection([[id, role(id, 0)], ['low', role('low', 1)], ['vip', role('vip', 2)], ['mod', role('mod', 3, [P.BanMembers])], ['top', role('top', 99)]]);
    const log = [], sent = [];
    const channel = { id: 'staff', name: '관리', type: ChannelType.GuildText, permissionsFor: () => ({ has: () => false }), isTextBased: () => true, send: async m => { sent.push(m); return { id: 'm' + sent.length }; }, messages: { edit: async (mid, m) => log.push(['edit', mid, m]), delete: async mid => log.push(['delete', mid]) } };
    const members = new Collection();
    const guild = { id, name: '테스트', ownerId: 'owner', features: [], verificationLevel: 1, client: { user: { id: 'bot' } }, roles: { cache: roles, everyone: roles.get(id) }, channels: { cache: new Collection([['staff', channel]]), fetch: async () => channel } };
    guild.disableInvites = async on => { log.push(['invites', on]); guild.features = on ? ['INVITES_DISABLED'] : []; };
    guild.setVerificationLevel = async v => { log.push(['level', v]); guild.verificationLevel = v; };
    const me = { id: 'bot', permissions: all, roles: { highest: { position: 50 } } };
    guild.members = { cache: members, me, fetchMe: async () => me, fetch: async q => { const m = members.get(typeof q === 'object' ? q.user : q); if (!m) throw Object.assign(new Error('x'), { code: 10007 }); return m; } };
    guild.addMember = (uid, o = {}) => {
        const mine = new Collection();
        const m = { id: uid, guild, displayName: uid, joinedTimestamp: Date.now() - (o.days ?? 0) * DAY, user: { id: uid, bot: !!o.bot, username: uid, createdTimestamp: Date.now() - (o.age ?? 999) * DAY }, permissions: { has: () => !!o.admin }, moderatable: true, kickable: true, isCommunicationDisabled: () => false, dms: [], send: async t => { m.dms.push(t); }, timeout: async ms => log.push(['timeout', uid, ms]), kick: async () => log.push(['kick', uid]) };
        m.roles = { cache: mine, highest: { position: o.pos ?? 1 }, add: async r => { if (o.failRole) throw new Error('no'); const k = r.id ?? r; mine.set(k, roles.get(k)); }, remove: async r => { if (o.failRole) throw new Error('no'); mine.delete(r.id ?? r); } };
        members.set(uid, m); guild.memberCount = members.size; return m;
    };
    return { guild, log, sent, channel };
}
const admin = { id: 'dev', member: null };

test('신고: 켜기 전에는 막고, 중복·연속 신고를 막고, 처리하면 신고자에게 알려요', async () => {
    const { guild, log, sent } = fakeGuild('rg');
    const reporter = guild.addMember('u1'); guild.addMember('bad');
    const input = { reporterId: 'u1', targetId: 'bad', category: 'abuse', detail: '욕함', channelId: 'staff', messageId: '77', content: '나쁜 말' };
    assert.throws(() => R.addReport('rg', input), /켜지 않았/);
    assert.throws(() => R.setReportSettings('rg', { enabled: true }), /채널/);
    R.setReportSettings('rg', { enabled: true, channelId: 'staff', cooldownSec: 60 });
    const now = Date.now(), r = R.addReport('rg', input, now);
    assert.throws(() => R.addReport('rg', input, now + 1000), /이미 신고/);
    assert.throws(() => R.addReport('rg', { ...input, messageId: '78' }, now + 1000), /59초 뒤/);
    assert.throws(() => R.addReport('rg', { ...input, targetId: 'u1' }, now + DAY), /나 자신/);
    assert.throws(() => R.addReport('rg', { ...input, messageId: '79', category: 'toString' + 'x' }, now + DAY), /이유/);
    assert.equal(await R.postReportCard(guild, r), true);
    assert.equal(sent.length, 1);
    assert.deepEqual(sent[0].allowedMentions, { parse: [] }, '신고 카드가 멤버를 부르지 않아요');
    assert.match(await R.handleReport(guild, r.id, 'timeout', admin), /타임아웃/);
    assert.deepEqual(log.find(x => x[0] === 'timeout'), ['timeout', 'bad', 3600000]);
    await R.handleReport(guild, r.id, 'delete', admin);
    assert.ok(log.some(x => x[0] === 'delete' && x[1] === '77'));
    assert.equal(R.reportOf('rg', r.id).status, 'open', '제재만으로는 끝나지 않아요');
    await R.handleReport(guild, r.id, 'done', admin);
    assert.equal(R.reportOf('rg', r.id).status, 'done');
    assert.equal(reporter.dms.length, 1); assert.doesNotMatch(reporter.dms[0], /bad/);
    await assert.rejects(R.handleReport(guild, r.id, 'warn', admin), /이미 처리/);
    // 나보다 높은 사람은 처리할 수 없어요
    guild.addMember('boss', { pos: 40 }); const low = guild.addMember('mod1', { pos: 5, admin: true });
    const r2 = R.addReport('rg', { ...input, targetId: 'boss' }, now + DAY);
    await assert.rejects(R.handleReport(guild, r2.id, 'warn', { id: 'mod1', member: low }), /높거나 같은/);
});

test('레이드 방어: 몰리면 잠그고, 시간이 지나면 바꾼 것만 되돌려요', async () => {
    const { guild, log, sent } = fakeGuild('raid');
    assert.throws(() => D.setRaidSettings('raid', { joinCount: 1 }), /3~100/);
    assert.throws(() => D.setRaidSettings('raid', { enabled: true, pauseInvites: false, raiseVerification: false }), /하나는/);
    D.setRaidSettings('raid', { enabled: true, joinCount: 3, seconds: 10, newcomers: 'kick', newAccountDays: 7, channelId: 'staff' });
    const t = 1e12;
    assert.equal(D.trackJoin('raid', 'a', t), null);
    assert.equal(D.trackJoin('raid', 'a', t + 1), null, '같은 사람은 한 번만 세요');
    assert.equal(D.trackJoin('raid', 'b', t + 20000), null, '시간이 지나면 다시 세요');
    for (const [id, age] of [['n1', 1], ['n2', 1], ['old', 400]]) await D.handleRaidJoin(guild.addMember(id, { age }));
    const l = D.raidLock('raid');
    assert.equal(l.by, 'auto'); assert.equal(l.handled, 2, '오래된 계정은 건드리지 않아요');
    assert.deepEqual(log.filter(x => x[0] === 'kick').map(x => x[1]), ['n1', 'n2']);
    assert.equal(guild.verificationLevel, 3); assert.deepEqual(guild.features, ['INVITES_DISABLED']);
    assert.equal(sent.length, 1);
    await assert.rejects(D.lockGuild(guild, 'dev'), /이미 잠겨/);
    await D.handleRaidJoin(guild.addMember('late', { age: 0 }));
    assert.equal(D.raidLock('raid').joins, 4); assert.ok(log.some(x => x[0] === 'kick' && x[1] === 'late'));
    const client = { guilds: { cache: new Map([['raid', guild]]) } };
    await D.runRaidTimers(client, Date.now()); assert.ok(D.raidLock('raid'), '시간 전에는 그대로');
    await D.runRaidTimers(client, Date.now() + DAY);
    assert.equal(D.raidLock('raid'), undefined); assert.equal(guild.verificationLevel, 1); assert.deepEqual(guild.features, []);
    assert.equal(D.raidHistory('raid')[0].endedBy, 'auto');
    // 원래 멈춰 있던 초대는 풀 때도 그대로 둬요
    guild.features = ['INVITES_DISABLED']; await D.lockGuild(guild, 'dev'); await D.unlockGuild(guild, 'dev');
    assert.deepEqual(guild.features, ['INVITES_DISABLED']);
});

test('레이드 방어: 되돌리지 못하면 잠금 기록을 남겨서 다시 시도해요', async () => {
    const { guild } = fakeGuild('raid2');
    await D.lockGuild(guild, 'dev', [], 5);
    const ok = guild.disableInvites; guild.disableInvites = async () => { throw new Error('no'); };
    await assert.rejects(D.unlockGuild(guild, 'dev'), /되돌리지 못했/);
    assert.ok(D.raidLock('raid2'));
    guild.disableInvites = ok; await D.unlockGuild(guild, 'dev'); assert.equal(D.raidLock('raid2'), undefined);
});

test('서버 통계: 한국 날짜로 세고, 앞 기간과 비교하고, 끄면 세지 않아요', () => {
    const now = Date.parse('2026-12-22T03:00:00Z'); // 한국 12시, 화요일
    for (let n = 0; n < 5; n++) S.countChat('st', n < 3 ? 'c1' : 'c2', n < 4 ? 'u1' : 'u2', now);
    S.countChat('st', 'c1', 'u1', Date.parse('2026-12-21T15:30:00Z')); // 한국 22일 0시 30분
    S.countJoin('st', 10, now); S.countLeave('st', 9, now - DAY); S.countVoiceMinutes('st', 30, now);
    S.countChat('st', 'c1', 'u1', now - 8 * DAY);
    const r = S.statsReport('st', 7, now), today = r.days.at(-1);
    assert.equal(r.days.length, 7); assert.equal(today.day, '2026-12-22');
    assert.deepEqual([today.messages, today.people, today.joins, today.voice], [6, 2, 1, 30]);
    assert.equal(r.days.at(-2).leaves, 1); assert.equal(r.total.messages, 6);
    assert.equal(r.heat[1][12], 5, '화요일 12시'); assert.equal(r.heat[1][0], 1); assert.equal(r.peakHour, 12);
    assert.deepEqual(r.channels[0], { id: 'c1', count: 4 });
    S.setStatsEnabled('st', false); S.countChat('st', 'c1', 'u1', now);
    assert.equal(S.statsReport('st', 7, now).total.messages, 6);
    S.flushStats(); assert.doesNotMatch(fs.readFileSync(process.env.SERVER_STATS_FILE, 'utf8'), /나쁜 말/);
});

test('관리자 메모: 쓴 사람이나 어드민만 지워요', () => {
    const { guild } = fakeGuild('nt'), a = guild.addMember('mod1'), b = guild.addMember('mod2');
    assert.throws(() => N.addNote('nt', 'u', 'mod1', '  '), /1~500/);
    const n = N.addNote('nt', 'u', 'mod1', '구두 주의', 'watch');
    N.addNote('nt', 'u', 'mod1', '도움 많이 줌', 'good');
    assert.throws(() => N.removeNote('nt', 'u', n.id, { id: 'mod2', member: b }));
    assert.equal(N.notedMembers('nt')[0].count, 2); assert.ok(N.notedMembers('nt')[0].watch);
    N.removeNote('nt', 'u', n.id, { id: 'mod1', member: a });
    assert.equal(N.memberHistory(guild, 'u').length, 1);
});

test('자동 역할: 위험한 역할을 막고, 조건을 채운 사람에게 한 번만 줘요', async () => {
    const { guild } = fakeGuild('ar');
    const old = guild.addMember('old', { days: 40 }), fresh = guild.addMember('new', { days: 1 }); guild.addMember('b', { days: 99, bot: true });
    assert.throws(() => A.addRule(guild, { roleId: 'mod', minDays: 1 }, admin), /멤버 차단/);
    assert.throws(() => A.addRule(guild, { roleId: 'top', minDays: 1 }, admin), /더 위로/);
    assert.throws(() => A.addRule(guild, { roleId: 'vip' }, admin), /조건을 하나/);
    const rule = { roleId: 'vip', minDays: 30, keepDays: 7 };
    assert.deepEqual((await A.previewRule(guild, rule, admin)).names, ['old']);
    A.addRule(guild, rule, admin);
    assert.equal((await A.runRules(guild)).given, 1);
    assert.ok(old.roles.cache.has('vip')); assert.ok(!fresh.roles.cache.has('vip'));
    assert.equal(A.tempRoles('ar').length, 1, '유지 기간이 있으면 만료도 예약해요');
    assert.equal(await A.expireTempRoles(guild, Date.now() + 8 * DAY), 1);
    assert.ok(!old.roles.cache.has('vip'));
    assert.equal((await A.runRules(guild)).given, 0, '거둔 역할을 다시 주지 않아요');
});

test('기간제 역할: 실패하면 이유를 남기고 나중에 다시 해요', async () => {
    const { guild } = fakeGuild('tr'); const m = guild.addMember('u'); const now = Date.now();
    await assert.rejects(A.giveTempRole(guild, 'u', 'vip', 1000, admin), /1분~1년/);
    await assert.rejects(A.giveTempRole(guild, 'gone', 'vip', DAY, admin), /없는 멤버/);
    await A.giveTempRole(guild, 'u', 'vip', DAY, admin, now);
    const r = await A.giveTempRole(guild, 'u', 'vip', 2 * DAY, admin, now);
    assert.equal(r.had, true); assert.equal(A.tempRoles('tr').length, 1, '다시 주면 시각만 바뀌어요');
    assert.equal(await A.expireTempRoles(guild, now + DAY), 0);
    const remove = m.roles.remove; m.roles.remove = async () => { throw new Error('no'); };
    assert.equal(await A.expireTempRoles(guild, now + 2 * DAY), 0); assert.match(A.tempRoles('tr')[0].error, /거두지 못했/);
    m.roles.remove = remove;
    assert.equal(await A.expireTempRoles(guild, now + 2 * DAY + 60000), 0, '1시간은 기다려요');
    assert.equal(await A.expireTempRoles(guild, now + 2 * DAY + 3600000), 1); assert.ok(!m.roles.cache.has('vip'));
    // 역할을 못 주면 만료 기록도 남기지 않아요
    guild.addMember('x', { failRole: true }); await assert.rejects(A.giveTempRole(guild, 'x', 'vip', DAY, admin), /주지 못했/); assert.equal(A.tempRoles('tr').length, 0);
});

test('지원서: 만들고, 한 번만 내고, 합격하면 역할을 주고, 정원이 차면 닫혀요', async () => {
    const { guild, sent } = fakeGuild('fm'); const u = guild.addMember('u'); guild.addMember('v');
    const base = { title: '관리자 모집', questions: [{ label: '이유', long: true }, { label: '나이', required: false }], reviewChannelId: 'staff', roleId: 'vip', maxAccept: 1 };
    await assert.rejects(F.saveForm(guild, { ...base, questions: [] }, admin), /1~5개/);
    await assert.rejects(F.saveForm(guild, { ...base, questions: [{ label: '가'.repeat(46) }] }, admin), /45자/);
    const { form } = await F.saveForm(guild, base, admin);
    await F.postForm(guild, form.id, 'staff'); assert.equal(sent.length, 1);
    const s = F.submitForm('fm', form.id, 'u', ['돕고 싶어요', '']);
    assert.throws(() => F.submitForm('fm', form.id, 'u', ['또']), /이미 신청/);
    const v = F.submitForm('fm', form.id, 'v', ['저도요']);
    assert.match(await F.decideSub(guild, s.id, true, admin, '환영해요'), /모집 인원이 차서/);
    assert.ok(u.roles.cache.has('vip')); assert.match(u.dms[0], /합격/); assert.match(u.dms[0], /환영해요/);
    assert.equal(F.formOf('fm', form.id).open, false);
    await assert.rejects(F.decideSub(guild, s.id, false, admin), /이미 처리/);
    assert.throws(() => F.submitForm('fm', form.id, 'w', ['x']), /받지 않아요/);
    await F.decideSub(guild, v.id, false, admin); await F.setFormOpen(guild, form.id, true);
    assert.throws(() => F.submitForm('fm', form.id, 'v', ['x']), /한 번만/);
    await F.removeForm(guild, form.id); assert.equal(F.listSubs('fm').length, 0);
});

test('명령어·우클릭 메뉴·웹 화면·점검 모드가 모두 연결돼 있어요', () => {
    const { COMMAND_BOT, actionBot } = load('bots'), M = load('services/maintenance'), { CHANGELOG } = load('services/changelog');
    const cmds = load('commands/index'), { contextCommands } = load('commands/context');
    const list = Object.values(cmds.commands ?? cmds.default ?? cmds);
    const html = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8'), api = fs.readFileSync(path.join(root, 'src/web/apiOpsPlus.ts'), 'utf8');
    for (const name of ['신고함', '레이드방어', '서버통계', '메모', '자동역할', '지원서']) {
        const c = list.find(x => x.data.name === name); assert.ok(c, name);
        assert.ok(JSON.stringify(c.data.toJSON()).length < 8000, name + ' 크기');
        assert.equal(COMMAND_BOT[name], 'manager'); assert.ok(M.featureForCommand(name), name + ' 점검');
    }
    assert.deepEqual([...contextCommands].map(c => (c.data ?? c).name).sort(), ['메시지 신고', '멤버 신고', '관리자 메모'].sort());
    for (const page of ['reports', 'raid', 'serverstats', 'notes', 'autoroles', 'forms']) {
        assert.ok(html.includes(`['${page}',`), page); assert.ok(html.includes(`VIEWS.${page}=`), page + ' 화면'); assert.ok(CHANGELOG.some(e => e.page === page && e.bot === 'manager'), page + ' 새 소식');
    }
    // 화면에서 부르는 작업은 모두 서버에 있고 만준봇이 맡아요
    const block = html.slice(html.indexOf('// ── 만준봇 운영 기능 6종'), html.indexOf('// ── UI 요소 10종 ──'));
    const used = new Set([...block.matchAll(/act\('([a-z.]+)'/g)].map(x => x[1])); assert.ok(used.size >= 20);
    for (const a of used) { assert.ok(api.includes(`'${a}'`), a); assert.equal(actionBot(a), 'manager', a); }
});
