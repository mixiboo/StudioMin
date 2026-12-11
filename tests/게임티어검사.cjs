const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
fs.mkdirSync('tmp',{recursive:true});
const dir=fs.mkdtempSync(path.resolve('tmp/studio-tier-'));
process.env.TIERS_FILE=path.join(dir,'tiers.json');
const T=require('../dist/services/gameTiers');
test('등록: 닉네임 비우면 디코 이름, 서버는 선택',()=>{
 const r=T.setTier('g','u1',{game:'발로란트',nick:'',defaultNick:'민준',best:'초월자 1',current:'다이아 2',server:undefined});
 assert.equal(r.created,true);assert.equal(r.key,'valorant');
 assert.equal(r.entry.nick,'민준');assert.equal(r.entry.nickIsDefault,true);
 assert.equal(T.entryLine(r.entry,'u1'),'<@u1> | **민준** | 현티 : **다이아 2** | 최티 : 초월자 1');
 const r2=T.setTier('g','u2',{game:'발로란트',nick:'Momo#KR1',defaultNick:'x',best:'레디언트',current:'불멸 3',server:'kr'});
 assert.equal(T.entryLine(r2.entry,'u2'),'<@u2> | **Momo#KR1** | 현티 : **불멸 3** | 최티 : 레디언트 | 🇰🇷 한국');
 assert.throws(()=>T.setTier('g','u3',{game:'발로란트',defaultNick:'a',best:'',current:'골드'}),/최고 티어/);
});
test('수정: 비운 칸은 유지, 서버 지우기',()=>{
 const r=T.setTier('g','u2',{game:'valorant',defaultNick:'x',nick:'Momo#KR1',current:'레디언트',server:'none'});
 assert.equal(r.created,false);assert.equal(r.entry.best,'레디언트');assert.equal(r.entry.current,'레디언트');assert.equal(r.entry.server,undefined);
});
test('패널: 게임 이름 머리줄, 높은 티어 먼저, 버튼 4개',()=>{
 T.setTier('g','u4',{game:'몬헌 와일즈',defaultNick:'철수',best:'HR 200',current:'HR 150'});
 const key=T.panelGameKey('g');assert.equal(key,'valorant');
 const e=T.panelEmbed('g',key).toJSON();
 const lines=e.description.split('\n');
 assert.equal(lines[0],'**게임 이름 : 발로란트**');
 assert.match(lines[2],/^🥇 <@u2> \| \*\*Momo#KR1/);assert.match(lines[3],/^🥈 <@u1> \| \*\*민준/);assert.equal(e.title,'🏆 발로란트 티어 랭크');assert.match(e.fields[0].value,/몬헌 와일즈 `1명`/);
 assert.match(e.thumbnail.url,/app-icons\/700136079562375258/);
 assert.deepEqual(T.panelButtons()[0].toJSON().components.map(c=>c.custom_id),['tier:register','tier:edit','tier:switch','tier:delete']);
 const games=T.guildGames('g');assert.equal(games.length,2);
 const ck=T.gameKey('몬헌  와일즈');assert.match(ck,/^c:[0-9a-f]{10}$/);
 assert.match(T.panelEmbed('g',ck).toJSON().description,/게임 이름 : 몬헌 와일즈/);
 assert.match(T.panelEmbed('empty').toJSON().description,/아직 등록한 사람이 없어요/);
});
test('삭제와 저장 파일',()=>{
 assert.equal(T.removeTier('g','u4',T.gameKey('몬헌 와일즈')),true);
 assert.equal(T.removeTier('g','u4','valorant'),false);
 const saved=JSON.parse(fs.readFileSync(process.env.TIERS_FILE,'utf8'));
 assert.equal(Object.keys(saved.guilds.g.entries).length,2);
});
test('입력창: 서버는 선택, 기타면 게임 칸',()=>{
 const m=T.tierModal('tier:modal:1:other',{askGame:true}).toJSON();
 assert.equal(m.components.length,5);
 assert.equal(m.components.at(-1).component.required,false);
 assert.match(m.components.at(-1).description,/모르면 그냥 넘어가세요/);
 const m2=T.tierModal('tier:modal:1:valorant',{askGame:false,gameName:'발로란트',prev:T.getTier('g','u2','valorant')}).toJSON();
 assert.equal(m2.components.length,4);assert.equal(m2.components[0].component.value,'Momo#KR1');
 assert.ok(require('../dist/commands/game-tier').data.toJSON().options.length===3);
 assert.ok(T.tierScore('챌린저')>T.tierScore('그랜드마스터'));assert.ok(T.tierScore('그랜드마스터')>T.tierScore('마스터'));
});
