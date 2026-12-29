import { PermissionFlagsBits as P, SlashCommandBuilder, type ActionRowBuilder, type ChatInputCommandInteraction, type Guild } from 'discord.js';
import { recentMod } from '../../services/modActivity';
import { managerGuild, textChannelOf } from '../../services/opsShared';
import { listReports } from '../../services/reports';
import { statsReport } from '../../services/serverStats';
import { perkOpen } from '../../services/voteUnlock';
import { withDashboard } from '../../utils/dashboardLink';
import { F, addOptions, answer, card, eachGuild, featureStore, formSection, kstDay, kstMinutes, kstText, paused, settingsReply, type Command, type Feature, type Section } from '../kit';
import { boostCard, store as boostStore } from '../members/boost';
import { inactiveCard } from '../members/inactive';

// 39. 주간 보고서: 한 주의 가입, 퇴장, 채팅, 신고, 제재를 관리진 채널에 올려요.

const DAYS = { mon: '월요일', tue: '화요일', wed: '수요일', thu: '목요일', fri: '금요일', sat: '토요일', sun: '일요일' } as const, WD = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
type Day = keyof typeof DAYS;
export const store = featureStore('weekly', {
    enabled: F.toggle(false, '매주 보고서 올리기'),
    channelId: F.channel('올릴 채널', { auto: { name: '주간-보고서', topic: '한 주 동안의 서버 소식이 올라오는 관리진 채널이에요.', when: s => !!s.enabled }, hint: '비우면 관리진만 보는 채널을 만들어요' }),
    day: F.select<Day>('mon', DAYS, '요일'), time: F.time('09:00', '시각'),
}, () => ({ last: '', log: [] as number[] }), {
    after: (guild, next, before) => {
        // 이미 지난 시각으로 정했으면 오늘은 건너뛰고 다음 주부터 올려요.
        if (next.enabled && (!before.enabled || next.day !== before.day || next.time !== before.time) && due(next, '')) { store.update(guild.id, d => { d.last = kstDay(); }); return `오늘 ${next.time}은 지나서 다음 주 ${DAYS[next.day]}부터 올려요.`; }
    },
});
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
/** 지금 올릴 때인가요? 봇이 꺼져 있었어도 12시간 안에는 올려요. */
export function due(s: { day: string; time: string }, last: string, now = Date.now()) {
    const late = kstMinutes(now) - minutes(s.time); return WD[new Date(now + 9 * 3_600_000).getUTCDay()] === s.day && last !== kstDay(now) && late >= 0 && late < 720;
}
export function report(g: Guild, now = Date.now()) {
    const guild = managerGuild(g), r = statsReport(guild.id, 7, now), from = now - 7 * 86_400_000, reps = listReports(guild.id).filter(x => x.at >= from && x.at <= now), open = listReports(guild.id).filter(x => x.status === 'open').length, all = recentMod(guild.id, 100), mods = all.filter(x => x.at >= from && x.at <= now);
    const diff = (k: 'messages' | 'joins' | 'leaves' | 'voice') => { const p = r.previous?.[k]; if (p === undefined) return ''; const d = r.total[k] - p; return d ? ` (지난주보다 ${d > 0 ? '+' : ''}${d.toLocaleString('ko-KR')})` : ' (지난주와 같아요)'; }, n = (x: number) => x.toLocaleString('ko-KR');
    const kinds: Record<string, number> = {}; for (const x of mods) kinds[x.label] = (kinds[x.label] ?? 0) + 1;
    const best = [...r.days].sort((a, b) => b.messages - a.messages)[0];
    return card('info', '📊 지난 7일 서버 소식', r.enabled ? '' : '서버 통계가 꺼져 있어서 채팅과 가입 숫자는 새로 세지 않아요.', [
        ['👋 들어온 멤버', `${n(r.total.joins)}명${diff('joins')}`, true], ['🚪 나간 멤버', `${n(r.total.leaves)}명${diff('leaves')}`, true], ['👥 지금 멤버', `${n(guild.memberCount)}명`, true],
        ['💬 채팅', `${n(r.total.messages)}개${diff('messages')}`, true], ['🎧 음성', `${n(Math.round(r.total.voice / 60))}시간`, true], ['🚨 신고', `${reps.length}건${open ? ` · 아직 처리하지 않은 신고 ${open}건` : ''}`, true],
        ['🔨 제재', `${mods.length}건${mods.length && mods.length === all.length && all.length >= 30 ? ' 이상' : ''}${mods.length ? `\n${Object.entries(kinds).map(([k, v]) => `${k} ${v}`).join(' · ')}` : ''}`],
        ...(best?.messages ? [['🔥 가장 활발한 날', `${best.day.slice(5).replace('-', '월 ')}일 · 채팅 ${n(best.messages)}개`] as [string, string]] : []),
        ...(r.channels.length ? [['📌 많이 쓴 채널', r.channels.slice(0, 3).map(c => `<#${c.id}> ${n(c.count)}개`).join('\n')] as [string, string]] : []),
    ]);
}
const payload = (g: Guild, now?: number) => ({ embeds: [report(g, now)], components: withDashboard([] as ActionRowBuilder<any>[], 'operations', g.id) });
async function send(g: Guild, now = Date.now()) {
    const guild = managerGuild(g), ch = textChannelOf(guild, store.settings(guild.id).channelId); if (!ch) throw new Error('보고서를 올릴 채널을 먼저 정해 주세요.');
    await ch.send(payload(guild, now)); store.update(guild.id, d => { d.log = [now, ...d.log].slice(0, 20); }); return ch;
}
const data = new SlashCommandBuilder().setName('운영').setDescription('서버 운영에 필요한 것을 모아 봐요').setDMPermission(false).setDefaultMemberPermissions(P.ManageGuild)
    .addSubcommand(s => s.setName('주간보고').setDescription('지난 7일의 가입, 채팅, 신고, 제재를 봐요'))
    .addSubcommand(s => s.setName('잠수').setDescription('오래 활동하지 않은 멤버를 봐요'))
    .addSubcommand(s => s.setName('부스트').setDescription('부스트한 멤버를 봐요'))
    .addSubcommand(s => addOptions(s.setName('부스트선물').setDescription('부스트하면 줄 포인트를 정해요'), boostStore.fields));
