"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AzureError = exports.useAzure = exports.DEFAULT_MONTHLY_CHAR_LIMIT = exports.FREE_MONTHLY_CHARS = exports.ENGINE_MODES = void 0;
exports.azureConfig = azureConfig;
exports.engineMode = engineMode;
exports.setEngineMode = setEngineMode;
exports.monthlyCharLimit = monthlyCharLimit;
exports.azureLimitReached = azureLimitReached;
exports.recordAzure = recordAzure;
exports.recordEdge = recordEdge;
exports.engineStatus = engineStatus;
exports.buildSsml = buildSsml;
exports.azureSynthesize = azureSynthesize;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
exports.ENGINE_MODES = ['auto', 'edge'];
const file = node_path_1.default.resolve(process.env.TTS_ENGINE_FILE || 'data/tts-engine.json');
const thisMonth = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 7);
const fresh = () => ({ month: thisMonth(), azureChars: 0, azureOk: 0, azureFail: 0, edgeOk: 0, fallbacks: 0 });
let data = fresh();
try {
    if (node_fs_1.default.existsSync(file))
        data = { ...fresh(), ...JSON.parse(node_fs_1.default.readFileSync(file, 'utf8')) };
}
catch { }
let saveTimer;
function save(now = false) {
    const write = () => { try {
        node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true });
        node_fs_1.default.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2));
        node_fs_1.default.renameSync(file + '.tmp', file);
    }
    catch (e) {
        console.warn('[TTS] 엔진 기록 저장 실패:', e);
    } };
    clearTimeout(saveTimer);
    if (now)
        return write();
    saveTimer = setTimeout(write, 5000);
    saveTimer.unref();
}
function rollMonth() { if (data.month !== thisMonth()) {
    const mode = data.mode;
    data = { ...fresh(), mode };
} }
function azureConfig() {
    const key = process.env.AZURE_SPEECH_KEY?.trim();
    const region = process.env.AZURE_SPEECH_REGION?.trim().toLowerCase();
    if (!key || !region || !/^[a-z0-9]+$/.test(region))
        return undefined;
    return { key, region };
}
function engineMode() {
    const env = process.env.TTS_ENGINE?.trim().toLowerCase();
    return data.mode ?? (env && exports.ENGINE_MODES.includes(env) ? env : 'auto');
}
function setEngineMode(mode) {
    if (!exports.ENGINE_MODES.includes(mode))
        throw new Error('엔진을 다시 골라 주세요.');
    data.mode = mode;
    save(true);
}
exports.FREE_MONTHLY_CHARS = 500000;
exports.DEFAULT_MONTHLY_CHAR_LIMIT = 480000;
function monthlyCharLimit(env = process.env) {
    const raw = env.AZURE_MONTHLY_CHAR_LIMIT?.trim();
    if (raw === undefined || raw === '')
        return exports.DEFAULT_MONTHLY_CHAR_LIMIT;
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) && n >= 0 ? n : exports.DEFAULT_MONTHLY_CHAR_LIMIT;
}
function azureLimitReached(env = process.env) {
    rollMonth();
    const limit = monthlyCharLimit(env);
    return limit > 0 && data.azureChars >= limit;
}
const useAzure = () => engineMode() !== 'edge' && !!azureConfig() && !azureLimitReached();
exports.useAzure = useAzure;
function recordAzure(ok, chars, error) {
    rollMonth();
    if (ok) {
        data.azureOk++;
        data.azureChars += chars;
        data.lastAzureAt = Date.now();
    }
    else {
        data.azureFail++;
        data.lastError = error?.slice(0, 200);
        data.lastErrorAt = Date.now();
    }
    save();
}
function recordEdge(fallback) { rollMonth(); data.edgeOk++; if (fallback)
    data.fallbacks++; save(); }
function engineStatus() {
    rollMonth();
    const cfg = azureConfig(), mode = engineMode(), limit = monthlyCharLimit(), limitReached = azureLimitReached();
    return {
        mode,
        azureConfigured: !!cfg,
        region: cfg?.region,
        active: mode === 'edge' || !cfg || limitReached ? 'edge' : 'azure',
        month: data.month,
        azureChars: data.azureChars,
        freeChars: exports.FREE_MONTHLY_CHARS,
        monthlyLimit: limit,
        limitReached,
        azureOk: data.azureOk, azureFail: data.azureFail, edgeOk: data.edgeOk, fallbacks: data.fallbacks,
        lastError: data.lastError, lastErrorAt: data.lastErrorAt, lastAzureAt: data.lastAzureAt,
    };
}
class AzureError extends Error {
    constructor(message, status) {
        super(message);
        this.status = status;
    }
}
exports.AzureError = AzureError;
function escapeXml(text) {
    return text.replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
}
function buildSsml(text, voice, rate, hz) {
    return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="ko-KR"><voice name="${escapeXml(voice)}"><prosody rate="${rate.toFixed(2)}" pitch="${hz >= 0 ? '+' : ''}${Math.round(hz)}Hz">${escapeXml(text)}</prosody></voice></speak>`;
}
async function azureSynthesize(text, voice, rate, hz, timeoutMs = 8000) {
    const cfg = azureConfig();
    if (!cfg)
        throw new AzureError('Azure 음성 키가 설정되지 않았어요.');
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
        const res = await fetch(`https://${cfg.region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
            method: 'POST', signal: ctrl.signal,
            headers: {
                'Ocp-Apim-Subscription-Key': cfg.key,
                'Content-Type': 'application/ssml+xml',
                'X-Microsoft-OutputFormat': 'webm-24khz-16bit-mono-opus',
                'User-Agent': 'momo-discord-bot',
            },
            body: buildSsml(text, voice, rate, hz),
        });
        if (!res.ok) {
            const why = res.status === 401 ? '키나 지역이 맞지 않아요' : res.status === 429 ? '요청 제한' : res.status === 400 ? '요청 형식 오류(목소리 이름 확인)' : '서버 오류';
            throw new AzureError(`Azure ${res.status} ${why}`, res.status);
        }
        const audio = Buffer.from(await res.arrayBuffer());
        if (!audio.length)
            throw new AzureError('Azure가 빈 음성을 보냈어요.');
        if (audio.length > 5000000)
            throw new AzureError('생성된 음성이 너무 커요.');
        return audio;
    }
    catch (error) {
        if (error instanceof AzureError)
            throw error;
        throw new AzureError(ctrl.signal.aborted ? 'Azure 응답 시간 초과' : `Azure 연결 실패: ${error instanceof Error ? error.message : error}`);
    }
    finally {
        clearTimeout(timer);
    }
}
