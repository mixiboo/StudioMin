"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = exports.parseDuration = void 0;
exports.execute = execute;
const botPerms_1 = require("../../utils/botPerms");
const discord_js_1 = require("discord.js");
const moderation_1 = require("../../services/moderation");
const database_1 = require("../../services/database");
const sanctionNotice_1 = require("../../services/sanctionNotice");
const duration_1 = require("../../utils/duration");
Object.defineProperty(exports, "parseDuration", { enumerable: true, get: function () { return duration_1.parseDuration; } });
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('타임아웃')
    .setDescription('멤버를 일정 시간 동안 채팅·음성에 참여하지 못하게 합니다.')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ModerateMembers)
    .addSubcommand(s => s.setName('걸기').setDescription('타임아웃을 겁니다. 최대 28일')
    .addUserOption(o => o.setName('유저').setDescription('대상').setRequired(true))
    .addStringOption(o => o.setName('시간').setDescription('예: 10분, 1시간, 1일, 30m, 2h').setRequired(true).setMaxLength(20))
    .addStringOption(o => o.setName('사유').setDescription('사유').setMaxLength(200)))
    .addSubcommand(s => s.setName('해제').setDescription('타임아웃을 풉니다.')
    .addUserOption(o => o.setName('유저').setDescription('대상').setRequired(true)));
async function execute(i) {
    await i.deferReply();
    try {
        if (!i.guild)
            throw new Error('서버에서만 사용할 수 있습니다.');
        const user = i.options.getUser('유저', true), sub = i.options.getSubcommand();
        const target = await i.guild.members.fetch(user.id).catch(() => null);
        if (!target)
            throw new Error('서버에 없는 멤버예요.');
        const blocker = (0, moderation_1.timeoutBlocker)(target, await i.guild.members.fetchMe(), i.member);
        if (blocker)
            throw new Error(blocker);
        if (sub === '해제') {
            if (!target.isCommunicationDisabled())
                throw new Error('타임아웃 중인 멤버가 아니에요.');
            await target.timeout(null, `${i.user.tag}: 타임아웃 해제`);
            await database_1.db.moderationLog.create({ data: { guildId: i.guild.id, moderatorId: i.user.id, targetId: user.id, action: 'untimeout' } }).catch(() => { });
            return i.editReply({ content: `✅ <@${user.id}> 님의 타임아웃을 풀었어요.`, allowedMentions: { parse: [] } });
        }
        if (user.id === i.user.id)
            throw new Error('나 자신은 타임아웃할 수 없어요.');
        const duration = (0, duration_1.parseDuration)(i.options.getString('시간', true));
        if (!Number.isFinite(duration) || duration < 5000 || duration > 28 * 86400000)
            throw new Error('시간은 5초부터 28일까지, 예: 10분, 1시간, 1일 처럼 입력해주세요.');
        const reason = i.options.getString('사유') || '사유 없음';
        await (0, sanctionNotice_1.withNotice)(i.guild, { kind: 'timeout', userId: user.id, reason, by: i.user.id, until: Date.now() + duration }, () => target.timeout(duration, `${i.user.tag}: ${reason}`));
        await database_1.db.moderationLog.create({ data: { guildId: i.guild.id, moderatorId: i.user.id, targetId: user.id, action: 'timeout', reason } }).catch(() => { });
        return i.editReply({ content: `⏳ <@${user.id}> 님을 타임아웃했어요. <t:${Math.floor((Date.now() + duration) / 1000)}:R>에 풀려요.\n사유: ${(0, discord_js_1.escapeMarkdown)(reason)}`, allowedMentions: { parse: [] } });
    }
    catch (error) {
        return i.editReply((0, botPerms_1.whyFailed)(error, '타임아웃 처리에 실패했습니다.'));
    }
}
