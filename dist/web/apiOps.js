"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.opsAdminActions = exports.opsActions = void 0;
exports.opsState = opsState;
const discord_js_1 = require("discord.js");
const moderation_1 = require("../services/moderation");
const verification_1 = require("../services/verification");
const sticky_1 = require("../services/sticky");
const serverBackup_1 = require("../services/serverBackup");
const announcements_1 = require("../services/announcements");
const ID = /^\d{5,25}$/;
const fail = (m) => { throw new Error(m); };
const bool = (v, what) => typeof v === 'boolean' ? v : fail(`${what} 값을 확인해주세요.`);
const int = (v, lo, hi, what) => { const n = typeof v === 'string' ? Number(v) : v; return typeof n === 'number' && Number.isInteger(n) && n >= lo && n <= hi ? n : fail(`${what}은(는) ${lo}~${hi} 사이의 정수로 입력해주세요.`); };
const text = (v, max, what, min = 1) => typeof v === 'string' && v.trim().length >= min && v.length <= max ? v.trim() : fail(`${what}은(는) ${min}~${max}자로 입력해주세요.`);
function textChannel(guild, v) {
    const c = guild.channels.cache.get(String(v ?? ''));
    return c && (c.type === discord_js_1.ChannelType.GuildText || c.type === discord_js_1.ChannelType.GuildAnnouncement) ? c : fail('채팅 채널을 선택해주세요.');
}
function assignableRole(guild, v) {
    const r = guild.roles.cache.get(String(v ?? '')) ?? fail('역할을 선택해주세요.');
    const me = guild.members.me;
    if (r.id === guild.id || r.managed || (me && r.position >= me.roles.highest.position))
        fail(`봇이 ${r.name} 역할을 줄 수 없어요. 봇 역할을 더 위로 올려 주세요.`);
    return r;
}
const color = (v) => { const h = String(v || '5865F2').replace(/^#/, ''); return /^[0-9a-fA-F]{6}$/.test(h) ? parseInt(h, 16) : fail('색상은 6자리 값으로 입력해주세요.'); };
const mode = (v) => v === 'full' ? 'full' : 'missing';
function opsState(guild) {
    return {
        verify: (0, verification_1.verifySettings)(guild.id),
        stickies: (0, sticky_1.listStickies)(guild.id).map(({ lastMessageId, ...s }) => s),
        backups: (0, serverBackup_1.listBackups)(guild.id).map(serverBackup_1.backupSummary),
        backupAuto: (0, serverBackup_1.backupAuto)(guild.id),
        restore: (0, serverBackup_1.restoreStatus)(guild.id),
        botPerms: { manageRoles: !!guild.members.me?.permissions.has(discord_js_1.PermissionFlagsBits.ManageRoles), manageChannels: !!guild.members.me?.permissions.has(discord_js_1.PermissionFlagsBits.ManageChannels), kick: !!guild.members.me?.permissions.has(discord_js_1.PermissionFlagsBits.KickMembers), ban: !!guild.members.me?.permissions.has(discord_js_1.PermissionFlagsBits.BanMembers) },
    };
}
exports.opsActions = {
    'automod.filters': c => {
        const domains = Array.isArray(c.b.allowedDomains) ? c.b.allowedDomains.map((d) => (0, moderation_1.normalizeDomain)(String(d))) : (0, moderation_1.autoModSettings)(c.guild.id).allowedDomains;
        const ignored = Array.isArray(c.b.ignoredChannelIds) ? c.b.ignoredChannelIds.map((x) => { const s = String(x); return ID.test(s) && c.guild.channels.cache.has(s) ? s : fail('채널을 다시 골라주세요.'); }) : (0, moderation_1.autoModSettings)(c.guild.id).ignoredChannelIds;
        (0, moderation_1.setAutoMod)(c.guild.id, { mentions: bool(c.b.mentions, '멘션 폭탄'), mentionLimit: int(c.b.mentionLimit, 2, 50, '멘션 한도'), allLinks: bool(c.b.allLinks, '모든 링크 차단'), caps: bool(c.b.caps, '글자 도배'), allowedDomains: domains, ignoredChannelIds: ignored });
    },
    'automod.punish': c => {
        const list = (Array.isArray(c.b.punishments) ? c.b.punishments : []).map((p) => ({ count: int(p?.count, 1, 50, '경고 횟수'), action: ['timeout', 'kick', 'ban'].includes(p?.action) ? p.action : fail('제재 종류를 골라주세요.'), ...(p?.action === 'timeout' ? { minutes: int(p.minutes, 1, 40320, '타임아웃 시간(분)') } : {}) }));
        (0, moderation_1.setAutoMod)(c.guild.id, { punishments: list, warnExpireDays: int(c.b.warnExpireDays, 0, 365, '경고 만료(일)'), dmNotice: bool(c.b.dmNotice, 'DM 알림') });
    },
    'verify.set': async (c) => {
        const cur = (0, verification_1.verifySettings)(c.guild.id);
        const roleId = c.b.roleId ? assignableRole(c.guild, c.b.roleId).id : undefined;
        const unverifiedRoleId = c.b.unverifiedRoleId ? assignableRole(c.guild, c.b.unverifiedRoleId).id : undefined;
        const channelId = c.b.channelId ? textChannel(c.guild, c.b.channelId).id : undefined;
        const enabled = bool(c.b.enabled, '입장 인증');
        let made = [], ids = { channelId: channelId ?? cur.channelId, roleId: roleId ?? cur.roleId };
        if (enabled && (!ids.channelId || !ids.roleId)) {
            const r = await (0, verification_1.ensureVerifySetup)(c.guild, ids);
            made = r.made;
            ids = { channelId: r.channelId, roleId: r.roleId };
        }
        const m = c.b.mode === 'math' ? 'math' : 'button';
        (0, verification_1.setVerify)(c.guild.id, { enabled, ...ids, unverifiedRoleId, mode: m, minAccountDays: int(c.b.minAccountDays, 0, 365, '최소 계정 나이'), title: c.b.title ? text(c.b.title, 200, '제목') : verification_1.DEFAULT_TITLE, message: c.b.message ? text(c.b.message, 2000, '안내 문구') : verification_1.DEFAULT_MESSAGE });
        if (enabled && (c.b.post === true || !cur.panelMessageId))
            await (0, verification_1.postVerifyPanel)(c.guild);
        return { made };
    },
    'verify.panel': c => (0, verification_1.postVerifyPanel)(c.guild),
    'sticky.set': async (c) => {
        const ch = textChannel(c.guild, c.b.channelId);
        (0, sticky_1.setSticky)({ guildId: c.guild.id, channelId: ch.id, title: c.b.title ? text(c.b.title, 200, '제목') : '', content: text(c.b.content, 2000, '내용'), color: color(c.b.color), creatorId: c.userId });
        await (0, sticky_1.repost)(c.client, ch.id);
    },
    'sticky.toggle': async (c) => {
        const s = (0, sticky_1.toggleSticky)(c.guild.id, String(c.b.channelId || ''), bool(c.b.enabled, '켜기'));
        if (s.enabled)
            await (0, sticky_1.repost)(c.client, s.channelId);
        else
            await (0, sticky_1.deleteStickyMessage)(c.client, s);
    },
    'sticky.repost': c => (0, sticky_1.repost)(c.client, String(c.b.channelId || '')),
    'sticky.remove': async (c) => { const old = (0, sticky_1.removeSticky)(c.guild.id, String(c.b.channelId || '')); await (0, sticky_1.deleteStickyMessage)(c.client, old); },
    'backup.create': c => (0, serverBackup_1.backupSummary)((0, serverBackup_1.createBackup)(c.guild, typeof c.b.name === 'string' ? c.b.name.slice(0, 50) : '', c.userId)),
    'backup.remove': c => (0, serverBackup_1.removeBackup)(c.guild.id, String(c.b.id || '')),
    'backup.auto': c => (0, serverBackup_1.setBackupAuto)(c.guild.id, bool(c.b.auto, '자동 백업')),
    'backup.preview': c => { const p = (0, serverBackup_1.planRestore)(c.guild, (0, serverBackup_1.getBackup)(c.guild.id, String(c.b.id || '')), mode(c.b.mode)); return { ...p, total: (0, serverBackup_1.planTotal)(p) }; },
    'backup.restore': c => {
        if (c.b.confirm !== '복원')
            fail('확인 칸에 "복원"이라고 적어야 복원해요.');
        return (0, serverBackup_1.restoreBackup)(c.guild, String(c.b.id || ''), mode(c.b.mode), c.userId);
    },
    'backup.data': c => (0, serverBackup_1.getBackup)(c.guild.id, String(c.b.id || '')),
    'announcement.pause': c => (0, announcements_1.pauseAnnouncement)(c.guild.id, String(c.b.id || ''), bool(c.b.paused, '멈춤')),
    'announcement.send': c => (0, announcements_1.sendAnnouncementNow)(c.client, c.guild.id, String(c.b.id || '')),
};
exports.opsAdminActions = ['backup.create', 'backup.remove', 'backup.auto', 'backup.preview', 'backup.restore', 'backup.data'];
