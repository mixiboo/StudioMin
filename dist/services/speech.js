"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.voices = void 0;
exports.cleanText = cleanText;
exports.escapeXml = escapeXml;
exports.closeSpeech = closeSpeech;
exports.synthesize = synthesize;
const msedge_tts_1 = require("msedge-tts");
const ttsSettings_1 = require("./ttsSettings");
exports.voices = { '선히': 'ko-KR-SunHiNeural', '인준': 'ko-KR-InJoonNeural' };
function cleanText(text) {
    return text.replace(/https?:\/\/\S+/gi, ' 링크 ')
        .replace(/<@!?\d+>|<@&\d+>|<#\d+>/g, ' ')
        .replace(/<a?:([^:>]+):\d+>/g, '$1')
        .replace(/```[\s\S]*?```/g, ' 코드 블록 ')
        .replace(/[*_~`|]/g, '').replace(/\s+/g, ' ').trim().slice(0, 300);
}
function escapeXml(text) {
    return text.replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
}
const pool = new Map();
let pending = Promise.resolve();
let cooldown = 0;
let idle;
function closeSpeech() { clearTimeout(idle); for (const t of pool.values())
    t.close(); pool.clear(); }
const ATTEMPTS = 4;
const LIMIT_WAIT = [3000, 8000, 15000];
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
function synthesize(text, voice = '선히', speed = 1, pitch = 0) {
    const work = pending.then(async () => {
        for (let attempt = 1;; attempt++) {
            if (Date.now() < cooldown)
                await wait(cooldown - Date.now());
            try {
                return await synthesizeCore(text, voice, speed, pitch);
            }
            catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                const limited = message.includes('429');
                console.warn(`[TTS] 음성 생성 실패 ${attempt}/${ATTEMPTS}${limited ? ' (요청 제한)' : ''}: ${message}`);
                if (attempt >= ATTEMPTS)
                    throw error;
                if (limited)
                    cooldown = Date.now() + LIMIT_WAIT[Math.min(attempt, LIMIT_WAIT.length) - 1];
                else
                    await wait(attempt * 700);
            }
        }
    });
    pending = work.then(() => { }, () => { });
    return work;
}
async function synthesizeCore(text, voice, speed, pitch) {
    const preset = (0, ttsSettings_1.presetById)(voice);
    clearTimeout(idle);
    let tts = pool.get(preset.voice);
    if (!tts) {
        tts = new msedge_tts_1.MsEdgeTTS();
        pool.set(preset.voice, tts);
    }
    const speaker = tts;
    let timer;
    try {
        return await Promise.race([
            (async () => {
                await speaker.setMetadata(preset.voice, msedge_tts_1.OUTPUT_FORMAT.WEBM_24KHZ_16BIT_MONO_OPUS);
                const rate = Math.max(0.4, Math.min(2.5, speed * (1 + preset.rate / 100)));
                const hz = Math.max(-80, Math.min(80, pitch + preset.pitch));
                const { audioStream } = await speaker.toStream(escapeXml(text), { rate, pitch: `${hz >= 0 ? '+' : ''}${hz}Hz` });
                const chunks = [];
                let size = 0;
                for await (const chunk of audioStream) {
                    const data = Buffer.from(chunk);
                    size += data.length;
                    if (size > 5000000)
                        throw new Error('생성된 음성이 너무 큽니다.');
                    chunks.push(data);
                }
                if (!size)
                    throw new Error('음성 서비스에서 빈 응답을 보냈습니다.');
                return Buffer.concat(chunks);
            })(),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('음성 생성 시간이 초과되었습니다.')), 12000); })
        ]);
    }
    catch (error) {
        speaker.close();
        pool.delete(preset.voice);
        throw error;
    }
    finally {
        clearTimeout(timer);
        idle = setTimeout(closeSpeech, 30000);
        idle.unref();
    }
}
