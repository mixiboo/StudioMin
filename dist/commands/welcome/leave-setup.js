"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const database_1 = require("../../services/database");
const localization_1 = require("../../services/localization");
const embed_1 = require("../../utils/embed");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('퇴장설정')
    .setDescription((0, localization_1.t)("commands.leave-setup.description"))
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addChannelOption((option) => option
    .setName('채널')
    .setDescription((0, localization_1.t)("commands.leave-setup.options.channel"))
    .setRequired(true))
    .addStringOption((option) => option
    .setName('메시지')
    .setDescription((0, localization_1.t)("commands.leave-setup.options.message"))
    .setRequired(false));
async function execute(interaction) {
    if (!interaction.guildId) {
        return interaction.reply({
            embeds: [(0, embed_1.errorEmbed)((0, localization_1.t)("errors.guild_only"))],
            ephemeral: true,
        });
    }
    const channel = interaction.options.getChannel('채널', true);
    const message = interaction.options.getString('메시지');
    await database_1.db.guild.upsert({
        where: { id: interaction.guildId },
        update: {
            leaveChannelId: channel.id,
            ...(message && { leaveMessage: message }),
        },
        create: {
            id: interaction.guildId,
            leaveChannelId: channel.id,
            ...(message && { leaveMessage: message }),
        },
    });
    return interaction.reply({
        embeds: [(0, embed_1.successEmbed)((0, localization_1.t)("commands.leave-setup.success"))],
        ephemeral: true,
    });
}
