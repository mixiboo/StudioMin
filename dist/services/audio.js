"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.speechResource = speechResource;
const voice_1 = require("@discordjs/voice");
const prism_media_1 = __importDefault(require("prism-media"));
const node_stream_1 = require("node:stream");
const voiceEffects_1 = require("./voiceEffects");
function speechResource(audio, sound = voiceEffects_1.PLAIN, volume = 100) {
    const demux = new prism_media_1.default.opus.WebmDemuxer();
    const decoder = new prism_media_1.default.opus.Decoder({ rate: 48000, channels: 2, frameSize: 960 });
    const machine = (0, voiceEffects_1.soundMachine)(sound);
    const effect = new node_stream_1.Transform({
        transform(chunk, _encoding, done) { done(null, machine ? machine.run(chunk) : chunk); },
        flush(done) { const rest = machine?.finish(); if (rest?.length)
            this.push(rest); done(); },
    });
    const resource = (0, voice_1.createAudioResource)(effect, { inputType: voice_1.StreamType.Raw, inlineVolume: true });
    resource.volume?.setVolume(volume / 100);
    (0, node_stream_1.pipeline)(node_stream_1.Readable.from([audio], { objectMode: false }), demux, decoder, effect, error => {
        if (error)
            resource.playStream.destroy(error);
    });
    return resource;
}
