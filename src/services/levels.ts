import { settingChanged } from '../utils/settingWatch';
import { isFeatureBlocked } from './maintenance';
import fs from 'node:fs';
import path from 'node:path';
import { ChannelType, PermissionFlagsBits, type Client, type Guild, type GuildMember, type Message } from 'discord.js';
import { withDashboard } from '../utils/dashboardLink';
import { active } from './consent';
import { petInvite } from '../utils/petInvite';

export interface LevelSettings { enabled: boolean; announceChannelId?: string; rewards: Record<string, string> }
export interface UserXp { xp: number; last: number; /** 채팅 입력 횟수 */ messages?: number; /** 음성 채널에 있었던 시간(분) */ voiceMinutes?: number }
type GuildData = { settings?: Partial<LevelSettings>; users: Record<string, UserXp> };
type Data = { guilds: Record<string, GuildData> };
const file = path.resolve(process.env.LEVELS_FILE || 'data/levels.json');
let data: Data = { guilds: {} };
if (fs.existsSync(file)) {
    const loaded = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.guilds !== 'object') throw new Error('레벨 파일 형식이 잘못되었습니다.');
    data = loaded;
}
// 채팅마다 디스크에 쓰지 않도록 모아서 저장합니다.
let dirty = false;
export function flushLevels() {
    if (!dirty) return;
    fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(data)); fs.renameSync(file + '.tmp', file);
    dirty = false;
}
function saveSoon() { dirty = true; }
function saveNow() { dirty = true; flushLevels(); }
function g(guildId: string) { return data.guilds[guildId] ??= { users: {} }; }

export const CHAT_XP: [number, number] = [15, 25];
export const CHAT_COOLDOWN = 60_000;
export const VOICE_XP_PER_MIN = 10;

/** 레벨 L에서 L+1로 가는 데 필요한 경험치 */
export function xpForNext(level: number) { return 5 * level * level + 50 * level + 100; }
export function levelInfo(xp: number) {
    let level = 0, rest = xp;
    while (rest >= xpForNext(level)) { rest -= xpForNext(level); level++; }
    return { level, current: rest, needed: xpForNext(level) };
}

export function levelSettings(guildId: string): LevelSettings {
    const s = data.guilds[guildId]?.settings;
    return { enabled: true, rewards: {}, ...s };
}
export function setLevelSettings(guildId: string, patch: Partial<LevelSettings>) {
    const next = { ...levelSettings(guildId), ...patch };
    if (Object.keys(next.rewards).length > 25) throw new Error('레벨 보상은 25개까지 등록할 수 있어요.');
    const before = levelSettings(guildId); g(guildId).settings = next; saveNow(); settingChanged('levels', guildId, before, next); return next;
}
export function userXp(guildId: string, userId: string): number { return data.guilds[guildId]?.users[userId]?.xp || 0; }
export function rankOf(guildId: string, userId: string) {
    const users = Object.entries(data.guilds[guildId]?.users || {}).sort((a, b) => b[1].xp - a[1].xp);
    const i = users.findIndex(([id]) => id === userId);
    return { rank: i < 0 ? users.length + 1 : i + 1, total: users.length };
}
export function leaderboard(guildId: string, limit = 10) {
    return Object.entries(data.guilds[guildId]?.users || {}).sort((a, b) => b[1].xp - a[1].xp).slice(0, limit).map(([id, u]) => ({ id, xp: u.xp, ...levelInfo(u.xp) }));
}
export function setXp(guildId: string, userId: string, xp: number) {
    if (!Number.isInteger(xp) || xp < 0 || xp > 100_000_000) throw new Error('경험치는 0 이상의 정수로 입력해주세요.');
    const users = g(guildId).users, u = users[userId];
    if (xp === 0 && !u?.messages && !u?.voiceMinutes) delete users[userId]; else users[userId] = { ...u, xp, last: u?.last || 0 };
    saveNow();
}

