"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.emojiquiz = exports.store = exports.QUESTIONS = void 0;
exports.startQuiz = startQuiz;
exports.stopChatGame = stopChatGame;
const table_1 = require("../joinpanel/table");
const discord_js_1 = require("discord.js");
const chatGames_1 = require("../../services/chatGames");
const fun_1 = require("../../services/fun");
const funGames_1 = require("../../services/funGames");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const kit_1 = require("../kit");
const KINDS = { mix: '모두 섞어서', food: '음식', tale: '동화·이야기', saying: '속담', word: '낱말' };
const q = (k, text) => text.trim().split('\n').map(l => { const [e, a] = l.trim().split('='); return { e, a: a.split('/'), k }; });
exports.QUESTIONS = [...q('food', `🔥🐔=불닭/불닭볶음면
🐟🍞=붕어빵
🥔🔥=감자구이/군감자
🍠🔥=군고구마
🌊🦐🥞=해물파전/파전
🧊☕=아이스커피/아이스아메리카노/아아
🥚🍞=계란빵/달걀빵
🍓🥛=딸기우유
🍌🥛=바나나우유
🧀🍗=치즈치킨
⚫🍜=짜장면/자장면
🧊🍜=냉면
🐷3️⃣🥓=삼겹살
🌰🔥=군밤
🍯🍞=허니브레드
🧀🌭=치즈핫도그
🐙🍡=타코야끼/타코야키
🍎🥧=애플파이/사과파이
🥬🌶️=김치
🍚🌈🥄=비빔밥`), ...q('tale', `👧🍎💤🤴=백설공주
👠🎃🕛=신데렐라
🐺🐷🏠🌬️=아기돼지삼형제
🐢🐇🏁=토끼와거북이
🔴🧢👵🐺=빨간모자
🧜‍♀️🌊🦵=인어공주
🤥👃🪵=피노키오
🦆😢🦢=미운오리새끼
🐜🎻❄️=개미와베짱이
🌱🏰🧔=잭과콩나무
🍭🏠👧👦=헨젤과그레텔
❄️👸⛄=겨울왕국
🧞🪔👦=알라딘
🦁👑🌍=라이온킹
👦⚡🧙=해리포터
🐻🧄👩=단군신화/단군이야기
🐅☀️🌙👧👦=해와달이된오누이/해님달님
🪓💧🧔=금도끼은도끼
🐦🦵🎃=흥부와놀부/흥부놀부
🐢🐰🐉=별주부전/토끼전`), ...q('saying', `🐮👂📖=쇠귀에경읽기/소귀에경읽기
🐒🌳⬇️=원숭이도나무에서떨어진다
🐸🕳️=우물안개구리
🐋🐋🦐💥=고래싸움에새우등터진다
🐮🐮🐮🏚️🔧=소잃고외양간고친다
👂🌙🐦👂☀️🐭=낮말은새가듣고밤말은쥐가듣는다
🪨🌉🔨=돌다리도두들겨보고건너라
🐯🗣️➡️🐯=호랑이도제말하면온다
👀🙈☁️✋=눈가리고아웅/손바닥으로하늘가리기
🍚👀=눈칫밥
🦢🥚🌟=황금알을낳는거위
🐦1️⃣🪨2️⃣=일석이조
🌾🙇=벼는익을수록고개를숙인다
🐜🕳️🧱=개미구멍이둑을무너뜨린다
🧵1000🛣️1️⃣👣=천리길도한걸음부터`), ...q('word', `🌙🐇=달토끼
👁️💧=눈물
🌧️🧥=우비/비옷
🔥🚗=소방차
🔥⛰️=화산
🌊🐶=물개
🦷🖌️=칫솔
✋📱=손전화/핸드폰/휴대폰
🌞👓=선글라스/썬글라스
❄️👨=눈사람
🌈🌉=무지개다리
🐎💡=형광등
⭐🐟=불가사리
🌙🌗🌕=보름달
🎂🎁🎉=생일/생일파티
🏫🚌=스쿨버스/통학버스
✈️🏢=공항
🛌👗=잠옷
👟🧵=신발끈/운동화끈
📚🏠=도서관
🔔🚪=초인종
💤🐻=겨울잠/동면
🎤🏠=노래방
🎬🏠=영화관/극장
🔥🚫🧯=소화기`)].filter(x => !['🐎💡', '👂🌙🐦👂☀️🐭', '🍚👀'].includes(x.e));
exports.store = (0, kit_1.featureStore)('emojiquiz', {
    reward: kit_1.F.int(30, 0, 10000, '한 문제를 맞히면 받는 포인트', { unit: '포인트', slash: '포인트', hint: '미니게임과 하루 보상 횟수를 함께 써요' }),
    seconds: kit_1.F.int(30, 10, 120, '한 문제 시간', { unit: '초', slash: '시간' }),
    base: kit_1.F.toggle(true, '기본 문제도 함께 내기', { slash: '기본문제' }),
    own: kit_1.F.rows({ e: kit_1.F.text('', 40, '이모지', { min: 1, ph: '🐟🍞' }), a: kit_1.F.text('', 100, '정답', { min: 1, ph: '붕어빵 (여러 개면 / 로 나눠요)' }) }, 100, '우리 서버 문제', { add: '문제 더하기' }),
}, () => ({}), { check: s => { if (!s.base && !s.own.length)
        throw new Error('기본 문제를 빼려면 우리 서버 문제를 하나 이상 넣어 주세요.'); } });
