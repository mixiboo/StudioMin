const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {spawn}=require('node:child_process');

test('웹 패널 시작, 로그인, 관리자 화면 스크립트와 인증 차단', async()=>{
 const child=spawn(process.execPath,['-e',"require('./dist/webPanel').startWebPanel({guilds:{cache:new (require('discord.js').Collection)()}})"],{cwd:process.cwd(),env:{...process.env,ADMIN_PASSWORD:'local-test-password',WEB_PORT:'18392'},stdio:['ignore','pipe','pipe']});
 try {
   await new Promise((resolve,reject)=>{child.stdout.on('data',()=>resolve());child.on('exit',code=>reject(Error('패널 종료: '+code)));child.stderr.on('data',d=>reject(Error(String(d))));});
   const html=await (await fetch('http://127.0.0.1:18392/admin/legacy')).text();
   const script=html.match(/<script>([\s\S]*)<\/script>/)[1];
   new vm.Script(script);
   const ctx={document:{getElementById:()=>({addEventListener(){},focus(){},innerHTML:''})},fetch:async()=>({ok:false,json:async()=>({})})};
   vm.createContext(ctx);vm.runInContext(script,ctx);
   assert.match(vm.runInContext('shell()',ctx),/<section id="home"/);
   assert.equal((await fetch('http://127.0.0.1:18392/api/state')).status,401);
   const headers={'Content-Type':'application/json'};
   const dashboard=await (await fetch('http://127.0.0.1:18392/admin')).text();
   new vm.Script(dashboard.match(/<script>([\s\S]*)<\/script>/)[1]);
   assert.match(dashboard,/삭제 범위/);assert.match(dashboard,/TTS 스튜디오/);
   assert.equal((await fetch('http://127.0.0.1:18392/api/login',{method:'POST',headers:{...headers,origin:'https://untrusted.example'},body:'{}'})).status,403);
   assert.equal((await fetch('http://127.0.0.1:18392/api/login',{method:'POST',body:'{}'})).status,415);
   assert.equal((await fetch('http://127.0.0.1:18392/api/login',{method:'POST',headers,body:JSON.stringify({password:'wrong'})})).status,401);
   const login=await fetch('http://127.0.0.1:18392/api/login',{method:'POST',headers,body:JSON.stringify({password:'local-test-password'})});
   assert.equal(login.status,200);
   const cookie=login.headers.get('set-cookie').split(';')[0];
   const state=await fetch('http://127.0.0.1:18392/api/state',{headers:{cookie}});
   assert.deepEqual(await state.json(),{guilds:[]});
   assert.equal((await fetch('http://127.0.0.1:18392/api/auto-delete',{method:'POST',headers,body:'{}'})).status,401);
   assert.equal((await fetch('http://127.0.0.1:18392/api/auto-delete',{method:'POST',headers:{...headers,cookie},body:'{}'})).status,400);
   assert.equal((await fetch('http://127.0.0.1:18392/api/tts',{method:'POST',headers:{...headers,cookie},body:'{}'})).status,400);
   await fetch('http://127.0.0.1:18392/api/logout',{method:'POST',headers:{...headers,cookie},body:'{}'});
   assert.equal((await fetch('http://127.0.0.1:18392/api/state',{headers:{cookie}})).status,401);
   for(let n=0;n<5;n++)await fetch('http://127.0.0.1:18392/api/login',{method:'POST',headers,body:'{}'});
   assert.equal((await fetch('http://127.0.0.1:18392/api/login',{method:'POST',headers,body:'{}'})).status,429);
 } finally { child.kill(); }
});
