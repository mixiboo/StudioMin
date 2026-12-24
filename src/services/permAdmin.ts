import { PermissionFlagsBits, type Guild, type GuildMember } from 'discord.js';
import { MAX_TARGETS, accessHistory, canManage, commandDecision, guildAccess, isGranted, memberLevel, minLevel, saveAccess, tidyAccess, undoAccess, type CategoryRule, type GuildAccess, type Tier } from './dashboardAccess';
import { commandCatalog, commandInfo } from './commandCatalog';
import { PERM_CATEGORIES, PERM_PRESETS, permCategory } from './permCategories';
import { DANGEROUS } from './permRoleGuard';

// 권한 관리 화면(대시보드)과 /권한 명령어가 같이 쓰는 저장·설명 도구예요.

const PERM_LABEL: [bigint, string][] = [
    [PermissionFlagsBits.Administrator, '관리자'], [PermissionFlagsBits.ManageGuild, '서버 관리'], [PermissionFlagsBits.ManageRoles, '역할 관리'],
    [PermissionFlagsBits.ManageChannels, '채널 관리'], [PermissionFlagsBits.BanMembers, '멤버 차단'], [PermissionFlagsBits.KickMembers, '멤버 추방'],
    [PermissionFlagsBits.ModerateMembers, '멤버 타임아웃'], [PermissionFlagsBits.ManageMessages, '메시지 관리'], [PermissionFlagsBits.ViewAuditLog, '감사 로그 보기'],
];
/** 디스코드 권한 비트를 우리말로 바꿔요. 권한이 필요 없으면 null. */
export function permText(bits: string | null): string | null {
    if (!bits) return null;
    const b = BigInt(bits), hit = PERM_LABEL.filter(([p]) => (b & p) === p).map(([, l]) => l);
    return hit.length ? hit.join('·') : '디스코드 권한';
}

export interface AccessPatch {
    managerRoleIds?: string[];
    /** 바꾼 묶음만, 묶음마다 규칙 전체를 보내요 */
    categories?: Record<string, { min?: string | null; roles?: string[]; users?: string[] }>;
    commands?: Record<string, { tier?: string; roles?: string[] }>;
    showOpened?: boolean;
}
const list = (v: unknown, what: string): string[] => {
    if (!Array.isArray(v)) throw new Error(`${what} 목록을 확인해 주세요.`);
    const out = [...new Set(v.map(String))];
    if (out.length > MAX_TARGETS) throw new Error(`${what}은(는) ${MAX_TARGETS}개까지 고를 수 있어요.`);
    return out;
};
function rolesOf(guild: Guild, v: unknown, keep: string[]) {
    const ids = list(v, '역할');
    if (ids.includes(guild.id)) throw new Error('@everyone에게는 권한을 맡길 수 없어요.');
    for (const id of ids) if (!guild.roles.cache.has(id) && !keep.includes(id)) throw new Error('서버에 없는 역할이 있어요. 새로고침한 뒤 다시 해 주세요.');
    return ids.filter(id => guild.roles.cache.has(id)); // 디스코드에서 지운 역할은 저장할 때 같이 정리해요.
}
function usersOf(v: unknown) {
    const ids = list(v, '멤버');
    if (ids.some(id => !/^\d{5,25}$/.test(id))) throw new Error('멤버를 다시 골라 주세요.');
    return ids;
}
const object = (v: unknown, what: string) => { if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error(`${what} 형식을 확인해 주세요.`); return Object.entries(v as Record<string, any>); };

/** 바꿀 내용을 검사해서 지금 설정에 합쳐요(저장은 하지 않아요). */
export function applyPatch(guild: Guild, patch: AccessPatch): GuildAccess {
    const a = guildAccess(guild.id);
    if (patch.managerRoleIds !== undefined) a.managerRoleIds = rolesOf(guild, patch.managerRoleIds, a.managerRoleIds);
    if (patch.categories !== undefined) for (const [id, r] of object(patch.categories, '기능 묶음')) {
        const def = permCategory(id); if (!def || !r) throw new Error('그런 기능 묶음이 없어요.');
        const cur: CategoryRule = a.categories[id] ?? { roles: [], users: [] };
        if (r.min !== undefined && r.min !== null && r.min !== 'manager' && r.min !== 'admin') throw new Error('등급을 골라 주세요.');
        const min = r.min === undefined ? cur.min : r.min ?? undefined;
        a.categories[id] = { ...(min ? { min: min as 'manager' | 'admin' } : {}), roles: r.roles === undefined ? cur.roles : rolesOf(guild, r.roles, cur.roles), users: r.users === undefined ? cur.users : usersOf(r.users) };
    }
    if (patch.commands !== undefined) for (const [name, c] of object(patch.commands, '명령어')) {
        if (!commandInfo(name) || !c) throw new Error('그런 명령어가 없어요.');
        if (name === '권한') throw new Error('/권한 명령어는 늘 어드민만 쓸 수 있어요.');
        if (c.tier !== undefined) {
            if (!['default', 'manager', 'admin'].includes(c.tier)) throw new Error('등급을 골라 주세요.');
            if (c.tier === 'default') delete a.commands[name]; else a.commands[name] = c.tier as Tier;
        }
        if (c.roles !== undefined) a.commandRoles[name] = rolesOf(guild, c.roles, a.commandRoles[name] || []);
    }
    if (patch.showOpened !== undefined) { if (typeof patch.showOpened !== 'boolean') throw new Error('설정 값을 확인해 주세요.'); a.showOpened = patch.showOpened; }
    return tidyAccess(a);
}

