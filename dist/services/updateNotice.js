"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.postableEntries = exports.NOTICE_COLOR = void 0;
exports.updateNotice = updateNotice;
exports.setUpdateNotice = setUpdateNotice;
exports.pendingEntries = pendingEntries;
exports.noticeEmbed = noticeEmbed;
exports.noticeButtons = noticeButtons;
exports.announcePendingUpdates = announcePendingUpdates;
exports.postUpdateNow = postUpdateNow;
exports.startUpdateNotices = startUpdateNotices;
const jsonStore_1 = require("../utils/jsonStore");
const bots_1 = require("../bots");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const discord_js_1 = require("discord.js");
const changelog_1 = require("./changelog");
const dashboardLink_1 = require("../utils/dashboardLink");
const file = () => path.resolve(process.env.UPDATE_NOTICE_FILE || 'data/update-notices.json');
const MAX_AT_ONCE = 5;
exports.NOTICE_COLOR = 0xb9a7f5;
function load() {
    try {
        return JSON.parse(fs.readFileSync(file(), 'utf8')) || {};
    }
    catch {
        return {};
    }
}
function save(all) {
    fs.mkdirSync(path.dirname(file()), { recursive: true });
    const tmp = file() + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(all, null, 2), 'utf8');
    fs.renameSync(tmp, file());
}
function norm(s) {
    return { channelId: s?.channelId, roleId: s?.roleId, enabled: !!s?.enabled, posted: [...(s?.posted || [])], lastPostedAt: s?.lastPostedAt };
}
function updateNotice(guildId) {
    return norm(load()[guildId]);
}
function setUpdateNotice(guildId, patch) {
    const all = load();
    const cur = norm(all[guildId]);
    const turningOn = patch.enabled === true && !cur.enabled;
    if (patch.channelId !== undefined)
        cur.channelId = patch.channelId || undefined;
    if (patch.roleId !== undefined)
        cur.roleId = patch.roleId || undefined;
    if (patch.enabled !== undefined)
        cur.enabled = patch.enabled;
    if (turningOn || !all[guildId])
        cur.posted = changelog_1.CHANGELOG.map(e => e.id);
    all[guildId] = cur;
    save(all);
    return cur;
}
function markPosted(guildId, ids) {
    const all = load();
    const cur = norm(all[guildId]);
    cur.posted = [...new Set([...(cur.posted || []), ...ids])];
    cur.lastPostedAt = Date.now();
    all[guildId] = cur;
    save(all);
}
const postableEntries = () => changelog_1.CHANGELOG.filter(e => (0, changelog_1.levelOf)(e) !== 'normal');
exports.postableEntries = postableEntries;
function pendingEntries(guildId) {
    const s = updateNotice(guildId);
    const done = new Set(s.posted);
    return changelog_1.CHANGELOG.filter(e => (0, changelog_1.levelOf)(e) === 'major' && !done.has(e.id)).reverse();
}
function dashboardLink(page) {
    const raw = process.env.PUBLIC_DASHBOARD_URL?.trim();
    if (!raw)
        return null;
    try {
        const u = new URL(raw);
        u.hash = page || 'updates';
        return u.toString();
    }
    catch {
        return null;
    }
}
function noticeEmbed(entry, client) {
    const e = new discord_js_1.EmbedBuilder()
        .setColor(exports.NOTICE_COLOR)
        .setAuthor({ name: '🛠 민쭌봇 업데이트 안내', ...(client?.user ? { iconURL: client.user.displayAvatarURL() } : {}) })
        .setTitle(`✨ ${entry.title}`.slice(0, 256))
        .setDescription(entry.summary.slice(0, 4000))
        .setFooter({ text: `${entry.date} 업데이트` })
        .setTimestamp(new Date(`${entry.date}T12:00:00+09:00`));
    if (entry.items.length)
        e.addFields({ name: '📌 바뀐 점', value: entry.items.map(x => `• ${x}`).join('\n').slice(0, 1024) });
    const how = [];
    if (entry.command)
        how.push(`명령어: **${entry.command}**`);
    const link = entry.page ? dashboardLink(entry.page) : null;
    if (link)
        how.push(`대시보드: [바로 가기](${link})`);
    if (how.length)
        e.addFields({ name: '🔗 써 보기', value: how.join('\n') });
    return e;
}
async function noticeChannel(guild, channelId) {
    if (!channelId)
        return null;
    const c = guild.channels.cache.get(channelId) ?? await guild.channels.fetch(channelId).catch(() => null);
    if (!c || (c.type !== discord_js_1.ChannelType.GuildText && c.type !== discord_js_1.ChannelType.GuildAnnouncement))
        return null;
    const me = guild.members.me ?? await guild.members.fetchMe().catch(() => null);
    if (!me || !c.permissionsFor(me)?.has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.EmbedLinks]))
        return null;
    return c;
}
async function send(client, guild, s, entries) {
    const ch = await noticeChannel(guild, s.channelId);
    if (!ch)
        throw new Error('공지 채널을 찾지 못했거나 봇에 보기·메시지 보내기·임베드 권한이 없어요.');
    const role = s.roleId && guild.roles.cache.has(s.roleId) ? s.roleId : null;
    await ch.send({
        content: role ? `<@&${role}> 민쭌봇이 업데이트됐어요!` : undefined,
        embeds: entries.slice(0, 10).map(e => noticeEmbed(e, guild.client)),
        components: noticeButtons(entries.slice(0, 10), guild.id),
        allowedMentions: role ? { roles: [role] } : { parse: [] },
    });
}
function noticeButtons(entries, guildId) {
    const seen = new Set(), links = [];
    for (const e of entries)
        if (e.page && !seen.has(e.page) && links.length < 5) {
            seen.add(e.page);
            links.push([e.page, e.title.slice(0, 70), '✨']);
        }
    return (0, dashboardLink_1.dashboardRows)(links.length ? links : [['updates', '새 소식 모두 보기', '🔔']], guildId);
}
let running = false;
async function announcePendingUpdates(client) {
    if (running)
        return;
    running = true;
    try {
        for (const [guildId, s] of Object.entries(load())) {
            if (!s.enabled || !s.channelId)
                continue;
            const guild = (0, bots_1.botFor)('manager', guildId, client).guilds.cache.get(guildId) ?? client.guilds.cache.get(guildId);
            if (!guild)
                continue;
            const pend = pendingEntries(guildId);
            if (!pend.length)
                continue;
            const toPost = pend.slice(-MAX_AT_ONCE);
            try {
                await send(client, guild, s, toPost);
                markPosted(guildId, pend.map(e => e.id));
                console.log(`[업데이트 공지] ${guild.name}: ${toPost.length}개 올림`);
            }
            catch (err) {
                console.warn(`[업데이트 공지] ${guild.name}: 올리지 못했어요 -`, err.message);
            }
        }
    }
    finally {
        running = false;
    }
}
async function postUpdateNow(client, guild, entryId) {
    const s = updateNotice(guild.id);
    if (!s.channelId)
        throw new Error('공지 채널을 먼저 정해 주세요.');
    const entry = entryId ? (0, exports.postableEntries)().find(e => e.id === entryId) : changelog_1.CHANGELOG.find(e => (0, changelog_1.levelOf)(e) === 'major');
    if (!entry)
        throw new Error('그 소식을 찾지 못했어요.');
    await send(client, guild, s, [entry]);
    markPosted(guild.id, [entry.id]);
    return entry;
}
function startUpdateNotices(client, delayMs = 15000) {
    setTimeout(() => { announcePendingUpdates(client).catch(err => console.warn('[업데이트 공지] 실패:', err)); }, delayMs).unref?.();
}
(0, jsonStore_1.cleanOnLeave)(id => { const d = load(); return (0, jsonStore_1.dropKey)(d, id) && (save(d), true); });
