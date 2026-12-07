import {
    ChatInputCommandInteraction,
    SlashCommandBuilder,
    PermissionFlagsBits,
    TextChannel,
} from "discord.js";
import { t } from "../../services/localization";
import { createEmbed, successEmbed } from "../../utils/embed";

export const data = new SlashCommandBuilder()
    .setName('반응역할패널')
    .setDescription(t("commands.reaction-role-panel.description"))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addStringOption((option) =>
        option
            .setName('제목')
            .setDescription(t("commands.reaction-role-panel.options.title"))
            .setRequired(true)
    )
    .addStringOption((option) =>
        option
            .setName('설명')
            .setDescription(t("commands.reaction-role-panel.options.description"))
            .setRequired(false)
    );

export async function execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.channel || !(interaction.channel instanceof TextChannel)) {
        return interaction.reply({
            content: t("errors.guild_only"),
            ephemeral: true,
        });
    }

    const title = interaction.options.getString('제목', true);
    const description = interaction.options.getString('설명') || "아래 이모지를 클릭하여 역할을 받으세요!";

    const panelEmbed = createEmbed("primary")
        .setTitle(title)
        .setDescription(description);

    const message = await interaction.channel.send({ embeds: [panelEmbed] });

    return interaction.reply({
        embeds: [successEmbed(t("commands.reaction-role-panel.panel_created", { messageId: message.id }))],
        ephemeral: true,
    });
}
