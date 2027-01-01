"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.speechResource = speechResource;
exports.speechWav = speechWav;
const voice_1 = require("@discordjs/voice");
const prism_media_1 = __importDefault(require("prism-media"));
const node_stream_1 = require("node:stream");
const voiceEffects_1 = require("./voiceEffects");
function soundLine(audio, sound) {
    const machine = (0, voiceEffects_1.soundMachine)(sound);
    const effect = new node_stream_1.Transform({
        transform(chunk, _encoding, done) { done(null, machine ? machine.run(chunk) : chunk); },
        flush(done) { const rest = machine?.finish(); if (rest?.length)
            this.push(rest); done(); },
    });
    const run = (done) => (0, node_stream_1.pipeline)(node_stream_1.Readable.from([audio], { objectMode: false }), new prism_media_1.default.opus.WebmDemuxer(), new prism_media_1.default.opus.Decoder({ rate: 48000, channels: 2, frameSize: 960 }), effect, done);
    return { effect, run };
}
function speechResource(audio, sound = voiceEffects_1.PLAIN, volume = 100) {
    const { effect, run } = soundLine(audio, sound);
    const resource = (0, voice_1.createAudioResource)(effect, { inputType: voice_1.StreamType.Raw, inlineVolume: true });
    resource.volume?.setVolume(volume / 100);
    run(error => { if (error)
        resource.playStream.destroy(error); });
    return resource;
}
async function speechWav(audio, sound = voiceEffects_1.PLAIN) {
    const { effect, run } = soundLine(audio, sound);
    const chunks = [];
    effect.on('data', (chunk) => chunks.push(chunk));
    await new Promise((resolve, reject) => run(error => error ? reject(error) : resolve()));
    const pcm = Buffer.concat(chunks), count = Math.floor(pcm.length / 8);
    if (!count)
        throw new Error('소리를 만들지 못했어요. 잠시 뒤 다시 눌러 주세요.');
    const wav = Buffer.alloc(44 + count * 2);
    wav.write('RIFF', 0);
    wav.writeUInt32LE(36 + count * 2, 4);
    wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(24000, 24);
    wav.writeUInt32LE(48000, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(count * 2, 40);
    for (let n = 0; n < count; n++) {
        const at = n * 8;
        wav.writeInt16LE(Math.round((pcm.readInt16LE(at) + pcm.readInt16LE(at + 2) + pcm.readInt16LE(at + 4) + pcm.readInt16LE(at + 6)) / 4), 44 + n * 2);
    }
    return wav;
}
