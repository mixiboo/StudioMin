const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

// 데이터 파일은 임시 폴더에 둬요.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'perm-'));
Object.assign(process.env, { DISCORD_TOKEN: 'test', DISCORD_CLIENT_ID: '900001', DASHBOARD_ACCESS_FILE: path.join(tmp, 'access.json'), JOIN_ROLES_FILE: path.join(tmp, 'join.json'), VERIFY_FILE: path.join(tmp, 'verify.json'), DASHBOARD_ADMIN_IDS: '', PUBLIC_DASHBOARD_URL: 'https://dash.example.com' });
process.chdir(tmp);
const root = path.join(__dirname, '..'), load = p => require(path.join(root, 'dist', p));
const { Client, ClientUser, PermissionFlagsBits: P, PermissionsBitField } = require(path.join(root, 'node_modules/discord.js'));
const A = load('services/dashboardAccess'), admin = load('services/permAdmin'), C = load('services/permCategories'), guard = load('services/permRoleGuard');
const { applyCommandPerms, applyButtonPerms } = load('services/permInteraction');
const { commandCatalog } = load('services/commandCatalog');
const { actions, actionLevel, developerActions, stateFor } = load('web/api');
const { actionBlocker } = load('webPanel');
const { openedCommands, commandBody, shownToAll } = load('deploy-commands');
const { setBots } = load('bots');
const permission = load('commands/permission');

const G = '700001', BOT = '900001', [OWNER, MANAGER, HELPER, PLAIN] = ['100001', '100002', '100003', '100004'];
const [R_BOT, R_MANAGER, R_HELPER, R_FAN, R_MOD, R_TOP] = ['500001', '500002', '500003', '500004', '500005', '500006'];
const bits = (...p) => String(p.reduce((a, b) => a | b, 0n));
const role = (id, name, position, permissions = '0') => ({ id, name, position, permissions, color: 0, colors: { primary_color: 0, secondary_color: null, tertiary_color: null }, hoist: false, managed: false, mentionable: false, flags: 0 });
const c = new Client({ intents: [] });
c.user = new ClientUser(c, { id: BOT, username: 'minjunbot', discriminator: '0', bot: true });
c.isReady = () => true;
const guild = c.guilds._add({
    id: G, name: '스튜디오 민', icon: null, owner_id: OWNER, member_count: 5, verification_level: 1, explicit_content_filter: 0, default_message_notifications: 0, premium_tier: 0, features: [], emojis: [], stickers: [], voice_states: [], presences: [], threads: [], stage_instances: [], guild_scheduled_events: [],
    roles: [role(G, '@everyone', 0, bits(P.ViewChannel, P.SendMessages)), role(R_BOT, '봇', 9, bits(P.Administrator)), role(R_TOP, '높은 역할', 8), role(R_MANAGER, '매니저', 7, bits(P.ManageGuild)), role(R_MOD, '제재 권한', 3, bits(P.BanMembers)), role(R_HELPER, '도우미', 5), role(R_FAN, '단골', 1)],
    channels: [{ id: '800001', name: '일반', type: 0, position: 0, guild_id: G, topic: null, nsfw: false, rate_limit_per_user: 0, parent_id: null, permission_overwrites: [] }],
    members: [[BOT, [R_BOT], true], [OWNER, []], [MANAGER, [R_MANAGER]], [HELPER, [R_HELPER]], [PLAIN, [R_FAN]]].map(([id, roles, bot]) => ({ user: { id, username: 'u' + id, discriminator: '0', bot: !!bot }, roles, joined_at: '2026-01-01T00:00:00Z', flags: 0 })),
});
guild.members.fetch = async q => { if (typeof q === 'string') { const m = guild.members.cache.get(q); if (!m) throw new Error('Unknown Member'); return m; } return q === undefined ? guild.members.cache : new Map(); };
setBots(c, null);
const who = id => guild.members.cache.get(id);
const set = (patch, by = OWNER) => admin.changeAccess(guild, patch, by, 'web');
const clear = () => A.saveAccess(G, { managerRoleIds: [], commands: {}, categories: {}, commandRoles: {}, showOpened: true });
/** 명령어나 버튼을 쓴 것처럼 만들어요. */
const press = (id, extra = {}) => { const m = who(id); return { inCachedGuild: () => true, guild, guildId: G, member: m, user: m.user, memberPermissions: new PermissionsBitField(m.permissions.bitfield).freeze(), isChatInputCommand: () => true, options: { data: [] }, ...extra }; };
const permOf = n => commandCatalog().find(x => x.name === n).defaultPerm;

