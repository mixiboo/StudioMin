const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { tempData, load, root, fakeGuild, fakeInteraction, textOf, P, ChannelType } = require('./도우미/가짜서버.cjs');
const dir = tempData('kit');
const { SCREENS, FEATURE_TAB } = load('features/meta');
const K = load('features/kit');
const { FEATURES, features, makeRegistry } = load('features/index');
const { COMMAND_BOT, actionBot } = load('bots');
const M = load('services/maintenance');
const admin = { id: '1', member: null };

// ── 설정 칸 ──
const fields = {
    enabled: K.F.toggle(false, '사용', { slash: '사용' }),
    count: K.F.int(3, 1, 10, '횟수', { slash: '횟수', unit: '번' }),
    how: K.F.select('delete', { delete: '지우기', kick: '추방' }, '처리', { slash: '처리' }),
    word: K.F.words(5, 10, '단어'),
    at: K.F.time('01:00', '시작 시각', { slash: '시작' }),
    memo: K.F.text('', 20, '한마디', { slash: '한마디' }),
    channel: K.F.channel('알림 채널', { slash: '채널', auto: { name: '🛡️검사알림', topic: '검사', when: s => s.enabled } }),
    skip: K.F.channels('검사하지 않을 채널'),
    role: K.F.role('줄 역할', { give: true }),
    steps: K.F.rows({ label: K.F.text('', 10, '이름', { min: 1 }), minutes: K.F.int(10, 1, 60, '분') }, 3, '단계'),
};
const store = K.featureStore('kit-test', fields, () => ({ list: [] }), { check: s => { if (s.how === 'kick' && s.count < 2) throw new Error('추방은 2번부터 정할 수 있어요.'); } });

