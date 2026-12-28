import { cleanOnLeave, dropKey, onUserDelete } from '../utils/jsonStore';
import fs from 'node:fs';
import path from 'node:path';
import { ChannelType, EmbedBuilder, PermissionFlagsBits, type Guild, type GuildBasedChannel, type Role } from 'discord.js';
import { botIds } from '../bots';
import { createBackup, listBackups, MANUAL_MAX } from './serverBackup';

// 서버 꾸미기: 채널·카테고리 이름 한 번에 꾸미기, 역할 색상·이름 정리, 규칙·공지 꾸밈 메시지, 서버 템플릿.
// 디스코드 명령어(/꾸미기)와 웹 대시보드(서버 꾸미기 화면)가 이 파일의 같은 함수를 씁니다.
// 바꾸기 전 이름·색상은 data/decor.json에 남겨서 마지막 작업을 되돌릴 수 있어요.

export const DECOR_COLOR = 0xB9A3E3;

// ── 이름 꾸밈 스타일 ──────────────────────────────────────────
type Fmt = (emoji: string, name: string, num: string) => string;
export interface NameStyle { id: string; label: string; fmt: Fmt }

// 'custom'은 사용자가 적은 모양({이모지}, {이름}, {번호}, {카테고리})을 써요. fmt는 쓰이지 않아요.
// num은 번호 모양(01, ①, ❶)으로 바꾼 순서예요. 번호 스타일이 아니면 쓰이지 않아요.
export const CHANNEL_STYLES: NameStyle[] = [
    { id: 'bar', label: '🎮︱이름', fmt: (e, n) => `${e}︱${n}` },
    { id: 'dot', label: '🎮・이름', fmt: (e, n) => `${e}・${n}` },
    { id: 'pipe', label: '🎮┃이름', fmt: (e, n) => `${e}┃${n}` },
    { id: 'bracket', label: '「🎮」이름', fmt: (e, n) => `「${e}」${n}` },
    { id: 'ribbon', label: '꒰🎮꒱이름', fmt: (e, n) => `꒰${e}꒱${n}` },
    { id: 'dash', label: '┊🎮┊이름', fmt: (e, n) => `┊${e}┊${n}` },
    { id: 'wing', label: 'ʚ🎮ɞ이름', fmt: (e, n) => `ʚ${e}ɞ${n}` },
    { id: 'moon', label: '☾🎮☽이름', fmt: (e, n) => `☾${e}☽${n}` },
    { id: 'cloud', label: '⁺˖🎮˖⁺이름', fmt: (e, n) => `⁺˖${e}˖⁺${n}` },
    { id: 'heart', label: '🎮♡이름', fmt: (e, n) => `${e}♡${n}` },
    { id: 'star', label: '✦🎮・이름', fmt: (e, n) => `✦${e}・${n}` },
    { id: 'arrow', label: '🎮➤이름', fmt: (e, n) => `${e}➤${n}` },
    { id: 'shell', label: '〔🎮〕이름', fmt: (e, n) => `〔${e}〕${n}` },
    { id: 'box', label: '【🎮】이름', fmt: (e, n) => `【${e}】${n}` },
    { id: 'sparkle', label: '˚₊🎮₊˚이름', fmt: (e, n) => `˚₊${e}₊˚${n}` },
    { id: 'flower', label: '✿🎮・이름', fmt: (e, n) => `✿${e}・${n}` },
    { id: 'diamond', label: '⟡🎮⟡이름', fmt: (e, n) => `⟡${e}⟡${n}` },
    { id: 'bow', label: '୨🎮୧이름', fmt: (e, n) => `୨${e}୧${n}` },
    { id: 'angle', label: '⊰🎮⊱이름', fmt: (e, n) => `⊰${e}⊱${n}` },
    { id: 'quote', label: '❝🎮❞이름', fmt: (e, n) => `❝${e}❞${n}` },
    { id: 'music', label: '♪🎮・이름', fmt: (e, n) => `♪${e}・${n}` },
    { id: 'cross', label: '⊹🎮⊹이름', fmt: (e, n) => `⊹${e}⊹${n}` },
    { id: 'curve', label: '╰┈➤🎮이름', fmt: (e, n) => `╰┈➤${e}${n}` },
    { id: 'num', label: '01・🎮이름', fmt: (e, n, k) => `${k}・${e}${n}` },
    { id: 'numbar', label: '01︱🎮︱이름', fmt: (e, n, k) => `${k}︱${e}︱${n}` },
    { id: 'numribbon', label: '꒰01꒱🎮이름', fmt: (e, n, k) => `꒰${k}꒱${e}${n}` },
    { id: 'emoji', label: '🎮 이름', fmt: (e, n) => `${e} ${n}` },
    { id: 'custom', label: '직접 만들기', fmt: (e, n) => `${e}${n}` },
    { id: 'plain', label: '꾸밈 지우기', fmt: (_e, n) => n },
    { id: 'keep', label: '그대로 두기', fmt: () => '' },
];
export const CATEGORY_STYLES: NameStyle[] = [
    { id: 'line', label: '━━ 💜 이름 ━━', fmt: (e, n) => `━━ ${e} ${n} ━━` },
    { id: 'double', label: '═══ 💜 이름 ═══', fmt: (e, n) => `═══ ${e} ${n} ═══` },
    { id: 'star', label: '✦ 💜 이름 ✦', fmt: (e, n) => `✦ ${e} ${n} ✦` },
    { id: 'sparkle', label: '˚₊‧ 💜 이름 ‧₊˚', fmt: (e, n) => `˚₊‧ ${e} ${n} ‧₊˚` },
    { id: 'box', label: '【 💜 이름 】', fmt: (e, n) => `【 ${e} ${n} 】` },
    { id: 'quote', label: '『 💜 이름 』', fmt: (e, n) => `『 ${e} ${n} 』` },
    { id: 'arch', label: '╭・💜 이름・╮', fmt: (e, n) => `╭・${e} ${n}・╮` },
    { id: 'wing', label: 'ʚ 💜 이름 ɞ', fmt: (e, n) => `ʚ ${e} ${n} ɞ` },
    { id: 'moon', label: '☾ 💜 이름 ☽', fmt: (e, n) => `☾ ${e} ${n} ☽` },
    { id: 'flower', label: '✿ 💜 이름 ✿', fmt: (e, n) => `✿ ${e} ${n} ✿` },
    { id: 'heart', label: '♡ 💜 이름 ♡', fmt: (e, n) => `♡ ${e} ${n} ♡` },
    { id: 'dots', label: '・・ 💜 이름 ・・', fmt: (e, n) => `・・ ${e} ${n} ・・` },
    { id: 'wave', label: '〰 💜 이름 〰', fmt: (e, n) => `〰 ${e} ${n} 〰` },
    { id: 'bow', label: '୨ 💜 이름 ୧', fmt: (e, n) => `୨ ${e} ${n} ୧` },
    { id: 'angle', label: '⊰ 💜 이름 ⊱', fmt: (e, n) => `⊰ ${e} ${n} ⊱` },
    { id: 'cross', label: '⊹₊ 💜 이름 ₊⊹', fmt: (e, n) => `⊹₊ ${e} ${n} ₊⊹` },
    { id: 'bracket', label: '「 💜 이름 」', fmt: (e, n) => `「 ${e} ${n} 」` },
    { id: 'shell', label: '〔 💜 이름 〕', fmt: (e, n) => `〔 ${e} ${n} 〕` },
    { id: 'music', label: '♪ 💜 이름 ♪', fmt: (e, n) => `♪ ${e} ${n} ♪` },
    { id: 'diamond', label: '⟡ 💜 이름 ⟡', fmt: (e, n) => `⟡ ${e} ${n} ⟡` },
    { id: 'cloud', label: '⁺˖ 💜 이름 ˖⁺', fmt: (e, n) => `⁺˖ ${e} ${n} ˖⁺` },
    { id: 'shine', label: '✶ 💜 이름 ✶', fmt: (e, n) => `✶ ${e} ${n} ✶` },
    { id: 'arrow', label: '▸ 💜 이름', fmt: (e, n) => `▸ ${e} ${n}` },
    { id: 'bar', label: '┃ 💜 이름', fmt: (e, n) => `┃ ${e} ${n}` },
    { id: 'num', label: '01・💜 이름', fmt: (e, n, k) => `${k}・${e} ${n}` },
    { id: 'emoji', label: '💜 이름', fmt: (e, n) => `${e} ${n}` },
    { id: 'custom', label: '직접 만들기', fmt: (e, n) => `${e} ${n}` },
    { id: 'plain', label: '꾸밈 지우기', fmt: (_e, n) => n },
    { id: 'keep', label: '그대로 두기', fmt: () => '' },
];
export const ROLE_NAME_STYLES: NameStyle[] = [
    { id: 'keep', label: '그대로 두기', fmt: () => '' },
    { id: 'star', label: '✦ 이름', fmt: (_e, n) => `✦ ${n}` },
    { id: 'ribbon', label: '꒰ 이름 ꒱', fmt: (_e, n) => `꒰ ${n} ꒱` },
    { id: 'wing', label: 'ʚ 이름 ɞ', fmt: (_e, n) => `ʚ ${n} ɞ` },
    { id: 'sparkle', label: '⋆˚✿ 이름 ✿˚⋆', fmt: (_e, n) => `⋆˚✿ ${n} ✿˚⋆` },
    { id: 'twinkle', label: '✧･ﾟ 이름 ･ﾟ✧', fmt: (_e, n) => `✧･ﾟ ${n} ･ﾟ✧` },
    { id: 'moon', label: '☾ 이름 ☽', fmt: (_e, n) => `☾ ${n} ☽` },
    { id: 'heart', label: '♡ 이름 ♡', fmt: (_e, n) => `♡ ${n} ♡` },
    { id: 'diamond', label: '⟡ 이름 ⟡', fmt: (_e, n) => `⟡ ${n} ⟡` },
    { id: 'cross', label: '⊹ 이름 ⊹', fmt: (_e, n) => `⊹ ${n} ⊹` },
    { id: 'bird', label: '𓆩 이름 𓆪', fmt: (_e, n) => `𓆩 ${n} 𓆪` },
    { id: 'quote', label: '『 이름 』', fmt: (_e, n) => `『 ${n} 』` },
    { id: 'shell', label: '〔 이름 〕', fmt: (_e, n) => `〔 ${n} 〕` },
    { id: 'box', label: '【이름】', fmt: (_e, n) => `【${n}】` },
    { id: 'crown', label: '♛ 이름', fmt: (_e, n) => `♛ ${n}` },
    { id: 'flower', label: '❀ 이름', fmt: (_e, n) => `❀ ${n}` },
    { id: 'lovearrow', label: '❥ 이름', fmt: (_e, n) => `❥ ${n}` },
    { id: 'arrow', label: '▸ 이름', fmt: (_e, n) => `▸ ${n}` },
    { id: 'dot', label: '・이름', fmt: (_e, n) => `・${n}` },
    { id: 'line', label: '─ 이름 ─', fmt: (_e, n) => `─ ${n} ─` },
    { id: 'bow', label: '୨ 이름 ୧', fmt: (_e, n) => `୨ ${n} ୧` },
    { id: 'angle', label: '⊰ 이름 ⊱', fmt: (_e, n) => `⊰ ${n} ⊱` },
    { id: 'music', label: '♪ 이름', fmt: (_e, n) => `♪ ${n}` },
    { id: 'cloud', label: '⁺˖ 이름 ˖⁺', fmt: (_e, n) => `⁺˖ ${n} ˖⁺` },
    { id: 'wave', label: '〰 이름 〰', fmt: (_e, n) => `〰 ${n} 〰` },
    { id: 'bracket', label: '「 이름 」', fmt: (_e, n) => `「 ${n} 」` },
    { id: 'shine', label: '✶ 이름 ✶', fmt: (_e, n) => `✶ ${n} ✶` },
    { id: 'quote2', label: '❝ 이름 ❞', fmt: (_e, n) => `❝ ${n} ❞` },
    { id: 'bar', label: '┃ 이름', fmt: (_e, n) => `┃ ${n}` },
    { id: 'arrow2', label: '➤ 이름', fmt: (_e, n) => `➤ ${n}` },
    { id: 'star2', label: '⭑ 이름 ⭑', fmt: (_e, n) => `⭑ ${n} ⭑` },
    { id: 'custom', label: '직접 만들기', fmt: (_e, n) => n },
    { id: 'plain', label: '꾸밈 지우기', fmt: (_e, n) => n },
];

// 채널 이모지 테마: auto는 이름에 맞춰 고르고, 나머지는 카테고리마다 차례로 돌려 써요.
export const EMOJI_THEMES: { id: string; label: string; set: string[] }[] = [
    { id: 'auto', label: '이름에 맞춰 자동', set: [] },
    { id: 'heart', label: '하트 💜💗💙', set: ['💜', '💗', '💙', '💚', '💛', '🧡', '🤍'] },
    { id: 'flower', label: '꽃 🌸🌷🌼', set: ['🌸', '🌷', '🌼', '🌻', '🌹', '💐', '🪻'] },
    { id: 'star', label: '별 ⭐🌟✨', set: ['⭐', '🌟', '✨', '💫', '🌠'] },
    { id: 'night', label: '밤하늘 🌙🪐☁️', set: ['🌙', '🪐', '☁️', '🌌', '⭐', '🌠'] },
    { id: 'fruit', label: '과일 🍑🍓🍋', set: ['🍑', '🍓', '🍋', '🍇', '🍒', '🍏', '🫐'] },
    { id: 'animal', label: '동물 🐰🐻🐱', set: ['🐰', '🐻', '🐱', '🐶', '🐥', '🦊', '🐼'] },
    { id: 'sweet', label: '디저트 🍰🧁🍩', set: ['🍰', '🧁', '🍩', '🍪', '🍮', '🍭', '🍬'] },
    { id: 'ocean', label: '바다 🐚🌊🐠', set: ['🐚', '🌊', '🐠', '🐳', '🦀', '🪸'] },
    { id: 'winter', label: '겨울 ❄️⛄🧣', set: ['❄️', '⛄', '🧣', '🧤', '☃️', '🌨️'] },
    { id: 'christmas', label: '크리스마스 🎄🎁🔔', set: ['🎄', '🎁', '🔔', '🦌', '🌟', '🍪'] },
    { id: 'halloween', label: '할로윈 🎃👻🦇', set: ['🎃', '👻', '🦇', '🕸️', '🍬', '🕯️'] },
    { id: 'game', label: '게임 🎮🕹️👾', set: ['🎮', '🕹️', '👾', '🎲', '🏆', '⚔️'] },
    { id: 'food', label: '음식 🍕🍜🍣', set: ['🍕', '🍔', '🍜', '🍣', '🍙', '🥟'] },
    { id: 'weather', label: '날씨 ☀️🌈☁️', set: ['☀️', '🌤️', '🌈', '☁️', '🌧️', '⛅'] },
    { id: 'plant', label: '식물 🌿🍀🌱', set: ['🌿', '🍀', '🌱', '🌵', '🍃', '🌳'] },
    { id: 'music', label: '음악 🎵🎧🎤', set: ['🎵', '🎧', '🎤', '🎸', '🎹', '🎷'] },
    { id: 'gem', label: '보석 💎🔮🪩', set: ['💎', '🔮', '🪩', '💍', '✨', '🫧'] },
    { id: 'cat', label: '고양이 🐱😺😻', set: ['🐱', '😺', '😸', '😻', '🐈', '🐾'] },
    { id: 'bear', label: '곰돌이 🧸🐻🐼', set: ['🧸', '🐻', '🐼', '🐻‍❄️', '🍯', '🎀'] },
    { id: 'none', label: '이모지 없이', set: [] },
];

