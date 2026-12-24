import { ActionRowBuilder, StringSelectMenuBuilder, type Guild, type GuildMember, type Message } from 'discord.js';
import { ensureNoRace } from '../lock';
import { managerGuild, textChannelOf } from '../../services/opsShared';
import { ticketSystem } from '../../utils/ticketSystem';
import { F, actorOf, answer, avatarOf, btn, card, eachGuild, featureStore, formSection, kstText, loadPeople, minutesLabel, nameOf, needStaff, paused, row, type Feature, type Item, type Section } from '../kit';

// 31. 문의 종류: 문의 패널의 종류를 직접 만들고, 종류마다 담당 역할을 정해요. 답이 늦으면 담당을 불러요.
// 티켓 채널을 여는 일은 events/ticketInteractions.ts가 하고, 여기서는 종류와 기다린 시간만 알려 줘요.

export interface TicketType { name: string; emoji: string; desc: string; roleId: string; guide: string }
interface Open { userId: string; type: string; at: number; /** 답을 기다리기 시작한 때 */ wait?: number; /** 담당을 부른 때 */ told?: number; by?: string; first?: number }
interface Done { type: string; at: number; end: number; first?: number; by?: string }
const TYPE = {
    name: F.text('', 30, '이름', { min: 1, ph: '예: 결제 문의' }), emoji: F.text('', 60, '이모지', { ph: '💬' }), desc: F.text('', 100, '설명', { ph: '고를 때 이름 아래에 보여요' }),
    roleId: F.role('담당 역할', { hint: '비우면 티켓 설치에서 정한 스태프 역할이 맡아요' }), guide: F.area('', 500, '처음 안내 글', { ph: '예: 영수증 사진을 함께 올려 주세요' }),
};
const BASIC: TicketType[] = [
    { name: '일반 문의', emoji: '💬', desc: '일반적인 문의 사항', roleId: '', guide: '' }, { name: '서버 신고 / 제보', emoji: '🚨', desc: '서버 내 문제점 신고 및 제보', roleId: '', guide: '' },
    { name: '이벤트 / 파트너십', emoji: '🎉', desc: '이벤트 및 파트너십 관련 문의', roleId: '', guide: '' },
];
/** 예전 패널과 예전 티켓이 쓰던 이름 */
const OLD: Record<string, string> = { general: '일반 문의', report: '서버 신고 / 제보', event: '이벤트 / 파트너십' };
export const typeName = (v: string) => OLD[v] ?? v;
const EMOJI = /^(<a?:\w{2,32}:\d{5,25}>|[\p{Extended_Pictographic}\p{Regional_Indicator}][\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u200d\ufe0f\u20e3]*)$/u;

export const store = featureStore('tickettype', {
    types: F.rows(TYPE, 10, '문의 종류', { add: '종류 더하기', def: BASIC }),
    panelTitle: F.text('📩 1:1 문의', 100, '패널 제목', { min: 1, group: '문의 패널' }),
    panelText: F.area('1:1 문의가 필요하신가요? 아래에서 문의 종류를 골라 주세요. 나와 담당자만 보는 채널이 열려요.', 1000, '패널 안내 글', { min: 1, group: '문의 패널' }),
    claim: F.toggle(true, '"내가 맡을게요" 버튼 붙이기', { group: '담당과 답장' }),
    late: F.int(0, 0, 10_080, '답이 이만큼 늦으면 담당을 부르기', { unit: '분', hint: '0이면 부르지 않아요', group: '담당과 답장' }),
}, () => ({ open: {} as Record<string, Open>, done: [] as Done[], panels: [] as [string, string][] }), {
    check: next => {
        if (!next.types.length) throw new Error('문의 종류를 하나 이상 남겨 주세요.');
        const seen = new Set<string>();
        for (const t of next.types) {
            if (seen.has(t.name)) throw new Error(`같은 이름이 두 번 있어요: ${t.name}`); seen.add(t.name);
            if (t.emoji && !EMOJI.test(t.emoji)) throw new Error(`${t.name}: 이모지 칸에는 이모지 하나만 넣어 주세요.`);
        }
    },
    after: async guild => {
        const g = managerGuild(guild), kept: [string, string][] = [];
        for (const [c, m] of store.get(guild.id).panels) { const ok = await textChannelOf(g, c)?.messages.edit(m, ticketPanel(guild.id)).then(() => true, () => false); if (ok) kept.push([c, m]); }
        store.update(guild.id, d => { d.panels = kept; });
        return kept.length ? '올려 둔 문의 패널도 바꿨어요.' : ticketSystem.getSetup(guild.id) ? '바뀐 종류를 보이려면 아래에서 패널을 새로 올려 주세요.' : undefined;
    },
});

