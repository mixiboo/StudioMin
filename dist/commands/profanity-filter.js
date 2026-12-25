"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../utils/botPerms");
const discord_js_1 = require("discord.js");
const profanity_1 = require("../services/profanity");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('욕설필터')
    .setDescription('TTS가 욕설을 읽지 않도록 거르는 필터를 관리합니다.')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('사용').setDescription('욕설 필터를 켜거나 끕니다. 기본값은 켜짐입니다.')
    .addBooleanOption(o => o.setName('켜기').setDescription('켜기 또는 끄기').setRequired(true)))
    .addSubcommand(s => s.setName('추가').setDescription('이 서버에서 추가로 막을 단어를 등록합니다.')
    .addStringOption(o => o.setName('단어').setDescription('막을 단어').setRequired(true).setMaxLength(30)))
    .addSubcommand(s => s.setName('삭제').setDescription('직접 등록한 차단 단어를 지웁니다.')
    .addStringOption(o => o.setName('단어').setDescription('지울 단어').setRequired(true).setMaxLength(30)))
    .addSubcommand(s => s.setName('예외추가').setDescription('욕설로 잘못 걸리는 일반 단어를 허용합니다.')
    .addStringOption(o => o.setName('단어').setDescription('허용할 단어').setRequired(true).setMaxLength(30)))
    .addSubcommand(s => s.setName('예외삭제').setDescription('허용한 단어를 지웁니다.')
    .addStringOption(o => o.setName('단어').setDescription('지울 단어').setRequired(true).setMaxLength(30)))
    .addSubcommand(s => s.setName('검사').setDescription('문장이 필터에 걸리는지 확인합니다.')
    .addStringOption(o => o.setName('문장').setDescription('확인할 문장').setRequired(true).setMaxLength(300)))
    .addSubcommand(s => s.setName('목록').setDescription('필터 상태와 등록한 단어를 확인합니다.'));
const list = (words) => words.length ? words.map(w => `\`${(0, discord_js_1.escapeMarkdown)(w)}\``).join(', ').slice(0, 1000) : '없음';
async function execute(i) {
    await i.deferReply({ ephemeral: true });
    try {
        if (!i.guildId)
            throw new Error('서버에서만 사용할 수 있습니다.');
        const sub = i.options.getSubcommand(), word = i.options.getString('단어') || '';
        if (sub === '사용') {
            const on = i.options.getBoolean('켜기', true);
            (0, profanity_1.setFilterEnabled)(i.guildId, on);
            return i.editReply(on ? '✅ 욕설 필터를 켰어요. 욕설이 들어간 글은 읽지 않아요.' : '✅ 욕설 필터를 껐어요.');
        }
        if (sub === '추가') {
            (0, profanity_1.addWord)(i.guildId, 'blocked', word);
            return i.editReply(`✅ 차단 단어 \`${(0, discord_js_1.escapeMarkdown)(word.trim())}\`를 추가했어요.`);
        }
        if (sub === '삭제') {
            (0, profanity_1.removeWord)(i.guildId, 'blocked', word);
            return i.editReply(`✅ 차단 단어 \`${(0, discord_js_1.escapeMarkdown)(word.trim())}\`를 지웠어요.`);
        }
        if (sub === '예외추가') {
            (0, profanity_1.addWord)(i.guildId, 'allowed', word);
            return i.editReply(`✅ 예외 단어 \`${(0, discord_js_1.escapeMarkdown)(word.trim())}\`를 추가했어요.`);
        }
        if (sub === '예외삭제') {
            (0, profanity_1.removeWord)(i.guildId, 'allowed', word);
            return i.editReply(`✅ 예외 단어 \`${(0, discord_js_1.escapeMarkdown)(word.trim())}\`를 지웠어요.`);
        }
        if (sub === '검사') {
            const hit = (0, profanity_1.findProfanity)(i.options.getString('문장', true), i.guildId, true);
            return i.editReply(hit ? `🚫 필터에 걸려요. (걸린 표현: ||${(0, discord_js_1.escapeMarkdown)(hit)}||)` : '✅ 필터에 걸리지 않아요.');
        }
        const g = (0, profanity_1.filterSettings)(i.guildId);
        return i.editReply(`필터: **${g.enabled ? '켜짐' : '꺼짐'}**\n기본 욕설 목록은 항상 적용돼요.\n추가 차단 단어: ${list(g.blocked)}\n예외 단어: ${list(g.allowed)}`);
    }
    catch (error) {
        return i.editReply((0, botPerms_1.whyFailed)(error, '욕설 필터 처리에 실패했습니다.'));
    }
}
