import fs from 'node:fs';
import path from 'node:path';
import type { Canvas, Image, SKRSContext2D } from '@napi-rs/canvas';
import { addPoints, funUser, pointRank } from './fun';
import { rankOf, userStats } from './levels';
import { peekGuild, peekUser, playUser, savePlay } from './playData';
import { featuredBadges } from './playBadges';
import { bondView } from './playBonds';
import { petOf, type PetView } from './playPets';
import { minutesText, WEEKDAYS, type Activity } from './playActivity';
import { findProfanity } from './profanity';

// 프로필 카드와 활동 그래프를 그림으로 그려요. 글꼴(Pretendard)과 이모지 그림은 assets/에 들어 있어서 서버에 글꼴이 없어도 돼요.
// 그림 도구를 불러오지 못하는 환경에서는 null을 돌려주고, 부르는 쪽이 글로 대신 보여 줘요.

const ASSETS = path.join(__dirname, '..', '..', 'assets');
export type Lib = typeof import('@napi-rs/canvas');
let lib: Lib | null | undefined;
export function canvasLib(): Lib | null {
    if (lib !== undefined) return lib;
    try {
        const l = require('@napi-rs/canvas') as Lib;
        for (const [f, n] of [['Pretendard-SemiBold.woff2', 'CardText'], ['Pretendard-ExtraBold.woff2', 'CardBold']]) if (!l.GlobalFonts.registerFromPath(path.join(ASSETS, 'fonts', f), n)) throw new Error(`글꼴 ${f}`);
        lib = l;
    } catch (e) { console.error('프로필 카드 그림을 쓸 수 없어 글로 보여 줘요:', (e as Error)?.message ?? e); lib = null; }
    return lib;
}

// ── 배경 ──
type Pattern = 'dots' | 'stars' | 'clouds' | 'hearts' | 'waves' | 'clover' | 'petals' | 'bubbles' | 'grid' | 'aurora';
export interface CardBg { id: string; name: string; price: number; from: string; to: string; accent: string; dark?: boolean; pattern: Pattern }
export const CARD_BGS: CardBg[] = [
    { id: 'lavender', name: '라벤더', price: 0, from: '#d9cdfb', to: '#f4e8ff', accent: '#7a5fd0', pattern: 'dots' },
    { id: 'sky', name: '맑은 하늘', price: 0, from: '#a9d8f7', to: '#e6f5ff', accent: '#2f7fb8', pattern: 'clouds' },
    { id: 'mint', name: '민트', price: 0, from: '#b4ebd6', to: '#ecfbf3', accent: '#22855f', pattern: 'bubbles' },
    { id: 'night', name: '밤하늘', price: 0, from: '#171a38', to: '#3b3470', accent: '#b9a7f5', dark: true, pattern: 'stars' },
    { id: 'clover', name: '네잎클로버', price: 500, from: '#c9ebb2', to: '#f3fbe6', accent: '#4a8a2c', pattern: 'clover' },
    { id: 'heart', name: '하트 팡팡', price: 500, from: '#ffc4d6', to: '#fff0f4', accent: '#d14d78', pattern: 'hearts' },
    { id: 'sea', name: '파도', price: 500, from: '#7cc4ea', to: '#d9f3fb', accent: '#1f6f9c', pattern: 'waves' },
    { id: 'sakura', name: '벚꽃', price: 1000, from: '#ffd3e2', to: '#fdeaf4', accent: '#c2557f', pattern: 'petals' },
    { id: 'pixel', name: '레트로 게임', price: 1000, from: '#22163f', to: '#54226b', accent: '#ff9ad5', dark: true, pattern: 'grid' },
    { id: 'aurora', name: '오로라', price: 2000, from: '#0c2036', to: '#15324f', accent: '#7ff0cf', dark: true, pattern: 'aurora' },
];
export const cardBg = (id?: string) => CARD_BGS.find(b => b.id === id) ?? CARD_BGS[0];
export function cardStyle(guildId: string, userId: string) {
    const c = peekUser(guildId, userId).card || {};
    return { bg: cardBg(c.bg).id, bio: c.bio || '', owned: CARD_BGS.filter(b => !b.price || c.owned?.includes(b.id)).map(b => b.id) };
}
/** 배경을 골라요. 처음 고르는 유료 배경은 포인트로 사고, 산 배경은 계속 쓸 수 있어요. price는 화면에서 본 값이에요. */
export function chooseBg(guildId: string, userId: string, id: string) {
    const bg = CARD_BGS.find(b => b.id === id); if (!bg) throw new Error('배경을 다시 골라 주세요.');
    const owned = cardStyle(guildId, userId).owned.includes(id);
    if (!owned) {
        const have = funUser(guildId, userId).points;
        if (have < bg.price) throw new Error(`포인트가 모자라요. '${bg.name}' 배경은 ${bg.price.toLocaleString()}포인트이고 지금 ${have.toLocaleString()}포인트가 있어요.`);
        addPoints(guildId, userId, -bg.price, `프로필 배경: ${bg.name}`);
    }
    const c = playUser(guildId, userId).card ??= {}; c.bg = id; if (!owned) (c.owned ??= []).push(id);
    savePlay();
    return { bg, bought: !owned };
}
export function setBio(guildId: string, userId: string, raw: unknown) {
    const t = String(raw ?? '').replace(/\s+/g, ' ').trim();
    if ([...t].length > 40) throw new Error('한마디는 40자까지 쓸 수 있어요.');
    if (t && findProfanity(t, guildId, true)) throw new Error('한마디에 욕설은 쓸 수 없어요.');
    (playUser(guildId, userId).card ??= {}).bio = t; savePlay();
    return t;
}

