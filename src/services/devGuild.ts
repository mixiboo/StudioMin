import { isDeveloperId } from './maintenance';

const ids = (v?: string) => (v || '').split(/[\s,]+/).filter(s => /^\d{5,25}$/.test(s));

/**
 * 개발자 전용 기능·어드민 우회(.env DASHBOARD_ADMIN_IDS)를 허용할 테스트 서버인지 확인해요.
 * DASHBOARD_DEV_GUILD_IDS가 비어 있으면 제한 없이 허용하고, 적혀 있으면 그 서버들에서만 허용해요.
 */
export function devGuildAllowed(guildId: string, env = process.env): boolean {
    const allowed = ids(env.DASHBOARD_DEV_GUILD_IDS);
    return !allowed.length || allowed.includes(guildId);
}
/** 개발자 계정이고, 개발자 기능을 써도 되는 서버인가요? */
export const isDeveloperHere = (userId: string, guildId: string) => isDeveloperId(userId) && devGuildAllowed(guildId);
export const DEV_GUILD_ONLY = '개발자용 멤버 관리와 펫 조절은 테스트 서버(DASHBOARD_DEV_GUILD_IDS)에서만 쓸 수 있어요.';
