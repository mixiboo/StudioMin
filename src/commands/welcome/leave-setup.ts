import {
    ChatInputCommandInteraction,
    SlashCommandBuilder,
    PermissionFlagsBits,
    TextChannel,
} from "discord.js";
import { db } from "../../services/database";
import { t } from "../../services/localization";
import { successEmbed, errorEmbed } from "../../utils/embed";

export const data = new SlashCommandBuilder()
    .setName('퇴장설정')
    .setDescription(t("commands.leave-setup.description"))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((option) =>
        option
            .setName('채널')
            .setDescription(t("commands.leave-setup.options.channel"))
            .setRequired(true)
    )
    .addStringOption((option) =>
        option
            .setName('메시지')
            .setDescription(t("commands.leave-setup.options.message"))
            .setRequired(false)
    );

export async function execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guildId) {
        return interaction.reply({
            embeds: [errorEmbed(t("errors.guild_only"))],
            ephemeral: true,
        });
    }

    const channel = interaction.options.getChannel('채널', true) as TextChannel;
    const message = interaction.options.getString('메시지');

    await db.guild.upsert({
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
        embeds: [successEmbed(t("commands.leave-setup.success"))],
        ephemeral: true,
    });
}
