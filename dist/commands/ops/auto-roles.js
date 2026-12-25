"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../../utils/botPerms");
const discord_js_1 = require("discord.js");
const autoRoles_1 = require("../../services/autoRoles");
const duration_1 = require("../../utils/duration");
const dashboardLink_1 = require("../../utils/dashboardLink");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('자동역할')
    .setDescription('활동 조건을 채우면 역할을 주고, 기간제 역할은 시간이 지나면 거둡니다.')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageRoles)
    .addSubcommand(s => s.setName('추가').setDescription('조건을 모두 채우면 줄 역할을 정합니다.')
    .addRoleOption(o => o.setName('역할').setDescription('줄 역할').setRequired(true))
    .addIntegerOption(o => o.setName('일수').setDescription('서버에 들어온 지 며칠 이상').setMinValue(0).setMaxValue(3650))
    .addIntegerOption(o => o.setName('채팅').setDescription('채팅 몇 회 이상').setMinValue(0).setMaxValue(1000000))
    .addIntegerOption(o => o.setName('음성분').setDescription('음성 채널 몇 분 이상').setMinValue(0).setMaxValue(1000000))
    .addIntegerOption(o => o.setName('레벨').setDescription('레벨 몇 이상').setMinValue(0).setMaxValue(1000))
    .addIntegerOption(o => o.setName('유지일').setDescription('받고 며칠 뒤에 거둘지 (0이면 계속)').setMinValue(0).setMaxValue(365)))
    .addSubcommand(s => s.setName('삭제').setDescription('자동 역할 조건을 지웁니다. 이미 받은 역할은 그대로예요.')
    .addRoleOption(o => o.setName('역할').setDescription('지울 역할').setRequired(true)))
    .addSubcommand(s => s.setName('기간부여').setDescription('멤버에게 기간제 역할을 줍니다.')
    .addUserOption(o => o.setName('유저').setDescription('대상').setRequired(true))
    .addRoleOption(o => o.setName('역할').setDescription('줄 역할').setRequired(true))
    .addStringOption(o => o.setName('기간').setDescription('예: 7일, 12시간, 30분').setRequired(true).setMaxLength(30)))
    .addSubcommand(s => s.setName('회수').setDescription('기간제 역할을 지금 거둡니다.')
    .addUserOption(o => o.setName('유저').setDescription('대상').setRequired(true))
    .addRoleOption(o => o.setName('역할').setDescription('거둘 역할').setRequired(true)))
    .addSubcommand(s => s.setName('목록').setDescription('자동 역할과 기간제 역할을 봅니다.'));
async function execute(i) {
    await i.deferReply({ ephemeral: true });
    try {
        if (!i.guild)
            throw new Error('서버에서만 사용할 수 있습니다.');
        const g = i.guild, sub = i.options.getSubcommand(), actor = { id: i.user.id, member: i.member }, o = i.options;
        const quiet = { allowedMentions: { parse: [] }, components: (0, dashboardLink_1.dashboardRows)([['autoroles', '대시보드에서 관리', '🌐']], g.id) };
        if (sub === '추가') {
            const r = (0, autoRoles_1.addRule)(g, { roleId: o.getRole('역할', true).id, minDays: o.getInteger('일수') ?? 0, minMessages: o.getInteger('채팅') ?? 0, minVoiceMinutes: o.getInteger('음성분') ?? 0, minLevel: o.getInteger('레벨') ?? 0, keepDays: o.getInteger('유지일') ?? 0 }, actor);
            return i.editReply({ ...quiet, content: `✅ <@&${r.roleId}> 역할을 자동으로 줄게요.\n조건: ${(0, autoRoles_1.ruleText)(r)}\n10분마다 확인하고, 한 번에 50명까지 줘요.` });
        }
        if (sub === '삭제') {
            const r = (0, autoRoles_1.roleRules)(g.id).find(x => x.roleId === o.getRole('역할', true).id);
            if (!r)
                throw new Error('그 역할에는 자동 역할 조건이 없어요.');
            (0, autoRoles_1.removeRule)(g.id, r.id);
            return i.editReply('✅ 자동 역할 조건을 지웠어요. 이미 받은 역할은 그대로예요.');
        }
        if (sub === '기간부여') {
            const { temp, had } = await (0, autoRoles_1.giveTempRole)(g, o.getUser('유저', true).id, o.getRole('역할', true).id, (0, duration_1.parseDuration)(o.getString('기간', true)), actor);
            return i.editReply({ ...quiet, content: `⏱️ <@${temp.userId}> 님${had ? '이 갖고 있던' : '에게'} <@&${temp.roleId}> 역할${had ? '에 끝나는 시각을 정했어요' : '을 줬어요'}. <t:${Math.floor(temp.until / 1000)}:f>에 거둬요.` });
        }
        if (sub === '회수') {
            const t = (0, autoRoles_1.tempRoles)(g.id).find(x => x.userId === o.getUser('유저', true).id && x.roleId === o.getRole('역할', true).id);
            if (!t)
                throw new Error('그 멤버에게는 그 기간제 역할이 없어요.');
            await (0, autoRoles_1.endTempRole)(g, t.id, true, actor);
            return i.editReply('✅ 기간제 역할을 거뒀어요.');
        }
        const rules = (0, autoRoles_1.roleRules)(g.id), temps = (0, autoRoles_1.tempRoles)(g.id);
        return i.editReply({ ...quiet, content: `**자동 역할 ${rules.length}개**\n${rules.map(r => `• <@&${r.roleId}> · ${(0, autoRoles_1.ruleText)(r)}${r.enabled ? '' : ' · 멈춤'}`).join('\n').slice(0, 900) || '없어요.'}\n\n**기간제 역할 ${temps.length}개**\n${temps.slice(0, 12).map(t => `• <@${t.userId}> <@&${t.roleId}> · <t:${Math.floor(t.until / 1000)}:R>`).join('\n') || '없어요.'}` });
    }
    catch (error) {
        return i.editReply((0, botPerms_1.whyFailed)(error, '자동 역할 처리에 실패했습니다.'));
    }
}
