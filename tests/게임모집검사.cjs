const {test}=require('node:test');
const assert=require('node:assert/strict');
const R=require('../dist/services/gameRecruit');
test('한국 시간 표시',()=>{
 assert.equal(R.kstClock(Date.UTC(2026,11,11,12,5,9)),'21시05분09초');
 assert.equal(R.kstClock(Date.UTC(2026,11,11,15,0,0)),'00시00분00초');
});
test('모집 메시지 형식',()=>{
 const at=Date.UTC(2026,11,11,12,33,19);
 const m=R.recruitMessage({userId:'u1',roleId:'r1',game:'리그 오브 레전드',people:'3명',at});
 assert.equal(m.content,'<@u1> 님이 게임 모집을 시작했어요! <@&r1>');
 assert.deepEqual(m.allowedMentions,{users:['u1'],roles:['r1']});
 const e=m.embeds[0].toJSON();
 assert.equal(e.title,'🎮 리그 오브 레전드');
 const f=Object.fromEntries(e.fields.map(x=>[x.name,x.value]));
 assert.deepEqual(f,{'부른 사람':'<@u1>','대상':'<@&r1>','호출 시간':'21시33분19초','게임':'리그 오브 레전드','필요한 인원':'3명'});
 const e2=R.recruitMessage({userId:'u1',roleId:'r1',game:'롤',at}).embeds[0].toJSON();
 assert.equal(e2.fields.find(x=>x.name==='필요한 인원').value,'자유');
});
test('입력값 정리와 쿨타임',()=>{
 assert.equal(R.normalizePeople(' 3 '),'3명');assert.equal(R.normalizePeople(''),undefined);assert.equal(R.normalizePeople('2~3명'),'2~3명');
 assert.throws(()=>R.normalizePeople('0'));assert.throws(()=>R.normalizeGame('  '));
 assert.equal(R.normalizeGame('  발로   란트 '),'발로 란트');
 R.resetCooldowns();
 assert.equal(R.checkCooldown('g','u',1000),0);assert.equal(R.checkCooldown('g','u',31000),30);
 assert.equal(R.checkCooldown('g','x',31000),0);assert.equal(R.checkCooldown('g','u',61000),0);
});
test('패널 버튼과 명령어',()=>{
 const p=R.panelMessage('r9');
 assert.equal(p.components[0].toJSON().components[0].custom_id,'recruit:open:r9');
 const d=require('../dist/commands/game-recruit').data.toJSON();
 assert.equal(d.name,'게임모집');assert.deepEqual(d.options.map(o=>o.name),['시작','패널']);
});
test('버튼을 누르면 입력창, 제출하면 역할 태그 알림',async()=>{
 R.resetCooldowns();
 let modal;const sent=[],replies=[];
 const ok=await R.handleRecruitInteraction({isButton:()=>true,isModalSubmit:()=>false,customId:'recruit:open:r1',showModal:async m=>{modal=m.toJSON()}});
 assert.equal(ok,true);assert.equal(modal.custom_id,'recruit:modal:r1');
 const me={permissions:{has:()=>false}};
 const guild={id:'g',roles:{cache:new Map([['r1',{id:'r1',mentionable:true}]])},members:{me}};
 const channel={send:async o=>{sent.push(o);return o},permissionsFor:()=>({has:()=>true})};
 const vals={game:'마인크래프트',people:'4'};
 await R.handleRecruitInteraction({isButton:()=>false,isModalSubmit:()=>true,customId:'recruit:modal:r1',guild,channel,user:{id:'u1'},fields:{getTextInputValue:k=>vals[k]},reply:async o=>replies.push(o)});
 assert.equal(sent.length,1);assert.equal(sent[0].content,'<@u1> 님이 게임 모집을 시작했어요! <@&r1>');
 assert.match(replies[0].content,/보냈어요/);
 // 멘션 불가 역할이면 안내
 guild.roles.cache.set('r2',{id:'r2',mentionable:false});
 await R.handleRecruitInteraction({isButton:()=>false,isModalSubmit:()=>true,customId:'recruit:modal:r2',guild,channel,user:{id:'u2'},fields:{getTextInputValue:k=>vals[k]},reply:async o=>replies.push(o)});
 assert.match(replies[1].content,/태그할 수 없어요/);assert.equal(sent.length,1);
});
