"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.rulequiz = exports.store = void 0;
exports.begin = begin;
exports.press = press;
const node_crypto_1 = require("node:crypto");
const discord_js_1 = require("discord.js");
const opsShared_1 = require("../../services/opsShared");
const verification_1 = require("../../services/verification");
const jsonStore_1 = require("../../utils/jsonStore");
const kit_1 = require("../kit");
const ROW = {
    q: kit_1.F.text('', 200, '문제', { min: 1, ph: '예: 다른 서버 홍보는 어디에서 할 수 있나요?' }), right: kit_1.F.text('', 70, '정답', { min: 1, ph: '예: 할 수 없어요' }),
    w1: kit_1.F.text('', 70, '틀린 답 1', { min: 1 }), w2: kit_1.F.text('', 70, '틀린 답 2'), w3: kit_1.F.text('', 70, '틀린 답 3'),
};
exports.store = (0, kit_1.featureStore)('rulequiz', {
    enabled: kit_1.F.toggle(false, '규칙 퀴즈 사용', { slash: '켜기', hint: '입장 인증을 쓰는 서버에서만 켤 수 있어요' }),
    questions: kit_1.F.rows(ROW, 20, '문제', { add: '문제 더하기' }),
    count: kit_1.F.int(3, 1, 5, '한 번에 낼 문제', { unit: '개', slash: '문제수', hint: '문제가 더 많으면 섞어서 내요' }),
    miss: kit_1.F.int(0, 0, 4, '틀려도 되는 문제', { unit: '개', slash: '봐주기' }),
    wait: kit_1.F.int(5, 0, 1440, '떨어지면 기다릴 시간', { unit: '분', slash: '기다림' }),
}, () => ({ passed: 0, failed: 0, wrong: {} }), {
    check: (next, guild) => {
        for (const x of next.questions) {
            const a = [x.right, x.w1, x.w2, x.w3].filter(Boolean);
            if (new Set(a).size !== a.length)
                throw new Error(`같은 답이 두 번 있어요: ${x.q}`);
        }
        if (!next.enabled)
            return;
        if (!next.questions.length)
            throw new Error('문제를 하나 이상 만들어 주세요.');
        if (!(0, verification_1.verifySettings)(guild.id).enabled)
            throw new Error('규칙 퀴즈는 입장 인증 버튼으로 시작해요. 입장 인증 메뉴를 먼저 켜 주세요.');
        if (next.miss >= Math.min(next.count, next.questions.length))
            throw new Error('틀려도 되는 문제는 내는 문제보다 적어야 해요.');
    },
});
const plays = new Map(), rest = new Map();
const shuffle = (a) => { const o = [...a]; for (let n = o.length - 1; n > 0; n--) {
    const k = (0, node_crypto_1.randomInt)(0, n + 1);
    [o[n], o[k]] = [o[k], o[n]];
} return o; };
const view = (p) => { const x = p.list[p.step]; return { content: '', embeds: [(0, kit_1.card)('info', `📖 규칙 퀴즈 ${p.step + 1}/${p.list.length}`, `**${x.q}**\n\n맞는 답을 눌러 주세요.`)], components: x.answers.map((a, n) => (0, kit_1.row)((0, kit_1.btn)(`rulequiz:a:${p.id}:${p.step}:${n}`, a))) }; };
function begin(guildId, userId, trial = false, now = Date.now()) {
    const s = exports.store.settings(guildId), key = `${guildId}:${userId}`, wait = rest.get(key) ?? 0;
    if (!s.questions.length)
        throw new Error('아직 만든 문제가 없어요.');
    if (!trial && wait > now)
        throw new Error(`조금 뒤에 다시 풀 수 있어요. (${(0, kit_1.minutesLabel)(Math.ceil((wait - now) / 60000))} 남음) 그동안 규칙을 읽어 주세요.`);
    if (plays.size > 2000)
        for (const [k, v] of plays)
            if (v.until < now)
                plays.delete(k);
    const p = { id: (0, jsonStore_1.shortId)(), step: 0, wrong: 0, until: now + 15 * 60000, trial, list: shuffle(s.questions).slice(0, s.count).map(x => ({ q: x.q, right: x.right, answers: shuffle([x.right, x.w1, x.w2, x.w3].filter(Boolean)) })) };
    plays.set(key, p);
    return view(p);
}
async function press(member, id, step, pick, now = Date.now()) {
    const guildId = member.guild.id, key = `${guildId}:${member.id}`, p = plays.get(key), done = (tone, title, text) => ({ content: '', embeds: [(0, kit_1.card)(tone, title, text)], components: [] });
    if (!p || p.id !== id || p.until < now)
        return done('warn', '📖 퀴즈 시간이 지났어요', '처음부터 다시 시작해 주세요.');
    if (p.step !== step)
        return view(p);
    const x = p.list[step], ok = x.answers[pick] === x.right;
    if (!ok) {
        p.wrong++;
        if (!p.trial)
            exports.store.touch(guildId, d => { d.wrong = { ...d.wrong, [x.q]: (d.wrong[x.q] ?? 0) + 1 }; });
    }
    const s = exports.store.settings(guildId), miss = Math.min(s.miss, p.list.length - 1);
    if (p.wrong > miss) {
        plays.delete(key);
        if (p.trial)
            return done('warn', '📖 아쉽게 떨어졌어요', '연습이라 기록하지 않았어요. 실제로는 여기서 멈춰요.');
        if (s.wait) {
            if (rest.size > 2000)
                for (const [k, v] of rest)
                    if (v < now)
                        rest.delete(k);
            rest.set(key, now + s.wait * 60000);
        }
        exports.store.touch(guildId, d => { d.failed++; });
        await (0, verification_1.verifyFailed)(member, `규칙 퀴즈 오답 (${p.wrong}개)`);
        return done('warn', '📖 아쉽게 떨어졌어요', `규칙을 다시 읽고 ${s.wait ? `${(0, kit_1.minutesLabel)(s.wait)} 뒤에 ` : ''}인증 버튼을 눌러 주세요.`);
    }
    p.step++;
    if (p.step < p.list.length)
        return view(p);
    plays.delete(key);
    if (p.trial)
        return done('ok', '📖 모두 풀었어요', '연습이라 역할은 드리지 않았어요.');
    const err = await (0, verification_1.grantVerified)(member);
    if (err)
        return done('warn', '📖 역할을 받지 못했어요', err);
    exports.store.touch(guildId, d => { d.passed++; });
    return done('ok', '📖 규칙 퀴즈를 통과했어요', '인증되었어요. 이제 서버를 둘러볼 수 있어요.');
}
(0, verification_1.setVerifyQuiz)((guildId, userId) => { const s = exports.store.settings(guildId); return s.enabled && s.questions.length && !(0, kit_1.paused)('rulequiz') ? begin(guildId, userId) : null; });
const data = new discord_js_1.SlashCommandBuilder().setName('규칙퀴즈').setDescription('규칙 문제를 맞혀야 들어올 수 있게 해요 (관리진)').setDMPermission(false)
    .addSubcommand(s => s.setName('연습').setDescription('새 멤버에게 보일 문제를 미리 풀어 봐요'))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('켜거나 문제 수를 정해요. 문제는 대시보드에서 만들어요'), exports.store.fields));