/** 음성 시간·채팅 횟수·경험치 순위 */
export function rankBy(guildId: string, key: 'xp' | 'messages' | 'voiceMinutes', limit = 10) {
    return Object.entries(data.guilds[guildId]?.users || {}).map(([id, u]) => ({ id, value: u[key] || 0, xp: u.xp || 0 }))
        .filter(x => x.value > 0).sort((a, b) => b.value - a.value).slice(0, limit);
}
/** 서버 전체 합계 */
export function guildTotals(guildId: string) {
    const users = Object.values(data.guilds[guildId]?.users || {});
    return { members: users.length, messages: users.reduce((t, u) => t + (u.messages || 0), 0), voiceMinutes: users.reduce((t, u) => t + (u.voiceMinutes || 0), 0) };
}

/** 레벨 L이 되는 데 필요한 총 경험치 */
export function totalXpFor(level: number) { let t = 0; for (let l = 0; l < level; l++) t += xpForNext(l); return t; }

export function userStats(guildId: string, userId: string) {
    const u = data.guilds[guildId]?.users[userId];
    const xp = u?.xp || 0;
    return { xp, ...levelInfo(xp), messages: u?.messages || 0, voiceMinutes: u?.voiceMinutes || 0 };
}

/** 개발자 설정: 레벨·경험치·채팅 횟수·음성 시간을 직접 바꿉니다. level을 주면 그 레벨의 시작 경험치로 맞춥니다. */
export function setUserStats(guildId: string, userId: string, patch: { xp?: number; level?: number; messages?: number; voiceMinutes?: number }) {
    const chk = (v: number | undefined, max: number, what: string) => { if (v !== undefined && (!Number.isInteger(v) || v < 0 || v > max)) throw new Error(`${what}은(는) 0~${max} 사이의 정수로 입력해주세요.`); };
    chk(patch.xp, 100_000_000, '경험치'); chk(patch.level, 1000, '레벨'); chk(patch.messages, 100_000_000, '채팅 횟수'); chk(patch.voiceMinutes, 100_000_000, '음성 시간(분)');
    const users = g(guildId).users, u = users[userId] ??= { xp: 0, last: 0 };
    if (patch.level !== undefined) u.xp = totalXpFor(patch.level);
    else if (patch.xp !== undefined) u.xp = patch.xp;
    if (patch.messages !== undefined) u.messages = patch.messages;
    if (patch.voiceMinutes !== undefined) u.voiceMinutes = patch.voiceMinutes;
    if (!u.xp && !u.messages && !u.voiceMinutes) delete users[userId];
    saveNow();
    return userStats(guildId, userId);
}

function countMessage(guildId: string, userId: string) { const u = g(guildId).users[userId] ??= { xp: 0, last: 0 }; u.messages = (u.messages || 0) + 1; saveSoon(); }
function countVoice(guildId: string, userId: string) { const u = g(guildId).users[userId] ??= { xp: 0, last: 0 }; u.voiceMinutes = (u.voiceMinutes || 0) + 1; saveSoon(); }

/** 경험치를 더하고, 레벨이 오르면 새 레벨을 돌려줍니다. */
export function grantXp(guildId: string, userId: string, amount: number, now = Date.now(), cooldown = 0): number | undefined {
    const users = g(guildId).users, u = users[userId] ??= { xp: 0, last: 0 };
    if (cooldown && now - u.last < cooldown) return undefined;
    const before = levelInfo(u.xp).level;
    u.xp += amount; if (cooldown) u.last = now;
    saveSoon();
    const after = levelInfo(u.xp).level;
    return after > before ? after : undefined;
}

async function rewardRoles(member: GuildMember, level: number) {
    const rewards = levelSettings(member.guild.id).rewards;
    const me = member.guild.members.me;
    if (!me?.permissions.has(PermissionFlagsBits.ManageRoles)) return [];
    const given: string[] = [];
    for (const [lv, roleId] of Object.entries(rewards)) {
        if (Number(lv) > level || member.roles.cache.has(roleId)) continue;
        const role = member.guild.roles.cache.get(roleId);
        if (!role || role.managed || role.position >= me.roles.highest.position) continue;
        if (await member.roles.add(role, `레벨 ${lv} 보상`).then(() => true, () => false)) given.push(roleId);
    }
    return given;
}

