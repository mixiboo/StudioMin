const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

// 데이터 파일은 임시 폴더에 둡니다.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mtpl-'));
process.env.MTPL_FILE = path.join(tmp, 'manage-templates.json');
const cwd = process.cwd();
process.chdir(tmp);
const root = path.join(__dirname, '..');
const { Collection } = require(path.join(root, 'node_modules/discord.js'));
const T = require(path.join(root, 'dist/services/manageTemplates'));
const { db } = require(path.join(root, 'dist/services/database'));
const { actions } = require(path.join(root, 'dist/web/api'));
const { CHANGELOG } = require(path.join(root, 'dist/services/changelog'));
const cmd = require(path.join(root, 'dist/commands/manage-template'));
process.chdir(cwd);

let gid = 1;
function fakeGuild() {
    let next = 900;
    const sent = [], deleted = [];
    const channels = new Collection(), roles = new Collection();
    const addCh = (id, name) => {
        const msgs = new Map();
        const c = { id, name, type: 0, permissionsFor: () => ({ has: () => true }),
            send: async m => { const msg = { id: String(500000 + sent.length), channelId: id, ...m, reactions: [], react: async e => { msg.reactions.push(e); } }; sent.push(msg); msgs.set(msg.id, msg); return msg; },
            messages: { delete: async mid => { deleted.push(mid); msgs.delete(mid); } } };
        channels.set(id, c); return c;
    };
    const addRole = (id, name, position, managed = false) => { const r = { id, name, position, managed, delete: async () => { roles.delete(id); } }; roles.set(id, r); return r; };
    addCh('10011', '환영'); addCh('10012', '작별'); addCh('10013', '규칙'); addCh('10014', '역할');
    const id = String(gid++);
    addRole(id, '@everyone', 0); addRole('10031', '✧ 공지 알림', 2); addRole('10032', '이벤트 알림', 20); addRole('10033', '민쭌봇', 10, true);
    const me = { permissions: { has: () => true }, roles: { highest: { position: 10 } } };
    return { id, name: '테스트 서버', memberCount: 42, sent, deleted,
        channels: { cache: channels }, members: { me, fetchMe: async () => me },
        roles: { cache: roles, create: async o => addRole(String(next++), o.name, 1) } };
}
const sample = { mention: '@민준', username: 'minjun', avatar: null };

