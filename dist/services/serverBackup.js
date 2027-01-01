"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RESTORE_LABELS = exports.TYPE_LABEL = exports.AUTO_KEEP = exports.MANUAL_MAX = void 0;
exports.listBackups = listBackups;
exports.backupSummary = backupSummary;
exports.backupAuto = backupAuto;
exports.setBackupAuto = setBackupAuto;
exports.getBackup = getBackup;
exports.removeBackup = removeBackup;
exports.snapshot = snapshot;
exports.createBackup = createBackup;
exports.planRestore = planRestore;
exports.planTotal = planTotal;
exports.restoreStatus = restoreStatus;
exports.restoreBackup = restoreBackup;
exports.runAutoBackups = runAutoBackups;
exports.startAutoBackups = startAutoBackups;
const maintenance_1 = require("./maintenance");
const voteUnlock_1 = require("./voteUnlock");
const jsonStore_1 = require("../utils/jsonStore");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_crypto_1 = require("node:crypto");
const discord_js_1 = require("discord.js");
const bots_1 = require("../bots");
const dir = node_path_1.default.resolve(process.env.BACKUP_DIR || 'data/backups');
const cache = new Map();
const fileOf = (guildId) => node_path_1.default.join(dir, `${guildId.replace(/\D/g, '')}.json`);
function load(guildId) {
    const hit = cache.get(guildId);
    if (hit)
        return hit;
    let d = { backups: [], auto: false };
    const f = fileOf(guildId);
    if (node_fs_1.default.existsSync(f)) {
        const loaded = JSON.parse(node_fs_1.default.readFileSync(f, 'utf8'));
        if (!loaded || !Array.isArray(loaded.backups))
            throw new Error('서버 백업 파일 형식이 잘못되었습니다.');
        d = loaded;
    }
    cache.set(guildId, d);
    return d;
}
function save(guildId) {
    node_fs_1.default.mkdirSync(dir, { recursive: true });
    const f = fileOf(guildId);
    node_fs_1.default.writeFileSync(f + '.tmp', JSON.stringify(load(guildId)));
    node_fs_1.default.renameSync(f + '.tmp', f);
}
exports.MANUAL_MAX = 10, exports.AUTO_KEEP = 3;
const TEXTISH = new Set([discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement, discord_js_1.ChannelType.GuildForum]);
const VOICEISH = new Set([discord_js_1.ChannelType.GuildVoice, discord_js_1.ChannelType.GuildStageVoice]);
const SUPPORTED = new Set([discord_js_1.ChannelType.GuildCategory, ...TEXTISH, ...VOICEISH]);
exports.TYPE_LABEL = { [discord_js_1.ChannelType.GuildCategory]: '카테고리', [discord_js_1.ChannelType.GuildText]: '채팅', [discord_js_1.ChannelType.GuildAnnouncement]: '공지', [discord_js_1.ChannelType.GuildForum]: '포럼', [discord_js_1.ChannelType.GuildVoice]: '음성', [discord_js_1.ChannelType.GuildStageVoice]: '스테이지' };
function listBackups(guildId) { return [...load(guildId).backups].sort((a, b) => b.createdAt - a.createdAt); }
function backupSummary(b) { return { id: b.id, name: b.name, createdAt: b.createdAt, createdBy: b.createdBy, auto: b.auto, roles: b.roles.length, channels: b.channels.length, categories: b.channels.filter(c => c.type === discord_js_1.ChannelType.GuildCategory).length }; }
function backupAuto(guildId) { const d = load(guildId); return { auto: d.auto, lastAuto: d.lastAuto ?? null }; }
function setBackupAuto(guildId, on) { const d = load(guildId), old = d.auto; d.auto = on; try {
    save(guildId);
}
catch (e) {
    d.auto = old;
    throw e;
} }
function getBackup(guildId, id) {
    const b = load(guildId).backups.find(x => x.id === id);
    if (!b)
        throw new Error('그 ID의 백업이 없어요. 목록에서 확인해주세요.');
    return b;
}
function removeBackup(guildId, id) {
    const d = load(guildId), old = d.backups;
    getBackup(guildId, id);
    d.backups = old.filter(b => b.id !== id);
    try {
        save(guildId);
    }
    catch (e) {
        d.backups = old;
        throw e;
    }
}
function snapshot(guild) {
    const roleName = new Map(guild.roles.cache.map(r => [r.id, r.name]));
    const roles = guild.roles.cache.filter(r => r.id !== guild.id && !r.managed).sort((a, b) => b.position - a.position)
        .map(r => ({ id: r.id, name: r.name, color: r.color, hoist: r.hoist, mentionable: r.mentionable, permissions: r.permissions.bitfield.toString(), position: r.position }));
    const channels = [...guild.channels.cache.values()].filter((c) => SUPPORTED.has(c.type) && 'permissionOverwrites' in c)
        .sort((a, b) => (a.type === discord_js_1.ChannelType.GuildCategory ? 0 : 1) - (b.type === discord_js_1.ChannelType.GuildCategory ? 0 : 1) || a.rawPosition - b.rawPosition)
        .map(c => {
        const any = c;
        const overwrites = [...c.permissionOverwrites.cache.values()].map((o) => ({
            kind: o.id === guild.id ? 'everyone' : o.type === discord_js_1.OverwriteType.Member ? 'member' : 'role',
            target: o.id === guild.id ? '@everyone' : o.type === discord_js_1.OverwriteType.Member ? o.id : (roleName.get(o.id) ?? o.id),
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
function createBackup(guild, name, createdBy, auto = false) {
    const d = load(guild.id);
    const manual = d.backups.filter(b => !b.auto);
    if (!auto && manual.length >= exports.MANUAL_MAX)
        throw new Error(`직접 만든 백업은 ${exports.MANUAL_MAX}개까지 보관해요. 오래된 백업을 지워주세요.`);
    const clean = name.trim().slice(0, 50) || (auto ? '자동 백업' : '백업');
    const b = { id: (0, node_crypto_1.randomBytes)(3).toString('hex'), guildId: guild.id, name: clean, createdAt: Date.now(), createdBy, auto, ...snapshot(guild) };
    const old = d.backups;
    let next = [...old, b];
    if (auto) {
        const autos = next.filter(x => x.auto).sort((x, y) => y.createdAt - x.createdAt);
        const drop = new Set(autos.slice(exports.AUTO_KEEP).map(x => x.id));
        next = next.filter(x => !drop.has(x.id));
    }
    d.backups = next;
    if (auto)
        d.lastAuto = b.createdAt;
    try {
        save(guild.id);
    }
    catch (e) {
        d.backups = old;
        throw e;
    }
    return b;
}
exports.RESTORE_LABELS = { missing: '없어진 것만 다시 만들기', full: '설정까지 백업 때로 맞추기' };
const sameChannel = (c, s) => c.type === s.type && c.name === s.name && ((c.parent?.name ?? undefined) === s.parent);
function planRestore(guild, b, mode) {
    const plan = { createRoles: [], updateRoles: [], createChannels: [], updateChannels: [], everyone: false, skipped: [] };
    const me = guild.members.me;
    for (const r of b.roles) {
        const cur = guild.roles.cache.find(x => x.name === r.name && !x.managed);
        if (!cur) {
            plan.createRoles.push(r.name);
            continue;
        }
        if (mode !== 'full')
            continue;
        if (me && cur.position >= me.roles.highest.position) {
            plan.skipped.push(`역할 ${r.name} (봇 역할보다 위)`);
            continue;
        }
        if (cur.color !== r.color || cur.hoist !== r.hoist || cur.mentionable !== r.mentionable || cur.permissions.bitfield.toString() !== r.permissions)
            plan.updateRoles.push(r.name);
    }
    if (mode === 'full' && guild.roles.everyone.permissions.bitfield.toString() !== b.everyonePermissions)
        plan.everyone = true;
    for (const c of b.channels) {
        const label = `${exports.TYPE_LABEL[c.type] ?? '채널'} ${c.parent ? c.parent + ' / ' : ''}${c.name}`;
        const cur = guild.channels.cache.find(x => sameChannel(x, c));
        if (!cur) {
            plan.createChannels.push(label);
            continue;
        }
        if (mode === 'full')
            plan.updateChannels.push(label);
    }
    return plan;
}
function planTotal(p) { return p.createRoles.length + p.updateRoles.length + p.createChannels.length + p.updateChannels.length + (p.everyone ? 1 : 0); }
const jobs = new Map();
function restoreStatus(guildId) { return jobs.get(guildId) ?? null; }
function mapOverwrites(guild, list) {
    const out = [];
    for (const o of list) {
        let id;
        if (o.kind === 'everyone')
            id = guild.id;
        else if (o.kind === 'member')
            id = guild.members.cache.has(o.target) ? o.target : undefined;
        else
            id = guild.roles.cache.find(r => r.name === o.target)?.id;
        if (id)
            out.push({ id, type: o.kind === 'member' ? discord_js_1.OverwriteType.Member : discord_js_1.OverwriteType.Role, allow: BigInt(o.allow), deny: BigInt(o.deny) });
    }
    return out;
}
async function restoreBackup(guild, id, mode, actorId) {
    const b = getBackup(guild.id, id);
    const running = jobs.get(guild.id);
    if (running && !running.finishedAt)
        throw new Error('이미 복원이 진행 중이에요. 끝난 뒤 다시 해 주세요.');
    const plan = planRestore(guild, b, mode), total = planTotal(plan);
    if (!total)
        return { ...plan, done: 0, failed: [], summary: '바꿀 것이 없어요. 서버가 이미 백업과 같아요.' };
    if (total > 300)
        throw new Error(`바꿀 항목이 ${total}개로 너무 많아요(최대 300개). 서버가 많이 달라졌다면 나눠서 해 주세요.`);
    const job = { startedAt: Date.now(), done: 0, total, failed: [], finishedAt: undefined, summary: undefined };
    jobs.set(guild.id, job);
    const reason = `서버 백업 복원 (${b.name}, ${actorId})`;
    const tick = () => { job.done++; };
    try {
        const made = new Map();
        for (const r of [...b.roles].sort((x, y) => y.position - x.position)) {
            const cur = guild.roles.cache.find(x => x.name === r.name && !x.managed);
            try {
                if (!cur) {
                    made.set(r.name, await guild.roles.create({ name: r.name, color: r.color, hoist: r.hoist, mentionable: r.mentionable, permissions: BigInt(r.permissions), reason }));
                    tick();
                }
                else if (plan.updateRoles.includes(r.name)) {
                    await cur.edit({ color: r.color, hoist: r.hoist, mentionable: r.mentionable, permissions: BigInt(r.permissions), reason });
                    tick();
                }
            }
            catch {
                job.failed.push(`역할 ${r.name}`);
                tick();
            }
        }
        if (plan.everyone) {
            try {
                await guild.roles.everyone.setPermissions(BigInt(b.everyonePermissions), reason);
            }
            catch {
                job.failed.push('@everyone 권한');
            }
            tick();
        }
        const ordered = [...b.channels].sort((x, y) => (x.type === discord_js_1.ChannelType.GuildCategory ? 0 : 1) - (y.type === discord_js_1.ChannelType.GuildCategory ? 0 : 1) || x.position - y.position);
        for (const c of ordered) {
            const label = `${exports.TYPE_LABEL[c.type] ?? '채널'} ${c.parent ? c.parent + ' / ' : ''}${c.name}`;
            const cur = guild.channels.cache.find(x => sameChannel(x, c));
            const parent = c.parent ? guild.channels.cache.find(x => x.type === discord_js_1.ChannelType.GuildCategory && x.name === c.parent) : undefined;
            const overwrites = mapOverwrites(guild, c.overwrites);
            try {
                if (!cur) {
                    const opts = { name: c.name, type: c.type, permissionOverwrites: overwrites, reason };
                    if (parent && c.type !== discord_js_1.ChannelType.GuildCategory)
                        opts.parent = parent.id;
                    if (TEXTISH.has(c.type))
                        Object.assign(opts, { topic: c.topic || undefined, nsfw: c.nsfw, rateLimitPerUser: c.rateLimit || undefined });
                    if (VOICEISH.has(c.type))
                        Object.assign(opts, { bitrate: Math.min(c.bitrate || 64000, guild.maximumBitrate), userLimit: c.userLimit || undefined });
                    await guild.channels.create(opts);
                    tick();
                }
                else if (mode === 'full' && plan.updateChannels.includes(label)) {
                    const edit = { permissionOverwrites: overwrites, reason };
                    if (TEXTISH.has(c.type) && c.type !== discord_js_1.ChannelType.GuildForum)
                        Object.assign(edit, { topic: c.topic ?? null, nsfw: c.nsfw, rateLimitPerUser: c.rateLimit || 0 });
                    await cur.edit(edit);
                    tick();
                }
            }
            catch {
                job.failed.push(label);
                tick();
            }
        }
        job.summary = `역할 ${plan.createRoles.length}개·채널 ${plan.createChannels.length}개를 다시 만들었어요.` + (mode === 'full' ? ` 역할 ${plan.updateRoles.length}개·채널 ${plan.updateChannels.length}개 설정을 맞췄어요.` : '') + (job.failed.length ? ` ${job.failed.length}개는 실패했어요.` : '');
        return { ...plan, done: job.done, failed: job.failed, summary: job.summary };
    }
    finally {
        job.finishedAt = Date.now();
    }
}
function runAutoBackups(client, now = Date.now()) {
    if ((0, maintenance_1.isFeatureBlocked)('manager', 'backup'))
        return;
    for (const g of (0, bots_1.allGuilds)(client)) {
        let d;
        try {
            d = load(g.id);
        }
        catch {
            continue;
        }
        if (!d.auto || (d.lastAuto && now - d.lastAuto < 86400000))
            continue;
        if (!(0, voteUnlock_1.perkOpen)('backup', g.id, now))
            continue;
        const guild = (0, bots_1.botFor)('manager', g.id, client).guilds.cache.get(g.id) ?? g;
        try {
            createBackup(guild, '자동 백업', 'auto', true);
        }
        catch {
            console.error('자동 서버 백업 실패');
        }
    }
}
function startAutoBackups(client) {
    const t = setInterval(() => runAutoBackups(client), 30 * 60000);
    t.unref();
    const first = setTimeout(() => runAutoBackups(client), 120000);
    first.unref();
}
(0, jsonStore_1.cleanOnLeave)(id => {
    cache.delete(id);
    if (!node_fs_1.default.existsSync(fileOf(id)))
        return false;
    node_fs_1.default.unlinkSync(fileOf(id));
    return true;
});
