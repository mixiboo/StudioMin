import { whyFailed } from '../utils/botPerms';
import { StringSelectMenuInteraction, ChannelType, PermissionFlagsBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { claimButton, dropGone, findType, ticketOpened } from '../features/support/tickettype';
import { ticketSystem } from '../utils/ticketSystem';

export async function handleTicketMenuInteraction(interaction: StringSelectMenuInteraction) {
    if (!interaction.guild) return interaction.reply({ content: '이 기능은 서버에서만 사용할 수 있습니다.', ephemeral: true });
    dropGone(interaction.guild);
    if (ticketSystem.hasActiveTicket(interaction.guild.id, interaction.user.id)) return interaction.reply({ content: '❌ 이미 진행 중인 문의가 있습니다.', ephemeral: true });
    const setup = ticketSystem.getSetup(interaction.guild.id);
    if (!setup) return interaction.reply({ content: '티켓 시스템이 설정되지 않았습니다.', ephemeral: true });

    const type = findType(interaction.guild.id, interaction.values[0]);
    if (!type) return interaction.reply({ content: '문의 종류가 바뀌었어요. 새로 올라온 문의 패널에서 다시 골라 주세요.', ephemeral: true });
    await interaction.deferReply({ ephemeral: true });
    try {
        const category = await interaction.guild.channels.fetch(setup.categoryParent);
        const staffRole = await interaction.guild.roles.fetch(type.roleId && interaction.guild.roles.cache.has(type.roleId) ? type.roleId : setup.staffRole);
        if (!category || category.type !== ChannelType.GuildCategory) return interaction.editReply('카테고리를 찾을 수 없습니다.');
        if (!staffRole) return interaction.editReply('스태프 역할을 찾을 수 없습니다.');

        const ticketChannel = await interaction.guild.channels.create({
            name: `${type.name.replace(/[^\p{L}\p{N}]+/gu, '-')}-${interaction.user.username}`.slice(0, 100),
            type: ChannelType.GuildText,
            parent: category.id,
            permissionOverwrites: [
                { id: interaction.guild.id, deny: [PermissionFlagsBits.ViewChannel] },
                { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
                { id: staffRole.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
                { id: interaction.client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels] }
            ]
        });
        ticketSystem.addTicket(interaction.guild.id, { channelId: ticketChannel.id, userId: interaction.user.id, category: type.name, active: true });
        ticketOpened(interaction.guild.id, ticketChannel.id, interaction.user.id, type.name);

        const welcomeEmbed = new EmbedBuilder().setTitle(`📩 ${type.name}`).setDescription(`<@${interaction.user.id}> 님, <@&${staffRole.id}> 님.\n\n${type.guide || '문의 내용을 남겨주세요.'}`).setColor(0x5865F2).setTimestamp();
        const closeButton = new ButtonBuilder().setCustomId('close-ticket-button').setLabel('문의 종료').setStyle(ButtonStyle.Danger).setEmoji('🔒');
        await ticketChannel.send({ content: `<@${interaction.user.id}> <@&${staffRole.id}>`, embeds: [welcomeEmbed], components: [new ActionRowBuilder<ButtonBuilder>().addComponents(...claimButton(interaction.guild.id), closeButton)] });
        await interaction.editReply(`✅ 티켓이 생성되었습니다: <#${ticketChannel.id}>`);
    } catch (error) { await interaction.editReply(whyFailed(error, '티켓 생성 중 오류가 발생했습니다.')); }
}
