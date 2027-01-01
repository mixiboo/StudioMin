const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { EventEmitter } = require('node:events');
const vm = require('node:vm');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'remote-'));
for (const [k, f] of Object.entries({ TTS_SETTINGS_FILE: 'prefs.json', PROFANITY_FILE: 'profanity.json', TTS_DICTIONARY_FILE: 'dict.json', TTS_OPTIONS_FILE: 'opts.json' })) process.env[k] = path.join(tmp, f);

const { Collection, ChannelType, PermissionFlagsBits } = require('discord.js');
// 실제 디스코드 음성 연결 대신, 바로 준비되는 가짜 연결을 써요.
const joins = [];
const voicePath = require.resolve('@discordjs/voice'), realVoice = require(voicePath);
require.cache[voicePath].exports = { ...realVoice, joinVoiceChannel: opt => {
    joins.push(opt.channelId);
    const c = new EventEmitter();
    c.state = { status: 'ready' };
    c.subscribe = () => {};
    c.destroy = () => { c.state.status = 'destroyed'; };
    return c;
} };
const speech = require('../dist/services/speech');
const tts = require('../dist/services/tts');
const remote = require('../dist/services/remoteSpeak');
const { setPronunciation, setExcluded } = require('../dist/services/ttsDictionary');
const { speakActions } = require('../dist/web/apiSpeak');
const { developerActions } = require('../dist/web/api');
const { CHANGELOG } = require('../dist/services/changelog');
console.warn = () => {}; console.log = () => {};

const P = PermissionFlagsBits;
const SET = { preset: '선히', speed: 1, pitch: 0, volume: 80, enabled: true, announce: false };
const ME = { id: '931818671972708402', name: '민준' };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, what) { for (let i = 0; i < 200; i++) { if (fn()) return; await wait(20); } assert.fail('시간 초과: ' + what); }

const spoken = [];
speech.synthesize = async (text, preset, speed, pitch) => { spoken.push({ text, preset, speed, pitch }); return Buffer.from(text); };
const heard = []; // 실제로 재생한 글 (다음 글은 미리 만들어 두니 만든 것과 달라요)
let hold = null; // 재생을 붙잡아 두는 장치
tts.TtsSession.prototype.playOnce = async function (audio) { heard.push(String(audio)); if (hold) await hold.promise; };
const holdPlay = () => { let release; hold = { promise: new Promise(r => { release = r; }) }; return () => { hold = null; release(); }; };

let seq = 0;
function guild(chs, extra = {}) {
    const id = String(700000 + ++seq);
    const channels = new Collection();
    const me = { id: '1', voice: { serverMute: false } };
    const g = { id, name: '서버' + seq, iconURL: () => null, voiceAdapterCreator: () => ({}), client: { user: { id: '1' } }, channels: { cache: channels }, members: { me, cache: new Collection(), fetch: async () => { throw new Error('없는 멤버'); } }, ...extra };
    chs.forEach(([cid, people, opt = {}], n) => {
        const members = new Collection();
        for (let i = 0; i < people; i++) members.set(cid + 'u' + i, { user: { bot: false } });
        const perms = opt.perms ?? [P.ViewChannel, P.Connect, P.Speak];
        channels.set(cid, { id: cid, name: cid, type: opt.type ?? ChannelType.GuildVoice, rawPosition: n, userLimit: opt.limit ?? 0, members, guild: g, permissionsFor: () => ({ has: p => [].concat(p).every(x => perms.includes(x)) }) });
    });
    return g;
}
const say = (g, ch, text, opt = {}) => remote.remoteSpeak(g, ch, ME, text, { settings: SET, ...opt });

beforeEach(() => { joins.length = 0; spoken.length = 0; heard.length = 0; hold = null; });

test('봇이 없던 음성채널에 들어가 말하고, 다 말하면 스스로 나와요', async () => {
    const g = guild([['일반', 2]]);
    const job = await say(g, '일반', '곧 갈게요', { settings: { ...SET, preset: '인준', speed: 1.5, pitch: 5 } });
    assert.deepEqual(joins, ['일반']);
    await until(() => !tts.sessions.has(g.id), '말하고 나가기');
    assert.deepEqual(spoken, [{ text: '곧 갈게요', preset: '인준', speed: 1.5, pitch: 5 }]);
    assert.equal(remote.recentJobs().find(j => j.id === job.id).status, 'done');
});

test('남아 있기를 켜면 말한 뒤에도 채널에 남아요', async () => {
    const g = guild([['일반', 1]]);
    const job = await say(g, '일반', '안녕', { stay: true });
    await until(() => remote.recentJobs().find(j => j.id === job.id).status === 'done', '말하기');
    await wait(900);
    assert.ok(tts.sessions.has(g.id));
    tts.sessions.get(g.id).destroy();
});

