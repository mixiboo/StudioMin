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

/** 음성을 부탁한 쪽이 들고 있는 쪽지. 기다리는 동안 값을 바꾸면 순서가 바로 바뀌어요. */
export interface SpeechTicket {
    /** 지금 읽을 차례인 글이면 true. 미리 만드는 글보다 먼저 만들어요. */
    urgent: boolean;
    /** 더는 필요 없어요. 아직 만들기 전이면 만들지 않아요. */
    cancelled: boolean;
}

// 자주 쓰는 짧은 말("ㅋㅋㅋ", "안녕")은 만든 음성을 메모리에만 잠깐 두고 다시 써요. 누가 쓴 말인지는 남기지 않아요.
const KEEP_CHARS=20,KEEP_COUNT=500,KEEP_BYTES=8_000_000,KEEP_MS=60*60_000;
const kept=new Map<string,{audio:Buffer;at:number}>();
let keptBytes=0;
function forget(key:string){const old=kept.get(key);if(old){kept.delete(key);keptBytes-=old.audio.length;}}
function recall(key:string):Buffer|undefined{
    const found=kept.get(key);
    if(!found)return;
    if(Date.now()-found.at>KEEP_MS){forget(key);return;}
    kept.delete(key);kept.set(key,{audio:found.audio,at:Date.now()}); // 방금 쓴 것을 맨 뒤로 보내요
    return found.audio;
}
function keep(key:string,text:string,audio:Buffer){
    if(text.length>KEEP_CHARS)return;
    forget(key);kept.set(key,{audio,at:Date.now()});keptBytes+=audio.length;
    sweep();
}
/** 맨 앞이 가장 오래 안 쓴 음성이에요. */
function sweep(){
    for(const [key,x] of kept){
        if(kept.size<=KEEP_COUNT&&keptBytes<=KEEP_BYTES&&Date.now()-x.at<=KEEP_MS)break;
        forget(key);
    }
}
setInterval(sweep,10*60_000).unref();
/** 저장해 둔 음성을 모두 비워요. */
export function forgetSpeech(){kept.clear();keptBytes=0;}

const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
/** 만들고 있는 Azure 음성. 똑같은 말이 한꺼번에 오면 같이 기다려요. */
const azureMaking=new Map<string,Promise<Buffer|undefined>>();
/**
 * 글을 음성(WebM Opus)으로 만들어요.
 * Azure 키가 있으면 Azure로 먼저 읽고, 실패하면 예전 Edge 음성으로 대신 읽어요.
 * azure를 false로 주면(고급 음성이 닫힌 서버) 처음부터 Edge로 읽어요.
 */
export async function synthesize(text: string, voice: VoiceName = '선히', speed = 1, pitch = 0, azure = true, ticket: SpeechTicket = {urgent:true,cancelled:false}): Promise<Buffer> {
    const preset = presetById(voice);
    const rate=Math.max(0.4,Math.min(2.5,speed*(1+preset.rate/100)));
    const hz=Math.max(-80,Math.min(80,pitch+preset.pitch));
    let fellBack=false;
    if(azure&&useAzure()){
        const key=['azure',preset.voice,rate,hz,text].join('|');
        const ready=recall(key);
        if(ready)return ready;
        let making=azureMaking.get(key);
        if(!making){
            making=tryAzure(text,preset.voice,rate,hz).then(audio=>{if(audio)keep(key,text,audio);return audio;}).finally(()=>azureMaking.delete(key));
            azureMaking.set(key,making);
        }
        const audio=await making;
        if(audio)return audio;
        fellBack=true;
        console.warn('[TTS] Edge 음성으로 대신 읽어요.');
    }
    return edgeSynthesize(text,preset.edgeVoice??preset.voice,rate,hz,ticket,fellBack);
}
/** 실패하면 undefined를 돌려줘요. */
async function tryAzure(text:string,voice:string,rate:number,hz:number):Promise<Buffer|undefined>{
    for(let attempt=1;attempt<=2;attempt++){
        try{const audio=await azureSynthesize(text,voice,rate,hz);recordAzure(true,text.length);return audio;}
        catch(error){
            const message=error instanceof Error?error.message:String(error);
            recordAzure(false,0,message);
            console.warn(`[TTS] Azure 음성 실패 ${attempt}/2: ${message}`);
            // 키 오류·요청 제한·형식 오류는 다시 해도 같아서 바로 Edge로 넘어가요.
            const status=error instanceof AzureError?error.status:undefined;
            if(status===400||status===401||status===403||status===429)return;
            if(attempt<2)await wait(400);
        }
    }
    return;
}

