const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
fs.mkdirSync('tmp',{recursive:true});
const dir=fs.mkdtempSync(path.resolve('tmp/studio-levels-'));
process.env.LEVELS_FILE=path.join(dir,'levels.json');
const L=require('../dist/services/levels');
test('레벨 계산',()=>{
 assert.deepEqual(L.levelInfo(0),{level:0,current:0,needed:100});
 assert.equal(L.levelInfo(100).level,1);assert.equal(L.levelInfo(99).level,0);
 assert.equal(L.levelInfo(100+155).level,2);
});
test('채팅 쿨다운, 레벨업, 순위, 저장',()=>{
 const t=1_000_000;
 assert.equal(L.grantXp('g','a',60,t,60000),undefined);
 assert.equal(L.grantXp('g','a',60,t+1000,60000),undefined);assert.equal(L.userXp('g','a'),60);
 assert.equal(L.grantXp('g','a',60,t+60000,60000),1);
 L.grantXp('g','b',500);
 assert.deepEqual(L.leaderboard('g').map(u=>u.id),['b','a']);assert.equal(L.rankOf('g','a').rank,2);
 L.flushLevels();assert.equal(JSON.parse(fs.readFileSync(process.env.LEVELS_FILE,'utf8')).guilds.g.users.a.xp,120);
 L.setXp('g','a',0);assert.equal(L.userXp('g','a'),0);
});
test('음성 경험치: 2명 이상, 음소거 제외, 레벨업 시 보상 역할',async()=>{
 const added=[];
 const role={id:'r1',position:1,managed:false};
 const mk=(id,voice={})=>({id,user:{bot:false},voice,roles:{cache:new Map(),add:async r=>{added.push([id,r.id]);}},guild:null});
 const a=mk('va'),b=mk('vb'),muted=mk('vm',{selfMute:true});
 const members=new Map([[a.id,a],[b.id,b],[muted.id,muted]]);members.filter=f=>{const m=new Map([...members].filter(([,v])=>f(v)));return m;};
 const sent=[];
 const text={isTextBased:()=>true,send:async o=>sent.push(o.content)};
 const guild={id:'vg',afkChannelId:null,members:{me:{permissions:{has:()=>true},roles:{highest:{position:5}}}},roles:{cache:new Map([['r1',role]])},channels:{cache:new Map([['v',{id:'v',type:2,members}],['t',text]])}};
 for(const m of members.values())m.guild=guild;
 L.setLevelSettings('vg',{announceChannelId:'t',rewards:{'1':'r1'}});
 L.setXp('vg','va',95);
 await L.tickVoice({guilds:{cache:new Map([['vg',guild]])}});
 assert.equal(L.userXp('vg','va'),105);assert.equal(L.userXp('vg','vb'),10);assert.equal(L.userXp('vg','vm'),0);
 assert.deepEqual(added,[['va','r1']]);assert.match(sent[0],/레벨 1/);
});

test('채팅 횟수·음성 시간 기록과 개발자 직접 수정',()=>{
 assert.equal(L.totalXpFor(0),0);assert.equal(L.totalXpFor(2),L.xpForNext(0)+L.xpForNext(1));
 const st=L.setUserStats('g2','u',{level:5,messages:10,voiceMinutes:61});
 assert.equal(st.level,5);assert.equal(st.current,0);assert.equal(st.messages,10);assert.equal(st.voiceMinutes,61);
 L.setXp('g2','u',0);assert.equal(L.userStats('g2','u').messages,10); // 경험치를 0으로 해도 기록은 남음
 assert.throws(()=>L.setUserStats('g2','u',{messages:1.5}),/정수/);
 L.setUserStats('g2','u',{xp:0,messages:0,voiceMinutes:0});assert.equal(L.userStats('g2','u').messages,0);
});

test('실시간 랭킹: 음성 시간·채팅 횟수·레벨 순위와 합계',()=>{
 process.env.LIVE_RANKING_FILE=path.join(path.dirname(process.env.LEVELS_FILE||require('node:os').tmpdir()+'/x'),'live.json');
 const R=require('../dist/services/liveRanking');
 L.setUserStats('g3','a',{xp:500,messages:3,voiceMinutes:125});L.setUserStats('g3','b',{xp:100,messages:30,voiceMinutes:5});
 assert.deepEqual(L.rankBy('g3','voiceMinutes').map(x=>x.id),['a','b']);assert.deepEqual(L.rankBy('g3','messages').map(x=>x.id),['b','a']);
 assert.deepEqual(L.guildTotals('g3'),{members:2,messages:33,voiceMinutes:130});
 assert.equal(R.formatMinutes(125),'2시간 5분');assert.equal(R.formatMinutes(5),'5분');assert.equal(R.formatMinutes(60),'1시간');
 const e=R.rankingEmbed('g3','스튜디오').toJSON();
 assert.equal(e.fields.length,3);assert.match(e.fields[0].value,/<@a> · \*\*2시간 5분/);assert.match(e.fields[1].value,/<@b> · \*\*30회/);assert.match(e.description,/2시간 10분/);
});
