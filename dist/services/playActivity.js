"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WEEKDAYS = void 0;
exports.addVoiceMinute = addVoiceMinute;
exports.addChat = addChat;
exports.activityOf = activityOf;
exports.activityBoard = activityBoard;
exports.minutesText = minutesText;
exports.voicePeople = voicePeople;
const discord_js_1 = require("discord.js");
const fun_1 = require("./fun");
const playData_1 = require("./playData");
const KEEP_DAYS = 35;
function today(u, now) {
    const d = (0, fun_1.kstDate)(now), days = u.days ?? (u.days = {});
    if (!days[d]) {
        const old = (0, playData_1.addDays)(d, -KEEP_DAYS);
        for (const k of Object.keys(days))
            if (k < old)
                delete days[k];
        days[d] = [0, 0];
    }
    return days[d];
}
function addVoiceMinute(guildId, userId, now = Date.now()) { today((0, playData_1.playUser)(guildId, userId), now)[0]++; (0, playData_1.savePlaySoon)(); }
function addChat(guildId, userId, now = Date.now()) { today((0, playData_1.playUser)(guildId, userId), now)[1]++; (0, playData_1.savePlaySoon)(); }
exports.WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];
const sum = (a) => a.reduce((x, y) => x + y, 0);
function weekOf(u, start, i) { return exports.WEEKDAYS.map((_, d) => u.days?.[(0, playData_1.addDays)(start, d)]?.[i] || 0); }
function activityOf(guildId, userId, now = Date.now()) {
    const u = (0, playData_1.peekUser)(guildId, userId), start = (0, playData_1.weekStart)(now), last = (0, playData_1.addDays)(start, -7);
    const voice = weekOf(u, start, 0), prev = weekOf(u, last, 0), chat = weekOf(u, start, 1);
    const passed = exports.WEEKDAYS.findIndex((_, d) => (0, playData_1.addDays)(start, d) === (0, fun_1.kstDate)(now));
    const best = voice.indexOf(Math.max(...voice));
    const board = activityBoard(guildId, Infinity, now), i = board.findIndex(x => x.id === userId);
    return { start, today: passed, voice, prev, chat, total: sum(voice), prevTotal: sum(prev), prevSoFar: sum(prev.slice(0, passed + 1)), chatTotal: sum(chat), best: voice[best] ? best : null,
        rank: i < 0 ? null : i + 1, members: board.length, weeks: [3, 2, 1, 0].map(n => { const s = (0, playData_1.addDays)(start, -7 * n); return { start: s, total: sum(weekOf(u, s, 0)) }; }) };
}
function activityBoard(guildId, limit = 10, now = Date.now()) {
    const start = (0, playData_1.weekStart)(now);
    return Object.entries((0, playData_1.peekGuild)(guildId)?.users || {}).map(([id, u]) => ({ id, minutes: sum(weekOf(u, start, 0)) })).filter(x => x.minutes > 0).sort((a, b) => b.minutes - a.minutes).slice(0, limit);
}
function minutesText(m) { return m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}` : `${m}분`; }
function voicePeople(client) {
    const out = [];
    for (const guild of client.guilds.cache.values())
        for (const ch of guild.channels.cache.values()) {
            if ((ch.type !== discord_js_1.ChannelType.GuildVoice && ch.type !== discord_js_1.ChannelType.GuildStageVoice) || guild.afkChannelId === ch.id)
                continue;
            const humans = ch.members.filter(m => !m.user.bot);
            for (const m of humans.values())
                out.push({ guildId: guild.id, userId: m.id, together: humans.size > 1 && !m.voice.selfDeaf && !m.voice.serverDeaf });
        }
    return out;
}
