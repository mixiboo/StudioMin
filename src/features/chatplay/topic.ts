import { SlashCommandBuilder, type ChatInputCommandInteraction, type Guild, type Message } from 'discord.js';
import { isStaff, textChannelOf } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { F, actorOf, addOptions, answer, btn, card, eachGuild, featureStore, formSection, kstMinutes, missingPerms, needStaff, paused, row, settingsReply, type Command, type Feature, type Section, pbtn, slowly, PanelBody } from '../kit';

// 대화 주제 뽑기: 할 말이 없을 때 가볍게 꺼낼 질문을 뽑아요. 켜 두면 채널이 조용할 때 봇이 먼저 하나 꺼내요.

type Kind = 'mix' | 'light' | 'pick' | 'if' | 'deep';
const KINDS: Record<Kind, string> = { mix: '모두 섞어서', light: '가벼운 이야기', pick: '둘 중 하나', if: '만약에', deep: '속 깊은 이야기' };
const BASE: Record<Exclude<Kind, 'mix'>, string[]> = {
    light: ['요즘 가장 많이 듣는 노래는 뭐예요?', '오늘 먹은 것 중에 제일 맛있었던 건 뭐예요?', '최근에 산 물건 중에 잘 샀다 싶은 건 뭐예요?', '지금 휴대폰 배경 화면은 뭐예요?', '어릴 때 좋아했던 만화는 뭐예요?', '쉬는 날에 주로 뭘 하면서 보내요?', '요즘 빠져 있는 게임은 뭐예요?', '가장 좋아하는 계절과 그 이유는 뭐예요?', '편의점에 가면 꼭 사는 것은 뭐예요?', '최근에 본 영상 중에 추천하고 싶은 게 있어요?', '내 별명 중에 가장 웃긴 건 뭐예요?', '자기 전에 마지막으로 하는 일은 뭐예요?', '노래방에 가면 꼭 부르는 노래는 뭐예요?', '올해 꼭 해 보고 싶은 일은 뭐예요?', '라면 끓일 때 나만의 비법이 있어요?'],
    pick: ['평생 여름 또는 평생 겨울, 하나만 고른다면요?', '탕수육은 부어 먹기, 찍어 먹기 중에 뭐예요?', '아침형 인간과 저녁형 인간 중에 어느 쪽이에요?', '민트초코, 좋아해요? 싫어해요?', '강아지와 고양이 중에 누구와 살고 싶어요?', '전화와 문자 중에 뭐가 더 편해요?', '산과 바다 중에 어디로 떠날래요?', '짜장면과 짬뽕 중에 하나만 고른다면요?', '영화관에서 보기, 집에서 보기 중에 뭐가 좋아요?', '계획을 세우는 여행과 그냥 떠나는 여행 중에 뭐가 좋아요?', '단 음식과 짠 음식 중에 하나만 먹을 수 있다면요?', '팥 붕어빵과 슈크림 붕어빵 중에 뭐예요?'],
    if: ['만약에 하루 동안 투명 인간이 된다면 뭘 할래요?', '만약에 1억이 생기면 가장 먼저 뭘 할래요?', '만약에 과거로 한 번 갈 수 있다면 언제로 갈래요?', '만약에 동물과 말할 수 있다면 누구에게 말을 걸래요?', '만약에 평생 한 가지 음식만 먹어야 한다면요?', '만약에 무인도에 세 가지만 가져간다면요?', '만약에 게임 속에서 산다면 어느 게임이 좋아요?', '만약에 초능력을 하나 고른다면요?', '만약에 하루가 30시간이라면 남는 시간에 뭘 할래요?', '만약에 내 이야기가 영화가 된다면 제목은 뭐예요?', '만약에 우리 서버에서 여행을 간다면 어디가 좋아요?', '만약에 내일 수업과 일이 모두 없어진다면요?'],
    deep: ['최근에 가장 고마웠던 사람은 누구예요?', '힘들 때 나를 다시 일으키는 것은 뭐예요?', '일 년 전의 나에게 한마디 한다면요?', '들었던 칭찬 중에 오래 기억에 남는 말은 뭐예요?', '요즘 가장 나를 웃게 하는 것은 뭐예요?', '나를 세 낱말로 소개한다면요?', '꼭 이루고 싶은 꿈이 있어요?', '처음 만난 사람에게 어떤 사람으로 보이고 싶어요?', '살면서 가장 용기를 냈던 순간은 언제예요?', '지금까지 들은 조언 중에 가장 도움이 된 말은 뭐예요?'],
};
export const store = featureStore('topic', {
    enabled: F.toggle(false, '조용할 때 먼저 꺼내기', { slash: '켜기' }), channelId: F.channel('주제를 꺼낼 채널', { slash: '채널' }),
    quiet: F.int(3, 1, 48, '대화가 얼마나 없을 때', { unit: '시간', slash: '시간' }), from: F.time('10:00', '꺼내기 시작하는 시각'), to: F.time('23:00', '그만 꺼내는 시각'),
    base: F.toggle(true, '기본 주제도 함께 쓰기', { slash: '기본주제' }), own: F.rows({ t: F.text('', 150, '주제', { min: 2 }) }, 100, '우리 서버 주제', { add: '주제 더하기' }),
}, () => ({ /** 그 채널에서 마지막으로 말한 시각 */ chat: 0, /** 마지막으로 먼저 꺼낸 시각 */ last: 0, recent: [] as string[] }), { check: s => { if (s.enabled && !s.channelId) throw new Error('주제를 꺼낼 채널을 골라주세요.'); if (!s.base && !s.own.length) throw new Error('기본 주제를 빼려면 우리 서버 주제를 하나 이상 넣어 주세요.'); }, after: (g, s, b) => { if (s.channelId !== b.channelId) store.update(g.id, d => { d.chat = Date.now(); }); } });
const list = (guildId: string, kind: Kind) => { const s = store.settings(guildId); return kind === 'mix' ? [...s.own.map(x => x.t), ...(s.base ? Object.values(BASE).flat() : [])] : BASE[kind]; };
/** 최근에 나온 주제는 피해서 골라요. */
export function draw(guildId: string, kind: Kind = 'mix') {
    const all = list(guildId, kind), old = store.get(guildId).recent, fresh = all.filter(x => !old.includes(x)), from = fresh.length ? fresh : all, t = from[Math.floor(Math.random() * from.length)];
    store.touch(guildId, d => { d.recent = [t, ...d.recent.filter(x => x !== t)].slice(0, 30); }); return t;
}
const isKind = (x: unknown): x is Kind => typeof x === 'string' && Object.prototype.hasOwnProperty.call(KINDS, x);
const view = (guildId: string, kind: Kind, t: string) => ({ embeds: [card('pink', '💬 오늘의 대화 주제', `## ${t}\n-# ${KINDS[kind]}`)], components: withDashboard([row(btn(`topic:next:${kind}`, '다른 주제', 'blue', { emoji: '🔀' }))], 'chatplay', guildId), allowedMentions: { parse: [] } });
async function tick(guild: Guild, now: number) {
    const s = store.settings(guild.id), d = store.get(guild.id); if (!s.enabled || !d.chat || d.chat <= d.last || now - d.chat < s.quiet * 3_600_000) return; const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)), at = kstMinutes(now), a = m(s.from), b = m(s.to); if (a !== b && (a < b ? at < a || at >= b : at < a && at >= b)) return;
    const ch = textChannelOf(guild, s.channelId); if (!ch) return; store.update(guild.id, x => { x.last = now; }); await ch.send(view(guild.id, 'mix', draw(guild.id)) as any);
}
const data = new SlashCommandBuilder().setName('대화주제').setDescription('할 말이 없을 때 꺼낼 질문을 뽑아요').setDMPermission(false)
    .addSubcommand(s => s.setName('뽑기').setDescription('이 채널에 주제를 하나 올려요').addStringOption(o => o.setName('종류').setDescription('비우면 모두 섞어요').addChoices(...Object.entries(KINDS).map(([value, name]) => ({ name, value })))))
    .addSubcommand(s => addOptions(s.setName('설정').setDescription('조용할 때 봇이 먼저 꺼내게 해요 (관리진)'), store.fields));
