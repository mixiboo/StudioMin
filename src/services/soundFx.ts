// 효과음을 코드로 직접 만들어요. 남의 음원을 쓰지 않아서 저작권 걱정이 없고, 파일도 필요 없어요.
// 48kHz 한 채널로 그린 다음 디스코드가 쓰는 두 채널 16비트로 바꿔요.

const RATE = 48_000, TAU = Math.PI * 2;
type Draw = (out: Float32Array, rnd: () => number) => void;
/** 같은 소리가 늘 똑같이 나오게 하는 난수 */
function seeded(seed: number) { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0x80000000 - 1; }; }
const at = (sec: number) => Math.floor(sec * RATE);
/** 한 음을 더해요. 배음(tone)은 [배수, 크기]예요. */
function note(out: Float32Array, from: number, len: number, hz: number | ((t: number) => number), vol: number, tone: [number, number][] = [[1, 1]], decay = 4, attack = 0.005) {
    const start = at(from), end = Math.min(out.length, start + at(len)); let phase = 0;
    for (let i = start; i < end; i++) { const t = (i - start) / RATE; phase += (typeof hz === 'number' ? hz : hz(t)) / RATE; const env = Math.min(1, t / attack) * Math.exp(-decay * t) * Math.min(1, (len - t) / 0.01); let v = 0; for (const [k, a] of tone) v += a * Math.sin(TAU * phase * k); out[i] += v * vol * env; }
}
/** 짧은 잡음(손뼉, 북). 숫자가 작을수록 낮은 소리예요. */
function burst(out: Float32Array, rnd: () => number, from: number, len: number, vol: number, hz: number, q: number, decay: number) {
    const start = at(from), end = Math.min(out.length, start + at(len)), w = TAU * hz / RATE, r = 1 - w / (2 * q), a1 = 2 * r * Math.cos(w), a2 = -r * r; let y1 = 0, y2 = 0;
    for (let i = start; i < end; i++) { const t = (i - start) / RATE, y = (1 - r) * rnd() + a1 * y1 + a2 * y2; y2 = y1; y1 = y; out[i] += y * vol * Math.exp(-decay * t) * Math.min(1, t / 0.001); }
}
const BRASS: [number, number][] = [[1, .5], [2, .35], [3, .28], [4, .18], [5, .1], [6, .06]], BELL: [number, number][] = [[1, .6], [2.76, .25], [5.4, .12]];
/** '하' 한 번: 성대 떨림에 '아' 모양 울림을 씌워요. */
function ha(out: Float32Array, rnd: () => number, from: number, pitch: number, vol: number) {
    const len = .15, start = at(from), end = Math.min(out.length, start + at(len)), F3 = [[800, 9], [1250, 10], [2700, 12]]; const st = F3.map(() => [0, 0]); let ph = 0;
    for (let i = start; i < end; i++) {
        const t = (i - start) / RATE, k = t / len; ph += pitch * (1.06 - .16 * k) / RATE; if (ph >= 1) ph -= 1;
        const breath = k < .25 ? 1 - k * 4 : 0, src = (1 - 2 * ph) * Math.min(1, k * 5) * .6 + rnd() * (breath * .5 + .03); let v = 0;
        F3.forEach(([hz, q], n) => { const w = TAU * hz / RATE, r = 1 - w / (2 * q), y = (1 - r) * src + 2 * r * Math.cos(w) * st[n][0] - r * r * st[n][1]; st[n][1] = st[n][0]; st[n][0] = y; v += y * [1, .7, .35][n]; });
        out[i] += v * vol * Math.sin(Math.PI * Math.min(1, k * 1.05)) ** .6;
    }
}
export interface SoundFx { id: string; name: string; emoji: string; sec: number; draw: Draw }
export const SOUNDS: SoundFx[] = [
    { id: 'clap', name: '박수', emoji: '👏', sec: 2.8, draw: (o, r) => { for (let p = 0; p < 16; p++) { let t = Math.abs(r()) * .25; const gap = .17 + Math.abs(r()) * .09, hz = 900 + Math.abs(r()) * 1300; while (t < 2.5) { burst(o, r, t, .07, (1.6 + r() * .5) * (t > 1.7 ? (2.6 - t) / .9 : 1), hz, 1.6, 55); t += gap + r() * .02; } } } },
    { id: 'laugh', name: '웃음소리', emoji: '😂', sec: 2.2, draw: (o, r) => { for (let k = 0; k < 9; k++) { ha(o, r, .03 + k * .2, 235 - k * 9, 1.1 - k * .07); ha(o, r, .09 + k * .215, 168 - k * 5, .8 - k * .05); ha(o, r, .15 + k * .19, 300 - k * 12, .6 - k * .04); } } },
    { id: 'drum', name: '두구두구', emoji: '🥁', sec: 2.6, draw: (o, r) => { for (let t = 0, k = 0; t < 2; t += .055, k++) { burst(o, r, t, .09, (k % 2 ? 2.4 : 3) * (.35 + t * .33), 210, 2, 38); burst(o, r, t, .05, .5 * (.35 + t * .33), 2600, 1, 60); } note(o, 2, .5, t => 120 - 60 * t, .9, [[1, 1]], 8); burst(o, r, 2, .6, 1.6, 5200, .8, 7); } },
    { id: 'tada', name: '짜잔', emoji: '🎉', sec: 1.9, draw: o => { for (const hz of [392, 494, 587]) note(o, 0, .16, hz, .3, BRASS, 2, .01); for (const hz of [523, 659, 784, 1047]) note(o, .2, 1.6, hz, .3, BRASS, 2.2, .015); } },
    { id: 'ding', name: '딩동댕', emoji: '🔔', sec: 1.8, draw: o => { note(o, 0, 1, 784, .6, BELL, 5); note(o, .22, 1, 988, .6, BELL, 5); note(o, .44, 1.3, 1319, .6, BELL, 3.5); } },
    { id: 'buzz', name: '땡', emoji: '❌', sec: .9, draw: o => { const sq: [number, number][] = [[1, .6], [3, .3], [5, .2], [7, .14], [9, .1]]; note(o, 0, .8, 130, .5, sq, .4); note(o, 0, .8, 138, .5, sq, .4); } },
    { id: 'rimshot', name: '두둥 탁', emoji: '🪘', sec: 1.5, draw: (o, r) => { note(o, 0, .25, t => 190 - 200 * t, .9, [[1, 1]], 12); note(o, .17, .3, t => 130 - 130 * t, 1, [[1, 1]], 10); burst(o, r, .42, .12, 3, 1700, 1.5, 40); burst(o, r, .42, 1, 1.5, 6500, .7, 5); } },
    { id: 'boing', name: '뿅', emoji: '🐰', sec: .6, draw: o => note(o, 0, .5, t => 320 + 1500 * t * t * 4 + 60 * Math.sin(TAU * 18 * t), .8, [[1, 1], [2, .25]], 4) },
    { id: 'cricket', name: '귀뚜라미', emoji: '🦗', sec: 2.4, draw: o => { for (const t of [0, .8, 1.6]) for (let k = 0; k < 4; k++) note(o, t + k * .075, .055, 4300 + k * 30, .55, [[1, 1], [2, .1]], 8, .008); } },
    { id: 'sad', name: '시무룩', emoji: '🎺', sec: 2.7, draw: o => { for (const [t, hz] of [[0, 311], [.45, 294], [.9, 277]]) note(o, t, .42, hz, .55, BRASS, 1.2, .02); note(o, 1.35, 1.3, t => 262 * (1 + .03 * Math.sin(TAU * 6 * t)), .6, BRASS, 1, .02); } },
    { id: 'siren', name: '사이렌', emoji: '🚨', sec: 2.4, draw: o => note(o, 0, 2.3, t => 850 + 350 * Math.sin(TAU * 1.3 * t - 1.57), .6, [[1, .7], [2, .2], [3, .12]], .1, .03) },
    { id: 'heart', name: '두근두근', emoji: '💓', sec: 2.5, draw: o => { for (const t of [0, .8, 1.6]) { note(o, t, .22, x => 75 - 70 * x, 1, [[1, 1], [2, .5], [3, .2]], 13); note(o, t + .24, .2, x => 62 - 60 * x, .75, [[1, 1], [2, .5], [3, .2]], 15); } } },
];
const cache = new Map<string, Buffer>();
/** 바로 재생할 수 있는 소리(48kHz, 두 채널, 16비트). 한 번 만들면 기억해 둬요. */
export function soundPcm(id: string): Buffer {
    const had = cache.get(id); if (had) return had;
    const s = SOUNDS.find(x => x.id === id); if (!s) throw new Error('없는 효과음이에요.');
    const wave = new Float32Array(at(s.sec)); s.draw(wave, seeded(s.id.length * 7919 + s.id.charCodeAt(0)));
    let peak = 0; for (const v of wave) peak = Math.max(peak, Math.abs(v));
    const out = Buffer.alloc(wave.length * 4), k = peak ? 26_000 / peak : 0;
    wave.forEach((v, i) => { const x = Math.round(v * k); out.writeInt16LE(x, i * 4); out.writeInt16LE(x, i * 4 + 2); }); cache.set(id, out); return out;
}
