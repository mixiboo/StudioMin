import { COMMAND_BOT, type BotRole } from '../bots';
import { PAGE_FEATURE, featureForAction, featureForCommand, featureForCustomId } from './maintenance';
import { SCREENS, tabOf } from '../features/meta';

// 권한 관리의 '기능 묶음'이에요. 역할이나 멤버에게 묶음 단위로 관리 권한을 맡겨요.
// 새 기능을 만들면 maintenance.ts의 점검 기능 표에만 넣어도 알맞은 묶음에 자동으로 들어가요.
// 점검 기능보다 더 잘게 나누고 싶을 때만 아래 표(COMMAND_CAT·PAGE_CAT·ACTION_CAT)에 적어 주세요.

export interface PermCategory {
    id: string;
    bot: BotRole;
    emoji: string;
    label: string;
    desc: string;
    /** 따로 정하지 않았을 때 대시보드에서 이 묶음을 바꿀 수 있는 등급 */
    base: 'manager' | 'admin';
    /** 맡기기 전에 알아 둘 점 */
    caution?: string;
}

// 디스코드 선택 메뉴가 25개까지라서 묶음도 25개를 넘기지 않아요.
export const PERM_CATEGORIES: readonly PermCategory[] = [
    { id: 'members', bot: 'manager', emoji: '⚠️', label: '경고·타임아웃·메모', desc: '멤버 찾기, 경고, 타임아웃, 관리자 메모', base: 'manager' },
    { id: 'kickban', bot: 'manager', emoji: '🔨', label: '추방·차단', desc: '멤버를 서버에서 내보내거나 다시 못 들어오게 해요', base: 'manager', caution: '되돌리기 어려운 제재예요. 디스코드 권한이 없어도 봇으로 추방·차단할 수 있게 돼요.' },
    { id: 'automod', bot: 'manager', emoji: '🛡️', label: '자동 관리·메시지 삭제', desc: '자동 검열, 제재 단계, 자동 삭제, 메시지 한꺼번에 지우기', base: 'manager' },
    { id: 'safety', bot: 'manager', emoji: '🚨', label: '신고함·레이드 방어', desc: '신고 처리, 가입 폭주 잠금', base: 'manager' },
    { id: 'tickets', bot: 'manager', emoji: '🎫', label: '티켓 문의', desc: '티켓 설치, 문의 닫기', base: 'manager' },
    { id: 'forms', bot: 'manager', emoji: '📋', label: '지원서', desc: '지원서 만들기, 합격·불합격 처리', base: 'manager' },
    { id: 'welcome', bot: 'manager', emoji: '👋', label: '환영·퇴장·입장 인증', desc: '환영과 퇴장 메시지, 입장 인증', base: 'manager' },
    { id: 'roles', bot: 'manager', emoji: '🏷️', label: '반응 역할·자동 역할', desc: '이모지로 받는 역할, 조건별 역할, 기간제 역할', base: 'manager' },
    { id: 'announce', bot: 'manager', emoji: '📢', label: '공지·메시지', desc: '봇 메시지, 임베드, 예약 공지, 고정 메시지, 업데이트 공지', base: 'manager' },
    { id: 'logs', bot: 'manager', emoji: '📜', label: '서버 로그·통계', desc: '로그 채널과 종류, 실시간 변경 알림, 서버 통계', base: 'manager' },
    { id: 'decor', bot: 'manager', emoji: '🎨', label: '서버 꾸미기·관리 템플릿', desc: '채널과 역할 이름 꾸미기, 템플릿 적용', base: 'manager', caution: '채널과 역할을 모두 지우고 다시 만드는 기능도 들어 있어요. 믿을 수 있는 사람에게만 맡겨 주세요.' },
    { id: 'backup', bot: 'manager', emoji: '💾', label: '서버 백업', desc: '백업 만들기, 복원, 내려받기', base: 'admin', caution: '복원하면 역할과 채널 권한이 백업 때로 바뀌어요. 처음에는 어드민만 쓸 수 있어요.' },
    { id: 'tts', bot: 'member', emoji: '🔊', label: 'TTS·발음 사전·욕설 필터', desc: 'TTS 채널, 읽기 설정, 발음 사전, 읽기 제외, 욕설 필터', base: 'manager' },
    { id: 'tempvoice', bot: 'member', emoji: '🎧', label: '음성채널 자동 생성', desc: '생성 채널, 관리 패널, 다른 사람 방 관리', base: 'manager' },
    { id: 'levels', bot: 'member', emoji: '⭐', label: '레벨·랭킹', desc: '레벨 설정, 보상 역할, 경험치, 실시간 랭킹', base: 'manager' },
    { id: 'games', bot: 'member', emoji: '🎮', label: '게임 모집·티어', desc: '모집 패널, 모집 마감, 다른 사람 티어 고치기', base: 'manager' },
    { id: 'events', bot: 'member', emoji: '🎉', label: '투표·추첨', desc: '투표 만들기와 마감, 추첨 시작과 다시 뽑기', base: 'manager' },
    { id: 'fun', bot: 'member', emoji: '🪙', label: '포인트·상점·퀴즈·생일', desc: '포인트 지급, 상점 물건, 미니게임, 퀴즈, 생일 설정', base: 'manager' },
    { id: 'pet', bot: 'member', emoji: '🐾', label: '펫', desc: '펫 채널, 레이드, 대항전, 펫 설정', base: 'manager' },
    { id: 'play', bot: 'member', emoji: '🏅', label: '프로필·미션·단짝', desc: '주간 미션, 먹이 가격, 기념일 알림 설정', base: 'manager' },
    { id: 'confess', bot: 'member', emoji: '💌', label: '익명 고민함', desc: '고민함 채널, 글 지우기, 글쓴이 막기', base: 'manager', caution: '글쓴이 확인은 맡겨도 할 수 없고 늘 어드민만 할 수 있어요.' },
    { id: 'setup', bot: 'member', emoji: '🧩', label: '민쭌봇 채널 세팅', desc: '전용 채널과 패널을 한 번에 만들기', base: 'manager' },
];
const BY_ID = new Map(PERM_CATEGORIES.map(c => [c.id, c]));
export const permCategory = (id: string) => BY_ID.get(id);

