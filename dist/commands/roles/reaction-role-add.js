"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../../utils/botPerms");
const discord_js_1 = require("discord.js");
const database_1 = require("../../services/database");
const localization_1 = require("../../services/localization");
const embed_1 = require("../../utils/embed");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('반응역할추가')
    .setDescription((0, localization_1.t)("commands.reaction-role-add.description"))
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageRoles)
    .addStringOption((option) => option
    .setName('메시지id')
    .setDescription((0, localization_1.t)("commands.reaction-role-add.options.message_id"))
    .setRequired(true))
    .addStringOption((option) => option
    .setName('이모지')
    .setDescription((0, localization_1.t)("commands.reaction-role-add.options.emoji"))
    .setRequired(true))
    .addRoleOption((option) => option
    .setName('역할')
    .setDescription((0, localization_1.t)("commands.reaction-role-add.options.role"))
    .setRequired(true));
async function execute(interaction) {
    if (!interaction.guildId || !interaction.channel) {
        return interaction.reply({
            embeds: [(0, embed_1.errorEmbed)((0, localization_1.t)("errors.guild_only"))],
            ephemeral: true,
        });
    }
    const messageId = interaction.options.getString('메시지id', true);
    const emoji = interaction.options.getString('이모지', true);
    const role = interaction.options.getRole('역할', true);
    let message;
    try {
        message = await interaction.channel.messages.fetch(messageId);
    }
    catch (error) {
        return interaction.reply({
            embeds: [(0, embed_1.errorEmbed)((0, localization_1.t)("commands.reaction-role-add.error_message_not_found"))],
            ephemeral: true,
        });
    }
    const existing = await database_1.db.reactionRole.findUnique({
        where: {
            messageId_emoji: {
                messageId,
                emoji,
            },
        },
    });
    if (existing) {
        return interaction.reply({
            embeds: [(0, embed_1.errorEmbed)((0, localization_1.t)("commands.reaction-role-add.error_already_exists"))],
            ephemeral: true,
        });
    }
    await database_1.db.reactionRole.create({
        data: {
            guildId: interaction.guildId,
            messageId,
            channelId: interaction.channel.id,
            emoji,
            roleId: role.id,
        },
    });
    let note = '';
    try {
        await message.react(emoji);
    }
    catch (error) {
        note = `\n⚠️ 메시지에 반응은 달지 못했어요. ${(0, botPerms_1.whyFailed)(error, "이모지가 맞는지 확인해 주세요.")}`;
    }
    return interaction.reply({
        embeds: [(0, embed_1.successEmbed)((0, localization_1.t)("commands.reaction-role-add.success", { emoji, role: role.toString() }) + note)],
        ephemeral: true,
    });
}
