import { isFeatureBlocked } from './maintenance';
import { perkOpen } from './voteUnlock';
import { cleanOnLeave } from '../utils/jsonStore';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { ChannelType, OverwriteType, type Client, type Guild, type GuildBasedChannel, type GuildChannelCreateOptions, type Role } from 'discord.js';
import { allGuilds, botFor } from '../bots';

// 서버 백업: 역할과 채널 구조(카테고리·채널·권한)를 저장해 두고, 문제가 생기면 되돌려요.
// 복원은 안전하게 '없어진 것만 다시 만들기'가 기본이에요. 지금 있는 역할·채널은 절대 지우지 않아요.
// '설정까지 되돌리기'를 고르면 이름이 같은 역할의 색·권한, 채널의 주제·권한도 백업 때로 맞춰요.

export interface RoleSnap { id: string; name: string; color: number; hoist: boolean; mentionable: boolean; permissions: string; position: number }
export interface OverwriteSnap { kind: 'everyone' | 'role' | 'member'; target: string; allow: string; deny: string }
export interface ChannelSnap { id: string; name: string; type: number; parent?: string; position: number; topic?: string; nsfw?: boolean; rateLimit?: number; bitrate?: number; userLimit?: number; overwrites: OverwriteSnap[] }
export interface Backup { id: string; guildId: string; name: string; createdAt: number; createdBy: string; auto: boolean; guildName: string; everyonePermissions: string; roles: RoleSnap[]; channels: ChannelSnap[] }
type GuildData = { backups: Backup[]; auto: boolean; lastAuto?: number };

const dir = path.resolve(process.env.BACKUP_DIR || 'data/backups');
const cache = new Map<string, GuildData>();
const fileOf = (guildId: string) => path.join(dir, `${guildId.replace(/\D/g, '')}.json`);
function load(guildId: string): GuildData {
    const hit = cache.get(guildId); if (hit) return hit;
    let d: GuildData = { backups: [], auto: false };
    const f = fileOf(guildId);
    if (fs.existsSync(f)) {
        const loaded = JSON.parse(fs.readFileSync(f, 'utf8'));
        if (!loaded || !Array.isArray(loaded.backups)) throw new Error('서버 백업 파일 형식이 잘못되었습니다.');
        d = loaded;
    }
    cache.set(guildId, d);
    return d;
}
function save(guildId: string) {
    fs.mkdirSync(dir, { recursive: true });
    const f = fileOf(guildId);
    fs.writeFileSync(f + '.tmp', JSON.stringify(load(guildId))); fs.renameSync(f + '.tmp', f);
}

export const MANUAL_MAX = 10, AUTO_KEEP = 3;
const TEXTISH = new Set<number>([ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum]);
const VOICEISH = new Set<number>([ChannelType.GuildVoice, ChannelType.GuildStageVoice]);
const SUPPORTED = new Set<number>([ChannelType.GuildCategory, ...TEXTISH, ...VOICEISH]);
export const TYPE_LABEL: Record<number, string> = { [ChannelType.GuildCategory]: '카테고리', [ChannelType.GuildText]: '채팅', [ChannelType.GuildAnnouncement]: '공지', [ChannelType.GuildForum]: '포럼', [ChannelType.GuildVoice]: '음성', [ChannelType.GuildStageVoice]: '스테이지' };

export function listBackups(guildId: string) { return [...load(guildId).backups].sort((a, b) => b.createdAt - a.createdAt); }
export function backupSummary(b: Backup) { return { id: b.id, name: b.name, createdAt: b.createdAt, createdBy: b.createdBy, auto: b.auto, roles: b.roles.length, channels: b.channels.length, categories: b.channels.filter(c => c.type === ChannelType.GuildCategory).length }; }
export function backupAuto(guildId: string) { const d = load(guildId); return { auto: d.auto, lastAuto: d.lastAuto ?? null }; }
export function setBackupAuto(guildId: string, on: boolean) { const d = load(guildId), old = d.auto; d.auto = on; try { save(guildId); } catch (e) { d.auto = old; throw e; } }
export function getBackup(guildId: string, id: string) {
    const b = load(guildId).backups.find(x => x.id === id);
    if (!b) throw new Error('그 ID의 백업이 없어요. 목록에서 확인해주세요.');
    return b;
}
export function removeBackup(guildId: string, id: string) {
    const d = load(guildId), old = d.backups;
    getBackup(guildId, id);
    d.backups = old.filter(b => b.id !== id);
    try { save(guildId); } catch (e) { d.backups = old; throw e; }
}

