"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleTicketMenuInteraction = handleTicketMenuInteraction;
const botPerms_1 = require("../utils/botPerms");
const discord_js_1 = require("discord.js");
const tickettype_1 = require("../features/support/tickettype");
const ticketSystem_1 = require("../utils/ticketSystem");
async function handleTicketMenuInteraction(interaction) {
    if (!interaction.guild)
        return interaction.reply({ content: '이 기능은 서버에서만 사용할 수 있습니다.', ephemeral: true });
    (0, tickettype_1.dropGone)(interaction.guild);
    if (ticketSystem_1.ticketSystem.hasActiveTicket(interaction.guild.id, interaction.user.id))
        return interaction.reply({ content: '❌ 이미 진행 중인 문의가 있습니다.', ephemeral: true });
    const setup = ticketSystem_1.ticketSystem.getSetup(interaction.guild.id);
    if (!setup)
        return interaction.reply({ content: '티켓 시스템이 설정되지 않았습니다.', ephemeral: true });
    const type = (0, tickettype_1.findType)(interaction.guild.id, interaction.values[0]);
    if (!type)
        return interaction.reply({ content: '문의 종류가 바뀌었어요. 새로 올라온 문의 패널에서 다시 골라 주세요.', ephemeral: true });
    await interaction.deferReply({ ephemeral: true });
    try {
        const category = await interaction.guild.channels.fetch(setup.categoryParent);
        const staffRole = await interaction.guild.roles.fetch(type.roleId && interaction.guild.roles.cache.has(type.roleId) ? type.roleId : setup.staffRole);
        if (!category || category.type !== discord_js_1.ChannelType.GuildCategory)
            return interaction.editReply('카테고리를 찾을 수 없습니다.');
        if (!staffRole)
            return interaction.editReply('스태프 역할을 찾을 수 없습니다.');
        const ticketChannel = await interaction.guild.channels.create({
            name: `${type.name.replace(/[^\p{L}\p{N}]+/gu, '-')}-${interaction.user.username}`.slice(0, 100),
            type: discord_js_1.ChannelType.GuildText,
            parent: category.id,
            permissionOverwrites: [
                { id: interaction.guild.id, deny: [discord_js_1.PermissionFlagsBits.ViewChannel] },
                { id: interaction.user.id, allow: [discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.ReadMessageHistory] },
                { id: staffRole.id, allow: [discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.ReadMessageHistory] },
                { id: interaction.client.user.id, allow: [discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.ReadMessageHistory, discord_js_1.PermissionFlagsBits.ManageChannels] }
            ]
        });
        ticketSystem_1.ticketSystem.addTicket(interaction.guild.id, { channelId: ticketChannel.id, userId: interaction.user.id, category: type.name, active: true });
        (0, tickettype_1.ticketOpened)(interaction.guild.id, ticketChannel.id, interaction.user.id, type.name);
        const welcomeEmbed = new discord_js_1.EmbedBuilder().setTitle(`📩 ${type.name}`).setDescription(`<@${interaction.user.id}> 님, <@&${staffRole.id}> 님.\n\n${type.guide || '문의 내용을 남겨주세요.'}`).setColor(0x5865F2).setTimestamp();
        const closeButton = new discord_js_1.ButtonBuilder().setCustomId('close-ticket-button').setLabel('문의 종료').setStyle(discord_js_1.ButtonStyle.Danger).setEmoji('🔒');
        await ticketChannel.send({ content: `<@${interaction.user.id}> <@&${staffRole.id}>`, embeds: [welcomeEmbed], components: [new discord_js_1.ActionRowBuilder().addComponents(...(0, tickettype_1.claimButton)(interaction.guild.id), closeButton)] });
        await interaction.editReply(`✅ 티켓이 생성되었습니다: <#${ticketChannel.id}>`);
    }
    catch (error) {
        await interaction.editReply((0, botPerms_1.whyFailed)(error, '티켓 생성 중 오류가 발생했습니다.'));
    }
}
