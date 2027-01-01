const fs=require('node:fs');
const {presets,soundOf}=require('../dist/services/ttsSettings');
const {synthesize}=require('../dist/services/speech');
const {speechResource}=require('../dist/services/audio');
const Opus=require('opusscript');
async function check(p,speed=1,pitch=0,volume=80){
 const audio=await synthesize('안녕하세요. 제 목소리를 확인해주세요.',p.id,speed,pitch);
 const resource=speechResource(audio,soundOf({preset:p.id}),volume);
 const decoder=new Opus(48000,2,Opus.Application.AUDIO);let size=0;const chunks=[];
 try{for await(const packet of resource.playStream){const pcm=decoder.decode(packet);size+=pcm.length;chunks.push(pcm);}}finally{decoder.delete();}
 if(!size)throw Error(p.id+' 음성 패킷 없음');
 if(['선히','현수','로봇-메탈','로봇-디지털'].includes(p.id)&&speed===1&&pitch===0){
  const pcm=Buffer.concat(chunks),header=Buffer.alloc(44);header.write('RIFF');header.writeUInt32LE(36+pcm.length,4);header.write('WAVEfmt ',8);header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(2,22);header.writeUInt32LE(48000,24);header.writeUInt32LE(192000,28);header.writeUInt16LE(4,32);header.writeUInt16LE(16,34);header.write('data',36);header.writeUInt32LE(pcm.length,40);fs.writeFileSync('tmp/프리셋-'+p.id+'.wav',Buffer.concat([header,pcm]));
 }
 return {preset:p.id,voice:p.voice,robot:p.robot,speed,pitch,volume,seconds:Number((size/192000).toFixed(2)),bytes:audio.length};
}
(async()=>{fs.mkdirSync('tmp',{recursive:true});const results=[];for(const p of presets.filter(p=>!process.argv.includes('--funny')||p.label.match(/^(웃긴|변신)/))){results.push(await check(p));console.log('성공: '+p.id);}
 for(const [speed,pitch,volume]of [[0.5,-50,100],[2,50,50],[1,0,0]]){results.push(await check(presets[0],speed,pitch,volume));console.log('범위 검사 성공: '+[speed,pitch,volume].join('/'));}
 fs.writeFileSync('tmp/프리셋-검증.json',JSON.stringify(results,null,2));console.log('전체 '+results.length+'건 음성 생성·재생 변환 성공');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>require('../dist/services/speech').closeSpeech());

process.on('beforeExit',()=>require('../dist/services/speech').closeSpeech());