/** 지금 서버의 역할·채널 구조를 사진 찍듯 저장할 모양으로 만들어요. */
export function snapshot(guild: Guild) {
    const roleName = new Map(guild.roles.cache.map(r => [r.id, r.name]));
    const roles: RoleSnap[] = guild.roles.cache.filter(r => r.id !== guild.id && !r.managed).sort((a, b) => b.position - a.position)
        .map(r => ({ id: r.id, name: r.name, color: r.color, hoist: r.hoist, mentionable: r.mentionable, permissions: r.permissions.bitfield.toString(), position: r.position }));
    const channels: ChannelSnap[] = [...guild.channels.cache.values()].filter((c): c is GuildBasedChannel & { permissionOverwrites: any; rawPosition: number } => SUPPORTED.has(c.type) && 'permissionOverwrites' in c)
        .sort((a, b) => (a.type === ChannelType.GuildCategory ? 0 : 1) - (b.type === ChannelType.GuildCategory ? 0 : 1) || a.rawPosition - b.rawPosition)
        .map(c => {
            const any = c as any;
            const overwrites: OverwriteSnap[] = [...c.permissionOverwrites.cache.values()].map((o: any) => ({
                kind: o.id === guild.id ? 'everyone' : o.type === OverwriteType.Member ? 'member' : 'role',
                target: o.id === guild.id ? '@everyone' : o.type === OverwriteType.Member ? o.id : (roleName.get(o.id) ?? o.id),
                allow: o.allow.bitfield.toString(), deny: o.deny.bitfield.toString(),
            }));
            return {
                id: c.id, name: c.name, type: c.type, parent: c.parent?.name, position: c.rawPosition,
                ...(TEXTISH.has(c.type) ? { topic: any.topic ?? undefined, nsfw: !!any.nsfw, rateLimit: any.rateLimitPerUser || 0 } : {}),
                ...(VOICEISH.has(c.type) ? { bitrate: any.bitrate, userLimit: any.userLimit } : {}),
                overwrites,
            };
        });
    return { guildName: guild.name, everyonePermissions: guild.roles.everyone.permissions.bitfield.toString(), roles, channels };
}

export function createBackup(guild: Guild, name: string, createdBy: string, auto = false): Backup {
    const d = load(guild.id);
    const manual = d.backups.filter(b => !b.auto);
    if (!auto && manual.length >= MANUAL_MAX) throw new Error(`직접 만든 백업은 ${MANUAL_MAX}개까지 보관해요. 오래된 백업을 지워주세요.`);
    const clean = name.trim().slice(0, 50) || (auto ? '자동 백업' : '백업');
    const b: Backup = { id: randomBytes(3).toString('hex'), guildId: guild.id, name: clean, createdAt: Date.now(), createdBy, auto, ...snapshot(guild) };
    const old = d.backups;
    let next = [...old, b];
    if (auto) { const autos = next.filter(x => x.auto).sort((x, y) => y.createdAt - x.createdAt); const drop = new Set(autos.slice(AUTO_KEEP).map(x => x.id)); next = next.filter(x => !drop.has(x.id)); }
    d.backups = next;
    if (auto) d.lastAuto = b.createdAt;
    try { save(guild.id); } catch (e) { d.backups = old; throw e; }
    return b;
}

export type RestoreMode = 'missing' | 'full';
export const RESTORE_LABELS: Record<RestoreMode, string> = { missing: '없어진 것만 다시 만들기', full: '설정까지 백업 때로 맞추기' };
export interface RestorePlan { createRoles: string[]; updateRoles: string[]; createChannels: string[]; updateChannels: string[]; everyone: boolean; skipped: string[] }

const sameChannel = (c: GuildBasedChannel, s: ChannelSnap) => c.type === s.type && c.name === s.name && ((c.parent?.name ?? undefined) === s.parent);

