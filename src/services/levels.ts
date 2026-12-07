import fs from 'node:fs';
import path from 'node:path';
import { ChannelType, PermissionFlagsBits, type Client, type Guild, type GuildMember, type Message } from 'discord.js';

export interface LevelSettings { enabled: boolean; announceChannelId?: string; rewards: Record<string, string> }
export interface UserXp { xp: number; last: number }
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
    g(guildId).settings = next; saveNow(); return next;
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
    const users = g(guildId).users;
    if (xp === 0) delete users[userId]; else users[userId] = { xp, last: users[userId]?.last || 0 };
    saveNow();
}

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
    await ch.send({ content: `🎉 <@${member.id}> 님이 **레벨 ${level}**이 되었어요!` + (roles.length ? ` 보상 역할: ${roles.map(r => `<@&${r}>`).join(', ')}` : ''), allowedMentions: { users: [member.id] } }).catch(() => {});
}

export async function handleLevelMessage(message: Message): Promise<void> {
    if (!message.guild || message.author.bot || message.webhookId || message.system) return;
    if (!levelSettings(message.guild.id).enabled) return;
    const [min, max] = CHAT_XP;
    const level = grantXp(message.guild.id, message.author.id, min + Math.floor(Math.random() * (max - min + 1)), Date.now(), CHAT_COOLDOWN);
    if (level === undefined) return;
    const member = message.member ?? await message.guild.members.fetch(message.author.id).catch(() => null);
    if (member) await announce(message.guild, member, level, message.channelId);
}

/** 1분마다 음성 채널에 2명 이상(봇 제외) 있고, 말할 수 있는 상태인 사람에게 경험치를 줍니다. */
export async function tickVoice(client: Client) {
    for (const guild of client.guilds.cache.values()) {
        if (!levelSettings(guild.id).enabled) continue;
        for (const ch of guild.channels.cache.values()) {
            if (ch.type !== ChannelType.GuildVoice && ch.type !== ChannelType.GuildStageVoice) continue;
            if (guild.afkChannelId === ch.id) continue;
            const humans = ch.members.filter(m => !m.user.bot);
            if (humans.size < 2) continue;
            for (const m of humans.values()) {
                if (m.voice.selfDeaf || m.voice.serverDeaf || m.voice.selfMute || m.voice.serverMute) continue;
                const level = grantXp(guild.id, m.id, VOICE_XP_PER_MIN);
                if (level !== undefined) await announce(guild, m, level);
            }
        }
    }
}

export function startLevels(client: Client) {
    const voice = setInterval(() => { void tickVoice(client).catch(() => console.error('음성 경험치 처리 실패')); }, 60_000); voice.unref();
    const save = setInterval(() => { try { flushLevels(); } catch { console.error('레벨 저장 실패'); } }, 30_000); save.unref();
}
