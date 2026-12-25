"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
const botPerms_1 = require("../utils/botPerms");
const discord_js_1 = require("discord.js");
const serverBackup_1 = require("../services/serverBackup");
const dashboardLink_1 = require("../utils/dashboardLink");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('서버백업')
    .setDescription('역할과 채널 구조를 저장해 두고, 문제가 생기면 되돌립니다.')
    .setDMPermission(false)
    .setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.Administrator)
    .addSubcommand(s => s.setName('만들기').setDescription('지금 서버의 역할·채널·권한을 백업합니다.')
    .addStringOption(o => o.setName('이름').setDescription('백업 이름').setMaxLength(50)))
    .addSubcommand(s => s.setName('목록').setDescription('저장된 백업을 봅니다.'))
    .addSubcommand(s => s.setName('미리보기').setDescription('복원하면 무엇이 바뀌는지 미리 봅니다.')
    .addStringOption(o => o.setName('백업id').setDescription('목록에 나온 ID').setRequired(true).setMaxLength(10))
    .addStringOption(o => o.setName('방식').setDescription('복원 방식 (기본: 없어진 것만)').addChoices({ name: '없어진 것만 다시 만들기', value: 'missing' }, { name: '설정까지 백업 때로 맞추기', value: 'full' })))
    .addSubcommand(s => s.setName('복원').setDescription('백업으로 되돌립니다. 지금 있는 역할·채널은 지우지 않아요.')
    .addStringOption(o => o.setName('백업id').setDescription('목록에 나온 ID').setRequired(true).setMaxLength(10))
    .addStringOption(o => o.setName('확인').setDescription('정말 복원하려면 "복원"이라고 적어 주세요').setRequired(true).setMaxLength(10))
    .addStringOption(o => o.setName('방식').setDescription('복원 방식 (기본: 없어진 것만)').addChoices({ name: '없어진 것만 다시 만들기', value: 'missing' }, { name: '설정까지 백업 때로 맞추기', value: 'full' })))
    .addSubcommand(s => s.setName('삭제').setDescription('백업을 지웁니다.')
    .addStringOption(o => o.setName('백업id').setDescription('목록에 나온 ID').setRequired(true).setMaxLength(10)))
    .addSubcommand(s => s.setName('자동').setDescription('하루에 한 번 자동으로 백업합니다(최근 3개 보관).')
    .addBooleanOption(o => o.setName('켜기').setDescription('켜기 또는 끄기').setRequired(true)));
const t = (ms) => `<t:${Math.floor(ms / 1000)}:f>`;
const few = (list) => list.length ? list.slice(0, 8).map(x => (0, discord_js_1.escapeMarkdown)(x)).join(', ') + (list.length > 8 ? ` 외 ${list.length - 8}개` : '') : '없음';
async function execute(i) {
    await i.deferReply({ ephemeral: true });
    try {
        if (!i.guild)
            throw new Error('서버에서만 사용할 수 있습니다.');
        const sub = i.options.getSubcommand(), links = (0, dashboardLink_1.dashboardRows)([['backup', '대시보드에서 보기', '🌐']], i.guild.id);
        if (sub === '만들기') {
            const b = (0, serverBackup_1.backupSummary)((0, serverBackup_1.createBackup)(i.guild, i.options.getString('이름') || '', i.user.id));
            return i.editReply({ content: `💾 백업했어요. ID \`${b.id}\` · 역할 ${b.roles}개 · 카테고리 ${b.categories}개 · 채널 ${b.channels - b.categories}개`, components: links });
        }
        if (sub === '목록') {
            const list = (0, serverBackup_1.listBackups)(i.guild.id).map(serverBackup_1.backupSummary), a = (0, serverBackup_1.backupAuto)(i.guild.id);
            return i.editReply({ content: `자동 백업: **${a.auto ? '켜짐' : '꺼짐'}**\n` + (list.length ? list.map(b => `\`${b.id}\` · ${(0, discord_js_1.escapeMarkdown)(b.name)}${b.auto ? ' (자동)' : ''} · ${t(b.createdAt)} · 역할 ${b.roles} · 채널 ${b.channels}`).join('\n') : '저장된 백업이 없어요. `/서버백업 만들기`로 만들어 보세요.'), components: links });
        }
        if (sub === '자동') {
            const on = i.options.getBoolean('켜기', true);
            (0, serverBackup_1.setBackupAuto)(i.guild.id, on);
            return i.editReply(on ? '✅ 자동 백업을 켰어요. 하루에 한 번 백업하고 최근 3개만 남겨요.' : '자동 백업을 껐어요.');
        }
        const id = i.options.getString('백업id', true).trim();
        if (sub === '삭제') {
            (0, serverBackup_1.removeBackup)(i.guild.id, id);
            return i.editReply(`🗑️ 백업 \`${id}\`를 지웠어요.`);
        }
        const mode = (i.options.getString('방식') || 'missing'), b = (0, serverBackup_1.getBackup)(i.guild.id, id), plan = (0, serverBackup_1.planRestore)(i.guild, b, mode);
        const desc = `**${(0, discord_js_1.escapeMarkdown)(b.name)}** (${t(b.createdAt)}) · ${serverBackup_1.RESTORE_LABELS[mode]}\n새로 만들 역할: ${few(plan.createRoles)}\n새로 만들 채널: ${few(plan.createChannels)}` + (mode === 'full' ? `\n설정 맞출 역할: ${few(plan.updateRoles)}\n설정 맞출 채널: ${plan.updateChannels.length}개${plan.everyone ? '\n@everyone 권한도 맞춰요.' : ''}` : '') + (plan.skipped.length ? `\n건너뜀: ${few(plan.skipped)}` : '');
        if (sub === '미리보기')
            return i.editReply({ content: `🔍 미리보기 · 바뀔 것 ${(0, serverBackup_1.planTotal)(plan)}개\n${desc}`, components: links, allowedMentions: { parse: [] } });
        if (i.options.getString('확인', true).trim() !== '복원')
            throw new Error('확인 칸에 "복원"이라고 적어야 복원해요.');
        await i.editReply({ content: `⏳ 복원하는 중이에요… (${(0, serverBackup_1.planTotal)(plan)}개)\n${desc}`, allowedMentions: { parse: [] } });
        const r = await (0, serverBackup_1.restoreBackup)(i.guild, id, mode, i.user.id);
        return i.editReply({ content: `✅ ${r.summary}` + (r.failed.length ? `\n실패: ${few(r.failed)}\n봇 권한(역할 관리·채널 관리)과 역할 순서를 확인한 뒤 다시 복원해 주세요.` : ''), components: links, allowedMentions: { parse: [] } });
    }
    catch (error) {
        return i.editReply((0, botPerms_1.whyFailed)(error, '서버 백업 처리에 실패했습니다.'));
    }
}
