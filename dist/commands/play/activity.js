"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.execute = exports.data = void 0;
const discord_js_1 = require("discord.js");
const playViews_1 = require("../../services/playViews");
const dashboardLink_1 = require("../../utils/dashboardLink");
const common_1 = require("./common");
exports.data = new discord_js_1.SlashCommandBuilder().setName('활동').setDescription('이번 주에 음성방에서 얼마나 놀았는지 봐요.').setDMPermission(false)
    .addSubcommand(s => s.setName('보기').setDescription('내 이번 주 음성방 활동을 그래프로 봐요.').addBooleanOption(o => o.setName('공개').setDescription('채널에 모두 보이게 올려요 (기본: 나만 보기)')))
    .addSubcommand(s => s.setName('순위').setDescription('이번 주 음성방 순위 10명을 봐요.'));
const execute = (raw) => (0, common_1.guarded)(raw, async (i) => {
    if (i.options.getSubcommand() === '순위')
        return i.reply({ embeds: [(0, playViews_1.activityBoardEmbed)(i.guild)], components: (0, dashboardLink_1.withDashboard)([], 'activity', i.guildId, '활동 화면', '📊'), allowedMentions: { parse: [] } });
    await i.deferReply({ ephemeral: i.options.getBoolean('공개') !== true });
    return i.editReply(await (0, playViews_1.activityMessage)(i.guild, i.user.id));
});
exports.execute = execute;
