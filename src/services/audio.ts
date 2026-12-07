import { createAudioResource, StreamType } from '@discordjs/voice';
import prism from 'prism-media';
import { Readable, pipeline, Transform } from 'node:stream';
import type { Robot } from './ttsSettings';

// Opus 패킷을 먼저 분리하면 FFmpeg 없이 디코딩·볼륨 처리·스테레오 재인코딩이 가능합니다.
export function speechResource(audio: Buffer, robot: Robot = 'none', volume = 100) {
    const demux = new prism.opus.WebmDemuxer();
    const decoder = new prism.opus.Decoder({rate:48000,channels:2,frameSize:960});
    let position=0;
    const low=[0,0],previous=[0,0];
    const effect = new Transform({transform(chunk:Buffer,_encoding,done){
        if(robot!=='none')for(let i=0;i+3<chunk.length;i+=4){
            const t=position++/48000;
            const wave=robot==='wobble'?0.55+0.45*Math.sin(2*Math.PI*9*t):robot==='glitch'?(Math.floor(t*12)%3===0?0.05:1):robot==='telephone'?1:Math.sin(2*Math.PI*(robot==='metal'?45:85)*t);
            for(let c=0;c<2;c++){
                let value=chunk.readInt16LE(i+c*2)*wave;
                if(robot==='telephone'){const high=value-previous[c]+0.96*low[c];previous[c]=value;low[c]=high;value=Math.round(Math.max(-8000,Math.min(8000,high))/256)*256;}
                if(robot==='digital')value=Math.round(value/512)*512;
                chunk.writeInt16LE(Math.max(-32768,Math.min(32767,Math.round(value))),i+c*2);
            }
        }
        done(null,chunk);
    }});
    const resource = createAudioResource(effect, { inputType: StreamType.Raw, inlineVolume: true });
    resource.volume?.setVolume(volume/100);
    pipeline(Readable.from([audio], { objectMode: false }), demux, decoder, effect, error => {
        if (error) resource.playStream.destroy(error);
    });
    return resource;
}