// 꾸밈에 쓰는 테두리·구분 기호. 다시 꾸밀 때 겹치지 않게 이 글자들은 지우고 원래 이름만 남겨요.
const FRAME = /[━─═┅┄┈【】「」『』〔〕꒰꒱˚₊‧✦✧⋆・･ﾟ︱┊┆│┃|╭╮╰╯⟡⊹❀✿♡♥❥➤▸▹►»«·•∙◦ʚɞ☾☽⁺˖♛〰𓆩𓆪୨୧⊰⊱❝❞♪♫✶⭑]/gu;
// 번호 꾸밈: 01・ 같은 두 자리 번호(뒤에 꾸밈 기호가 올 때만), ①·❶ 같은 동그라미 번호
const NUM_PREFIX = /^[\s\-_]*(?:꒰)?(?:\d{2}(?=\s*[꒱・︱┃.])|[\u2460-\u2473\u2776-\u277F])/u;
const EMOJI = /(\p{Regional_Indicator}{2}|[#*0-9]️?⃣|\p{Extended_Pictographic}(️|\p{Emoji_Modifier})?(‍\p{Extended_Pictographic}(️|\p{Emoji_Modifier})?)*)/u;

/** 이름 맨 앞쪽(꾸밈 안)에 이미 있는 이모지. 없으면 undefined */
export function existingEmoji(name: string) {
    const m = name.match(EMOJI);
    if (!m || m.index === undefined) return undefined;
    // 이름 한가운데 있는 이모지는 이름의 일부로 봐요. 앞쪽 꾸밈(기호·공백) 뒤에 바로 오면 꾸밈 이모지예요.
    const before = name.slice(0, m.index).replace(NUM_PREFIX, '').replace(FRAME, '').trim();
    return before === '' ? m[0] : undefined;
}

/** 꾸밈을 지운 원래 이름. keepEmoji면 이름 안의 이모지는 남겨요(역할용). extra는 직접 만든 앞뒤 꾸밈 */
export function baseName(name: string, keepEmoji = false, extra: string[] = []) {
    let s = name;
    for (const x of extra.filter(Boolean)) { if (s.startsWith(x)) s = s.slice(x.length); if (s.endsWith(x)) s = s.slice(0, -x.length); }
    s = s.replace(NUM_PREFIX, ' ');
    if (!keepEmoji) { const e = existingEmoji(s.replace(FRAME, ' ')); if (e) s = s.replace(e, ' '); }
    s = s.replace(FRAME, ' ').replace(/\s+/g, ' ').trim().replace(/^[-_\s]+|[-_\s]+$/g, '');
    return s || name.trim();
}

// 채널 이름에 들어 있는 낱말로 어울리는 이모지를 골라요.
const KEYWORDS: [RegExp, string][] = [
    [/공지|announce|notice|뉴스|news/i, '📢'], [/규칙|rule|약관/i, '📜'], [/환영|welcome|입장|인사/i, '👋'],
    [/소개|intro/i, '🙋'], [/역할|role/i, '🎭'], [/이벤트|event|추첨|giveaway/i, '🎉'], [/투표|poll|vote/i, '🗳️'],
    [/건의|문의|support|help|티켓|ticket|신고/i, '📮'], [/로그|log|기록/i, '📋'], [/관리|운영|staff|admin|mod/i, '🛡️'],
    [/봇|bot|명령|command/i, '🤖'], [/tts|노마이크|no-?mic/i, '🗣️'], [/음악|music|노래|song/i, '🎵'],
    [/모집|구인|recruit|lfg|파티/i, '🤝'], [/티어|랭크|rank|랭킹|순위/i, '🏆'], [/레벨|level/i, '⭐'],
    [/게임|game|롤|발로|배그|마크|minecraft|오버워치/i, '🎮'], [/사진|짤|image|meme|밈|그림|art|작품/i, '📸'],
    [/방송|stream|live|유튜브|youtube|트위치/i, '📺'], [/공부|study|작업|work|숙제/i, '📚'], [/링크|link|홍보|promo/i, '🔗'],
    [/잠수|afk|휴식|쉼터/i, '💤'], [/음성|voice|보이스|통화|수다방/i, '🔊'], [/잡담|채팅|chat|일반|general|자유|수다|talk|대화|라운지|lounge/i, '💬'],
    [/정보|info|안내|guide|가이드/i, '📌'], [/커뮤니티|community|친목/i, '💜'],
    [/버그|오류|bug/i, '🐛'], [/업데이트|패치|update|release/i, '📦'], [/프로젝트|project/i, '🚀'], [/질문|question|q&a/i, '❓'],
    [/일지|일기/i, '📝'], [/자료/i, '📎'], [/회의|meeting/i, '🎧'], [/(?<!디스)코드|코딩|개발|coding/i, '💻'],
];
export function emojiFor(name: string, kind: 'text' | 'voice' | 'category' | 'forum' | 'stage') {
    for (const [re, e] of KEYWORDS) if (re.test(name)) return e;
    return kind === 'voice' || kind === 'stage' ? '🔊' : kind === 'category' ? '💜' : kind === 'forum' ? '🗂️' : '💬';
}

// 디스코드는 텍스트 채널 이름을 소문자로 바꾸고 띄어쓰기를 -로 바꿔요. 미리보기도 똑같이 보여 줘요.
export const textChannelName = (s: string) => s.toLowerCase().replace(/\s+/g, '-').replace(/-{2,}/g, '-').slice(0, 100);
const cut = (s: string) => [...s].slice(0, 100).join('');

export type DecorKind = 'text' | 'voice' | 'category' | 'forum' | 'stage';
export function kindOf(type: number): DecorKind | null {
    if (type === ChannelType.GuildCategory) return 'category';
    if (type === ChannelType.GuildText || type === ChannelType.GuildAnnouncement) return 'text';
    if (type === ChannelType.GuildVoice) return 'voice';
    if (type === ChannelType.GuildStageVoice) return 'stage';
    if (type === ChannelType.GuildForum || type === ChannelType.GuildMedia) return 'forum';
    return null;
}

/** 직접 만든 모양: {이모지}와 {이름} 자리에 넣어요. */
export function checkPattern(pattern: unknown, what: string) {
    if (typeof pattern !== 'string' || !pattern.includes('{이름}')) throw new Error(`${what}에는 {이름}이 들어가야 해요. 예: {번호}・{이모지}┃{이름}`);
    if ([...pattern].length > 40) throw new Error(`${what}은(는) 40자까지 쓸 수 있어요.`);
    return pattern;
}
const patternParts = (p?: string) => (p ? p.replace(/\{이모지\}|\{이름\}|\{번호\}|\{카테고리\}/g, '\n').split('\n').map(x => x.trim()).filter(Boolean) : []);
// 이모지를 빼고 꾸밀 때 남는 빈 괄호·앞 구분 기호를 정리해요.
const tidy = (s: string) => s.replace(/[「꒰┊ʚ☾【『〔୨⊰❝⟡⊹]\s*[」꒱┊ɞ☽】』〕୧⊱❞⟡⊹]|⁺˖\s*˖⁺|˚₊\s*₊˚/gu, '').replace(/^[\s︱・┃♡➤✦✿♪]+/u, '').replace(/\s+/g, ' ').trim();

// ── 번호 모양 ({번호}, 번호 스타일) ─────────────────────────────
export const NUMBER_STYLES: { id: string; label: string; fmt: (i: number) => string }[] = [
    { id: 'pad', label: '01, 02, 03', fmt: i => String(i + 1).padStart(2, '0') },
    { id: 'circle', label: '①, ②, ③', fmt: i => '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳'[i] ?? String(i + 1).padStart(2, '0') },
    { id: 'dark', label: '❶, ❷, ❸', fmt: i => '❶❷❸❹❺❻❼❽❾❿'[i] ?? String(i + 1).padStart(2, '0') },
];
export function formatNumber(styleId: string | undefined, i: number | undefined) {
    if (i === undefined || i < 0) return '';
    const st = NUMBER_STYLES.find(x => x.id === (styleId || 'pad'));
    if (!st) throw new Error('알 수 없는 번호 모양이에요.');
    return st.fmt(i);
}
export interface NameCtx { num?: string; category?: string }

/** 이름 하나를 스타일대로 꾸며요. 'keep'이면 그대로 돌려줘요. emoji가 ''이면 이모지 없이 꾸며요. */
export function decorateName(name: string, kind: DecorKind, styleId: string, emojiOverride?: string, pattern?: string, ctx: NameCtx = {}) {
    const styles = kind === 'category' ? CATEGORY_STYLES : CHANNEL_STYLES;
    const style = styles.find(s => s.id === styleId);
    if (!style) throw new Error('알 수 없는 꾸밈 스타일이에요.');
    if (style.id === 'keep') return name;
    const custom = style.id === 'custom';
    const cat = custom && pattern?.includes('{카테고리}') && ctx.category ? baseName(ctx.category) : '';
    const catPart = kind === 'text' || kind === 'forum' ? textChannelName(cat) : cat;
    const base = baseName(name, false, [...patternParts(pattern), cat, catPart].filter(Boolean));
    const emoji = emojiOverride !== undefined ? emojiOverride : existingEmoji(name) || emojiFor(base, kind);
    const num = ctx.num ?? '';
    let out = custom ? checkPattern(pattern, '직접 만든 모양').replace(/\{이모지\}/g, emoji).replace(/\{이름\}/g, base).replace(/\{번호\}/g, num).replace(/\{카테고리\}/g, cat) : style.fmt(emoji, base, num);
    if (!num) out = out.replace(/^[・︱]+|꒰꒱/gu, '');
    if (!emoji) out = tidy(out);
    out = cut(out.trim());
    return kind === 'text' || kind === 'forum' ? textChannelName(out) : out;
}

// ── 역할 색상 ───────────────────────────────────────────────
export interface Palette { id: string; label: string; stops: string[] }
export const PALETTES: Palette[] = [
    { id: 'lavender', label: '라벤더', stops: ['#7E5BC4', '#9B7FD9', '#B9A3E3', '#D4C4F7', '#ECE4FD'] },
    { id: 'pastel', label: '파스텔 무지개', stops: ['#FFB3C1', '#FFD6A5', '#FDFFB6', '#CAFFBF', '#9BF6FF', '#A0C4FF', '#BDB2FF'] },
    { id: 'rainbow', label: '선명한 무지개', stops: ['#FF5C5C', '#FF9F43', '#FECA57', '#1DD1A1', '#48DBFB', '#5F7BFF', '#A55EEA'] },
    { id: 'sakura', label: '벚꽃', stops: ['#D94F7A', '#EE7BA0', '#F7A8C2', '#FCCFDD', '#FFF0F5'] },
    { id: 'peach', label: '복숭아', stops: ['#E5677F', '#F48FA2', '#F7B2BD', '#FBD3D9', '#FFEFF1'] },
    { id: 'strawberrymilk', label: '딸기우유', stops: ['#FF8FAB', '#FFB3C6', '#FFC2D1', '#FFE5EC', '#FFF8FA'] },
    { id: 'sunset', label: '노을', stops: ['#5B2A86', '#A1307E', '#E0457B', '#F7795A', '#FFB86B'] },
    { id: 'candy', label: '솜사탕', stops: ['#FF9CEE', '#E5A3FF', '#C3B5FF', '#9FD3FF', '#A0F0E8'] },
    { id: 'aurora', label: '오로라', stops: ['#3A1C71', '#5B4FCF', '#4FB0C6', '#5EE6A8', '#D6FF9E'] },
    { id: 'galaxy', label: '우주', stops: ['#1B1464', '#3B2C9E', '#6A4BC4', '#A77BEF', '#E3C6FF'] },
    { id: 'ocean', label: '바다', stops: ['#03396C', '#005B96', '#3C8DBC', '#6497B1', '#B3CDE0'] },
    { id: 'sky', label: '하늘', stops: ['#3D7BD9', '#6B9DEB', '#9CC1F5', '#CDE2FC'] },
    { id: 'mint', label: '민트', stops: ['#2BA889', '#5CCAA8', '#8EE1C6', '#C2F2E2'] },
    { id: 'forest', label: '숲', stops: ['#2D6A4F', '#40916C', '#52B788', '#95D5B2', '#D8F3DC'] },
    { id: 'lemon', label: '레몬', stops: ['#E6B800', '#F5D33F', '#FAE27C', '#FDF0B5', '#FFFBE6'] },
    { id: 'gold', label: '골드', stops: ['#8C6A1E', '#B8892E', '#D4AF37', '#E8CD7E', '#F6E7BC'] },
    { id: 'coffee', label: '커피', stops: ['#4B2E2A', '#6F4E37', '#9C7B5B', '#C8AD8D', '#EDE0D1'] },
    { id: 'neon', label: '네온', stops: ['#FF00E5', '#B026FF', '#00E5FF', '#39FF14', '#FFF000'] },
    { id: 'retro', label: '레트로', stops: ['#E76F51', '#F4A261', '#E9C46A', '#2A9D8F', '#264653'] },
    { id: 'mono', label: '모노', stops: ['#F2F2F2', '#C8C8D0', '#9A9AA6', '#6E6E7A'] },
    { id: 'christmas', label: '크리스마스', stops: ['#B3001B', '#D7263D', '#F4F4F4', '#2E8B57', '#145A32'] },
    { id: 'halloween', label: '할로윈', stops: ['#2D1B4E', '#6B2FA3', '#FF7518', '#FFB347', '#F6E27F'] },
    { id: 'blueberry', label: '블루베리', stops: ['#2E3A87', '#4D5BCF', '#7D8CEB', '#B2BCF7', '#E3E7FF'] },
    { id: 'cherry', label: '체리', stops: ['#7A0019', '#B3132B', '#E0435C', '#F48C9F', '#FDD5DC'] },
    { id: 'grape', label: '포도', stops: ['#3E1F5C', '#5E3391', '#8A5CC2', '#B999E0', '#E6D9F7'] },
    { id: 'matcha', label: '녹차라떼', stops: ['#4E6B2E', '#76924A', '#A3BC72', '#CFDDA8', '#F1F6E3'] },
    { id: 'vanilla', label: '바닐라', stops: ['#C9A66B', '#DDBF8C', '#EBD7B0', '#F6EBD3', '#FFFAF0'] },
    { id: 'nightsea', label: '밤바다', stops: ['#0B1D3A', '#16325C', '#2A5588', '#4F86B8', '#9CC3E6'] },
    { id: 'pinklemon', label: '핑크레모네이드', stops: ['#FF6F91', '#FF9AAE', '#FFC6A8', '#FFE39C', '#FFF6C9'] },
    { id: 'sunflower', label: '해바라기', stops: ['#5C3D16', '#A0651E', '#E0A21B', '#F7C744', '#FFE89A'] },
    { id: 'icecream', label: '아이스크림', stops: ['#F7A1C4', '#FBC4AB', '#FFF1B5', '#B8E0D2', '#A7C7E7'] },
    { id: 'royal', label: '로열', stops: ['#1C1340', '#3A2479', '#6B3FA0', '#C9A227', '#F1DA8C'] },
    { id: 'custom', label: '직접 고르기', stops: [] },
    { id: 'keep', label: '색상 그대로', stops: [] },
];
const hex = (n: number) => n.toString(16).padStart(2, '0');
function mix(a: string, b: string, t: number) {
    const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
    return '#' + [0, 1, 2].map(i => hex(Math.round(p(a, i) + (p(b, i) - p(a, i)) * t))).join('').toUpperCase();
}
export function checkColors(v: unknown) {
    if (!Array.isArray(v) || v.length < 1 || v.length > 6) throw new Error('직접 고르는 색은 1~6개로 골라 주세요.');
    return v.map(c => { const s = String(c).trim(); if (!/^#?[0-9a-f]{6}$/i.test(s)) throw new Error('색은 #B9A3E3 같은 모양으로 적어 주세요.'); return ('#' + s.replace('#', '')).toUpperCase(); });
}
/** 위 역할부터 아래 역할까지 팔레트를 고르게 나눠 색을 정해요. reverse면 아래 역할이 진해요. */
export function paletteColors(paletteId: string, count: number, custom?: string[], reverse = false): string[] {
    const p = PALETTES.find(x => x.id === paletteId);
    if (!p) throw new Error('알 수 없는 색상 팔레트예요.');
    let s = p.id === 'custom' ? checkColors(custom) : p.stops;
    if (!s.length || count <= 0) return [];
    if (reverse) s = [...s].reverse();
    if (s.length === 1) return Array(count).fill(s[0]);
    if (count === 1) return [s[0]];
    return Array.from({ length: count }, (_, i) => {
        const pos = (i / (count - 1)) * (s.length - 1), k = Math.min(Math.floor(pos), s.length - 2);
        return mix(s[k], s[k + 1], pos - k);
    });
}
export interface RoleNameOpts { nameStyle?: string; prefix?: string; suffix?: string }
export function decorateRoleName(name: string, styleId: string, custom: { prefix?: string; suffix?: string } = {}) {
    const style = ROLE_NAME_STYLES.find(s => s.id === styleId);
    if (!style) throw new Error('알 수 없는 역할 이름 스타일이에요.');
    if (style.id === 'keep') return name;
    const pre = (custom.prefix ?? '').slice(0, 20), suf = (custom.suffix ?? '').slice(0, 20);
    const base = baseName(name, true, [pre.trim(), suf.trim()]);
    if (style.id === 'custom') { if (!pre.trim() && !suf.trim()) throw new Error('직접 만들기는 앞이나 뒤 꾸밈을 적어 주세요.'); return cut(`${pre}${base}${suf}`.trim()); }
    return cut(style.fmt('', base, ''));
}

// ── 꾸밈 메시지 (규칙·공지·역할 안내 등) ─────────────────────────
export interface EmbedKind { id: string; label: string; title: string; intro: string; lines: string[]; footer: string; numbered: boolean }
export const EMBED_KINDS: EmbedKind[] = [
    { id: 'rules', label: '📜 서버 규칙', title: '📜 서버 규칙', intro: '모두가 즐겁게 지낼 수 있도록 아래 규칙을 지켜 주세요.', numbered: true, footer: '규칙을 어기면 경고나 타임아웃을 받을 수 있어요.',
        lines: ['서로 존중하고 반말·욕설·비하 발언은 하지 않아요.', '도배, 광고, 무단 홍보는 금지예요.', '개인 정보(사진·연락처 등)를 함부로 올리지 않아요.', '정치·종교 등 분쟁이 생기기 쉬운 이야기는 피해요.', '채널 주제에 맞게 이야기해요.', '운영진의 안내에 따라 주세요.'] },
    { id: 'notice', label: '📢 공지', title: '📢 공지', intro: '새 소식을 알려 드려요.', numbered: false, footer: '궁금한 점은 운영진에게 물어봐 주세요.', lines: ['여기에 공지 내용을 적어 주세요.'] },
    { id: 'welcome', label: '👋 환영·서버 안내', title: '👋 어서 와요!', intro: '서버에 오신 걸 환영해요. 처음이라면 아래 순서대로 둘러보세요.', numbered: true, footer: '즐거운 시간 보내세요 💜',
        lines: ['규칙 채널에서 규칙을 읽어요.', '역할 선택 채널에서 원하는 역할을 받아요.', '자기소개 채널에 인사를 남겨요.', '잡담 채널에서 편하게 이야기해요.'] },
    { id: 'roles', label: '🎭 역할 안내', title: '🎭 역할 안내', intro: '서버의 역할과 받는 방법이에요.', numbered: false, footer: '역할은 역할 선택 채널에서 받을 수 있어요.',
        lines: ['🛡️ 운영진 · 서버를 관리해요', '🎮 게이머 · 같이 게임할 사람', '🎵 음악 · 음악 알림을 받아요', '🌱 새싹 · 새로 온 멤버'] },
    { id: 'event', label: '🎉 이벤트', title: '🎉 이벤트 안내', intro: '함께 즐길 이벤트가 열렸어요!', numbered: false, footer: '많이 참여해 주세요!',
        lines: ['📅 기간 · 12월 20일 ~ 12월 25일', '🎁 상품 · 여기에 상품을 적어 주세요', '✋ 참여 방법 · 이 메시지에 반응을 눌러요'] },
    { id: 'faq', label: '❓ 자주 묻는 질문', title: '❓ 자주 묻는 질문', intro: '자주 받는 질문을 모았어요.', numbered: true, footer: '더 궁금한 점은 문의 채널에 남겨 주세요.',
        lines: ['**역할은 어떻게 받나요?** 역할 선택 채널에서 받아요.', '**TTS는 어떻게 써요?** TTS 채널에 글을 쓰면 민쭌봇이 읽어 줘요.', '**문의는 어디에 하나요?** 문의 채널이나 운영진에게 DM을 보내요.'] },
    { id: 'maintenance', label: '🛠️ 점검 안내', title: '🛠️ 점검 안내', intro: '더 좋은 서버를 위해 잠시 점검해요.', numbered: false, footer: '불편을 드려 죄송해요. 금방 돌아올게요!',
        lines: ['🕒 시간 · 여기에 점검 시간을 적어 주세요', '🔧 내용 · 무엇을 손보는지 적어 주세요', '🙏 점검 중에는 일부 기능이 멈출 수 있어요'] },
    { id: 'channels', label: '🧭 채널 안내', title: '🧭 채널 안내', intro: '어느 채널에서 무엇을 하면 되는지 알려 드려요.', numbered: false, footer: '채널 주제에 맞게 이야기해 주세요.',
        lines: ['📢 공지 · 서버 소식을 알려요', '📜 규칙 · 꼭 읽어 주세요', '💬 잡담 · 편하게 이야기해요', '🎮 게임 모집 · 같이 할 사람을 찾아요'] },
    { id: 'recruit', label: '🤝 모집 안내', title: '🤝 함께할 사람을 찾아요', intro: '이런 분과 함께하고 싶어요.', numbered: true, footer: '관심 있다면 운영진에게 DM 주세요!',
        lines: ['활동 시간이 잘 맞는 분', '서로 배려하며 이야기하는 분', '여기에 원하는 조건을 적어 주세요'] },
    { id: 'celebrate', label: '🎂 축하', title: '🎂 축하해요!', intro: '함께 축하해 주세요!', numbered: false, footer: '언제나 고마워요 💜',
        lines: ['🎉 여기에 축하할 일을 적어 주세요', '💌 축하 메시지를 남겨 주세요'] },
    { id: 'update', label: '✨ 업데이트 노트', title: '✨ 업데이트 노트', intro: '서버에 새로 바뀐 것들이에요.', numbered: false, footer: '의견은 건의 채널에 남겨 주세요.',
        lines: ['🆕 새로 생긴 것 · 여기에 적어 주세요', '🔧 바뀐 것 · 여기에 적어 주세요', '🧹 정리한 것 · 여기에 적어 주세요'] },
    { id: 'support', label: '📮 문의 안내', title: '📮 문의 안내', intro: '도움이 필요하면 이렇게 알려 주세요.', numbered: true, footer: '빠르게 답해 드릴게요.',
        lines: ['문의 채널에서 티켓을 열어요.', '무슨 일인지 자세히 적어요.', '운영진이 확인하면 답장을 드려요.'] },
    { id: 'info', label: '💜 서버 소개', title: '💜 서버 소개', intro: '우리 서버는 이런 곳이에요.', numbered: false, footer: '민쭌봇과 함께해요',
        lines: ['💬 편하게 이야기하는 친목 서버예요.', '🎮 같이 게임할 사람을 모집할 수 있어요.', '🔊 음성 채널에서 TTS로 글을 읽어 줘요.'] },
];
export const DIVIDERS: { id: string; label: string; text: string }[] = [
    { id: 'line', label: '━━━━━━', text: '━━━━━━━━━━━━━━━━━━' },
    { id: 'sparkle', label: '˚₊‧꒰ა ♡ ໒꒱‧₊˚', text: '˚₊‧꒰ა ♡ ໒꒱ ‧₊˚' },
    { id: 'stars', label: '✦ ─── ✧ ─── ✦', text: '✦ ─────── ✧ ─────── ✦' },
    { id: 'flower', label: '✿ ━━ ✿ ━━ ✿', text: '✿ ━━━━━ ✿ ━━━━━ ✿' },
    { id: 'moon', label: '☾ ⋆｡˚ ☽', text: '☾ ⋆｡˚ ☽ ⋆｡˚ ☾ ⋆｡˚ ☽' },
    { id: 'hearts', label: '♡ ♡ ♡', text: '♡ ─ ♡ ─ ♡ ─ ♡ ─ ♡' },
    { id: 'wave', label: '〰〰〰', text: '〰〰〰〰〰〰〰〰〰' },
    { id: 'dots', label: '・・・・', text: '・・・・・・・・・・・・' },
    { id: 'ribbon', label: '୨ ─── ୧', text: '୨ ───── ୧ ───── ୨ ───── ୧' },
    { id: 'cloud', label: '⁺˖ ☁︎ ˖⁺', text: '⁺˖ ☁︎ ˖⁺ ⁺˖ ☁︎ ˖⁺ ⁺˖ ☁︎ ˖⁺' },
    { id: 'music', label: '♪ ─ ♫ ─ ♪', text: '♪ ── ♫ ── ♪ ── ♫ ── ♪' },
    { id: 'snow', label: '❄ ⋆ ❄ ⋆ ❄', text: '❄ ⋆ ❄ ⋆ ❄ ⋆ ❄ ⋆ ❄' },
    { id: 'double', label: '═══════', text: '══════════════════' },
    { id: 'dash', label: '- - - - -', text: '- - - - - - - - - - - - - -' },
    { id: 'arrow', label: '➤ ────', text: '➤ ─────────────────' },
    { id: 'custom', label: '직접 적기', text: '' },
    { id: 'none', label: '구분선 없음', text: '' },
];
export const BULLETS: { id: string; label: string; fmt: (i: number) => string }[] = [
    { id: 'code', label: '`01`', fmt: i => `\`${String(i + 1).padStart(2, '0')}\`` },
    { id: 'circle', label: '①', fmt: i => '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳'[i] ?? `${i + 1}.` },
    { id: 'number', label: '1.', fmt: i => `**${i + 1}.**` },
    { id: 'heart', label: '💜', fmt: () => '💜' },
    { id: 'flower', label: '✿', fmt: () => '✿' },
    { id: 'star', label: '✦', fmt: () => '✦' },
    { id: 'arrow', label: '▸', fmt: () => '▸' },
    { id: 'check', label: '✅', fmt: () => '✅' },
    { id: 'dot', label: '・', fmt: () => '・' },
    { id: 'roman', label: 'Ⅰ', fmt: i => 'ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ'[i] ?? `${i + 1}.` },
    { id: 'dark', label: '❶', fmt: i => '❶❷❸❹❺❻❼❽❾❿'[i] ?? `${i + 1}.` },
    { id: 'bow', label: '୨୧', fmt: () => '୨୧' },
    { id: 'music', label: '♪', fmt: () => '♪' },
    { id: 'diamond', label: '⟡', fmt: () => '⟡' },
    { id: 'sparkle', label: '✧', fmt: () => '✧' },
    { id: 'pin', label: '📌', fmt: () => '📌' },
    { id: 'custom', label: '직접 적기', fmt: () => '' },
    { id: 'none', label: '기호 없음', fmt: () => '' },
];
const NUMBERED_BULLETS = ['code', 'circle', 'number', 'roman', 'dark'];
// 한 번에 고르는 메시지 분위기: 구분선·기호·색을 함께 정해요. 번호 목록이 어울리는 종류는 numbered 기호를 써요.
export const EMBED_PRESETS: { id: string; label: string; divider: string; bullet: string; numbered: string; color: string; spacing: boolean }[] = [
    { id: 'lavender', label: '💜 라벤더', divider: 'line', bullet: 'heart', numbered: 'code', color: '#B9A3E3', spacing: true },
    { id: 'cute', label: '🎀 귀여움', divider: 'sparkle', bullet: 'flower', numbered: 'circle', color: '#F7A8C2', spacing: true },
    { id: 'classy', label: '✨ 고급', divider: 'stars', bullet: 'star', numbered: 'code', color: '#D4AF37', spacing: true },
    { id: 'night', label: '🌙 밤하늘', divider: 'moon', bullet: 'star', numbered: 'circle', color: '#3B2C9E', spacing: true },
    { id: 'fresh', label: '🌿 상큼', divider: 'flower', bullet: 'check', numbered: 'number', color: '#5CCAA8', spacing: true },
    { id: 'gamer', label: '🎮 게이머', divider: 'line', bullet: 'arrow', numbered: 'code', color: '#5865F2', spacing: false },
    { id: 'ocean', label: '🌊 바다', divider: 'wave', bullet: 'diamond', numbered: 'circle', color: '#3C8DBC', spacing: true },
    { id: 'sakura', label: '🌸 벚꽃', divider: 'flower', bullet: 'flower', numbered: 'circle', color: '#EE7BA0', spacing: true },
    { id: 'winter', label: '❄️ 겨울', divider: 'snow', bullet: 'sparkle', numbered: 'dark', color: '#9CC1F5', spacing: true },
    { id: 'ribbon', label: '🎀 리본', divider: 'ribbon', bullet: 'bow', numbered: 'circle', color: '#FFB3C6', spacing: true },
    { id: 'music', label: '🎵 음악', divider: 'music', bullet: 'music', numbered: 'number', color: '#A55EEA', spacing: false },
    { id: 'cloud', label: '☁️ 구름', divider: 'cloud', bullet: 'dot', numbered: 'circle', color: '#CDE2FC', spacing: true },
    { id: 'royal', label: '👑 로열', divider: 'double', bullet: 'diamond', numbered: 'roman', color: '#6B3FA0', spacing: true },
    { id: 'retro', label: '📼 레트로', divider: 'dash', bullet: 'arrow', numbered: 'code', color: '#E76F51', spacing: false },
    { id: 'simple', label: '📝 심플', divider: 'none', bullet: 'dot', numbered: 'number', color: '#2B2D31', spacing: false },
];

export interface EmbedInput { kind?: string; preset?: string; title?: string; intro?: string; lines?: string[] | string; footer?: string; color?: string; divider?: string; bullet?: string; image?: string; spacing?: boolean;
    customDivider?: string; customBullet?: string; fields?: string | { name: string; value: string; inline?: boolean }[]; thumbnail?: string; author?: string; timestamp?: boolean; url?: string }
const httpsOk = (v: unknown, what: string) => { const x = v ? String(v).trim() : ''; if (x && !/^https:\/\/\S{4,500}$/.test(x)) throw new Error(`${what} 주소는 https:// 로 시작해야 해요.`); return x; };
/** "이름 | 내용" 한 줄에 칸 하나. 끝에 | 나란히 를 붙이면 옆으로 나란히 놓여요. */
function parseFields(v: EmbedInput['fields']) {
    if (!v) return [];
    const list = Array.isArray(v) ? v : String(v).split('\n').map(l => l.trim()).filter(Boolean).map(l => { const [name, value = '', inl] = l.split('|').map(x => x.trim()); return { name, value, inline: inl === '나란히' }; });
    if (list.length > 10) throw new Error('칸은 10개까지 쓸 수 있어요.');
    return list.map(f => {
        const name = String(f.name ?? '').trim(), value = String(f.value ?? '').trim();
        if (!name || !value) throw new Error('칸은 "이름 | 내용" 모양으로 적어 주세요.');
        if (name.length > 256 || value.length > 1024) throw new Error('칸 이름은 256자, 내용은 1024자까지 쓸 수 있어요.');
        return { name, value, inline: !!f.inline };
    });
}

/** 입력을 확인하고 정리해요. 비운 칸은 종류·분위기의 기본값을 써요. */
export function normalizeEmbed(input: EmbedInput) {
    const kind = EMBED_KINDS.find(k => k.id === (input.kind || 'rules'));
    if (!kind) throw new Error('알 수 없는 메시지 종류예요.');
    const preset = input.preset ? EMBED_PRESETS.find(p => p.id === input.preset) : EMBED_PRESETS[0];
    if (!preset) throw new Error('알 수 없는 메시지 분위기예요.');
    const str = (v: unknown, max: number, what: string, def: string) => {
        if (v === undefined || v === null) return def;
        if (typeof v !== 'string') throw new Error(`${what}을(를) 확인해 주세요.`);
        if (v.length > max) throw new Error(`${what}은(는) ${max}자까지 쓸 수 있어요.`);
        return v.trim();
    };
    const rawLines = input.lines === undefined ? kind.lines : Array.isArray(input.lines) ? input.lines : String(input.lines).split('\n');
    const lines = rawLines.map(l => String(l).trim()).filter(Boolean);
    if (lines.length > 25) throw new Error('항목은 25개까지 쓸 수 있어요.');
    const color = input.color && /^#?[0-9a-f]{6}$/i.test(input.color) ? parseInt(input.color.replace('#', ''), 16) : parseInt(preset.color.slice(1), 16);
    const divider = DIVIDERS.find(d => d.id === (input.divider || preset.divider));
    const bullet = BULLETS.find(b => b.id === (input.bullet || (kind.numbered ? preset.numbered : preset.bullet)));
    if (!divider) throw new Error('알 수 없는 구분선이에요.');
    if (!bullet) throw new Error('알 수 없는 항목 기호예요.');
    const image = httpsOk(input.image, '이미지');
    const thumbnail = httpsOk(input.thumbnail, '작은 그림');
    const url = httpsOk(input.url, '제목 링크');
    const customDivider = input.customDivider ? String(input.customDivider).trim() : '';
    const customBullet = input.customBullet ? String(input.customBullet).trim() : '';
    if ([...customDivider].length > 60) throw new Error('직접 적은 구분선은 60자까지 쓸 수 있어요.');
    if ([...customBullet].length > 8) throw new Error('직접 적은 기호는 8자까지 쓸 수 있어요.');
    const author = str(input.author, 256, '작성자 줄', '');
    const title = str(input.title, 256, '제목', kind.title);
    if (!title) throw new Error('제목을 적어 주세요.');
    return { kind: kind.id, title, intro: str(input.intro, 1000, '머리말', kind.intro), lines, footer: str(input.footer, 200, '꼬리말', kind.footer), color,
        divider: divider.id === 'custom' ? customDivider : divider.text, bullet, customBullet, image, thumbnail, url, author, timestamp: !!input.timestamp, fields: parseFields(input.fields), spacing: input.spacing ?? preset.spacing };
}

export function decorEmbed(input: EmbedInput) {
    const n = normalizeEmbed(input);
    // 역할 안내처럼 이미 이모지로 시작하는 줄은 모양 기호(번호 아닌 것)를 따로 붙이지 않아요.
    const numbered = NUMBERED_BULLETS.includes(n.bullet.id);
    const body = n.lines.map((l, i) => { const b = n.bullet.id === 'custom' ? n.customBullet : n.bullet.fmt(i); return b && (numbered || !existingEmoji(l)) ? `${b} ${l}` : l; }).join(n.spacing ? '\n\n' : '\n');
    const desc = [n.intro, n.divider, body, n.divider].filter(Boolean).join('\n\n');
    if (desc.length > 4000) throw new Error('내용이 너무 길어요. 4000자 안으로 줄여 주세요.');
    const e = new EmbedBuilder().setColor(n.color).setTitle(n.title).setDescription(desc);
    if (n.footer) e.setFooter({ text: n.footer });
    if (n.image) e.setImage(n.image);
    if (n.thumbnail) e.setThumbnail(n.thumbnail);
    if (n.url) e.setURL(n.url);
    if (n.author) e.setAuthor({ name: n.author });
    if (n.timestamp) e.setTimestamp();
    if (n.fields.length) e.addFields(n.fields);
    return e;
}

// ── 서버 템플릿 ─────────────────────────────────────────────
export interface TplChannel { name: string; type: 'text' | 'voice'; emoji?: string; topic?: string; /** 운영진과 봇만 글을 써요 */ readOnly?: boolean; /** 서버 잠수 채널로 정해요(모두 지우고 새로 시작할 때만) */ afk?: boolean }
export interface TplCategory { name: string; emoji?: string; channels: TplChannel[]; /** 운영진과 봇만 볼 수 있어요 */ staffOnly?: boolean }
export interface TplRole {
    name: string; color: string; hoist?: boolean;
    /** 운영진 역할: 안내 채널에 글을 쓰고 운영진 전용 채널을 봐요 */ staff?: boolean;
    /** 서버 주인에게 줘요(모두 지우고 새로 시작할 때만) */ owner?: boolean;
    /** 멤버도 이 역할을 부를 수 있어요 */ mentionable?: boolean;
    /** 켤 권한. 적지 않으면 아무 권한도 더하지 않아요 */ perms?: bigint[];
    /** 역할 아이콘 파일(public/img/role). 부스트 레벨 2부터 넣을 수 있어요 */ icon?: string;
}
export interface ServerTemplate { id: string; label: string; description: string; roles: TplRole[]; categories: TplCategory[]; rulesChannel?: string; /** 서버 배너 파일(public/img/role). 모두 지우고 새로 시작할 때 부스트 레벨 2부터 넣어요 */ banner?: string }

const T = (name: string, emoji?: string, topic?: string): TplChannel => ({ name, type: 'text', emoji, topic });
const R = (name: string, emoji: string, topic: string): TplChannel => ({ name, type: 'text', emoji, topic, readOnly: true });
const V = (name: string, emoji?: string): TplChannel => ({ name, type: 'voice', emoji });
// 공개 서버 운영진에게 주는 권한. 관리자나 역할·채널 관리 권한은 넣지 않아요.
const STAFF_PERMS = [PermissionFlagsBits.ManageMessages, PermissionFlagsBits.ManageThreads, PermissionFlagsBits.ManageNicknames, PermissionFlagsBits.ModerateMembers, PermissionFlagsBits.KickMembers, PermissionFlagsBits.ViewAuditLog, PermissionFlagsBits.MuteMembers, PermissionFlagsBits.MoveMembers];
const NO_COLOR = '#000000'; // 디스코드에서 색 없음
export const TEMPLATES: ServerTemplate[] = [
    { id: 'game', label: '🎮 게임 커뮤니티', description: '같이 게임할 사람을 모으고 티어를 공유하는 서버', rulesChannel: '규칙',
        roles: [{ name: '운영진', color: '#7E5BC4', hoist: true }, { name: '매니저', color: '#9B7FD9', hoist: true }, { name: '게이머', color: '#B9A3E3' }, { name: '게임모집', color: '#D4C4F7' }, { name: '새싹', color: '#ECE4FD' }],
        categories: [
            { name: '안내', emoji: '📌', channels: [T('공지'), T('규칙'), T('역할 선택'), T('업데이트', '✨')] },
            { name: '커뮤니티', emoji: '💬', channels: [T('잡담'), T('자기소개'), T('사진 짤'), T('건의')] },
            { name: '게임', emoji: '🎮', channels: [T('게임 모집'), T('티어 랭크'), T('공략 팁', '💡'), T('클립 자랑', '🎬')] },
            { name: '음성', emoji: '🔊', channels: [T('노마이크'), V('수다방', '🎙️'), V('게임방 1', '🎮'), V('게임방 2', '🎮'), V('잠수')] },
        ] },
    { id: 'friends', label: '💬 친목 서버', description: '친구들끼리 편하게 이야기하고 노는 서버', rulesChannel: '규칙',
        roles: [{ name: '방장', color: '#E5677F', hoist: true }, { name: '부방장', color: '#F48FA2', hoist: true }, { name: '멤버', color: '#F7B2BD' }, { name: '손님', color: '#FBD3D9' }],
        categories: [
            { name: '안내', emoji: '📌', channels: [T('공지'), T('규칙'), T('역할 선택')] },
            { name: '수다', emoji: '💬', channels: [T('잡담'), T('오늘의 기분', '🌤️'), T('맛집 추천', '🍰'), T('사진 짤')] },
            { name: '놀이터', emoji: '🎉', channels: [T('게임 모집'), T('투표'), T('봇 명령어')] },
            { name: '음성', emoji: '🔊', channels: [T('노마이크'), V('수다방', '🎙️'), V('노래방', '🎤'), V('잠수')] },
        ] },
    { id: 'stream', label: '📺 방송·팬 서버', description: '방송 알림과 팬들의 소통을 위한 서버', rulesChannel: '규칙',
        roles: [{ name: '스트리머', color: '#7E5BC4', hoist: true }, { name: '매니저', color: '#9B7FD9', hoist: true }, { name: '구독자', color: '#B9A3E3', hoist: true }, { name: '팬', color: '#D4C4F7' }, { name: '방송알림', color: '#ECE4FD' }],
        categories: [
            { name: '안내', emoji: '📌', channels: [T('공지'), T('규칙'), T('방송 알림', '🔔'), T('역할 선택')] },
            { name: '소통', emoji: '💬', channels: [T('잡담'), T('팬아트', '🎨'), T('클립', '🎬'), T('건의')] },
            { name: '방송', emoji: '📺', channels: [T('방송 일정', '🗓️'), T('시청자 참여', '🙋'), V('같이 보기', '🍿')] },
            { name: '음성', emoji: '🔊', channels: [T('노마이크'), V('수다방', '🎙️'), V('잠수')] },
        ] },
    { id: 'study', label: '📚 공부·작업 서버', description: '같이 공부하거나 작업하며 서로 응원하는 서버', rulesChannel: '규칙',
        roles: [{ name: '운영진', color: '#2BA889', hoist: true }, { name: '스터디원', color: '#5CCAA8' }, { name: '열공중', color: '#8EE1C6' }, { name: '새싹', color: '#C2F2E2' }],
        categories: [
            { name: '안내', emoji: '📌', channels: [T('공지'), T('규칙'), T('역할 선택')] },
            { name: '공부', emoji: '📚', channels: [T('오늘의 목표', '🎯'), T('인증', '✅'), T('질문', '❓'), T('자료 공유', '📎')] },
            { name: '쉼터', emoji: '☕', channels: [T('잡담'), T('응원', '📣')] },
            { name: '음성', emoji: '🔊', channels: [V('캠스터디', '📷'), V('조용히 공부', '🤫'), V('수다방', '🎙️')] },
        ] },
    { id: 'art', label: '🎨 그림·창작 서버', description: '그림, 글, 작품을 나누고 피드백을 주고받는 서버', rulesChannel: '규칙',
        roles: [{ name: '운영진', color: '#D94F7A', hoist: true }, { name: '작가', color: '#EE7BA0', hoist: true }, { name: '감상러', color: '#F7A8C2' }, { name: '새싹', color: '#FCCFDD' }],
        categories: [
            { name: '안내', emoji: '📌', channels: [T('공지'), T('규칙'), T('역할 선택')] },
            { name: '작품', emoji: '🎨', channels: [T('작품 자랑', '🖼️'), T('낙서장', '✏️'), T('피드백', '💬'), T('커미션', '💌')] },
            { name: '수다', emoji: '☕', channels: [T('잡담'), T('자료 공유', '📎')] },
            { name: '음성', emoji: '🔊', channels: [V('같이 그리기', '🖌️'), V('수다방', '🎙️')] },
        ] },
    { id: 'music', label: '🎵 음악 감상 서버', description: '좋아하는 음악을 추천하고 같이 듣는 서버', rulesChannel: '규칙',
        roles: [{ name: '운영진', color: '#5B2A86', hoist: true }, { name: 'DJ', color: '#A1307E', hoist: true }, { name: '리스너', color: '#E0457B' }, { name: '새싹', color: '#F7795A' }],
        categories: [
            { name: '안내', emoji: '📌', channels: [T('공지'), T('규칙'), T('역할 선택')] },
            { name: '음악', emoji: '🎵', channels: [T('노래 추천', '🎧'), T('오늘의 플리', '📀'), T('가사 한 줄', '📝'), T('공연 소식', '🎤')] },
            { name: '수다', emoji: '💬', channels: [T('잡담'), T('사진 짤')] },
            { name: '음성', emoji: '🔊', channels: [V('같이 듣기', '🎶'), V('노래방', '🎤'), V('수다방', '🎙️')] },
        ] },
    { id: 'clan', label: '⚔️ 게임 클랜·길드', description: '클랜원 관리, 일정, 전략 공유를 위한 서버', rulesChannel: '규칙',
        roles: [{ name: '클랜장', color: '#B8892E', hoist: true }, { name: '부클랜장', color: '#D4AF37', hoist: true }, { name: '정예', color: '#5F7BFF', hoist: true }, { name: '클랜원', color: '#48DBFB' }, { name: '신입', color: '#C2F2E2' }],
        categories: [
            { name: '안내', emoji: '📌', channels: [T('공지'), T('규칙'), T('가입 신청', '📝')] },
            { name: '클랜', emoji: '⚔️', channels: [T('일정', '🗓️'), T('전략 회의', '🧠'), T('출석 체크', '✅'), T('전적 자랑', '🏆')] },
            { name: '수다', emoji: '💬', channels: [T('잡담'), T('클립 자랑', '🎬')] },
            { name: '음성', emoji: '🔊', channels: [V('작전실', '🎧'), V('파티 1', '🎮'), V('파티 2', '🎮'), V('잠수')] },
        ] },
    { id: 'dev', label: '💻 개발자 서버', description: '코딩 질문을 나누고 봇이나 프로그램을 함께 만드는 서버', rulesChannel: '규칙',
        roles: [{ name: '운영진', color: '#238636', hoist: true }, { name: '메인 개발자', color: '#3FB950', hoist: true }, { name: '개발자', color: '#58A6FF', hoist: true }, { name: '테스터', color: '#D29922' }, { name: '새싹', color: '#A5D6FF' }],
        categories: [
            { name: '안내', emoji: '📌', channels: [T('공지'), T('규칙'), T('역할 선택'), T('업데이트 소식', '📦')] },
            { name: '개발', emoji: '💻', channels: [T('질문', '❓', '하려던 것, 코드, 오류 메시지를 함께 올려 주세요. 토큰과 비밀번호는 지우고 올려요.'), T('코드 리뷰', '💻'), T('버그 제보', '🐛', '언제, 무엇을 했을 때 생겼는지 순서대로 적어 주세요.'), T('건의')] },
            { name: '프로젝트', emoji: '🚀', channels: [T('프로젝트 자랑', '🚀'), T('팀원 모집'), T('개발 일지', '📝'), T('자료 공유', '📎')] },
            { name: '수다', emoji: '💬', channels: [T('자기소개'), T('잡담'), T('봇 명령어')] },
            { name: '음성', emoji: '🔊', channels: [T('노마이크'), V('모여서 코딩', '⌨️'), V('회의실', '🎧'), V('수다방', '🎙️'), V('잠수')] },
        ] },
    { id: 'support', label: '🛟 봇·서비스 서포트 서버', description: '사용법을 안내하고 질문, 오류 제보, 건의를 받는 서버', rulesChannel: '규칙',
        roles: [{ name: '운영진', color: '#8E6FD8', hoist: true }, { name: '도우미', color: '#6FA8E8', hoist: true }, { name: '업데이트 알림', color: '#C9B8FF' }],
        categories: [
            { name: '안내', emoji: '📌', channels: [R('환영', '👋', '처음 오셨다면 여기부터 봐 주세요.'), R('규칙', '📜', '서로 편하게 쓰려고 정한 규칙이에요.'), R('시작하기', '🚀', '처음 쓰는 순서를 알려 드려요.'), R('자주 묻는 질문', '❔', '질문하기 전에 먼저 찾아봐 주세요.')] },
            { name: '소식', emoji: '📢', channels: [R('공지', '📢', '꼭 알아야 할 소식을 올려요.'), R('업데이트', '✨', '새로 생기거나 바뀐 기능을 알려 드려요.'), R('봇 소개', '🤖', '무엇을 할 수 있는지 그림으로 봐요.')] },
            { name: '소통', emoji: '💬', channels: [T('잡담', '💬', '편하게 이야기해요.'), T('봇 써보기', '🎮', '명령어를 마음껏 써 보는 곳이에요.')] },
            { name: '도움', emoji: '🙋', channels: [T('질문', '❓', '무엇을 하려고 했는지 함께 적어 주시면 더 빨리 도와드릴 수 있어요.'), T('오류 제보', '🐛', '쓴 명령어, 생긴 일, 시각을 적어 주세요. 토큰과 비밀번호는 올리지 마세요.'), T('건의', '💡', '있으면 좋겠는 기능을 한 글에 하나씩 적어 주세요.'), R('1대1 문의', '📩', '버튼을 누르면 운영진과 나만 보는 채널이 생겨요.')] },
            { name: '음성', emoji: '🔊', channels: [V('TTS 체험', '🎧')] },
        ] },
    { id: 'cozy', label: '🏡 아늑한 소규모 서버', description: '몇 명이서 오붓하게 쓰는 작고 따뜻한 서버', rulesChannel: '규칙',
        roles: [{ name: '집주인', color: '#C9A66B', hoist: true }, { name: '식구', color: '#EBD7B0' }, { name: '손님', color: '#F6EBD3' }],
        categories: [
            { name: '거실', emoji: '🏡', channels: [T('공지'), T('규칙'), T('잡담'), T('오늘 뭐 먹지', '🍚')] },
            { name: '다락방', emoji: '🧸', channels: [T('일기장', '📔'), T('사진첩', '📸'), T('추천', '💡')] },
            { name: '음성', emoji: '🔊', channels: [V('거실', '🛋️'), V('잠수')] },
        ] },
    { id: 'clover', label: '🍀 네잎클로버 공개 친목 서버', description: '누구나 들어와 수다 떨고 노는 공개 서버. 운영진 전용 채널과 역할 아이콘까지 있어요', rulesChannel: '규칙', banner: 'clover-banner.png',
        roles: [
            { name: '정원 주인', color: '#C9972B', hoist: true, owner: true, icon: 'clover-owner.png' },
            { name: '정원지기', color: '#3F8F55', hoist: true, staff: true, perms: STAFF_PERMS, icon: 'clover-staff.png' },
            { name: '라벤더', color: '#B9A3E3' }, { name: '벚꽃', color: '#FFB7C5' }, { name: '하늘', color: '#8EC5FF' }, { name: '민트', color: '#8FE3C0' }, { name: '레몬', color: '#FFE58A' }, { name: '피치', color: '#FFB68A' },
            { name: '황금클로버', color: '#E0B84C', hoist: true, icon: 'clover-gold.png' }, { name: '네잎클로버', color: '#5FAE62', hoist: true, icon: 'clover-four.png' }, { name: '세잎클로버', color: '#8CC97F', hoist: true, icon: 'clover-three.png' }, { name: '새싹', color: '#B7DDA0', hoist: true, icon: 'clover-sprout.png' },
            { name: '공지 알림', color: NO_COLOR, icon: 'clover-notice.png' }, { name: '이벤트 알림', color: NO_COLOR, icon: 'clover-event.png' }, { name: '게임모집', color: NO_COLOR, mentionable: true, icon: 'clover-game.png' },
            ...['발로란트', '리그 오브 레전드', '마인크래프트', '배틀그라운드', '오버워치'].map(name => ({ name, color: NO_COLOR, icon: 'clover-game.png' })),
            { name: '그림', color: NO_COLOR, icon: 'clover-art.png' }, { name: '음악', color: NO_COLOR, icon: 'clover-music.png' }, { name: '공부', color: NO_COLOR, icon: 'clover-study.png' }, { name: '요리', color: NO_COLOR, icon: 'clover-cook.png' }, { name: '영화', color: NO_COLOR, icon: 'clover-movie.png' }, { name: '사진', color: NO_COLOR, icon: 'clover-photo.png' },
        ],
        categories: [
            { name: '정원 입구', emoji: '🍀', channels: [R('환영', '👋', '새로 온 친구를 반겨 주는 곳이에요.'), R('규칙', '📜', '모두가 편하게 지내려고 정한 약속이에요. 먼저 읽어 주세요.'), R('공지', '📢', '꼭 알아야 할 소식을 올려요.'), R('역할받기', '🎭', '버튼을 눌러 닉네임 색, 게임, 관심사, 알림을 골라요.'), R('서버안내', '🧭', '어떤 채널에서 무엇을 하는지 알려 드려요.')] },
            { name: '수다 정원', emoji: '🌿', channels: [T('자기소개', '🙋', '처음 왔다면 가볍게 인사해 주세요. 실명, 학교, 연락처는 적지 마세요.'), T('잡담', '💬', '아무 이야기나 편하게 나눠요.'), T('사진', '📸', '일상 사진과 재미있는 짤을 올려요. 다른 사람 얼굴은 허락을 받고 올려 주세요.'), T('맛집', '🍰', '오늘 먹은 것과 맛집을 자랑해요.'), T('고민', '🌧️', '고민을 나누고 서로 응원해요. 놀리거나 밖에 옮기지 마세요.')] },
            { name: '취미 정원', emoji: '🌼', channels: [T('게임수다', '🎮', '게임 이야기와 공략을 나눠요.'), T('음악추천', '🎧', '요즘 듣는 노래를 추천해요.'), T('작품자랑', '🎨', '그림, 글, 영상처럼 직접 만든 것을 보여 주세요.')] },
            { name: '놀이터', emoji: '🎡', channels: [T('봇명령어', '🤖', '봇 명령어를 마음껏 써 보는 곳이에요.'), T('이벤트', '🎉', '투표, 추첨, 서버 이벤트가 열려요.')] },
            // 이 카테고리와 채널 이름은 '민쭌봇 채널 세팅'이 찾아서 패널을 올리는 이름이에요(momoSetup.ts).
            { name: '민쭌봇', emoji: '💚', channels: [R('게임모집', '👾', '버튼을 눌러 같이 게임할 사람을 불러요.'), R('게임티어', '🏆', '버튼으로 내 게임 티어를 등록해요.'), R('실시간랭킹', '🏅', '많이 활동한 친구를 보여 줘요.'), R('레벨업', '🌱', '레벨이 오르면 여기에서 축하해요.'), R('펫키우기', '🐾', '펫을 키우고 대결 소식을 봐요.'), R('업데이트', '✨', '민쭌봇의 새 기능 소식이에요.'), T('tts민쭌봇', '🟣', '여기에 글을 쓰면 민쭌봇이 읽어 줘요.')] },
            { name: '도움', emoji: '💌', channels: [T('건의함', '💡', '있으면 좋겠는 것을 한 글에 하나씩 적어 주세요.'), R('문의하기', '📩', '버튼을 누르면 운영진과 나만 보는 채널이 생겨요.'), T('bump', '🚀', 'DISBOARD에 서버를 끌어올리는 곳이에요.')] },
            { name: '음성 정원', emoji: '🔊', channels: [T('노마이크', '🤫', '마이크 없이 음성방에 있을 때 써요.'), V('수다방 1', '🎙️'), V('수다방 2', '🎙️'), V('게임방 1', '🎮'), V('게임방 2', '🎮'), V('노래방', '🎤'), { ...V('잠수', '💤'), afk: true }] },
            { name: '정원지기실', emoji: '🔒', staffOnly: true, channels: [T('운영회의', '🗝️', '운영진끼리 이야기해요.'), T('신고함', '🚨', '멤버가 보낸 신고가 모여요.'), T('보안알림', '🛡️', '레이드와 위험한 계정을 알려 줘요.'), T('서버로그', '🧾', '메시지 삭제, 입장, 퇴장 같은 기록이에요.')] },
        ] },
];

export interface DecorOpts { channelStyle?: string; categoryStyle?: string }

const norm = (s: string) => baseName(s).toLowerCase().replace(/[\s\-_]+/g, '');

/** 템플릿을 적용하면 만들어질 것과 이미 있는 것을 알려 줘요. */
export function templatePlan(guild: Guild, templateId: string, opts: DecorOpts & { /** 이미 있는 것을 무시하고 전부 새로 만들어요 */ fresh?: boolean } = {}) {
    const tpl = TEMPLATES.find(t => t.id === templateId);
    if (!tpl) throw new Error('알 수 없는 템플릿이에요.');
    const cs = opts.channelStyle || 'bar', ks = opts.categoryStyle || 'line';
    const all = opts.fresh ? [] : [...guild.channels.cache.values()];
    const roles = opts.fresh ? [] : [...guild.roles.cache.values()];
    const categories = tpl.categories.map((cat, ci) => {
        const existing = all.find(c => c.type === ChannelType.GuildCategory && norm(c.name) === norm(cat.name));
        const name = decorateName(cat.name, 'category', ks, cat.emoji, undefined, { num: formatNumber('pad', ci) });
        return {
            name, existingId: existing?.id ?? null, staffOnly: !!cat.staffOnly,
            channels: cat.channels.map((ch, chi) => {
                const type = ch.type === 'voice' ? ChannelType.GuildVoice : ChannelType.GuildText;
                const found = all.find(c => (ch.type === 'voice' ? c.type === ChannelType.GuildVoice : c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement) && norm(c.name) === norm(ch.name));
                return { name: decorateName(ch.name, ch.type, cs, ch.emoji, undefined, { num: formatNumber('pad', chi) }), type: ch.type, channelType: type, topic: ch.topic, readOnly: !!ch.readOnly, afk: !!ch.afk, base: ch.name, existingId: found?.id ?? null };
            }),
        };
    });
    const rolePlan = tpl.roles.map(r => ({ name: r.name, color: r.color, hoist: !!r.hoist, staff: r.staff ?? r.name === '운영진', owner: !!r.owner, mentionable: !!r.mentionable, perms: r.perms ?? null, icon: r.icon ?? null, existingId: roles.find(x => norm(x.name) === norm(r.name))?.id ?? null }));
    const create = { roles: rolePlan.filter(r => !r.existingId).length, categories: categories.filter(c => !c.existingId).length, channels: categories.reduce((n, c) => n + c.channels.filter(x => !x.existingId).length, 0) };
    return { id: tpl.id, label: tpl.label, description: tpl.description, rulesChannel: tpl.rulesChannel, banner: tpl.banner ?? null, roles: rolePlan, categories, create };
}

// ── 저장 (되돌리기용) ───────────────────────────────────────
type Backup = { at: number; by?: string };
type ChannelBackup = Backup & { names: Record<string, string> };
type RoleBackup = Backup & { roles: Record<string, { name: string; color: number }> };
type TemplateBackup = Backup & { template: string; channels: string[]; roles: string[] };
type RebuiltBackup = Backup & { kind: 'roles' | 'channels'; names: string[]; /** 채널 전체 삭제 직전에 만든 서버 백업 */ backupId?: string };
type TopicBackup = Backup & { topics: Record<string, string> };
type ServerBackup = Backup & { name: string };
export interface PackConsent { v: number; at: number }
type PackBackup = Backup & { emojis: string[]; stickers: string[] };
export interface DecorPreset { id: string; name: string; kind: 'channels' | 'roles' | 'embed' | 'topics'; opts: Record<string, unknown>; at: number; by?: string }
type GuildDecor = { channels?: ChannelBackup; roles?: RoleBackup; template?: TemplateBackup; rebuilt?: RebuiltBackup; topics?: TopicBackup; server?: ServerBackup; pack?: PackBackup; /** 묶음 이용 조건에 동의한 사람: [묶음][사용자] */ packTerms?: Record<string, Record<string, PackConsent>>; presets?: DecorPreset[] };
type Data = { guilds: Record<string, GuildDecor> };

const file = () => path.resolve(process.env.DECOR_FILE || 'data/decor.json');
function load(): Data {
    try { const d = JSON.parse(fs.readFileSync(file(), 'utf8')); if (d && typeof d === 'object' && d.guilds) return d; } catch { /* 처음이면 빈 파일 */ }
    return { guilds: {} };
}
function save(d: Data) {
    fs.mkdirSync(path.dirname(file()), { recursive: true });
    const tmp = file() + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(d, null, 2));
    fs.renameSync(tmp, file());
}
function setBackup<K extends keyof GuildDecor>(guildId: string, key: K, value: GuildDecor[K] | undefined) {
    const d = load(); const g = d.guilds[guildId] ||= {};
    if (value === undefined) delete g[key]; else g[key] = value;
    save(d);
}
/** 이모지·스티커 묶음으로 올린 것의 기록 (services/expressionPack.ts) */
export const packBackup = (guildId: string) => load().guilds[guildId]?.pack ?? null;
export const setPackBackup = (guildId: string, value: PackBackup | undefined) => setBackup(guildId, 'pack', value);
/** 이모지·스티커 묶음의 이용 조건 동의. 올릴 때마다 받고, 사람마다 마지막에 동의한 때만 남겨요. */
export const packConsent = (guildId: string, packId: string, userId: string): PackConsent | null => load().guilds[guildId]?.packTerms?.[packId]?.[userId] ?? null;
export const savePackConsent = (guildId: string, packId: string, userId: string, v: number) => {
    const all = load().guilds[guildId]?.packTerms ?? {};
    setBackup(guildId, 'packTerms', { ...all, [packId]: { ...all[packId], [userId]: { v, at: Date.now() } } });
};
onUserDelete('이모지 묶음 동의 기록', (guildId, userId) => {
    const d = load(), all = Object.values(d.guilds[guildId]?.packTerms ?? {}), n = all.filter(x => dropKey(x, userId)).length;
    return n > 0 && (save(d), true);
});
export function backups(guildId: string) {
    const g = load().guilds[guildId] || {};
    return {
        channels: g.channels ? { at: g.channels.at, count: Object.keys(g.channels.names).length } : null,
        roles: g.roles ? { at: g.roles.at, count: Object.keys(g.roles.roles).length } : null,
        template: g.template ? { at: g.template.at, template: g.template.template, count: g.template.channels.length + g.template.roles.length } : null,
        rebuilt: g.rebuilt ? { at: g.rebuilt.at, kind: g.rebuilt.kind, names: g.rebuilt.names.slice(0, 200), backupId: g.rebuilt.backupId ?? null } : null,
        topics: g.topics ? { at: g.topics.at, count: Object.keys(g.topics.topics).length } : null,
        server: g.server ? { at: g.server.at, name: g.server.name } : null,
        pack: g.pack ? { at: g.pack.at, count: g.pack.emojis.length + g.pack.stickers.length } : null,
    };
}

// ── 내 프리셋: 자주 쓰는 꾸미기 설정을 서버별로 저장해요 ─────────────
export const PRESET_KINDS = ['channels', 'roles', 'embed', 'topics'] as const;
export const MAX_PRESETS = 20;
export function listPresets(guildId: string) { return load().guilds[guildId]?.presets ?? []; }
export function savePreset(guildId: string, kind: string, name: unknown, opts: unknown, by?: string) {
    if (!PRESET_KINDS.includes(kind as any)) throw new Error('저장할 수 없는 꾸미기 종류예요.');
    const nm = String(name ?? '').trim();
    if (!nm || [...nm].length > 40) throw new Error('프리셋 이름은 1~40자로 적어 주세요.');
    if (!opts || typeof opts !== 'object') throw new Error('저장할 설정이 없어요.');
    const json = JSON.stringify(opts);
    if (json.length > 8000) throw new Error('설정이 너무 커서 저장할 수 없어요.');
    const d = load(); const g = d.guilds[guildId] ||= {}; const list = g.presets ||= [];
    const same = list.find(p => p.kind === kind && p.name === nm);
    if (!same && list.length >= MAX_PRESETS) throw new Error(`프리셋은 ${MAX_PRESETS}개까지 저장할 수 있어요. 안 쓰는 것을 지워 주세요.`);
    const preset: DecorPreset = { id: same?.id ?? Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: nm, kind: kind as DecorPreset['kind'], opts: JSON.parse(json), at: Date.now(), by };
    if (same) Object.assign(same, preset); else list.push(preset);
    save(d);
    return preset;
}
export function deletePreset(guildId: string, id: string) {
    const d = load(); const g = d.guilds[guildId];
    const before = g?.presets?.length ?? 0;
    if (g?.presets) g.presets = g.presets.filter(p => p.id !== id);
    if ((g?.presets?.length ?? 0) === before) throw new Error('그 프리셋을 찾지 못했어요.');
    save(d);
}
/** 이름이나 id로 프리셋을 찾아요. 디스코드 명령어 자동완성에서 써요. */
export function findPreset(guildId: string, kind: string, key: string) {
    const list = listPresets(guildId).filter(p => p.kind === kind);
    return list.find(p => p.id === key) ?? list.find(p => p.name === key);
}

// ── 주의사항과 작업량 ──────────────────────────────────────────
export const DECOR_WARNING = '한 번에 너무 많이 꾸미면 디스코드 속도 제한 때문에 일부가 적용되지 않을 수 있어요. 적용되지 않은 항목은 10분쯤 뒤에 다시 시도해 주세요.';
/** 바꿀 개수로 작업량을 알려 줘요. 많을수록 일부가 적용되지 않을 가능성이 커져요. */
export function decorLoad(count: number) {
    if (count <= 20) return { level: 'ok' as const, count, label: '여유 있어요', text: '한 번에 적용하기 좋은 양이에요.' };
    if (count <= 50) return { level: 'many' as const, count, label: '조금 많아요', text: '시간이 걸리고 일부가 늦게 바뀔 수 있어요.' };
    return { level: 'tooMany' as const, count, label: '너무 많아요', text: '일부가 적용되지 않을 수 있어요. 카테고리를 나눠서 꾸미는 걸 추천해요.' };
}

// ── 진행 상황 (여러 개를 바꾸는 작업은 디스코드 속도 제한 때문에 시간이 걸려요) ──
export interface DecorJob { kind: string; label: string; total: number; done: number; failed: number; running: boolean; startedAt: number; endedAt?: number; errors: string[]; retryable: number; warning?: string }
const jobs = new Map<string, DecorJob>();
// 실패한 항목을 나중에 다시 시도할 수 있게 기억해요. (봇을 다시 켜면 사라져요)
type RetryItem = { what: string; fn: () => Promise<unknown>; ms?: number };
const retries = new Map<string, { label: string; items: RetryItem[] }>();
const failedOf = new WeakMap<DecorJob, RetryItem[]>();
export const decorJob = (guildId: string) => {
    const j = jobs.get(guildId);
    if (!j) return null;
    const retryable = j.running ? (failedOf.get(j)?.length ?? 0) : (retries.get(guildId)?.items.length ?? 0);
    return { ...j, retryable, warning: j.failed ? DECOR_WARNING : undefined };
};
/** 작업이 끝나면 실패한 항목을 다시 시도 목록에 남겨요. */
export function finish(guildId: string, job: DecorJob) {
    job.running = false; job.endedAt = Date.now();
    const failed = failedOf.get(job) ?? [];
    if (failed.length) retries.set(guildId, { label: job.label, items: failed }); else retries.delete(guildId);
}
/** 지난 작업에서 실패한 항목만 다시 시도해요. */
export function retryFailed(guild: Guild) {
    const r = retries.get(guild.id);
    if (!r?.items.length) throw new Error('다시 시도할 항목이 없어요.');
    const job = startJob(guild.id, 'retry', `다시 시도 · ${r.label}`, r.items.length);
    retries.delete(guild.id);
    void (async () => {
        for (const it of r.items) await step(job, it.what, it.fn, it.ms);
        finish(guild.id, job);
    })();
    return { total: r.items.length };
}

export function startJob(guildId: string, kind: string, label: string, total: number) {
    const cur = jobs.get(guildId);
    if (cur?.running) throw new Error(`이미 "${cur.label}" 작업이 진행 중이에요. 끝나면 다시 해 주세요.`);
    const job: DecorJob = { kind, label, total, done: 0, failed: 0, running: true, startedAt: Date.now(), errors: [], retryable: 0 };
    jobs.set(guildId, job);
    failedOf.set(job, []);
    return job;
}
const TIMEOUT = 20_000;
export async function step(job: DecorJob, what: string, fn: () => Promise<unknown>, ms = TIMEOUT) {
    try {
        let timer: NodeJS.Timeout | undefined;
        await Promise.race([fn(), new Promise((_, rej) => { timer = setTimeout(() => rej(Object.assign(new Error('timeout'), { slow: true })), ms); })]).finally(() => clearTimeout(timer));
        job.done++;
    } catch (e: any) {
        job.failed++;
        // 권한 문제는 다시 해도 같아서 다시 시도 목록에 넣지 않아요.
        if (e?.code !== 50013 && e?.code !== 10003 && e?.code !== 10011) failedOf.get(job)?.push({ what, fn, ms });
        if (job.errors.length < 10) job.errors.push(e?.slow ? `${what}: 디스코드 속도 제한으로 늦어지고 있어요. 나중에 다시 시도해 주세요.` : `${what}: ${e?.code === 50013 ? '봇 권한이 부족해요' : '적용되지 않았어요. 나중에 다시 시도해 주세요'}`);
    }
}

async function needPerm(guild: Guild, perm: bigint, what: string) {
    const me = guild.members.me ?? await guild.members.fetchMe();
    if (!me.permissions.has(perm)) throw new Error(`봇에 ${what} 권한이 필요해요. 디스코드 서버 설정 > 역할에서 민쭌봇 역할에 ${what} 권한을 켜 주세요.`);
    return me;
}

// ── 채널 이름 꾸미기 ────────────────────────────────────────
export interface ChannelPreview { id: string; kind: DecorKind; parentId: string | null; before: string; after: string; emoji: string; changed: boolean }
export interface ChannelOpts extends DecorOpts { categoryIds?: string[]; emojiTheme?: string; emojis?: Record<string, string>; channelPattern?: string; categoryPattern?: string; numberStyle?: string; numberScope?: 'category' | 'all' }

function sortedChannels(guild: Guild) {
    return [...guild.channels.cache.values()]
        .filter((c): c is GuildBasedChannel & { name: string } => !c.isThread() && kindOf(c.type) !== null)
        .sort((a: any, b: any) => {
            // 디스코드 목록 순서: 카테고리 순서 → 그 안의 채널 순서 (텍스트 먼저, 음성 나중)
            const pa = a.type === ChannelType.GuildCategory ? a : guild.channels.cache.get(a.parentId) as any;
            const pb = b.type === ChannelType.GuildCategory ? b : guild.channels.cache.get(b.parentId) as any;
            const ka = pa ? pa.rawPosition : -1, kb = pb ? pb.rawPosition : -1;
            if (ka !== kb) return ka - kb;
            if ((a.type === ChannelType.GuildCategory) !== (b.type === ChannelType.GuildCategory)) return a.type === ChannelType.GuildCategory ? -1 : 1;
            const va = kindOf(a.type) === 'voice' || kindOf(a.type) === 'stage' ? 1 : 0, vb = kindOf(b.type) === 'voice' || kindOf(b.type) === 'stage' ? 1 : 0;
            return va - vb || a.rawPosition - b.rawPosition;
        });
}
const cleanEmoji = (v: unknown) => { const s = String(v ?? '').trim(); if ([...s].length > 8) throw new Error('이모지는 8글자 안으로 적어 주세요.'); return s; };

/** 테마 이모지: 카테고리마다 하나씩 돌려 쓰고, 그 안의 채널도 같은 이모지를 써요. */
function themeEmoji(theme: string | undefined, catIndex: number) {
    const t = EMOJI_THEMES.find(x => x.id === (theme || 'auto'));
    if (!t) throw new Error('알 수 없는 이모지 테마예요.');
    if (t.id === 'auto') return undefined;
    if (t.id === 'none') return '';
    return t.set[Math.max(0, catIndex) % t.set.length];
}

export function channelPreview(guild: Guild, opts: ChannelOpts) {
    const cs = opts.channelStyle || 'bar', ks = opts.categoryStyle || 'line';
    if (cs === 'custom') checkPattern(opts.channelPattern, '채널 모양');
    if (ks === 'custom') checkPattern(opts.categoryPattern, '카테고리 모양');
    const only = opts.categoryIds?.length ? new Set(opts.categoryIds) : null;
    const all = sortedChannels(guild);
    const catOrder = all.filter(c => c.type === ChannelType.GuildCategory).map(c => c.id);
    const picked = all.filter(c => !only || only.has(c.id) || (c.parentId && only.has(c.parentId)));
    // 번호: 카테고리는 카테고리끼리, 채널은 카테고리마다 1부터(또는 서버 전체 이어서) 세요.
    const nums = new Map<string, number>(); const per = new Map<string, number>(); let allN = 0, catN = 0;
    formatNumber(opts.numberStyle, 0);
    for (const c of picked) {
        if (c.type === ChannelType.GuildCategory) { nums.set(c.id, catN++); continue; }
        const k = c.parentId ?? ''; const n = opts.numberScope === 'all' ? allN++ : (per.get(k) ?? 0);
        per.set(k, n + 1); nums.set(c.id, n);
    }
    return picked.map(c => {
        const kind = kindOf(c.type)!;
        const catId = kind === 'category' ? c.id : c.parentId;
        const own = opts.emojis?.[c.id];
        const emoji = own !== undefined && own !== '' ? cleanEmoji(own) : themeEmoji(opts.emojiTheme, catId ? catOrder.indexOf(catId) : -1);
        const parent = c.parentId ? guild.channels.cache.get(c.parentId) as any : null;
        const ctx = { num: formatNumber(opts.numberStyle, nums.get(c.id)), category: kind === 'category' ? undefined : parent?.name };
        const after = decorateName(c.name, kind, kind === 'category' ? ks : cs, emoji, kind === 'category' ? opts.categoryPattern : opts.channelPattern, ctx);
        const used = emoji ?? (existingEmoji(c.name) || emojiFor(baseName(c.name), kind));
        return { id: c.id, kind, parentId: c.parentId ?? null, before: c.name, after, emoji: used, changed: after !== c.name } as ChannelPreview;
    });
}

export async function applyChannelDecor(guild: Guild, opts: ChannelOpts, by?: string) {
    await needPerm(guild, PermissionFlagsBits.ManageChannels, '채널 관리');
    const rows = channelPreview(guild, opts).filter(r => r.changed);
    if (!rows.length) throw new Error('바뀌는 이름이 없어요. 이미 이 스타일로 꾸며져 있어요.');
    const job = startJob(guild.id, 'channels', '채널 이름 꾸미기', rows.length);
    setBackup(guild.id, 'channels', { at: Date.now(), by, names: Object.fromEntries(rows.map(r => [r.id, r.before])) });
    void (async () => {
        for (const r of rows) {
            const ch = guild.channels.cache.get(r.id) as any;
            if (!ch?.setName) { job.failed++; continue; }
            await step(job, r.before, () => ch.setName(r.after, '민쭌봇 서버 꾸미기'));
        }
        finish(guild.id, job);
    })();
    return { total: rows.length };
}

export async function undoChannelDecor(guild: Guild) {
    await needPerm(guild, PermissionFlagsBits.ManageChannels, '채널 관리');
    const b = load().guilds[guild.id]?.channels;
    if (!b) throw new Error('되돌릴 채널 이름 꾸미기 기록이 없어요.');
    const rows = Object.entries(b.names).filter(([id, name]) => { const c = guild.channels.cache.get(id) as any; return c && c.name !== name; });
    const job = startJob(guild.id, 'channels-undo', '채널 이름 되돌리기', rows.length);
    setBackup(guild.id, 'channels', undefined);
    void (async () => {
        for (const [id, name] of rows) { const ch = guild.channels.cache.get(id) as any; await step(job, name, () => ch.setName(name, '민쭌봇 서버 꾸미기 되돌리기')); }
        finish(guild.id, job);
    })();
    return { total: rows.length };
}

// ── 역할 정리 ───────────────────────────────────────────────
export interface RolePreview { id: string; before: string; after: string; colorBefore: string; colorAfter: string; changed: boolean; editable: boolean }
export interface RoleOpts { palette?: string; nameStyle?: string; roleIds?: string[]; colors?: string[]; reverse?: boolean; prefix?: string; suffix?: string; roleColors?: Record<string, string> }

/** 꾸밀 수 있는 역할: @everyone·봇 연동 역할·봇보다 높은 역할은 빼요. */
function editableRoles(guild: Guild) {
    const top = guild.members.me?.roles.highest.position ?? 0;
    return [...guild.roles.cache.values()].filter(r => r.id !== guild.id).sort((a, b) => b.position - a.position)
        .map(r => ({ role: r, editable: !r.managed && r.position < top }));
}
const roleHex = (r: Role) => (r as any).hexColor as string || '#000000';

export function rolePreview(guild: Guild, opts: RoleOpts) {
    const only = opts.roleIds?.length ? new Set(opts.roleIds) : null;
    const all = editableRoles(guild);
    const targets = all.filter(x => x.editable && (!only || only.has(x.role.id)));
    const colors = paletteColors(opts.palette || 'lavender', targets.length, opts.colors, !!opts.reverse);
    const colorOf = new Map(targets.map((x, i) => [x.role.id, colors[i]]));
    return all.map(({ role, editable }) => {
        const picked = editable && (!only || only.has(role.id));
        const after = picked ? decorateRoleName(role.name, opts.nameStyle || 'keep', opts) : role.name;
        const own = opts.roleColors?.[role.id] ? checkColors([opts.roleColors[role.id]])[0] : undefined;
        const cb = roleHex(role).toUpperCase(), ca = picked ? (own || colorOf.get(role.id) || cb).toUpperCase() : cb;
        return { id: role.id, before: role.name, after, colorBefore: cb, colorAfter: ca, changed: picked && (after !== role.name || ca !== cb), editable } as RolePreview;
    });
}

export async function applyRoleDecor(guild: Guild, opts: RoleOpts, by?: string) {
    await needPerm(guild, PermissionFlagsBits.ManageRoles, '역할 관리');
    const rows = rolePreview(guild, opts).filter(r => r.changed);
    if (!rows.length) throw new Error('바뀌는 역할이 없어요.');
    const job = startJob(guild.id, 'roles', '역할 색상·이름 정리', rows.length);
    setBackup(guild.id, 'roles', { at: Date.now(), by, roles: Object.fromEntries(rows.map(r => [r.id, { name: r.before, color: parseInt(r.colorBefore.slice(1), 16) }])) });
    void (async () => {
        for (const r of rows) {
            const role = guild.roles.cache.get(r.id);
            if (!role) { job.failed++; continue; }
            await step(job, r.before, () => role.edit({ name: r.after, colors: { primaryColor: parseInt(r.colorAfter.slice(1), 16) }, reason: '민쭌봇 서버 꾸미기' }));
        }
        finish(guild.id, job);
    })();
    return { total: rows.length };
}

export async function undoRoleDecor(guild: Guild) {
    await needPerm(guild, PermissionFlagsBits.ManageRoles, '역할 관리');
    const b = load().guilds[guild.id]?.roles;
    if (!b) throw new Error('되돌릴 역할 정리 기록이 없어요.');
    const rows = Object.entries(b.roles).filter(([id]) => guild.roles.cache.has(id));
    const job = startJob(guild.id, 'roles-undo', '역할 되돌리기', rows.length);
    setBackup(guild.id, 'roles', undefined);
    void (async () => {
        for (const [id, v] of rows) { const role = guild.roles.cache.get(id)!; await step(job, v.name, () => role.edit({ name: v.name, colors: { primaryColor: v.color }, reason: '민쭌봇 서버 꾸미기 되돌리기' })); }
        finish(guild.id, job);
    })();
    return { total: rows.length };
}

// ── 채널 설명(주제) 꾸미기 ──────────────────────────────────
// 텍스트 채널 위에 뜨는 한 줄 설명이에요. 디스코드는 채널 이름과 설명 바꾸기를 합쳐서 10분에 2번까지만 허락해요.
export const TOPIC_STYLES: { id: string; label: string; fmt: (t: string) => string }[] = [
    { id: 'plain', label: '꾸밈 없이', fmt: t => t },
    { id: 'star', label: '✦ 설명 ✦', fmt: t => `✦ ${t} ✦` },
    { id: 'sparkle', label: '˚₊‧ 설명 ‧₊˚', fmt: t => `˚₊‧ ${t} ‧₊˚` },
    { id: 'ribbon', label: '꒰ 설명 ꒱', fmt: t => `꒰ ${t} ꒱` },
    { id: 'heart', label: '♡ 설명 ♡', fmt: t => `♡ ${t} ♡` },
    { id: 'bow', label: '୨ 설명 ୧', fmt: t => `୨ ${t} ୧` },
    { id: 'moon', label: '☾ 설명 ☽', fmt: t => `☾ ${t} ☽` },
    { id: 'flower', label: '✿ 설명 ✿', fmt: t => `✿ ${t} ✿` },
    { id: 'arrow', label: '➤ 설명', fmt: t => `➤ ${t}` },
    { id: 'music', label: '♪ 설명 ♪', fmt: t => `♪ ${t} ♪` },
    { id: 'quote', label: '❝ 설명 ❞', fmt: t => `❝ ${t} ❞` },
    { id: 'custom', label: '직접 만들기', fmt: t => t },
];
export const TOPIC_SOURCES = [
    { id: 'auto', label: '있는 설명은 살리고, 없으면 추천 문구' },
    { id: 'default', label: '모두 추천 문구로' },
    { id: 'keep', label: '있는 설명만 꾸미기' },
];
const TOPIC_TEXT: [RegExp, string][] = [
    [/공지|announce|notice|뉴스|news/i, '서버의 새 소식을 알려 드려요'], [/규칙|rule|약관/i, '모두가 즐겁게 지내기 위한 약속이에요'], [/환영|welcome|입장|인사/i, '새로 온 친구를 반겨 주세요'],
    [/소개|intro/i, '간단하게 자기소개를 남겨 주세요'], [/역할|role/i, '원하는 역할을 받아 가세요'], [/이벤트|event|추첨|giveaway/i, '이벤트 소식과 참여는 여기서 해요'],
    [/투표|poll|vote/i, '다 같이 의견을 모아요'], [/건의|문의|support|help|티켓|ticket|신고/i, '궁금한 점이나 건의할 점을 남겨 주세요'], [/로그|log|기록/i, '서버 기록이 쌓이는 곳이에요'],
    [/관리|운영|staff|admin|mod/i, '운영진끼리 이야기하는 곳이에요'], [/봇|bot|명령|command/i, '봇 명령어는 여기서 써 주세요'], [/tts|노마이크|no-?mic/i, '마이크 없이 글로 함께 이야기해요'],
    [/음악|music|노래|song/i, '좋아하는 노래를 나눠요'], [/모집|구인|recruit|lfg|파티/i, '같이 할 사람을 찾아요'], [/티어|랭크|rank|랭킹|순위/i, '티어와 랭킹을 자랑해요'],
    [/게임|game|롤|발로|배그|마크|minecraft|오버워치/i, '게임 이야기를 마음껏 나눠요'], [/사진|짤|image|meme|밈|그림|art|작품/i, '사진과 짤, 작품을 올려 주세요'],
    [/방송|stream|live|유튜브|youtube|트위치/i, '방송 소식과 클립을 나눠요'], [/공부|study|작업|work|숙제/i, '서로 응원하며 같이 공부해요'], [/링크|link|홍보|promo/i, '유용한 링크를 모아요'],
    [/잡담|채팅|chat|일반|general|자유|수다|talk|대화|라운지|lounge/i, '편하게 수다 떠는 곳이에요'], [/정보|info|안내|guide|가이드/i, '알아 두면 좋은 정보를 모았어요'],
];
const topicFor = (name: string) => { for (const [re, t] of TOPIC_TEXT) if (re.test(name)) return t; return `${baseName(name)} 채널이에요`; };
/** 꾸밈을 지운 원래 설명 */
const baseTopic = (t: string, extra: string[] = []) => { let s = t.trim(); for (const x of extra.filter(Boolean)) { if (s.startsWith(x)) s = s.slice(x.length); if (s.endsWith(x)) s = s.slice(0, -x.length); } return s.replace(/^[\s━─═┈˚₊‧✦✧⋆・꒰꒱୨୧♡☾☽✿➤♪❝❞]+|[\s━─═┈˚₊‧✦✧⋆・꒰꒱୨୧♡☾☽✿➤♪❝❞]+$/gu, '').trim(); };
export interface TopicOpts { topicStyle?: string; source?: string; topicPattern?: string; categoryIds?: string[]; texts?: Record<string, string> }
export interface TopicPreview { id: string; parentId: string | null; name: string; before: string; after: string; changed: boolean }
export function topicPreview(guild: Guild, opts: TopicOpts) {
    const st = TOPIC_STYLES.find(x => x.id === (opts.topicStyle || 'star'));
    if (!st) throw new Error('알 수 없는 설명 모양이에요.');
    const src = opts.source || 'auto';
    if (!TOPIC_SOURCES.some(x => x.id === src)) throw new Error('알 수 없는 설명 고르기 방법이에요.');
    let pat = '';
    if (st.id === 'custom') { pat = String(opts.topicPattern ?? ''); if (!pat.includes('{설명}')) throw new Error('직접 만든 설명 모양에는 {설명}이 들어가야 해요. 예: ✦ {설명} ✦'); if ([...pat].length > 60) throw new Error('설명 모양은 60자까지 쓸 수 있어요.'); }
    const extra = pat ? pat.split('{설명}').map(x => x.trim()) : [];
    const only = opts.categoryIds?.length ? new Set(opts.categoryIds) : null;
    return sortedChannels(guild).filter(c => kindOf(c.type) === 'text' || kindOf(c.type) === 'forum').filter(c => !only || (c.parentId && only.has(c.parentId))).map(c => {
        const before = String((c as any).topic ?? '');
        const own = opts.texts?.[c.id]?.trim();
        if (own && own.length > 900) throw new Error('채널 설명은 900자 안으로 적어 주세요.');
        const base = own || (src === 'default' ? topicFor(c.name) : baseTopic(before, extra) || (src === 'keep' ? '' : topicFor(c.name)));
        const after = base ? (pat ? pat.replace(/\{설명\}/g, base) : st.fmt(base)).slice(0, 1024) : before;
        return { id: c.id, parentId: c.parentId ?? null, name: c.name, before, after, changed: after !== before } as TopicPreview;
    });
}
export async function applyTopicDecor(guild: Guild, opts: TopicOpts, by?: string) {
    await needPerm(guild, PermissionFlagsBits.ManageChannels, '채널 관리');
    const rows = topicPreview(guild, opts).filter(r => r.changed);
    if (!rows.length) throw new Error('바뀌는 설명이 없어요.');
    const job = startJob(guild.id, 'topics', '채널 설명 꾸미기', rows.length);
    setBackup(guild.id, 'topics', { at: Date.now(), by, topics: Object.fromEntries(rows.map(r => [r.id, r.before])) });
    void (async () => {
        for (const r of rows) {
            const ch = guild.channels.cache.get(r.id) as any;
            if (!ch?.setTopic) { job.failed++; continue; }
            await step(job, r.name, () => ch.setTopic(r.after, '민쭌봇 서버 꾸미기'));
        }
        finish(guild.id, job);
    })();
    return { total: rows.length };
}
export async function undoTopicDecor(guild: Guild) {
    await needPerm(guild, PermissionFlagsBits.ManageChannels, '채널 관리');
    const b = load().guilds[guild.id]?.topics;
    if (!b) throw new Error('되돌릴 채널 설명 기록이 없어요.');
    const rows = Object.entries(b.topics).filter(([id, t]) => { const c = guild.channels.cache.get(id) as any; return c && String(c.topic ?? '') !== t; });
    const job = startJob(guild.id, 'topics-undo', '채널 설명 되돌리기', rows.length);
    setBackup(guild.id, 'topics', undefined);
    void (async () => {
        for (const [id, t] of rows) { const ch = guild.channels.cache.get(id) as any; await step(job, ch.name, () => ch.setTopic(t || null, '민쭌봇 서버 꾸미기 되돌리기')); }
        finish(guild.id, job);
    })();
    return { total: rows.length };
}

// ── 서버 이름 꾸미기 ────────────────────────────────────────
export interface ServerNameOpts { nameStyle?: string; prefix?: string; suffix?: string; name?: string }
export function serverNamePreview(guild: Guild, opts: ServerNameOpts) {
    const base = opts.name?.trim() ? String(opts.name).trim() : guild.name;
    const after = decorateRoleName(base, opts.nameStyle || 'star', opts);
    if ([...after].length < 2 || [...after].length > 100) throw new Error('서버 이름은 2~100자여야 해요.');
    return { before: guild.name, after, changed: after !== guild.name };
}
export async function applyServerName(guild: Guild, opts: ServerNameOpts, by?: string) {
    await needPerm(guild, PermissionFlagsBits.ManageGuild, '서버 관리');
    const p = serverNamePreview(guild, opts);
    if (!p.changed) throw new Error('서버 이름이 그대로예요.');
    const job = startJob(guild.id, 'server', '서버 이름 꾸미기', 1);
    setBackup(guild.id, 'server', { at: Date.now(), by, name: p.before });
    void (async () => { await step(job, p.before, () => guild.setName(p.after, '민쭌봇 서버 꾸미기')); finish(guild.id, job); })();
    return { total: 1 };
}
export async function undoServerName(guild: Guild) {
    await needPerm(guild, PermissionFlagsBits.ManageGuild, '서버 관리');
    const b = load().guilds[guild.id]?.server;
    if (!b) throw new Error('되돌릴 서버 이름 기록이 없어요.');
    const job = startJob(guild.id, 'server-undo', '서버 이름 되돌리기', 1);
    setBackup(guild.id, 'server', undefined);
    void (async () => { await step(job, b.name, () => guild.setName(b.name, '민쭌봇 서버 꾸미기 되돌리기')); finish(guild.id, job); })();
    return { total: 1 };
}

// ── 전체 삭제 후 다시 만들기 (되돌릴 수 없어요) ───────────────────
// 새 것을 먼저 만들고 옛 것을 지워요. 중간에 멈춰도 서버가 텅 비지 않게 하려는 순서예요.
export const REBUILD_CONFIRM = '삭제';

/** 현재 역할 목록을 편집용 글로: 한 줄에 하나, 위 역할부터. 색은 #RRGGBB로 뒤에 붙일 수 있어요. */
export function roleListText(guild: Guild) {
    return editableRoles(guild).filter(x => x.editable).map(x => baseName(x.role.name, true)).join('\n');
}
function parseRoleLines(text: unknown) {
    const lines = String(text ?? '').split('\n').map(l => l.trim()).filter(Boolean);
    if (!lines.length) throw new Error('새로 만들 역할을 한 줄에 하나씩 적어 주세요.');
    if (lines.length > 100) throw new Error('역할은 100개까지 만들 수 있어요.');
    return lines.map(l => {
        const m = l.match(/^(.*?)\s*(#[0-9a-f]{6})$/i);
        const name = (m ? m[1] : l).trim();
        if (!name || [...name].length > 80) throw new Error(`역할 이름을 확인해 주세요: ${l}`);
        return { name, color: m ? m[2].toUpperCase() : undefined };
    });
}
export function roleRebuildPlan(guild: Guild, opts: RoleOpts & { text?: string }) {
    const list = parseRoleLines(opts.text);
    const pal = opts.palette === 'keep' ? 'lavender' : (opts.palette || 'lavender');
    const colors = paletteColors(pal, list.length, opts.colors, !!opts.reverse);
    const old = editableRoles(guild);
    const deletable = old.filter(x => x.editable).map(x => x.role);
    const roles = list.map((r, i) => {
        const match = deletable.find(o => norm(baseName(o.name, true)) === norm(r.name));
        return { name: decorateRoleName(r.name, opts.nameStyle || 'keep', opts), color: r.color || colors[i], matchId: match?.id ?? null, members: match ? (match as any).members?.size ?? 0 : 0 };
    });
    return { roles, delete: deletable.map(r => ({ id: r.id, name: r.name, members: (r as any).members?.size ?? 0 })), locked: old.filter(x => !x.editable).map(x => x.role.name) };
}

export async function rebuildRoles(guild: Guild, opts: RoleOpts & { text?: string; confirm?: string }, by?: string) {
    if (opts.confirm !== REBUILD_CONFIRM) throw new Error(`정말 지우려면 확인 칸에 "${REBUILD_CONFIRM}"라고 적어 주세요.`);
    await needPerm(guild, PermissionFlagsBits.ManageRoles, '역할 관리');
    await guild.members.fetch().catch(() => null); // 같은 이름 역할의 멤버를 옮기려고 멤버 목록을 받아요.
    const plan = roleRebuildPlan(guild, opts);
    const moves = plan.roles.reduce((n, r) => n + (r.matchId ? Math.min(guild.roles.cache.get(r.matchId) ? ((guild.roles.cache.get(r.matchId) as any).members?.size ?? 0) : 0, 500) : 0), 0);
    const job = startJob(guild.id, 'roles-rebuild', '역할 전체 다시 만들기', plan.roles.length + plan.delete.length + moves);
    setBackup(guild.id, 'rebuilt', { at: Date.now(), by, kind: 'roles', names: plan.delete.map(r => r.name) });
    void (async () => {
        // 위 역할부터 만들어요. 디스코드는 새 역할을 맨 아래에 넣으니 먼저 만든 역할이 위에 남아요.
        for (const r of plan.roles) {
            const old = r.matchId ? guild.roles.cache.get(r.matchId) : undefined;
            let created: Role | null = null;
            await step(job, `역할 ${r.name}`, async () => {
                created = await guild.roles.create({ name: r.name, colors: { primaryColor: parseInt(r.color.slice(1), 16) }, hoist: old?.hoist ?? false, mentionable: old?.mentionable ?? true, permissions: old?.permissions, reason: '민쭌봇 역할 다시 만들기' });
            });
            if (created && old) for (const m of [...((old as any).members?.values?.() ?? [])].slice(0, 500)) await step(job, `${m.displayName ?? '멤버'} 역할 옮기기`, () => m.roles.add(created!, '민쭌봇 역할 다시 만들기'));
        }
        for (const d of plan.delete) { const role = guild.roles.cache.get(d.id); if (role) await step(job, `역할 ${d.name} 삭제`, () => role.delete('민쭌봇 역할 다시 만들기')); else job.done++; }
        finish(guild.id, job);
    })();
    return { total: job.total };
}

/** 현재 채널 구조를 편집용 글로. [카테고리], 음성 채널은 🔊로 시작해요. */
export function channelStructureText(guild: Guild) {
    const out: string[] = [];
    for (const c of sortedChannels(guild)) {
        const k = kindOf(c.type)!;
        if (k === 'category') { out.push(`${out.length ? '\n' : ''}[${baseName(c.name)}]`); continue; }
        out.push(`${k === 'voice' || k === 'stage' ? '🔊 ' : ''}${baseName(c.name)}`);
    }
    return out.join('\n').trim();
}
export function templateStructureText(templateId: string) {
    const t = TEMPLATES.find(x => x.id === templateId);
    if (!t) throw new Error('알 수 없는 템플릿이에요.');
    return t.categories.map(c => [`[${c.name}]`, ...c.channels.map(ch => `${ch.type === 'voice' ? '🔊 ' : ''}${ch.name}`)].join('\n')).join('\n\n');
}
/** 템플릿 역할을 편집용 글로: 위 역할부터, 색도 함께 적어요. */
export function templateRoleText(templateId: string) {
    const t = TEMPLATES.find(x => x.id === templateId);
    if (!t) throw new Error('알 수 없는 템플릿이에요.');
    return t.roles.map(r => `${r.name} ${r.color}`).join('\n');
}
function parseStructure(text: unknown) {
    const cats: { name: string; channels: { name: string; type: 'text' | 'voice' }[] }[] = [];
    let cur: (typeof cats)[number] = { name: '', channels: [] };
    cats.push(cur);
    for (const raw of String(text ?? '').split('\n')) {
        const l = raw.trim();
        if (!l) continue;
        const cat = l.match(/^\[(.+)\]$/);
        if (cat) { cur = { name: cat[1].trim(), channels: [] }; cats.push(cur); continue; }
        const voice = /^(🔊|\(음성\)|음성:)/.test(l);
        const name = l.replace(/^(🔊|\(음성\)|음성:)\s*/, '').trim();
        if (name) cur.channels.push({ name, type: voice ? 'voice' : 'text' });
    }
    const list = cats.filter(c => c.name || c.channels.length);
    const count = list.length + list.reduce((n, c) => n + c.channels.length, 0);
    if (!list.some(c => c.channels.length)) throw new Error('채널을 하나 이상 적어 주세요. 카테고리는 [이름], 음성 채널은 🔊로 시작해요.');
    if (count > 200) throw new Error('채널과 카테고리는 합쳐서 200개까지 만들 수 있어요.');
    for (const c of list) for (const x of [c.name, ...c.channels.map(y => y.name)]) if ([...x].length > 90) throw new Error(`이름이 너무 길어요: ${x}`);
    return list;
}
/** 커뮤니티 서버의 규칙·업데이트 채널처럼 지울 수 없는 채널 */
function protectedIds(guild: Guild) {
    const g = guild as any;
    return new Set([g.rulesChannelId, g.publicUpdatesChannelId, g.safetyAlertsChannelId].filter(Boolean));
}
export function channelRebuildPlan(guild: Guild, opts: ChannelOpts & { text?: string }) {
    const cs = opts.channelStyle || 'bar', ks = opts.categoryStyle || 'line';
    const cats = parseStructure(opts.text);
    const old = sortedChannels(guild);
    const keep = protectedIds(guild);
    const find = (name: string, kinds: DecorKind[]) => old.find(o => kinds.includes(kindOf(o.type)!) && norm(o.name) === norm(name));
    const categories = cats.map((c, ci) => {
        const emoji = themeEmoji(opts.emojiTheme, ci - (cats[0].name ? 0 : 1));
        return {
            name: c.name ? decorateName(c.name, 'category', ks, emoji, opts.categoryPattern, { num: formatNumber(opts.numberStyle, ci - (cats[0].name ? 0 : 1)) }) : null,
            matchId: c.name ? find(c.name, ['category'])?.id ?? null : null,
            channels: c.channels.map((ch, chi) => ({ name: decorateName(ch.name, ch.type, cs, emoji, opts.channelPattern, { num: formatNumber(opts.numberStyle, chi), category: c.name }), type: ch.type, matchId: find(ch.name, ch.type === 'voice' ? ['voice', 'stage'] : ['text', 'forum'])?.id ?? null })),
        };
    });
    return {
        categories,
        delete: old.filter(o => !keep.has(o.id)).map(o => ({ id: o.id, name: o.name, kind: kindOf(o.type)! })),
        kept: old.filter(o => keep.has(o.id)).map(o => o.name),
        create: categories.length - (categories[0]?.name ? 0 : 1) + categories.reduce((n, c) => n + c.channels.length, 0),
    };
}

export async function rebuildChannels(guild: Guild, opts: ChannelOpts & { text?: string; confirm?: string }, by?: string) {
    if (opts.confirm !== REBUILD_CONFIRM) throw new Error(`정말 지우려면 확인 칸에 "${REBUILD_CONFIRM}"라고 적어 주세요.`);
    await needPerm(guild, PermissionFlagsBits.ManageChannels, '채널 관리');
    const plan = channelRebuildPlan(guild, opts);
    const job = startJob(guild.id, 'channels-rebuild', '채널 전체 다시 만들기', plan.create + plan.delete.length);
    setBackup(guild.id, 'rebuilt', { at: Date.now(), by, kind: 'channels', names: plan.delete.map(c => c.name) });
    // 같은 이름 채널의 권한 설정(비공개 채널 등)과 주제·슬로우 모드는 새 채널에 옮겨요.
    const copy = (id: string | null) => {
        const o = id ? guild.channels.cache.get(id) as any : null;
        if (!o) return {};
        return { permissionOverwrites: o.permissionOverwrites?.cache?.map((p: any) => ({ id: p.id, type: p.type, allow: p.allow, deny: p.deny })), topic: o.topic ?? undefined, nsfw: o.nsfw ?? undefined, rateLimitPerUser: o.rateLimitPerUser ?? undefined, userLimit: o.userLimit ?? undefined, bitrate: o.bitrate ?? undefined };
    };
    void (async () => {
        for (const cat of plan.categories) {
            let parent: string | undefined;
            if (cat.name) await step(job, `카테고리 ${cat.name}`, async () => { const c = await guild.channels.create({ name: cat.name!, type: ChannelType.GuildCategory, ...copy(cat.matchId), reason: '민쭌봇 채널 다시 만들기' } as any); parent = c.id; });
            for (const ch of cat.channels) {
                await step(job, ch.name, () => guild.channels.create({ name: ch.name, type: ch.type === 'voice' ? ChannelType.GuildVoice : ChannelType.GuildText, parent, ...copy(ch.matchId), reason: '민쭌봇 채널 다시 만들기' } as any));
            }
        }
        // 채널을 먼저, 카테고리는 마지막에 지워요.
        const order = [...plan.delete].sort((a, b) => (a.kind === 'category' ? 1 : 0) - (b.kind === 'category' ? 1 : 0));
        for (const d of order) { const c = guild.channels.cache.get(d.id) as any; if (c) await step(job, `${d.name} 삭제`, () => c.delete('민쭌봇 채널 다시 만들기')); else job.done++; }
        finish(guild.id, job);
    })();
    return { total: job.total };
}

// ── 채널 전체 삭제 ──────────────────────────────────────────
/** 확인 칸에 적을 글자. 실수로 누르지 않게 '전체 다시 만들기'보다 길어요. */
export const WIPE_CONFIRM = '채널 전체 삭제';
export const WIPE_OWNER_ONLY = '채널 전체 삭제는 서버 주인만 할 수 있어요.';
// 봇이 지운 채널은 '관리자 사고 방지'가 지켜보지 않아요. 해킹된 관리자 계정이 이 기능으로 서버를 비우지 못하게 서버 주인만 쓰게 해요.
export const canWipe = (guild: Guild, userId: string | undefined) => !!userId && guild.ownerId === userId;

/** 지울 채널과 남길 채널. 남기는 채널이 들어 있는 카테고리도 함께 남겨요. */
export function channelWipePlan(guild: Guild, keepIds: string[] = []) {
    const known = sortedChannels(guild), ids = new Set(known.map(c => c.id));
    const all: any[] = [...known, ...[...guild.channels.cache.values()].filter(c => !c.isThread() && !ids.has(c.id))];
    const must = protectedIds(guild), keep = new Set<string>([...must, ...keepIds]);
    for (const c of all) if (keep.has(c.id) && c.parentId) keep.add(c.parentId);
    const row = (c: any) => ({ id: c.id as string, name: c.name as string, kind: kindOf(c.type) ?? ('text' as DecorKind), parentId: (c.parentId ?? null) as string | null, locked: must.has(c.id) });
    const kept = all.filter(c => keep.has(c.id));
    return { delete: all.filter(c => !keep.has(c.id)).map(row), kept: kept.map(row), /** 글을 쓸 채널이 하나도 안 남으면 새로 만들어요. */ fresh: !kept.some(c => c.type === ChannelType.GuildText) };
}

export async function wipeChannels(guild: Guild, opts: { keepIds?: string[]; confirm?: string }, by: string) {
    if (!canWipe(guild, by)) throw new Error(WIPE_OWNER_ONLY);
    if (String(opts.confirm ?? '').trim().replace(/\s+/g, ' ') !== WIPE_CONFIRM) throw new Error(`정말 지우려면 확인 칸에 "${WIPE_CONFIRM}"라고 적어 주세요.`);
    await needPerm(guild, PermissionFlagsBits.ManageChannels, '채널 관리');
    const plan = channelWipePlan(guild, opts.keepIds);
    if (!plan.delete.length) throw new Error('지울 채널이 없어요.');
    const cur = jobs.get(guild.id);
    if (cur?.running) throw new Error(`이미 "${cur.label}" 작업이 진행 중이에요. 끝나면 다시 해 주세요.`);
    // 채널 구조를 먼저 백업해요. 백업하지 못하면 아무것도 지우지 않아요.
    let backupId: string;
    try {
        const full = listBackups(guild.id).filter(b => !b.auto).length >= MANUAL_MAX;
        backupId = createBackup(guild, '채널 전체 삭제 전', by, full).id;
    } catch (e) { console.error('채널 전체 삭제 전 백업 실패:', (e as Error)?.message ?? e); throw new Error('서버 백업을 만들지 못해서 아무것도 지우지 않았어요. 잠시 뒤 다시 해 주세요.'); }
    const job = startJob(guild.id, 'channels-wipe', '채널 전체 삭제', plan.delete.length + (plan.fresh ? 1 : 0));
    setBackup(guild.id, 'rebuilt', { at: Date.now(), by, kind: 'channels', names: plan.delete.map(c => c.name), backupId });
    const reason = `민쭌봇 채널 전체 삭제 (${by})`;
    void (async () => {
        if (plan.fresh) await step(job, '일반 채널 만들기', () => guild.channels.create({ name: '일반', type: ChannelType.GuildText, reason }));
        // 채널을 먼저, 카테고리는 마지막에 지워요.
        for (const d of [...plan.delete].sort((a, b) => (a.kind === 'category' ? 1 : 0) - (b.kind === 'category' ? 1 : 0))) {
            const c = guild.channels.cache.get(d.id);
            if (c) await step(job, `${d.name} 삭제`, () => c.delete(reason)); else job.done++;
        }
        finish(guild.id, job);
    })();
    return { total: job.total, backupId };
}

// ── 템플릿 적용 ─────────────────────────────────────────────
type TemplatePlan = ReturnType<typeof templatePlan>;
const roleImage = (file: string) => { try { return fs.readFileSync(path.join(__dirname, '../../public/img/role', path.basename(file))); } catch { return null; } };

/** 계획대로 없는 역할과 채널을 만들어요. 템플릿 적용과 '모두 지우고 새로 시작'이 같이 써요. */
async function buildTemplate(guild: Guild, plan: TemplatePlan, job: DecorJob, opts: { postRules?: boolean; explicitPerms?: boolean }, onCreate: (kind: 'channels' | 'roles', id: string) => void) {
    // 봇이 갖지 않은 권한은 역할이나 채널에 정할 수 없어서 빼요.
    const mine = (list: bigint[]) => list.filter(p => guild.members.me?.permissions.has(p));
    const madeRoles = new Map<string, Role>();
    // 디스코드는 새 역할을 맨 아래에 넣어요. 위 역할부터 만들어야 템플릿 순서대로 보여요.
    for (const r of plan.roles) {
        if (r.existingId) continue;
        await step(job, `역할 ${r.name}`, async () => {
            const role = await guild.roles.create({ name: r.name, colors: { primaryColor: parseInt(r.color.slice(1), 16) }, hoist: r.hoist, mentionable: r.mentionable || !opts.explicitPerms, ...(r.perms || opts.explicitPerms ? { permissions: mine(r.perms ?? []) } : {}), reason: '민쭌봇 서버 템플릿' });
            madeRoles.set(r.name, role); onCreate('roles', role.id);
            // 아이콘은 꾸밈이라, 넣지 못해도 역할은 그대로 둬요.
            const icon = r.icon && guild.features?.includes('ROLE_ICONS') ? roleImage(r.icon) : null;
            if (icon) await role.setIcon(icon, '민쭌봇 서버 템플릿').catch(e => console.error('역할 아이콘 실패:', (e as Error)?.message));
        });
    }
    // 안내 채널은 멤버가 글을 못 쓰게 하고, 두 봇과 새로 만든 운영진 역할만 쓰게 해요.
    // 원래 있던 같은 이름의 역할에는 권한을 주지 않아요.
    const write = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.AttachFiles];
    const bots = [...botIds()].filter(id => guild.members.cache.has(id));
    const staff = plan.roles.filter(r => r.staff).map(r => madeRoles.get(r.name)?.id).filter((x): x is string => !!x);
    const writers = [...bots, ...staff].map(id => ({ id, allow: mine(write) }));
    const readOnlyPerms = [{ id: guild.id, deny: mine([PermissionFlagsBits.SendMessages, PermissionFlagsBits.CreatePublicThreads, PermissionFlagsBits.CreatePrivateThreads]) }, ...writers];
    const staffPerms = [{ id: guild.id, deny: mine([PermissionFlagsBits.ViewChannel]) }, ...writers];
    let rulesChannel: any = null, afkChannel: any = null;
    for (const cat of plan.categories) {
        let parentId = cat.existingId;
        const secret = cat.staffOnly ? { permissionOverwrites: staffPerms } : {};
        if (!parentId) {
            await step(job, `카테고리 ${cat.name}`, async () => { const c = await guild.channels.create({ name: cat.name, type: ChannelType.GuildCategory, ...secret, reason: '민쭌봇 서버 템플릿' }); parentId = c.id; onCreate('channels', c.id); });
        }
        for (const ch of cat.channels) {
            if (ch.existingId) continue;
            await step(job, ch.name, async () => {
                const c = await guild.channels.create({ name: ch.name, type: ch.channelType as ChannelType.GuildText | ChannelType.GuildVoice, parent: parentId ?? undefined, topic: ch.type === 'text' ? ch.topic : undefined, ...secret, ...(ch.readOnly ? { permissionOverwrites: readOnlyPerms } : {}), reason: '민쭌봇 서버 템플릿' });
                onCreate('channels', c.id);
                if (plan.rulesChannel && ch.base === plan.rulesChannel) rulesChannel = c;
                if (ch.afk) afkChannel = c;
            });
        }
    }
    if (opts.postRules !== false && rulesChannel?.send) await rulesChannel.send({ embeds: [decorEmbed({ kind: 'rules' })] }).catch(() => {});
    return { madeRoles, afkChannel };
}

export async function applyTemplate(guild: Guild, templateId: string, opts: DecorOpts & { postRules?: boolean } = {}, by?: string) {
    await needPerm(guild, PermissionFlagsBits.ManageChannels, '채널 관리');
    await needPerm(guild, PermissionFlagsBits.ManageRoles, '역할 관리');
    const plan = templatePlan(guild, templateId, { channelStyle: opts.channelStyle, categoryStyle: opts.categoryStyle });
    const total = plan.create.roles + plan.create.categories + plan.create.channels;
    if (!total) throw new Error('이 템플릿의 채널과 역할이 이미 모두 있어요.');
    const job = startJob(guild.id, 'template', `템플릿 적용 · ${plan.label}`, total);
    const created: TemplateBackup = { at: Date.now(), by, template: plan.id, channels: [], roles: [] };
    const saveCreated = () => setBackup(guild.id, 'template', created);
    saveCreated();
    void (async () => {
        await buildTemplate(guild, plan, job, { postRules: opts.postRules }, (kind, id) => { created[kind].push(id); saveCreated(); });
        finish(guild.id, job);
    })();
    return { total, plan };
}

// ── 모두 지우고 새로 시작 ────────────────────────────────────
/** 확인 칸에 적을 글자 */
export const FRESH_CONFIRM = '모두 지우고 새로 시작';
export const FRESH_OWNER_ONLY = '모두 지우고 새로 시작하기는 서버 주인만 할 수 있어요.';
// 공개 서버에서 모든 멤버가 가지면 위험한 권한
const RISKY_EVERYONE = [PermissionFlagsBits.Administrator, PermissionFlagsBits.ManageGuild, PermissionFlagsBits.ManageRoles, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageMessages, PermissionFlagsBits.ManageThreads, PermissionFlagsBits.ManageWebhooks, PermissionFlagsBits.ManageNicknames, PermissionFlagsBits.ManageGuildExpressions, PermissionFlagsBits.ManageEvents, PermissionFlagsBits.KickMembers, PermissionFlagsBits.BanMembers, PermissionFlagsBits.ModerateMembers, PermissionFlagsBits.MuteMembers, PermissionFlagsBits.DeafenMembers, PermissionFlagsBits.MoveMembers, PermissionFlagsBits.MentionEveryone, PermissionFlagsBits.ViewAuditLog];

/** 새로 만들 것과 지울 것. 같은 이름의 역할은 가진 멤버를 새 역할로 옮겨요. */
export function freshPlan(guild: Guild, templateId: string, opts: DecorOpts = {}) {
    const plan = templatePlan(guild, templateId, { channelStyle: opts.channelStyle, categoryStyle: opts.categoryStyle, fresh: true });
    const wipe = channelWipePlan(guild), old = editableRoles(guild), roles = old.filter(x => x.editable).map(x => x.role);
    const members = (r: Role) => [...((r as any).members?.values?.() ?? [])] as any[];
    const moves = plan.roles.flatMap(r => { const m = roles.find(o => norm(baseName(o.name, true)) === norm(r.name)); return m ? members(m).map(x => ({ role: r.name, member: x })) : []; });
    return { plan, delete: { channels: wipe.delete, roles: roles.map(r => ({ id: r.id, name: r.name, members: members(r).length })) }, kept: wipe.kept, locked: old.filter(x => !x.editable).map(x => x.role.name), moves };
}

export async function freshStart(guild: Guild, templateId: string, opts: DecorOpts & { postRules?: boolean; confirm?: string }, by: string) {
    if (!canWipe(guild, by)) throw new Error(FRESH_OWNER_ONLY);
    if (String(opts.confirm ?? '').trim().replace(/\s+/g, ' ') !== FRESH_CONFIRM) throw new Error(`정말 지우려면 확인 칸에 "${FRESH_CONFIRM}"라고 적어 주세요.`);
    await needPerm(guild, PermissionFlagsBits.ManageChannels, '채널 관리');
    await needPerm(guild, PermissionFlagsBits.ManageRoles, '역할 관리');
    await guild.members.fetch().catch(() => null); // 같은 이름 역할의 멤버를 옮기려고 멤버 목록을 받아요.
    const f = freshPlan(guild, templateId, opts), c = f.plan.create;
    const cur = jobs.get(guild.id);
    if (cur?.running) throw new Error(`이미 "${cur.label}" 작업이 진행 중이에요. 끝나면 다시 해 주세요.`);
    if (guild.channels.cache.size + c.categories + c.channels > 500) throw new Error('새 채널을 먼저 만들어야 하는데 자리가 부족해요. 안 쓰는 채널을 조금 지운 뒤 다시 해 주세요.');
    if (guild.roles.cache.size + c.roles > 250) throw new Error('새 역할을 먼저 만들어야 하는데 자리가 부족해요. 안 쓰는 역할을 조금 지운 뒤 다시 해 주세요.');
    // 구조를 먼저 백업해요. 백업하지 못하면 아무것도 바꾸지 않아요.
    let backupId: string;
    try {
        const full = listBackups(guild.id).filter(b => !b.auto).length >= MANUAL_MAX;
        backupId = createBackup(guild, '새로 시작하기 전', by, full).id;
    } catch (e) { console.error('새로 시작 전 백업 실패:', (e as Error)?.message ?? e); throw new Error('서버 백업을 만들지 못해서 아무것도 바꾸지 않았어요. 잠시 뒤 다시 해 주세요.'); }
    const create = c.roles + c.categories + c.channels;
    const job = startJob(guild.id, 'fresh', `모두 지우고 새로 시작 · ${f.plan.label}`, create + f.moves.length + f.delete.channels.length + f.delete.roles.length);
    setBackup(guild.id, 'rebuilt', { at: Date.now(), by, kind: 'channels', names: f.delete.channels.map(x => x.name), backupId });
    const reason = `민쭌봇 새로 시작 (${by})`;
    void (async () => {
        // 모든 멤버에게 위험한 권한이 있으면 먼저 꺼요. 새 역할과 채널이 그 권한을 물려받지 않아요.
        const everyone = guild.roles.everyone, risky = RISKY_EVERYONE.filter(p => everyone?.permissions?.has?.(p));
        if (risky.length) await everyone.setPermissions(everyone.permissions.remove(risky), reason).catch(e => { job.errors.push('모든 멤버(@everyone)의 위험한 권한을 끄지 못했어요. 역할 설정에서 확인해 주세요.'); console.error('everyone 권한 정리 실패:', (e as Error)?.message); });
        const { madeRoles, afkChannel } = await buildTemplate(guild, f.plan, job, { postRules: opts.postRules, explicitPerms: true }, () => {});
        // 하나라도 못 만들었으면 옛 채널과 역할을 지우지 않아요. 서버가 비거나 반쪽이 되지 않게 해요.
        if (job.failed) { job.errors.unshift('새로 만들지 못한 것이 있어서 옛 채널과 역할은 지우지 않았어요.'); finish(guild.id, job); return; }
        for (const m of f.moves) await step(job, `${m.member.displayName ?? '멤버'} 역할 옮기기`, () => m.member.roles.add(madeRoles.get(m.role)!, reason));
        const top = f.plan.roles.find(r => r.owner), owner = guild.members.cache?.get?.(guild.ownerId);
        if (top && owner) await owner.roles.add(madeRoles.get(top.name)!, reason).catch(() => {});
        // 옮기지 못한 멤버가 있으면 그 역할은 남겨서 누가 갖고 있었는지 볼 수 있게 해요.
        const keepRoles = job.failed > 0;
        // 채널을 먼저, 카테고리는 마지막에 지워요.
        for (const d of [...f.delete.channels].sort((a, b) => (a.kind === 'category' ? 1 : 0) - (b.kind === 'category' ? 1 : 0))) {
            const ch = guild.channels.cache.get(d.id);
            if (ch) await step(job, `${d.name} 삭제`, () => ch.delete(reason)); else job.done++;
        }
        for (const d of f.delete.roles) {
            const role = guild.roles.cache.get(d.id);
            if (!role || (keepRoles && d.members)) { job.done++; continue; }
            await step(job, `역할 ${d.name} 삭제`, () => role.delete(reason));
        }
        // 꾸밈 설정은 안 되어도 괜찮아요.
        if (afkChannel) await guild.setAFKChannel(afkChannel, reason).catch(() => {});
        const banner = f.plan.banner && guild.features?.includes('BANNER') ? roleImage(f.plan.banner) : null;
        if (banner) await guild.setBanner(banner, reason).catch(e => console.error('서버 배너 실패:', (e as Error)?.message));
        finish(guild.id, job);
    })();
    return { total: job.total, backupId };
}

/** 템플릿으로 만든 채널·역할을 지워요. 그 안의 메시지도 함께 사라져요. */
export async function undoTemplate(guild: Guild) {
    await needPerm(guild, PermissionFlagsBits.ManageChannels, '채널 관리');
    const b = load().guilds[guild.id]?.template;
    if (!b) throw new Error('되돌릴 템플릿 기록이 없어요.');
    // 채널을 먼저, 카테고리는 마지막에 지워요.
    const chans = b.channels.map(id => guild.channels.cache.get(id)).filter(Boolean).sort((a: any, c: any) => (a.type === ChannelType.GuildCategory ? 1 : 0) - (c.type === ChannelType.GuildCategory ? 1 : 0)) as any[];
    const roles = b.roles.map(id => guild.roles.cache.get(id)).filter(Boolean) as Role[];
    const job = startJob(guild.id, 'template-undo', '템플릿 되돌리기', chans.length + roles.length);
    setBackup(guild.id, 'template', undefined);
    void (async () => {
        for (const c of chans) await step(job, c.name, () => c.delete('민쭌봇 서버 템플릿 되돌리기'));
        for (const r of roles) await step(job, r.name, () => r.delete('민쭌봇 서버 템플릿 되돌리기'));
        finish(guild.id, job);
    })();
    return { total: chans.length + roles.length };
}

/** 화면·명령어에서 고를 수 있는 목록 */
export function decorCatalog() {
    const pick = (l: NameStyle[]) => l.map(s => ({ id: s.id, label: s.label }));
    return {
        channelStyles: pick(CHANNEL_STYLES), categoryStyles: pick(CATEGORY_STYLES), roleNameStyles: pick(ROLE_NAME_STYLES),
        palettes: PALETTES.map(p => ({ id: p.id, label: p.label, preview: p.stops.length ? paletteColors(p.id, 5) : [] })),
        emojiThemes: EMOJI_THEMES.map(t => ({ id: t.id, label: t.label })), presets: EMBED_PRESETS.map(p => ({ id: p.id, label: p.label, color: p.color, divider: p.divider, bullet: p.bullet, numbered: p.numbered })), rebuildConfirm: REBUILD_CONFIRM, wipeConfirm: WIPE_CONFIRM, freshConfirm: FRESH_CONFIRM,
        embedKinds: EMBED_KINDS.map(k => ({ id: k.id, label: k.label, title: k.title, intro: k.intro, lines: k.lines, footer: k.footer, numbered: k.numbered })),
        dividers: DIVIDERS.map(d => ({ id: d.id, label: d.label, text: d.text })), bullets: BULLETS.map(b => ({ id: b.id, label: b.label })),
        templates: TEMPLATES.map(t => ({ id: t.id, label: t.label, description: t.description })),
        numberStyles: NUMBER_STYLES.map(n => ({ id: n.id, label: n.label })), topicStyles: TOPIC_STYLES.map(t => ({ id: t.id, label: t.label })), topicSources: TOPIC_SOURCES,
        warning: DECOR_WARNING, loadLimits: { ok: 20, many: 50 },
    };
}

/** 봇이 서버에서 나가면 그 서버의 데이터를 지워요. */
cleanOnLeave(id => { const d = load(); return dropKey(d.guilds, id) && (save(d), true); });
