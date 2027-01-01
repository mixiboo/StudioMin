const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {test}=require('node:test'),assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const {spawnSync}=require('node:child_process');
fs.mkdirSync('tmp',{recursive:true}); {const d=fs.mkdtempSync(path.resolve('tmp/studiomin-panel-'));process.env.TTS_SETTINGS_FILE=path.join(d,'prefs.json');process.env.TTS_OPTIONS_FILE=path.join(d,'options.json');process.env.AUTO_DELETE_FILE=path.join(d,'auto.json');}
const prefs=require('../dist/services/ttsSettings');
const panel=require('../dist/services/ttsPanel');
const {sessions}=require('../dist/services/tts');
const {readAutomatic}=require('../dist/services/tts');

test('여성 10·남성 10·로봇 2·웃긴 24·변신 12 프리셋의 고유성 및 실제 음성 기반 확인',()=>{
 assert.equal(prefs.presets.length,76);assert.equal(new Set(prefs.presets.map(p=>p.id)).size,76);assert.equal(new Set(prefs.presets.map(p=>p.label)).size,76);
 assert.equal(prefs.presets.filter(p=>p.label.startsWith('여성')).length,10);
 assert.equal(prefs.presets.filter(p=>p.label.startsWith('남성')).length,10);
 assert.equal(prefs.presets.filter(p=>p.label.startsWith('로봇')).length,2);
 assert.equal(new Set(prefs.presets.map(p=>p.voice)).size,14);
});
test('개인 설정은 사용자와 서버별로 독립 저장되고 새 프로세스에서도 유지',()=>{
 prefs.setPersonal('서버1','나',{preset:'현수',speed:1.2,pitch:-20,volume:55});
 assert.equal(prefs.personal('서버1','다른사람').preset,'선히');assert.equal(prefs.personal('서버2','나').preset,'선히');
 const result=spawnSync(process.execPath,['-e',"console.log(JSON.stringify(require('./dist/services/ttsSettings').personal('서버1','나')))"],{cwd:process.cwd(),env:process.env,encoding:'utf8'});
 assert.equal(result.status,0);assert.equal(JSON.parse(result.stdout).speed,1.2);
 assert.throws(()=>prefs.setPersonal('서버1','나',{speed:3}),/범위/);
 assert.throws(()=>prefs.setPersonal('서버1','나',{pitch:NaN}),/범위/);
 assert.equal(prefs.personal('서버1','나').speed,1.2);
});
test('패널의 Discord 제한과 현재 문장·대기열·문장 숨김',()=>{
 prefs.setPanel('테스트',{channelId:'방',automatic:true,showText:true});
 sessions.set('테스트',{voiceChannelId:'음성',phase:'재생 중',player:{state:{status:'playing'}},current:{text:'현재 문장'},queue:[{userId:'123',text:'다음 문장'}]});
 try{
  const payload=panel.panelPayload('테스트');assert.equal(payload.components.length,3);
  payload.components.forEach(row=>row.toJSON());assert.equal(payload.components[0].toJSON().components[0].options.length,8);
  // 웹 대시보드를 쓰면 목소리 메뉴 대신 설정 링크 버튼이 생기고 버튼은 7개만 남음
  process.env.PUBLIC_DASHBOARD_URL='https://bot.example';process.env.DISCORD_CLIENT_SECRET='x';
  try{
   const web=panel.panelPayload('테스트').components.map(r=>r.toJSON());assert.equal(web.length,2);
   const buttons=web.flatMap(r=>r.components);assert.equal(buttons.length,7);
   const link=buttons.find(b=>b.style===5);assert.equal(link.url,'https://bot.example/settings?guild=테스트');assert.equal(link.label,'⚙️ 설정');
  }finally{delete process.env.PUBLIC_DASHBOARD_URL;delete process.env.DISCORD_CLIENT_SECRET;}
  assert.match(JSON.stringify(payload.embeds[0].toJSON()),/현재 문장/);
  prefs.setPanel('테스트',{channelId:'방',automatic:true,showText:false});
  const hidden=JSON.stringify(panel.panelPayload('테스트').embeds[0].toJSON());assert.doesNotMatch(hidden,/현재 문장|다음 문장/);
 }finally{sessions.delete('테스트');}
});
function interaction(action,user='나'){
 const replies=[];return {customId:'tts:'+action,guild:{id:'테스트'},channelId:'방',user:{id:user},isButton:()=>true,isStringSelectMenu:()=>false,isModalSubmit:()=>false,isRepliable:()=>true,deferReply:async function(){this.deferred=true;},editReply:async v=>replies.push(v),reply:async v=>replies.push(v),replies};
}
test('목소리 메뉴는 누른 사용자에게만 적용',async()=>{
 const i=interaction('voice');i.isButton=()=>false;i.isStringSelectMenu=()=>true;i.values=['로봇-메탈'];
 await panel.handleTtsPanel(i);assert.equal(prefs.personal('테스트','나').preset,'로봇-메탈');assert.equal(prefs.personal('테스트','다른사람').preset,'선히');
});
test('잘못된 개인 설정 입력은 저장하지 않음',async()=>{
 const i=interaction('save');i.isButton=()=>false;i.isModalSubmit=()=>true;i.fields={getTextInputValue:k=>({speed:'잘못된값',pitch:'0',volume:'80',shift:'0'}[k])};
 await panel.handleTtsPanel(i);assert.match(i.replies[0].content,/숫자/);assert.equal(prefs.personal('테스트','나').speed,1);
});
test('다른 음성 채널의 사용자는 재생을 중지할 수 없음',async()=>{
 const i=interaction('stop');let stopped=false;
 i.guild.members={fetch:async()=>({voice:{channel:{id:'다른음성',type:2}}})};sessions.set('테스트',{voiceChannelId:'음성',stop:()=>{stopped=true;}});
 try{await panel.handleTtsPanel(i);assert.equal(stopped,false);assert.match(i.replies[0].content,/같은 음성/);}finally{sessions.delete('테스트');}
});
test('패널 복원은 기존 메시지를 수정하며 동시 요청에도 중복 생성하지 않음',async()=>{
 let sent=0,edited=0;
 const msg={id:'메시지',author:{id:'봇'},edit:async()=>{edited++;}};
 const ch={type:0,messages:{fetch:async()=>msg},send:async()=>{sent++;return msg;}};
 const client=new EventEmitter();client.user={id:'봇'};client.channels={fetch:async()=>ch};panel.startPanels(client);
 prefs.setPanel('복원',{channelId:'방',automatic:true,showText:true});
 await Promise.all([panel.refreshPanel('복원'),panel.refreshPanel('복원')]);assert.equal(sent,1);
 await panel.refreshPanel('복원');assert.equal(sent,1);assert.equal(edited,1);
});
test('일시적인 Discord 조회 오류 때 새 패널을 중복 생성하지 않음',async()=>{
 let sent=0;const client=new EventEmitter();client.user={id:'봇'};client.channels={fetch:async()=>({type:0,messages:{fetch:async()=>{throw {code:50013};}},send:async()=>{sent++;}})};panel.startPanels(client);
 prefs.setPanel('오류',{channelId:'방',messageId:'기존',automatic:true,showText:true});
 await assert.rejects(panel.refreshPanel('오류'));assert.equal(sent,0);
});
test('카테고리 메뉴는 Discord 25개 제한을 지키며 76개 프리셋을 모두 제공',()=>{
 const ids=[];
 for(const name of ['pretty','handsome','female','male','azure','robot','funny','morph']){const options=panel.voiceMenu(name).toJSON().components[0].options;assert.ok(options.length<=25);ids.push(...options.map(x=>x.value));}
 assert.equal(ids.length,76);assert.equal(new Set(ids).size,76);
 assert.equal(prefs.presets.filter(p=>p.label.startsWith('웃긴')).length,24);assert.equal(prefs.presets.filter(p=>p.label.startsWith('변신')).length,12);
});
test('자동삭제는 대기열 접수 후에만 실행하고 실패한 요청·다른 음성방·봇 글은 보존',async()=>{
 prefs.setPanel('삭제',{channelId:'채팅',automatic:true,showText:true,clearChat:true});
 const order=[];let reject=false;
 const s={voiceChannelId:'음성',textChannelId:'채팅',enqueue:()=>{if(reject)throw Error('대기열 제한');order.push('접수');}};
 sessions.set('삭제',s);
 const msg={guild:{id:'삭제',members:{fetch:async()=>({voice:{channelId:'음성'}})}},author:{id:'사람',bot:false},channelId:'채팅',content:'검사',delete:async()=>{order.push('삭제');}};
 try{
  await readAutomatic(msg);assert.deepEqual(order,['접수','삭제']);
  order.length=0;reject=true;await readAutomatic(msg);assert.deepEqual(order,[]);
  reject=false;msg.author.bot=true;await readAutomatic(msg);assert.deepEqual(order,[]);
  msg.author.bot=false;msg.guild.members.fetch=async()=>({voice:{channelId:'다른음성'}});await readAutomatic(msg);assert.deepEqual(order,[]);
 }finally{sessions.delete('삭제');}
});
test('삭제 권한 실패는 패널 경고로 표시하고 처리되지 않은 오류를 내보내지 않음',async()=>{
 prefs.setPanel('삭제오류',{channelId:'채팅',automatic:true,showText:true,clearChat:true});
 const s={voiceChannelId:'음성',textChannelId:'채팅',enqueue:()=>{}};sessions.set('삭제오류',s);
 try{await readAutomatic({guild:{id:'삭제오류',members:{fetch:async()=>({voice:{channelId:'음성'}})}},author:{id:'사람',bot:false},channelId:'채팅',content:'검사',delete:async()=>{throw Error('권한 없음');}});assert.match(s.warning,/메시지 관리 권한/);}
 finally{sessions.delete('삭제오류');}
});
test('목소리 명령어 자동완성은 25개 제한과 검색을 지원',async()=>{
 let choices;await panel.handleTtsPanel({isAutocomplete:()=>true,commandName:'음성',options:{getFocused:()=>''},respond:async x=>{choices=x;}});assert.equal(choices.length,25);
 await panel.handleTtsPanel({isAutocomplete:()=>true,commandName:'음성',options:{getFocused:()=> '다람쥐'},respond:async x=>{choices=x;}});assert.equal(choices[0].value,'다람쥐');
});
test('최근 메시지는 최신 10개만 저장하고 간소화한 패널에는 표시하지 않음',()=>{
 prefs.setPanel('기록',{channelId:'방',automatic:true,showText:true});
 for(let n=1;n<=12;n++)prefs.recordMessage('기록','123',`문장${n}`);
 assert.deepEqual(prefs.messageHistory('기록').map(h=>h.text),['문장12','문장11','문장10','문장9','문장8','문장7','문장6','문장5','문장4','문장3']);
 const embed=panel.panelPayload('기록').embeds[0].toJSON();
 assert.equal(embed.description,undefined);
 assert.ok(embed.fields.length<=3);assert.doesNotMatch(JSON.stringify(embed),/문장12/);
});
test('읽기 설정: 답장·전달·첨부·스포일러·이름·봇 메시지',async()=>{
 const {speechFor}=require('../dist/services/tts');
 const {DEFAULT_OPTIONS}=require('../dist/services/ttsOptions');
 const o=(x={})=>({...DEFAULT_OPTIONS,...x});
 const user=(id,name)=>({id,username:name,globalName:null,bot:false});
 const guild={id:'읽기',members:{cache:new Map([['2',{displayName:'친구별명'}]])}};
 const base=(x={})=>({guild,author:user('1','minjun'),member:{displayName:'민준'},content:'',attachments:new Map(),stickers:new Map(),type:0,mentions:{},...x});
 assert.equal(await speechFor(base({content:'안녕'}),{},o()),'안녕');
 assert.equal(await speechFor(base({content:'안녕',type:19,mentions:{repliedUser:user('2','friend')}}),{},o()),'민준님이 친구별명님에게 답장을 보냈어요. 안녕');
 assert.equal(await speechFor(base({content:'안녕',type:19,mentions:{repliedUser:user('2','friend')}}),{},o({replies:false})),'안녕');
 assert.equal(await speechFor(base({content:'',reference:{type:1},messageSnapshots:new Map([['x',{content:'전달된 글'}]])}),{},o()),'민준님이 메시지를 전달했어요. 전달된 글');
 assert.equal(await speechFor(base({attachments:new Map([['a',{contentType:'image/png'}],['b',{contentType:'image/jpeg'}]])}),{},o()),'사진 2장을 보냈어요.');
 assert.equal(await speechFor(base({attachments:new Map([['a',{contentType:'image/png'}]])}),{},o({attachments:false})),'');
 assert.equal(await speechFor(base({content:'범인은 ||민준||'}),{},o({spoilers:false})),'범인은');
 assert.match(await speechFor(base({content:'범인은 ||민준||'}),{},o()),/민준/);
 assert.equal(await speechFor(base({content:'하이'}),{lastSpeaker:'9'},o({speakerName:true})),'민준 님, 하이');
 assert.equal(await speechFor(base({content:'하이'}),{lastSpeaker:'1'},o({speakerName:true})),'하이');
 assert.equal(await speechFor(base({content:'하이'}),{lastSpeaker:'9'},o({speakerName:true,useDiscordName:true})),'minjun 님, 하이');
 assert.equal(await speechFor(base({content:'공지',author:{...user('5','알림봇'),bot:true},member:null}),{},o()),'알림봇 님, 공지');
});
test('봇·웹훅 글은 설정을 켰을 때만 읽고 음성 채널 알림은 켠 것만 읽음',async()=>{
 const {announceVoiceEvents}=require('../dist/services/tts');
 const opts=require('../dist/services/ttsOptions');
 const got=[];sessions.set('알림',{voiceChannelId:'음성',textChannelId:'채팅',enqueue:(t)=>got.push(t)});
 const msg={guild:{id:'알림',members:{fetch:async()=>({voice:{channelId:'음성'}}),cache:new Map()}},client:{user:{id:'봇'}},author:{id:'다른봇',username:'다른봇',bot:true},channelId:'채팅',content:'봇 글',attachments:new Map(),type:0,mentions:{}};
 const vs=(channelId,extra={})=>({id:'7',channelId,guild:{id:'알림'},client:{user:{id:'봇'}},member:{displayName:'손님',user:{username:'guest',bot:false}},...extra});
 try{
  await readAutomatic(msg);assert.deepEqual(got,[]);
  opts.setTtsOptions('알림',{readBots:true});await readAutomatic(msg);assert.deepEqual(got,['다른봇 님, 봇 글']);
  got.length=0;
  announceVoiceEvents(vs(null),vs('음성'));assert.deepEqual(got,[]);
  opts.setTtsOptions('알림',{notifyJoin:true,notifyCamera:true});
  announceVoiceEvents(vs(null),vs('음성'));announceVoiceEvents(vs('음성'),vs(null));announceVoiceEvents(vs('음성',{selfVideo:false}),vs('음성',{selfVideo:true}));
  assert.deepEqual(got,['손님님이 들어왔어요.','손님님이 카메라를 켰어요.']);
 }finally{sessions.delete('알림');}
});
test('TTS 채팅 자동삭제 간격: 즉시가 아니면 예약해서 나중에 지움',async()=>{
 const {processDeletions}=require('../dist/services/autoDelete');
 assert.deepEqual(prefs.CLEAR_DELAYS.slice(0,3),[0,30,60]);assert.equal(prefs.CLEAR_DELAYS.at(-1),86400);
 prefs.setPanel('간격',{channelId:'채팅',automatic:true,showText:true,clearChat:true,clearDelay:60});
 let deleted=0;const s={voiceChannelId:'음성',textChannelId:'채팅',enqueue:()=>{}};sessions.set('간격',s);
 const msg={id:'m1',guildId:'간격',createdTimestamp:Date.now(),guild:{id:'간격',members:{fetch:async()=>({voice:{channelId:'음성'}}),cache:new Map()}},author:{id:'사람',bot:false},channelId:'채팅',content:'검사',delete:async()=>{deleted++;}};
 try{
  await readAutomatic(msg);assert.equal(deleted,0);
  const client={channels:{fetch:async()=>({isTextBased:()=>true,messages:{fetch:async()=>msg}})}};
  await processDeletions(client,Date.now()+30_000);assert.equal(deleted,0);
  await processDeletions(client,Date.now()+61_000);assert.equal(deleted,1);
 }finally{sessions.delete('간격');}
});
test('3분마다: 패널이 밀렸으면 맨 아래로 다시 보내고 이전 패널은 지움',async()=>{
 let sent=0,deleted=0,lastId='다른글';
 const oldMsg={id:'옛패널',author:{id:'봇'},delete:async()=>{deleted++;},edit:async()=>{}};
 const ch={type:0,messages:{fetch:async q=>typeof q==='object'?new Map([[lastId,{id:lastId}]]):oldMsg},send:async()=>{sent++;return {id:'새패널'};}};
 const client=new EventEmitter();client.user={id:'봇'};client.channels={fetch:async()=>ch};panel.startPanels(client);
 prefs.setPanel('밀림',{channelId:'방',messageId:'옛패널',automatic:true,showText:true});
 assert.equal(await panel.repostPanel('밀림'),true);assert.equal(sent,1);assert.equal(deleted,1);assert.equal(prefs.panelConfig('밀림').messageId,'새패널');
 lastId='새패널';assert.equal(await panel.repostPanel('밀림'),false);assert.equal(sent,1);
});
