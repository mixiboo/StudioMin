const {test}=require('node:test');
const assert=require('node:assert/strict');
const {STATUS_MESSAGES,pickStatus,formatStatus,startStatusRotator}=require('../dist/services/statusRotator');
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
test('테스트 음성 문구',()=>{
 const {testVoiceText}=require('../dist/services/tts');
 assert.equal(testVoiceText('민준'),'안녕하세요 민쭌봇입니다. 볼륨이 적당한가요? 적당하지 않다면 지금 조절해보세요. 민준님이 테스트 음성을 재생했습니다.');
});