// ── 그리기 도구 ──
/** 글꼴에 없는 이모지·한자·꾸밈 글자를 정리해요. */
export function plain(text: string, fallback = '') {
    const t = text.normalize('NFKC').replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\ufe0f\u20e3]/gu, '').replace(/[^\p{Script=Hangul}\p{Script=Latin}\p{Script=Hiragana}\p{Script=Katakana}0-9\p{P} +=<>~^|₩$★☆♥♡♪·]/gu, '').replace(/\s+/g, ' ').trim();
    return t || fallback;
}
const emojiFile = (e: string) => path.join(ASSETS, 'emoji', [...e].filter(c => c !== '\ufe0f').map(c => c.codePointAt(0)!.toString(16)).join('-') + '.png');
const emojiCache = new Map<string, Image | null>();
async function emojiImage(l: Lib, e: string) {
    if (!emojiCache.has(e)) emojiCache.set(e, await l.loadImage(fs.readFileSync(emojiFile(e))).catch(() => null));
    return emojiCache.get(e)!;
}
export const hasEmojiAsset = (e: string) => fs.existsSync(emojiFile(e));
async function emoji(l: Lib, x: SKRSContext2D, e: string, px: number, py: number, size: number) { const img = hasEmojiAsset(e) ? await emojiImage(l, e) : null; if (img) x.drawImage(img, px, py, size, size); }

