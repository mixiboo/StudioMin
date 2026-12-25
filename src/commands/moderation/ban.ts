import { whyFailed } from '../../utils/botPerms';
import {
    ChatInputCommandInteraction,
    SlashCommandBuilder,
    PermissionFlagsBits,
    GuildMember,
} from "discord.js";
import { db } from "../../services/database";
import { t } from "../../services/localization";
import { withNotice } from "../../services/sanctionNotice";
import { successEmbed, errorEmbed } from "../../utils/embed";

export const data = new SlashCommandBuilder()
    .setName('밴')
    .setDescription(t("commands.ban.description"))
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption((option) =>
        option
            .setName('유저')
            .setDescription(t("commands.ban.options.user"))
            .setRequired(true)
    )
    .addStringOption((option) =>
        option
            .setName('사유')
            .setDescription(t("commands.ban.options.reason"))
            .setRequired(false)
    )
    .addIntegerOption((option) =>
        option
            .setName('삭제일수')
            .setDescription(t("commands.ban.options.delete_days"))
            .setRequired(false)
            .setMinValue(0)
            .setMaxValue(7)
    );

export async function execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guildId || !interaction.guild) {
        return interaction.reply({
            embeds: [errorEmbed(t("errors.guild_only"))],
            ephemeral: true,
        });
    }

    const targetUser = interaction.options.getUser('유저', true);
    const reason = interaction.options.getString('사유') || "No reason provided";
    const deleteDays = interaction.options.getInteger('삭제일수') || 0;

    const executor = interaction.member as GuildMember;

    // Check if target is the executor
    if (targetUser.id === interaction.user.id) {
        return interaction.reply({
            embeds: [errorEmbed(t("commands.ban.error_self"))],
            ephemeral: true,
        });
    }

    // Try to fetch member (they might not be in server)
    let targetMember: GuildMember | null = null;
    try {
        targetMember = await interaction.guild.members.fetch(targetUser.id);
    } catch (error) {
        // User not in server, can still ban by ID
    }

    // Check role hierarchy if member exists
    if (targetMember) {
        if (targetMember.roles.highest.position >= executor.roles.highest.position) {
            return interaction.reply({
                embeds: [errorEmbed(t("commands.ban.error_hierarchy"))],
                ephemeral: true,
            });
        }

        const botMember = await interaction.guild.members.fetchMe();
        if (targetMember.roles.highest.position >= botMember.roles.highest.position) {
            return interaction.reply({
                embeds: [errorEmbed(t("commands.ban.error_bot_hierarchy"))],
                ephemeral: true,
            });
        }
    }

    try {
        // 이의 제기를 켠 서버면 본인에게 먼저 알려요(차단한 뒤에는 DM을 보낼 수 없어요).
        const guild = interaction.guild, why = interaction.options.getString('사유') || '사유 없음';
        await withNotice(guild, { kind: 'ban', userId: targetUser.id, reason: why, by: interaction.user.id }, () => guild.members.ban(targetUser.id, {
            reason,
            deleteMessageSeconds: deleteDays * 24 * 60 * 60,
        }));

        // Ensure guild record exists (avoid foreign key violations)
        await db.guild.upsert({
            where: { id: interaction.guildId },
            update: {},
            create: { id: interaction.guildId },
        });

        // Log to database
        await db.moderationLog.create({
            data: {
                guildId: interaction.guildId,
                moderatorId: interaction.user.id,
                targetId: targetUser.id,
                action: "ban",
                reason,
            },
        });

        return interaction.reply({
            embeds: [successEmbed(t("commands.ban.success", { user: targetUser.tag, reason }))],
        });
    } catch (error) {
        console.error("차단 오류:", error);
        return interaction.reply({
            embeds: [errorEmbed(whyFailed(error, t("errors.unknown_error")))],
            ephemeral: true,
        });
    }
}
