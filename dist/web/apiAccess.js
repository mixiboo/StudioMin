"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.accessAdminActions = exports.accessActions = void 0;
const joinRoles_1 = require("../services/joinRoles");
const permAdmin_1 = require("../services/permAdmin");
exports.accessActions = {
    'access.save': async (c) => {
        const p = c.b.patch;
        if (!p || typeof p !== 'object' || Array.isArray(p))
            throw new Error('바꿀 내용을 확인해 주세요.');
        const ids = [...new Set(Object.values(p.categories ?? {}).flatMap(r => Array.isArray(r?.users) ? r.users.map(String) : []))].filter(id => /^\d{5,25}$/.test(id) && !c.guild.members.cache.has(id)).slice(0, 100);
        if (ids.length)
            await c.guild.members.fetch({ user: ids }).catch(() => null);
        const lines = (0, permAdmin_1.changeAccess)(c.guild, p, c.userId, 'web');
        return { lines };
    },
    'access.undo': c => ({ lines: (0, permAdmin_1.undoLast)(c.guild) }),
    'access.join.save': c => (0, joinRoles_1.saveJoin)(c.guild, { roles: c.b.roles, botRoles: c.b.botRoles, when: c.b.when, delayMinutes: c.b.delayMinutes }, { id: c.userId, member: c.member }),
    'access.join.perms': c => (0, joinRoles_1.setJoinPerms)(c.guild, c.b.roleId, c.b.perms, { id: c.userId, member: c.member }),
    'access.join.create': async (c) => ({ id: await (0, joinRoles_1.createJoinRole)(c.guild, c.b.name, c.b.perms, { id: c.userId, member: c.member }) }),
    'access.check.info': async (c) => {
        const id = String(c.b.userId || '');
        const m = /^\d{5,25}$/.test(id) ? await c.guild.members.fetch(id).catch(() => null) : null;
        if (!m)
            throw new Error('서버에서 그 멤버를 찾지 못했어요.');
        return (0, permAdmin_1.explainMember)(m);
    },
};
exports.accessAdminActions = Object.keys(exports.accessActions);
