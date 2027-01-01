"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.voices = void 0;
exports.cleanText = cleanText;
exports.escapeXml = escapeXml;
exports.forgetSpeech = forgetSpeech;
exports.synthesize = synthesize;
exports.closeSpeech = closeSpeech;
exports.resetLimit = resetLimit;
const msedge_tts_1 = require("msedge-tts");
const ttsSettings_1 = require("./ttsSettings");
const azureSpeech_1 = require("./azureSpeech");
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
const KEEP_CHARS = 20, KEEP_COUNT = 500, KEEP_BYTES = 8000000, KEEP_MS = 60 * 60000;
const kept = new Map();
let keptBytes = 0;
function forget(key) { const old = kept.get(key); if (old) {
    kept.delete(key);
    keptBytes -= old.audio.length;
} }
function recall(key) {
    const found = kept.get(key);
    if (!found)
        return;
    if (Date.now() - found.at > KEEP_MS) {
        forget(key);
        return;
    }
    kept.delete(key);
    kept.set(key, { audio: found.audio, at: Date.now() });
    return found.audio;
}
function keep(key, text, audio) {
    if (text.length > KEEP_CHARS)
        return;
    forget(key);
    kept.set(key, { audio, at: Date.now() });
    keptBytes += audio.length;
    sweep();
}
function sweep() {
    for (const [key, x] of kept) {
        if (kept.size <= KEEP_COUNT && keptBytes <= KEEP_BYTES && Date.now() - x.at <= KEEP_MS)
            break;
        forget(key);
    }
}
setInterval(sweep, 10 * 60000).unref();
function forgetSpeech() { kept.clear(); keptBytes = 0; }
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const azureMaking = new Map();
async function synthesize(text, voice = '선히', speed = 1, pitch = 0, azure = true, ticket = { urgent: true, cancelled: false }) {
    const preset = (0, ttsSettings_1.presetById)(voice);
    const rate = Math.max(0.4, Math.min(2.5, speed * (1 + preset.rate / 100)));
    const hz = Math.max(-80, Math.min(80, pitch + preset.pitch));
    let fellBack = false;
    if (azure && (0, azureSpeech_1.useAzure)()) {
        const key = ['azure', preset.voice, rate, hz, text].join('|');
        const ready = recall(key);
        if (ready)
            return ready;
        let making = azureMaking.get(key);
        if (!making) {
            making = tryAzure(text, preset.voice, rate, hz).then(audio => { if (audio)
                keep(key, text, audio); return audio; }).finally(() => azureMaking.delete(key));
            azureMaking.set(key, making);
        }
        const audio = await making;
        if (audio)
            return audio;
        fellBack = true;
        console.warn('[TTS] Edge 음성으로 대신 읽어요.');
    }
    return edgeSynthesize(text, preset.edgeVoice ?? preset.voice, rate, hz, ticket, fellBack);
}
async function tryAzure(text, voice, rate, hz) {
    for (let attempt = 1; attempt <= 2; attempt++) {
        try {
            const audio = await (0, azureSpeech_1.azureSynthesize)(text, voice, rate, hz);
            (0, azureSpeech_1.recordAzure)(true, text.length);
            return audio;
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            (0, azureSpeech_1.recordAzure)(false, 0, message);
            console.warn(`[TTS] Azure 음성 실패 ${attempt}/2: ${message}`);
            const status = error instanceof azureSpeech_1.AzureError ? error.status : undefined;
            if (status === 400 || status === 401 || status === 403 || status === 429)
                return;
            if (attempt < 2)
                await wait(400);
        }
    }
    return;
}
const LANES = 3;
const CALM_MS = 60000;
const ATTEMPTS = 4;
const LIMIT_WAIT = [3000, 8000, 15000];
const waiting = [];
const making = new Map();
let active = 0, cooldown = 0, calmUntil = 0;
let wake;
let idle;
const resting = new Map();
const talking = new Set();
function closeSpeech() { clearTimeout(idle); for (const t of [...talking, ...[...resting.values()].flat()])
    t.close(); resting.clear(); talking.clear(); }
function resetLimit() { cooldown = calmUntil = 0; clearTimeout(wake); wake = undefined; }
function edgeSynthesize(text, voice, rate, hz, ticket, fellBack) {
    const key = ['edge', voice, rate, hz, text].join('|');
    const ready = recall(key);
    if (ready)
        return Promise.resolve(ready);
    const same = making.get(key);
    if (same) {
        same.tickets.push(ticket);
        return same.promise;
    }
    let resolve, reject;
    const promise = new Promise((ok, no) => { resolve = ok; reject = no; });
    const job = { key, text, voice, rate, hz, attempt: 1, tickets: [ticket], promise, reject, resolve: audio => { (0, azureSpeech_1.recordEdge)(fellBack); keep(key, text, audio); resolve(audio); } };
    making.set(key, job);
    waiting.push(job);
    queueMicrotask(drain);
    return promise;
}
function drain() {
    for (let n = waiting.length - 1; n >= 0; n--)
        if (waiting[n].tickets.every(t => t.cancelled)) {
            const [job] = waiting.splice(n, 1);
            making.delete(job.key);
            job.reject(new Error('음성 만들기를 취소했어요.'));
        }
    const rest = cooldown - Date.now();
    if (rest > 0) {
        if (waiting.length && !wake)
            wake = setTimeout(() => { wake = undefined; drain(); }, rest);
        return;
    }
    while (waiting.length && active < (Date.now() < calmUntil ? 1 : LANES)) {
        const urgent = waiting.findIndex(job => job.tickets.some(t => t.urgent && !t.cancelled));
        void run(waiting.splice(Math.max(0, urgent), 1)[0]);
    }
}
async function run(job) {
    active++;
    try {
        const audio = await synthesizeCore(job.text, job.voice, job.rate, job.hz);
        making.delete(job.key);
        job.resolve(audio);
    }
    catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const limited = message.includes('429');
        console.warn(`[TTS] 음성 생성 실패 ${job.attempt}/${ATTEMPTS}${limited ? ' (요청 제한)' : ''}: ${message}`);
        if (limited) {
            cooldown = Math.max(cooldown, Date.now() + LIMIT_WAIT[Math.min(job.attempt, LIMIT_WAIT.length) - 1]);
            calmUntil = cooldown + CALM_MS;
        }
        if (job.attempt >= ATTEMPTS) {
            making.delete(job.key);
            job.reject(error);
        }
        else {
            const again = () => { waiting.unshift(job); drain(); };
            if (limited)
                waiting.unshift(job);
            else
                setTimeout(again, job.attempt * 700);
            job.attempt++;
        }
    }
    finally {
        active--;
        drain();
    }
}
async function synthesizeCore(text, voice, rate, hz) {
    clearTimeout(idle);
    const speaker = resting.get(voice)?.pop() ?? new msedge_tts_1.MsEdgeTTS();
    talking.add(speaker);
    let timer;
    try {
        const audio = await Promise.race([
            (async () => {
                await speaker.setMetadata(voice, msedge_tts_1.OUTPUT_FORMAT.WEBM_24KHZ_16BIT_MONO_OPUS, { voiceLocale: 'ko-KR' });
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
        if (talking.has(speaker))
            resting.set(voice, [...(resting.get(voice) ?? []), speaker]);
        return audio;
    }
    catch (error) {
        speaker.close();
        throw error;
    }
    finally {
        talking.delete(speaker);
        clearTimeout(timer);
        clearTimeout(idle);
        if (!talking.size) {
            idle = setTimeout(closeSpeech, 30000);
            idle.unref();
        }
    }
}
