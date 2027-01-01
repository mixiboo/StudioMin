import { ChannelType, type Client, type Guild, type Message } from 'discord.js';
import { allGuilds, botFor } from '../bots';
import { guildStore } from '../utils/jsonStore';
import { isFeatureBlocked } from './maintenance';

// 서버 통계: 하루 채팅량, 가입·퇴장, 음성 시간, 활발한 시간대를 세요. 숫자만 저장하고 메시지 내용은 저장하지 않아요.
// 날짜와 시간은 한국 시간이에요. 최근 90일만 남겨요.

export interface DayStat {
    m: number; j: number; l: number; v: number;   // 채팅, 가입, 퇴장, 음성(분)
    h: number[];                                    // 시간대별 채팅 24칸
    c: Record<string, number>;                      // 채널별 채팅
    u: number;                                      // 채팅한 사람 수
    seen?: string[];                                // 오늘 채팅한 사람(하루가 지나면 지우고 숫자만 남겨요)
    members?: number;                               // 그날 마지막 멤버 수
}
type Data = { off?: boolean; since?: string; days: Record<string, DayStat> };
export const KEEP_DAYS = 90;
const store = guildStore<Data>('SERVER_STATS_FILE', 'data/server-stats.json', () => ({ days: {} }));

export const kstParts = (at: number) => { const d = new Date(at + 9 * 3_600_000); return { day: d.toISOString().slice(0, 10), hour: d.getUTCHours() }; };
const newDay = (): DayStat => ({ m: 0, j: 0, l: 0, v: 0, h: Array(24).fill(0), c: {}, u: 0 });
export const statsEnabled = (guildId: string) => !store.get(guildId).off;
export function setStatsEnabled(guildId: string, on: boolean) { store.update(guildId, d => { d.off = !on; }); }

function bump(guildId: string, at: number, fn: (d: DayStat) => void) {
    if (!statsEnabled(guildId)) return;
    store.touch(guildId, g => {
        const { day } = kstParts(at);
        if (!g.days[day]) {
            // 새 날이 되면 지난 날의 사람 목록은 지우고, 채널은 많이 쓴 30개만 남겨요.
            for (const [k, d] of Object.entries(g.days)) {
                if (k < kstParts(at - KEEP_DAYS * 86_400_000).day) { delete g.days[k]; continue; }
                if (d.seen) { delete d.seen; d.c = Object.fromEntries(Object.entries(d.c).sort((a, b) => b[1] - a[1]).slice(0, 30)); }
            }
            g.days[day] = newDay(); g.since ??= day;
        }
        fn(g.days[day]);
    });
}
export function countChat(guildId: string, channelId: string, userId: string, at = Date.now()) {
    bump(guildId, at, d => {
        d.m++; d.h[kstParts(at).hour]++; d.c[channelId] = (d.c[channelId] || 0) + 1;
        d.seen ??= []; if (!d.seen.includes(userId)) { d.seen.push(userId); d.u++; }
    });
}
export const countJoin = (guildId: string, members?: number, at = Date.now()) => bump(guildId, at, d => { d.j++; if (members) d.members = members; });
export const countLeave = (guildId: string, members?: number, at = Date.now()) => bump(guildId, at, d => { d.l++; if (members) d.members = members; });
export const countVoiceMinutes = (guildId: string, n: number, at = Date.now()) => bump(guildId, at, d => { d.v += n; });

export function handleStatsMessage(m: Message) {
    if (!m.guild || m.author.bot || m.webhookId || m.system) return;
    const ch = m.channel; // 스레드는 원래 채널로 모아요
    countChat(m.guild.id, ch.isThread() && ch.parentId ? ch.parentId : m.channelId, m.author.id);
}

/** 최근 days일을 하루도 빠짐없이(없는 날은 0) 돌려줘요. 바로 앞 같은 기간과 비교도 해요. */
export function statsReport(guildId: string, days: number, now = Date.now()) {
    if (![1, 7, 14, 30, 90].includes(days)) throw new Error('기간은 7, 14, 30, 90일 중에서 골라주세요.');
    const g = store.get(guildId), dayAt = (n: number) => kstParts(now - n * 86_400_000).day;
    const list = Array.from({ length: days }, (_, n) => { const day = dayAt(days - 1 - n), d = g.days[day]; return { day, messages: d?.m || 0, joins: d?.j || 0, leaves: d?.l || 0, voice: d?.v || 0, people: d?.u || 0 }; });
    const sum = (from: number, to: number) => { const t = { messages: 0, joins: 0, leaves: 0, voice: 0 }; for (let n = from; n < to; n++) { const d = g.days[dayAt(n)]; if (d) { t.messages += d.m; t.joins += d.j; t.leaves += d.l; t.voice += d.v; } } return t; };
    // 요일(월~일) x 시간 채팅 수
    const heat = Array.from({ length: 7 }, () => Array(24).fill(0) as number[]), hours = Array(24).fill(0) as number[], channels: Record<string, number> = {};
    for (const { day } of list) {
        const d = g.days[day]; if (!d) continue;
        const wd = (new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7;
        d.h.forEach((n, h) => { heat[wd][h] += n; hours[h] += n; });
        for (const [c, n] of Object.entries(d.c)) channels[c] = (channels[c] || 0) + n;
    }
    // 앞 기간을 다 모으지 못했으면(기록을 시작한 지 얼마 안 됐으면) 비교하지 않아요.
    const comparable = days * 2 <= KEEP_DAYS && !!g.since && g.since <= dayAt(days * 2 - 1);
    const peak = Math.max(...hours);
    return {
        enabled: !g.off, since: g.since ?? null, days: list, total: sum(0, days), previous: comparable ? sum(days, days * 2) : null,
        heat, hours, peakHour: peak ? hours.indexOf(peak) : null,
        channels: Object.entries(channels).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id, count]) => ({ id, count })),
    };
}

export function tickStatsVoice(client: Client) {
    if (isFeatureBlocked('manager', 'stats')) return;
    for (const g of allGuilds(client)) {
        const guild: Guild = botFor('manager', g.id, client).guilds.cache.get(g.id) ?? g;
        let n = 0;
        for (const v of guild.voiceStates.cache.values()) {
            if (!v.channelId || v.channelId === guild.afkChannelId || v.member?.user.bot) continue;
            const t = v.channel?.type; if (t === ChannelType.GuildVoice || t === ChannelType.GuildStageVoice) n++;
        }
        if (n) countVoiceMinutes(guild.id, n);
    }
}
export function flushStats() { store.flushIfDirty(); }
export function startServerStats(client: Client) {
    const v = setInterval(() => { try { tickStatsVoice(client); } catch { console.error('서버 통계 음성 집계 실패'); } }, 60_000); v.unref();
    const s = setInterval(() => { try { flushStats(); } catch { console.error('서버 통계 저장 실패'); } }, 30_000); s.unref();
}
