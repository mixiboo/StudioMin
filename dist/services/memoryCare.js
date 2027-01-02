"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.KEEP_FOR_LOG = exports.KEEP = void 0;
exports.forgetOldMessages = forgetOldMessages;
exports.careMemory = careMemory;
exports.startMemoryCare = startMemoryCare;
const bots_1 = require("../bots");
const botHealth_1 = require("./botHealth");
const serverLog_1 = require("./serverLog");
const HOUR = 3600000, EVERY = 5 * 60000;
exports.KEEP = HOUR, exports.KEEP_FOR_LOG = 7 * 24 * HOUR;
const FULL = 0.9;
function forgetOldMessages(client, now = Date.now()) {
    let n = 0;
    const keepOf = new Map();
    for (const ch of client.channels.cache.values()) {
        const cache = ch.messages?.cache;
        if (!cache?.size)
            continue;
        const guildId = ch.guildId ?? '';
        let keep = keepOf.get(guildId);
        if (keep === undefined)
            keepOf.set(guildId, keep = guildId && (0, bots_1.handles)(client, 'manager', guildId) && (0, serverLog_1.keepsOldMessages)(guildId) ? exports.KEEP_FOR_LOG : exports.KEEP);
        n += cache.sweep((m) => now - m.createdTimestamp > keep && !(m.author?.id === client.user?.id && m.components?.length));
    }
    return n;
}
let lastFull = 0;
async function careMemory(clients, now = Date.now(), mem = (0, botHealth_1.memory)()) {
    for (const c of clients)
        if (c?.isReady())
            forgetOldMessages(c, now);
    if (mem.used / mem.total < FULL || now - lastFull < HOUR)
        return;
    lastFull = now;
    console.log(`[램 정리] 램을 ${Math.round(mem.used / mem.total * 100)}% 쓰고 있어서 비웠어요. ${await botHealth_1.fixes.ram()}`);
}
function startMemoryCare(clients) {
    setInterval(() => { void careMemory(clients).catch(e => console.warn('[램 정리] 정리하지 못했어요:', e?.message)); }, EVERY).unref();
}
