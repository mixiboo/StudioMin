import { saver } from '../utils/saver';
import { isFeatureBlocked } from './maintenance';
import { cleanOnLeave } from '../utils/jsonStore';
import { botForChannel } from '../bots';
import fs from 'node:fs';
import { quietDelete } from './serverLog';
import path from 'node:path';
import { Client, Message } from 'discord.js';
import { panelConfig } from './ttsSettings';

export type DeleteScope = 'all' | 'bots' | 'humans';
type Rule = { guildId:string; seconds:number; scope?:DeleteScope };
export const scopeLabels = {all:'모든 메시지',bots:'봇 메시지만',humans:'사람 메시지만'};
export function matchesScope(message:Message,scope:DeleteScope){
 if(message.pinned || message.system || (message.guildId && panelConfig(message.guildId)?.messageId===message.id)) return false;
 const bot=Boolean(message.author.bot || message.webhookId);
 return scope==='all' || (scope==='bots'?bot:!bot);
}
type Pending = { channelId:string; messageId:string; due:number; retryAt?:number; tts?:boolean };
type State = { rules:Record<string,Rule>; pending:Pending[] };
const file=path.resolve(process.env.AUTO_DELETE_FILE || 'data/auto-delete.json');
let state:State=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{rules:{},pending:[]};
if(!state.rules || !Array.isArray(state.pending)) throw new Error('자동 삭제 설정 파일을 확인해주세요.');
function save(){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file+'.tmp',JSON.stringify(state));fs.renameSync(file+'.tmp',file);}
// 예약과 삭제는 채팅마다 바뀌어요. 한가할 때는 바로, 몰릴 때는 1초에 한 번만 저장해요.
const queue=saver('자동 삭제 예약',save,1000);
/** 모아 둔 예약을 지금 저장해요. */
export const flushDeletions=()=>queue.flush();
export function rulesFor(guildId:string){return Object.entries(state.rules).filter(([,r])=>r.guildId===guildId);}
export function setRule(guildId:string,channelId:string,seconds?:number,scope:DeleteScope='humans'){
 if(!Object.prototype.hasOwnProperty.call(scopeLabels,scope)) throw new Error('삭제 범위를 다시 선택해주세요.');
 if(seconds!==undefined && (!Number.isInteger(seconds)||seconds<1||seconds>604800)) throw new Error('삭제 시간은 1초부터 7일까지 설정할 수 있습니다.');
 const old=structuredClone(state);
 if(seconds===undefined) delete state.rules[channelId]; else state.rules[channelId]={guildId,seconds,scope};
 // 새 설정은 이후 메시지부터 적용하며, 이전 설정의 예약은 취소합니다.
 state.pending=state.pending.filter(p=>p.channelId!==channelId);
 try{save();}catch(e){state=old;throw e;}
}
export function scheduleDeletion(message:Message){
 const rule=state.rules[message.channelId];
 if(!rule || rule.guildId!==message.guildId || !matchesScope(message,rule.scope||'humans')) return;
 if(state.pending.some(p=>p.messageId===message.id)) return;
 if(state.pending.length>=10000) throw new Error('자동 삭제 예약 한도에 도달했습니다.');
 const entry={channelId:message.channelId,messageId:message.id,due:message.createdTimestamp+rule.seconds*1000};
 state.pending.push(entry);queue.soon();
}
/** TTS로 읽은 채팅을 정한 시간 뒤에 지우도록 예약합니다. 재시작해도 남아 있어요. */
export function scheduleTtsDeletion(message:Message,seconds:number){
 if(state.pending.some(p=>p.messageId===message.id)) return;
 if(state.pending.length>=10000) throw new Error('자동 삭제 예약 한도에 도달했습니다.');
 const entry={channelId:message.channelId,messageId:message.id,due:(message.createdTimestamp||Date.now())+seconds*1000,tts:true};
 state.pending.push(entry);queue.soon();
}
let working=false;
export async function processDeletions(client:Client,now=Date.now()){
 if(working||isFeatureBlocked('manager','moderation')) return;working=true;
 try{
  const due=state.pending.filter(p=>p.due<=now && (p.retryAt||0)<=now).slice(0,10);
  for(const item of due){
   // 명령어가 대기 중 실행되어 예약이 취소된 경우에도 삭제하지 않습니다.
   if(!state.pending.includes(item)) continue;
   let done=false;
   try{
    const channel=await botForChannel('manager',item.channelId,client).channels.fetch(item.channelId);
    if(!state.pending.includes(item)) continue;
    if(!channel || !channel.isTextBased() || !('messages' in channel)) done=true;
    else {
     const message=await channel.messages.fetch(item.messageId);
     if(!state.pending.includes(item)) continue;
     const rule=state.rules[item.channelId];
     if(item.tts){const cfg=message.guildId?panelConfig(message.guildId):undefined;if(cfg?.clearChat&&cfg.channelId===item.channelId&&!message.pinned){quietDelete(message.id);await message.delete();}}
     else if(rule && matchesScope(message,rule.scope||'humans')) {quietDelete(message.id);await message.delete();}
     done=true;
    }
   }catch(error){
    const code=(error as {code?:number}).code;
    if(code===10008 || code===10003) done=true;
    else {item.retryAt=now+60000;console.error('자동 삭제 실패: 채널 접근 권한과 메시지 관리 권한을 확인해주세요.');}
   }
   if(done) state.pending=state.pending.filter(p=>p!==item);
   queue.soon();
  }
 }finally{working=false;}
}
export function startAutoDelete(client:Client){
 const timer=setInterval(()=>{void processDeletions(client).catch(()=>console.error('자동 삭제 예약 저장 실패'));},1000);
 timer.unref();return timer;
}

/** 봇이 서버에서 나가면 그 서버의 데이터를 지워요. */
cleanOnLeave(id=>{
 const rules=rulesFor(id).map(([channelId])=>channelId),channels=new Set([...rules,panelConfig(id)?.channelId]);
 const pending=state.pending.filter(p=>!channels.has(p.channelId));
 if(!rules.length && pending.length===state.pending.length) return false;
 for(const c of rules) delete state.rules[c];
 state.pending=pending;save();return true;
});
