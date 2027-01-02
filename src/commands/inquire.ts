import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { managerClient } from '../bots';
import { openInquiry } from '../services/inquiry';

// /문의: 봇에 대해 궁금한 점이나 불편한 점을 채널에서 바로 개발자에게 물어봐요. DM으로 보내는 문의와 같은 곳으로 가요.

export const data = new SlashCommandBuilder()
    .setName('문의')
    .setDescription('봇에 대해 궁금한 점이나 불편한 점을 개발자에게 물어봐요.')
    .setDMPermission(false);

export const execute = (i: ChatInputCommandInteraction) => openInquiry(i, managerClient() && i.client === managerClient() ? 'manager' : 'member');
