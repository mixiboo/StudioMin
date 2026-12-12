const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'decor-'));
process.env.DECOR_FILE = path.join(tmp, 'decor.json');
const root = path.join(__dirname, '..');
const { Collection } = require(path.join(root, 'node_modules/discord.js'));
const D = require(path.join(root, 'dist/services/serverDecor'));
const { CHANGELOG } = require(path.join(root, 'dist/services/changelog'));

function fakeGuild() {
    let next = 900;
    const channels = new Collection(), roles = new Collection();
    const addCh = (id, name, type, parentId = null, rawPosition = 0) => {
        const c = { id, name, type, parentId, rawPosition, isThread: () => false, setName: async n => { c.name = n; return c; }, delete: async () => { channels.delete(id); }, send: async () => ({}) };
        channels.set(id, c); return c;
    };
    const addRole = (id, name, position, hexColor = '#000000', managed = false) => {
        const r = { id, name, position, hexColor, managed, edit: async o => { if (o.name) r.name = o.name; if (o.colors) r.hexColor = '#' + o.colors.primaryColor.toString(16).padStart(6, '0').toUpperCase(); return r; }, delete: async () => { roles.delete(id); } };
        roles.set(id, r); return r;
    };
    addCh('10', '안내', 4, null, 0); addCh('11', '공지', 0, '10', 0); addCh('12', '규칙', 0, '10', 1);
    addCh('20', '채팅', 4, null, 1); addCh('21', 'general', 0, '20', 0); addCh('22', '수다방', 2, '20', 1);
    addRole('1', '@everyone', 0); addRole('2', '멤버', 1); addRole('3', '운영진', 2); addRole('4', '모모', 5, '#B9A3E3', true); addRole('5', '주인', 9);
    const me = { permissions: { has: () => true }, roles: { highest: { position: 5 } } };
    const guild = {
        id: '1', name: '테스트', channels: { cache: channels, create: async o => addCh(String(next++), o.name, o.type, o.parent ?? null, 99) },
        roles: { cache: roles, create: async o => addRole(String(next++), o.name, 1, '#' + o.colors.primaryColor.toString(16).padStart(6, '0').toUpperCase()) },
        members: { me, fetchMe: async () => me },
    };
    return guild;
}
const wait = async g => { for (let i = 0; i < 100 && D.decorJob(g.id)?.running; i++) await new Promise(r => setTimeout(r, 10)); };

test('이름 꾸미기: 이모지 자동 선택, 다시 꾸며도 겹치지 않음, 텍스트 채널은 소문자·하이픈', () => {
    assert.equal(D.decorateName('공지', 'text', 'bar'), '📢︱공지');
    assert.equal(D.decorateName('General Chat', 'text', 'bar'), '💬︱general-chat');
    assert.equal(D.decorateName('📢︱공지', 'text', 'ribbon'), '꒰📢꒱공지');
    assert.equal(D.decorateName('꒰📢꒱공지', 'text', 'plain'), '공지');
    assert.equal(D.decorateName('수다방', 'voice', 'dot'), '🔊・수다방');
    assert.equal(D.decorateName('커뮤니티', 'category', 'line'), '━━ 💜 커뮤니티 ━━');
    assert.equal(D.decorateName('━━ 💜 커뮤니티 ━━', 'category', 'star'), '✦ 💜 커뮤니티 ✦');
    assert.equal(D.decorateName('그대로', 'text', 'keep'), '그대로');
    assert.throws(() => D.decorateName('x', 'text', 'nope'), /스타일/);
});

test('역할 이름·팔레트', () => {
    assert.equal(D.decorateRoleName('✦ 운영진', 'ribbon'), '꒰ 운영진 ꒱');
    assert.equal(D.decorateRoleName('🎮 게이머', 'star'), '✦ 🎮 게이머');
    const c = D.paletteColors('lavender', 3);
    assert.equal(c.length, 3); assert.equal(c[0], '#7E5BC4'); assert.equal(c[2], '#ECE4FD');
    assert.deepEqual(D.paletteColors('keep', 3), []);
});

test('꾸밈 메시지: 기본 문구, 번호, 입력 검사', () => {
    const e = D.decorEmbed({ kind: 'rules' }).toJSON();
    assert.equal(e.title, '📜 서버 규칙'); assert.match(e.description, /`01` 서로 존중/); assert.equal(e.color, D.DECOR_COLOR);
    const n = D.decorEmbed({ kind: 'notice', title: '점검', lines: '오늘 밤\n\n10시', bullet: 'circle', divider: 'none', color: '#ff0000' }).toJSON();
    assert.match(n.description, /① 오늘 밤\n\n② 10시/); assert.equal(n.color, 0xff0000);
    assert.throws(() => D.decorEmbed({ kind: 'rules', image: 'http://x' }), /https/);
    assert.throws(() => D.decorEmbed({ kind: 'rules', title: '' }), /제목/);
});

