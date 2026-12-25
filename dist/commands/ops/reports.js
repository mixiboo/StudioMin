"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../../utils/botPerms");
const discord_js_1 = require("discord.js");
const reports_1 = require("../../services/reports");
const dashboardLink_1 = require("../../utils/dashboardLink");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('신고함')
    .setDescription('메시지·멤버 우클릭 신고를 켜고, 들어온 신고를 확인합니다.')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('설정').setDescription('신고를 켜고 받을 채널을 정합니다. 채널을 비우면 관리진 전용 채널을 만들어요.')
    .addChannelOption(o => o.setName('채널').setDescription('신고 카드가 올라올 채널').addChannelTypes(discord_js_1.ChannelType.GuildText))
    .addRoleOption(o => o.setName('알림역할').setDescription('신고가 오면 부를 역할'))
    .addIntegerOption(o => o.setName('간격').setDescription('한 사람이 다시 신고할 수 있는 간격(초, 기본 60)').setMinValue(0).setMaxValue(3600)))
    .addSubcommand(s => s.setName('목록').setDescription('아직 처리하지 않은 신고를 봅니다.'))
    .addSubcommand(s => s.setName('끄기').setDescription('신고를 받지 않습니다. 기록은 남아요.'));
async function execute(i) {
    await i.deferReply({ ephemeral: true });
    try {
        if (!i.guild)
            throw new Error('서버에서만 사용할 수 있습니다.');
        const sub = i.options.getSubcommand(), components = (0, dashboardLink_1.dashboardRows)([['reports', '대시보드에서 관리', '🌐']], i.guild.id);
        if (sub === '끄기') {
            await (0, reports_1.saveReportSettings)(i.guild, { enabled: false });
            return i.editReply('신고 기능을 껐어요. 기록은 그대로 있어요.');
        }
        if (sub === '목록') {
            const open = (0, reports_1.listReports)(i.guild.id).filter(r => r.status === 'open');
            return i.editReply({ content: open.length ? `🚨 처리할 신고 ${open.length}건\n` + open.slice(0, 15).map(r => `• <@${r.targetId}> · ${reports_1.REPORT_CATEGORIES[r.category]} · <t:${Math.floor(r.at / 1000)}:R>${r.detail ? ` · ${(0, discord_js_1.escapeMarkdown)(r.detail.slice(0, 50))}` : ''}`).join('\n') : '처리할 신고가 없어요.', components, allowedMentions: { parse: [] } });
        }
        const cur = (0, reports_1.reportSettings)(i.guild.id);
        const { settings, made } = await (0, reports_1.saveReportSettings)(i.guild, { enabled: true, channelId: i.options.getChannel('채널')?.id ?? cur.channelId, pingRoleId: i.options.getRole('알림역할')?.id ?? cur.pingRoleId, cooldownSec: i.options.getInteger('간격') ?? cur.cooldownSec });
        return i.editReply({ content: `✅ 신고를 켰어요. <#${settings.channelId}>에 신고가 올라와요.${made ? ' (관리진만 보는 채널을 새로 만들었어요.)' : ''}\n멤버들은 메시지나 사람을 **우클릭 → 앱 → 메시지 신고 / 멤버 신고**로 신고해요.`, components });
    }
    catch (error) {
        return i.editReply((0, botPerms_1.whyFailed)(error, '신고 설정에 실패했습니다.'));
    }
}
