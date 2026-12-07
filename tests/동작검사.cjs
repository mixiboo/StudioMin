const { test } = require('node:test');
const fs=require('node:fs'),path=require('node:path');
fs.mkdirSync('tmp',{recursive:true});process.env.TTS_SETTINGS_FILE=path.join(fs.mkdtempSync(path.resolve('tmp/studiomin-queue-')),'prefs.json');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { Collection, PermissionFlagsBits } = require('discord.js');
const speech = require('../dist/services/speech');
const { TtsSession, sessions, readAutomatic, checkVoiceMembers } = require('../dist/services/tts');
const { commands } = require('../dist/commands');

test('모든 명령어를 직렬화하고 한국어 기본 이름과 설명을 확인', () => {
    const definitions = Object.values(commands).map(c => c.data.toJSON());
    assert.equal(new Set(definitions.map(d => d.name)).size, definitions.length);
    function inspect(d) {
        assert.match(d.name, /[가-힣]/, d.name);
        assert.match(d.description, /[가-힣]/, d.description);
        for (const o of d.options || []) inspect(o);
    }
    definitions.forEach(inspect);
    assert.ok(definitions.find(d => d.name === '음성'));
});

test('링크와 멘션 제거, 코드 블록 정리, 300자 제한 및 XML 삽입 방지', () => {
    assert.equal(speech.cleanText('안녕 <@123> https://example.com ```비밀 코드```'), '안녕 링크 코드 블록');
    assert.equal(speech.cleanText('가'.repeat(400)).length, 300);
    assert.equal(speech.escapeXml('<voice>&"\''), '&lt;voice&gt;&amp;&quot;&apos;');
});

function fakeSession() {
    const connection = new EventEmitter();
    connection.state = { status: 'ready' };
    connection.subscribe = () => {};
    connection.destroy = () => { connection.state.status = 'destroyed'; };
    const guild = { id: '테스트', channels: { cache: new Collection() } };
    const s = new TtsSession(guild, connection, '음성방');
    sessions.set(guild.id, s);
    return s;
}

test('같은 사용자도 0초 간격으로 접수하며 20개 대기열 제한과 중지·퇴장 정리', () => {
    const s = fakeSession();
    s.working = true;
    try {
        s.enqueue('안녕', '채팅', '사용자');
        s.enqueue('다시', '채팅', '사용자');
        assert.equal(s.queue.length,2);
        for (let n = 0; n < 18; n++) s.enqueue('글', '채팅', String(n));
        assert.throws(() => s.enqueue('초과', '채팅', '초과'), /가득/);
        s.stop();
        assert.equal(s.queue.length, 0);
        s.destroy();
        assert.equal(sessions.has('테스트'), false);
        assert.equal(s.connection.state.status, 'destroyed');
        assert.throws(() => s.enqueue('글', '채팅', '새사용자'), /종료/);
    } finally { s.destroy(); }
});

test('음성 생성 도중 중지하면 늦게 도착한 음성을 재생하지 않음', async () => {
    const original = speech.synthesize;
    let finish;
    speech.synthesize = () => new Promise(resolve => { finish = resolve; });
    const s = fakeSession();
    let played = false;
    s.player.play = () => { played = true; };
    try {
        s.enqueue('음성 생성 중', '채팅', '사용자');
        s.stop();
        finish(Buffer.from('취소된 음성'));
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(played, false);
        assert.equal(s.working, false);
    } finally { speech.synthesize = original; s.destroy(); }
});

test('자동 읽기는 같은 채팅방·같은 음성방의 일반 사용자만 허용', async () => {
    const s = fakeSession(); s.working = true; s.textChannelId = '채팅';
    const msg = { guild: { id:'테스트', members:{fetch:async()=>({voice:{channelId:'다른방'}})} }, author:{id:'사용자',bot:false},channelId:'채팅',content:'안녕' };
    try {
        await readAutomatic(msg); assert.equal(s.queue.length, 0);
        msg.guild.members.fetch = async()=>({voice:{channelId:'음성방'}});
        msg.author.bot=true; await readAutomatic(msg); assert.equal(s.queue.length, 0);
        msg.author.bot=false; await readAutomatic(msg); assert.equal(s.queue.length, 1);
        checkVoiceMembers({}, {guild:s.guild,id:'봇',client:{user:{id:'봇'}},channelId:null});
        assert.equal(sessions.has('테스트'),false);
    } finally { s.destroy(); }
});

test('핑은 Discord 응답을 실제로 보냄', async () => {
    let reply;
    await commands.ping.execute({client:{ws:{ping:42}},reply:async v=>{reply=v;}});
    assert.match(reply.content,/42ms/);
});

test('자동읽기는 채널 관리 권한 없이 활성화되지 않음', async () => {
    const s=fakeSession(); let reply;
    const i={deferReply:async()=>{},editReply:async value=>{reply=value;},guild:{id:'테스트',members:{fetch:async()=>({voice:{channel:{id:'음성방',type:2}}})}},user:{id:'사용자'},options:{getSubcommand:()=> '자동읽기',getBoolean:()=>true},channel:{permissionsFor:()=>({has:()=>false})}};
    try { await commands.tts.execute(i); assert.match(reply,/채널 관리 권한/); assert.equal(s.textChannelId,undefined); }
    finally { s.destroy(); }
});
