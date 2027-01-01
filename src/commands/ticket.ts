import { SlashCommandBuilder, ChatInputCommandInteraction, ChannelType } from 'discord.js';
import { isEnding, ticketEnding } from '../features/support/transcript';
import { ticketSystem } from '../utils/ticketSystem';

export const data = new SlashCommandBuilder()
    .setName('티켓')
    .setDescription('티켓 관리 명령어')
    .addSubcommand(subcommand =>
        subcommand
            .setName('닫기')
            .setDescription('현재 티켓을 닫습니다.')
    );

export async function execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) {
        await interaction.reply({ content: '이 명령어는 서버에서만 사용할 수 있습니다.', ephemeral: true });
        return;
    }

    if (interaction.options.getSubcommand() === '닫기') await handleClose(interaction);
}

async function handleClose(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild || !interaction.channel) {
        await interaction.reply({ content: '이 명령어는 서버의 티켓 채널에서만 사용할 수 있습니다.', ephemeral: true });
        return;
    }

    const ticket = ticketSystem.getTicketByChannel(interaction.guild.id, interaction.channel.id);
    if (!ticket) {
        await interaction.reply({ content: '이 채널은 티켓 채널이 아닙니다.', ephemeral: true });
        return;
    }

    await closeTicket(interaction);
}

export async function closeTicket(interaction: ChatInputCommandInteraction | any) {
    if (!interaction.guild || !interaction.channel) return;

    const setup = ticketSystem.getSetup(interaction.guild.id);
    if (!setup) {
        if (!interaction.replied && !interaction.deferred) await interaction.reply({ content: '티켓 시스템이 설정되지 않았습니다.', ephemeral: true });
        else await interaction.editReply('티켓 시스템이 설정되지 않았습니다.');
        return;
    }

    if (isEnding(interaction.channel.id)) {
        if (!interaction.replied && !interaction.deferred) await interaction.reply({ content: '이미 닫고 있어요. 잠시만 기다려 주세요.', ephemeral: true });
        else await interaction.editReply('이미 닫고 있어요. 잠시만 기다려 주세요.');
        return;
    }
    if (!interaction.replied && !interaction.deferred) await interaction.reply('⏳ 5초 뒤 티켓이 종료됩니다...');
    else await interaction.editReply('⏳ 5초 뒤 티켓이 종료됩니다...');

    // 대화를 파일로 보관하고, 문의한 사람에게 만족도를 물어봐요. 실패해도 티켓은 닫아요.
    await ticketEnding(interaction.guild, interaction.channel.id, interaction.user.id);

    await new Promise(resolve => setTimeout(resolve, 5000));
    ticketSystem.closeTicket(interaction.guild.id, interaction.channel.id);
    if (interaction.channel.type === ChannelType.GuildText) await interaction.channel.delete('티켓 종료');
}