test('말하러 들어온 동안 누가 TTS를 쓰거나 입장을 누르면 나가지 않아요', async () => {
    for (const use of [(s) => s.enqueue('나도 말할래', '채팅', '222'), (_s, g) => tts.joinTts(g, '일반')]) {
        const g = guild([['일반', 1]]);
        const release = holdPlay();
        await say(g, '일반', '안녕');
        await use(tts.sessions.get(g.id), g);
        release();
        await until(() => !tts.sessions.get(g.id)?.current && !tts.sessions.get(g.id)?.queue.length, '다 읽기');
        await wait(900);
        assert.ok(tts.sessions.has(g.id), '다른 사람이 쓰는 중이라 남아 있어야 해요');
        tts.sessions.get(g.id).destroy();
    }
});

test('봇이 이미 그 채널에 있으면 다시 들어가지 않고 대기열 뒤에 말하고 남아요', async () => {
    const g = guild([['일반', 1]]);
    await tts.joinTts(g, '일반'); joins.length = 0;
    const job = await say(g, '일반', '안녕');
    assert.deepEqual(joins, []);
    await until(() => remote.recentJobs().find(j => j.id === job.id).status === 'done', '말하기');
    await wait(900);
    assert.ok(tts.sessions.has(g.id));
    tts.sessions.get(g.id).destroy();
});

test('봇이 다른 채널에 있으면 막고, 옮기기를 켜면 말하고 원래 채널로 돌아가요', async () => {
    const g = guild([['일반', 1], ['회의', 1]]);
    const s = await tts.joinTts(g, '일반'); s.textChannelId = '읽는채팅';
    await assert.rejects(say(g, '회의', '안녕'), /지금 일반 채널에 있어요/);
    assert.equal(tts.sessions.get(g.id), s, '막힌 요청은 원래 연결을 건드리지 않아요');
    joins.length = 0;
    await say(g, '회의', '안녕', { move: true });
    await until(() => tts.sessions.get(g.id)?.voiceChannelId === '일반', '돌아가기');
    assert.deepEqual(joins, ['회의', '일반']);
    assert.equal(tts.sessions.get(g.id).textChannelId, '읽는채팅');
    assert.equal(tts.sessions.get(g.id).visiting, false);
    tts.sessions.get(g.id).destroy();
});

test('다른 채널에서 읽는 중이면 옮기기를 켜도 끊지 않아요', async () => {
    const g = guild([['일반', 1], ['회의', 1]]);
    const s = await tts.joinTts(g, '일반');
    const release = holdPlay();
    s.enqueue('긴 글', '채팅', '222');
    await assert.rejects(say(g, '회의', '안녕', { move: true }), /읽고 있어요/);
    assert.equal(tts.sessions.get(g.id), s);
    release(); s.destroy();
});

test('들을 사람이 없거나 권한이 없거나 꽉 찬 채널은 들어가기 전에 막아요', async () => {
    const g = guild([['빈방', 0], ['권한없음', 1, { perms: [P.ViewChannel] }], ['꽉참', 2, { limit: 2 }], ['채팅', 1, { type: ChannelType.GuildText }]]);
    await assert.rejects(say(g, '빈방', '안녕'), /아무도 없어요/);
    await assert.rejects(say(g, '권한없음', '안녕'), /권한이 없어요/);
    await assert.rejects(say(g, '꽉참', '안녕'), /꽉 찼어요/);
    await assert.rejects(say(g, '채팅', '안녕'), /음성채널을 다시 골라/);
    await assert.rejects(say(g, '없는채널', '안녕'), /음성채널을 다시 골라/);
    assert.deepEqual(joins, []);
});

test('빈 글, 욕설, 읽기 제외는 들어가기 전에 막고 발음 사전은 적용해요', async () => {
    const g = guild([['일반', 1]]);
    await assert.rejects(say(g, '일반', '   '), /말할 내용/);
    await assert.rejects(say(g, '일반', '시발'), /욕설 필터/);
    setExcluded(g.id, ME.id, true);
    await assert.rejects(say(g, '일반', '안녕'), /읽기 제외/);
    setExcluded(g.id, ME.id, false);
    assert.deepEqual(joins, []);
    setPronunciation(g.id, 'ㅎㅇ', '하이');
    await say(g, '일반', 'ㅎㅇ 여러분', { intro: true });
    await until(() => !tts.sessions.has(g.id), '말하고 나가기');
    assert.equal(spoken[0].text, '민준 님의 말이에요. 하이 여러분');
    assert.equal(remote.recentJobs()[0].raw, 'ㅎㅇ 여러분');
});