const command: Command = { data, execute: (i: ChatInputCommandInteraction) => { const set = i.options.getSubcommand() === '설정', k = i.options.getString('종류'), kind = isKind(k) ? k : 'mix'; return answer(i, () => { if (set) { needStaff(actorOf(i as any), 'fun'); return settingsReply(i, 'topic', store); } return view(i.guildId!, kind, draw(i.guildId!, kind)); }, { public: !set }); } };
/** 채널에 올리는 참여 패널 */
const JOIN: PanelBody = {
    view: g => ({ embeds: [card('pink', '💬 대화 주제 뽑기', '할 말이 떠오르지 않을 때 눌러 보세요. 이 채널에 질문을 하나 꺼내 드려요.')], components: withDashboard([row(...(Object.keys(KINDS) as Kind[]).map(k => pbtn('topic', `go:${k}`, k === 'mix' ? '아무거나 뽑기' : KINDS[k], ({ mix: '🎲', light: '☁️', pick: '⚖️', if: '💭', deep: '🌙' })[k], k === 'mix' ? 'blue' : 'gray')))], 'chatplay', g.id) }),
    press: { go: (i, [k]) => answer(i, () => { slowly(i, 'topic'); const kind = isKind(k) ? k : 'mix'; return view(i.guildId, kind, draw(i.guildId, kind)); }, { public: true }) },
};
export const topic: Feature = {
    id: 'topic', store, panel: JOIN, commands: [command],
    on: { messageCreate: (m: Message) => { if (m.guild && !m.author.bot && store.settings(m.guild.id).channelId === m.channelId) store.touch(m.guild.id, d => { d.chat = m.createdTimestamp; }); } },
    interact: (i, [, k]) => answer(i, () => view(i.guildId, isKind(k) ? k : 'mix', draw(i.guildId, isKind(k) ? k : 'mix')), { update: true }),
    tick: (client, now) => paused('topic') ? undefined : eachGuild(store, 'member', client, g => tick(g, now)), flush: store.flush,
    userActions: { draw: c => ({ toast: draw(c.guild.id) }) },
    sections: c => { const s = store.settings(c.guild.id), staff = isStaff(c.member, 'fun'); return [
        { kind: 'intro', on: s.enabled, text: '할 말이 없을 때 가볍게 꺼낼 질문을 뽑아요. 켜 두면 채널이 조용할 때 봇이 먼저 하나 꺼내요.', commands: ['/대화주제 뽑기'], warn: staff && s.enabled ? missingPerms(c.guild, 'SendMessages', 'EmbedLinks') : [] },
        { kind: 'note', title: '주제 하나 미리 보기', text: list(c.guild.id, 'mix')[Math.floor(Math.random() * list(c.guild.id, 'mix').length)], buttons: [{ label: '다른 주제', action: 'topic.draw' }] },
        ...(staff ? [formSection('설정', store.fields, s, c.guild, { action: 'topic.save' })] : []),
    ] as Section[]; },
};
