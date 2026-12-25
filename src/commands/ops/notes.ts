import { whyFailed } from '../../utils/botPerms';
import { ChatInputCommandInteraction, PermissionFlagsBits, SlashCommandBuilder, escapeMarkdown, type Guild, type GuildMember } from 'discord.js';
import { NOTE_KINDS, addNote, memberHistory, notesOf, removeNote } from '../../services/memberNotes';
import { logOps } from '../../services/opsShared';
import { dashboardRows } from '../../utils/dashboardLink';

export const data = new SlashCommandBuilder()
    .setName('메모')
    .setDescription('멤버에게 관리자 메모를 남기고 경고·신고 이력과 같이 봅니다.')
    .setDMPermission(false)
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addSubcommand(s => s.setName('추가').setDescription('메모를 남깁니다. 멤버에게는 보이지 않아요.')
        .addUserOption(o => o.setName('유저').setDescription('대상').setRequired(true))
        .addStringOption(o => o.setName('내용').setDescription('메모 내용').setRequired(true).setMaxLength(500))
        .addStringOption(o => o.setName('종류').setDescription('메모 종류 (기본: 메모)').addChoices(...Object.entries(NOTE_KINDS).map(([value, name]) => ({ name, value })))))
    .addSubcommand(s => s.setName('보기').setDescription('메모와 경고·신고 이력을 봅니다.')
        .addUserOption(o => o.setName('유저').setDescription('대상').setRequired(true)))
    .addSubcommand(s => s.setName('삭제').setDescription('메모를 지웁니다. 내가 쓴 메모만 지울 수 있어요(어드민은 모두).')
        .addUserOption(o => o.setName('유저').setDescription('대상').setRequired(true))
        .addIntegerOption(o => o.setName('번호').setDescription('보기에서 확인한 메모 번호').setMinValue(1).setRequired(true)));

const ICON: Record<string, string> = { memo: '📝', watch: '👀', good: '🌟', warn: '⚠️', report: '🚨' };
/** /메모 보기와 우클릭 '관리자 메모'가 같이 써요. */
export function historyMessage(guild: Guild, userId: string) {
    const notes = notesOf(guild.id, userId), list = memberHistory(guild, userId), lines: string[] = [];
    for (const h of list.slice(0, 20)) {
        const no = h.type === 'note' ? ` #${notes.findIndex(x => x.id === h.id) + 1}` : '';
        const line = `${ICON[h.kind]} **${h.label}${no}** ${escapeMarkdown(h.text)} · ${h.by ? `<@${h.by}> ` : ''}<t:${Math.floor(h.at / 1000)}:R>`;
        if (lines.join('\n').length + line.length > 1800) break;
        lines.push(line);
    }
    return {
        content: `<@${userId}> 님의 기록 ${list.length}개 (관리진만 봐요)\n${lines.join('\n') || '메모, 경고, 신고가 없어요.'}${lines.length < list.length ? `\n외 ${list.length - lines.length}개는 대시보드에서 볼 수 있어요.` : ''}`,
        components: dashboardRows([['notes', '대시보드에서 보기', '🌐']], guild.id), allowedMentions: { parse: [] as never[] },
    };
}
export async function execute(i: ChatInputCommandInteraction) {
    await i.deferReply({ ephemeral: true });
    try {
        if (!i.guild) throw new Error('서버에서만 사용할 수 있습니다.');
        const sub = i.options.getSubcommand(), user = i.options.getUser('유저', true);
        if (sub === '추가') {
            if (user.bot) throw new Error('봇에게는 메모를 남길 수 없어요.');
            const note = addNote(i.guild.id, user.id, i.user.id, i.options.getString('내용', true), i.options.getString('종류') ?? 'memo');
            await logOps(i.guild, 'opsNote', '📝 관리자 메모 추가', [{ name: '대상', value: `<@${user.id}>`, inline: true }, { name: '종류', value: NOTE_KINDS[note.kind], inline: true }, { name: '쓴 사람', value: `<@${i.user.id}>`, inline: true }]);
            return i.editReply({ content: `✅ <@${user.id}> 님에게 메모를 남겼어요. 지금 메모 ${notesOf(i.guild.id, user.id).length}개`, allowedMentions: { parse: [] } });
        }
        if (sub === '삭제') {
            const note = notesOf(i.guild.id, user.id)[i.options.getInteger('번호', true) - 1];
            if (!note) throw new Error('그 번호의 메모가 없어요. /메모 보기에서 번호를 확인해주세요.');
            removeNote(i.guild.id, user.id, note.id, { id: i.user.id, member: i.member as GuildMember });
            return i.editReply(`✅ 메모를 지웠어요: ${escapeMarkdown(note.text.slice(0, 100))}`);
        }
        return i.editReply(historyMessage(i.guild, user.id));
    } catch (error) { return i.editReply(whyFailed(error, '메모 처리에 실패했습니다.')); }
}
