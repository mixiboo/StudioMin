import { addPoints, funUser, quizLog } from './fun';
import { userStats } from './levels';
import { DAY_MS, peekGuild, peekUser, playUser, savePlay, weekStart } from './playData';
import { petLevel } from './playPets';

// 업적·뱃지: 출석, 게임, 레벨, 펫처럼 이미 쌓인 기록을 보고 조건을 채우면 뱃지를 줘요. 한 번 얻은 뱃지는 사라지지 않아요.

export type BadgeTier = 'bronze' | 'silver' | 'gold';
export const TIER_POINTS: Record<BadgeTier, number> = { bronze: 50, silver: 150, gold: 500 };
export const TIER_NAMES: Record<BadgeTier, string> = { bronze: '브론즈', silver: '실버', gold: '골드' };
interface Stats { streak: number; checkins: number; earned: number; wins: number; chosung: number; quizWins: number; quizStreak: number; level: number; messages: number; voice: number; pet: number; helped: number; friends: number; couple: number; missions: number; badges: number; rps: number; baseball: number; word: number; chatDay: number; voiceDay: number; voiceWeek: number; fed: number; petDays: number; coupleDays: number; together: number; perfect: number; bio: number; titles: number; bgs: number }
export const BADGE_CATS = { attend: '출석', point: '포인트', game: '게임·퀴즈', chat: '레벨·채팅', voice: '음성방', pet: '펫', bond: '커플·친구', mission: '주간 미션', style: '꾸미기', collect: '뱃지 수집' } as const;
export type BadgeCat = keyof typeof BADGE_CATS;
export interface BadgeDef { id: string; name: string; emoji: string; tier: BadgeTier; desc: string; key: keyof Stats; goal: number; cat: BadgeCat }
const B = (id: string, name: string, emoji: string, tier: BadgeTier, desc: string, key: keyof Stats, goal: number): Omit<BadgeDef, 'cat'> => ({ id, name, emoji, tier, desc, key, goal });
// 익명 고민함은 뱃지로 만들지 않아요. 뱃지를 보고 누가 썼는지 짐작할 수 있기 때문이에요.
const GROUPS: Record<BadgeCat, Omit<BadgeDef, 'cat'>[]> = {
    attend: [
        B('checkin1', '첫 발자국', '👣', 'bronze', '처음으로 출석하기', 'checkins', 1),
        B('streak3', '사흘째 만나요', '🌱', 'bronze', '3일 연속 출석하기', 'streak', 3),
        B('streak7', '일주일 개근', '📅', 'bronze', '7일 연속 출석하기', 'streak', 7),
        B('streak14', '두 주 개근', '🍀', 'bronze', '14일 연속 출석하기', 'streak', 14),
        B('streak30', '출석 30일', '🔥', 'silver', '30일 연속 출석하기', 'streak', 30),
        B('streak50', '출석 50일', '☀️', 'silver', '50일 연속 출석하기', 'streak', 50),
        B('streak100', '출석 100일', '👑', 'gold', '100일 연속 출석하기', 'streak', 100),
        B('streak200', '출석 200일', '🌋', 'gold', '200일 연속 출석하기', 'streak', 200),
        B('streak365', '일 년 내내', '🌍', 'gold', '365일 연속 출석하기', 'streak', 365),
        B('checkins30', '도장 서른 개', '📖', 'bronze', '모두 합쳐 30일 출석하기', 'checkins', 30),
        B('checkins100', '도장 백 개', '📚', 'silver', '모두 합쳐 100일 출석하기', 'checkins', 100),
        B('checkins200', '도장 이백 개', '🗂️', 'silver', '모두 합쳐 200일 출석하기', 'checkins', 200),
        B('checkins365', '출석부 완성', '🏛️', 'gold', '모두 합쳐 365일 출석하기', 'checkins', 365),
    ],
    point: [
        B('earn1k', '티끌 모아', '🪙', 'bronze', '포인트를 모두 합쳐 1,000 모으기', 'earned', 1000),
        B('earn5k', '용돈 관리', '👛', 'bronze', '포인트를 모두 합쳐 5,000 모으기', 'earned', 5000),
        B('earn10k', '저금통 가득', '💰', 'silver', '포인트를 모두 합쳐 10,000 모으기', 'earned', 10_000),
        B('earn50k', '든든한 금고', '🏦', 'silver', '포인트를 모두 합쳐 50,000 모으기', 'earned', 50_000),
        B('earn100k', '포인트 부자', '💎', 'gold', '포인트를 모두 합쳐 100,000 모으기', 'earned', 100_000),
        B('earn300k', '보물섬 주인', '🏝️', 'gold', '포인트를 모두 합쳐 300,000 모으기', 'earned', 300_000),
        B('earn500k', '황금 성', '🏰', 'gold', '포인트를 모두 합쳐 500,000 모으기', 'earned', 500_000),
        B('earn1m', '백만 포인트', '🤑', 'gold', '포인트를 모두 합쳐 1,000,000 모으기', 'earned', 1_000_000),
    ],
    game: [
        B('win1', '첫 승리', '🎉', 'bronze', '미니게임에서 처음 이기기', 'wins', 1),
        B('win10', '게임 입문자', '🎮', 'bronze', '미니게임에서 10번 이기기', 'wins', 10),
        B('win50', '승부사', '🎲', 'silver', '미니게임에서 50번 이기기', 'wins', 50),
        B('win100', '게임 고수', '🏆', 'gold', '미니게임에서 100번 이기기', 'wins', 100),
        B('win300', '게임의 전설', '🐲', 'gold', '미니게임에서 300번 이기기', 'wins', 300),
        B('rps10', '가위바위보 선수', '✌️', 'bronze', '가위바위보에서 10번 이기기', 'rps', 10),
        B('rps50', '가위바위보 왕', '✊', 'silver', '가위바위보에서 50번 이기기', 'rps', 50),
        B('baseball5', '숫자 탐정', '🔍', 'bronze', '숫자야구에서 5번 이기기', 'baseball', 5),
        B('baseball30', '홈런 타자', '⚾', 'silver', '숫자야구에서 30번 이기기', 'baseball', 30),
        B('word5', '말꼬리 잡기', '🔗', 'bronze', '끝말잇기에서 5번 이기기', 'word', 5),
        B('word30', '걸어 다니는 사전', '📕', 'silver', '끝말잇기에서 30번 이기기', 'word', 30),
        B('chosung5', '초성 새내기', '🔤', 'bronze', '초성 퀴즈에서 5번 이기기', 'chosung', 5),
        B('chosung20', '초성 박사', '🔡', 'silver', '초성 퀴즈에서 20번 이기기', 'chosung', 20),
        B('chosung100', '초성 마스터', '🎓', 'gold', '초성 퀴즈에서 100번 이기기', 'chosung', 100),
        B('quiz1', '정답입니다', '💡', 'bronze', '서버 퀴즈를 처음 맞히기', 'quizWins', 1),
        B('quizw10', '척척박사', '🦉', 'silver', '서버 퀴즈를 모두 합쳐 10번 맞히기', 'quizWins', 10),
        B('quizw50', '만물박사', '🔮', 'gold', '서버 퀴즈를 모두 합쳐 50번 맞히기', 'quizWins', 50),
        B('quizs3', '퀴즈 3연승', '⚡', 'bronze', '서버 퀴즈를 3번 연달아 맞히기', 'quizStreak', 3),
        B('quizs5', '퀴즈 5연승', '☄️', 'silver', '서버 퀴즈를 5번 연달아 맞히기', 'quizStreak', 5),
        B('quiz10', '퀴즈 10연승', '🧠', 'gold', '서버 퀴즈를 10번 연달아 맞히기', 'quizStreak', 10),
    ],
    chat: [
        B('level5', '레벨 5', '✨', 'bronze', '레벨 5 되기', 'level', 5),
        B('level10', '레벨 10', '⭐', 'bronze', '레벨 10 되기', 'level', 10),
        B('level20', '레벨 20', '💫', 'silver', '레벨 20 되기', 'level', 20),
        B('level30', '레벨 30', '🌟', 'gold', '레벨 30 되기', 'level', 30),
        B('level50', '레벨 50', '🌠', 'gold', '레벨 50 되기', 'level', 50),
        B('chat100', '인사 나누기', '👋', 'bronze', '채팅 100번 하기', 'messages', 100),
        B('chat1k', '수다쟁이', '💬', 'bronze', '채팅 1,000번 하기', 'messages', 1000),
        B('chat5k', '이야기꾼', '📣', 'silver', '채팅 5,000번 하기', 'messages', 5000),
        B('chat10k', '키보드 요정', '⌨️', 'gold', '채팅 10,000번 하기', 'messages', 10_000),
        B('chat30k', '채팅방 터줏대감', '🗿', 'gold', '채팅 30,000번 하기', 'messages', 30_000),
        B('chat50k', '살아 있는 채팅방', '📡', 'gold', '채팅 50,000번 하기', 'messages', 50_000),
        B('chatday100', '오늘은 말이 많아요', '🗣️', 'bronze', '하루에 채팅 100번 하기', 'chatDay', 100),
        B('chatday300', '손가락에 불났어요', '🧨', 'silver', '하루에 채팅 300번 하기', 'chatDay', 300),
    ],
    voice: [
        B('voice1', '마이크 테스트', '🎤', 'bronze', '음성방에 1시간 있기', 'voice', 60),
        B('voice10', '목소리 첫 만남', '🎧', 'bronze', '음성방에 10시간 있기', 'voice', 600),
        B('voice50', '수다방 손님', '☕', 'silver', '음성방에 50시간 있기', 'voice', 3000),
        B('voice100', '음성방 단골', '🎙️', 'silver', '음성방에 100시간 있기', 'voice', 6000),
        B('voice200', '음성방 이웃', '🛋️', 'silver', '음성방에 200시간 있기', 'voice', 12_000),
        B('voice500', '음성방 지킴이', '🏠', 'gold', '음성방에 500시간 있기', 'voice', 30_000),
        B('voice1000', '천 시간의 목소리', '📻', 'gold', '음성방에 1,000시간 있기', 'voice', 60_000),
        B('voiceday3', '시간 가는 줄 몰라요', '⏰', 'bronze', '하루에 음성방 3시간 있기', 'voiceDay', 180),
        B('voiceday5', '밤샘 수다', '🌙', 'silver', '하루에 음성방 5시간 있기', 'voiceDay', 300),
        B('voiceweek10', '이번 주 단골', '🎶', 'silver', '한 주에 음성방 10시간 있기', 'voiceWeek', 600),
        B('voiceweek15', '이번 주 주인공', '🎸', 'gold', '한 주에 음성방 15시간 있기', 'voiceWeek', 900),
    ],
    pet: [
        B('pet1', '새 식구', '🥚', 'bronze', '펫 데려오기', 'pet', 1),
        B('pet3', '알이 깨졌어요', '🐣', 'bronze', '펫을 레벨 3까지 키우기', 'pet', 3),
        B('pet5', '무럭무럭', '🌿', 'bronze', '펫을 레벨 5까지 키우기', 'pet', 5),
        B('pet10', '믿음직한 집사', '🐾', 'silver', '펫을 레벨 10까지 키우기', 'pet', 10),
        B('pet15', '펫 조련사', '🦮', 'silver', '펫을 레벨 15까지 키우기', 'pet', 15),
        B('pet20', '전설의 집사', '🐉', 'gold', '펫을 레벨 20까지 키우기', 'pet', 20),
        B('pet30', '펫과 하나', '🦄', 'gold', '펫을 레벨 30까지 키우기', 'pet', 30),
        B('fed10', '밥 잘 먹어요', '🥣', 'bronze', '내 펫이 밥 10번 먹기', 'fed', 10),
        B('fed100', '펫 전용 요리사', '🍳', 'silver', '내 펫이 밥 100번 먹기', 'fed', 100),
        B('petdays30', '한 달 동거', '🏡', 'silver', '같은 펫과 30일 함께 지내기', 'petDays', 30),
        B('help1', '나눔의 시작', '🍪', 'bronze', '다른 멤버 펫에게 밥 주기', 'helped', 1),
        B('help10', '착한 이웃', '🍖', 'silver', '다른 멤버 펫에게 밥을 10번 주기', 'helped', 10),
        B('help50', '동네 급식소', '🍱', 'gold', '다른 멤버 펫에게 밥을 50번 주기', 'helped', 50),
    ],
    bond: [
        B('friend1', '친구가 생겼어요', '🤝', 'bronze', '친구 맺기', 'friends', 1),
        B('friend3', '삼총사', '🧩', 'bronze', '친구 3명 맺기', 'friends', 3),
        B('friend5', '인기쟁이', '🎈', 'silver', '친구 5명 맺기', 'friends', 5),
        B('friend10', '모두의 친구', '🌈', 'gold', '친구 10명 맺기', 'friends', 10),
        B('couple1', '우리 사귀어요', '💕', 'bronze', '커플 맺기', 'couple', 1),
        B('coupled30', '한 달 커플', '🌹', 'silver', '커플이 되고 30일 함께하기', 'coupleDays', 30),
        B('coupled100', '백일 커플', '💍', 'gold', '커플이 되고 100일 함께하기', 'coupleDays', 100),
        B('together10k', '함께 모은 저금통', '🐷', 'silver', '한 사람과 맺은 뒤 같이 10,000포인트 모으기', 'together', 10_000),
    ],
    mission: [
        B('mission1', '첫 미션 완료', '🚩', 'bronze', '주간 미션 1개 끝내기', 'missions', 1),
        B('mission10', '미션 헌터', '🎯', 'silver', '주간 미션 10개 끝내기', 'missions', 10),
        B('mission50', '미션 마스터', '🚀', 'gold', '주간 미션 50개 끝내기', 'missions', 50),
        B('mission100', '미션 백전백승', '🛸', 'gold', '주간 미션 100개 끝내기', 'missions', 100),
        B('perfect1', '완벽한 한 주', '💯', 'silver', '한 주 미션을 모두 끝내기', 'perfect', 1),
        B('perfect5', '완벽주의자', '🥇', 'gold', '한 주 미션을 5번 모두 끝내기', 'perfect', 5),
    ],
    style: [
        B('bio1', '자기소개', '✏️', 'bronze', '프로필 카드에 한마디 쓰기', 'bio', 1),
        B('title1', '이름표 달기', '🏷️', 'bronze', '상점에서 칭호 사기', 'titles', 1),
        B('bg1', '새 배경', '🖼️', 'bronze', '프로필 카드 배경 사기', 'bgs', 1),
        B('bg5', '배경 수집가', '🎨', 'gold', '프로필 카드 배경 5개 사기', 'bgs', 5),
    ],
    collect: [
        B('badge10', '수집 시작', '🎒', 'bronze', '뱃지 10개 모으기', 'badges', 10),
        B('badge30', '수집가', '🧳', 'silver', '뱃지 30개 모으기', 'badges', 30),
        B('badge60', '뱃지 박물관', '🗝️', 'gold', '뱃지 60개 모으기', 'badges', 60),
        B('badge99', '뱃지 마스터', '🌌', 'gold', '다른 뱃지 99개를 모두 모으기', 'badges', 99),
    ],
};
export const BADGES: BadgeDef[] = (Object.keys(GROUPS) as BadgeCat[]).flatMap(cat => GROUPS[cat].map(b => ({ ...b, cat })));
const BY_ID = new Map(BADGES.map(b => [b.id, b]));
export const badgeOf = (id: string) => BY_ID.get(id);
export const MAX_FEATURED = 5;

