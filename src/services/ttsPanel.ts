import { isFeatureBlocked } from './maintenance';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, Client, EmbedBuilder, escapeMarkdown, Interaction, ModalBuilder, PermissionFlagsBits, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle, type Guild, type TextChannel } from 'discord.js';
import { allPanels, basicVoice, detailTexts, isBasicVoice, isPaidEffect, panelConfig, personal, presets, resetPersonal, setPanel, setPersonal } from './ttsSettings';
import { joinTts, sessions, TEST_VOICE_TEXT, ttsEvents } from './tts';
import { canManageHere } from './permInteraction';
import { dashboardRows, withDashboard } from '../utils/dashboardLink';
import { perkOpen, voteState } from './voteUnlock';

const timers=new Map<string,NodeJS.Timeout>();
const updating=new Map<string,Promise<void>>();
let client:Client;
function button(id:string,label:string,style=ButtonStyle.Secondary){return new ButtonBuilder().setCustomId('tts:'+id).setLabel(label).setStyle(style);}
/** 목소리를 고른 뒤 답장에 붙이는 미리듣기 버튼 */
export function sampleRow(guildId:string){return withDashboard([new ActionRowBuilder<ButtonBuilder>().addComponents(button('sample','미리듣기',ButtonStyle.Primary))],'mytts',guildId,'웹에서 바로 듣기','🎧');}
/** 미리듣기를 눌렀을 때의 답장. 웹 대시보드에서도 들을 수 있다고 알려 줘요. */
function sampleReply(guildId:string,text:string){const components=dashboardRows([['mytts','웹에서 바로 듣기','🎧']],guildId);return {content:components.length?`${text}\n웹 대시보드에서는 음성 채널에 들어가지 않아도, 음량을 맞추고 바로 미리들을 수 있어요.`:text,components,allowedMentions:{parse:[] as []}};}
/** open이 false면 추천해야 쓰는 목소리라고 적어요. */
export function voiceMenu(category:string,open=true){
 const names:Record<string,string>={pretty:'예쁜',handsome:'멋진',female:'여성',male:'남성',azure:'Azure',robot:'로봇',funny:'웃긴',morph:'변신'};
 const group=names[category];if(!group)throw new Error('목소리 분류를 다시 선택해주세요.');
 return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(new StringSelectMenuBuilder().setCustomId('tts:voice').setPlaceholder('내 목소리를 선택하세요').addOptions(presets.filter(p=>p.label.startsWith(group+' ·')).map(p=>({label:p.label,value:p.id,description:open||isBasicVoice(p)?`한국어 음성 프리셋 · ${p.id}`:'추천하면 12시간 동안 쓸 수 있어요'}))));
}
const count=(group:string)=>presets.filter(p=>p.label.startsWith(group+' ·')).length;
/** 웹 대시보드의 내 TTS 설정 주소. 웹 패널을 안 쓰면 undefined */
export function settingsUrl(guildId:string):string|undefined{
 const raw=process.env.PUBLIC_DASHBOARD_URL?.trim();if(!raw||!process.env.DISCORD_CLIENT_SECRET)return;
 try{const u=new URL(raw);if(u.protocol!=='https:'&&u.protocol!=='http:')return;return `${u.origin}/settings?guild=${guildId}`;}catch{return;}
}
export function panelPayload(guildId:string){
 const config=panelConfig(guildId),s=sessions.get(guildId);
 const text=config?.showText&&s?.current?escapeMarkdown(s.current.text).slice(0,180):s?.current?'문장 표시 숨김':'지금 읽는 문장이 없어요.';
 const status=s?(s.player.state.status==='paused'?'일시정지':s.phase||'대기'):'';
 const e=new EmbedBuilder().setColor(0x8B7CF8).setTitle('🔊 스튜디오 민 · TTS')
  .addFields({name:'연결',value:s?`<#${s.voiceChannelId}> · ${status}`:config?.automatic?'음성 채널에 들어간 뒤 이 채널에 글을 쓰면 자동으로 들어가요.':'음성 채널에 들어간 뒤 입장 버튼을 눌러주세요.'},
  {name:'💬 지금 읽는 말',value:text});
 if(s?.queue.length)e.addFields({name:`📚 대기 ${s.queue.length}개`,value:s.queue.slice(0,3).map((x,n)=>`${n+1}. <@${x.userId}> · ${config?.showText?escapeMarkdown(x.text).slice(0,50):'읽기 대기'}`).join('\n')});
 if(s?.warning)e.addFields({name:'⚠️ 안내',value:s.warning});
 const url=settingsUrl(guildId);
 e.setFooter({text:url?'목소리·피치·속도·음량은 설정 버튼에서 바꿀 수 있어요.':'목소리는 아래 메뉴에서, 속도·피치·음량은 내 설정에서 바꿀 수 있어요.'});
 const rows:ActionRowBuilder<any>[]=[],v=voteState('member',guildId,''),lock=v.on&&!v.always?{description:'추천하면 열려요'}:{};
 if(!url)rows.push(new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(new StringSelectMenuBuilder().setCustomId('tts:category').setPlaceholder(`🎙 내 목소리 선택 · ${presets.length}종`).addOptions({label:`🌸 예쁜 목소리 · ${count('예쁜')}종`,value:'pretty',...lock},{label:`😎 멋진 목소리 · ${count('멋진')}종`,value:'handsome',...lock},{label:`여성 목소리 · ${count('여성')}종`,value:'female'},{label:`남성 목소리 · ${count('남성')}종`,value:'male'},{label:`✨ Azure 새 목소리 · ${count('Azure')}종`,value:'azure',...lock},{label:`로봇 목소리 · ${count('로봇')}종`,value:'robot',...lock},{label:`🤪 웃긴 목소리 · ${count('웃긴')}종`,value:'funny',...lock},{label:`🎭 변신 목소리 · ${count('변신')}종`,value:'morph',...lock})));
 rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(button('join','입장',ButtonStyle.Success),button('leave','퇴장'),button('skip','건너뛰기'),button('stop','모두 중지',ButtonStyle.Danger)));
 rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(
  url?new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('⚙️ 설정').setURL(url):button('settings','내 설정',ButtonStyle.Primary),
  button('sample','미리듣기'),button('enabled','내 읽기 켜기 / 끄기')));
 return {embeds:[e],components:rows,allowedMentions:{parse:[] as []}};
}

