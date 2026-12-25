"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.dictionary = dictionary;
exports.setPronunciation = setPronunciation;
exports.removePronunciation = removePronunciation;
exports.applyDictionary = applyDictionary;
exports.excludedUsers = excludedUsers;
exports.isExcluded = isExcluded;
exports.setExcluded = setExcluded;
const jsonStore_1 = require("../utils/jsonStore");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const file = node_path_1.default.resolve(process.env.TTS_DICTIONARY_FILE || 'data/tts-dictionary.json');
let data = { guilds: {} };
if (node_fs_1.default.existsSync(file)) {
    const loaded = JSON.parse(node_fs_1.default.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.guilds !== 'object')
        throw new Error('발음 사전 파일 형식이 잘못되었습니다.');
    data = loaded;
}
function save() { node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true }); node_fs_1.default.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2)); node_fs_1.default.renameSync(file + '.tmp', file); }
function get(guildId) { const g = data.guilds[guildId]; return { words: { ...g?.words }, excluded: [...(g?.excluded || [])] }; }
function put(guildId, next) {
    const old = data.guilds[guildId];
    data.guilds[guildId] = next;
    try {
        save();
    }
    catch (e) {
        if (old)
            data.guilds[guildId] = old;
        else
            delete data.guilds[guildId];
        throw e;
    }
}
const cache = new Map();
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function dictionary(guildId) { return get(guildId).words; }
function setPronunciation(guildId, word, reading) {
    const w = word.trim(), r = reading.trim();
    if (!w || w.length > 30 || !r || r.length > 50)
        throw new Error('단어는 1~30자, 읽는 법은 1~50자로 입력해주세요.');
    const g = get(guildId), same = Object.keys(g.words).find(k => k.toLowerCase() === w.toLowerCase());
    if (!same && Object.keys(g.words).length >= 200)
        throw new Error('발음 사전은 서버마다 200개까지 등록할 수 있어요.');
    if (same)
        delete g.words[same];
    g.words[w] = r;
    put(guildId, g);
    cache.delete(guildId);
}
function removePronunciation(guildId, word) {
    const g = get(guildId), key = Object.keys(g.words).find(k => k.toLowerCase() === word.trim().toLowerCase());
    if (!key)
        throw new Error('등록되지 않은 단어예요.');
    delete g.words[key];
    put(guildId, g);
    cache.delete(guildId);
}
function applyDictionary(guildId, text) {
    if (!cache.has(guildId)) {
        const words = get(guildId).words, keys = Object.keys(words).sort((a, b) => b.length - a.length);
        cache.set(guildId, keys.length ? { regex: new RegExp(keys.map(escape).join('|'), 'gi'), map: new Map(keys.map(k => [k.toLowerCase(), words[k]])) } : null);
    }
    const c = cache.get(guildId);
    return c ? text.replace(c.regex, m => c.map.get(m.toLowerCase()) ?? m) : text;
}
function excludedUsers(guildId) { return get(guildId).excluded; }
function isExcluded(guildId, userId) { return Boolean(data.guilds[guildId]?.excluded?.includes(userId)); }
function setExcluded(guildId, userId, excluded) {
    const g = get(guildId), has = g.excluded.includes(userId);
    if (excluded === has)
        throw new Error(excluded ? '이미 읽기 제외된 사용자예요.' : '읽기 제외된 사용자가 아니에요.');
    if (excluded && g.excluded.length >= 500)
        throw new Error('읽기 제외는 서버마다 500명까지 등록할 수 있어요.');
    g.excluded = excluded ? [...g.excluded, userId] : g.excluded.filter(id => id !== userId);
    put(guildId, g);
}
(0, jsonStore_1.cleanOnLeave)(id => { cache.delete(id); return (0, jsonStore_1.dropKey)(data.guilds, id) && (save(), true); });
