"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.roleCategories = exports.userNamer = exports.roleNamer = void 0;
exports.permText = permText;
exports.applyPatch = applyPatch;
exports.describeChange = describeChange;
exports.changeAccess = changeAccess;
exports.undoLast = undoLast;
exports.rolePatch = rolePatch;
exports.explainMember = explainMember;
exports.accessState = accessState;
const discord_js_1 = require("discord.js");
const dashboardAccess_1 = require("./dashboardAccess");
const commandCatalog_1 = require("./commandCatalog");
const permCategories_1 = require("./permCategories");
const permRoleGuard_1 = require("./permRoleGuard");
const PERM_LABEL = [
    [discord_js_1.PermissionFlagsBits.Administrator, '관리자'], [discord_js_1.PermissionFlagsBits.ManageGuild, '서버 관리'], [discord_js_1.PermissionFlagsBits.ManageRoles, '역할 관리'],
    [discord_js_1.PermissionFlagsBits.ManageChannels, '채널 관리'], [discord_js_1.PermissionFlagsBits.BanMembers, '멤버 차단'], [discord_js_1.PermissionFlagsBits.KickMembers, '멤버 추방'],
    [discord_js_1.PermissionFlagsBits.ModerateMembers, '멤버 타임아웃'], [discord_js_1.PermissionFlagsBits.ManageMessages, '메시지 관리'], [discord_js_1.PermissionFlagsBits.ViewAuditLog, '감사 로그 보기'],
];
function permText(bits) {
    if (!bits)
        return null;
    const b = BigInt(bits), hit = PERM_LABEL.filter(([p]) => (b & p) === p).map(([, l]) => l);
    return hit.length ? hit.join('·') : '디스코드 권한';
}
const list = (v, what) => {
    if (!Array.isArray(v))
        throw new Error(`${what} 목록을 확인해 주세요.`);
    const out = [...new Set(v.map(String))];
    if (out.length > dashboardAccess_1.MAX_TARGETS)
        throw new Error(`${what}은(는) ${dashboardAccess_1.MAX_TARGETS}개까지 고를 수 있어요.`);
    return out;
};
function rolesOf(guild, v, keep) {
    const ids = list(v, '역할');
    if (ids.includes(guild.id))
        throw new Error('@everyone에게는 권한을 맡길 수 없어요.');
    for (const id of ids)
        if (!guild.roles.cache.has(id) && !keep.includes(id))
            throw new Error('서버에 없는 역할이 있어요. 새로고침한 뒤 다시 해 주세요.');
    return ids.filter(id => guild.roles.cache.has(id));
}
function usersOf(v) {
    const ids = list(v, '멤버');
    if (ids.some(id => !/^\d{5,25}$/.test(id)))
        throw new Error('멤버를 다시 골라 주세요.');
    return ids;
}
const object = (v, what) => { if (!v || typeof v !== 'object' || Array.isArray(v))
    throw new Error(`${what} 형식을 확인해 주세요.`); return Object.entries(v); };