test('봇이 서버에서 음소거돼 있으면 알려 주고 도로 나와요', async () => {
    const g = guild([['일반', 1]]); g.members.me.voice.serverMute = true;
    await assert.rejects(say(g, '일반', '안녕'), /음소거/);
    assert.ok(!tts.sessions.has(g.id));
    assert.deepEqual(spoken, []);
});

test('멈추면 그 말만 멈추고 다른 사람 글은 그대로 읽어요', async () => {
    const g = guild([['일반', 1]]);
    const s = await tts.joinTts(g, '일반');
    const release = holdPlay();
    s.enqueue('먼저 읽는 글', '채팅', '222');
    const a = await say(g, '일반', '취소할 말'), b = await say(g, '일반', '남길 말');
    assert.equal(s.queue.length, 2);
    remote.stopJob(a.id);
    assert.deepEqual(s.queue.map(x => x.text), ['남길 말']);
    assert.equal(remote.recentJobs().find(j => j.id === a.id).status, 'stopped');
    release();
    await until(() => remote.recentJobs().find(j => j.id === b.id).status === 'done', '남은 말');
    assert.deepEqual(heard, ['먼저 읽는 글', '남길 말']);
    assert.throws(() => remote.stopJob(b.id), /이미 끝난/);
    s.destroy();
});

test('말하는 중에 멈추거나 봇이 내보내지면 멈춤으로 남아요', async () => {
    const g = guild([['일반', 1]]);
    let release = holdPlay();
    const a = await say(g, '일반', '첫 번째');
    await until(() => remote.recentJobs().find(j => j.id === a.id).status === 'speaking', '말하는 중');
    remote.stopJob(a.id); release();
    await until(() => !tts.sessions.has(g.id), '멈추면 나가기');
    assert.equal(remote.recentJobs().find(j => j.id === a.id).status, 'stopped');

    release = holdPlay();
    const b = await say(g, '일반', '두 번째'), c = await say(g, '일반', '세 번째');
    tts.sessions.get(g.id).destroy(); release();
    await until(() => remote.recentJobs().filter(j => [b.id, c.id].includes(j.id)).every(j => j.status === 'stopped'), '내보내짐');
});

test('음성 만들기에 실패하면 실패로 남기고 나와요', async () => {
    const g = guild([['일반', 1]]), original = speech.synthesize;
    speech.synthesize = async () => { throw new Error('서비스 오류'); };
    try {
        const job = await say(g, '일반', '안녕');
        await until(() => !tts.sessions.has(g.id), '실패 뒤 나가기');
        assert.equal(remote.recentJobs().find(j => j.id === job.id).status, 'failed');
    } finally { speech.synthesize = original; }
});

test('말하는 사이 방이 비면 나가고, 옮겨 왔던 것이면 돌아가요', async () => {
    const g = guild([['일반', 1], ['회의', 1]]);
    await tts.joinTts(g, '일반');
    const release = holdPlay();
    await say(g, '회의', '안녕', { move: true });
    g.channels.cache.get('회의').members.clear();
    const state = { guild: g, id: '222', channelId: null, client: g.client };
    tts.checkVoiceMembers(state, state); release();
    await until(() => tts.sessions.get(g.id)?.voiceChannelId === '일반', '돌아가기');
    tts.sessions.get(g.id).destroy();
});

