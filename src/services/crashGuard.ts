import { Events, type Client } from 'discord.js';

// 오류 하나 때문에 두 봇이 함께 꺼지지 않게 막아요.
// 미처 처리하지 못한 오류는 기록만 남기고 계속 일해요. 짧은 사이에 계속 나면 봇이 고장 난 것이라, 기록을 저장하고 꺼져서 pm2가 새로 켜게 해요.

export const LIMIT = 20, WINDOW = 60_000;
let times: number[] = [], leaving = false;
export function resetCrashGuard() { times = []; leaving = false; }

/** 오류를 기록해요. 너무 잦으면 giveUp을 한 번 불러요. */
export function noteCrash(where: string, error: unknown, giveUp: () => void, now = Date.now()) {
    console.error(`[처리하지 못한 오류] ${where}:`, error);
    times = [...times.filter(t => t > now - WINDOW), now];
    if (leaving || times.length < LIMIT) return;
    leaving = true;
    console.error(`[처리하지 못한 오류] 1분 안에 ${LIMIT}번이나 나서 봇을 다시 켜요.`);
    giveUp();
}
export function guardCrashes(bots: (Client | null)[], giveUp: () => void) {
    for (const bot of bots) bot?.on(Events.Error, e => noteCrash('디스코드 이벤트', e, giveUp));
    process.on('unhandledRejection', e => noteCrash('기다리던 일', e, giveUp));
    process.on('uncaughtException', e => noteCrash('실행 중', e, giveUp));
}
