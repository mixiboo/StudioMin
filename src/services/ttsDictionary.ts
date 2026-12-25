import { cleanOnLeave, dropKey } from '../utils/jsonStore';
import fs from 'node:fs';
import path from 'node:path';

// 서버별 TTS 발음 사전과 읽기 제외 사용자
type GuildDict = { words: Record<string, string>; excluded: string[] };
type Data = { guilds: Record<string, GuildDict> };
const file = path.resolve(process.env.TTS_DICTIONARY_FILE || 'data/tts-dictionary.json');
let data: Data = { guilds: {} };
if (fs.existsSync(file)) {
    const loaded = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.guilds !== 'object') throw new Error('발음 사전 파일 형식이 잘못되었습니다.');
    data = loaded;
}
function save() { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2)); fs.renameSync(file + '.tmp', file); }
function get(guildId: string): GuildDict { const g = data.guilds[guildId] as Partial<GuildDict> | undefined; return { words: { ...g?.words }, excluded: [...(g?.excluded || [])] }; }
function put(guildId: string, next: GuildDict) {
    const old = data.guilds[guildId]; data.guilds[guildId] = next;
    try { save(); } catch (e) { if (old) data.guilds[guildId] = old; else delete data.guilds[guildId]; throw e; }
}
const cache = new Map<string, { regex: RegExp; map: Map<string, string> } | null>();
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function dictionary(guildId: string) { return get(guildId).words; }
export function setPronunciation(guildId: string, word: string, reading: string) {
    const w = word.trim(), r = reading.trim();
    if (!w || w.length > 30 || !r || r.length > 50) throw new Error('단어는 1~30자, 읽는 법은 1~50자로 입력해주세요.');
    const g = get(guildId), same = Object.keys(g.words).find(k => k.toLowerCase() === w.toLowerCase());
    if (!same && Object.keys(g.words).length >= 200) throw new Error('발음 사전은 서버마다 200개까지 등록할 수 있어요.');
    if (same) delete g.words[same];
    g.words[w] = r; put(guildId, g); cache.delete(guildId);
}
export function removePronunciation(guildId: string, word: string) {
    const g = get(guildId), key = Object.keys(g.words).find(k => k.toLowerCase() === word.trim().toLowerCase());
    if (!key) throw new Error('등록되지 않은 단어예요.');
    delete g.words[key]; put(guildId, g); cache.delete(guildId);
}
/** 사전에 등록된 단어를 읽는 법으로 바꿉니다. 긴 단어부터, 영문은 대소문자 구분 없이 바꿉니다. */
export function applyDictionary(guildId: string, text: string): string {
    if (!cache.has(guildId)) {
        const words = get(guildId).words, keys = Object.keys(words).sort((a, b) => b.length - a.length);
        cache.set(guildId, keys.length ? { regex: new RegExp(keys.map(escape).join('|'), 'gi'), map: new Map(keys.map(k => [k.toLowerCase(), words[k]])) } : null);
    }
    const c = cache.get(guildId);
    return c ? text.replace(c.regex, m => c.map.get(m.toLowerCase()) ?? m) : text;
}

export function excludedUsers(guildId: string) { return get(guildId).excluded; }
export function isExcluded(guildId: string, userId: string) { return Boolean(data.guilds[guildId]?.excluded?.includes(userId)); }
export function setExcluded(guildId: string, userId: string, excluded: boolean) {
    const g = get(guildId), has = g.excluded.includes(userId);
    if (excluded === has) throw new Error(excluded ? '이미 읽기 제외된 사용자예요.' : '읽기 제외된 사용자가 아니에요.');
    if (excluded && g.excluded.length >= 500) throw new Error('읽기 제외는 서버마다 500명까지 등록할 수 있어요.');
    g.excluded = excluded ? [...g.excluded, userId] : g.excluded.filter(id => id !== userId);
    put(guildId, g);
}

/** 봇이 서버에서 나가면 그 서버의 데이터를 지워요. */
cleanOnLeave(id => { cache.delete(id); return dropKey(data.guilds, id) && (save(), true); });
