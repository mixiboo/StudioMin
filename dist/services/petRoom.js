"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ANCHORS = exports.hasRoomArt = exports.EXTRA_ART = void 0;
exports.drawPet = drawPet;
exports.renderRoom = renderRoom;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const playCard_1 = require("./playCard");
const petHouseItems_1 = require("./petHouseItems");
const ROOM = node_path_1.default.join(__dirname, '..', '..', 'assets', 'room');
exports.EXTRA_ART = ['🏮', '🎵', '🎶'];
const KEEP = 40, images = new Map(), edges = new Map();
const file = (e) => node_path_1.default.join(ROOM, [...e].filter(c => c !== '\ufe0f').map(c => c.codePointAt(0).toString(16)).join('-') + '.webp');
const hasRoomArt = (e) => node_fs_1.default.existsSync(file(e));
exports.hasRoomArt = hasRoomArt;
async function art(l, e) {
    try {
        const img = images.get(e) ?? await l.loadImage(node_fs_1.default.readFileSync(file(e)));
        images.delete(e);
        images.set(e, img);
        if (images.size > KEEP)
            images.delete(images.keys().next().value);
        let edge = edges.get(e);
        if (!edge) {
            const n = 128, c = l.createCanvas(n, n), x = c.getContext('2d');
            x.drawImage(img, 0, 0, n, n);
            const d = x.getImageData(0, 0, n, n).data;
            let x0 = n, y0 = n, x1 = 0, y1 = 0;
            for (let y = 0; y < n; y++)
                for (let i = 0; i < n; i++)
                    if (d[(y * n + i) * 4 + 3] > 24) {
                        if (i < x0)
                            x0 = i;
                        if (i > x1)
                            x1 = i;
                        if (y < y0)
                            y0 = y;
                        if (y > y1)
                            y1 = y;
                    }
            edges.set(e, edge = { l: x0 / n, t: y0 / n, r: (x1 + 1) / n, b: (y1 + 1) / n });
        }
        return { img, ...edge };
    }
    catch {
        return null;
    }
}
exports.ANCHORS = {
    '🥚': { hat: [64, 20, 56], neck: [64, 84, 90] }, '🐶': { hat: [64, 24, 62], neck: [64, 118, 62] }, '🐕': { hat: [60, 12, 46], neck: [50, 70, 40] }, '🐱': { hat: [64, 36, 52], neck: [64, 118, 66] }, '🐈': { hat: [44, 22, 38], neck: [52, 62, 34] },
    '🐰': { hat: [64, 62, 46], neck: [64, 122, 50] }, '🐇': { hat: [44, 48, 32], neck: [56, 86, 32] }, '🐹': { hat: [64, 32, 58], neck: [64, 118, 76] }, '🐿️': { hat: [28, 42, 30], neck: [34, 76, 28] }, '🐥': { hat: [64, 10, 46], neck: [64, 60, 52] }, '🐧': { hat: [58, 10, 34], neck: [62, 46, 40] },
    '🦊': { hat: [64, 36, 48], neck: [64, 118, 44] }, '🐴': { hat: [52, 24, 32], neck: [88, 88, 52] }, '🦄': { hat: [66, 20, 32], neck: [92, 92, 50] }, '🐲': { hat: [64, 22, 40], neck: [64, 122, 50] }, '🐉': { hat: [54, 14, 32], neck: [62, 58, 26] },
    '🐤': { hat: [36, 16, 38], neck: [42, 60, 42] }, '🐓': { hat: [42, 22, 28], neck: [44, 58, 32] }, '🐷': { hat: [64, 24, 58], neck: [64, 118, 76] }, '🐖': { hat: [36, 38, 36], neck: [48, 88, 34] }, '🐭': { hat: [64, 42, 46], neck: [64, 120, 60] }, '🐁': { hat: [48, 32, 24], neck: [64, 64, 24] },
    '🐸': { hat: [64, 34, 40], neck: [64, 118, 80] }, '🐼': { hat: [64, 16, 62], neck: [64, 116, 72] }, '🐨': { hat: [64, 22, 54], neck: [64, 116, 62] }, '🐻': { hat: [64, 16, 62], neck: [64, 116, 74] }, '🐣': { hat: [64, 12, 44], neck: [64, 60, 52] }, '🦆': { hat: [50, 8, 30], neck: [50, 48, 26] },
    '🐛': { hat: [30, 17, 36], neck: [38, 46, 34] }, '🦋': { hat: [64, 41, 18], neck: [65, 54, 16] }, '🦩': { hat: [49, 7, 22], neck: [38, 50, 18] }, '🦝': { hat: [25, 62, 28, -8], neck: [38, 94, 26] }, '⛄': { hat: [64, 31, 48], neck: [64, 68, 50] },
    '🐢': { hat: [28, 56, 34], neck: [46, 92, 26] }, '🦔': { hat: [44, 52, 34, -24], neck: [46, 100, 26] }, '🐑': { hat: [40, 26, 38, -10], neck: [38, 82, 34] }, '🐏': { hat: [42, 22, 34], neck: [40, 88, 30] }, '🐵': { hat: [64, 22, 58], neck: [64, 109, 60] }, '🐒': { hat: [46, 22, 38], neck: [54, 78, 30] },
    '🐯': { hat: [64, 14, 54], neck: [64, 118, 66] }, '🐅': { hat: [32, 32, 32], neck: [42, 76, 30] }, '🦁': { hat: [64, 18, 58], neck: [64, 114, 56] }, '🐺': { hat: [64, 38, 44], neck: [64, 118, 44] }, '🦉': { hat: [64, 22, 50], neck: [64, 64, 56] },
    '🐬': { hat: [52, 14, 34, 4], neck: [70, 60, 40, 24] }, '🦈': { hat: [42, 22, 32], neck: [60, 58, 40, 10] }, '🦚': { hat: [64, 36, 20], neck: [64, 72, 20] }, '🦕': { hat: [32, 8, 26], neck: [28, 58, 22] }, '🦖': { hat: [30, 24, 30], neck: [44, 58, 28] }, '🐳': { hat: [42, 56, 36, 12], neck: [76, 92, 40, 20] }, '🐋': { hat: [42, 50, 38, 12], neck: [76, 92, 40, 20] }, '👻': { hat: [62, 8, 46], neck: [58, 88, 66] },
};
const FALLBACK = { hat: [64, 18, 52], neck: [64, 104, 56] };
const TAU = Math.PI * 2;
const dot = (x, cx, cy, r, c) => { x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fillStyle = c; x.fill(); };
function flower(x, cx, cy, r, c, mid = '#ffd75e') { for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5 - Math.PI / 2;
    dot(x, cx + Math.cos(a) * r * .62, cy + Math.sin(a) * r * .62, r * .52, c);
} dot(x, cx, cy, r * .34, mid); }
function star(x, cx, cy, r, c, points = 5, inner = .45) { x.beginPath(); for (let i = 0; i < points * 2; i++) {
    const a = i * Math.PI / points - Math.PI / 2, k = i % 2 ? r * inner : r;
    x.lineTo(cx + Math.cos(a) * k, cy + Math.sin(a) * k);
} x.closePath(); x.fillStyle = c; x.fill(); }
const HATS = {
    h_santa: (x, w) => {
        x.beginPath();
        x.moveTo(-w * .46, -w * .06);
        x.bezierCurveTo(-w * .36, -w * .78, w * .2, -w * 1.02, w * .66, -w * .5);
        x.bezierCurveTo(w * .4, -w * .56, w * .42, -w * .3, w * .46, -w * .06);
        x.closePath();
        x.fillStyle = '#e53a45';
        x.fill();
        x.beginPath();
        x.moveTo(w * .1, -w * .74);
        x.quadraticCurveTo(w * .3, -w * .5, w * .34, -w * .12);
        x.strokeStyle = 'rgba(150,20,35,.35)';
        x.lineWidth = w * .035;
        x.stroke();
        dot(x, w * .68, -w * .44, w * .135, '#fff');
        dot(x, w * .65, -w * .47, w * .05, '#f1f3f8');
        (0, playCard_1.box)(x, -w * .57, -w * .16, w * 1.14, w * .25, w * .125, '#fff');
        x.fillStyle = 'rgba(120,130,160,.14)';
        x.fillRect(-w * .5, w * .02, w, w * .035);
    },
    h_party: (x, w) => {
        const h = w * 1.02, b = w * .36;
        x.save();
        x.beginPath();
        x.moveTo(-b, 0);
        x.lineTo(0, -h);
        x.lineTo(b, 0);
        x.quadraticCurveTo(0, w * .12, -b, 0);
        x.closePath();
        x.fillStyle = '#7fc8f5';
        x.fill();
        x.clip();
        ['#ff8fb4', '#ffd75e', '#b79bf7'].forEach((c, i) => { x.strokeStyle = c; x.lineWidth = w * .1; x.beginPath(); x.moveTo(-w * .5, -h * (.12 + i * .3)); x.lineTo(w * .5, -h * (.32 + i * .3)); x.stroke(); });
        x.restore();
        for (let i = 0; i < 7; i++) {
            const a = i * TAU / 7;
            dot(x, Math.cos(a) * w * .07, -h + Math.sin(a) * w * .07, w * .065, i % 2 ? '#ffd75e' : '#ff8fb4');
        }
    },
    h_bunny: (x, w) => {
        x.strokeStyle = '#ff9fc0';
        x.lineWidth = w * .1;
        x.lineCap = 'round';
        x.beginPath();
        x.moveTo(-w * .46, w * .04);
        x.quadraticCurveTo(0, -w * .22, w * .46, w * .04);
        x.stroke();
        for (const s of [-1, 1]) {
            x.save();
            x.translate(s * w * .22, -w * .1);
            x.rotate(s * .2);
            x.beginPath();
            x.ellipse(0, -w * .42, w * .155, w * .46, 0, 0, TAU);
            x.fillStyle = '#fff';
            x.fill();
            x.strokeStyle = 'rgba(170,150,190,.35)';
            x.lineWidth = w * .02;
            x.stroke();
            x.beginPath();
            x.ellipse(0, -w * .4, w * .078, w * .32, 0, 0, TAU);
            x.fillStyle = '#ffc2d6';
            x.fill();
            x.restore();
        }
    },
    h_halo: (x, w) => { for (const [lw, c] of [[.2, 'rgba(255,226,122,.35)'], [.105, '#ffd34d'], [.035, '#fff4c4']]) {
        x.beginPath();
        x.ellipse(0, -w * .4, w * .42, w * .13, 0, 0, TAU);
        x.strokeStyle = c;
        x.lineWidth = w * lw;
        x.stroke();
    } },
};
const HAT_ART = { h_sprout: [.62, .04], h_flower: [.5, .16, .3], h_ribbon: [.74, .2], h_cap: [1.24, .2, -.06], h_straw: [1.7, .26], h_top: [1.3, .16], h_grad: [1.4, .3], h_crown: [.98, .12] };
function arcPoint(w, t, sag) { return [(t - .5) * w, Math.sin(t * Math.PI) * sag - sag * .5]; }
const scarf = (main, dark, tip) => (x, w) => {
    const band = (c, lw, dy = 0) => { x.beginPath(); x.moveTo(-w * .46, -w * .06 + dy); x.quadraticCurveTo(0, w * .3 + dy, w * .46, -w * .06 + dy); x.strokeStyle = c; x.lineWidth = lw; x.lineCap = 'round'; x.stroke(); };
    x.save();
    x.translate(w * .2, w * .12);
    x.rotate(-.12);
    (0, playCard_1.box)(x, -w * .12, 0, w * .25, w * .42, w * .05, dark);
    x.fillStyle = tip;
    x.fillRect(-w * .12, w * .27, w * .25, w * .06);
    for (let i = 0; i < 4; i++) {
        x.fillStyle = dark;
        x.fillRect(-w * .11 + i * w * .064, w * .4, w * .036, w * .08);
    }
    x.restore();
    band(main, w * .24);
    band('rgba(255,255,255,.28)', w * .045, -w * .05);
    (0, playCard_1.box)(x, w * .07, w * .0, w * .23, w * .24, w * .08, main);
};
const NECKS = {
    n_scarf: scarf('#e8505b', '#c93a47', '#fff'), n_bluescarf: scarf('#6db8ee', '#4a98d3', '#fff'),
    n_bell: (x, w) => { x.beginPath(); x.moveTo(-w * .46, -w * .08); x.quadraticCurveTo(0, w * .24, w * .46, -w * .08); x.strokeStyle = '#e8505b'; x.lineWidth = w * .1; x.lineCap = 'round'; x.stroke(); const r = Math.max(6, w * .15); dot(x, 0, w * .2, r, '#e2a52a'); dot(x, -r * .1, w * .2 - r * .12, r * .84, '#ffd34d'); x.strokeStyle = '#a8731a'; x.lineWidth = r * .16; x.beginPath(); x.moveTo(-r * .8, w * .2 + r * .12); x.lineTo(r * .8, w * .2 + r * .12); x.stroke(); dot(x, 0, w * .2 + r * .42, r * .18, '#7a4f0c'); dot(x, -r * .38, w * .2 - r * .42, r * .17, '#fff6d2'); },
    n_bow: (x, w) => { const s = Math.max(12, w * .34); for (const k of [-1, 1]) {
        x.beginPath();
        x.moveTo(0, 0);
        x.bezierCurveTo(k * s * .4, -s * .62, k * s * 1.05, -s * .62, k * s, 0);
        x.bezierCurveTo(k * s * 1.05, s * .62, k * s * .4, s * .62, 0, 0);
        x.fillStyle = '#7a5fd0';
        x.fill();
        x.beginPath();
        x.moveTo(k * s * .22, 0);
        x.lineTo(k * s * .72, -s * .12);
        x.moveTo(k * s * .22, 0);
        x.lineTo(k * s * .72, s * .14);
        x.strokeStyle = 'rgba(45,25,100,.35)';
        x.lineWidth = s * .07;
        x.lineCap = 'round';
        x.stroke();
    } (0, playCard_1.box)(x, -s * .2, -s * .25, s * .4, s * .5, s * .14, '#5d43b3'); },
    n_tie: (x, w) => { const s = Math.max(12, w * .3); x.beginPath(); x.moveTo(-s * .24, s * .1); x.lineTo(s * .24, s * .1); x.lineTo(s * .42, s * 1.5); x.lineTo(0, s * 1.95); x.lineTo(-s * .42, s * 1.5); x.closePath(); x.fillStyle = '#3f6fc4'; x.fill(); x.save(); x.clip(); x.strokeStyle = '#ffd75e'; x.lineWidth = s * .13; for (let i = 0; i < 4; i++) {
        x.beginPath();
        x.moveTo(-s, s * (.75 + i * .42));
        x.lineTo(s, s * (.25 + i * .42));
        x.stroke();
    } x.restore(); x.beginPath(); x.moveTo(-s * .38, -s * .24); x.lineTo(s * .38, -s * .24); x.lineTo(s * .22, s * .2); x.lineTo(-s * .22, s * .2); x.closePath(); x.fillStyle = '#2f56a0'; x.fill(); },
    n_lei: (x, w) => { const n = Math.max(6, Math.round(w / 9)), c = ['#ff8fb4', '#ffb45e', '#fff', '#c39bf7']; for (let i = 0; i <= n; i++) {
        const [px, py] = arcPoint(w * .98, i / n, w * .42);
        flower(x, px, py, Math.max(5.5, w * .115), c[i % 4], i % 4 === 2 ? '#ffb45e' : '#ffe27a');
    } },
    n_pearl: (x, w) => { const n = Math.max(8, Math.round(w / 6)); for (let i = 0; i <= n; i++) {
        const [px, py] = arcPoint(w * .94, i / n, w * .4), r = Math.max(3.2, w * .058);
        dot(x, px, py, r, '#cdbfe6');
        dot(x, px - r * .12, py - r * .14, r * .84, '#fbf8ff');
        dot(x, px - r * .3, py - r * .34, r * .26, '#fff');
    } },
};
const AURAS = {
    a_heart: (x, s) => { const r = (0, playCard_1.rng)(11); for (let i = 0; i < 13; i++) {
        const a = Math.PI * (1.04 + i / 12 * .92), d = s * (.54 + r() * .16);
        x.fillStyle = ['#ff8fb4', '#ff6f9c', '#ffc2d6'][i % 3];
        (0, playCard_1.heart)(x, Math.cos(a) * d, Math.sin(a) * d * .98 + s * .12, s * (.034 + r() * .036));
    } },
    a_spark: (x, s) => { const r = (0, playCard_1.rng)(5); for (let i = 0; i < 15; i++) {
        const a = Math.PI * (1 + i / 14), d = s * (.54 + r() * .18);
        star(x, Math.cos(a) * d, Math.sin(a) * d + s * .12, s * (.03 + r() * .055), ['#ffd34d', '#fff2b0', '#ffb84d'][i % 3], 4, .28);
    } },
    a_snow: (x, s) => { const r = (0, playCard_1.rng)(23); x.lineCap = 'round'; for (let i = 0; i < 13; i++) {
        const a = Math.PI * (1 + i / 12), d = s * (.55 + r() * .17), px = Math.cos(a) * d, py = Math.sin(a) * d + s * .12, q = s * (.03 + r() * .035);
        x.strokeStyle = i % 2 ? '#8fd0f5' : '#d8f1ff';
        x.lineWidth = q * .26;
        for (let k = 0; k < 3; k++) {
            const b = k * Math.PI / 3 + r();
            x.beginPath();
            x.moveTo(px - Math.cos(b) * q, py - Math.sin(b) * q);
            x.lineTo(px + Math.cos(b) * q, py + Math.sin(b) * q);
            x.stroke();
        }
    } },
    a_petal: (x, s) => { const r = (0, playCard_1.rng)(9); for (let i = 0; i < 20; i++) {
        const a = Math.PI * (.98 + i / 19 * 1.04), d = s * (.52 + r() * .22);
        x.save();
        x.translate(Math.cos(a) * d, Math.sin(a) * d + s * .12);
        x.rotate(r() * TAU);
        x.beginPath();
        x.ellipse(0, 0, s * .05, s * .027, 0, 0, TAU);
        x.fillStyle = ['#ffb3cd', '#ffd3e2', '#ff93b8'][i % 3];
        x.fill();
        x.restore();
    } },
    a_note: (x, s, n) => { if (!n)
        return; const r = (0, playCard_1.rng)(3); for (let i = 0; i < 6; i++) {
        const a = Math.PI * (1.02 + i / 5 * .96), d = s * (.6 + (i % 2) * .09), q = s * (.13 + r() * .05);
        x.save();
        x.translate(Math.cos(a) * d, Math.sin(a) * d + s * .12);
        x.rotate((r() - .5) * .7);
        x.drawImage(n.img, -q / 2, -q / 2, q, q);
        x.restore();
    } },
    a_rainbow: (x, s) => { ['#ff7a85', '#ffb45e', '#ffe27a', '#8fdc9a', '#7fc8f5', '#b79bf7'].forEach((c, i) => { x.beginPath(); x.arc(0, s * .3, s * (.72 - i * .042), Math.PI, 0); x.strokeStyle = c; x.lineWidth = s * .045; x.globalAlpha = .9; x.stroke(); }); x.globalAlpha = 1; },
    a_wing: (x, s) => { for (const k of [-1, 1]) {
        x.save();
        x.scale(k, 1);
        for (const [len, w, a, c] of [[.66, .15, -.62, '#e4e9fb'], [.6, .14, -.3, '#f0f3ff'], [.5, .13, .02, '#e8edfd'], [.38, .11, .34, '#f6f8ff']]) {
            x.save();
            x.translate(s * .16, s * .02);
            x.rotate(a);
            x.beginPath();
            x.moveTo(0, 0);
            x.bezierCurveTo(s * len * .4, -s * w * 1.5, s * len, -s * w * 1.1, s * len, -s * w * .1);
            x.bezierCurveTo(s * len * .9, s * w * .7, s * len * .4, s * w * .7, 0, 0);
            x.fillStyle = c;
            x.fill();
            x.strokeStyle = 'rgba(130,140,190,.4)';
            x.lineWidth = s * .009;
            x.stroke();
            x.restore();
        }
        x.restore();
    } },
};
const W = 960, H = 600, FLOOR = 376;
const grad = (x, y0, y1, a, b) => { const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
const WALLS = {
    w_lavender: x => { x.fillStyle = grad(x, 0, FLOOR, '#dcd1fb', '#ece4ff'); x.fillRect(0, 0, W, FLOOR); for (let j = 0; j < 9; j++)
        for (let i = 0; i < 22; i++)
            dot(x, i * 46 + (j % 2 ? 23 : 0), 22 + j * 44, 4.5, 'rgba(255,255,255,.7)'); },
    w_cloud: x => { x.fillStyle = grad(x, 0, FLOOR, '#a9d9f7', '#dff2fd'); x.fillRect(0, 0, W, FLOOR); const r = (0, playCard_1.rng)(41); for (let i = 0; i < 12; i++) {
        const cx = (i % 4) * 260 + 60 + r() * 90, cy = 46 + Math.floor(i / 4) * 118 + r() * 34, s = 18 + r() * 13;
        for (const [dx, dy, k] of [[-1.15, .2, .72], [0, 0, 1], [1.15, .24, .78], [.5, -.42, .72]])
            dot(x, cx + dx * s, cy + dy * s, k * s, 'rgba(255,255,255,.75)');
    } },
    w_mint: x => { x.fillStyle = '#d3f2e4'; x.fillRect(0, 0, W, FLOOR); x.fillStyle = '#e9faf2'; for (let i = 0; i < W; i += 64)
        x.fillRect(i, 0, 32, FLOOR); x.fillStyle = 'rgba(80,170,130,.16)'; for (let i = 0; i < W; i += 32)
        x.fillRect(i, 0, 2, FLOOR); },
    w_heart: x => { x.fillStyle = grad(x, 0, FLOOR, '#ffd0de', '#ffe8ef'); x.fillRect(0, 0, W, FLOOR); for (let j = 0; j < 7; j++)
        for (let i = 0; i < 16; i++) {
            x.fillStyle = (i + j) % 3 ? 'rgba(255,255,255,.75)' : 'rgba(245,120,160,.42)';
            (0, playCard_1.heart)(x, i * 64 + (j % 2 ? 32 : 0), 28 + j * 56, 9);
        } },
    w_clover: x => { x.fillStyle = grad(x, 0, FLOOR, '#cdeab8', '#e8f7dc'); x.fillRect(0, 0, W, FLOOR); for (let j = 0; j < 6; j++)
        for (let i = 0; i < 14; i++) {
            x.save();
            x.translate(i * 74 + (j % 2 ? 37 : 0), 32 + j * 64);
            x.rotate(.4 + (i + j) % 3 * .5);
            x.fillStyle = (i + j) % 2 ? 'rgba(90,160,60,.32)' : 'rgba(255,255,255,.75)';
            for (let q = 0; q < 4; q++) {
                x.rotate(Math.PI / 2);
                (0, playCard_1.heart)(x, 0, -8.5, 6.8);
            }
            x.restore();
        } },
    w_brick: x => { x.fillStyle = '#e9cdbd'; x.fillRect(0, 0, W, FLOOR); const r = (0, playCard_1.rng)(8); for (let j = 0; j < 12; j++)
        for (let i = -1; i < 13; i++)
            (0, playCard_1.box)(x, i * 80 + (j % 2 ? 40 : 0) + 2, j * 32 + 2, 76, 28, 4, ['#cf8067', '#c9765c', '#d68d73', '#c4705a'][Math.floor(r() * 4)]); },
    w_wood: x => { const r = (0, playCard_1.rng)(17); for (let j = 0; j < 8; j++) {
        x.fillStyle = grad(x, j * 48, j * 48 + 48, ['#d9a673', '#d39d69', '#dcab7a'][j % 3], '#b98352');
        x.fillRect(0, j * 48, W, 48);
        x.fillStyle = 'rgba(95,55,25,.35)';
        x.fillRect(0, j * 48 + 45, W, 3);
        x.strokeStyle = 'rgba(110,65,30,.2)';
        x.lineWidth = 2;
        for (let k = 0; k < 7; k++) {
            const y = j * 48 + 9 + r() * 28, a = r() * W;
            x.beginPath();
            x.moveTo(a, y);
            x.quadraticCurveTo(a + 50, y + 3, a + 60 + r() * 90, y);
            x.stroke();
        }
    } },
    w_sakura: x => { x.fillStyle = grad(x, 0, FLOOR, '#ffdbe8', '#fff1f6'); x.fillRect(0, 0, W, FLOOR); const r = (0, playCard_1.rng)(29); for (let i = 0; i < 58; i++)
        flower(x, r() * W, r() * FLOOR, 7 + r() * 12, i % 3 ? 'rgba(255,255,255,.9)' : 'rgba(255,150,185,.6)', 'rgba(250,190,110,.9)'); },
    w_snow: x => { x.fillStyle = grad(x, 0, FLOOR, '#7fa3d6', '#c6dcf4'); x.fillRect(0, 0, W, FLOOR); const r = (0, playCard_1.rng)(61); for (let i = 0; i < 90; i++)
        dot(x, r() * W, r() * FLOOR, 2 + r() * 5, `rgba(255,255,255,${.45 + r() * .5})`); },
    w_night: x => { x.fillStyle = grad(x, 0, FLOOR, '#1c1f48', '#4b428c'); x.fillRect(0, 0, W, FLOOR); const r = (0, playCard_1.rng)(73); for (let i = 0; i < 120; i++)
        dot(x, r() * W, r() * FLOOR, .9 + r() * 2.1, `rgba(255,255,255,${.3 + r() * .7})`); for (let i = 0; i < 12; i++)
        star(x, r() * W, r() * FLOOR, 6 + r() * 6, 'rgba(255,232,150,.95)', 4, .3); },
    w_aurora: x => { x.fillStyle = grad(x, 0, FLOOR, '#0c1f38', '#1d4263'); x.fillRect(0, 0, W, FLOOR); const r = (0, playCard_1.rng)(83); for (let i = 0; i < 70; i++)
        dot(x, r() * W, r() * FLOOR * .8, .8 + r() * 1.6, `rgba(255,255,255,${.3 + r() * .6})`); ['127,240,207', '122,190,255', '205,150,255'].forEach((c, k) => { for (let i = 0; i < W; i += 4) {
        const y = 170 + k * 62 + Math.sin(i / 105 + k * 1.9) * 30 + Math.sin(i / 37 + k) * 9, t = 120 + Math.sin(i / 23 + k * 3) * 26, g = x.createLinearGradient(0, y - t, 0, y + 16);
        g.addColorStop(0, `rgba(${c},0)`);
        g.addColorStop(.82, `rgba(${c},.42)`);
        g.addColorStop(1, `rgba(${c},0)`);
        x.fillStyle = g;
        x.fillRect(i, y - t, 4, t + 16);
    } }); },
};
const planks = (x, a, b, line) => { x.fillStyle = grad(x, FLOOR, H, a, b); x.fillRect(0, FLOOR, W, H - FLOOR); x.strokeStyle = line; x.lineWidth = 2.5; for (let i = -10; i <= 10; i++) {
    x.beginPath();
    x.moveTo(W / 2 + i * 74, FLOOR);
    x.lineTo(W / 2 + i * 128, H);
    x.stroke();
} const r = (0, playCard_1.rng)(19); for (let i = -10; i < 10; i++)
    for (const t of [r() * .5, .55 + r() * .4]) {
        const y = FLOOR + (H - FLOOR) * t, k = 74 + 54 * t;
        x.beginPath();
        x.moveTo(W / 2 + i * k, y);
        x.lineTo(W / 2 + (i + 1) * k, y);
        x.stroke();
    } };
const speckle = (x, seed, n, colors, r0, r1) => { const r = (0, playCard_1.rng)(seed); for (let i = 0; i < n; i++)
    dot(x, r() * W, FLOOR + 8 + r() * (H - FLOOR), r0 + r() * r1, colors[i % colors.length]); };
const FLOORS = {
    f_oak: x => planks(x, '#e6c49b', '#f0d4ae', 'rgba(150,100,55,.28)'), f_walnut: x => planks(x, '#8c5f43', '#a37252', 'rgba(60,32,18,.4)'),
    f_tile: x => { x.fillStyle = '#f7f4fb'; x.fillRect(0, FLOOR, W, H - FLOOR); const rows = [0, 34, 76, 126, 184, 252]; for (let j = 0; j < 5; j++)
        for (let i = -9; i < 9; i++) {
            if ((i + j) & 1)
                continue;
            const y0 = FLOOR + rows[j], y1 = FLOOR + rows[j + 1], k0 = 74 + 54 * rows[j] / 224, k1 = 74 + 54 * rows[j + 1] / 224;
            x.beginPath();
            x.moveTo(W / 2 + i * k0, y0);
            x.lineTo(W / 2 + (i + 1) * k0, y0);
            x.lineTo(W / 2 + (i + 1) * k1, y1);
            x.lineTo(W / 2 + i * k1, y1);
            x.closePath();
            x.fillStyle = '#cfc4ea';
            x.fill();
        } },
    f_carpet: x => { x.fillStyle = grad(x, FLOOR, H, '#f7b9cc', '#fbcdda'); x.fillRect(0, FLOOR, W, H - FLOOR); speckle(x, 31, 260, ['rgba(255,255,255,.4)', 'rgba(225,120,155,.22)'], 1.5, 2.5); },
    f_grass: x => { x.fillStyle = grad(x, FLOOR, H, '#8fcf77', '#a9dd8c'); x.fillRect(0, FLOOR, W, H - FLOOR); const r = (0, playCard_1.rng)(37); x.lineCap = 'round'; for (let i = 0; i < 150; i++) {
        const px = r() * W, py = FLOOR + 14 + r() * (H - FLOOR);
        x.strokeStyle = i % 2 ? 'rgba(75,150,60,.55)' : 'rgba(215,245,190,.7)';
        x.lineWidth = 2.6;
        for (const d of [-4, 0, 4]) {
            x.beginPath();
            x.moveTo(px, py);
            x.lineTo(px + d, py - 9);
            x.stroke();
        }
    } for (let i = 0; i < 12; i++)
        flower(x, r() * W, FLOOR + 22 + r() * (H - FLOOR - 30), 6.5, i % 2 ? '#fff' : '#ffd3e2'); },
    f_sand: x => { x.fillStyle = grad(x, FLOOR, H, '#efd5a0', '#f7e3b8'); x.fillRect(0, FLOOR, W, H - FLOOR); speckle(x, 43, 300, ['rgba(190,145,80,.35)', 'rgba(255,255,255,.6)'], .8, 1.8); x.strokeStyle = 'rgba(200,155,90,.35)'; x.lineWidth = 3; for (let k = 0; k < 4; k++) {
        x.beginPath();
        for (let i = 0; i <= W; i += 12)
            x.lineTo(i, FLOOR + 38 + k * 52 + Math.sin(i / 60 + k * 2) * 6);
        x.stroke();
    } },
    f_snow: x => { x.fillStyle = grad(x, FLOOR, H, '#dcebfa', '#f8fcff'); x.fillRect(0, FLOOR, W, H - FLOOR); for (const [cx, cy, rx] of [[150, 470, 190], [640, 440, 230], [880, 560, 220], [380, 580, 240]]) {
        x.beginPath();
        x.ellipse(cx, cy, rx, 20, 0, 0, TAU);
        x.fillStyle = 'rgba(170,200,232,.22)';
        x.fill();
    } speckle(x, 47, 120, ['#fff', 'rgba(160,195,230,.5)'], 1.2, 2.4); },
    f_cloud: x => { x.fillStyle = grad(x, FLOOR, H, '#cfe3fb', '#e9e2ff'); x.fillRect(0, FLOOR, W, H - FLOOR); const r = (0, playCard_1.rng)(53); for (let j = 0; j < 4; j++)
        for (let i = 0; i < 13; i++)
            dot(x, i * 82 + r() * 30 - 20, FLOOR + 40 + j * 58 + r() * 14, 40 + r() * 16, `rgba(255,255,255,${.4 + j * .13})`); },
};
const oval = (x, rx, ry, c, dy = 0) => { x.beginPath(); x.ellipse(480, 512 + dy, rx, ry, 0, 0, TAU); x.fillStyle = c; x.fill(); };
const flat = (x, cx, cy, f) => { x.save(); x.translate(cx, cy); x.scale(1, .36); f(); x.restore(); };
const RUGS = {
    r_round: x => { oval(x, 252, 66, '#b79bf7'); oval(x, 232, 58, '#e2d6ff'); oval(x, 190, 46, '#cdbbfb'); oval(x, 172, 40, '#efe8ff'); },
    r_heart: x => flat(x, 480, 508, () => { x.fillStyle = '#ff9dbd'; (0, playCard_1.heart)(x, 0, 6, 196); x.fillStyle = '#ffc7d8'; (0, playCard_1.heart)(x, 0, 6, 166); }),
    r_star: x => flat(x, 480, 520, () => { x.lineJoin = 'round'; star(x, 0, 0, 262, '#ffc94d', 5, .56); star(x, 0, 0, 214, '#ffe28f', 5, .56); }),
    r_flower: x => flat(x, 480, 512, () => { for (let i = 0; i < 8; i++)
        dot(x, Math.cos(i * TAU / 8) * 162, Math.sin(i * TAU / 8) * 130, 88, i % 2 ? '#ffd3e2' : '#ffbdd3'); dot(x, 0, 0, 122, '#ffe9a8'); }),
    r_paw: x => { oval(x, 246, 64, '#a9d8f7'); oval(x, 226, 56, '#d9effd'); for (const [dx, dy, s] of [[-172, 8, .9], [172, 8, .9], [-90, 36, .8], [92, 36, .8]])
        flat(x, 480 + dx, 512 + dy, () => { x.fillStyle = '#7fbfe8'; x.beginPath(); x.ellipse(0, 12 * s, 24 * s, 22 * s, 0, 0, TAU); x.fill(); for (const [px, py] of [[-27, -14], [-10, -33], [12, -33], [28, -14]])
            dot(x, px * s, py * s, 10 * s, '#7fbfe8'); }); },
    r_rainbow: x => ['#ff9aa5', '#ffc48a', '#ffeb9e', '#b4e8b8', '#a9d8f7', '#cdbbfb'].forEach((c, i) => oval(x, 256 - i * 30, 67 - i * 8, c)),
};
const CEILS = {
    c_flag: x => { const y = (t) => 8 + Math.sin(((t * 3) % 1) * Math.PI) * 38; x.strokeStyle = '#fff'; x.lineWidth = 4; x.beginPath(); for (let i = 0; i <= 120; i++)
        x.lineTo(i * W / 120, y(Math.min(.9999, i / 120))); x.stroke(); for (let i = 0; i < 21; i++) {
        const t = (i + .5) / 21, px = t * W, py = y(t);
        x.beginPath();
        x.moveTo(px - 17, py);
        x.lineTo(px + 17, py);
        x.lineTo(px, py + 36);
        x.closePath();
        x.fillStyle = ['#ff8fb4', '#ffd75e', '#7fc8f5', '#b79bf7', '#8fdc9a'][i % 5];
        x.fill();
    } },
    c_light: x => { const y = (t) => 6 + Math.sin(((t * 4) % 1) * Math.PI) * 32; x.strokeStyle = 'rgba(70,60,90,.7)'; x.lineWidth = 3; x.beginPath(); for (let i = 0; i <= 160; i++)
        x.lineTo(i * W / 160, y(Math.min(.9999, i / 160))); x.stroke(); for (let i = 0; i < 24; i++) {
        const t = (i + .5) / 24, px = t * W, py = y(t) + 13, g = x.createRadialGradient(px, py, 1, px, py, 27);
        g.addColorStop(0, 'rgba(255,235,150,.95)');
        g.addColorStop(1, 'rgba(255,225,120,0)');
        x.fillStyle = g;
        x.fillRect(px - 27, py - 27, 54, 54);
        (0, playCard_1.box)(x, px - 4, py - 15, 8, 8, 2, '#5b5270');
        dot(x, px, py, 8.5, '#fff3b8');
    } },
    c_balloon: x => { const c = ['#ff8fb4', '#ffd75e', '#7fc8f5', '#b79bf7', '#8fdc9a']; for (let i = 0; i < 9; i++) {
        const px = 54 + i * 106, py = 30 + (i % 3) * 13;
        x.strokeStyle = 'rgba(120,110,150,.5)';
        x.lineWidth = 1.8;
        x.beginPath();
        x.moveTo(px, py + 30);
        x.quadraticCurveTo(px + 8, py + 52, px - 2, py + 72);
        x.stroke();
        x.beginPath();
        x.ellipse(px, py, 23, 29, 0, 0, TAU);
        x.fillStyle = c[i % 5];
        x.fill();
        x.beginPath();
        x.moveTo(px - 5, py + 34);
        x.lineTo(px + 5, py + 34);
        x.lineTo(px, py + 27);
        x.closePath();
        x.fill();
        x.beginPath();
        x.ellipse(px - 8, py - 11, 5, 8, .5, 0, TAU);
        x.fillStyle = 'rgba(255,255,255,.65)';
        x.fill();
    } },
    c_lantern: (x, a) => { x.strokeStyle = 'rgba(90,50,40,.6)'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, 8); x.quadraticCurveTo(W / 2, 36, W, 8); x.stroke(); if (a)
        for (let i = 0; i < 8; i++) {
            const t = (i + .5) / 8, px = t * W, py = 8 + 4 * 14 * t * (1 - t);
            x.drawImage(a.img, px - 34, py, 68, 68);
        } },
    c_star: x => { for (let i = 0; i < 13; i++) {
        const px = 40 + i * 74, len = [34, 62, 46, 74, 40][i % 5];
        x.strokeStyle = 'rgba(255,255,255,.85)';
        x.lineWidth = 2;
        x.beginPath();
        x.moveTo(px, 0);
        x.lineTo(px, len);
        x.stroke();
        star(x, px, len + 12, 15, i % 2 ? '#ffd34d' : '#fff', 5, .5);
    } },
};
function stand(x, a, cx, base, size, shade = true) {
    const w = (a.r - a.l) * size;
    if (shade) {
        x.beginPath();
        x.ellipse(cx, base - 2, w * .46, Math.max(5, size * .05), 0, 0, TAU);
        x.fillStyle = 'rgba(50,35,80,.2)';
        x.fill();
    }
    x.drawImage(a.img, cx - (a.l + a.r) / 2 * size, base - a.b * size, size, size);
}
async function drawPet(l, x, emoji, cx, base, size, wear, shade = true) {
    const a = await art(l, emoji);
    if (!a)
        return;
    const k = size / 128, at = exports.ANCHORS[emoji] ?? FALLBACK, own = (o, id) => !!id && Object.prototype.hasOwnProperty.call(o, id), side = (a.r - a.l) * size / 2;
    const lift = own(NECKS, wear.neck) && at.neck[1] >= 104 ? size * .1 : 0, ox = cx - (a.l + a.r) / 2 * size, oy = base - lift - a.b * size;
    if (shade) {
        x.beginPath();
        x.ellipse(cx, base - 2, side * .86, Math.max(5, size * .05), 0, 0, TAU);
        x.fillStyle = 'rgba(50,35,80,.2)';
        x.fill();
    }
    if (own(AURAS, wear.aura)) {
        x.save();
        x.translate(cx, base - (a.b - a.t) * size / 2);
        AURAS[wear.aura](x, size, await art(l, '🎵'));
        x.restore();
    }
    x.drawImage(a.img, ox, oy, size, size);
    const put = (p, f) => { x.save(); x.translate(ox + p[0] * k, oy + p[1] * k); if (p[3])
        x.rotate(p[3] * Math.PI / 180); f(p[2] * k); x.restore(); };
    if (own(NECKS, wear.neck))
        put(at.neck, w => NECKS[wear.neck](x, w));
    if (own(HATS, wear.hat))
        put(at.hat, w => HATS[wear.hat](x, w));
    else if (own(HAT_ART, wear.hat)) {
        const h = await art(l, petHouseItems_1.HOUSE_ITEMS[wear.hat].art), [s, drop, dx = 0, turn = 0] = HAT_ART[wear.hat];
        if (h)
            put(at.hat, w => { const q = w * s; x.translate(dx * w, drop * w); if (turn)
                x.rotate(turn * Math.PI / 180); x.drawImage(h.img, -(h.l + h.r) / 2 * q, -h.b * q, q, q); });
    }
    if (wear.hold && petHouseItems_1.HOUSE_ITEMS[wear.hold]?.art) {
        const h = await art(l, petHouseItems_1.HOUSE_ITEMS[wear.hold].art);
        if (h)
            stand(x, h, cx + side + size * .11, base - (wear.hold === 'balloon' ? size * .34 : 0), size * .44, false);
    }
}
let paper = null, last = Promise.resolve();
function renderRoom(o) { const job = last.then(() => drawRoom(o)); last = job.catch(() => { }); return job; }
async function drawRoom(o) {
    const l = (0, playCard_1.canvasLib)();
    if (!l)
        return null;
    const c = paper ?? (paper = l.createCanvas(W, H)), x = c.getContext('2d');
    x.reset();
    const p = o.place, pick = (m, id, or) => (id && Object.prototype.hasOwnProperty.call(m, id) ? m[id] : m[or]), dark = p.wall === 'w_night' || p.wall === 'w_aurora';
    pick(WALLS, p.wall, 'w_lavender')(x);
    x.save();
    x.beginPath();
    x.rect(0, FLOOR, W, H - FLOOR);
    x.clip();
    pick(FLOORS, p.floor, 'f_oak')(x);
    x.restore();
    x.fillStyle = grad(x, FLOOR, FLOOR + 34, 'rgba(50,35,80,.2)', 'rgba(50,35,80,0)');
    x.fillRect(0, FLOOR, W, 34);
    x.fillStyle = dark ? '#d9d4f2' : '#fff';
    x.fillRect(0, FLOOR - 15, W, 17);
    x.fillStyle = 'rgba(60,45,95,.14)';
    x.fillRect(0, FLOOR - 1, W, 3);
    const lantern = p.ceil === 'c_lantern' ? await art(l, '🏮') : null;
    if (p.ceil && Object.prototype.hasOwnProperty.call(CEILS, p.ceil))
        CEILS[p.ceil](x, lantern);
    const get = (id) => (id && petHouseItems_1.HOUSE_ITEMS[id]?.art ? art(l, petHouseItems_1.HOUSE_ITEMS[id].art) : Promise.resolve(null));
    for (const [s, cx, cy, size] of [['wl', 172, 176, 148], ['wc', 480, 160, 148], ['wr', 788, 176, 148]]) {
        const a = await get(p[s]);
        if (!a)
            continue;
        x.save();
        x.shadowColor = 'rgba(50,35,80,.28)';
        x.shadowBlur = 12;
        x.shadowOffsetY = 6;
        x.drawImage(a.img, cx - size / 2, cy - size / 2, size, size);
        x.restore();
    }
    for (const [s, cx] of [['bl', 146], ['br', 814]]) {
        const a = await get(p[s]);
        if (a)
            stand(x, a, cx, 456, 244);
    }
    if (p.rug && Object.prototype.hasOwnProperty.call(RUGS, p.rug))
        RUGS[p.rug](x);
    const [lead, ...team] = o.pets;
    for (const [i, t] of team.slice(0, 2).entries()) {
        const a = await art(l, t.emoji);
        if (a)
            stand(x, a, i ? (p.hold ? 706 : 672) : 288, 498, 138);
    }
    if (lead)
        await drawPet(l, x, lead.emoji, 480, 538, 228, p);
    for (const [s, cx] of [['sl', 168], ['sr', 800]]) {
        const a = await get(p[s]);
        if (a)
            stand(x, a, cx, 584, 128);
    }
    const name = `${(0, playCard_1.plain)(o.owner, '멤버')}님의 집`, ink = '#3a3154';
    x.font = '24px CardBold';
    const nw = Math.min(330, x.measureText(name).width) + 40;
    (0, playCard_1.box)(x, 20, 20, nw, 46, 23, 'rgba(255,255,255,.92)');
    (0, playCard_1.text)(x, name, 40, 51, 24, ink, { bold: true, max: 330, min: 16 });
    const tag = `집 레벨 ${o.level}`, hearts = o.hearts.toLocaleString();
    x.font = '20px CardBold';
    const tw = x.measureText(tag).width, hw = x.measureText(hearts).width, bw = tw + hw + 78, bx = W - 20 - bw;
    (0, playCard_1.box)(x, bx, 20, bw, 46, 23, 'rgba(255,255,255,.92)');
    (0, playCard_1.text)(x, tag, bx + 20, 50, 20, ink, { bold: true });
    x.fillStyle = '#ff6f9c';
    (0, playCard_1.heart)(x, bx + tw + 42, 42, 9);
    (0, playCard_1.text)(x, hearts, bx + tw + 58, 50, 20, ink, { bold: true });
    return c.encode('webp', 90);
}