/** 자주 쓰는 담당. 한 번 누르면 묶음 여러 개를 맡겨요. */
export const PERM_PRESETS: readonly { id: string; emoji: string; label: string; desc: string; cats: string[] }[] = [
    { id: 'mod', emoji: '🛡️', label: '모더레이터', desc: '경고부터 차단까지, 신고와 로그', cats: ['members', 'kickban', 'automod', 'safety', 'logs'] },
    { id: 'helper', emoji: '🎫', label: '문의 담당', desc: '티켓, 지원서, 신고함', cats: ['tickets', 'forms', 'safety'] },
    { id: 'event', emoji: '🎉', label: '이벤트 담당', desc: '투표·추첨, 포인트, 펫, 공지', cats: ['events', 'fun', 'pet', 'play', 'announce'] },
    { id: 'greeter', emoji: '👋', label: '새 멤버 담당', desc: '환영, 입장 인증, 역할, 지원서', cats: ['welcome', 'roles', 'forms'] },
    { id: 'voice', emoji: '🔊', label: '음성 담당', desc: 'TTS와 음성채널', cats: ['tts', 'tempvoice'] },
    { id: 'game', emoji: '🎮', label: '게임 담당', desc: '게임 모집, 티어, 레벨', cats: ['games', 'levels'] },
    { id: 'design', emoji: '🎨', label: '꾸미기 담당', desc: '서버 꾸미기, 템플릿, 환영 메시지', cats: ['decor', 'welcome', 'announce'] },
];