/** 마지막 퀴즈부터 거꾸로, 같은 사람이 연달아 맞힌 수 */
export function quizStreak(guildId: string, userId: string) { let n = 0; for (const q of quizLog(guildId)) { if (q.winnerId !== userId) break; n++; } return n; }
const countKnown = (have: Record<string, number>) => Object.keys(have || {}).filter(id => BY_ID.has(id)).length;
function statsOf(guildId: string, userId: string, now = Date.now()): Stats {
    const f = funUser(guildId, userId), l = userStats(guildId, userId), p = peekUser(guildId, userId), bonds = (peekGuild(guildId)?.bonds || []).filter(b => b.a === userId || b.b === userId);
    // 첫날은 직접 바꿀 수 있어서, 커플 기간은 봇에서 실제로 맺은 때부터 세요.
    const days = (at: number) => Math.floor((now - at) / DAY_MS), couple = bonds.find(b => b.type === 'couple'), daily = Object.entries(p.days || {}), weeks: Record<string, number> = {};
    for (const [d, [v]] of daily) { const w = weekStart(Date.parse(d + 'T00:00:00+09:00')); weeks[w] = (weeks[w] || 0) + v; }
    // 여러 마리를 키우면 가장 많이 자란 펫, 가장 오래 함께한 펫으로 세고 밥은 모두 더해요.
    const pets = p.pet ? [p.pet, ...(p.pets ?? [])] : [];
    const together = bonds.map(b => Math.max(0, funUser(guildId, b.a).earned - b.ea) + Math.max(0, funUser(guildId, b.b).earned - b.eb));
    return {
        streak: f.bestStreak, checkins: f.checkins, earned: f.earned, wins: Object.values(f.wins).reduce((a, b) => a + (b || 0), 0), chosung: f.wins.chosung || 0, quizWins: f.wins.quiz || 0, quizStreak: quizStreak(guildId, userId),
        level: l.level, messages: l.messages, voice: l.voiceMinutes, pet: pets.length ? petLevel(Math.max(...pets.map(x => x.exp))).level : 0, helped: p.helped || 0,
        friends: bonds.filter(b => b.type === 'friend').length, couple: bonds.filter(b => b.type === 'couple').length, missions: p.missionsDone || 0, badges: countKnown(p.badges),
        rps: f.wins.rps || 0, baseball: f.wins.baseball || 0, word: f.wins.word || 0,
        chatDay: Math.max(0, ...daily.map(([, d]) => d[1])), voiceDay: Math.max(0, ...daily.map(([, d]) => d[0])), voiceWeek: Math.max(0, ...Object.values(weeks)),
        fed: pets.reduce((n, x) => n + (x.fed || 0), 0), petDays: Math.max(0, ...pets.map(x => days(x.bornAt))), coupleDays: couple ? days(couple.at) : 0, together: Math.max(0, ...together),
        perfect: p.perfectWeeks || 0, bio: p.card?.bio ? 1 : 0, titles: f.titles.length, bgs: p.card?.owned?.length || 0,
    };
}
/** 새로 조건을 채운 뱃지를 주고 포인트를 넣어요. 새로 얻은 뱃지 목록을 돌려줘요. */
export function checkBadges(guildId: string, userId: string, now = Date.now()): BadgeDef[] {
    const s = statsOf(guildId, userId, now), have = peekUser(guildId, userId).badges, got: BadgeDef[] = [];
    // 새로 얻은 뱃지 수로 '뱃지 수집' 뱃지도 바로 얻을 수 있어서, 더 나오지 않을 때까지 봐요.
    for (let more = true; more;) {
        const add = BADGES.filter(b => !have[b.id] && !got.includes(b) && s[b.key] >= b.goal);
        got.push(...add); s.badges += add.length; more = add.length > 0;
    }
    if (!got.length) return [];
    const u = playUser(guildId, userId);
    for (const b of got) u.badges[b.id] = now;
    // 대표 뱃지를 고른 적이 없으면 처음 얻은 것부터 카드에 보여 줘요.
    if (u.featured === undefined) u.featured = got.slice(0, 3).map(b => b.id);
    savePlay();
    addPoints(guildId, userId, got.reduce((a, b) => a + TIER_POINTS[b.tier], 0), got.length > 1 ? `뱃지 ${got.length}개 획득` : `뱃지: ${got[0].name}`);
    return got;
}
export function badgeList(guildId: string, userId: string) {
    const s = statsOf(guildId, userId), have = peekUser(guildId, userId).badges;
    return BADGES.map(b => ({ ...b, at: have[b.id] || null, now: have[b.id] ? b.goal : Math.min(b.goal, s[b.key]) }));
}
export function featuredBadges(guildId: string, userId: string) { const u = peekUser(guildId, userId); return (u.featured || []).filter(x => u.badges[x]).map(x => BY_ID.get(x)).filter((x): x is BadgeDef => !!x).slice(0, MAX_FEATURED); }
export function setFeatured(guildId: string, userId: string, ids: unknown) {
    if (!Array.isArray(ids)) throw new Error('뱃지를 다시 골라 주세요.');
    const u = playUser(guildId, userId), list = [...new Set(ids.map(String))];
    if (list.length > MAX_FEATURED) throw new Error(`대표 뱃지는 ${MAX_FEATURED}개까지 고를 수 있어요.`);
    if (list.some(x => !u.badges[x] || !BY_ID.has(x))) throw new Error('얻은 뱃지만 대표로 고를 수 있어요.');
    u.featured = list; savePlay();
    return list;
}
export function badgeBoard(guildId: string, limit = 10) {
    return Object.entries(peekGuild(guildId)?.users || {}).map(([id, u]) => ({ id, count: countKnown(u.badges) })).filter(x => x.count).sort((a, b) => b.count - a.count).slice(0, limit);
}
