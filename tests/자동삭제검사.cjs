const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
test('시간제 삭제: 예약 복구, 보호 대상, 권한 실패 재시도, 해제',async()=>{
 fs.mkdirSync('tmp',{recursive:true}); const dir=fs.mkdtempSync(path.resolve('tmp/studio-delete-'));
 process.env.AUTO_DELETE_FILE=path.join(dir,'settings.json');
 process.env.TTS_SETTINGS_FILE=path.join(dir,'tts.json');
 const modulePath=require.resolve('../dist/services/autoDelete');
 let api=require(modulePath);
 const now=Date.now(),deleted=[];
 const message=(id,extra={})=>({id,channelId:'c',guildId:'g',createdTimestamp:now,author:{bot:false},...extra});
 const messages=new Map();
 const client={channels:{fetch:async()=>({isTextBased:()=>true,messages:{fetch:async id=>messages.get(id)}})}};
 const add=(id,extra={})=>{const m=message(id,extra);m.delete=async()=>deleted.push(id);messages.set(id,m);api.scheduleDeletion(m);return m;};
 api.setRule('g','c',30);
 add('normal');add('bot',{author:{bot:true}});add('pin',{pinned:true});add('hook',{webhookId:'w'});
 await api.processDeletions(client,now+29999);assert.deepEqual(deleted,[]);
 delete require.cache[modulePath];api=require(modulePath);
 await api.processDeletions(client,now+30000);assert.deepEqual(deleted,['normal']);
 const later=add('later');later.pinned=true;
 await api.processDeletions(client,now+30000);assert.deepEqual(deleted,['normal']);
 add('cancel');api.setRule('g','c');await api.processDeletions(client,now+999999);assert.deepEqual(deleted,['normal']);
 assert.throws(()=>api.setRule('g','c',604801));
 api.setRule('g','c',1);const retry=add('retry');let attempts=0;
 retry.delete=async()=>{attempts++;if(attempts===1)throw {code:50013};deleted.push('retry');};
 await api.processDeletions(client,now+1000);await api.processDeletions(client,now+2000);assert.equal(attempts,1);
 await api.processDeletions(client,now+61000);assert.deepEqual(deleted,['normal','retry']);
 add('gone').delete=async()=>{throw {code:10008};};await api.processDeletions(client,now+1000);
 api.flushDeletions();assert.equal(JSON.parse(fs.readFileSync(process.env.AUTO_DELETE_FILE)).pending.length,0);
 for(const scope of ['all','bots','humans']){
  api.setRule('g','c',1,scope);
  for(const [suffix,extra] of [['human',{}],['bot',{author:{bot:true}}],['webhook',{webhookId:'w'}]])add(scope+suffix,extra);
  await api.processDeletions(client,now+1000);
  assert.equal(deleted.includes(scope+'human'),scope!=='bots');
  assert.equal(deleted.includes(scope+'bot'),scope!=='humans');
  assert.equal(deleted.includes(scope+'webhook'),scope!=='humans');
 }
 require('../dist/services/ttsSettings').setPanel('g',{channelId:'c',messageId:'panel',automatic:true,showText:true});
 api.setRule('g','c',1,'all');add('panel',{author:{bot:true}});add('pinned-all',{pinned:true});
 await api.processDeletions(client,now+1000);assert.ok(!deleted.includes('panel'));assert.ok(!deleted.includes('pinned-all'));
 assert.throws(()=>api.setRule('g','c',1,'invalid'));
 fs.rmSync(dir,{recursive:true,force:true});
});

