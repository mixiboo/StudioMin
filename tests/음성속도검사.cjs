// TTS 빠르게: 다음 글 미리 만들기, 짧은 말 저장, 여러 서버 동시에 만들기
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
fs.mkdirSync('tmp', { recursive: true });
const dir = fs.mkdtempSync(path.resolve('tmp/studiomin-speed-'));
process.env.TTS_SETTINGS_FILE = path.join(dir, 'prefs.json');
process.env.TTS_ENGINE_FILE = path.join(dir, 'engine.json');
delete process.env.AZURE_SPEECH_KEY; delete process.env.AZURE_SPEECH_REGION;
const { EventEmitter } = require('node:events');
const { Collection } = require('discord.js');
const edge = require('msedge-tts');
const speech = require('../dist/services/speech');
const azure = require('../dist/services/azureSpeech');
const { TtsSession, sessions } = require('../dist/services/tts');
console.warn = () => {};

const tick = (ms = 20) => new Promise(resolve => setTimeout(resolve, ms));
/** 가짜 Edge 서버: 요청을 적어 두고, 대답은 검사에서 직접 보내요. */
let asked = [], sockets = 0, auto = true, failNext = [];
const proto = edge.MsEdgeTTS.prototype;
proto.setMetadata = async function () { if (!this.seen) { this.seen = true; sockets++; } };
proto.close = function () {};
proto.toStream = async function (text) {
    const call = { text, speaker: this };
    asked.push(call);
    const fail = failNext.shift();
    if (fail) throw new Error(fail);
    const ready = auto ? Promise.resolve() : new Promise(resolve => { call.answer = resolve; });
    return { audioStream: (async function* () { await ready; yield Buffer.from(`소리:${text}`); })() };
};
const texts = () => asked.map(c => c.text);
beforeEach(() => { asked = []; sockets = 0; auto = true; failNext = []; speech.closeSpeech(); speech.forgetSpeech(); });

test('여러 글을 동시에 만들되 한 번에 3개까지만 만듦', async () => {
    auto = false;
    const all = ['가', '나', '다', '라'].map(t => speech.synthesize(t));
    await tick();
    assert.deepEqual(texts(), ['가', '나', '다']);
    assert.equal(new Set(asked.map(c => c.speaker)).size, 3, '연결 하나를 둘이 같이 쓰면 안 돼요');
    asked[1].answer(); await tick();
    assert.deepEqual(texts(), ['가', '나', '다', '라']);
    assert.equal(sockets, 3, '비어 있는 연결은 다시 써요');
    asked.forEach(c => c.answer());
    assert.deepEqual((await Promise.all(all)).map(String), ['소리:가', '소리:나', '소리:다', '소리:라']);
});

test('지금 읽을 글이 미리 만드는 글보다 먼저', async () => {
    auto = false;
    const busy = ['가', '나', '다'].map(t => speech.synthesize(t));
    const later = { urgent: false, cancelled: false }, promoted = { urgent: false, cancelled: false }, dropped = { urgent: false, cancelled: false };
    const rest = [speech.synthesize('나중', undefined, 1, 0, true, later), speech.synthesize('취소', undefined, 1, 0, true, dropped),
        speech.synthesize('올림', undefined, 1, 0, true, promoted), speech.synthesize('급함')];
    const cancelled = assert.rejects(rest[1], /취소/);
    promoted.urgent = true; dropped.cancelled = true;
    await tick();
    for (let n = 0; n < 6; n++) { asked[n].answer(); await tick(5); }
    assert.deepEqual(texts().slice(3), ['올림', '급함', '나중']);
    await cancelled;
    await Promise.all([...busy, rest[0], rest[2], rest[3]]);
});

test('요청 제한(429) 뒤에는 잠시 한 번에 하나씩만 만듦', async () => {
    failNext = ['Unexpected server response: 429'];
    auto = false;
    const all = ['가', '나', '다', '라'].map(t => speech.synthesize(t));
    await tick();
    asked[1].answer(); asked[2].answer();
    await tick(200);
    assert.equal(asked.length, 3, '기다리는 동안에는 새로 부르지 않아요');
    await tick(3000);
    assert.deepEqual(texts().slice(3), ['가']);
    asked[3].answer(); await tick();
    assert.deepEqual(texts().slice(3), ['가', '라']);
    asked[4].answer();
    await Promise.all(all);
    speech.resetLimit();
});

test('자주 쓰는 짧은 말은 저장해 두고, 목소리나 빠르기가 다르면 새로 만듦', async () => {
    await speech.synthesize('ㅋㅋㅋ'); await speech.synthesize('ㅋㅋㅋ');
    assert.equal(asked.length, 1);
    await speech.synthesize('ㅋㅋㅋ', undefined, 1.5); await speech.synthesize('ㅋㅋㅋ', undefined, 1, 10); await speech.synthesize('ㅋㅋㅋ', '인준');
    assert.equal(asked.length, 4);
});

test('긴 글은 저장하지 않음', async () => {
    const long = '이것은 저장하지 않을 만큼 꽤 길게 쓴 글이에요';
    await speech.synthesize(long); await speech.synthesize(long);
    assert.equal(asked.length, 2);
});

