"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.heldBy = exports.canSlow = exports.slowStore = void 0;
exports.hold = hold;
exports.release = release;
exports.heldChannels = heldChannels;
const discord_js_1 = require("discord.js");
const kit_1 = require("./kit");
exports.slowStore = (0, kit_1.featureStore)('slowmode', {}, () => ({ channels: {} }));
const canSlow = (c) => !!c && [discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildVoice, discord_js_1.ChannelType.GuildForum].includes(c.type);
exports.canSlow = canSlow;
const now = (c) => c.rateLimitPerUser ?? 0, put = (g, id, h) => exports.slowStore.update(g.id, d => { d.channels = { ...d.channels }; if (h)
    d.channels[id] = h;
else
    delete d.channels[id]; });
const heldBy = (guildId, channelId, name) => exports.slowStore.get(guildId).channels[channelId]?.holds[name];
exports.heldBy = heldBy;
async function hold(c, name, seconds, reason = '느린 모드') {
    if (!(0, exports.canSlow)(c))
        return;
    const old = exports.slowStore.get(c.guild.id).channels[c.id], mine = old && old.set === now(c) ? old : { base: now(c), holds: {} };
    const holds = { ...mine.holds, [name]: seconds }, set = Math.max(mine.base, ...Object.values(holds));
    put(c.guild, c.id, { base: mine.base, set, holds });
    try {
        if (now(c) !== set)
            await c.setRateLimitPerUser(set, reason);
    }
    catch (e) {
        put(c.guild, c.id, old ?? null);
        throw e;
    }
}
async function release(c, name, reason = '느린 모드 풀기') {
    if (!(0, exports.canSlow)(c))
        return;
    const old = exports.slowStore.get(c.guild.id).channels[c.id];
    if (!old || old.holds[name] === undefined)
        return;
    const { [name]: _, ...holds } = old.holds, left = Object.keys(holds).length > 0;
    if (old.set !== now(c))
        return put(c.guild, c.id, null);
    const set = Math.max(old.base, ...Object.values(holds));
    if (now(c) !== set)
        await c.setRateLimitPerUser(set, reason);
    put(c.guild, c.id, left ? { base: old.base, set, holds } : null);
}
function heldChannels(guild, name) {
    const all = Object.entries(exports.slowStore.get(guild.id).channels).filter(([, h]) => h.holds[name] !== undefined).map(([id]) => id);
    if (guild.available !== false)
        for (const id of all)
            if (!guild.channels.cache.has(id))
                put(guild, id, null);
    return all.filter(id => guild.channels.cache.has(id));
}
