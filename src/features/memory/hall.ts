import { SlashCommandBuilder, type ChatInputCommandInteraction, type Guild } from 'discord.js';
import { guildFor } from '../../bots';
import { addPoints } from '../../services/fun';
import { isStaff, textChannelOf } from '../../services/opsShared';
import { minutesText } from '../../services/playActivity';
import { peekGuild } from '../../services/playData';
import { withDashboard } from '../../utils/dashboardLink';
import { onUserDelete } from '../../utils/jsonStore';
import { F, actorOf, addOptions, answer, avatarOf, card, eachGuild, featureStore, formSection, kstDay, kstMinutes, loadPeople, missingPerms, nameOf, needStaff, paused, settingsReply, type Command, type Feature, type Item, type Section, pbtn, row, PanelBody } from '../kit';
import { store as stamps } from '../together/stamps';

// 명예의 전당: 지난달에 채팅, 음성방, 출석을 가장 많이 한 사람을 달마다 1일에 뽑아서 남겨요. 지난 활동은 이미 세고 있는 기록(data/play.json, 출석 달력)을 그대로 써요.

const KEEP = 24, HOUR = 10;
type Kind = 'chat' | 'voice' | 'checkin';
const KINDS: Record<Kind, { name: string; emoji: string; text: (n: number) => string }> = {
    chat: { name: '채팅왕', emoji: '💬', text: n => `${n.toLocaleString('ko-KR')}번` }, voice: { name: '음성방왕', emoji: '🎙️', text: minutesText }, checkin: { name: '출석왕', emoji: '📅', text: n => `${n}일` },
};
type Top = { u: string; n: number }[];
interface Month { month: string; top: Record<Kind, Top> }
export const store = featureStore('hall', {
    channelId: F.channel('달마다 결과를 올릴 채널', { slash: '채널', hint: '비우면 올리지 않고 기록만 남겨요. 포인트와 역할도 채널을 정했을 때만 줘요' }),
    reward: F.int(300, 0, 100_000, '1등이 받는 포인트', { unit: '포인트', slash: '포인트' }),
    roleId: F.role('1등에게 줄 역할', { give: true, slash: '역할', hint: '다음 달 1등이 나오면 옮겨 가요' }),
}, () => ({ months: [] as Month[], /** 마지막으로 뽑은 달 */ done: '', /** 지금 역할을 받은 사람 */ holders: [] as string[] }));
const KIND_IDS = Object.keys(KINDS) as Kind[];
export const prevMonth = (day: string) => { const y = Number(day.slice(0, 4)), m = Number(day.slice(5, 7)); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };
const monthName = (m: string) => `${m.slice(0, 4)}년 ${Number(m.slice(5))}월`;
/** 그달의 순위. 사람마다 [채팅, 음성(분), 출석]을 더해요. */
export function rank(guildId: string, month: string): Record<Kind, Top> {
    const users = Object.entries(peekGuild(guildId)?.users ?? {}), sum = (k: 0 | 1) => users.map(([u, x]) => ({ u, n: Object.entries(x.days ?? {}).reduce((t, [d, v]) => t + (d.startsWith(month) ? v[k] : 0), 0) })), top = (x: Top) => x.filter(y => y.n > 0).sort((a, b) => b.n - a.n).slice(0, 15);
    return { voice: top(sum(0)), chat: top(sum(1)), checkin: top(Object.entries(stamps.get(guildId).days).map(([u, x]) => ({ u, n: x[month]?.length ?? 0 }))) };
}
/** 나간 사람과 봇은 빼고 3명만 남겨요. */
async function here(guild: Guild, all: Record<Kind, Top>) { const out = {} as Record<Kind, Top>; for (const k of KIND_IDS) { out[k] = []; for (const x of all[k]) { const m = await guild.members.fetch(x.u).catch(() => null); if (m && !m.user.bot) out[k].push(x); if (out[k].length === 3) break; } } return out; }
const lines = (m: Month) => KIND_IDS.filter(k => m.top[k].length).map((k): [string, string] => [`${KINDS[k].emoji} ${KINDS[k].name}`, m.top[k].map((x, n) => `${['🥇', '🥈', '🥉'][n]} <@${x.u}> ${KINDS[k].text(x.n)}`).join('\n')]);
const skip = new Map<string, string>();
async function tick(guild: Guild, now: number) {
    const today = kstDay(now), month = prevMonth(today); if (skip.get(guild.id) === month || store.get(guild.id).done >= month || today.endsWith('-01') && kstMinutes(now) < HOUR * 60) return; skip.set(guild.id, month);
    const m: Month = { month, top: await here(guild, rank(guild.id, month)) }; if (!KIND_IDS.some(k => m.top[k].length)) return; const s = store.settings(guild.id), old = store.get(guild.id).holders, first = [...new Set(KIND_IDS.map(k => m.top[k][0]?.u).filter(Boolean))];
    store.update(guild.id, d => { d.done = month; d.months = [m, ...d.months.filter(x => x.month !== month)].slice(0, KEEP); }); const ch = textChannelOf(guild, s.channelId); if (!ch) return;
    if (s.reward) for (const k of KIND_IDS) if (m.top[k][0]) addPoints(guild.id, m.top[k][0].u, s.reward, `${monthName(month)} ${KINDS[k].name}`);
    if (s.roleId) { for (const u of old.filter(x => !first.includes(x))) await (await guild.members.fetch(u).catch(() => null))?.roles.remove(s.roleId, '명예의 전당').catch(() => {}); for (const u of first) await (await guild.members.fetch(u).catch(() => null))?.roles.add(s.roleId, '명예의 전당').catch(() => {}); store.update(guild.id, d => { d.holders = first; }); }
    await ch.send({ embeds: [card('pink', `🏆 ${monthName(month)} 명예의 전당`, s.reward ? `1등에게 **${s.reward.toLocaleString('ko-KR')} 포인트**씩 드렸어요. 모두 축하해요.` : '모두 축하해요.', lines(m))], components: withDashboard([], 'memories', guild.id), allowedMentions: { parse: [] } } as any);
}
const now3 = (guildId: string): Month => { const month = kstDay().slice(0, 7), all = rank(guildId, month); return { month, top: Object.fromEntries(KIND_IDS.map(k => [k, all[k].slice(0, 3)])) as Month['top'] }; };
const data = new SlashCommandBuilder().setName('명예의전당').setDescription('달마다 가장 많이 활동한 사람을 봐요').setDMPermission(false)
    .addSubcommand(s => s.setName('보기').setDescription('지난달 1등과 이번 달 순위를 봐요'))
    .addSubcommand(s => addOptions(s.setName('설정').setDescription('올릴 채널과 선물을 정해요 (관리진)'), store.fields));
