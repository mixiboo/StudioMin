import { PermissionFlagsBits as P, type Client, type Guild, type GuildMember } from 'discord.js';
import { allGuilds, botFor } from '../bots';
import { guildStore } from '../utils/jsonStore';
import { commandInfo } from './commandCatalog';
import { guildAccess } from './dashboardAccess';
import { db } from './database';
import { isFeatureBlocked } from './maintenance';
import { checkRole, intIn, logOps, managerGuild, type Actor } from './opsShared';
import { permCategory } from './permCategories';
import { verifySettings } from './verification';

// 서버에 들어올 때 줄 권한: 새 멤버(와 봇)에게 줄 역할, 주는 때, 그 역할이 디스코드에서 할 수 있는 일을 정해요.
// 첫 번째 역할은 환영 설정(/환영설정, 환영·퇴장 화면)의 '들어오면 줄 역할'과 같은 값(guilds.json autoRoleId)이에요. 나머지만 여기 저장해요.

export type JoinWhen = 'now' | 'rules' | 'verify' | 'delay';
export const JOIN_WHEN: Record<JoinWhen, string> = { now: '들어오면 바로', rules: '서버 규칙에 동의하면', verify: '입장 인증을 마치면', delay: '시간이 지나면' };
export const JOIN_MAX = 10, DELAY_MAX = 7 * 1440;
interface Waiting { kind: 'rules' | 'delay'; at: number; due?: number }
interface Data { extra: string[]; botRoles?: string[]; when: JoinWhen; delayMinutes: number; waiting: Record<string, Waiting> }
const store = guildStore<Data>('JOIN_ROLES_FILE', 'data/join-roles.json', () => ({ extra: [], when: 'now', delayMinutes: 10, waiting: {} }));

export interface JoinSettings { roles: string[]; botRoles: string[]; when: JoinWhen; delayMinutes: number }
export async function joinSettings(guildId: string): Promise<JoinSettings> {
    const d = store.get(guildId), first = (await db.guild.findUnique({ where: { id: guildId } }))?.autoRoleId;
    // 봇에게 줄 역할을 따로 정하기 전에는 예전처럼 첫 번째 역할을 봇에게도 줘요.
    return { roles: [...new Set([...(first ? [first] : []), ...d.extra])], botRoles: d.botRoles ?? (first ? [first] : []), when: d.when, delayMinutes: d.delayMinutes };
}

/** 새로 들어온 사람은 누구인지 몰라서, 운영 기능이 딸린 역할은 저절로 주지 않아요. 문제가 있으면 이유를 돌려줘요. */
export function joinRoleBlocker(guild: Guild, roleId: string, actor: Actor = { id: '', member: null }): string | null {
    let name: string;
    try { name = checkRole(guild, roleId, actor, true).name; } catch (e) { return (e as Error).message; }
    const a = guildAccess(guild.id);
    if (a.managerRoleIds.includes(roleId)) return `${name} 역할은 매니저 역할이라서 들어올 때 줄 수 없어요.`;
    const cat = Object.entries(a.categories).filter(([, r]) => r.roles.includes(roleId)).map(([id]) => permCategory(id)).find(c => c && (c.bot === 'manager' || c.caution || c.id === 'setup'));
    if (cat) return `${name} 역할에는 '${cat.label}' 기능을 맡겨 둬서 들어올 때 줄 수 없어요.`;
    const cmd = Object.entries(a.commandRoles).find(([n, roles]) => roles.includes(roleId) && commandInfo(n)?.defaultPerm);
    return cmd ? `${name} 역할에는 관리 명령어 /${cmd[0]}를 맡겨 둬서 들어올 때 줄 수 없어요.` : null;
}

