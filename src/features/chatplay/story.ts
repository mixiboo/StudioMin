import { SlashCommandBuilder, type ChatInputCommandInteraction, type Guild } from 'discord.js';
import { guildFor } from '../../bots';
import { isStaff, needPermIn, textChannelOf } from '../../services/opsShared';
import { findProfanity } from '../../services/profanity';
import { PermissionFlagsBits as P } from 'discord.js';
import { withDashboard } from '../../utils/dashboardLink';
import { nobody, onUserDelete, shortId } from '../../utils/jsonStore';
import { F, actorOf, addOptions, answer, btn, card, featureStore, fieldViews, formSection, kstText, loadPeople, modal, nameOf, needStaff, row, settingsReply, type Command, type Feature, type Item, type Section, pbtn, panelId, PanelBody } from '../kit';

// 이어 쓰기 소설: 한 사람이 한 줄씩 이어서 이야기를 만들어요. 같은 사람이 연달아 쓸 수는 없고, 정한 줄을 채우면 완성돼요.

const LIVE_MAX = 3, PAST_MAX = 20, LINE = 200;
interface Story { id: string; title: string; channelId: string; msgId: string; by: string; goal: number; lines: { u: string; t: string }[]; at: number; done?: number }
export const store = featureStore('story', {
    enabled: F.toggle(true, '이어 쓰기 사용', { slash: '켜기' }), goal: F.int(15, 5, 50, '몇 줄이면 완성할까요', { unit: '줄', slash: '줄' }),
    ban: F.toggle(true, '욕설이 든 줄 막기', { slash: '욕설막기', hint: '욕설 필터를 꺼 둔 서버에서도 막아요' }),
}, () => ({ live: [] as Story[], past: [] as Story[] }));
const memberGuild = (g: Guild) => guildFor('member', g.id, g.client) ?? g;
const find = (guildId: string, id: unknown) => { const s = store.get(guildId).live.find(x => x.id === id); if (!s) throw new Error('이미 완성됐거나 지워진 이야기예요.'); return s; };
function check(guildId: string, raw: unknown) { const t = String(raw ?? '').trim().replace(/\s+/g, ' '); if (t.length < 5 || t.length > LINE) throw new Error(`한 줄은 5~${LINE}자로 써 주세요.`); if (findProfanity(t, guildId, store.settings(guildId).ban)) throw new Error('욕설이 들어 있어요. 다른 말로 써 주세요.'); return t; }
/** 긴 이야기는 4,000자에서 나눠 여러 장으로 보내요. */
export function pages(s: Story) { const out = ['']; for (const l of s.lines) { if (out[out.length - 1].length + l.t.length > 3800) out.push(''); out[out.length - 1] += (out[out.length - 1] ? '\n' : '') + l.t; } return out; }
function view(guildId: string, s: Story) {
    const tail = s.lines.slice(-4); return { embeds: [card('pink', `📖 ${s.title}`, `${s.lines.length > 4 ? '…\n' : ''}${tail.map(l => l.t).join('\n')}`, [['지금까지', `${s.lines.length}/${s.goal}줄`, true], ['방금 쓴 사람', `<@${s.lines[s.lines.length - 1].u}>`, true]])], components: withDashboard([row(btn(`story:write:${s.id}`, '이어 쓰기', 'blue', { emoji: '✍️' }), btn(`story:all:${s.id}`, '처음부터 읽기'))], 'chatplay', guildId), allowedMentions: { parse: [] } };
}
const names = (s: Story) => [...new Set(s.lines.map(l => l.u))];
async function start(g: Guild, a: ReturnType<typeof actorOf>, title: unknown, first: unknown, channelId: string) {
    const guild = memberGuild(g), s = store.settings(guild.id), ch = textChannelOf(guild, channelId); if (!s.enabled) throw new Error('이 서버는 이어 쓰기를 꺼 두었어요.'); if (!ch) throw new Error('이야기를 올릴 채팅 채널을 골라주세요.'); needPermIn(a, ch, P.SendMessages, '메시지 보내기', ['fun']);
    const name = String(title ?? '').trim(); if (name.length < 1 || name.length > 50) throw new Error('제목은 1~50자로 써 주세요.'); if (findProfanity(name, guild.id, s.ban)) throw new Error('제목에 욕설이 들어 있어요.');
    const x: Story = { id: shortId(), title: name, channelId: ch.id, msgId: '', by: a.id, goal: s.goal, lines: [{ u: a.id, t: check(guild.id, first) }], at: Date.now() };
    store.update(guild.id, d => { if (d.live.length >= LIVE_MAX) throw new Error(`이야기는 한 번에 ${LIVE_MAX}개까지 쓸 수 있어요. 하나를 완성한 뒤에 시작해 주세요.`); d.live.push(x); });
    try { const m = await ch.send(view(guild.id, x) as any); store.update(guild.id, d => { const y = d.live.find(z => z.id === x.id); if (y) y.msgId = m.id; }); } catch (e) { store.update(guild.id, d => { d.live = d.live.filter(y => y.id !== x.id); }); throw e; }
}
const redraw = async (guild: Guild, s: Story) => { await textChannelOf(guild, s.channelId)?.messages.edit(s.msgId, view(guild.id, s) as any).catch(() => {}); };
async function write(g: Guild, userId: string, id: unknown, raw: unknown) {
    const guild = memberGuild(g), t = check(guild.id, raw); find(guild.id, id);
    const s = store.update(guild.id, d => { const x = d.live.find(y => y.id === id)!; if (x.lines[x.lines.length - 1].u === userId) throw new Error('방금 내가 썼어요. 다른 사람이 이어 쓴 다음에 또 쓸 수 있어요.'); x.lines.push({ u: userId, t }); return structuredClone(x); });
    if (s.lines.length >= s.goal) await finish(guild, s.id); else await redraw(guild, s); return s;
}
async function finish(guild: Guild, id: string) {
    const s = structuredClone(find(guild.id, id)), ch = textChannelOf(guild, s.channelId); store.update(guild.id, d => { d.live = d.live.filter(x => x.id !== id); d.past = [{ ...s, done: Date.now() }, ...d.past].slice(0, PAST_MAX); });
    await ch?.messages.edit(s.msgId, { components: withDashboard([], 'chatplay', guild.id) } as any).catch(() => {}); const p = pages(s);
    for (const [k, t] of p.entries()) await ch?.send({ embeds: [card('ok', `📖 ${s.title} 완성`, t, k === p.length - 1 ? [['함께 쓴 사람', names(s).slice(0, 30).map(u => `<@${u}>`).join(' ')]] : [])], allowedMentions: { parse: [] } }).catch(() => {});
}
async function end(g: Guild, a: ReturnType<typeof actorOf>, id: unknown, how: 'done' | 'drop' | 'undo') {
    const guild = memberGuild(g), s = find(guild.id, id); if (how !== 'done' || s.by !== a.id) needStaff(a, 'fun'); if (how === 'done') return finish(guild, s.id);
    if (how === 'undo') { if (s.lines.length < 2) throw new Error('첫 줄은 지울 수 없어요. 이야기를 지워 주세요.'); store.update(guild.id, d => { d.live.find(x => x.id === id)!.lines.pop(); }); return redraw(guild, find(guild.id, id)); }
    store.update(guild.id, d => { d.live = d.live.filter(x => x.id !== id); }); await textChannelOf(guild, s.channelId)?.messages.delete(s.msgId).catch(() => {});
}
const form = (id: string, last: string) => modal(`story:send:${id}`, '이어 쓰기', [{ id: 't', label: '다음 줄', max: LINE, min: 5, para: true, ph: `앞 줄: ${last}`.slice(0, 100) }]);
const data = new SlashCommandBuilder().setName('이어쓰기').setDescription('한 사람이 한 줄씩 이어서 이야기를 만들어요').setDMPermission(false)
    .addSubcommand(s => s.setName('시작').setDescription('새 이야기를 시작해요').addStringOption(o => o.setName('제목').setDescription('이야기 제목').setRequired(true).setMaxLength(50)).addStringOption(o => o.setName('첫줄').setDescription('이야기의 첫 줄').setRequired(true).setMinLength(5).setMaxLength(LINE)))
    .addSubcommand(s => s.setName('끝내기').setDescription('지금까지 쓴 것으로 완성해요 (시작한 사람이나 관리진)').addStringOption(o => o.setName('이야기').setDescription('완성할 이야기').setRequired(true).setAutocomplete(true)))
    .addSubcommand(s => addOptions(s.setName('설정').setDescription('완성할 줄 수를 정해요 (관리진)'), store.fields));
