"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.autoModSettings = autoModSettings;
exports.setAutoMod = setAutoMod;
exports.warningsOf = warningsOf;
exports.warnedUsers = warnedUsers;
exports.clearWarnings = clearWarnings;
exports.timeoutBlocker = timeoutBlocker;
exports.addWarning = addWarning;
exports.checkMessage = checkMessage;
exports.handleAutoMod = handleAutoMod;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const discord_js_1 = require("discord.js");
const profanity_1 = require("./profanity");
const configManager_1 = require("../utils/configManager");
const database_1 = require("./database");
const file = node_path_1.default.resolve(process.env.AUTOMOD_FILE || 'data/automod.json');
let data = { guilds: {}, warnings: {} };
if (node_fs_1.default.existsSync(file)) {
    const loaded = JSON.parse(node_fs_1.default.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.guilds !== 'object' || typeof loaded.warnings !== 'object')
        throw new Error('자동 관리 설정 파일 형식이 잘못되었습니다.');
    data = loaded;
}
function save() { node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true }); node_fs_1.default.writeFileSync(file + '.tmp', JSON.stringify(data)); node_fs_1.default.renameSync(file + '.tmp', file); }
function guarded(fn) { const old = structuredClone(data); try {
    const r = fn();
    save();
    return r;
}
catch (e) {
    data = old;
    throw e;
} }
function autoModSettings(guildId) {
    return { enabled: false, profanity: true, links: true, spam: true, warnLimit: 3, timeoutMinutes: 10, exemptRoleIds: [], ...data.guilds[guildId] };
}
function setAutoMod(guildId, patch) {
    const next = { ...autoModSettings(guildId), ...patch };
    if (!Number.isInteger(next.warnLimit) || next.warnLimit < 1 || next.warnLimit > 20)
        throw new Error('경고 한도는 1~20회로 입력해주세요.');
    if (!Number.isInteger(next.timeoutMinutes) || next.timeoutMinutes < 1 || next.timeoutMinutes > 40320)
        throw new Error('타임아웃 시간은 1분~28일(40320분)로 입력해주세요.');
    if (next.exemptRoleIds.length > 25)
        throw new Error('예외 역할은 25개까지 지정할 수 있어요.');
    return guarded(() => (data.guilds[guildId] = next));
}
function warningsOf(guildId, userId) { return data.warnings[guildId]?.[userId] || []; }
function warnedUsers(guildId) {
    return Object.entries(data.warnings[guildId] || {}).map(([userId, list]) => ({ userId, count: list.length, last: list[list.length - 1] })).sort((a, b) => (b.last?.at || 0) - (a.last?.at || 0));
}
function clearWarnings(guildId, userId, index) {
    const list = warningsOf(guildId, userId);
    if (!list.length)
        throw new Error('받은 경고가 없어요.');
    if (index !== undefined && (index < 1 || index > list.length))
        throw new Error(`경고 번호는 1~${list.length} 사이로 입력해주세요.`);
    return guarded(() => {
        const next = index === undefined ? [] : list.filter((_, n) => n !== index - 1);
        if (next.length)
            data.warnings[guildId][userId] = next;
        else
            delete data.warnings[guildId][userId];
        return next.length;
    });
}
function timeoutBlocker(target, me, moderator) {
    if (target.id === target.guild.ownerId)
        return '서버 주인은 타임아웃할 수 없어요.';
    if (target.user.bot)
        return '봇은 타임아웃할 수 없어요.';
    if (target.permissions.has(discord_js_1.PermissionFlagsBits.Administrator))
        return '관리자 권한이 있는 멤버는 타임아웃할 수 없어요.';
    if (!me.permissions.has(discord_js_1.PermissionFlagsBits.ModerateMembers))
        return '봇에 멤버 타임아웃 권한이 필요해요.';
    if (target.roles.highest.position >= me.roles.highest.position)
        return '봇 역할이 대상보다 높아야 해요.';
    if (moderator && moderator.id !== target.guild.ownerId && target.roles.highest.position >= moderator.roles.highest.position)
        return '나보다 높거나 같은 역할의 멤버는 처리할 수 없어요.';
    return undefined;
}
async function log(guild, title, fields) {
    const id = (0, configManager_1.getGuildConfig)(guild.id)?.logChannel;
    if (!id)
        return;
    const ch = guild.channels.cache.get(id);
    if (ch?.isTextBased() && 'send' in ch)
        await ch.send({ embeds: [new discord_js_1.EmbedBuilder().setTitle(title).setColor(0xFEE75C).addFields(fields).setTimestamp()], allowedMentions: { parse: [] } }).catch(() => { });
}
async function addWarning(member, reason, moderatorId, moderator) {
    const guild = member.guild, s = autoModSettings(guild.id);
    const count = guarded(() => {
        var _a, _b, _c, _d;
        (_a = data.warnings)[_b = guild.id] ?? (_a[_b] = {});
        const list = (_c = data.warnings[guild.id])[_d = member.id] ?? (_c[_d] = []);
        list.push({ reason: reason.slice(0, 200), moderatorId, at: Date.now() });
        if (list.length > 50)
            list.splice(0, list.length - 50);
        return list.length;
    });
    await database_1.db.moderationLog.create({ data: { guildId: guild.id, moderatorId, targetId: member.id, action: 'warn', reason } }).catch(() => { });
    let timedOut = false, timeoutError;
    if (count % s.warnLimit === 0) {
        const me = await guild.members.fetchMe();
        timeoutError = timeoutBlocker(member, me);
        if (!timeoutError) {
            try {
                await member.timeout(s.timeoutMinutes * 60000, `경고 ${count}회 누적`);
                timedOut = true;
            }
            catch {
                timeoutError = '타임아웃에 실패했어요. 봇 권한과 역할 순서를 확인해주세요.';
            }
        }
    }
    await log(guild, '⚠️ 경고', [
        { name: '대상', value: `<@${member.id}> (${member.id})`, inline: true },
        { name: '처리자', value: moderatorId === guild.client.user?.id ? '자동 관리' : `<@${moderatorId}>`, inline: true },
        { name: '누적', value: `${count}회`, inline: true },
        { name: '사유', value: reason.slice(0, 1000) || '없음' },
        ...(timedOut ? [{ name: '자동 타임아웃', value: `${s.timeoutMinutes}분` }] : timeoutError ? [{ name: '자동 타임아웃 실패', value: timeoutError }] : []),
    ]);
    return { count, timedOut, timeoutError, timeoutMinutes: s.timeoutMinutes, limit: s.warnLimit };
}
const recent = new Map();
const INVITE = /(discord\.gg|discord(app)?\.com\/invite)\/\S+/i;
const LINK = /https?:\/\/\S+/gi;
let lastPrune = 0;
function checkMessage(guildId, userId, content, now = Date.now()) {
    const s = autoModSettings(guildId);
    if (!s.enabled)
        return undefined;
    const key = `${guildId}:${userId}`, links = (content.match(LINK) || []).length;
    const history = (recent.get(key) || []).filter(h => h.at > now - 30000);
    history.push({ at: now, content: content.trim().toLowerCase(), links });
    recent.set(key, history.slice(-20));
    if (now - lastPrune > 60000) {
        lastPrune = now;
        for (const [k, v] of recent)
            if (!v.length || v[v.length - 1].at < now - 30000)
                recent.delete(k);
    }
    if (s.profanity && content && (0, profanity_1.findProfanity)(content, guildId, true))
        return '욕설';
    const hit = (reason) => { recent.delete(key); return reason; };
    if (s.links) {
        if (INVITE.test(content))
            return '다른 서버 초대 링크';
        if (links && history.reduce((n, h) => n + h.links, 0) > 3)
            return hit('링크 도배');
    }
    if (s.spam) {
        if (history.filter(h => h.at > now - 5000).length > 5)
            return hit('도배(빠른 연속 채팅)');
        if (content.trim() && history.filter(h => h.content === content.trim().toLowerCase()).length >= 3)
            return hit('도배(같은 내용 반복)');
    }
    return undefined;
}
const lastNotice = new Map();
async function handleAutoMod(message) {
    if (!message.guild || message.author.bot || message.webhookId || message.system)
        return;
    if (!autoModSettings(message.guild.id).enabled)
        return;
    const member = message.member ?? await message.guild.members.fetch(message.author.id).catch(() => null);
    if (!member)
        return;
    const s = autoModSettings(message.guild.id);
    if (member.permissions.has(discord_js_1.PermissionFlagsBits.ManageMessages) || member.roles.cache.some(r => s.exemptRoleIds.includes(r.id)))
        return;
    const reason = checkMessage(message.guild.id, member.id, message.content || '');
    if (!reason)
        return;
    await message.delete().catch(() => { });
    const result = await addWarning(member, `자동 관리: ${reason}`, message.client.user.id);
    const key = `${message.guild.id}:${member.id}`, now = Date.now();
    if ((lastNotice.get(key) || 0) > now - 5000 && !result.timedOut)
        return;
    lastNotice.set(key, now);
    if (lastNotice.size > 1000)
        for (const [k, at] of lastNotice)
            if (at < now - 60000)
                lastNotice.delete(k);
    const text = `⚠️ <@${member.id}> 님, ${reason}(으)로 메시지를 지웠어요. 경고 ${result.count}회` + (result.timedOut ? ` · ${result.timeoutMinutes}분 타임아웃되었어요.` : ` (${result.limit}회마다 타임아웃)`);
    if (!('send' in message.channel))
        return;
    const notice = await message.channel.send({ content: text, allowedMentions: { users: [member.id] } }).catch(() => null);
    if (notice) {
        const t = setTimeout(() => { void notice.delete().catch(() => { }); }, 8000);
        t.unref();
    }
}