export interface JoinPatch { roles?: unknown; botRoles?: unknown; when?: unknown; delayMinutes?: unknown }
export async function saveJoin(g: Guild, patch: JoinPatch, actor: Actor): Promise<JoinSettings> {
    const guild = managerGuild(g), cur = await joinSettings(guild.id);
    const list = (v: unknown, old: string[]) => {
        if (!Array.isArray(v)) throw new Error('역할 목록을 확인해 주세요.');
        const ids = [...new Set(v.map(String))].filter(id => guild.roles.cache.has(id) || !old.includes(id)); // 디스코드에서 지운 역할은 같이 정리해요
        if (ids.length > JOIN_MAX) throw new Error(`역할은 ${JOIN_MAX}개까지 고를 수 있어요.`);
        for (const id of ids) if (!old.includes(id)) { const why = joinRoleBlocker(guild, id, actor); if (why) throw new Error(why); }
        return ids;
    };
    const roles = patch.roles === undefined ? undefined : list(patch.roles, cur.roles), botRoles = patch.botRoles === undefined ? undefined : list(patch.botRoles, cur.botRoles);
    const when = patch.when === undefined ? cur.when : String(patch.when) as JoinWhen;
    if (!Object.prototype.hasOwnProperty.call(JOIN_WHEN, when)) throw new Error('언제 줄지 골라 주세요.');
    const delayMinutes = patch.delayMinutes === undefined ? cur.delayMinutes : intIn(patch.delayMinutes, 1, DELAY_MAX, '기다릴 시간(분)');
    store.update(guild.id, d => {
        Object.assign(d, { when, delayMinutes });
        if (roles) d.extra = roles.slice(1);
        // 역할을 처음 고칠 때 봇 쪽은 지금 값으로 굳혀요. 새로 고른 멤버 역할이 봇에게까지 퍼지지 않게요.
        if (roles || botRoles) d.botRoles = botRoles ?? cur.botRoles;
    });
    if (roles) { const p = { autoRoleId: roles[0] }; await db.guild.upsert({ where: { id: guild.id }, update: p, create: { id: guild.id, ...p } }); }
    return joinSettings(guild.id);
}

// ── 그 역할이 디스코드에서 할 수 있는 일 ──
// 새 멤버에게 열어 줘도 되는 권한만 있어요. 관리 권한과 @everyone 멘션은 일부러 뺐어요.
export const JOIN_PERMS: readonly { id: string; bit: bigint; label: string; desc: string }[] = [
    { id: 'view', bit: P.ViewChannel, label: '채널 보기', desc: '채널 목록과 내용을 봐요' },
    { id: 'history', bit: P.ReadMessageHistory, label: '지난 메시지 보기', desc: '들어오기 전에 올라온 글도 봐요' },
    { id: 'send', bit: P.SendMessages, label: '메시지 보내기', desc: '채널에 글을 써요' },
    { id: 'link', bit: P.EmbedLinks, label: '링크 미리보기', desc: '링크를 올리면 미리보기가 떠요' },
    { id: 'file', bit: P.AttachFiles, label: '사진·파일 올리기', desc: '사진과 파일을 올려요' },
    { id: 'react', bit: P.AddReactions, label: '반응 달기', desc: '메시지에 새 이모지 반응을 달아요' },
    { id: 'emoji', bit: P.UseExternalEmojis, label: '다른 서버 이모지', desc: '다른 서버의 이모지를 써요' },
    { id: 'thread', bit: P.CreatePublicThreads, label: '스레드 만들기', desc: '공개 스레드를 만들어요' },
    { id: 'command', bit: P.UseApplicationCommands, label: '봇 명령어 쓰기', desc: '/ 로 시작하는 명령어를 써요' },
    { id: 'connect', bit: P.Connect, label: '음성채널 들어가기', desc: '음성채널에 들어가요' },
    { id: 'speak', bit: P.Speak, label: '음성채널에서 말하기', desc: '마이크로 말해요' },
    { id: 'stream', bit: P.Stream, label: '화면 공유', desc: '화면 공유와 카메라를 켜요' },
    { id: 'nick', bit: P.ChangeNickname, label: '별명 바꾸기', desc: '이 서버에서 쓰는 내 별명을 바꿔요' },
    { id: 'invite', bit: P.CreateInstantInvite, label: '초대 링크 만들기', desc: '친구를 서버에 초대해요' },
];
/** 처음 만드는 '새 멤버' 역할에 켜 두는 것 */
export const JOIN_PERM_DEFAULT = ['view', 'history', 'send', 'link', 'file', 'react', 'command', 'connect', 'speak', 'nick'];
const held = (bits: { has(p: bigint, admin?: boolean): boolean }) => JOIN_PERMS.filter(p => bits.has(p.bit, false)).map(p => p.id);

