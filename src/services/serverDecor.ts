import fs from 'node:fs';
import path from 'node:path';
import { ChannelType, EmbedBuilder, PermissionFlagsBits, type Guild, type GuildBasedChannel, type Role } from 'discord.js';

// 서버 꾸미기: 채널·카테고리 이름 한 번에 꾸미기, 역할 색상·이름 정리, 규칙·공지 꾸밈 메시지, 서버 템플릿.
// 디스코드 명령어(/꾸미기)와 웹 대시보드(서버 꾸미기 화면)가 이 파일의 같은 함수를 씁니다.
// 바꾸기 전 이름·색상은 data/decor.json에 남겨서 마지막 작업을 되돌릴 수 있어요.

export const DECOR_COLOR = 0xB9A3E3;

// ── 이름 꾸밈 스타일 ──────────────────────────────────────────
type Fmt = (emoji: string, name: string) => string;
export interface NameStyle { id: string; label: string; fmt: Fmt }

export const CHANNEL_STYLES: NameStyle[] = [
    { id: 'bar', label: '🎮︱이름', fmt: (e, n) => `${e}︱${n}` },
    { id: 'dot', label: '🎮・이름', fmt: (e, n) => `${e}・${n}` },
    { id: 'bracket', label: '「🎮」이름', fmt: (e, n) => `「${e}」${n}` },
    { id: 'ribbon', label: '꒰🎮꒱이름', fmt: (e, n) => `꒰${e}꒱${n}` },
    { id: 'dash', label: '┊🎮┊이름', fmt: (e, n) => `┊${e}┊${n}` },
    { id: 'emoji', label: '🎮 이름', fmt: (e, n) => `${e} ${n}` },
    { id: 'plain', label: '꾸밈 지우기', fmt: (_e, n) => n },
    { id: 'keep', label: '그대로 두기', fmt: () => '' },
];
export const CATEGORY_STYLES: NameStyle[] = [
    { id: 'line', label: '━━ 💜 이름 ━━', fmt: (e, n) => `━━ ${e} ${n} ━━` },
    { id: 'star', label: '✦ 💜 이름 ✦', fmt: (e, n) => `✦ ${e} ${n} ✦` },
    { id: 'sparkle', label: '˚₊‧ 💜 이름 ‧₊˚', fmt: (e, n) => `˚₊‧ ${e} ${n} ‧₊˚` },
    { id: 'box', label: '【 💜 이름 】', fmt: (e, n) => `【 ${e} ${n} 】` },
    { id: 'arch', label: '╭・💜 이름・╮', fmt: (e, n) => `╭・${e} ${n}・╮` },
    { id: 'emoji', label: '💜 이름', fmt: (e, n) => `${e} ${n}` },
    { id: 'plain', label: '꾸밈 지우기', fmt: (_e, n) => n },
    { id: 'keep', label: '그대로 두기', fmt: () => '' },
];
export const ROLE_NAME_STYLES: NameStyle[] = [
    { id: 'keep', label: '그대로 두기', fmt: () => '' },
    { id: 'star', label: '✦ 이름', fmt: (_e, n) => `✦ ${n}` },
    { id: 'ribbon', label: '꒰ 이름 ꒱', fmt: (_e, n) => `꒰ ${n} ꒱` },
    { id: 'dot', label: '・이름', fmt: (_e, n) => `・${n}` },
    { id: 'flower', label: '❀ 이름', fmt: (_e, n) => `❀ ${n}` },
    { id: 'box', label: '【이름】', fmt: (_e, n) => `【${n}】` },
    { id: 'plain', label: '꾸밈 지우기', fmt: (_e, n) => n },
];

