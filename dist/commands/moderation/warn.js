"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../../utils/botPerms");
const discord_js_1 = require("discord.js");
const moderation_1 = require("../../services/moderation");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('경고')
    .setDescription('멤버에게 경고를 주거나 경고 기록을 관리합니다.')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ModerateMembers)
    .addSubcommand(s => s.setName('주기').setDescription('경고를 줍니다. 한도에 닿으면 자동으로 타임아웃됩니다.')
    .addUserOption(o => o.setName('유저').setDescription('대상').setRequired(true))
    .addStringOption(o => o.setName('사유').setDescription('경고 사유').setMaxLength(200)))
    .addSubcommand(s => s.setName('목록').setDescription('경고 기록을 확인합니다.')
    .addUserOption(o => o.setName('유저').setDescription('대상').setRequired(true)))
    .addSubcommand(s => s.setName('삭제').setDescription('경고를 지웁니다. 번호를 비우면 모두 지웁니다.')
    .addUserOption(o => o.setName('유저').setDescription('대상').setRequired(true))
    .addIntegerOption(o => o.setName('번호').setDescription('지울 경고 번호').setMinValue(1)));
async function execute(i) {
    const sub = i.options.getSubcommand();
    await i.deferReply({ ephemeral: sub !== '주기' });
    try {
        if (!i.guild)
            throw new Error('서버에서만 사용할 수 있습니다.');
        const user = i.options.getUser('유저', true);
        if (sub === '목록') {
            const list = (0, moderation_1.warningsOf)(i.guild.id, user.id);
            if (!list.length)
                return i.editReply({ content: `<@${user.id}> 님은 받은 경고가 없어요.`, allowedMentions: { parse: [] } });
            const active = (0, moderation_1.activeWarnings)(i.guild.id, user.id).length, days = (0, moderation_1.autoModSettings)(i.guild.id).warnExpireDays;
            return i.editReply({ content: `⚠️ <@${user.id}> 님의 경고 ${list.length}회` + (days ? ` (최근 ${days}일 유효 ${active}회)` : '') + '\n' + list.slice(-15).map((w, n) => `${list.length - Math.min(15, list.length) + n + 1}. <t:${Math.floor(w.at / 1000)}:R> · ${(0, discord_js_1.escapeMarkdown)(w.reason)}`).join('\n'), allowedMentions: { parse: [] } });
        }
        if (sub === '삭제') {
            const left = (0, moderation_1.clearWarnings)(i.guild.id, user.id, i.options.getInteger('번호') ?? undefined);
            return i.editReply({ content: `✅ 경고를 지웠어요. 남은 경고 ${left}회`, allowedMentions: { parse: [] } });
        }
        if (user.bot)
            throw new Error('봇에게는 경고를 줄 수 없어요.');
        if (user.id === i.user.id)
            throw new Error('나 자신에게는 경고를 줄 수 없어요.');
        const target = await i.guild.members.fetch(user.id).catch(() => null);
        if (!target)
            throw new Error('서버에 없는 멤버예요.');
        const moderator = i.member;
        if (moderator.id !== i.guild.ownerId && target.roles.highest.position >= moderator.roles.highest.position)
            throw new Error('나보다 높거나 같은 역할의 멤버에게는 경고를 줄 수 없어요.');
        const reason = i.options.getString('사유') || '사유 없음';
        const r = await (0, moderation_1.addWarning)(target, reason, i.user.id, moderator);
        return i.editReply({
            content: `⚠️ <@${user.id}> 님에게 경고를 줬어요. (누적 ${r.count}회)\n사유: ${(0, discord_js_1.escapeMarkdown)(reason)}` + ((0, moderation_1.warnResultText)(r) ? `\n⏳ ${(0, moderation_1.warnResultText)(r)}` : ''),
            allowedMentions: { users: [user.id] },
        });
    }
    catch (error) {
        return i.editReply((0, botPerms_1.whyFailed)(error, '경고 처리에 실패했습니다.'));
    }
}