const TIER_TEXT: Record<string, string> = { default: '기본', manager: '매니저부터', admin: '어드민만' };
/** 무엇이 바뀌었는지 사람이 읽을 문장으로 바꿔요. */
export function describeChange(before: GuildAccess, after: GuildAccess, role: (id: string) => string, user: (id: string) => string): string[] {
    const out: string[] = [], diff = (a: string[] = [], b: string[] = []) => ({ add: b.filter(x => !a.includes(x)), del: a.filter(x => !b.includes(x)) });
    const m = diff(before.managerRoleIds, after.managerRoleIds);
    for (const r of m.add) out.push(`${role(r)}: 매니저로 지정`);
    for (const r of m.del) out.push(`${role(r)}: 매니저에서 뺌`);
    const who = new Map<string, { add: string[]; del: string[] }>();
    const put = (name: string, k: 'add' | 'del', label: string) => { const w = who.get(name) ?? { add: [], del: [] }; w[k].push(label); who.set(name, w); };
    for (const c of PERM_CATEGORIES) {
        const b = before.categories[c.id], a = after.categories[c.id], r = diff(b?.roles, a?.roles), u = diff(b?.users, a?.users);
        for (const x of r.add) put(role(x), 'add', c.label); for (const x of r.del) put(role(x), 'del', c.label);
        for (const x of u.add) put(user(x), 'add', c.label); for (const x of u.del) put(user(x), 'del', c.label);
        const bm = b?.min ?? c.base, am = a?.min ?? c.base;
        if (bm !== am) out.push(`${c.label}: ${TIER_TEXT[am]}`);
    }
    for (const [name, w] of who) { if (w.add.length) out.push(`${name}: ${w.add.join(', ')} 맡김`); if (w.del.length) out.push(`${name}: ${w.del.join(', ')} 뺌`); }
    for (const name of new Set([...Object.keys(before.commands), ...Object.keys(after.commands)])) {
        const b = before.commands[name] ?? 'default', a = after.commands[name] ?? 'default';
        if (a !== b) out.push(`/${name}: ${TIER_TEXT[a]}`);
    }
    for (const name of new Set([...Object.keys(before.commandRoles), ...Object.keys(after.commandRoles)])) {
        const d = diff(before.commandRoles[name], after.commandRoles[name]);
        if (d.add.length) out.push(`/${name}: ${d.add.map(role).join(', ')} 추가`);
        if (d.del.length) out.push(`/${name}: ${d.del.map(role).join(', ')} 뺌`);
    }
    if (before.showOpened !== after.showOpened) out.push(after.showOpened ? '맡긴 명령어를 디스코드 목록에 보이게 함' : '맡긴 명령어를 디스코드 목록에서 숨김');
    return out;
}
export const roleNamer = (guild: Guild) => (id: string) => '@' + (guild.roles.cache.get(id)?.name ?? '지워진 역할');
export const userNamer = (guild: Guild) => (id: string) => guild.members.cache.get(id)?.displayName ?? `멤버 ${id.slice(-4)}`;

/** 바꾸고 기록까지 남겨요. 바뀐 게 없으면 빈 목록을 돌려줘요. */
export function changeAccess(guild: Guild, patch: AccessPatch, by: string, via: 'web' | 'discord'): string[] {
    const before = guildAccess(guild.id), next = applyPatch(guild, patch), lines = describeChange(tidyAccess(before), next, roleNamer(guild), userNamer(guild));
    if (lines.length) saveAccess(guild.id, next, { by, via, lines });
    return lines;
}
export function undoLast(guild: Guild): string[] {
    const h = undoAccess(guild.id);
    if (!h) throw new Error('되돌릴 변경이 없어요.');
    return h.lines;
}

