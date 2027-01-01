import { settingChanged } from '../utils/settingWatch';
import { whyFailed } from '../utils/botPerms';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, GuildVerificationLevel, PermissionFlagsBits, type Client, type Guild, type GuildMember, type Interaction } from 'discord.js';
import { guildFor } from '../bots';
import { guildStore } from '../utils/jsonStore';
import { withDashboard } from '../utils/dashboardLink';
import { ensureStaffChannel, isStaff, logOps, managerGuild, textChannelOf } from './opsShared';

// 레이드 방어: 짧은 시간에 가입이 몰리면 서버를 잠가요(초대 멈춤 + 보안 수준 올리기). 정한 시간이 지나면 원래대로 돌려놓아요.
// 잠금 상태는 파일에 남겨서 봇이 재시작해도 제때 풀려요.

export type NewcomerAction = 'none' | 'timeout' | 'kick';
export const NEWCOMER_LABELS: Record<NewcomerAction, string> = { none: '그대로 두기', timeout: '1시간 타임아웃', kick: '추방' };
export interface RaidSettings {
    enabled: boolean; joinCount: number; seconds: number; lockMinutes: number;
    pauseInvites: boolean; raiseVerification: boolean; newcomers: NewcomerAction; newAccountDays: number;
    channelId?: string; pingRoleId?: string;
}
export interface RaidLock { at: number; until: number; by: string; joins: number; handled: number; failed: number; invitesPaused: boolean; oldVerification?: GuildVerificationLevel; problems: string[] }
export interface RaidRecord { at: number; endedAt: number; by: string; endedBy: string; joins: number; handled: number }
type Data = { settings: Partial<RaidSettings>; lock?: RaidLock; history: RaidRecord[] };
const store = guildStore<Data>('RAID_FILE', 'data/raid-guard.json', () => ({ settings: {}, history: [] }));

export const raidSettings = (guildId: string): RaidSettings => ({ enabled: false, joinCount: 10, seconds: 30, lockMinutes: 15, pauseInvites: true, raiseVerification: true, newcomers: 'none', newAccountDays: 0, ...store.get(guildId).settings });
export const raidLock = (guildId: string) => store.get(guildId).lock;
export const raidHistory = (guildId: string) => [...store.get(guildId).history].reverse();
export function setRaidSettings(guildId: string, patch: Partial<RaidSettings>) {
    const n = { ...raidSettings(guildId), ...patch };
    const int = (v: number, lo: number, hi: number, what: string) => { if (!Number.isInteger(v) || v < lo || v > hi) throw new Error(`${what}은(는) ${lo}~${hi} 사이의 정수로 입력해주세요.`); };
    int(n.joinCount, 3, 100, '가입 인원'); int(n.seconds, 5, 600, '시간(초)'); int(n.lockMinutes, 1, 1440, '잠금 시간(분)'); int(n.newAccountDays, 0, 365, '새 계정 기준(일)');
    if (!Object.keys(NEWCOMER_LABELS).includes(n.newcomers)) throw new Error('몰려온 멤버를 어떻게 할지 골라주세요.');
    if (n.enabled && !n.pauseInvites && !n.raiseVerification && n.newcomers === 'none') throw new Error('초대 멈추기, 보안 수준 올리기, 몰려온 멤버 처리 중 하나는 켜 주세요.');
    const before = raidSettings(guildId); store.update(guildId, d => { d.settings = n; }); settingChanged('raid', guildId, before, n);
    return n;
}
export async function saveRaidSettings(guild: Guild, patch: Partial<RaidSettings>) {
    let made = false;
    const n = { ...raidSettings(guild.id), ...patch };
    if (n.enabled && !textChannelOf(guild, n.channelId)) { const r = await ensureStaffChannel(guild, '🛡️보안알림', '레이드 방어 알림이 올라와요.', 'safety'); n.channelId = r.id; made = r.made; }
    return { settings: setRaidSettings(guild.id, n), made };
}

// 최근 가입 기록(메모리). 잠글 때 이 사람들이 '몰려온 멤버'예요.
const recent = new Map<string, { id: string; at: number }[]>();
/** 가입을 기록하고, 기준을 넘었으면 몰려온 멤버 ID를 돌려줘요. now는 테스트용이에요. */
export function trackJoin(guildId: string, userId: string, now = Date.now()): string[] | null {
    const s = raidSettings(guildId);
    const list = (recent.get(guildId) || []).filter(x => x.at > now - s.seconds * 1000 && x.id !== userId);
    list.push({ id: userId, at: now });
    recent.set(guildId, list);
    return list.length >= s.joinCount ? list.map(x => x.id) : null;
}

/** 잠금 중에 들어온 멤버 한 명을 설정대로 처리해요. */
async function handleNewcomer(guild: Guild, m: GuildMember, s: RaidSettings): Promise<'skip' | 'ok' | 'fail'> {
    if (s.newcomers === 'none' || m.user.bot) return 'skip';
    if (s.newAccountDays > 0 && Date.now() - m.user.createdTimestamp > s.newAccountDays * 86_400_000) return 'skip';
    try { if (s.newcomers === 'kick') await m.kick('레이드 방어'); else await m.timeout(3_600_000, '레이드 방어'); return 'ok'; } catch { return 'fail'; }
}
const working = new Set<string>();

