import { settingChanged } from '../utils/settingWatch';
import { cleanOnLeave, dropKey } from '../utils/jsonStore';
import fs from 'node:fs';
import path from 'node:path';

// 한국어 욕설 필터
// - 자모 분리(ㅆㅣㅂㅏㄹ)는 음절로 다시 합칩니다.
// - 된소리·비슷한 모음(씨/시, 빨/발, 쉬/시, 끼/기)을 같은 글자로 봅니다.
// - 글자 사이의 특수문자·숫자(씨.발, 씨1발)는 지우고 봅니다.
// - 한 글자씩 띄어 쓴 경우(씨 발, 개 새 끼)만 붙여서 봅니다. "2시 발표" 같은 문장은 막지 않습니다.

const DEFAULT_BLOCKED = [
    '씨발','시발','씨팔','시팔','씨벌','시벌','십팔놈','십새','씹새','씹년','씹할','씹창','썅','쌍년','쌍놈',
    '병신','븅신','빙신','등신','멍청이새','개새끼','개색기','개새기','개세끼','개쉐','개같','개좆','좆','존나','졸라','존내',
    '지랄','염병','닥쳐','미친놈','미친년','미친새','니미','니애미','느금마','느그엄마','엠창','애미뒤','애비뒤','후레자식','호로새','창녀','걸레년',
    'ㅅㅂ','ㅆㅂ','ㅄ','ㅂㅅ','ㅈㄹ','ㅈㄴ','ㅅㅂㄹㅁ','ㄱㅅㄲ','ㅁㅊㄴ','ㅆㄹㄱ','ㄴㄱㅁ',
    '좃같','개년','개놈','씨부랄','시부랄','니기미','느개비','시방새','ㅈ같','ㅈㄹㄴ',
    'tlqkf','qudtls','wlfkf',
    'fuck','fuk','shit','bitch','asshole','motherfucker','cunt','bastard',
];
// 욕설과 글자가 겹치는 일반 낱말
const DEFAULT_ALLOWED = ['시발점','시발역','시발택시','시발자동차','십팔번','존나이트','미친놈처럼'];

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const JONG = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
const CHO_SIMPLE: Record<string, string> = { 'ㄲ': 'ㄱ', 'ㄸ': 'ㄷ', 'ㅃ': 'ㅂ', 'ㅆ': 'ㅅ', 'ㅉ': 'ㅈ' };
const JUNG_SIMPLE: Record<string, string> = { 'ㅔ': 'ㅐ', 'ㅒ': 'ㅐ', 'ㅖ': 'ㅐ', 'ㅟ': 'ㅣ', 'ㅢ': 'ㅣ', 'ㅞ': 'ㅙ', 'ㅚ': 'ㅙ' };
const JONG_SIMPLE: Record<string, string> = { 'ㄲ': 'ㄱ', 'ㅆ': 'ㅅ' };

function compose(cho: string, jung: string, jong = ' '): string {
    return String.fromCharCode(0xAC00 + (CHO.indexOf(cho) * 21 + JUNG.indexOf(jung)) * 28 + JONG.indexOf(jong));
}

/** 따로 쓴 자모(ㅆㅣㅂㅏㄹ)를 음절(씨발)로 합칩니다. */
export function composeJamo(text: string): string {
    const chars = [...text];
    let out = '';
    for (let n = 0; n < chars.length; n++) {
        const c = chars[n], v = chars[n + 1];
        if (CHO.includes(c) && v && JUNG.includes(v)) {
            const t = chars[n + 2], after = chars[n + 3];
            // 받침 뒤에 모음이 오면 받침이 아니라 다음 글자의 초성입니다.
            if (t && JONG.trim().includes(t) && CHO.includes(t) && !(after && JUNG.includes(after))) {
                out += compose(c, v, t); n += 2;
            } else { out += compose(c, v); n += 1; }
        } else out += c;
    }
    return out;
}

function simplifySyllable(ch: string): string {
    const code = ch.charCodeAt(0) - 0xAC00;
    if (code < 0 || code > 11171) return ch;
    const cho = CHO[Math.floor(code / 588)], jung = JUNG[Math.floor((code % 588) / 28)], jong = JONG[code % 28];
    return compose(CHO_SIMPLE[cho] || cho, JUNG_SIMPLE[jung] || jung, JONG_SIMPLE[jong] || jong);
}

/** 한 낱말을 비교용으로 정리합니다. 한글·자모·영문만 남깁니다. */
export function normalizeToken(text: string): string {
    // NFKC는 전각 영문(ｆｕｃｋ)을 풀지만 호환 자모(ㅅ)까지 바꾸므로 자모는 그대로 둡니다.
    const plain = [...text].map(c => /[\u3131-\u318E]/.test(c) ? c : c.normalize('NFKC')).join('').toLowerCase().replace(/[^가-힣ㄱ-ㅎㅏ-ㅣa-z]/g, '');
    return [...composeJamo(plain)].map(simplifySyllable).join('');
}

