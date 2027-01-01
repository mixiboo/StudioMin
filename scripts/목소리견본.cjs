const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');
require('node:fs').mkdirSync('tmp/목소리견본', { recursive: true });
(async () => {
  const all = (await new MsEdgeTTS().getVoices()).map(v => v.ShortName);
  console.log('목록', all.filter(x => /Multilingual|^ko-/.test(x)).join(' '));
  for (const v of all.filter(x => /Multilingual/.test(x))) for (const loc of ['ko-KR', v.slice(0, 5), 'en-US']) for (const f of ['WEBM_24KHZ_16BIT_MONO_OPUS']) {
    const t = new MsEdgeTTS();
    try { await t.setMetadata(v, OUTPUT_FORMAT[f], { voiceLocale: loc }); const { audioStream } = await t.toStream('안녕하세요. 오늘도 재미있게 놀아요!', { rate: 1, pitch: '+0Hz' });
      let n = 0; await Promise.race([(async () => { for await (const c of audioStream) n += c.length; })(), new Promise(r => setTimeout(r, 6000))]); console.log('결과', v, loc, n); }
    catch (e) { console.log('결과', v, loc, '실패', e.message); } t.close();
  }
  process.exit();
})();
