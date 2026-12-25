import { SlashCommandBuilder, ChatInputCommandInteraction } from 'discord.js';
import { sourceLine } from '../utils/credits';
export const data = new SlashCommandBuilder().setName('핑').setDescription('봇의 응답 속도를 확인합니다.');
export async function execute(i: ChatInputCommandInteraction) { return i.reply({ content: `🏓 응답 지연: ${i.client.ws.ping}ms\n-# ${sourceLine()}`, flags: ['Ephemeral', 'SuppressEmbeds'] }); }