async function announce(guild: Guild, member: GuildMember, level: number, fallbackChannelId?: string) {
    const roles = await rewardRoles(member, level);
    const channelId = levelSettings(guild.id).announceChannelId || fallbackChannelId;
    if (!channelId) return;
    const ch = guild.channels.cache.get(channelId);
    if (!ch?.isTextBased() || !('send' in ch)) return;
    await ch.send({ content: `🎉 <@${member.id}> 님이 **레벨 ${level}**이 되었어요!` + (roles.length ? ` 보상 역할: ${roles.map(r => `<@&${r}>`).join(', ')}` : ''), components: withDashboard(petInvite(guild.id, member.id), 'levels', guild.id, '레벨 순위 보기', '⭐'), allowedMentions: { users: [member.id] } }).catch(() => {});
}

export async function handleLevelMessage(message: Message): Promise<void> {
    if (!message.guild || message.author.bot || message.webhookId || message.system) return;
    countMessage(message.guild.id, message.author.id);
    if (!levelSettings(message.guild.id).enabled) return;
    const [min, max] = CHAT_XP;
    const level = grantXp(message.guild.id, message.author.id, min + Math.floor(Math.random() * (max - min + 1)), Date.now(), CHAT_COOLDOWN);
    if (level === undefined) return;
    const member = message.member ?? await message.guild.members.fetch(message.author.id).catch(() => null);
    if (member) await announce(message.guild, member, level, message.channelId);
}

/** 1분마다 음성 채널에 2명 이상(봇 제외) 있고, 말할 수 있는 상태인 사람에게 경험치를 줍니다. */
export async function tickVoice(client: Client, may: (userId: string) => boolean = () => true) {
    for (const guild of client.guilds.cache.values()) {
        if (isFeatureBlocked('member', 'levels', { guildId: guild.id, part: 'voicexp' })) continue;
        const enabled = levelSettings(guild.id).enabled;
        for (const ch of guild.channels.cache.values()) {
            if (ch.type !== ChannelType.GuildVoice && ch.type !== ChannelType.GuildStageVoice) continue;
            if (guild.afkChannelId === ch.id) continue;
            const humans = ch.members.filter(m => !m.user.bot);
            // 음성 채널에 있었던 시간은 혼자 있어도 셉니다.
            for (const m of humans.values()) if (may(m.id)) countVoice(guild.id, m.id);
            if (!enabled || humans.size < 2) continue;
            for (const m of humans.values()) {
                if (!may(m.id)) continue; // 약관에 동의하지 않은 사람은 기록하지 않아요
                if (m.voice.selfDeaf || m.voice.serverDeaf || m.voice.selfMute || m.voice.serverMute) continue;
                const level = grantXp(guild.id, m.id, VOICE_XP_PER_MIN);
                if (level !== undefined) await announce(guild, m, level);
            }
        }
    }
}

export function startLevels(client: Client) {
    const voice = setInterval(() => { void tickVoice(client, active).catch(() => console.error('음성 경험치 처리 실패')); }, 60_000); voice.unref();
    const save = setInterval(() => { try { flushLevels(); } catch { console.error('레벨 저장 실패'); } }, 30_000); save.unref();
}
export function deleteUserLevelData(guildId: string, userId: string): boolean {
    const gd = data.guilds[guildId];
    if (!gd || !(userId in gd.users)) return false;
    delete gd.users[userId];
    saveNow();
    return true;
}
export function deleteGuildLevelData(guildId: string): boolean {
    if (!(guildId in data.guilds)) return false;
    delete data.guilds[guildId];
    saveNow();
    return true;
}
