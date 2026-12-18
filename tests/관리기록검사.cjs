const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const os = require('node:os');
process.env.MOD_ACTIVITY_FILE = path.join(os.tmpdir(), `mod-activity-${process.pid}.json`);
const root = path.resolve(__dirname, '..');
const { EmbedBuilder } = require('discord.js');
const M = require(path.join(root, 'dist/services/modActivity'));

const guild = { id: '900', members: { cache: new Map([['1', { displayName: '달토끼' }]]) }, roles: { cache: new Map() }, channels: { cache: new Map([['5', { name: '자유' }]]) } };

test('관리 행동만 최근 기록에 남기고 멘션을 이름으로 바꿔요', () => {
    M.recordMod(guild, 'memberJoin', new EmbedBuilder().setTitle('입장'));
    M.recordMod(guild, 'memberWarn', new EmbedBuilder().setTitle('경고').addFields({ name: '대상', value: '<@1>' }, { name: '채널', value: '<#5>' }), 1000);
    const list = M.recentMod('900');
    assert.equal(list.length, 1);
    assert.equal(list[0].label, '경고');
    assert.match(list[0].text, /@달토끼/);
    assert.match(list[0].text, /#자유/);
});

test('서버마다 30개까지만 남겨요', () => {
    for (let i = 0; i < 40; i++) M.recordMod(guild, 'memberTimeout', new EmbedBuilder().setTitle('타임아웃 ' + i), 2000 + i);
    assert.equal(M.recentMod('900', 100).length, 30);
    assert.match(M.recentMod('900', 1)[0].text, /타임아웃 39/);
});