test('아무것도 정하지 않으면 예전과 똑같아요', () => {
    clear();
    assert.deepEqual([OWNER, MANAGER, HELPER].map(id => A.memberLevel(who(id))), ['admin', 'manager', 'user']);
    assert.equal(A.canManage(who(MANAGER), 'tickets'), true); assert.equal(A.canManage(who(HELPER), 'tickets'), false);
    assert.equal(A.canManage(who(MANAGER), 'backup'), false); // 서버 백업은 원래 어드민만
    for (const x of commandCatalog()) assert.equal(A.commandDecision(who(MANAGER), x.name).allow, null, x.name);
    assert.equal(openedCommands([guild]).size, 0);
});

test('역할에 맡기면 그 기능의 명령어·버튼·웹 작업만 함께 열려요', () => {
    clear(); set(admin.rolePatch(guild, R_HELPER, ['tickets', 'members']));
    const m = who(HELPER);
    assert.equal(A.memberLevel(m), 'user'); assert.equal(A.hasAnyGrant(m), true); assert.equal(A.hasAnyGrant(who(PLAIN)), false);
    const i = press(HELPER);
    assert.equal(applyCommandPerms(i, '경고', permOf('경고')), null);
    assert.ok(i.memberPermissions.has(BigInt(permOf('경고')))); assert.equal(m.permissions.has(P.ManageGuild), false); // 디스코드의 실제 권한은 그대로
    assert.match(applyCommandPerms(press(HELPER), '밴', permOf('밴')), /추방·차단/);
    assert.match(applyCommandPerms(press(PLAIN), '경고', permOf('경고')), /권한이 없어요/);
    const b = press(HELPER); applyButtonPerms(b, 'close-ticket-button'); assert.ok(b.memberPermissions.has(P.ManageGuild));
    const o = press(PLAIN); applyButtonPerms(o, 'close-ticket-button'); assert.equal(o.memberPermissions.has(P.ManageGuild), false);
    assert.equal(actionBlocker('warn.add', 'user', G, m), null);
    for (const a of ['member.ban', 'levels.set', 'logs.channel', 'backup.create']) assert.match(actionBlocker(a, 'user', G, m), /맡은 사람/, a);
});

test('/권한과 권한 저장, 고민함 글쓴이 확인은 맡겨도 할 수 없어요', () => {
    clear(); set(admin.rolePatch(guild, R_HELPER, C.PERM_CATEGORIES.map(x => x.id), true));
    const m = who(HELPER); assert.equal(A.memberLevel(m), 'manager');
    for (const a of ['access.save', 'access.undo', 'access.check.info', 'access.roles', 'access.command', 'access.join.save', 'access.join.perms', 'access.join.create', 'confess.author']) assert.ok(actions[a], a), assert.match(actionBlocker(a, 'manager', G, m), /어드민/, a);
    assert.match(applyCommandPerms(press(HELPER), '권한', permOf('권한')), /쓸 권한이 없어요/);
    assert.throws(() => set({ commands: { 권한: { roles: [R_HELPER] } } }), /늘 어드민만/);
});

