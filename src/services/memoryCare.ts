import type { Client } from 'discord.js';
import { handles } from '../bots';
import { fixes, memory } from './botHealth';
import { keepsOldMessages } from './serverLog';

// 램 아끼기: discord.js는 채널마다 메시지를 200개까지 기억하고, 봇이 두 개라 같은 글을 두 번 기억해요.
// 지난 글이 필요한 곳은 삭제·수정 로그뿐이라, 로그를 맡은 봇만 오래 기억하고 나머지는 1시간이 지나면 잊어요.

const HOUR = 3_600_000, EVERY = 5 * 60_000;
export const KEEP = HOUR, KEEP_FOR_LOG = 7 * 24 * HOUR;
/** 램을 이만큼 넘게 쓰면 저절로 비워요. 한 번 비우면 1시간은 쉬어요. */
const FULL = 0.9;

/** 이 봇이 기억하는 지난 메시지를 정리하고, 잊은 개수를 돌려줘요. */
export function forgetOldMessages(client: Client, now = Date.now()) {
    let n = 0;
    const keepOf = new Map<string, number>();
    for (const ch of client.channels.cache.values()) {
        const cache = (ch as any).messages?.cache; if (!cache?.size) continue;
        const guildId: string = (ch as any).guildId ?? '';
        let keep = keepOf.get(guildId);
        if (keep === undefined) keepOf.set(guildId, keep = guildId && handles(client, 'manager', guildId) && keepsOldMessages(guildId) ? KEEP_FOR_LOG : KEEP);
        // 봇이 올린 패널(버튼이 달린 글)은 계속 고쳐 쓰니까 남겨요.
        n += cache.sweep((m: any) => now - m.createdTimestamp > keep! && !(m.author?.id === client.user?.id && m.components?.length));
    }
    return n;
}

let lastFull = 0;
export async function careMemory(clients: (Client | null)[], now = Date.now(), mem = memory()) {
    for (const c of clients) if (c?.isReady()) forgetOldMessages(c, now);
    if (mem.used / mem.total < FULL || now - lastFull < HOUR) return;
    lastFull = now;
    console.log(`[램 정리] 램을 ${Math.round(mem.used / mem.total * 100)}% 쓰고 있어서 비웠어요. ${await fixes.ram()}`);
}
export function startMemoryCare(clients: (Client | null)[]) {
    setInterval(() => { void careMemory(clients).catch(e => console.warn('[램 정리] 정리하지 못했어요:', (e as Error)?.message)); }, EVERY).unref();
}
