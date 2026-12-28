// 관리 템플릿의 재료: 항목 10가지, 테마 21가지, 역할 묶음, 서버 종류, 제목 장식.
// 여기에는 문구와 모양만 있고, 저장·적용은 manageTemplates.ts, 메시지 만들기는 mtplDesign.ts가 해요.

export type ItemId = 'welcome' | 'leave' | 'dm' | 'boost' | 'rules' | 'roles' | 'guide' | 'intro' | 'faq' | 'notice';
/** auto: 일이 생기면 봇이 알아서 보내요. post: 채널에 한 번 올려 두는 글이에요. */
export interface ItemInfo { id: ItemId; label: string; emoji: string; type: 'auto' | 'post'; hint: string; channelNames: string[]; newChannel: string }
export const ITEMS: ItemInfo[] = [
    { id: 'welcome', label: '환영 메시지', emoji: '👋', type: 'auto', hint: '새 멤버가 들어오면 채널에 보내요.', channelNames: ['환영', '입장', '웰컴', 'welcome', '입퇴장', '들어온'], newChannel: '👋환영' },
    { id: 'leave', label: '퇴장 메시지', emoji: '🚪', type: 'auto', hint: '멤버가 나가면 채널에 보내요.', channelNames: ['퇴장', '작별', '입퇴장', 'leave', 'goodbye', '환영'], newChannel: '🚪퇴장' },
    { id: 'dm', label: '환영 DM', emoji: '💌', type: 'auto', hint: '새 멤버에게 개인 메시지로 안내를 보내요. DM을 막아 둔 사람에게는 가지 않아요.', channelNames: [], newChannel: '' },
    { id: 'boost', label: '부스트 감사', emoji: '💎', type: 'auto', hint: '누군가 서버를 부스트하면 고맙다고 채널에 올려요.', channelNames: ['부스트', 'boost', '후원', '감사'], newChannel: '💎부스트' },
    { id: 'rules', label: '규칙 안내', emoji: '📜', type: 'post', hint: '서버 규칙을 채널에 올려요.', channelNames: ['규칙', '룰', 'rule', '약속', '공지사항'], newChannel: '📜규칙' },
    { id: 'roles', label: '역할 받기', emoji: '🎭', type: 'post', hint: '누르면 역할을 주는 글을 올려요. 없는 역할은 새로 만들어요.', channelNames: ['역할', 'role', '롤받기'], newChannel: '🎭역할받기' },
    { id: 'guide', label: '서버 이용 안내', emoji: '🧭', type: 'post', hint: '어떤 채널에서 무엇을 하는지 알려 주는 글이에요.', channelNames: ['안내', '가이드', 'guide', '이용', '시작'], newChannel: '🧭서버안내' },
    { id: 'intro', label: '자기소개 양식', emoji: '🙋', type: 'post', hint: '자기소개를 어떻게 쓰면 되는지 양식을 올려요.', channelNames: ['자기소개', '소개', 'introduce', '인사'], newChannel: '🙋자기소개' },
    { id: 'faq', label: '자주 묻는 질문', emoji: '💡', type: 'post', hint: '자주 나오는 질문과 답을 모아 올려요.', channelNames: ['질문', 'faq', 'qna', '문의', '도움'], newChannel: '💡자주묻는질문' },
    { id: 'notice', label: '공지 틀', emoji: '📢', type: 'post', hint: '공지나 이벤트 소식을 예쁘게 올려요.', channelNames: ['공지', 'notice', 'announcement', '소식', '이벤트'], newChannel: '📢공지' },
];
export const itemInfo = (id: ItemId) => ITEMS.find(i => i.id === id)!;
export const isItem = (v: unknown): v is ItemId => ITEMS.some(i => i.id === v);
export const isAuto = (id: ItemId) => itemInfo(id).type === 'auto';

// ── 제목 장식 ──
export const TITLE_DECOS: { id: string; label: string; fmt: (t: string) => string }[] = [
    { id: 'none', label: '장식 없음', fmt: t => t },
    { id: 'sparkle', label: '˚₊‧ 제목 ‧₊˚', fmt: t => `˚₊‧ ${t} ‧₊˚` },
    { id: 'round', label: '꒰ 제목 ꒱', fmt: t => `꒰ ${t} ꒱` },
    { id: 'ribbon', label: '୨ 제목 ୧', fmt: t => `୨ ${t} ୧` },
    { id: 'star', label: '✦ 제목 ✦', fmt: t => `✦ ${t} ✦` },
    { id: 'twinkle', label: '✧ 제목 ✧', fmt: t => `✧ ${t} ✧` },
    { id: 'heart', label: '♡ 제목 ♡', fmt: t => `♡ ${t} ♡` },
    { id: 'flower', label: '✿ 제목 ✿', fmt: t => `✿ ${t} ✿` },
    { id: 'moon', label: '☾ 제목 ☽', fmt: t => `☾ ${t} ☽` },
    { id: 'snow', label: '❄ 제목 ❄', fmt: t => `❄ ${t} ❄` },
    { id: 'music', label: '♪ 제목 ♪', fmt: t => `♪ ${t} ♪` },
    { id: 'crown', label: '♔ 제목 ♔', fmt: t => `♔ ${t} ♔` },
    { id: 'lace', label: '꒷꒦ 제목 ꒦꒷', fmt: t => `꒷꒦ ${t} ꒦꒷` },
    { id: 'line', label: '── 제목 ──', fmt: t => `── ${t} ──` },
    { id: 'double', label: '══ 제목 ══', fmt: t => `══ ${t} ══` },
    { id: 'block', label: '▰▱ 제목 ▱▰', fmt: t => `▰▱ ${t} ▱▰` },
    { id: 'wave', label: '〜 제목 〜', fmt: t => `〜 ${t} 〜` },
    { id: 'dots', label: '· · 제목 · ·', fmt: t => `· · ${t} · ·` },
    { id: 'black', label: '【 제목 】', fmt: t => `【 ${t} 】` },
    { id: 'corner', label: '「 제목 」', fmt: t => `「 ${t} 」` },
    { id: 'corner2', label: '『 제목 』', fmt: t => `『 ${t} 』` },
    { id: 'tort', label: '〔 제목 〕', fmt: t => `〔 ${t} 〕` },
    { id: 'bar', label: '┃ 제목', fmt: t => `┃ ${t}` },
    { id: 'arrow', label: '▸ 제목', fmt: t => `▸ ${t}` },
    { id: 'code', label: '</> 제목', fmt: t => `</> ${t}` },
];

// ── 테마 ──
interface Words { title: string; body: string; footer: string }
export interface Theme {
    id: string; label: string; description: string; color: string; leaveColor: string;
    group: '귀여운' | '차분한' | '신나는' | '깔끔한' | '계절';
    deco: string; bullet: string; customBullet?: string; divider: string; customDivider?: string; spacing?: boolean;
    card: string;                       // 어울리는 카드 그림 배경(mtplCard.ts)
    marks: [string, string, string];    // 다른 항목 문구에 섞는 이모지
    welcome: Words; leave: Words;
    rules: { title: string; intro: string; footer: string; lines?: string[] };
    roles: { title: string; intro: string; footer: string; line: string };
}

