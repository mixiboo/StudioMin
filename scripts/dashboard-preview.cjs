// 실제 봇에 연결하지 않는 로컬 검사용 서버입니다.
const path=require('node:path'),fs=require('node:fs');
const dir=path.resolve('tmp/dashboard-preview');fs.mkdirSync(dir,{recursive:true});
process.env.TTS_SETTINGS_FILE=path.join(dir,'tts.json');process.env.AUTO_DELETE_FILE=path.join(dir,'delete.json');
process.env.ADMIN_PASSWORD='preview-only-password';process.env.WEB_PORT='18393';process.env.WEB_HOST='127.0.0.1';
const {Collection}=require('discord.js');
const channels=new Collection([['100000000000000001',{id:'100000000000000001',name:'노마이크',type:0,permissionsFor:()=>({has:()=>true})}],['100000000000000002',{id:'100000000000000002',name:'봇 명령어',type:0,permissionsFor:()=>({has:()=>true})}],['100000000000000003',{id:'100000000000000003',name:'함께 이야기',type:2}]]);
const guild={id:'100000000000000000',name:'민쭌봇 미리보기 서버',memberCount:128,channels:{cache:channels},members:{fetchMe:async()=>({})}};
require('../dist/services/ttsSettings').setPanel(guild.id,{channelId:'100000000000000001',messageId:'100000000000000010',automatic:true,showText:true,clearChat:false});
require('../dist/services/autoDelete').setRule(guild.id,'100000000000000002',300,'bots');
require('../dist/webPanel').startWebPanel({guilds:{cache:new Collection([[guild.id,guild]])}});