function bitsOf(guild: Guild, want: unknown, now = 0n): bigint {
    if (!Array.isArray(want) || want.some(id => !JOIN_PERMS.some(p => p.id === id))) throw new Error('권한을 다시 골라 주세요.');
    const me = guild.members.me;
    if (me && !me.permissions.has(P.ManageRoles)) throw new Error('봇에 역할 관리 권한이 없어요. 디스코드에서 봇 역할에 켜 주세요.');
    let bits = now;
    for (const p of JOIN_PERMS) {
        if (!want.includes(p.id)) { bits &= ~p.bit; continue; }
        if (!(now & p.bit) && me && !me.permissions.has(p.bit)) throw new Error(`봇에게 '${p.label}' 권한이 없어서 켤 수 없어요. 봇 역할에 먼저 켜 주세요.`);
        bits |= p.bit;
    }
    return bits;
}
/** 역할의 디스코드 권한을 바꿔요. 위 표에 없는 권한은 건드리지 않아요. */
export async function setJoinPerms(g: Guild, roleId: unknown, want: unknown, actor: Actor) {
    const guild = managerGuild(g), id = String(roleId ?? ''), s = await joinSettings(guild.id);
    if (!s.roles.includes(id) && !s.botRoles.includes(id)) throw new Error('들어올 때 줄 역할에 먼저 넣어 주세요.');
    const role = checkRole(guild, id, actor), next = bitsOf(guild, want, role.permissions.bitfield);
    if (next !== role.permissions.bitfield) await role.setPermissions(next, `들어올 때 줄 권한 변경 (${actor.id})`).catch(() => { throw new Error('역할 권한을 바꾸지 못했어요. 봇의 역할 관리 권한과 역할 순서를 확인해 주세요.'); });
}
/** 새 역할을 만들어서 바로 '들어올 때 줄 역할'에 넣어요. */
export async function createJoinRole(g: Guild, name: unknown, want: unknown, actor: Actor) {
    const guild = managerGuild(g), n = typeof name === 'string' ? name.trim() : '';
    if (!n || n.length > 100) throw new Error('역할 이름은 1~100자로 적어 주세요.');
    if (guild.roles.cache.some(r => r.name === n)) throw new Error('같은 이름의 역할이 이미 있어요. 목록에서 고르거나 다른 이름을 적어 주세요.');
    const cur = await joinSettings(guild.id);
    if (cur.roles.length >= JOIN_MAX) throw new Error(`역할은 ${JOIN_MAX}개까지 고를 수 있어요.`);
    const role = await guild.roles.create({ name: n, permissions: bitsOf(guild, want), reason: `들어올 때 줄 역할 만들기 (${actor.id})` }).catch(() => { throw new Error('역할을 만들지 못했어요. 봇의 역할 관리 권한을 확인해 주세요.'); });
    await saveJoin(guild, { roles: [...cur.roles, role.id] }, actor);
    return role.id;
}

/** 대시보드 '들어올 때' 탭에 보낼 값 */
export async function joinState(g: Guild) {
    const guild = managerGuild(g), s = await joinSettings(guild.id), v = verifySettings(guild.id);
    const roles = [...guild.roles.cache.values()].filter(r => r.id !== guild.id && !r.managed);
    return {
        ...s, whens: JOIN_WHEN, names: Object.fromEntries(roles.map(r => [r.id, r.name])), max: JOIN_MAX, waiting: Object.keys(store.get(guild.id).waiting).length,
        rulesOn: guild.features.includes('MEMBER_VERIFICATION_GATE_ENABLED'), verifyOn: v.enabled,
        perms: JOIN_PERMS.map(({ bit: _bit, ...p }) => p), permDefault: JOIN_PERM_DEFAULT, everyone: held(guild.roles.everyone.permissions),
        rolePerms: Object.fromEntries(roles.map(r => [r.id, held(r.permissions)])),
        blocked: Object.fromEntries(roles.flatMap(r => { const why = joinRoleBlocker(guild, r.id); return why ? [[r.id, why]] : []; })),
    };
}

