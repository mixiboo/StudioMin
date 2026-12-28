const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'decor-'));
process.env.BACKUP_DIR = path.join(tmp, 'backups');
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
        const r = { id, name, position, hexColor, managed, hoist: false, mentionable: true, permissions: 0n, members: new Collection(), edit: async o => { if (o.name) r.name = o.name; if (o.colors) r.hexColor = '#' + o.colors.primaryColor.toString(16).padStart(6, '0').toUpperCase(); return r; }, delete: async () => { roles.delete(id); } };
        roles.set(id, r); return r;
    };
    addCh('10', '안내', 4, null, 0); addCh('11', '공지', 0, '10', 0); addCh('12', '규칙', 0, '10', 1);
    addCh('20', '채팅', 4, null, 1); addCh('21', 'general', 0, '20', 0); addCh('22', '수다방', 2, '20', 1);
    addRole('1', '@everyone', 0); addRole('2', '멤버', 1); addRole('3', '운영진', 2); addRole('4', '민쭌봇', 5, '#B9A3E3', true); addRole('5', '주인', 9);
    const me = { permissions: { has: () => true }, roles: { highest: { position: 5 } } };
    const guild = {
        id: '1', name: '테스트', channels: { cache: channels, create: async o => addCh(String(next++), o.name, o.type, o.parent ?? null, 99) },
        roles: { cache: roles, create: async o => { const r = addRole(String(next++), o.name, 1, '#' + o.colors.primaryColor.toString(16).padStart(6, '0').toUpperCase()); r.permissions = o.permissions; return r; } },
        members: { me, fetchMe: async () => me, fetch: async () => new Collection() },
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
    assert.deepEqual(rows.map(r => [r.before, r.editable]), [['주인', false], ['민쭌봇', false], ['운영진', true], ['멤버', true]]);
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
    assert.deepEqual(decor.data.toJSON().options.map(o => o.name), ['채널이름', '역할', '메시지', '채널설명', '서버이름', '템플릿', '다시만들기', '채널전체삭제', '이모지묶음', '되돌리기', '진행상황', '다시시도']);
    for (const sub of decor.data.toJSON().options) for (const o of sub.options || []) assert.ok(!o.choices || o.choices.length <= 25, `${sub.name} ${o.name} 선택지 25개 넘음`);
    for (const a of ['decor.rebuild.text', 'decor.rebuild.roles.preview', 'decor.rebuild.roles.apply', 'decor.rebuild.channels.preview', 'decor.rebuild.channels.apply', 'decor.wipe.preview', 'decor.wipe.apply']) assert.equal(typeof actions[a], 'function', a);
    const html = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8');
    const ids = new Set(); for (const e of CHANGELOG) { assert.ok(!ids.has(e.id), '새 소식 id 중복: ' + e.id); ids.add(e.id); assert.match(e.date, /^\d{4}-\d{2}-\d{2}$/);
        if (e.page) assert.ok(html.includes(`['${e.page}',`), `새 소식의 화면 ${e.page}가 대시보드 메뉴에 없어요`); }
    assert.ok(CHANGELOG[0].date >= CHANGELOG[CHANGELOG.length - 1].date, '새 소식은 최신순');
});

