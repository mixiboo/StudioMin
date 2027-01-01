"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.countVoiceMinutes = exports.countLeave = exports.countJoin = exports.statsEnabled = exports.kstParts = exports.KEEP_DAYS = void 0;
exports.setStatsEnabled = setStatsEnabled;
exports.countChat = countChat;
exports.handleStatsMessage = handleStatsMessage;
exports.statsReport = statsReport;
exports.tickStatsVoice = tickStatsVoice;
exports.flushStats = flushStats;
exports.startServerStats = startServerStats;
const discord_js_1 = require("discord.js");
const bots_1 = require("../bots");
const jsonStore_1 = require("../utils/jsonStore");
const maintenance_1 = require("./maintenance");
exports.KEEP_DAYS = 90;
const store = (0, jsonStore_1.guildStore)('SERVER_STATS_FILE', 'data/server-stats.json', () => ({ days: {} }));
const kstParts = (at) => { const d = new Date(at + 9 * 3600000); return { day: d.toISOString().slice(0, 10), hour: d.getUTCHours() }; };
exports.kstParts = kstParts;
const newDay = () => ({ m: 0, j: 0, l: 0, v: 0, h: Array(24).fill(0), c: {}, u: 0 });
const statsEnabled = (guildId) => !store.get(guildId).off;
exports.statsEnabled = statsEnabled;
function setStatsEnabled(guildId, on) { store.update(guildId, d => { d.off = !on; }); }
function bump(guildId, at, fn) {
    if (!(0, exports.statsEnabled)(guildId))
        return;
    store.touch(guildId, g => {
        const { day } = (0, exports.kstParts)(at);
        if (!g.days[day]) {
            for (const [k, d] of Object.entries(g.days)) {
                if (k < (0, exports.kstParts)(at - exports.KEEP_DAYS * 86400000).day) {
                    delete g.days[k];
                    continue;
                }
                if (d.seen) {
                    delete d.seen;
                    d.c = Object.fromEntries(Object.entries(d.c).sort((a, b) => b[1] - a[1]).slice(0, 30));
                }
            }
            g.days[day] = newDay();
            g.since ?? (g.since = day);
        }
        fn(g.days[day]);
    });
}
function countChat(guildId, channelId, userId, at = Date.now()) {
    bump(guildId, at, d => {
        d.m++;
        d.h[(0, exports.kstParts)(at).hour]++;
        d.c[channelId] = (d.c[channelId] || 0) + 1;
        d.seen ?? (d.seen = []);
        if (!d.seen.includes(userId)) {
            d.seen.push(userId);
            d.u++;
        }
    });
}
const countJoin = (guildId, members, at = Date.now()) => bump(guildId, at, d => { d.j++; if (members)
    d.members = members; });
exports.countJoin = countJoin;
const countLeave = (guildId, members, at = Date.now()) => bump(guildId, at, d => { d.l++; if (members)
    d.members = members; });
exports.countLeave = countLeave;
const countVoiceMinutes = (guildId, n, at = Date.now()) => bump(guildId, at, d => { d.v += n; });
exports.countVoiceMinutes = countVoiceMinutes;
function handleStatsMessage(m) {
    if (!m.guild || m.author.bot || m.webhookId || m.system)
        return;
    const ch = m.channel;
    countChat(m.guild.id, ch.isThread() && ch.parentId ? ch.parentId : m.channelId, m.author.id);
}
function statsReport(guildId, days, now = Date.now()) {
    if (![1, 7, 14, 30, 90].includes(days))
        throw new Error('기간은 7, 14, 30, 90일 중에서 골라주세요.');
    const g = store.get(guildId), dayAt = (n) => (0, exports.kstParts)(now - n * 86400000).day;
    const list = Array.from({ length: days }, (_, n) => { const day = dayAt(days - 1 - n), d = g.days[day]; return { day, messages: d?.m || 0, joins: d?.j || 0, leaves: d?.l || 0, voice: d?.v || 0, people: d?.u || 0 }; });
    const sum = (from, to) => { const t = { messages: 0, joins: 0, leaves: 0, voice: 0 }; for (let n = from; n < to; n++) {
        const d = g.days[dayAt(n)];
        if (d) {
            t.messages += d.m;
            t.joins += d.j;
            t.leaves += d.l;
            t.voice += d.v;
        }
    } return t; };
    const heat = Array.from({ length: 7 }, () => Array(24).fill(0)), hours = Array(24).fill(0), channels = {};
    for (const { day } of list) {
        const d = g.days[day];
        if (!d)
            continue;
        const wd = (new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7;
        d.h.forEach((n, h) => { heat[wd][h] += n; hours[h] += n; });
        for (const [c, n] of Object.entries(d.c))
            channels[c] = (channels[c] || 0) + n;
    }
    const comparable = days * 2 <= exports.KEEP_DAYS && !!g.since && g.since <= dayAt(days * 2 - 1);
    const peak = Math.max(...hours);
    return {
        enabled: !g.off, since: g.since ?? null, days: list, total: sum(0, days), previous: comparable ? sum(days, days * 2) : null,
        heat, hours, peakHour: peak ? hours.indexOf(peak) : null,
        channels: Object.entries(channels).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id, count]) => ({ id, count })),
    };
}
function tickStatsVoice(client) {
    if ((0, maintenance_1.isFeatureBlocked)('manager', 'stats'))
        return;
    for (const g of (0, bots_1.allGuilds)(client)) {
        const guild = (0, bots_1.botFor)('manager', g.id, client).guilds.cache.get(g.id) ?? g;
        let n = 0;
        for (const v of guild.voiceStates.cache.values()) {
            if (!v.channelId || v.channelId === guild.afkChannelId || v.member?.user.bot)
                continue;
            const t = v.channel?.type;
            if (t === discord_js_1.ChannelType.GuildVoice || t === discord_js_1.ChannelType.GuildStageVoice)
                n++;
        }
        if (n)
            (0, exports.countVoiceMinutes)(guild.id, n);
    }
}
function flushStats() { store.flushIfDirty(); }
function startServerStats(client) {
    const v = setInterval(() => { try {
        tickStatsVoice(client);
    }
    catch {
        console.error('서버 통계 음성 집계 실패');
    } }, 60000);
    v.unref();
    const s = setInterval(() => { try {
        flushStats();
    }
    catch {
        console.error('서버 통계 저장 실패');
    } }, 30000);
    s.unref();
}
