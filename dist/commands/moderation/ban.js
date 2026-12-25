"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../../utils/botPerms");
const discord_js_1 = require("discord.js");
const database_1 = require("../../services/database");
const localization_1 = require("../../services/localization");
const sanctionNotice_1 = require("../../services/sanctionNotice");
const embed_1 = require("../../utils/embed");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('밴')
    .setDescription((0, localization_1.t)("commands.ban.description"))
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.BanMembers)
    .addUserOption((option) => option
    .setName('유저')
    .setDescription((0, localization_1.t)("commands.ban.options.user"))
    .setRequired(true))
    .addStringOption((option) => option
    .setName('사유')
    .setDescription((0, localization_1.t)("commands.ban.options.reason"))
    .setRequired(false))
    .addIntegerOption((option) => option
    .setName('삭제일수')
    .setDescription((0, localization_1.t)("commands.ban.options.delete_days"))
    .setRequired(false)
    .setMinValue(0)
    .setMaxValue(7));
async function execute(interaction) {
    if (!interaction.guildId || !interaction.guild) {
        return interaction.reply({
            embeds: [(0, embed_1.errorEmbed)((0, localization_1.t)("errors.guild_only"))],
            ephemeral: true,
        });
    }
    const targetUser = interaction.options.getUser('유저', true);
    const reason = interaction.options.getString('사유') || "No reason provided";
    const deleteDays = interaction.options.getInteger('삭제일수') || 0;
    const executor = interaction.member;
    if (targetUser.id === interaction.user.id) {
        return interaction.reply({
            embeds: [(0, embed_1.errorEmbed)((0, localization_1.t)("commands.ban.error_self"))],
            ephemeral: true,
        });
    }
    let targetMember = null;
    try {
        targetMember = await interaction.guild.members.fetch(targetUser.id);
    }
    catch (error) {
    }
    if (targetMember) {
        if (targetMember.roles.highest.position >= executor.roles.highest.position) {
            return interaction.reply({
                embeds: [(0, embed_1.errorEmbed)((0, localization_1.t)("commands.ban.error_hierarchy"))],
                ephemeral: true,
            });
        }
        const botMember = await interaction.guild.members.fetchMe();
        if (targetMember.roles.highest.position >= botMember.roles.highest.position) {
            return interaction.reply({
                embeds: [(0, embed_1.errorEmbed)((0, localization_1.t)("commands.ban.error_bot_hierarchy"))],
                ephemeral: true,
            });
        }
    }
    try {
        const guild = interaction.guild, why = interaction.options.getString('사유') || '사유 없음';
        await (0, sanctionNotice_1.withNotice)(guild, { kind: 'ban', userId: targetUser.id, reason: why, by: interaction.user.id }, () => guild.members.ban(targetUser.id, {
            reason,
            deleteMessageSeconds: deleteDays * 24 * 60 * 60,
        }));
        await database_1.db.guild.upsert({
            where: { id: interaction.guildId },
            update: {},
            create: { id: interaction.guildId },
        });
        await database_1.db.moderationLog.create({
            data: {
                guildId: interaction.guildId,
                moderatorId: interaction.user.id,
                targetId: targetUser.id,
                action: "ban",
                reason,
            },
        });
        return interaction.reply({
            embeds: [(0, embed_1.successEmbed)((0, localization_1.t)("commands.ban.success", { user: targetUser.tag, reason }))],
        });
    }
    catch (error) {
        console.error("차단 오류:", error);
        return interaction.reply({
            embeds: [(0, embed_1.errorEmbed)((0, botPerms_1.whyFailed)(error, (0, localization_1.t)("errors.unknown_error")))],
            ephemeral: true,
        });
    }
}
