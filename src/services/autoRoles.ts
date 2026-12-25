import { whyFailed } from '../utils/botPerms';
import { PermissionFlagsBits, type Client, type Guild, type GuildMember } from 'discord.js';
import { allGuilds, botFor } from '../bots';
import { guildStore, shortId } from '../utils/jsonStore';
import { isFeatureBlocked } from './maintenance';
import { userStats } from './levels';
import { checkRole, intIn, logOps, managerGuild, type Actor } from './opsShared';

// 자동 역할: ① 조건(서버에 있은 날·채팅·음성·레벨)을 채운 멤버에게 역할을 주고 ② 기간제 역할은 시간이 지나면 거둬요.
// 채팅·음성 기록은 레벨 기능이 세는 숫자(전체 누적)를 같이 써요.

export interface RoleRule {
    id: string; roleId: string; enabled: boolean;
    minDays: number; minMessages: number; minVoiceMinutes: number; minLevel: number;
    keepDays: number;                    // 주고 나서 며칠 뒤에 거둘지. 0이면 계속 둬요.
    granted: Record<string, number>;     // 준 사람 → 준 시각. 한 번 준 사람에게는 다시 주지 않아요(관리자가 뺀 역할이 되살아나지 않게).
}
export interface TempRole { id: string; userId: string; roleId: string; until: number; by: string; at: number; retryAt?: number; error?: string }
type Data = { rules: RoleRule[]; temps: TempRole[] };
const store = guildStore<Data>('AUTO_ROLES_FILE', 'data/auto-roles.json', () => ({ rules: [], temps: [] }));
export const RULE_MAX = 20, TEMP_MAX = 500, YEAR = 366 * 86_400_000;

export const roleRules = (guildId: string) => store.get(guildId).rules;
export const tempRoles = (guildId: string) => [...store.get(guildId).temps].sort((a, b) => a.until - b.until);

export type RuleInput = { roleId?: unknown; minDays?: unknown; minMessages?: unknown; minVoiceMinutes?: unknown; minLevel?: unknown; keepDays?: unknown };
function parseRule(guild: Guild, input: RuleInput, actor: Actor): Omit<RoleRule, 'id' | 'enabled' | 'granted'> {
    const r = {
        roleId: checkRole(guild, input.roleId, actor, true).id,
        minDays: intIn(input.minDays ?? 0, 0, 3650, '서버에 있은 날'), minMessages: intIn(input.minMessages ?? 0, 0, 1_000_000, '채팅 횟수'),
        minVoiceMinutes: intIn(input.minVoiceMinutes ?? 0, 0, 1_000_000, '음성 시간(분)'), minLevel: intIn(input.minLevel ?? 0, 0, 1000, '레벨'), keepDays: intIn(input.keepDays ?? 0, 0, 365, '유지 기간(일)'),
    };
    if (!r.minDays && !r.minMessages && !r.minVoiceMinutes && !r.minLevel) throw new Error('조건을 하나 이상 넣어주세요.');
    return r;
}
export function addRule(guild: Guild, input: RuleInput, actor: Actor): RoleRule {
    const rule: RoleRule = { id: shortId(), enabled: true, granted: {}, ...parseRule(guild, input, actor) };
    store.update(guild.id, d => {
        if (d.rules.length >= RULE_MAX) throw new Error(`자동 역할은 ${RULE_MAX}개까지 만들 수 있어요.`);
        if (d.rules.some(r => r.roleId === rule.roleId)) throw new Error('그 역할은 이미 자동 역할에 있어요. 지운 뒤 다시 만들어 주세요.');
        d.rules.push(rule);
    });
    return rule;
}
export function removeRule(guildId: string, id: string) { store.update(guildId, d => { const n = d.rules.findIndex(r => r.id === id); if (n < 0) throw new Error('자동 역할을 찾지 못했어요.'); d.rules.splice(n, 1); }); }
export function toggleRule(guildId: string, id: string, on: boolean) { store.update(guildId, d => { const r = d.rules.find(x => x.id === id); if (!r) throw new Error('자동 역할을 찾지 못했어요.'); r.enabled = on; }); }

