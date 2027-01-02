const { test } = require('node:test');
const assert = require('node:assert/strict');
process.env.DISCORD_TOKEN ||= 'test'; process.env.DISCORD_CLIENT_ID ||= '1';
const { COMMAND_BOT, actionBot, withGa, BOT_NAMES, guildIdOf, setBots, handles, botFor } = require('../dist/bots');
const { commands } = require('../dist/commands');
const { commandsFor } = require('../dist/deploy-commands');
const { actions } = require('../dist/web/api');

test('모든 명령어가 어느 봇 것인지 정해져 있어요', () => {
    for (const c of Object.values(commands)) assert.ok(COMMAND_BOT[c.data.name], `${c.data.name} 명령어의 봇이 정해지지 않았어요`);
});

test('나누면 두 봇 명령어가 겹치지 않고(핑·대시보드·가이드·도움말·약관·추천·문의·상태 빼고) 모두 들어가요', () => {
    const m = commandsFor('member', true).map(c => c.data.name), g = commandsFor('manager', true).map(c => c.data.name);
    const both = m.filter(n => g.includes(n)).sort();
    assert.deepEqual(both, ['가이드', '대시보드', '도움말', '문의', '상태', '약관', '추천', '핑']);
    assert.equal(new Set([...m, ...g]).size, Object.keys(commands).length);
    assert.ok(m.includes('음성') && m.includes('음성방') && m.includes('티어'));
    assert.ok(g.includes('로그-설정') && g.includes('티켓-설정') && g.includes('꾸미기') && g.includes('관리템플릿'));
});

test('관리봇이 없으면 민쭌봇이 명령어를 전부 가져요(디스코드 한도 100개까지)', () => {
    assert.equal(commandsFor('member', false).length, Math.min(100, Object.keys(commands).length));
    assert.equal(commandsFor('manager', false).length, 0);
});

test('웹 작업도 맡은 봇으로 나뉘어요', () => {
    assert.equal(actionBot('logs.channel'), 'manager');
    assert.equal(actionBot('ticket.setup'), 'manager');
    assert.equal(actionBot('decor.embed.send'), 'manager');
    assert.equal(actionBot('recruit.panel'), 'member');
    assert.equal(actionBot('momosetup.apply'), 'member');
    assert.equal(actionBot('me.tts.set'), 'member');
    for (const a of Object.keys(actions)) assert.ok(['member', 'manager'].includes(actionBot(a)));
});

test('이름 뒤 이/가를 받침에 맞춰요', () => {
    assert.equal(withGa('민쭌봇'), '민쭌봇이');
    assert.equal(withGa('민쭌이'), '민쭌이가');
    assert.equal(BOT_NAMES.member, '민쭌봇');
    assert.equal(BOT_NAMES.manager, '만준봇');
});

test('이벤트는 서버에 관리봇이 있으면 관리봇만, 없으면 민쭌봇이 처리해요', () => {
    const mk = (ids, ready = true) => ({ isReady: () => ready, guilds: { cache: new Map(ids.map(i => [i, { id: i }])) }, channels: { cache: new Map() } });
    const main = mk(['A', 'B']), mgr = mk(['A']);
    setBots(main, mgr);
    assert.equal(guildIdOf([{ guildId: 'A' }]), 'A');
    assert.equal(guildIdOf([{ message: { guildId: 'B' } }, {}]), 'B');
    assert.equal(handles(mgr, 'manager', 'A'), true);
    assert.equal(handles(main, 'manager', 'A'), false);
    assert.equal(handles(main, 'manager', 'B'), true);
    assert.equal(handles(mgr, 'manager', 'B'), false);
    assert.equal(handles(main, 'member', 'A'), true);
    assert.equal(handles(mgr, 'member', 'A'), false);
    assert.equal(botFor('manager', 'A'), mgr);
    // 관리봇 연결이 끊기면 민쭌봇이 대신해요.
    const off = mk(['A'], false); setBots(main, off);
    assert.equal(botFor('manager', 'A'), main);
    // 관리봇 토큰이 없을 때
    setBots(main, null);
    assert.equal(handles(main, 'manager', 'A'), true);
});
