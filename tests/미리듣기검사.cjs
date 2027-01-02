// 미리듣기: 대시보드에서 바로 듣는 소리와 디스코드의 미리듣기 버튼
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
fs.mkdirSync('tmp', { recursive: true });
const dir = fs.mkdtempSync(path.resolve('tmp/studiomin-hear-'));
process.env.TTS_SETTINGS_FILE = path.join(dir, 'prefs.json');
delete process.env.AZURE_SPEECH_KEY;
const edge = require('msedge-tts'), speech = require('../dist/services/speech');
const { actions, actionLevel } = require('../dist/web/api');
const { presets, personal } = require('../dist/services/ttsSettings'), { sessions } = require('../dist/services/tts');
const panel = require('../dist/services/ttsPanel'), ttsCommand = require('../dist/commands/tts');
// 0.5초 동안 울리는 440Hz 소리(WebM Opus). 실제 음성 서비스가 보내는 것과 같은 모양이에요.
const WEBM = Buffer.from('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' +
    'xPCBAw==', 'base64');
let asked = [], wait = null, answer = WEBM;
edge.MsEdgeTTS.prototype.setMetadata = async () => {};
edge.MsEdgeTTS.prototype.close = () => {};
edge.MsEdgeTTS.prototype.toStream = async text => { asked.push(text); return { audioStream: (async function* () { await wait; yield answer; })() }; };
beforeEach(() => { asked = []; wait = null; answer = WEBM; speech.forgetSpeech(); });
const listen = (preset, userId = 'u', more = {}) => actions['me.tts.listen']({ guild: { id: 'g' }, userId, b: { preset, ...more } });

test('듣기는 음성 채널 없이 정해진 문장을 소리 파일로 돌려줌', async () => {
    assert.equal(actionLevel['me.tts.listen'], 'user');
    for (const id of [presets[0].id, presets.find(p => p.label.startsWith('변신')).id, presets.find(p => p.label.startsWith('로봇')).id]) {
        const wav = Buffer.from((await listen(id)).wav, 'base64');
        assert.equal(wav.toString('latin1', 0, 4) + wav.toString('latin1', 8, 12), 'RIFFWAVE');
        assert.equal(wav.readUInt32LE(40), wav.length - 44);
        const seconds = (wav.length - 44) / 48000; assert.ok(seconds > 0.4 && seconds < 2.5, `${id} ${seconds}초`);
        let peak = 0; for (let n = 44; n < wav.length; n += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(n))); assert.ok(peak > 500, `${id} 소리 크기 ${peak}`);
    }
    assert.deepEqual([...new Set(asked)], ['안녕하세요 tts 테스트 중입니다']);
});
test('한 사람이 한꺼번에 여러 개를 만들지 못하고, 다른 사람은 기다리지 않음', async () => {
    let go; wait = new Promise(r => { go = r; });
    const first = listen(presets[0].id); await assert.rejects(listen(presets[1].id), /준비하고/);
    const other = listen(presets[1].id, 'v'); go(); await Promise.all([first, other]);
    await listen(presets[1].id);
});
test('없는 목소리와 망가진 소리는 쉬운 말로 알려 주고, 다시 누를 수 있음', async () => {
    await assert.rejects(listen('없는목소리'), /다시 골라/);
    answer = Buffer.from('망가진 소리');
    await assert.rejects(listen(presets[0].id), /잠시 뒤/);
    speech.forgetSpeech(); answer = WEBM; assert.ok((await listen(presets[0].id)).wav);
});
test('/음성 목소리로 고르면 미리듣기 버튼이 붙고, 어느 채널에서나 눌러짐', async () => {
    let said; await ttsCommand.execute({ deferReply: async () => {}, editReply: async x => { said = x; }, guild: { id: 'g' }, guildId: 'g', user: { id: 'u' }, options: { getSubcommand: () => '목소리', getString: () => presets[0].id } });
    const id = said.components[0].toJSON().components[0].custom_id; assert.equal(id, 'tts:sample');
    const press = async customId => { let out; const i = { isAutocomplete: () => false, isButton: () => true, isStringSelectMenu: () => false, isModalSubmit: () => false, isRepliable: () => true, customId, channelId: 'c', user: { id: 'u' }, guildId: 'g',
        guild: { id: 'g', members: { fetch: async () => ({ voice: {} }) } }, deferReply: async () => { i.deferred = true; }, reply: async x => { out = x; }, editReply: async x => { out = x; } }; await panel.handleTtsPanel(i); return out.content; };
    assert.match(await press(id), /음성 채널/); assert.match(await press('tts:skip'), /전용 채널/);
});
test('저장하지 않은 값으로도 듣고, 내 설정은 바뀌지 않음', async () => {
    const before = JSON.stringify(personal('g', 'x'));
    const plain = (await listen(presets[0].id, 'x')).wav, deep = (await listen(presets[0].id, 'x', { speed: 1.5, pitch: 10, shift: -6, effect: 'bath', effectAmount: 80, bass: 3, treble: -2, ending: '냥' })).wav;
    assert.notEqual(plain, deep); assert.deepEqual(asked, ['안녕하세요 tts 테스트 중입니다', '안녕하세요 tts 테스트 중입니다냥']);
    assert.equal(JSON.stringify(personal('g', 'x')), before);
    await assert.rejects(listen(presets[0].id, 'x', { speed: 9 }), /속도/); await assert.rejects(listen(presets[0].id, 'x', { ending: '<b>' }), /말끝/);
});
test('디스코드에서 미리듣기를 누르면 웹 대시보드에서도 들을 수 있다고 알려 줌', async () => {
    const press = async voice => { let out; const i = { isButton: () => true, isStringSelectMenu: () => false, isModalSubmit: () => false, isRepliable: () => true, customId: 'tts:sample', channelId: 'c', user: { id: 'u' }, guildId: '700001',
        guild: { id: '700001', members: { fetch: async () => ({ voice }) } }, deferReply: async () => { i.deferred = true; }, editReply: async x => { out = x; } }; await panel.handleTtsPanel(i); return out; };
    process.env.PUBLIC_DASHBOARD_URL = 'https://example.com';
    try {
        const no = await press({}); assert.match(no.content, /음성 채널에 들어가주세요.*\n웹 대시보드에서는/s);
        assert.equal(no.components[0].toJSON().components[0].url, 'https://example.com/admin?guild=700001#mytts');
        const said = []; sessions.set('700001', { voiceChannelId: 'v', enqueue: t => said.push(t) });
        const yes = await press({ channel: { id: 'v', type: 2 } }); assert.match(yes.content, /대기열에 추가.*\n웹 대시보드에서는/s); assert.deepEqual(said, ['안녕하세요 tts 테스트 중입니다']);
    } finally { sessions.delete('700001'); delete process.env.PUBLIC_DASHBOARD_URL; }
    assert.doesNotMatch((await press({})).content, /웹 대시보드/);
});