/** 서버를 잠가요. 이미 잠겨 있으면 오류를 내요. */
export async function lockGuild(guild: Guild, by: string, joinIds: string[] = [], minutes?: number): Promise<RaidLock> {
    guild = managerGuild(guild);
    if (raidLock(guild.id) || working.has(guild.id)) throw new Error('이미 잠겨 있어요.');
    working.add(guild.id);
    try {
        const s = raidSettings(guild.id), now = Date.now(), mins = minutes ?? s.lockMinutes;
        if (!Number.isInteger(mins) || mins < 1 || mins > 1440) throw new Error('잠금 시간은 1~1440분으로 입력해주세요.');
        // 사람이 직접 잠글 때는 설정과 상관없이 적어도 초대는 멈춰요.
        const pause = s.pauseInvites || (by !== 'auto' && !s.raiseVerification);
        const lock: RaidLock = { at: now, until: now + mins * 60_000, by, joins: joinIds.length, handled: 0, failed: 0, invitesPaused: false, problems: [] };
        const alreadyPaused = guild.features.includes('INVITES_DISABLED');
        const oldLevel = guild.verificationLevel;
        // 바꾸기 전에 되돌릴 값을 먼저 저장해요. 도중에 꺼져도 풀 수 있어요.
        if (pause && !alreadyPaused) lock.invitesPaused = true;
        if (s.raiseVerification && oldLevel < GuildVerificationLevel.High) lock.oldVerification = oldLevel;
        store.update(guild.id, d => { d.lock = { ...lock }; });
        if (lock.invitesPaused) await guild.disableInvites(true).catch(() => { lock.invitesPaused = false; lock.problems.push('초대를 멈추지 못했어요(서버 관리 권한 필요).'); });
        if (lock.oldVerification !== undefined) await guild.setVerificationLevel(GuildVerificationLevel.High, '레이드 방어').catch(() => { delete lock.oldVerification; lock.problems.push('보안 수준을 올리지 못했어요(서버 관리 권한 필요).'); });
        for (const id of joinIds) {
            const m = guild.members.cache.get(id); if (!m) continue;
            const r = await handleNewcomer(guild, m, s); if (r === 'ok') lock.handled++; else if (r === 'fail') lock.failed++;
        }
        if (lock.failed) lock.problems.push(`몰려온 멤버 ${lock.failed}명을 처리하지 못했어요. 봇 권한과 역할 순서를 확인해주세요.`);
        // 잠그는 동안 더 들어온 사람 수는 handleRaidJoin이 파일에 더하고 있어서, 여기서는 합쳐요.
        store.update(guild.id, d => { if (d.lock) d.lock = { ...lock, joins: d.lock.joins, handled: d.lock.handled + lock.handled, failed: d.lock.failed + lock.failed, until: Math.max(d.lock.until, lock.until) }; });
        recent.delete(guild.id);
        await announceLock(guild);
        await logOps(guild, 'opsRaid', '🛡️ 서버 잠금', [{ name: '이유', value: by === 'auto' ? `${s.seconds}초 안에 ${joinIds.length}명 가입` : `<@${by}> 님이 직접 잠금`, inline: true }, { name: '풀리는 시각', value: `<t:${Math.floor(lock.until / 1000)}:R>`, inline: true }]);
        return raidLock(guild.id) ?? lock;
    } finally { working.delete(guild.id); }
}
async function announceLock(guild: Guild) {
    const s = raidSettings(guild.id), l = raidLock(guild.id), ch = textChannelOf(guild, s.channelId);
    if (!l || !ch) return;
    const done = [l.invitesPaused && '초대 링크를 멈췄어요', l.oldVerification !== undefined && '서버 보안 수준을 높음으로 올렸어요', l.handled && `몰려온 멤버 ${l.handled}명을 ${NEWCOMER_LABELS[s.newcomers]} 처리했어요`].filter(Boolean) as string[];
    const e = new EmbedBuilder().setColor(0xF29A9A).setTitle('🛡️ 레이드 방어: 서버를 잠갔어요')
        .setDescription((l.by === 'auto' ? `${s.seconds}초 안에 **${l.joins}명**이 가입했어요.` : `<@${l.by}> 님이 직접 잠갔어요.`) + `\n${done.map(x => `• ${x}`).join('\n') || '• 바꾼 설정이 없어요(이미 잠긴 설정이었어요)'}${l.problems.length ? `\n⚠️ ${l.problems.join('\n⚠️ ')}` : ''}\n<t:${Math.floor(l.until / 1000)}:R>에 자동으로 풀려요.`).setTimestamp(l.at);
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setCustomId('raid:unlock').setLabel('지금 풀기').setStyle(ButtonStyle.Success));
    await ch.send({ embeds: [e], components: withDashboard([row], 'raid', guild.id), ...(s.pingRoleId ? { content: `<@&${s.pingRoleId}>`, allowedMentions: { roles: [s.pingRoleId] } } : {}) }).catch(() => console.error('레이드 알림 전송 실패'));
}

