"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../utils/botPerms");
const discord_js_1 = require("discord.js");
const ttsDictionary_1 = require("../services/ttsDictionary");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('발음사전')
    .setDescription('TTS가 단어를 읽는 법을 서버별로 정합니다.')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('추가').setDescription('단어와 읽는 법을 등록합니다. 예: ㅋㅋ → 크크')
    .addStringOption(o => o.setName('단어').setDescription('바꿀 단어').setRequired(true).setMaxLength(30))
    .addStringOption(o => o.setName('읽기').setDescription('대신 읽을 말').setRequired(true).setMaxLength(50)))
    .addSubcommand(s => s.setName('삭제').setDescription('등록한 단어를 지웁니다.')
    .addStringOption(o => o.setName('단어').setDescription('지울 단어').setRequired(true).setMaxLength(30)))
    .addSubcommand(s => s.setName('목록').setDescription('등록된 발음 사전을 확인합니다.'));
async function execute(i) {
    await i.deferReply({ ephemeral: true });
    try {
        if (!i.guildId)
            throw new Error('서버에서만 사용할 수 있습니다.');
        const sub = i.options.getSubcommand();
        if (sub === '추가') {
            const w = i.options.getString('단어', true).trim(), r = i.options.getString('읽기', true).trim();
            (0, ttsDictionary_1.setPronunciation)(i.guildId, w, r);
            return i.editReply(`✅ 이제 \`${(0, discord_js_1.escapeMarkdown)(w)}\`를 "${(0, discord_js_1.escapeMarkdown)(r)}"(이)라고 읽어요.`);
        }
        if (sub === '삭제') {
            const w = i.options.getString('단어', true);
            (0, ttsDictionary_1.removePronunciation)(i.guildId, w);
            return i.editReply(`✅ \`${(0, discord_js_1.escapeMarkdown)(w.trim())}\`를 사전에서 지웠어요.`);
        }
        const entries = Object.entries((0, ttsDictionary_1.dictionary)(i.guildId));
        if (!entries.length)
            return i.editReply('등록된 단어가 없어요. `/발음사전 추가`로 등록해보세요.');
        let text = `📖 발음 사전 ${entries.length}개\n`;
        for (const [w, r] of entries) {
            const line = `\`${(0, discord_js_1.escapeMarkdown)(w)}\` → ${(0, discord_js_1.escapeMarkdown)(r)}\n`;
            if (text.length + line.length > 1900) {
                text += '…';
                break;
            }
            text += line;
        }
        return i.editReply(text);
    }
    catch (error) {
        return i.editReply((0, botPerms_1.whyFailed)(error, '발음 사전 처리에 실패했습니다.'));
    }
}