const norm = (x) => x.replace(/[\s.,!?~'"’‘“”]/g, '').toLowerCase();
const mix = (a) => { const x = [...a]; for (let k = x.length - 1; k > 0; k--) {
    const j = Math.floor(Math.random() * (k + 1));
    [x[k], x[j]] = [x[j], x[k]];
} return x; };
const games = new Map();
const later = (g, fn, sec) => { const t = setTimeout(() => { void Promise.resolve(fn()).catch(e => console.error('[이모지 퀴즈]', e?.message)); }, sec * 1000); t.unref?.(); g.timers.push(t); };
const clear = (g) => { g.timers.forEach(clearTimeout); g.timers = []; };
const hint = (a) => [...a].map((c, k) => k ? '○' : c).join('');
function pool(guildId, kind) { const s = exports.store.settings(guildId), own = s.own.map((x) => ({ e: x.e, a: x.a.split('/').map((y) => y.trim()).filter(Boolean), k: 'own' })).filter(x => x.a.length); return kind === 'mix' ? [...own, ...(s.base ? exports.QUESTIONS : [])] : exports.QUESTIONS.filter(x => x.k === kind); }
async function ask(ch) {
    const g = games.get(ch);
    if (!g)
        return;
    if (g.no >= g.list.length)
        return finish(ch);
    const x = g.list[g.no++];
    g.open = true;
    clear(g);
    later(g, () => { if (g.open)
        return g.send({ embeds: [(0, kit_1.card)('info', '💡 이모지 퀴즈 힌트', `**${hint(x.a[0])}** (${[...x.a[0]].length}글자)`)] }); }, g.seconds / 2);
    later(g, async () => { if (!g.open)
        return; g.open = false; await g.send({ embeds: [(0, kit_1.card)('warn', '⏰ 아무도 못 맞혔어요', `정답은 **${x.a[0]}**였어요.`)] }); later(g, () => ask(ch), 3); }, g.seconds);
    await g.send({ embeds: [(0, kit_1.card)('pink', `🧩 이모지 퀴즈 ${g.no}/${g.list.length}`, `# ${x.e}\n무엇일까요? 채팅으로 정답을 적어 주세요.\n-# ${x.k === 'own' ? '우리 서버 문제' : KINDS[x.k]} · ${g.seconds}초`)], allowedMentions: { parse: [] } });
}
async function finish(ch, stopped = false) {
    const g = games.get(ch);
    if (!g)
        return;
    games.delete(ch);
    (0, chatGames_1.endChatGame)(ch);
    clear(g);
    const top = Object.entries(g.score).sort((a, b) => b[1] - a[1]).slice(0, 10);
    await g.send({ embeds: [(0, kit_1.card)('ok', stopped ? '🧩 이모지 퀴즈를 그만했어요' : '🧩 이모지 퀴즈 결과', top.map(([u, v], k) => `${k + 1}. <@${u}> **${v}문제**`).join('\n') || '아무도 맞히지 못했어요.')], components: (0, dashboardLink_1.withDashboard)([], 'chatplay', g.guildId), allowedMentions: { parse: [] } });
}
async function startQuiz(guild, ch, hostId, count, kind) {
    if (!(0, fun_1.gameAllowed)(guild.id, ch.id))
        throw new Error('이 채널에서는 미니게임을 할 수 없어요. 대시보드의 미니게임 화면에서 정한 게임 채널을 써 주세요.');
    (0, funGames_1.busy)(ch.id);
    const list = mix(pool(guild.id, kind)).slice(0, count), s = exports.store.settings(guild.id);
    if (!list.length)
        throw new Error('낼 수 있는 문제가 없어요.');
    games.set(ch.id, { guildId: guild.id, list, no: 0, open: false, seconds: s.seconds, reward: s.reward, score: {}, timers: [], send: o => ch.send(o) });
    (0, chatGames_1.startChatGame)(ch.id, { guildId: guild.id, name: '이모지 퀴즈 게임', hostId, stop: () => finish(ch.id, true) });
    try {
        await ask(ch.id);
    }
    catch (e) {
        const g = games.get(ch.id);
        if (g)
            clear(g);
        games.delete(ch.id);
        (0, chatGames_1.endChatGame)(ch.id);
        throw e;
    }
}
async function guess(m) {
    const g = games.get(m.channelId);
    if (!g?.open || m.author.bot || !m.content)
        return;
    const x = g.list[g.no - 1], t = norm(m.content);
    if (!x.a.some(a => norm(a) === t))
        return;
    g.open = false;
    clear(g);
    g.score[m.author.id] = (g.score[m.author.id] ?? 0) + 1;
    const got = (0, fun_1.rewardPlay)(g.guildId, m.author.id, g.reward, '이모지 퀴즈');
    later(g, () => ask(m.channelId), 3);
    await g.send({ embeds: [(0, kit_1.card)('ok', '🎉 정답이에요', `<@${m.author.id}> 님이 **${x.a[0]}** 정답을 맞혔어요.${got ? ` +${got.toLocaleString('ko-KR')} 포인트` : ''}`)], allowedMentions: { parse: [] } });
}
async function stopChatGame(channelId, a) { const g = (0, chatGames_1.chatGame)(channelId); if (!g)
    throw new Error('이 채널에서 하는 채팅 놀이가 없어요.'); if (g.hostId !== a.id)
    (0, kit_1.needStaff)(a, 'fun'); await g.stop(); }
const data = new discord_js_1.SlashCommandBuilder().setName('이모지퀴즈').setDescription('이모지를 보고 무엇인지 맞혀요').setDMPermission(false)
    .addSubcommand(s => s.setName('시작').setDescription('이 채널에서 시작해요').addIntegerOption(o => o.setName('문제').setDescription('몇 문제 (처음 5)').setMinValue(1).setMaxValue(20)).addStringOption(o => o.setName('주제').setDescription('비우면 모두 섞어요').addChoices(...Object.entries(KINDS).map(([value, name]) => ({ name, value })))))
    .addSubcommand(s => s.setName('그만').setDescription('하던 퀴즈를 끝내요'))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('포인트와 시간을 정해요 (관리진)'), exports.store.fields));
