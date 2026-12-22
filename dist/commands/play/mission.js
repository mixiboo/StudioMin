"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.execute = exports.data = void 0;
const discord_js_1 = require("discord.js");
const playData_1 = require("../../services/playData");
const playViews_1 = require("../../services/playViews");
const playRun_1 = require("../../services/playRun");
const dashboardLink_1 = require("../../utils/dashboardLink");
const common_1 = require("./common");
exports.data = new discord_js_1.SlashCommandBuilder().setName('미션').setDescription('이번 주 미션을 깨고 포인트를 받아요.').setDMPermission(false)
    .addSubcommand(s => s.setName('보기').setDescription('이번 주 미션과 내 진행도를 봐요.'))
    .addSubcommand(s => s.setName('설정').setDescription('[관리] 미션 보상과 소식 채널을 정해요. 미션 종류는 대시보드에서 골라요.')
    .addIntegerOption(o => o.setName('보상').setDescription('미션 하나 보상 (기본 150)').setMinValue(0).setMaxValue(100000))
    .addIntegerOption(o => o.setName('보너스').setDescription('모두 끝냈을 때 보너스 (기본 300)').setMinValue(0).setMaxValue(100000))
    .addChannelOption(o => o.setName('소식채널').setDescription('미션 완료·뱃지 획득을 올릴 채널').addChannelTypes(discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement))
    .addBooleanOption(o => o.setName('소식끄기').setDescription('소식을 채널에 올리지 않아요')));
const execute = (raw) => (0, common_1.guarded)(raw, async (i) => {
    const g = i.guildId, me = i.user.id;
    if (i.options.getSubcommand() === '보기') {
        (0, playRun_1.progress)(g, me);
        return i.reply({ content: (0, playRun_1.takeNews)(g, me).join('\n'), embeds: [(0, playViews_1.missionEmbed)(g, me)], components: (0, dashboardLink_1.withDashboard)([], 'missions', g, '미션 화면', '🎯'), ephemeral: true });
    }
    (0, common_1.needManager)(i);
    const patch = {}, r = i.options.getInteger('보상'), b = i.options.getInteger('보너스'), ch = i.options.getChannel('소식채널');
    if (r !== null)
        patch.missionReward = r;
    if (b !== null)
        patch.missionBonus = b;
    if (ch)
        patch.noticeChannelId = ch.id;
    if (i.options.getBoolean('소식끄기'))
        patch.noticeChannelId = null;
    const s = Object.keys(patch).length ? (0, playData_1.setPlaySettings)(g, patch) : (0, playData_1.playSettings)(g);
    return i.reply({ content: `🎯 미션 보상 ${s.missionReward} · 모두 완료 보너스 ${s.missionBonus} · 소식 ${s.noticeChannelId ? `<#${s.noticeChannelId}>` : '올리지 않음'}` + (s.missionMode === 'custom' ? '\n지금은 대시보드에서 직접 정한 미션을 쓰고 있어서, 미션마다 정한 보상이 적용돼요.' : ''), components: (0, dashboardLink_1.withDashboard)([], 'missions', g, '미션 화면', '🎯'), ephemeral: true });
});
exports.execute = execute;
