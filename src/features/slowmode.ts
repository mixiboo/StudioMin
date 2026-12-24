import { ChannelType, type Guild, type GuildBasedChannel } from 'discord.js';
import { featureStore } from './kit';

// 야간 모드와 채널 잠금(자동 느린 모드)이 같은 채널에 느린 모드를 걸 수 있어서, 여기서 한 번에 관리해요.
// 걸려 있는 값 가운데 가장 센 값을 쓰고, 다 풀리면 원래 값으로 돌려요. 그사이 관리진이 직접 바꾼 값은 건드리지 않아요.

export type HoldName = 'night' | 'auto';
interface Held { /** 원래 값 */ base: number; /** 우리가 마지막에 정한 값 */ set: number; holds: Partial<Record<HoldName, number>> }
export const slowStore = featureStore('slowmode', {}, () => ({ channels: {} as Record<string, Held> }));
type Slow = GuildBasedChannel & { rateLimitPerUser: number | null; setRateLimitPerUser(n: number, reason?: string): Promise<unknown> };
/** 느린 모드를 걸 수 있는 채널인가요? 공지 채널에는 없어요. */
export const canSlow = (c: GuildBasedChannel | undefined | null): c is Slow => !!c && [ChannelType.GuildText, ChannelType.GuildVoice, ChannelType.GuildForum].includes(c.type as any);
const now = (c: Slow) => c.rateLimitPerUser ?? 0, put = (g: Guild, id: string, h: Held | null) => slowStore.update(g.id, d => { d.channels = { ...d.channels }; if (h) d.channels[id] = h; else delete d.channels[id]; });

export const heldBy = (guildId: string, channelId: string, name: HoldName) => slowStore.get(guildId).channels[channelId]?.holds[name];
export async function hold(c: GuildBasedChannel | undefined | null, name: HoldName, seconds: number, reason = '느린 모드') {
    if (!canSlow(c)) return;
    const old = slowStore.get(c.guild.id).channels[c.id], mine = old && old.set === now(c) ? old : { base: now(c), holds: {} };
    const holds = { ...mine.holds, [name]: seconds }, set = Math.max(mine.base, ...Object.values(holds));
    put(c.guild, c.id, { base: mine.base, set, holds }); // 바꾸다가 꺼져도 원래 값을 알 수 있게 먼저 적어요
    try { if (now(c) !== set) await c.setRateLimitPerUser(set, reason); } catch (e) { put(c.guild, c.id, old ?? null); throw e; }
}
export async function release(c: GuildBasedChannel | undefined | null, name: HoldName, reason = '느린 모드 풀기') {
    if (!canSlow(c)) return;
    const old = slowStore.get(c.guild.id).channels[c.id]; if (!old || old.holds[name] === undefined) return;
    const { [name]: _, ...holds } = old.holds, left = Object.keys(holds).length > 0;
    if (old.set !== now(c)) return put(c.guild, c.id, null);
    const set = Math.max(old.base, ...Object.values(holds) as number[]);
    if (now(c) !== set) await c.setRateLimitPerUser(set, reason);
    put(c.guild, c.id, left ? { base: old.base, set, holds } : null);
}
/** 이 이름으로 걸어 둔 채널 모두. 그사이 지워진 채널은 기록에서도 지워요. */
export function heldChannels(guild: Guild, name: HoldName) {
    const all = Object.entries(slowStore.get(guild.id).channels).filter(([, h]) => h.holds[name] !== undefined).map(([id]) => id);
    if (guild.available !== false) for (const id of all) if (!guild.channels.cache.has(id)) put(guild, id, null);
    return all.filter(id => guild.channels.cache.has(id));
}