type Conditions = Pick<RoleRule, 'minDays' | 'minMessages' | 'minVoiceMinutes' | 'minLevel'>;
export function meetsRule(r: Conditions, s: { joinedAt: number | null; messages: number; voiceMinutes: number; level: number }, now = Date.now()) {
    if (r.minDays && (!s.joinedAt || now - s.joinedAt < r.minDays * 86_400_000)) return false;
    return s.messages >= r.minMessages && s.voiceMinutes >= r.minVoiceMinutes && s.level >= r.minLevel;
}
export function ruleText(r: Conditions & { keepDays: number }) {
    return [r.minDays && `서버에 ${r.minDays}일 이상`, r.minMessages && `채팅 ${r.minMessages}회 이상`, r.minVoiceMinutes && `음성 ${r.minVoiceMinutes}분 이상`, r.minLevel && `레벨 ${r.minLevel} 이상`].filter(Boolean).join(' · ') + (r.keepDays ? ` → ${r.keepDays}일 동안` : '');
}
/** 전에 준 적이 있으면 다시 주지 않아요. 단, 나갔다 다시 들어온 사람은 새로 봐요. */
const alreadyGiven = (r: RoleRule, m: GuildMember) => { const at = r.granted[m.id]; return !!at && !(m.joinedTimestamp && m.joinedTimestamp > at); };
const eligible = (r: Conditions & { roleId: string }, m: GuildMember, now: number) => !m.user.bot && !m.roles.cache.has(r.roleId) && meetsRule(r, { joinedAt: m.joinedTimestamp, ...userStats(m.guild.id, m.id) }, now);
async function allMembers(guild: Guild) {
    if (guild.members.cache.size < guild.memberCount) await guild.members.fetch().catch(() => null);
    return guild.members.cache;
}
/** 저장하기 전에, 지금 바로 받게 될 멤버가 몇 명인지 세요. */
export async function previewRule(guild: Guild, input: RuleInput, actor: Actor) {
    const rule = parseRule(guild, input, actor), now = Date.now();
    const hit = [...(await allMembers(guild)).values()].filter(m => eligible(rule, m, now));
    return { count: hit.length, names: hit.slice(0, 8).map(m => m.displayName), text: ruleText(rule) };
}

/** 기간제 역할을 줘요. 이미 그 역할이 있으면 만료 시각만 붙여요. */
export async function giveTempRole(guild: Guild, userId: string, roleId: unknown, durationMs: number, actor: Actor, now = Date.now()) {
    const role = checkRole(guild, roleId, actor);
    if (!Number.isFinite(durationMs) || durationMs < 60_000 || durationMs > YEAR) throw new Error('기간은 1분~1년으로 입력해주세요. 예: 7일, 12시간');
    const m = await guild.members.fetch(userId).catch(() => null);
    if (!m) throw new Error('서버에 없는 멤버예요.');
    if (m.user.bot) throw new Error('봇에게는 줄 수 없어요.');
    const had = m.roles.cache.has(role.id);
    const temp: TempRole = { id: shortId(), userId, roleId: role.id, until: now + Math.round(durationMs), by: actor.id, at: now };
    // 먼저 저장해야, 역할만 주고 만료 기록을 놓치는 일이 없어요.
    const old = store.get(guild.id).temps.find(t => t.userId === userId && t.roleId === role.id);
    putTemp(guild.id, temp);
    if (!had) {
        try { await m.roles.add(role, `기간제 역할 (${actor.id})`); }
        catch { store.update(guild.id, d => { d.temps = d.temps.filter(t => t.id !== temp.id); if (old) d.temps.push(old); }); throw new Error('역할을 주지 못했어요. 봇의 역할 관리 권한과 역할 순서를 확인해주세요.'); }
    }
    await logOps(guild, 'opsRole', '⏱️ 기간제 역할', [{ name: '대상', value: `<@${userId}>`, inline: true }, { name: '역할', value: `<@&${role.id}>`, inline: true }, { name: '끝나는 시각', value: `<t:${Math.floor(temp.until / 1000)}:f>`, inline: true }, { name: '처리자', value: `<@${actor.id}>`, inline: true }]);
    return { temp, had };
}
function putTemp(guildId: string, temp: TempRole) {
    store.update(guildId, d => {
        d.temps = d.temps.filter(t => !(t.userId === temp.userId && t.roleId === temp.roleId));
        if (d.temps.length >= TEMP_MAX) throw new Error(`기간제 역할은 서버마다 ${TEMP_MAX}개까지 둘 수 있어요.`);
        d.temps.push(temp);
    });
}
/** 만료 기록을 없애요. takeRole이면 역할도 지금 거두고, 아니면 역할을 계속 갖게 돼요. */
export async function endTempRole(guild: Guild, id: string, takeRole: boolean, actor: Actor) {
    const t = store.get(guild.id).temps.find(x => x.id === id);
    if (!t) throw new Error('기간제 역할을 찾지 못했어요. 이미 끝났을 수 있어요.');
    if (takeRole) { if (guild.roles.cache.has(t.roleId)) checkRole(guild, t.roleId, actor); await takeBack(guild, t, '기간제 역할 회수'); }
    store.update(guild.id, d => { d.temps = d.temps.filter(x => x.id !== id); });
}
async function takeBack(guild: Guild, t: TempRole, reason: string) {
    if (!guild.roles.cache.has(t.roleId)) return;
    let m: GuildMember;
    try { m = await guild.members.fetch({ user: t.userId, force: true }); }
    catch (e) { if ((e as { code?: number }).code === 10007 || (e as { code?: number }).code === 10013) return; throw new Error('멤버 정보를 불러오지 못했어요.'); } // 나간 사람
    if (!m.roles.cache.has(t.roleId)) return;
    try { await m.roles.remove(t.roleId, reason); } catch { throw new Error('역할을 거두지 못했어요. 봇의 역할 관리 권한과 역할 순서를 확인해주세요.'); }
}