const command = { data, execute: (i) => (0, kit_1.answer)(i, () => { (0, kit_1.needStaff)((0, kit_1.actorOf)(i), 'welcome'); return i.options.getSubcommand() === '설정' ? (0, kit_1.settingsReply)(i, 'rulequiz', exports.store) : begin(i.guildId, i.user.id, true); }) };
exports.rulequiz = {
    id: 'rulequiz', store: exports.store, commands: [command], isOn: id => exports.store.settings(id).enabled && (0, verification_1.verifySettings)(id).enabled,
    interact: async (i, [what, id, step, pick]) => { if (what === 'a')
        await (0, kit_1.answer)(i, () => press(i.member, id, Number(step), Number(pick)), { update: true }); },
    sections: async (c) => {
        const guild = (0, opsShared_1.managerGuild)(c.guild), s = exports.store.settings(guild.id), d = exports.store.get(guild.id), v = (0, verification_1.verifySettings)(guild.id).enabled;
        return [
            { kind: 'intro', on: s.enabled && v, text: '새 멤버가 입장 인증 버튼을 누르면 규칙 문제가 나와요. 맞혀야 인증 역할을 받고 들어올 수 있어요.', commands: ['/규칙퀴즈 연습', '/규칙퀴즈 설정'], warn: v ? [] : ['입장 인증이 꺼져 있어요. 입장 인증 메뉴를 먼저 켜야 퀴즈가 나와요.'], buttons: [{ label: '입장 인증 열기', go: 'verify' }] },
            { kind: 'stats', items: [{ label: '통과한 사람', value: `${d.passed}명` }, { label: '떨어진 횟수', value: `${d.failed}번` }, { label: '만든 문제', value: `${s.questions.length}개` }] },
            (0, kit_1.formSection)('문제와 설정', exports.store.fields, s, guild, { action: 'rulequiz.save', note: '퀴즈를 켜면 입장 인증의 계산 문제 대신 나와요. 정답 위치는 매번 섞여요.' }),
            { kind: 'bars', title: '많이 틀린 문제', note: '많이 틀리면 문제를 더 쉽게 바꿔 보세요.', empty: '아직 틀린 사람이 없어요.', items: Object.entries(d.wrong).filter(([q]) => s.questions.some(x => x.q === q)).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([label, value]) => ({ label, value, text: `${value}번` })) },
        ];
    },
};
