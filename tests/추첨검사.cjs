const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
fs.mkdirSync('tmp',{recursive:true});
const dir=fs.mkdtempSync(path.resolve('tmp/studio-gv-'));
process.env.GIVEAWAYS_FILE=path.join(dir,'giveaways.json');
const G=require('../dist/giveaway-utils');
const base=(id,o={})=>({messageId:id,channelId:'c',guildId:'g',prize:'니트로',winnerCount:1,endTime:Date.now()+60000,hostId:'h',isActive:true,...o});
const add=g=>{const a=G.loadGiveaways();a.push(g);G.saveGiveaways(a)};
const get=id=>G.loadGiveaways().find(x=>x.messageId===id);
function fakeClient({message,users=[]}={}){
 const sent=[],edits=[];
 const reactions=new Map();
 if(users!==null){const page=new Map(users.map(u=>[u,{id:u,bot:u==='bot'}]));page.lastKey=()=>[...page.keys()].pop();reactions.set('🎉',{users:{fetch:async()=>page}})}
 const msg=message===null?null:{id:'m',reactions:{cache:reactions},edit:async x=>edits.push(x)};
 const ch={isTextBased:()=>true,send:async x=>sent.push(x),messages:{fetch:async()=>{if(!msg)throw new Error('Unknown Message');return msg}}};
 return {client:{channels:{fetch:async()=>ch}},sent,edits};
}
test('지금 끝내기: 참가자 중에서 뽑고 끝남으로 저장',async()=>{
 add(base('1'));const f=fakeClient({users:['bot','a','b']});
 const r=await G.endGiveaway(f.client,'1');
 assert.equal(r.ended,true);assert.equal(r.winners.length,1);assert.ok(['a','b'].includes(r.winners[0]));
 assert.equal(get('1').isActive,false);assert.ok(get('1').endedAt);assert.equal(f.edits.length,1);
 const again=await G.endGiveaway(f.client,'1');assert.equal(again.ended,false);
});
test('🎉 반응이 없어도 끝나요(예전엔 진행 중으로 남음)',async()=>{
 add(base('2'));const f=fakeClient({users:null});
 const r=await G.endGiveaway(f.client,'2');
 assert.equal(r.ended,true);assert.deepEqual(r.winners,[]);assert.equal(get('2').isActive,false);
});
test('메시지가 지워졌어도 끝나요',async()=>{
 add(base('3'));const f=fakeClient({message:null});
 const r=await G.endGiveaway(f.client,'3');
 assert.equal(r.ended,true);assert.match(r.notice,/지워져/);assert.equal(get('3').isActive,false);
});
test('삭제와 7일 뒤 자동 삭제',()=>{
 add(base('4'));assert.throws(()=>G.deleteGiveaway('4','g'),/먼저 끝낸/);
 assert.equal(G.deleteGiveaway('1','다른서버'),false);
 assert.equal(G.deleteGiveaway('1','g'),true);assert.equal(get('1'),undefined);
 add(base('5',{isActive:false,endTime:Date.now()-8*86400e3}));// endedAt 없는 예전 기록은 마감 시각 기준
 assert.equal(G.cleanupGiveaways(),1);assert.equal(get('5'),undefined);
 assert.ok(get('2')&&get('4'));
 assert.equal(G.cleanupGiveaways(Date.now()+7*86400e3+1000),2);// 2·3은 지워지고 진행 중인 4는 남음
 assert.ok(get('4'));
});
