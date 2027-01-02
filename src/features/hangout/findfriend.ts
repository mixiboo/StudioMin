import { ActionRowBuilder, SlashCommandBuilder, StringSelectMenuBuilder, type ChatInputCommandInteraction, type Guild } from 'discord.js';
import { isStaff } from '../../services/opsShared';
import { findProfanity } from '../../services/profanity';
import { withDashboard } from '../../utils/dashboardLink';
import { dropKey, onUserDelete } from '../../utils/jsonStore';
import { F, answer, avatarOf, btn, card, featureStore, fieldViews, loadPeople, modal, nameOf, row, type Command, type Feature, type Item, type Section, pbtn, PanelBody } from '../kit';

// 친구 찾기: 취미와 주로 접속하는 시간을 적어 둔 사람끼리 비슷한 순서로 보여 줘요. 적은 사람만 목록에 나와요.

export const TIMES = { dawn: '새벽', morning: '아침', day: '낮', evening: '저녁', night: '밤', weekend: '주말' } as const;
type Time = keyof typeof TIMES;
const HOBBY_MAX = 8, HOBBY_LEN = 15, INTRO = 100, SHOW = 10;
export interface Card { hobby: string[]; times: Time[]; intro: string; at: number }
export const store = featureStore('findfriend', {}, () => ({ people: {} as Record<string, Card> }));
const key = (h: string) => h.toLowerCase().replace(/\s+/g, '');
const mine = (guildId: string, userId: string): Card | undefined => store.get(guildId).people[userId];
function save(guildId: string, userId: string, patch: { hobby?: unknown; times?: unknown; intro?: unknown }) {
    const old = mine(guildId, userId), raw = patch.hobby === undefined ? old?.hobby ?? [] : (Array.isArray(patch.hobby) ? patch.hobby : String(patch.hobby).split(/[,\n/]/)).map(x => String(x).trim().replace(/\s+/g, ' ')).filter(Boolean);
    const hobby = raw.filter((h, k) => raw.findIndex(x => key(x) === key(h)) === k), intro = patch.intro === undefined ? old?.intro ?? '' : String(patch.intro ?? '').trim().replace(/\s+/g, ' ');
    const times = patch.times === undefined ? old?.times ?? [] : (Object.keys(TIMES) as Time[]).filter(t => Array.isArray(patch.times) && patch.times.includes(t));
    if (!hobby.length) throw new Error('취미를 하나 이상 적어 주세요.'); if (hobby.length > HOBBY_MAX || hobby.some(h => h.length > HOBBY_LEN)) throw new Error(`취미는 ${HOBBY_LEN}자씩 ${HOBBY_MAX}개까지 적을 수 있어요.`); if (intro.length > INTRO) throw new Error(`한마디는 ${INTRO}자까지 적을 수 있어요.`);
    if (findProfanity([...hobby, intro].join(' '), guildId, true)) throw new Error('욕설이 들어 있어요. 다른 말로 써 주세요.');
    const c: Card = { hobby, times, intro, at: Date.now() }; store.update(guildId, d => { d.people[userId] = c; }); return c;
}
const drop = (guildId: string, userId: string) => { if (!mine(guildId, userId)) throw new Error('적어 둔 소개가 없어요.'); store.update(guildId, d => { dropKey(d.people, userId); }); };
/** 겹치는 취미는 2점, 겹치는 시간은 1점이에요. 겹치는 것이 없는 사람은 빼요. */
export function matches(guildId: string, userId: string) {
    const me = mine(guildId, userId); if (!me) return []; const want = new Set(me.hobby.map(key));
    return Object.entries(store.get(guildId).people).filter(([u]) => u !== userId).map(([u, c]) => { const hobby = c.hobby.filter(h => want.has(key(h))), times = c.times.filter(t => me.times.includes(t)); return { u, c, hobby, times, score: hobby.length * 2 + times.length }; }).filter(x => x.score).sort((a, b) => b.score - a.score || b.c.at - a.c.at);
}
const timesText = (t: readonly Time[]) => t.map(x => TIMES[x]).join(', '), why = (m: { hobby: string[]; times: Time[] }) => [m.hobby.length ? `같은 취미 ${m.hobby.join(', ')}` : '', m.times.length ? `같은 시간 ${timesText(m.times)}` : ''].filter(Boolean).join(' · ');
/** 나간 사람은 목록에서 빼요. */
async function here<T extends { u: string }>(guild: Guild, list: T[]) { await loadPeople(guild, list.map(x => x.u)); return list.filter(x => guild.members.cache.has(x.u)); }
const buttons = (guildId: string, has: boolean) => withDashboard([row(btn('findfriend:edit', has ? '내 소개 고치기' : '내 소개 적기', has ? 'gray' : 'blue'), ...(has ? [btn('findfriend:list', '비슷한 친구 보기', 'blue')] : []))], 'hangout', guildId);
async function view(guild: Guild, userId: string) {
    const me = mine(guild.id, userId); if (!me) return { embeds: [card('info', '🤝 친구 찾기', '내 취미와 접속하는 시간을 먼저 적어 주세요. 적어 두면 비슷한 분께 내 소개도 보여요.')], components: buttons(guild.id, false) };
    const list = await here(guild, matches(guild.id, userId).slice(0, 30)); return { embeds: [card('pink', '🤝 나와 비슷한 친구', list.slice(0, SHOW).map(m => `<@${m.u}> ${m.c.intro}\n-# ${why(m)}`).join('\n') || '아직 비슷한 분이 없어요. 취미를 더 적거나 나중에 다시 찾아 보세요.')], components: buttons(guild.id, true) };
}
function myCard(guildId: string, userId: string, say = '') {
    const me = mine(guildId, userId); if (!me) return { embeds: [card('info', '🤝 친구 찾기', '아직 적어 둔 소개가 없어요.')], components: buttons(guildId, false) };
    const pick = new StringSelectMenuBuilder().setCustomId('findfriend:times').setPlaceholder('주로 접속하는 시간을 골라 주세요').setMinValues(0).setMaxValues(Object.keys(TIMES).length).addOptions(Object.entries(TIMES).map(([value, label]) => ({ value, label, default: me.times.includes(value as Time) })));
    return { embeds: [card('ok', '🤝 내 소개', [say, me.intro].filter(Boolean).join('\n\n'), [['취미', me.hobby.join(', ')], ['접속하는 시간', timesText(me.times) || '아래에서 골라 주세요']])], components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(pick), ...buttons(guildId, true)] };
}
const form = (c?: Card) => modal('findfriend:save', '내 소개 적기', [{ id: 'hobby', label: '취미 (쉼표로 나눠 8개까지)', value: c?.hobby.join(', '), max: 140, ph: '예: 발로란트, 영화, 베이킹' }, { id: 'intro', label: '한마디', value: c?.intro, max: INTRO, optional: true, ph: '예: 편하게 말 걸어 주세요' }]);
const data = new SlashCommandBuilder().setName('친구찾기').setDescription('취미와 접속 시간이 비슷한 친구를 찾아요').setDMPermission(false)
    .addSubcommand(s => s.setName('찾기').setDescription('나와 비슷한 친구를 봐요'))
    .addSubcommand(s => s.setName('내소개').setDescription('취미와 접속하는 시간을 적거나 고쳐요'))
    .addSubcommand(s => s.setName('지우기').setDescription('내 소개를 지워서 목록에서 빠져요'));