const command: Command = {
    data,
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        const sub = i.options.getSubcommand(); if (sub === '잠수') return inactiveCard(i.guild!); if (sub === '부스트') return boostCard(i.guild!); if (sub === '부스트선물') return settingsReply(i, 'boost', boostStore); return payload(i.guild!);
    }),
};
export const weekly: Feature = {
    id: 'weekly', store, commands: [command],
    tick: (client, now) => paused('weekly') ? undefined : eachGuild(store, 'manager', client, async g => {
        const s = store.settings(g.id); if (!s.enabled || !perkOpen('weekly', g.id, now) || !due(s, store.get(g.id).last, now)) return; store.update(g.id, d => { d.last = kstDay(now); }); await send(g, now);
    }),
    actions: { now: async c => ({ toast: `#${(await send(c.guild)).name}에 올렸어요.` }) },
    sections: c => {
        const s = store.settings(c.guild.id), e = report(c.guild).toJSON(), log = store.get(c.guild.id).log, plain = (t: string) => t.replace(/<#(\d+)>/g, (_, id) => '#' + (c.guild.channels.cache.get(id)?.name ?? '없는 채널'));
        return [
            { kind: 'intro', on: s.enabled, text: '한 주 동안의 가입, 퇴장, 채팅, 신고, 제재를 정리해서 관리진 채널에 올려요.', commands: ['/운영 주간보고'], buttons: s.channelId ? [{ label: '지금 올리기', action: 'weekly.now', confirm: '지금 보고서를 채널에 올릴까요?' }] : [] },
            formSection('설정', store.fields, s, c.guild, { action: 'weekly.save' }),
            { kind: 'table', title: '지난 7일 미리 보기', head: ['항목', '숫자'], rows: (e.fields ?? []).map(f => [f.name, plain(f.value).replace(/\n/g, ' · ')]), empty: '아직 없어요.' },
            { kind: 'table', title: '올린 기록', head: ['언제'], rows: log.map(x => [kstText(x)]), empty: '아직 올린 적이 없어요.' },
        ] as Section[];
    },
};
