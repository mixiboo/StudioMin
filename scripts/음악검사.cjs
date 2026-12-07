// 서버에서 실제 유튜브·스포티파이 연결을 확인합니다: npm run test:music
require('dotenv').config();
const ytdlp = require('../dist/services/music/ytdlp');
const spotify = require('../dist/services/music/spotify');
const step = async (name, fn) => {
    const t = Date.now();
    try { console.log(`✅ ${name} (${Date.now() - t}ms 시작)`, await fn(), `${Date.now() - t}ms`); }
    catch (e) { console.log(`❌ ${name}:`, e.message, e.detail || ''); }
};
(async () => {
    const src = ytdlp.ytdlpSource;
    await step('yt-dlp 버전', () => src.version());
    let url;
    await step('유튜브 검색', async () => { const r = await src.search('아이유 좋은날'); url = r.url; return r; });
    await step('유튜브 재생목록', async () => { const r = await src.resolve('https://www.youtube.com/playlist?list=PLMC9KNkIncKtPzgY-5rmhvj7fax8fdxoj', '0'); return `${r.playlistTitle} · ${r.tracks.length}곡 · 첫 곡 ${r.tracks[0]?.title}`; });
    for (const mode of ['direct', 'pipe']) {
        process.env.MUSIC_STREAM_MODE = mode;
        await step(`음원 스트림 5초 (${mode})`, async () => {
            if (!url) throw new Error('검색 실패로 건너뜀');
            delete require.cache[require.resolve('../dist/services/music/ytdlp')];
            const s = await require('../dist/services/music/ytdlp').ytdlpSource.open({ url, title: 't', requestedBy: '0', origin: 'youtube' }, { volume: 50, seek: mode === 'direct' ? 30 : 0 });
            let bytes = 0; s.stream.on('data', d => bytes += d.length);
            await new Promise(r => setTimeout(r, 5000)); s.kill();
            if (bytes < 10000) throw new Error(`데이터가 너무 적음 ${bytes}B`);
            return `${s.mode} ${bytes}B`;
        });
    }
    await step('스포티파이 곡', async () => (await spotify.resolveSpotify('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT', '0')).tracks[0]);
    await step('스포티파이 앨범', async () => { const r = await spotify.resolveSpotify('https://open.spotify.com/album/4aawyAB9vmqN3uQ7FjRGTy', '0'); return `${r.playlistTitle} · ${r.tracks.length}곡 · ${r.tracks[0]?.title}`; });
    await step('스포티파이 재생목록', async () => { const r = await spotify.resolveSpotify('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M', '0'); return `${r.playlistTitle} · ${r.tracks.length}곡 · ${r.tracks[0]?.title}`; });
    process.exit(0);
})();
