const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'momo-'));
for (const [k, f] of Object.entries({ MOMO_SETUP_FILE: 'momo.json', UPDATE_NOTICE_FILE: 'un.json', LIVE_RANKING_FILE: 'lr.json', LEVELS_FILE: 'lv.json', TIERS_FILE: 'gt.json', PETS_FILE: 'pets.json', PLAY_FILE: 'play.json', FUN_FILE: 'fun.json' })) process.env[k] = path.join(tmp, f);
const root = path.join(__dirname, '..');
const { Collection } = require(path.join(root, 'node_modules/discord.js'));
const M = require(path.join(root, 'dist/services/momoSetup'));
const { CHANGELOG } = require(path.join(root, 'dist/services/changelog'));
const { commands } = require(path.join(root, 'dist/commands'));

function fakeGuild() {
    let next = 90000;
    const channels = new Collection(), roles = new Collection(), sent = [];
    const addCh = (id, name, type, parentId = null) => {
        const msgs = new Map();
        const c = { id, name, type, parentId, guildId: '1', isTextBased: () => type === 0, permissionsFor: () => ({ has: () => true }),
            send: async m => { const msg = { id: String(next++), ...m, edit: async () => msg }; msgs.set(msg.id, msg); sent.push({ ch: id, m }); return msg; },
            messages: { fetch: async mid => { if (msgs.has(mid)) return msgs.get(mid); throw new Error('없음'); } } };
        channels.set(id, c); return c;
    };
    const everyone = { id: '1', name: '@everyone', position: 0, managed: false, mentionable: false };
    roles.set('1', everyone);
    const me = { id: 'bot', permissions: { has: () => true }, roles: { highest: { position: 5 } } };
    const guild = {
        id: '1', name: '테스트', iconURL: () => null, roles: { cache: roles, everyone, fetch: async id => roles.get(id), create: async o => { const r = { id: String(next++), name: o.name, position: 1, managed: false, mentionable: o.mentionable }; roles.set(r.id, r); return r; } },
        channels: { cache: channels, create: async o => addCh(String(next++), o.name, o.type, o.parent ?? null), fetch: async id => channels.get(id) },
        members: { me, fetchMe: async () => me, cache: new Collection() },
    };
    const client = { user: { id: 'bot', displayAvatarURL: () => 'https://x/a.png' }, guilds: { cache: new Collection([['1', guild]]) }, channels: { fetch: async id => channels.get(id) } };
    return { guild, client, channels, roles, sent };
}

test('미리보기: 카테고리 하나에 채널 7개, 모두 새로 만들어요', () => {
    const { guild } = fakeGuild();
    const p = M.momoSetupPlan(guild);
    assert.equal(p.category.name, M.MOMO_CATEGORY);
    assert.equal(p.category.existingId, null);
    assert.deepEqual(p.channels.map(c => c.name), ['ʚ👾ɞ게임모집', 'ʚ💙ɞ게임티어', 'ʚ🏅ɞ실시간-랭킹', 'ʚ💙ɞ업데이트', 'ʚ🟣ɞtts-민쭌봇', 'ʚ✨ɞ레벨업', 'ʚ🐾ɞ펫-키우기']);
    assert.ok(p.channels.every(c => !c.existingId));
    assert.equal(p.recruitRole.existing, false);
    assert.match(M.planEmbed(p).toJSON().description, /게임모집/);
});

test('적용: 채널을 만들고 패널을 올리고, 다시 눌러도 겹치지 않아요', async () => {
    const { guild, client, channels, roles, sent } = fakeGuild();
    const r = await M.applyMomoSetup(client, guild, {}, 'u1');
    const cats = [...channels.values()].filter(c => c.type === 4);
    assert.equal(cats.length, 1);
    const texts = [...channels.values()].filter(c => c.type === 0);
    assert.equal(texts.length, 7);
    assert.ok(texts.every(c => c.parentId === cats[0].id));
    assert.ok([...roles.values()].some(x => x.name === M.RECRUIT_ROLE && x.mentionable));
    const byKey = k => r.results.find(x => x.key === k);
    for (const k of ['recruit', 'tier', 'update', 'levelup', 'pet']) assert.ok(byKey(k).ok, k + ': ' + byKey(k).note);
    assert.equal(require(path.join(root, 'dist/services/levels')).levelSettings('1').announceChannelId, byKey('levelup').channelId);
    assert.equal(require(path.join(root, 'dist/services/updateNotice')).updateNotice('1').channelId, byKey('update').channelId);
    const before = sent.filter(s => s.ch === byKey('recruit').channelId || s.ch === byKey('tier').channelId || s.ch === byKey('levelup').channelId).length;
    assert.equal(before, 3);

    const plan = M.momoSetupPlan(guild);
    assert.ok(plan.category.existingId && plan.channels.every(c => c.existingId));
    await M.applyMomoSetup(client, guild, {}, 'u1');
    assert.equal([...channels.values()].filter(c => c.type === 0).length, 7);
    assert.equal(sent.filter(s => s.ch === byKey('recruit').channelId || s.ch === byKey('tier').channelId || s.ch === byKey('levelup').channelId).length, 3);
});

test('명령어·새 소식·대시보드 메뉴', () => {
    assert.ok(Object.values(commands).some(c => c.data.name === '민쭌봇채널'));
    assert.ok(CHANGELOG.some(e => e.page === 'momosetup'));
    const html = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8');
    assert.ok(html.includes("['momosetup','민쭌봇 채널 세팅','manager']"));
    assert.ok(html.includes('VIEWS.momosetup='));
});
