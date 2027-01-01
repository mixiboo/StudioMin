import { createAudioResource, StreamType } from '@discordjs/voice';
import prism from 'prism-media';
import { Readable, pipeline, Transform } from 'node:stream';
import { PLAIN, soundMachine, type Sound } from './voiceEffects';

// Opus 패킷을 먼저 분리하면 FFmpeg 없이 디코딩·볼륨 처리·스테레오 재인코딩이 가능합니다.
function soundLine(audio: Buffer, sound: Sound) {
    const machine = soundMachine(sound);
    const effect = new Transform({
        transform(chunk: Buffer, _encoding, done) { done(null, machine ? machine.run(chunk) : chunk); },
        flush(done) { const rest = machine?.finish(); if (rest?.length) this.push(rest); done(); },
    });
    const run = (done: (error?: Error | null) => void) => pipeline(Readable.from([audio], { objectMode: false }),
        new prism.opus.WebmDemuxer(), new prism.opus.Decoder({ rate: 48000, channels: 2, frameSize: 960 }), effect, done);
    return { effect, run };
}

export function speechResource(audio: Buffer, sound: Sound = PLAIN, volume = 100) {
    const { effect, run } = soundLine(audio, sound);
    const resource = createAudioResource(effect, { inputType: StreamType.Raw, inlineVolume: true });
    resource.volume?.setVolume(volume/100);
    run(error => { if (error) resource.playStream.destroy(error); });
    return resource;
}

/** 브라우저에서 바로 들을 수 있는 작은 소리 파일(WAV, 24kHz 모노)로 만들어요. 대시보드 미리듣기에서 써요. */
export async function speechWav(audio: Buffer, sound: Sound = PLAIN): Promise<Buffer> {
    const { effect, run } = soundLine(audio, sound);
    const chunks: Buffer[] = [];
    effect.on('data', (chunk: Buffer) => chunks.push(chunk));
    await new Promise<void>((resolve, reject) => run(error => error ? reject(error) : resolve()));
    const pcm = Buffer.concat(chunks), count = Math.floor(pcm.length / 8); // 48kHz 스테레오 두 칸을 한 칸으로 줄여요
    if (!count) throw new Error('소리를 만들지 못했어요. 잠시 뒤 다시 눌러 주세요.');
    const wav = Buffer.alloc(44 + count * 2);
    wav.write('RIFF', 0); wav.writeUInt32LE(36 + count * 2, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(24000, 24); wav.writeUInt32LE(48000, 28);
    wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(count * 2, 40);
    for (let n = 0; n < count; n++) {
        const at = n * 8;
        wav.writeInt16LE(Math.round((pcm.readInt16LE(at) + pcm.readInt16LE(at + 2) + pcm.readInt16LE(at + 4) + pcm.readInt16LE(at + 6)) / 4), 44 + n * 2);
    }
    return wav;
}
