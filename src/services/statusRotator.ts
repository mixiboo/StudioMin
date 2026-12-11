import { ActivityType, Client } from 'discord.js';

/** 10초마다 바뀌는 봇 상태 멘트. {servers}는 봇이 들어가 있는 서버 수로 바뀜. */
export const STATUS_MESSAGES: readonly string[] = [
    '🔊 한국어 음성 읽기',
    '🔊 채팅을 목소리로 읽어 드려요',
    '🗣️ 목소리는 대시보드에서 골라요',
    '🎵 /음악으로 노래 틀기',
    '🎧 유튜브·스포티파이 음악 재생',
    '🏆 /실시간-랭킹 확인하기',
    '⭐ 채팅하고 /레벨 올리기',
    '🛡️ 욕설 필터·자동 관리 중',
    '📢 예약 공지도 맡겨 주세요',
    '🗳️ /투표로 의견 모으기',
    '🎁 /추첨으로 경품 이벤트',
    '🖥️ 웹 대시보드에서 설정하기',
    '🍑 올인원 봇 모모',
    '💜 {servers}개 서버와 함께하는 중',
];

export const STATUS_INTERVAL_MS = 10_000;

export function formatStatus(text: string, client: Pick<Client, 'guilds'>): string {
    return text.replace('{servers}', String(client.guilds?.cache?.size ?? 0));
}

/** 직전 멘트와 겹치지 않게 무작위로 하나 고름. */
export function pickStatus(previous: number, random: () => number = Math.random, count = STATUS_MESSAGES.length): number {
    if (count <= 1) return 0;
    let next = Math.floor(random() * (count - 1));
    if (next >= previous && previous >= 0) next += 1;
    return next;
}

let timer: NodeJS.Timeout | undefined;

export function startStatusRotator(client: Client, intervalMs = STATUS_INTERVAL_MS) {
    if (timer) clearInterval(timer);
    let index = -1;
    const update = () => {
        index = pickStatus(index);
        const state = formatStatus(STATUS_MESSAGES[index], client);
        try {
            client.user?.setPresence({ activities: [{ name: state, state, type: ActivityType.Custom }], status: 'online' });
        } catch (error) {
            console.error('[상태] 상태 멘트 변경 실패:', error);
        }
    };
    update();
    timer = setInterval(update, intervalMs);
    timer.unref?.();
    return () => { if (timer) clearInterval(timer); timer = undefined; };
}
