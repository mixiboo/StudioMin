const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
fs.mkdirSync('tmp', { recursive: true });
process.env.TTS_SETTINGS_FILE = path.join(fs.mkdtempSync(path.resolve('tmp/studiomin-music-')), 'prefs.json');
const { Collection } = require('discord.js');
const spotify = require('../dist/services/music/spotify');
const ytdlp = require('../dist/services/music/ytdlp');
const music = require('../dist/services/music/player');
const panel = require('../dist/services/music/panel');
const { TtsSession, sessions, checkVoiceMembers } = require('../dist/services/tts');

test('스포티파이 링크 종류와 ID 읽기', () => {
    assert.deepEqual(spotify.parseSpotify('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=abc'), { kind: 'track', id: '4cOdK2wGLETKBW3PvgPWqT' });
    assert.deepEqual(spotify.parseSpotify('https://open.spotify.com/intl-ko/album/4aawyAB9vmqN3uQ7FjRGTy'), { kind: 'album', id: '4aawyAB9vmqN3uQ7FjRGTy' });
    assert.deepEqual(spotify.parseSpotify('spotify:playlist:37i9dQZF1DXcBWIGoYBM5M'), { kind: 'playlist', id: '37i9dQZF1DXcBWIGoYBM5M' });
    assert.equal(spotify.parseSpotify('https://open.spotify.com/artist/abc'), undefined);
    assert.ok(spotify.isSpotifyLink('https://spotify.link/xyz'));
    assert.ok(!spotify.isSpotifyLink('아이유 좋은날'));
});

test('키 없이 스포티파이 공개 페이지에서 곡 목록 읽기', () => {
    const html = (entity) => `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { state: { data: { entity } } } } })}</script></html>`;
    const track = spotify.parseEmbedHtml(html({ type: 'track', name: '좋은 날', artists: [{ name: 'IU' }], duration: 233000 }), 'track');
    assert.deepEqual(track.songs, [{ title: '좋은 날', artist: 'IU', duration: 233 }]);
    const list = spotify.parseEmbedHtml(html({ type: 'playlist', name: '내 목록', trackList: [{ title: 'A', subtitle: '가수1', duration: 180000 }, { title: 'B', subtitle: '가수2' }] }), 'playlist');
    assert.equal(list.name, '내 목록');
    assert.equal(list.songs.length, 2);
    assert.equal(list.songs[1].artist, '가수2');
    assert.throws(() => spotify.parseEmbedHtml('<html></html>', 'track'));
});

test('yt-dlp 오류를 한국어 이유로 안내', () => {
    assert.match(ytdlp.explainYtdlpError('ERROR: [youtube] x: Sign in to confirm you’re not a bot'), /봇으로 의심/);
    assert.match(ytdlp.explainYtdlpError('ERROR: Private video'), /비공개/);
    assert.match(ytdlp.explainYtdlpError('spawn yt-dlp ENOENT'), /설치/);
    assert.match(ytdlp.explainYtdlpError('ERROR: Requested format is not available'), /업데이트/);
    assert.match(ytdlp.explainYtdlpError('something odd'), /가져오지 못했습니다/);
    assert.ok(ytdlp.isPlaylistUrl('https://www.youtube.com/playlist?list=PL123'));
    assert.ok(!ytdlp.isPlaylistUrl('https://www.youtube.com/watch?v=abc&list=PL123'));
});

function fakeSession(id) {
    const connection = new EventEmitter();
    connection.state = { status: 'ready' };
    connection.subscribed = [];
    connection.subscribe = (p) => { connection.subscribed.push(p); };
    connection.destroy = () => { connection.state.status = 'destroyed'; };
    const s = new TtsSession({ id, channels: { cache: new Collection() } }, connection, '음성방');
    sessions.set(id, s);
    return s;
}

const opened = [];
music.setMusicSource({
    name: '가짜',
    async resolve() { return { tracks: [] }; },
    async search(q) { return { url: 'https://youtu.be/' + encodeURIComponent(q), title: q, duration: 100 }; },
    async open(track) { const stream = new PassThrough(); opened.push(track.url); return { stream, mode: 'direct', kill() { stream.destroy(); } }; },
    async version() { return 'test'; },
});
const tick = () => new Promise(r => setTimeout(r, 20));
const track = (title, extra = {}) => ({ title, url: 'https://youtu.be/' + title, requestedBy: '1', origin: 'youtube', ...extra });

