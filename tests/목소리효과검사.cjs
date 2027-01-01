// 목소리 효과(변조, 울림, 확성기 등)와 TTS 개인 설정의 세부 조절
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
fs.mkdirSync('tmp', { recursive: true });
const dir = fs.mkdtempSync(path.resolve('tmp/studiomin-fx-'));
process.env.TTS_SETTINGS_FILE = path.join(dir, 'prefs.json');
process.env.PROFANITY_FILE = path.join(dir, 'profanity.json');
const fx = require('../dist/services/voiceEffects');
const prefs = require('../dist/services/ttsSettings');
const { actions } = require('../dist/web/api');
const ttsCommand = require('../dist/commands/tts');

const RATE = 48000;
/** 1초 동안 울리는 소리(16비트 스테레오) */
function tone(hz = 200, seconds = 1, loud = 9000) {
    const b = Buffer.alloc(Math.round(RATE * seconds) * 4);
    for (let i = 0; i < b.length / 4; i++) { const v = Math.round(loud * Math.sin(2 * Math.PI * hz * i / RATE)); b.writeInt16LE(v, i * 4); b.writeInt16LE(v, i * 4 + 2); }
    return b;
}
/** 봇이 재생할 때처럼 20ms씩 나눠 넣어요. */
function play(sound, input) {
    const m = fx.soundMachine({ ...fx.PLAIN, ...sound }); if (!m) return input;
    const out = []; for (let i = 0; i < input.length; i += 3840) out.push(m.run(input.subarray(i, i + 3840)));
    return Buffer.concat([...out, m.finish()]);
}
const samples = b => Array.from({ length: b.length / 4 }, (_, i) => b.readInt16LE(i * 4));
const loudness = b => { const s = samples(b); return Math.sqrt(s.reduce((a, x) => a + x * x, 0) / s.length); };
/** hz 소리가 얼마나 들어 있는지 */
function power(b, hz) { const s = samples(b).slice(9600, 43200); let a = 0, c = 0; s.forEach((x, i) => { const w = 2 * Math.PI * hz * i / RATE; a += x * Math.cos(w); c += x * Math.sin(w); }); return Math.hypot(a, c) / s.length; }

test('아무것도 안 바꾸면 소리를 건드리지 않음', () => {
    assert.equal(fx.soundMachine(fx.PLAIN), undefined);
    assert.equal(fx.soundMachine({ ...fx.PLAIN, effect: 'bath', amount: 0 }), undefined);
});
test('모든 효과가 들을 만한 크기로 나오고, 세기를 줄이면 원래 소리에 가까워짐', () => {
    const input = tone(700), base = loudness(input), dry = samples(input);
    for (const { id } of fx.EFFECTS.filter(x => x.id !== 'auto' && x.id !== 'none')) {
        const out = play({ effect: id }, input), l = loudness(out);
        assert.ok(l > base * 0.15 && l < base * 2, `${id} 크기 ${Math.round(l)} (원래 ${Math.round(base)})`);
        if (id === 'lag' || id === 'dizzy') continue; // 두 효과는 섞지 않고 횟수와 흔들림으로 세기를 정해요
        const far = o => { const s = samples(o); return dry.reduce((a, x, i) => a + Math.abs(x - s[i]), 0); };
        assert.ok(far(play({ effect: id, amount: 20 }, input)) < far(out) * 0.5, `${id} 세기`);
    }
});
test('변조는 길이를 그대로 두고 높낮이만 바꿈', () => {
    const input = tone(300);
    for (const [shift, hz] of [[12, 600], [-12, 150], [7, 449.5]]) {
        const out = play({ shift }, input);
        assert.equal(out.length, input.length);
        const near = Math.max(...Array.from({ length: 61 }, (_, i) => power(out, hz - 30 + i)));
        assert.ok(near > power(out, 300) * 3, `${shift}단계`);
    }
});
test('저음과 고음은 그 소리만 키우거나 줄임', () => {
    for (const [set, hz, other] of [[{ bass: 12 }, 80, 5000], [{ treble: 12 }, 9000, 200]]) {
        const quiet = h => tone(h, 1, 3000), up = loudness(play(set, quiet(hz))) / loudness(quiet(hz)), same = loudness(play(set, quiet(other))) / loudness(quiet(other));
        assert.ok(up > 3.3 && up < 4.3, `키움 ${up}`); assert.ok(same > 0.9 && same < 1.15, `그대로 ${same}`);
        const down = loudness(play(Object.fromEntries(Object.entries(set).map(([k, v]) => [k, -v])), quiet(hz))) / loudness(quiet(hz)); assert.ok(down < 0.32, `줄임 ${down}`);
    }
});
test('울림은 말이 끝난 뒤에도 조금 남고, 렉 효과는 소리를 되풀이함', () => {
    const input = tone(400, 2);
    assert.ok(play({ effect: 'echo' }, input).length > input.length + RATE * 4 * 0.7);
    assert.ok(play({ effect: 'lag' }, input).length > input.length + RATE * 4 * 0.15);
});
test('가장 큰 소리에 모두 세게 걸어도 깨진 값이 없음', () => {
    for (const { id } of fx.EFFECTS.filter(x => x.id !== 'auto')) assert.ok(Number.isFinite(loudness(play({ effect: id, shift: 12, bass: 12, treble: 12 }, tone(500, 1, 32767)))), id);
});
test('효과를 계산하는 시간이 재생 시간보다 훨씬 짧음', () => {
    const input = tone(300, 10), at = performance.now();
    play({ effect: 'choir', shift: 5, bass: 5, treble: 5 }, input);
    assert.ok(performance.now() - at < 3000);
});

