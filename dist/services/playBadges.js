"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_FEATURED = exports.badgeOf = exports.BADGES = exports.TIER_NAMES = exports.TIER_POINTS = void 0;
exports.quizStreak = quizStreak;
exports.checkBadges = checkBadges;
exports.badgeList = badgeList;
exports.featuredBadges = featuredBadges;
exports.setFeatured = setFeatured;
exports.badgeBoard = badgeBoard;
const fun_1 = require("./fun");
const levels_1 = require("./levels");
const playData_1 = require("./playData");
const playPets_1 = require("./playPets");
exports.TIER_POINTS = { bronze: 50, silver: 150, gold: 500 };
exports.TIER_NAMES = { bronze: '브론즈', silver: '실버', gold: '골드' };
const B = (id, name, emoji, tier, desc, key, goal) => ({ id, name, emoji, tier, desc, key, goal });
exports.BADGES = [
    B('checkin1', '첫 발자국', '👣', 'bronze', '처음으로 출석하기', 'checkins', 1),
    B('streak7', '일주일 개근', '📅', 'bronze', '7일 연속 출석하기', 'streak', 7),
    B('streak30', '출석 30일', '🔥', 'silver', '30일 연속 출석하기', 'streak', 30),
    B('streak100', '출석 100일', '👑', 'gold', '100일 연속 출석하기', 'streak', 100),
    B('earn1k', '티끌 모아', '🪙', 'bronze', '포인트를 모두 합쳐 1,000 모으기', 'earned', 1000),
    B('earn10k', '저금통 가득', '💰', 'silver', '포인트를 모두 합쳐 10,000 모으기', 'earned', 10000),
    B('earn100k', '포인트 부자', '💎', 'gold', '포인트를 모두 합쳐 100,000 모으기', 'earned', 100000),
    B('win10', '게임 입문자', '🎮', 'bronze', '미니게임에서 10번 이기기', 'wins', 10),
    B('win100', '게임 고수', '🏆', 'gold', '미니게임에서 100번 이기기', 'wins', 100),
    B('chosung20', '초성 박사', '🔡', 'silver', '초성 퀴즈에서 20번 이기기', 'chosung', 20),
    B('quiz1', '정답입니다', '💡', 'bronze', '서버 퀴즈를 처음 맞히기', 'quizWins', 1),
    B('quiz10', '퀴즈 10연승', '🧠', 'gold', '서버 퀴즈를 10번 연달아 맞히기', 'quizStreak', 10),
    B('level10', '레벨 10', '⭐', 'bronze', '레벨 10 되기', 'level', 10),
    B('level30', '레벨 30', '🌟', 'gold', '레벨 30 되기', 'level', 30),
    B('chat1k', '수다쟁이', '💬', 'bronze', '채팅 1,000번 하기', 'messages', 1000),
    B('chat10k', '키보드 요정', '⌨️', 'gold', '채팅 10,000번 하기', 'messages', 10000),
    B('voice10', '목소리 첫 만남', '🎧', 'bronze', '음성방에 10시간 있기', 'voice', 600),
    B('voice100', '음성방 단골', '🎙️', 'silver', '음성방에 100시간 있기', 'voice', 6000),
    B('voice500', '음성방 지킴이', '🏠', 'gold', '음성방에 500시간 있기', 'voice', 30000),
    B('pet3', '알이 깨졌어요', '🐣', 'bronze', '펫을 레벨 3까지 키우기', 'pet', 3),
    B('pet10', '믿음직한 집사', '🐾', 'silver', '펫을 레벨 10까지 키우기', 'pet', 10),
    B('pet20', '전설의 집사', '🐉', 'gold', '펫을 레벨 20까지 키우기', 'pet', 20),
    B('help10', '착한 이웃', '🍖', 'silver', '다른 멤버 펫에게 밥을 10번 주기', 'helped', 10),
    B('friend1', '친구가 생겼어요', '🤝', 'bronze', '친구 맺기', 'friends', 1),
    B('couple1', '우리 사귀어요', '💕', 'bronze', '커플 맺기', 'couple', 1),
    B('mission10', '미션 헌터', '🎯', 'silver', '주간 미션 10개 끝내기', 'missions', 10),
    B('mission50', '미션 마스터', '🚀', 'gold', '주간 미션 50개 끝내기', 'missions', 50),
];
const BY_ID = new Map(exports.BADGES.map(b => [b.id, b]));
const badgeOf = (id) => BY_ID.get(id);
exports.badgeOf = badgeOf;
exports.MAX_FEATURED = 5;
function quizStreak(guildId, userId) { let n = 0; for (const q of (0, fun_1.quizLog)(guildId)) {
    if (q.winnerId !== userId)
        break;
    n++;
} return n; }
function statsOf(guildId, userId) {
    const f = (0, fun_1.funUser)(guildId, userId), l = (0, levels_1.userStats)(guildId, userId), p = (0, playData_1.peekUser)(guildId, userId), bonds = ((0, playData_1.peekGuild)(guildId)?.bonds || []).filter(b => b.a === userId || b.b === userId);
    return {
        streak: f.bestStreak, checkins: f.checkins, earned: f.earned, wins: Object.values(f.wins).reduce((a, b) => a + (b || 0), 0), chosung: f.wins.chosung || 0, quizWins: f.wins.quiz || 0, quizStreak: quizStreak(guildId, userId),
        level: l.level, messages: l.messages, voice: l.voiceMinutes, pet: p.pet ? (0, playPets_1.petLevel)(p.pet.exp).level : 0, helped: p.helped || 0,
        friends: bonds.filter(b => b.type === 'friend').length, couple: bonds.filter(b => b.type === 'couple').length, missions: p.missionsDone || 0, badges: Object.keys(p.badges).length,
    };
}
function checkBadges(guildId, userId, now = Date.now()) {
    const s = statsOf(guildId, userId), have = (0, playData_1.peekUser)(guildId, userId).badges;
    const got = exports.BADGES.filter(b => !have[b.id] && s[b.key] >= b.goal);
    if (!got.length)
        return [];
    const u = (0, playData_1.playUser)(guildId, userId);
    for (const b of got)
        u.badges[b.id] = now;
    if (u.featured === undefined)
        u.featured = got.slice(0, 3).map(b => b.id);
    (0, playData_1.savePlay)();
    (0, fun_1.addPoints)(guildId, userId, got.reduce((a, b) => a + exports.TIER_POINTS[b.tier], 0), got.length > 1 ? `뱃지 ${got.length}개 획득` : `뱃지: ${got[0].name}`);
    return got;
}
function badgeList(guildId, userId) {
    const s = statsOf(guildId, userId), have = (0, playData_1.peekUser)(guildId, userId).badges;
    return exports.BADGES.map(b => ({ ...b, at: have[b.id] || null, now: have[b.id] ? b.goal : Math.min(b.goal, s[b.key]) }));
}
function featuredBadges(guildId, userId) { const u = (0, playData_1.peekUser)(guildId, userId); return (u.featured || []).filter(x => u.badges[x]).map(x => BY_ID.get(x)).filter((x) => !!x).slice(0, exports.MAX_FEATURED); }
function setFeatured(guildId, userId, ids) {
    if (!Array.isArray(ids))
        throw new Error('뱃지를 다시 골라 주세요.');
    const u = (0, playData_1.playUser)(guildId, userId), list = [...new Set(ids.map(String))];
    if (list.length > exports.MAX_FEATURED)
        throw new Error(`대표 뱃지는 ${exports.MAX_FEATURED}개까지 고를 수 있어요.`);
    if (list.some(x => !u.badges[x] || !BY_ID.has(x)))
        throw new Error('얻은 뱃지만 대표로 고를 수 있어요.');
    u.featured = list;
    (0, playData_1.savePlay)();
    return list;
}
function badgeBoard(guildId, limit = 10) {
    return Object.entries((0, playData_1.peekGuild)(guildId)?.users || {}).map(([id, u]) => ({ id, count: Object.keys(u.badges || {}).filter(b => BY_ID.has(b)).length })).filter(x => x.count).sort((a, b) => b.count - a.count).slice(0, limit);
}
