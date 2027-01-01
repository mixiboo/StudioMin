import { PermissionFlagsBits as P, SlashCommandBuilder, type ActionRowBuilder, type ChatInputCommandInteraction, type Guild } from 'discord.js';
import { recentMod } from '../../services/modActivity';
import { isStaff, managerGuild, textChannelOf } from '../../services/opsShared';
import { listReports } from '../../services/reports';
import { statsReport } from '../../services/serverStats';
import { perkOpen } from '../../services/voteUnlock';
import { withDashboard } from '../../utils/dashboardLink';
import { onUserDelete } from '../../utils/jsonStore';
import { F, addOptions, answer, btn, card, eachGuild, featureStore, formSection, kstDay, kstMinutes, kstText, loadPeople, nameOf, paused, row, settingsReply, type Command, type Feature, type Section } from '../kit';
import { boostCard, store as boostStore } from '../members/boost';
import { inactiveCard } from '../members/inactive';

// 39. 주간 보고서: 가입, 퇴장, 채팅, 신고, 제재를 매주 또는 매일 정리해서 관리진 채널이나 관리자 DM으로 보내요.

const DAYS = { mon: '월요일', tue: '화요일', wed: '수요일', thu: '목요일', fri: '금요일', sat: '토요일', sun: '일요일' } as const, WD = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_MS = 86_400_000, CAT = 'logs', MAX_PEOPLE = 5;
type Day = keyof typeof DAYS; type Every = 'week' | 'day'; type To = 'channel' | 'dm' | 'both';
interface Sent { at: number; to: string }
export const store = featureStore('weekly', {
    enabled: F.toggle(false, '보고서 보내기'),
    every: F.select<Every>('week', { week: '매주', day: '매일' }, '주기', { hint: '매일이면 요일은 보지 않아요' }),
    day: F.select<Day>('mon', DAYS, '요일'), time: F.time('09:00', '시각', { hint: '매일은 낮 12시 전이면 어제, 그 뒤면 오늘 소식을 보내요' }),
    to: F.select<To>('channel', { channel: '관리진 채널', dm: '관리자 DM', both: '채널과 DM 둘 다' }, '받는 방법'),
    channelId: F.channel('올릴 채널', { auto: { name: '주간-보고서', topic: '서버 소식을 정리한 보고서가 올라오는 관리진 채널이에요.', when: s => !!s.enabled && s.to !== 'dm' }, hint: '비우면 관리진만 보는 채널을 만들어요' }),
    people: F.members(MAX_PEOPLE, 'DM 받을 사람', { hint: `기록·통계를 볼 수 있는 관리진만, ${MAX_PEOPLE}명까지 골라요` }),
}, () => ({ last: '', log: [] as (number | Sent)[], /** DM에서 '그만 받기'를 누른 사람 */ stopped: [] as string[], /** 지난번에 DM을 못 받은 사람 */ failed: [] as string[] }), {
    check: async (next, guild, before, actor) => {
        const added = next.people.filter(x => !before.people.includes(x)), stopped = store.get(guild.id).stopped;
        if (next.people.length) await loadPeople(guild, next.people);
        for (const id of added) {
            const m = guild.members.cache.get(id);
            if (!m || m.user.bot || !isStaff(m, CAT)) throw new Error(`${m?.displayName ?? '고른 사람'} 님은 기록·통계를 볼 수 있는 관리진이 아니라서 보고서를 받을 수 없어요.`);
            if (stopped.includes(id) && id !== actor.id) throw new Error(`${m.displayName} 님은 '그만 받기'를 눌렀어요. 다시 받으려면 그분이 직접 자기를 골라야 해요.`);
        }
        if (next.enabled && next.to !== 'channel' && !next.people.length) throw new Error('DM 받을 사람을 한 명 이상 골라주세요.');
    },
    after: (guild, next, before, actor) => {
        if (next.people.includes(actor.id) && store.get(guild.id).stopped.includes(actor.id)) store.update(guild.id, d => { d.stopped = d.stopped.filter(x => x !== actor.id); });
        // 이미 지난 시각으로 정했으면 오늘은 건너뛰고 다음번부터 보내요.
        if (next.enabled && (!before.enabled || next.every !== before.every || next.day !== before.day || next.time !== before.time) && due(next, '')) { store.update(guild.id, d => { d.last = kstDay(); }); return `오늘 ${next.time}은 지나서 ${next.every === 'day' ? '내일' : `다음 주 ${DAYS[next.day]}`}부터 보내요.`; }
    },
});
onUserDelete('보고서 DM 받기', (guildId, userId) => {
    const s = store.settings(guildId), d = store.get(guildId); if (![s.people, d.stopped, d.failed].some(x => x.includes(userId))) return false;
    store.patch(guildId, { people: s.people.filter(x => x !== userId) }); store.update(guildId, x => { x.stopped = x.stopped.filter(y => y !== userId); x.failed = x.failed.filter(y => y !== userId); }); return true;
});
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
/** 지금 보낼 때인가요? 봇이 꺼져 있었어도 12시간 안에는 보내요. */
export function due(s: { every?: Every; day: string; time: string }, last: string, now = Date.now()) {
    const late = kstMinutes(now) - minutes(s.time); return (s.every === 'day' || WD[new Date(now + 9 * 3_600_000).getUTCDay()] === s.day) && last !== kstDay(now) && late >= 0 && late < 720;
}
type Span = 'week' | 'yesterday' | 'today';
/** 매일 보고서는 오전에 받으면 어제 하루, 오후에 받으면 오늘 지금까지를 담아요. */
export const spanOf = (s: { every: Every; time: string }): Span => s.every === 'week' ? 'week' : minutes(s.time) < 720 ? 'yesterday' : 'today';
const TITLE: Record<Span, string> = { week: '📊 지난 7일 서버 소식', yesterday: '📊 어제 하루 서버 소식', today: '📊 오늘 하루 서버 소식' };
export function report(g: Guild, now = Date.now(), span: Span = 'week') {
    const midnight = Date.parse(`${kstDay(now)}T00:00:00+09:00`), week = span === 'week', from = week ? now - 7 * DAY_MS : span === 'today' ? midnight : midnight - DAY_MS, to = span === 'yesterday' ? midnight - 1 : now;
    const guild = managerGuild(g), r = statsReport(guild.id, week ? 7 : 1, to), inside = (x: { at: number }) => x.at >= from && x.at <= to, every = listReports(guild.id), reps = every.filter(inside), open = every.filter(x => x.status === 'open').length, all = recentMod(guild.id, 100), mods = all.filter(inside);
    // 오늘은 아직 끝나지 않은 하루라서 어제와 비교하지 않아요.
    const than = week ? '지난주' : '그 전날', diff = (k: 'messages' | 'joins' | 'leaves' | 'voice') => { const p = span === 'today' ? undefined : r.previous?.[k]; if (p === undefined) return ''; const d = r.total[k] - p; return d ? ` (${than}보다 ${d > 0 ? '+' : ''}${d.toLocaleString('ko-KR')})` : ` (${than}와 같아요)`.replace('날와', '날과'); }, n = (x: number) => x.toLocaleString('ko-KR');
    const kinds: Record<string, number> = {}; for (const x of mods) kinds[x.label] = (kinds[x.label] ?? 0) + 1;
    const best = [...r.days].sort((a, b) => b.messages - a.messages)[0], voice = r.total.voice;
    return card('info', TITLE[span], r.enabled ? '' : '서버 통계가 꺼져 있어서 채팅과 가입 숫자는 새로 세지 않아요.', [
        ['👋 들어온 멤버', `${n(r.total.joins)}명${diff('joins')}`, true], ['🚪 나간 멤버', `${n(r.total.leaves)}명${diff('leaves')}`, true], ['👥 지금 멤버', `${n(guild.memberCount)}명`, true],
        ['💬 채팅', `${n(r.total.messages)}개${diff('messages')}`, true], ['🎧 음성', !week && voice < 60 ? `${n(voice)}분` : `${n(Math.round(voice / 60))}시간`, true], ['🚨 신고', `${reps.length}건${open ? ` · 아직 처리하지 않은 신고 ${open}건` : ''}`, true],
        ['🔨 제재', `${mods.length}건${mods.length && mods.length === all.length && all.length >= 30 ? ' 이상' : ''}${mods.length ? `\n${Object.entries(kinds).map(([k, v]) => `${k} ${v}`).join(' · ')}` : ''}`],
        ...(week && best?.messages ? [['🔥 가장 활발한 날', `${best.day.slice(5).replace('-', '월 ')}일 · 채팅 ${n(best.messages)}개`] as [string, string]] : []),
        ...(!week && r.peakHour !== null ? [['🔥 가장 붐빈 시간', `${r.peakHour}시 · 채팅 ${n(r.hours[r.peakHour])}개`] as [string, string]] : []),
        ...(r.channels.length ? [['📌 많이 쓴 채널', r.channels.slice(0, 3).map(c => `<#${c.id}> ${n(c.count)}개`).join('\n')] as [string, string]] : []),
    ]);
}
const payload = (g: Guild, now?: number, span?: Span) => ({ embeds: [report(g, now, span)], components: withDashboard([] as ActionRowBuilder<any>[], 'operations', g.id) });
/** DM은 어느 서버 소식인지 알 수 있게 서버 이름을 적고, 바로 그만 받을 수 있게 버튼을 붙여요. */
function dmPayload(g: Guild, now: number, span: Span) {
    const p = payload(g, now, span); p.embeds[0].setFooter({ text: `${g.name} 서버`.slice(0, 200) });
    return { ...p, components: [...p.components, row(btn(`weekly:stop:${g.id}`, 'DM 그만 받기'))], allowedMentions: { parse: [] } };
}
/** 정한 곳에 모두 보내요. 한 곳이 안 돼도 나머지는 보내고, 하나도 못 보냈을 때만 오류를 내요. */
async function send(g: Guild, now = Date.now()) {
    const guild = managerGuild(g), s = store.settings(guild.id), span = spanOf(s), done: string[] = [], bad: string[] = [], failed: string[] = []; let error: unknown;
    if (s.to !== 'dm') {
        const ch = textChannelOf(guild, s.channelId);
        try { if (!ch) throw new Error('보고서를 올릴 채널을 먼저 정해 주세요.'); await ch.send(payload(guild, now, span)); done.push(`#${ch.name}`); } catch (e) { error = e; bad.push('채널'); }
    }
    if (s.to !== 'channel') {
        await loadPeople(guild, s.people); let ok = 0;
        for (const id of s.people) {
            // 그사이 관리진에서 빠진 사람에게는 신고와 제재 숫자를 보내지 않아요.
            const m = guild.members.cache.get(id);
            if (m && isStaff(m, CAT) && await m.send(dmPayload(guild, now, span)).then(() => true, () => false)) ok++; else failed.push(id);
        }
        if (ok) done.push(`DM ${ok}명`); if (failed.length) bad.push(`DM ${failed.length}명`);
    }
    store.update(guild.id, d => { d.failed = failed; if (done.length) d.log = [{ at: now, to: done.join(', ') }, ...d.log].slice(0, 20); });
    if (!done.length) throw error ?? new Error(s.people.length ? 'DM을 보내지 못했어요. 받는 사람이 DM을 막아 두었거나 이제 관리진이 아니에요.' : 'DM 받을 사람을 먼저 골라주세요.');
    return { done: done.join(', '), bad: bad.join(', ') };
}
const data = new SlashCommandBuilder().setName('운영').setDescription('서버 운영에 필요한 것을 모아 봐요').setDMPermission(false).setDefaultMemberPermissions(P.ManageGuild)
    .addSubcommand(s => s.setName('주간보고').setDescription('지난 7일이나 하루의 가입, 채팅, 신고, 제재를 봐요')
        .addStringOption(o => o.setName('기간').setDescription('볼 기간 (기본: 지난 7일)').addChoices({ name: '지난 7일', value: 'week' }, { name: '어제 하루', value: 'yesterday' }, { name: '오늘 지금까지', value: 'today' })))
    .addSubcommand(s => s.setName('잠수').setDescription('오래 활동하지 않은 멤버를 봐요'))
    .addSubcommand(s => s.setName('부스트').setDescription('부스트한 멤버를 봐요'))
    .addSubcommand(s => addOptions(s.setName('부스트선물').setDescription('부스트하면 줄 포인트를 정해요'), boostStore.fields));
