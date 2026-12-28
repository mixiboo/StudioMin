"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CARD_SUB_MAX = exports.CARD_TITLE_MAX = exports.MTPL_BGS = exports.CARD_PATTERNS = exports.CARD_LAYOUTS = void 0;
exports.normalizeCard = normalizeCard;
exports.renderMtplCard = renderMtplCard;
const playCard_1 = require("./playCard");
exports.CARD_LAYOUTS = [
    { id: 'left', label: '그림 왼쪽' }, { id: 'center', label: '가운데' }, { id: 'title', label: '글자만 크게' },
];
exports.CARD_PATTERNS = [
    { id: 'dots', label: '물방울' }, { id: 'stars', label: '별' }, { id: 'clouds', label: '구름' }, { id: 'hearts', label: '하트' }, { id: 'waves', label: '물결' },
    { id: 'clover', label: '클로버' }, { id: 'petals', label: '꽃잎' }, { id: 'bubbles', label: '비눗방울' }, { id: 'grid', label: '격자' }, { id: 'aurora', label: '오로라' },
];
const free = (id) => { const b = playCard_1.CARD_BGS.find(x => x.id === id); return { id: b.id, name: b.name, from: b.from, to: b.to, accent: b.accent, dark: b.dark, pattern: b.pattern }; };
exports.MTPL_BGS = [
    free('lavender'), free('sakura'), free('sky'), free('mint'), free('night'), free('clover'), free('heart'), free('sea'), free('pixel'), free('aurora'),
    { id: 'candy', name: '솜사탕', from: '#ffc2e2', to: '#bfe4ff', accent: '#c2558f', pattern: 'bubbles' },
    { id: 'cream', name: '크림 고양이', from: '#ffe2b8', to: '#fff6e6', accent: '#b0702a', pattern: 'dots' },
    { id: 'forest', name: '숲속', from: '#a9d8a5', to: '#eef8e6', accent: '#3f7d45', pattern: 'petals' },
    { id: 'cafe', name: '카페라테', from: '#d9b794', to: '#f7ebdd', accent: '#7a5233', pattern: 'dots' },
    { id: 'sunset', name: '노을', from: '#ff9e7a', to: '#ffd3c2', accent: '#a8404f', pattern: 'clouds' },
    { id: 'peach', name: '복숭아', from: '#ffc7b0', to: '#fff1ea', accent: '#c65b3c', pattern: 'hearts' },
    { id: 'lemon', name: '레몬', from: '#ffe98a', to: '#fffbe3', accent: '#957212', pattern: 'bubbles' },
    { id: 'winter', name: '눈 오는 날', from: '#b7d8f7', to: '#f3f9ff', accent: '#3f73a6', pattern: 'stars' },
    { id: 'xmas', name: '크리스마스', from: '#7a1f2b', to: '#1f5a3c', accent: '#ffd98a', dark: true, pattern: 'stars' },
    { id: 'spooky', name: '할로윈', from: '#2a1140', to: '#7a3a08', accent: '#ffab4d', dark: true, pattern: 'bubbles' },
    { id: 'royal', name: '로열', from: '#2d1b4e', to: '#4d2f7a', accent: '#f0cf73', dark: true, pattern: 'grid' },
    { id: 'mono', name: '모던 블랙', from: '#17181b', to: '#33353b', accent: '#ffffff', dark: true, pattern: 'grid' },
    { id: 'neon', name: '게임 네온', from: '#07130d', to: '#10312a', accent: '#39ff88', dark: true, pattern: 'grid' },
    { id: 'code', name: '코드 에디터', from: '#0d1117', to: '#1f2a37', accent: '#3fb950', dark: true, pattern: 'grid' },
    { id: 'live', name: '생방송', from: '#2b0d13', to: '#6b1624', accent: '#ff8591', dark: true, pattern: 'bubbles' },
];
exports.CARD_TITLE_MAX = 40, exports.CARD_SUB_MAX = 80;
const HEX = /^#[0-9a-f]{6}$/i;
const lum = (h) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
function normalizeCard(v, def) {
    const c = v && typeof v === 'object' ? v : {};
    const s = (x, max, d) => (typeof x === 'string' ? [...x.replace(/\s+/g, ' ').trim()].slice(0, max).join('') : d);
    const custom = c.bg === 'custom';
    return {
        bg: custom || exports.MTPL_BGS.some(b => b.id === c.bg) ? c.bg : def.bg,
        ...(custom ? { from: HEX.test(c.from) ? c.from : '#d9cdfb', to: HEX.test(c.to) ? c.to : '#f4e8ff', pattern: exports.CARD_PATTERNS.some(p => p.id === c.pattern) ? c.pattern : 'dots' } : {}),
        layout: exports.CARD_LAYOUTS.some(l => l.id === c.layout) ? c.layout : def.layout,
        title: s(c.title, exports.CARD_TITLE_MAX, def.title), sub: s(c.sub, exports.CARD_SUB_MAX, def.sub),
        picture: typeof c.picture === 'boolean' ? c.picture : def.picture, panel: typeof c.panel === 'boolean' ? c.panel : def.panel,
    };
}
function bgOf(o) {
    if (o.bg === 'custom') {
        const from = o.from || '#d9cdfb', to = o.to || '#f4e8ff', dark = (lum(from) + lum(to)) / 2 < 0.45;
        return { id: 'custom', name: '직접 고른 색', price: 0, from, to, accent: dark ? '#ffffff' : '#4a3f63', dark, pattern: (o.pattern || 'dots') };
    }
    return { price: 0, ...(exports.MTPL_BGS.find(b => b.id === o.bg) ?? exports.MTPL_BGS[0]) };
}
async function renderMtplCard(o, picture) {
    const l = playCard_1.cardKit.canvasLib();
    if (!l)
        return null;
    const tall = o.layout === 'center' && o.picture && !!picture, W = 960, H = tall ? 420 : 300;
    const c = l.createCanvas(W, H), x = c.getContext('2d'), b = bgOf(o), k = playCard_1.cardKit.inks(b);
    playCard_1.cardKit.background(x, b, W, H);
    if (o.panel)
        playCard_1.cardKit.box(x, 26, 26, W - 52, H - 52, 30, k.panel);
    const main = o.panel ? k.main : b.dark ? '#ffffff' : '#2a2636', sub = o.panel ? k.sub : b.dark ? 'rgba(255,255,255,.86)' : 'rgba(42,38,54,.82)';
    const title = playCard_1.cardKit.plain(o.title, ''), desc = playCard_1.cardKit.plain(o.sub, '');
    const face = async (cx, cy, r) => {
        x.beginPath();
        x.arc(cx, cy, r + 7, 0, 7);
        x.fillStyle = b.accent;
        x.fill();
        x.save();
        x.beginPath();
        x.arc(cx, cy, r, 0, 7);
        x.clip();
        x.fillStyle = b.from;
        x.fillRect(cx - r, cy - r, r * 2, r * 2);
        const img = await playCard_1.cardKit.avatarImage(l, picture?.url);
        if (img)
            x.drawImage(img, cx - r, cy - r, r * 2, r * 2);
        else
            playCard_1.cardKit.text(x, [...playCard_1.cardKit.plain(picture?.name || '', '멤버')][0], cx, cy + r * .33, Math.round(r * .95), b.accent, { bold: true, align: 'center' });
        x.restore();
    };
    if (tall) {
        await face(W / 2, 145, 78);
        playCard_1.cardKit.text(x, title, W / 2, 300, 50, main, { bold: true, align: 'center', max: W - 130, min: 28 });
        playCard_1.cardKit.text(x, desc, W / 2, 348, 26, sub, { align: 'center', max: W - 130, min: 18 });
    }
    else if (o.layout === 'left' && o.picture && picture) {
        await face(168, H / 2, 86);
        playCard_1.cardKit.text(x, title, 296, desc ? 145 : 168, 52, main, { bold: true, max: W - 296 - 64, min: 28 });
        playCard_1.cardKit.text(x, desc, 298, 196, 27, sub, { max: W - 298 - 64, min: 18 });
    }
    else if (o.layout === 'left') {
        playCard_1.cardKit.box(x, 70, 104, 8, 100, 4, b.accent);
        playCard_1.cardKit.text(x, title, 104, desc ? 148 : 170, 56, main, { bold: true, max: W - 180, min: 30 });
        playCard_1.cardKit.text(x, desc, 106, 200, 27, sub, { max: W - 180, min: 18 });
    }
    else {
        const big = o.layout === 'title';
        playCard_1.cardKit.text(x, title, W / 2, desc ? 160 : 178, big ? 72 : 58, main, { bold: true, align: 'center', max: W - 130, min: 30 });
        if (desc) {
            playCard_1.cardKit.text(x, desc, W / 2, 214, 27, sub, { align: 'center', max: W - 130, min: 18 });
        }
    }
    return playCard_1.cardKit.png(c);
}
