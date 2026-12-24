"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.data = void 0;
exports.execute = execute;
exports.handleDeleteMyDataButton = handleDeleteMyDataButton;
const discord_js_1 = require("discord.js");
const dataCleanup_1 = require("../services/dataCleanup");
const dashboardLink_1 = require("../utils/dashboardLink");
exports.data = new discord_js_1.SlashCommandBuilder()
    .setName('내정보삭제')
    .setDescription('이 서버에 저장된 내 개인 설정과 활동 데이터를 직접 삭제해요')
    .setDMPermission(false);
async function execute(interaction) {
    if (!interaction.guild) {
        return interaction.reply({ content: '서버 안에서만 사용할 수 있어요.', ephemeral: true });
    }
    const privacyUrl = (0, dashboardLink_1.publicUrl)('/privacy')?.toString();
    const embed = new discord_js_1.EmbedBuilder()
        .setTitle('🗑️ 내 정보 삭제 확인')
        .setColor(0xe74c3c)
        .setDescription([
        '이 서버에 저장된 내 개인 데이터를 삭제해요. **삭제한 뒤에는 되돌릴 수 없어요.**',
        '',
        '**삭제되는 항목**',
        '• TTS 개인 설정(목소리·속도·피치·음량) 및 최근 발화 기록',
        '• 레벨·경험치·음성/채팅 활동 기록',
        '• 포인트·출석·생일·미니게임 전적',
        '• 펫·프로필·업적·단짝·익명 고민함 작성 기록·게임 티어',
        '',
        '**유지되는 항목**',
        '• 서버 안전을 위한 경고·제재·신고·관리자 메모 기록은 서버 운영 정책상 자동으로 지워지지 않아요.',
        '• 그 외 삭제 문의는 **its.unxlo@gmail.com** 또는 공식 지원 서버로 연락해 주세요.',
        ...(privacyUrl ? ['', `📄 [개인정보 처리방침 보기](${privacyUrl})`] : []),
    ].join('\n'));
    const row = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder()
        .setCustomId(`delete-my-data:confirm:${interaction.user.id}`)
        .setLabel('네, 내 정보를 삭제할게요')
        .setStyle(discord_js_1.ButtonStyle.Danger), new discord_js_1.ButtonBuilder()
        .setCustomId(`delete-my-data:cancel:${interaction.user.id}`)
        .setLabel('취소')
        .setStyle(discord_js_1.ButtonStyle.Secondary));
    await interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
}
async function handleDeleteMyDataButton(interaction) {
    if (!interaction.customId.startsWith('delete-my-data:'))
        return false;
    const [, action, ownerId] = interaction.customId.split(':');
    if (interaction.user.id !== ownerId) {
        await interaction.reply({ content: '본인이 누른 삭제 확인 창에서만 처리할 수 있어요.', ephemeral: true });
        return true;
    }
    if (action === 'cancel') {
        await interaction.update({ content: '내 정보 삭제를 취소했어요.', embeds: [], components: [] });
        return true;
    }
    if (action === 'confirm' && interaction.guildId) {
        const { deleted } = (0, dataCleanup_1.deleteUserData)(interaction.guildId, interaction.user.id);
        const body = deleted.length
            ? `✅ 아래 항목의 내 데이터를 삭제했어요.\n${deleted.map(x => `• ${x}`).join('\n')}`
            : '✅ 이 서버에 삭제할 개인 데이터가 이미 없었어요.';
        await interaction.update({ content: body, embeds: [], components: [] });
        return true;
    }
    return false;
}
