import { CARD_BGS, cardKit, type CardBg } from './playCard';

// 관리 템플릿의 카드 그림: 환영·퇴장 카드(멤버 프로필 포함)와 규칙·안내 글 위에 붙는 제목 그림.
// 글꼴과 무늬는 프로필 카드(playCard.ts)와 같은 것을 써요. 그림 도구가 없는 환경에서는 null을 돌려줘요.

export type CardLayout = 'left' | 'center' | 'title';
export const CARD_LAYOUTS: { id: CardLayout; label: string }[] = [
    { id: 'left', label: '그림 왼쪽' }, { id: 'center', label: '가운데' }, { id: 'title', label: '글자만 크게' },
];
export const CARD_PATTERNS: { id: CardBg['pattern']; label: string }[] = [
    { id: 'dots', label: '물방울' }, { id: 'stars', label: '별' }, { id: 'clouds', label: '구름' }, { id: 'hearts', label: '하트' }, { id: 'waves', label: '물결' },
    { id: 'clover', label: '클로버' }, { id: 'petals', label: '꽃잎' }, { id: 'bubbles', label: '비눗방울' }, { id: 'grid', label: '격자' }, { id: 'aurora', label: '오로라' },
];
type Bg = Omit<CardBg, 'price'>;
const free = (id: string): Bg => { const b = CARD_BGS.find(x => x.id === id)!; return { id: b.id, name: b.name, from: b.from, to: b.to, accent: b.accent, dark: b.dark, pattern: b.pattern }; };
export const MTPL_BGS: Bg[] = [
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

export interface CardOpts { bg: string; from?: string; to?: string; pattern?: string; layout: CardLayout; title: string; sub: string; picture: boolean; panel: boolean }
export const CARD_TITLE_MAX = 40, CARD_SUB_MAX = 80;
const HEX = /^#[0-9a-f]{6}$/i;
const lum = (h: string) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

export function normalizeCard(v: any, def: CardOpts): CardOpts {
    const c = v && typeof v === 'object' ? v : {};
    const s = (x: unknown, max: number, d: string) => (typeof x === 'string' ? [...x.replace(/\s+/g, ' ').trim()].slice(0, max).join('') : d);
    const custom = c.bg === 'custom';
    return {
        bg: custom || MTPL_BGS.some(b => b.id === c.bg) ? c.bg : def.bg,
        ...(custom ? { from: HEX.test(c.from) ? c.from : '#d9cdfb', to: HEX.test(c.to) ? c.to : '#f4e8ff', pattern: CARD_PATTERNS.some(p => p.id === c.pattern) ? c.pattern : 'dots' } : {}),
        layout: CARD_LAYOUTS.some(l => l.id === c.layout) ? c.layout : def.layout,
        title: s(c.title, CARD_TITLE_MAX, def.title), sub: s(c.sub, CARD_SUB_MAX, def.sub),
        picture: typeof c.picture === 'boolean' ? c.picture : def.picture, panel: typeof c.panel === 'boolean' ? c.panel : def.panel,
    };
}
function bgOf(o: CardOpts): CardBg {
    if (o.bg === 'custom') {
        const from = o.from || '#d9cdfb', to = o.to || '#f4e8ff', dark = (lum(from) + lum(to)) / 2 < 0.45;
        return { id: 'custom', name: '직접 고른 색', price: 0, from, to, accent: dark ? '#ffffff' : '#4a3f63', dark, pattern: (o.pattern || 'dots') as CardBg['pattern'] };
    }
    return { price: 0, ...(MTPL_BGS.find(b => b.id === o.bg) ?? MTPL_BGS[0]) };
}

/** 카드 그림을 그려요. 제목·설명에는 이미 이름과 멤버 수가 채워져 있어야 해요. */
export async function renderMtplCard(o: CardOpts, picture?: { url?: string | null; name: string } | null): Promise<Buffer | null> {
    const l = cardKit.canvasLib(); if (!l) return null;
    const tall = o.layout === 'center' && o.picture && !!picture, W = 960, H = tall ? 420 : 300;
    const c = l.createCanvas(W, H), x = c.getContext('2d'), b = bgOf(o), k = cardKit.inks(b);
    cardKit.background(x, b, W, H);
    if (o.panel) cardKit.box(x, 26, 26, W - 52, H - 52, 30, k.panel);
    // 패널이 없으면 글자가 무늬에 묻히지 않게 진한 색을 써요.
    const main = o.panel ? k.main : b.dark ? '#ffffff' : '#2a2636', sub = o.panel ? k.sub : b.dark ? 'rgba(255,255,255,.86)' : 'rgba(42,38,54,.82)';
    const title = cardKit.plain(o.title, ''), desc = cardKit.plain(o.sub, '');
    const face = async (cx: number, cy: number, r: number) => {
        x.beginPath(); x.arc(cx, cy, r + 7, 0, 7); x.fillStyle = b.accent; x.fill();
        x.save(); x.beginPath(); x.arc(cx, cy, r, 0, 7); x.clip(); x.fillStyle = b.from; x.fillRect(cx - r, cy - r, r * 2, r * 2);
        const img = await cardKit.avatarImage(l, picture?.url);
        if (img) x.drawImage(img, cx - r, cy - r, r * 2, r * 2); else cardKit.text(x, [...cardKit.plain(picture?.name || '', '멤버')][0], cx, cy + r * .33, Math.round(r * .95), b.accent, { bold: true, align: 'center' });
        x.restore();
    };
    if (tall) {
        await face(W / 2, 145, 78);
        cardKit.text(x, title, W / 2, 300, 50, main, { bold: true, align: 'center', max: W - 130, min: 28 });
        cardKit.text(x, desc, W / 2, 348, 26, sub, { align: 'center', max: W - 130, min: 18 });
    } else if (o.layout === 'left' && o.picture && picture) {
        await face(168, H / 2, 86);
        cardKit.text(x, title, 296, desc ? 145 : 168, 52, main, { bold: true, max: W - 296 - 64, min: 28 });
        cardKit.text(x, desc, 298, 196, 27, sub, { max: W - 298 - 64, min: 18 });
    } else if (o.layout === 'left') {
        cardKit.box(x, 70, 104, 8, 100, 4, b.accent);
        cardKit.text(x, title, 104, desc ? 148 : 170, 56, main, { bold: true, max: W - 180, min: 30 });
        cardKit.text(x, desc, 106, 200, 27, sub, { max: W - 180, min: 18 });
    } else {
        const big = o.layout === 'title';
        cardKit.text(x, title, W / 2, desc ? 160 : 178, big ? 72 : 58, main, { bold: true, align: 'center', max: W - 130, min: 30 });
        if (desc) { cardKit.text(x, desc, W / 2, 214, 27, sub, { align: 'center', max: W - 130, min: 18 }); }
    }
    return cardKit.png(c);
}