/** 역할 하나가 맡은 묶음을 통째로 바꿔요(역할별 설정·담당 한 번에 맡기기). */
export function rolePatch(guild: Guild, roleId: string, cats: string[], manager?: boolean): AccessPatch {
    const a = guildAccess(guild.id), want = new Set(cats), categories: AccessPatch['categories'] = {};
    for (const c of PERM_CATEGORIES) {
        const cur = a.categories[c.id]?.roles ?? [], has = cur.includes(roleId);
        if (want.has(c.id) !== has) categories[c.id] = { roles: has ? cur.filter(r => r !== roleId) : [...cur, roleId] };
    }
    return { categories, ...(manager === undefined || manager === a.managerRoleIds.includes(roleId) ? {} : { managerRoleIds: manager ? [...a.managerRoleIds, roleId] : a.managerRoleIds.filter(r => r !== roleId) }) };
}
export const roleCategories = (guildId: string, roleId: string) => PERM_CATEGORIES.filter(c => guildAccess(guildId).categories[c.id]?.roles.includes(roleId)).map(c => c.id);

/** 이 멤버가 무엇을 할 수 있고, 왜 그런지 알려 줘요. */
export function explainMember(m: GuildMember) {
    const a = guildAccess(m.guild.id), level = memberLevel(m), name = roleNamer(m.guild);
    const managerRole = a.managerRoleIds.find(r => m.roles.cache.has(r));
    const levelWhy = m.guild.ownerId === m.id ? '서버 주인이에요'
        : m.permissions.has(PermissionFlagsBits.Administrator) ? "디스코드 '관리자' 권한이 있어요"
        : level === 'admin' ? '봇 관리자로 등록돼 있어요'
        : m.permissions.has(PermissionFlagsBits.ManageGuild) ? "디스코드 '서버 관리' 권한이 있어요"
        : managerRole ? `매니저 역할(${name(managerRole)})이 있어요` : '따로 받은 등급이 없어요';
    const cats = PERM_CATEGORIES.map(c => {
        const rule = a.categories[c.id], via = (rule?.roles ?? []).filter(r => m.roles.cache.has(r)), can = canManage(m, c.id, level);
        const why = !can ? (minLevel(m.guild.id, c.id) === 'admin' ? '어드민만 할 수 있어요' : '맡은 역할이 없어요')
            : level === 'admin' ? '어드민' : rule?.users.includes(m.id) ? '직접 맡음' : via.length ? via.map(name).join(', ') : '매니저 등급';
        const commands = commandCatalog().filter(x => x.category === c.id && x.defaultPerm).map(x => {
            const d = commandDecision(m, x.name);
            return { name: x.name, ok: d.allow ?? m.permissions.has(BigInt(x.defaultPerm!)) };
        });
        return { id: c.id, can, why, direct: !!rule?.users.includes(m.id), granted: isGranted(m, c.id), commands };
    });
    return { id: m.id, name: m.displayName, avatar: m.displayAvatarURL({ size: 64 }), level, levelWhy, roles: [...m.roles.cache.values()].filter(r => r.id !== m.guild.id).sort((x, y) => y.position - x.position).map(r => ({ id: r.id, name: r.name, color: r.hexColor })), cats };
}

/** 대시보드 권한 관리 화면(어드민)에 내려 줄 전체 상태 */
export function accessState(guild: Guild) {
    const a = guildAccess(guild.id), history = accessHistory(guild.id);
    const adminRoles = guild.roles.cache.filter(r => r.id !== guild.id && !r.managed);
    return {
        ...a,
        catalog: PERM_CATEGORIES, presets: PERM_PRESETS,
        commandList: commandCatalog().map(c => ({ ...c, permLabel: permText(c.defaultPerm) })),
        history: history.map(({ before: _before, ...h }) => h),
        /** 역할이 디스코드에서 이미 가진 등급과 관리 권한. 화면에서 '이미 어드민' 같은 표시를 붙여요. */
        roleInfo: Object.fromEntries(adminRoles.map(r => [r.id, {
            level: r.permissions.has(PermissionFlagsBits.Administrator) ? 'admin' : r.permissions.has(PermissionFlagsBits.ManageGuild) ? 'manager' : 'user',
            perms: DANGEROUS.filter(([p]) => (r.permissions.bitfield & p) === p).map(([, l]) => l), members: r.members.size,
        }])),
        userIds: [...new Set([...Object.values(a.categories).flatMap(c => c.users), ...history.map(h => h.by)])],
    };
}
