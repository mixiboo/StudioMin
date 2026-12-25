"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../utils/botPerms");
const discord_js_1 = require("discord.js");
const verification_1 = require("../services/verification");
const dashboardLink_1 = require("../utils/dashboardLink");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('입장인증')
    .setDescription('새 멤버가 버튼이나 간단한 문제를 풀어야 채널이 열리게 합니다.')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageGuild)
    .addSubcommand(s => s.setName('설정').setDescription('인증 채널·역할·방식을 정하고 켭니다. 채널·역할을 비우면 자동으로 만들어요.')
    .addChannelOption(o => o.setName('채널').setDescription('인증 패널을 올릴 채널').addChannelTypes(discord_js_1.ChannelType.GuildText))
    .addRoleOption(o => o.setName('역할').setDescription('인증하면 줄 역할'))
    .addStringOption(o => o.setName('방식').setDescription('인증 방식 (기본: 버튼)').addChoices({ name: '버튼 누르기', value: 'button' }, { name: '계산 문제 풀기', value: 'math' }))
    .addIntegerOption(o => o.setName('최소계정일수').setDescription('디스코드 계정이 며칠 넘어야 인증할 수 있는지 (0~365, 0은 안 봄)').setMinValue(0).setMaxValue(365))
    .addRoleOption(o => o.setName('미인증역할').setDescription('들어오면 주고, 인증하면 빼는 역할(선택)'))
    .addStringOption(o => o.setName('안내문구').setDescription('패널에 보일 안내 문구').setMaxLength(1000)))
    .addSubcommand(s => s.setName('패널').setDescription('인증 패널을 다시 올립니다.'))
    .addSubcommand(s => s.setName('끄기').setDescription('입장 인증을 끕니다. 역할과 채널은 그대로 둬요.'))
    .addSubcommand(s => s.setName('상태').setDescription('입장 인증 설정을 확인합니다.'));
async function execute(i) {
    await i.deferReply({ ephemeral: true });
    try {
        if (!i.guild)
            throw new Error('서버에서만 사용할 수 있습니다.');
        const sub = i.options.getSubcommand();
        let note = '';
        if (sub === '설정') {
            const role = i.options.getRole('역할'), unv = i.options.getRole('미인증역할');
            const me = await i.guild.members.fetchMe();
            for (const r of [role, unv])
                if (r && (r.id === i.guild.id || r.position >= me.roles.highest.position))
                    throw new Error(`봇이 ${r.name} 역할을 줄 수 없어요. 봇 역할을 더 위로 올리거나 다른 역할을 골라주세요.`);
            const cur = (0, verification_1.verifySettings)(i.guild.id);
            const setup = await (0, verification_1.ensureVerifySetup)(i.guild, { channelId: i.options.getChannel('채널')?.id ?? cur.channelId, roleId: role?.id ?? cur.roleId });
            (0, verification_1.setVerify)(i.guild.id, {
                enabled: true, channelId: setup.channelId, roleId: setup.roleId, unverifiedRoleId: unv?.id ?? cur.unverifiedRoleId,
                mode: i.options.getString('방식') ?? cur.mode, minAccountDays: i.options.getInteger('최소계정일수') ?? cur.minAccountDays,
                message: i.options.getString('안내문구') ?? cur.message,
            });
            await (0, verification_1.postVerifyPanel)(i.guild);
            note = (setup.made.length ? `새로 만든 것: ${setup.made.join(', ')}\n` : '') + '✅ 입장 인증을 켜고 패널을 올렸어요.\n⚠️ 다른 채널은 @everyone이 볼 수 없게, 인증 역할은 볼 수 있게 권한을 맞춰 주세요.\n';
        }
        else if (sub === '패널') {
            await (0, verification_1.postVerifyPanel)(i.guild);
            note = '✅ 인증 패널을 다시 올렸어요.\n';
        }
        else if (sub === '끄기') {
            (0, verification_1.setVerify)(i.guild.id, { enabled: false });
            note = '입장 인증을 껐어요.\n';
        }
        const s = (0, verification_1.verifySettings)(i.guild.id);
        return i.editReply({
            content: note + `🔐 입장 인증: **${s.enabled ? '켜짐' : '꺼짐'}** · 방식 ${verification_1.VERIFY_MODES[s.mode]}\n채널 ${s.channelId ? `<#${s.channelId}>` : '없음'} · 인증 역할 ${s.roleId ? `<@&${s.roleId}>` : '없음'} · 미인증 역할 ${s.unverifiedRoleId ? `<@&${s.unverifiedRoleId}>` : '없음'}\n최소 계정 나이 ${s.minAccountDays ? `${s.minAccountDays}일` : '안 봄'} · 통과 ${s.passed}명 · 실패 ${s.failed}번`,
            components: (0, dashboardLink_1.dashboardRows)([['verify', '대시보드에서 설정', '🌐']], i.guild.id), allowedMentions: { parse: [] },
        });
    }
    catch (error) {
        return i.editReply((0, botPerms_1.whyFailed)(error, '입장 인증 설정에 실패했습니다.'));
    }
}