// 꾸밈에 쓰는 테두리·구분 기호. 다시 꾸밀 때 겹치지 않게 이 글자들은 지우고 원래 이름만 남겨요.
const FRAME = /[━─═┅┄【】「」『』〔〕꒰꒱˚₊‧✦✧⋆・･︱┊┆│|╭╮╰╯⟡❀✿♡♥❥➤▸▹►»«·•∙◦]/gu;
const EMOJI = /(\p{Regional_Indicator}{2}|[#*0-9]️?⃣|\p{Extended_Pictographic}(️|\p{Emoji_Modifier})?(‍\p{Extended_Pictographic}(️|\p{Emoji_Modifier})?)*)/u;

/** 이름 맨 앞쪽(꾸밈 안)에 이미 있는 이모지. 없으면 undefined */
export function existingEmoji(name: string) {
    const m = name.match(EMOJI);
    if (!m || m.index === undefined) return undefined;
    // 이름 한가운데 있는 이모지는 이름의 일부로 봐요. 앞쪽 꾸밈(기호·공백) 뒤에 바로 오면 꾸밈 이모지예요.
    const before = name.slice(0, m.index).replace(FRAME, '').trim();
    return before === '' ? m[0] : undefined;
}

/** 꾸밈을 지운 원래 이름. keepEmoji면 이름 안의 이모지는 남겨요(역할용). */
export function baseName(name: string, keepEmoji = false) {
    let s = name;
    if (!keepEmoji) { const e = existingEmoji(s); if (e) s = s.replace(e, ' '); }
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

/** 이름 하나를 스타일대로 꾸며요. 'keep'이면 그대로 돌려줘요. */
export function decorateName(name: string, kind: DecorKind, styleId: string, emojiOverride?: string) {
    const styles = kind === 'category' ? CATEGORY_STYLES : CHANNEL_STYLES;
    const style = styles.find(s => s.id === styleId);
    if (!style) throw new Error('알 수 없는 꾸밈 스타일이에요.');
    if (style.id === 'keep') return name;
    const base = baseName(name);
    const emoji = emojiOverride || existingEmoji(name) || emojiFor(base, kind);
    const out = cut(style.fmt(emoji, base));
    return kind === 'text' || kind === 'forum' ? textChannelName(out) : out;
}

// ── 역할 색상 ───────────────────────────────────────────────
export interface Palette { id: string; label: string; stops: string[] }
export const PALETTES: Palette[] = [
    { id: 'lavender', label: '라벤더', stops: ['#7E5BC4', '#9B7FD9', '#B9A3E3', '#D4C4F7', '#ECE4FD'] },
    { id: 'pastel', label: '파스텔 무지개', stops: ['#FFB3C1', '#FFD6A5', '#FDFFB6', '#CAFFBF', '#9BF6FF', '#A0C4FF', '#BDB2FF'] },
    { id: 'peach', label: '복숭아', stops: ['#E5677F', '#F48FA2', '#F7B2BD', '#FBD3D9', '#FFEFF1'] },
    { id: 'mint', label: '민트', stops: ['#2BA889', '#5CCAA8', '#8EE1C6', '#C2F2E2'] },
    { id: 'sky', label: '하늘', stops: ['#3D7BD9', '#6B9DEB', '#9CC1F5', '#CDE2FC'] },
    { id: 'mono', label: '모노', stops: ['#F2F2F2', '#C8C8D0', '#9A9AA6', '#6E6E7A'] },
    { id: 'keep', label: '색상 그대로', stops: [] },
];
const hex = (n: number) => n.toString(16).padStart(2, '0');
function mix(a: string, b: string, t: number) {
    const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
    return '#' + [0, 1, 2].map(i => hex(Math.round(p(a, i) + (p(b, i) - p(a, i)) * t))).join('').toUpperCase();
}
/** 위 역할부터 아래 역할까지 팔레트를 고르게 나눠 색을 정해요. */
export function paletteColors(paletteId: string, count: number): string[] {
    const p = PALETTES.find(x => x.id === paletteId);
    if (!p) throw new Error('알 수 없는 색상 팔레트예요.');
    if (!p.stops.length || count <= 0) return [];
    if (count === 1) return [p.stops[0]];
    const s = p.stops;
    return Array.from({ length: count }, (_, i) => {
        const pos = (i / (count - 1)) * (s.length - 1), k = Math.min(Math.floor(pos), s.length - 2);
        return mix(s[k], s[k + 1], pos - k);
    });
}
export function decorateRoleName(name: string, styleId: string) {
    const style = ROLE_NAME_STYLES.find(s => s.id === styleId);
    if (!style) throw new Error('알 수 없는 역할 이름 스타일이에요.');
    if (style.id === 'keep') return name;
    return cut(style.fmt('', baseName(name, true)));
}

// ── 꾸밈 메시지 (규칙·공지·역할 안내 등) ─────────────────────────
export interface EmbedKind { id: string; label: string; title: string; intro: string; lines: string[]; footer: string; numbered: boolean }
export const EMBED_KINDS: EmbedKind[] = [
    { id: 'rules', label: '서버 규칙', title: '📜 서버 규칙', intro: '모두가 즐겁게 지낼 수 있도록 아래 규칙을 지켜 주세요.', numbered: true, footer: '규칙을 어기면 경고나 타임아웃을 받을 수 있어요.',
        lines: ['서로 존중하고 반말·욕설·비하 발언은 하지 않아요.', '도배, 광고, 무단 홍보는 금지예요.', '개인 정보(사진·연락처 등)를 함부로 올리지 않아요.', '정치·종교 등 분쟁이 생기기 쉬운 이야기는 피해요.', '채널 주제에 맞게 이야기해요.', '운영진의 안내에 따라 주세요.'] },
    { id: 'notice', label: '공지', title: '📢 공지', intro: '새 소식을 알려 드려요.', numbered: false, footer: '궁금한 점은 운영진에게 물어봐 주세요.', lines: ['여기에 공지 내용을 적어 주세요.'] },
    { id: 'welcome', label: '환영·서버 안내', title: '👋 어서 와요!', intro: '서버에 오신 걸 환영해요. 처음이라면 아래 순서대로 둘러보세요.', numbered: true, footer: '즐거운 시간 보내세요 💜',
        lines: ['규칙 채널에서 규칙을 읽어요.', '역할 선택 채널에서 원하는 역할을 받아요.', '자기소개 채널에 인사를 남겨요.', '잡담 채널에서 편하게 이야기해요.'] },
    { id: 'roles', label: '역할 안내', title: '🎭 역할 안내', intro: '서버의 역할과 받는 방법이에요.', numbered: false, footer: '역할은 역할 선택 채널에서 받을 수 있어요.',
        lines: ['🛡️ 운영진 · 서버를 관리해요', '🎮 게이머 · 같이 게임할 사람', '🎵 음악 · 음악 알림을 받아요', '🌱 새싹 · 새로 온 멤버'] },
    { id: 'info', label: '서버 소개', title: '💜 서버 소개', intro: '우리 서버는 이런 곳이에요.', numbered: false, footer: '모모와 함께해요',
        lines: ['💬 편하게 이야기하는 친목 서버예요.', '🎮 같이 게임할 사람을 모집할 수 있어요.', '🔊 음성 채널에서 TTS와 음악을 쓸 수 있어요.'] },
];
export const DIVIDERS: { id: string; label: string; text: string }[] = [
    { id: 'line', label: '━━━━━━', text: '━━━━━━━━━━━━━━━━━━' },
    { id: 'sparkle', label: '˚₊‧꒰ა ♡ ໒꒱‧₊˚', text: '˚₊‧꒰ა ♡ ໒꒱ ‧₊˚' },
    { id: 'dots', label: '・・・・', text: '・・・・・・・・・・・・' },
    { id: 'stars', label: '✦ ✧ ✦', text: '✦ ─────── ✧ ─────── ✦' },
    { id: 'none', label: '구분선 없음', text: '' },
];
export const BULLETS: { id: string; label: string; fmt: (i: number) => string }[] = [
    { id: 'code', label: '`01`', fmt: i => `\`${String(i + 1).padStart(2, '0')}\`` },
    { id: 'circle', label: '①', fmt: i => '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳'[i] ?? `${i + 1}.` },
    { id: 'heart', label: '💜', fmt: () => '💜' },
    { id: 'star', label: '✦', fmt: () => '✦' },
    { id: 'dot', label: '・', fmt: () => '・' },
    { id: 'none', label: '기호 없음', fmt: () => '' },
];

export interface EmbedInput { kind?: string; title?: string; intro?: string; lines?: string[] | string; footer?: string; color?: string; divider?: string; bullet?: string; image?: string }

/** 입력을 확인하고 정리해요. 비운 칸은 종류의 기본 문구를 써요. */
export function normalizeEmbed(input: EmbedInput) {
    const kind = EMBED_KINDS.find(k => k.id === (input.kind || 'rules'));
    if (!kind) throw new Error('알 수 없는 메시지 종류예요.');
    const str = (v: unknown, max: number, what: string, def: string) => {
        if (v === undefined || v === null) return def;
        if (typeof v !== 'string') throw new Error(`${what}을(를) 확인해 주세요.`);
        if (v.length > max) throw new Error(`${what}은(는) ${max}자까지 쓸 수 있어요.`);
        return v.trim();
    };
    const rawLines = input.lines === undefined ? kind.lines : Array.isArray(input.lines) ? input.lines : String(input.lines).split('\n');
    const lines = rawLines.map(l => String(l).trim()).filter(Boolean);
    if (lines.length > 25) throw new Error('항목은 25개까지 쓸 수 있어요.');
    const color = input.color && /^#?[0-9a-f]{6}$/i.test(input.color) ? parseInt(input.color.replace('#', ''), 16) : DECOR_COLOR;
    const divider = DIVIDERS.find(d => d.id === (input.divider || 'line'));
    const bullet = BULLETS.find(b => b.id === (input.bullet || (kind.numbered ? 'code' : 'heart')));
    if (!divider) throw new Error('알 수 없는 구분선이에요.');
    if (!bullet) throw new Error('알 수 없는 항목 기호예요.');
    const image = input.image ? String(input.image).trim() : '';
    if (image && !/^https:\/\/\S{4,500}$/.test(image)) throw new Error('이미지 주소는 https:// 로 시작해야 해요.');
    const title = str(input.title, 256, '제목', kind.title);
    if (!title) throw new Error('제목을 적어 주세요.');
    return { kind: kind.id, title, intro: str(input.intro, 1000, '머리말', kind.intro), lines, footer: str(input.footer, 200, '꼬리말', kind.footer), color, divider: divider.text, bullet, image };
}

export function decorEmbed(input: EmbedInput) {
    const n = normalizeEmbed(input);
    // 역할 안내처럼 이미 이모지로 시작하는 줄은 기호를 따로 붙이지 않아요.
    const body = n.lines.map((l, i) => { const b = n.bullet.fmt(i); return b && !(n.bullet.id === 'heart' && existingEmoji(l)) ? `${b} ${l}` : l; }).join('\n\n');
    const parts = [n.intro, n.divider, body, n.divider].filter(Boolean);
    const desc = parts.join('\n\n');
    if (desc.length > 4000) throw new Error('내용이 너무 길어요. 4000자 안으로 줄여 주세요.');
    const e = new EmbedBuilder().setColor(n.color).setTitle(n.title).setDescription(desc);
    if (n.footer) e.setFooter({ text: n.footer });
    if (n.image) e.setImage(n.image);
    return e;
}

// ── 서버 템플릿 ─────────────────────────────────────────────
export interface TplChannel { name: string; type: 'text' | 'voice'; emoji?: string; topic?: string }
export interface TplCategory { name: string; emoji?: string; channels: TplChannel[] }
export interface TplRole { name: string; color: string; hoist?: boolean }
export interface ServerTemplate { id: string; label: string; description: string; roles: TplRole[]; categories: TplCategory[]; rulesChannel?: string }

const T = (name: string, emoji?: string, topic?: string): TplChannel => ({ name, type: 'text', emoji, topic });
const V = (name: string, emoji?: string): TplChannel => ({ name, type: 'voice', emoji });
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
];

export interface DecorOpts { channelStyle?: string; categoryStyle?: string }

const norm = (s: string) => baseName(s).toLowerCase().replace(/[\s\-_]+/g, '');

/** 템플릿을 적용하면 만들어질 것과 이미 있는 것을 알려 줘요. */
export function templatePlan(guild: Guild, templateId: string, opts: DecorOpts = {}) {
    const tpl = TEMPLATES.find(t => t.id === templateId);
    if (!tpl) throw new Error('알 수 없는 템플릿이에요.');
    const cs = opts.channelStyle || 'bar', ks = opts.categoryStyle || 'line';
    const all = [...guild.channels.cache.values()];
    const roles = [...guild.roles.cache.values()];
    const categories = tpl.categories.map(cat => {
        const existing = all.find(c => c.type === ChannelType.GuildCategory && norm(c.name) === norm(cat.name));
        const name = decorateName(cat.name, 'category', ks, cat.emoji);
        return {
            name, existingId: existing?.id ?? null,
            channels: cat.channels.map(ch => {
                const type = ch.type === 'voice' ? ChannelType.GuildVoice : ChannelType.GuildText;
                const found = all.find(c => (ch.type === 'voice' ? c.type === ChannelType.GuildVoice : c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement) && norm(c.name) === norm(ch.name));
                return { name: decorateName(ch.name, ch.type, cs, ch.emoji), type: ch.type, channelType: type, topic: ch.topic, base: ch.name, existingId: found?.id ?? null };
            }),
        };
    });
    const rolePlan = tpl.roles.map(r => ({ name: r.name, color: r.color, hoist: !!r.hoist, existingId: roles.find(x => norm(x.name) === norm(r.name))?.id ?? null }));
    const create = { roles: rolePlan.filter(r => !r.existingId).length, categories: categories.filter(c => !c.existingId).length, channels: categories.reduce((n, c) => n + c.channels.filter(x => !x.existingId).length, 0) };
    return { id: tpl.id, label: tpl.label, description: tpl.description, rulesChannel: tpl.rulesChannel, roles: rolePlan, categories, create };
}

// ── 저장 (되돌리기용) ───────────────────────────────────────
type Backup = { at: number; by?: string };
type ChannelBackup = Backup & { names: Record<string, string> };
type RoleBackup = Backup & { roles: Record<string, { name: string; color: number }> };
type TemplateBackup = Backup & { template: string; channels: string[]; roles: string[] };
type GuildDecor = { channels?: ChannelBackup; roles?: RoleBackup; template?: TemplateBackup };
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
export function backups(guildId: string) {
    const g = load().guilds[guildId] || {};
    return {
        channels: g.channels ? { at: g.channels.at, count: Object.keys(g.channels.names).length } : null,
        roles: g.roles ? { at: g.roles.at, count: Object.keys(g.roles.roles).length } : null,
        template: g.template ? { at: g.template.at, template: g.template.template, count: g.template.channels.length + g.template.roles.length } : null,
    };
}

// ── 진행 상황 (여러 개를 바꾸는 작업은 디스코드 속도 제한 때문에 시간이 걸려요) ──
export interface DecorJob { kind: string; label: string; total: number; done: number; failed: number; running: boolean; startedAt: number; endedAt?: number; errors: string[] }
const jobs = new Map<string, DecorJob>();
export const decorJob = (guildId: string) => jobs.get(guildId) ?? null;

function startJob(guildId: string, kind: string, label: string, total: number) {
    const cur = jobs.get(guildId);
    if (cur?.running) throw new Error(`이미 "${cur.label}" 작업이 진행 중이에요. 끝나면 다시 해 주세요.`);
    const job: DecorJob = { kind, label, total, done: 0, failed: 0, running: true, startedAt: Date.now(), errors: [] };
    jobs.set(guildId, job);
    return job;
}
const TIMEOUT = 20_000;
async function step(job: DecorJob, what: string, fn: () => Promise<unknown>) {
    try {
        let timer: NodeJS.Timeout | undefined;
        await Promise.race([fn(), new Promise((_, rej) => { timer = setTimeout(() => rej(Object.assign(new Error('timeout'), { slow: true })), TIMEOUT); })]).finally(() => clearTimeout(timer));
        job.done++;
    } catch (e: any) {
        job.failed++;
        if (job.errors.length < 10) job.errors.push(e?.slow ? `${what}: 디스코드 속도 제한으로 늦어지고 있어요. 잠시 뒤 바뀔 수 있어요.` : `${what}: ${e?.code === 50013 ? '봇 권한이 부족해요' : '바꾸지 못했어요'}`);
    }
}

async function needPerm(guild: Guild, perm: bigint, what: string) {
    const me = guild.members.me ?? await guild.members.fetchMe();
    if (!me.permissions.has(perm)) throw new Error(`봇에 ${what} 권한이 필요해요. 디스코드 서버 설정 > 역할에서 모모 역할에 ${what} 권한을 켜 주세요.`);
    return me;
}

// ── 채널 이름 꾸미기 ────────────────────────────────────────
export interface ChannelPreview { id: string; kind: DecorKind; parentId: string | null; before: string; after: string; changed: boolean }

export function channelPreview(guild: Guild, opts: DecorOpts & { categoryIds?: string[] }) {
    const cs = opts.channelStyle || 'bar', ks = opts.categoryStyle || 'line';
    const only = opts.categoryIds?.length ? new Set(opts.categoryIds) : null;
    const list = [...guild.channels.cache.values()]
        .filter((c): c is GuildBasedChannel & { name: string } => !c.isThread() && kindOf(c.type) !== null)
        .filter(c => !only || only.has(c.id) || (c.parentId && only.has(c.parentId)))
        .sort((a: any, b: any) => {
            // 디스코드 목록 순서: 카테고리 순서 → 그 안의 채널 순서
            const pa = a.type === ChannelType.GuildCategory ? a : guild.channels.cache.get(a.parentId) as any;
            const pb = b.type === ChannelType.GuildCategory ? b : guild.channels.cache.get(b.parentId) as any;
            const ka = pa ? pa.rawPosition : -1, kb = pb ? pb.rawPosition : -1;
            if (ka !== kb) return ka - kb;
            if ((a.type === ChannelType.GuildCategory) !== (b.type === ChannelType.GuildCategory)) return a.type === ChannelType.GuildCategory ? -1 : 1;
            const va = kindOf(a.type) === 'voice' || kindOf(a.type) === 'stage' ? 1 : 0, vb = kindOf(b.type) === 'voice' || kindOf(b.type) === 'stage' ? 1 : 0;
            return va - vb || a.rawPosition - b.rawPosition;
        });
    return list.map(c => {
        const kind = kindOf(c.type)!;
        const after = decorateName(c.name, kind, kind === 'category' ? ks : cs);
        return { id: c.id, kind, parentId: c.parentId ?? null, before: c.name, after, changed: after !== c.name } as ChannelPreview;
    });
}

export async function applyChannelDecor(guild: Guild, opts: DecorOpts & { categoryIds?: string[] }, by?: string) {
    await needPerm(guild, PermissionFlagsBits.ManageChannels, '채널 관리');
    const rows = channelPreview(guild, opts).filter(r => r.changed);
    if (!rows.length) throw new Error('바뀌는 이름이 없어요. 이미 이 스타일로 꾸며져 있어요.');
    const job = startJob(guild.id, 'channels', '채널 이름 꾸미기', rows.length);
    setBackup(guild.id, 'channels', { at: Date.now(), by, names: Object.fromEntries(rows.map(r => [r.id, r.before])) });
    void (async () => {
        for (const r of rows) {
            const ch = guild.channels.cache.get(r.id) as any;
            if (!ch?.setName) { job.failed++; continue; }
            await step(job, r.before, () => ch.setName(r.after, '모모 서버 꾸미기'));
        }
        job.running = false; job.endedAt = Date.now();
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
        for (const [id, name] of rows) { const ch = guild.channels.cache.get(id) as any; await step(job, name, () => ch.setName(name, '모모 서버 꾸미기 되돌리기')); }
        job.running = false; job.endedAt = Date.now();
    })();
    return { total: rows.length };
}

// ── 역할 정리 ───────────────────────────────────────────────
export interface RolePreview { id: string; before: string; after: string; colorBefore: string; colorAfter: string; changed: boolean; editable: boolean }

/** 꾸밀 수 있는 역할: @everyone·봇 연동 역할·봇보다 높은 역할은 빼요. */
function editableRoles(guild: Guild) {
    const top = guild.members.me?.roles.highest.position ?? 0;
    return [...guild.roles.cache.values()].filter(r => r.id !== guild.id).sort((a, b) => b.position - a.position)
        .map(r => ({ role: r, editable: !r.managed && r.position < top }));
}
const roleHex = (r: Role) => (r as any).hexColor as string || '#000000';

export function rolePreview(guild: Guild, opts: { palette?: string; nameStyle?: string; roleIds?: string[] }) {
    const only = opts.roleIds?.length ? new Set(opts.roleIds) : null;
    const all = editableRoles(guild);
    const targets = all.filter(x => x.editable && (!only || only.has(x.role.id)));
    const colors = paletteColors(opts.palette || 'lavender', targets.length);
    const colorOf = new Map(targets.map((x, i) => [x.role.id, colors[i]]));
    return all.map(({ role, editable }) => {
        const picked = editable && (!only || only.has(role.id));
        const after = picked ? decorateRoleName(role.name, opts.nameStyle || 'keep') : role.name;
        const cb = roleHex(role).toUpperCase(), ca = picked ? (colorOf.get(role.id) || cb).toUpperCase() : cb;
        return { id: role.id, before: role.name, after, colorBefore: cb, colorAfter: ca, changed: picked && (after !== role.name || ca !== cb), editable } as RolePreview;
    });
}

export async function applyRoleDecor(guild: Guild, opts: { palette?: string; nameStyle?: string; roleIds?: string[] }, by?: string) {
    await needPerm(guild, PermissionFlagsBits.ManageRoles, '역할 관리');
    const rows = rolePreview(guild, opts).filter(r => r.changed);
    if (!rows.length) throw new Error('바뀌는 역할이 없어요.');
    const job = startJob(guild.id, 'roles', '역할 색상·이름 정리', rows.length);
    setBackup(guild.id, 'roles', { at: Date.now(), by, roles: Object.fromEntries(rows.map(r => [r.id, { name: r.before, color: parseInt(r.colorBefore.slice(1), 16) }])) });
    void (async () => {
        for (const r of rows) {
            const role = guild.roles.cache.get(r.id);
            if (!role) { job.failed++; continue; }
            await step(job, r.before, () => role.edit({ name: r.after, colors: { primaryColor: parseInt(r.colorAfter.slice(1), 16) }, reason: '모모 서버 꾸미기' }));
        }
        job.running = false; job.endedAt = Date.now();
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
        for (const [id, v] of rows) { const role = guild.roles.cache.get(id)!; await step(job, v.name, () => role.edit({ name: v.name, colors: { primaryColor: v.color }, reason: '모모 서버 꾸미기 되돌리기' })); }
        job.running = false; job.endedAt = Date.now();
    })();
    return { total: rows.length };
}

// ── 템플릿 적용 ─────────────────────────────────────────────
export async function applyTemplate(guild: Guild, templateId: string, opts: DecorOpts & { postRules?: boolean } = {}, by?: string) {
    await needPerm(guild, PermissionFlagsBits.ManageChannels, '채널 관리');
    await needPerm(guild, PermissionFlagsBits.ManageRoles, '역할 관리');
    const plan = templatePlan(guild, templateId, opts);
    const total = plan.create.roles + plan.create.categories + plan.create.channels;
    if (!total) throw new Error('이 템플릿의 채널과 역할이 이미 모두 있어요.');
    const job = startJob(guild.id, 'template', `템플릿 적용 · ${plan.label}`, total);
    const created: TemplateBackup = { at: Date.now(), by, template: plan.id, channels: [], roles: [] };
    const saveCreated = () => setBackup(guild.id, 'template', created);
    saveCreated();
    void (async () => {
        // 역할은 템플릿 순서대로 위에서부터 보이게, 아래 것부터 만들어요.
        for (const r of [...plan.roles].reverse()) {
            if (r.existingId) continue;
            await step(job, `역할 ${r.name}`, async () => { const role = await guild.roles.create({ name: r.name, colors: { primaryColor: parseInt(r.color.slice(1), 16) }, hoist: r.hoist, mentionable: true, reason: '모모 서버 템플릿' }); created.roles.push(role.id); saveCreated(); });
        }
        let rulesChannel: any = null;
        for (const cat of plan.categories) {
            let parentId = cat.existingId;
            if (!parentId) {
                await step(job, `카테고리 ${cat.name}`, async () => { const c = await guild.channels.create({ name: cat.name, type: ChannelType.GuildCategory, reason: '모모 서버 템플릿' }); parentId = c.id; created.channels.push(c.id); saveCreated(); });
            }
            for (const ch of cat.channels) {
                if (ch.existingId) continue;
                await step(job, ch.name, async () => {
                    const c = await guild.channels.create({ name: ch.name, type: ch.channelType as ChannelType.GuildText | ChannelType.GuildVoice, parent: parentId ?? undefined, topic: ch.type === 'text' ? ch.topic : undefined, reason: '모모 서버 템플릿' });
                    created.channels.push(c.id); saveCreated();
                    if (plan.rulesChannel && ch.base === plan.rulesChannel) rulesChannel = c;
                });
            }
        }
        if (opts.postRules !== false && rulesChannel?.send) await rulesChannel.send({ embeds: [decorEmbed({ kind: 'rules' })] }).catch(() => {});
        job.running = false; job.endedAt = Date.now();
    })();
    return { total, plan };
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
        for (const c of chans) await step(job, c.name, () => c.delete('모모 서버 템플릿 되돌리기'));
        for (const r of roles) await step(job, r.name, () => r.delete('모모 서버 템플릿 되돌리기'));
        job.running = false; job.endedAt = Date.now();
    })();
    return { total: chans.length + roles.length };
}

/** 화면·명령어에서 고를 수 있는 목록 */
export function decorCatalog() {
    const pick = (l: NameStyle[]) => l.map(s => ({ id: s.id, label: s.label }));
    return {
        channelStyles: pick(CHANNEL_STYLES), categoryStyles: pick(CATEGORY_STYLES), roleNameStyles: pick(ROLE_NAME_STYLES),
        palettes: PALETTES.map(p => ({ id: p.id, label: p.label, preview: paletteColors(p.id, 5) })),
        embedKinds: EMBED_KINDS.map(k => ({ id: k.id, label: k.label, title: k.title, intro: k.intro, lines: k.lines, footer: k.footer, numbered: k.numbered })),
        dividers: DIVIDERS.map(d => ({ id: d.id, label: d.label, text: d.text })), bullets: BULLETS.map(b => ({ id: b.id, label: b.label })),
        templates: TEMPLATES.map(t => ({ id: t.id, label: t.label, description: t.description })),
    };
}
