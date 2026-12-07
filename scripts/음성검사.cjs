const fs = require('node:fs');
const path = require('node:path');
const { generateDependencyReport } = require('@discordjs/voice');
const { synthesize } = require('../dist/services/speech');
const { speechResource } = require('../dist/services/audio');
(async () => {
    console.log(generateDependencyReport());
    const audio = await synthesize('안녕하세요. 스튜디오 민의 무료 한국어 음성 테스트입니다.');
    const resource = speechResource(audio);
    const OpusScript = require('opusscript');
    const decoder = new OpusScript(48000, 2, OpusScript.Application.AUDIO);
    let samples = 0;
    try { for await (const packet of resource.playStream) { samples += decoder.decode(packet).length; } }
    finally { decoder.delete(); }
    if (samples === 0) throw new Error('Discord 재생용 음성 패킷이 없습니다.');
    const out = path.resolve('tmp/한국어-음성테스트.webm');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, audio);
    console.log('한국어 음성 생성 및 Discord용 스테레오 Opus 변환 성공: ' + audio.length + '바이트, 변환된 PCM ' + samples + '바이트');
    console.log(out);
})().catch(error => { console.error('음성 검사 실패:', error.message); process.exitCode = 1; }).finally(()=>require('../dist/services/speech').closeSpeech());

process.on('beforeExit',()=>require('../dist/services/speech').closeSpeech());