test('예전에 저장한 개인 설정은 새 값만 기본값으로 채움', () => {
    fs.writeFileSync(process.env.TTS_SETTINGS_FILE, '{}');
    const p = prefs.voiceOf({ preset: '인준', speed: 1.3, pitch: 2, volume: 60 });
    assert.deepEqual(p, { ...prefs.DEFAULT_VOICE, preset: '인준', speed: 1.3, pitch: 2, volume: 60 });
    assert.deepEqual(prefs.detailTexts(p), []);
    assert.equal(prefs.soundOf({ preset: '로봇-메탈', speed: 1 }).effect, 'metal');
});
test('내 변조는 목소리의 변조에 더하고, 효과는 내가 고른 것이 먼저', () => {
    const v = { ...prefs.DEFAULT_VOICE, preset: '대마왕' };
    assert.deepEqual(prefs.soundOf(v), { effect: 'bath', amount: 100, shift: -7, bass: 0, treble: 0 });
    assert.equal(prefs.soundOf({ ...v, shift: 3 }).shift, -4);
    assert.equal(prefs.soundOf({ ...v, shift: -12 }).shift, -14);
    assert.equal(prefs.soundOf({ ...v, effect: 'none' }).effect, 'none');
    assert.equal(prefs.soundOf({ ...v, effect: 'radio' }).effect, 'radio');
});
test('말끝은 문장 부호 앞에 붙고 이상한 글자는 막음', () => {
    assert.equal(prefs.addEnding('밥 먹었어?', '냥'), '밥 먹었어냥?');
    assert.equal(prefs.addEnding('안녕', '다멍'), '안녕다멍');
    assert.equal(prefs.addEnding('...', '냥'), '...');
    assert.equal(prefs.addEnding('안녕'), '안녕');
    assert.throws(() => prefs.setPersonal('g', 'u', { ending: '<break>' }), /말끝/);
    assert.throws(() => prefs.setPersonal('g', 'u', { ending: '가나다라마바사아자' }), /말끝/);
});
test('글마다 목소리 바꾸기는 켰을 때만, Azure 전용은 빼고 고름', () => {
    const p = { ...prefs.DEFAULT_PERSONAL };
    assert.equal(prefs.pickVoice(p), p);
    for (let i = 0; i < 200; i++) {
        const funny = prefs.presetById(prefs.pickVoice({ ...p, shuffle: 'funny' }).preset), all = prefs.presetById(prefs.pickVoice({ ...p, shuffle: 'all' }).preset);
        assert.match(funny.label, /^(웃긴|변신|로봇) /); assert.ok(!all.edgeVoice);
    }
});
test('대시보드 저장은 범위와 종류를 확인함', () => {
    const c = b => ({ guild: { id: 'web' }, userId: 'u', b });
    const ok = actions['me.tts.set'](c({ speed: 1.234, shift: -5, effect: 'bath', effectAmount: 60, bass: 4, treble: -3, ending: ' 냥 ', shuffle: 'funny', readMax: 100 }));
    assert.deepEqual([ok.speed, ok.shift, ok.effect, ok.effectAmount, ok.bass, ok.treble, ok.ending, ok.shuffle, ok.readMax], [1.23, -5, 'bath', 60, 4, -3, '냥', 'funny', 100]);
    for (const [b, why] of [[{ shift: 13 }, /변조/], [{ bass: '' }, /저음/], [{ effect: '없는효과' }, /효과/], [{ shuffle: 'x' }, /바꾸기/], [{ readMax: 5 }, /길이/], [{ ending: 3 }, /말끝/]]) assert.throws(() => actions['me.tts.set'](c(b)), why);
    assert.equal(prefs.personal('web', 'u').shift, -5);
    assert.deepEqual(actions['me.tts.reset'](c({})), prefs.DEFAULT_PERSONAL);
});
test('/음성 개인설정은 적은 값만 바꾸고 말끝을 지울 수 있음', async () => {
    const run = async opts => { let said; await ttsCommand.execute({ deferReply: async () => {}, editReply: async x => { said = x; }, guild: { id: 'cmd' }, user: { id: 'u' }, options: { getSubcommand: () => '개인설정', getNumber: k => opts[k] ?? null, getString: k => opts[k] ?? null } }); return said; };
    assert.match(await run({ 변조: 4, 효과: 'fan', 말끝: '냥' }), /변조 \+4단계 · 효과 선풍기 앞 · 말끝 '냥'/);
    assert.doesNotMatch(await run({ 말끝: '없음' }), /말끝/);
    assert.equal(prefs.personal('cmd', 'u').shift, 4);
    const sub = ttsCommand.data.toJSON().options.find(o => o.name === '개인설정'); assert.equal(sub.options.length, 11);
});