test('채널 이름 꾸미기: 미리보기 → 적용 → 되돌리기', async () => {
    const g = fakeGuild();
    const rows = D.channelPreview(g, { channelStyle: 'bar', categoryStyle: 'line' });
    assert.deepEqual(rows.map(r => r.after), ['━━ 📌 안내 ━━', '📢︱공지', '📜︱규칙', '━━ 💬 채팅 ━━', '💬︱general', '🔊︱수다방']);
    const only = D.channelPreview(g, { categoryIds: ['20'] });
    assert.equal(only.length, 3);
    const r = await D.applyChannelDecor(g, { channelStyle: 'bar', categoryStyle: 'line' }, 'u');
    assert.equal(r.total, 6); await wait(g);
    assert.equal(g.channels.cache.get('11').name, '📢︱공지');
    assert.equal(D.decorJob(g.id).done, 6);
    assert.equal(D.backups(g.id).channels.count, 6);
    await assert.rejects(D.applyChannelDecor(g, { channelStyle: 'bar', categoryStyle: 'line' }), /바뀌는 이름이 없어요/);
    await D.undoChannelDecor(g); await wait(g);
    assert.equal(g.channels.cache.get('11').name, '공지');
    assert.equal(D.backups(g.id).channels, null);
});

test('역할 정리: 봇보다 높은 역할·연동 역할은 잠금', async () => {
    const g = fakeGuild();
    const rows = D.rolePreview(g, { palette: 'lavender', nameStyle: 'star' });
    assert.deepEqual(rows.map(r => [r.before, r.editable]), [['주인', false], ['모모', false], ['운영진', true], ['멤버', true]]);
    assert.equal(rows[2].after, '✦ 운영진'); assert.equal(rows[2].colorAfter, '#7E5BC4');
    await D.applyRoleDecor(g, { palette: 'lavender', nameStyle: 'star' }); await wait(g);
    assert.equal(g.roles.cache.get('3').name, '✦ 운영진'); assert.equal(g.roles.cache.get('5').name, '주인');
    await D.undoRoleDecor(g); await wait(g);
    assert.equal(g.roles.cache.get('3').name, '운영진'); assert.equal(g.roles.cache.get('3').hexColor, '#000000');
});

test('템플릿: 있는 것은 두고 없는 것만 만들기, 되돌리면 만든 것만 지움', async () => {
    const g = fakeGuild();
    const p = D.templatePlan(g, 'game');
    assert.ok(p.categories[0].existingId === '10', '안내 카테고리는 이미 있음');
    assert.ok(p.categories[0].channels.find(c => c.base === '공지').existingId === '11');
    assert.ok(p.create.channels > 5);
    const before = g.channels.cache.size;
    const r = await D.applyTemplate(g, 'game', {}); await wait(g);
    assert.equal(D.decorJob(g.id).done, r.total);
    assert.equal(g.channels.cache.size, before + p.create.categories + p.create.channels);
    assert.ok([...g.channels.cache.values()].some(c => c.name === '🤝︱게임-모집'));
    assert.equal(D.templatePlan(g, 'game').create.channels, 0);
    await D.undoTemplate(g); await wait(g);
    assert.equal(g.channels.cache.size, before);
    assert.ok(g.roles.cache.has('3'));
});

test('웹 작업과 명령어가 등록되어 있고, 새 소식 메뉴가 화면에 있음', () => {
    const { actions } = require(path.join(root, 'dist/web/api'));
    for (const a of ['decor.channels.preview', 'decor.channels.apply', 'decor.roles.preview', 'decor.roles.apply', 'decor.embed.preview', 'decor.embed.send', 'decor.template.preview', 'decor.template.apply', 'decor.undo', 'decor.status']) assert.equal(typeof actions[a], 'function', a);
    const { commands } = require(path.join(root, 'dist/commands'));
    const decor = Object.values(commands).find(c => c.data.name === '꾸미기');
    assert.deepEqual(decor.data.toJSON().options.map(o => o.name), ['채널이름', '역할', '메시지', '템플릿', '되돌리기', '진행상황']);
    const html = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8');
    const ids = new Set(); for (const e of CHANGELOG) { assert.ok(!ids.has(e.id), '새 소식 id 중복: ' + e.id); ids.add(e.id); assert.match(e.date, /^\d{4}-\d{2}-\d{2}$/);
        if (e.page) assert.ok(html.includes(`['${e.page}',`), `새 소식의 화면 ${e.page}가 대시보드 메뉴에 없어요`); }
    assert.ok(CHANGELOG[0].date >= CHANGELOG[CHANGELOG.length - 1].date, '새 소식은 최신순');
});