const command: Command = { data, execute: (i: ChatInputCommandInteraction) => answer(i, () => {
    const g = i.guildId!; if (i.options.getSubcommand() === '설정') { needStaff(actorOf(i as any), 'play'); return settingsReply(i, 'hall', store); } const last = store.get(g).months[0], cur = now3(g);
    return { embeds: [...(last ? [card('pink', `🏆 ${monthName(last.month)} 명예의 전당`, '', lines(last))] : []), card('info', '🏃 이번 달 순위', lines(cur).length ? '다음 달 1일에 이 순위로 뽑아요.' : '아직 기록이 없어요.', lines(cur))], components: withDashboard([], 'memories', g) };
}) };
/** 채널에 올리는 참여 패널 */
const JOIN: PanelBody = {
    every: 10,
    view: g => { const last = store.get(g.id).months[0], cur = now3(g.id), list = lines(cur); return { embeds: [...(last ? [card('pink', `🏆 ${monthName(last.month)} 명예의 전당`, '', lines(last))] : []), card('info', '🏃 이번 달 순위', list.length ? '다음 달 1일에 이 순위로 뽑아요.' : '아직 기록이 없어요. 채팅, 음성방, 출석으로 함께해 주세요.', list)], components: withDashboard([row(pbtn('hall', 'me', '내 기록 보기', '🏃', 'blue'))], 'memories', g.id) }; },
    press: { me: i => answer(i, () => {
        const month = kstDay().slice(0, 7), u = i.user.id, days = Object.entries(peekGuild(i.guildId)?.users?.[u]?.days ?? {}).filter(([d]) => d.startsWith(month)), all = rank(i.guildId, month), sum = (k: 0 | 1) => days.reduce((t, [, v]) => t + v[k], 0);
        const n: Record<Kind, number> = { voice: sum(0), chat: sum(1), checkin: stamps.get(i.guildId).days[u]?.[month]?.length ?? 0 };
        return card('info', '🏃 이번 달 내 기록', KIND_IDS.map(k => { const at = all[k].findIndex(x => x.u === u); return `${KINDS[k].emoji} ${KINDS[k].text(n[k])}${at >= 0 ? ` · 지금 **${at + 1}위**` : ''}`; }).join('\n'));
    }) },
};
export const hall: Feature = {
    id: 'hall', store, panel: JOIN, commands: [command], isOn: () => null,
    tick: (client, now) => paused('hall') ? undefined : eachGuild({ ids: () => [...new Set([...store.ids(), ...client.guilds.cache.keys()])] }, 'member', client, g => tick(g, now)),
    sections: async c => {
        const g = guildFor('member', c.guild.id, c.client) ?? c.guild, d = store.get(g.id), cur = now3(g.id), staff = isStaff(c.member, 'play'); await loadPeople(g, [cur, ...d.months].flatMap(m => KIND_IDS.flatMap(k => m.top[k].map(x => x.u))));
        return [
            { kind: 'intro', text: '지난달에 채팅, 음성방, 출석을 가장 많이 한 사람을 달마다 1일에 뽑아요.', commands: ['/명예의전당 보기'], warn: staff && store.settings(g.id).channelId ? missingPerms(g, 'SendMessages', 'EmbedLinks', 'ManageRoles') : [] },
            ...KIND_IDS.map(k => ({ kind: 'bars', title: `${KINDS[k].emoji} 이번 달 ${KINDS[k].name}`, empty: '아직 기록이 없어요.', items: cur.top[k].map(x => ({ label: nameOf(g, x.u), value: x.n, text: KINDS[k].text(x.n), mine: x.u === c.userId })) })),
            { kind: 'list', title: '지난 1등', grid: true, empty: '다음 달 1일부터 쌓여요.', items: d.months.flatMap(m => KIND_IDS.filter(k => m.top[k][0]).map((k): Item => ({ title: nameOf(g, m.top[k][0].u), avatar: avatarOf(g, m.top[k][0].u), sub: monthName(m.month), text: KINDS[k].text(m.top[k][0].n), badge: `${KINDS[k].emoji} ${KINDS[k].name}`, tone: 'ok' }))) },
            ...(staff ? [formSection('설정', store.fields, store.settings(g.id), g, { action: 'hall.save' })] : []),
        ] as Section[];
    },
};
onUserDelete('명예의 전당', (guildId, userId) => { const d = store.get(guildId); if (!d.holders.includes(userId) && !d.months.some(m => KIND_IDS.some(k => m.top[k]?.some(x => x.u === userId)))) return false; store.update(guildId, x => { x.holders = x.holders.filter(u => u !== userId); x.months = x.months.map(m => ({ ...m, top: Object.fromEntries(KIND_IDS.map(k => [k, (m.top[k] ?? []).filter(y => y.u !== userId)])) as Month['top'] })); }); return true; });