const command = { data, execute: (i) => (0, kit_1.answer)(i, async () => {
        const sub = i.options.getSubcommand(), a = (0, kit_1.actorOf)(i);
        if (sub === '설정') {
            (0, kit_1.needStaff)(a, 'fun');
            return (0, kit_1.settingsReply)(i, 'emojiquiz', exports.store);
        }
        if (sub === '그만') {
            await stopChatGame(i.channelId, a);
            return '그만했어요.';
        }
        await startQuiz(i.guild, i.channel, i.user.id, i.options.getInteger('문제') ?? 5, (i.options.getString('주제') ?? 'mix'));
        return '이모지 퀴즈를 시작했어요.';
    }) };
const JOIN = {
    view: g => { const s = exports.store.settings(g.id); return { embeds: [(0, kit_1.card)('pink', '🧩 이모지 퀴즈', `이모지를 보고 무엇인지 채팅으로 맞혀요. 버튼을 누르면 이 채널에서 5문제를 시작해요.\n가장 먼저 맞힌 분이 한 문제에 **${s.reward.toLocaleString('ko-KR')} 포인트**를 받아요.`)], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)(...Object.keys(KINDS).map(k => (0, kit_1.pbtn)('emojiquiz', `go:${k}`, k === 'mix' ? '모두 섞어서 시작' : KINDS[k], ({ mix: '🧩', food: '🍜', tale: '📚', saying: '💬', word: '🔤' })[k], k === 'mix' ? 'blue' : 'gray'))), (0, kit_1.row)((0, kit_1.pbtn)('emojiquiz', 'stop', '그만하기', '✋'))], 'chatplay', g.id) }; },
    press: { go: (i, [k]) => (0, kit_1.answer)(i, async () => { await startQuiz(i.guild, i.channel, i.user.id, 5, (Object.prototype.hasOwnProperty.call(KINDS, k) ? k : 'mix')); return '이모지 퀴즈를 시작했어요.'; }), stop: i => (0, kit_1.answer)(i, async () => { await stopChatGame(i.channelId, (0, kit_1.actorOf)(i)); return '그만했어요.'; }) },
    placed: (g, ch) => (0, table_1.openGames)(g.id, ch),
};
exports.emojiquiz = {
    id: 'emojiquiz', store: exports.store, panel: JOIN, commands: [command], isOn: () => null, on: { messageCreate: guess },
    sections: c => {
        const s = exports.store.settings(c.guild.id), staff = (0, opsShared_1.isStaff)(c.member, 'fun');
        return [
            { kind: 'intro', text: '이모지를 보고 채팅으로 정답을 맞혀요. 가장 먼저 맞힌 사람이 포인트를 받아요.', commands: ['/이모지퀴즈 시작', '/이모지퀴즈 그만'] },
            { kind: 'stats', items: [{ label: '낼 수 있는 문제', value: `${pool(c.guild.id, 'mix').length}개` }, { label: '한 문제 보상', value: `${s.reward.toLocaleString('ko-KR')} 포인트` }, { label: '한 문제 시간', value: `${s.seconds}초` }] },
            ...(staff ? [(0, kit_1.formSection)('설정', exports.store.fields, s, c.guild, { action: 'emojiquiz.save' })] : []),
        ];
    },
};
