"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.topic = exports.store = void 0;
exports.draw = draw;
const discord_js_1 = require("discord.js");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const kit_1 = require("../kit");
const KINDS = { mix: '모두 섞어서', light: '가벼운 이야기', pick: '둘 중 하나', if: '만약에', deep: '속 깊은 이야기' };
const BASE = {
    light: ['요즘 가장 많이 듣는 노래는 뭐예요?', '오늘 먹은 것 중에 제일 맛있었던 건 뭐예요?', '최근에 산 물건 중에 잘 샀다 싶은 건 뭐예요?', '지금 휴대폰 배경 화면은 뭐예요?', '어릴 때 좋아했던 만화는 뭐예요?', '쉬는 날에 주로 뭘 하면서 보내요?', '요즘 빠져 있는 게임은 뭐예요?', '가장 좋아하는 계절과 그 이유는 뭐예요?', '편의점에 가면 꼭 사는 것은 뭐예요?', '최근에 본 영상 중에 추천하고 싶은 게 있어요?', '내 별명 중에 가장 웃긴 건 뭐예요?', '자기 전에 마지막으로 하는 일은 뭐예요?', '노래방에 가면 꼭 부르는 노래는 뭐예요?', '올해 꼭 해 보고 싶은 일은 뭐예요?', '라면 끓일 때 나만의 비법이 있어요?'],
    pick: ['평생 여름 또는 평생 겨울, 하나만 고른다면요?', '탕수육은 부어 먹기, 찍어 먹기 중에 뭐예요?', '아침형 인간과 저녁형 인간 중에 어느 쪽이에요?', '민트초코, 좋아해요? 싫어해요?', '강아지와 고양이 중에 누구와 살고 싶어요?', '전화와 문자 중에 뭐가 더 편해요?', '산과 바다 중에 어디로 떠날래요?', '짜장면과 짬뽕 중에 하나만 고른다면요?', '영화관에서 보기, 집에서 보기 중에 뭐가 좋아요?', '계획을 세우는 여행과 그냥 떠나는 여행 중에 뭐가 좋아요?', '단 음식과 짠 음식 중에 하나만 먹을 수 있다면요?', '팥 붕어빵과 슈크림 붕어빵 중에 뭐예요?'],
    if: ['만약에 하루 동안 투명 인간이 된다면 뭘 할래요?', '만약에 1억이 생기면 가장 먼저 뭘 할래요?', '만약에 과거로 한 번 갈 수 있다면 언제로 갈래요?', '만약에 동물과 말할 수 있다면 누구에게 말을 걸래요?', '만약에 평생 한 가지 음식만 먹어야 한다면요?', '만약에 무인도에 세 가지만 가져간다면요?', '만약에 게임 속에서 산다면 어느 게임이 좋아요?', '만약에 초능력을 하나 고른다면요?', '만약에 하루가 30시간이라면 남는 시간에 뭘 할래요?', '만약에 내 이야기가 영화가 된다면 제목은 뭐예요?', '만약에 우리 서버에서 여행을 간다면 어디가 좋아요?', '만약에 내일 수업과 일이 모두 없어진다면요?'],
    deep: ['최근에 가장 고마웠던 사람은 누구예요?', '힘들 때 나를 다시 일으키는 것은 뭐예요?', '일 년 전의 나에게 한마디 한다면요?', '들었던 칭찬 중에 오래 기억에 남는 말은 뭐예요?', '요즘 가장 나를 웃게 하는 것은 뭐예요?', '나를 세 낱말로 소개한다면요?', '꼭 이루고 싶은 꿈이 있어요?', '처음 만난 사람에게 어떤 사람으로 보이고 싶어요?', '살면서 가장 용기를 냈던 순간은 언제예요?', '지금까지 들은 조언 중에 가장 도움이 된 말은 뭐예요?'],
};
exports.store = (0, kit_1.featureStore)('topic', {
    enabled: kit_1.F.toggle(false, '조용할 때 먼저 꺼내기', { slash: '켜기' }), channelId: kit_1.F.channel('주제를 꺼낼 채널', { slash: '채널' }),
    quiet: kit_1.F.int(3, 1, 48, '대화가 얼마나 없을 때', { unit: '시간', slash: '시간' }), from: kit_1.F.time('10:00', '꺼내기 시작하는 시각'), to: kit_1.F.time('23:00', '그만 꺼내는 시각'),
    base: kit_1.F.toggle(true, '기본 주제도 함께 쓰기', { slash: '기본주제' }), own: kit_1.F.rows({ t: kit_1.F.text('', 150, '주제', { min: 2 }) }, 100, '우리 서버 주제', { add: '주제 더하기' }),
}, () => ({ chat: 0, last: 0, recent: [] }), { check: s => { if (s.enabled && !s.channelId)
        throw new Error('주제를 꺼낼 채널을 골라주세요.'); if (!s.base && !s.own.length)
        throw new Error('기본 주제를 빼려면 우리 서버 주제를 하나 이상 넣어 주세요.'); }, after: (g, s, b) => { if (s.channelId !== b.channelId)
        exports.store.update(g.id, d => { d.chat = Date.now(); }); } });