test('더 다채로운 꾸미기: 직접 모양, 이모지 테마, 직접 고른 색, 앞뒤 꾸밈', () => {
    assert.equal(D.decorateName('공지', 'text', 'custom', undefined, '{이모지}┃{이름}'), '📢┃공지');
    assert.equal(D.decorateName('📢┃공지', 'text', 'custom', undefined, '⋆{이모지}⋆{이름}'), '⋆📢⋆공지');
    assert.throws(() => D.decorateName('공지', 'text', 'custom', undefined, '{이모지}만'), /\{이름\}/);
    assert.equal(D.decorateName('공지', 'text', 'bracket', ''), '공지');
    assert.equal(D.decorateName('커뮤니티', 'category', 'moon', ''), '☾ 커뮤니티 ☽');
    const g = fakeGuild();
    const rows = D.channelPreview(g, { emojiTheme: 'heart', emojis: { '12': '🌟' } });
    assert.deepEqual(rows.map(r => r.after), ['━━ 💜 안내 ━━', '💜︱공지', '🌟︱규칙', '━━ 💗 채팅 ━━', '💗︱general', '💗︱수다방']);
    assert.deepEqual(D.paletteColors('custom', 3, ['#000000', '#FFFFFF']), ['#000000', '#808080', '#FFFFFF']);
    assert.deepEqual(D.paletteColors('lavender', 2, undefined, true), ['#ECE4FD', '#7E5BC4']);
    assert.throws(() => D.paletteColors('custom', 2, ['red']), /#B9A3E3/);
    assert.equal(D.decorateRoleName('운영진', 'custom', { prefix: '✧ ', suffix: ' ✧' }), '✧ 운영진 ✧');
    assert.equal(D.decorateRoleName('✧ 운영진 ✧', 'bird'), '𓆩 운영진 𓆪');
    assert.ok(D.PALETTES.length >= 20 && D.ROLE_NAME_STYLES.length >= 20);
    const e = D.decorEmbed({ kind: 'faq', preset: 'cute' }).toJSON();
    assert.equal(e.color, 0xF7A8C2); assert.match(e.description, /① \*\*역할은/); assert.match(e.description, /˚₊‧꒰ა ♡ ໒꒱ ‧₊˚/);
    assert.match(D.decorEmbed({ kind: 'roles', preset: 'simple' }).toJSON().description, /^서버의 역할과 받는 방법이에요\.\n\n🛡️ 운영진 · 서버를 관리해요\n🎮/);
});

test('역할 전체 다시 만들기: 확인 글자 필요, 같은 이름은 권한·멤버 옮기고 옛 역할 삭제', async () => {
    const g = fakeGuild();
    const old = g.roles.cache.get('3'); old.permissions = 8n;
    const member = { displayName: '민준', roles: { add: async r => { member.got = r.id; } } };
    old.members.set('m1', member);
    assert.equal(D.roleListText(g), '운영진\n멤버');
    const plan = D.roleRebuildPlan(g, { text: '운영진\n게이머 #FF0000', palette: 'sakura', nameStyle: 'star' });
    assert.deepEqual(plan.roles.map(r => [r.name, r.matchId]), [['✦ 운영진', '3'], ['✦ 게이머', null]]);
    assert.equal(plan.roles[1].color, '#FF0000'); assert.deepEqual(plan.locked, ['주인', '민쭌봇']);
    await assert.rejects(D.rebuildRoles(g, { text: '운영진', confirm: '네' }), /삭제/);
    await D.rebuildRoles(g, { text: '운영진\n게이머', nameStyle: 'star', confirm: '삭제' }); await wait(g);
    const names = [...g.roles.cache.values()].map(r => r.name);
    assert.ok(names.includes('✦ 운영진') && names.includes('✦ 게이머') && !names.includes('운영진') && !names.includes('멤버'));
    const neu = [...g.roles.cache.values()].find(r => r.name === '✦ 운영진');
    assert.equal(neu.permissions, 8n); assert.equal(member.got, neu.id);
    assert.ok(names.includes('주인') && names.includes('민쭌봇'));
    assert.equal(D.backups(g.id).rebuilt.kind, 'roles');
});

test('채널 전체 다시 만들기: 구조 글 읽기, 새로 만든 뒤 옛 채널 삭제, 커뮤니티 필수 채널은 남김', async () => {
    const g = fakeGuild(); g.rulesChannelId = '12';
    g.channels.cache.get('11').permissionOverwrites = { cache: new Collection([['x', { id: 'x', type: 0, allow: 1n, deny: 2n }]]) };
    const text = D.channelStructureText(g);
    assert.equal(text, '[안내]\n공지\n규칙\n\n[채팅]\ngeneral\n🔊 수다방');
    assert.match(D.templateStructureText('game'), /^\[안내\]\n공지\n규칙/);
    const plan = D.channelRebuildPlan(g, { text: '맨위\n[안내]\n공지\n🔊 노래방', channelStyle: 'dot', categoryStyle: 'star' });
    assert.deepEqual(plan.categories.map(c => c.name), [null, '✦ 📌 안내 ✦']);
    assert.deepEqual(plan.categories[1].channels.map(c => [c.name, c.type, c.matchId]), [['📢・공지', 'text', '11'], ['🎵・노래방', 'voice', null]]);
    assert.equal(plan.create, 4); assert.deepEqual(plan.kept, ['규칙']);
    assert.throws(() => D.channelRebuildPlan(g, { text: '[빈 카테고리]' }), /채널을 하나 이상/);
    const created = []; const orig = g.channels.create; g.channels.create = async o => { created.push(o); return orig(o); };
    await D.rebuildChannels(g, { text: '[안내]\n공지\n🔊 노래방', confirm: '삭제' }); await wait(g);
    const left = [...g.channels.cache.values()].map(c => c.name).sort();
    assert.deepEqual(left, ['━━ 📌 안내 ━━', '📢︱공지', '🎵︱노래방', '규칙'].sort());
    assert.equal(created.find(o => o.name === '📢︱공지').permissionOverwrites[0].allow, 1n);
    assert.ok(created.find(o => o.name === '📢︱공지').parent);
});

test('개발자 템플릿: 전체 다시 만들기의 채널과 역할로 불러와요', () => {
    const g = fakeGuild(), p = D.channelRebuildPlan(g, { text: D.templateStructureText('dev') }), names = p.categories.flatMap(c => c.channels.map(x => x.name));
    assert.equal(p.categories.length, 5); assert.equal(p.create, 25);
    for (const n of ['❓︱질문', '🐛︱버그-제보', '💻︱코드-리뷰', '📦︱업데이트-소식', '🚀︱프로젝트-자랑']) assert.ok(names.includes(n), `${n}: ${names}`);
    assert.equal(D.emojiFor('디스코드', 'text'), '💬');
    for (const t of D.TEMPLATES) {
        assert.deepEqual(D.roleRebuildPlan(g, { text: D.templateRoleText(t.id) }).roles.map(r => [r.name, r.color]), t.roles.map(r => [r.name, r.color]), t.id);
        assert.ok(D.channelRebuildPlan(g, { text: D.templateStructureText(t.id) }).create > 5, t.id);
    }
    assert.throws(() => D.templateRoleText('없음'), /알 수 없는/);
});

test('서포트 서버 템플릿: 안내 채널은 봇과 새 운영진 역할만 글을 써요', async () => {
    const { setBots } = require('../dist/bots');
    const g = fakeGuild(), made = [], create = g.channels.create, has = new Set(['b1', 'b2']);
    g.channels.create = o => { made.push(o); return create(o); };
    g.members.me.id = 'b2'; g.members.cache = { has: id => has.has(id) };
    setBots({ user: { id: 'b1' } }, { user: { id: 'b2' } });
    try {
        // 원래 있던 '운영진' 역할에는 권한을 주지 않아요
        await D.applyTemplate(g, 'support', { postRules: false }); await wait(g);
        const by = n => made.find(o => o.name.endsWith(n));
        assert.equal(made.some(o => o.name.endsWith('규칙') || o.name.endsWith('공지')), false, '있는 채널은 그대로');
        assert.deepEqual(by('시작하기').permissionOverwrites.map(p => p.id), ['1', 'b1', 'b2']);
        assert.ok(by('시작하기').permissionOverwrites[0].deny.includes(1n << 11n));
        assert.equal(made.find(o => o.name === '❓︱질문').permissionOverwrites, undefined);
        // 새 서버면 새로 만든 운영진 역할도 쓸 수 있어요
        const e = fakeGuild(); e.id = '77'; e.channels.cache.clear(); e.roles.cache.delete('3'); e.members.me.id = 'b2'; e.members.cache = g.members.cache;
        const got = [], c2 = e.channels.create; e.channels.create = o => { got.push(o); return c2(o); };
        await D.applyTemplate(e, 'support', { postRules: false }); await wait(e);
        const staff = e.roles.cache.find(r => r.name === '운영진');
        assert.equal(got.length, 19);
        assert.ok(got.find(o => o.name === '📢︱공지').permissionOverwrites.some(p => p.id === staff.id));
    } finally { setBots(null, null); }
});

test('꾸미기 확장: 번호·카테고리 자리, 새 모양, 다시 꾸며도 겹치지 않음', () => {
    assert.ok(D.CHANNEL_STYLES.length >= 30 && D.CATEGORY_STYLES.length >= 28 && D.ROLE_NAME_STYLES.length >= 32 && D.PALETTES.length >= 32 && D.EMOJI_THEMES.length >= 20);
    assert.equal(D.decorateName('공지', 'text', 'num', undefined, undefined, { num: '01' }), '01・📢공지');
    assert.equal(D.decorateName('01・📢공지', 'text', 'bow', undefined, undefined, {}), '୨📢୧공지');
    assert.equal(D.decorateName('୨📢୧공지', 'text', 'numbar', undefined, undefined, { num: '①' }), '①︱📢︱공지');
    assert.equal(D.decorateName('①︱📢︱공지', 'text', 'bar'), '📢︱공지');
    assert.equal(D.decorateName('공지', 'text', 'custom', undefined, '{카테고리}-{번호}・{이름}', { num: '02', category: '안내' }), '안내-02・공지');
    assert.equal(D.decorateName('안내-02・공지', 'text', 'custom', undefined, '{카테고리}-{번호}・{이름}', { num: '03', category: '안내' }), '안내-03・공지');
    assert.equal(D.decorateName('2024 모임', 'voice', 'bar'), '🔊︱2024 모임');
    assert.equal(D.decorateName('공지', 'text', 'num', ''), '공지');
    const g = fakeGuild();
    const rows = D.channelPreview(g, { channelStyle: 'num', categoryStyle: 'num', numberStyle: 'pad' });
    assert.deepEqual(rows.map(r => r.after), ['01・📌 안내', '01・📢공지', '02・📜규칙', '02・💬 채팅', '01・💬general', '02・🔊수다방']);
    const all = D.channelPreview(g, { channelStyle: 'num', categoryStyle: 'keep', numberStyle: 'circle', numberScope: 'all' });
    assert.deepEqual(all.filter(r => r.kind !== 'category').map(r => r.after), ['①・📢공지', '②・📜규칙', '③・💬general', '④・🔊수다방']);
    assert.throws(() => D.channelPreview(g, { numberStyle: 'nope' }), /번호 모양/);
    const r = D.rolePreview(g, { palette: 'lavender', roleColors: { '3': '#ff0000' } });
    assert.equal(r.find(x => x.id === '3').colorAfter, '#FF0000');
});

test('채널 설명·서버 이름 꾸미기와 되돌리기', async () => {
    const g = fakeGuild();
    for (const c of g.channels.cache.values()) c.setTopic = async t => { c.topic = t ?? ''; return c; };
    g.channels.cache.get('11').topic = '새 소식';
    let rows = D.topicPreview(g, { topicStyle: 'star' });
    assert.deepEqual(rows.map(r => r.after), ['✦ 새 소식 ✦', '✦ 모두가 즐겁게 지내기 위한 약속이에요 ✦', '✦ 편하게 수다 떠는 곳이에요 ✦']);
    assert.equal(D.topicPreview(g, { topicStyle: 'ribbon', source: 'keep' }).filter(r => r.changed).length, 1);
    assert.equal(D.topicPreview(g, { topicStyle: 'custom', topicPattern: '୨ {설명} ୧', texts: { '21': '아무 말 대잔치' } })[2].after, '୨ 아무 말 대잔치 ୧');
    assert.throws(() => D.topicPreview(g, { topicStyle: 'custom', topicPattern: '없음' }), /\{설명\}/);
    await D.applyTopicDecor(g, { topicStyle: 'star' }); await wait(g);
    assert.equal(g.channels.cache.get('11').topic, '✦ 새 소식 ✦');
    assert.equal(D.topicPreview(g, { topicStyle: 'heart' })[0].after, '♡ 새 소식 ♡', '다시 꾸며도 겹치지 않음');
    await D.undoTopicDecor(g); await wait(g);
    assert.equal(g.channels.cache.get('11').topic, '새 소식');
    g.setName = async n => { g.name = n; return g; };
    assert.equal(D.serverNamePreview(g, { nameStyle: 'moon' }).after, '☾ 테스트 ☽');
    await D.applyServerName(g, { nameStyle: 'moon' }); await wait(g);
    assert.equal(g.name, '☾ 테스트 ☽');
    assert.equal(D.backups(g.id).server.name, '테스트');
    await D.undoServerName(g); await wait(g);
    assert.equal(g.name, '테스트');
});

test('적용되지 않은 항목 다시 시도, 작업량, 주의사항', async () => {
    const g = fakeGuild();
    let fail = true;
    const ch = g.channels.cache.get('11'); const orig = ch.setName;
    ch.setName = async n => { if (fail) throw Object.assign(new Error('rate'), { code: 0 }); return orig(n); };
    await D.applyChannelDecor(g, { channelStyle: 'bar', categoryStyle: 'line' }); await wait(g);
    const j = D.decorJob(g.id);
    assert.equal(j.failed, 1); assert.equal(j.retryable, 1); assert.match(j.warning, /다시 시도/);
    fail = false;
    const r = D.retryFailed(g); assert.equal(r.total, 1); await wait(g);
    assert.equal(ch.name, '📢︱공지'); assert.equal(D.decorJob(g.id).retryable, 0);
    assert.throws(() => D.retryFailed(g), /다시 시도할 항목이 없어요/);
    assert.equal(D.decorLoad(5).level, 'ok'); assert.equal(D.decorLoad(30).level, 'many'); assert.equal(D.decorLoad(80).level, 'tooMany');
    assert.match(D.DECOR_WARNING, /한 번에 너무 많이/);
    assert.equal(D.decorCatalog().warning, D.DECOR_WARNING);
});

test('내 프리셋 저장·찾기·지우기, 꾸밈 메시지 칸과 직접 기호', () => {
    const p = D.savePreset('77', 'channels', '우리 서버', { channelStyle: 'bow' }, 'u');
    assert.equal(D.listPresets('77').length, 1);
    D.savePreset('77', 'channels', '우리 서버', { channelStyle: 'moon' });
    assert.equal(D.listPresets('77').length, 1, '같은 이름은 덮어씀');
    assert.equal(D.findPreset('77', 'channels', '우리 서버').opts.channelStyle, 'moon');
    assert.equal(D.findPreset('77', 'roles', '우리 서버'), undefined);
    assert.throws(() => D.savePreset('77', 'nope', 'x', {}), /종류/);
    D.deletePreset('77', p.id); assert.equal(D.listPresets('77').length, 0);
    const e = D.decorEmbed({ kind: 'notice', lines: '하나\n둘', bullet: 'custom', customBullet: '🐾', divider: 'custom', customDivider: '~~~', fields: '시간 | 저녁 7시 | 나란히\n장소 | 음성방', author: '운영진', timestamp: true, thumbnail: 'https://x.test/a.png' }).toJSON();
    assert.match(e.description, /~~~/); assert.match(e.description, /🐾 하나/);
    assert.deepEqual(e.fields, [{ name: '시간', value: '저녁 7시', inline: true }, { name: '장소', value: '음성방', inline: false }]);
    assert.equal(e.author.name, '운영진'); assert.ok(e.timestamp); assert.equal(e.thumbnail.url, 'https://x.test/a.png');
    assert.throws(() => D.decorEmbed({ kind: 'notice', fields: '이름만' }), /이름 \| 내용/);
    assert.match(D.decorEmbed({ kind: 'rules', bullet: 'roman' }).toJSON().description, /Ⅰ 서로 존중/);
    assert.ok(D.TEMPLATES.length >= 8 && D.EMBED_KINDS.length >= 13 && D.EMBED_PRESETS.length >= 15);
});

test('채널 전체 삭제: 서버 주인만, 확인 글자 필요, 먼저 백업하고 고른 채널과 필수 채널은 남김', async () => {
    const B = require(path.join(root, 'dist/services/serverBackup'));
    const make = () => { const g = fakeGuild(); g.ownerId = '77'; g.roles.everyone = { permissions: { bitfield: 0n } }; for (const c of g.channels.cache.values()) c.permissionOverwrites = { cache: new Collection() }; for (const r of g.roles.cache.values()) r.permissions = { bitfield: 0n }; return g; };
    const names = g => [...g.channels.cache.values()].map(c => c.name).sort();
    let g = make(); g.rulesChannelId = '12';
    const before = names(g), ok = D.WIPE_CONFIRM;
    await assert.rejects(D.wipeChannels(g, { confirm: ok }, '78'), /서버 주인만/);
    await assert.rejects(D.wipeChannels(g, { confirm: '삭제' }, '77'), /채널 전체 삭제/);
    const real = B.listBackups(g.id).length;
    assert.equal(real, 0); assert.deepEqual(names(g), before);
    // 백업을 못 만들면 아무것도 지우지 않아요.
    const roles = g.roles.everyone; g.roles.everyone = undefined;
    const log = console.error; console.error = () => {};
    try { await assert.rejects(D.wipeChannels(g, { confirm: ok }, '77'), /아무것도 지우지 않았어요/); } finally { console.error = log; g.roles.everyone = roles; }
    assert.deepEqual(names(g), before);
    const plan = D.channelWipePlan(g, ['21']);
    assert.deepEqual(plan.delete.map(c => c.name), ['공지', '수다방']); assert.equal(plan.fresh, false);
    const r = await D.wipeChannels(g, { keepIds: ['21'], confirm: ` ${ok} ` }, '77'); await wait(g);
    assert.deepEqual(names(g), ['general', '규칙', '안내', '채팅'].sort());
    assert.equal(B.getBackup(g.id, r.backupId).channels.length, 6); assert.equal(D.backups(g.id).rebuilt.backupId, r.backupId);
    // 하나도 안 남기면 글 쓸 채널을 새로 만들어요. 직접 만든 백업이 가득 차도 백업은 꼭 남겨요.
    g = make(); while (B.listBackups(g.id).filter(b => !b.auto).length < B.MANUAL_MAX) B.createBackup(g, '연습', '77');
    const r2 = await D.wipeChannels(g, { confirm: ok }, '77'); await wait(g);
    assert.deepEqual(names(g), ['일반']); assert.equal(B.getBackup(g.id, r2.backupId).auto, true);
});

test('/꾸미기 채널전체삭제: 주인이 아니면 막고, 고르기·확인 창을 거쳐야 지움', async () => {
    const C = require(path.join(root, 'dist/commands/decor'));
    // 디스코드는 명령어 하나의 이름·설명·선택지 글자를 합쳐서 8000자까지만 받아요.
    const size = o => (o.name?.length ?? 0) + (o.description?.length ?? 0) + (typeof o.value === 'string' ? o.value.length : 0) + [...(o.options ?? []), ...(o.choices ?? [])].reduce((n, x) => n + size(x), 0);
    assert.ok(size(C.data.toJSON()) < 8000);
    const run = async (userId, g) => {
        const out = []; const i = { inCachedGuild: () => true, memberPermissions: { has: () => true }, guild: g, guildId: g.id, channelId: '21', channel: { isThread: () => false }, user: { id: userId }, options: { getSubcommand: () => '채널전체삭제', getString: () => null }, reply: async x => { out.push(x); } };
        await C.execute(i); return out[0];
    };
    const g = fakeGuild(); g.ownerId = '77';
    assert.match((await run('78', g)).content, /서버 주인만/);
    const view = await run('77', g), ids = view.components.flatMap(r => r.toJSON().components.map(c => c.custom_id));
    assert.deepEqual(ids.map(x => x.split(':')[1]), ['wipekeep', 'wipe', 'cancel']);
    assert.match(view.embeds[0].toJSON().fields[0].value, /general/, '명령어를 쓴 채널은 남김');
    let modal; const yes = () => true, no = () => false;
    const click = { isAutocomplete: no, isRepliable: yes, inCachedGuild: yes, isButton: yes, isModalSubmit: no, isChannelSelectMenu: no, isStringSelectMenu: no, customId: ids[1], guildId: g.id, guild: g, user: { id: '77' }, memberPermissions: { has: yes }, showModal: async m => { modal = m.toJSON(); }, reply: async () => {} };
    await C.handleDecorInteraction(click);
    assert.match(modal.custom_id, /^decor:wipego:/); assert.equal(g.channels.cache.size, 6, '확인 창만 열고 아직 안 지움');
});

test('모두 지우고 새로 시작: 주인만, 백업 먼저, 다 만든 뒤에 지우고 같은 이름 역할의 멤버를 옮겨요', async () => {
    const B = require(path.join(root, 'dist/services/serverBackup'));
    const { PermissionFlagsBits: P, PermissionsBitField } = require(path.join(root, 'node_modules/discord.js'));
    const make = id => {
        const g = fakeGuild(); g.id = id; g.ownerId = '77'; g.features = ['ROLE_ICONS', 'BANNER'];
        g.roles.cache.get('1').id = id; g.log = []; g.made = [];
        const ev = g.roles.cache.get('1'); ev.permissions = new PermissionsBitField([P.ViewChannel, P.MentionEveryone]);
        ev.setPermissions = async p => { ev.permissions = new PermissionsBitField(p); }; g.roles.everyone = ev;
        for (const c of g.channels.cache.values()) c.permissionOverwrites = { cache: new Collection() };
        for (const r of g.roles.cache.values()) if (r !== ev) r.permissions = { bitfield: 0n };
        const person = who => ({ id: who, displayName: who, got: [], roles: { add: async r => { people[who].got.push(r.name); } } });
        const people = { 77: person('77'), 88: person('88') }; g.people = people;
        const list = new Collection(Object.entries(people)); g.members.cache = list; g.members.fetch = async () => list;
        const old = g.roles.cache.get('2'); old.name = '⋆˚✿ 정원지기 ✿˚⋆'; old.members = new Collection([['88', people[88]]]);
        const cc = g.channels.create, rc = g.roles.create;
        g.channels.create = async o => { g.log.push('만들기'); g.made.push(o); const c = await cc(o), d = c.delete; c.delete = async () => { g.log.push('새것지움'); return d(); }; return c; };
        g.roles.create = async o => { g.made.push(o); const r = await rc(o); r.setIcon = async b => { r.icon = b; }; return r; };
        for (const c of g.channels.cache.values()) { const d = c.delete; c.delete = async () => { g.log.push('지우기'); return d(); }; }
        g.setBanner = async b => { g.banner = b; }; g.setAFKChannel = async c => { g.afk = c.name; };
        return g;
    };
    let g = make('501');
    const f = D.freshPlan(g, 'clover', { channelStyle: 'dot' });
    assert.deepEqual([f.plan.create, f.delete.channels.length, f.moves.length], [{ roles: 26, categories: 8, channels: 36 }, 6, 1]);
    await assert.rejects(D.freshStart(g, 'clover', { confirm: D.FRESH_CONFIRM }, '88'), /서버 주인만/);
    await assert.rejects(D.freshStart(g, 'clover', { confirm: '삭제' }, '77'), /확인 칸/);
    assert.equal(g.log.length, 0); assert.equal(B.listBackups('501').length, 0);
    const r = await D.freshStart(g, 'clover', { confirm: D.FRESH_CONFIRM, channelStyle: 'dot' }, '77'); await wait(g);
    assert.equal(B.getBackup('501', r.backupId).channels.length, 6);
    const job = D.decorJob('501'); assert.equal(job.failed, 0, job.errors.join()); assert.equal(job.done, r.total);
    assert.ok(g.log.lastIndexOf('만들기') < g.log.indexOf('지우기')); assert.ok(!g.log.includes('새것지움'));
    assert.equal(g.channels.cache.size, 44); assert.ok(g.roles.cache.has('4') && g.roles.cache.has('5') && !g.roles.cache.has('3'));
    assert.deepEqual(g.people[88].got, ['정원지기']); assert.deepEqual(g.people[77].got, ['정원 주인']);
    assert.equal(g.roles.everyone.permissions.has(P.MentionEveryone), false); assert.equal(g.roles.everyone.permissions.has(P.ViewChannel), true);
    const staff = g.roles.cache.find(x => x.name === '정원지기');
    assert.ok(staff.icon.length && staff.permissions.includes(P.ModerateMembers) && !staff.permissions.includes(P.Administrator));
    assert.deepEqual(g.roles.cache.find(x => x.name === '새싹').permissions, []);
    const secret = g.made.filter(o => /정원지기실|운영회의|신고함|보안알림|서버로그/.test(o.name));
    assert.equal(secret.length, 5);
    for (const o of secret) { assert.deepEqual(o.permissionOverwrites[0], { id: '501', deny: [P.ViewChannel] }, o.name); assert.ok(o.permissionOverwrites.some(p => p.id === staff.id)); }
    assert.ok(g.banner.length > 1000); assert.match(g.afk, /잠수/);
    // 하나라도 못 만들면 옛 것을 지우지 않아요
    g = make('502'); const c2 = g.channels.create; g.channels.create = async o => { if (o.name.endsWith('잡담')) throw new Error('x'); return c2(o); };
    await D.freshStart(g, 'clover', { confirm: D.FRESH_CONFIRM }, '77'); await wait(g);
    assert.ok(!g.log.includes('지우기') && g.roles.cache.has('3') && g.channels.cache.has('11'));
    assert.match(D.decorJob('502').errors[0], /지우지 않았어요/);
    // 백업을 못 하면 아무것도 하지 않아요
    g = make('503'); g.channels.cache.get('11').permissionOverwrites = null;
    await assert.rejects(D.freshStart(g, 'clover', { confirm: D.FRESH_CONFIRM }, '77'), /백업/); assert.equal(g.log.length, 0);
    const { decorActions } = require(path.join(root, 'dist/web/apiDecor'));
    assert.equal(decorActions['decor.template.fresh.preview']({ guild: make('504'), userId: '88', b: { templateId: 'clover' } }).owner, false);
    const { MOMO_CHANNELS } = require(path.join(root, 'dist/services/momoSetup')), n = s => D.baseName(s).replace(/[\s\-_]/g, '');
    const cat = D.TEMPLATES.find(t => t.id === 'clover').categories.find(c => c.name === '민쭌봇');
    for (const m of MOMO_CHANNELS) assert.ok(cat.channels.some(c => n(c.name) === n(m.name)), m.name);
    for (const t of D.TEMPLATES) for (const file of [t.banner, ...t.roles.map(x => x.icon)].filter(Boolean)) assert.ok(fs.existsSync(path.join(root, 'public/img/role', file)), file);
});

test('이모지·스티커 묶음: 있는 것은 건너뛰고, 자리만큼 올리고, 올린 것만 지워요', async () => {
    const X = require(path.join(root, 'dist/services/expressionPack')), { PermissionFlagsBits: P } = require(path.join(root, 'node_modules/discord.js'));
    const { decorActions } = require(path.join(root, 'dist/web/apiDecor'));
    const make = (id, tier, perms = [P.CreateGuildExpressions]) => {
        const g = fakeGuild(); g.id = id; g.premiumTier = tier; let n = 1; g.sent = [];
        g.members.me = { permissions: { has: b => perms.includes(b) } };
        for (const k of ['emojis', 'stickers']) { const cache = new Collection(); g[k] = { cache, fetch: async () => cache, create: async o => { if (g.fail?.(o)) throw new Error('x'); g.sent.push(o); const x = { id: `${k}${n++}`, name: o.name, animated: false, delete: async () => { cache.delete(x.id); } }; cache.set(x.id, x); return x; } }; }
        return g;
    };
    for (const p of X.expressionPacks()) {
        for (const e of p.emojis) { assert.match(e.name, /^\w{2,32}$/); assert.ok(fs.statSync(path.join(root, `public/img/pack/${p.id}/emoji/${e.name}.png`)).size <= 256 * 1024, e.name); }
        for (const s of p.stickers) { assert.ok(s.name.length >= 2 && s.name.length <= 30 && s.description.length >= 2 && s.description.length <= 100 && s.tagName, s.name); assert.ok(fs.statSync(path.join(root, `public/img/pack/${p.id}/sticker/${s.file}`)).size <= 512 * 1024, s.name); }
    }
    // 이용 조건: 올릴 때마다 조건을 보고 '동의했습니다'를 똑같이 적어야 올라가요
    const yes = { agree: 1, typed: '동의했습니다' };
    let g = make('604', 2); const apply = (userId, b) => decorActions['decor.pack.apply']({ guild: g, userId, b: { keys: ['clove_hi'], ...b } });
    for (const b of [{}, { agree: 1 }, { ...yes, agree: 99 }, { agree: 1, typed: '동의' }]) await assert.rejects(async () => apply('7', b), /동의/);
    assert.equal(g.sent.length, 0); assert.equal(D.packConsent('604', 'clove', '7'), null);
    await apply('7', { ...yes, typed: ' 동의했습니다 ' }); await wait(g); assert.equal(g.sent.length, 1); assert.equal(D.packConsent('604', 'clove', '7').v, 1);
    await assert.rejects(async () => apply('7', { keys: ['clove_pet'], agree: 1 }), /동의했습니다/);
    const wipe = require(path.join(root, 'dist/utils/jsonStore')).userDataCleaners().find(c => c.label === '이모지 묶음 동의 기록');
    assert.equal(wipe.run('604', '7'), true); assert.equal(wipe.run('604', '7'), false); assert.equal(D.packConsent('604', 'clove', '7'), null);
    const C = require(path.join(root, 'dist/commands/decor')); let view; g.members.me = { permissions: { has: () => true } };
    await C.execute({ inCachedGuild: () => true, memberPermissions: { has: () => true }, guild: g, guildId: g.id, user: { id: '8' }, options: { getSubcommand: () => '이모지묶음', getString: () => null }, reply: async x => { view = x; } });
    const em = view.embeds[0].toJSON(); assert.ok(em.fields.every(f => f.value.length <= 1024)); assert.match(em.fields[2].value, /2차 창작/); const go = view.components[0].toJSON().components[0].custom_id;
    let shown, said = []; const press = (customId, extra) => C.handleDecorInteraction({ customId, inCachedGuild: () => true, inGuild: () => true, memberPermissions: { has: () => true }, member: { permissions: { has: () => true } }, guild: g, guildId: g.id, user: { id: '8' }, isAutocomplete: () => false, isRepliable: () => true, isButton: () => false, isStringSelectMenu: () => false, isChannelSelectMenu: () => false, isModalSubmit: () => false, showModal: async m => { shown = m.toJSON(); }, deferReply: async function () { this.deferred = true; }, editReply: async x => said.push(x.content ?? x), reply: async x => said.push(x.content), followUp: async x => said.push(x.content), ...extra });
    const send = typed => press(shown.custom_id, { isModalSubmit: () => true, fields: { getTextInputValue: () => typed } });
    await press(go, { isButton: () => true }); assert.match(shown.components[0].content, /2차 창작/); assert.ok(shown.components[1].label.length <= 45);
    let n = g.sent.length; await send('네'); assert.equal(g.sent.length, n); assert.match(said.at(-1), /똑같이 적어/);
    await press(go, { isButton: () => true }); await send('동의했습니다'); await wait(g); assert.ok(g.sent.length > n);
    g = make('601', 2);
    g.emojis.cache.set('mine', { id: 'mine', name: 'clove_hi', animated: false });
    assert.equal(X.packPlan(g).upload.length, 51);
    assert.equal((await decorActions['decor.pack.apply']({ guild: g, userId: '7', b: yes })).total, 51); await wait(g);
    assert.equal(D.decorJob('601').failed, 0); assert.equal(g.emojis.cache.size, 36); assert.equal(g.stickers.cache.size, 16);
    assert.ok(g.sent.every(o => (o.attachment ?? o.file.attachment).length > 1000)); assert.equal(g.sent.find(o => o.file).tags, 'wave');
    await assert.rejects(X.applyPack(g, yes, '7'), /새로 올릴 것이 없어요/);
    assert.equal(D.backups('601').pack.count, 51);
    await decorActions['decor.undo']({ guild: g, userId: '7', b: { what: 'pack' } }); await wait(g);
    assert.deepEqual([...g.emojis.cache.keys()], ['mine']); assert.equal(g.stickers.cache.size, 0); assert.equal(D.backups('601').pack, null);
    // 자리가 모자라면 들어가는 만큼만, 고른 것이 먼저예요
    g = make('602', 0); const plan = X.packPlan(g);
    assert.equal(plan.rows.filter(r => r.kind === 'sticker' && r.state === 'new').length, 5);
    assert.deepEqual(X.packPlan(g, { keys: ['16.png', 'clove_hi'] }).upload, ['clove_hi', '16.png']);
    assert.match(plan.short, /스티커 11개는/); assert.equal(X.packPlan(make('605', 2)).short, null);
    const two = X.packPlan(g, { packId: 'minjun-manjun' }); assert.deepEqual([two.rows.length, two.upload.length], [24, 21]); assert.match(two.short, /스티커 3개는/);
    const swap = X.packPlan(g, { packId: 'minjun-manjun', keys: two.rows.map(r => r.key).filter(k => k !== '01.png') }); assert.ok(swap.upload.includes('06.png') && !swap.upload.includes('01.png'));
    // 실패한 것만 다시 시도해요
    g.fail = o => o.name === 'clove_hi'; await X.applyPack(g, { keys: ['clove_hi', 'clove_pet'], ...yes }, '7'); await wait(g);
    assert.equal(D.decorJob('602').retryable, 1); g.fail = null; D.retryFailed(g); await wait(g);
    assert.equal(g.emojis.cache.size, 2); assert.equal(D.backups('602').pack.count, 2);
    // 권한이 없으면 무엇을 켜야 하는지 알려 줘요
    g = make('603', 2, []); assert.match(X.packPlan(g).problem, /표현 만들기/); await assert.rejects(X.applyPack(g, yes, '7'), /표현 만들기/);
    const A = X.packImages(); assert.equal(A.length, 76); for (const f of A) assert.ok(fs.existsSync(path.join(root, 'public', f)), f);
});
