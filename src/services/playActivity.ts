import { ChannelType, type Client } from 'discord.js';
import { kstDate } from './fun';
import { addDays, peekGuild, peekUser, playUser, savePlaySoon, weekStart, type PlayUser } from './playData';

// 음성방 활동 통계: 날짜마다 음성 시간(분)과 채팅 수를 세요. 최근 5주만 남겨요.

const KEEP_DAYS = 35;
function today(u: PlayUser, now: number): [number, number] {
    const d = kstDate(now), days = u.days ??= {};
    if (!days[d]) {
        const old = addDays(d, -KEEP_DAYS);
        for (const k of Object.keys(days)) if (k < old) delete days[k];
        days[d] = [0, 0];
    }
    return days[d];
}
export function addVoiceMinute(guildId: string, userId: string, now = Date.now()) { today(playUser(guildId, userId), now)[0]++; savePlaySoon(); }
export function addChat(guildId: string, userId: string, now = Date.now()) { today(playUser(guildId, userId), now)[1]++; savePlaySoon(); }

export const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
function weekOf(u: PlayUser, start: string, i: 0 | 1) { return WEEKDAYS.map((_, d) => u.days?.[addDays(start, d)]?.[i] || 0); }
/** 이번 주(월~일)와 지난주 음성 시간, 최근 4주 합계 */
export function activityOf(guildId: string, userId: string, now = Date.now()) {
    const u = peekUser(guildId, userId), start = weekStart(now), last = addDays(start, -7);
    const voice = weekOf(u, start, 0), prev = weekOf(u, last, 0), chat = weekOf(u, start, 1);
    const passed = WEEKDAYS.findIndex((_, d) => addDays(start, d) === kstDate(now));
    const best = voice.indexOf(Math.max(...voice));
    const board = activityBoard(guildId, Infinity, now), i = board.findIndex(x => x.id === userId);
    return { start, today: passed, voice, prev, chat, total: sum(voice), prevTotal: sum(prev), prevSoFar: sum(prev.slice(0, passed + 1)), chatTotal: sum(chat), best: voice[best] ? best : null,
        rank: i < 0 ? null : i + 1, members: board.length, weeks: [3, 2, 1, 0].map(n => { const s = addDays(start, -7 * n); return { start: s, total: sum(weekOf(u, s, 0)) }; }) };
}
export type Activity = ReturnType<typeof activityOf>;
export function activityBoard(guildId: string, limit = 10, now = Date.now()) {
    const start = weekStart(now);
    return Object.entries(peekGuild(guildId)?.users || {}).map(([id, u]) => ({ id, minutes: sum(weekOf(u, start, 0)) })).filter(x => x.minutes > 0).sort((a, b) => b.minutes - a.minutes).slice(0, limit);
}
export function minutesText(m: number) { return m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}` : `${m}분`; }

/** 지금 음성 채널에 있는 사람들. together는 두 명 이상 있고 소리를 듣고 있는 상태(미션에 세는 시간)예요. 잠수 채널은 빼요. */
export function voicePeople(client: Client) {
    const out: { guildId: string; userId: string; together: boolean }[] = [];
    for (const guild of client.guilds.cache.values()) for (const ch of guild.channels.cache.values()) {
        if ((ch.type !== ChannelType.GuildVoice && ch.type !== ChannelType.GuildStageVoice) || guild.afkChannelId === ch.id) continue;
        const humans = ch.members.filter(m => !m.user.bot);
        for (const m of humans.values()) out.push({ guildId: guild.id, userId: m.id, together: humans.size > 1 && !m.voice.selfDeaf && !m.voice.serverDeaf });
    }
    return out;
}
