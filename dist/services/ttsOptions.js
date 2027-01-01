"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.OPTION_KEYS = exports.DEFAULT_OPTIONS = void 0;
exports.ttsOptions = ttsOptions;
exports.setTtsOptions = setTtsOptions;
const settingWatch_1 = require("../utils/settingWatch");
const jsonStore_1 = require("../utils/jsonStore");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
exports.DEFAULT_OPTIONS = {
    outsideVoice: false, attachments: true, forwards: true, replies: true, spoilers: true, linkTitles: false,
    speakerName: false, useDiscordName: false,
    readBots: false, readWebhooks: false, botName: true, profanityNotice: true, slang: true,
    notifyJoin: false, notifyLeave: false, notifyScreen: false, notifyCamera: false, notifyBotJoin: false, notifyBotLeave: false,
};
exports.OPTION_KEYS = Object.keys(exports.DEFAULT_OPTIONS);
const file = () => node_path_1.default.resolve(process.env.TTS_OPTIONS_FILE || 'data/tts-options.json');
let data;
function load() {
    if (data)
        return data;
    const f = file();
    if (node_fs_1.default.existsSync(f)) {
        const loaded = JSON.parse(node_fs_1.default.readFileSync(f, 'utf8'));
        if (!loaded || typeof loaded.guilds !== 'object')
            throw new Error('TTS 읽기 설정 파일 형식이 잘못되었습니다. 원본을 백업하고 확인해주세요.');
        data = loaded;
    }
    else
        data = { guilds: {} };
    return data;
}
function ttsOptions(guildId) { return { ...exports.DEFAULT_OPTIONS, ...load().guilds[guildId] }; }
function setTtsOptions(guildId, patch) {
    const clean = {};
    for (const k of exports.OPTION_KEYS)
        if (k in patch) {
            if (typeof patch[k] !== 'boolean')
                throw new Error('설정 값을 확인해주세요.');
            clean[k] = patch[k];
        }
    const d = load(), old = d.guilds[guildId], before = ttsOptions(guildId);
    d.guilds[guildId] = { ...old, ...clean };
    try {
        const f = file();
        node_fs_1.default.mkdirSync(node_path_1.default.dirname(f), { recursive: true });
        node_fs_1.default.writeFileSync(f + '.tmp', JSON.stringify(d, null, 2));
        node_fs_1.default.renameSync(f + '.tmp', f);
    }
    catch (e) {
        if (old)
            d.guilds[guildId] = old;
        else
            delete d.guilds[guildId];
        throw e;
    }
    (0, settingWatch_1.settingChanged)('tts', guildId, before, ttsOptions(guildId));
    return ttsOptions(guildId);
}
(0, jsonStore_1.cleanOnLeave)(id => {
    const d = load(), f = file();
    if (!(0, jsonStore_1.dropKey)(d.guilds, id))
        return false;
    node_fs_1.default.mkdirSync(node_path_1.default.dirname(f), { recursive: true });
    node_fs_1.default.writeFileSync(f + '.tmp', JSON.stringify(d, null, 2));
    node_fs_1.default.renameSync(f + '.tmp', f);
    return true;
});
