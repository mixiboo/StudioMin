import { ChatInputCommandInteraction, EmbedBuilder, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { dashboardRows, dashboardUrl } from '../utils/dashboardLink';

// /대시보드: 웹 대시보드 바로 가기. 누구나 쓸 수 있고, 서버 관리 권한이 있으면 관리 화면 버튼도 보여 줘요.

export const data = new SlashCommandBuilder()
    .setName('대시보드')
    .setDescription('모모 웹 대시보드 바로 가기 버튼을 보여 줘요.')
    .setDMPermission(false)
    .addBooleanOption(o => o.setName('공개').setDescription('채널의 모두에게 보이게 올릴까요? (기본: 나만 보기)'));

const USER_LINKS: [string, string, string][] = [
    ['mytts', '내 TTS 목소리', '🗣️'], ['myvoice', '내 음성채널', '🎧'], ['levels', '레벨 순위', '⭐'], ['ranking', '실시간 랭킹', '🏆'], ['tiers', '게임 티어', '🎮'],
    ['recruit', '게임 모집', '🙌'], ['music', '음악', '🎵'], ['polls', '투표', '📊'], ['updates', '새 소식', '🔔'], ['overview', '대시보드 홈', '🏠'],
];
const MANAGER_LINKS: [string, string, string][] = [
    ['home', '서버 현황', '🖥️'], ['tempvoice', '음성채널 자동 생성', '🔊'], ['decor', '서버 꾸미기', '✨'], ['logs', '서버 로그', '📜'], ['welcome', '환영·퇴장', '👋'],
];

export async function execute(i: ChatInputCommandInteraction) {
    if (!i.inCachedGuild()) return i.reply({ content: '서버에서만 쓸 수 있어요.', ephemeral: true });
    const home = dashboardUrl('overview', i.guildId);
    if (!home) return i.reply({ content: '이 봇은 아직 웹 대시보드 주소가 설정되지 않았어요.', ephemeral: true });
    const pub = i.options.getBoolean('공개') ?? false;
    const manager = !pub && i.memberPermissions.has(PermissionFlagsBits.ManageGuild);
    const e = new EmbedBuilder().setColor(0xB9A3E3).setTitle('🌐 모모 대시보드')
        .setURL(home)
        .setDescription([
            '디스코드로 로그인하면 이 서버 화면이 바로 열려요.',
            '',
            '🗣️ **내 TTS 목소리** 목소리·속도·피치를 골라요',
            '🎧 **내 음성채널** 내 방 멤버 음소거·이름·인원·음질·지역',
            '⭐ **레벨·랭킹** 내 순위와 서버 랭킹을 봐요',
            '🎮 **게임 티어·모집** 티어 등록, 같이 할 사람 부르기',
            ...(manager ? ['', '**관리자 메뉴** 서버 설정은 아래 두 번째 버튼 묶음에서 바로 가요.'] : []),
        ].join('\n'))
        .setFooter({ text: '버튼을 누르면 브라우저에서 열려요.' });
    const rows = [...dashboardRows(USER_LINKS, i.guildId), ...(manager ? dashboardRows(MANAGER_LINKS, i.guildId) : [])];
    return i.reply({ embeds: [e], components: rows, ephemeral: !pub });
}
