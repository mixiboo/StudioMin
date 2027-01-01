"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PUNISH_LABELS = void 0;
exports.autoModSettings = autoModSettings;
exports.normalizeDomain = normalizeDomain;
exports.setAutoMod = setAutoMod;
exports.warningsOf = warningsOf;
exports.activeWarnings = activeWarnings;
exports.warnedUsers = warnedUsers;
exports.punishmentFor = punishmentFor;
exports.nextPunishment = nextPunishment;
exports.punishText = punishText;
exports.clearWarnings = clearWarnings;
exports.timeoutBlocker = timeoutBlocker;
exports.addWarning = addWarning;
exports.warnResultText = warnResultText;
exports.checkMessage = checkMessage;
exports.setRehearsal = setRehearsal;
exports.handleAutoMod = handleAutoMod;
const settingWatch_1 = require("../utils/settingWatch");
const jsonStore_1 = require("../utils/jsonStore");
const node_fs_1 = __importDefault(require("node:fs"));
const serverLog_1 = require("./serverLog");
const node_path_1 = __importDefault(require("node:path"));
const discord_js_1 = require("discord.js");
const profanity_1 = require("./profanity");
const database_1 = require("./database");
const sanctionNotice_1 = require("./sanctionNotice");
exports.PUNISH_LABELS = { timeout: '타임아웃', kick: '추방', ban: '차단' };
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
    return {
        enabled: false, profanity: true, links: true, spam: true, warnLimit: 3, timeoutMinutes: 10, exemptRoleIds: [],
        mentions: true, mentionLimit: 5, allLinks: false, allowedDomains: [], caps: false, ignoredChannelIds: [],
        punishments: [], warnExpireDays: 0, dmNotice: !!data.guilds[guildId],
        ...data.guilds[guildId],
    };
}
function normalizeDomain(text) {
    const d = text.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#:]/)[0];
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) || d.length > 100)
        throw new Error('도메인은 youtube.com 같은 모양으로 입력해주세요.');
    return d;
}
function checkPunishments(list) {
    if (!Array.isArray(list) || list.length > 10)
        throw new Error('제재 단계는 10개까지 만들 수 있어요.');
    const seen = new Set();
    for (const p of list) {
        if (!Number.isInteger(p.count) || p.count < 1 || p.count > 50)
            throw new Error('제재 경고 횟수는 1~50회로 입력해주세요.');
        if (seen.has(p.count))
            throw new Error(`경고 ${p.count}회 단계가 이미 있어요.`);
        seen.add(p.count);
        if (!['timeout', 'kick', 'ban'].includes(p.action))
            throw new Error('제재 종류를 골라주세요.');
        if (p.action === 'timeout' && (!Number.isInteger(p.minutes) || p.minutes < 1 || p.minutes > 40320))
            throw new Error('타임아웃 시간은 1분~28일(40320분)로 입력해주세요.');
    }
    return [...list].sort((a, b) => a.count - b.count).map(p => p.action === 'timeout' ? { count: p.count, action: p.action, minutes: p.minutes } : { count: p.count, action: p.action });
}
function setAutoMod(guildId, patch) {
    const next = { ...autoModSettings(guildId), ...patch };
    if (!Number.isInteger(next.warnLimit) || next.warnLimit < 1 || next.warnLimit > 20)
        throw new Error('경고 한도는 1~20회로 입력해주세요.');
    if (!Number.isInteger(next.timeoutMinutes) || next.timeoutMinutes < 1 || next.timeoutMinutes > 40320)
        throw new Error('타임아웃 시간은 1분~28일(40320분)로 입력해주세요.');
    if (next.exemptRoleIds.length > 25)
        throw new Error('예외 역할은 25개까지 지정할 수 있어요.');
    if (!Number.isInteger(next.mentionLimit) || next.mentionLimit < 2 || next.mentionLimit > 50)
        throw new Error('멘션 한도는 2~50개로 입력해주세요.');
    if (next.allowedDomains.length > 30)
        throw new Error('허용 도메인은 30개까지 넣을 수 있어요.');
    next.allowedDomains = [...new Set(next.allowedDomains.map(normalizeDomain))];
    if (next.ignoredChannelIds.length > 25)
        throw new Error('검사 제외 채널은 25개까지 지정할 수 있어요.');
    if (!Number.isInteger(next.warnExpireDays) || next.warnExpireDays < 0 || next.warnExpireDays > 365)
        throw new Error('경고 만료는 0~365일로 입력해주세요. 0은 만료 없음이에요.');
    next.punishments = checkPunishments(next.punishments);
    const before = autoModSettings(guildId), saved = guarded(() => (data.guilds[guildId] = next));
    (0, settingWatch_1.settingChanged)('automod', guildId, before, saved);
    return saved;
}
function warningsOf(guildId, userId) { return data.warnings[guildId]?.[userId] || []; }
function activeWarnings(guildId, userId, now = Date.now()) {
    const days = autoModSettings(guildId).warnExpireDays, list = warningsOf(guildId, userId);
    return days ? list.filter(w => w.at > now - days * 86400000) : list;
}
function warnedUsers(guildId) {
    return Object.entries(data.warnings[guildId] || {}).map(([userId, list]) => ({ userId, count: activeWarnings(guildId, userId).length, total: list.length, last: list[list.length - 1] })).sort((a, b) => (b.last?.at || 0) - (a.last?.at || 0));
}
function punishmentFor(guildId, count) {
    const s = autoModSettings(guildId);
    if (s.punishments.length)
        return s.punishments.find(p => p.count === count);
    return count % s.warnLimit === 0 ? { count, action: 'timeout', minutes: s.timeoutMinutes } : undefined;
}
function nextPunishment(guildId, count) {
    const s = autoModSettings(guildId);
    if (s.punishments.length)
        return s.punishments.find(p => p.count > count);
    const n = Math.floor(count / s.warnLimit + 1) * s.warnLimit;
    return { count: n, action: 'timeout', minutes: s.timeoutMinutes };
}
function punishText(p) { return p.action === 'timeout' ? `${p.minutes}분 타임아웃` : exports.PUNISH_LABELS[p.action]; }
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
    await (0, serverLog_1.logWarning)(guild, title, fields).catch(() => { });
}
async function addWarning(member, reason, moderatorId, moderator, o = {}) {
    const guild = member.guild, s = autoModSettings(guild.id), at = Date.now(), auto = moderatorId === guild.client.user?.id;
    guarded(() => {
        var _a, _b, _c, _d;
        (_a = data.warnings)[_b = guild.id] ?? (_a[_b] = {});
        const list = (_c = data.warnings[guild.id])[_d = member.id] ?? (_c[_d] = []);
        list.push({ reason: reason.slice(0, 200), moderatorId, at });
        if (list.length > 50)
            list.splice(0, list.length - 50);
    });
    const count = activeWarnings(guild.id, member.id).length;
    await database_1.db.moderationLog.create({ data: { guildId: guild.id, moderatorId, targetId: member.id, action: 'warn', reason } }).catch(() => { });
    const step = punishmentFor(guild.id, count);
    const dm = (text) => Promise.resolve().then(() => member.send(text)).catch(() => { });
    const appeal = (info, tell) => (0, sanctionNotice_1.noticeSanction)(guild, { ...info, userId: member.id, by: moderatorId, warnAt: at }, tell);
    const link = (n) => n ? `\n\n잘못된 제재라고 생각하면 여기에 사정을 적어 주세요: ${n.url}` : '';
    let punished = false, punishError, notice = null;
    if (step) {
        const me = await guild.members.fetchMe();
        const why = `경고 ${count}회 누적`;
        if (step.action === 'timeout')
            punishError = timeoutBlocker(member, me);
        else if (member.id === guild.ownerId || member.permissions.has(discord_js_1.PermissionFlagsBits.Administrator))
            punishError = '서버 주인이나 관리자는 자동으로 처리할 수 없어요.';
        else if (step.action === 'kick' && !member.kickable)
            punishError = '봇이 이 멤버를 추방할 수 없어요. 권한과 역할 순서를 확인해주세요.';
        else if (step.action === 'ban' && !member.bannable)
            punishError = '봇이 이 멤버를 차단할 수 없어요. 권한과 역할 순서를 확인해주세요.';
        if (!punishError) {
            notice = await appeal({ kind: step.action, reason: `${why} · 마지막 사유: ${reason.slice(0, 200)}`, until: step.action === 'timeout' ? Date.now() + step.minutes * 60000 : undefined }, !s.dmNotice);
            if (s.dmNotice)
                await dm(`⚠️ **${guild.name}** 서버에서 경고가 ${count}회 쌓여 ${punishText(step)} 처리되었어요.\n마지막 사유: ${reason.slice(0, 200)}${link(notice)}`);
            try {
                if (step.action === 'timeout')
                    await member.timeout(step.minutes * 60000, why);
                else if (step.action === 'kick')
                    await member.kick(why);
                else
                    await member.ban({ reason: why });
                punished = true;
            }
            catch {
                notice?.drop();
                notice = null;
                punishError = `${exports.PUNISH_LABELS[step.action]}에 실패했어요. 봇 권한과 역할 순서를 확인해주세요.`;
            }
        }
    }
    if (!punished) {
        const mine = !step && !auto && !o.quiet;
        notice = await appeal({ kind: 'warn', reason: reason.slice(0, 200) }, mine && !s.dmNotice);
        if (mine && s.dmNotice)
            await dm(`⚠️ **${guild.name}** 서버에서 경고를 받았어요. (유효한 경고 ${count}회)\n사유: ${reason.slice(0, 200)}${link(notice)}`);
    }
    const next = nextPunishment(guild.id, count);
    await log(guild, '⚠️ 경고', [
        { name: '대상', value: `<@${member.id}> (${member.id})`, inline: true },
        { name: '처리자', value: moderatorId === guild.client.user?.id ? '자동 관리' : `<@${moderatorId}>`, inline: true },
        { name: '누적', value: `${count}회`, inline: true },
        { name: '사유', value: reason.slice(0, 1000) || '없음' },
        ...(step && punished ? [{ name: '자동 제재', value: punishText(step) }] : step && punishError ? [{ name: '자동 제재 실패', value: punishError }] : []),
    ]);
    return {
        count, punishment: step, punished, punishError, next, at, appealUrl: notice?.url,
        timedOut: punished && step?.action === 'timeout', timeoutError: step?.action === 'timeout' ? punishError : undefined, timeoutMinutes: step?.minutes ?? s.timeoutMinutes, limit: s.warnLimit,
    };
}
function warnResultText(r) {
    if (r.punishment && r.punished)
        return `경고 ${r.count}회 누적으로 ${punishText(r.punishment)} 처리되었어요.`;
    if (r.punishment && r.punishError)
        return `자동 제재 실패: ${r.punishError}`;
    return r.next ? `다음 제재: 경고 ${r.next.count}회에 ${punishText(r.next)}` : '';
}
const recent = new Map();
const INVITE = /(discord\.gg|discord(app)?\.com\/invite)\/\S+/i;
const LINK = /https?:\/\/\S+/gi;
let lastPrune = 0;
function checkMessage(guildId, userId, content, now = Date.now(), meta = {}) {
    const s = autoModSettings(guildId);
    if (!s.enabled)
        return undefined;
    if (meta.channelId && s.ignoredChannelIds.includes(meta.channelId))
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
    if (s.mentions && (meta.mentions || 0) >= s.mentionLimit)
        return hit(`멘션 폭탄(${meta.mentions}명)`);
    if (s.allLinks) {
        const bad = (content.match(LINK) || []).find(u => { try {
            const h = new URL(u).hostname.toLowerCase().replace(/^www\./, '');
            return !s.allowedDomains.some(d => h === d || h.endsWith('.' + d));
        }
        catch {
            return true;
        } });
        if (bad)
            return '허용되지 않은 링크';
    }
    if (s.caps) {
        const letters = content.replace(/[^A-Za-z]/g, '');
        if (letters.length >= 12 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.75)
            return '대문자 도배';
        if (/(.)\1{14,}/su.test(content.replace(/\s/g, '')))
            return '같은 글자 도배';
    }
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
let rehearsal = null;
function setRehearsal(fn) { rehearsal = fn; }
async function handleAutoMod(message) {
    if (!message.guild || message.author.bot || message.webhookId || message.system || (0, serverLog_1.isQuietDeleted)(message.id))
        return;
    if (!autoModSettings(message.guild.id).enabled)
        return;
    const member = message.member ?? await message.guild.members.fetch(message.author.id).catch(() => null);
    if (!member)
        return;
    const s = autoModSettings(message.guild.id);
    if (member.permissions.has(discord_js_1.PermissionFlagsBits.ManageMessages) || member.roles.cache.some(r => s.exemptRoleIds.includes(r.id)))
        return;
    const mentions = message.mentions.users.filter(u => u.id !== member.id).size + message.mentions.roles.size + (message.mentions.everyone ? 5 : 0);
    const reason = checkMessage(message.guild.id, member.id, message.content || '', Date.now(), { mentions, channelId: message.channelId });
    if (!reason)
        return;
    if (rehearsal?.(message, member, reason))
        return;
    (0, serverLog_1.quietDelete)(message.id);
    await message.delete().catch(() => { });
    const result = await addWarning(member, `자동 관리: ${reason}`, message.client.user.id);
    const key = `${message.guild.id}:${member.id}`, now = Date.now();
    if ((lastNotice.get(key) || 0) > now - 5000 && !result.punished)
        return;
    lastNotice.set(key, now);
    if (lastNotice.size > 1000)
        for (const [k, at] of lastNotice)
            if (at < now - 60000)
                lastNotice.delete(k);
    const extra = result.punishment && result.punished ? ` · ${punishText(result.punishment)} 처리되었어요.` : result.next ? ` (경고 ${result.next.count}회에 ${punishText(result.next)})` : '';
    const text = `⚠️ <@${member.id}> 님, ${reason}(으)로 메시지를 지웠어요. 경고 ${result.count}회` + extra;
    if (!('send' in message.channel))
        return;
    const notice = await message.channel.send({ content: text, allowedMentions: { users: [member.id] } }).catch(() => null);
    if (notice) {
        const t = setTimeout(() => { void notice.delete().catch(() => { }); }, 8000);
        t.unref();
    }
}
(0, jsonStore_1.cleanOnLeave)(id => {
    const settings = (0, jsonStore_1.dropKey)(data.guilds, id), warnings = (0, jsonStore_1.dropKey)(data.warnings, id);
    if (settings || warnings)
        save();
    return settings || warnings;
});