function applyPatch(guild, patch) {
    const a = (0, dashboardAccess_1.guildAccess)(guild.id);
    if (patch.managerRoleIds !== undefined)
        a.managerRoleIds = rolesOf(guild, patch.managerRoleIds, a.managerRoleIds);
    if (patch.categories !== undefined)
        for (const [id, r] of object(patch.categories, '기능 묶음')) {
            const def = (0, permCategories_1.permCategory)(id);
            if (!def || !r)
                throw new Error('그런 기능 묶음이 없어요.');
            const cur = a.categories[id] ?? { roles: [], users: [] };
            if (r.min !== undefined && r.min !== null && r.min !== 'manager' && r.min !== 'admin')
                throw new Error('등급을 골라 주세요.');
            const min = r.min === undefined ? cur.min : r.min ?? undefined;
            a.categories[id] = { ...(min ? { min: min } : {}), roles: r.roles === undefined ? cur.roles : rolesOf(guild, r.roles, cur.roles), users: r.users === undefined ? cur.users : usersOf(r.users) };
        }
    if (patch.commands !== undefined)
        for (const [name, c] of object(patch.commands, '명령어')) {
            if (!(0, commandCatalog_1.commandInfo)(name) || !c)
                throw new Error('그런 명령어가 없어요.');
            if (name === '권한')
                throw new Error('/권한 명령어는 늘 어드민만 쓸 수 있어요.');
            if (c.tier !== undefined) {
                if (!['default', 'manager', 'admin'].includes(c.tier))
                    throw new Error('등급을 골라 주세요.');
                if (c.tier === 'default')
                    delete a.commands[name];
                else
                    a.commands[name] = c.tier;
            }
            if (c.roles !== undefined)
                a.commandRoles[name] = rolesOf(guild, c.roles, a.commandRoles[name] || []);
        }
    if (patch.showOpened !== undefined) {
        if (typeof patch.showOpened !== 'boolean')
            throw new Error('설정 값을 확인해 주세요.');
        a.showOpened = patch.showOpened;
    }
    return (0, dashboardAccess_1.tidyAccess)(a);
}
const TIER_TEXT = { default: '기본', manager: '매니저부터', admin: '어드민만' };
function describeChange(before, after, role, user) {
    const out = [], diff = (a = [], b = []) => ({ add: b.filter(x => !a.includes(x)), del: a.filter(x => !b.includes(x)) });
    const m = diff(before.managerRoleIds, after.managerRoleIds);
    for (const r of m.add)
        out.push(`${role(r)}: 매니저로 지정`);
    for (const r of m.del)
        out.push(`${role(r)}: 매니저에서 뺌`);
    const who = new Map();
    const put = (name, k, label) => { const w = who.get(name) ?? { add: [], del: [] }; w[k].push(label); who.set(name, w); };
    for (const c of permCategories_1.PERM_CATEGORIES) {
        const b = before.categories[c.id], a = after.categories[c.id], r = diff(b?.roles, a?.roles), u = diff(b?.users, a?.users);
        for (const x of r.add)
            put(role(x), 'add', c.label);
        for (const x of r.del)
            put(role(x), 'del', c.label);
        for (const x of u.add)
            put(user(x), 'add', c.label);
        for (const x of u.del)
            put(user(x), 'del', c.label);
        const bm = b?.min ?? c.base, am = a?.min ?? c.base;
        if (bm !== am)
            out.push(`${c.label}: ${TIER_TEXT[am]}`);
    }
    for (const [name, w] of who) {
        if (w.add.length)
            out.push(`${name}: ${w.add.join(', ')} 맡김`);
        if (w.del.length)
            out.push(`${name}: ${w.del.join(', ')} 뺌`);
    }
    for (const name of new Set([...Object.keys(before.commands), ...Object.keys(after.commands)])) {
        const b = before.commands[name] ?? 'default', a = after.commands[name] ?? 'default';
        if (a !== b)
            out.push(`/${name}: ${TIER_TEXT[a]}`);
    }
    for (const name of new Set([...Object.keys(before.commandRoles), ...Object.keys(after.commandRoles)])) {
        const d = diff(before.commandRoles[name], after.commandRoles[name]);
        if (d.add.length)
            out.push(`/${name}: ${d.add.map(role).join(', ')} 추가`);
        if (d.del.length)
            out.push(`/${name}: ${d.del.map(role).join(', ')} 뺌`);
    }
    if (before.showOpened !== after.showOpened)
        out.push(after.showOpened ? '맡긴 명령어를 디스코드 목록에 보이게 함' : '맡긴 명령어를 디스코드 목록에서 숨김');
    return out;
}
const roleNamer = (guild) => (id) => '@' + (guild.roles.cache.get(id)?.name ?? '지워진 역할');
exports.roleNamer = roleNamer;
const userNamer = (guild) => (id) => guild.members.cache.get(id)?.displayName ?? `멤버 ${id.slice(-4)}`;
exports.userNamer = userNamer;
function changeAccess(guild, patch, by, via) {
    const before = (0, dashboardAccess_1.guildAccess)(guild.id), next = applyPatch(guild, patch), lines = describeChange((0, dashboardAccess_1.tidyAccess)(before), next, (0, exports.roleNamer)(guild), (0, exports.userNamer)(guild));
    if (lines.length)
        (0, dashboardAccess_1.saveAccess)(guild.id, next, { by, via, lines });
    return lines;
}
function undoLast(guild) {
    const h = (0, dashboardAccess_1.undoAccess)(guild.id);
    if (!h)
        throw new Error('되돌릴 변경이 없어요.');
    return h.lines;
}
function rolePatch(guild, roleId, cats, manager) {
    const a = (0, dashboardAccess_1.guildAccess)(guild.id), want = new Set(cats), categories = {};
    for (const c of permCategories_1.PERM_CATEGORIES) {
        const cur = a.categories[c.id]?.roles ?? [], has = cur.includes(roleId);
        if (want.has(c.id) !== has)
            categories[c.id] = { roles: has ? cur.filter(r => r !== roleId) : [...cur, roleId] };
    }
    return { categories, ...(manager === undefined || manager === a.managerRoleIds.includes(roleId) ? {} : { managerRoleIds: manager ? [...a.managerRoleIds, roleId] : a.managerRoleIds.filter(r => r !== roleId) }) };
}
const roleCategories = (guildId, roleId) => permCategories_1.PERM_CATEGORIES.filter(c => (0, dashboardAccess_1.guildAccess)(guildId).categories[c.id]?.roles.includes(roleId)).map(c => c.id);
exports.roleCategories = roleCategories;
function explainMember(m) {
    const a = (0, dashboardAccess_1.guildAccess)(m.guild.id), level = (0, dashboardAccess_1.memberLevel)(m), name = (0, exports.roleNamer)(m.guild);
    const managerRole = a.managerRoleIds.find(r => m.roles.cache.has(r));
    const levelWhy = m.guild.ownerId === m.id ? '서버 주인이에요'
        : m.permissions.has(discord_js_1.PermissionFlagsBits.Administrator) ? "디스코드 '관리자' 권한이 있어요"
            : level === 'admin' ? '봇 관리자로 등록돼 있어요'
                : m.permissions.has(discord_js_1.PermissionFlagsBits.ManageGuild) ? "디스코드 '서버 관리' 권한이 있어요"
                    : managerRole ? `매니저 역할(${name(managerRole)})이 있어요` : '따로 받은 등급이 없어요';
    const cats = permCategories_1.PERM_CATEGORIES.map(c => {
        const rule = a.categories[c.id], via = (rule?.roles ?? []).filter(r => m.roles.cache.has(r)), can = (0, dashboardAccess_1.canManage)(m, c.id, level);
        const why = !can ? ((0, dashboardAccess_1.minLevel)(m.guild.id, c.id) === 'admin' ? '어드민만 할 수 있어요' : '맡은 역할이 없어요')
            : level === 'admin' ? '어드민' : rule?.users.includes(m.id) ? '직접 맡음' : via.length ? via.map(name).join(', ') : '매니저 등급';
        const commands = (0, commandCatalog_1.commandCatalog)().filter(x => x.category === c.id && x.defaultPerm).map(x => {
            const d = (0, dashboardAccess_1.commandDecision)(m, x.name);
            return { name: x.name, ok: d.allow ?? m.permissions.has(BigInt(x.defaultPerm)) };
        });
        return { id: c.id, can, why, direct: !!rule?.users.includes(m.id), granted: (0, dashboardAccess_1.isGranted)(m, c.id), commands };
    });
    return { id: m.id, name: m.displayName, avatar: m.displayAvatarURL({ size: 64 }), level, levelWhy, roles: [...m.roles.cache.values()].filter(r => r.id !== m.guild.id).sort((x, y) => y.position - x.position).map(r => ({ id: r.id, name: r.name, color: r.hexColor })), cats };
}
function accessState(guild) {
    const a = (0, dashboardAccess_1.guildAccess)(guild.id), history = (0, dashboardAccess_1.accessHistory)(guild.id);
    const adminRoles = guild.roles.cache.filter(r => r.id !== guild.id && !r.managed);
    return {
        ...a,
        catalog: permCategories_1.PERM_CATEGORIES, presets: permCategories_1.PERM_PRESETS,
        commandList: (0, commandCatalog_1.commandCatalog)().map(c => ({ ...c, permLabel: permText(c.defaultPerm) })),
        history: history.map(({ before: _before, ...h }) => h),
        roleInfo: Object.fromEntries(adminRoles.map(r => [r.id, {
                level: r.permissions.has(discord_js_1.PermissionFlagsBits.Administrator) ? 'admin' : r.permissions.has(discord_js_1.PermissionFlagsBits.ManageGuild) ? 'manager' : 'user',
                perms: permRoleGuard_1.DANGEROUS.filter(([p]) => (r.permissions.bitfield & p) === p).map(([, l]) => l), members: r.members.size,
            }])),
        userIds: [...new Set([...Object.values(a.categories).flatMap(c => c.users), ...history.map(h => h.by)])],
    };
}
