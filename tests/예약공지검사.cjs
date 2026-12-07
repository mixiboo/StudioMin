const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
fs.mkdirSync('tmp',{recursive:true});
const dir=fs.mkdtempSync(path.resolve('tmp/studio-ann-'));
process.env.ANNOUNCEMENTS_FILE=path.join(dir,'a.json');
const A=require('../dist/services/announcements');
// 2026-12-07 19:40 KST = 10:40 UTC
const now=Date.UTC(2026,11,7,10,40);
test('한국 시간 해석',()=>{
 assert.equal(A.formatKst(A.parseWhen('21:00',now)),'2026-12-07 21:00');
 assert.equal(A.formatKst(A.parseWhen('18:00',now)),'2026-12-08 18:00');
 assert.equal(A.formatKst(A.parseWhen('내일 9:00',now)),'2026-12-08 09:00');
 assert.equal(A.formatKst(A.parseWhen('12-25 18:00',now)),'2026-12-25 18:00');
 assert.equal(A.formatKst(A.parseWhen('2027-01-01 00:00',now)),'2027-01-01 00:00');
 assert.equal(A.formatKst(A.parseWhen('11-01 10:00',now)),'2027-11-01 10:00');
 assert.equal(A.parseWhen('30분 뒤',now),now+1800000);
 for(const bad of ['25:00','2-30 10:00','아무때나','30'])assert.ok(Number.isNaN(A.parseWhen(bad,now)),bad);
 assert.equal(A.parseColor('빨강'),0xED4245);assert.equal(A.parseColor('#00ff00'),0x00ff00);assert.throws(()=>A.parseColor('xyz'));
});
test('예약·전송·반복·삭제',async()=>{
 const sent=[];const client={channels:{fetch:async()=>({isTextBased:()=>true,send:async p=>sent.push(p)})}};
 const t=Date.now();
 const once=A.addAnnouncement({guildId:'g',channelId:'c',title:'공지',content:'첫줄\\n둘째줄',color:1,nextAt:t+60000,repeat:'once',creatorId:'u'});
 const daily=A.addAnnouncement({guildId:'g',channelId:'c',title:'',content:'매일',color:1,mentionRoleId:'r',nextAt:t+60000,repeat:'daily',creatorId:'u'});
 assert.throws(()=>A.addAnnouncement({guildId:'g',channelId:'c',title:'',content:'x',color:1,nextAt:t,repeat:'once',creatorId:'u'}));
 await A.runDue(client,t+1000);assert.equal(sent.length,0);
 await A.runDue(client,t+61000);assert.equal(sent.length,2);
 assert.equal(sent[0].embeds[0].toJSON().description,'첫줄\n둘째줄');assert.equal(sent[1].content,'<@&r>');assert.deepEqual(sent[1].allowedMentions,{roles:['r']});
 assert.equal(A.listAnnouncements('g').length,1);assert.equal(A.listAnnouncements('g')[0].nextAt,t+60000+86400000);
 // 3일 꺼져 있었다면 지난 회차는 건너뛰고 다음 미래 회차로
 await A.runDue(client,t+60000+3*86400000+5*3600000);assert.equal(sent.length,2);
 assert.ok(A.listAnnouncements('g')[0].nextAt>t+60000+3*86400000+5*3600000);
 A.removeAnnouncement('g',daily.id);assert.equal(A.listAnnouncements('g').length,0);assert.throws(()=>A.removeAnnouncement('g',once.id));
});