/** 잠금을 풀고 바꾼 설정만 원래대로 돌려놓아요. 되돌리지 못하면 잠금 기록을 남겨서 다시 시도해요. */
export async function unlockGuild(guild: Guild, by: string) {
    guild = managerGuild(guild);
    if (working.has(guild.id)) throw new Error('지금 잠그거나 푸는 중이에요. 잠시 뒤 다시 해 주세요.');
    const l = raidLock(guild.id);
    if (!l) throw new Error('잠겨 있지 않아요.');
    working.add(guild.id);
    try {
        try {
            if (l.invitesPaused && guild.features.includes('INVITES_DISABLED')) await guild.disableInvites(false);
            // 잠근 뒤 관리자가 보안 수준을 직접 바꿨으면 건드리지 않아요.
            if (l.oldVerification !== undefined && guild.verificationLevel === GuildVerificationLevel.High) await guild.setVerificationLevel(l.oldVerification, '레이드 방어 해제');
        } catch { throw new Error('서버 설정을 되돌리지 못했어요. 봇의 서버 관리 권한을 확인해주세요.'); }
        store.update(guild.id, d => { delete d.lock; d.history.push({ at: l.at, endedAt: Date.now(), by: l.by, endedBy: by, joins: l.joins, handled: l.handled }); d.history = d.history.slice(-20); });
        recent.delete(guild.id);
        await textChannelOf(guild, raidSettings(guild.id).channelId)?.send({ content: `🔓 서버 잠금을 풀었어요. (${by === 'auto' ? '시간이 지나 자동으로' : `<@${by}>`})`, allowedMentions: { parse: [] } }).catch(() => {});
        await logOps(guild, 'opsRaid', '🔓 서버 잠금 해제', [{ name: '방법', value: by === 'auto' ? '시간이 지나 자동 해제' : `<@${by}>`, inline: true }]);
    } finally { working.delete(guild.id); }
}

export async function handleRaidJoin(member: GuildMember) {
    const guild = member.guild, s = raidSettings(guild.id);
    if (member.user.bot) return;
    if (raidLock(guild.id)) {
        // 잠금 중에 들어오면 바로 처리하고, 잠금 시간을 다시 채워요. 사람이 직접 잠갔을 때는 멤버를 처리하지 않아요.
        const auto = raidLock(guild.id)!.by === 'auto';
        const r = auto ? await handleNewcomer(guild, member, s) : 'skip';
        store.update(guild.id, d => { if (!d.lock) return; d.lock.joins++; if (r === 'ok') d.lock.handled++; else if (r === 'fail') d.lock.failed++; if (auto) d.lock.until = Math.max(d.lock.until, Date.now() + s.lockMinutes * 60_000); });
        return;
    }
    if (!s.enabled) return;
    const ids = trackJoin(guild.id, member.id);
    if (ids && !working.has(guild.id)) await lockGuild(guild, 'auto', ids);
}

/** 시간이 지난 잠금을 풀어요. 점검 중이어도 풀어요(잠긴 채로 남으면 안 되니까요). */
export async function runRaidTimers(client: Client, now = Date.now()) {
    for (const id of store.ids()) {
        const l = raidLock(id);
        if (!l || l.until > now) continue;
        const guild = guildFor('manager', id, client);
        if (guild) await unlockGuild(guild, 'auto').catch(e => console.error('레이드 잠금 자동 해제 실패:', (e as Error).message));
    }
}
export function startRaidGuard(client: Client) {
    const t = setInterval(() => { void runRaidTimers(client); }, 30_000); t.unref();
}
export async function handleRaidInteraction(i: Interaction): Promise<boolean> {
    if (!i.isButton() || i.customId !== 'raid:unlock') return false;
    if (!i.inCachedGuild()) return true;
    await i.deferReply({ ephemeral: true });
    try {
        if (!isStaff(i.member, 'safety')) throw new Error('레이드 방어를 맡은 사람이나 매니저 이상만 잠금을 풀 수 있어요.');
        await unlockGuild(i.guild, i.user.id); await i.editReply('🔓 잠금을 풀었어요.');
    } catch (e) { await i.editReply(whyFailed(e, '잠금을 풀지 못했어요.')); }
    return true;
}
/** 화면에 보여 줄 권한 상태 */
export const raidPerms = (guild: Guild) => ({ manageGuild: !!guild.members.me?.permissions.has(PermissionFlagsBits.ManageGuild), moderate: !!guild.members.me?.permissions.has(PermissionFlagsBits.ModerateMembers), kick: !!guild.members.me?.permissions.has(PermissionFlagsBits.KickMembers) });
