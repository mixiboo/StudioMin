"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleBoostUpdate = handleBoostUpdate;
exports.handleBoostMessage = handleBoostMessage;
const discord_js_1 = require("discord.js");
const manageTemplates_1 = require("../services/manageTemplates");
const BOOST_TYPES = [discord_js_1.MessageType.GuildBoost, discord_js_1.MessageType.GuildBoostTier1, discord_js_1.MessageType.GuildBoostTier2, discord_js_1.MessageType.GuildBoostTier3];
async function handleBoostUpdate(before, after) {
    if ((0, manageTemplates_1.justBoosted)(before, after))
        await (0, manageTemplates_1.sendBoostThanks)(after);
}
async function handleBoostMessage(message) {
    if (!BOOST_TYPES.includes(message.type) || !message.guild)
        return;
    const member = message.member ?? await message.guild.members.fetch(message.author.id).catch(() => null);
    if (member)
        await (0, manageTemplates_1.sendBoostThanks)(member);
}