const avatars = new Map<string, { at: number; img: Image | null }>();
async function avatarImage(l: Lib, url?: string | null) {
    if (!url) return null;
    let u: URL; try { u = new URL(url); } catch { return null; }
    if (u.protocol !== 'https:' || u.hostname !== 'cdn.discordapp.com') return null;
    const hit = avatars.get(url); if (hit && Date.now() - hit.at < (hit.img ? 3_600_000 : 60_000)) return hit.img;
    const img = await fetch(u, { signal: AbortSignal.timeout(4000) }).then(async r => (r.ok ? l.loadImage(Buffer.from(await r.arrayBuffer())) : null)).catch(() => null);
    if (avatars.size >= 60) avatars.delete(avatars.keys().next().value!);
    avatars.set(url, { at: Date.now(), img });
    return img;
}
export function box(x: SKRSContext2D, px: number, py: number, w: number, h: number, r: number, fill: string) { x.beginPath(); x.roundRect(px, py, w, h, r); x.fillStyle = fill; x.fill(); }
export function text(x: SKRSContext2D, t: string, px: number, py: number, size: number, color: string, o: { bold?: boolean; max?: number; align?: 'left' | 'center' | 'right'; min?: number } = {}) {
    let s = size, v = t; const font = () => { x.font = `${s}px ${o.bold ? 'CardBold' : 'CardText'}`; };
    font();
    if (o.max) {
        while (x.measureText(v).width > o.max && s > (o.min ?? size)) { s--; font(); }
        if (x.measureText(v).width > o.max) { const c = [...v]; while (c.length && x.measureText(c.join('') + '…').width > o.max) c.pop(); v = c.join('') + '…'; }
    }
    x.fillStyle = color; x.textAlign = o.align ?? 'left'; x.textBaseline = 'alphabetic'; x.fillText(v, px, py);
    return x.measureText(v).width;
}
/** 같은 그림이 늘 같은 자리에 나오게 하는 난수 */
export function rng(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
export function heart(x: SKRSContext2D, cx: number, cy: number, s: number) { x.beginPath(); x.moveTo(cx, cy + s * .9); x.bezierCurveTo(cx - s * 1.5, cy - s * .1, cx - s * .7, cy - s * 1.1, cx, cy - s * .35); x.bezierCurveTo(cx + s * .7, cy - s * 1.1, cx + s * 1.5, cy - s * .1, cx, cy + s * .9); x.fill(); }
function background(x: SKRSContext2D, b: CardBg, W: number, H: number) {
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, b.from); g.addColorStop(1, b.to); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const r = rng(b.id.length * 7919 + b.id.charCodeAt(0)), white = (a: number) => `rgba(255,255,255,${a})`;
    x.save();
    if (b.pattern === 'dots') { x.fillStyle = white(.45); for (let i = 0; i < W; i += 36) for (let j = 0; j < H; j += 36) { x.beginPath(); x.arc(i + (j / 36 % 2 ? 18 : 0), j, 4, 0, 7); x.fill(); } }
    else if (b.pattern === 'stars') for (let i = 0; i < 130; i++) { x.fillStyle = white(.25 + r() * .7); x.beginPath(); x.arc(r() * W, r() * H, .8 + r() * 2.2, 0, 7); x.fill(); }
    else if (b.pattern === 'clouds') for (let i = 0; i < 9; i++) { const cx = r() * W, cy = r() * H, s = 26 + r() * 30; x.fillStyle = white(.6); x.beginPath(); for (const [dx, dy, k] of [[-1.1, .2, .7], [0, 0, 1], [1.1, .25, .75], [.5, -.4, .7]]) { x.moveTo(cx + dx * s + k * s, cy + dy * s); x.arc(cx + dx * s, cy + dy * s, k * s, 0, 7); } x.fill(); }
    else if (b.pattern === 'hearts') for (let i = 0; i < 46; i++) { x.fillStyle = i % 3 ? white(.65) : 'rgba(240,110,150,.35)'; heart(x, r() * W, r() * H, 8 + r() * 16); }
    else if (b.pattern === 'waves') for (let k = 0; k < 7; k++) { x.fillStyle = white(.13 + k * .03); x.beginPath(); const y = H * (.12 + k * .14); x.moveTo(0, H); x.lineTo(0, y); for (let i = 0; i <= W; i += 12) x.lineTo(i, y + Math.sin(i / 70 + k * 1.3) * 14); x.lineTo(W, H); x.fill(); }
    else if (b.pattern === 'clover') for (let i = 0; i < 34; i++) { const s = 8 + r() * 9; x.save(); x.translate(r() * W, r() * H); x.rotate(r() * 6.3); x.fillStyle = i % 3 ? 'rgba(90,160,60,.28)' : white(.55); for (let q = 0; q < 4; q++) { x.rotate(Math.PI / 2); heart(x, 0, -s * 1.05, s * .8); } x.restore(); }
    else if (b.pattern === 'petals') for (let i = 0; i < 70; i++) { x.save(); x.translate(r() * W, r() * H); x.rotate(r() * 6.3); const s = 7 + r() * 10; x.fillStyle = i % 2 ? white(.7) : 'rgba(240,130,170,.4)'; x.beginPath(); x.ellipse(0, 0, s, s * .55, 0, 0, 7); x.fill(); x.restore(); }
    else if (b.pattern === 'bubbles') for (let i = 0; i < 40; i++) { x.beginPath(); x.arc(r() * W, r() * H, 6 + r() * 34, 0, 7); x.fillStyle = white(.25); x.fill(); x.strokeStyle = white(.6); x.lineWidth = 1.5; x.stroke(); }
    else if (b.pattern === 'grid') { x.strokeStyle = 'rgba(255,154,213,.22)'; x.lineWidth = 1; for (let i = 0; i < W; i += 30) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); } for (let j = 0; j < H; j += 30) { x.beginPath(); x.moveTo(0, j); x.lineTo(W, j); x.stroke(); } for (let i = 0; i < 40; i++) { x.fillStyle = ['rgba(255,154,213,.5)', 'rgba(125,223,255,.45)', 'rgba(255,226,122,.45)'][i % 3]; x.fillRect(Math.floor(r() * W / 30) * 30, Math.floor(r() * H / 30) * 30, 30, 30); } }
    else for (let k = 0; k < 4; k++) { const y = H * (.15 + k * .16), gr = x.createLinearGradient(0, y - 60, 0, y + 90); const c = ['127,240,207', '122,170,255', '190,140,255', '127,240,207'][k]; gr.addColorStop(0, `rgba(${c},0)`); gr.addColorStop(.5, `rgba(${c},.42)`); gr.addColorStop(1, `rgba(${c},0)`); x.fillStyle = gr; x.beginPath(); x.moveTo(0, y); for (let i = 0; i <= W; i += 16) x.lineTo(i, y - 50 + Math.sin(i / 120 + k) * 34); for (let i = W; i >= 0; i -= 16) x.lineTo(i, y + 80 + Math.sin(i / 120 + k) * 34); x.fill(); }
    x.restore();
}
const inks = (b: CardBg) => b.dark ? { panel: 'rgba(18,18,38,.84)', tile: 'rgba(255,255,255,.10)', main: '#f6f3ff', sub: '#c3bddb', track: 'rgba(255,255,255,.18)' } : { panel: 'rgba(255,255,255,.80)', tile: 'rgba(255,255,255,.85)', main: '#2a2636', sub: '#6d6780', track: 'rgba(40,30,70,.12)' };
const png = (c: Canvas) => c.encode('png');
/** 다른 카드 그림(관리 템플릿 환영 카드)도 같은 글꼴·무늬로 그릴 수 있게 열어 둬요. */
export const cardKit = { canvasLib, background, avatarImage, box, text, emoji, inks, png, plain: (t: string, f = '') => plain(t, f) };