export const RULE_LINES = [
    '서로 존중하고 예쁜 말을 써요.',
    '욕설·비하·차별 발언은 하지 않아요.',
    '도배와 무분별한 멘션은 하지 않아요.',
    '광고·홍보는 운영진 허락을 받고 해요.',
    '나와 다른 사람의 개인정보를 지켜요.',
    '문제가 생기면 운영진에게 알려 주세요.',
];

/** 개발 서버 규칙. 코드 에디터 테마와 '개발 서버' 종류가 같이 써요. */
const DEV_RULES = [
    '서로 존중하고, 초보자의 질문도 반갑게 받아 줘요.',
    '토큰·비밀번호·API 키는 절대 올리지 않아요.',
    '질문할 때는 코드와 오류 메시지를 함께 올려요.',
    '남의 코드를 쓸 때는 출처와 라이선스를 지켜요.',
    '해킹·악성 코드·불법 프로그램 이야기는 하지 않아요.',
    '광고·구인 글은 운영진 허락을 받고 올려요.',
];

export const THEMES: Theme[] = [
    {
        id: 'lavender', label: '💜 라벤더', description: '은은한 보라색과 반짝이 장식', color: '#B9A3E3', leaveColor: '#8E7CC3', group: '귀여운',
        deco: 'sparkle', bullet: 'circle', divider: 'custom', customDivider: '┈┈┈┈┈┈┈ ⋆˚✿˚⋆ ┈┈┈┈┈┈┈', card: 'lavender', marks: ['💜', '🌙', '✨'],
        welcome: { title: '💜 어서 와요 💜', footer: '우리 서버가 반겨 드려요 ♡', body: '{user}님, **{server}**에 오신 걸 환영해요!\n\n> 🌙 **{memberCount}번째** 멤버가 되셨어요\n> 📜 규칙을 먼저 읽어 주세요\n> 💬 편하게 인사 나눠요' },
        leave: { title: '🌙 또 만나요', footer: '언제든 다시 놀러 와요', body: '**{username}**님이 {server}를 떠났어요.\n이제 **{memberCount}명**이 함께해요.' },
        rules: { title: '📜 서버 규칙', intro: '모두가 편하게 지낼 수 있도록 꼭 지켜 주세요.', footer: '규칙을 어기면 경고나 제재를 받을 수 있어요.' },
        roles: { title: '{set}', intro: '원하는 역할을 골라 주세요.\n한 번 더 누르면 역할이 빠져요.', footer: '고르면 바로 드려요 ♡', line: '{emoji} ┊ {role}' },
    },
    {
        id: 'sakura', label: '🌸 말랑 벚꽃', description: '분홍 벚꽃과 말랑한 말투', color: '#FFB7C5', leaveColor: '#F497AE', group: '귀여운',
        deco: 'round', bullet: 'custom', customBullet: '🌷', divider: 'custom', customDivider: '✿ ┈┈┈┈┈┈┈┈┈┈┈┈ ✿', card: 'sakura', marks: ['🌸', '🌷', '🎀'],
        welcome: { title: '🌸 환영해요 🌸', footer: '꽃길만 걸어요 ✿', body: '{user}님 안녕하세요! 🎀\n**{server}**에 놀러 와 줘서 고마워요.\n\n🌷 우리 서버의 **{memberCount}번째** 친구예요\n🌷 규칙 채널부터 둘러봐 주세요\n🌷 자기소개도 남겨 주면 좋아요' },
        leave: { title: '🌸 안녕, 또 봐요', footer: '다시 오면 꽃 피워 둘게요 ✿', body: '**{username}**님이 떠났어요. 🥺\n남은 친구는 **{memberCount}명**이에요.' },
        rules: { title: '🌸 우리 서버 약속', intro: '다 같이 기분 좋게 지내기 위한 약속이에요. 🎀', footer: '약속을 지켜 주는 당신이 최고예요 ♡' },
        roles: { title: '🌸 {set}', intro: '마음에 드는 걸 콕 눌러 주세요! 🎀\n다시 누르면 역할이 빠져요.', footer: '언제든 바꿀 수 있어요 ✿', line: '{emoji} ‧ {role}' },
    },
    {
        id: 'clean', label: '🤍 깔끔 심플', description: '장식 없이 정돈된 공식 서버 느낌', color: '#7289DA', leaveColor: '#99AAB5', group: '깔끔한',
        deco: 'none', bullet: 'number', divider: 'custom', customDivider: '────────────────', card: 'sky', marks: ['🔹', '📌', '✅'],
        welcome: { title: '환영합니다', footer: '즐거운 시간 보내세요', body: '{user}님, **{server}**에 오신 것을 환영해요.\n\n• 멤버 번호: **{memberCount}**\n• 규칙 채널을 먼저 확인해 주세요\n• 궁금한 점은 운영진에게 물어봐 주세요' },
        leave: { title: '멤버 퇴장', footer: '감사했어요', body: '**{username}**님이 서버를 나갔어요. 현재 멤버 **{memberCount}명**' },
        rules: { title: '서버 규칙', intro: '아래 규칙을 지켜 주세요.', footer: '규칙 위반 시 경고, 타임아웃, 추방될 수 있어요.' },
        roles: { title: '{set}', intro: '누르면 역할을 받고, 다시 누르면 빠져요.', footer: '역할은 언제든 바꿀 수 있어요', line: '{emoji}  {role}' },
    },
    {
        id: 'game', label: '🎮 게임 네온', description: '게임 접속 알림처럼 신나는 네온', color: '#39FF88', leaveColor: '#FF4D6D', group: '신나는',
        deco: 'none', bullet: 'arrow', divider: 'custom', customDivider: '▰▰▰▰▰▰▰▰▰▰▰▰', card: 'neon', marks: ['🎮', '🕹️', '🎯'],
        welcome: { title: '🎮 NEW PLAYER JOINED!', footer: 'GLHF! 즐겜해요', body: '{user}님이 **{server}**에 접속했어요!\n\n🕹️ 플레이어 번호 **#{memberCount}**\n🎯 역할 채널에서 게임 역할을 받아 보세요\n🔊 음성 채널에서 같이 한 판 해요' },
        leave: { title: '🎮 PLAYER LEFT', footer: 'GG, 또 만나요', body: '**{username}**님이 로그아웃했어요.\n남은 플레이어 **{memberCount}명**' },
        rules: { title: '🎮 서버 규칙 ─ READ ME', intro: '매너 있는 게임 문화를 위해 지켜 주세요.', footer: '규칙 위반은 경고 → 타임아웃 → 추방 순서예요.', lines: [...RULE_LINES.slice(0, 4), '트롤·고의 패배·핵 이야기는 하지 않아요.', RULE_LINES[5]] },
        roles: { title: '🎮 {set} ─ SELECT', intro: '골라 주면 같은 취향 친구를 찾기 쉬워져요.\n다시 누르면 빠져요.', footer: 'PRESS TO START', line: '▸ {emoji} {role}' },
    },
    {
        id: 'night', label: '🌌 밤하늘', description: '별빛과 달이 있는 차분한 남색', color: '#5B6CCF', leaveColor: '#3A4590', group: '차분한',
        deco: 'star', bullet: 'star', divider: 'custom', customDivider: '⋆ ˚｡⋆୨୧˚ ˚୨୧⋆｡˚ ⋆', card: 'night', marks: ['🌌', '🌙', '⭐'],
        welcome: { title: '새로운 별이 떴어요', footer: '오늘 밤도 함께해요 ☾', body: '{user}님, **{server}**의 밤하늘에 오신 걸 환영해요.\n\n☾ **{memberCount}번째** 별이 되셨어요\n✦ 규칙을 읽고 천천히 둘러봐 주세요\n✧ 좋은 꿈 같은 시간 보내요' },
        leave: { title: '별 하나가 졌어요', footer: '언젠가 다시 빛나길', body: '**{username}**님이 떠났어요.\n밤하늘엔 **{memberCount}개**의 별이 남았어요.' },
        rules: { title: '밤하늘 규칙', intro: '조용하고 따뜻한 밤을 위해 지켜 주세요.', footer: '모두의 밤을 지켜 주세요 ✧' },
        roles: { title: '{set}', intro: '나만의 별자리를 골라요.\n다시 누르면 빠져요.', footer: '☾ 언제든 바꿀 수 있어요', line: '✧ {emoji} {role}' },
    },
    {
        id: 'forest', label: '🌿 포근한 숲', description: '초록 잎사귀와 나무처럼 편안하게', color: '#7BC47F', leaveColor: '#C9A66B', group: '차분한',
        deco: 'none', bullet: 'custom', customBullet: '🍃', divider: 'custom', customDivider: '🌿 ─────────── 🌿', card: 'forest', marks: ['🌿', '🍃', '🌳'],
        welcome: { title: '🌿 반가워요, 새 친구!', footer: '푹 쉬다 가요 🍃', body: '{user}님, **{server}** 숲에 오신 걸 환영해요!\n\n🌱 **{memberCount}번째** 새싹이 돋았어요\n🍃 규칙을 읽고 편하게 쉬어 가요\n🌳 같이 이야기 나눠요' },
        leave: { title: '🍂 잘 가요, 친구', footer: '숲은 늘 여기 있어요', body: '**{username}**님이 숲을 떠났어요.\n지금 **{memberCount}명**이 함께 있어요.' },
        rules: { title: '🌳 숲속 약속', intro: '모두가 편히 쉴 수 있는 숲을 만들어요.', footer: '함께 가꾸는 숲이에요 🌱' },
        roles: { title: '🌿 {set}', intro: '눌러서 역할을 받아 가요.\n다시 누르면 빠져요.', footer: '🍃 언제든 바꿀 수 있어요', line: '🌱 {emoji} {role}' },
    },
    {
        id: 'ocean', label: '🌊 푸른 바다', description: '시원한 파도와 조개껍데기', color: '#4FB3E8', leaveColor: '#2F7FB8', group: '차분한',
        deco: 'wave', bullet: 'custom', customBullet: '🐚', divider: 'wave', card: 'sea', marks: ['🌊', '🐚', '🐬'],
        welcome: { title: '파도를 타고 왔어요', footer: '시원하게 놀다 가요 🌊', body: '{user}님, **{server}** 바다에 오신 걸 환영해요!\n\n🐬 **{memberCount}번째** 항해사가 되셨어요\n🐚 규칙이라는 등대를 먼저 확인해 주세요\n⛵ 천천히 둘러보고 인사 나눠요' },
        leave: { title: '배 한 척이 떠났어요', footer: '항구는 늘 열려 있어요', body: '**{username}**님이 먼바다로 떠났어요.\n항구에는 **{memberCount}명**이 있어요.' },
        rules: { title: '바다 안전 수칙', intro: '모두가 즐겁게 헤엄치려면 꼭 지켜 주세요.', footer: '안전하고 즐거운 바다를 만들어요 🐚' },
        roles: { title: '{set}', intro: '마음에 드는 걸 건져 가세요.\n다시 누르면 빠져요.', footer: '언제든 다시 고를 수 있어요 🌊', line: '🫧 {emoji} {role}' },
    },
    {
        id: 'cafe', label: '☕ 동네 카페', description: '따뜻한 갈색과 느긋한 말투', color: '#C89F7A', leaveColor: '#8B6B4E', group: '차분한',
        deco: 'corner', bullet: 'custom', customBullet: '☕', divider: 'dash', card: 'cafe', marks: ['☕', '🍪', '📖'],
        welcome: { title: '어서 오세요, 자리 있어요', footer: '오늘도 느긋하게 쉬다 가세요', body: '{user}님, **{server}** 카페에 오신 걸 환영해요.\n\n☕ **{memberCount}번째** 손님이에요\n📖 메뉴판(규칙)을 먼저 봐 주세요\n🍪 편한 자리에 앉아 이야기 나눠요' },
        leave: { title: '다녀가셨어요', footer: '자리는 비워 둘게요', body: '**{username}**님이 나갔어요.\n지금 **{memberCount}명**이 앉아 있어요.' },
        rules: { title: '카페 이용 안내', intro: '모두가 편히 쉴 수 있게 부탁드려요.', footer: '늘 찾아 주셔서 고마워요 ☕' },
        roles: { title: '{set} 메뉴판', intro: '원하는 메뉴를 주문해 주세요.\n다시 누르면 취소돼요.', footer: '주문은 언제든 바꿀 수 있어요', line: '{emoji} … {role}' },
    },
    {
        id: 'cat', label: '🐱 고양이 집사', description: '발자국과 냥냥 말투의 아기자기함', color: '#F6C177', leaveColor: '#B08D6A', group: '귀여운',
        deco: 'round', bullet: 'custom', customBullet: '🐾', divider: 'custom', customDivider: '🐾 ┈┈┈┈ 🐾 ┈┈┈┈ 🐾', card: 'cream', marks: ['🐱', '🐾', '🐟'],
        welcome: { title: '새 집사가 왔다냥', footer: '골골송 준비 완료 🐾', body: '{user}님, **{server}**에 온 걸 환영한다냥!\n\n🐾 **{memberCount}번째** 집사다냥\n🐟 규칙부터 읽고 오면 간식을 준다냥\n🧶 자기소개도 남겨 달라냥' },
        leave: { title: '집사가 떠났다냥', footer: '츄르 들고 돌아오라냥', body: '**{username}**님이 떠났다냥…\n남은 집사는 **{memberCount}명**이다냥.' },
        rules: { title: '🐾 집사 수칙', intro: '모두 사이좋게 지내려면 꼭 지켜 달라냥.', footer: '착한 집사에게는 골골송을 불러 준다냥' },
        roles: { title: '🐱 {set}', intro: '앞발로 콕 눌러 달라냥!\n다시 누르면 빠진다냥.', footer: '언제든 바꿔도 된다냥 🐾', line: '🐾 {emoji} {role}' },
    },
    {
        id: 'candy', label: '🍭 솜사탕', description: '분홍과 하늘색이 섞인 달콤한 느낌', color: '#FFAFD8', leaveColor: '#A8D8FF', group: '귀여운',
        deco: 'ribbon', bullet: 'bow', divider: 'ribbon', card: 'candy', marks: ['🍭', '🍬', '🧁'],
        welcome: { title: '달콤한 하루 시작!', footer: '매일매일 달콤하게 🍬', body: '{user}님, **{server}** 사탕 가게에 어서 와요!\n\n🍭 **{memberCount}번째** 달콤이가 됐어요\n🍬 규칙 한 알 먼저 꺼내 먹어요\n🧁 같이 수다 떨어요' },
        leave: { title: '사탕 하나가 굴러갔어요', footer: '달콤한 하루 보내요 🍬', body: '**{username}**님이 떠났어요.\n남은 달콤이는 **{memberCount}명**이에요.' },
        rules: { title: '달콤한 약속', intro: '모두의 하루가 달콤하려면 지켜 주세요.', footer: '약속을 지키면 하루가 더 달콤해요 🍭' },
        roles: { title: '{set}', intro: '맛있어 보이는 걸 골라 주세요!\n다시 누르면 빠져요.', footer: '언제든 다시 고를 수 있어요 🍬', line: '{emoji} ₊ {role}' },
    },
    {
        id: 'clover', label: '🍀 네잎클로버', description: '행운을 나누는 산뜻한 연두색', color: '#8FCB6B', leaveColor: '#6C9A5B', group: '귀여운',
        deco: 'sparkle', bullet: 'custom', customBullet: '🍀', divider: 'custom', customDivider: '🍀 ⋆ ┈┈┈┈┈┈ ⋆ 🍀', card: 'clover', marks: ['🍀', '🌼', '✨'],
        welcome: { title: '🍀 행운이 찾아왔어요', footer: '좋은 일만 가득하길 🍀', body: '{user}님, **{server}**에 와 줘서 고마워요!\n\n🍀 **{memberCount}번째** 행운이에요\n🌼 규칙을 읽으면 행운이 두 배가 돼요\n✨ 편하게 인사해 주세요' },
        leave: { title: '🍀 행운을 빌어요', footer: '어디서든 행복하길', body: '**{username}**님이 떠났어요.\n**{memberCount}명**이 행운을 빌어요.' },
        rules: { title: '🍀 행운의 규칙', intro: '모두의 행운을 지키는 약속이에요.', footer: '약속을 지키면 행운이 찾아와요' },
        roles: { title: '🍀 {set}', intro: '마음에 드는 잎을 눌러 주세요.\n다시 누르면 빠져요.', footer: '언제든 바꿀 수 있어요 🌼', line: '🍀 {emoji} {role}' },
    },
    {
        id: 'sunset', label: '🌇 노을빛', description: '주황과 분홍이 번지는 저녁 하늘', color: '#FF9E7A', leaveColor: '#C76B8E', group: '차분한',
        deco: 'dots', bullet: 'diamond', divider: 'dots', card: 'sunset', marks: ['🌇', '🧡', '🍊'],
        welcome: { title: '노을이 예쁜 시간에 왔네요', footer: '오늘 하루도 수고했어요', body: '{user}님, **{server}**에 오신 걸 환영해요.\n\n🧡 **{memberCount}번째** 노을을 함께 봐요\n🌇 규칙을 천천히 읽어 주세요\n🍊 오늘 있었던 일을 들려주세요' },
        leave: { title: '해가 저물었어요', footer: '내일도 노을은 떠요', body: '**{username}**님이 떠났어요.\n**{memberCount}명**이 노을을 보고 있어요.' },
        rules: { title: '노을 아래 약속', intro: '따뜻한 분위기를 함께 지켜 주세요.', footer: '함께라서 더 따뜻해요 🧡' },
        roles: { title: '{set}', intro: '마음에 드는 색을 골라 보세요.\n다시 누르면 빠져요.', footer: '언제든 바꿀 수 있어요', line: '⟡ {emoji} {role}' },
    },
    {
        id: 'royal', label: '👑 로열', description: '금색과 보라의 고급스러운 궁전', color: '#D4AF37', leaveColor: '#6B3FA0', group: '깔끔한',
        deco: 'crown', bullet: 'roman', divider: 'double', card: 'royal', marks: ['👑', '💎', '🏰'],
        welcome: { title: '귀한 손님이 오셨어요', footer: '품격 있는 시간을 보내세요', body: '{user}님, **{server}** 궁전에 오신 것을 환영합니다.\n\n👑 **{memberCount}번째** 귀빈이십니다\n📜 왕실 규칙을 먼저 살펴봐 주세요\n🥂 편안한 시간 보내시길 바랍니다' },
        leave: { title: '귀빈이 떠나셨어요', footer: '다시 모실 날을 기다립니다', body: '**{username}**님이 궁전을 떠나셨습니다.\n현재 귀빈 **{memberCount}명**이 머물고 계십니다.' },
        rules: { title: '왕실 규칙', intro: '품격 있는 서버를 위해 지켜 주시기 바랍니다.', footer: '규칙을 어기면 궁전에서 나가셔야 할 수 있습니다.' },
        roles: { title: '{set}', intro: '원하시는 작위를 고르세요.\n다시 누르면 내려놓을 수 있습니다.', footer: '언제든 바꾸실 수 있습니다', line: '❖ {emoji} {role}' },
    },
    {
        id: 'mono', label: '🖤 모던 블랙', description: '검정과 흰색의 세련된 느낌', color: '#2B2D31', leaveColor: '#5C5E66', group: '깔끔한',
        deco: 'bar', bullet: 'code', divider: 'line', card: 'mono', marks: ['▪️', '🖤', '🤍'],
        welcome: { title: 'WELCOME', footer: 'Enjoy your stay', body: '{user}\n**{server}**에 오신 걸 환영해요.\n\n`NO.` {memberCount}\n`01` 규칙 확인하기\n`02` 역할 고르기' },
        leave: { title: 'GOODBYE', footer: 'See you again', body: '**{username}**\n남은 멤버 {memberCount}명' },
        rules: { title: 'RULES', intro: '모두를 위한 최소한의 규칙이에요.', footer: '규칙 위반 시 제재될 수 있어요' },
        roles: { title: '{set}', intro: '필요한 역할을 고르세요. 다시 누르면 빠져요.', footer: 'SELECT', line: '{emoji}  {role}' },
    },
    {
        id: 'study', label: '📚 공부방', description: '집중이 잘 되는 차분한 초록과 노트', color: '#6FA287', leaveColor: '#8A8F98', group: '깔끔한',
        deco: 'tort', bullet: 'check', divider: 'dash', card: 'mint', marks: ['📚', '✏️', '⏰'],
        welcome: { title: '📚 새 스터디원', footer: '오늘도 한 걸음 더', body: '{user}님, **{server}**에 오신 걸 환영해요.\n\n✏️ **{memberCount}번째** 스터디원이에요\n📌 규칙과 시간표를 먼저 확인해 주세요\n⏰ 오늘의 목표를 적어 볼까요?' },
        leave: { title: '스터디원 퇴장', footer: '어디서든 응원할게요', body: '**{username}**님이 스터디를 떠났어요. 현재 **{memberCount}명**' },
        rules: { title: '공부방 규칙', intro: '서로의 집중을 지켜 주세요.', footer: '함께 하면 끝까지 갈 수 있어요', lines: ['공부 채널에서는 공부 이야기만 해요.', '음성 공부방에서는 마이크를 꺼요.', '서로 존중하고 응원해요.', '광고·홍보는 운영진 허락을 받고 해요.', '정답만 주기보다 함께 풀어 봐요.', '문제가 생기면 운영진에게 알려 주세요.'] },
        roles: { title: '{set}', intro: '내게 맞는 역할을 골라 주세요.\n다시 누르면 빠져요.', footer: '언제든 바꿀 수 있어요', line: '☐ {emoji} {role}' },
    },
    {
        id: 'code', label: '💻 코드 에디터', description: '어두운 편집기 화면 느낌', color: '#3FB950', leaveColor: '#F85149', group: '깔끔한',
        deco: 'code', bullet: 'code', divider: 'custom', customDivider: '// ─────────────', card: 'code', marks: ['💻', '🧩', '🔍'],
        welcome: { title: '새 개발자가 합류했어요', footer: '// 오늘도 버그 없는 하루 보내요', body: '{user}님, **{server}**에 오신 걸 환영해요!\n\n💻 **{memberCount}번째** 개발자예요\n📖 규칙을 README처럼 먼저 읽어 주세요\n🚀 만들고 있는 것이 있으면 자랑해 주세요' },
        leave: { title: '연결이 끊어졌어요', footer: '// 언제든 다시 접속해 주세요', body: '**{username}**님이 서버를 떠났어요.\n지금 **{memberCount}명**이 접속해 있어요.' },
        rules: { title: '서버 규칙 README', intro: '서로 편하게 묻고 답하기 위한 규칙이에요.', footer: '// 규칙 위반은 경고, 타임아웃, 추방 순서예요', lines: DEV_RULES },
        roles: { title: '{set}', intro: '내게 맞는 역할을 골라 주세요.\n다시 누르면 빠져요.', footer: '// 언제든 바꿀 수 있어요', line: '{emoji} {role}' },
    },
    {
        id: 'stream', label: '📺 방송국', description: '생방송 화면처럼 또렷한 빨강', color: '#FF4B5C', leaveColor: '#7A2E39', group: '신나는',
        deco: 'black', bullet: 'dark', divider: 'arrow', card: 'live', marks: ['📺', '🔴', '🎤'],
        welcome: { title: '🔴 ON AIR ─ 새 시청자', footer: '채널 고정! 본방 사수!', body: '{user}님이 **{server}** 방송에 들어왔어요!\n\n🎤 **{memberCount}번째** 시청자예요\n🔔 방송 알림 역할을 꼭 받아 주세요\n💬 채팅 규칙을 읽고 함께 즐겨요' },
        leave: { title: '⚫ 시청자 퇴장', footer: '다음 방송에서 만나요', body: '**{username}**님이 방송을 나갔어요. 시청자 **{memberCount}명**' },
        rules: { title: '📺 채팅 규칙', intro: '즐거운 방송을 위해 지켜 주세요.', footer: '매너 채팅이 최고의 응원이에요', lines: ['방송과 다른 시청자를 존중해요.', '욕설·비하·친목 싸움은 하지 않아요.', '다른 방송 이야기나 홍보는 하지 않아요.', '스포일러는 가림 글자로 써요.', '개인정보를 묻거나 말하지 않아요.', '문제가 생기면 매니저에게 알려 주세요.'] },
        roles: { title: '🔔 {set}', intro: '받고 싶은 것을 골라 주세요.\n다시 누르면 꺼져요.', footer: '알림은 언제든 끌 수 있어요', line: '▶ {emoji} {role}' },
    },
    {
        id: 'retro', label: '👾 레트로 오락실', description: '도트 게임기와 보라 분홍 네온', color: '#E879F9', leaveColor: '#6D28D9', group: '신나는',
        deco: 'block', bullet: 'arrow', divider: 'custom', customDivider: '▪▫▪▫▪▫▪▫▪▫▪▫▪▫▪', card: 'pixel', marks: ['👾', '🕹️', '🪙'],
        welcome: { title: '👾 INSERT COIN', footer: '1UP! 목숨 하나 추가', body: '{user}님이 **{server}** 오락실에 입장했어요!\n\n🪙 **{memberCount}번째** 동전이 들어갔어요\n🕹️ 조작법(규칙)을 먼저 읽어 주세요\n🏆 최고 기록에 도전해 봐요' },
        leave: { title: '👾 GAME OVER', footer: 'CONTINUE? 10 9 8…', body: '**{username}**님이 오락실을 나갔어요.\n남은 플레이어 **{memberCount}명**' },
        rules: { title: '👾 HOW TO PLAY', intro: '모두 즐겁게 놀려면 지켜 주세요.', footer: '규칙을 어기면 GAME OVER' },
        roles: { title: '👾 {set}', intro: '캐릭터를 고르세요!\n다시 누르면 취소돼요.', footer: 'PRESS START', line: '► {emoji} {role}' },
    },
    {
        id: 'winter', label: '❄️ 겨울 눈꽃', description: '하얀 눈과 연한 하늘색', color: '#9CC9F5', leaveColor: '#7C95B5', group: '계절',
        deco: 'snow', bullet: 'custom', customBullet: '❄', divider: 'snow', card: 'winter', marks: ['❄️', '⛄', '🧣'],
        welcome: { title: '첫눈처럼 반가워요', footer: '따뜻하게 지내요 🧣', body: '{user}님, **{server}** 눈마을에 오신 걸 환영해요!\n\n⛄ **{memberCount}번째** 눈사람이 생겼어요\n🧣 규칙을 읽고 따뜻하게 지내요\n☕ 코코아 한 잔 하며 이야기해요' },
        leave: { title: '발자국이 멀어졌어요', footer: '눈이 오면 또 만나요', body: '**{username}**님이 떠났어요.\n마을에는 **{memberCount}명**이 있어요.' },
        rules: { title: '눈마을 약속', intro: '포근한 겨울을 위해 지켜 주세요.', footer: '서로 따뜻하게 대해 주세요 🧣' },
        roles: { title: '{set}', intro: '마음에 드는 눈꽃을 골라요.\n다시 누르면 녹아요.', footer: '언제든 바꿀 수 있어요 ❄', line: '❄ {emoji} {role}' },
    },
    {
        id: 'christmas', label: '🎄 크리스마스', description: '빨강과 초록, 종소리와 선물', color: '#D64545', leaveColor: '#2E7D4F', group: '계절',
        deco: 'twinkle', bullet: 'custom', customBullet: '🎁', divider: 'custom', customDivider: '🎄 ⋆ ─── 🔔 ─── ⋆ 🎄', card: 'xmas', marks: ['🎄', '🎁', '🔔'],
        welcome: { title: '🎄 메리 크리스마스!', footer: 'Ho Ho Ho! 따뜻한 연말 보내요', body: '{user}님, **{server}** 파티에 오신 걸 환영해요!\n\n🎁 **{memberCount}번째** 선물이 도착했어요\n🔔 착한 아이 규칙을 읽어 주세요\n🍰 케이크 먹으며 놀아요' },
        leave: { title: '🛷 썰매가 떠났어요', footer: '내년에도 만나요 🎄', body: '**{username}**님이 떠났어요.\n파티에는 **{memberCount}명**이 있어요.' },
        rules: { title: '🎄 착한 아이 규칙', intro: '산타 할아버지는 다 알고 계세요.', footer: '지키면 선물이 올지도 몰라요 🎁' },
        roles: { title: '🎁 {set}', intro: '선물 상자를 열어 보세요!\n다시 누르면 돌려놓아요.', footer: '언제든 다시 고를 수 있어요', line: '🎁 {emoji} {role}' },
    },
    {
        id: 'halloween', label: '🎃 할로윈', description: '호박과 유령의 으스스한 주황', color: '#FF8A1F', leaveColor: '#5B2A86', group: '계절',
        deco: 'moon', bullet: 'custom', customBullet: '🦇', divider: 'custom', customDivider: '🦇 ┈┈┈ 🎃 ┈┈┈ 🦇', card: 'spooky', marks: ['🎃', '👻', '🦇'],
        welcome: { title: '🎃 사탕 안 주면 장난칠 거예요', footer: 'Trick or Treat! 👻', body: '{user}님, **{server}** 유령의 집에 들어왔어요!\n\n👻 **{memberCount}번째** 유령이 됐어요\n🕯️ 살아남는 규칙을 먼저 읽어요\n🍬 사탕을 나누며 인사해요' },
        leave: { title: '👻 유령이 사라졌어요', footer: '보름달이 뜨면 돌아와요', body: '**{username}**님이 사라졌어요…\n남은 유령은 **{memberCount}명**이에요.' },
        rules: { title: '🎃 살아남는 규칙', intro: '유령의 집에서 무사하려면 지켜 주세요.', footer: '어기면 호박으로 변할지도 몰라요 🎃' },
        roles: { title: '🎃 {set}', intro: '변장할 모습을 골라 주세요!\n다시 누르면 벗어요.', footer: '언제든 바꿀 수 있어요 🦇', line: '🕸️ {emoji} {role}' },
    },
];
export const themeOf = (id: unknown) => THEMES.find(t => t.id === id);