/** 복원하면 무엇이 바뀔지 미리 계산해요. 아무것도 바꾸지 않아요. */
export function planRestore(guild: Guild, b: Backup, mode: RestoreMode): RestorePlan {
    const plan: RestorePlan = { createRoles: [], updateRoles: [], createChannels: [], updateChannels: [], everyone: false, skipped: [] };
    const me = guild.members.me;
    for (const r of b.roles) {
        const cur = guild.roles.cache.find(x => x.name === r.name && !x.managed);
        if (!cur) { plan.createRoles.push(r.name); continue; }
        if (mode !== 'full') continue;
        if (me && cur.position >= me.roles.highest.position) { plan.skipped.push(`역할 ${r.name} (봇 역할보다 위)`); continue; }
        if (cur.color !== r.color || cur.hoist !== r.hoist || cur.mentionable !== r.mentionable || cur.permissions.bitfield.toString() !== r.permissions) plan.updateRoles.push(r.name);
    }
    if (mode === 'full' && guild.roles.everyone.permissions.bitfield.toString() !== b.everyonePermissions) plan.everyone = true;
    for (const c of b.channels) {
        const label = `${TYPE_LABEL[c.type] ?? '채널'} ${c.parent ? c.parent + ' / ' : ''}${c.name}`;
        const cur = guild.channels.cache.find(x => sameChannel(x, c));
        if (!cur) { plan.createChannels.push(label); continue; }
        if (mode === 'full') plan.updateChannels.push(label);
    }
    return plan;
}
export function planTotal(p: RestorePlan) { return p.createRoles.length + p.updateRoles.length + p.createChannels.length + p.updateChannels.length + (p.everyone ? 1 : 0); }

// 진행 중인 복원(서버마다 하나)
const jobs = new Map<string, { startedAt: number; done: number; total: number; failed: string[]; finishedAt?: number; summary?: string }>();
export function restoreStatus(guildId: string) { return jobs.get(guildId) ?? null; }

function mapOverwrites(guild: Guild, list: OverwriteSnap[]) {
    const out: { id: string; type: OverwriteType; allow: bigint; deny: bigint }[] = [];
    for (const o of list) {
        let id: string | undefined;
        if (o.kind === 'everyone') id = guild.id;
        else if (o.kind === 'member') id = guild.members.cache.has(o.target) ? o.target : undefined;
        else id = guild.roles.cache.find(r => r.name === o.target)?.id;
        if (id) out.push({ id, type: o.kind === 'member' ? OverwriteType.Member : OverwriteType.Role, allow: BigInt(o.allow), deny: BigInt(o.deny) });
    }
    return out;
}