export interface CardInput { name: string; avatarUrl?: string | null; partnerName?: (id: string) => string; bg?: string }
/** 프로필 카드 그림(960×540). bg를 주면 사지 않은 배경도 미리 볼 수 있어요. */
export async function renderCard(guildId: string, userId: string, o: CardInput): Promise<Buffer | null> {
    const l = canvasLib(); if (!l) return null;
    const W = 960, H = 540, c = l.createCanvas(W, H), x = c.getContext('2d');
    const style = cardStyle(guildId, userId), b = cardBg(o.bg || style.bg), k = inks(b);
    const f = funUser(guildId, userId), lv = userStats(guildId, userId), rank = pointRank(guildId, userId), pet = petOf(guildId, userId), badges = featuredBadges(guildId, userId);
    const couple = (peekGuild(guildId)?.bonds || []).find(z => z.type === 'couple' && (z.a === userId || z.b === userId));
    background(x, b, W, H);
    box(x, 28, 28, W - 56, H - 56, 32, k.panel);
    // 아바타
    const ax = 60, ay = 60, as = 148, av = await avatarImage(l, o.avatarUrl), name = plain(o.name, '멤버');
    x.beginPath(); x.arc(ax + as / 2, ay + as / 2, as / 2 + 6, 0, 7); x.fillStyle = b.accent; x.fill();
    x.save(); x.beginPath(); x.arc(ax + as / 2, ay + as / 2, as / 2, 0, 7); x.clip(); x.fillStyle = b.from; x.fillRect(ax, ay, as, as);
    if (av) x.drawImage(av, ax, ay, as, as); else text(x, [...name][0], ax + as / 2, ay + as / 2 + 24, 68, b.accent, { bold: true, align: 'center' });
    x.restore();
    // 이름·칭호·한마디
    const tx = 240, title = f.title ? plain(f.title) : ''; let ny = 108;
    if (title) { x.font = '19px CardBold'; const w = Math.min(320, x.measureText(title).width) + 26; box(x, tx, 52, w, 32, 16, b.accent); text(x, title, tx + 13, 75, 19, b.dark ? '#1b1730' : '#fff', { bold: true, max: 320 }); ny = 127; }
    text(x, name, tx, ny, 42, k.main, { bold: true, max: 640, min: 28 });
    text(x, plain(style.bio) || '아직 한마디가 없어요', tx, ny + 31, 20, k.sub, { max: 640 });
    // 레벨 막대
    const ly = 203; text(x, `레벨 ${lv.level}`, tx, ly, 22, b.accent, { bold: true });
    text(x, `${lv.current.toLocaleString()} / ${lv.needed.toLocaleString()} XP${lv.xp ? ` · ${rankOf(guildId, userId).rank}위` : ''}`, W - 64, ly, 17, k.sub, { align: 'right' });
    const bw = W - 64 - tx; box(x, tx, ly + 10, bw, 14, 7, k.track); const p = Math.min(1, lv.current / lv.needed); if (p > 0) box(x, tx, ly + 10, Math.max(14, bw * p), 14, 7, b.accent);
    // 숫자 네 칸
    const tiles: [string, string][] = [['포인트', f.points.toLocaleString() + (rank.rank ? ` · ${rank.rank}위` : '')], ['최고 연속 출석', `${f.bestStreak}일`], ['음성방', `${Math.floor(lv.voiceMinutes / 60).toLocaleString()}시간`], ['게임 승리', `${Object.values(f.wins).reduce((a, z) => a + (z || 0), 0).toLocaleString()}승`]];
    const gap = 14, tw = (W - 120 - gap * 3) / 4;
    tiles.forEach(([a, v], i) => { const px = 60 + i * (tw + gap); box(x, px, 246, tw, 84, 18, k.tile); text(x, a, px + 18, 276, 16, k.sub); text(x, v, px + 18, 312, 26, k.main, { bold: true, max: tw - 36, min: 17 }); });
    // 대표 뱃지
    const by = 346, bh = 138, side = 268, bbw = W - 120 - side - gap; box(x, 60, by, bbw, bh, 18, k.tile); text(x, '대표 뱃지', 78, by + 30, 16, k.sub);
    if (!badges.length) text(x, '출석하고 게임하면 뱃지를 얻어요', 78, by + 84, 20, k.sub);
    for (const [i, z] of badges.entries()) { const cw = (bbw - 36) / 5, cx = 78 + i * cw + cw / 2; await emoji(l, x, z.emoji, cx - 27, by + 40, 54); text(x, z.name, cx, by + 120, 15, k.main, { align: 'center', max: cw - 8, min: 12 }); }
    // 펫·커플
    const sx = W - 60 - side, hh = (bh - 12) / 2; box(x, sx, by, side, hh, 18, k.tile); box(x, sx, by + hh + 12, side, hh, 18, k.tile);
    await emoji(l, x, pet?.emoji || '🐾', sx + 14, by + 12, 40); text(x, pet ? plain(pet.name, '펫') : '아직 펫이 없어요', sx + 66, by + (pet ? 29 : 39), pet ? 19 : 17, pet ? k.main : k.sub, { bold: !!pet, max: side - 82 }); if (pet) text(x, `${pet.stageName} ${pet.speciesName} · 레벨 ${pet.level}`, sx + 66, by + 51, 15, k.sub, { max: side - 82 });
    const y2 = by + hh + 12; await emoji(l, x, '💕', sx + 14, y2 + 12, 40);
    if (couple) { const v = bondView(guildId, couple, userId); text(x, plain(o.partnerName?.(v.partner) || '', '내 짝꿍'), sx + 66, y2 + 29, 19, k.main, { bold: true, max: side - 82 }); text(x, `함께한 지 ${v.days.toLocaleString()}일`, sx + 66, y2 + 51, 15, k.sub); }
    else text(x, '아직 커플이 아니에요', sx + 66, y2 + 39, 17, k.sub);
    return png(c);
}

