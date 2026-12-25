"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.historyMessage = historyMessage;
exports.execute = execute;
const botPerms_1 = require("../../utils/botPerms");
const discord_js_1 = require("discord.js");
const memberNotes_1 = require("../../services/memberNotes");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('메모')
    .setDescription('멤버에게 관리자 메모를 남기고 경고·신고 이력과 같이 봅니다.')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ModerateMembers)
    .addSubcommand(s => s.setName('추가').setDescription('메모를 남깁니다. 멤버에게는 보이지 않아요.')
    .addUserOption(o => o.setName('유저').setDescription('대상').setRequired(true))
    .addStringOption(o => o.setName('내용').setDescription('메모 내용').setRequired(true).setMaxLength(500))
    .addStringOption(o => o.setName('종류').setDescription('메모 종류 (기본: 메모)').addChoices(...Object.entries(memberNotes_1.NOTE_KINDS).map(([value, name]) => ({ name, value })))))
    .addSubcommand(s => s.setName('보기').setDescription('메모와 경고·신고 이력을 봅니다.')
    .addUserOption(o => o.setName('유저').setDescription('대상').setRequired(true)))
    .addSubcommand(s => s.setName('삭제').setDescription('메모를 지웁니다. 내가 쓴 메모만 지울 수 있어요(어드민은 모두).')
    .addUserOption(o => o.setName('유저').setDescription('대상').setRequired(true))
    .addIntegerOption(o => o.setName('번호').setDescription('보기에서 확인한 메모 번호').setMinValue(1).setRequired(true)));
const ICON = { memo: '📝', watch: '👀', good: '🌟', warn: '⚠️', report: '🚨' };
function historyMessage(guild, userId) {
    const notes = (0, memberNotes_1.notesOf)(guild.id, userId), list = (0, memberNotes_1.memberHistory)(guild, userId), lines = [];
    for (const h of list.slice(0, 20)) {
        const no = h.type === 'note' ? ` #${notes.findIndex(x => x.id === h.id) + 1}` : '';
        const line = `${ICON[h.kind]} **${h.label}${no}** ${(0, discord_js_1.escapeMarkdown)(h.text)} · ${h.by ? `<@${h.by}> ` : ''}<t:${Math.floor(h.at / 1000)}:R>`;
        if (lines.join('\n').length + line.length > 1800)
            break;
        lines.push(line);
    }
    return {
        content: `<@${userId}> 님의 기록 ${list.length}개 (관리진만 봐요)\n${lines.join('\n') || '메모, 경고, 신고가 없어요.'}${lines.length < list.length ? `\n외 ${list.length - lines.length}개는 대시보드에서 볼 수 있어요.` : ''}`,
        components: (0, dashboardLink_1.dashboardRows)([['notes', '대시보드에서 보기', '🌐']], guild.id), allowedMentions: { parse: [] },
    };
}
async function execute(i) {
    await i.deferReply({ ephemeral: true });
    try {
        if (!i.guild)
            throw new Error('서버에서만 사용할 수 있습니다.');
        const sub = i.options.getSubcommand(), user = i.options.getUser('유저', true);
        if (sub === '추가') {
            if (user.bot)
                throw new Error('봇에게는 메모를 남길 수 없어요.');
            const note = (0, memberNotes_1.addNote)(i.guild.id, user.id, i.user.id, i.options.getString('내용', true), i.options.getString('종류') ?? 'memo');
            await (0, opsShared_1.logOps)(i.guild, 'opsNote', '📝 관리자 메모 추가', [{ name: '대상', value: `<@${user.id}>`, inline: true }, { name: '종류', value: memberNotes_1.NOTE_KINDS[note.kind], inline: true }, { name: '쓴 사람', value: `<@${i.user.id}>`, inline: true }]);
            return i.editReply({ content: `✅ <@${user.id}> 님에게 메모를 남겼어요. 지금 메모 ${(0, memberNotes_1.notesOf)(i.guild.id, user.id).length}개`, allowedMentions: { parse: [] } });
        }
        if (sub === '삭제') {
            const note = (0, memberNotes_1.notesOf)(i.guild.id, user.id)[i.options.getInteger('번호', true) - 1];
            if (!note)
                throw new Error('그 번호의 메모가 없어요. /메모 보기에서 번호를 확인해주세요.');
            (0, memberNotes_1.removeNote)(i.guild.id, user.id, note.id, { id: i.user.id, member: i.member });
            return i.editReply(`✅ 메모를 지웠어요: ${(0, discord_js_1.escapeMarkdown)(note.text.slice(0, 100))}`);
        }
        return i.editReply(historyMessage(i.guild, user.id));
    }
    catch (error) {
        return i.editReply((0, botPerms_1.whyFailed)(error, '메모 처리에 실패했습니다.'));
    }
}
