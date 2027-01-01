// TTS 목소리를 재생하기 직전에 바꾸는 소리 효과예요. 음성 서비스를 더 부르지 않고 봇 안에서 바로 계산해요.
// 모든 계산은 48kHz 한 줄(모노) 소리로 하고, 값의 크기는 16비트 소리(-32768~32767)와 같아요.

export type Robot = 'none' | 'metal' | 'digital' | 'wobble' | 'telephone' | 'glitch'
    | 'fan' | 'bath' | 'echo' | 'water' | 'megaphone' | 'radio' | 'lag' | 'dizzy' | 'arcade' | 'choir';

/** 개인 설정에서 고르는 효과. auto는 고른 목소리에 원래 들어 있는 효과를 그대로 써요. */
export type EffectChoice = 'auto' | Robot;
export const EFFECTS: { id: EffectChoice; label: string }[] = [
    { id: 'auto', label: '목소리 그대로' }, { id: 'none', label: '효과 없음' },
    { id: 'bath', label: '목욕탕 울림' }, { id: 'echo', label: '산꼭대기 메아리' }, { id: 'water', label: '물속' },
    { id: 'fan', label: '선풍기 앞' }, { id: 'wobble', label: '덜덜 떨림' }, { id: 'dizzy', label: '어질어질' },
    { id: 'choir', label: '여럿이 합창' }, { id: 'megaphone', label: '확성기' }, { id: 'radio', label: '지지직 라디오' },
    { id: 'telephone', label: '옛날 전화기' }, { id: 'arcade', label: '옛날 오락기' }, { id: 'lag', label: '렉 걸린 통화' },
    { id: 'metal', label: '쇳소리 로봇' }, { id: 'digital', label: '디지털 로봇' }, { id: 'glitch', label: '고장 로봇' },
];

export interface Sound {
    effect: Robot;
    /** 효과 세기 0~100 */
    amount: number;
    /** 목소리 변조(반음). 음수면 굵게, 양수면 가늘게 */
    shift: number;
    /** 저음·고음 세기(dB) */
    bass: number;
    treble: number;
}
export const PLAIN: Sound = { effect: 'none', amount: 100, shift: 0, bass: 0, treble: 0 };

const RATE = 48000, TAU = 2 * Math.PI;
type Node = { run: (x: Float32Array) => Float32Array; /** 말이 끝난 뒤 울림이 남는 길이(초) */ tail?: number };
type Sample = (x: number) => number;
const each = (fn: Sample, tail = 0): Node => ({ run: x => { for (let i = 0; i < x.length; i++) x[i] = fn(x[i]); return x; }, tail });
const limit = (x: number, top: number) => x > top ? top : x < -top ? -top : x;
/** 큰 소리가 찢어지지 않게 끝부분만 부드럽게 눌러요. */
const soften: Sample = x => { const a = Math.abs(x); if (a <= 24000) return x; return Math.sign(x) * (24000 + 8000 * Math.tanh((a - 24000) / 8000)); };