/** 이번 주 음성 활동 그래프(960×500). 진한 막대가 이번 주, 옅은 막대가 지난주예요. */
export async function renderActivity(name: string, a: Activity, bgId?: string): Promise<Buffer | null> {
    const l = canvasLib(); if (!l) return null;
    const W = 960, H = 500, c = l.createCanvas(W, H), x = c.getContext('2d'), b = cardBg(bgId), k = inks(b);
    background(x, b, W, H); box(x, 28, 28, W - 56, H - 56, 32, b.dark ? 'rgba(18,18,38,.84)' : 'rgba(255,255,255,.92)');
    text(x, `${plain(name, '멤버')}님의 이번 주 음성방`, 60, 84, 28, k.main, { bold: true, max: 560 });
    text(x, minutesText(a.total), 60, 130, 38, b.accent, { bold: true });
    const diff = a.total - a.prevSoFar;
    text(x, a.prevTotal ? (diff === 0 ? '지난주 이맘때와 똑같아요' : `지난주 이맘때보다 ${minutesText(Math.abs(diff))} ${diff > 0 ? '더' : '덜'} 놀았어요`) : '지난주 기록은 아직 없어요', W - 60, 84, 18, k.sub, { align: 'right' });
    box(x, W - 218, 112, 16, 16, 4, b.accent); text(x, '이번 주', W - 196, 126, 16, k.sub); box(x, W - 130, 112, 16, 16, 4, k.track); text(x, '지난주', W - 108, 126, 16, k.sub);
    const top = 190, bottom = 404, max = Math.max(60, ...a.voice, ...a.prev), cw = (W - 120) / 7;
    x.fillStyle = k.track; x.fillRect(60, bottom, W - 120, 2);
    WEEKDAYS.forEach((d, i) => {
        const cx = 60 + i * cw + cw / 2, h = (v: number) => (v ? Math.max(6, (v / max) * (bottom - top)) : 0), bar = (px: number, v: number, color: string) => { const z = h(v); if (!z) return; x.beginPath(); x.roundRect(px, bottom - z, 34, z, [Math.min(8, z), Math.min(8, z), 0, 0]); x.fillStyle = color; x.fill(); };
        bar(cx - 37, a.prev[i], k.track); bar(cx + 3, a.voice[i], b.accent);
        if (a.voice[i]) text(x, minutesText(a.voice[i]), cx + 20, bottom - h(a.voice[i]) - 9, 15, k.main, { align: 'center', max: cw + 10, min: 12 });
        text(x, d + (i === a.today ? ' (오늘)' : ''), cx, bottom + 32, 18, i === a.today ? b.accent : k.sub, { align: 'center', bold: i === a.today });
    });
    return png(c);
}

