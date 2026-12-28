import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js';
import { termsMessage } from '../services/consentGate';

// /약관: 이용약관과 개인정보 처리방침을 읽고, 동의하거나 동의를 취소해요. 동의하지 않은 사람도 쓸 수 있어요.

export const data = new SlashCommandBuilder()
    .setName('약관')
    .setDescription('이용약관과 개인정보 처리방침을 보고, 동의하거나 취소해요.')
    .setDMPermission(false);

export async function execute(i: ChatInputCommandInteraction) {
    return i.reply({ ...termsMessage(i.user.id), ephemeral: true });
}
