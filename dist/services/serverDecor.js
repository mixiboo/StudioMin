"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.REBUILD_CONFIRM = exports.decorJob = exports.TEMPLATES = exports.EMBED_PRESETS = exports.BULLETS = exports.DIVIDERS = exports.EMBED_KINDS = exports.PALETTES = exports.textChannelName = exports.EMOJI_THEMES = exports.ROLE_NAME_STYLES = exports.CATEGORY_STYLES = exports.CHANNEL_STYLES = exports.DECOR_COLOR = void 0;
exports.existingEmoji = existingEmoji;
exports.baseName = baseName;
exports.emojiFor = emojiFor;
exports.kindOf = kindOf;
exports.checkPattern = checkPattern;
exports.decorateName = decorateName;
exports.checkColors = checkColors;
exports.paletteColors = paletteColors;
exports.decorateRoleName = decorateRoleName;
exports.normalizeEmbed = normalizeEmbed;
exports.decorEmbed = decorEmbed;
exports.templatePlan = templatePlan;
exports.backups = backups;
exports.channelPreview = channelPreview;
exports.applyChannelDecor = applyChannelDecor;
exports.undoChannelDecor = undoChannelDecor;
exports.rolePreview = rolePreview;
exports.applyRoleDecor = applyRoleDecor;
exports.undoRoleDecor = undoRoleDecor;
exports.roleListText = roleListText;
exports.roleRebuildPlan = roleRebuildPlan;
exports.rebuildRoles = rebuildRoles;
exports.channelStructureText = channelStructureText;
exports.templateStructureText = templateStructureText;
exports.channelRebuildPlan = channelRebuildPlan;
exports.rebuildChannels = rebuildChannels;
exports.applyTemplate = applyTemplate;
exports.undoTemplate = undoTemplate;
exports.decorCatalog = decorCatalog;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const discord_js_1 = require("discord.js");
exports.DECOR_COLOR = 0xB9A3E3;
exports.CHANNEL_STYLES = [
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
    { id: 'emoji', label: '🎮 이름', fmt: (e, n) => `${e} ${n}` },
    { id: 'custom', label: '직접 만들기', fmt: (e, n) => `${e}${n}` },
    { id: 'plain', label: '꾸밈 지우기', fmt: (_e, n) => n },
    { id: 'keep', label: '그대로 두기', fmt: () => '' },
];
exports.CATEGORY_STYLES = [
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
    { id: 'emoji', label: '💜 이름', fmt: (e, n) => `${e} ${n}` },
    { id: 'custom', label: '직접 만들기', fmt: (e, n) => `${e} ${n}` },
    { id: 'plain', label: '꾸밈 지우기', fmt: (_e, n) => n },
    { id: 'keep', label: '그대로 두기', fmt: () => '' },
];
exports.ROLE_NAME_STYLES = [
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
    { id: 'custom', label: '직접 만들기', fmt: (_e, n) => n },
    { id: 'plain', label: '꾸밈 지우기', fmt: (_e, n) => n },
];
exports.EMOJI_THEMES = [
    { id: 'auto', label: '이름에 맞춰 자동', set: [] },
    { id: 'heart', label: '하트 💜💗💙', set: ['💜', '💗', '💙', '💚', '💛', '🧡', '🤍'] },
    { id: 'flower', label: '꽃 🌸🌷🌼', set: ['🌸', '🌷', '🌼', '🌻', '🌹', '💐', '🪻'] },
    { id: 'star', label: '별 ⭐🌟✨', set: ['⭐', '🌟', '✨', '💫', '🌠'] },
    { id: 'night', label: '밤하늘 🌙🪐☁️', set: ['🌙', '🪐', '☁️', '🌌', '⭐', '🌠'] },
    { id: 'fruit', label: '과일 🍑🍓🍋', set: ['🍑', '🍓', '🍋', '🍇', '🍒', '🍏', '🫐'] },
    { id: 'animal', label: '동물 🐰🐻🐱', set: ['🐰', '🐻', '🐱', '🐶', '🐥', '🦊', '🐼'] },
    { id: 'sweet', label: '디저트 🍰🧁🍩', set: ['🍰', '🧁', '🍩', '🍪', '🍮', '🍭', '🍬'] },
    { id: 'none', label: '이모지 없이', set: [] },
];
const FRAME = /[━─═┅┄【】「」『』〔〕꒰꒱˚₊‧✦✧⋆・･ﾟ︱┊┆│┃|╭╮╰╯⟡⊹❀✿♡♥❥➤▸▹►»«·•∙◦ʚɞ☾☽⁺˖♛〰𓆩𓆪]/gu;
const EMOJI = /(\p{Regional_Indicator}{2}|[#*0-9]️?⃣|\p{Extended_Pictographic}(️|\p{Emoji_Modifier})?(‍\p{Extended_Pictographic}(️|\p{Emoji_Modifier})?)*)/u;
function existingEmoji(name) {
    const m = name.match(EMOJI);
    if (!m || m.index === undefined)
        return undefined;
    const before = name.slice(0, m.index).replace(FRAME, '').trim();
    return before === '' ? m[0] : undefined;
}
function baseName(name, keepEmoji = false, extra = []) {
    let s = name;
    for (const x of extra.filter(Boolean)) {
        if (s.startsWith(x))
            s = s.slice(x.length);
        if (s.endsWith(x))
            s = s.slice(0, -x.length);
    }
    if (!keepEmoji) {
        const e = existingEmoji(s);
        if (e)
            s = s.replace(e, ' ');
    }
    s = s.replace(FRAME, ' ').replace(/\s+/g, ' ').trim().replace(/^[-_\s]+|[-_\s]+$/g, '');
    return s || name.trim();
}
const KEYWORDS = [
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
function emojiFor(name, kind) {
    for (const [re, e] of KEYWORDS)
        if (re.test(name))
            return e;
    return kind === 'voice' || kind === 'stage' ? '🔊' : kind === 'category' ? '💜' : kind === 'forum' ? '🗂️' : '💬';
}
const textChannelName = (s) => s.toLowerCase().replace(/\s+/g, '-').replace(/-{2,}/g, '-').slice(0, 100);
exports.textChannelName = textChannelName;
const cut = (s) => [...s].slice(0, 100).join('');
function kindOf(type) {
    if (type === discord_js_1.ChannelType.GuildCategory)
        return 'category';
    if (type === discord_js_1.ChannelType.GuildText || type === discord_js_1.ChannelType.GuildAnnouncement)
        return 'text';
    if (type === discord_js_1.ChannelType.GuildVoice)
        return 'voice';
    if (type === discord_js_1.ChannelType.GuildStageVoice)
        return 'stage';
    if (type === discord_js_1.ChannelType.GuildForum || type === discord_js_1.ChannelType.GuildMedia)
        return 'forum';
    return null;
}
function checkPattern(pattern, what) {
    if (typeof pattern !== 'string' || !pattern.includes('{이름}'))
        throw new Error(`${what}에는 {이름}이 들어가야 해요. 예: {이모지}┃{이름}`);
    if ([...pattern].length > 40)
        throw new Error(`${what}은(는) 40자까지 쓸 수 있어요.`);
    return pattern;
}
const patternParts = (p) => (p ? p.replace(/\{이모지\}|\{이름\}/g, '\n').split('\n').map(x => x.trim()).filter(Boolean) : []);
const tidy = (s) => s.replace(/「」|꒰꒱|┊┊|ʚɞ|☾☽|⁺˖˖⁺|【\s*】|『\s*』/g, '').replace(/^[\s︱・┃♡➤✦]+/u, '').replace(/\s+/g, ' ').trim();
function decorateName(name, kind, styleId, emojiOverride, pattern) {
    const styles = kind === 'category' ? exports.CATEGORY_STYLES : exports.CHANNEL_STYLES;
    const style = styles.find(s => s.id === styleId);
    if (!style)
        throw new Error('알 수 없는 꾸밈 스타일이에요.');
    if (style.id === 'keep')
        return name;
    const base = baseName(name, false, patternParts(pattern));
    const emoji = emojiOverride !== undefined ? emojiOverride : existingEmoji(name) || emojiFor(base, kind);
    let out = style.id === 'custom' ? checkPattern(pattern, '직접 만든 모양').replace(/\{이모지\}/g, emoji).replace(/\{이름\}/g, base) : style.fmt(emoji, base);
    if (!emoji)
        out = tidy(out);
    out = cut(out.trim());
    return kind === 'text' || kind === 'forum' ? (0, exports.textChannelName)(out) : out;
}
exports.PALETTES = [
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
    { id: 'custom', label: '직접 고르기', stops: [] },
    { id: 'keep', label: '색상 그대로', stops: [] },
];
const hex = (n) => n.toString(16).padStart(2, '0');
function mix(a, b, t) {
    const p = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
    return '#' + [0, 1, 2].map(i => hex(Math.round(p(a, i) + (p(b, i) - p(a, i)) * t))).join('').toUpperCase();
}
function checkColors(v) {
    if (!Array.isArray(v) || v.length < 1 || v.length > 6)
        throw new Error('직접 고르는 색은 1~6개로 골라 주세요.');
    return v.map(c => { const s = String(c).trim(); if (!/^#?[0-9a-f]{6}$/i.test(s))
        throw new Error('색은 #B9A3E3 같은 모양으로 적어 주세요.'); return ('#' + s.replace('#', '')).toUpperCase(); });
}
function paletteColors(paletteId, count, custom, reverse = false) {
    const p = exports.PALETTES.find(x => x.id === paletteId);
    if (!p)
        throw new Error('알 수 없는 색상 팔레트예요.');
    let s = p.id === 'custom' ? checkColors(custom) : p.stops;
    if (!s.length || count <= 0)
        return [];
    if (reverse)
        s = [...s].reverse();
    if (s.length === 1)
        return Array(count).fill(s[0]);
    if (count === 1)
        return [s[0]];
    return Array.from({ length: count }, (_, i) => {
        const pos = (i / (count - 1)) * (s.length - 1), k = Math.min(Math.floor(pos), s.length - 2);
        return mix(s[k], s[k + 1], pos - k);
    });
}
function decorateRoleName(name, styleId, custom = {}) {
    const style = exports.ROLE_NAME_STYLES.find(s => s.id === styleId);
    if (!style)
        throw new Error('알 수 없는 역할 이름 스타일이에요.');
    if (style.id === 'keep')
        return name;
    const pre = (custom.prefix ?? '').slice(0, 20), suf = (custom.suffix ?? '').slice(0, 20);
    const base = baseName(name, true, [pre.trim(), suf.trim()]);
    if (style.id === 'custom') {
        if (!pre.trim() && !suf.trim())
            throw new Error('직접 만들기는 앞이나 뒤 꾸밈을 적어 주세요.');
        return cut(`${pre}${base}${suf}`.trim());
    }
    return cut(style.fmt('', base));
}
exports.EMBED_KINDS = [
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
    { id: 'info', label: '💜 서버 소개', title: '💜 서버 소개', intro: '우리 서버는 이런 곳이에요.', numbered: false, footer: '민쭌봇과 함께해요',
        lines: ['💬 편하게 이야기하는 친목 서버예요.', '🎮 같이 게임할 사람을 모집할 수 있어요.', '🔊 음성 채널에서 TTS로 글을 읽어 줘요.'] },
];
exports.DIVIDERS = [
    { id: 'line', label: '━━━━━━', text: '━━━━━━━━━━━━━━━━━━' },
    { id: 'sparkle', label: '˚₊‧꒰ა ♡ ໒꒱‧₊˚', text: '˚₊‧꒰ა ♡ ໒꒱ ‧₊˚' },
    { id: 'stars', label: '✦ ─── ✧ ─── ✦', text: '✦ ─────── ✧ ─────── ✦' },
    { id: 'flower', label: '✿ ━━ ✿ ━━ ✿', text: '✿ ━━━━━ ✿ ━━━━━ ✿' },
    { id: 'moon', label: '☾ ⋆｡˚ ☽', text: '☾ ⋆｡˚ ☽ ⋆｡˚ ☾ ⋆｡˚ ☽' },
    { id: 'hearts', label: '♡ ♡ ♡', text: '♡ ─ ♡ ─ ♡ ─ ♡ ─ ♡' },
    { id: 'wave', label: '〰〰〰', text: '〰〰〰〰〰〰〰〰〰' },
    { id: 'dots', label: '・・・・', text: '・・・・・・・・・・・・' },
    { id: 'none', label: '구분선 없음', text: '' },
];
exports.BULLETS = [
    { id: 'code', label: '`01`', fmt: i => `\`${String(i + 1).padStart(2, '0')}\`` },
    { id: 'circle', label: '①', fmt: i => '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳'[i] ?? `${i + 1}.` },
    { id: 'number', label: '1.', fmt: i => `**${i + 1}.**` },
    { id: 'heart', label: '💜', fmt: () => '💜' },
    { id: 'flower', label: '✿', fmt: () => '✿' },
    { id: 'star', label: '✦', fmt: () => '✦' },
    { id: 'arrow', label: '▸', fmt: () => '▸' },
    { id: 'check', label: '✅', fmt: () => '✅' },
    { id: 'dot', label: '・', fmt: () => '・' },
    { id: 'none', label: '기호 없음', fmt: () => '' },
];
exports.EMBED_PRESETS = [
    { id: 'lavender', label: '💜 라벤더', divider: 'line', bullet: 'heart', numbered: 'code', color: '#B9A3E3', spacing: true },
    { id: 'cute', label: '🎀 귀여움', divider: 'sparkle', bullet: 'flower', numbered: 'circle', color: '#F7A8C2', spacing: true },
    { id: 'classy', label: '✨ 고급', divider: 'stars', bullet: 'star', numbered: 'code', color: '#D4AF37', spacing: true },
    { id: 'night', label: '🌙 밤하늘', divider: 'moon', bullet: 'star', numbered: 'circle', color: '#3B2C9E', spacing: true },
    { id: 'fresh', label: '🌿 상큼', divider: 'flower', bullet: 'check', numbered: 'number', color: '#5CCAA8', spacing: true },
    { id: 'gamer', label: '🎮 게이머', divider: 'line', bullet: 'arrow', numbered: 'code', color: '#5865F2', spacing: false },
    { id: 'simple', label: '📝 심플', divider: 'none', bullet: 'dot', numbered: 'number', color: '#2B2D31', spacing: false },
];
function normalizeEmbed(input) {
    const kind = exports.EMBED_KINDS.find(k => k.id === (input.kind || 'rules'));
    if (!kind)
        throw new Error('알 수 없는 메시지 종류예요.');
    const preset = input.preset ? exports.EMBED_PRESETS.find(p => p.id === input.preset) : exports.EMBED_PRESETS[0];
    if (!preset)
        throw new Error('알 수 없는 메시지 분위기예요.');
    const str = (v, max, what, def) => {
        if (v === undefined || v === null)
            return def;
        if (typeof v !== 'string')
            throw new Error(`${what}을(를) 확인해 주세요.`);
        if (v.length > max)
            throw new Error(`${what}은(는) ${max}자까지 쓸 수 있어요.`);
        return v.trim();
    };
    const rawLines = input.lines === undefined ? kind.lines : Array.isArray(input.lines) ? input.lines : String(input.lines).split('\n');
    const lines = rawLines.map(l => String(l).trim()).filter(Boolean);
    if (lines.length > 25)
        throw new Error('항목은 25개까지 쓸 수 있어요.');
    const color = input.color && /^#?[0-9a-f]{6}$/i.test(input.color) ? parseInt(input.color.replace('#', ''), 16) : parseInt(preset.color.slice(1), 16);
    const divider = exports.DIVIDERS.find(d => d.id === (input.divider || preset.divider));
    const bullet = exports.BULLETS.find(b => b.id === (input.bullet || (kind.numbered ? preset.numbered : preset.bullet)));
    if (!divider)
        throw new Error('알 수 없는 구분선이에요.');
    if (!bullet)
        throw new Error('알 수 없는 항목 기호예요.');
    const image = input.image ? String(input.image).trim() : '';
    if (image && !/^https:\/\/\S{4,500}$/.test(image))
        throw new Error('이미지 주소는 https:// 로 시작해야 해요.');
    const title = str(input.title, 256, '제목', kind.title);
    if (!title)
        throw new Error('제목을 적어 주세요.');
    return { kind: kind.id, title, intro: str(input.intro, 1000, '머리말', kind.intro), lines, footer: str(input.footer, 200, '꼬리말', kind.footer), color, divider: divider.text, bullet, image, spacing: input.spacing ?? preset.spacing };
}
function decorEmbed(input) {
    const n = normalizeEmbed(input);
    const numbered = ['code', 'circle', 'number'].includes(n.bullet.id);
    const body = n.lines.map((l, i) => { const b = n.bullet.fmt(i); return b && (numbered || !existingEmoji(l)) ? `${b} ${l}` : l; }).join(n.spacing ? '\n\n' : '\n');
    const desc = [n.intro, n.divider, body, n.divider].filter(Boolean).join('\n\n');
    if (desc.length > 4000)
        throw new Error('내용이 너무 길어요. 4000자 안으로 줄여 주세요.');
    const e = new discord_js_1.EmbedBuilder().setColor(n.color).setTitle(n.title).setDescription(desc);
    if (n.footer)
        e.setFooter({ text: n.footer });
    if (n.image)
        e.setImage(n.image);
    return e;
}
const T = (name, emoji, topic) => ({ name, type: 'text', emoji, topic });
const V = (name, emoji) => ({ name, type: 'voice', emoji });
exports.TEMPLATES = [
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
const norm = (s) => baseName(s).toLowerCase().replace(/[\s\-_]+/g, '');
function templatePlan(guild, templateId, opts = {}) {
    const tpl = exports.TEMPLATES.find(t => t.id === templateId);
    if (!tpl)
        throw new Error('알 수 없는 템플릿이에요.');
    const cs = opts.channelStyle || 'bar', ks = opts.categoryStyle || 'line';
    const all = [...guild.channels.cache.values()];
    const roles = [...guild.roles.cache.values()];
    const categories = tpl.categories.map(cat => {
        const existing = all.find(c => c.type === discord_js_1.ChannelType.GuildCategory && norm(c.name) === norm(cat.name));
        const name = decorateName(cat.name, 'category', ks, cat.emoji);
        return {
            name, existingId: existing?.id ?? null,
            channels: cat.channels.map(ch => {
                const type = ch.type === 'voice' ? discord_js_1.ChannelType.GuildVoice : discord_js_1.ChannelType.GuildText;
                const found = all.find(c => (ch.type === 'voice' ? c.type === discord_js_1.ChannelType.GuildVoice : c.type === discord_js_1.ChannelType.GuildText || c.type === discord_js_1.ChannelType.GuildAnnouncement) && norm(c.name) === norm(ch.name));
                return { name: decorateName(ch.name, ch.type, cs, ch.emoji), type: ch.type, channelType: type, topic: ch.topic, base: ch.name, existingId: found?.id ?? null };
            }),
        };
    });
    const rolePlan = tpl.roles.map(r => ({ name: r.name, color: r.color, hoist: !!r.hoist, existingId: roles.find(x => norm(x.name) === norm(r.name))?.id ?? null }));
    const create = { roles: rolePlan.filter(r => !r.existingId).length, categories: categories.filter(c => !c.existingId).length, channels: categories.reduce((n, c) => n + c.channels.filter(x => !x.existingId).length, 0) };
    return { id: tpl.id, label: tpl.label, description: tpl.description, rulesChannel: tpl.rulesChannel, roles: rolePlan, categories, create };
}
const file = () => node_path_1.default.resolve(process.env.DECOR_FILE || 'data/decor.json');
function load() {
    try {
        const d = JSON.parse(node_fs_1.default.readFileSync(file(), 'utf8'));
        if (d && typeof d === 'object' && d.guilds)
            return d;
    }
    catch { }
    return { guilds: {} };
}
function save(d) {
    node_fs_1.default.mkdirSync(node_path_1.default.dirname(file()), { recursive: true });
    const tmp = file() + '.tmp';
    node_fs_1.default.writeFileSync(tmp, JSON.stringify(d, null, 2));
    node_fs_1.default.renameSync(tmp, file());
}
function setBackup(guildId, key, value) {
    var _a;
    const d = load();
    const g = (_a = d.guilds)[guildId] || (_a[guildId] = {});
    if (value === undefined)
        delete g[key];
    else
        g[key] = value;
    save(d);
}
function backups(guildId) {
    const g = load().guilds[guildId] || {};
    return {
        channels: g.channels ? { at: g.channels.at, count: Object.keys(g.channels.names).length } : null,
        roles: g.roles ? { at: g.roles.at, count: Object.keys(g.roles.roles).length } : null,
        template: g.template ? { at: g.template.at, template: g.template.template, count: g.template.channels.length + g.template.roles.length } : null,
        rebuilt: g.rebuilt ? { at: g.rebuilt.at, kind: g.rebuilt.kind, names: g.rebuilt.names.slice(0, 200) } : null,
    };
}
const jobs = new Map();
const decorJob = (guildId) => jobs.get(guildId) ?? null;
exports.decorJob = decorJob;
function startJob(guildId, kind, label, total) {
    const cur = jobs.get(guildId);
    if (cur?.running)
        throw new Error(`이미 "${cur.label}" 작업이 진행 중이에요. 끝나면 다시 해 주세요.`);
    const job = { kind, label, total, done: 0, failed: 0, running: true, startedAt: Date.now(), errors: [] };
    jobs.set(guildId, job);
    return job;
}
const TIMEOUT = 20000;
async function step(job, what, fn) {
    try {
        let timer;
        await Promise.race([fn(), new Promise((_, rej) => { timer = setTimeout(() => rej(Object.assign(new Error('timeout'), { slow: true })), TIMEOUT); })]).finally(() => clearTimeout(timer));
        job.done++;
    }
    catch (e) {
        job.failed++;
        if (job.errors.length < 10)
            job.errors.push(e?.slow ? `${what}: 디스코드 속도 제한으로 늦어지고 있어요. 잠시 뒤 바뀔 수 있어요.` : `${what}: ${e?.code === 50013 ? '봇 권한이 부족해요' : '바꾸지 못했어요'}`);
    }
}
async function needPerm(guild, perm, what) {
    const me = guild.members.me ?? await guild.members.fetchMe();
    if (!me.permissions.has(perm))
        throw new Error(`봇에 ${what} 권한이 필요해요. 디스코드 서버 설정 > 역할에서 민쭌봇 역할에 ${what} 권한을 켜 주세요.`);
    return me;
}
function sortedChannels(guild) {
    return [...guild.channels.cache.values()]
        .filter((c) => !c.isThread() && kindOf(c.type) !== null)
        .sort((a, b) => {
        const pa = a.type === discord_js_1.ChannelType.GuildCategory ? a : guild.channels.cache.get(a.parentId);
        const pb = b.type === discord_js_1.ChannelType.GuildCategory ? b : guild.channels.cache.get(b.parentId);
        const ka = pa ? pa.rawPosition : -1, kb = pb ? pb.rawPosition : -1;
        if (ka !== kb)
            return ka - kb;
        if ((a.type === discord_js_1.ChannelType.GuildCategory) !== (b.type === discord_js_1.ChannelType.GuildCategory))
            return a.type === discord_js_1.ChannelType.GuildCategory ? -1 : 1;
        const va = kindOf(a.type) === 'voice' || kindOf(a.type) === 'stage' ? 1 : 0, vb = kindOf(b.type) === 'voice' || kindOf(b.type) === 'stage' ? 1 : 0;
        return va - vb || a.rawPosition - b.rawPosition;
    });
}
const cleanEmoji = (v) => { const s = String(v ?? '').trim(); if ([...s].length > 8)
    throw new Error('이모지는 8글자 안으로 적어 주세요.'); return s; };
function themeEmoji(theme, catIndex) {
    const t = exports.EMOJI_THEMES.find(x => x.id === (theme || 'auto'));
    if (!t)
        throw new Error('알 수 없는 이모지 테마예요.');
    if (t.id === 'auto')
        return undefined;
    if (t.id === 'none')
        return '';
    return t.set[Math.max(0, catIndex) % t.set.length];
}
function channelPreview(guild, opts) {
    const cs = opts.channelStyle || 'bar', ks = opts.categoryStyle || 'line';
    if (cs === 'custom')
        checkPattern(opts.channelPattern, '채널 모양');
    if (ks === 'custom')
        checkPattern(opts.categoryPattern, '카테고리 모양');
    const only = opts.categoryIds?.length ? new Set(opts.categoryIds) : null;
    const all = sortedChannels(guild);
    const catOrder = all.filter(c => c.type === discord_js_1.ChannelType.GuildCategory).map(c => c.id);
    return all.filter(c => !only || only.has(c.id) || (c.parentId && only.has(c.parentId))).map(c => {
        const kind = kindOf(c.type);
        const catId = kind === 'category' ? c.id : c.parentId;
        const own = opts.emojis?.[c.id];
        const emoji = own !== undefined && own !== '' ? cleanEmoji(own) : themeEmoji(opts.emojiTheme, catId ? catOrder.indexOf(catId) : -1);
        const after = decorateName(c.name, kind, kind === 'category' ? ks : cs, emoji, kind === 'category' ? opts.categoryPattern : opts.channelPattern);
        const used = emoji ?? (existingEmoji(c.name) || emojiFor(baseName(c.name), kind));
        return { id: c.id, kind, parentId: c.parentId ?? null, before: c.name, after, emoji: used, changed: after !== c.name };
    });
}
async function applyChannelDecor(guild, opts, by) {
    await needPerm(guild, discord_js_1.PermissionFlagsBits.ManageChannels, '채널 관리');
    const rows = channelPreview(guild, opts).filter(r => r.changed);
    if (!rows.length)
        throw new Error('바뀌는 이름이 없어요. 이미 이 스타일로 꾸며져 있어요.');
    const job = startJob(guild.id, 'channels', '채널 이름 꾸미기', rows.length);
    setBackup(guild.id, 'channels', { at: Date.now(), by, names: Object.fromEntries(rows.map(r => [r.id, r.before])) });
    void (async () => {
        for (const r of rows) {
            const ch = guild.channels.cache.get(r.id);
            if (!ch?.setName) {
                job.failed++;
                continue;
            }
            await step(job, r.before, () => ch.setName(r.after, '민쭌봇 서버 꾸미기'));
        }
        job.running = false;
        job.endedAt = Date.now();
    })();
    return { total: rows.length };
}
async function undoChannelDecor(guild) {
    await needPerm(guild, discord_js_1.PermissionFlagsBits.ManageChannels, '채널 관리');
    const b = load().guilds[guild.id]?.channels;
    if (!b)
        throw new Error('되돌릴 채널 이름 꾸미기 기록이 없어요.');
    const rows = Object.entries(b.names).filter(([id, name]) => { const c = guild.channels.cache.get(id); return c && c.name !== name; });
    const job = startJob(guild.id, 'channels-undo', '채널 이름 되돌리기', rows.length);
    setBackup(guild.id, 'channels', undefined);
    void (async () => {
        for (const [id, name] of rows) {
            const ch = guild.channels.cache.get(id);
            await step(job, name, () => ch.setName(name, '민쭌봇 서버 꾸미기 되돌리기'));
        }
        job.running = false;
        job.endedAt = Date.now();
    })();
    return { total: rows.length };
}
function editableRoles(guild) {
    const top = guild.members.me?.roles.highest.position ?? 0;
    return [...guild.roles.cache.values()].filter(r => r.id !== guild.id).sort((a, b) => b.position - a.position)
        .map(r => ({ role: r, editable: !r.managed && r.position < top }));
}
const roleHex = (r) => r.hexColor || '#000000';
function rolePreview(guild, opts) {
    const only = opts.roleIds?.length ? new Set(opts.roleIds) : null;
    const all = editableRoles(guild);
    const targets = all.filter(x => x.editable && (!only || only.has(x.role.id)));
    const colors = paletteColors(opts.palette || 'lavender', targets.length, opts.colors, !!opts.reverse);
    const colorOf = new Map(targets.map((x, i) => [x.role.id, colors[i]]));
    return all.map(({ role, editable }) => {
        const picked = editable && (!only || only.has(role.id));
        const after = picked ? decorateRoleName(role.name, opts.nameStyle || 'keep', opts) : role.name;
        const cb = roleHex(role).toUpperCase(), ca = picked ? (colorOf.get(role.id) || cb).toUpperCase() : cb;
        return { id: role.id, before: role.name, after, colorBefore: cb, colorAfter: ca, changed: picked && (after !== role.name || ca !== cb), editable };
    });
}
async function applyRoleDecor(guild, opts, by) {
    await needPerm(guild, discord_js_1.PermissionFlagsBits.ManageRoles, '역할 관리');
    const rows = rolePreview(guild, opts).filter(r => r.changed);
    if (!rows.length)
        throw new Error('바뀌는 역할이 없어요.');
    const job = startJob(guild.id, 'roles', '역할 색상·이름 정리', rows.length);
    setBackup(guild.id, 'roles', { at: Date.now(), by, roles: Object.fromEntries(rows.map(r => [r.id, { name: r.before, color: parseInt(r.colorBefore.slice(1), 16) }])) });
    void (async () => {
        for (const r of rows) {
            const role = guild.roles.cache.get(r.id);
            if (!role) {
                job.failed++;
                continue;
            }
            await step(job, r.before, () => role.edit({ name: r.after, colors: { primaryColor: parseInt(r.colorAfter.slice(1), 16) }, reason: '민쭌봇 서버 꾸미기' }));
        }
        job.running = false;
        job.endedAt = Date.now();
    })();
    return { total: rows.length };
}
async function undoRoleDecor(guild) {
    await needPerm(guild, discord_js_1.PermissionFlagsBits.ManageRoles, '역할 관리');
    const b = load().guilds[guild.id]?.roles;
    if (!b)
        throw new Error('되돌릴 역할 정리 기록이 없어요.');
    const rows = Object.entries(b.roles).filter(([id]) => guild.roles.cache.has(id));
    const job = startJob(guild.id, 'roles-undo', '역할 되돌리기', rows.length);
    setBackup(guild.id, 'roles', undefined);
    void (async () => {
        for (const [id, v] of rows) {
            const role = guild.roles.cache.get(id);
            await step(job, v.name, () => role.edit({ name: v.name, colors: { primaryColor: v.color }, reason: '민쭌봇 서버 꾸미기 되돌리기' }));
        }
        job.running = false;
        job.endedAt = Date.now();
    })();
    return { total: rows.length };
}
exports.REBUILD_CONFIRM = '삭제';
function roleListText(guild) {
    return editableRoles(guild).filter(x => x.editable).map(x => baseName(x.role.name, true)).join('\n');
}
function parseRoleLines(text) {
    const lines = String(text ?? '').split('\n').map(l => l.trim()).filter(Boolean);
    if (!lines.length)
        throw new Error('새로 만들 역할을 한 줄에 하나씩 적어 주세요.');
    if (lines.length > 100)
        throw new Error('역할은 100개까지 만들 수 있어요.');
    return lines.map(l => {
        const m = l.match(/^(.*?)\s*(#[0-9a-f]{6})$/i);
        const name = (m ? m[1] : l).trim();
        if (!name || [...name].length > 80)
            throw new Error(`역할 이름을 확인해 주세요: ${l}`);
        return { name, color: m ? m[2].toUpperCase() : undefined };
    });
}
function roleRebuildPlan(guild, opts) {
    const list = parseRoleLines(opts.text);
    const pal = opts.palette === 'keep' ? 'lavender' : (opts.palette || 'lavender');
    const colors = paletteColors(pal, list.length, opts.colors, !!opts.reverse);
    const old = editableRoles(guild);
    const deletable = old.filter(x => x.editable).map(x => x.role);
    const roles = list.map((r, i) => {
        const match = deletable.find(o => norm(baseName(o.name, true)) === norm(r.name));
        return { name: decorateRoleName(r.name, opts.nameStyle || 'keep', opts), color: r.color || colors[i], matchId: match?.id ?? null, members: match ? match.members?.size ?? 0 : 0 };
    });
    return { roles, delete: deletable.map(r => ({ id: r.id, name: r.name, members: r.members?.size ?? 0 })), locked: old.filter(x => !x.editable).map(x => x.role.name) };
}
async function rebuildRoles(guild, opts, by) {
    if (opts.confirm !== exports.REBUILD_CONFIRM)
        throw new Error(`정말 지우려면 확인 칸에 "${exports.REBUILD_CONFIRM}"라고 적어 주세요.`);
    await needPerm(guild, discord_js_1.PermissionFlagsBits.ManageRoles, '역할 관리');
    await guild.members.fetch().catch(() => null);
    const plan = roleRebuildPlan(guild, opts);
    const moves = plan.roles.reduce((n, r) => n + (r.matchId ? Math.min(guild.roles.cache.get(r.matchId) ? (guild.roles.cache.get(r.matchId).members?.size ?? 0) : 0, 500) : 0), 0);
    const job = startJob(guild.id, 'roles-rebuild', '역할 전체 다시 만들기', plan.roles.length + plan.delete.length + moves);
    setBackup(guild.id, 'rebuilt', { at: Date.now(), by, kind: 'roles', names: plan.delete.map(r => r.name) });
    void (async () => {
        for (const r of plan.roles) {
            const old = r.matchId ? guild.roles.cache.get(r.matchId) : undefined;
            let created = null;
            await step(job, `역할 ${r.name}`, async () => {
                created = await guild.roles.create({ name: r.name, colors: { primaryColor: parseInt(r.color.slice(1), 16) }, hoist: old?.hoist ?? false, mentionable: old?.mentionable ?? true, permissions: old?.permissions, reason: '민쭌봇 역할 다시 만들기' });
            });
            if (created && old)
                for (const m of [...(old.members?.values?.() ?? [])].slice(0, 500))
                    await step(job, `${m.displayName ?? '멤버'} 역할 옮기기`, () => m.roles.add(created, '민쭌봇 역할 다시 만들기'));
        }
        for (const d of plan.delete) {
            const role = guild.roles.cache.get(d.id);
            if (role)
                await step(job, `역할 ${d.name} 삭제`, () => role.delete('민쭌봇 역할 다시 만들기'));
            else
                job.done++;
        }
        job.running = false;
        job.endedAt = Date.now();
    })();
    return { total: job.total };
}
function channelStructureText(guild) {
    const out = [];
    for (const c of sortedChannels(guild)) {
        const k = kindOf(c.type);
        if (k === 'category') {
            out.push(`${out.length ? '\n' : ''}[${baseName(c.name)}]`);
            continue;
        }
        out.push(`${k === 'voice' || k === 'stage' ? '🔊 ' : ''}${baseName(c.name)}`);
    }
    return out.join('\n').trim();
}
function templateStructureText(templateId) {
    const t = exports.TEMPLATES.find(x => x.id === templateId);
    if (!t)
        throw new Error('알 수 없는 템플릿이에요.');
    return t.categories.map(c => [`[${c.name}]`, ...c.channels.map(ch => `${ch.type === 'voice' ? '🔊 ' : ''}${ch.name}`)].join('\n')).join('\n\n');
}
function parseStructure(text) {
    const cats = [];
    let cur = { name: '', channels: [] };
    cats.push(cur);
    for (const raw of String(text ?? '').split('\n')) {
        const l = raw.trim();
        if (!l)
            continue;
        const cat = l.match(/^\[(.+)\]$/);
        if (cat) {
            cur = { name: cat[1].trim(), channels: [] };
            cats.push(cur);
            continue;
        }
        const voice = /^(🔊|\(음성\)|음성:)/.test(l);
        const name = l.replace(/^(🔊|\(음성\)|음성:)\s*/, '').trim();
        if (name)
            cur.channels.push({ name, type: voice ? 'voice' : 'text' });
    }
    const list = cats.filter(c => c.name || c.channels.length);
    const count = list.length + list.reduce((n, c) => n + c.channels.length, 0);
    if (!list.some(c => c.channels.length))
        throw new Error('채널을 하나 이상 적어 주세요. 카테고리는 [이름], 음성 채널은 🔊로 시작해요.');
    if (count > 200)
        throw new Error('채널과 카테고리는 합쳐서 200개까지 만들 수 있어요.');
    for (const c of list)
        for (const x of [c.name, ...c.channels.map(y => y.name)])
            if ([...x].length > 90)
                throw new Error(`이름이 너무 길어요: ${x}`);
    return list;
}
function protectedIds(guild) {
    const g = guild;
    return new Set([g.rulesChannelId, g.publicUpdatesChannelId, g.safetyAlertsChannelId].filter(Boolean));
}
function channelRebuildPlan(guild, opts) {
    const cs = opts.channelStyle || 'bar', ks = opts.categoryStyle || 'line';
    const cats = parseStructure(opts.text);
    const old = sortedChannels(guild);
    const keep = protectedIds(guild);
    const find = (name, kinds) => old.find(o => kinds.includes(kindOf(o.type)) && norm(o.name) === norm(name));
    const categories = cats.map((c, ci) => {
        const emoji = themeEmoji(opts.emojiTheme, ci - (cats[0].name ? 0 : 1));
        return {
            name: c.name ? decorateName(c.name, 'category', ks, emoji, opts.categoryPattern) : null,
            matchId: c.name ? find(c.name, ['category'])?.id ?? null : null,
            channels: c.channels.map(ch => ({ name: decorateName(ch.name, ch.type, cs, emoji, opts.channelPattern), type: ch.type, matchId: find(ch.name, ch.type === 'voice' ? ['voice', 'stage'] : ['text', 'forum'])?.id ?? null })),
        };
    });
    return {
        categories,
        delete: old.filter(o => !keep.has(o.id)).map(o => ({ id: o.id, name: o.name, kind: kindOf(o.type) })),
        kept: old.filter(o => keep.has(o.id)).map(o => o.name),
        create: categories.length - (categories[0]?.name ? 0 : 1) + categories.reduce((n, c) => n + c.channels.length, 0),
    };
}
async function rebuildChannels(guild, opts, by) {
    if (opts.confirm !== exports.REBUILD_CONFIRM)
        throw new Error(`정말 지우려면 확인 칸에 "${exports.REBUILD_CONFIRM}"라고 적어 주세요.`);
    await needPerm(guild, discord_js_1.PermissionFlagsBits.ManageChannels, '채널 관리');
    const plan = channelRebuildPlan(guild, opts);
    const job = startJob(guild.id, 'channels-rebuild', '채널 전체 다시 만들기', plan.create + plan.delete.length);
    setBackup(guild.id, 'rebuilt', { at: Date.now(), by, kind: 'channels', names: plan.delete.map(c => c.name) });
    const copy = (id) => {
        const o = id ? guild.channels.cache.get(id) : null;
        if (!o)
            return {};
        return { permissionOverwrites: o.permissionOverwrites?.cache?.map((p) => ({ id: p.id, type: p.type, allow: p.allow, deny: p.deny })), topic: o.topic ?? undefined, nsfw: o.nsfw ?? undefined, rateLimitPerUser: o.rateLimitPerUser ?? undefined, userLimit: o.userLimit ?? undefined, bitrate: o.bitrate ?? undefined };
    };
    void (async () => {
        for (const cat of plan.categories) {
            let parent;
            if (cat.name)
                await step(job, `카테고리 ${cat.name}`, async () => { const c = await guild.channels.create({ name: cat.name, type: discord_js_1.ChannelType.GuildCategory, ...copy(cat.matchId), reason: '민쭌봇 채널 다시 만들기' }); parent = c.id; });
            for (const ch of cat.channels) {
                await step(job, ch.name, () => guild.channels.create({ name: ch.name, type: ch.type === 'voice' ? discord_js_1.ChannelType.GuildVoice : discord_js_1.ChannelType.GuildText, parent, ...copy(ch.matchId), reason: '민쭌봇 채널 다시 만들기' }));
            }
        }
        const order = [...plan.delete].sort((a, b) => (a.kind === 'category' ? 1 : 0) - (b.kind === 'category' ? 1 : 0));
        for (const d of order) {
            const c = guild.channels.cache.get(d.id);
            if (c)
                await step(job, `${d.name} 삭제`, () => c.delete('민쭌봇 채널 다시 만들기'));
            else
                job.done++;
        }
        job.running = false;
        job.endedAt = Date.now();
    })();
    return { total: job.total };
}
async function applyTemplate(guild, templateId, opts = {}, by) {
    await needPerm(guild, discord_js_1.PermissionFlagsBits.ManageChannels, '채널 관리');
    await needPerm(guild, discord_js_1.PermissionFlagsBits.ManageRoles, '역할 관리');
    const plan = templatePlan(guild, templateId, opts);
    const total = plan.create.roles + plan.create.categories + plan.create.channels;
    if (!total)
        throw new Error('이 템플릿의 채널과 역할이 이미 모두 있어요.');
    const job = startJob(guild.id, 'template', `템플릿 적용 · ${plan.label}`, total);
    const created = { at: Date.now(), by, template: plan.id, channels: [], roles: [] };
    const saveCreated = () => setBackup(guild.id, 'template', created);
    saveCreated();
    void (async () => {
        for (const r of plan.roles) {
            if (r.existingId)
                continue;
            await step(job, `역할 ${r.name}`, async () => { const role = await guild.roles.create({ name: r.name, colors: { primaryColor: parseInt(r.color.slice(1), 16) }, hoist: r.hoist, mentionable: true, reason: '민쭌봇 서버 템플릿' }); created.roles.push(role.id); saveCreated(); });
        }
        let rulesChannel = null;
        for (const cat of plan.categories) {
            let parentId = cat.existingId;
            if (!parentId) {
                await step(job, `카테고리 ${cat.name}`, async () => { const c = await guild.channels.create({ name: cat.name, type: discord_js_1.ChannelType.GuildCategory, reason: '민쭌봇 서버 템플릿' }); parentId = c.id; created.channels.push(c.id); saveCreated(); });
            }
            for (const ch of cat.channels) {
                if (ch.existingId)
                    continue;
                await step(job, ch.name, async () => {
                    const c = await guild.channels.create({ name: ch.name, type: ch.channelType, parent: parentId ?? undefined, topic: ch.type === 'text' ? ch.topic : undefined, reason: '민쭌봇 서버 템플릿' });
                    created.channels.push(c.id);
                    saveCreated();
                    if (plan.rulesChannel && ch.base === plan.rulesChannel)
                        rulesChannel = c;
                });
            }
        }
        if (opts.postRules !== false && rulesChannel?.send)
            await rulesChannel.send({ embeds: [decorEmbed({ kind: 'rules' })] }).catch(() => { });
        job.running = false;
        job.endedAt = Date.now();
    })();
    return { total, plan };
}
async function undoTemplate(guild) {
    await needPerm(guild, discord_js_1.PermissionFlagsBits.ManageChannels, '채널 관리');
    const b = load().guilds[guild.id]?.template;
    if (!b)
        throw new Error('되돌릴 템플릿 기록이 없어요.');
    const chans = b.channels.map(id => guild.channels.cache.get(id)).filter(Boolean).sort((a, c) => (a.type === discord_js_1.ChannelType.GuildCategory ? 1 : 0) - (c.type === discord_js_1.ChannelType.GuildCategory ? 1 : 0));
    const roles = b.roles.map(id => guild.roles.cache.get(id)).filter(Boolean);
    const job = startJob(guild.id, 'template-undo', '템플릿 되돌리기', chans.length + roles.length);
    setBackup(guild.id, 'template', undefined);
    void (async () => {
        for (const c of chans)
            await step(job, c.name, () => c.delete('민쭌봇 서버 템플릿 되돌리기'));
        for (const r of roles)
            await step(job, r.name, () => r.delete('민쭌봇 서버 템플릿 되돌리기'));
        job.running = false;
        job.endedAt = Date.now();
    })();
    return { total: chans.length + roles.length };
}
function decorCatalog() {
    const pick = (l) => l.map(s => ({ id: s.id, label: s.label }));
    return {
        channelStyles: pick(exports.CHANNEL_STYLES), categoryStyles: pick(exports.CATEGORY_STYLES), roleNameStyles: pick(exports.ROLE_NAME_STYLES),
        palettes: exports.PALETTES.map(p => ({ id: p.id, label: p.label, preview: p.stops.length ? paletteColors(p.id, 5) : [] })),
        emojiThemes: exports.EMOJI_THEMES.map(t => ({ id: t.id, label: t.label })), presets: exports.EMBED_PRESETS.map(p => ({ id: p.id, label: p.label, color: p.color, divider: p.divider, bullet: p.bullet, numbered: p.numbered })), rebuildConfirm: exports.REBUILD_CONFIRM,
        embedKinds: exports.EMBED_KINDS.map(k => ({ id: k.id, label: k.label, title: k.title, intro: k.intro, lines: k.lines, footer: k.footer, numbered: k.numbered })),
        dividers: exports.DIVIDERS.map(d => ({ id: d.id, label: d.label, text: d.text })), bullets: exports.BULLETS.map(b => ({ id: b.id, label: b.label })),
        templates: exports.TEMPLATES.map(t => ({ id: t.id, label: t.label, description: t.description })),
    };
}