// ── 실제로 주기 ──
const warned = new Map<string, number>(); // 같은 문제를 멤버가 들어올 때마다 적지 않게 1시간에 한 번만 남겨요
async function warn(guild: Guild, text: string) {
    const key = `${guild.id}:${text}`;
    if (Date.now() - (warned.get(key) || 0) < 3_600_000) return;
    warned.set(key, Date.now());
    await logOps(guild, 'opsRole', '⚠️ 들어올 때 줄 역할을 주지 못했어요', [{ name: '이유', value: text }]);
}
export async function giveJoinRoles(member: GuildMember): Promise<string[]> {
    const s = await joinSettings(member.guild.id), given: string[] = [];
    // 하나씩 줘요. 여러 개를 한 번에 주면 그사이 다른 기능이 준 역할(미인증 역할 등)이 지워질 수 있어요.
    for (const id of member.user.bot ? s.botRoles : s.roles) {
        if (member.roles.cache.has(id) || !member.guild.roles.cache.has(id)) continue;
        const why = joinRoleBlocker(member.guild, id);
        if (why) { await warn(member.guild, why); continue; }
        try { await member.roles.add(id, '서버에 들어올 때 주는 역할'); given.push(id); }
        catch { await warn(member.guild, `<@&${id}> 역할을 주지 못했어요. 봇의 역할 관리 권한과 역할 순서를 확인해 주세요.`); }
    }
    return given;
}
const wait = (guildId: string, userId: string, w: Waiting | null) => store.update(guildId, d => { if (w) d.waiting[userId] = w; else delete d.waiting[userId]; });
export async function handleJoinRoles(member: GuildMember, now = Date.now()) {
    const s = await joinSettings(member.guild.id);
    if (!member.user.bot && s.roles.length) {
        if (s.when === 'verify' && verifySettings(member.guild.id).enabled) return;
        if (s.when === 'rules' && member.pending) return wait(member.guild.id, member.id, { kind: 'rules', at: now });
        if (s.when === 'delay') return wait(member.guild.id, member.id, { kind: 'delay', at: now, due: now + s.delayMinutes * 60_000 });
    }
    await giveJoinRoles(member);
}
/** 서버 규칙에 동의한 순간 */
export async function handleJoinRules(member: GuildMember) {
    if (member.pending || store.get(member.guild.id).waiting[member.id]?.kind !== 'rules') return;
    wait(member.guild.id, member.id, null);
    await giveJoinRoles(member);
}
/** 입장 인증을 마친 순간(verification.ts가 불러요) */
export async function handleJoinVerified(member: GuildMember) {
    if ((await joinSettings(member.guild.id)).when === 'verify') await giveJoinRoles(member);
}
/** 기다리던 멤버를 확인해요. 봇이 꺼져 있던 동안 시간이 지났거나 규칙에 동의한 사람도 여기서 받아요. */
export async function sweepJoinRoles(guild: Guild, now = Date.now()) {
    let done = 0;
    for (const [id, w] of Object.entries(store.get(guild.id).waiting)) {
        if (w.kind === 'delay' && (w.due ?? 0) > now) continue;
        if (w.kind === 'rules' && now - w.at > 30 * 86_400_000) { wait(guild.id, id, null); continue; }
        let m: GuildMember;
        try { m = await guild.members.fetch(id); }
        catch (e) { if ([10007, 10013].includes((e as { code?: number }).code ?? 0)) wait(guild.id, id, null); continue; } // 나간 사람은 지우고, 다른 오류면 다음에 다시 봐요
        if (w.kind === 'rules' && m.pending) continue;
        wait(guild.id, id, null);
        await giveJoinRoles(m); done++;
    }
    return done;
}
export function startJoinRoles(client: Client) {
    let busy = false;
    setInterval(async () => {
        if (busy || isFeatureBlocked('manager', 'welcome')) return;
        busy = true;
        try {
            for (const g of allGuilds(client)) if (Object.keys(store.get(g.id).waiting).length) await sweepJoinRoles(botFor('manager', g.id, client).guilds.cache.get(g.id) ?? managerGuild(g)).catch(() => console.error('들어올 때 줄 역할 처리 실패'));
        } finally { busy = false; }
    }, 60_000).unref();
}