/** 백업으로 되돌려요. 지금 있는 역할·채널은 지우지 않아요. */
export async function restoreBackup(guild: Guild, id: string, mode: RestoreMode, actorId: string) {
    const b = getBackup(guild.id, id);
    const running = jobs.get(guild.id);
    if (running && !running.finishedAt) throw new Error('이미 복원이 진행 중이에요. 끝난 뒤 다시 해 주세요.');
    const plan = planRestore(guild, b, mode), total = planTotal(plan);
    if (!total) return { ...plan, done: 0, failed: [] as string[], summary: '바꿀 것이 없어요. 서버가 이미 백업과 같아요.' };
    if (total > 300) throw new Error(`바꿀 항목이 ${total}개로 너무 많아요(최대 300개). 서버가 많이 달라졌다면 나눠서 해 주세요.`);
    const job = { startedAt: Date.now(), done: 0, total, failed: [] as string[], finishedAt: undefined as number | undefined, summary: undefined as string | undefined };
    jobs.set(guild.id, job);
    const reason = `서버 백업 복원 (${b.name}, ${actorId})`;
    const tick = () => { job.done++; };
    try {
        // 1) 역할: 위쪽 역할부터 만들어야 순서가 비슷하게 유지돼요(새 역할은 맨 아래에 생겨요).
        const made = new Map<string, Role>();
        for (const r of [...b.roles].sort((x, y) => y.position - x.position)) {
            const cur = guild.roles.cache.find(x => x.name === r.name && !x.managed);
            try {
                if (!cur) { made.set(r.name, await guild.roles.create({ name: r.name, color: r.color, hoist: r.hoist, mentionable: r.mentionable, permissions: BigInt(r.permissions), reason })); tick(); }
                else if (plan.updateRoles.includes(r.name)) { await cur.edit({ color: r.color, hoist: r.hoist, mentionable: r.mentionable, permissions: BigInt(r.permissions), reason }); tick(); }
            } catch { job.failed.push(`역할 ${r.name}`); tick(); }
        }
        if (plan.everyone) { try { await guild.roles.everyone.setPermissions(BigInt(b.everyonePermissions), reason); } catch { job.failed.push('@everyone 권한'); } tick(); }
        // 2) 카테고리 먼저, 그다음 채널
        const ordered = [...b.channels].sort((x, y) => (x.type === ChannelType.GuildCategory ? 0 : 1) - (y.type === ChannelType.GuildCategory ? 0 : 1) || x.position - y.position);
        for (const c of ordered) {
            const label = `${TYPE_LABEL[c.type] ?? '채널'} ${c.parent ? c.parent + ' / ' : ''}${c.name}`;
            const cur = guild.channels.cache.find(x => sameChannel(x, c));
            const parent = c.parent ? guild.channels.cache.find(x => x.type === ChannelType.GuildCategory && x.name === c.parent) : undefined;
            const overwrites = mapOverwrites(guild, c.overwrites);
            try {
                if (!cur) {
                    const opts: GuildChannelCreateOptions = { name: c.name, type: c.type as any, permissionOverwrites: overwrites, reason };
                    if (parent && c.type !== ChannelType.GuildCategory) opts.parent = parent.id;
                    if (TEXTISH.has(c.type)) Object.assign(opts, { topic: c.topic || undefined, nsfw: c.nsfw, rateLimitPerUser: c.rateLimit || undefined });
                    if (VOICEISH.has(c.type)) Object.assign(opts, { bitrate: Math.min(c.bitrate || 64000, guild.maximumBitrate), userLimit: c.userLimit || undefined });
                    await guild.channels.create(opts); tick();
                } else if (mode === 'full' && plan.updateChannels.includes(label)) {
                    const edit: Record<string, unknown> = { permissionOverwrites: overwrites, reason };
                    if (TEXTISH.has(c.type) && c.type !== ChannelType.GuildForum) Object.assign(edit, { topic: c.topic ?? null, nsfw: c.nsfw, rateLimitPerUser: c.rateLimit || 0 });
                    await (cur as any).edit(edit); tick();
                }
            } catch { job.failed.push(label); tick(); }
        }
        job.summary = `역할 ${plan.createRoles.length}개·채널 ${plan.createChannels.length}개를 다시 만들었어요.` + (mode === 'full' ? ` 역할 ${plan.updateRoles.length}개·채널 ${plan.updateChannels.length}개 설정을 맞췄어요.` : '') + (job.failed.length ? ` ${job.failed.length}개는 실패했어요.` : '');
        return { ...plan, done: job.done, failed: job.failed, summary: job.summary };
    } finally { job.finishedAt = Date.now(); }
}

/** 자동 백업을 켠 서버는 하루에 한 번 백업해요(최근 3개만 남겨요). */
export function runAutoBackups(client: Client, now = Date.now()) {
    if (isFeatureBlocked('manager', 'backup')) return; // 점검이 끝나면 밀린 백업부터 해요
    for (const g of allGuilds(client)) {
        let d: GuildData;
        try { d = load(g.id); } catch { continue; }
        if (!d.auto || (d.lastAuto && now - d.lastAuto < 86_400_000)) continue;
        if (!perkOpen('backup', g.id, now)) continue; // 추천이 끝난 서버는 쉬었다가, 다시 열리면 이어서 백업해요
        const guild = botFor('manager', g.id, client).guilds.cache.get(g.id) ?? g;
        try { createBackup(guild, '자동 백업', 'auto', true); } catch { console.error('자동 서버 백업 실패'); }
    }
}
export function startAutoBackups(client: Client) {
    const t = setInterval(() => runAutoBackups(client), 30 * 60_000); t.unref();
    const first = setTimeout(() => runAutoBackups(client), 120_000); first.unref();
}

/** 봇이 서버에서 나가면 그 서버의 데이터를 지워요. */
cleanOnLeave(id => {
    cache.delete(id);
    if (!fs.existsSync(fileOf(id))) return false;
    fs.unlinkSync(fileOf(id)); return true;
});