/** 1:1 문의 패널 메시지 */
export function ticketPanel(guildId: string) {
    const s = store.settings(guildId), menu = new StringSelectMenuBuilder().setCustomId('create-ticket-menu').setPlaceholder('문의 종류를 골라 주세요');
    menu.addOptions(s.types.map(t => ({ label: t.name, value: t.name, ...(t.desc ? { description: t.desc } : {}), ...(t.emoji ? { emoji: t.emoji } : {}) })));
    return { embeds: [card('info', s.panelTitle, s.panelText)], components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu)] };
}
/** 패널을 올리고 기억해 둬요. 종류를 바꾸면 그 패널도 함께 바꿔요. */
export async function postTicketPanel(guildId: string, channel: { id: string; send: (p: any) => Promise<{ id: string }> }) {
    const m = await channel.send(ticketPanel(guildId));
    store.update(guildId, d => { d.panels = [...d.panels, [channel.id, m.id] as [string, string]].slice(-5); });
}
/** 고른 값에 맞는 종류. 없어진 종류면 null이에요. 예전 패널 값은 같은 순서의 종류로 봐요. */
export function findType(guildId: string, value: string): TicketType | null {
    const list = store.settings(guildId).types;
    return list.find(t => t.name === typeName(value)) ?? (value in OLD ? list[Object.keys(OLD).indexOf(value)] ?? list[0] : null);
}
export const claimButton = (guildId: string) => store.settings(guildId).claim ? [btn('tickettype:claim', '내가 맡을게요', 'gray', { emoji: '🙋' })] : [];
export function ticketOpened(guildId: string, channelId: string, userId: string, type: string, now = Date.now()) { store.update(guildId, d => { d.open = { ...d.open, [channelId]: { userId, type, at: now, wait: now } }; }); }
function closed(guildId: string, channelId: string, now = Date.now()) {
    const t = store.get(guildId).open[channelId]; if (!t) return;
    store.update(guildId, d => { const { [channelId]: _, ...rest } = d.open; d.open = rest; d.done = [{ type: t.type, at: t.at, end: now, first: t.first, by: t.by }, ...d.done].slice(0, 300); });
}
/** 손으로 지워진 티켓 채널을 정리해요. 정리하지 않으면 그 사람은 다시 문의할 수 없어요. */
export function dropGone(guild: Guild) { if (guild.available === false) return; for (const t of ticketSystem.getActiveTickets(guild.id)) if (!guild.channels.cache.has(t.channelId)) { ticketSystem.closeTicket(guild.id, t.channelId); closed(guild.id, t.channelId); } }

const staffRole = (guild: Guild, type: string) => { const own = findType(guild.id, type)?.roleId; return own && guild.roles.cache.has(own) ? own : ticketSystem.getSetup(guild.id)?.staffRole; };
function onMessage(m: Message) {
    if (!m.guild || m.author?.bot || m.webhookId) return;
    const guildId = m.guild.id, ticket = ticketSystem.getTicketByChannel(guildId, m.channelId); if (!ticket?.active) return;
    const now = Date.now(), t: Open = store.get(guildId).open[m.channelId] ?? { userId: ticket.userId, type: typeName(ticket.category), at: now }, mine = m.author.id === ticket.userId;
    if (mine && t.wait) return; // 이미 기다리는 중이에요
    const next: Open = mine ? { ...t, wait: now, told: undefined } : { ...t, wait: undefined, told: undefined, first: t.first ?? now };
    store.touch(guildId, d => { d.open = { ...d.open, [m.channelId]: next }; });
}
async function tick(guild: Guild, now: number) {
    dropGone(guild); const late = store.settings(guild.id).late; if (!late || paused('tickettype')) return;
    for (const [id, t] of Object.entries(store.get(guild.id).open)) {
        if (!t.wait || t.told || now - t.wait < late * 60_000) continue;
        const ch = textChannelOf(guild, id); if (!ch) { closed(guild.id, id); continue; }
        store.update(guild.id, d => { d.open = { ...d.open, [id]: { ...t, told: now } }; });
        const by = t.by && guild.members.cache.has(t.by) ? t.by : undefined, role = by ? undefined : staffRole(guild, t.type);
        await ch.send({ content: `${by ? `<@${by}>` : role ? `<@&${role}>` : ''} 답을 기다리고 있어요. (${minutesLabel(Math.floor((now - t.wait) / 60_000))}째)`.trim(), allowedMentions: { users: by ? [by] : [], roles: role ? [role] : [] } }).catch(() => {});
    }
}
async function claim(guild: Guild, channelId: string, member: GuildMember, a = actorOf({ userId: member.id, member, customId: 'tickettype:claim' })) {
    const ticket = ticketSystem.getTicketByChannel(guild.id, channelId); if (!ticket?.active) throw new Error('열려 있는 문의가 아니에요.');
    const type = typeName(ticket.category), role = staffRole(guild, type), setup = ticketSystem.getSetup(guild.id);
    if (member.id === ticket.userId) throw new Error('문의한 본인은 담당이 될 수 없어요.');
    if (!(role && member.roles.cache.has(role)) && !(setup && member.roles.cache.has(setup.staffRole))) needStaff(a, 'tickets');
    const t = store.get(guild.id).open[channelId] ?? { userId: ticket.userId, type, at: Date.now() };
    const off = t.by === member.id; store.update(guild.id, d => { d.open = { ...d.open, [channelId]: { ...t, by: off ? undefined : member.id } }; });
    return off ? `<@${member.id}> 님이 담당에서 빠졌어요. 다른 분이 맡아 주세요.` : `🙋 <@${member.id}> 님이 이 문의를 맡았어요.`;
}

