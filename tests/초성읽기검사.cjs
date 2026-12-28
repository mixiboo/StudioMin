const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
fs.mkdirSync('tmp',{recursive:true});
const dir=fs.mkdtempSync(path.resolve('tmp/studio-slang-'));
process.env.TTS_DICTIONARY_FILE=path.join(dir,'dict.json');
process.env.PROFANITY_FILE=path.join(dir,'p.json');
process.env.TTS_SETTINGS_FILE=path.join(dir,'tts.json');
process.env.TTS_OPTIONS_FILE=path.join(dir,'options.json');
const {readSlang,readSymbols}=require('../dist/services/ttsReading');
const same=(fn,rows)=>{for(const [from,to] of rows)assert.equal(fn(from),to,from);};

test('웃음과 울음은 소리로 읽고, 길면 다섯 번까지만 읽는다',()=>same(readSlang,[
 ['ㅋ','크'],['ㅎ','흐'],['ㅋㅋㅋ','크크크'],['ㅎㅎ','흐흐'],['ㅋ'.repeat(40),'크크크크크'],
 ['ㅠㅠ','흑흑'],['ㅜ','흑'],['ㅠㅜㅠㅜㅠㅜ','흑흑흑'],['안녕ㅋㅋ 반가워','안녕 크크 반가워'],['ㅋㅋ!','크크!'],
]));
test('받침으로 붙은 ㅋ은 떼고 읽되 부엌, 엌은 그대로 둔다',()=>same(readSlang,[
 ['아닠ㅋㅋ','아니 크크크'],['부엌ㅋㅋ','부엌 크크'],['엌ㅋㅋ','엌 크크'],
]));
test('자주 쓰는 초성은 뜻으로 읽고 웃음이 이어져도 알아듣는다',()=>same(readSlang,[
 ['ㅇㅇ','응응'],['ㄱㄱ','고고'],['ㄴㄴ','노노'],['ㅇㅋ','오케이'],['ㄱㅅ','감사'],['ㄳ','감사'],['ㅎㅇ','하이'],['ㅎㅇㅎㅇ','하이 하이'],
 ['ㄹㅇㅋㅋ','리얼 크크'],['ㅇㅋㅋㅋ','오케이 크크'],['ㅇㅈ','인정'],['나 ㅈㅅ 늦음','나 죄송 늦음'],
]));
test('모르는 초성은 글자 이름으로 읽고 너무 길면 줄인다',()=>{
 same(readSlang,[['ㅁㅍ','미음 피읖'],['ㅇㅈㄹㅋㅋ','이응 지읒 리을 크크'],['ㅏ','아'],['ㅡㅡ','으으']]);
 assert.equal(readSlang('ㅁㄴㅇㄹ'.repeat(50)).split(' ').length,8);
});
test('한 글자 초성은 혼자 쓰면 대답으로, 목록이나 낱말이면 이름으로 읽는다',()=>same(readSlang,[
 ['ㅇ','응'],['ㄴ','노'],['같이 ㄱ','같이 고'],['ㄱ자','기역 자'],['ㄱ ㄴ ㄷ','기역 니은 디귿'],
]));
test('기호만 있으면 이름으로 읽고, 글이 있으면 그대로 둔다',()=>same(readSymbols,[
 ['!','느낌표'],['?','물음표'],['???','물음표'],['!?','느낌표 물음표'],['！','느낌표'],['.','점'],['...','점점점'],['~','물결'],['^^','웃음'],['♥','하트'],
 ['안녕!','안녕!'],['3!','3!'],['---','---'],['','' ],
]));
test('대기열에 넣을 때 적용되고, 발음 사전이 먼저이며, 끄면 원래대로 읽는다',()=>{
 const {EventEmitter}=require('node:events');const {Collection}=require('discord.js');
 const {TtsSession}=require('../dist/services/tts');
 const d=require('../dist/services/ttsDictionary');const {setTtsOptions}=require('../dist/services/ttsOptions');
 const c=new EventEmitter();c.state={status:'ready'};c.subscribe=()=>{};c.destroy=()=>{c.state.status='destroyed';};
 const s=new TtsSession({id:'g',channels:{cache:new Collection()}},c,'v');s.pump=async()=>{};
 const say=t=>{s.enqueue(t,'t','u');return s.queue.at(-1).text;};
 assert.equal(say('ㅋㅋ'),'크크');assert.equal(say('!'),'느낌표');assert.equal(say('~'),'물결');
 assert.equal(say('ㅅㅂ'),'욕설은 읽을 수 없어요.');
 d.setPronunciation('g','ㅇㅈ','인정합니다');d.setPronunciation('g','?','엥');
 assert.equal(say('ㅇㅈ'),'인정합니다');assert.equal(say('?'),'엥');
 setTtsOptions('g',{slang:false});
 assert.equal(say('ㅋㅋ'),'ㅋㅋ');assert.equal(say('!'),'!');
 s.destroy();
});
test('답장처럼 앞말이 붙어도 기호만 쓴 글을 읽는다',async()=>{
 const {speechFor}=require('../dist/services/tts');const {ttsOptions}=require('../dist/services/ttsOptions');const {Collection}=require('discord.js');
 const m=t=>({content:t,author:{id:'1',username:'minjun',bot:false},member:{displayName:'민준'},guild:{id:'s',members:{cache:new Collection()}},attachments:new Collection()});
 const o={...ttsOptions('s'),speakerName:true};
 assert.equal(await speechFor(m('!'),{},o),'민준 님, 느낌표');
 assert.equal(await speechFor(m('~'),{},o),'민준 님, 물결');
 assert.equal(await speechFor(m('!'),{},{...o,slang:false}),'민준 님, !');
});
