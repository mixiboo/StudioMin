import { saver } from '../utils/saver';
import fs from 'node:fs';
import path from 'node:path';
import { EFFECTS, type EffectChoice, type Robot, type Sound } from './voiceEffects';

export type { Robot };
const EDGE: Record<string, string> = { 선히: 'ko-KR-SunHiNeural', 인준: 'ko-KR-InJoonNeural', 현수: 'ko-KR-HyunsuMultilingualNeural' };
/** voice: 읽을 목소리, edgeVoice: Azure가 안 될 때 대신 쓸 Edge 목소리(Azure 전용 목소리만) */
export interface VoicePreset { id: string; label: string; voice: string; rate: number; pitch: number; robot: Robot; edgeVoice?: string; /** 목소리 변조(반음) */ shift?: number }
export const presets: VoicePreset[] = [
    ...[['선히','기본',0,0],['선히-차분','차분한',-12,-12],['선히-밝음','밝은',12,18],['선히-낮음','낮고 느린',-8,-28],['선히-높음','높은',5,32],['선히-낭독','또박또박',-20,2],['선히-빠름','빠르고 경쾌한',30,8],['선히-포근','부드러운',-15,-6],['선히-활기','활기찬',20,25],['선히-느긋','느긋한',-30,-18]].map(([id,label,rate,pitch])=>({id:String(id),label:`여성 · ${label}`,voice:'ko-KR-SunHiNeural',rate:Number(rate),pitch:Number(pitch),robot:'none' as Robot})),
    ...[['인준','기본 인준',0,0],['인준-차분','차분한 인준',-15,-12],['인준-밝음','밝은 인준',12,18],['인준-낮음','낮은 인준',-8,-30],['인준-빠름','경쾌한 인준',25,8],['현수','기본 현수',0,0],['현수-낭독','낭독 현수',-20,-4],['현수-중저음','중저음 현수',-10,-28],['현수-활기','활기찬 현수',20,18],['현수-느긋','느긋한 현수',-28,-15]].map(([id,label,rate,pitch])=>({id:String(id),label:`남성 · ${label}`,voice:String(id).startsWith('현수')?'ko-KR-HyunsuMultilingualNeural':'ko-KR-InJoonNeural',rate:Number(rate),pitch:Number(pitch),robot:'none' as Robot})),
    // Azure 키가 있을 때만 제 목소리로 나오고, 없으면 비슷한 Edge 목소리(선히·인준)로 대신 읽어요.
    ...[['지민','지민 (밝은 여성)','ko-KR-JiMinNeural','ko-KR-SunHiNeural'],['서현','서현 (어린이)','ko-KR-SeoHyeonNeural','ko-KR-SunHiNeural'],['유진','유진 (차분한 여성)','ko-KR-YuJinNeural','ko-KR-SunHiNeural'],['순복','순복 (할머니)','ko-KR-SoonBokNeural','ko-KR-SunHiNeural'],['봉진','봉진 (남성)','ko-KR-BongJinNeural','ko-KR-InJoonNeural'],['국민','국민 (남성)','ko-KR-GookMinNeural','ko-KR-InJoonNeural']].map(([id,label,voice,edgeVoice])=>({id,label:`Azure · ${label}`,voice,rate:0,pitch:0,robot:'none' as Robot,edgeVoice})),
    {id:'로봇-메탈',label:'로봇 · 메탈',voice:'ko-KR-InJoonNeural',rate:-5,pitch:-25,robot:'metal' as Robot},
    {id:'로봇-디지털',label:'로봇 · 디지털',voice:'ko-KR-SunHiNeural',rate:8,pitch:18,robot:'digital' as Robot},
    ...[
      ['다람쥐','다람쥐 수다쟁이','선히',45,65,'none'],['꼬마요정','꼬마 요정','선히',18,50,'none'],
      ['거인','동굴 속 거인','인준',-30,-65,'none'],['잠꾸러기','꾸벅꾸벅 잠꾸러기','현수',-45,-30,'none'],
      ['속사포','속사포 아나운서','인준',65,10,'none'],['초슬로우','세상 느긋한 나무늘보','선히',-55,-20,'none'],
      ['외계인','우주 외계인','선히',12,45,'metal'],['게임NPC','게임 속 NPC','현수',5,-10,'digital'],
      ['떨림','덜덜 떨리는 목소리','선히',-5,12,'wobble'],['전화기','옛날 전화기','인준',0,0,'telephone'],
      ['고장로봇','뚝뚝 끊기는 고장 로봇','인준',-8,-18,'glitch'],['우주선장','우주선 방송 선장','현수',-10,-40,'metal']
    ].map(([id,label,base,rate,pitch,robot])=>({id:String(id),label:`웃긴 · ${label}`,voice:EDGE[base],rate:Number(rate),pitch:Number(pitch),robot:robot as Robot})),
    // 여러 나라 말을 하는 대화체 목소리예요. 무료 Edge 음성에서 한국어로 소리가 나는 것만 골랐어요(프랑스·독일 등의 목소리는 소리가 비어서 뺐어요).
    ...[
      ['하린','예쁜 · 또렷하고 다정한 하린','en-US-Ava',0,0],['유나','예쁜 · 밝고 상냥한 유나','en-US-Emma',0,0],
      ['세아','예쁜 · 차분하고 낮은 세아','en-US-Ava',-8,-14],['나린','예쁜 · 나긋나긋한 나린','en-US-Emma',-12,-8],
      ['다온','예쁜 · 산뜻하고 경쾌한 다온','en-US-Emma',10,14],['새벽DJ','예쁜 · 새벽 라디오 진행자','en-US-Ava',-15,-5],
      ['도윤','멋진 · 따뜻하고 자신 있는 도윤','en-US-Andrew',0,0],['지호','멋진 · 편안한 친구 지호','en-US-Brian',0,0],
      ['시우','멋진 · 또박또박 든든한 시우','en-AU-William',0,0],['태오','멋진 · 낮고 깊은 태오','en-US-Brian',-8,-14],
      ['강현','멋진 · 여유로운 강현','en-AU-William',-12,-10],['심야DJ','멋진 · 심야 라디오 진행자','en-US-Andrew',-12,-10],
    ].map(([id,label,voice,rate,pitch])=>({id:String(id),label:String(label),voice:`${voice}MultilingualNeural`,rate:Number(rate),pitch:Number(pitch),robot:'none' as Robot})),
    // [이름표, 보이는 이름, 바탕 목소리, 속도, 피치, 변조(반음), 효과]
    ...([
      ['헬륨풍선','헬륨 마신 친구','인준',10,10,9,'none'],['선풍기','선풍기 앞에서 아아아','선히',-10,0,0,'fan'],
      ['목욕탕','목욕탕 사장님','인준',-10,-10,0,'bath'],['메아리','산꼭대기 메아리','선히',-12,10,0,'echo'],
      ['물속','물속에서 꼬르륵','현수',-8,0,0,'water'],['이장님','마을 이장님 방송','인준',-18,-8,0,'megaphone'],
      ['과일트럭','과일 트럭 사장님','현수',12,12,0,'megaphone'],['라디오','지지직 옛날 라디오','인준',-5,5,0,'radio'],
      ['렉','렉 걸린 통화','선히',5,0,0,'lag'],['어질어질','빙글빙글 어질어질','현수',-15,0,0,'dizzy'],
      ['오락기','옛날 오락기','선히',5,15,0,'arcade'],['합창단','동네 합창단','선히',-10,0,0,'choir'],
    ] as Row[]).map(x=>funny('웃긴',x)),
    ...([
      ['대마왕','지하 성의 대마왕','인준',-18,-15,-7,'bath'],['아기공룡','아기 공룡','현수',-12,10,6,'none'],
      ['햄스터','해바라기씨 문 햄스터','선히',25,15,11,'none'],['산타','껄껄 산타 할아버지','현수',-15,-10,-4,'none'],
      ['마녀','숲속 마녀','선히',-12,10,3,'dizzy'],['유령','흐느적 유령','선히',-35,0,2,'echo'],
      ['문어외계인','문어 외계인','현수',5,10,5,'water'],['곰','겨울잠 깬 곰','현수',-25,-20,-7,'none'],
      ['악당','가면 쓴 악당','인준',-10,-10,-5,'radio'],['요정삼총사','요정 삼총사','선히',10,15,7,'choir'],
      ['로봇청소기','말 많은 로봇 청소기','선히',8,0,4,'digital'],['제보자','모자이크 제보자','인준',0,0,-5,'none'],
    ] as Row[]).map(x=>funny('변신',x)),
];
type Row = [string, string, string, number, number, number, Robot];
function funny(group: string, [id,label,base,rate,pitch,shift,robot]: Row): VoicePreset { return { id, label: `${group} · ${label}`, voice: EDGE[base], rate, pitch, robot, shift }; }
/** 글마다 목소리 바꾸기: none 안 함, funny 웃긴 목소리만, all 모든 목소리 */
export type Shuffle = 'none' | 'funny' | 'all';
export const SHUFFLES: { id: Shuffle; label: string }[] = [{ id: 'none', label: '안 바꾸기' }, { id: 'funny', label: '웃긴 목소리 중에서' }, { id: 'all', label: '모든 목소리 중에서' }];
/** 내 목소리의 소리에 관한 설정. 목소리 즐겨찾기도 이 값들을 저장해요. */
export interface VoiceSetting {
    preset: string; speed: number; pitch: number; volume: number;
    /** 목소리 변조(반음) */
    shift: number;
    effect: EffectChoice;
    /** 효과 세기(%) */
    effectAmount: number;
    /** 저음·고음(dB) */
    bass: number; treble: number;
    /** 글 끝에 붙여 읽을 말 */
    ending: string;
    shuffle: Shuffle;
}
export interface Personal extends VoiceSetting { enabled: boolean; announce: boolean; /** 내 글을 몇 자까지 읽을지 */ readMax: number }
export const DEFAULT_VOICE: VoiceSetting = { preset: '선히', speed: 1, pitch: 0, volume: 80, shift: 0, effect: 'auto', effectAmount: 100, bass: 0, treble: 0, ending: '', shuffle: 'none' };
export const DEFAULT_PERSONAL: Personal = { ...DEFAULT_VOICE, enabled: true, announce: false, readMax: 300 };
export const VOICE_KEYS = Object.keys(DEFAULT_VOICE) as (keyof VoiceSetting)[];
/** 소리 설정만 골라내요. 예전에 저장해서 없는 값은 기본값으로 채워요. */
export function voiceOf(p: Partial<VoiceSetting>): VoiceSetting { return Object.fromEntries(VOICE_KEYS.map(k => [k, p[k] ?? DEFAULT_VOICE[k]])) as unknown as VoiceSetting; }
/** 숫자로 정하는 개인 설정의 범위. 명령어, 대시보드, 저장할 때의 확인이 모두 이 표를 써요. */
export const LIMITS = {
    speed: { lo: 0.5, hi: 2, name: '속도', unit: '배' }, pitch: { lo: -50, hi: 50, name: '피치', unit: 'Hz' }, volume: { lo: 0, hi: 100, name: '음량', unit: '%' },
    shift: { lo: -12, hi: 12, name: '목소리 변조', unit: '단계' }, effectAmount: { lo: 0, hi: 100, name: '효과 세기', unit: '%' },
    bass: { lo: -12, hi: 12, name: '저음', unit: '' }, treble: { lo: -12, hi: 12, name: '고음', unit: '' }, readMax: { lo: 20, hi: 300, name: '읽을 길이', unit: '자' },
} as const;
export type NumberKey = keyof typeof LIMITS;
export const NUMBER_KEYS = Object.keys(LIMITS) as NumberKey[];
export const ENDING_MAX = 8;
export const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`;
const labelIn = (list: { id: string; label: string }[], id: string) => list.find(x => x.id === id)?.label ?? id;
/** 기본값에서 바꾼 세부 설정만 사람이 읽는 말로 적어요. 바꾼 것이 없으면 빈 목록 */
export function detailTexts(p: Partial<Personal>): string[] {
    const v = { ...DEFAULT_PERSONAL, ...p }, out: string[] = [];
    if (v.shift) out.push(`변조 ${signed(v.shift)}단계`);
    if (v.effect !== 'auto') out.push(`효과 ${labelIn(EFFECTS, v.effect)}`);
    if (v.effectAmount !== 100) out.push(`효과 세기 ${v.effectAmount}%`);
    if (v.bass) out.push(`저음 ${signed(v.bass)}`);
    if (v.treble) out.push(`고음 ${signed(v.treble)}`);
    if (v.ending) out.push(`말끝 '${v.ending}'`);
    if (v.shuffle !== 'none') out.push(`글마다 ${labelIn(SHUFFLES, v.shuffle)} 바꾸기`);
    if (v.readMax !== 300) out.push(`${v.readMax}자까지 읽기`);
    return out;
}
/** 글 끝에 말끝을 붙여요. 마침표나 느낌표가 있으면 그 앞에 넣어요. */
export function addEnding(text: string, ending = ''): string {
    if (!ending) return text;
    const body = text.replace(/[\s.!?~…]+$/u, '');
    return body ? body + ending + text.slice(body.length) : text;
}
/** 추천하지 않아도 누구나 쓰는 기본 목소리인가요? 여성·남성 묶음이 기본 목소리예요(1-2 사용자 결정). */
export const isBasicVoice = (x: VoicePreset) => /^(여성|남성) /.test(x.label);
export const BASIC_COUNT = presets.filter(isBasicVoice).length;
/** 추천해야 쓰는 소리 효과인가요? '목소리 그대로'와 '효과 없음'은 누구나 써요(1-2 사용자 결정). 변조, 저음, 고음은 잠그지 않아요. */
export const isPaidEffect = (effect: unknown) => effect !== 'auto' && effect !== 'none' && EFFECTS.some(x => x.id === effect);
/** 추천이 필요한 목소리를 골라 둔 사람에게 대신 읽어 줄, 가장 비슷한 기본 목소리 */
export function basicVoice(id: string): VoicePreset {
    const x = presets.find(p => p.id === id); if (x && isBasicVoice(x)) return x;
    const from = x?.edgeVoice ?? x?.voice ?? '';
    return presetById(from.includes('Hyunsu') ? '현수' : /InJoon|Andrew|Brian|William/.test(from) ? '인준' : '선히');
}
/**
 * 이번 글에 쓸 목소리를 정해요. 글마다 목소리 바꾸기를 켰으면 여기서 골라요(Azure 전용은 빼요).
 * open이 false면(추천하지 않은 사람) 기본 목소리로만, 소리 효과 없이 읽어요. 저장해 둔 설정은 그대로 둬요.
 */
export function pickVoice(p: Personal, random = Math.random, open = true): Personal {
    if (!open && isPaidEffect(p.effect)) p = { ...p, effect: 'auto' };
    if (!open && p.shuffle !== 'all') { const preset = basicVoice(p.preset).id; return preset === p.preset ? p : { ...p, preset }; }
    if (!p.shuffle || p.shuffle === 'none') return p;
    const pool = presets.filter(x => !x.edgeVoice && (open || isBasicVoice(x)) && (p.shuffle === 'all' || /^(웃긴|변신|로봇) /.test(x.label)));
    return { ...p, preset: pool[Math.floor(random() * pool.length)].id };
}
/** 재생할 때 쓸 소리 효과. 목소리에 들어 있는 변조에 내가 정한 변조를 더해요. */
export function soundOf(p: Partial<VoiceSetting> & { preset: string }): Sound {
    const preset = presetById(p.preset), v = voiceOf(p);
    return { effect: v.effect === 'auto' ? preset.robot : v.effect, amount: v.effectAmount, shift: Math.max(-14, Math.min(14, (preset.shift ?? 0) + v.shift)), bass: v.bass, treble: v.treble };
}
export interface PanelConfig { channelId: string; messageId?: string; automatic: boolean; showText: boolean; clearChat?: boolean; /** 자동삭제 간격(초). 0이나 없으면 보내는 즉시 */ clearDelay?: number }
/** 고를 수 있는 TTS 채팅 자동삭제 간격(초) */
export const CLEAR_DELAYS = [0, 30, 60, 180, 300, 600, 1200, 1800, 3600, 7200, 14400, 21600, 28800, 36000, 43200, 86400];
export interface HistoryEntry { userId:string; text:string; at:number }
type Data = { users: Record<string, Personal>; guilds: Record<string, PanelConfig>; histories?:Record<string,HistoryEntry[]> };
const file = path.resolve(process.env.TTS_SETTINGS_FILE || 'data/tts-settings.json');
let data: Data = {users:{},guilds:{}};
if(fs.existsSync(file)) {
    const loaded=JSON.parse(fs.readFileSync(file,'utf8'));
    if(!loaded || typeof loaded.users!=='object' || typeof loaded.guilds!=='object') throw new Error('TTS 설정 파일 형식이 잘못되었습니다. 원본을 백업하고 확인해주세요.');
    data=loaded;
}
function save(){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file+'.tmp',JSON.stringify(data));fs.renameSync(file+'.tmp',file);}
// 읽은 글 기록은 한마디마다 바뀌어서 5초 동안 모았다가 한 번만 저장해요. 말하는 도중에 파일을 쓰느라 소리가 끊기지 않게 해요.
const historySaver=saver('읽은 글 기록',save,5000);
export function presetById(id: string){const found=presets.find(p=>p.id===id);if(!found)throw new Error('목소리를 다시 선택해주세요.');return found;}
export function personal(guildId: string,userId: string): Personal {return {...DEFAULT_PERSONAL,...(data.users[`${guildId}:${userId}`] as Partial<Personal>)};}
/** 글 끝에 붙일 말을 확인해요. */
export function cleanEnding(raw:unknown):string{
    const ending=String(raw??'').trim();
    if(ending.length>ENDING_MAX||!/^[가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z0-9 ]*$/.test(ending))throw new Error(`말끝은 한글, 영어, 숫자로 ${ENDING_MAX}자까지 적어주세요.`);
    return ending;
}
export function setPersonal(guildId:string,userId:string,patch:Partial<Personal>){
    const next={...personal(guildId,userId),...patch};presetById(next.preset);
    for(const k of NUMBER_KEYS){const {lo,hi,name,unit}=LIMITS[k],n=next[k];if(!Number.isFinite(n)||n<lo||n>hi)throw new Error(`${name}: ${lo}~${hi}${unit} 범위로 입력해주세요.`);}
    if(!EFFECTS.some(x=>x.id===next.effect))throw new Error('효과를 다시 골라주세요.');
    if(!SHUFFLES.some(x=>x.id===next.shuffle))throw new Error('글마다 목소리 바꾸기를 다시 골라주세요.');
    next.ending=cleanEnding(next.ending);
    const key=`${guildId}:${userId}`,old=data.users[key];data.users[key]=next;try{save();}catch(e){if(old)data.users[key]=old;else delete data.users[key];throw e;}return next;
}
export function resetPersonal(guildId:string,userId:string){return setPersonal(guildId,userId,DEFAULT_PERSONAL);}
export function panelConfig(guildId:string){return data.guilds[guildId];}
export function setPanel(guildId:string,value:PanelConfig|undefined){const old=data.guilds[guildId];if(value)data.guilds[guildId]=value;else delete data.guilds[guildId];try{save();}catch(e){if(old)data.guilds[guildId]=old;else delete data.guilds[guildId];throw e;}}
export function allPanels(){return Object.entries(data.guilds);}
export function messageHistory(guildId:string):HistoryEntry[]{return data.histories?.[guildId]||[];}
export function recordMessage(guildId:string,userId:string,text:string){
 data.histories??={};data.histories[guildId]=[{userId,text,at:Date.now()},...messageHistory(guildId)].slice(0,10);
 historySaver.later();
}
export function deleteUserTtsData(guildId:string,userId:string):boolean{
 let changed=false;
 const key=`${guildId}:${userId}`;
 if(key in data.users){delete data.users[key];changed=true;}
 if(data.histories?.[guildId]){
  const before=data.histories[guildId].length;
  data.histories[guildId]=data.histories[guildId].filter(h=>h.userId!==userId);
  if(data.histories[guildId].length!==before)changed=true;
 }
 if(changed)save();
 return changed;
}
export function deleteGuildTtsData(guildId:string):boolean{
 let changed=false;
 if(guildId in data.guilds){delete data.guilds[guildId];changed=true;}
 if(data.histories&&guildId in data.histories){delete data.histories[guildId];changed=true;}
 const prefix=`${guildId}:`;
 for(const k of Object.keys(data.users))if(k.startsWith(prefix)){delete data.users[k];changed=true;}
 if(changed)save();
 return changed;
}
