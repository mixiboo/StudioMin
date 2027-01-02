import { ActionRowBuilder, SlashCommandBuilder, StringSelectMenuBuilder, type ChatInputCommandInteraction, type Guild } from 'discord.js';
import { isStaff } from '../../services/opsShared';
import { findProfanity } from '../../services/profanity';
import { withDashboard } from '../../utils/dashboardLink';
import { nobody, onUserDelete, shortId } from '../../utils/jsonStore';
import { F, actorOf, answer, btn, card, featureStore, fieldViews, kstText, loadPeople, nameOf, needStaff, row, type Command, type Feature, type Item, type Section, modal, pbtn, panelId, slowly, PanelBody } from '../kit';

// 같이 볼 영화 목록: 보고 싶은 작품을 모으고, '보고 싶어요'가 많을수록 잘 나오게 하나를 뽑아요.

const MAX = 100, MINE = 10, SEEN = 50;
const KINDS = { movie: '🎬 영화', drama: '📺 드라마', anime: '🎞️ 애니', show: '🎤 예능' };
type Kind = keyof typeof KINDS;
export interface Work { id: string; title: string; kind: Kind; by: string; at: number; want: string[] }
interface Data { list: Work[]; seen: { id: string; title: string; kind: Kind; by: string; at: number }[]; /** 마지막으로 뽑은 것 */ pick: { id: string; by: string } | null }
export const store = featureStore('movies', {}, (): Data => ({ list: [], seen: [], pick: null }));
const find = (guildId: string, id: unknown) => { const w = store.get(guildId).list.find(x => x.id === id); if (!w) throw new Error('이미 봤거나 목록에서 뺀 작품이에요.'); return w; };
const kindOf = (k: unknown) => Object.prototype.hasOwnProperty.call(KINDS, String(k)) ? k as Kind : null;
const ranked = (guildId: string) => [...store.get(guildId).list].sort((a, b) => b.want.length - a.want.length || a.at - b.at);
function add(guildId: string, userId: string, raw: unknown, kind: unknown) {
    const title = String(raw ?? '').trim().replace(/\s+/g, ' '); if (!title || title.length > 60) throw new Error('제목은 1~60자로 적어 주세요.'); if (findProfanity(title, guildId, true)) throw new Error('욕설이 들어 있어요. 다른 말로 써 주세요.');
    const w: Work = { id: shortId(), title, kind: kindOf(kind) ?? 'movie', by: userId, at: Date.now(), want: [userId] }, key = (s: string) => s.toLowerCase().replace(/\s/g, '');
    store.update(guildId, d => { if (d.list.some(x => key(x.title) === key(title))) throw new Error('이미 목록에 있는 작품이에요.'); if (d.list.length >= MAX) throw new Error(`목록은 ${MAX}개까지 담을 수 있어요.`); if (d.list.filter(x => x.by === userId).length >= MINE) throw new Error(`한 사람이 ${MINE}개까지 담을 수 있어요. 본 작품은 '봤어요'를 눌러 주세요.`); d.list.push(w); }); return w;
}
function want(guildId: string, userId: string, id: unknown) { find(guildId, id); return store.update(guildId, d => { const w = d.list.find(x => x.id === id)!, on = !w.want.includes(userId); w.want = on ? [...w.want, userId] : w.want.filter(u => u !== userId); return on; }); }
/** 보고 싶은 사람이 많을수록 잘 나와요(사람 수 + 1만큼). 방금 뽑은 것은 다른 작품이 있으면 빼요. */
export function draw(guildId: string, userId: string, kind: Kind | null = null, rng: () => number = Math.random) {
    const d = store.get(guildId), all = d.list.filter(x => !kind || x.kind === kind), list = all.length > 1 ? all.filter(x => x.id !== d.pick?.id) : all; if (!list.length) throw new Error('뽑을 작품이 없어요. 먼저 목록에 담아 주세요.');
    let r = rng() * list.reduce((n, x) => n + x.want.length + 1, 0), w = list[list.length - 1]; for (const x of list) if ((r -= x.want.length + 1) < 0) { w = x; break; } store.update(guildId, x => { x.pick = { id: w.id, by: userId }; }); return w;
}
type Who = ReturnType<typeof actorOf>;
/** 담은 사람, 뽑은 사람, 관리진만 목록에서 옮길 수 있어요. */
function mayMove(guildId: string, a: Who, w: Work) { const p = store.get(guildId).pick; if (w.by !== a.id && !(p?.id === w.id && p.by === a.id)) needStaff(a, 'play'); }
function saw(guildId: string, a: Who, id: unknown) { const w = find(guildId, id); mayMove(guildId, a, w); store.update(guildId, d => { d.list = d.list.filter(x => x.id !== id); d.seen = [{ id: w.id, title: w.title, kind: w.kind, by: w.by, at: Date.now() }, ...d.seen].slice(0, SEEN); if (d.pick?.id === id) d.pick = null; }); return w; }
function drop(guildId: string, a: Who, id: unknown) { const w = find(guildId, id); if (w.by !== a.id) needStaff(a, 'play'); store.update(guildId, d => { d.list = d.list.filter(x => x.id !== id); if (d.pick?.id === id) d.pick = null; }); return w; }
const listView = (g: Guild) => { const list = ranked(g.id), rest = list.length - 20; return { embeds: [card('info', '🎬 같이 볼 작품', list.slice(0, 20).map(w => `${KINDS[w.kind].split(' ')[0]} **${w.title}** · 보고 싶어요 ${w.want.length}명`).join('\n') + (rest > 0 ? `\n-# ${rest}개는 대시보드에서 볼 수 있어요.` : '') || '아직 비어 있어요. `/영화목록 담기`로 담아 주세요.')], components: withDashboard([], 'hangout', g.id) }; };
const pickView = (guildId: string, w: Work, kind: Kind | null) => ({ embeds: [card('pink', '🍿 오늘은 이걸 봐요', `## ${w.title}\n${KINDS[w.kind]} · 보고 싶어요 ${w.want.length}명`)], components: withDashboard([row(btn(`movies:want:${w.id}`, '나도 볼래요', 'green'), btn(`movies:again:${kind ?? 'all'}`, '다시 뽑기'), btn(`movies:saw:${w.id}`, '다 봤어요'))], 'hangout', guildId) });
const data = new SlashCommandBuilder().setName('영화목록').setDescription('같이 볼 영화나 드라마를 모으고 하나를 뽑아요').setDMPermission(false)
    .addSubcommand(s => s.setName('보기').setDescription('모아 둔 작품을 봐요'))
    .addSubcommand(s => s.setName('담기').setDescription('보고 싶은 작품을 담아요').addStringOption(o => o.setName('제목').setDescription('작품 이름').setRequired(true).setMaxLength(60)).addStringOption(o => o.setName('종류').setDescription('비우면 영화').addChoices(...Object.entries(KINDS).map(([value, name]) => ({ name, value })))))
    .addSubcommand(s => s.setName('뽑기').setDescription('오늘 볼 작품을 하나 뽑아서 채널에 올려요').addStringOption(o => o.setName('종류').setDescription('비우면 모두에서 뽑아요').addChoices(...Object.entries(KINDS).map(([value, name]) => ({ name, value })))))
    .addSubcommand(s => s.setName('빼기').setDescription('내가 담은 작품을 빼요').addStringOption(o => o.setName('작품').setDescription('뺄 작품').setRequired(true).setAutocomplete(true)));
