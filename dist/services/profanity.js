"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProfanityError = exports.PROFANITY_SPOKEN = exports.setFilter = void 0;
exports.composeJamo = composeJamo;
exports.normalizeToken = normalizeToken;
exports.filterSettings = filterSettings;
exports.setFilterEnabled = setFilterEnabled;
exports.addWord = addWord;
exports.removeWord = removeWord;
exports.findProfanity = findProfanity;
const settingWatch_1 = require("../utils/settingWatch");
const jsonStore_1 = require("../utils/jsonStore");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const DEFAULT_BLOCKED = [
    '씨발', '시발', '씨팔', '시팔', '씨벌', '시벌', '십팔놈', '십새', '씹새', '씹년', '씹할', '씹창', '썅', '쌍년', '쌍놈',
    '병신', '븅신', '빙신', '등신', '멍청이새', '개새끼', '개색기', '개새기', '개세끼', '개쉐', '개같', '개좆', '좆', '존나', '졸라', '존내',
    '지랄', '염병', '닥쳐', '미친놈', '미친년', '미친새', '니미', '니애미', '느금마', '느그엄마', '엠창', '애미뒤', '애비뒤', '후레자식', '호로새', '창녀', '걸레년',
    'ㅅㅂ', 'ㅆㅂ', 'ㅄ', 'ㅂㅅ', 'ㅈㄹ', 'ㅈㄴ', 'ㅅㅂㄹㅁ', 'ㄱㅅㄲ', 'ㅁㅊㄴ', 'ㅆㄹㄱ', 'ㄴㄱㅁ',
    '좃같', '개년', '개놈', '씨부랄', '시부랄', '니기미', '느개비', '시방새', 'ㅈ같', 'ㅈㄹㄴ',
    'tlqkf', 'qudtls', 'wlfkf',
    'fuck', 'fuk', 'shit', 'bitch', 'asshole', 'motherfucker', 'cunt', 'bastard',
];
const DEFAULT_ALLOWED = ['시발점', '시발역', '시발택시', '시발자동차', '십팔번', '존나이트', '미친놈처럼'];
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const JONG = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
const CHO_SIMPLE = { 'ㄲ': 'ㄱ', 'ㄸ': 'ㄷ', 'ㅃ': 'ㅂ', 'ㅆ': 'ㅅ', 'ㅉ': 'ㅈ' };
const JUNG_SIMPLE = { 'ㅔ': 'ㅐ', 'ㅒ': 'ㅐ', 'ㅖ': 'ㅐ', 'ㅟ': 'ㅣ', 'ㅢ': 'ㅣ', 'ㅞ': 'ㅙ', 'ㅚ': 'ㅙ' };
const JONG_SIMPLE = { 'ㄲ': 'ㄱ', 'ㅆ': 'ㅅ' };
function compose(cho, jung, jong = ' ') {
    return String.fromCharCode(0xAC00 + (CHO.indexOf(cho) * 21 + JUNG.indexOf(jung)) * 28 + JONG.indexOf(jong));
}
function composeJamo(text) {
    const chars = [...text];
    let out = '';
    for (let n = 0; n < chars.length; n++) {
        const c = chars[n], v = chars[n + 1];
        if (CHO.includes(c) && v && JUNG.includes(v)) {
            const t = chars[n + 2], after = chars[n + 3];
            if (t && JONG.trim().includes(t) && CHO.includes(t) && !(after && JUNG.includes(after))) {
                out += compose(c, v, t);
                n += 2;
            }
            else {
                out += compose(c, v);
                n += 1;
            }
        }
        else
            out += c;
    }
    return out;
}
function simplifySyllable(ch) {
    const code = ch.charCodeAt(0) - 0xAC00;
    if (code < 0 || code > 11171)
        return ch;
    const cho = CHO[Math.floor(code / 588)], jung = JUNG[Math.floor((code % 588) / 28)], jong = JONG[code % 28];
    return compose(CHO_SIMPLE[cho] || cho, JUNG_SIMPLE[jung] || jung, JONG_SIMPLE[jong] || jong);
}
function normalizeToken(text) {
    const plain = [...text].map(c => /[\u3131-\u318E]/.test(c) ? c : c.normalize('NFKC')).join('').toLowerCase().replace(/[^가-힣ㄱ-ㅎㅏ-ㅣa-z]/g, '');
    return [...composeJamo(plain)].map(simplifySyllable).join('');
}
const file = node_path_1.default.resolve(process.env.PROFANITY_FILE || 'data/profanity.json');
let data = { guilds: {} };
if (node_fs_1.default.existsSync(file)) {
    const loaded = JSON.parse(node_fs_1.default.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.guilds !== 'object')
        throw new Error('욕설 필터 설정 파일 형식이 잘못되었습니다.');
    data = loaded;
}
function save() { node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true }); node_fs_1.default.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2)); node_fs_1.default.renameSync(file + '.tmp', file); }
const defaultBlocked = DEFAULT_BLOCKED.map(normalizeToken);
const defaultAllowed = DEFAULT_ALLOWED.map(normalizeToken);
function filterSettings(guildId) {
    return { enabled: true, blocked: [], allowed: [], ...data.guilds[guildId] };
}
function update(guildId, patch) {
    const before = structuredClone(filterSettings(guildId));
    const old = data.guilds[guildId];
    data.guilds[guildId] = { ...filterSettings(guildId), ...patch };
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
    (0, settingWatch_1.settingChanged)('filter', guildId, before, filterSettings(guildId));
    return data.guilds[guildId];
}
const setFilter = (guildId, f) => update(guildId, { ...f.enabled === undefined ? {} : { enabled: f.enabled }, ...f.blocked ? { blocked: f.blocked.slice(0, 200) } : {}, ...f.allowed ? { allowed: f.allowed.slice(0, 200) } : {} });
exports.setFilter = setFilter;
function setFilterEnabled(guildId, enabled) { return update(guildId, { enabled }); }
function checkWord(word) {
    const w = word.trim();
    if (!w || w.length > 30)
        throw new Error('단어는 1~30자로 입력해주세요.');
    if (!normalizeToken(w))
        throw new Error('한글이나 영문이 들어간 단어를 입력해주세요.');
    return w;
}
function addWord(guildId, list, word) {
    const w = checkWord(word), cur = filterSettings(guildId)[list];
    if (cur.includes(w))
        throw new Error('이미 등록된 단어예요.');
    if (cur.length >= 200)
        throw new Error('단어는 서버마다 200개까지 등록할 수 있어요.');
    return update(guildId, { [list]: [...cur, w] });
}
function removeWord(guildId, list, word) {
    const cur = filterSettings(guildId)[list];
    if (!cur.includes(word.trim()))
        throw new Error('등록되지 않은 단어예요.');
    return update(guildId, { [list]: cur.filter(x => x !== word.trim()) });
}
function tokens(text) {
    const parts = text.split(/\s+/).map(normalizeToken).filter(Boolean);
    const out = [...parts];
    let run = '';
    for (const p of parts) {
        if ([...p].length === 1)
            run += p;
        else {
            if ([...run].length > 1)
                out.push(run);
            run = '';
        }
    }
    if ([...run].length > 1)
        out.push(run);
    return out;
}
function findProfanity(text, guildId, force = false) {
    const g = guildId ? filterSettings(guildId) : { enabled: true, blocked: [], allowed: [] };
    if (!g.enabled && !force)
        return undefined;
    const blocked = [...defaultBlocked, ...g.blocked.map(normalizeToken)].filter(Boolean);
    const allowed = [...defaultAllowed, ...g.allowed.map(normalizeToken)].filter(Boolean);
    for (let token of tokens(text)) {
        for (const a of allowed)
            token = token.split(a).join(' ');
        const hit = blocked.find(b => token.includes(b));
        if (hit)
            return hit;
    }
    return undefined;
}
exports.PROFANITY_SPOKEN = '욕설은 읽을 수 없어요.';
class ProfanityError extends Error {
    constructor() { super('🚫 욕설이 들어간 글은 제가 읽을 수 없어요.'); this.name = 'ProfanityError'; }
}
exports.ProfanityError = ProfanityError;
(0, jsonStore_1.cleanOnLeave)(id => (0, jsonStore_1.dropKey)(data.guilds, id) && (save(), true));
