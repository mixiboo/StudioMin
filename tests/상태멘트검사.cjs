const {test}=require('node:test');
const assert=require('node:assert/strict');
const {STATUS_MESSAGES,pickStatus,formatStatus,startStatusRotator,startManagerStatus}=require('../dist/services/statusRotator');
test('상태 멘트는 직전과 겹치지 않음',()=>{
 for(let prev=0;prev<STATUS_MESSAGES.length;prev++)for(const r of [0,0.3,0.5,0.99]){const n=pickStatus(prev,()=>r);assert.notEqual(n,prev);assert.ok(n>=0&&n<STATUS_MESSAGES.length);}
 assert.ok(STATUS_MESSAGES.every(m=>m.length<=128));
});
test('서버 수 치환과 주기적 변경',async()=>{
 assert.equal(formatStatus('{servers}개 서버',{guilds:{cache:{size:3}}}),'3개 서버');
 const sets=[];const client={guilds:{cache:{size:2}},user:{setPresence:p=>sets.push(p)}};
 const stop=startStatusRotator(client,20);
 await new Promise(r=>setTimeout(r,75));stop();
 assert.ok(sets.length>=3);assert.equal(sets[0].activities[0].type,4);
 for(let i=1;i<sets.length;i++)assert.notEqual(sets[i].activities[0].state,sets[i-1].activities[0].state);
});
test('두 봇 모두 자기 서버 수를 4번에 한 번 보여 줌',t=>{
 t.mock.timers.enable({apis:['setInterval']});
 for(const [start,size] of [[startStatusRotator,7],[startManagerStatus,3]]){
  const sets=[];const client={guilds:{cache:{size}},user:{setPresence:p=>sets.push(p.activities[0].state)}};
  const stop=start(client,10);t.mock.timers.tick(40);
  client.guilds.cache.size=size+1;t.mock.timers.tick(40);stop();
  const hit=n=>s=>s.includes(n+'개의 서버에서 일하는 중');
  assert.equal(sets.length,9);
  assert.ok(hit(size)(sets[0])&&hit(size)(sets[4])&&hit(size+1)(sets[8]));
  assert.equal(sets.filter(s=>s.includes('서버에서 일하는 중')).length,3);
 }
});
test('서버 목록을 아직 못 받았으면 0개라고 하지 않음',()=>{
 const sets=[];startManagerStatus({guilds:{cache:{size:0}},user:{setPresence:p=>sets.push(p.activities[0].state)}},1e6)();
 assert.ok(!sets[0].includes('일하는 중'));
});
test('테스트 음성 문구',()=>{
 const {testVoiceText}=require('../dist/services/tts');
 assert.equal(testVoiceText('민준'),'안녕하세요 민쭌봇입니다. 볼륨이 적당한가요? 적당하지 않다면 지금 조절해보세요. 민준님이 테스트 음성을 재생했습니다.');
});
