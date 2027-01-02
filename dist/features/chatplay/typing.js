"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.typing = exports.strokes = exports.store = exports.LINES = void 0;
exports.startTyping = startTyping;
const table_1 = require("../joinpanel/table");
const discord_js_1 = require("discord.js");
const chatGames_1 = require("../../services/chatGames");
const fun_1 = require("../../services/fun");
const funGames_1 = require("../../services/funGames");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const jsonStore_1 = require("../../utils/jsonStore");
const kit_1 = require("../kit");
const emojiquiz_1 = require("./emojiquiz");
const MARK = '\u200b', TAIL = 10, FAST = 1500;
exports.LINES = `오늘 저녁은 뭐 먹을지 벌써부터 고민이에요
천천히 가도 괜찮으니 멈추지만 말아요
비 오는 날에는 따뜻한 국물이 생각나요
고양이는 상자만 보면 들어가고 싶어 해요
내일의 나에게 오늘의 일을 맡기지 말아요
창문을 여니 시원한 바람이 들어왔어요
친구와 나눠 먹는 떡볶이가 제일 맛있어요
눈이 많이 온 날에는 눈사람을 만들어요
게임은 이기는 것보다 같이 하는 게 재미있어요
달빛 아래에서 강아지와 함께 산책했어요
새해에는 일찍 자고 일찍 일어나기로 했어요
지하철에서 내릴 역을 깜빡하고 지나쳤어요
따뜻한 이불 속에서 나오는 일이 가장 어려워요
바다에서 주운 조개껍데기를 책상에 올려 두었어요
좋아하는 노래를 들으면 발걸음이 가벼워져요
라면을 끓일 때는 물의 양이 무엇보다 중요해요
도서관에서 빌린 책을 아직 반도 못 읽었어요
주말에는 알람을 끄고 늦게까지 자고 싶어요
작은 칭찬 한마디가 하루를 바꾸기도 해요
우산을 챙긴 날에는 꼭 비가 오지 않아요
별똥별을 보면 소원을 빌 시간이 모자라요
김이 모락모락 나는 호빵을 반으로 나눴어요
처음 만난 사람에게도 먼저 인사를 건네 봐요
시험이 끝나면 아무것도 안 하고 누워 있을래요
우리 서버에 들어온 모두를 진심으로 환영해요`.split('\n');
exports.store = (0, kit_1.featureStore)('typing', {
    reward: kit_1.F.int(50, 0, 10000, '1등이 받는 포인트', { unit: '포인트', slash: '포인트', hint: '미니게임과 하루 보상 횟수를 함께 써요' }),
    seconds: kit_1.F.int(60, 20, 180, '쓸 수 있는 시간', { unit: '초', slash: '시간' }),
    base: kit_1.F.toggle(true, '기본 문장도 함께 내기', { slash: '기본문장' }),
    own: kit_1.F.rows({ t: kit_1.F.text('', 100, '문장', { min: 5 }) }, 100, '우리 서버 문장', { add: '문장 더하기' }),
}, () => ({ best: {} }), { check: s => { if (!s.base && !s.own.length)
        throw new Error('기본 문장을 빼려면 우리 서버 문장을 하나 이상 넣어 주세요.'); } });
const JUNG2 = new Set([9, 10, 11, 14, 15, 16, 19]), JONG2 = new Set([3, 5, 6, 9, 10, 11, 12, 13, 14, 15, 18]);
const strokes = (t) => [...t].reduce((sum, c) => { const x = c.charCodeAt(0) - 0xac00; if (x < 0 || x >= 11172)
    return sum + 1; const jong = x % 28; return sum + 1 + (JUNG2.has(Math.floor(x / 28) % 21) ? 2 : 1) + (jong ? JONG2.has(jong) ? 2 : 1 : 0); }, 0);
