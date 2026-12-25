import { ActionRowBuilder, SlashCommandBuilder, StringSelectMenuBuilder, type ChatInputCommandInteraction, type Guild } from 'discord.js';
import { managerGuild, textChannelOf, type Actor } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { shortId, nobody, onUserDelete, type PostRef } from '../../utils/jsonStore';
import { josa } from '../../utils/josa';
import { F, actorOf, addOptions, answer, avatarOf, btn, card, featureStore, fieldViews, formSection, kstText, loadPeople, minutesLabel, missingPerms, modal, nameOf, needStaff, row, settingsReply, type Command, type Feature, type Item, type Section, type Tone } from '../kit';

// 33. 건의함: 건의마다 찬반 투표를 붙이고, 검토 중인지 채택됐는지 카드에 보여 줘요. 한 사람이 한 표예요.

const STATUS = { open: '투표 중', review: '검토 중', accepted: '채택', done: '완료', rejected: '보류' } as const;
type Status = keyof typeof STATUS;
const MARK: Record<Status, string> = { open: '🗳️', review: '🔎', accepted: '✅', done: '🎉', rejected: '📁' }, TONE: Record<Status, Tone> = { open: 'info', review: 'blue', accepted: 'ok', done: 'pink', rejected: 'warn' };
interface Sug { id: string; n: number; userId: string; title: string; text: string; at: number; anon: boolean; channelId: string; msgId: string; up: string[]; down: string[]; status: Status; reply?: string; by?: string; setAt?: number }
export const store = featureStore('suggest', {
    enabled: F.toggle(false, '건의함 사용', { slash: '켜기' }),
    channelId: F.channel('건의가 올라올 채널', { slash: '채널' }),
    thread: F.toggle(true, '건의마다 이야기할 스레드 만들기', { slash: '스레드' }),
    anon: F.toggle(false, '이름을 숨기고 건의할 수 있게 하기', { slash: '이름숨기기', hint: '카드에는 이름이 없고, 관리진은 대시보드에서 볼 수 있어요' }),
    wait: F.int(10, 0, 1440, '다음 건의까지 기다릴 시간', { unit: '분', slash: '간격' }),
    dm: F.toggle(false, '상태가 바뀌면 건의한 사람에게 DM으로 알리기'),
}, () => ({ items: [] as Sug[], next: 1 }), { check: (next, guild) => { if (next.enabled && !guild.channels.cache.has(next.channelId)) throw new Error('건의가 올라올 채널을 골라주세요.'); } });
const find = (guildId: string, id: unknown) => { const s = store.get(guildId).items.find(x => x.id === id); if (!s) throw new Error('건의를 찾지 못했어요. 오래된 건의일 수 있어요.'); return s; };
const voting = (s: Sug) => s.status === 'open' || s.status === 'review';
function view(guildId: string, s: Sug) {
    const total = s.up.length + s.down.length, pct = total ? Math.round(s.up.length / total * 100) : 0, bar = total ? `${'🟩'.repeat(Math.round(pct / 10))}${'⬜'.repeat(10 - Math.round(pct / 10))} 찬성 ${pct}%` : '아직 아무도 투표하지 않았어요.';
    const e = card(TONE[s.status], `#${s.n} ${s.title}`, `${s.text}\n\n${bar}`, [['상태', `${MARK[s.status]} ${STATUS[s.status]}`, true], ['건의한 사람', s.anon ? '이름 숨김' : `<@${s.userId}>`, true], ...(s.reply ? [['관리진 답변', s.reply] as [string, string]] : [])]).setTimestamp(s.at);
    return { embeds: [e], components: withDashboard([row(btn(`suggest:up:${s.id}`, `찬성 ${s.up.length}`, 'green', { emoji: '👍', off: !voting(s) }), btn(`suggest:down:${s.id}`, `반대 ${s.down.length}`, 'red', { emoji: '👎', off: !voting(s) }), btn('suggest:new', '나도 건의하기', 'gray', { emoji: '✏️' }), btn(`suggest:state:${s.id}`, '상태 바꾸기', 'gray', { emoji: '🛠️' }))], 'support', guildId), allowedMentions: { parse: [] as never[] } };
}
const panel = (guildId: string) => ({ embeds: [card('info', '🗳️ 건의함', '서버에 바라는 점을 적어 주세요. 올라온 건의에는 모두가 찬성과 반대로 투표할 수 있고, 어떻게 됐는지도 카드에 보여 드려요.')], components: withDashboard([row(btn('suggest:new', '건의하기', 'blue', { emoji: '✏️' }), ...(store.settings(guildId).anon ? [btn('suggest:anon', '이름 숨기고 건의하기', 'gray', { emoji: '🙈' })] : []))], 'support', guildId) });
/** 지금 건의해도 되는지 봐요. */
function ready(guildId: string, userId: string, anon: boolean) {
    const s = store.settings(guildId); if (!s.enabled) throw new Error('건의함을 아직 켜지 않았어요.'); if (anon && !s.anon) throw new Error('이름을 숨기는 건의는 꺼져 있어요.');
    const mine = store.get(guildId).items.find(x => x.userId === userId), left = mine ? mine.at + s.wait * 60_000 - Date.now() : 0;
    if (left > 0) throw new Error(`다음 건의는 ${minutesLabel(Math.ceil(left / 60_000))} 뒤에 올릴 수 있어요.`);
}
async function send(g: Guild, userId: string, anon: boolean, title: string, text: string) {
    const guild = managerGuild(g); ready(guild.id, userId, anon); const s = store.settings(guild.id), ch = textChannelOf(guild, s.channelId); if (!ch) throw new Error('건의 채널이 없어졌어요. 관리진에게 알려 주세요.');
    if (!title.trim() || !text.trim()) throw new Error('제목과 내용을 모두 적어 주세요.');
    const item: Sug = { id: shortId(), n: store.get(guild.id).next, userId, title: title.trim().slice(0, 100), text: text.trim().slice(0, 1500), at: Date.now(), anon, channelId: ch.id, msgId: '', up: [], down: [], status: 'open' };
    // 먼저 적어 둬야 두 번 눌러도 하나만 올라가요.
    store.update(guild.id, d => { d.items = [item, ...d.items].slice(0, 300); d.next++; });
    try {
        const m = await ch.send(view(guild.id, item)); store.update(guild.id, d => { d.items = d.items.map(x => x.id === item.id ? { ...x, msgId: m.id } : x); });
        if (s.thread) await (m as any).startThread?.({ name: `#${item.n} ${item.title}`.slice(0, 100), autoArchiveDuration: 4320 }).catch(() => {});
        return m;
    } catch (e) { store.update(guild.id, d => { d.items = d.items.filter(x => x.id !== item.id); }); throw e; }
}
function vote(guildId: string, id: string, userId: string, up: boolean) {
    if (!voting(find(guildId, id))) throw new Error('투표가 끝난 건의예요.');
    return store.update(guildId, d => { const s = d.items.find(x => x.id === id)!, k = up ? 'up' : 'down', had = s[k].includes(userId); s.up = s.up.filter(x => x !== userId); s.down = s.down.filter(x => x !== userId); if (!had) s[k].push(userId); return s; });
}
async function setStatus(g: Guild, id: unknown, status: unknown, reply: unknown, a: Actor) {
    const guild = managerGuild(g), old = find(guild.id, id); if (typeof status !== 'string' || !Object.prototype.hasOwnProperty.call(STATUS, status)) throw new Error('상태를 골라주세요.');
    const s = store.update(guild.id, d => { const x = d.items.find(y => y.id === old.id)!; Object.assign(x, { status, reply: String(reply ?? '').trim().slice(0, 1000) || undefined, by: a.id, setAt: Date.now() }); return x; });
    await textChannelOf(guild, s.channelId)?.messages.edit(s.msgId, view(guild.id, s)).catch(() => {});
    if (store.settings(guild.id).dm && s.status !== old.status) { const u = await guild.client.users.fetch(s.userId).catch(() => null); await u?.send({ embeds: [card(TONE[s.status], `${MARK[s.status]} 건의 상태가 바뀌었어요`, `**${guild.name}**에 올린 **${s.title}** 건의가 **${STATUS[s.status]}** 상태가 됐어요.${s.reply ? `\n\n${s.reply}` : ''}`)] }).catch(() => {}); }
    return s;
}
const form = (anon: boolean) => modal(`suggest:send:${anon ? 1 : 0}`, anon ? '이름 숨기고 건의하기' : '건의하기', [{ id: 'title', label: '제목', max: 100, min: 2 }, { id: 'text', label: anon ? '내용 (관리진은 누가 썼는지 볼 수 있어요)' : '내용', max: 1500, min: 2, para: true }]);
async function open(i: any, anon: boolean) { try { ready(i.guildId, i.user.id, anon); } catch (e) { return answer(i, () => { throw e; }); } await i.showModal(form(anon)); }

