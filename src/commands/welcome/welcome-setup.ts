import {
    ChatInputCommandInteraction,
    SlashCommandBuilder,
    PermissionFlagsBits,
    TextChannel,
    Role,
} from "discord.js";
import { db } from "../../services/database";
import { t } from "../../services/localization";
import { successEmbed, errorEmbed } from "../../utils/embed";

export const data = new SlashCommandBuilder()
    .setName('환영설정')
    .setDescription(t("commands.welcome-setup.description"))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((option) =>
        option
            .setName('채널')
            .setDescription(t("commands.welcome-setup.options.channel"))
            .setRequired(true)
    )
    .addRoleOption((option) =>
        option
            .setName('역할')
            .setDescription(t("commands.welcome-setup.options.role"))
            .setRequired(false)
    )
    .addStringOption((option) =>
        option
            .setName('메시지')
            .setDescription(t("commands.welcome-setup.options.message"))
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
    const role = interaction.options.getRole('역할') as Role | null;
    const message = interaction.options.getString('메시지');

    await db.guild.upsert({
        where: { id: interaction.guildId },
        update: {
            welcomeChannelId: channel.id,
            autoRoleId: role?.id,
            ...(message && { welcomeMessage: message }),
        },
        create: {
            id: interaction.guildId,
            welcomeChannelId: channel.id,
            autoRoleId: role?.id,
            ...(message && { welcomeMessage: message }),
        },
    });

    const responseMessage = role
        ? t("commands.welcome-setup.success", { channel: channel.toString(), role: role.toString() })
        : t("commands.welcome-setup.success_no_role", { channel: channel.toString() });

    return interaction.reply({
        embeds: [successEmbed(responseMessage)],
        ephemeral: true,
    });
}