const COMMAND_CAT: Record<string, string> = {
    '킥': 'kickban', '밴': 'kickban', '경고': 'members', '타임아웃': 'members', '메모': 'members',
    '반응역할추가': 'roles', '반응역할제거': 'roles', '반응역할목록': 'roles', '반응역할패널': 'roles', '자동역할': 'roles',
    '펫': 'pet', '펫관리': 'pet',
    '제재': 'members', '이의제기': 'members', '기간차단': 'kickban', '공지확인': 'announce', '일정': 'announce',
};
const PAGE_CAT: Record<string, string> = {
    members: 'members', notes: 'members', reactionroles: 'roles', autoroles: 'roles', pet: 'pet',
};
// 앞에서부터 맞는 것을 써요. 여러 묶음을 적으면 그중 하나만 있어도 할 수 있어요.
const ACTION_CAT: [string, string[]][] = [
    ['member.kick', ['kickban']], ['member.ban', ['kickban']], ['member.info', ['members', 'kickban', 'automod', 'levels']],
    ['member.', ['members']], ['warn.', ['members']], ['note.', ['members']],
    ['reactionRole.', ['roles']], ['autorole.', ['roles']],
    ['play.admin.info', ['play', 'pet', 'confess']], ['play.settings', ['play', 'pet']], ['pet.', ['pet']],
    ['levels.xp', ['levels', 'members']], ['exclude.', ['tts', 'members']],
    ['momosetup.', ['setup']],
];
/** 점검 기능 → 권한 묶음 */
const FEATURE_CAT: Record<BotRole, Record<string, string>> = {
    member: { tts: 'tts', tempvoice: 'tempvoice', levels: 'levels', games_recruit: 'games', events: 'events', fun: 'fun', play: 'play', confess: 'confess', info: 'setup' },
    manager: { moderation: 'automod', safety: 'safety', stats: 'logs', forms: 'forms', welcome: 'welcome', logs: 'logs', tickets: 'tickets', decor: 'decor', announce: 'announce', backup: 'backup' },
};
const byFeature = (t: { role: BotRole; feature: string } | null) => (t && FEATURE_CAT[t.role]?.[t.feature]) || null;

export function categoryForCommand(name: string): string | null {
    if (COMMAND_CAT[name]) return COMMAND_CAT[name];
    const bot = COMMAND_BOT[name];
    // 핑·대시보드·정보 명령어는 누구나 쓰는 명령어라 묶음에 넣지 않아요.
    if (bot === 'both' || name === '유저정보' || name === '서버정보') return null;
    return byFeature(featureForCommand(name));
}
export function categoryForPage(page: string): string | null {
    return PAGE_CAT[page] ?? byFeature(PAGE_FEATURE[page] ?? null);
}
export function categoryForCustomId(customId: string): string | null {
    if (customId.startsWith('pet:')) return 'pet';
    const own = tabOf(customId, ':')?.cats; if (own) return own[0];
    return byFeature(featureForCustomId(customId));
}
/** 대시보드 작업에 필요한 묶음. 하나라도 있으면 돼요. 모르는 작업이면 null(예전처럼 등급만 봐요). */
export function categoriesForAction(action: string): string[] | null {
    const hit = ACTION_CAT.find(([p]) => action === p || (p.endsWith('.') && action.startsWith(p)));
    if (hit) return hit[1];
    const own = tabOf(action, '.')?.cats; if (own) return own;
    const f = featureForAction(action);
    // 기본값(info·basic)은 표에 없는 작업이라는 뜻이에요.
    if (!f || f.feature === 'info' || f.feature === 'basic') return null;
    const c = byFeature(f);
    return c ? [c] : null;
}
// 화면 하나를 여러 묶음이 같이 써요. 하나만 맡아도 들어갈 수 있고, 화면 안에서 맡은 부분만 보여요.
const PAGE_ALSO: Record<string, string[]> = { members: ['kickban'] };
/** 대시보드 화면 → 이 중 하나만 맡아도 관리할 수 있는 묶음들 */
export function pageCategories(): Record<string, string[]> {
    const out: Record<string, string[]> = {};
    for (const p of new Set([...Object.keys(PAGE_FEATURE), ...Object.keys(PAGE_CAT)])) { const c = categoryForPage(p); if (c) out[p] = [c, ...(PAGE_ALSO[p] || [])]; }
    // 새 기능 화면은 탭마다 묶음이 달라서, 탭 하나만 맡아도 들어갈 수 있게 모두 모아요.
    for (const s of SCREENS) out[s.id] = [...new Set(s.tabs.flatMap(t => t.cats ?? categoriesForAction(`${t.id}.save`) ?? []))];
    return out;
}