test('테마마다 네 가지 항목과 반응 역할 세트가 있어요', () => {
    assert.ok(T.THEMES.length >= 6);
    for (const t of T.THEMES) for (const k of ['welcome', 'leave']) assert.ok(t[k].title && t[k].message && /^#[0-9A-F]{6}$/i.test(t[k].color), `${t.id} ${k}`);
    for (const s of T.ROLE_SETS) for (const r of s.roles) assert.ok(!r.emoji.includes('️'), `${r.emoji}에 변형 문자가 없어야 해요`);
    const c = T.catalog();
    assert.deepEqual(c.items.map(i => i.id), ['welcome', 'leave', 'rules', 'roles']);
});

test('입장·퇴장 임베드: 예전 설정은 그대로, 템플릿 설정은 제목·색·꼬리말까지', () => {
    const v = { mention: '<@1>', username: 'kim', avatar: 'https://x/a.png', server: '민쭌봇네', memberCount: 7 };
    const old = T.memberEmbed('welcome', { welcomeMessage: '{user} 어서와 {memberCount}' }, v).toJSON();
    assert.equal(old.title, 'Welcome! 🎉'); assert.equal(old.color, 0x57F287); assert.equal(old.description, '<@1> 어서와 7');
    const eng = T.memberEmbed('leave', { leaveMessage: '{user} has left the server.' }, v).toJSON();
    assert.equal(eng.description, 'kim님이 서버를 떠났어요.');
    const t = T.THEMES[0];
    const nw = T.memberEmbed('welcome', { welcomeMessage: t.welcome.message, welcomeTitle: t.welcome.title, welcomeColor: 0xB9A3E3, welcomeFooter: t.welcome.footer }, v).toJSON();
    assert.equal(nw.title, t.welcome.title); assert.equal(nw.color, 0xB9A3E3); assert.equal(nw.footer.text, t.welcome.footer);
    assert.match(nw.description, /\*\*민쭌봇네\*\*/); assert.equal(nw.thumbnail.url, 'https://x/a.png');
});

test('미리보기: 고른 항목만, 있는 역할은 꾸밈 글자를 무시하고 찾아요', async () => {
    const g = fakeGuild();
    await assert.rejects(() => T.preview(g, { theme: 'nope' }, sample), /테마/);
    await assert.rejects(() => T.preview(g, { theme: 'lavender', items: [] }, sample), /하나 이상/);
    const p = await T.preview(g, { theme: 'sakura', items: ['roles'], roleSet: 'notify' }, sample);
    assert.equal(p.items.length, 1);
    const r = p.items[0].roles;
    assert.equal(r.find(x => x.emoji === '📢').existingId, '10031');
    assert.match(r.find(x => x.emoji === '🎉').problem, /봇 역할보다/);
    assert.equal(r.find(x => x.emoji === '🎮').existingId, null);
    const all = await T.preview(g, { theme: 'game' }, sample);
    assert.equal(all.items.length, 4);
});

test('한 번에 적용 → 되돌리기', async () => {
    const g = fakeGuild();
    await db.guild.upsert({ where: { id: g.id }, update: {}, create: { welcomeChannelId: '10011', welcomeMessage: '예전 환영' } });
    const r = await T.applyTemplate(g, { theme: 'lavender', channels: { leave: '10012', rules: '10013', roles: '10014' }, roleSet: 'notify' }, 'u1');
    assert.equal(r.done.length, 4);
    assert.ok(r.warnings.some(w => w.includes('이벤트 알림')));
    const cfg = await db.guild.findUnique({ where: { id: g.id } });
    assert.equal(cfg.welcomeChannelId, '10011'); assert.equal(cfg.leaveChannelId, '10012');
    assert.equal(cfg.welcomeTitle, T.THEMES[0].welcome.title); assert.equal(cfg.welcomeTheme, 'lavender');
    assert.equal(g.sent.length, 2);
    const panel = g.sent[1];
    assert.deepEqual(panel.reactions, ['📢', '🎮', '📺']);
    assert.match(panel.embeds[0].toJSON().description, /<@&10031>/);
    const rr = await db.reactionRole.findMany({ where: { guildId: g.id } });
    assert.equal(rr.length, 3);
    const created = T.lastApply(g.id).createdRoles;
    assert.equal(created.length, 2);

    const u = await T.undoTemplate(g);
    assert.ok(u.done.length >= 2);
    const back = await db.guild.findUnique({ where: { id: g.id } });
    assert.equal(back.welcomeMessage, '예전 환영'); assert.equal(back.welcomeTitle, undefined); assert.equal(back.leaveChannelId, undefined);
    assert.equal(g.deleted.length, 2);
    assert.equal((await db.reactionRole.findMany({ where: { guildId: g.id } })).length, 0);
    for (const id of created) assert.ok(!g.roles.cache.has(id));
    assert.ok(g.roles.cache.has('10031'), '원래 있던 역할은 지우지 않아요');
    await assert.rejects(() => T.undoTemplate(g), /기록이 없어요/);
});

test('하나만 적용: 퇴장만 바꾸면 환영은 그대로, 채널이 없으면 아무것도 안 바꿔요', async () => {
    const g = fakeGuild();
    await assert.rejects(() => T.applyTemplate(g, { theme: 'night', items: ['rules'] }), /채널을 골라/);
    assert.equal(g.sent.length, 0);
    await T.applyTemplate(g, { theme: 'night', items: ['leave'], channels: { leave: '10012' } });
    const cfg = await db.guild.findUnique({ where: { id: g.id } });
    assert.equal(cfg.leaveTheme, 'night'); assert.equal(cfg.welcomeTheme, undefined); assert.equal(cfg.welcomeChannelId, undefined);
    assert.equal(g.sent.length, 0);
});

test('웹 작업과 명령어, 새 소식', async () => {
    for (const a of ['mtpl.preview', 'mtpl.apply', 'mtpl.undo']) assert.equal(typeof actions[a], 'function', a);
    assert.equal(cmd.data.name, '관리템플릿');
    assert.deepEqual(cmd.data.options.map(o => o.name), ['적용', '목록', '되돌리기']);
    assert.ok(CHANGELOG.some(e => e.page === 'mtemplates'));
    const html = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8');
    assert.match(html, /\['mtemplates','관리 템플릿','manager'\]/);
    assert.match(html, /VIEWS\.mtemplates=/);
    // 웹에서 환영 임베드 모양 저장
    const g = fakeGuild();
    const c = { client: { users: { cache: new Map() } }, guild: g, member: null, userId: 'u', b: { channelId: '10011', message: '안녕 {user}', title: '어서 와요', color: '#FFB7C5', footer: '♡' } };
    g.channels.cache.get('10011').type = 0;
    await actions['welcome.set'](c);
    const cfg = await db.guild.findUnique({ where: { id: g.id } });
    assert.equal(cfg.welcomeTitle, '어서 와요'); assert.equal(cfg.welcomeColor, 0xFFB7C5); assert.equal(cfg.welcomeFooter, '♡');
});
