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
    .setName('킥')
    .setDescription(t("commands.kick.description"))
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption((option) =>
        option
            .setName('유저')
            .setDescription(t("commands.kick.options.user"))
            .setRequired(true)
    )
    .addStringOption((option) =>
        option
            .setName('사유')
            .setDescription(t("commands.kick.options.reason"))
            .setRequired(false)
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

    const targetMember = await interaction.guild.members.fetch(targetUser.id);
    const executor = interaction.member as GuildMember;

    // Check if target is the executor
    if (targetUser.id === interaction.user.id) {
        return interaction.reply({
            embeds: [errorEmbed(t("commands.kick.error_self"))],
            ephemeral: true,
        });
    }

    // Check role hierarchy
    if (targetMember.roles.highest.position >= executor.roles.highest.position) {
        return interaction.reply({
            embeds: [errorEmbed(t("commands.kick.error_hierarchy"))],
            ephemeral: true,
        });
    }

    // Check bot's role hierarchy
    const botMember = await interaction.guild.members.fetchMe();
    if (targetMember.roles.highest.position >= botMember.roles.highest.position) {
        return interaction.reply({
            embeds: [errorEmbed(t("commands.kick.error_bot_hierarchy"))],
            ephemeral: true,
        });
    }

    try {
        // 이의 제기를 켠 서버면 본인에게 먼저 알려요(추방한 뒤에는 DM을 보낼 수 없어요).
        const why = interaction.options.getString('사유') || '사유 없음';
        await withNotice(interaction.guild, { kind: 'kick', userId: targetUser.id, reason: why, by: interaction.user.id }, () => targetMember.kick(reason));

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
                action: "kick",
                reason,
            },
        });

        return interaction.reply({
            embeds: [successEmbed(t("commands.kick.success", { user: targetUser.tag, reason }))],
        });
    } catch (error) {
        console.error("추방 오류:", error);
        return interaction.reply({
            embeds: [errorEmbed(whyFailed(error, t("errors.unknown_error")))],
            ephemeral: true,
        });
    }
}
