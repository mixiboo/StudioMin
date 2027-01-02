"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.JOIN_PANELS = exports.tabOf = exports.FEATURE_MENU = exports.FEATURE_COMMAND = exports.FEATURE_TAB = exports.SCREENS = void 0;
exports.tabIndex = tabIndex;
exports.SCREENS = [
    { id: 'votemember', name: '추천하고 열기', bot: 'member', level: 'user', maint: 'info', tabs: [{ id: 'votemember', name: '추천하고 열기' }] },
    { id: 'votemanager', name: '추천하고 열기', bot: 'manager', level: 'user', maint: 'basic', tabs: [{ id: 'votemanager', name: '추천하고 열기' }] },
    { id: 'joinpanel', name: '참여 패널', bot: 'member', level: 'manager', maint: 'info', commands: ['참여패널'], tabs: [{ id: 'joinpanel', name: '참여 패널', cats: ['setup', 'fun', 'play', 'confess', 'levels', 'tts'] }] },
    { id: 'memories', name: '추억 상자', bot: 'member', level: 'user', maint: 'play', commands: ['타임캡슐', '디데이', '명예의전당', '일기', '펫사진첩'], tabs: [{ id: 'capsule', name: '타임캡슐' }, { id: 'diary', name: '한 줄 일기' }, { id: 'petalbum', name: '펫 사진첩' }, { id: 'dday', name: '디데이' }, { id: 'hall', name: '명예의 전당' }] },
    { id: 'hangout', name: '함께 어울리기', bot: 'member', level: 'user', maint: 'play', commands: ['친구찾기', '영화목록'], tabs: [{ id: 'findfriend', name: '친구 찾기' }, { id: 'movies', name: '같이 볼 영화' }] },
    { id: 'together', name: '포인트 놀이', bot: 'member', level: 'user', maint: 'fun', commands: ['공동목표', '출석달력', '깜짝상자', '저금통', '경매'], tabs: [{ id: 'goal', name: '공동 목표' }, { id: 'stamps', name: '출석 달력' }, { id: 'giftbox', name: '깜짝 상자' }, { id: 'bank', name: '저금통' }, { id: 'auction', name: '경매' }] },
    { id: 'chatplay', name: '채팅 놀이', bot: 'member', level: 'user', maint: 'fun', commands: ['이모지퀴즈', '타자대결', '이어쓰기', '대화주제'], tabs: [{ id: 'emojiquiz', name: '이모지 퀴즈' }, { id: 'typing', name: '타자 대결' }, { id: 'story', name: '이어 쓰기' }, { id: 'topic', name: '대화 주제' }] },
    { id: 'voiceplay', name: '음성방 놀이', bot: 'member', level: 'user', maint: 'tts', commands: ['입장멘트', '효과음', '목소리'], tabs: [{ id: 'entrance', name: '입장 멘트' }, { id: 'voicefav', name: '목소리 즐겨찾기' }, { id: 'soundboard', name: '효과음' }] },
    { id: 'checkup', name: '서버 건강 진단', bot: 'manager', level: 'manager', maint: 'safety', commands: ['서버진단'], tabs: [{ id: 'checkup', name: '건강 진단' }] },
    { id: 'promo', name: '홍보 도우미', bot: 'manager', level: 'manager', maint: 'announce', commands: ['범프', '이벤트', '제휴', '공지보내기'], tabs: [{ id: 'bump', name: 'bump 알림' }, { id: 'eventkit', name: '이벤트 도우미', cats: ['announce', 'events'] }, { id: 'partner', name: '제휴 서버' }, { id: 'multicast', name: '여러 서버 공지' }] },
    {
        id: 'security', name: '보안 지킴이', bot: 'manager', level: 'manager', maint: 'safety', commands: ['보안'], tabs: [
            { id: 'phish', name: '피싱 차단' }, { id: 'hacked', name: '해킹 계정' }, { id: 'adminguard', name: '관리자 보호' },
            { id: 'impersonate', name: '사칭 찾기' }, { id: 'privacymask', name: '개인정보 가리기' }, { id: 'night', name: '야간 모드' }, { id: 'seclog', name: '알림과 기록' },
        ],
    },
    {
        id: 'sanctions', name: '제재 도구', bot: 'manager', level: 'manager', maint: 'moderation', commands: ['제재', '기간차단', '이의제기', '골라지우기', '채널잠금', '연습모드'], menus: { '기준표로 제재': '제재' }, tabs: [
            { id: 'sanction', name: '제재 기준표', cats: ['members', 'kickban'] }, { id: 'tempban', name: '기간 차단', cats: ['kickban'] }, { id: 'appeal', name: '이의 제기', cats: ['members', 'kickban'] },
            { id: 'pick', name: '골라 지우기' }, { id: 'chlock', name: '채널 잠금' }, { id: 'practice', name: '연습 모드' },
        ],
    },
    {
        id: 'support', name: '문의·의견 도우미', bot: 'manager', level: 'manager', maint: 'tickets', commands: ['자동답변', '건의함', '공지확인', '문의만족도', '문의기록'], tabs: [
            { id: 'tickettype', name: '문의 종류' }, { id: 'rating', name: '문의 만족도' }, { id: 'transcript', name: '대화 보관' }, { id: 'faq', name: '자동 답변' }, { id: 'suggest', name: '건의함' }, { id: 'readcheck', name: '공지 확인', cats: ['announce'] },
        ],
    },
    {
        id: 'newcomers', name: '멤버 챙기기', bot: 'manager', level: 'manager', maint: 'welcome', commands: ['환영인사', '초대', '길잡이', '규칙퀴즈', '초대이벤트'], tabs: [
            { id: 'greet', name: '환영 인사' }, { id: 'rulequiz', name: '규칙 퀴즈' },
            { id: 'invites', name: '초대 추적' }, { id: 'inviteevent', name: '초대 이벤트' }, { id: 'onboard', name: '새 멤버 길잡이' }, { id: 'inactive', name: '잠수 멤버', cats: ['kickban'] }, { id: 'boost', name: '부스트 감사' },
        ],
    },
    {
        id: 'operations', name: '운영 살림', bot: 'manager', level: 'manager', maint: 'stats', commands: ['운영', '일정'], tabs: [
            { id: 'weekly', name: '주간 보고서' }, { id: 'calendar', name: '서버 일정표', cats: ['announce'] },
        ],
    },
    { id: 'staffroom', name: '운영진 방', bot: 'manager', level: 'manager', maint: 'stats', commands: ['근무표', '할일'], tabs: [{ id: 'duty', name: '근무표' }, { id: 'todo', name: '할 일' }] },
    { id: 'tidy', name: '서버 정리', bot: 'manager', level: 'manager', maint: 'decor', commands: ['조용한채널', '빈역할', '별명규칙'], tabs: [{ id: 'quietch', name: '조용한 채널' }, { id: 'rolesweep', name: '빈 역할' }, { id: 'nickrule', name: '별명 규칙', cats: ['members'] }] },
    { id: 'chrules', name: '채널 규칙', bot: 'manager', level: 'manager', maint: 'moderation', commands: ['사진채널', '자동스레드'], tabs: [{ id: 'photoonly', name: '사진 전용' }, { id: 'autothread', name: '자동 스레드' }] },
    { id: 'setups', name: '설정 관리', bot: 'manager', level: 'manager', maint: 'backup', commands: ['설정복사', '설정되돌리기'], tabs: [{ id: 'copycfg', name: '설정 복사' }, { id: 'undo', name: '바뀐 설정' }] },
];
function tabIndex(screens) {
    return Object.fromEntries(screens.flatMap(s => s.tabs.map(t => [t.id, { screen: s.id, bot: s.bot, maint: s.maint, name: t.name, level: t.level ?? s.level, cats: t.cats }])));
}
exports.FEATURE_TAB = tabIndex(exports.SCREENS);
exports.FEATURE_COMMAND = Object.fromEntries(exports.SCREENS.flatMap(s => (s.commands ?? []).map(c => [c, { bot: s.bot, maint: s.maint }])));
exports.FEATURE_MENU = Object.assign({}, ...exports.SCREENS.map(s => s.menus ?? {}));
const tabOf = (key, sep) => { const id = key.split(sep)[0]; return Object.prototype.hasOwnProperty.call(exports.FEATURE_TAB, id) ? exports.FEATURE_TAB[id] : undefined; };
exports.tabOf = tabOf;
const J = (prefix, maint, page, id, name) => ({ id, prefix, name, page, maint });
exports.JOIN_PANELS = [
    J('fun', 'fun', 'birthdays', 'birthdays', '생일'), J('confess', 'confess', 'confess', 'confess', '익명 고민함'), J('play', 'play', 'friends', 'friends', '커플·친구'),
    J('capsule', 'play', 'memories', 'capsule', '타임캡슐'), J('diary', 'play', 'memories', 'diary', '한 줄 일기'), J('petalbum', 'play', 'memories', 'petalbum', '펫 사진첩'), J('dday', 'play', 'memories', 'dday', '디데이'), J('hall', 'play', 'memories', 'hall', '명예의 전당'),
    J('findfriend', 'play', 'hangout', 'findfriend', '친구 찾기'), J('movies', 'play', 'hangout', 'movies', '같이 볼 영화'),
    J('fun', 'fun', 'points', 'points', '출석·포인트'), J('fun', 'fun', 'shop', 'shop', '포인트 상점'), J('goal', 'fun', 'together', 'goal', '공동 목표'), J('stamps', 'fun', 'together', 'stamps', '출석 달력'), J('bank', 'fun', 'together', 'bank', '저금통'), J('auction', 'fun', 'together', 'auction', '경매'),
    J('fun', 'fun', 'games', 'games', '미니게임'), J('emojiquiz', 'fun', 'chatplay', 'emojiquiz', '이모지 퀴즈'), J('typing', 'fun', 'chatplay', 'typing', '타자 대결'), J('story', 'fun', 'chatplay', 'story', '이어 쓰기'), J('topic', 'fun', 'chatplay', 'topic', '대화 주제'),
    J('play', 'play', 'missions', 'missions', '주간 미션'), J('play', 'play', 'badges', 'badges', '뱃지'), J('play', 'play', 'profile', 'profile', '프로필 카드'), J('play', 'play', 'activity', 'activity', '음성방 활동'), J('level', 'levels', 'levels', 'levels', '레벨'),
    J('entrance', 'tts', 'voiceplay', 'entrance', '입장 멘트'), J('voicefav', 'tts', 'voiceplay', 'voicefav', '목소리 즐겨찾기'), J('soundboard', 'tts', 'voiceplay', 'soundboard', '효과음'),
];
