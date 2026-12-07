const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
fs.mkdirSync('tmp',{recursive:true});
const dir=fs.mkdtempSync(path.resolve('tmp/studio-automod-'));
process.env.AUTOMOD_FILE=path.join(dir,'automod.json');
process.env.PROFANITY_FILE=path.join(dir,'p.json');
const m=require('../dist/services/moderation');
const {parseDuration}=require('../dist/commands/moderation/timeout');

test('꺼져 있으면 검사하지 않고, 켜면 욕설·초대 링크·도배를 잡는다',()=>{
 assert.equal(m.checkMessage('g','u','씨발'),undefined);
 m.setAutoMod('g',{enabled:true});
 assert.equal(m.checkMessage('g','u','씨발'),'욕설');
 assert.equal(m.checkMessage('g','u2','여기로 와 discord.gg/abc'),'다른 서버 초대 링크');
 const t=Date.now();
 for(let n=0;n<5;n++)assert.equal(m.checkMessage('g','u3','메시지'+n,t+n*100),undefined);
 assert.match(m.checkMessage('g','u3','메시지5',t+600),/빠른 연속/);
 assert.equal(m.checkMessage('g','u3','다음',t+700),undefined,'한 번 걸리면 기록을 비움');
 assert.equal(m.checkMessage('g','u4','안녕',t),undefined);assert.equal(m.checkMessage('g','u4','안녕',t+2000),undefined);
 assert.match(m.checkMessage('g','u4','안녕',t+4000),/반복/);
 assert.equal(m.checkMessage('g','u5','https://a.com https://b.com',t),undefined);
 assert.match(m.checkMessage('g','u5','https://c.com https://d.com',t+1000),/링크 도배/);
 m.setAutoMod('g',{spam:false});
 for(let n=0;n<8;n++)assert.equal(m.checkMessage('g','u6','같은말',t+n*100),undefined);
 assert.throws(()=>m.setAutoMod('g',{warnLimit:0}));
});
test('경고 누적 시 자동 타임아웃, 경고 삭제',async()=>{
 m.setAutoMod('g',{warnLimit:2,timeoutMinutes:5});
 const timeouts=[];
 const me={permissions:{has:()=>true},roles:{highest:{position:10}}};
 const guild={id:'g',ownerId:'owner',client:{user:{id:'bot'}},channels:{cache:new Map()},members:{fetchMe:async()=>me}};
 const member={id:'u',guild,user:{bot:false},permissions:{has:()=>false},roles:{highest:{position:1}},timeout:async d=>timeouts.push(d)};
 let r=await m.addWarning(member,'사유1','mod');assert.equal(r.count,1);assert.equal(r.timedOut,false);
 r=await m.addWarning(member,'사유2','mod');assert.equal(r.count,2);assert.equal(r.timedOut,true);assert.deepEqual(timeouts,[300000]);
 assert.equal(m.warningsOf('g','u').length,2);
 assert.equal(m.clearWarnings('g','u',1),1);assert.equal(m.warningsOf('g','u')[0].reason,'사유2');
 assert.equal(m.clearWarnings('g','u'),0);assert.throws(()=>m.clearWarnings('g','u'));
 const high={...member,roles:{highest:{position:10}}};assert.match(m.timeoutBlocker(high,me),/봇 역할/);
 assert.ok(JSON.parse(fs.readFileSync(process.env.AUTOMOD_FILE,'utf8')).guilds.g.enabled);
});
test('타임아웃 시간 해석',()=>{
 assert.equal(parseDuration('10분'),600000);assert.equal(parseDuration('1시간 30분'),5400000);
 assert.equal(parseDuration('2일'),172800000);assert.equal(parseDuration('30m'),1800000);assert.equal(parseDuration('15'),900000);
 assert.ok(Number.isNaN(parseDuration('아무거나')));assert.ok(Number.isNaN(parseDuration('10분 abc')));
});