const command: Command = {
    data, autocomplete: async i => { const q = String(i.options.getFocused()); await i.respond(store.get(i.guildId).live.filter(s => s.title.includes(q)).slice(0, 25).map(s => ({ name: s.title, value: s.id }))); },
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => { const sub = i.options.getSubcommand(), a = actorOf(i as any); if (sub === '설정') { needStaff(a, 'fun'); return settingsReply(i, 'story', store); } if (sub === '끝내기') { await end(i.guild!, a, i.options.getString('이야기', true), 'done'); return '이야기를 완성했어요.'; } await start(i.guild!, a, i.options.getString('제목', true), i.options.getString('첫줄', true), i.channelId); return '새 이야기를 시작했어요.'; }),
};
const NEW = { title: F.text('', 50, '제목', { min: 1 }), first: F.area('', LINE, '첫 줄', { min: 5 }), channelId: F.channel('올릴 채널', { must: true }) };
/** 채널에 올리는 참여 패널 */
const JOIN: PanelBody = {
    view: g => { const s = store.settings(g.id), live = store.get(g.id).live; return { embeds: [card('pink', '📖 이어 쓰기', `${s.enabled ? `한 분이 한 줄씩 이어서 이야기를 만들어요. **${s.goal}줄**을 채우면 완성돼요.` : '지금은 새 이야기를 시작할 수 없어요.'}`, live.length ? [['쓰고 있는 이야기', live.map(x => `**${x.title}** · ${x.lines.length}/${x.goal}줄`).join('\n')]] : [])], components: withDashboard([row(...(s.enabled ? [pbtn('story', 'new', '새 이야기 시작', '✏️', 'blue')] : []), pbtn('story', 'list', '이어 쓰러 가기', '✍️', 'blue').setDisabled(!live.length))], 'chatplay', g.id) }; },
    press: {
        new: i => i.showModal(modal(panelId('story', 'save'), '새 이야기 시작하기', [{ id: 'title', label: '제목', max: 50 }, { id: 'first', label: '첫 줄', max: LINE, min: 5, para: true, ph: '예: 눈을 떠 보니 낯선 기차 안이었어요' }])),
        save: i => answer(i, async () => { await start(i.guild, actorOf(i), i.fields.getTextInputValue('title'), i.fields.getTextInputValue('first'), i.channelId); return '새 이야기를 시작했어요.'; }),
        list: i => answer(i, () => { const l = store.get(i.guildId).live; if (!l.length) throw new Error('지금은 쓰고 있는 이야기가 없어요.'); return { embeds: l.map(x => card('pink', `📖 ${x.title}`, x.lines.slice(-4).map(y => y.t).join('\n'))), components: l.map(x => row(btn(`story:write:${x.id}`, `${x.title} 이어 쓰기`, 'blue', { emoji: '✍️' }), btn(`story:all:${x.id}`, '처음부터 읽기'))) }; }),
    },
};
export const story: Feature = {
    id: 'story', store, panel: JOIN, commands: [command],
    interact: async (i, [what, id]) => {
        if (what === 'write' && i.isButton()) { const s = store.get(i.guildId).live.find(x => x.id === id); if (s && s.lines[s.lines.length - 1].u !== i.user.id) return i.showModal(form(s.id, s.lines[s.lines.length - 1].t)); return answer(i, () => { find(i.guildId, id); throw new Error('방금 내가 썼어요. 다른 사람이 이어 쓴 다음에 또 쓸 수 있어요.'); }); }
        if (what === 'send') return answer(i, async () => { const s = await write(i.guild, i.user.id, id, i.fields.getTextInputValue('t')); return s.lines.length >= s.goal ? '마지막 줄을 썼어요. 이야기가 완성됐어요.' : '이어 썼어요.'; });
        if (what === 'all') return answer(i, () => { const s = store.get(i.guildId).live.find(x => x.id === id) ?? find(i.guildId, id); return { embeds: pages(s).slice(0, 1).map(t => card('info', `📖 ${s.title}`, t)) }; });
    },
    userActions: { start: async c => { await start(c.guild, actorOf(c), c.b.title, c.b.first, String(c.b.channelId ?? '')); }, write: async c => { await write(c.guild, c.userId, c.b.id, c.b.t); }, end: async c => { const how = c.b.how; await end(c.guild, actorOf(c), c.b.id, how === 'drop' || how === 'undo' ? how : 'done'); }, drop: c => { needStaff(actorOf(c), 'fun'); store.update(c.guild.id, d => { d.past = d.past.filter(x => x.id !== c.b.id); }); } },
    sections: async c => {
        const d = store.get(c.guild.id), s = store.settings(c.guild.id), staff = isStaff(c.member, 'fun'); await loadPeople(c.guild, [...d.live, ...d.past].flatMap(names));
        return [
            { kind: 'intro', on: s.enabled, text: '한 사람이 한 줄씩 이어서 이야기를 만들어요. 정한 줄을 채우면 완성된 이야기를 올려 드려요.', commands: ['/이어쓰기 시작'] },
            ...d.live.flatMap(x => { const last = x.lines[x.lines.length - 1], mine = last.u === c.userId, b = (label: string, how: string, confirm?: string) => ({ label, action: 'story.end', data: { id: x.id, how }, ok: '했어요', ...(confirm ? { confirm, tone: 'danger' } : {}) });
                return [{ kind: 'note', title: `📖 ${x.title} (${x.lines.length}/${x.goal}줄)`, text: x.lines.map(l => l.t).join('\n'), buttons: [...(x.by === c.userId || staff ? [b('여기서 완성하기', 'done')] : []), ...(staff ? [b('마지막 줄 지우기', 'undo', '마지막 줄을 지울까요?'), b('이야기 지우기', 'drop', '쓰던 이야기를 지울까요? 되돌릴 수 없어요.')] : [])] },
                    mine ? { kind: 'note', text: '방금 내가 썼어요. 다른 사람이 이어 쓰면 또 쓸 수 있어요.' } : { kind: 'form', title: '다음 줄 쓰기', note: x.title, fields: fieldViews({ t: F.area('', LINE, '다음 줄', { min: 5 }) }, {}, c.guild), action: 'story.write', data: { id: x.id }, button: '이어 쓰기', ok: '이어 썼어요', fresh: true }]; }),
            ...(s.enabled && d.live.length < LIVE_MAX ? [{ kind: 'form', title: '새 이야기 시작하기', fields: fieldViews(NEW, {}, c.guild), action: 'story.start', button: '시작하기', ok: '이야기를 시작했어요', fresh: true }] : []),
            { kind: 'list', title: '완성한 이야기', empty: '아직 없어요.', items: d.past.map((x): Item => ({ title: x.title, sub: `${kstText(x.done!)} · ${names(x).map(u => nameOf(c.guild, u)).join(', ')}`, text: x.lines.map(l => l.t).join('\n'), buttons: staff ? [{ label: '지우기', tone: 'danger', action: 'story.drop', data: { id: x.id }, confirm: '완성한 이야기를 지울까요?', ok: '지웠어요' }] : [] })) },
            ...(staff ? [formSection('설정', store.fields, s, c.guild, { action: 'story.save' })] : []),
        ] as Section[];
    },
};
onUserDelete('이어 쓰기', (guildId, userId) => {
    const all = store.get(guildId); if (![...all.live, ...all.past].some(s => s.by === userId || s.lines.some(l => l.u === userId))) return false;
    const fix = (s: Story): Story => ({ ...s, by: s.by === userId ? nobody() : s.by, lines: s.lines.filter(l => l.u !== userId) }); store.update(guildId, d => { d.live = d.live.map(fix).filter(s => s.lines.length); d.past = d.past.map(fix).filter(s => s.lines.length); }); return true;
});
