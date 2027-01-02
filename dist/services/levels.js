"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.VOICE_XP_PER_MIN = exports.CHAT_COOLDOWN = exports.CHAT_XP = void 0;
exports.flushLevels = flushLevels;
exports.xpForNext = xpForNext;
exports.levelInfo = levelInfo;
exports.levelSettings = levelSettings;
exports.setLevelSettings = setLevelSettings;
exports.userXp = userXp;
exports.rankOf = rankOf;
exports.leaderboard = leaderboard;
exports.setXp = setXp;
exports.rankBy = rankBy;
exports.guildTotals = guildTotals;
exports.totalXpFor = totalXpFor;
exports.userStats = userStats;
exports.setUserStats = setUserStats;
exports.grantXp = grantXp;
exports.handleLevelMessage = handleLevelMessage;
exports.tickVoice = tickVoice;
exports.startLevels = startLevels;
exports.deleteUserLevelData = deleteUserLevelData;
exports.deleteGuildLevelData = deleteGuildLevelData;
const settingWatch_1 = require("../utils/settingWatch");
const maintenance_1 = require("./maintenance");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const discord_js_1 = require("discord.js");
const dashboardLink_1 = require("../utils/dashboardLink");
const consent_1 = require("./consent");
const petInvite_1 = require("../utils/petInvite");
const file = node_path_1.default.resolve(process.env.LEVELS_FILE || 'data/levels.json');
let data = { guilds: {} };
if (node_fs_1.default.existsSync(file)) {
    const loaded = JSON.parse(node_fs_1.default.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.guilds !== 'object')
        throw new Error('레벨 파일 형식이 잘못되었습니다.');
    data = loaded;
}
let dirty = false;
function flushLevels() {
    if (!dirty)
        return;
    node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true });
    node_fs_1.default.writeFileSync(file + '.tmp', JSON.stringify(data));
    node_fs_1.default.renameSync(file + '.tmp', file);
    dirty = false;
}
function saveSoon() { dirty = true; }
function saveNow() { dirty = true; flushLevels(); }
function g(guildId) { var _a; return (_a = data.guilds)[guildId] ?? (_a[guildId] = { users: {} }); }
exports.CHAT_XP = [15, 25];
exports.CHAT_COOLDOWN = 60000;
exports.VOICE_XP_PER_MIN = 10;
function xpForNext(level) { return 5 * level * level + 50 * level + 100; }
function levelInfo(xp) {
    let level = 0, rest = xp;
    while (rest >= xpForNext(level)) {
        rest -= xpForNext(level);
        level++;
    }
    return { level, current: rest, needed: xpForNext(level) };
}
function levelSettings(guildId) {
    const s = data.guilds[guildId]?.settings;
    return { enabled: true, rewards: {}, ...s };
}
function setLevelSettings(guildId, patch) {
    const next = { ...levelSettings(guildId), ...patch };
    if (Object.keys(next.rewards).length > 25)
        throw new Error('레벨 보상은 25개까지 등록할 수 있어요.');
    const before = levelSettings(guildId);
    g(guildId).settings = next;
    saveNow();
    (0, settingWatch_1.settingChanged)('levels', guildId, before, next);
    return next;
}
function userXp(guildId, userId) { return data.guilds[guildId]?.users[userId]?.xp || 0; }
function rankOf(guildId, userId) {
    const users = Object.entries(data.guilds[guildId]?.users || {}).sort((a, b) => b[1].xp - a[1].xp);
    const i = users.findIndex(([id]) => id === userId);
    return { rank: i < 0 ? users.length + 1 : i + 1, total: users.length };
}
function leaderboard(guildId, limit = 10) {
    return Object.entries(data.guilds[guildId]?.users || {}).sort((a, b) => b[1].xp - a[1].xp).slice(0, limit).map(([id, u]) => ({ id, xp: u.xp, ...levelInfo(u.xp) }));
}
function setXp(guildId, userId, xp) {
    if (!Number.isInteger(xp) || xp < 0 || xp > 100000000)
        throw new Error('경험치는 0 이상의 정수로 입력해주세요.');
    const users = g(guildId).users, u = users[userId];
    if (xp === 0 && !u?.messages && !u?.voiceMinutes)
        delete users[userId];
    else
        users[userId] = { ...u, xp, last: u?.last || 0 };
    saveNow();
}
function rankBy(guildId, key, limit = 10) {
    return Object.entries(data.guilds[guildId]?.users || {}).map(([id, u]) => ({ id, value: u[key] || 0, xp: u.xp || 0 }))
        .filter(x => x.value > 0).sort((a, b) => b.value - a.value).slice(0, limit);
}
function guildTotals(guildId) {
    const users = Object.values(data.guilds[guildId]?.users || {});
    return { members: users.length, messages: users.reduce((t, u) => t + (u.messages || 0), 0), voiceMinutes: users.reduce((t, u) => t + (u.voiceMinutes || 0), 0) };
}
function totalXpFor(level) { let t = 0; for (let l = 0; l < level; l++)
    t += xpForNext(l); return t; }
