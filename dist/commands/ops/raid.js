"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../../utils/botPerms");
const discord_js_1 = require("discord.js");
const raidGuard_1 = require("../../services/raidGuard");
const dashboardLink_1 = require("../../utils/dashboardLink");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('레이드방어')
    .setDescription('짧은 시간에 가입이 몰리면 서버를 자동으로 잠그고 알립니다.')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('설정').setDescription('레이드 방어를 켜고 기준을 정합니다.')
    .addIntegerOption(o => o.setName('인원').setDescription('이만큼 가입하면 잠가요 (기본 10명)').setMinValue(3).setMaxValue(100))
    .addIntegerOption(o => o.setName('초').setDescription('몇 초 안에 몰렸을 때인지 (기본 30초)').setMinValue(5).setMaxValue(600))
    .addIntegerOption(o => o.setName('잠금분').setDescription('몇 분 동안 잠글지 (기본 15분)').setMinValue(1).setMaxValue(1440))
    .addStringOption(o => o.setName('몰려온멤버').setDescription('몰려온 멤버를 어떻게 할지 (기본: 그대로 두기)').addChoices(...Object.entries(raidGuard_1.NEWCOMER_LABELS).map(([value, name]) => ({ name, value }))))
    .addChannelOption(o => o.setName('알림채널').setDescription('비우면 관리진 전용 채널을 만들어요').addChannelTypes(discord_js_1.ChannelType.GuildText))
    .addRoleOption(o => o.setName('알림역할').setDescription('잠그면 부를 역할')))
    .addSubcommand(s => s.setName('잠그기').setDescription('지금 바로 서버를 잠급니다.')
    .addIntegerOption(o => o.setName('분').setDescription('몇 분 동안 잠글지').setMinValue(1).setMaxValue(1440)))
    .addSubcommand(s => s.setName('풀기').setDescription('잠금을 지금 풉니다.'))
    .addSubcommand(s => s.setName('끄기').setDescription('자동 잠금을 끕니다.'))
    .addSubcommand(s => s.setName('상태').setDescription('레이드 방어 설정과 잠금 상태를 봅니다.'));
async function execute(i) {
    await i.deferReply({ ephemeral: true });
    try {
        if (!i.guild)
            throw new Error('서버에서만 사용할 수 있습니다.');
        const sub = i.options.getSubcommand(), id = i.guild.id;
        let note = '';
        if (sub === '설정') {
            const c = (0, raidGuard_1.raidSettings)(id), o = i.options;
            const { made } = await (0, raidGuard_1.saveRaidSettings)(i.guild, { enabled: true, joinCount: o.getInteger('인원') ?? c.joinCount, seconds: o.getInteger('초') ?? c.seconds, lockMinutes: o.getInteger('잠금분') ?? c.lockMinutes, newcomers: o.getString('몰려온멤버') ?? c.newcomers, channelId: o.getChannel('알림채널')?.id ?? c.channelId, pingRoleId: o.getRole('알림역할')?.id ?? c.pingRoleId });
            note = `✅ 레이드 방어를 켰어요.${made ? ' 관리진만 보는 알림 채널도 만들었어요.' : ''}\n`;
        }
        else if (sub === '끄기') {
            await (0, raidGuard_1.saveRaidSettings)(i.guild, { enabled: false });
            note = '자동 잠금을 껐어요.\n';
        }
        else if (sub === '잠그기') {
            const l = await (0, raidGuard_1.lockGuild)(i.guild, i.user.id, [], i.options.getInteger('분') ?? undefined);
            note = `🛡️ 서버를 잠갔어요.${l.problems.length ? `\n⚠️ ${l.problems.join('\n⚠️ ')}` : ''}\n`;
        }
        else if (sub === '풀기') {
            await (0, raidGuard_1.unlockGuild)(i.guild, i.user.id);
            note = '🔓 잠금을 풀었어요.\n';
        }
        const s = (0, raidGuard_1.raidSettings)(id), l = (0, raidGuard_1.raidLock)(id);
        return i.editReply({
            content: note + `🛡️ 레이드 방어: **${s.enabled ? '켜짐' : '꺼짐'}** · 지금 ${l ? `**잠김** (<t:${Math.floor(l.until / 1000)}:R> 풀림)` : '열려 있음'}\n${s.seconds}초 안에 ${s.joinCount}명이 가입하면 ${s.lockMinutes}분 동안 잠가요.\n잠글 때: ${[s.pauseInvites && '초대 멈춤', s.raiseVerification && '보안 수준 올리기'].filter(Boolean).join(', ') || '설정 변경 없음'} · 몰려온 멤버: ${raidGuard_1.NEWCOMER_LABELS[s.newcomers]}\n알림 채널 ${s.channelId ? `<#${s.channelId}>` : '없음'}`,
            components: (0, dashboardLink_1.dashboardRows)([['raid', '대시보드에서 설정', '🌐']], id), allowedMentions: { parse: [] },
        });
    }
    catch (error) {
        return i.editReply((0, botPerms_1.whyFailed)(error, '레이드 방어 처리에 실패했습니다.'));
    }
}