test('대기열 추가·건너뛰기·반복·삭제·섞기·정지', async () => {
    const s = fakeSession('음악1');
    const p = music.getPlayer(s);
    try {
        assert.equal(s.music, p);
        p.add([track('a'), track('b'), track('c')]);
        await tick();
        assert.equal(p.current.title, 'a');
        assert.equal(p.queue.length, 2);
        assert.ok(s.music.active);
        p.setLoop('전체');
        p.skip(); await tick();
        assert.equal(p.current.title, 'b');
        assert.deepEqual(p.queue.map(t => t.title), ['c', 'a']);
        p.setLoop('한곡');
        p.skip(); await tick();
        assert.equal(p.current.title, 'c', '한 곡 반복 중 건너뛰기는 다음 곡으로 이동');
        assert.equal(p.remove(1).title, 'a');
        assert.throws(() => p.remove(5), /사이로/);
        p.add([track('d'), track('e')]);
        assert.equal(p.shuffle(), 2);
        assert.equal(p.cycleLoop(), '끄기');
        const payload = panel.musicPanelPayload('음악1');
        payload.components.forEach(r => r.toJSON());
        assert.match(JSON.stringify(payload.embeds[0].toJSON()), /대기열 2곡/);
        p.stop();
        assert.equal(p.queue.length, 0);
        assert.equal(p.current, undefined);
        assert.ok(!p.active);
    } finally { s.destroy(); }
    assert.equal(s.music, undefined, 'TTS 연결이 끝나면 음악도 정리');
    assert.equal(music.players.has('음악1'), false);
});

test('스포티파이 곡은 재생 직전에 유튜브에서 찾기', async () => {
    const s = fakeSession('음악2');
    const p = music.getPlayer(s);
    try {
        p.add([{ title: 'IU - 좋은 날', query: 'IU 좋은 날 audio', duration: 233, requestedBy: '1', origin: 'spotify' }]);
        await tick();
        assert.equal(p.current.url, 'https://youtu.be/' + encodeURIComponent('IU 좋은 날 audio'));
    } finally { s.destroy(); }
});

test('TTS가 읽는 동안에는 음악이 연결을 가져가지 않고, 끝나면 다시 이어서 재생', async () => {
    const s = fakeSession('음악3');
    const p = music.getPlayer(s);
    try {
        s.speaking = true;
        const before = s.connection.subscribed.length;
        p.add([track('x')]);
        await tick();
        assert.equal(p.status, '재생 중');
        assert.equal(s.connection.subscribed.slice(before).includes(p.player), false, 'TTS 중에는 음악 플레이어를 연결하지 않음');
        s.speaking = false;
        p.onSpeechEnd();
        assert.equal(s.connection.subscribed.at(-1), p.player, 'TTS가 끝나면 음악 플레이어로 다시 연결');
    } finally { s.destroy(); }
});

test('TTS는 시간 제한 없이 머물고 마지막 사람이 나가면 퇴장', () => {
    const s = fakeSession('음악4');
    try {
        assert.equal(typeof s.idleCheck, 'undefined', '10분 자동 퇴장 타이머 없음');
        const members = new Collection([['봇', { user: { bot: true } }], ['a', { user: { bot: false } }], ['b', { user: { bot: false } }]]);
        s.guild.channels.cache.set('음성방', { type: 2, members });
        const ev = id => [{}, { guild: s.guild, id, client: { user: { id: '봇' } }, channelId: null }];
        members.delete('a'); checkVoiceMembers(...ev('a'));
        assert.equal(sessions.get('음악4'), s, '사람이 남아 있으면 그대로');
        members.delete('b'); checkVoiceMembers(...ev('b'));
        assert.equal(sessions.has('음악4'), false, '마지막 사람이 나가면 퇴장');
    } finally { s.destroy(); }
});

test('시간 표시', () => {
    assert.equal(music.formatTime(65), '1:05');
    assert.equal(music.formatTime(3725), '1:02:05');
    assert.equal(music.formatTime(undefined), '--:--');
});
