"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const database_1 = require("../../services/database");
const localization_1 = require("../../services/localization");
const embed_1 = require("../../utils/embed");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('반응역할제거')
    .setDescription((0, localization_1.t)("commands.reaction-role-remove.description"))
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageRoles)
    .addStringOption((option) => option
    .setName('메시지id')
    .setDescription((0, localization_1.t)("commands.reaction-role-remove.options.message_id"))
    .setRequired(true))
    .addStringOption((option) => option
    .setName('이모지')
    .setDescription((0, localization_1.t)("commands.reaction-role-remove.options.emoji"))
    .setRequired(true));
async function execute(interaction) {
    if (!interaction.guildId) {
        return interaction.reply({
            embeds: [(0, embed_1.errorEmbed)((0, localization_1.t)("errors.guild_only"))],
            ephemeral: true,
        });
    }
    const messageId = interaction.options.getString('메시지id', true);
    const emoji = interaction.options.getString('이모지', true);
    const reactionRole = await database_1.db.reactionRole.findUnique({
        where: {
            messageId_emoji: {
                messageId,
                emoji,
            },
        },
    });
    if (!reactionRole) {
        return interaction.reply({
            embeds: [(0, embed_1.errorEmbed)((0, localization_1.t)("commands.reaction-role-remove.error_not_found"))],
            ephemeral: true,
        });
    }
    await database_1.db.reactionRole.delete({
        where: {
            id: reactionRole.id,
        },
    });
    return interaction.reply({
        embeds: [(0, embed_1.successEmbed)((0, localization_1.t)("commands.reaction-role-remove.success"))],
        ephemeral: true,
    });
}
