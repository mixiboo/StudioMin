"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const database_1 = require("../../services/database");
const joinRoles_1 = require("../../services/joinRoles");
const localization_1 = require("../../services/localization");
const embed_1 = require("../../utils/embed");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('환영설정')
    .setDescription((0, localization_1.t)("commands.welcome-setup.description"))
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addChannelOption((option) => option
    .setName('채널')
    .setDescription((0, localization_1.t)("commands.welcome-setup.options.channel"))
    .setRequired(true))
    .addRoleOption((option) => option
    .setName('역할')
    .setDescription((0, localization_1.t)("commands.welcome-setup.options.role"))
    .setRequired(false))
    .addStringOption((option) => option
    .setName('메시지')
    .setDescription((0, localization_1.t)("commands.welcome-setup.options.message"))
    .setRequired(false));
async function execute(interaction) {
    if (!interaction.guildId) {
        return interaction.reply({
            embeds: [(0, embed_1.errorEmbed)((0, localization_1.t)("errors.guild_only"))],
            ephemeral: true,
        });
    }
    const channel = interaction.options.getChannel('채널', true);
    const role = interaction.options.getRole('역할');
    const message = interaction.options.getString('메시지');
    const why = role && interaction.guild ? (0, joinRoles_1.joinRoleBlocker)(interaction.guild, role.id) : null;
    if (why)
        return interaction.reply({ embeds: [(0, embed_1.errorEmbed)(why)], ephemeral: true });
    await database_1.db.guild.upsert({
        where: { id: interaction.guildId },
        update: {
            welcomeChannelId: channel.id,
            ...(role && { autoRoleId: role.id }),
            ...(message && { welcomeMessage: message }),
        },
        create: {
            id: interaction.guildId,
            welcomeChannelId: channel.id,
            ...(role && { autoRoleId: role.id }),
            ...(message && { welcomeMessage: message }),
        },
    });
    const responseMessage = role
        ? (0, localization_1.t)("commands.welcome-setup.success", { channel: channel.toString(), role: role.toString() })
        : (0, localization_1.t)("commands.welcome-setup.success_no_role", { channel: channel.toString() });
    return interaction.reply({
        embeds: [(0, embed_1.successEmbed)(responseMessage)],
        ephemeral: true,
    });
}