test('어드민만으로 바꾸면 매니저도 막히고, 맡은 역할만 쓸 수 있어요', async () => {
    clear(); set({ categories: { logs: { min: 'admin', roles: [R_HELPER] } } });
    assert.equal(A.canManage(who(MANAGER), 'logs'), false); assert.equal(A.canManage(who(HELPER), 'logs'), true); assert.equal(A.canManage(who(OWNER), 'logs'), true);
    assert.match(applyCommandPerms(press(MANAGER), '로그-설정', permOf('로그-설정')), /어드민이나/);
    assert.match(actionBlocker('logs.channel', 'manager', G, who(MANAGER)), /어드민이나 맡은 사람/);
    const s = await stateFor(guild, MANAGER, 'manager', who(MANAGER));
    assert.equal(s.logs, undefined); assert.equal(s.liveSync, undefined); assert.ok(s.welcome); assert.equal(s.access, undefined);
    set({ categories: { backup: { min: 'manager' } } });
    assert.equal(A.canManage(who(MANAGER), 'backup'), true); assert.equal(applyCommandPerms(press(MANAGER), '서버백업', permOf('서버백업')), null);
});

test('명령어 하나만 따로 정하면 그 명령어에만 적용돼요', () => {
    clear(); set({ commands: { 경고: { roles: [R_HELPER] }, 투표: { roles: [R_FAN] }, 추첨: { tier: 'manager' }, 킥: { tier: 'admin' } } });
    assert.equal(A.commandDecision(who(HELPER), '경고').granted, true); assert.equal(A.commandDecision(who(HELPER), '타임아웃').allow, null);
    // 누구나 쓰는 명령어에 역할을 정하면 그 역할과 매니저만 써요. 안쪽 관리 기능까지 열지는 않아요.
    assert.deepEqual([PLAIN, HELPER, MANAGER].map(id => A.commandDecision(who(id), '투표').allow), [true, false, true]); assert.equal(A.commandDecision(who(PLAIN), '투표').granted, false);
    assert.deepEqual([HELPER, MANAGER, OWNER].map(id => A.commandAllowed(who(id), '추첨')), [false, true, true]);
    assert.deepEqual([MANAGER, OWNER].map(id => A.commandAllowed(who(id), '킥')), [false, true]);
});

test('맡은 사람은 관리 권한이 있거나 내 역할보다 높은 역할을 남에게 줄 수 없어요', () => {
    const m = who(HELPER), pick = id => guard.webRoleBlocker(guild, 'welcome.set', { autoRoleId: id }, m);
    assert.match(pick(R_MOD), /멤버 차단/); assert.match(pick(R_TOP), /높거나 같아서/); assert.match(pick(R_HELPER), /높거나 같아서/); assert.equal(pick(R_FAN), null);
    assert.equal(guard.webRoleBlocker(guild, 'logs.exempt', { roleIds: [R_MOD] }, m), null); // 제외할 역할을 고르는 건 괜찮아요
});

test('멤버에게 직접 맡기면 맡은 기능의 설정만 화면에 내려가요', async () => {
    clear(); set({ categories: { tickets: { users: [PLAIN] } } });
    const s = await stateFor(guild, PLAIN, 'user', who(PLAIN));
    assert.equal(s.level, 'user'); assert.equal(s.perm.partial, true); assert.deepEqual(Object.entries(s.perm.can).filter(x => x[1]).map(x => x[0]), ['tickets']);
    assert.ok(s.tickets); for (const k of ['welcome', 'logs', 'automod', 'warnings', 'decor', 'liveSync', 'access', 'managerOverview']) assert.equal(s[k], undefined, k);
    assert.deepEqual(Object.keys(s.opsPlus).filter(k => k !== 'botPerms'), []);
    const view = await stateFor(guild, PLAIN, 'user', who(PLAIN), false); assert.equal(view.perm.partial, false); assert.equal(view.tickets, undefined); // 유저 시점으로 보기
    const e = admin.explainMember(who(PLAIN)), t = e.cats.find(x => x.id === 'tickets');
    assert.deepEqual([e.level, t.can, t.why, t.direct], ['user', true, '직접 맡음', true]); assert.equal(e.cats.find(x => x.id === 'logs').can, false);
});

