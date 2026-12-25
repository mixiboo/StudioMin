import { cleanOnLeave, dropKey } from '../utils/jsonStore';
import fs from 'node:fs';
import path from 'node:path';
import { PermissionFlagsBits, type GuildMember } from 'discord.js';
import { PERM_CATEGORIES, permCategory } from './permCategories';
import { commandInfo } from './commandCatalog';

// 대시보드와 명령어 권한 등급
// - 어드민: 서버 주인, 디스코드 '관리자' 권한, .env DASHBOARD_ADMIN_IDS
// - 매니저: 디스코드 '서버 관리' 권한, 또는 어드민이 정한 '매니저 역할'
// - 유저: 그 밖의 서버 멤버 (내 TTS 설정만 바꿀 수 있음)
// 여기에 더해 기능 묶음(permCategories.ts)마다 역할이나 멤버에게 관리 권한을 맡길 수 있어요.
// 맡은 묶음은 대시보드 화면, 디스코드 명령어, 버튼이 함께 열려요.

export type Level = 'user' | 'manager' | 'admin';
export type Tier = 'default' | 'manager' | 'admin';
export const LEVEL_RANK: Record<Level, number> = { user: 0, manager: 1, admin: 2 };

export interface CategoryRule {
    /** 등급으로 자동 허용되는 기준. 없으면 묶음의 기본값(permCategories base) */
    min?: 'manager' | 'admin';
    roles: string[];
    users: string[];
}
export interface GuildAccess {
    managerRoleIds: string[];
    commands: Record<string, Tier>;
    categories: Record<string, CategoryRule>;
    /** 명령어 하나만 따로 맡긴 역할 */
    commandRoles: Record<string, string[]>;
    /** 맡긴 명령어를 디스코드 명령어 목록에 보이게 할지 */
    showOpened: boolean;
}
export interface AccessChange { id: string; at: number; by: string; via: 'web' | 'discord'; lines: string[]; before: GuildAccess; undone?: boolean }
interface Stored extends Partial<GuildAccess> { history?: AccessChange[] }
type Data = { guilds: Record<string, Stored> };
export const MAX_TARGETS = 25;
const MAX_HISTORY = 20;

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

const listeners = new Set<(guildId: string) => void>();
/** 권한이 바뀔 때마다 불러요(명령어 목록을 다시 등록할지 확인하는 데 써요). */
export function onAccessChange(fn: (guildId: string) => void) { listeners.add(fn); return () => listeners.delete(fn); }

export function guildAccess(guildId: string): GuildAccess {
    const g = load().guilds[guildId];
    const categories: Record<string, CategoryRule> = {};
    for (const [k, r] of Object.entries(g?.categories || {})) categories[k] = { ...(r.min ? { min: r.min } : {}), roles: [...(r.roles || [])], users: [...(r.users || [])] };
    return {
        managerRoleIds: [...(g?.managerRoleIds || [])], commands: { ...(g?.commands || {}) }, categories,
        commandRoles: Object.fromEntries(Object.entries(g?.commandRoles || {}).map(([k, v]) => [k, [...v]])),
        showOpened: g?.showOpened !== false,
    };
}
export const accessHistory = (guildId: string): AccessChange[] => (load().guilds[guildId]?.history || []).map(h => ({ ...h, lines: [...h.lines] }));