const command: Command = {
    data, execute: async (i: ChatInputCommandInteraction) => { const sub = i.options.getSubcommand(), g = i.guildId!, u = i.user.id; if (sub === '내소개' && !mine(g, u)) return i.showModal(form()); return answer(i, () => { if (sub === '지우기') { drop(g, u); return '내 소개를 지웠어요. 이제 목록에 나오지 않아요.'; } return sub === '내소개' ? myCard(g, u) : view(i.guild!, u); }); },
};
const FIELDS = { hobby: F.words(HOBBY_MAX, HOBBY_LEN, '취미', { ph: '발로란트\n영화\n베이킹' }), intro: F.text('', INTRO, '한마디', { ph: '예: 편하게 말 걸어 주세요' }), ...Object.fromEntries(Object.entries(TIMES).map(([k, v]) => [k, F.toggle(false, `${v}에 접속해요`)])) };
/** 채널에 올리는 참여 패널 */
const JOIN: PanelBody = {
    view: g => ({ embeds: [card('pink', '🤝 친구 찾기', '취미와 주로 접속하는 시간을 적으면 나와 비슷한 분을 찾아 드려요. 적은 분끼리만 서로 보여요.')], components: withDashboard([row(pbtn('findfriend', 'edit', '내 소개 적기', '✏️', 'blue'), pbtn('findfriend', 'list', '비슷한 친구 보기', '🔎', 'blue'), pbtn('findfriend', 'leave', '내 소개 지우기', '🧹'))], 'hangout', g.id) }),
    press: { edit: i => i.showModal(form(mine(i.guildId, i.user.id))), list: i => answer(i, () => view(i.guild, i.user.id)), leave: i => answer(i, () => { drop(i.guildId, i.user.id); return '내 소개를 지웠어요. 이제 목록에 나오지 않아요.'; }) },
};
export const findfriend: Feature = {
    id: 'findfriend', store, panel: JOIN, commands: [command], isOn: () => null,
    interact: async (i, [what]) => {
        const g = i.guildId, u = i.user.id; if (what === 'edit') return i.showModal(form(mine(g, u))); if (what === 'list') return answer(i, () => view(i.guild, u));
        if (what === 'times') return answer(i, () => { save(g, u, { times: i.values }); return myCard(g, u, '접속하는 시간을 저장했어요.'); }, { update: true });
        if (what === 'save') return answer(i, () => { save(g, u, { hobby: i.fields.getTextInputValue('hobby'), intro: i.fields.getTextInputValue('intro') }); return myCard(g, u, '저장했어요. 비슷한 분께 내 소개가 보여요.'); });
    },
    userActions: { set: c => { save(c.guild.id, c.userId, { hobby: c.b.hobby, intro: c.b.intro, times: Object.keys(TIMES).filter(t => c.b[t] === true) }); }, leave: c => { drop(c.guild.id, c.userId); } },
    actions: { drop: c => { drop(c.guild.id, String(c.b.id ?? '')); } },
    sections: async c => {
        const g = c.guild.id, me = mine(g, c.userId), staff = isStaff(c.member, 'play'), like = (await here(c.guild, matches(g, c.userId).slice(0, 60))), people = staff ? await here(c.guild, Object.entries(store.get(g).people).map(([u, x]) => ({ u, x }))) : [];
        const item = (u: string, x: Card, sub: string, more: Item['buttons'] = []): Item => ({ title: nameOf(c.guild, u), avatar: avatarOf(c.guild, u), sub, text: x.intro || undefined, buttons: more });
        return [
            { kind: 'intro', text: '취미와 접속하는 시간을 적어 두면 비슷한 분을 찾아 드려요. 내 소개는 이 서버 사람에게만 보여요.', commands: ['/친구찾기 찾기', '/친구찾기 내소개'] },
            { kind: 'list', title: '나와 비슷한 친구', grid: true, empty: me ? '아직 비슷한 분이 없어요. 취미를 더 적어 보세요.' : '아래에 내 소개를 먼저 적어 주세요.', items: like.map(m => item(m.u, m.c, why(m), [{ label: '디스코드에서 보기', href: `https://discord.com/users/${m.u}` }])) },
            { kind: 'form', title: me ? '내 소개 고치기' : '내 소개 적기', fields: fieldViews(FIELDS, me ? { hobby: me.hobby, intro: me.intro, ...Object.fromEntries(me.times.map(t => [t, true])) } : {}, c.guild), action: 'findfriend.set', button: '저장하기', ok: '저장했어요' },
            ...(me ? [{ kind: 'note', text: '소개를 지우면 친구 목록에서 바로 빠져요.', buttons: [{ label: '내 소개 지우기', tone: 'danger', action: 'findfriend.leave', confirm: '내 소개를 지울까요?', ok: '지웠어요' }] }] : []),
            ...(staff ? [{ kind: 'list', title: `소개를 적은 멤버 ${people.length}명`, note: '관리진에게만 보여요. 알맞지 않은 소개는 지울 수 있어요.', empty: '아직 없어요.', items: people.map(({ u, x }) => item(u, x, [x.hobby.join(', '), timesText(x.times)].filter(Boolean).join(' · '), [{ label: '지우기', tone: 'danger', action: 'findfriend.drop', data: { id: u }, confirm: '이 소개를 지울까요?', ok: '지웠어요' }])) }] : []),
        ] as Section[];
    },
};
onUserDelete('친구 찾기', (guildId, userId) => { if (!mine(guildId, userId)) return false; store.update(guildId, d => { dropKey(d.people, userId); }); return true; });
