import type { Guild, GuildMember } from 'discord.js';
import { createJoinRole, saveJoin, setJoinPerms } from '../services/joinRoles';
import { changeAccess, explainMember, undoLast, type AccessPatch } from '../services/permAdmin';

// 대시보드 권한 관리 화면의 작업. 모두 어드민만 할 수 있어요(webPanel.ts가 access.* 를 어드민으로 막아요).

type Ctx = { guild: Guild; member: GuildMember | null; userId: string; b: any };

export const accessActions: Record<string, (c: Ctx) => Promise<unknown> | unknown> = {
    'access.save': async c => {
        const p = c.b.patch;
        if (!p || typeof p !== 'object' || Array.isArray(p)) throw new Error('바꿀 내용을 확인해 주세요.');
        // 기록에 이름을 남기려고, 새로 맡기는 멤버를 미리 불러와요. 서버에 없는 사람은 맡길 수 없어요.
        const ids = [...new Set(Object.values((p as AccessPatch).categories ?? {}).flatMap(r => Array.isArray(r?.users) ? r.users.map(String) : []))].filter(id => /^\d{5,25}$/.test(id) && !c.guild.members.cache.has(id)).slice(0, 100);
        if (ids.length) await c.guild.members.fetch({ user: ids }).catch(() => null);
        const lines = changeAccess(c.guild, p as AccessPatch, c.userId, 'web');
        return { lines };
    },
    'access.undo': c => ({ lines: undoLast(c.guild) }),
    // 들어올 때 줄 권한
    'access.join.save': c => saveJoin(c.guild, { roles: c.b.roles, botRoles: c.b.botRoles, when: c.b.when, delayMinutes: c.b.delayMinutes }, { id: c.userId, member: c.member }),
    'access.join.perms': c => setJoinPerms(c.guild, c.b.roleId, c.b.perms, { id: c.userId, member: c.member }),
    'access.join.create': async c => ({ id: await createJoinRole(c.guild, c.b.name, c.b.perms, { id: c.userId, member: c.member }) }),
    'access.check.info': async c => {
        const id = String(c.b.userId || '');
        const m = /^\d{5,25}$/.test(id) ? await c.guild.members.fetch(id).catch(() => null) : null;
        if (!m) throw new Error('서버에서 그 멤버를 찾지 못했어요.');
        return explainMember(m);
    },
};
export const accessAdminActions = Object.keys(accessActions);
