"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.parseDuration = parseDuration;
exports.execute = execute;
const discord_js_1 = require("discord.js");
const ms_1 = __importDefault(require("ms"));
const moderation_1 = require("../../services/moderation");
const database_1 = require("../../services/database");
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
function parseDuration(text) {
    const t = text.replace(/\s+/g, '');
    const units = { '초': 1000, '분': 60000, '시간': 3600000, '일': 86400000, '주': 604800000 };
    const parts = [...t.matchAll(/(\d+(?:\.\d+)?)(초|분|시간|일|주)/g)];
    if (parts.length && parts.map(p => p[0]).join('') === t)
        return parts.reduce((sum, p) => sum + Number(p[1]) * units[p[2]], 0);
    if (/^\d+$/.test(t))
        return Number(t) * 60000;
    const v = (0, ms_1.default)(t);
    return typeof v === 'number' && Number.isFinite(v) ? v : NaN;
}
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
        const duration = parseDuration(i.options.getString('시간', true));
        if (!Number.isFinite(duration) || duration < 5000 || duration > 28 * 86400000)
            throw new Error('시간은 5초부터 28일까지, 예: 10분, 1시간, 1일 처럼 입력해주세요.');
        const reason = i.options.getString('사유') || '사유 없음';
        await target.timeout(duration, `${i.user.tag}: ${reason}`);
        await database_1.db.moderationLog.create({ data: { guildId: i.guild.id, moderatorId: i.user.id, targetId: user.id, action: 'timeout', reason } }).catch(() => { });
        return i.editReply({ content: `⏳ <@${user.id}> 님을 타임아웃했어요. <t:${Math.floor((Date.now() + duration) / 1000)}:R>에 풀려요.\n사유: ${(0, discord_js_1.escapeMarkdown)(reason)}`, allowedMentions: { parse: [] } });
    }
    catch (error) {
        return i.editReply(error instanceof Error ? error.message : '타임아웃 처리에 실패했습니다.');
    }
}
