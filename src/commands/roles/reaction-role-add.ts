import { whyFailed } from '../../utils/botPerms';
import {
    ChatInputCommandInteraction,
    SlashCommandBuilder,
    PermissionFlagsBits,
    Role,
    Message,
} from "discord.js";
import { db } from "../../services/database";
import { t } from "../../services/localization";
import { successEmbed, errorEmbed } from "../../utils/embed";

export const data = new SlashCommandBuilder()
    .setName('반응역할추가')
    .setDescription(t("commands.reaction-role-add.description"))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addStringOption((option) =>
        option
            .setName('메시지id')
            .setDescription(t("commands.reaction-role-add.options.message_id"))
            .setRequired(true)
    )
    .addStringOption((option) =>
        option
            .setName('이모지')
            .setDescription(t("commands.reaction-role-add.options.emoji"))
            .setRequired(true)
    )
    .addRoleOption((option) =>
        option
            .setName('역할')
            .setDescription(t("commands.reaction-role-add.options.role"))
            .setRequired(true)
    );

export async function execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guildId || !interaction.channel) {
        return interaction.reply({
            embeds: [errorEmbed(t("errors.guild_only"))],
            ephemeral: true,
        });
    }

    const messageId = interaction.options.getString('메시지id', true);
    const emoji = interaction.options.getString('이모지', true);
    const role = interaction.options.getRole('역할', true) as Role;

    // Fetch the message
    let message: Message;
    try {
        message = await interaction.channel.messages.fetch(messageId);
    } catch (error) {
        return interaction.reply({
            embeds: [errorEmbed(t("commands.reaction-role-add.error_message_not_found"))],
            ephemeral: true,
        });
    }

    // Check if reaction role already exists
    const existing = await db.reactionRole.findUnique({
        where: {
            messageId_emoji: {
                messageId,
                emoji,
            },
        },
    });

    if (existing) {
        return interaction.reply({
            embeds: [errorEmbed(t("commands.reaction-role-add.error_already_exists"))],
            ephemeral: true,
        });
    }

    // Add reaction role to database
    await db.reactionRole.create({
        data: {
            guildId: interaction.guildId,
            messageId,
            channelId: interaction.channel.id,
            emoji,
            roleId: role.id,
        },
    });

    // Add reaction to message
    let note = '';
    try {
        await message.react(emoji);
    } catch (error) {
        // Emoji might be invalid, but we still save it
        note = `\n⚠️ 메시지에 반응은 달지 못했어요. ${whyFailed(error, "이모지가 맞는지 확인해 주세요.")}`;
    }

    return interaction.reply({
        embeds: [successEmbed(t("commands.reaction-role-add.success", { emoji, role: role.toString() }) + note)],
        ephemeral: true,
    });
}
