"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.speechResource = speechResource;
const voice_1 = require("@discordjs/voice");
const prism_media_1 = __importDefault(require("prism-media"));
const node_stream_1 = require("node:stream");
function speechResource(audio, robot = 'none', volume = 100) {
    const demux = new prism_media_1.default.opus.WebmDemuxer();
    const decoder = new prism_media_1.default.opus.Decoder({ rate: 48000, channels: 2, frameSize: 960 });
    let position = 0;
    const low = [0, 0], previous = [0, 0];
    const effect = new node_stream_1.Transform({ transform(chunk, _encoding, done) {
            if (robot !== 'none')
                for (let i = 0; i + 3 < chunk.length; i += 4) {
                    const t = position++ / 48000;
                    const wave = robot === 'wobble' ? 0.55 + 0.45 * Math.sin(2 * Math.PI * 9 * t) : robot === 'glitch' ? (Math.floor(t * 12) % 3 === 0 ? 0.05 : 1) : robot === 'telephone' ? 1 : Math.sin(2 * Math.PI * (robot === 'metal' ? 45 : 85) * t);
                    for (let c = 0; c < 2; c++) {
                        let value = chunk.readInt16LE(i + c * 2) * wave;
                        if (robot === 'telephone') {
                            const high = value - previous[c] + 0.96 * low[c];
                            previous[c] = value;
                            low[c] = high;
                            value = Math.round(Math.max(-8000, Math.min(8000, high)) / 256) * 256;
                        }
                        if (robot === 'digital')
                            value = Math.round(value / 512) * 512;
                        chunk.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(value))), i + c * 2);
                    }
                }
            done(null, chunk);
        } });
    const resource = (0, voice_1.createAudioResource)(effect, { inputType: voice_1.StreamType.Raw, inlineVolume: true });
    resource.volume?.setVolume(volume / 100);
    (0, node_stream_1.pipeline)(node_stream_1.Readable.from([audio], { objectMode: false }), demux, decoder, effect, error => {
        if (error)
            resource.playStream.destroy(error);
    });
    return resource;
}
