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
/** 목소리 흉내: 성대 떨림에 입 모양 울림(formants)을 씌워요. 사람 목소리를 녹음한 것이 아니에요. */
function voice(out: Float32Array, rnd: () => number, from: number, len: number, pitch: (k: number) => number, formants: [number, number, number][], vol: number, rough = .05) {
    const start = at(from), end = Math.min(out.length, start + at(len)), st = formants.map(() => [0, 0]); let ph = 0;
    for (let i = start; i < end; i++) {
        const t = (i - start) / RATE, k = t / len; ph += pitch(k) * (1 + rnd() * rough * 2) / RATE; if (ph >= 1) ph -= 1; const src = (1 - 2 * ph) * .7 + rnd() * rough; let v = 0;
        formants.forEach(([hz, q, a], n) => { const w = TAU * hz / RATE, r = 1 - w / (2 * q), y = (1 - r) * src + 2 * r * Math.cos(w) * st[n][0] - r * r * st[n][1]; st[n][1] = st[n][0]; st[n][0] = y; v += y * a; });
        out[i] += v * vol * Math.min(1, t / .03) * Math.min(1, (len - t) / .06);
    }
}
/** 울림을 더해요. 벽에 부딪혀 돌아오는 소리를 여러 번 겹쳐요. */
function echo(out: Float32Array, mix: number, back: number) { for (const d of [.0297, .0371, .0411, .0437]) { const n = at(d), line = new Float32Array(out.length); for (let i = n; i < out.length; i++) line[i] = out[i - n] + line[i - n] * back; for (let i = n; i < out.length; i++) out[i] += line[i] * mix / 4; } }
/** 끝이 뚝 끊기지 않게 마지막을 줄여요. */
function fade(out: Float32Array, sec: number) { const n = at(sec); for (let i = 0; i < n; i++) out[out.length - 1 - i] *= i / n; }
/** draw는 코드로 그리는 소리, say는 봇 목소리(TTS)로 읽는 짧은 말이에요. 둘 중 하나만 적어요. 실제 사람을 흉내 내거나 녹음을 가져오지 않아요. */
export interface SoundFx { id: string; name: string; emoji: string; sec: number; draw?: Draw; say?: { text: string; voice: string; speed: number; pitch: number } }
/** 20가지 모두 직접 만들거나 봇 목소리로 읽는 소리예요. 디스코드 버튼이 네 줄(다섯 개씩)이라 20개를 넘기지 않아요. */
export const SOUNDS: SoundFx[] = [
    { id: 'pipe', name: '쇠파이프', emoji: '🔩', sec: 2.9, draw: (o, r) => { for (const [t, v] of [[0, 1], [.42, .5], [.66, .32], [.8, .2], [.89, .12]]) { burst(o, r, t, .03, 2.5 * v, 3800, 1, 120); for (const [hz, a, d] of [[412, .5, 2.2], [418, .4, 2.2], [1130, .55, 2.6], [1139, .4, 2.8], [2190, .4, 3.4], [3560, .28, 4.5], [5210, .16, 6]]) note(o, t, 2.8 - t, hz * (1 + t * .012), a * v * .5, [[1, 1]], d, .001); } echo(o, .5, .6); fade(o, .3); } },
    { id: 'boom', name: '쿠웅', emoji: '💥', sec: 2.4, draw: (o, r) => { note(o, 0, 2.2, t => 48 + 95 * Math.exp(-t * 14), 1, [[1, 1], [2, .35], [3, .16]], 2.1, .002); burst(o, r, 0, .2, 2, 420, .8, 22); echo(o, .45, .72); fade(o, .4); } },
    { id: 'fart', name: '뿡', emoji: '💨', sec: 1.1, draw: (o, r) => { let ph = 0, lp = 0; const n = at(.95); for (let i = 0; i < n; i++) { const t = i / RATE, k = i / n; ph += (88 + 26 * Math.sin(k * 5) - 30 * k + 7 * Math.sin(TAU * 13 * t) + r() * 9) / RATE; if (ph >= 1) ph -= 1; const x = (ph < .3 ? Math.sin(Math.PI * ph / .3) : -.25) + r() * .12; lp += (x - lp) * .16; o[i] += lp * Math.min(1, t / .015) * (1 - k) ** .5 * (1 - .35 * Math.sin(TAU * 19 * t)); } } },
    { id: 'phonk', name: '둠칫 박자', emoji: '🎧', sec: 3, draw: (o, r) => { const b = .214; for (const k of [0, 3, 6, 8, 11]) { note(o, k * b, .3, t => 50 + 110 * Math.exp(-t * 30), 1.1, [[1, 1], [2, .3]], 7, .002); } for (const k of [4, 12]) { burst(o, r, k * b, .18, 2.2, 1900, .8, 22); } for (let k = 0; k < 13; k++) burst(o, r, k * b, .04, .7, 8000, 1, 90); [587, 587, 698, 587, 523, 587, 440, 523, 587, 784, 698, 587, 440].forEach((hz, k) => note(o, k * b, .2, hz, .3, [[1, .6], [1.48, .5], [3, .2], [4.4, .1]], 13, .001)); for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * 1.6); fade(o, .15); } },
    { id: 'despair', name: '좌절', emoji: '😩', sec: 3, draw: o => { const P: [number, number][] = [[1, .6], [2, .28], [3, .14], [4, .07]]; for (const [t, hs] of [[0, [220, 262, 330]], [.6, [208, 247, 330]], [1.2, [110, 165, 196, 233]]] as [number, number[]][]) for (const hz of hs) note(o, t, 2.9 - t, hz, .35, P, t > 1 ? 1.5 : 3.2, .004); note(o, 1.2, 1.7, 55, .6, P, 1.4, .004); echo(o, .45, .7); fade(o, .4); } },
    { id: 'message', name: '새 메시지', emoji: '💬', sec: .9, draw: o => { note(o, 0, .3, t => 620 + 500 * Math.min(1, t * 22), .6, [[1, 1], [2, .15]], 14, .003); note(o, .13, .7, 1480, .5, [[1, 1], [3, .12]], 9, .003); } },
    { id: 'ring', name: '전화 왔어요', emoji: '📞', sec: 2.6, draw: o => { for (const s of [0, 1.25]) [659, 880, 740, 988, 659, 880].forEach((hz, k) => note(o, s + k * .13, .3, hz, .5, [[1, .7], [2, .2], [4, .15]], 9, .004)); echo(o, .25, .4); fade(o, .2); } },
    { id: 'kill', name: '적 처치', emoji: '⚔️', sec: 1.8, draw: (o, r) => { burst(o, r, 0, .12, 2.5, 5200, 3, 30); for (const hz of [2640, 3910, 5480]) note(o, 0, .5, hz, .25, [[1, 1]], 9, .001); note(o, .1, .5, t => 60 + 90 * Math.exp(-t * 20), .9, [[1, 1], [2, .3]], 6); for (const hz of [294, 440, 587]) note(o, .22, 1.4, hz, .35, BRASS, 2.4, .01); echo(o, .35, .6); fade(o, .3); } },
    { id: 'notice', name: '안내 방송', emoji: '📢', sec: 2.8, draw: o => { [523, 698, 587, 880].forEach((hz, k) => note(o, k * .38, 1.6, hz, .5, BELL, 2.6, .004)); echo(o, .35, .65); fade(o, .4); } },
    { id: 'genius', name: '천재 등장', emoji: '🧠', sec: 2.7, draw: o => { for (let k = 0; k < 16; k++) note(o, k * .055, .7, 440 * 2 ** ([0, 4, 7, 11][k % 4] / 12 + Math.floor(k / 4) * .5), .22, [[1, .7], [2, .2]], 6, .003); for (const hz of [440, 554, 659, 831, 988]) note(o, .9, 1.7, hz, .26, [[1, .6], [2, .3], [3, .12]], 1, .12); echo(o, .5, .72); fade(o, .5); } },
    { id: 'huh', name: '어?', emoji: '❓', sec: .7, draw: (o, r) => voice(o, r, .02, .5, k => 190 + 210 * k * k, [[560, 8, 1], [980, 9, .8], [2600, 12, .3]], 1, .04) },
    { id: 'scream', name: '으아아', emoji: '😱', sec: 1.9, draw: (o, r) => { for (const [d, v] of [[1, 1], [1.012, .6]]) voice(o, r, .02, 1.6, k => d * (300 + 230 * Math.min(1, k * 4) - 120 * k * k + 14 * Math.sin(k * 60)), [[880, 7, 1], [1380, 8, .9], [2900, 10, .5]], v, .12); echo(o, .4, .6); fade(o, .3); } },
    { id: 'chase', name: '도망쳐', emoji: '🏃', sec: 2.3, draw: (o, r) => { [392, 466, 523, 466, 554, 523, 466, 392, 440, 523, 587, 523, 622, 587, 523, 440].forEach((hz, k) => { note(o, k * .125, .2, hz * 2, .5, [[1, .7], [3.9, .3], [9, .08]], 16, .001); note(o, k * .125, .12, k % 2 ? 196 : 98, .5, [[1, 1], [2, .4]], 14, .003); burst(o, r, k * .125, .03, .5, 7000, 1, 90); }); note(o, 2, .28, 1568, .6, [[1, .7], [3.9, .3]], 12, .001); } },
    { id: 'fall', name: '떨어진다', emoji: '🕳️', sec: 2.2, draw: (o, r) => { note(o, 0, 1.4, t => 1700 * Math.exp(-t * 1.25) + 18 * Math.sin(TAU * 7 * t), .6, [[1, 1], [2, .12]], .15, .03); note(o, 1.5, .6, t => 50 + 100 * Math.exp(-t * 22), 1.3, [[1, 1], [2, .4]], 7, .002); burst(o, r, 1.5, .25, 2.6, 500, .8, 20); } },
    { id: 'glass', name: '와장창', emoji: '🪟', sec: 2.2, draw: (o, r) => { burst(o, r, 0, .25, 3, 5200, .7, 18); burst(o, r, 0, .08, 2, 1300, 1, 40); for (let k = 0; k < 46; k++) { const t = Math.abs(r()) ** 1.8 * 1.5, hz = 2200 + Math.abs(r()) * 6500; note(o, t, .35, hz, .3 * (1 - t / 1.8), [[1, .7], [1.53, .3]], 16 + Math.abs(r()) * 14, .001); } echo(o, .25, .45); fade(o, .3); } },
    { id: 'victory', name: '승리', emoji: '🏆', sec: 2.8, draw: (o, r) => { for (const [t, len, hs] of [[0, .14, [349, 440]], [.15, .14, [349, 440]], [.3, .3, [440, 523]], [.62, .3, [392, 494, 587]], [.95, 1.7, [349, 440, 523, 698, 880]]] as [number, number, number[]][]) for (const hz of hs) note(o, t, len, hz, .32, BRASS, t > .9 ? 1.5 : 1.5, .012); note(o, .95, .6, t => 65 + 60 * Math.exp(-t * 18), .9, [[1, 1]], 5); burst(o, r, .95, 1.3, 1.5, 6000, .6, 3); echo(o, .3, .55); fade(o, .3); } },
    { id: 'faaah', name: '파아아', emoji: '🗣️', sec: 2.4, draw: (o, r) => { burst(o, r, 0, .12, 1.6, 4200, .6, 14); for (const [d, v] of [[1, 1], [.994, .7], [2.005, .2]]) voice(o, r, .07, 1.5, k => d * (215 + 75 * Math.min(1, k * 7) - 45 * k * k + 5 * Math.sin(k * 55)), [[820, 7, 1], [1240, 8, .9], [2700, 11, .45]], v, .07); for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * 2.2); echo(o, .6, .75); fade(o, .4); } },
    { id: 'huss', name: '허쓰 허쓰 허쓰', emoji: '🐺', sec: 2.2, draw: (o, r) => { for (let k = 0; k < 6; k++) { const t = k * .34; note(o, t, .25, x => 48 + 80 * Math.exp(-x * 28), .7, [[1, 1], [2, .3]], 9, .002); voice(o, r, t, .15, x => 135 - 35 * x, [[620, 5, 1], [1150, 6, .8], [2500, 9, .4]], .9, .35); burst(o, r, t + .13, .15, 1.5, 6200, .9, 12); } echo(o, .3, .5); fade(o, .2); } },
    { id: 'takel', name: 'L을 가져가', emoji: '🇱', sec: 2, say: { text: '엘을! 가져가!', voice: '인준', speed: .9, pitch: -30 } },
    { id: 'whatis', name: '이게 뭐야', emoji: '🤯', sec: 2, say: { text: '이게 뭐야! 이게 뭐야!', voice: '선히', speed: 1.35, pitch: 45 } },
];
const cache = new Map<string, Buffer>();
/** 바로 재생할 수 있는 소리(48kHz, 두 채널, 16비트). 한 번 만들면 기억해 둬요. */
export function soundPcm(id: string): Buffer {
    const had = cache.get(id); if (had) return had;
    const s = SOUNDS.find(x => x.id === id); if (!s?.draw) throw new Error('없는 효과음이에요.');
    const wave = new Float32Array(at(s.sec)); s.draw(wave, seeded(s.id.length * 7919 + s.id.charCodeAt(0)));
    let peak = 0; for (const v of wave) peak = Math.max(peak, Math.abs(v));
    const out = Buffer.alloc(wave.length * 4), k = peak ? 26_000 / peak : 0;
    wave.forEach((v, i) => { const x = Math.round(v * k); out.writeInt16LE(x, i * 4); out.writeInt16LE(x, i * 4 + 2); }); cache.set(id, out); return out;
}
