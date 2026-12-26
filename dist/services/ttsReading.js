"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readSlang = readSlang;
exports.readSymbols = readSymbols;
exports.symbolsFor = symbolsFor;
exports.prepareReading = prepareReading;
const speech_1 = require("./speech");
const ttsDictionary_1 = require("./ttsDictionary");
const ttsOptions_1 = require("./ttsOptions");
const WORDS = {
    'ㅇㅋ': '오케이', 'ㅇㅈ': '인정', 'ㄹㅇ': '리얼', 'ㄱㅅ': '감사', 'ㄳ': '감사', 'ㅈㅅ': '죄송', 'ㅅㄱ': '수고', 'ㅊㅋ': '축하', 'ㅊㅊ': '추천',
    'ㅎㅇ': '하이', 'ㅂㅇ': '바이', 'ㅂㅂ': '바이바이', 'ㅃㅇ': '빠이', 'ㅃㅃ': '빠이빠이', 'ㄱㄷ': '기다려', 'ㅁㄹ': '몰라', 'ㅇㄷ': '어디', 'ㅁㅎ': '뭐해',
    'ㅇㅎ': '아하', 'ㅇㄴ': '아니', 'ㄱㅊ': '괜찮아', 'ㄱㄴ': '가능', 'ㅂㄱㄴ': '불가능', 'ㄱㅇㄷ': '개이득', 'ㄱㅇㅇ': '귀여워', 'ㄴㄱ': '누구', 'ㅃㄹ': '빨리', 'ㅈㅂ': '제발',
    'ㅅㄹㅎ': '사랑해', 'ㅎㄷㄷ': '후덜덜', 'ㅍㅇㅌ': '파이팅', 'ㅎㅇㅌ': '화이팅', 'ㅌㅌ': '텨텨', 'ㅉㅉ': '쯧쯧',
};
const REPEATS = { 'ㅋ': '크', 'ㅎ': '흐', 'ㅇ': '응', 'ㄱ': '고', 'ㄴ': '노', 'ㄷ': '덜' };
const REPEAT_MAX = 5, CRY_MAX = 3, SPELL_MAX = 8;
const SOLO = { 'ㅇ': '응', 'ㄱ': '고', 'ㄴ': '노' };
const NAMES = {
    'ㄱ': '기역', 'ㄲ': '쌍기역', 'ㄴ': '니은', 'ㄷ': '디귿', 'ㄸ': '쌍디귿', 'ㄹ': '리을', 'ㅁ': '미음', 'ㅂ': '비읍', 'ㅃ': '쌍비읍', 'ㅅ': '시옷', 'ㅆ': '쌍시옷',
    'ㅇ': '이응', 'ㅈ': '지읒', 'ㅉ': '쌍지읒', 'ㅊ': '치읓', 'ㅋ': '키읔', 'ㅌ': '티읕', 'ㅍ': '피읖', 'ㅎ': '히읗',
};
const LAUGH = 'ㅋ+|ㅎ+|[ㅠㅜ]+';
const wordList = Object.keys(WORDS).sort((a, b) => b.length - a.length).join('|');
const MEANING = new RegExp(`${wordList}|${LAUGH}|ㅇ{2,}|ㄱ{2,}|ㄴ{2,}|ㄷ{2,}|.`, 'g');
const SPELLING = new RegExp(`${LAUGH}|.`, 'g');
function readPart(part) {
    if (WORDS[part])
        return WORDS[part];
    if (/^[ㅠㅜ]/.test(part))
        return '흑'.repeat(Math.min(part.length, CRY_MAX));
    const sound = REPEATS[part[0]];
    if (sound && (part.length > 1 || part === 'ㅋ' || part === 'ㅎ'))
        return sound.repeat(Math.min(part.length, REPEAT_MAX));
    return undefined;
}
function spell(ch) {
    const vowel = ch.charCodeAt(0) - 0x314F;
    return vowel >= 0 && vowel < 21 ? String.fromCharCode(0xAC00 + (11 * 21 + vowel) * 28) : NAMES[ch] ?? ch;
}
function readRun(run, alone) {
    if (alone && SOLO[run])
        return SOLO[run];
    if (/^([ㅏ-ㅣ])\1*$/.test(run) && !/[ㅠㅜ]/.test(run))
        return spell(run[0]).repeat(Math.min(run.length, REPEAT_MAX));
    const parts = run.match(MEANING) ?? [];
    if (parts.every(p => readPart(p) !== undefined))
        return parts.map(p => readPart(p)).join(' ');
    return (run.match(SPELLING) ?? []).slice(0, SPELL_MAX).map(p => readPart(p) ?? spell(p)).join(' ');
}
function readSlang(text) {
    const loose = text.replace(/([가-힣])(?=ㅋ)/g, ch => {
        const code = ch.charCodeAt(0) - 0xAC00;
        return code % 28 === 24 && ch !== '엌' ? String.fromCharCode(0xAC00 + code - 24) + 'ㅋ' : ch;
    });
    const single = loose.split(/\s+/).filter(w => /^[ㄱ-ㅎ]$/.test(w) && w !== 'ㅋ' && w !== 'ㅎ').length === 1;
    return loose.replace(/[ㄱ-ㅎㅏ-ㅣ]+/g, (run, at) => {
        const before = loose[at - 1] ?? ' ', after = loose[at + run.length] ?? ' ';
        const alone = single && /\s/.test(before) && /[\s.!?~]/.test(after);
        const joins = (c) => /[가-힣a-z0-9]/i.test(c);
        return (joins(before) ? ' ' : '') + readRun(run, alone) + (joins(after) ? ' ' : '');
    });
}
const SYMBOLS = {
    '!': '느낌표', '?': '물음표', '.': '점', ',': '쉼표', '~': '물결', '^': '웃음', '♥': '하트', '♡': '하트', '❤': '하트', '★': '별', '☆': '별', '♪': '음표', '♬': '음표',
    '#': '샵', '@': '골뱅이', '&': '앤드', '%': '퍼센트', '+': '더하기', ';': '세미콜론',
};
function readSymbols(text) {
    const chars = [...text.normalize('NFKC').replace(/[\s\uFE0F]/g, '')];
    if (!chars.length || chars.some(c => !SYMBOLS[c]))
        return text;
    if (/^\.{2,}$/.test(chars.join('')))
        return '점점점';
    return chars.map(c => SYMBOLS[c]).filter((name, n, all) => name !== all[n - 1]).slice(0, REPEAT_MAX).join(' ');
}
function symbolsFor(guildId, text) {
    return (0, ttsDictionary_1.applyDictionary)(guildId, text) === text ? readSymbols(text) : text;
}
function prepareReading(guildId, raw) {
    const on = (0, ttsOptions_1.ttsOptions)(guildId).slang;
    const text = (0, speech_1.cleanText)(on ? symbolsFor(guildId, raw) : raw);
    const reading = (0, ttsDictionary_1.applyDictionary)(guildId, text);
    return { text, reading: on ? readSlang(reading) : reading };
}
