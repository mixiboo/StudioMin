import { addPoints } from './fun';
import { addDays, peekUser, playSettings, playUser, savePlay, savePlaySoon, weekStart, type Mission, type MissionKind } from './playData';

// 주간 미션: 매주 월요일 0시(한국 시간)에 새로 시작해요. 목표를 채우면 보상이 바로 들어와요.

export const MISSION_INFO: Record<MissionKind, { emoji: string; unit: string; title: (n: number) => string; where: string }> = {
    voice: { emoji: '🎙️', unit: '분', title: n => `음성방에서 ${n % 60 ? `${n}분` : `${n / 60}시간`} 같이 놀기`, where: '두 명 이상 있는 음성방에서 소리를 듣고 있는 시간만 세요.' },
    chat: { emoji: '💬', unit: '번', title: n => `채팅 ${n}번 하기`, where: '5초에 한 번까지만 세요.' },
    checkin: { emoji: '📅', unit: '일', title: n => `출석 ${n}일 하기`, where: '/출석 이나 대시보드에서 출석해요.' },
    win: { emoji: '🎮', unit: '번', title: n => `미니게임·퀴즈 ${n}번 이기기`, where: '/게임 과 서버 퀴즈의 승리를 세요.' },
    feed: { emoji: '🥣', unit: '번', title: n => `내 펫에게 밥 ${n}번 주기`, where: '/펫 밥주기 나 대시보드 펫 화면에서 줘요.' },
    petplay: { emoji: '🧶', unit: '번', title: n => `펫과 ${n}번 놀기`, where: '2시간에 한 번 놀아 줄 수 있어요.' },
    help: { emoji: '🍖', unit: '번', title: n => `다른 멤버 펫에게 밥 ${n}번 주기`, where: '다른 멤버의 /펫 보기 아래 먹이 버튼을 눌러요.' },
};
// 자동 미션에서 고를 목표들
const POOL: Record<MissionKind, number[]> = { voice: [120, 180, 300], chat: [100, 200, 300], checkin: [4, 5, 6], win: [3, 5, 8], feed: [5, 7, 10], petplay: [5, 7, 10], help: [2, 3, 5] };
export const AUTO_COUNT = 5;
function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; }

/** 이번 주 미션. 같은 주에는 봇을 다시 켜도 같은 미션이 나와요. */
export function weekMissions(guildId: string, now = Date.now()): Mission[] {
    const s = playSettings(guildId);
    if (s.missionMode === 'custom') return s.customMissions;
    const seed = weekStart(now) + guildId;
    return (Object.keys(POOL) as MissionKind[]).sort((a, b) => hash(seed + a) - hash(seed + b)).slice(0, AUTO_COUNT)
        .map(kind => ({ kind, target: POOL[kind][hash(seed + kind + 't') % POOL[kind].length], reward: s.missionReward }));
}
export function missionView(guildId: string, userId: string, now = Date.now()) {
    const start = weekStart(now), w = peekUser(guildId, userId).week, cur = w?.week === start ? w : undefined, s = playSettings(guildId);
    const list = weekMissions(guildId, now).map(m => ({ ...m, ...{ emoji: MISSION_INFO[m.kind].emoji, unit: MISSION_INFO[m.kind].unit, title: MISSION_INFO[m.kind].title(m.target), where: MISSION_INFO[m.kind].where }, count: Math.min(m.target, cur?.counts[m.kind] || 0), done: !!cur?.done.includes(m.kind) }));
    return { start, end: addDays(start, 6), endsAt: Date.parse(addDays(start, 7) + 'T00:00:00+09:00'), missions: list, bonus: s.missionBonus, bonusDone: !!cur?.bonus, total: peekUser(guildId, userId).missionsDone || 0 };
}
export interface MissionDone { title: string; reward: number }
/** 진행도를 올리고, 이번에 끝난 미션의 보상을 바로 줘요. */
export function trackMission(guildId: string, userId: string, kind: MissionKind, n = 1, now = Date.now()): MissionDone[] {
    const u = playUser(guildId, userId), start = weekStart(now);
    if (u.week?.week !== start) u.week = { week: start, counts: {}, done: [] };
    const w = u.week; w.counts[kind] = (w.counts[kind] || 0) + n;
    const list = weekMissions(guildId, now), m = list.find(x => x.kind === kind);
    savePlaySoon();
    if (!m || w.done.includes(kind) || w.counts[kind]! < m.target) return [];
    const out: MissionDone[] = [{ title: MISSION_INFO[kind].title(m.target), reward: m.reward }];
    w.done.push(kind); u.missionsDone = (u.missionsDone || 0) + 1;
    const all = list.every(x => w.done.includes(x.kind)) && !w.bonus;
    if (all) { w.bonus = true; u.perfectWeeks = (u.perfectWeeks || 0) + 1; out.push({ title: '이번 주 미션 모두 끝내기', reward: playSettings(guildId).missionBonus }); }
    savePlay();
    for (const d of out) if (d.reward > 0) addPoints(guildId, userId, d.reward, `주간 미션: ${d.title}`.slice(0, 80));
    return out;
}