function biquad(b0: number, b1: number, b2: number, a0: number, a1: number, a2: number): Sample {
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
    let z1 = 0, z2 = 0;
    return x => { const y = b0 * x + z1; z1 = b1 * x - a1 * y + z2 + 1e-9; z2 = b2 * x - a2 * y; return y; };
}
function pass(kind: 'low' | 'high', hz: number, q = 0.707): Sample {
    const w = TAU * hz / RATE, c = Math.cos(w), al = Math.sin(w) / (2 * q), s = kind === 'low' ? 1 - c : 1 + c;
    return biquad(s / 2, kind === 'low' ? s : -s, s / 2, 1 + al, -2 * c, 1 - al);
}
/** 저음(low)이나 고음(high)만 키우거나 줄여요. */
function shelf(kind: 'low' | 'high', hz: number, db: number): Sample {
    const A = 10 ** (db / 40), w = TAU * hz / RATE, c = Math.cos(w) * (kind === 'low' ? 1 : -1), r = 2 * Math.sqrt(A) * Math.sin(w) / Math.SQRT2, m = kind === 'low' ? 1 : -1;
    return biquad(A * (A + 1 - (A - 1) * c + r), m * 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - r), A + 1 + (A - 1) * c + r, m * -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - r);
}
/** 지나간 소리를 담아 두고 원하는 만큼 늦게 꺼내요. */
function delayLine(size: number) {
    const buf = new Float32Array(size); let at = 0;
    return {
        push(x: number) { buf[at] = x; at = at + 1 === size ? 0 : at + 1; },
        /** back: 몇 칸 전 소리인지(소수점 가능) */
        read(back: number) { let p = at - 1 - back; while (p < 0) p += size; const n = Math.floor(p), f = p - n; return buf[n] * (1 - f) + buf[n + 1 === size ? 0 : n + 1] * f; },
    };
}
/** 말하는 빠르기는 그대로 두고 목소리만 굵거나 가늘게 바꿔요. */
function pitchShift(semitones: number): Sample {
    const width = 1920, line = delayLine(width + 4), step = (1 - 2 ** (semitones / 12)) / width;
    let phase = 0;
    return x => {
        line.push(x);
        phase += step; phase -= Math.floor(phase);
        const other = phase < 0.5 ? phase + 0.5 : phase - 0.5, g = Math.sin(Math.PI * phase) ** 2;
        return line.read(phase * width) * g + line.read(other * width) * (1 - g);
    };
}
/** 늘 같은 모양의 잡음이라 검사할 때마다 결과가 같아요. */
function noise() { let s = 0x2f6e2b1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s | 0) / 0x80000000; }; }
/** 소리가 얼마나 큰지 따라가요. */
function follow(speed = 0.002): Sample { let e = 0; return x => (e += (Math.abs(x) - e) * speed); }

function robotSample(effect: 'metal' | 'digital' | 'wobble' | 'telephone' | 'glitch'): Sample {
    let n = 0, low = 0, previous = 0;
    return x => {
        const t = n++ / RATE;
        if (effect === 'wobble') return x * (0.55 + 0.45 * Math.sin(TAU * 9 * t));
        if (effect === 'glitch') return x * (Math.floor(t * 12) % 3 === 0 ? 0.05 : 1);
        if (effect === 'telephone') { const high = x - previous + 0.96 * low; previous = x; low = high; return Math.round(limit(high, 8000) / 256) * 256; }
        const y = x * Math.sin(TAU * (effect === 'metal' ? 45 : 85) * t);
        return effect === 'digital' ? Math.round(y / 512) * 512 : y;
    };
}
function effectNode(effect: Robot, amount: number): Node | undefined {
    const mix = (wet: Sample, tail = 0) => each(x => { const y = wet(x); return x + (y - x) * amount; }, tail);
    switch (effect) {
        case 'none': return;
        case 'metal': case 'digital': case 'wobble': case 'telephone': case 'glitch': return mix(robotSample(effect));
        case 'fan': { // 날개가 지나갈 때마다 소리가 토막나요
            let n = 0; const line = delayLine(600);
            return mix(x => { const s = 0.5 + 0.5 * Math.sin(TAU * 17 * n++ / RATE); line.push(x); return (x * 0.55 + line.read(60 + 380 * s) * 0.75) * (0.18 + 0.95 * s * s); });
        }
        case 'bath': { // 벽에 부딪혀 여러 번 돌아오는 짧은 울림
            const combs = [[1427, .8], [1783, .78], [2011, .76], [2399, .74]].map(([d, g]) => ({ line: delayLine(d + 2), d: d - 1, g, dull: 0 }));
            return mix(x => { let sum = 0; for (const c of combs) { const y = c.line.read(c.d); c.dull += (y - c.dull) * 0.45; c.line.push(x + c.dull * c.g); sum += y; } return x * 0.75 + sum * 0.24; }, 0.5);
        }
        case 'echo': {
            const line = delayLine(13000), dull = pass('low', 2600);
            return mix(x => { const y = line.read(12500); line.push(x + dull(y) * 0.45); return x * 0.9 + y * 0.6; }, 0.8);
        }
        case 'water': { // 높은 소리는 막히고 낮은 소리만 출렁거려요
            const line = delayLine(700), a = pass('low', 620, 1.6), b = pass('low', 900); let n = 0;
            return mix(x => { const t = n++ / RATE; line.push(x); return b(a(line.read(320 + 210 * Math.sin(TAU * 3.1 * t) + 70 * Math.sin(TAU * 7.3 * t)))) * 0.9; });
        }
        case 'megaphone': {
            const hi = pass('high', 650), lo = pass('low', 3200), hi2 = pass('high', 500), line = delayLine(4000);
            return mix(x => { const y = 9500 * Math.tanh(lo(hi2(hi(x))) / 2600); const back = line.read(3600); line.push(y); return y + back * 0.28; }, 0.1);
        }
        case 'radio': {
            const hi = pass('high', 420), lo = pass('low', 2700), hiss = noise(), env = follow(0.0006); let n = 0;
            return mix(x => { const t = n++ / RATE, fade = 0.78 + 0.22 * Math.sin(TAU * 0.7 * t) * Math.sin(TAU * 2.3 * t), loud = env(x), r = hiss(); return 12000 * Math.tanh(lo(hi(x)) * 2.6 / 12000) * fade + r * (110 + loud * 0.22) + (r > 0.9994 ? 5000 : 0); });
        }
        case 'arcade': { // 칸을 크게 나눠서 오락기처럼 거칠게 들려요
            let hold = 0, n = 0; const lo = pass('low', 6000);
            return mix(x => { if (n++ % 11 === 0) hold = Math.round(x / 1600) * 1600; return lo(hold) * 0.9; });
        }
        case 'choir': {
            const voices = [pitchShift(-0.35), pitchShift(0.4), pitchShift(-12), pitchShift(0.15)], line = delayLine(2600);
            return mix(x => { line.push(x); return x * 0.45 + voices[0](line.read(900)) * 0.45 + voices[1](line.read(1700)) * 0.4 + voices[2](x) * 0.3 + voices[3](line.read(2500)) * 0.35; }, 0.05);
        }
        case 'dizzy': { // 세게 할수록 높낮이가 크게 흔들려요
            const line = delayLine(2400); let n = 0;
            return each(x => { const t = n++ / RATE; line.push(x); return line.read(1150 + amount * (820 * Math.sin(TAU * 1.9 * t) + 230 * Math.sin(TAU * 4.7 * t))); });
        }
        case 'lag': { // 가끔 방금 한 말을 짧게 되풀이해요
            const piece = Math.round(RATE * 0.085), recent = new Float32Array(piece), every = Math.round(RATE * (1.5 - amount)), env = follow(); let n = 0;
            return { run: x => {
                const out: number[] = [];
                for (let i = 0; i < x.length; i++) {
                    recent[n++ % piece] = x[i]; out.push(x[i]);
                    if (env(x[i]) < 300 || n < every || amount <= 0) continue;
                    const start = n % piece, times = 2 + (n % 2);
                    for (let k = 0; k < times; k++) for (let j = 0; j < piece; j++) out.push(recent[(start + j) % piece] * Math.min(1, j / 96, (piece - j) / 96));
                    n = 0;
                }
                return Float32Array.from(out);
            } };
        }
    }
}

