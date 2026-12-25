"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../../utils/botPerms");
const discord_js_1 = require("discord.js");
const levels_1 = require("../../services/levels");
const serverLog_1 = require("../../services/serverLog");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('레벨설정')
    .setDescription('레벨 시스템과 레벨 보상 역할을 설정합니다.')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('사용').setDescription('레벨 시스템을 켜거나 끕니다. 기본값은 켜짐입니다.')
    .addBooleanOption(o => o.setName('켜기').setDescription('켜기 또는 끄기').setRequired(true)))
    .addSubcommand(s => s.setName('알림채널').setDescription('레벨업 알림 채널을 정합니다. 비우면 채팅한 채널에 알립니다.')
    .addChannelOption(o => o.setName('채널').setDescription('알림 채널').addChannelTypes(discord_js_1.ChannelType.GuildText)))
    .addSubcommand(s => s.setName('보상추가').setDescription('이 레벨에 도달하면 역할을 줍니다.')
    .addIntegerOption(o => o.setName('레벨').setDescription('도달 레벨').setRequired(true).setMinValue(1).setMaxValue(500))
    .addRoleOption(o => o.setName('역할').setDescription('줄 역할').setRequired(true)))
    .addSubcommand(s => s.setName('보상삭제').setDescription('레벨 보상을 지웁니다.')
    .addIntegerOption(o => o.setName('레벨').setDescription('지울 레벨').setRequired(true).setMinValue(1).setMaxValue(500)))
    .addSubcommand(s => s.setName('경험치설정').setDescription('멤버의 총 경험치를 직접 정합니다.')
    .addUserOption(o => o.setName('유저').setDescription('대상').setRequired(true))
    .addIntegerOption(o => o.setName('경험치').setDescription('총 경험치 (0이면 초기화)').setRequired(true).setMinValue(0)))
    .addSubcommand(s => s.setName('상태').setDescription('레벨 설정을 확인합니다.'));
async function execute(i) {
    await i.deferReply({ ephemeral: true });
    try {
        if (!i.guild)
            throw new Error('서버에서만 사용할 수 있습니다.');
        const sub = i.options.getSubcommand(), cur = (0, levels_1.levelSettings)(i.guild.id);
        let note = '';
        if (sub === '사용')
            (0, levels_1.setLevelSettings)(i.guild.id, { enabled: i.options.getBoolean('켜기', true) });
        else if (sub === '알림채널')
            (0, levels_1.setLevelSettings)(i.guild.id, { announceChannelId: i.options.getChannel('채널')?.id });
        else if (sub === '보상추가') {
            const role = i.options.getRole('역할', true), me = await i.guild.members.fetchMe();
            if (role.id === i.guild.id || ('managed' in role && role.managed))
                throw new Error('이 역할은 보상으로 줄 수 없어요.');
            if (!me.permissions.has(discord_js_1.PermissionFlagsBits.ManageRoles))
                throw new Error('봇에 역할 관리 권한이 필요해요.');
            if (role.position >= me.roles.highest.position)
                throw new Error('봇 역할이 보상 역할보다 위에 있어야 해요. 서버 설정에서 역할 순서를 바꿔주세요.');
            (0, levels_1.setLevelSettings)(i.guild.id, { rewards: { ...cur.rewards, [String(i.options.getInteger('레벨', true))]: role.id } });
            note = '이미 그 레벨 이상인 멤버는 다음 레벨업 때 역할을 받아요.\n';
        }
        else if (sub === '보상삭제') {
            const lv = String(i.options.getInteger('레벨', true));
            if (!cur.rewards[lv])
                throw new Error('그 레벨에는 보상이 없어요.');
            const rewards = { ...cur.rewards };
            delete rewards[lv];
            (0, levels_1.setLevelSettings)(i.guild.id, { rewards });
        }
        else if (sub === '경험치설정') {
            const user = i.options.getUser('유저', true), xp = i.options.getInteger('경험치', true);
            const before = (0, levels_1.userStats)(i.guild.id, user.id);
            (0, levels_1.setXp)(i.guild.id, user.id, xp);
            const after = (0, levels_1.userStats)(i.guild.id, user.id);
            void (0, serverLog_1.logLevelChange)(i.guild, i.user.id, user.id, { level: before.level, xp: before.xp }, { level: after.level, xp: after.xp }, '/레벨설정 명령어').catch(() => { });
            return i.editReply({ content: `✅ <@${user.id}> 님의 경험치를 ${xp}로 정했어요. (레벨 ${(0, levels_1.levelInfo)(xp).level})`, allowedMentions: { parse: [] } });
        }
        const s = (0, levels_1.levelSettings)(i.guild.id);
        const rewards = Object.entries(s.rewards).sort((a, b) => Number(a[0]) - Number(b[0])).map(([lv, r]) => `레벨 ${lv} → <@&${r}>`).join('\n') || '없음';
        return i.editReply({ content: `${note}📈 레벨 시스템: **${s.enabled ? '켜짐' : '꺼짐'}**\n알림 채널: ${s.announceChannelId ? `<#${s.announceChannelId}>` : '채팅한 채널'}\n보상 역할:\n${rewards}`, allowedMentions: { parse: [] } });
    }
    catch (error) {
        return i.editReply((0, botPerms_1.whyFailed)(error, '레벨 설정에 실패했습니다.'));
    }
}