// Edge 음성은 모든 서버가 함께 쓰는 무료 서비스라, 몇 개까지만 동시에 만들어요.
const LANES=3;
/** 요청 제한을 받은 뒤 이 시간 동안은 한 번에 하나씩만 만들어요. */
const CALM_MS=60_000;
const ATTEMPTS=4;
/** 요청 제한(429)을 받으면 점점 길게 기다렸다가 다시 시도합니다. */
const LIMIT_WAIT=[3000,8000,15000];
interface EdgeJob { key:string; text:string; voice:string; rate:number; hz:number; attempt:number; tickets:SpeechTicket[]; promise:Promise<Buffer>; resolve:(audio:Buffer)=>void; reject:(error:unknown)=>void }
const waiting:EdgeJob[]=[];
const making=new Map<string,EdgeJob>();
let active=0,cooldown=0,calmUntil=0;
let wake:NodeJS.Timeout|undefined;
let idle:NodeJS.Timeout|undefined;
/** 연결 하나로는 한 번에 한 글만 만들어요. 쉬는 연결은 목소리별로 모아 두고 다시 써요. */
const resting=new Map<string,MsEdgeTTS[]>();
const talking=new Set<MsEdgeTTS>();
export function closeSpeech(){clearTimeout(idle);for(const t of [...talking,...[...resting.values()].flat()])t.close();resting.clear();talking.clear();}
/** 요청 제한 기록을 지워요. (검사용) */
export function resetLimit(){cooldown=calmUntil=0;clearTimeout(wake);wake=undefined;}

function edgeSynthesize(text:string,voice:string,rate:number,hz:number,ticket:SpeechTicket,fellBack:boolean):Promise<Buffer>{
    const key=['edge',voice,rate,hz,text].join('|');
    const ready=recall(key);
    if(ready)return Promise.resolve(ready);
    const same=making.get(key);
    if(same){same.tickets.push(ticket);return same.promise;}
    let resolve!:(audio:Buffer)=>void,reject!:(error:unknown)=>void;
    const promise=new Promise<Buffer>((ok,no)=>{resolve=ok;reject=no;});
    const job:EdgeJob={key,text,voice,rate,hz,attempt:1,tickets:[ticket],promise,reject,resolve:audio=>{recordEdge(fellBack);keep(key,text,audio);resolve(audio);}};
    making.set(key,job);waiting.push(job);
    // 같은 순간에 들어온 부탁을 모아서 급한 것부터 시작해요.
    queueMicrotask(drain);
    return promise;
}
function drain(){
    for(let n=waiting.length-1;n>=0;n--)if(waiting[n].tickets.every(t=>t.cancelled)){
        const [job]=waiting.splice(n,1);making.delete(job.key);job.reject(new Error('음성 만들기를 취소했어요.'));
    }
    const rest=cooldown-Date.now();
    if(rest>0){
        if(waiting.length&&!wake)wake=setTimeout(()=>{wake=undefined;drain();},rest);
        return;
    }
    while(waiting.length&&active<(Date.now()<calmUntil?1:LANES)){
        const urgent=waiting.findIndex(job=>job.tickets.some(t=>t.urgent&&!t.cancelled));
        void run(waiting.splice(Math.max(0,urgent),1)[0]);
    }
}
async function run(job:EdgeJob){
    active++;
    try{
        const audio=await synthesizeCore(job.text,job.voice,job.rate,job.hz);
        making.delete(job.key);job.resolve(audio);
    }catch(error){
        // 무료 음성 서비스는 연결이 가끔 끊기거나 요청을 잠깐 제한하므로 새 연결로 다시 시도합니다.
        const message=error instanceof Error?error.message:String(error);
        const limited=message.includes('429');
        console.warn(`[TTS] 음성 생성 실패 ${job.attempt}/${ATTEMPTS}${limited?' (요청 제한)':''}: ${message}`);
        if(limited){
            cooldown=Math.max(cooldown,Date.now()+LIMIT_WAIT[Math.min(job.attempt,LIMIT_WAIT.length)-1]);
            calmUntil=cooldown+CALM_MS;
        }
        if(job.attempt>=ATTEMPTS){making.delete(job.key);job.reject(error);}
        else{
            const again=()=>{waiting.unshift(job);drain();};
            // 기다리는 동안 다른 글은 먼저 만들 수 있게 자리를 비워 줘요.
            if(limited)waiting.unshift(job);else setTimeout(again,job.attempt*700);
            job.attempt++;
        }
    }finally{active--;drain();}
}
async function synthesizeCore(text: string, voice: string, rate: number, hz: number): Promise<Buffer> {
    clearTimeout(idle);
    const speaker=resting.get(voice)?.pop()??new MsEdgeTTS();
    talking.add(speaker);
    let timer: NodeJS.Timeout | undefined;
    try {
        const audio = await Promise.race([
            (async () => {
                await speaker.setMetadata(voice, OUTPUT_FORMAT.WEBM_24KHZ_16BIT_MONO_OPUS, { voiceLocale: 'ko-KR' }); // 여러 나라 말을 하는 목소리도 한국어로 읽게 해요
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
        // 그사이 closeSpeech로 닫혔으면 다시 쓰지 않아요.
        if(talking.has(speaker))resting.set(voice,[...(resting.get(voice)??[]),speaker]);
        return audio;
    } catch(error) {
        speaker.close();
        throw error;
    } finally {
        talking.delete(speaker);
        clearTimeout(timer);clearTimeout(idle);
        if(!talking.size){idle=setTimeout(closeSpeech,30000);idle.unref();}
    }
}
