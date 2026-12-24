import type { Guild } from 'discord.js';

// 제재할 때 본인에게 이의 제기 주소를 보내는 곳이에요. 이의 제기(src/features/sanction/appeal.ts)를 켠 서버에서만 일해요.
// 추방·차단하고 나면 DM을 보낼 수 없어서, 꼭 처리하기 '전에' 불러요.
// 다른 서비스들이 편하게 부를 수 있게, 이 파일은 아무것도 불러오지 않아요.

export type SanctionKind = 'warn' | 'timeout' | 'kick' | 'ban' | 'tempban';
export interface SanctionInfo { kind: SanctionKind; userId: string; reason: string; /** 처리한 사람 ID */ by: string; until?: number; /** 경고라면 그 경고를 준 시각 */ warnAt?: number }
export interface Notice { url: string; /** DM을 보냈나요 */ sent: boolean; /** 제재하지 못했을 때 주소를 없애요 */ drop(): void }
type Maker = (guild: Guild, info: SanctionInfo, dm: boolean) => Promise<Notice | null>;

let maker: Maker | null = null;
export const onSanction = (m: Maker) => { maker = m; };
/** 이의 제기 주소를 만들어요. dm이면 본인에게 보내기까지 해요. 꺼 둔 서버면 null이고, 실패해도 제재는 그대로 하게 오류를 던지지 않아요. */
export async function noticeSanction(guild: Guild, info: SanctionInfo, dm = true): Promise<Notice | null> {
    try { return await maker?.(guild, info, dm) ?? null; } catch (e) { console.error('제재 안내 실패:', (e as Error)?.message); return null; }
}
/** 안내를 먼저 보내고 제재해요. 제재에 실패하면 보낸 주소를 없애고 오류를 그대로 던져요. */
export async function withNotice<T>(guild: Guild, info: SanctionInfo, run: () => Promise<T>): Promise<T> {
    const n = await noticeSanction(guild, info);
    try { return await run(); } catch (e) { n?.drop(); throw e; }
}
