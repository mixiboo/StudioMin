'use strict';
// 봇에 권한이 모자랄 때 조용히 멈추거나 이유 없는 오류를 보이지 않고, 필요한 권한을 알려 주는지 검사해요.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { tempData, fakeGuild, load, root, P } = require('./도우미/가짜서버.cjs');
tempData('봇권한안내');
const { PermissionsBitField } = require('discord.js');
const B = load('utils/botPerms');
const LOW = P.ViewChannel | P.SendMessages;

// 심사처럼 채널 보기와 메시지 보내기만 있는 봇이 명령어를 받은 모습이에요.
function run(name, sub, opts = [], perms = LOW) {
    const { guild } = fakeGuild('930000000000000001'), ch = guild.channel('c-1', '일반');
    guild.members.me = { id: 'bot', guild, permissions: new PermissionsBitField(perms) };
    ch.permissionsFor = () => new PermissionsBitField(perms);
    const data = opts.map(o => ({ name: o, channel: { id: 'c-1' } }));
    return B.permProblem({ commandName: name, guild, appPermissions: new PermissionsBitField(perms), options: { getSubcommand: () => sub, data: sub ? [{ name: sub, options: data }] : data } });
}

test('최소 권한만 있으면 무엇이 더 필요한지 알려 줘요', () => {
    assert.match(run('킥', null), /멤버 추방/); assert.match(run('밴', null), /멤버 차단/); assert.match(run('타임아웃', '걸기'), /멤버 타임아웃/);
    assert.match(run('메시지삭제', null), /메시지 관리/); assert.match(run('반응역할추가', null), /역할 관리[\s\S]*반응 추가하기/);
    assert.match(run('환영설정', null, ['채널']), /<#c-1>: '링크 첨부\(임베드\)'/); assert.match(run('티켓-설정', null, ['패널-채널', '로그-채널']), /채널 관리[\s\S]*임베드/);
    assert.match(run('게임', '끝말잇기'), /이 채널: '링크 첨부/); assert.match(run('추첨', '시작', ['채널']), /<#c-1>: .*반응 추가하기/); assert.doesNotMatch(run('추첨', '시작', ['채널']), /이 채널/);
});
test('권한이 있거나 필요 없는 명령어는 막지 않아요', () => {
    const all = new PermissionsBitField(PermissionsBitField.All).bitfield;
    for (const [n, s, o] of [['킥', null], ['환영설정', null, ['채널']], ['추첨', '시작', ['채널']], ['게임', '끝말잇기']]) assert.equal(run(n, s, o, all), null, n);
    for (const [n, s, o] of [['도움말', null], ['레벨', null], ['펫', '보기'], ['게임', '가위바위보'], ['로그-설정', '제외채널', ['채널']], ['자동삭제', '해제', ['채널']]]) assert.equal(run(n, s, o), null, n);
});
test('적어 둔 명령어와 하위 명령어가 실제로 있어요', () => {
    const src = fs.readFileSync(path.join(root, 'src/utils/botPerms.ts'), 'utf8'), part = src.slice(src.indexOf('const NEEDS'), src.indexOf('const TEXT'));
    const keys = [...part.matchAll(/'([가-힣][^']*)'/g)].map(m => m[1]), have = new Set();
    for (const c of Object.values(load('commands').commands)) { const j = c.data.toJSON(); have.add(j.name); for (const o of j.options ?? []) if (o.type <= 2) have.add(`${j.name} ${o.name}`); }
    assert.ok(keys.length > 20); for (const k of keys) assert.ok(have.has(k), k);
});
test('디스코드가 거절하면 하려던 일로 필요한 권한을 알려 줘요', () => {
    const no = (method, url, json, code = 50013) => B.whyFailed(Object.assign(new Error('Missing Permissions'), { code, method, url: 'https://discord.com/api/v10' + url, requestBody: { json } }));
    for (const [args, want] of [
        [['PUT', '/guilds/1/bans/2'], /멤버 차단/], [['DELETE', '/guilds/1/members/2'], /멤버 추방.*위에 있어야/], [['PATCH', '/guilds/1/members/2', { communication_disabled_until: 'x' }], /타임아웃/],
        [['PUT', '/guilds/1/members/2/roles/3'], /역할 관리/], [['POST', '/guilds/1/channels', {}], /채널 관리/], [['POST', '/channels/1/messages', {}], /메시지 보내기/],
        [['POST', '/channels/1/messages', {}, 50001], /채널 보기/], [['POST', '/channels/1/messages/bulk-delete'], /메시지 관리/], [['PUT', '/channels/1/messages/2/reactions/x/@me'], /반응 추가하기/], [['GET', '/뭔지모름'], /봇 역할의 권한/],
    ]) assert.match(no(...args), want, args.join(' '));
});
test('우리가 쓴 안내는 그대로, 모르는 영어 오류는 보여 주지 않아요', () => {
    assert.equal(B.whyFailed(new Error('봇에 연결 권한을 주세요.')), '봇에 연결 권한을 주세요.');
    const log = console.error; console.error = () => {}; try { assert.equal(B.whyFailed(new TypeError('x is undefined'), '실패했어요.'), '실패했어요.'); } finally { console.error = log; }
    const files = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(f => f.isDirectory() ? files(path.join(d, f.name)) : [path.join(d, f.name)]);
    for (const f of files(path.join(root, 'src/commands'))) assert.doesNotMatch(fs.readFileSync(f, 'utf8').replace(/console\..*/g, ''), /(e|err|error) instanceof Error \? \1\.message/, `${path.basename(f)}: whyFailed를 써 주세요`);
});