const command: Command = {
    data,
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        const sub = i.options.getSubcommand(); if (sub === '잠수') return inactiveCard(i.guild!); if (sub === '부스트') return boostCard(i.guild!); if (sub === '부스트선물') return settingsReply(i, 'boost', boostStore); return payload(i.guild!, undefined, (i.options.getString('기간') ?? 'week') as Span);
    }),
};
export const weekly: Feature = {
    id: 'weekly', store, commands: [command],
    tick: (client, now) => paused('weekly') ? undefined : eachGuild(store, 'manager', client, async g => {
        const s = store.settings(g.id); if (!s.enabled || !perkOpen('weekly', g.id, now) || !due(s, store.get(g.id).last, now)) return; store.update(g.id, d => { d.last = kstDay(now); }); await send(g, now);
    }),
    actions: { now: async c => { const r = await send(c.guild); return { toast: `${r.done}에게 보냈어요.`.replace(/^(#[^,]+)에게/, '$1에'), notes: r.bad ? [`${r.bad}에는 보내지 못했어요.`] : [] }; } },
    // DM에는 서버가 없어서 버튼에 적힌 서버에서 나를 빼요. 누른 사람 자신만 빠져요.
    interact: async (i, [what, guildId = '']) => {
        if (what !== 'stop' || !i.isButton()) return; const me = i.user.id, s = store.settings(guildId);
        if (s.people.includes(me)) { store.patch(guildId, { people: s.people.filter(x => x !== me) }); store.update(guildId, d => { d.stopped = [...new Set([...d.stopped, me])].slice(-50); }); }
        await i.reply({ content: '이제 이 서버의 보고서를 DM으로 보내지 않아요. 다시 받고 싶으면 대시보드의 운영 살림에서 나를 골라 주세요.', ephemeral: true });
    },
    sections: async c => {
        const s = store.settings(c.guild.id), d = store.get(c.guild.id), span = spanOf(s), e = report(c.guild, undefined, span).toJSON(), plain = (t: string) => t.replace(/<#(\d+)>/g, (_, id) => '#' + (c.guild.channels.cache.get(id)?.name ?? '없는 채널'));
        await loadPeople(c.guild, [...s.people, ...d.failed]);
        const ready = s.to === 'dm' ? s.people.length : s.channelId, warn = s.to !== 'channel' && d.failed.length ? [`지난번에 ${d.failed.map(x => nameOf(c.guild, x)).join(', ')} 님은 DM을 받지 못했어요. DM을 막아 두었거나 이제 관리진이 아닐 수 있어요.`] : [];
        return [
            { kind: 'intro', on: s.enabled, text: '가입, 퇴장, 채팅, 신고, 제재를 매주 또는 매일 정리해서 관리진 채널이나 관리자 DM으로 보내요.', commands: ['/운영 주간보고'], warn, buttons: ready ? [{ label: '지금 보내기', action: 'weekly.now', confirm: '지금 보고서를 보낼까요?' }] : [] },
            formSection('설정', store.fields, s, c.guild, { action: 'weekly.save' }),
            { kind: 'table', title: `${TITLE[span].slice(3)} 미리 보기`, head: ['항목', '숫자'], rows: (e.fields ?? []).map(f => [f.name, plain(f.value).replace(/\n/g, ' · ')]), empty: '아직 없어요.' },
            { kind: 'table', title: '보낸 기록', head: ['언제', '어디로'], rows: d.log.map(x => typeof x === 'number' ? [kstText(x), '채널'] : [kstText(x.at), x.to]), empty: '아직 보낸 적이 없어요.' },
        ] as Section[];
    },
};