export async function refreshPanel(guildId:string):Promise<void>{
 if(updating.has(guildId))return updating.get(guildId);
 const task=(async()=>{
  const cfg=panelConfig(guildId);if(!cfg||!client||isFeatureBlocked('member','tts'))return; // 점검 안내가 떠 있는 동안은 그대로 둬요
  const channel=await client.channels.fetch(cfg.channelId).catch(()=>null);
  if(!channel||channel.type!==ChannelType.GuildText)return;
  let old=null;
  if(cfg.messageId){try{old=await channel.messages.fetch(cfg.messageId);}catch(error){if((error as {code?:number}).code!==10008)throw error;}}
  if(old&&old.author.id===client.user?.id){await old.edit(panelPayload(guildId));return;}
  const msg=await channel.send(panelPayload(guildId));
  setPanel(guildId,{...cfg,messageId:msg.id});
 })();updating.set(guildId,task);
 try{await task;}finally{updating.delete(guildId);}
}
export function schedulePanel(guildId:string){
 if(timers.has(guildId)||!panelConfig(guildId))return;
 const timer=setTimeout(()=>{timers.delete(guildId);void refreshPanel(guildId).catch(()=>console.error('TTS 패널 갱신 실패: 채널 권한을 확인해주세요.'));},3000);timer.unref();timers.set(guildId,timer);
}
/** 패널이 다른 메시지에 밀려 올라가면 맨 아래로 다시 보냅니다(이전 패널은 지움). 이미 맨 아래면 그대로 둡니다. */
export async function repostPanel(guildId:string):Promise<boolean>{
 if(updating.has(guildId))await updating.get(guildId);
 const cfg=panelConfig(guildId);if(!cfg?.messageId||!client||isFeatureBlocked('member','tts'))return false;
 const channel=await client.channels.fetch(cfg.channelId).catch(()=>null);
 if(!channel||channel.type!==ChannelType.GuildText)return false;
 const last=await channel.messages.fetch({limit:1}).then(m=>m.values().next().value).catch(()=>undefined);
 if(!last||last.id===cfg.messageId)return false;
 const task=(async()=>{
  const msg=await channel.send(panelPayload(guildId));
  const old=cfg.messageId;setPanel(guildId,{...panelConfig(guildId)!,messageId:msg.id});
  if(old){const prev=await channel.messages.fetch(old).catch(()=>null);if(prev&&prev.author.id===client.user?.id)await prev.delete().catch(()=>{});}
 })();updating.set(guildId,task);
 try{await task;}finally{updating.delete(guildId);}
 return true;
}
export const REPOST_MS=3*60_000;
export function startPanels(c:Client){
 client=c;ttsEvents.on('changed',schedulePanel);
 for(const [id]of allPanels())schedulePanel(id);
 const repost=setInterval(()=>{for(const [id]of allPanels())void repostPanel(id).catch(()=>console.error('TTS 패널 다시 보내기 실패: 채널 권한을 확인해주세요.'));},REPOST_MS);repost.unref();
 c.on('messageDelete',m=>{if(m.guildId&&panelConfig(m.guildId)?.messageId===m.id)schedulePanel(m.guildId);});
}
export async function configurePanel(guild:Guild,channel:TextChannel){
 if(updating.has(guild.id))await updating.get(guild.id);
 const me=await guild.members.fetchMe();
 if(!channel.permissionsFor(me).has([PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.EmbedLinks,PermissionFlagsBits.ReadMessageHistory]))throw new Error('봇에 채널 보기·메시지 보내기·임베드·메시지 기록 보기 권한이 필요합니다.');
 const old=panelConfig(guild.id);
 setPanel(guild.id,{channelId:channel.id,messageId:old?.channelId===channel.id?old.messageId:undefined,automatic:true,showText:true,clearChat:old?.clearChat??false,clearDelay:old?.clearDelay});
 try{await refreshPanel(guild.id);}catch(e){setPanel(guild.id,old);throw e;}
 const s=sessions.get(guild.id);if(s)s.textChannelId=channel.id;
 if(old?.messageId&&old.channelId!==channel.id){const previous=await guild.channels.fetch(old.channelId).catch(()=>null);if(previous?.type===ChannelType.GuildText){const m=await previous.messages.fetch(old.messageId).catch(()=>null);if(m && m.author.id===client.user?.id)await m.edit({content:'이 TTS 패널은 다른 채널로 이동했습니다.',embeds:[],components:[]}).catch(()=>{});}}
}
export async function disablePanel(guildId:string){
 const cfg=panelConfig(guildId);setPanel(guildId,undefined);const s=sessions.get(guildId);if(s)s.textChannelId=undefined;
 if(cfg?.messageId){const ch=await client.channels.fetch(cfg.channelId).catch(()=>null);if(ch?.type===ChannelType.GuildText){const m=await ch.messages.fetch(cfg.messageId).catch(()=>null);if(m && m.author.id===client.user?.id)await m.edit({content:'TTS 전용 채널 설정이 해제되었습니다.',embeds:[],components:[]});}}
}
function profileText(guildId:string,userId:string){const p=personal(guildId,userId),now=basicVoice(p.preset).id,open=perkOpen('voice',guildId,userId);return `🎙 **${p.preset}**${now!==p.preset&&!open?` (추천하기 전에는 ${now} 목소리로 읽어요)`:''}\n속도 **${p.speed}배** · 피치 **${p.pitch}Hz** · 음량 **${p.volume}%**\n내 읽기: **${p.enabled?'켜짐':'꺼짐'}** · 이름 읽기: **${p.announce?'켜짐':'꺼짐'}**\n${detailTexts(p).length?`세부 설정: ${detailTexts(p).join(' · ')}\n`:''}${!open&&isPaidEffect(p.effect)?'소리 효과는 추천하면 들려요.\n':''}효과, 저음과 고음, 말끝은 \`/음성 개인설정\`에서 바꿀 수 있어요.\n설정은 서버별로 저장되며 다음 읽기 요청부터 적용됩니다.`;}
export async function handleTtsPanel(i:Interaction):Promise<boolean>{
 if(i.isAutocomplete?.()&&i.commandName==='음성'){
  const query=String(i.options.getFocused()).toLowerCase(),open=!i.guildId||perkOpen('voice',i.guildId,i.user.id);await i.respond(presets.filter(p=>(p.id+' '+p.label).toLowerCase().includes(query)).slice(0,25).map(p=>({name:p.label+(open||isBasicVoice(p)?'':' (추천하면 열려요)'),value:p.id})));return true;
 }
 if(!(i.isButton()||i.isStringSelectMenu()||i.isModalSubmit())||!i.customId.startsWith('tts:'))return false;
 try{
  const action=i.customId.slice(4);
  // 미리듣기 버튼은 /음성 목소리 답장에도 붙어서 어느 채널에서나 눌러요.
  if(!i.guild||(action!=='sample'&&panelConfig(i.guild.id)?.channelId!==i.channelId))throw new Error('현재 TTS 전용 채널의 패널에서 사용해주세요.');
  const guild=i.guild,p=personal(guild.id,i.user.id);
  if(action==='settings'&&i.isButton()){
   const modal=new ModalBuilder().setCustomId('tts:save').setTitle('내 TTS 설정');
   for(const [id,label,value]of [['speed','속도 (0.5~2배)',p.speed],['pitch','피치 (-50~50Hz)',p.pitch],['volume','음량 (0~100%)',p.volume],['shift','변조 (굵게 -12 ~ 가늘게 12)',p.shift]])modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId(String(id)).setLabel(String(label)).setStyle(TextInputStyle.Short).setValue(String(value)).setRequired(true).setMaxLength(6)));
   await i.showModal(modal);return true;
  }
  await i.deferReply({ephemeral:true});
  if(action==='category'&&i.isStringSelectMenu()){await i.editReply({content:'본인에게 적용할 목소리를 골라주세요.',components:[voiceMenu(i.values[0],perkOpen('voice',guild.id,i.user.id))]});return true;}
  let result='';
  if(action==='save'&&i.isModalSubmit()){
   const values=['speed','pitch','volume','shift'].map(k=>i.fields.getTextInputValue(k).trim());if(values.some(x=>!x||!/^[-+]?\d+(\.\d+)?$/.test(x)))throw new Error('각 항목에 올바른 숫자를 입력해주세요.');
   setPersonal(guild.id,i.user.id,{speed:Number(values[0]),pitch:Number(values[1]),volume:Number(values[2]),shift:Number(values[3])});result=profileText(guild.id,i.user.id);
  }else if(action==='voice'&&i.isStringSelectMenu()){setPersonal(guild.id,i.user.id,{preset:i.values[0]});await i.editReply({content:profileText(guild.id,i.user.id),components:sampleRow(guild.id),allowedMentions:{parse:[]}});return true;}
  else if(action==='profile')result=profileText(guild.id,i.user.id);
  else if(action==='reset'){resetPersonal(guild.id,i.user.id);result='✅ 내 설정을 초기화했습니다.\n'+profileText(guild.id,i.user.id);}
  else if(action==='enabled'){
   setPersonal(guild.id,i.user.id,{enabled:!p.enabled});
   if(p.enabled){const s=sessions.get(guild.id);if(s){s.remove(x=>x.userId===i.user.id);schedulePanel(guild.id);}}
   result=profileText(guild.id,i.user.id);
  }
  else if(action==='announce'){setPersonal(guild.id,i.user.id,{announce:!p.announce});result=profileText(guild.id,i.user.id);}
  else if(action==='refresh'){schedulePanel(guild.id);result='✅ 패널을 갱신합니다.';}
  else if(action==='automatic'||action==='privacy'||action==='clearChat'){
   const member=await guild.members.fetch(i.user.id);if(!canManageHere(member,'tts',!!i.channel&&'permissionsFor'in i.channel&&!!i.channel.permissionsFor(member)?.has(PermissionFlagsBits.ManageChannels)))throw new Error('이 채널의 채널 관리 권한이 있거나 TTS 관리를 맡은 사람만 바꿀 수 있어요.');
   const cfg=panelConfig(guild.id)!;const next={...cfg};if(action==='automatic'){next.automatic=!cfg.automatic;const s=sessions.get(guild.id);if(s)s.textChannelId=next.automatic?cfg.channelId:undefined;}
   else if(action==='clearChat'){
    next.clearChat=!cfg.clearChat;
    const me=await guild.members.fetchMe();if(next.clearChat&&(!i.channel||!('permissionsFor'in i.channel)||!i.channel.permissionsFor(me)?.has(PermissionFlagsBits.ManageMessages)))throw new Error('자동삭제를 켜려면 봇에 이 채널의 메시지 관리 권한이 필요합니다.');
   }else next.showText=!cfg.showText;
   setPanel(guild.id,next);schedulePanel(guild.id);result=action==='automatic'?`자동 읽기: ${next.automatic?'켜짐':'꺼짐'}`:action==='clearChat'?`채팅 자동삭제: ${next.clearChat?'켜짐 · 읽기 대기열에 들어간 새 채팅부터 삭제됩니다.':'꺼짐'}`:`문장 표시: ${next.showText?'켜짐':'꺼짐'}`;
  }else{
   const member=await guild.members.fetch(i.user.id),channel=member.voice.channel;
   if(!channel||channel.type!==ChannelType.GuildVoice)throw new Error('먼저 일반 음성 채널에 들어가주세요.');
   let s=sessions.get(guild.id);if(s&&s.voiceChannelId!==channel.id)throw new Error('봇과 같은 음성 채널에서 사용해주세요.');
   if(action==='join'){
    const me=await guild.members.fetchMe();if(!channel.permissionsFor(me).has([PermissionFlagsBits.ViewChannel,PermissionFlagsBits.Connect,PermissionFlagsBits.Speak]))throw new Error('봇에 채널 보기·연결·말하기 권한이 필요합니다.');
    s=await joinTts(guild,channel.id);result='✅ 입장했습니다. 전용 채널에 글을 쓰거나 미리듣기를 눌러보세요.';
   }else{
    if(!s)throw new Error('먼저 입장 버튼을 눌러주세요.');
    if(action==='sample'){s.enqueue(TEST_VOICE_TEXT,i.channelId??'',i.user.id);result='✅ 미리듣기를 대기열에 추가했습니다.';}
    else if(action==='pause'){if(s.player.state.status==='paused'){s.player.unpause();result='▶️ 재생을 이어갑니다.';}else if(s.player.state.status==='playing'){s.player.pause();result='⏸️ 일시정지했습니다.';}else throw new Error('현재 재생 중인 음성이 없습니다.');}
    else if(action==='skip'){s.stop(false);result='⏭️ 건너뛰었습니다.';}
    else if(action==='stop'){s.stop();result='⏹️ 재생과 대기열을 비웠습니다.';}
    else if(action==='leave'){s.destroy();result='✅ 퇴장했습니다.';}
    else throw new Error('지원하지 않는 패널 동작입니다.');
   }
   schedulePanel(guild.id);
  }
  await i.editReply(action==='sample'?sampleReply(guild.id,result):{content:result,allowedMentions:{parse:[]}});
 }catch(error){const content=error instanceof Error?error.message:'패널 처리에 실패했습니다.';if(i.customId==='tts:sample'&&i.guildId&&i.deferred){await i.editReply(sampleReply(i.guildId,content)).catch(()=>{});return true;}if(i.isRepliable()){if(i.deferred||i.replied)await i.editReply({content}).catch(()=>{});else await i.reply({content,ephemeral:true}).catch(()=>{});}}
 return true;
}
