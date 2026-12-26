import { cleanText } from './speech';
import { applyDictionary } from './ttsDictionary';
import { ttsOptions } from './ttsOptions';

// 채팅에서 쓰는 초성(ㅋㅋ, ㅇㅇ, ㄱㅅ)과 기호만 쓴 글(!)을 소리 내어 읽을 말로 바꿔요.
// 서버 발음 사전이 먼저이고, 사전에 없는 것만 여기서 바꿔요. 줄임말을 더하려면 WORDS에 넣어 주세요.

const WORDS: Record<string, string> = {
    'ㅇㅋ': '오케이', 'ㅇㅈ': '인정', 'ㄹㅇ': '리얼', 'ㄱㅅ': '감사', 'ㄳ': '감사', 'ㅈㅅ': '죄송', 'ㅅㄱ': '수고', 'ㅊㅋ': '축하', 'ㅊㅊ': '추천',
    'ㅎㅇ': '하이', 'ㅂㅇ': '바이', 'ㅂㅂ': '바이바이', 'ㅃㅇ': '빠이', 'ㅃㅃ': '빠이빠이', 'ㄱㄷ': '기다려', 'ㅁㄹ': '몰라', 'ㅇㄷ': '어디', 'ㅁㅎ': '뭐해',
    'ㅇㅎ': '아하', 'ㅇㄴ': '아니', 'ㄱㅊ': '괜찮아', 'ㄱㄴ': '가능', 'ㅂㄱㄴ': '불가능', 'ㄱㅇㄷ': '개이득', 'ㄱㅇㅇ': '귀여워', 'ㄴㄱ': '누구', 'ㅃㄹ': '빨리', 'ㅈㅂ': '제발',
    'ㅅㄹㅎ': '사랑해', 'ㅎㄷㄷ': '후덜덜', 'ㅍㅇㅌ': '파이팅', 'ㅎㅇㅌ': '화이팅', 'ㅌㅌ': '텨텨', 'ㅉㅉ': '쯧쯧',
};
/** 같은 글자를 반복해 쓰는 것. 쓴 만큼(최대 5번) 읽어요. */
const REPEATS: Record<string, string> = { 'ㅋ': '크', 'ㅎ': '흐', 'ㅇ': '응', 'ㄱ': '고', 'ㄴ': '노', 'ㄷ': '덜' };
const REPEAT_MAX = 5, CRY_MAX = 3, SPELL_MAX = 8;
/** 한 글자만 써도 대답이 되는 초성 */
const SOLO: Record<string, string> = { 'ㅇ': '응', 'ㄱ': '고', 'ㄴ': '노' };
const NAMES: Record<string, string> = {
    'ㄱ': '기역', 'ㄲ': '쌍기역', 'ㄴ': '니은', 'ㄷ': '디귿', 'ㄸ': '쌍디귿', 'ㄹ': '리을', 'ㅁ': '미음', 'ㅂ': '비읍', 'ㅃ': '쌍비읍', 'ㅅ': '시옷', 'ㅆ': '쌍시옷',
    'ㅇ': '이응', 'ㅈ': '지읒', 'ㅉ': '쌍지읒', 'ㅊ': '치읓', 'ㅋ': '키읔', 'ㅌ': '티읕', 'ㅍ': '피읖', 'ㅎ': '히읗',
};

const LAUGH = 'ㅋ+|ㅎ+|[ㅠㅜ]+';
const wordList = Object.keys(WORDS).sort((a, b) => b.length - a.length).join('|');
const MEANING = new RegExp(`${wordList}|${LAUGH}|ㅇ{2,}|ㄱ{2,}|ㄴ{2,}|ㄷ{2,}|.`, 'g');
const SPELLING = new RegExp(`${LAUGH}|.`, 'g');