/** 시간이 지난 기간제 역할을 거둬요. 실패하면 1시간 뒤에 다시 하고, 대시보드에 이유를 보여 줘요. */
export async function expireTempRoles(guild: Guild, now = Date.now()) {
    let done = 0;
    for (const t of store.get(guild.id).temps.filter(x => x.until <= now && (x.retryAt || 0) <= now)) {
        try {
            await takeBack(guild, t, '기간제 역할 만료');
            store.update(guild.id, d => { d.temps = d.temps.filter(x => x.id !== t.id); });
            done++;
            await logOps(guild, 'opsRole', '⌛ 기간제 역할 만료', [{ name: '대상', value: `<@${t.userId}>`, inline: true }, { name: '역할', value: `<@&${t.roleId}>`, inline: true }]);
        } catch (e) {
            const error = whyFailed(e, '역할을 거두지 못했어요.');
            store.update(guild.id, d => { const x = d.temps.find(y => y.id === t.id); if (x) { x.retryAt = now + 3_600_000; x.error = error; } });
        }
    }
    return done;
}

const GIVE_PER_RUN = 50; // 한 번에 너무 많이 주면 디스코드가 막아서, 나머지는 다음 차례에 줘요.
const running = new Set<string>();
/** 조건을 채운 멤버에게 역할을 줘요. */
export async function runRules(guild: Guild, now = Date.now()) {
    const out = { given: 0, failed: 0, more: false };
    const rules = roleRules(guild.id).filter(r => r.enabled);
    if (!rules.length || running.has(guild.id)) return out;
    if (!guild.members.me?.permissions.has(PermissionFlagsBits.ManageRoles)) return out;
    running.add(guild.id);
    try {
        const members = await allMembers(guild), top = guild.members.me.roles.highest.position;
        for (const rule of rules) {
            const role = guild.roles.cache.get(rule.roleId);
            if (!role || role.position >= top) continue;
            const names: string[] = [];
            for (const m of members.values()) {
                if (alreadyGiven(rule, m) || !eligible(rule, m, now)) continue;
                if (out.given + out.failed >= GIVE_PER_RUN) { out.more = true; break; }
                try {
                    if (rule.keepDays) putTemp(guild.id, { id: shortId(), userId: m.id, roleId: role.id, until: now + rule.keepDays * 86_400_000, by: 'auto', at: now });
                    await m.roles.add(role, `자동 역할: ${ruleText(rule)}`.slice(0, 400));
                    store.update(guild.id, d => { const r = d.rules.find(x => x.id === rule.id); if (r) r.granted[m.id] = now; });
                    out.given++; names.push(`<@${m.id}>`);
                } catch {
                    out.failed++;
                    if (rule.keepDays) store.update(guild.id, d => { d.temps = d.temps.filter(t => !(t.userId === m.id && t.roleId === role.id && t.by === 'auto')); });
                }
            }
            if (names.length) await logOps(guild, 'opsRole', '🎖️ 자동 역할', [{ name: '역할', value: `<@&${role.id}>`, inline: true }, { name: '조건', value: ruleText(rule), inline: true }, { name: `받은 멤버 ${names.length}명`, value: names.slice(0, 30).join(' ') + (names.length > 30 ? ` 외 ${names.length - 30}명` : '') }]);
        }
    } finally { running.delete(guild.id); }
    return out;
}

export function startAutoRoles(client: Client) {
    const each = async (fn: (g: Guild) => Promise<unknown>) => {
        if (isFeatureBlocked('manager', 'welcome')) return; // 점검이 끝나면 밀린 것부터 처리해요
        for (const g of allGuilds(client)) {
            const d = store.get(g.id); if (!d.rules.length && !d.temps.length) continue;
            try { await fn(botFor('manager', g.id, client).guilds.cache.get(g.id) ?? managerGuild(g)); } catch { console.error('자동 역할 처리 실패'); }
        }
    };
    const a = setInterval(() => { void each(g => expireTempRoles(g)); }, 60_000); a.unref();
    const b = setInterval(() => { void each(g => runRules(g)); }, 10 * 60_000); b.unref();
}
