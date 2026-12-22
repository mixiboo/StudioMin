import { addPoints, funUser, quizLog } from './fun';
import { userStats } from './levels';
import { peekGuild, peekUser, playUser, savePlay } from './playData';
import { petLevel } from './playPets';

// 업적·뱃지: 출석, 게임, 레벨, 펫처럼 이미 쌓인 기록을 보고 조건을 채우면 뱃지를 줘요. 한 번 얻은 뱃지는 사라지지 않아요.

export type BadgeTier = 'bronze' | 'silver' | 'gold';
export const TIER_POINTS: Record<BadgeTier, number> = { bronze: 50, silver: 150, gold: 500 };
export const TIER_NAMES: Record<BadgeTier, string> = { bronze: '브론즈', silver: '실버', gold: '골드' };
interface Stats { streak: number; checkins: number; earned: number; wins: number; chosung: number; quizWins: number; quizStreak: number; level: number; messages: number; voice: number; pet: number; helped: number; friends: number; couple: number; missions: number; badges: number }
export interface BadgeDef { id: string; name: string; emoji: string; tier: BadgeTier; desc: string; key: keyof Stats; goal: number }
const B = (id: string, name: string, emoji: string, tier: BadgeTier, desc: string, key: keyof Stats, goal: number): BadgeDef => ({ id, name, emoji, tier, desc, key, goal });
export const BADGES: BadgeDef[] = [
    B('checkin1', '첫 발자국', '👣', 'bronze', '처음으로 출석하기', 'checkins', 1),
    B('streak7', '일주일 개근', '📅', 'bronze', '7일 연속 출석하기', 'streak', 7),
    B('streak30', '출석 30일', '🔥', 'silver', '30일 연속 출석하기', 'streak', 30),
    B('streak100', '출석 100일', '👑', 'gold', '100일 연속 출석하기', 'streak', 100),
    B('earn1k', '티끌 모아', '🪙', 'bronze', '포인트를 모두 합쳐 1,000 모으기', 'earned', 1000),
    B('earn10k', '저금통 가득', '💰', 'silver', '포인트를 모두 합쳐 10,000 모으기', 'earned', 10_000),
    B('earn100k', '포인트 부자', '💎', 'gold', '포인트를 모두 합쳐 100,000 모으기', 'earned', 100_000),
    B('win10', '게임 입문자', '🎮', 'bronze', '미니게임에서 10번 이기기', 'wins', 10),
    B('win100', '게임 고수', '🏆', 'gold', '미니게임에서 100번 이기기', 'wins', 100),
    B('chosung20', '초성 박사', '🔡', 'silver', '초성 퀴즈에서 20번 이기기', 'chosung', 20),
    B('quiz1', '정답입니다', '💡', 'bronze', '서버 퀴즈를 처음 맞히기', 'quizWins', 1),
    B('quiz10', '퀴즈 10연승', '🧠', 'gold', '서버 퀴즈를 10번 연달아 맞히기', 'quizStreak', 10),
    B('level10', '레벨 10', '⭐', 'bronze', '레벨 10 되기', 'level', 10),
    B('level30', '레벨 30', '🌟', 'gold', '레벨 30 되기', 'level', 30),
    B('chat1k', '수다쟁이', '💬', 'bronze', '채팅 1,000번 하기', 'messages', 1000),
    B('chat10k', '키보드 요정', '⌨️', 'gold', '채팅 10,000번 하기', 'messages', 10_000),
    B('voice10', '목소리 첫 만남', '🎧', 'bronze', '음성방에 10시간 있기', 'voice', 600),
    B('voice100', '음성방 단골', '🎙️', 'silver', '음성방에 100시간 있기', 'voice', 6000),
    B('voice500', '음성방 지킴이', '🏠', 'gold', '음성방에 500시간 있기', 'voice', 30_000),
    B('pet3', '알이 깨졌어요', '🐣', 'bronze', '펫을 레벨 3까지 키우기', 'pet', 3),
    B('pet10', '믿음직한 집사', '🐾', 'silver', '펫을 레벨 10까지 키우기', 'pet', 10),
    B('pet20', '전설의 집사', '🐉', 'gold', '펫을 레벨 20까지 키우기', 'pet', 20),
    B('help10', '착한 이웃', '🍖', 'silver', '다른 멤버 펫에게 밥을 10번 주기', 'helped', 10),
    B('friend1', '친구가 생겼어요', '🤝', 'bronze', '친구 맺기', 'friends', 1),
    B('couple1', '우리 사귀어요', '💕', 'bronze', '커플 맺기', 'couple', 1),
    B('mission10', '미션 헌터', '🎯', 'silver', '주간 미션 10개 끝내기', 'missions', 10),
    B('mission50', '미션 마스터', '🚀', 'gold', '주간 미션 50개 끝내기', 'missions', 50),
];
const BY_ID = new Map(BADGES.map(b => [b.id, b]));
export const badgeOf = (id: string) => BY_ID.get(id);
export const MAX_FEATURED = 5;

/** 마지막 퀴즈부터 거꾸로, 같은 사람이 연달아 맞힌 수 */
export function quizStreak(guildId: string, userId: string) { let n = 0; for (const q of quizLog(guildId)) { if (q.winnerId !== userId) break; n++; } return n; }
function statsOf(guildId: string, userId: string): Stats {
    const f = funUser(guildId, userId), l = userStats(guildId, userId), p = peekUser(guildId, userId), bonds = (peekGuild(guildId)?.bonds || []).filter(b => b.a === userId || b.b === userId);
    return {
        streak: f.bestStreak, checkins: f.checkins, earned: f.earned, wins: Object.values(f.wins).reduce((a, b) => a + (b || 0), 0), chosung: f.wins.chosung || 0, quizWins: f.wins.quiz || 0, quizStreak: quizStreak(guildId, userId),
        level: l.level, messages: l.messages, voice: l.voiceMinutes, pet: p.pet ? petLevel(p.pet.exp).level : 0, helped: p.helped || 0,
        friends: bonds.filter(b => b.type === 'friend').length, couple: bonds.filter(b => b.type === 'couple').length, missions: p.missionsDone || 0, badges: Object.keys(p.badges).length,
    };
}
/** 새로 조건을 채운 뱃지를 주고 포인트를 넣어요. 새로 얻은 뱃지 목록을 돌려줘요. */
export function checkBadges(guildId: string, userId: string, now = Date.now()): BadgeDef[] {
    const s = statsOf(guildId, userId), have = peekUser(guildId, userId).badges;
    const got = BADGES.filter(b => !have[b.id] && s[b.key] >= b.goal);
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
    return Object.entries(peekGuild(guildId)?.users || {}).map(([id, u]) => ({ id, count: Object.keys(u.badges || {}).filter(b => BY_ID.has(b)).length })).filter(x => x.count).sort((a, b) => b.count - a.count).slice(0, limit);
}