test('대시보드 작업: 개발자 전용이고, 봇이 있는 모든 서버와 채널을 돌려줘요', async () => {
    for (const k of ['dev.speak.info', 'dev.speak.send', 'dev.speak.stop']) assert.ok(developerActions.has(k) && speakActions[k], k);
    assert.ok(!CHANGELOG.some(e => /원격/.test(e.title + e.summary)), '개발자 전용 기능은 새 소식에 올리지 않아요');
    const quiet = guild([['빈방', 0]]), busy = guild([['일반', 3], ['글', 1, { type: ChannelType.GuildText }], ['꽉참', 2, { limit: 2 }]]);
    const client = { guilds: { cache: new Collection([[quiet.id, quiet], [busy.id, busy]]) }, users: { cache: new Collection([[ME.id, { globalName: '민준' }]]) } };
    const c = b => ({ client, guild: quiet, member: null, userId: ME.id, b });
    const info = speakActions['dev.speak.info'](c({}));
    assert.deepEqual(info.places.map(p => p.id), [busy.id, quiet.id], '사람이 많은 서버가 먼저예요');
    assert.deepEqual(info.places[0].channels.map(x => [x.id, x.people, x.block]), [['일반', 3, null], ['꽉참', 2, '자리가 꽉 찼어요']]);
    assert.ok(info.places.every(p => p.channels.every(x => !('members' in x))), '누가 있는지는 보내지 않아요');

    const body = { targetGuildId: busy.id, channelId: '일반', text: '전달할 말', preset: '선히', speed: 1, pitch: 0, volume: 80 };
    await assert.rejects(async () => speakActions['dev.speak.send'](c({ ...body, targetGuildId: '999999' })), /서버를 다시 골라/);
    await assert.rejects(async () => speakActions['dev.speak.send'](c({ ...body, preset: '없는목소리' })), /목소리/);
    await assert.rejects(async () => speakActions['dev.speak.send'](c({ ...body, speed: 9 })), /속도/);
    await assert.rejects(async () => speakActions['dev.speak.send'](c({ ...body, text: '가'.repeat(301) })), /300자/);
    assert.deepEqual(joins, []);
    const r = await speakActions['dev.speak.send'](c(body));
    assert.equal(r.job.channelName, '일반');
    const now = speakActions['dev.speak.info'](c({})).places[0];
    assert.deepEqual([now.botChannelId, now.visiting], ['일반', true]);
    await until(() => !tts.sessions.has(busy.id), '말하고 나가기');
    assert.equal(spoken[0].text, '전달할 말');
    assert.throws(() => speakActions['dev.speak.stop'](c({ id: 'x' })), /찾지 못했어요/);
});

// 대시보드(public/admin.html)에서 원격 말하기 부분만 떼어 가짜 화면에서 돌려요.
function speakCard(world, saved = {}) {
    const html = fs.readFileSync(path.join(__dirname, '../public/admin.html'), 'utf8');
    const code = html.split('// ── 개발자 설정: 원격 TTS 말하기')[1].split('\n// ── ')[0].replace(/^.*\n/, '');
    const els = {}, again = { dataset: {} };
    const $ = id => els[id] ??= { dataset: {}, focus() {}, querySelectorAll: s => s === '[data-again]' ? [again] : [] };
    const ctx = vm.createContext({
        $, esc: String, kst: String, toast() {}, setTimeout() {}, clearTimeout() {}, guildId: 'A',
        localStorage: { getItem: () => JSON.stringify(saved), setItem() {} }, G: { myTts: { settings: SET, presets: [] } },
        act: async () => ({ result: structuredClone(world) }),
    });
    vm.runInContext(code + '\nrsInit();rsBind()', ctx);
    return { $, again, form: () => vm.runInContext('rsForm', ctx), load: () => vm.runInContext('rsLoad()', ctx) };
}
const room = (id, people) => ({ id, name: id, people, block: people ? null : '지금 아무도 없어요' });
const place = (id, ...channels) => ({ id, name: id, people: 1, botChannelId: null, visiting: false, channels });

test('대시보드 화면: 고른 채널이 비거나 없어져도 다른 채널로 몰래 바꾸지 않아요', async () => {
    const world = { places: [place('A', room('일반', 3), room('게임방', 1)), place('B', room('빈방', 0), room('수다방', 2))], jobs: [{ id: 'j1', guildId: 'A', channelId: '게임방', raw: '우리끼리 할 말', status: 'done' }] };
    const card = speakCard(world, { g: 'A', c: '지난번에 쓴 방' }), { $, form } = card;
    await card.load();
    assert.equal(form().c, '일반', '처음 열 때는 사람이 많은 채널을 골라 줘요');

    $('rs_c').onchange({ target: { value: '게임방' } });
    $('rs_t').oninput({ target: { value: '우리끼리 할 말' } });
    world.places[0].channels[1] = room('게임방', 0);
    await card.load();
    assert.equal(form().c, '게임방', '방이 비어도 고른 채널은 그대로예요');
    assert.match($('rs_hint').textContent, /말할 수 없어요. 지금 아무도 없어요/);

    form().c = '일반'; card.again.dataset.again = 'j1'; card.again.onclick();
    assert.equal(form().c, '게임방', '다시 쓰기도 그때 말한 채널로만 채워요');

    world.places[0].channels.pop();
    await card.load();
    assert.equal(form().c, '', '채널이 없어지면 다시 고르게 해요');
    assert.equal($('rs_go').disabled, true);
    assert.match($('rs_hint').textContent, /골라 주세요/);

    $('rs_g').onchange({ target: { value: 'B' } });
    assert.equal(form().c, '수다방', '서버를 바꾸면 말할 수 있는 채널을 골라 줘요');
});
