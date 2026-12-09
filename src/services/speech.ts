import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { presetById } from './ttsSettings';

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
const ATTEMPTS=3;
const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
export function synthesize(text: string, voice: VoiceName = '선히', speed = 1, pitch = 0): Promise<Buffer> {
    const work=pending.then(async()=>{
        // 무료 음성 서비스는 연결이 가끔 끊기므로 새 연결로 최대 3번까지 시도합니다.
        for(let attempt=1;;attempt++){
            if(Date.now()<cooldown)throw new Error('무료 음성 서비스가 요청을 제한했습니다. 잠시 후 다시 시도해주세요.');
            try{return await synthesizeCore(text,voice,speed,pitch);}
            catch(error){
                const message=error instanceof Error?error.message:String(error);
                console.warn(`[TTS] 음성 생성 실패 ${attempt}/${ATTEMPTS}: ${message}`);
                if(attempt>=ATTEMPTS||Date.now()<cooldown)throw error;
                await wait(attempt*700);
            }
        }
    });
    pending=work.then(()=>{},()=>{});return work;
}
async function synthesizeCore(text: string, voice: VoiceName, speed: number, pitch: number): Promise<Buffer> {
    const preset = presetById(voice);
    clearTimeout(idle);
    let tts=pool.get(preset.voice);
    if(!tts){tts=new MsEdgeTTS();pool.set(preset.voice,tts);}
    const speaker=tts;
    let timer: NodeJS.Timeout | undefined;
    try {
        return await Promise.race([
            (async () => {
                await speaker.setMetadata(preset.voice, OUTPUT_FORMAT.WEBM_24KHZ_16BIT_MONO_OPUS);
                const rate=Math.max(0.4,Math.min(2.5,speed*(1+preset.rate/100)));
                const hz=Math.max(-80,Math.min(80,pitch+preset.pitch));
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
        speaker.close();pool.delete(preset.voice);
        if(String(error).includes('429'))cooldown=Date.now()+60000;
        throw error;
    } finally {
        clearTimeout(timer);
        idle=setTimeout(closeSpeech,30000);idle.unref();
    }
}
