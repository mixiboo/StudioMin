"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const discord_js_2 = require("discord.js");
const tickettype_1 = require("../features/support/tickettype");
const ticketSystem_1 = require("../utils/ticketSystem");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('티켓-설정')
    .setDescription('1:1 문의 티켓 시스템을 설정합니다.')
    .setDefaultMemberPermissions(discord_js_2.PermissionFlagsBits.Administrator)
    .addChannelOption(o => o.setName('패널-채널').setDescription('문의 패널을 보낼 채널').addChannelTypes(discord_js_2.ChannelType.GuildText).setRequired(true))
    .addRoleOption(o => o.setName('스태프-역할').setDescription('티켓을 관리할 스태프 역할').setRequired(true))
    .addChannelOption(o => o.setName('카테고리-부모').setDescription('티켓 채널이 생성될 카테고리').addChannelTypes(discord_js_2.ChannelType.GuildCategory).setRequired(true))
    .addChannelOption(o => o.setName('로그-채널').setDescription('티켓 로그를 보낼 채널').addChannelTypes(discord_js_2.ChannelType.GuildText).setRequired(true));
async function execute(interaction) {
    if (!interaction.guild)
        return interaction.reply({ content: '이 명령어는 서버에서만 사용할 수 있습니다.', ephemeral: true });
    const panelChannel = interaction.options.getChannel('패널-채널', true);
    const staffRole = interaction.options.getRole('스태프-역할', true);
    const categoryParent = interaction.options.getChannel('카테고리-부모', true);
    const logChannel = interaction.options.getChannel('로그-채널', true);
    ticketSystem_1.ticketSystem.setSetup(interaction.guild.id, { panelChannel: panelChannel.id, staffRole: staffRole.id, categoryParent: categoryParent.id, logChannel: logChannel.id });
    if (panelChannel.type !== discord_js_2.ChannelType.GuildText)
        return interaction.reply({ content: '패널 채널은 텍스트 채널이어야 합니다.', ephemeral: true });
    const textChannel = await interaction.guild.channels.fetch(panelChannel.id);
    if (!textChannel)
        return interaction.reply({ content: '패널 채널을 찾을 수 없습니다.', ephemeral: true });
    await (0, tickettype_1.postTicketPanel)(interaction.guild.id, textChannel);
    await interaction.reply({ content: `✅ 티켓 시스템이 설정되었습니다!\n패널: <#${panelChannel.id}>\n스태프: <@&${staffRole.id}>\n카테고리: <#${categoryParent.id}>\n로그: <#${logChannel.id}>`, ephemeral: true });
}