test('설정: 처음 값, 저장, 다시 읽기', async () => {
    const { guild } = fakeGuild('900000000000000010');
    assert.equal(store.settings(guild.id).count, 3); assert.equal(store.settings(guild.id).enabled, false);
    const r = await store.save(guild, { count: 5, word: ' 사과, 배\n사과 ', memo: ' 안녕 ', skip: ['c-chat'], steps: [{ label: '하나', minutes: 5 }] }, admin);
    assert.deepEqual([r.settings.count, r.settings.word, r.settings.memo, r.settings.skip, r.settings.steps], [5, ['사과', '배'], '안녕', ['c-chat'], [{ label: '하나', minutes: 5 }]]);
    assert.equal(r.settings.how, 'delete', '보내지 않은 칸은 그대로예요');
    const file = JSON.parse(fs.readFileSync(path.join(dir, 'f-kit-test.json'), 'utf8'));
    assert.equal(file.guilds[guild.id].s.count, 5);
});
test('설정: 틀린 값은 한국어로 알려 주고 저장하지 않아요', async () => {
    const { guild } = fakeGuild('900000000000000011');
    guild.role('r-mod', '관리', 3, P.BanMembers); guild.role('r-ok', '회원', 2);
    const bad = async (b, re) => assert.rejects(store.save(guild, b, admin), re);
    await bad({ count: 11 }, /횟수.*1~10/); await bad({ enabled: 'true' }, /사용/); await bad({ how: 'toString' }, /처리/);
    await bad({ at: '25:00' }, /시각/); await bad({ channel: 'nope' }, /채널/); await bad({ skip: ['nope'] }, /채널/);
    await bad({ role: 'r-mod' }, /멤버 차단/); await bad({ word: ['가나다라마바사아자차카'] }, /10자/); await bad({ word: ['1', '2', '3', '4', '5', '6'] }, /5개/);
    await bad({ steps: [{ label: '', minutes: 5 }] }, /이름/); await bad({ steps: [{}, {}, {}, {}] }, /3개/); await bad({ how: 'kick', count: 1 }, /2번부터/);
    assert.deepEqual(store.settings(guild.id), store.settings('없는 서버'));
    await store.save(guild, { role: 'r-ok' }, admin); assert.equal(store.settings(guild.id).role, 'r-ok');
});
test('설정: 켤 때 알림 채널이 없으면 관리진 채널을 만들고 알려 줘요', async () => {
    const { guild, of } = fakeGuild('900000000000000012');
    const r = await store.save(guild, { enabled: true }, admin);
    const ch = guild.channels.cache.get(r.settings.channel);
    assert.equal(ch.name, '🛡️검사알림'); assert.equal(ch.permissionsFor(guild.roles.everyone).has(P.ViewChannel), false);
    assert.match(r.notes.join(), /🛡️검사알림/);
    await store.save(guild, { count: 2 }, admin); assert.equal(of('channelCreate').length, 1, '이미 있으면 또 만들지 않아요');
    ch.delete(); const again = await store.save(guild, { enabled: false }, admin); assert.equal(again.settings.enabled, false, '채널이 지워져도 끌 수 있어요');
});
test('설정: 디스코드 명령어 옵션을 만들고 읽어요', () => {
    const { SlashCommandBuilder } = require('discord.js');
    const data = new SlashCommandBuilder().setName('검사').setDescription('검사').addSubcommand(s => K.addOptions(s.setName('설정').setDescription('설정'), fields)).toJSON();
    const o = data.options[0].options;
    assert.deepEqual(o.map(x => x.name), ['사용', '횟수', '처리', '시작', '한마디', '채널']);
    assert.deepEqual([o[1].min_value, o[1].max_value, o[2].choices.length], [1, 10, 2]);
    const { guild } = fakeGuild();
    const i = fakeInteraction(guild, guild.members.cache.get('1'), { options: { 횟수: 4, 사용: false, 채널: { id: 'c-chat' } } });
    assert.deepEqual(K.readOptions(i, fields), { count: 4, enabled: false, channel: 'c-chat' });
    const view = K.formSection('설정', fields, store.settings(guild.id), guild, { action: 'x.save' });
    assert.equal(view.fields.find(f => f.key === 'how').opts.length, 2); assert.equal(view.fields.find(f => f.key === 'count').unit, '번');
    assert.match(K.describe(fields, { ...store.settings(guild.id), channel: 'c-chat' }, ['enabled', 'count', 'how', 'channel']), /꺼짐[\s\S]*3번[\s\S]*지우기[\s\S]*<#c-chat>/);
});

// ── 답장 ──
test('답장: 한국어 안내는 보여 주고, 모르는 오류는 감추고, 아무도 부르지 않아요', async () => {
    const { guild } = fakeGuild(), me = guild.members.cache.get('1'), err = console.error; console.error = () => {};
    try {
        let i = fakeInteraction(guild, me); await K.answer(i, () => '했어요');
        assert.deepEqual(i.out[0], ['defer', { ephemeral: true }]); assert.equal(i.last().content, '했어요'); assert.deepEqual(i.last().allowedMentions, { parse: [] });
        i = fakeInteraction(guild, me); await K.answer(i, () => { throw new Error('이미 했어요.'); }); assert.equal(i.last().content, '이미 했어요.');
        i = fakeInteraction(guild, me); await K.answer(i, () => { throw new Error('secret token abc'); }); assert.doesNotMatch(i.last().content, /secret/);
        i = fakeInteraction(guild, me); await K.answer(i, () => { throw Object.assign(new Error('Missing Permissions'), { code: 50013 }); }); assert.match(i.last().content, /권한/);
        i = fakeInteraction(guild, me); await K.answer(i, () => { throw new Error('안 돼요.'); }, { public: true });
        assert.deepEqual(i.out.map(x => x[0]), ['defer', 'deleteReply', 'followUp'], '모두에게 보이는 답장은 지우고 본인에게만 알려요'); assert.equal(i.last().ephemeral, true);
        i = fakeInteraction(guild, me); await K.answer(i, () => ({ content: '바뀜' }), { update: true }); assert.deepEqual(i.out.map(x => x[0]), ['deferUpdate', 'edit']);
    } finally { console.error = err; }
});

// ── 이벤트와 버튼 나눠 주기 ──
const screens = [{ id: 'sx', name: '검사', bot: 'manager', level: 'manager', maint: 'safety', tabs: [{ id: 'fa', name: '가', cats: ['safety'] }, { id: 'fb', name: '나', cats: ['safety'] }, { id: 'fc', name: '다', cats: ['safety', 'automod'] }] }, { id: 'sy', name: '멤버', bot: 'member', level: 'user', maint: 'fun', tabs: [{ id: 'fd', name: '라' }, { id: 'fe', name: '마', level: 'manager', cats: ['fun'] }] }];
const feature = (id, o = {}) => ({ id, sections: () => [], ...o });
test('이벤트: 순서대로 넘기고, true면 멈추고, 하나가 실패해도 이어 가요', async () => {
    const seen = [], err = console.error; console.error = () => {};
    const reg = makeRegistry([
        feature('fa', { on: { messageCreate: () => { seen.push('a'); throw new Error('x'); } } }),
        feature('fb', { on: { messageCreate: m => { seen.push('b'); if (m.stop) return Promise.resolve(true); } } }),
        feature('fc', { on: { messageCreate: () => { seen.push('c'); } } }), feature('fd', { on: { messageCreate: () => { seen.push('d'); } } }), feature('fe'),
    ], screens);
    try {
        reg.dispatch('manager', 'messageCreate', [{}]); assert.deepEqual(seen, ['a', 'b', 'c'], '기다릴 일이 없으면 그 자리에서 바로 끝나요');
        seen.length = 0; await reg.dispatch('manager', 'messageCreate', [{ stop: true }]); assert.deepEqual(seen, ['a', 'b']);
        seen.length = 0; await reg.dispatch('member', 'messageCreate', [{}]); assert.deepEqual(seen, ['d']);
        assert.deepEqual(reg.eventNames('manager'), ['messageCreate']);
        M.setMaintenance('manager', { enabled: true }); seen.length = 0;
        await reg.dispatch('manager', 'messageCreate', [{}]); assert.deepEqual(seen, [], '점검 중에는 쉬어요');
        await reg.dispatch('member', 'messageCreate', [{}]); assert.deepEqual(seen, ['d'], '다른 봇은 그대로예요');
    } finally { console.error = err; M.setMaintenance('manager', { reset: true }); }
});
test('이벤트: 메시지가 아니면 한 기능이 오래 걸려도 다른 기능이 바로 받아요', async () => {
    const seen = []; let go;
    const reg = makeRegistry([feature('fa', { on: { guildMemberAdd: () => new Promise(r => { go = r; }) } }), feature('fb', { on: { guildMemberAdd: () => { seen.push('b'); return true; } } }), feature('fc', { on: { guildMemberAdd: () => { seen.push('c'); } } }), feature('fd'), feature('fe')], screens);
    const done = reg.dispatch('manager', 'guildMemberAdd', [{}]); assert.deepEqual(seen, ['b', 'c']); go(true); await done;
});
test('타이머: 하나가 실패해도 이어 가고, 앞에 것이 안 끝났으면 겹쳐 돌리지 않아요', async () => {
    const seen = [], err = console.error; console.error = () => {}; let go;
    const reg = makeRegistry([feature('fa', { tick: async () => { throw new Error('x'); } }), feature('fb', { tick: () => { seen.push('b'); return new Promise(r => { go = r; }); } }), feature('fc'), feature('fd', { tick: (c, now) => { seen.push(now); } }), feature('fe')], screens);
    try { const one = reg.tick({}, 5); await new Promise(r => setImmediate(r)); await reg.tick({}, 6); assert.deepEqual(seen, ['b', 5, 6]); go(); await one; } finally { console.error = err; }
});
test('버튼·메뉴·자동 완성을 맡은 기능에 넘겨요', async () => {
    const { guild } = fakeGuild(), me = guild.members.cache.get('1'), got = [];
    const cmd = { data: { name: '검사명령' }, execute: async () => {}, autocomplete: async i => i.respond([{ name: '가', value: 'a' }]) };
    const menu = { data: { name: '검사 메뉴' }, execute: async () => { got.push('menu'); } };
    const reg = makeRegistry([feature('fa', { interact: async (i, p) => { got.push(p); } }), feature('fb', { commands: [cmd], menus: [menu] }), feature('fc'), feature('fd'), feature('fe')], screens);
    assert.equal(await reg.interact(fakeInteraction(guild, me, { customId: 'fa:ok:77' })), true); assert.deepEqual(got, [['ok', '77']]);
    assert.equal(await reg.interact(fakeInteraction(guild, me, { customId: 'tts:ok' })), false);
    const a = fakeInteraction(guild, me, { isAutocomplete: () => true, commandName: '검사명령', options: { _focus: 'x', x: '' } }); assert.equal(await reg.interact(a), true); assert.equal(a.last()[0].value, 'a');
    assert.equal(await reg.interact(fakeInteraction(guild, me, { isContextMenuCommand: () => true, commandName: '검사 메뉴' })), true); assert.equal(got[1], 'menu');
    M.setMaintenance('manager', { enabled: true });
    try { const i = fakeInteraction(guild, me, { isContextMenuCommand: () => true, commandName: '검사 메뉴' }); await reg.interact(i); assert.equal(got.length, 2); assert.match(i.last().embeds[0].title, /점검중입니다/); } finally { M.setMaintenance('manager', { reset: true }); }
});
test('웹 작업: 정보 보기와 저장, 등급이 화면과 같아요', async () => {
    const st = K.featureStore('kit-web', { enabled: K.F.toggle(false, '사용'), n: K.F.int(1, 1, 5, '수') }, () => ({}));
    const reg = makeRegistry([feature('fa', { store: st, sections: c => [{ kind: 'note', text: c.level }] }), feature('fb', { adminActions: { wipe: () => 1 } }), feature('fc'), feature('fd', { userActions: { play: c => c.userId }, actions: { open: () => 2 } }), feature('fe')], screens);
    const { guild } = fakeGuild('900000000000000013'), c = b => ({ guild, member: null, userId: '1', client: guild.client, level: 'admin', b });
    assert.deepEqual(await reg.actions['fa.info'](c({})), { sections: [{ kind: 'note', text: 'admin' }] });
    assert.deepEqual(await reg.actions['fa.save'](c({ n: 4, enabled: true })), { notes: [] }); assert.equal(st.settings(guild.id).n, 4);
    assert.deepEqual([reg.level['fa.info'], reg.level['fb.wipe'], reg.level['fd.info'], reg.level['fd.play'], reg.level['fd.open'], reg.level['fe.info']], ['manager', 'admin', 'user', 'user', 'manager', 'manager']);
    assert.deepEqual(reg.state(guild.id, { safety: true, fun: true }).map(s => [s.id, s.tabs.map(t => [t.id, t.on])]), [['sx', [['fa', true], ['fb', null], ['fc', null]]], ['sy', [['fd', null], ['fe', null]]]]);
    assert.deepEqual(reg.state(guild.id, {}).map(s => [s.id, s.tabs.map(t => t.id)]), [['sy', ['fd']]], '일반 멤버에게는 멤버용 탭만 보여요');
});

test('웹 작업: 설정 칸 이름이 action이어도 작업 이름과 섞이지 않아요', async () => {
    const st = K.featureStore('kit-v', { action: K.F.select('delete', { delete: '지우기', kick: '추방' }, '처리') }, () => ({})), { guild } = fakeGuild('900000000000000015');
    const reg = makeRegistry([feature('fa', { store: st }), feature('fb'), feature('fc'), feature('fd'), feature('fe')], screens);
    await reg.actions['fa.save']({ guild, member: null, userId: '1', client: guild.client, level: 'admin', b: { guildId: guild.id, action: 'fa.save', v: { action: 'kick' } } });
    assert.equal(st.settings(guild.id).action, 'kick');
});

// ── 진짜 기능들이 서로 맞는지 ──
test('목록표: 화면, 기능, 명령어, 대시보드 메뉴가 모두 맞아요', () => {
    const tabs = SCREENS.flatMap(s => s.tabs.map(t => t.id));
    assert.deepEqual(FEATURES.map(f => f.id).sort(), [...tabs].sort());
    assert.equal(new Set(tabs).size, tabs.length);
    const taken = 'me tts profanity dictionary exclude tv levels ranking recruit tier poll giveaway fun pet play confess momosetup autoDelete automod member warn welcome leave reactionRole verify logs ticket decor mtpl message embed announcement sticky updatenotice report raid stats note autorole form backup dev access rps'.split(' ');
    for (const t of tabs) assert.ok(!taken.includes(t), `${t}은(는) 이미 쓰는 이름이에요`);
    const listed = SCREENS.flatMap(s => s.commands ?? []), made = FEATURES.flatMap(f => (f.commands ?? []).map(c => c.data.name));
    assert.deepEqual([...made].sort(), [...listed].sort());
    const html = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8');
    for (const s of SCREENS) {
        assert.ok(html.includes(`['${s.id}','${s.name}','${s.level}']`), `대시보드 메뉴에 ${s.name}이(가) 없어요`);
        assert.equal(M.PAGE_FEATURE[s.id].feature, s.maint);
        assert.ok(M.MAINTENANCE_FEATURES[s.bot].some(f => f.id === s.maint));
        for (const c of s.commands ?? []) { assert.equal(COMMAND_BOT[c], s.bot); assert.deepEqual(M.featureForCommand(c), { role: s.bot, feature: s.maint }); }
        for (const t of s.tabs) { assert.equal(actionBot(t.id + '.info'), s.bot); assert.deepEqual(M.featureForAction(t.id + '.save'), { role: s.bot, feature: s.maint }); assert.deepEqual(M.featureForCustomId(t.id + ':x'), { role: s.bot, feature: s.maint }); assert.equal(FEATURE_TAB[t.id].screen, s.id); }
    }
});
test('명령어: 디스코드 한도(봇마다 100개, 하나에 8000자)를 넘지 않아요', () => {
    const { commands } = load('commands'), all = Object.values(commands).map(c => c.data.toJSON());
    Object.assign(process.env, { DISCORD_TOKEN: 'test', DISCORD_CLIENT_ID: '1' }); const { commandsFor } = load('deploy-commands'); for (const [role, split] of [['member', true], ['manager', true], ['member', false]]) { const n = commandsFor(role, split).length; assert.ok(n <= 100, `${role} 명령어가 ${n}개예요`); }
    assert.equal(new Set(all.map(c => c.name)).size, all.length);
    const size = o => (o.name?.length ?? 0) + (o.description?.length ?? 0) + (o.choices ?? []).reduce((n, c) => n + c.name.length + String(c.value).length, 0) + (o.options ?? []).reduce((n, x) => n + size(x), 0);
    for (const c of all) assert.ok(size(c) < 8000, `${c.name} 명령어가 너무 길어요(${size(c)}자)`);
    assert.ok(features.menus.filter(m => m.bot === 'manager').length + 3 <= 15);
});
test('모든 기능의 화면이 빈 서버에서도 열려요', async () => {
    const { guild } = fakeGuild('900000000000000014');
    for (const f of FEATURES) for (const level of ['user', 'manager', 'admin']) {
        const r = await features.actions[f.id + '.info']({ guild, member: guild.members.cache.get('1'), userId: '1', client: guild.client, level, b: {} });
        assert.ok(Array.isArray(r.sections) && r.sections.length, `${f.id} 화면이 비었어요`);
        assert.ok(JSON.stringify(r).length < 200_000);
        if (level !== 'user') assert.equal(r.sections[0].kind, 'intro', `${f.id} 화면은 설명으로 시작해요`);
    }
});
