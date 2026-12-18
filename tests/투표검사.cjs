const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
fs.mkdirSync('tmp',{recursive:true});
const dir=fs.mkdtempSync(path.resolve('tmp/studio-polls-'));
process.env.POLLS_FILE=path.join(dir,'polls.json');
const P=require('../dist/services/polls');
const base=()=>({guildId:'g',channelId:'c',question:'점심?',options:['치킨','피자','떡볶이'],votes:{},multi:false,endsAt:Date.now()+60000,hostId:'h'});
test('하나만 선택: 바꾸기와 취소, 집계',()=>{
 P.createPoll('m1',base());
 assert.deepEqual(P.vote('m1','a',0),[0]);assert.deepEqual(P.vote('m1','a',1),[1]);
 P.vote('m1','b',1);P.vote('m1','c',2);
 assert.deepEqual(P.tally(P.getPoll('m1')),{counts:[0,2,1],voters:3});
 assert.deepEqual(P.vote('m1','c',2),[]);assert.equal(P.tally(P.getPoll('m1')).voters,2);
 assert.throws(()=>P.vote('m1','a',9));
 assert.ok(JSON.parse(fs.readFileSync(process.env.POLLS_FILE,'utf8')).polls.m1.votes.a);
 const e=P.pollEmbed(P.getPoll('m1'),true).toJSON();assert.match(e.description,/피자\*\*.*🏆/);
 assert.equal(P.pollButtons(P.getPoll('m1')).length,1);
});
test('중복 선택과 마감',async()=>{
 P.createPoll('m2',{...base(),multi:true,options:Array.from({length:7},(_,n)=>'선택'+n)});
 assert.deepEqual(P.vote('m2','a',3),[3]);assert.deepEqual(P.vote('m2','a',1),[1,3]);
 assert.equal(P.pollButtons(P.getPoll('m2')).length,2);
 const ended=await P.endPoll('m2');assert.equal(ended.question,'점심?');
 assert.ok(P.getPoll('m2').endedAt);assert.equal(P.activePolls('g').some(([id])=>id==='m2'),false);assert.equal(P.endedPolls('g')[0][0],'m2');assert.throws(()=>P.vote('m2','a',1),/끝난/);
 assert.equal(P.canManagePoll(base(),'h'),true);assert.equal(P.canManagePoll(base(),'x',{has:()=>false}),false);
});

test('끝난 투표: 수동 삭제, 7일 뒤 자동 삭제, 진행 중은 못 지움',async()=>{
 P.createPoll('m3',base());
 assert.throws(()=>P.deletePoll('m3'),/먼저 끝낸/);
 const r=await P.endPoll('m3');assert.ok(r.notice);// 봇 없이 끝내도 끝난 것으로 저장
 assert.equal(P.deletePoll('m3'),true);assert.equal(P.getPoll('m3'),undefined);
 P.createPoll('m4',base());await P.endPoll('m4');
 assert.equal(P.cleanupPolls(Date.now()+6*86400e3),0);
 assert.ok(P.cleanupPolls(Date.now()+7*86400e3+1000)>=1);assert.equal(P.endedPolls('g').length,0);
 assert.equal(P.getPoll('m4'),undefined);
});
test('봇이 메시지를 못 고쳐도 투표는 끝나요',async()=>{
 P.createPoll('m5',base());
 const msg={edit:async()=>{throw Object.assign(new Error('Missing Permissions'),{code:50013})},reply:async()=>{throw new Error('x')}};
 const client={channels:{fetch:async()=>({isTextBased:()=>true,messages:{fetch:async()=>msg}})}};
 const r=await P.endPoll('m5',client);
 assert.match(r.notice,/권한/);assert.ok(P.getPoll('m5').endedAt);
});