const data = new SlashCommandBuilder().setName('건의함').setDescription('서버에 바라는 점을 건의하고 투표해요').setDMPermission(false)
    .addSubcommand(s => s.setName('쓰기').setDescription('건의를 올려요'))
    .addSubcommand(s => s.setName('목록').setDescription('투표 중인 건의를 봐요'))
    .addSubcommand(s => s.setName('안내').setDescription('이 채널에 건의하기 버튼을 올려요 (관리진)'))
    .addSubcommand(s => addOptions(s.setName('설정').setDescription('건의함을 켜고 채널을 정해요 (관리진)'), store.fields));
const command: Command = {
    data,
    execute: async (i: ChatInputCommandInteraction) => {
        const sub = i.options.getSubcommand(), guild = i.guild!; if (sub === '쓰기') return open(i, false);
        return answer(i, async () => {
            if (sub === '목록') { const list = store.get(guild.id).items.filter(voting).sort((a, b) => b.up.length - b.down.length - a.up.length + a.down.length).slice(0, 15); return { embeds: [card('info', '🗳️ 투표 중인 건의', list.map(s => `${MARK[s.status]} [#${s.n} ${s.title}](https://discord.com/channels/${guild.id}/${s.channelId}/${s.msgId}) · 찬성 ${s.up.length} · 반대 ${s.down.length}`).join('\n') || '지금은 없어요.')] }; }
            needStaff(actorOf(i as any), 'tickets'); if (sub === '설정') return settingsReply(i, 'suggest', store);
            await (i.channel as any).send(panel(guild.id)); return '건의하기 버튼을 올렸어요.';
        });
    },
};
const REPLY = { status: F.select<Status>('review', STATUS, '상태'), reply: F.area('', 1000, '답변', { ph: '카드와 DM에 함께 보여요' }) };
export const suggest: Feature = {
    id: 'suggest', store, commands: [command],
    interact: async (i, [what, id, status]) => {
        if (what === 'new' || what === 'anon') return open(i, what === 'anon');
        if (what === 'send') return answer(i, async () => { const m = await send(i.guild, i.user.id, id === '1', i.fields.getTextInputValue('title'), i.fields.getTextInputValue('text')); return `건의를 올렸어요. ${m.url ?? ''}`; });
        if (what === 'up' || what === 'down') return answer(i, () => view(i.guildId, vote(i.guildId, id, i.user.id, what === 'up')), { update: true });
        if (what === 'state') return answer(i, () => { needStaff(actorOf(i), 'tickets'); const s = find(i.guildId, id); return { content: `**#${s.n} ${s.title}**의 상태를 골라 주세요.`, components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(new StringSelectMenuBuilder().setCustomId(`suggest:set:${id}`).setPlaceholder('상태').addOptions(Object.entries(STATUS).map(([value, label]) => ({ value, label, emoji: MARK[value as Status], default: value === s.status }))))] }; });
        if (what === 'set') { try { needStaff(actorOf(i), 'tickets'); find(i.guildId, id); } catch (e) { return answer(i, () => { throw e; }); } return i.showModal(modal(`suggest:say:${id}:${i.values[0]}`, `${STATUS[i.values[0] as Status]}: 답변 남기기`, [{ id: 'reply', label: '답변 (비워도 돼요)', max: 1000, para: true, optional: true }])); }
        if (what === 'say') return answer(i, async () => { needStaff(actorOf(i), 'tickets'); const s = await setStatus(i.guild, id, status, i.fields.getTextInputValue('reply'), actorOf(i)); return `**${s.title}** 건의를 ${josa(STATUS[s.status], '으로', '로')} 바꿨어요.`; });
    },
    actions: {
        set: async c => { await setStatus(c.guild, c.b.id, c.b.status, c.b.reply, actorOf(c)); },
        panel: async c => { const ch = textChannelOf(managerGuild(c.guild), store.settings(c.guild.id).channelId); if (!ch) throw new Error('건의가 올라올 채널을 먼저 정해 주세요.'); await ch.send(panel(c.guild.id)); return { toast: `#${ch.name}에 올렸어요.` }; },
        remove: async c => { const s = find(c.guild.id, c.b.id); store.update(c.guild.id, d => { d.items = d.items.filter(x => x.id !== s.id); }); await textChannelOf(managerGuild(c.guild), s.channelId)?.messages.delete(s.msgId).catch(() => {}); },
    },
    sections: async c => {
        const s = store.settings(c.guild.id), all = store.get(c.guild.id).items; await loadPeople(c.guild, all.slice(0, 80).map(x => x.userId));
        const item = (x: Sug): Item => ({ title: `#${x.n} ${x.title}`, sub: `${nameOf(c.guild, x.userId)}${x.anon ? ' (이름 숨김)' : ''} · ${kstText(x.at)} · 찬성 ${x.up.length} · 반대 ${x.down.length}`, text: x.reply ? `${x.text}\n답변: ${x.reply}` : x.text, avatar: avatarOf(c.guild, x.userId), badge: STATUS[x.status], tone: x.status === 'rejected' ? 'off' : x.status === 'open' ? 'warn' : 'ok', buttons: [{ label: '상태 바꾸기', action: 'suggest.set', data: { id: x.id }, ask: fieldViews(REPLY, { status: x.status, reply: x.reply ?? '' }, c.guild), askTitle: x.title, ok: '바꿨어요' }, { label: '지우기', tone: 'danger', action: 'suggest.remove', data: { id: x.id }, confirm: '카드와 투표를 함께 지울까요?', ok: '지웠어요' }] });
        return [
            { kind: 'intro', on: s.enabled, text: '멤버가 올린 건의마다 찬반 투표가 붙고, 검토 중인지 채택됐는지 카드에 보여요.', commands: ['/건의함 쓰기', '/건의함 목록'], warn: s.thread ? missingPerms(c.guild, 'CreatePublicThreads') : [], buttons: s.enabled ? [{ label: '건의하기 버튼 올리기', action: 'suggest.panel' }] : [] },
            formSection('설정', store.fields, s, c.guild, { action: 'suggest.save' }),
            { kind: 'list', title: '투표 중이거나 검토 중인 건의', empty: '지금은 없어요.', items: all.filter(voting).slice(0, 50).map(item) },
            { kind: 'list', title: '끝난 건의', empty: '아직 없어요.', items: all.filter(x => !voting(x)).slice(0, 30).map(item) },
        ] as Section[];
    },
};

onUserDelete('건의와 건의 투표', (guildId, userId) => {
    const all = store.get(guildId).items, mine = all.filter(s => s.userId === userId);
    if (!mine.length && !all.some(s => s.up.includes(userId) || s.down.includes(userId))) return false;
    store.update(guildId, d => {
        d.items = d.items.filter(s => s.userId !== userId);
        // 끝난 건의는 찬반 숫자가 바뀌지 않게 누구인지만 지워요.
        for (const s of d.items) for (const k of ['up', 'down'] as const) s[k] = voting(s) ? s[k].filter(x => x !== userId) : s[k].map(x => x === userId ? nobody() : x);
    });
    return mine.flatMap((s): PostRef[] => s.msgId ? [[s.channelId, s.msgId]] : []);
});