export const tickettype: Feature = {
    id: 'tickettype', store, isOn: id => !!ticketSystem.getSetup(id),
    on: { messageCreate: onMessage, channelDelete: (c: { id: string; guild?: Guild }) => { if (!c.guild) return; if (ticketSystem.getTicketByChannel(c.guild.id, c.id)?.active) ticketSystem.closeTicket(c.guild.id, c.id); closed(c.guild.id, c.id); } },
    tick: (client, now) => eachGuild(store, 'manager', client, g => tick(g, now)),
    interact: async (i, [what]) => { if (what === 'claim') await answer(i, () => ensureNoRace(`ticket:${i.channelId}`, () => claim(i.guild, i.channelId, i.member)), { public: true }); },
    actions: {
        panel: async c => {
            const guild = managerGuild(c.guild), setup = ticketSystem.getSetup(guild.id); if (!setup) throw new Error('티켓 메뉴에서 티켓을 먼저 설치해 주세요.');
            const ch = textChannelOf(guild, setup.panelChannel); if (!ch) throw new Error('문의 패널을 올릴 채널이 없어졌어요. 티켓 메뉴에서 다시 정해 주세요.');
            await postTicketPanel(guild.id, ch); return { toast: `#${ch.name}에 패널을 올렸어요.` };
        },
    },
    sections: async c => {
        const guild = managerGuild(c.guild), s = store.settings(guild.id), d = store.get(guild.id), setup = ticketSystem.getSetup(guild.id), now = Date.now(); dropGone(guild);
        const live = ticketSystem.getActiveTickets(guild.id).map(t => ({ ...(d.open[t.channelId] ?? { type: typeName(t.category), at: 0 }), id: t.channelId, userId: t.userId })) as (Open & { id: string })[];
        const month = d.done.filter(x => x.end > now - 30 * 86_400_000), firsts = month.filter(x => x.first).map(x => x.first! - x.at), by: Record<string, number> = {}, kinds: Record<string, number> = {};
        for (const x of [...month, ...live]) { kinds[x.type] = (kinds[x.type] ?? 0) + 1; if (x.by) by[x.by] = (by[x.by] ?? 0) + 1; }
        await loadPeople(guild, [...live.map(x => x.userId), ...Object.keys(by)]);
        const bars = (o: Record<string, number>, name: (k: string) => string) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, value]) => ({ label: name(k), value, text: `${value}건` }));
        return [
            { kind: 'intro', on: !!setup, text: '문의 종류를 직접 만들고 종류마다 담당 역할을 정해요. 답이 늦으면 담당을 불러요.', warn: setup ? [] : ['아직 티켓을 설치하지 않았어요. 티켓 메뉴에서 먼저 설치해 주세요.'], buttons: [{ label: '티켓 메뉴 열기', go: 'tickets' }, ...(setup ? [{ label: '문의 패널 새로 올리기', action: 'tickettype.panel' }] : [])] },
            { kind: 'stats', items: [{ label: '열린 문의', value: `${live.length}건` }, { label: '답을 기다리는 문의', value: `${live.filter(x => x.wait).length}건` }, { label: '첫 답까지 평균', value: firsts.length ? minutesLabel(Math.max(1, Math.round(firsts.reduce((a, b) => a + b, 0) / firsts.length / 60_000))) : '-', hint: '최근 30일' }] },
            formSection('종류와 패널', store.fields, s, guild, { action: 'tickettype.save' }),
            { kind: 'list', title: '열린 문의', empty: '열린 문의가 없어요.', items: live.slice(0, 50).map((t): Item => ({ title: nameOf(guild, t.userId), sub: `${t.type}${t.at ? ` · ${kstText(t.at)}에 열림` : ''}`, text: t.by ? `담당: ${nameOf(guild, t.by)}` : undefined, avatar: avatarOf(guild, t.userId), badge: t.wait ? `${minutesLabel(Math.max(1, Math.floor((now - t.wait) / 60_000)))}째 기다림` : '답했어요', tone: t.wait ? 'warn' : 'ok', buttons: [{ label: '채널 열기', href: `https://discord.com/channels/${guild.id}/${t.id}` }] })) },
            { kind: 'bars', title: '종류별 문의', note: '최근 30일', empty: '아직 기록이 없어요.', items: bars(kinds, k => k) },
            { kind: 'bars', title: '담당자별로 맡은 문의', note: '최근 30일', empty: '아직 맡은 사람이 없어요.', items: bars(by, k => nameOf(guild, k)) },
        ] as Section[];
    },
};
