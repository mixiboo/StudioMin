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
 assert.equal(P.getPoll('m2'),undefined);assert.throws(()=>P.vote('m2','a',1),/끝난/);
 assert.equal(P.canManagePoll(base(),'h'),true);assert.equal(P.canManagePoll(base(),'x',{has:()=>false}),false);
});
