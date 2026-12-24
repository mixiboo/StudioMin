"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PERM_PRESETS = exports.permCategory = exports.PERM_CATEGORIES = void 0;
exports.categoryForCommand = categoryForCommand;
exports.categoryForPage = categoryForPage;
exports.categoryForCustomId = categoryForCustomId;
exports.categoriesForAction = categoriesForAction;
exports.pageCategories = pageCategories;
const bots_1 = require("../bots");
const maintenance_1 = require("./maintenance");
const meta_1 = require("../features/meta");
exports.PERM_CATEGORIES = [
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
const BY_ID = new Map(exports.PERM_CATEGORIES.map(c => [c.id, c]));
const permCategory = (id) => BY_ID.get(id);
exports.permCategory = permCategory;
exports.PERM_PRESETS = [
    { id: 'mod', emoji: '🛡️', label: '모더레이터', desc: '경고부터 차단까지, 신고와 로그', cats: ['members', 'kickban', 'automod', 'safety', 'logs'] },
    { id: 'helper', emoji: '🎫', label: '문의 담당', desc: '티켓, 지원서, 신고함', cats: ['tickets', 'forms', 'safety'] },
    { id: 'event', emoji: '🎉', label: '이벤트 담당', desc: '투표·추첨, 포인트, 펫, 공지', cats: ['events', 'fun', 'pet', 'play', 'announce'] },
    { id: 'greeter', emoji: '👋', label: '새 멤버 담당', desc: '환영, 입장 인증, 역할, 지원서', cats: ['welcome', 'roles', 'forms'] },
    { id: 'voice', emoji: '🔊', label: '음성 담당', desc: 'TTS와 음성채널', cats: ['tts', 'tempvoice'] },
    { id: 'game', emoji: '🎮', label: '게임 담당', desc: '게임 모집, 티어, 레벨', cats: ['games', 'levels'] },
    { id: 'design', emoji: '🎨', label: '꾸미기 담당', desc: '서버 꾸미기, 템플릿, 환영 메시지', cats: ['decor', 'welcome', 'announce'] },
];
const COMMAND_CAT = {
    '킥': 'kickban', '밴': 'kickban', '경고': 'members', '타임아웃': 'members', '메모': 'members',
    '반응역할추가': 'roles', '반응역할제거': 'roles', '반응역할목록': 'roles', '반응역할패널': 'roles', '자동역할': 'roles',
    '펫': 'pet', '펫관리': 'pet',
    '제재': 'members', '이의제기': 'members', '기간차단': 'kickban', '공지확인': 'announce', '일정': 'announce',
};
const PAGE_CAT = {
    members: 'members', notes: 'members', reactionroles: 'roles', autoroles: 'roles', pet: 'pet',
};
const ACTION_CAT = [
    ['member.kick', ['kickban']], ['member.ban', ['kickban']], ['member.info', ['members', 'kickban', 'automod', 'levels']],
    ['member.', ['members']], ['warn.', ['members']], ['note.', ['members']],
    ['reactionRole.', ['roles']], ['autorole.', ['roles']],
    ['play.admin.info', ['play', 'pet', 'confess']], ['play.settings', ['play', 'pet']], ['pet.', ['pet']],
    ['levels.xp', ['levels', 'members']], ['exclude.', ['tts', 'members']],
    ['momosetup.', ['setup']],
];
const FEATURE_CAT = {
    member: { tts: 'tts', tempvoice: 'tempvoice', levels: 'levels', games_recruit: 'games', events: 'events', fun: 'fun', play: 'play', confess: 'confess', info: 'setup' },
    manager: { moderation: 'automod', safety: 'safety', stats: 'logs', forms: 'forms', welcome: 'welcome', logs: 'logs', tickets: 'tickets', decor: 'decor', announce: 'announce', backup: 'backup' },
};
const byFeature = (t) => (t && FEATURE_CAT[t.role]?.[t.feature]) || null;
function categoryForCommand(name) {
    if (COMMAND_CAT[name])
        return COMMAND_CAT[name];
    const bot = bots_1.COMMAND_BOT[name];
    if (bot === 'both' || name === '유저정보' || name === '서버정보')
        return null;
    return byFeature((0, maintenance_1.featureForCommand)(name));
}
function categoryForPage(page) {
    return PAGE_CAT[page] ?? byFeature(maintenance_1.PAGE_FEATURE[page] ?? null);
}
function categoryForCustomId(customId) {
    if (customId.startsWith('pet:'))
        return 'pet';
    const own = (0, meta_1.tabOf)(customId, ':')?.cats;
    if (own)
        return own[0];
    return byFeature((0, maintenance_1.featureForCustomId)(customId));
}
function categoriesForAction(action) {
    const hit = ACTION_CAT.find(([p]) => action === p || (p.endsWith('.') && action.startsWith(p)));
    if (hit)
        return hit[1];
    const own = (0, meta_1.tabOf)(action, '.')?.cats;
    if (own)
        return own;
    const f = (0, maintenance_1.featureForAction)(action);
    if (!f || f.feature === 'info' || f.feature === 'basic')
        return null;
    const c = byFeature(f);
    return c ? [c] : null;
}
const PAGE_ALSO = { members: ['kickban'] };
function pageCategories() {
    const out = {};
    for (const p of new Set([...Object.keys(maintenance_1.PAGE_FEATURE), ...Object.keys(PAGE_CAT)])) {
        const c = categoryForPage(p);
        if (c)
            out[p] = [c, ...(PAGE_ALSO[p] || [])];
    }
    for (const s of meta_1.SCREENS)
        out[s.id] = [...new Set(s.tabs.flatMap(t => t.cats ?? categoriesForAction(`${t.id}.save`) ?? []))];
    return out;
}