exports.strokes = strokes;
const clean = (t) => t.trim().replace(/\s+/g, ' ');
const games = new Map();
const arm = (ch, g, sec) => { clearTimeout(g.timer); g.timer = setTimeout(() => { void finish(ch).catch(e => console.error('[타자 대결]', e?.message)); }, sec * 1000); g.timer.unref?.(); };
async function finish(ch, stopped = false) {
    const g = games.get(ch);
    if (!g)
        return;
    games.delete(ch);
    (0, chatGames_1.endChatGame)(ch);
    clearTimeout(g.timer);
    const got = !stopped && g.done.length ? (0, fun_1.rewardPlay)(g.guildId, g.done[0].u, g.reward, '타자 대결 1등') : 0;
    await g.send({ embeds: [(0, kit_1.card)('ok', stopped ? '⌨️ 타자 대결을 그만했어요' : '⌨️ 타자 대결 결과', g.done.map((x, k) => `${k + 1}. <@${x.u}> **분당 ${x.n}타**${!k && got ? ` · +${got.toLocaleString('ko-KR')} 포인트` : ''}`).join('\n') || '아무도 다 쓰지 못했어요.')], components: (0, dashboardLink_1.withDashboard)([], 'chatplay', g.guildId), allowedMentions: { parse: [] } });
}
async function startTyping(guild, ch, hostId) {
    if (!(0, fun_1.gameAllowed)(guild.id, ch.id))
        throw new Error('이 채널에서는 미니게임을 할 수 없어요. 대시보드의 미니게임 화면에서 정한 게임 채널을 써 주세요.');
    (0, funGames_1.busy)(ch.id);
    const s = exports.store.settings(guild.id), all = [...s.own.map(x => clean(x.t)), ...(s.base ? exports.LINES : [])], text = all[Math.floor(Math.random() * all.length)];
    const g = { guildId: guild.id, text, at: Date.now(), done: [], cheat: new Set(), reward: s.reward, send: o => ch.send(o) };
    games.set(ch.id, g);
    (0, chatGames_1.startChatGame)(ch.id, { guildId: guild.id, name: '타자 대결', hostId, stop: () => finish(ch.id, true) });
    try {
        const m = await g.send({ embeds: [(0, kit_1.card)('pink', '⌨️ 타자 대결 시작', `아래 문장을 채팅에 똑같이 써 주세요.\n## ${[...text].join(MARK)}\n-# ${s.seconds}초 · 복사해서 붙이면 인정하지 않아요`)], allowedMentions: { parse: [] } });
        g.at = m?.createdTimestamp ?? Date.now();
        arm(ch.id, g, s.seconds);
    }
    catch (e) {
        games.delete(ch.id);
        (0, chatGames_1.endChatGame)(ch.id);
        throw e;
    }
}
async function typed(m) {
    const g = games.get(m.channelId);
    if (!g || m.author.bot || !m.content || g.done.some(x => x.u === m.author.id))
        return;
    const raw = clean(m.content), same = clean(raw.split(MARK).join('')) === g.text;
    if (!same)
        return;
    const n = Math.round((0, exports.strokes)(g.text) / Math.max(0.5, (m.createdTimestamp - g.at) / 1000) * 60);
    if (raw.includes(MARK) || n > FAST) {
        if (!g.cheat.has(m.author.id)) {
            g.cheat.add(m.author.id);
            await m.reply({ content: '복사한 글은 인정하지 않아요. 직접 써 주세요.', allowedMentions: { repliedUser: false } }).catch(() => { });
        }
        return;
    }
    g.done.push({ u: m.author.id, n });
    if (n > (exports.store.get(g.guildId).best[m.author.id]?.n ?? 0))
        exports.store.update(g.guildId, d => { d.best[m.author.id] = { n, at: m.createdTimestamp }; });
    await m.react(['🥇', '🥈', '🥉'][g.done.length - 1] ?? '✅').catch(() => { });
    if (g.done.length === 1)
        arm(m.channelId, g, TAIL);
    if (g.done.length >= 10)
        await finish(m.channelId);
}
const board = (guildId, k) => Object.entries(exports.store.get(guildId).best).sort((a, b) => b[1].n - a[1].n).slice(0, k);
const data = new discord_js_1.SlashCommandBuilder().setName('타자대결').setDescription('나온 문장을 가장 빨리 쓰는 사람이 이겨요').setDMPermission(false)
    .addSubcommand(s => s.setName('시작').setDescription('이 채널에서 시작해요')).addSubcommand(s => s.setName('순위').setDescription('우리 서버 최고 기록을 봐요')).addSubcommand(s => s.setName('그만').setDescription('하던 대결을 끝내요'))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('포인트와 시간을 정해요 (관리진)'), exports.store.fields));
