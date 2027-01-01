const { test } = require('node:test');
const fs=require('node:fs'),path=require('node:path');
fs.mkdirSync('tmp',{recursive:true});process.env.TTS_SETTINGS_FILE=path.join(fs.mkdtempSync(path.resolve('tmp/studiomin-stable-')),'prefs.json');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { Collection } = require('discord.js');
const edge = require('msedge-tts');
const speech = require('../dist/services/speech');
const prefs = require('../dist/services/ttsSettings');
const { TtsSession, sessions, readAutomatic } = require('../dist/services/tts');
const quiet = console.warn; console.warn = () => {};

function fakeSession(id) {
    const connection = new EventEmitter();
    connection.state = { status: 'ready' };
    connection.subscribe = () => {};
    connection.destroy = () => { connection.state.status = 'destroyed'; };
    const s = new TtsSession({ id, channels: { cache: new Collection() } }, connection, '음성방');
    sessions.set(id, s);
    return s;
}
const tick = () => new Promise(resolve => setTimeout(resolve, 20));

test('음성 생성이 한 번 끊겨도 새 연결로 다시 시도해 성공', async () => {
    const proto = edge.MsEdgeTTS.prototype;
    const saved = { setMetadata: proto.setMetadata, toStream: proto.toStream, close: proto.close };
    let calls = 0;
    proto.setMetadata = async function () {};
    proto.toStream = async function () {
        calls++;
        if (calls === 1) throw new Error('연결 끊김');
        return { audioStream: (async function* () { yield Buffer.from('소리'); })() };
    };
    proto.close = function () {};
    try {
        const audio = await speech.synthesize('안녕', '선히');
        assert.equal(audio.toString(), '소리');
        assert.equal(calls, 2);
    } finally { Object.assign(proto, saved); speech.closeSpeech(); }
});

test('요청 제한(429)을 받으면 잠시 기다렸다가 다시 시도해 성공', async () => {
    const proto = edge.MsEdgeTTS.prototype;
    const saved = { setMetadata: proto.setMetadata, toStream: proto.toStream, close: proto.close };
    let calls = 0;
    proto.setMetadata = async function () {};
    proto.toStream = async function () {
        calls++;
        if (calls === 1) throw new Error('Unexpected server response: 429');
        return { audioStream: (async function* () { yield Buffer.from('소리'); })() };
    };
    proto.close = function () {};
    const started = Date.now();
    try {
        const audio = await speech.synthesize('반가워요', '선히');
        assert.equal(audio.toString(), '소리');
        assert.equal(calls, 2);
        assert.ok(Date.now() - started >= 2900);
    } finally { Object.assign(proto, saved); speech.closeSpeech(); }
});

test('재생이 한 번 실패해도 같은 음성으로 다시 재생하고 경고를 띄우지 않음', async () => {
    const original = speech.synthesize;
    speech.synthesize = async () => Buffer.from('음성');
    const s = fakeSession('재생재시도');
    let plays = 0;
    s.playOnce = async () => { plays++; if (plays === 1) throw new Error('재생 시작 시간 초과'); };
    try {
        s.enqueue('안녕하세요', '채팅', '사용자');
        await tick();
        assert.equal(plays, 2);
        assert.equal(s.warning, undefined);
    } finally { speech.synthesize = original; s.destroy(); }
});

test('두 번 다 실패하면 전용 채널 패널에 실패 단계를 표시', async () => {
    const original = speech.synthesize;
    speech.synthesize = async () => { throw new Error('서비스 오류'); };
    prefs.setPanel('생성실패', { channelId: '채팅', automatic: true, showText: true });
    const s = fakeSession('생성실패');
    try {
        s.enqueue('안녕하세요', '채팅', '사용자');
        await tick();
        assert.match(s.warning, /음성 생성에 실패/);
    } finally { speech.synthesize = original; s.destroy(); }
});

test('전용 채널에 글을 쓰면 음성방에 있는 작성자를 따라 자동 입장을 시도', async () => {
    prefs.setPanel('자동입장', { channelId: '채팅', automatic: true, showText: true });
    const replies = [];
    const voice = { id: '음성방', type: 2, permissionsFor: () => ({ has: () => false }) };
    const msg = {
        guild: { id: '자동입장', members: { fetch: async () => ({ voice: { channel: voice, channelId: '음성방' } }), fetchMe: async () => ({}) } },
        guildId: '자동입장', author: { id: '사람', bot: false }, channelId: '채팅', content: '안녕',
        reply: async o => { replies.push(o.content); return { delete: async () => {} }; },
    };
    await readAutomatic(msg);
    assert.equal(replies.length, 1);
    assert.match(replies[0], /권한/);
    // 다른 채널의 글이나 음성방에 없는 사람은 입장하지 않음
    msg.channelId = '다른채팅'; await readAutomatic(msg);
    msg.channelId = '채팅'; msg.author.id = '다른사람'; msg.guild.members.fetch = async () => ({ voice: { channel: null } }); await readAutomatic(msg);
    assert.equal(replies.length, 1);
    // 자동 읽기가 꺼져 있으면 입장하지 않음
    prefs.setPanel('자동입장', { channelId: '채팅', automatic: false, showText: true });
    msg.author.id = '세번째'; msg.guild.members.fetch = async () => ({ voice: { channel: voice, channelId: '음성방' } }); await readAutomatic(msg);
    assert.equal(replies.length, 1);
});

test.after(() => { console.warn = quiet; });