// ── 역할 묶음 ──
export interface RoleSetEntry { emoji: string; name: string; color?: string; desc?: string }
export interface RoleSet { id: string; label: string; description: string; single?: boolean; roles: RoleSetEntry[] }
// 이모지는 변형 문자(FE0F)가 없는 것만 써요. 반응 이름이 달라져 역할을 못 찾는 일을 막아요.
export const ROLE_SETS: RoleSet[] = [
    { id: 'notify', label: '알림 받기', description: '공지·이벤트·게임 모집·방송 알림', roles: [
        { emoji: '📢', name: '공지 알림' }, { emoji: '🎉', name: '이벤트 알림' }, { emoji: '🎮', name: '게임 모집 알림' }, { emoji: '📺', name: '방송 알림' }] },
    { id: 'games', label: '게임 역할', description: '많이 하는 게임별 역할', roles: [
        { emoji: '🔫', name: '발로란트' }, { emoji: '🏹', name: '리그 오브 레전드' }, { emoji: '🧱', name: '마인크래프트' }, { emoji: '🎯', name: '배틀그라운드' }, { emoji: '🦸', name: '오버워치' }, { emoji: '🌸', name: '원신' }] },
    { id: 'colors', label: '닉네임 색', description: '고른 색으로 닉네임 색이 바뀌어요', single: true, roles: [
        { emoji: '💜', name: '라벤더', color: '#B9A3E3' }, { emoji: '🩷', name: '벚꽃', color: '#FFB7C5' }, { emoji: '💙', name: '하늘', color: '#8EC5FF' },
        { emoji: '💚', name: '민트', color: '#8FE3C0' }, { emoji: '💛', name: '레몬', color: '#FFE58A' }, { emoji: '🧡', name: '피치', color: '#FFB68A' }] },
    { id: 'interests', label: '관심사', description: '그림·음악·공부 같은 관심사', roles: [
        { emoji: '🎨', name: '그림' }, { emoji: '🎧', name: '음악' }, { emoji: '📚', name: '공부' }, { emoji: '🍳', name: '요리' }, { emoji: '🎬', name: '영화' }, { emoji: '📷', name: '사진' }] },
    { id: 'time', label: '활동 시간대', description: '주로 접속하는 시간', roles: [
        { emoji: '🌅', name: '아침형' }, { emoji: '🌞', name: '낮 활동' }, { emoji: '🌆', name: '저녁 활동' }, { emoji: '🌙', name: '새벽반' }] },
    { id: 'platform', label: '게임 기기', description: 'PC·모바일·콘솔', roles: [
        { emoji: '💻', name: 'PC' }, { emoji: '📱', name: '모바일' }, { emoji: '🎮', name: '플레이스테이션' }, { emoji: '🟩', name: '엑스박스' }, { emoji: '🔴', name: '닌텐도 스위치' }] },
    { id: 'lane', label: '롤 라인', description: '리그 오브 레전드 주 라인', roles: [
        { emoji: '🪓', name: '탑' }, { emoji: '🌲', name: '정글' }, { emoji: '🔮', name: '미드' }, { emoji: '🏹', name: '원딜' }, { emoji: '💖', name: '서폿' }] },
    { id: 'study', label: '공부 목표', description: '함께 공부할 사람 찾기', roles: [
        { emoji: '📝', name: '시험 준비' }, { emoji: '💼', name: '취업 준비' }, { emoji: '🌍', name: '외국어' }, { emoji: '💻', name: '코딩' }, { emoji: '📖', name: '독서' }, { emoji: '⏰', name: '기상 인증' }] },
    { id: 'dev', label: '개발 분야', description: '웹·앱·게임·봇 같은 개발 분야', roles: [
        { emoji: '🌐', name: '프론트엔드' }, { emoji: '🧱', name: '백엔드' }, { emoji: '📱', name: '앱 개발' }, { emoji: '🎮', name: '게임 개발' }, { emoji: '🤖', name: '봇 개발' }, { emoji: '🧠', name: 'AI·데이터' }, { emoji: '🐳', name: '서버 운영' }, { emoji: '🎨', name: '디자인' }] },
    { id: 'creator', label: '창작 활동', description: '방송·그림·글·음악 창작자', roles: [
        { emoji: '🎥', name: '방송' }, { emoji: '🎨', name: '그림' }, { emoji: '📝', name: '글' }, { emoji: '🎹', name: '작곡' }, { emoji: '🎤', name: '노래' }, { emoji: '📼', name: '영상 편집' }] },
    { id: 'mbti', label: 'MBTI', description: '열여섯 가지 성격 유형', single: true, roles: [
        { emoji: '🦉', name: 'INTJ' }, { emoji: '🧪', name: 'INTP' }, { emoji: '🦁', name: 'ENTJ' }, { emoji: '🦊', name: 'ENTP' }, { emoji: '🐺', name: 'INFJ' }, { emoji: '🦋', name: 'INFP' }, { emoji: '🐬', name: 'ENFJ' }, { emoji: '🐶', name: 'ENFP' },
        { emoji: '🐢', name: 'ISTJ' }, { emoji: '🐰', name: 'ISFJ' }, { emoji: '🐻', name: 'ESTJ' }, { emoji: '🐥', name: 'ESFJ' }, { emoji: '🐱', name: 'ISTP' }, { emoji: '🐨', name: 'ISFP' }, { emoji: '🐯', name: 'ESTP' }, { emoji: '🐵', name: 'ESFP' }] },
];
export const roleSetOf = (id: unknown) => ROLE_SETS.find(s => s.id === id);