const command: Command = {
    data, autocomplete: async i => { const q = String(i.options.getFocused()), all = isStaff(i.member, 'play'); await i.respond(ranked(i.guildId).filter(w => (all || w.by === i.user.id) && w.title.includes(q)).slice(0, 25).map(w => ({ name: w.title, value: w.id }))); },
    execute: (i: ChatInputCommandInteraction) => { const sub = i.options.getSubcommand(), g = i.guildId!; return answer(i, () => {
        if (sub === '보기') return listView(i.guild!); if (sub === '담기') return `**${add(g, i.user.id, i.options.getString('제목', true), i.options.getString('종류')).title}**을(를) 담았어요.`; if (sub === '빼기') return `**${drop(g, actorOf(i as any), i.options.getString('작품', true)).title}**을(를) 뺐어요.`;
        const kind = kindOf(i.options.getString('종류')); return pickView(g, draw(g, i.user.id, kind), kind);
    }, { public: sub === '뽑기' }); },
};
const NEW = { title: F.text('', 60, '작품 이름', { min: 1 }), kind: F.select<Kind>('movie', KINDS, '종류') };
/** 채널에 올리는 참여 패널 */
const JOIN: PanelBody = {
    view: g => ({ embeds: listView(g).embeds.map(e => store.get(g.id).list.length ? e : card('info', '🎬 같이 볼 작품', '아직 비어 있어요. 보고 싶은 작품을 담아 주세요.')), components: withDashboard([row(pbtn('movies', 'add', '작품 담기', '➕', 'blue'), ...(store.get(g.id).list.length ? [pbtn('movies', 'pick', '나도 볼래요', '🙋'), pbtn('movies', 'draw', '오늘 볼 것 뽑기', '🍿', 'green')] : []))], 'hangout', g.id) }),
    press: {
        add: i => i.showModal(modal(panelId('movies', 'save'), '보고 싶은 작품 담기', [{ id: 't', label: '작품 이름', max: 60 }])),
        save: i => answer(i, () => { const w = add(i.guildId, i.user.id, i.fields.getTextInputValue('t'), 'movie'); return { content: `**${w.title}**을(를) 담았어요. 영화가 아니면 종류를 골라 주세요.`, components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(new StringSelectMenuBuilder().setCustomId(panelId('movies', `kind:${w.id}`)).setPlaceholder('종류').addOptions(Object.entries(KINDS).map(([value, label]) => ({ value, label, default: value === 'movie' }))))] }; }),
        kind: (i, [id]) => answer(i, () => { const w = find(i.guildId, id), k = kindOf(i.values[0]); if (w.by !== i.user.id) throw new Error('내가 담은 작품만 바꿀 수 있어요.'); if (k) store.update(i.guildId, d => { d.list.find(x => x.id === id)!.kind = k; }); return { content: `**${w.title}**을(를) ${k ? KINDS[k] : ''} 목록에 담았어요.`, components: [] }; }, { update: true }),
        pick: i => answer(i, () => { const list = ranked(i.guildId).slice(0, 25); if (!list.length) throw new Error('아직 담은 작품이 없어요.'); return { content: '같이 보고 싶은 작품을 골라 주세요. 이미 고른 작품을 다시 고르면 빠져요.', components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(new StringSelectMenuBuilder().setCustomId(panelId('movies', 'want')).setPlaceholder('작품 고르기').addOptions(list.map(w => ({ value: w.id, label: w.title, description: `${w.want.includes(i.user.id) ? '내가 고른 작품 · ' : ''}보고 싶어요 ${w.want.length}명` }))))] }; }),
        want: i => answer(i, () => { const w = find(i.guildId, i.values[0]); return { content: want(i.guildId, i.user.id, w.id) ? `**${w.title}** 보고 싶어요에 더했어요.` : `**${w.title}** 보고 싶어요를 뺐어요.`, components: [] }; }, { update: true }),
        draw: i => answer(i, () => { slowly(i, 'movies'); return pickView(i.guildId, draw(i.guildId, i.user.id), null); }, { public: true }),
    },
};
export const movies: Feature = {
    id: 'movies', store, panel: JOIN, commands: [command], isOn: () => null,
    interact: (i, [what, id]) => {
        const g = i.guildId; if (what === 'want') return answer(i, () => want(g, i.user.id, id) ? '보고 싶어요에 더했어요.' : '보고 싶어요를 뺐어요.');
        if (what === 'saw') return answer(i, () => { const w = saw(g, actorOf(i), id); return { embeds: [card('ok', '🍿 다 봤어요', `**${w.title}**을(를) 본 작품으로 옮겼어요.`)], components: withDashboard([], 'hangout', g) }; }, { update: true });
        return answer(i, () => { const p = store.get(g).pick; if (p && p.by !== i.user.id) needStaff(actorOf(i), 'play'); const k = kindOf(id); return pickView(g, draw(g, i.user.id, k), k); }, { update: true });
    },
    userActions: {
        add: c => { add(c.guild.id, c.userId, c.b.title, c.b.kind); }, want: c => ({ toast: want(c.guild.id, c.userId, c.b.id) ? '보고 싶어요에 더했어요.' : '보고 싶어요를 뺐어요.' }), saw: c => { saw(c.guild.id, actorOf(c), c.b.id); }, drop: c => { drop(c.guild.id, actorOf(c), c.b.id); },
        draw: c => { const w = draw(c.guild.id, c.userId, kindOf(c.b.kind)); return { title: '오늘은 이걸 봐요', show: [{ kind: 'note', title: w.title, text: `${KINDS[w.kind]} · 보고 싶어요 ${w.want.length}명` }] }; },
    },
    sections: async c => {
        const g = c.guild.id, d = store.get(g), staff = isStaff(c.member, 'play'); await loadPeople(c.guild, [...d.list, ...d.seen].map(x => x.by)); const last = d.pick && d.list.find(x => x.id === d.pick!.id);
        return [
            { kind: 'intro', text: "보고 싶은 작품을 모아 두고 하나를 뽑아요. '보고 싶어요'가 많을수록 잘 나와요.", commands: ['/영화목록 담기', '/영화목록 뽑기'], buttons: d.list.length ? [{ label: '하나 뽑기', tone: 'primary', action: 'movies.draw' }] : [] },
            ...(last ? [{ kind: 'note', title: '마지막으로 뽑은 작품', text: last.title }] : []),
            { kind: 'list', title: `같이 볼 작품 ${d.list.length}개`, grid: true, empty: '아직 비어 있어요.', items: ranked(g).map((w): Item => { const on = w.want.includes(c.userId), own = w.by === c.userId || staff; return { title: w.title, sub: `${KINDS[w.kind]} · ${nameOf(c.guild, w.by)}`, badge: `보고 싶어요 ${w.want.length}명`, tone: on ? 'ok' : 'off', buttons: [{ label: on ? '안 볼래요' : '나도 볼래요', action: 'movies.want', data: { id: w.id } }, ...(own || (last?.id === w.id && d.pick!.by === c.userId) ? [{ label: '다 봤어요', action: 'movies.saw', data: { id: w.id }, ok: '본 작품으로 옮겼어요' }] : []), ...(own ? [{ label: '빼기', tone: 'danger' as const, action: 'movies.drop', data: { id: w.id }, confirm: '목록에서 뺄까요?', ok: '뺐어요' }] : [])] }; }) },
            { kind: 'form', title: '작품 담기', fields: fieldViews(NEW, {}, c.guild), action: 'movies.add', button: '담기', ok: '담았어요', fresh: true },
            { kind: 'list', title: '같이 본 작품', empty: '아직 없어요.', items: d.seen.map((x): Item => ({ title: x.title, sub: `${KINDS[x.kind]} · ${kstText(x.at)}` })) },
        ] as Section[];
    },
};
onUserDelete('같이 볼 영화 목록', (guildId, userId) => {
    const d = store.get(guildId); if (!(d.pick?.by === userId || d.seen.some(x => x.by === userId) || d.list.some(x => x.by === userId || x.want.includes(userId)))) return false; const by = <T extends { by: string }>(x: T): T => x.by === userId ? { ...x, by: nobody() } : x;
    store.update(guildId, x => { x.list = x.list.map(w => ({ ...by(w), want: w.want.filter(u => u !== userId) })); x.seen = x.seen.map(by); if (x.pick) x.pick = by(x.pick); }); return true;
});
