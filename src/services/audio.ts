import { createAudioResource, StreamType } from '@discordjs/voice';
import prism from 'prism-media';
import { Readable, pipeline, Transform } from 'node:stream';
import { PLAIN, soundMachine, type Sound } from './voiceEffects';

// Opus 패킷을 먼저 분리하면 FFmpeg 없이 디코딩·볼륨 처리·스테레오 재인코딩이 가능합니다.
export function speechResource(audio: Buffer, sound: Sound = PLAIN, volume = 100) {
    const demux = new prism.opus.WebmDemuxer();
    const decoder = new prism.opus.Decoder({rate:48000,channels:2,frameSize:960});
    const machine = soundMachine(sound);
    const effect = new Transform({
        transform(chunk: Buffer, _encoding, done) { done(null, machine ? machine.run(chunk) : chunk); },
        flush(done) { const rest = machine?.finish(); if (rest?.length) this.push(rest); done(); },
    });
    const resource = createAudioResource(effect, { inputType: StreamType.Raw, inlineVolume: true });
    resource.volume?.setVolume(volume/100);
    pipeline(Readable.from([audio], { objectMode: false }), demux, decoder, effect, error => {
        if (error) resource.playStream.destroy(error);
    });
    return resource;
}
