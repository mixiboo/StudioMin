"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PET_GAMES = void 0;
exports.startPetGame = startPetGame;
exports.playPetGame = playPetGame;
const playPets_1 = require("./playPets");
const petArena_1 = require("./petArena");
const petCatalog_1 = require("./petCatalog");
const petData_1 = require("./petData");
exports.PET_GAMES = {
    dig: { name: '보물 찾기', emoji: '🦴', desc: '땅을 3번 파서 숨은 뼈다귀를 찾아요. 가까운지 멀리 있는지 알려 줘요.' },
    memory: { name: '순서 외우기', emoji: '🧠', desc: '간식이 나온 순서를 외웠다가 똑같이 눌러요.' },
    math: { name: '빠른 계산', emoji: '🧮', desc: '계산 문제 5개를 45초 안에 풀어요.' },
};
const sessions = new Map();
const SNACKS = ['🍖', '🐟', '🥕', '🍪'];
let seed = 0;
const pick = (n, rng) => Math.floor(rng() * n);
function question(step, rng) {
    const kind = step < 2 ? 0 : pick(3, rng);
    let a = 5 + pick(20 + step * 8, rng), b = 3 + pick(15 + step * 6, rng), text, answer;
    if (kind === 1) {
        if (a < b)
            [a, b] = [b, a];
        text = `${a} - ${b}`;
        answer = a - b;
    }
    else if (kind === 2) {
        a = 2 + pick(8, rng);
        b = 2 + pick(8, rng);
        text = `${a} × ${b}`;
        answer = a * b;
    }
    else {
        text = `${a} + ${b}`;
        answer = a + b;
    }
    const set = new Set([answer]);
    while (set.size < 4) {
        const d = 1 + pick(10, rng), v = answer + (rng() < 0.5 ? -d : d);
        if (v >= 0)
            set.add(v);
        else
            set.add(answer + d);
    }
    const options = [...set];
    for (let i = options.length - 1; i > 0; i--) {
        const j = pick(i + 1, rng);
        [options[i], options[j]] = [options[j], options[i]];
    }
    return { text, answer, options };
}
function startPetGame(guildId, userId, kind, now = Date.now(), rng = Math.random) {
    if (typeof kind !== 'string' || !Object.prototype.hasOwnProperty.call(exports.PET_GAMES, kind))
        throw new Error('미니게임을 골라 주세요.');
    const pet = (0, playPets_1.petOf)(guildId, userId, now);
    if (!pet)
        throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!');
    (0, petData_1.spendEnergy)(guildId, userId, petArena_1.GAME_ENERGY, now);
    (0, petData_1.player)(guildId, userId).games++;
    (0, petData_1.savePets)();
    for (const [k, s] of sessions)
        if (s.until < now)
            sessions.delete(k);
    const s = { token: (++seed).toString(36) + Math.floor(rng() * 1e6).toString(36), kind: kind, until: now + (kind === 'math' ? 45000 : 5 * 60000), step: 0, score: 0, spot: pick(9, rng), dug: [], hidden: false,
        seq: Array.from({ length: Math.min(7, 4 + Math.floor(pet.level / 10)) }, () => pick(4, rng)), q: question(0, rng) };
    sessions.set(`${guildId}:${userId}`, s);
    return view(s);
}
function view(s) {
    const g = exports.PET_GAMES[s.kind], base = { token: s.token, kind: s.kind, title: `${g.emoji} ${g.name}`, done: false };
    if (s.kind === 'dig') {
        const far = (i) => Math.max(Math.abs(Math.floor(i / 3) - Math.floor(s.spot / 3)), Math.abs(i % 3 - s.spot % 3));
        const last = s.dug[s.dug.length - 1];
        return { ...base, cols: 3, text: (last === undefined ? '어디를 파 볼까요?' : far(last) === 1 ? '킁킁, 아주 가까워요!' : '여기는 멀어요.') + ` 남은 기회 ${3 - s.dug.length}번`, buttons: Array.from({ length: 9 }, (_, i) => ({ v: String(i), label: s.dug.includes(i) ? (far(i) === 1 ? '🔥' : '❄️') : '🟫', off: s.dug.includes(i) })) };
    }
    if (s.kind === 'memory')
        return s.hidden
            ? { ...base, cols: 4, text: `순서대로 눌러 주세요! ${s.step}/${s.seq.length}\n${s.seq.slice(0, s.step).map(i => SNACKS[i]).join(' ') || '…'}`, buttons: SNACKS.map((x, i) => ({ v: String(i), label: x })) }
            : { ...base, cols: 1, text: `이 순서를 외워 주세요!\n${s.seq.map(i => SNACKS[i]).join(' ')}`, buttons: [{ v: 'go', label: '다 외웠어요', style: 'main' }] };
    return { ...base, cols: 4, text: `${s.step + 1}번째 문제 (모두 5개, 45초)\n${s.q.text} = ?`, buttons: s.q.options.map(o => ({ v: String(o), label: String(o) })) };
}
function playPetGame(guildId, userId, token, v, now = Date.now(), rng = Math.random) {
    const key = `${guildId}:${userId}`, s = sessions.get(key);
    if (!s || s.token !== token)
        throw new Error('이미 끝난 게임이에요. 새로 시작해 주세요.');
    if (now > s.until)
        return finish(key, guildId, userId, s, s.kind === 'math' ? s.score / 5 : 0, '⏰ 시간이 다 됐어요!', now, rng);
    if (s.kind === 'dig') {
        const i = Number(v);
        if (!Number.isInteger(i) || i < 0 || i > 8 || s.dug.includes(i))
            return view(s);
        s.dug.push(i);
        if (i === s.spot)
            return finish(key, guildId, userId, s, [1, 0.8, 0.6][s.dug.length - 1], `🦴 ${s.dug.length}번 만에 찾았어요!`, now, rng);
        return s.dug.length >= 3 ? finish(key, guildId, userId, s, 0, `아쉬워요. 뼈다귀는 ${Math.floor(s.spot / 3) + 1}번째 줄 ${s.spot % 3 + 1}번째 칸에 있었어요.`, now, rng) : view(s);
    }
    if (s.kind === 'memory') {
        if (!s.hidden) {
            s.hidden = true;
            return view(s);
        }
        if (Number(v) !== s.seq[s.step])
            return finish(key, guildId, userId, s, s.step / s.seq.length * 0.7, `틀렸어요. 정답은 ${s.seq.map(i => SNACKS[i]).join(' ')} 순서였어요.`, now, rng);
        return ++s.step >= s.seq.length ? finish(key, guildId, userId, s, 1, '모두 맞혔어요!', now, rng) : view(s);
    }
    if (Number(v) === s.q.answer)
        s.score++;
    if (++s.step >= 5)
        return finish(key, guildId, userId, s, s.score / 5, `5문제 중에 ${s.score}개를 맞혔어요!`, now, rng);
    s.q = question(s.step, rng);
    return view(s);
}
function finish(key, guildId, userId, s, score, text, now, rng) {
    sessions.delete(key);
    const care = (0, playPets_1.trainPet)(guildId, userId, (0, petArena_1.petExp)(guildId, userId, 12 + Math.round(33 * score), now), 1, now);
    (0, petArena_1.clubExp)(guildId, userId, 2);
    let drop = '';
    if (score >= 1 && rng() < 0.25) {
        const id = ['atk1', 'def1', 'hp1', 'crit1'][pick(4, rng)];
        (0, petData_1.giveItem)(guildId, userId, id);
        drop = `\n🎁 ${petCatalog_1.ITEMS[id].emoji} ${petCatalog_1.ITEMS[id].name} 아이템을 주웠어요!`;
    }
    (0, petData_1.savePets)();
    return { token: s.token, kind: s.kind, title: `${exports.PET_GAMES[s.kind].emoji} ${exports.PET_GAMES[s.kind].name}`, text: text + drop, cols: 1, buttons: [], done: true, again: true, care };
}