test('바꾼 기록이 남고 최근 것부터 되돌려요', async () => {
    clear(); const before = A.accessHistory(G).length;
    assert.deepEqual(set({ managerRoleIds: [R_FAN] }), ['@단골: 매니저로 지정']);
    assert.deepEqual(set({ categories: { events: { roles: [R_HELPER] } } }, MANAGER), ['@도우미: 투표·추첨 맡김']);
    assert.deepEqual(set({ categories: { events: { roles: [R_HELPER] } } }), []); // 바뀐 게 없으면 남기지 않아요
    assert.equal(A.accessHistory(G).length, before + 2);
    const run = (name, b = {}) => actions[name]({ client: c, guild, member: who(OWNER), userId: OWNER, b });
    assert.deepEqual((await run('access.undo')).lines, ['@도우미: 투표·추첨 맡김']); assert.deepEqual(A.guildAccess(G).categories, {}); assert.deepEqual(A.guildAccess(G).managerRoleIds, [R_FAN]);
    await run('access.undo'); assert.deepEqual(A.guildAccess(G).managerRoleIds, []);
    await assert.rejects(async () => run('access.save', { patch: { categories: { 없는기능: { roles: [] } } } })); await assert.rejects(async () => run('access.save', { patch: { categories: { logs: { roles: ['123456'] } } } }));
    const st = admin.accessState(guild); assert.ok(st.history.every(h => !('before' in h))); assert.equal(st.roleInfo[R_MANAGER].level, 'manager');
});

test('맡긴 명령어만 디스코드 목록에 보이게 등록하고, 등록 전에는 늘 권한을 확인해요', () => {
    clear(); set(admin.rolePatch(guild, R_HELPER, ['tickets']));
    const opened = openedCommands([guild]), mine = commandCatalog().filter(x => x.category === 'tickets' && x.defaultPerm).map(x => x.name);
    assert.deepEqual([...opened].sort(), mine.sort());
    const list = Object.values(load('commands').commands), body = commandBody(list, opened);
    for (const j of body) { const base = list.find(x => x.data.name === j.name).data.toJSON(); assert.equal(j.default_member_permissions ?? null, opened.has(j.name) ? null : base.default_member_permissions ?? null, j.name); }
    set({ showOpened: false }); assert.equal(openedCommands([guild]).size, 0);
    assert.equal(shownToAll('member', '밴'), true); // 아직 등록 전이라 봇이 확인해요
    // 디스코드가 이미 걸러 준 명령어는 '연동'에서 허용한 역할도 그대로 써요
    assert.equal(applyCommandPerms(press(PLAIN), '밴', permOf('밴'), false), null); assert.ok(applyCommandPerms(press(PLAIN), '밴', permOf('밴'), true));
});

test('/권한 버튼은 어드민만 누를 수 있고, 대시보드와 같은 설정을 바꿔요', async () => {
    clear(); const seen = [];
    const click = (id, customId, values) => ({ ...press(id), customId, values, isAutocomplete: () => false, isButton: () => !values, isAnySelectMenu: () => !!values, reply: async m => { seen.push(m.content); }, deferUpdate: async () => {}, editReply: async m => { seen.push(m.embeds[0].toJSON().title); }, followUp: async m => { seen.push(m.content); } });
    assert.equal(await permission.handlePermissionInteraction(click(MANAGER, `perm:role:${R_HELPER}`, ['logs'])), true);
    assert.match(seen.pop(), /어드민/); assert.deepEqual(A.guildAccess(G).categories, {});
    await permission.handlePermissionInteraction(click(OWNER, `perm:role:${R_HELPER}`, ['logs', 'tts'])); assert.deepEqual(admin.roleCategories(G, R_HELPER), ['logs', 'tts']);
    await permission.handlePermissionInteraction(click(OWNER, 'perm:undo')); assert.deepEqual(admin.roleCategories(G, R_HELPER), []);
    assert.ok(JSON.stringify(permission.data.toJSON()).length < 8000);
    assert.equal(await permission.handlePermissionInteraction(click(OWNER, 'poll:vote:1')), false);
});

