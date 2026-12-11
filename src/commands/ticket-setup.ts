import { SlashCommandBuilder } from 'discord.js';
import { ChatInputCommandInteraction, ChannelType, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, PermissionFlagsBits, TextChannel } from 'discord.js';
import { ticketSystem } from '../utils/ticketSystem';

export const data = new SlashCommandBuilder()
    .setName('티켓-설정')
    .setDescription('1:1 문의 티켓 시스템을 설정합니다.')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption(o => o.setName('패널-채널').setDescription('문의 패널을 보낼 채널').addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addRoleOption(o => o.setName('스태프-역할').setDescription('티켓을 관리할 스태프 역할').setRequired(true))
    .addChannelOption(o => o.setName('카테고리-부모').setDescription('티켓 채널이 생성될 카테고리').addChannelTypes(ChannelType.GuildCategory).setRequired(true))
    .addChannelOption(o => o.setName('로그-채널').setDescription('티켓 로그를 보낼 채널').addChannelTypes(ChannelType.GuildText).setRequired(true));

export async function execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) return interaction.reply({ content: '이 명령어는 서버에서만 사용할 수 있습니다.', ephemeral: true });
    const panelChannel = interaction.options.getChannel('패널-채널', true);
    const staffRole = interaction.options.getRole('스태프-역할', true);
    const categoryParent = interaction.options.getChannel('카테고리-부모', true);
    const logChannel = interaction.options.getChannel('로그-채널', true);

    ticketSystem.setSetup(interaction.guild.id, { panelChannel: panelChannel.id, staffRole: staffRole.id, categoryParent: categoryParent.id, logChannel: logChannel.id });
    if (panelChannel.type !== ChannelType.GuildText) return interaction.reply({ content: '패널 채널은 텍스트 채널이어야 합니다.', ephemeral: true });
    const textChannel = await interaction.guild.channels.fetch(panelChannel.id) as TextChannel;
    if (!textChannel) return interaction.reply({ content: '패널 채널을 찾을 수 없습니다.', ephemeral: true });

    await textChannel.send(ticketPanel());
    await interaction.reply({ content: `✅ 티켓 시스템이 설정되었습니다!\n패널: <#${panelChannel.id}>\n스태프: <@&${staffRole.id}>\n카테고리: <#${categoryParent.id}>\n로그: <#${logChannel.id}>`, ephemeral: true });
}

/** 1:1 문의 패널 메시지 (웹 대시보드에서도 씀) */
export function ticketPanel() {
    const embed = new EmbedBuilder().setTitle('📩 1:1 문의').setDescription('1:1 문의가 필요하신가요? 아래 드롭다운에서 문의 카테고리를 선택해주세요.').setColor(0x5865F2).setFooter({ text: '문의 카테고리를 선택하면 전용 채널이 생성됩니다.' });
    const selectMenu = new StringSelectMenuBuilder().setCustomId('create-ticket-menu').setPlaceholder('문의 카테고리를 선택해주세요').addOptions(
        { label: '일반 문의', description: '일반적인 문의 사항', value: 'general', emoji: '💬' },
        { label: '서버 신고 / 제보', description: '서버 내 문제점 신고 및 제보', value: 'report', emoji: '🚨' },
        { label: '이벤트 / 파트너십', description: '이벤트 및 파트너십 관련 문의', value: 'event', emoji: '🎉' }
    );
    return { embeds: [embed], components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(selectMenu)] };
}
