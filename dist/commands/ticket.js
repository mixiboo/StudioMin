"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
exports.closeTicket = closeTicket;
const discord_js_1 = require("discord.js");
const transcript_1 = require("../features/support/transcript");
const ticketSystem_1 = require("../utils/ticketSystem");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('티켓')
    .setDescription('티켓 관리 명령어')
    .addSubcommand(subcommand => subcommand
    .setName('닫기')
    .setDescription('현재 티켓을 닫습니다.'));
async function execute(interaction) {
    if (!interaction.guild) {
        await interaction.reply({ content: '이 명령어는 서버에서만 사용할 수 있습니다.', ephemeral: true });
        return;
    }
    if (interaction.options.getSubcommand() === '닫기')
        await handleClose(interaction);
}
async function handleClose(interaction) {
    if (!interaction.guild || !interaction.channel) {
        await interaction.reply({ content: '이 명령어는 서버의 티켓 채널에서만 사용할 수 있습니다.', ephemeral: true });
        return;
    }
    const ticket = ticketSystem_1.ticketSystem.getTicketByChannel(interaction.guild.id, interaction.channel.id);
    if (!ticket) {
        await interaction.reply({ content: '이 채널은 티켓 채널이 아닙니다.', ephemeral: true });
        return;
    }
    await closeTicket(interaction);
}
async function closeTicket(interaction) {
    if (!interaction.guild || !interaction.channel)
        return;
    const setup = ticketSystem_1.ticketSystem.getSetup(interaction.guild.id);
    if (!setup) {
        if (!interaction.replied && !interaction.deferred)
            await interaction.reply({ content: '티켓 시스템이 설정되지 않았습니다.', ephemeral: true });
        else
            await interaction.editReply('티켓 시스템이 설정되지 않았습니다.');
        return;
    }
    if ((0, transcript_1.isEnding)(interaction.channel.id)) {
        if (!interaction.replied && !interaction.deferred)
            await interaction.reply({ content: '이미 닫고 있어요. 잠시만 기다려 주세요.', ephemeral: true });
        else
            await interaction.editReply('이미 닫고 있어요. 잠시만 기다려 주세요.');
        return;
    }
    if (!interaction.replied && !interaction.deferred)
        await interaction.reply('⏳ 5초 뒤 티켓이 종료됩니다...');
    else
        await interaction.editReply('⏳ 5초 뒤 티켓이 종료됩니다...');
    await (0, transcript_1.ticketEnding)(interaction.guild, interaction.channel.id, interaction.user.id);
    await new Promise(resolve => setTimeout(resolve, 5000));
    ticketSystem_1.ticketSystem.closeTicket(interaction.guild.id, interaction.channel.id);
    if (interaction.channel.type === discord_js_1.ChannelType.GuildText)
        await interaction.channel.delete('티켓 종료');
}
