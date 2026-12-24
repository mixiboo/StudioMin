import { PermissionFlagsBits, type Guild, type GuildMember, type Role } from 'discord.js';

// 역할을 나눠 주는 기능(자동 역할·반응 역할·상점 등)으로 관리 권한이 새어 나가지 않게 막아요.

/** 이 권한이 하나라도 있는 역할은 '관리 권한이 있는 역할'로 봐요. */
export const DANGEROUS: readonly (readonly [bigint, string])[] = [
    [PermissionFlagsBits.Administrator, '관리자'], [PermissionFlagsBits.ManageGuild, '서버 관리'], [PermissionFlagsBits.ManageRoles, '역할 관리'],
    [PermissionFlagsBits.ManageChannels, '채널 관리'], [PermissionFlagsBits.ManageWebhooks, '웹후크 관리'], [PermissionFlagsBits.BanMembers, '멤버 차단'],
    [PermissionFlagsBits.KickMembers, '멤버 추방'], [PermissionFlagsBits.ModerateMembers, '멤버 타임아웃'], [PermissionFlagsBits.ManageMessages, '메시지 관리'],
];

/** 기능을 '맡아서' 쓰는 사람이 이 역할을 남에게 주도록 정해도 되는지 봐요. 문제가 있으면 이유를 돌려줘요. */
export function giveRoleBlocker(role: Pick<Role, 'name' | 'position' | 'permissions'>, by: GuildMember): string | null {
    const bad = DANGEROUS.find(([p]) => role.permissions.has(p));
    if (bad) return `${role.name} 역할에는 '${bad[1]}' 권한이 있어서 정할 수 없어요. 어드민에게 부탁해 주세요.`;
    if (role.position >= by.roles.highest.position) return `${role.name} 역할은 내 역할보다 높거나 같아서 정할 수 없어요. 어드민에게 부탁해 주세요.`;
    return null;
}

// 누구를 부르거나 제외할지 정하는 자리라서 역할을 주지 않는 이름이에요.
const NOT_GIVING_ACTIONS = ['logs.', 'updatenotice.', 'recruit.', 'decor.', 'automod.', 'ticket.', 'access.', 'dev.', 'momosetup.'];
const NOT_GIVING_KEYS = /ping|mention|exempt|exclude|staff|recruit/i;
const NOT_GIVING_COMMANDS = new Set(['자동관리', '로그-설정', '티켓-설정', '게임모집', '민쭌봇채널', '반응역할제거', '권한']);
const NOT_GIVING_OPTIONS = /알림|멘션|제외|예외|모집|태그|스태프/;

/** 대시보드 작업에서 남에게 줄 역할을 모두 찾아요. */
export function givenRoleIds(action: string, body: unknown): string[] {
    if (NOT_GIVING_ACTIONS.some(p => action.startsWith(p))) return [];
    const out = new Set<string>();
    const walk = (v: unknown, depth: number) => {
        if (!v || typeof v !== 'object' || depth > 4) return;
        for (const [k, x] of Object.entries(v)) {
            if (/roleids?$/i.test(k) && !NOT_GIVING_KEYS.test(k)) for (const r of Array.isArray(x) ? x : [x]) { if (typeof r === 'string' && r) out.add(r); }
            else walk(x, depth + 1);
        }
    };
    walk(body, 0);
    return [...out];
}
export function webRoleBlocker(guild: Guild, action: string, body: unknown, by: GuildMember): string | null {
    for (const id of givenRoleIds(action, body)) { const r = guild.roles.cache.get(id), why = r && giveRoleBlocker(r, by); if (why) return why; }
    return null;
}
/** 명령어 옵션에서 남에게 줄 역할인지 이름으로 구분해요. */
export const isGivingOption = (command: string, option: string) => !NOT_GIVING_COMMANDS.has(command) && !NOT_GIVING_OPTIONS.test(option);