const command = { data, execute: (i) => (0, kit_1.answer)(i, async () => {
        const sub = i.options.getSubcommand(), a = (0, kit_1.actorOf)(i), g = i.guildId;
        if (sub === '설정') {
            (0, kit_1.needStaff)(a, 'fun');
            return (0, kit_1.settingsReply)(i, 'typing', exports.store);
        }
        if (sub === '그만') {
            await (0, emojiquiz_1.stopChatGame)(i.channelId, a);
            return '그만했어요.';
        }
        if (sub === '순위')
            return { embeds: [(0, kit_1.card)('info', '⌨️ 타자 순위', board(g, 10).map(([u, x], k) => `${k + 1}. <@${u}> **분당 ${x.n}타**`).join('\n') || '아직 기록이 없어요.')], components: (0, dashboardLink_1.withDashboard)([], 'chatplay', g) };
        await startTyping(i.guild, i.channel, i.user.id);
        return '타자 대결을 시작했어요.';
    }) };
const JOIN = {
    every: 5,
    view: g => ({ embeds: [(0, kit_1.card)('pink', '⌨️ 타자 대결', `나온 문장을 가장 빨리, 똑같이 쓴 분이 이겨요. 1등은 **${exports.store.settings(g.id).reward.toLocaleString('ko-KR')} 포인트**를 받아요.`, board(g.id, 1).length ? [['우리 서버 최고 기록', board(g.id, 3).map(([u, x], k) => `${['🥇', '🥈', '🥉'][k]} <@${u}> **분당 ${x.n}타**`).join('\n')]] : [])], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.pbtn)('typing', 'go', '대결 시작하기', '⌨️', 'blue'), (0, kit_1.pbtn)('typing', 'board', '순위 더 보기', '🏆'), (0, kit_1.pbtn)('typing', 'stop', '그만하기', '✋'))], 'chatplay', g.id) }),
    press: { go: i => (0, kit_1.answer)(i, async () => { await startTyping(i.guild, i.channel, i.user.id); return '타자 대결을 시작했어요.'; }), board: i => (0, kit_1.answer)(i, () => (0, kit_1.card)('info', '⌨️ 타자 순위', board(i.guildId, 10).map(([u, x], k) => `${k + 1}. <@${u}> **분당 ${x.n}타**`).join('\n') || '아직 기록이 없어요.')), stop: i => (0, kit_1.answer)(i, async () => { await (0, emojiquiz_1.stopChatGame)(i.channelId, (0, kit_1.actorOf)(i)); return '그만했어요.'; }) },
    placed: (g, ch) => (0, table_1.openGames)(g.id, ch),
};
exports.typing = {
    id: 'typing', store: exports.store, panel: JOIN, commands: [command], isOn: () => null, on: { messageCreate: typed },
    sections: async (c) => {
        const top = board(c.guild.id, 15), s = exports.store.settings(c.guild.id);
        await (0, kit_1.loadPeople)(c.guild, top.map(x => x[0]));
        return [
            { kind: 'intro', text: '나온 문장을 똑같이, 가장 빨리 쓰면 이겨요. 한 사람이 끝내면 10초 뒤에 결과가 나와요.', commands: ['/타자대결 시작', '/타자대결 순위'] },
            { kind: 'bars', title: '우리 서버 최고 기록', empty: '아직 없어요.', items: top.map(([u, x]) => ({ label: (0, kit_1.nameOf)(c.guild, u), value: x.n, text: `분당 ${x.n}타`, mine: u === c.userId })) },
            ...((0, opsShared_1.isStaff)(c.member, 'fun') ? [(0, kit_1.formSection)('설정', exports.store.fields, s, c.guild, { action: 'typing.save' })] : []),
        ];
    },
};
(0, jsonStore_1.onUserDelete)('타자 기록', (guildId, userId) => { if (!exports.store.get(guildId).best[userId])
    return false; exports.store.update(guildId, d => { (0, jsonStore_1.dropKey)(d.best, userId); }); return true; });