test('한 시간 동안 안 쓴 말은 지움', async t => {
    await speech.synthesize('안녕');
    const now = Date.now();
    t.mock.method(Date, 'now', () => now + 61 * 60_000);
    await speech.synthesize('안녕');
    assert.equal(asked.length, 2);
});

test('실패한 음성은 저장하지 않음', async () => {
    failNext = ['끊김', '끊김', '끊김', '끊김'];
    await assert.rejects(speech.synthesize('안녕'), /끊김/);
    assert.equal(String(await speech.synthesize('안녕')), '소리:안녕');
});

test('똑같은 말이 한꺼번에 오면 한 번만 만들고, 하나가 취소돼도 나머지는 들음', async () => {
    auto = false;
    const a = { urgent: false, cancelled: false }, b = { urgent: false, cancelled: false };
    const busy = ['가', '나', '다'].map(t => speech.synthesize(t));
    const both = [speech.synthesize('ㅋㅋ', undefined, 1, 0, true, a), speech.synthesize('ㅋㅋ', undefined, 1, 0, true, b)];
    a.cancelled = true;
    await tick();
    asked.forEach(c => c.answer()); await tick();
    assert.deepEqual(texts().slice(3), ['ㅋㅋ']);
    asked[3].answer();
    await Promise.all([...busy, ...both]);
});

test('저장해 둔 Azure 음성은 글자 수를 쓰지 않고, 닫힌 서버에는 들려주지 않음', async () => {
    process.env.AZURE_SPEECH_KEY = 'k'; process.env.AZURE_SPEECH_REGION = 'koreacentral';
    const original = global.fetch; let calls = 0;
    global.fetch = async () => { calls++; return new Response('고급'); };
    try {
        const before = azure.engineStatus().azureChars;
        await Promise.all([speech.synthesize('안녕'), speech.synthesize('안녕')]);
        assert.equal(String(await speech.synthesize('안녕')), '고급');
        assert.equal(calls, 1);
        assert.equal(azure.engineStatus().azureChars - before, 2);
        assert.equal(String(await speech.synthesize('안녕', undefined, 1, 0, false)), '소리:안녕');
    } finally { global.fetch = original; delete process.env.AZURE_SPEECH_KEY; delete process.env.AZURE_SPEECH_REGION; }
});

function fakeSession(id) {
    const connection = new EventEmitter();
    connection.state = { status: 'ready' };
    connection.subscribe = () => {};
    connection.destroy = () => { connection.state.status = 'destroyed'; };
    const s = new TtsSession({ id, channels: { cache: new Collection() } }, connection, '음성방');
    sessions.set(id, s);
    s.played = [];
    s.playOnce = audio => { s.played.push(String(audio)); return new Promise(resolve => { s.finish = resolve; }); };
    return s;
}

test('읽는 동안 다음 두 글을 미리 만들어서 끝나자마자 이어 읽음', async () => {
    const s = fakeSession('미리');
    try {
        for (const t of ['하나', '둘', '셋', '넷']) s.enqueue(t, '채팅', '사용자');
        await tick();
        assert.deepEqual(s.played, ['소리:하나']);
        assert.deepEqual(texts(), ['하나', '둘', '셋']);
        auto = false; s.finish(); await tick();
        assert.deepEqual(s.played, ['소리:하나', '소리:둘']);
        assert.deepEqual(texts(), ['하나', '둘', '셋', '넷']);
        asked[3].answer();
    } finally { s.destroy(); }
});

test('읽는 중에 온 글도 바로 미리 만듦', async () => {
    const s = fakeSession('중간');
    try {
        s.enqueue('하나', '채팅', '사용자'); await tick();
        s.enqueue('둘', '채팅', '사용자'); await tick();
        assert.deepEqual(texts(), ['하나', '둘']);
    } finally { s.destroy(); }
});

test('멈추면 미리 만들려던 글을 취소하고 그 뒤 글은 정상으로 읽음', async () => {
    auto = false;
    const other = ['가', '나', '다'].map(t => speech.synthesize(t));
    const s = fakeSession('멈춤');
    try {
        for (const t of ['하나', '둘']) s.enqueue(t, '채팅', '사용자');
        s.stop();
        s.enqueue('새 글', '채팅', '사용자');
        await tick(); asked.forEach(c => c.answer()); auto = true; await tick();
        assert.deepEqual(texts(), ['가', '나', '다', '새 글']);
        assert.deepEqual(s.played, ['소리:새 글']);
        await Promise.all(other);
    } finally { s.destroy(); }
});

test('미리 만들기가 실패해도 그 글 차례가 오면 다시 만들어서 읽음', async () => {
    const original = speech.synthesize; let broken = true, tries = 0;
    speech.synthesize = async text => { if (text === '둘') { tries++; if (broken) throw new Error('잠깐 실패'); } return Buffer.from(text); };
    const s = fakeSession('재시도');
    try {
        for (const t of ['하나', '둘']) s.enqueue(t, '채팅', '사용자');
        await tick(); broken = false; s.enqueue('셋', '채팅', '사용자'); await tick();
        assert.equal(tries, 1, '차례가 오기 전에는 거듭 부르지 않아요');
        s.finish(); await tick();
        assert.deepEqual(s.played, ['하나', '둘']);
        assert.equal(s.warning, undefined);
    } finally { speech.synthesize = original; s.destroy(); }
});

test.after(() => speech.closeSpeech());