const list = (guildId, kind) => { const s = exports.store.settings(guildId); return kind === 'mix' ? [...s.own.map(x => x.t), ...(s.base ? Object.values(BASE).flat() : [])] : BASE[kind]; };
function draw(guildId, kind = 'mix') {
    const all = list(guildId, kind), old = exports.store.get(guildId).recent, fresh = all.filter(x => !old.includes(x)), from = fresh.length ? fresh : all, t = from[Math.floor(Math.random() * from.length)];
    exports.store.touch(guildId, d => { d.recent = [t, ...d.recent.filter(x => x !== t)].slice(0, 30); });
    return t;
}
const isKind = (x) => typeof x === 'string' && Object.prototype.hasOwnProperty.call(KINDS, x);
const view = (guildId, kind, t) => ({ embeds: [(0, kit_1.card)('pink', '💬 오늘의 대화 주제', `## ${t}\n-# ${KINDS[kind]}`)], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)((0, kit_1.btn)(`topic:next:${kind}`, '다른 주제', 'blue', { emoji: '🔀' }))], 'chatplay', guildId), allowedMentions: { parse: [] } });
async function tick(guild, now) {
    const s = exports.store.settings(guild.id), d = exports.store.get(guild.id);
    if (!s.enabled || !d.chat || d.chat <= d.last || now - d.chat < s.quiet * 3600000)
        return;
    const m = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)), at = (0, kit_1.kstMinutes)(now), a = m(s.from), b = m(s.to);
    if (a !== b && (a < b ? at < a || at >= b : at < a && at >= b))
        return;
    const ch = (0, opsShared_1.textChannelOf)(guild, s.channelId);
    if (!ch)
        return;
    exports.store.update(guild.id, x => { x.last = now; });
    await ch.send(view(guild.id, 'mix', draw(guild.id)));
}
const data = new discord_js_1.SlashCommandBuilder().setName('대화주제').setDescription('할 말이 없을 때 꺼낼 질문을 뽑아요').setDMPermission(false)
    .addSubcommand(s => s.setName('뽑기').setDescription('이 채널에 주제를 하나 올려요').addStringOption(o => o.setName('종류').setDescription('비우면 모두 섞어요').addChoices(...Object.entries(KINDS).map(([value, name]) => ({ name, value })))))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('조용할 때 봇이 먼저 꺼내게 해요 (관리진)'), exports.store.fields));
const command = { data, execute: (i) => { const set = i.options.getSubcommand() === '설정', k = i.options.getString('종류'), kind = isKind(k) ? k : 'mix'; return (0, kit_1.answer)(i, () => { if (set) {
        (0, kit_1.needStaff)((0, kit_1.actorOf)(i), 'fun');
        return (0, kit_1.settingsReply)(i, 'topic', exports.store);
    } return view(i.guildId, kind, draw(i.guildId, kind)); }, { public: !set }); } };
const JOIN = {
    view: g => ({ embeds: [(0, kit_1.card)('pink', '💬 대화 주제 뽑기', '할 말이 떠오르지 않을 때 눌러 보세요. 이 채널에 질문을 하나 꺼내 드려요.')], components: (0, dashboardLink_1.withDashboard)([(0, kit_1.row)(...Object.keys(KINDS).map(k => (0, kit_1.pbtn)('topic', `go:${k}`, k === 'mix' ? '아무거나 뽑기' : KINDS[k], ({ mix: '🎲', light: '☁️', pick: '⚖️', if: '💭', deep: '🌙' })[k], k === 'mix' ? 'blue' : 'gray')))], 'chatplay', g.id) }),
    press: { go: (i, [k]) => (0, kit_1.answer)(i, () => { (0, kit_1.slowly)(i, 'topic'); const kind = isKind(k) ? k : 'mix'; return view(i.guildId, kind, draw(i.guildId, kind)); }, { public: true }) },
};
exports.topic = {
    id: 'topic', store: exports.store, panel: JOIN, commands: [command],
    on: { messageCreate: (m) => { if (m.guild && !m.author.bot && exports.store.settings(m.guild.id).channelId === m.channelId)
            exports.store.touch(m.guild.id, d => { d.chat = m.createdTimestamp; }); } },
    interact: (i, [, k]) => (0, kit_1.answer)(i, () => view(i.guildId, isKind(k) ? k : 'mix', draw(i.guildId, isKind(k) ? k : 'mix')), { update: true }),
    tick: (client, now) => (0, kit_1.paused)('topic') ? undefined : (0, kit_1.eachGuild)(exports.store, 'member', client, g => tick(g, now)), flush: exports.store.flush,
    userActions: { draw: c => ({ toast: draw(c.guild.id) }) },
    sections: c => {
        const s = exports.store.settings(c.guild.id), staff = (0, opsShared_1.isStaff)(c.member, 'fun');
        return [
            { kind: 'intro', on: s.enabled, text: '할 말이 없을 때 가볍게 꺼낼 질문을 뽑아요. 켜 두면 채널이 조용할 때 봇이 먼저 하나 꺼내요.', commands: ['/대화주제 뽑기'], warn: staff && s.enabled ? (0, kit_1.missingPerms)(c.guild, 'SendMessages', 'EmbedLinks') : [] },
            { kind: 'note', title: '주제 하나 미리 보기', text: list(c.guild.id, 'mix')[Math.floor(Math.random() * list(c.guild.id, 'mix').length)], buttons: [{ label: '다른 주제', action: 'topic.draw' }] },
            ...(staff ? [(0, kit_1.formSection)('설정', exports.store.fields, s, c.guild, { action: 'topic.save' })] : []),
        ];
    },
};