type GuildFilter = { enabled: boolean; blocked: string[]; allowed: string[] };
type Data = { guilds: Record<string, GuildFilter> };
const file = path.resolve(process.env.PROFANITY_FILE || 'data/profanity.json');
let data: Data = { guilds: {} };
if (fs.existsSync(file)) {
    const loaded = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.guilds !== 'object') throw new Error('욕설 필터 설정 파일 형식이 잘못되었습니다.');
    data = loaded;
}
function save() { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2)); fs.renameSync(file + '.tmp', file); }

const defaultBlocked = DEFAULT_BLOCKED.map(normalizeToken);
const defaultAllowed = DEFAULT_ALLOWED.map(normalizeToken);

export function filterSettings(guildId: string): GuildFilter {
    return { enabled: true, blocked: [], allowed: [], ...(data.guilds[guildId] as Partial<GuildFilter> | undefined) };
}
function update(guildId: string, patch: Partial<GuildFilter>) {
    const before = structuredClone(filterSettings(guildId));
    const old = data.guilds[guildId];
    data.guilds[guildId] = { ...filterSettings(guildId), ...patch };
    try { save(); } catch (e) { if (old) data.guilds[guildId] = old; else delete data.guilds[guildId]; throw e; }
    settingChanged('filter', guildId, before, filterSettings(guildId)); return data.guilds[guildId];
}
/** 필터 전체를 한 번에 바꿔요(설정 복사와 되돌리기). */
export const setFilter = (guildId: string, f: Partial<GuildFilter>) => update(guildId, { ...f.enabled === undefined ? {} : { enabled: f.enabled }, ...f.blocked ? { blocked: f.blocked.slice(0, 200) } : {}, ...f.allowed ? { allowed: f.allowed.slice(0, 200) } : {} });
export function setFilterEnabled(guildId: string, enabled: boolean) { return update(guildId, { enabled }); }

function checkWord(word: string) {
    const w = word.trim();
    if (!w || w.length > 30) throw new Error('단어는 1~30자로 입력해주세요.');
    if (!normalizeToken(w)) throw new Error('한글이나 영문이 들어간 단어를 입력해주세요.');
    return w;
}
export function addWord(guildId: string, list: 'blocked' | 'allowed', word: string) {
    const w = checkWord(word), cur = filterSettings(guildId)[list];
    if (cur.includes(w)) throw new Error('이미 등록된 단어예요.');
    if (cur.length >= 200) throw new Error('단어는 서버마다 200개까지 등록할 수 있어요.');
    return update(guildId, { [list]: [...cur, w] });
}
export function removeWord(guildId: string, list: 'blocked' | 'allowed', word: string) {
    const cur = filterSettings(guildId)[list];
    if (!cur.includes(word.trim())) throw new Error('등록되지 않은 단어예요.');
    return update(guildId, { [list]: cur.filter(x => x !== word.trim()) });
}

/** 비교할 낱말 묶음: 원래 낱말과, 한 글자씩 띄어 쓴 낱말을 이어 붙인 것 */
function tokens(text: string): string[] {
    const parts = text.split(/\s+/).map(normalizeToken).filter(Boolean);
    const out = [...parts];
    let run = '';
    for (const p of parts) {
        if ([...p].length === 1) run += p;
        else { if ([...run].length > 1) out.push(run); run = ''; }
    }
    if ([...run].length > 1) out.push(run);
    return out;
}

/** 걸린 욕설(정리된 형태)을 돌려줍니다. 없으면 undefined */
export function findProfanity(text: string, guildId?: string, force = false): string | undefined {
    const g = guildId ? filterSettings(guildId) : { enabled: true, blocked: [], allowed: [] };
    if (!g.enabled && !force) return undefined;
    const blocked = [...defaultBlocked, ...g.blocked.map(normalizeToken)].filter(Boolean);
    const allowed = [...defaultAllowed, ...g.allowed.map(normalizeToken)].filter(Boolean);
    for (let token of tokens(text)) {
        for (const a of allowed) token = token.split(a).join(' ');
        const hit = blocked.find(b => token.includes(b));
        if (hit) return hit;
    }
    return undefined;
}

/** TTS가 욕설 대신 소리 내어 말하는 안내 */
export const PROFANITY_SPOKEN = '욕설은 읽을 수 없어요.';

export class ProfanityError extends Error {
    constructor() { super('🚫 욕설이 들어간 글은 제가 읽을 수 없어요.'); this.name = 'ProfanityError'; }
}

/** 봇이 서버에서 나가면 그 서버의 데이터를 지워요. */
cleanOnLeave(id => dropKey(data.guilds, id) && (save(), true));