const EVOLVE_BG: Record<string, string> = { egg: 'mint', baby: 'mint', adult: 'sky', legend: 'heart', star: 'night', myth: 'pixel', cosmos: 'aurora' };
/** 펫이 진화했을 때 채널에 올리는 카드(960×480) */
export async function renderEvolve(pet: PetView, owner: string): Promise<Buffer | null> {
    const l = canvasLib(); if (!l) return null;
    const W = 960, H = 480, c = l.createCanvas(W, H), x = c.getContext('2d'), b = cardBg(EVOLVE_BG[pet.stage]), k = inks(b);
    background(x, b, W, H); box(x, 28, 28, W - 56, H - 56, 32, k.panel);
    // 단계가 높을수록 펫 뒤의 고리가 늘어나요.
    const cx = 240, cy = 240, rings = ['egg', 'baby', 'adult', 'legend', 'star', 'myth', 'cosmos'].indexOf(pet.stage);
    x.strokeStyle = b.accent; for (let i = 0; i < rings; i++) { x.globalAlpha = 0.65 - i * 0.09; x.lineWidth = 5; x.beginPath(); x.arc(cx, cy, 112 + i * 10, 0, 7); x.stroke(); } x.globalAlpha = 1;
    x.beginPath(); x.arc(cx, cy, 104, 0, 7); x.fillStyle = k.tile; x.fill();
    await emoji(l, x, pet.emoji, cx - 72, cy - 72, 144);
    if (pet.crown) await emoji(l, x, pet.crown, cx + 44, cy - 124, 64);
    const tx = 440, max = W - 60 - tx; text(x, pet.stage === 'baby' ? '알에서 태어났어요' : `${pet.stageName} 단계로 진화했어요`, tx, 152, 26, b.accent, { bold: true, max });
    text(x, plain(pet.name, '펫'), tx, 218, 56, k.main, { bold: true, max, min: 34 });
    text(x, `${pet.stageName} ${pet.speciesName} · 레벨 ${pet.level}`, tx, 264, 26, k.sub, { max });
    text(x, `${plain(owner, '멤버')}님과 함께한 지 ${Math.floor((Date.now() - pet.bornAt) / 86_400_000) + 1}일째`, tx, 330, 22, k.main, { max, min: 16 });
    return png(c);
}
