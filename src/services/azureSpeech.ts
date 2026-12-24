import fs from 'node:fs';
import path from 'node:path';

// Azure 음성(정식 Microsoft 음성 서비스)으로 글을 읽어요.
// .env에 AZURE_SPEECH_KEY와 AZURE_SPEECH_REGION이 있을 때만 켜지고,
// 키가 없거나 Azure가 실패하면 speech.ts가 예전 Edge 음성으로 대신 읽어요.

/** auto: Azure로 읽고 실패하면 Edge로 대신 읽기, edge: 예전처럼 Edge로만 읽기 */
export type EngineMode = 'auto' | 'edge';
export const ENGINE_MODES: EngineMode[] = ['auto', 'edge'];

interface EngineData {
    mode?: EngineMode;
    month: string;
    azureChars: number;
    azureOk: number;
    azureFail: number;
    edgeOk: number;
    fallbacks: number;
    lastError?: string;
    lastErrorAt?: number;
    lastAzureAt?: number;
}

const file = path.resolve(process.env.TTS_ENGINE_FILE || 'data/tts-engine.json');
const thisMonth = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 7); // 한국 시간 기준 달
const fresh = (): EngineData => ({ month: thisMonth(), azureChars: 0, azureOk: 0, azureFail: 0, edgeOk: 0, fallbacks: 0 });
let data: EngineData = fresh();
try { if (fs.existsSync(file)) data = { ...fresh(), ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch { /* 망가진 기록은 새로 시작 */ }
let saveTimer: NodeJS.Timeout | undefined;
function save(now = false) {
    const write = () => { try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2)); fs.renameSync(file + '.tmp', file); } catch (e) { console.warn('[TTS] 엔진 기록 저장 실패:', e); } };
    clearTimeout(saveTimer);
    if (now) return write();
    saveTimer = setTimeout(write, 5000); saveTimer.unref();
}
function rollMonth() { if (data.month !== thisMonth()) { const mode = data.mode; data = { ...fresh(), mode }; } }

export function azureConfig() {
    const key = process.env.AZURE_SPEECH_KEY?.trim();
    const region = process.env.AZURE_SPEECH_REGION?.trim().toLowerCase();
    if (!key || !region || !/^[a-z0-9]+$/.test(region)) return undefined;
    return { key, region };
}
/** 대시보드에서 고른 엔진. 없으면 .env TTS_ENGINE, 그것도 없으면 auto */
export function engineMode(): EngineMode {
    const env = process.env.TTS_ENGINE?.trim().toLowerCase() as EngineMode | undefined;
    return data.mode ?? (env && ENGINE_MODES.includes(env) ? env : 'auto');
}
export function setEngineMode(mode: string) {
    if (!ENGINE_MODES.includes(mode as EngineMode)) throw new Error('엔진을 다시 골라 주세요.');
    data.mode = mode as EngineMode; save(true);
}
/** 무료(F0) 등급의 한 달 기본 음성 글자 수. 가격 정책은 바뀔 수 있어요. */
export const FREE_MONTHLY_CHARS = 500_000;
/** 기본 월간 하드 캡(무료 50만 자 안전 여유). .env AZURE_MONTHLY_CHAR_LIMIT=0 으로 끌 수 있어요. */
export const DEFAULT_MONTHLY_CHAR_LIMIT = 480_000;

export function monthlyCharLimit(env = process.env): number {
    const raw = env.AZURE_MONTHLY_CHAR_LIMIT?.trim();
    if (raw === undefined || raw === '') return DEFAULT_MONTHLY_CHAR_LIMIT;
    const n = Number.parseInt(raw, 10);
    return Number.isFinite(n) && n >= 0 ? n : DEFAULT_MONTHLY_CHAR_LIMIT;
}

export function azureLimitReached(env = process.env): boolean {
    rollMonth();
    const limit = monthlyCharLimit(env);
    return limit > 0 && data.azureChars >= limit;
}

/** 지금 Azure로 읽어야 하는지 (월간 상한에 도달하면 자동으로 Edge로 넘어가요) */
export const useAzure = () => engineMode() !== 'edge' && !!azureConfig() && !azureLimitReached();

export function recordAzure(ok: boolean, chars: number, error?: string) {
    rollMonth();
    if (ok) { data.azureOk++; data.azureChars += chars; data.lastAzureAt = Date.now(); }
    else { data.azureFail++; data.lastError = error?.slice(0, 200); data.lastErrorAt = Date.now(); }
    save();
}
export function recordEdge(fallback: boolean) { rollMonth(); data.edgeOk++; if (fallback) data.fallbacks++; save(); }

export function engineStatus() {
    rollMonth();
    const cfg = azureConfig(), mode = engineMode(), limit = monthlyCharLimit(), limitReached = azureLimitReached();
    return {
        mode,
        azureConfigured: !!cfg,
        region: cfg?.region,
        active: mode === 'edge' || !cfg || limitReached ? 'edge' : 'azure',
        month: data.month,
        azureChars: data.azureChars,
        freeChars: FREE_MONTHLY_CHARS,
        monthlyLimit: limit,
        limitReached,
        azureOk: data.azureOk, azureFail: data.azureFail, edgeOk: data.edgeOk, fallbacks: data.fallbacks,
        lastError: data.lastError, lastErrorAt: data.lastErrorAt, lastAzureAt: data.lastAzureAt,
    };
}

export class AzureError extends Error { constructor(message: string, readonly status?: number) { super(message); } }

function escapeXml(text: string): string {
    return text.replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]!));
}
export function buildSsml(text: string, voice: string, rate: number, hz: number) {
    return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="ko-KR"><voice name="${escapeXml(voice)}"><prosody rate="${rate.toFixed(2)}" pitch="${hz >= 0 ? '+' : ''}${Math.round(hz)}Hz">${escapeXml(text)}</prosody></voice></speak>`;
}

/** Azure로 WebM Opus 음성을 만들어요. Edge와 같은 형식이라 재생 쪽은 그대로예요. */
export async function azureSynthesize(text: string, voice: string, rate: number, hz: number, timeoutMs = 8000): Promise<Buffer> {
    const cfg = azureConfig();
    if (!cfg) throw new AzureError('Azure 음성 키가 설정되지 않았어요.');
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
        if (!audio.length) throw new AzureError('Azure가 빈 음성을 보냈어요.');
        if (audio.length > 5_000_000) throw new AzureError('생성된 음성이 너무 커요.');
        return audio;
    } catch (error) {
        if (error instanceof AzureError) throw error;
        throw new AzureError(ctrl.signal.aborted ? 'Azure 응답 시간 초과' : `Azure 연결 실패: ${error instanceof Error ? error.message : error}`);
    } finally { clearTimeout(timer); }
}