test('모든 명령어·웹 작업·관리 화면이 기능 묶음에 들어 있어요', () => {
    const ids = new Set(C.PERM_CATEGORIES.map(x => x.id)); assert.ok(ids.size <= 25);
    for (const p of C.PERM_PRESETS) for (const x of p.cats) assert.ok(ids.has(x), p.id + ' ' + x);
    for (const x of commandCatalog()) if (x.defaultPerm && x.name !== '권한') assert.ok(ids.has(x.category), '/' + x.name + ' 명령어의 묶음을 정해 주세요');
    for (const a of Object.keys(actions)) if (actionLevel[a] !== 'user' && !developerActions.has(a) && !a.startsWith('access.')) assert.ok(C.categoriesForAction(a)?.every(x => ids.has(x)), a + ' 작업의 묶음을 정해 주세요');
    const html = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8'), pages = C.pageCategories();
    const menu = [...html.matchAll(/\['([a-z]+)','[^']+','(manager)'\]/g)].map(x => x[1]); assert.ok(menu.length >= 20);
    const free = ['home']; // 설정이 아니라 현황만 모아 보는 화면
    for (const p of menu) if (!free.includes(p)) assert.ok(pages[p]?.every(x => ids.has(x)), p + ' 화면의 묶음을 정해 주세요');
    const used = new Set([...html.matchAll(/act\('(access\.[a-z.]+)'/g)].map(x => x[1])); for (const a of used) assert.ok(actions[a], a);
    for (const k of ids) assert.ok(new RegExp(`PM_ICON=\\{[^}]*\\b${k}:`).test(html), k + ' 아이콘');
    for (const x of html.matchAll(/[^\w.]can\('([a-z]+)'\)/g)) assert.ok(ids.has(x[1]), x[1]);
});

// ── 들어올 때 줄 권한 ──
const J = load('services/joinRoles'), { db } = load('services/database'), verification = load('services/verification');
/** 방금 들어온 멤버. 역할을 주면 roles.cache에 바로 담겨요. */
const joiner = (id, extra = {}) => {
    const cache = new Map(), given = [];
    return { id, guild, pending: false, user: { id, bot: false }, given, roles: { cache, add: async x => { const r = x.id ?? x; given.push(r); cache.set(r, guild.roles.cache.get(r)); }, remove: async r => { cache.delete(r); } }, ...extra };
};
const boss = { id: OWNER, member: who(OWNER) };
const resetJoin = async () => { clear(); await db.guild.upsert({ where: { id: G }, update: { autoRoleId: undefined }, create: { id: G } }); verification.setVerify(G, { enabled: false }); await J.saveJoin(guild, { roles: [], botRoles: [], when: 'now', delayMinutes: 10 }, boss); };

test('예전에 환영 설정에서 정한 역할은 그대로 사람과 봇에게 줘요', async () => {
    clear(); await db.guild.upsert({ where: { id: G }, update: { autoRoleId: R_FAN }, create: { id: G, autoRoleId: R_FAN } });
    assert.deepEqual((await J.joinSettings(G)).roles, [R_FAN]);
    const m = joiner('200001'), bot = joiner('200002', { user: { id: '200002', bot: true } });
    await J.handleJoinRoles(m); await J.handleJoinRoles(bot);
    assert.deepEqual([m.given, bot.given], [[R_FAN], [R_FAN]]);
    await J.saveJoin(guild, { roles: [R_HELPER, R_FAN] }, boss); assert.deepEqual((await J.joinSettings(G)).botRoles, [R_FAN]); // 멤버 역할만 바꾸면 봇 쪽은 그대로
});

test('역할을 여러 개 주고, 첫 번째는 환영 설정과 같은 값이에요', async () => {
    await resetJoin(); await J.saveJoin(guild, { roles: [R_FAN, R_HELPER] }, boss);
    assert.equal((await db.guild.findUnique({ where: { id: G } })).autoRoleId, R_FAN);
    const m = joiner('200001'), bot = joiner('200002', { user: { id: '200002', bot: true } });
    await J.handleJoinRoles(m); await J.handleJoinRoles(bot);
    assert.deepEqual([m.given, bot.given], [[R_FAN, R_HELPER], []]);
});

test('관리 권한이나 운영 기능이 있는 역할은 고를 수 없고, 나중에 그렇게 돼도 주지 않아요', async () => {
    await resetJoin();
    for (const r of [R_MOD, R_MANAGER, R_BOT, G]) await assert.rejects(J.saveJoin(guild, { roles: [r] }, boss), r);
    await J.saveJoin(guild, { roles: [R_FAN, R_HELPER] }, boss);
    set(admin.rolePatch(guild, R_HELPER, ['kickban'])); assert.match(J.joinRoleBlocker(guild, R_HELPER), /추방·차단/);
    const m = joiner('200001'); await J.handleJoinRoles(m); assert.deepEqual(m.given, [R_FAN]);
    clear(); set({ managerRoleIds: [R_HELPER] }); assert.match(J.joinRoleBlocker(guild, R_HELPER), /매니저/);
    clear(); set({ commands: { '밴': { roles: [R_HELPER] } } }); assert.match(J.joinRoleBlocker(guild, R_HELPER), /\/밴/);
    clear(); set(admin.rolePatch(guild, R_HELPER, ['pet'])); assert.equal(J.joinRoleBlocker(guild, R_HELPER), null);
});

test('규칙 동의, 입장 인증, 시간이 지난 뒤에 줘요', async () => {
    await resetJoin(); await J.saveJoin(guild, { roles: [R_FAN], when: 'rules' }, boss);
    const m = joiner('200001', { pending: true });
    await J.handleJoinRoles(m); await J.handleJoinRules(m); assert.deepEqual(m.given, []);
    m.pending = false; await J.handleJoinRules(m); await J.handleJoinRules(m); assert.deepEqual(m.given, [R_FAN]);

    verification.setVerify(G, { enabled: true, channelId: '800001', roleId: R_HELPER }); await J.saveJoin(guild, { when: 'verify' }, boss);
    const v = joiner('200003'); await J.handleJoinRoles(v); assert.deepEqual(v.given, []);
    assert.equal(await verification.grantVerified(v), undefined); assert.deepEqual(v.given, [R_HELPER, R_FAN]);

    await J.saveJoin(guild, { when: 'delay', delayMinutes: 5 }, boss);
    const d = joiner('200004'), gone = joiner('200005'), t = 1_000_000; await J.handleJoinRoles(d, t); await J.handleJoinRoles(gone, t);
    const old = guild.members.fetch; guild.members.fetch = async id => { if (id === d.id) return d; throw Object.assign(new Error('x'), { code: 10007 }); };
    try {
        assert.equal(await J.sweepJoinRoles(guild, t + 4 * 60_000), 0); assert.deepEqual(d.given, []);
        assert.equal(await J.sweepJoinRoles(guild, t + 5 * 60_000), 1); assert.deepEqual(d.given, [R_FAN]);
    } finally { guild.members.fetch = old; }
    assert.equal((await J.joinState(guild)).waiting, 0); // 나간 사람도 정리해요
    await assert.rejects(J.saveJoin(guild, { delayMinutes: 0 }, boss)); await assert.rejects(J.saveJoin(guild, { when: 'constructor' }, boss));
});

test('역할의 디스코드 권한은 정한 것만 바꾸고 나머지는 그대로 둬요', async () => {
    await resetJoin(); const fan = guild.roles.cache.get(R_FAN), before = fan.permissions, calls = [];
    fan.permissions = new PermissionsBitField(P.PrioritySpeaker | P.AttachFiles); fan.setPermissions = async b => { calls.push(b); };
    try {
        await assert.rejects(J.setJoinPerms(guild, R_FAN, ['send'], boss), /먼저 넣어/);
        await J.saveJoin(guild, { roles: [R_FAN] }, boss); await J.setJoinPerms(guild, R_FAN, ['send'], boss);
        assert.deepEqual(calls, [P.PrioritySpeaker | P.SendMessages]);
        await assert.rejects(J.setJoinPerms(guild, R_FAN, ['admin'], boss), /다시 골라/);
        for (const p of J.JOIN_PERMS) assert.ok(!guard.DANGEROUS.some(([d]) => d === p.bit), p.id);
    } finally { fan.permissions = before; delete fan.setPermissions; await resetJoin(); }
});