const uniq = (v: string[]) => [...new Set(v)].slice(0, MAX_TARGETS);
/** 기본값과 같은 규칙은 지워서 파일을 가볍게 해요. */
export function tidyAccess(a: GuildAccess): GuildAccess {
    const categories: Record<string, CategoryRule> = {}, commandRoles: Record<string, string[]> = {}, commands: Record<string, Tier> = {};
    for (const [k, r] of Object.entries(a.categories)) {
        const def = permCategory(k); if (!def) continue;
        const min = r.min && r.min !== def.base ? r.min : undefined, roles = uniq(r.roles), users = uniq(r.users);
        if (min || roles.length || users.length) categories[k] = { ...(min ? { min } : {}), roles, users };
    }
    for (const [k, v] of Object.entries(a.commandRoles)) if (v.length) commandRoles[k] = uniq(v);
    for (const [k, v] of Object.entries(a.commands)) if (v === 'manager' || v === 'admin') commands[k] = v;
    return { managerRoleIds: uniq(a.managerRoleIds), commands, categories, commandRoles, showOpened: a.showOpened !== false };
}
function write(guildId: string, next: GuildAccess, history?: AccessChange[]) {
    const d = load(), old = d.guilds[guildId], h = history ?? old?.history;
    d.guilds[guildId] = { ...tidyAccess(next), ...(h?.length ? { history: h } : {}) };
    try { save(); } catch (e) { if (old) d.guilds[guildId] = old; else delete d.guilds[guildId]; throw e; }
    for (const fn of listeners) { try { fn(guildId); } catch { console.error('권한 변경 알림 처리 실패'); } }
}
/** 바뀐 내용을 기록하면서 저장해요. lines는 사람이 읽을 요약이에요. */
export function saveAccess(guildId: string, next: GuildAccess, info?: { by: string; via: 'web' | 'discord'; lines: string[] }) {
    if (!info) return write(guildId, next);
    const before = guildAccess(guildId), id = Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
    write(guildId, next, [{ id, at: Date.now(), by: info.by, via: info.via, lines: info.lines.slice(0, 40), before }, ...accessHistory(guildId)].slice(0, MAX_HISTORY));
}
/** 가장 최근에 바꾼 것 하나를 되돌려요. 되돌릴 게 없으면 null. */
export function undoAccess(guildId: string): AccessChange | null {
    const h = accessHistory(guildId), last = h.find(x => !x.undone);
    if (!last) return null;
    last.undone = true;
    write(guildId, { ...last.before, showOpened: last.before.showOpened !== false }, h);
    return last;
}
export function setManagerRoles(guildId: string, roleIds: string[]) {
    write(guildId, { ...guildAccess(guildId), managerRoleIds: roleIds });
}
export function setCommandTier(guildId: string, command: string, tier: Tier) {
    const g = guildAccess(guildId);
    if (tier === 'default') delete g.commands[command]; else g.commands[command] = tier;
    write(guildId, g);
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
const envAdmins = () => new Set((process.env.DASHBOARD_ADMIN_IDS || '').split(/[\s,]+/).filter(Boolean));
/** .env 관리자까지 넣어서 본 등급 */
export const memberLevel = (m: GuildMember | null): Level => levelOf(m, !!m && envAdmins().has(m.id));

const hasRole = (m: GuildMember, ids: string[]) => ids.some(r => m.roles.cache?.has(r));
/** 역할이나 이름으로 직접 맡은 묶음인가요? (등급으로 얻은 것은 빼요) */
export function isGranted(m: GuildMember | null, cat: string): boolean {
    if (!m) return false;
    const r = guildAccess(m.guild.id).categories[cat];
    return !!r && (r.users.includes(m.id) || hasRole(m, r.roles));
}
/** 등급만으로 이 묶음을 관리할 수 있는 가장 낮은 등급 */
export const minLevel = (guildId: string, cat: string): 'manager' | 'admin' => guildAccess(guildId).categories[cat]?.min ?? permCategory(cat)?.base ?? 'manager';
/** 이 멤버가 이 묶음을 관리할 수 있나요? (대시보드 화면·작업과 운영 버튼이 써요) */
export function canManage(m: GuildMember | null, cat: string, level: Level = memberLevel(m)): boolean {
    if (level === 'admin') return true;
    if (!m) return false;
    return isGranted(m, cat) || LEVEL_RANK[level] >= LEVEL_RANK[minLevel(m.guild.id, cat)];
}
/** 묶음마다 관리할 수 있는지. grants가 false면 맡은 것은 빼고 등급만 봐요('유저 시점으로 보기'). */
export function manageMap(guildId: string, m: GuildMember | null, level: Level, grants = true): Record<string, boolean> {
    return Object.fromEntries(PERM_CATEGORIES.map(c => [c.id, level === 'admin' || LEVEL_RANK[level] >= LEVEL_RANK[minLevel(guildId, c.id)] || (grants && isGranted(m, c.id))]));
}
/** 맡은 묶음이 하나라도 있나요? */
export const hasAnyGrant = (m: GuildMember | null) => !!m && PERM_CATEGORIES.some(c => isGranted(m, c.id));

export interface CommandDecision {
    /** true 허용, false 막음, null이면 디스코드 기본 권한을 따라요 */
    allow: boolean | null;
    /** 맡아서(역할·멤버) 쓰는 건가요? 명령어 안의 디스코드 권한 확인도 통과시켜 줘요. */
    granted: boolean;
    why: 'admin' | 'tier' | 'command-role' | 'granted' | 'locked' | 'command-locked' | 'lowered' | 'default';
}
/** 명령어를 써도 되는지 정해요. 명령어마다 정한 것 → 묶음에서 정한 것 → 디스코드 기본 권한 순서로 봐요. */
export function commandDecision(m: GuildMember, command: string): CommandDecision {
    const a = guildAccess(m.guild.id), level = memberLevel(m), tier = a.commands[command], info = commandInfo(command), cat = info?.category ?? null;
    const roles = a.commandRoles[command] || [];
    const adminCommand = !!info?.defaultPerm;
    if (level === 'admin') return { allow: tier ? true : null, granted: false, why: 'admin' };
    // 누구나 쓰는 명령어는 쓰게만 해 주고, 그 안의 관리 기능까지 열지는 않아요.
    if (hasRole(m, roles)) return { allow: true, granted: adminCommand, why: 'command-role' };
    if (tier === 'admin') return { allow: false, granted: false, why: 'tier' };
    const granted = !!cat && isGranted(m, cat);
    if (tier === 'manager') { const ok = granted || level === 'manager'; return { allow: ok, granted: ok, why: granted ? 'granted' : 'tier' }; }
    // 누구나 쓰는 명령어에 역할을 정하면 그 역할(과 매니저·담당자)만 쓰게 돼요.
    if (roles.length && !adminCommand) return { allow: granted || level === 'manager', granted, why: granted ? 'granted' : 'command-locked' };
    if (granted) return { allow: true, granted: true, why: 'granted' };
    if (cat && adminCommand) {
        const min = a.categories[cat]?.min;
        if (min === 'admin') return { allow: false, granted: false, why: 'locked' };
        // 원래 어드민용 묶음을 매니저까지 열어 준 경우
        if (min === 'manager' && permCategory(cat)?.base === 'admin' && level === 'manager') return { allow: true, granted: true, why: 'lowered' };
    }
    return { allow: null, granted: false, why: 'default' };
}
/** 명령어에 따로 정한 권한이 있으면 쓸 수 있는지 확인합니다. 없으면 null(디스코드 기본 권한을 따름). */
export const commandAllowed = (member: GuildMember, command: string): boolean | null => commandDecision(member, command).allow;

/** 이 묶음의 관리 명령어를 하나라도 따로 맡았나요? 그 명령어가 만든 버튼도 누를 수 있어야 해요. */
const holdsCommandIn = (m: GuildMember, cat: string) => Object.entries(guildAccess(m.guild.id).commandRoles).some(([name, roles]) => { const c = commandInfo(name); return c?.category === cat && !!c.defaultPerm && hasRole(m, roles); });
/** 디스코드 버튼·메뉴를 이 묶음의 관리자로서 누를 수 있나요? */
export const canPress = (m: GuildMember | null, cat: string) => canManage(m, cat) || (!!m && holdsCommandIn(m, cat));
/** 등급이 아니라 맡아서 누르는 건가요? */
export const pressGranted = (m: GuildMember, cat: string) => isGranted(m, cat) || holdsCommandIn(m, cat);

/** 봇이 서버에서 나가면 그 서버의 데이터를 지워요. */
cleanOnLeave(id => dropKey(load().guilds, id) && (save(), true));