// ── 서버 종류(처음 시작할 때 골라요) ──
export interface ServerKind {
    id: string; label: string; emoji: string; description: string;
    theme: string; themes: string[]; roleSet: string; items: ItemId[];
    rules?: string[]; guide: string[]; intro: string[]; faq: string[];
    /** 공지 틀을 서버에 맞게 바꿔요(비우면 기본 공지). */
    notice?: { title: string; body: string; lines: string[]; card: string };
}
const FAQ_BASE = ['역할은 어떻게 받나요? | 역할 받기 채널에서 원하는 것을 누르면 바로 받아요.', '문의는 어디에 하나요? | 운영진을 부르거나 티켓을 열어 주세요.', '닉네임을 바꿔도 되나요? | 네, 알아보기 쉬운 이름이면 좋아요.'];
export const SERVER_KINDS: ServerKind[] = [
    { id: 'friends', label: '친목 서버', emoji: '💬', description: '친구들과 편하게 노는 곳', theme: 'lavender', themes: ['lavender', 'sakura', 'cat', 'candy', 'clover'], roleSet: 'colors', items: ['welcome', 'leave', 'rules', 'roles', 'intro'],
        guide: ['💬 수다 | 편하게 이야기해요', '📷 사진 | 일상 사진을 올려요', '🔊 음성방 | 들어가서 같이 놀아요', '🎭 역할 받기 | 닉네임 색을 골라요'], intro: ['이름(닉네임)', '좋아하는 것', '자주 오는 시간', '하고 싶은 말'], faq: FAQ_BASE },
    { id: 'game', label: '게임 서버', emoji: '🎮', description: '같이 게임할 사람을 모으는 곳', theme: 'game', themes: ['game', 'retro', 'night', 'mono', 'ocean'], roleSet: 'games', items: ['welcome', 'leave', 'rules', 'roles', 'guide'],
        rules: [...RULE_LINES.slice(0, 4), '트롤·고의 패배·핵 이야기는 하지 않아요.', RULE_LINES[5]],
        guide: ['📣 게임 모집 | 같이 할 사람을 불러요', '🔊 음성방 | 게임별로 나눠 들어가요', '🏆 자랑 | 명장면을 올려요', '🎭 역할 받기 | 하는 게임을 골라요'], intro: ['게임 닉네임', '주로 하는 게임', '티어', '접속 시간'], faq: ['같이 할 사람은 어떻게 찾나요? | 게임 역할을 받고 모집 채널에 글을 남겨 주세요.', ...FAQ_BASE.slice(0, 2)] },
    { id: 'study', label: '공부 모임', emoji: '📚', description: '함께 공부하고 인증하는 곳', theme: 'study', themes: ['study', 'clean', 'forest', 'cafe'], roleSet: 'study', items: ['welcome', 'rules', 'roles', 'guide', 'intro', 'faq'],
        rules: ['공부 채널에서는 공부 이야기만 해요.', '음성 공부방에서는 마이크를 꺼요.', '서로 존중하고 응원해요.', '광고·홍보는 운영진 허락을 받고 해요.', '정답만 주기보다 함께 풀어 봐요.', '문제가 생기면 운영진에게 알려 주세요.'],
        guide: ['✏️ 오늘의 목표 | 오늘 할 일을 적어요', '✅ 인증 | 공부한 것을 사진으로 올려요', '❓ 질문 | 모르는 문제를 물어봐요', '🔇 공부방 | 마이크를 끄고 함께 공부해요'], intro: ['이름(닉네임)', '준비하는 것', '하루 목표 시간', '각오 한마디'], faq: ['인증은 언제까지 하나요? | 그날 자정까지 올리면 돼요.', ...FAQ_BASE.slice(0, 2)] },
    { id: 'stream', label: '방송·팬 서버', emoji: '📺', description: '방송 소식과 팬이 모이는 곳', theme: 'stream', themes: ['stream', 'candy', 'retro', 'night'], roleSet: 'notify', items: ['welcome', 'dm', 'boost', 'rules', 'roles', 'notice'],
        rules: ['방송과 다른 시청자를 존중해요.', '욕설·비하·친목 싸움은 하지 않아요.', '다른 방송 이야기나 홍보는 하지 않아요.', '스포일러는 가림 글자로 써요.', '개인정보를 묻거나 말하지 않아요.', '문제가 생기면 매니저에게 알려 주세요.'],
        guide: ['🔔 방송 알림 | 방송이 켜지면 알려 드려요', '💬 잡담 | 방송 이야기를 나눠요', '🎨 팬아트 | 그린 그림을 올려요', '🎬 클립 | 재밌는 장면을 올려요'], intro: ['닉네임', '언제부터 봤나요?', '좋아하는 방송', '하고 싶은 말'], faq: ['방송 시간은 언제인가요? | 방송 알림 채널을 확인해 주세요.', ...FAQ_BASE.slice(0, 2)] },
    { id: 'creative', label: '취미·창작', emoji: '🎨', description: '그림·음악·글을 나누는 곳', theme: 'sunset', themes: ['sunset', 'sakura', 'cafe', 'forest'], roleSet: 'creator', items: ['welcome', 'rules', 'roles', 'guide', 'intro'],
        rules: ['다른 사람의 작품을 존중해요.', '허락 없이 퍼 가거나 따라 그리지 않아요.', '의견은 부드럽게, 원할 때만 남겨요.', 'AI로 만든 작품은 꼭 표시해요.', '광고·의뢰 글은 정해진 채널에만 올려요.', '문제가 생기면 운영진에게 알려 주세요.'],
        guide: ['🖼️ 작품 | 완성한 작품을 올려요', '✏️ 작업 중 | 그리는 과정을 나눠요', '💡 의견 | 의견을 듣고 싶을 때 올려요', '🎉 챌린지 | 이번 주제에 참여해요'], intro: ['활동 이름', '하는 창작', '쓰는 도구', '좋아하는 작가'], faq: ['작품은 어디에 올리나요? | 작품 채널에 올리고 설명을 한 줄 적어 주세요.', ...FAQ_BASE.slice(0, 2)] },
    { id: 'team', label: '팀·프로젝트', emoji: '💼', description: '일이나 팀 활동을 하는 곳', theme: 'clean', themes: ['clean', 'mono', 'study', 'royal'], roleSet: 'time', items: ['welcome', 'rules', 'guide', 'faq', 'notice'],
        rules: ['업무 이야기는 주제에 맞는 채널에서 해요.', '늦은 밤에는 급한 일이 아니면 멘션하지 않아요.', '자료와 비밀번호를 밖으로 보내지 않아요.', '결정한 내용은 글로 남겨요.', '의견이 달라도 서로 존중해요.', '도움이 필요하면 바로 말해 주세요.'],
        guide: ['📢 공지 | 꼭 읽어야 할 소식이에요', '✅ 할 일 | 맡은 일을 나눠요', '📁 자료실 | 파일을 올려요', '🔊 회의실 | 회의할 때 들어가요'], intro: ['이름', '맡은 일', '연락되는 시간', '잘하는 것'], faq: ['자료는 어디에 있나요? | 자료실 채널에서 찾아 주세요.', '휴가는 어떻게 알리나요? | 공지 채널에 날짜를 남겨 주세요.'] },
    { id: 'dev', label: '개발 서버', emoji: '💻', description: '코딩하고 봇을 만드는 곳', theme: 'code', themes: ['code', 'mono', 'clean', 'night', 'retro'], roleSet: 'dev', items: ['welcome', 'leave', 'rules', 'roles', 'guide', 'intro', 'faq', 'notice'],
        rules: DEV_RULES,
        guide: ['❓ 질문 | 막힌 코드와 오류를 물어봐요', '🐛 버그 제보 | 잘못된 동작을 알려 줘요', '💡 건의 | 있으면 좋을 기능을 적어요', '🚀 자랑 | 만든 것을 보여 줘요', '📦 업데이트 | 새 버전 소식을 봐요'],
        intro: ['닉네임', '개발 분야', '쓰는 언어', '만들고 있는 것', 'GitHub나 블로그'],
        faq: ['질문은 어떻게 하면 좋나요? | 하려던 것, 지금 코드, 오류 메시지를 함께 적어 주세요.', '코드는 어떻게 올리나요? | 코드 앞뒤에 백틱(\\`) 세 개를 붙이면 보기 좋게 나와요. 길면 파일로 올려 주세요.', '버그는 어떻게 제보하나요? | 언제, 무엇을 했을 때 생겼는지 순서대로 적고 화면 사진을 붙여 주세요.', '토큰을 실수로 올렸어요. | 글을 지우고 바로 새 토큰으로 바꿔 주세요. 지우기만 하면 위험해요.'],
        notice: { title: '업데이트 소식 v1.0.0', body: '**{server}** 새 버전이 나왔어요.\n바뀐 내용을 알려 드려요.', lines: ['**새 기능** : 새로 생긴 것을 적어 주세요', '**고친 것** : 해결한 버그를 적어 주세요', '**알려진 문제** : 아직 고치는 중인 것을 적어 주세요', '**배포한 날** : {date}'], card: '업데이트 소식' } },
    { id: 'class', label: '학교·반', emoji: '🏫', description: '같은 반이나 동아리 친구들', theme: 'clover', themes: ['clover', 'candy', 'study', 'winter'], roleSet: 'interests', items: ['welcome', 'rules', 'roles', 'guide', 'faq'],
        rules: ['친구를 놀리거나 따돌리지 않아요.', '욕설·비하 발언은 하지 않아요.', '친구 사진은 허락을 받고 올려요.', '전화번호·집 주소 같은 개인정보를 쓰지 않아요.', '수업 시간에는 알림을 꺼 둬요.', '문제가 생기면 선생님이나 운영진에게 알려 주세요.'],
        guide: ['📚 숙제 | 숙제와 준비물을 알려 줘요', '💬 수다 | 편하게 이야기해요', '📅 일정 | 시험과 행사를 확인해요', '🎮 놀기 | 방과 후에 같이 놀아요'], intro: ['이름', '좋아하는 과목', '취미', '친구들에게 한마디'], faq: ['숙제는 어디에서 보나요? | 숙제 채널을 확인해 주세요.', ...FAQ_BASE.slice(0, 1)] },
    { id: 'community', label: '큰 커뮤니티', emoji: '🌐', description: '많은 사람이 모이는 공개 서버', theme: 'mono', themes: ['mono', 'clean', 'royal', 'night', 'ocean'], roleSet: 'notify', items: ['welcome', 'leave', 'dm', 'boost', 'rules', 'roles', 'guide', 'faq', 'notice'],
        rules: ['서로 존중하고 예의를 지켜요.', '욕설·비하·차별·혐오 발언은 바로 제재해요.', '정치·종교 싸움은 하지 않아요.', '도배와 무분별한 멘션은 하지 않아요.', '광고·홍보는 허락을 받고 해요.', '선정적이거나 잔인한 글은 올리지 않아요.', '나와 다른 사람의 개인정보를 지켜요.', '신고는 티켓으로 해 주세요.'],
        guide: ['📜 규칙 | 먼저 읽어 주세요', '📢 공지 | 중요한 소식이 올라와요', '💬 자유 채팅 | 편하게 이야기해요', '🎭 역할 받기 | 받을 알림을 골라요', '🎫 문의 | 운영진에게 물어봐요'], intro: ['닉네임', '알게 된 계기', '관심 있는 것', '하고 싶은 말'], faq: ['제재에 이의가 있어요. | 티켓을 열고 이유를 적어 주세요.', ...FAQ_BASE] },
];
export const kindOf = (id: unknown) => SERVER_KINDS.find(k => k.id === id);

// 문구에 쓸 수 있는 말. auto는 들어오고 나간 사람이 있는 항목에서만 써요.
export const VARIABLES: { key: string; label: string; on: 'all' | 'auto' }[] = [
    { key: '{user}', label: '멤버 멘션', on: 'auto' }, { key: '{username}', label: '멤버 이름', on: 'auto' }, { key: '{server}', label: '서버 이름', on: 'all' },
    { key: '{memberCount}', label: '멤버 수', on: 'all' }, { key: '{date}', label: '오늘 날짜', on: 'all' }, { key: '{boostCount}', label: '부스트 수', on: 'all' },
    { key: '{accountAge}', label: '계정 나이(일)', on: 'auto' },
];
