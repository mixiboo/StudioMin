const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
fs.mkdirSync('tmp',{recursive:true});
const dir=fs.mkdtempSync(path.resolve('tmp/studio-profanity-'));
process.env.PROFANITY_FILE=path.join(dir,'profanity.json');
process.env.TTS_SETTINGS_FILE=path.join(dir,'tts.json');
process.env.TTS_OPTIONS_FILE=path.join(dir,'tts-options.json');
const p=require('../dist/services/profanity');

test('욕설 변형을 잡는다',()=>{
 for(const s of ['씨발','시발','씨빨 진짜','ㅅㅂ','ㅆㅣㅂㅏㄹ','씨.발','씨1발','씨 발','개 새 끼','개색끼야','병1신','ㅂㅅ','존나 좋네','F.U.C.K you','쉬발','지랄하네'])
  assert.ok(p.findProfanity(s,'g'),s);
});
test('일반 문장은 막지 않는다',()=>{
 for(const s of ['안녕하세요','2시 발표 있어요','시발점에서 출발','새끼 고양이 귀엽다','아이 씨 발라드 좋아','조조 영화 보러 가자','좋지','미친 듯이 좋다','씹어 먹어','병원 신관','지난 랄라'])
  assert.equal(p.findProfanity(s,'g'),undefined,s);
});
test('서버별 차단·예외 단어와 끄기',()=>{
 assert.equal(p.findProfanity('바보야','g'),undefined);
 p.addWord('g','blocked','바보');assert.ok(p.findProfanity('바 보 야','g'));
 assert.throws(()=>p.addWord('g','blocked','바보'));
 p.removeWord('g','blocked','바보');assert.equal(p.findProfanity('바보야','g'),undefined);
 p.addWord('g','allowed','시발역');assert.equal(p.findProfanity('시발역','g'),undefined);
 p.setFilterEnabled('g',false);assert.equal(p.findProfanity('씨발','g'),undefined);
 assert.ok(p.findProfanity('씨발','g',true));
 assert.ok(p.findProfanity('씨발','다른서버'));
 const saved=JSON.parse(fs.readFileSync(process.env.PROFANITY_FILE,'utf8'));assert.equal(saved.guilds.g.enabled,false);
});
test('TTS는 욕설 대신 \'욕설은 읽을 수 없어요\'라고 말하고, 안내를 끄면 건너뛰고 글로 알린다',async()=>{
 const {EventEmitter}=require('node:events');const {Collection}=require('discord.js');
 const {TtsSession,sessions,readAutomatic}=require('../dist/services/tts');
 const {setTtsOptions}=require('../dist/services/ttsOptions');
 const connection=new EventEmitter();connection.state={status:'ready'};connection.subscribe=()=>{};connection.destroy=()=>{connection.state.status='destroyed';};
 const guild={id:'욕설서버',channels:{cache:new Collection()},members:{fetch:async()=>({voice:{channelId:'v'}})}};
 const s=new TtsSession(guild,connection,'v');sessions.set(guild.id,s);s.textChannelId='t';
 s.pump=async()=>{};
 s.enqueue('야 씨발','t','u');
 assert.equal(s.queue.at(-1).text,'욕설은 읽을 수 없어요.');
 s.enqueue('tlqkf 뭐야','t','u');
 assert.equal(s.queue.at(-1).text,'욕설은 읽을 수 없어요.');
 p.addWord(guild.id,'blocked','바보');
 s.enqueue('바보야','t','u');
 assert.equal(s.queue.at(-1).text,'욕설은 읽을 수 없어요.');
 s.enqueue('안녕하세요','t','u');
 assert.equal(s.queue.at(-1).text,'안녕하세요');
 // 욕설 필터를 끄면 그대로 읽어요.
 p.setFilterEnabled(guild.id,false);s.queue.length=0;
 s.enqueue('바보야','t','u');assert.equal(s.queue.at(-1).text,'바보야');
 p.setFilterEnabled(guild.id,true);s.queue.length=0;
 // 안내 말하기를 끄면 예전처럼 건너뛰고 글로만 알려요.
 setTtsOptions(guild.id,{profanityNotice:false});
 assert.throws(()=>s.enqueue('야 씨발','t','u'),/욕설이 들어간 글은 제가 읽을 수 없어요/);
 assert.equal(s.queue.length,0);
 const replies=[];
 await readAutomatic({guild,guildId:guild.id,channelId:'t',author:{id:'u',bot:false},content:'ㅅㅂ 뭐야',reply:async o=>{replies.push(o.content);return {delete:async()=>{}};}});
 assert.equal(replies.length,1);assert.match(replies[0],/읽을 수 없어요/);
 s.destroy();
});
