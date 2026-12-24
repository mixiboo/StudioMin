"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.petInvite = petInvite;
const discord_js_1 = require("discord.js");
const playPets_1 = require("../services/playPets");
const maintenance_1 = require("../services/maintenance");
function petInvite(guildId, userId) {
    if ((0, playPets_1.petOf)(guildId, userId) || (0, maintenance_1.isFeatureBlocked)('member', 'play'))
        return [];
    return [new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId('pet:open:home').setLabel('펫 데려오기').setEmoji('🥚').setStyle(discord_js_1.ButtonStyle.Success))];
}
