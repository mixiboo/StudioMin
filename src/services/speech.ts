import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { presetById } from './ttsSettings';
import { AzureError, azureSynthesize, recordAzure, recordEdge, useAzure } from './azureSpeech';

export const voices = { '선히': 'ko-KR-SunHiNeural', '인준': 'ko-KR-InJoonNeural' } as const;
export type VoiceName = string;

export function cleanText(text: string): string {
    return text.replace(/https?:\/\/\S+/gi, ' 링크 ')
        .replace(/<@!?\d+>|<@&\d+>|<#\d+>/g, ' ')
        .replace(/<a?:([^:>]+):\d+>/g, '$1')
        .replace(/```[\s\S]*?```/g, ' 코드 블록 ')
        .replace(/[*_~`|]/g, '').replace(/\s+/g, ' ').trim().slice(0, 300);
}

export function escapeXml(text: string): string {
    return text.replace(/[<>&"']/g, c => ({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]!));
}

// WebM Opus를 직접 재생하므로 호스팅 서버에 FFmpeg 설치가 필요하지 않습니다.
const pool=new Map<string,MsEdgeTTS>();
let pending=Promise.resolve();
let cooldown=0;
let idle:NodeJS.Timeout|undefined;
export function closeSpeech(){clearTimeout(idle);for(const t of pool.values())t.close();pool.clear();}
const ATTEMPTS=4;
/** 요청 제한(429)을 받으면 점점 길게 기다렸다가 다시 시도합니다. */
const LIMIT_WAIT=[3000,8000,15000];
const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
/**
 * 글을 음성(WebM Opus)으로 만들어요.
 * Azure 키가 있으면 Azure로 먼저 읽고, 실패하면 예전 Edge 음성으로 대신 읽어요.
 * azure를 false로 주면(고급 음성이 닫힌 서버) 처음부터 Edge로 읽어요.
 */
export async function synthesize(text: string, voice: VoiceName = '선히', speed = 1, pitch = 0, azure = true): Promise<Buffer> {
    const preset = presetById(voice);
    const rate=Math.max(0.4,Math.min(2.5,speed*(1+preset.rate/100)));
    const hz=Math.max(-80,Math.min(80,pitch+preset.pitch));
    let fellBack=false;
    if(azure&&useAzure()){
        for(let attempt=1;attempt<=2;attempt++){
            try{const audio=await azureSynthesize(text,preset.voice,rate,hz);recordAzure(true,text.length);return audio;}
            catch(error){
                const message=error instanceof Error?error.message:String(error);
                recordAzure(false,0,message);
                console.warn(`[TTS] Azure 음성 실패 ${attempt}/2: ${message}`);
                // 키 오류·요청 제한·형식 오류는 다시 해도 같아서 바로 Edge로 넘어가요.
                const status=error instanceof AzureError?error.status:undefined;
                if(status===400||status===401||status===403||status===429)break;
                if(attempt<2)await wait(400);
            }
        }
        fellBack=true;
        console.warn('[TTS] Edge 음성으로 대신 읽어요.');
    }
    const audio=await edgeSynthesize(text,preset.edgeVoice??preset.voice,rate,hz);
    recordEdge(fellBack);
    return audio;
}
function edgeSynthesize(text: string, voice: string, rate: number, hz: number): Promise<Buffer> {
    const work=pending.then(async()=>{
        // 무료 음성 서비스는 연결이 가끔 끊기거나 요청을 잠깐 제한하므로 새 연결로 다시 시도합니다.
        for(let attempt=1;;attempt++){
            if(Date.now()<cooldown)await wait(cooldown-Date.now());
            try{return await synthesizeCore(text,voice,rate,hz);}
            catch(error){
                const message=error instanceof Error?error.message:String(error);
                const limited=message.includes('429');
                console.warn(`[TTS] 음성 생성 실패 ${attempt}/${ATTEMPTS}${limited?' (요청 제한)':''}: ${message}`);
                if(attempt>=ATTEMPTS)throw error;
                if(limited)cooldown=Date.now()+LIMIT_WAIT[Math.min(attempt,LIMIT_WAIT.length)-1];
                else await wait(attempt*700);
            }
        }
    });
    pending=work.then(()=>{},()=>{});return work;
}
async function synthesizeCore(text: string, voice: string, rate: number, hz: number): Promise<Buffer> {
    clearTimeout(idle);
    let tts=pool.get(voice);
    if(!tts){tts=new MsEdgeTTS();pool.set(voice,tts);}
    const speaker=tts;
    let timer: NodeJS.Timeout | undefined;
    try {
        return await Promise.race([
            (async () => {
                await speaker.setMetadata(voice, OUTPUT_FORMAT.WEBM_24KHZ_16BIT_MONO_OPUS);
                const { audioStream } = await speaker.toStream(escapeXml(text), {rate, pitch:`${hz>=0?'+':''}${hz}Hz`});
                const chunks: Buffer[] = [];
                let size = 0;
                for await (const chunk of audioStream) {
                    const data = Buffer.from(chunk);
                    size += data.length;
                    if (size > 5_000_000) throw new Error('생성된 음성이 너무 큽니다.');
                    chunks.push(data);
                }
                if (!size) throw new Error('음성 서비스에서 빈 응답을 보냈습니다.');
                return Buffer.concat(chunks);
            })(),
            new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('음성 생성 시간이 초과되었습니다.')), 12000); })
        ]);
    } catch(error) {
        speaker.close();pool.delete(voice);
        throw error;
    } finally {
        clearTimeout(timer);
        idle=setTimeout(closeSpeech,30000);idle.unref();
    }
}
