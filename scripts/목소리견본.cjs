// 예쁜·멋진·웃긴·변신 목소리를 실제 음성으로 만들어 tmp/목소리견본에 mp3로 담아요. (Actions '목소리 견본 만들기'에서 써요)
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process');
const Opus = require('opusscript');
const { presets, soundOf } = require('../dist/services/ttsSettings');
const { synthesize, closeSpeech } = require('../dist/services/speech');
const { speechResource } = require('../dist/services/audio');
const out = path.resolve('tmp/목소리견본'); fs.mkdirSync(out, { recursive: true });
async function make(p, n) {
    const resource = speechResource(await synthesize(`안녕하세요. 저는 ${p.label.split(' · ')[1]}예요. 오늘도 재미있게 놀아요!`, p.id), soundOf({ preset: p.id }), 80);
    const decoder = new Opus(48000, 2, Opus.Application.AUDIO), chunks = [];
    try { for await (const packet of resource.playStream) chunks.push(Buffer.from(decoder.decode(packet))); } finally { decoder.delete(); }
    const pcm = Buffer.concat(chunks); let sum = 0, peak = 0;
    for (let i = 0; i < pcm.length; i += 4) { const v = pcm.readInt16LE(i); sum += v * v; peak = Math.max(peak, Math.abs(v)); }
    const rms = Math.round(Math.sqrt(sum / (pcm.length / 4)));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', 'pipe:0', '-b:a', '96k', path.join(out, `${String(n + 1).padStart(2, '0')}_${p.id}.mp3`)], { input: pcm });
    console.log(`${p.label}: ${(pcm.length / 192000).toFixed(1)}초, 평균 크기 ${rms}, 가장 큰 소리 ${peak}`);
    if (!(rms >= 300)) throw new Error(`${p.label} 소리가 너무 작아요.`);
}
Promise.all(presets.filter(p => /^(예쁜|멋진|웃긴|변신) /.test(p.label)).map(make)).then(() => closeSpeech(), e => { console.error(e); process.exitCode = 1; closeSpeech(); });