function readPart(part: string): string | undefined {
    if (WORDS[part]) return WORDS[part];
    if (/^[ㅠㅜ]/.test(part)) return '흑'.repeat(Math.min(part.length, CRY_MAX));
    const sound = REPEATS[part[0]];
    if (sound && (part.length > 1 || part === 'ㅋ' || part === 'ㅎ')) return sound.repeat(Math.min(part.length, REPEAT_MAX));
    return undefined;
}
/** 모음은 ㅇ을 붙여 읽고(ㅏ → 아), 자음은 글자 이름으로 읽어요. */
function spell(ch: string): string {
    const vowel = ch.charCodeAt(0) - 0x314F;
    return vowel >= 0 && vowel < 21 ? String.fromCharCode(0xAC00 + (11 * 21 + vowel) * 28) : NAMES[ch] ?? ch;
}
function readRun(run: string, alone: boolean): string {
    if (alone && SOLO[run]) return SOLO[run];
    if (/^([ㅏ-ㅣ])\1*$/.test(run) && !/[ㅠㅜ]/.test(run)) return spell(run[0]).repeat(Math.min(run.length, REPEAT_MAX));
    const parts = run.match(MEANING) ?? [];
    // 한 글자라도 뜻을 모르면 잘못 넘겨짚지 않도록 전체를 글자 이름으로 읽어요.
    if (parts.every(p => readPart(p) !== undefined)) return parts.map(p => readPart(p)!).join(' ');
    return (run.match(SPELLING) ?? []).slice(0, SPELL_MAX).map(p => readPart(p) ?? spell(p)).join(' ');
}

/** 글 속의 초성과 홀로 쓴 모음을 읽을 말로 바꿔요. */
export function readSlang(text: string): string {
    // '아닠ㅋㅋ'처럼 웃다가 받침에 붙은 ㅋ을 떼요. 엌은 그 자체가 낱말이라 그대로 둬요.
    const loose = text.replace(/([가-힣])(?=ㅋ)/g, ch => {
        const code = ch.charCodeAt(0) - 0xAC00;
        return code % 28 === 24 && ch !== '엌' ? String.fromCharCode(0xAC00 + code - 24) + 'ㅋ' : ch;
    });
    // 'ㄱ ㄴ ㄷ'처럼 늘어놓은 것은 대답이 아니라 글자 이름이에요.
    const single = loose.split(/\s+/).filter(w => /^[ㄱ-ㅎ]$/.test(w) && w !== 'ㅋ' && w !== 'ㅎ').length === 1;
    return loose.replace(/[ㄱ-ㅎㅏ-ㅣ]+/g, (run, at: number) => {
        const before = loose[at - 1] ?? ' ', after = loose[at + run.length] ?? ' ';
        const alone = single && /\s/.test(before) && /[\s.!?~]/.test(after);
        const joins = (c: string) => /[가-힣a-z0-9]/i.test(c);
        return (joins(before) ? ' ' : '') + readRun(run, alone) + (joins(after) ? ' ' : '');
    });
}

const SYMBOLS: Record<string, string> = {
    '!': '느낌표', '?': '물음표', '.': '점', ',': '쉼표', '~': '물결', '^': '웃음', '♥': '하트', '♡': '하트', '❤': '하트', '★': '별', '☆': '별', '♪': '음표', '♬': '음표',
    '#': '샵', '@': '골뱅이', '&': '앤드', '%': '퍼센트', '+': '더하기', ';': '세미콜론',
};
/** 기호만 있는 글을 이름으로 바꿔요. 글자가 하나라도 있거나 모르는 기호가 섞이면 그대로 돌려줘요. */
export function readSymbols(text: string): string {
    const chars = [...text.normalize('NFKC').replace(/[\s\uFE0F]/g, '')];
    if (!chars.length || chars.some(c => !SYMBOLS[c])) return text;
    if (/^\.{2,}$/.test(chars.join(''))) return '점점점';
    return chars.map(c => SYMBOLS[c]).filter((name, n, all) => name !== all[n - 1]).slice(0, REPEAT_MAX).join(' ');
}

/** 기호만 쓴 글을 바꿔요. 발음 사전에 등록한 기호는 사전대로 읽도록 그대로 둬요. */
export function symbolsFor(guildId: string, text: string): string {
    return applyDictionary(guildId, text) === text ? readSymbols(text) : text;
}

/** 채팅 원문을 정리한 글(text)과 실제로 소리 낼 말(reading)로 만들어요. */
export function prepareReading(guildId: string, raw: string): { text: string; reading: string } {
    const on = ttsOptions(guildId).slang;
    const text = cleanText(on ? symbolsFor(guildId, raw) : raw);
    const reading = applyDictionary(guildId, text);
    return { text, reading: on ? readSlang(reading) : reading };
}