function userStats(guildId, userId) {
    const u = data.guilds[guildId]?.users[userId];
    const xp = u?.xp || 0;
    return { xp, ...levelInfo(xp), messages: u?.messages || 0, voiceMinutes: u?.voiceMinutes || 0 };
}
function setUserStats(guildId, userId, patch) {
    const chk = (v, max, what) => { if (v !== undefined && (!Number.isInteger(v) || v < 0 || v > max))
        throw new Error(`${what}은(는) 0~${max} 사이의 정수로 입력해주세요.`); };
    chk(patch.xp, 100000000, '경험치');
    chk(patch.level, 1000, '레벨');
    chk(patch.messages, 100000000, '채팅 횟수');
    chk(patch.voiceMinutes, 100000000, '음성 시간(분)');
    const users = g(guildId).users, u = users[userId] ?? (users[userId] = { xp: 0, last: 0 });
    if (patch.level !== undefined)
        u.xp = totalXpFor(patch.level);
    else if (patch.xp !== undefined)
        u.xp = patch.xp;
    if (patch.messages !== undefined)
        u.messages = patch.messages;
    if (patch.voiceMinutes !== undefined)
        u.voiceMinutes = patch.voiceMinutes;
    if (!u.xp && !u.messages && !u.voiceMinutes)
        delete users[userId];
    saveNow();
    return userStats(guildId, userId);
}
function countMessage(guildId, userId) { var _a; const u = (_a = g(guildId).users)[userId] ?? (_a[userId] = { xp: 0, last: 0 }); u.messages = (u.messages || 0) + 1; saveSoon(); }
function countVoice(guildId, userId) { var _a; const u = (_a = g(guildId).users)[userId] ?? (_a[userId] = { xp: 0, last: 0 }); u.voiceMinutes = (u.voiceMinutes || 0) + 1; saveSoon(); }
function grantXp(guildId, userId, amount, now = Date.now(), cooldown = 0) {
    const users = g(guildId).users, u = users[userId] ?? (users[userId] = { xp: 0, last: 0 });
    if (cooldown && now - u.last < cooldown)
        return undefined;
    const before = levelInfo(u.xp).level;
    u.xp += amount;
    if (cooldown)
        u.last = now;
    saveSoon();
    const after = levelInfo(u.xp).level;
    return after > before ? after : undefined;
}
async function rewardRoles(member, level) {
    const rewards = levelSettings(member.guild.id).rewards;
    const me = member.guild.members.me;
    if (!me?.permissions.has(discord_js_1.PermissionFlagsBits.ManageRoles))
        return [];
    const given = [];
    for (const [lv, roleId] of Object.entries(rewards)) {
        if (Number(lv) > level || member.roles.cache.has(roleId))
            continue;
        const role = member.guild.roles.cache.get(roleId);
        if (!role || role.managed || role.position >= me.roles.highest.position)
            continue;
        if (await member.roles.add(role, `레벨 ${lv} 보상`).then(() => true, () => false))
            given.push(roleId);
    }
    return given;
}
async function announce(guild, member, level, fallbackChannelId) {
    const roles = await rewardRoles(member, level);
    const channelId = levelSettings(guild.id).announceChannelId || fallbackChannelId;
    if (!channelId)
        return;
    const ch = guild.channels.cache.get(channelId);
    if (!ch?.isTextBased() || !('send' in ch))
        return;
    await ch.send({ content: `🎉 <@${member.id}> 님이 **레벨 ${level}**이 되었어요!` + (roles.length ? ` 보상 역할: ${roles.map(r => `<@&${r}>`).join(', ')}` : ''), components: (0, dashboardLink_1.withDashboard)((0, petInvite_1.petInvite)(guild.id, member.id), 'levels', guild.id, '레벨 순위 보기', '⭐'), allowedMentions: { users: [member.id] } }).catch(() => { });
}
async function handleLevelMessage(message) {
    if (!message.guild || message.author.bot || message.webhookId || message.system)
        return;
    countMessage(message.guild.id, message.author.id);
    if (!levelSettings(message.guild.id).enabled)
        return;
    const [min, max] = exports.CHAT_XP;
    const level = grantXp(message.guild.id, message.author.id, min + Math.floor(Math.random() * (max - min + 1)), Date.now(), exports.CHAT_COOLDOWN);
    if (level === undefined)
        return;
    const member = message.member ?? await message.guild.members.fetch(message.author.id).catch(() => null);
    if (member)
        await announce(message.guild, member, level, message.channelId);
}
async function tickVoice(client, may = () => true) {
    for (const guild of client.guilds.cache.values()) {
        if ((0, maintenance_1.isFeatureBlocked)('member', 'levels', { guildId: guild.id, part: 'voicexp' }))
            continue;
        const enabled = levelSettings(guild.id).enabled;
        for (const ch of guild.channels.cache.values()) {
            if (ch.type !== discord_js_1.ChannelType.GuildVoice && ch.type !== discord_js_1.ChannelType.GuildStageVoice)
                continue;
            if (guild.afkChannelId === ch.id)
                continue;
            const humans = ch.members.filter(m => !m.user.bot);
            for (const m of humans.values())
                if (may(m.id))
                    countVoice(guild.id, m.id);
            if (!enabled || humans.size < 2)
                continue;
            for (const m of humans.values()) {
                if (!may(m.id))
                    continue;
                if (m.voice.selfDeaf || m.voice.serverDeaf || m.voice.selfMute || m.voice.serverMute)
                    continue;
                const level = grantXp(guild.id, m.id, exports.VOICE_XP_PER_MIN);
                if (level !== undefined)
                    await announce(guild, m, level);
            }
        }
    }
}
function startLevels(client) {
    const voice = setInterval(() => { void tickVoice(client, consent_1.active).catch(() => console.error('음성 경험치 처리 실패')); }, 60000);
    voice.unref();
    const save = setInterval(() => { try {
        flushLevels();
    }
    catch {
        console.error('레벨 저장 실패');
    } }, 30000);
    save.unref();
}
function deleteUserLevelData(guildId, userId) {
    const gd = data.guilds[guildId];
    if (!gd || !(userId in gd.users))
        return false;
    delete gd.users[userId];
    saveNow();
    return true;
}
function deleteGuildLevelData(guildId) {
    if (!(guildId in data.guilds))
        return false;
    delete data.guilds[guildId];
    saveNow();
    return true;
}