/** 48kHz 16비트 스테레오 소리를 바꾸는 기계를 만들어요. 바꿀 것이 없으면 undefined */
export function soundMachine(sound: Sound): { run: (chunk: Buffer) => Buffer; finish: () => Buffer } | undefined {
    const nodes: Node[] = [];
    if (sound.shift) nodes.push(each(pitchShift(limit(sound.shift, 14))));
    const fx = sound.amount > 0 ? effectNode(sound.effect, Math.min(1, sound.amount / 100)) : undefined;
    if (fx) nodes.push(fx);
    if (sound.bass) nodes.push(each(shelf('low', 260, sound.bass)));
    if (sound.treble) nodes.push(each(shelf('high', 3200, sound.treble)));
    if (!nodes.length) return;
    nodes.push(each(soften));
    const tail = nodes.reduce((n, x) => n + (x.tail ?? 0), 0);
    const run = (input: Float32Array): Buffer => {
        let x = input;
        for (const node of nodes) x = node.run(x);
        const out = Buffer.allocUnsafe(x.length * 4);
        for (let i = 0; i < x.length; i++) { const v = limit(Math.round(x[i]), 32767); out.writeInt16LE(v, i * 4); out.writeInt16LE(v, i * 4 + 2); }
        return out;
    };
    return {
        run: chunk => { const mono = new Float32Array(chunk.length >> 2); for (let i = 0; i < mono.length; i++) mono[i] = chunk.readInt16LE(i * 4); return run(mono); },
        finish: () => run(new Float32Array(Math.round(RATE * tail))),
    };
}
