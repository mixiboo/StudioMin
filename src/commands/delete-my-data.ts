import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, SlashCommandBuilder, type ButtonInteraction, type ChatInputCommandInteraction } from 'discord.js';
import { deleteUserData } from '../services/dataCleanup';
import { managerGuild } from '../services/opsShared';
import { publicUrl } from '../utils/dashboardLink';

export const data = new SlashCommandBuilder()
    .setName('내정보삭제')
    .setDescription('이 서버에 저장된 내 개인 설정과 활동 데이터를 직접 삭제해요')
    .setDMPermission(false);

export async function execute(interaction: ChatInputCommandInteraction) {
    if (!interaction.guild) {
        return interaction.reply({ content: '서버 안에서만 사용할 수 있어요.', ephemeral: true });
    }
    const privacyUrl = publicUrl('/privacy')?.toString();
    const embed = new EmbedBuilder()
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
            '• 지원서, 건의와 투표, 공지 확인, 일정 참석, 닫힌 문의 기록',
            '• 내 음성방 설정, 초대·최근 활동·길잡이·부스트 선물 기록',
            '• 다른 집에 남긴 방명록과 펫 선물 기록',
            '• 타임캡슐(내가 썼거나 나에게 온 편지), 입장 멘트, bump 기록, 공동 목표·이벤트 참여 기록, 출석 달력, 깜짝 상자, 저금통, 경매, 타자 대결, 이어 쓰기, 명예의 전당 기록, 펫 사진첩, 한 줄 일기, 목소리 즐겨찾기, 친구 찾기 소개, 같이 볼 영화 목록',
            '• 문의 별점의 이름과 한마디, 닫힌 문의 대화 목록, 운영진 근무·할 일 기록',
            '• 별명 알림, 초대 이벤트 결과, 여러 서버에 보낸 공지 목록, 연습 모드 기록, 설정을 바꾼 사람 기록',
            '• 봇에게 DM으로 보낸 개발자 문의와 답장(서버와 상관없이 모두)',
            '',
            '**유지되는 항목**',
            '• 서버 안전을 위한 경고·제재·신고·관리자 메모 기록은 서버 운영 정책상 자동으로 지워지지 않아요.',
            '• 열려 있는 티켓 문의, 기간제 역할, 다음 부스트 선물 날짜처럼 지금 쓰는 기록은 남아요.',
            '• 디스코드 채널에 이미 올라간 글은 남을 수 있어요. 지원서와 건의 카드는 봇이 함께 지워요.',
            '• 그 외 삭제 문의는 **its.unxlo@gmail.com** 또는 공식 지원 서버로 연락해 주세요.',
            ...(privacyUrl ? ['', `📄 [개인정보 처리방침 보기](${privacyUrl})`] : []),
        ].join('\n'));

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder()
            .setCustomId(`delete-my-data:confirm:${interaction.user.id}`)
            .setLabel('네, 내 정보를 삭제할게요')
            .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
            .setCustomId(`delete-my-data:cancel:${interaction.user.id}`)
            .setLabel('취소')
            .setStyle(ButtonStyle.Secondary),
    );
    await interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
}

export async function handleDeleteMyDataButton(interaction: ButtonInteraction): Promise<boolean> {
    if (!interaction.customId.startsWith('delete-my-data:')) return false;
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
        await interaction.deferUpdate();
        const { deleted, posts } = deleteUserData(interaction.guildId, interaction.user.id);
        let left = 0;
        const guild = interaction.guild && managerGuild(interaction.guild);
        for (const [channelId, messageId] of posts) {
            const ch = guild?.channels.cache.get(channelId);
            // 이미 지워진 글(10008)은 성공으로 봐요.
            if (ch?.isTextBased()) await ch.messages.delete(messageId).catch(e => { if (e?.code !== 10008) left++; });
        }
        const body = deleted.length
            ? `✅ 아래 항목의 내 데이터를 삭제했어요.\n${deleted.map(x => `• ${x}`).join('\n')}${left ? `\n\n디스코드에 올라간 카드 ${left}개는 지우지 못했어요. 서버 관리진에게 지워 달라고 해 주세요.` : ''}`
            : '✅ 이 서버에 삭제할 개인 데이터가 이미 없었어요.';
        await interaction.editReply({ content: body, embeds: [], components: [] });
        return true;
    }
    return false;
}
