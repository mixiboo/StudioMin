import fs from 'node:fs';
import path from 'node:path';
import { PermissionFlagsBits, type GuildMember } from 'discord.js';

// 대시보드와 명령어 권한 등급
// - 어드민: 서버 주인, 디스코드 '관리자' 권한, .env DASHBOARD_ADMIN_IDS
// - 매니저: 디스코드 '서버 관리' 권한, 또는 어드민이 정한 '매니저 역할'
// - 유저: 그 밖의 서버 멤버 (내 TTS 설정만 바꿀 수 있음)

export type Level = 'user' | 'manager' | 'admin';
export type Tier = 'default' | 'manager' | 'admin';
export const LEVEL_RANK: Record<Level, number> = { user: 0, manager: 1, admin: 2 };

interface GuildAccess { managerRoleIds: string[]; commands: Record<string, Tier> }
type Data = { guilds: Record<string, GuildAccess> };

const file = () => path.resolve(process.env.DASHBOARD_ACCESS_FILE || 'data/dashboard-access.json');
let data: Data | undefined;
function load(): Data {
    if (data) return data;
    const f = file();
    if (fs.existsSync(f)) {
        const loaded = JSON.parse(fs.readFileSync(f, 'utf8'));
        if (!loaded || typeof loaded.guilds !== 'object') throw new Error('대시보드 권한 파일 형식이 잘못되었습니다. 원본을 백업하고 확인해주세요.');
        data = loaded as Data;
    } else data = { guilds: {} };
    return data;
}
function save() { const f = file(); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', JSON.stringify(load(), null, 2)); fs.renameSync(f + '.tmp', f); }

export function guildAccess(guildId: string): GuildAccess {
    const g = load().guilds[guildId];
    return { managerRoleIds: [...(g?.managerRoleIds || [])], commands: { ...(g?.commands || {}) } };
}
function update(guildId: string, next: GuildAccess) {
    const d = load(), old = d.guilds[guildId];
    d.guilds[guildId] = next;
    try { save(); } catch (e) { if (old) d.guilds[guildId] = old; else delete d.guilds[guildId]; throw e; }
}
export function setManagerRoles(guildId: string, roleIds: string[]) {
    update(guildId, { ...guildAccess(guildId), managerRoleIds: [...new Set(roleIds)].slice(0, 25) });
}
export function setCommandTier(guildId: string, command: string, tier: Tier) {
    const g = guildAccess(guildId);
    if (tier === 'default') delete g.commands[command]; else g.commands[command] = tier;
    update(guildId, g);
}

/** 서버 멤버의 등급. extraAdmin은 .env 관리자 ID 여부입니다. */
export function levelOf(member: GuildMember | null, extraAdmin = false): Level {
    if (extraAdmin) return 'admin';
    if (!member) return 'user';
    if (member.guild.ownerId === member.id || member.permissions.has(PermissionFlagsBits.Administrator)) return 'admin';
    if (member.permissions.has(PermissionFlagsBits.ManageGuild)) return 'manager';
    const roles = guildAccess(member.guild.id).managerRoleIds;
    if (roles.length && roles.some(r => member.roles.cache?.has(r))) return 'manager';
    return 'user';
}

/** 명령어에 어드민이 정한 등급이 있으면 그 등급 이상인지 확인합니다. 없으면 null(디스코드 기본 권한을 따름). */
export function commandAllowed(member: GuildMember, command: string): boolean | null {
    const tier = guildAccess(member.guild.id).commands[command];
    if (!tier || tier === 'default') return null;
    const adminIds = new Set((process.env.DASHBOARD_ADMIN_IDS || '').split(/[\s,]+/).filter(Boolean));
    return LEVEL_RANK[levelOf(member, adminIds.has(member.id))] >= LEVEL_RANK[tier];
}
