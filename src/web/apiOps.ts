import { ChannelType, PermissionFlagsBits, type Client, type Guild, type GuildMember } from 'discord.js';
import { autoModSettings, setAutoMod, normalizeDomain, type Punishment } from '../services/moderation';
import { DEFAULT_MESSAGE, DEFAULT_TITLE, ensureVerifySetup, postVerifyPanel, setVerify, verifySettings, type VerifyMode } from '../services/verification';
import { deleteStickyMessage, listStickies, removeSticky, repost, setSticky, toggleSticky } from '../services/sticky';
import { backupAuto, backupSummary, createBackup, getBackup, listBackups, planRestore, planTotal, removeBackup, restoreBackup, restoreStatus, setBackupAuto, type RestoreMode } from '../services/serverBackup';
import { pauseAnnouncement, sendAnnouncementNow } from '../services/announcements';

// 웹 대시보드 서버 운영 화면(자동 관리 강화·입장 인증·고정 메시지·서버 백업·예약 공지 보강).
// 디스코드 명령어(/자동관리, /입장인증, /고정메시지, /서버백업, /예약공지)와 같은 함수를 써요.

type Ctx = { client: Client; guild: Guild; member: GuildMember | null; userId: string; b: any };
const ID = /^\d{5,25}$/;
const fail = (m: string): never => { throw new Error(m); };
const bool = (v: unknown, what: string) => typeof v === 'boolean' ? v : fail(`${what} 값을 확인해주세요.`);
const int = (v: unknown, lo: number, hi: number, what: string) => { const n = typeof v === 'string' ? Number(v) : v; return typeof n === 'number' && Number.isInteger(n) && n >= lo && n <= hi ? n : fail(`${what}은(는) ${lo}~${hi} 사이의 정수로 입력해주세요.`); };
const text = (v: unknown, max: number, what: string, min = 1) => typeof v === 'string' && v.trim().length >= min && v.length <= max ? v.trim() : fail(`${what}은(는) ${min}~${max}자로 입력해주세요.`);
function textChannel(guild: Guild, v: unknown) {
    const c = guild.channels.cache.get(String(v ?? ''));
    return c && (c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement) ? c : fail('채팅 채널을 선택해주세요.');
}
function assignableRole(guild: Guild, v: unknown) {
    const r = guild.roles.cache.get(String(v ?? '')) ?? fail('역할을 선택해주세요.');
    const me = guild.members.me;
    if (r.id === guild.id || r.managed || (me && r.position >= me.roles.highest.position)) fail(`봇이 ${r.name} 역할을 줄 수 없어요. 봇 역할을 더 위로 올려 주세요.`);
    return r;
}
const color = (v: unknown) => { const h = String(v || '5865F2').replace(/^#/, ''); return /^[0-9a-fA-F]{6}$/.test(h) ? parseInt(h, 16) : fail('색상은 6자리 값으로 입력해주세요.'); };
const mode = (v: unknown): RestoreMode => v === 'full' ? 'full' : 'missing';

export function opsState(guild: Guild) {
    return {
        verify: verifySettings(guild.id),
        stickies: listStickies(guild.id).map(({ lastMessageId, ...s }) => s),
        backups: listBackups(guild.id).map(backupSummary),
        backupAuto: backupAuto(guild.id),
        restore: restoreStatus(guild.id),
        botPerms: { manageRoles: !!guild.members.me?.permissions.has(PermissionFlagsBits.ManageRoles), manageChannels: !!guild.members.me?.permissions.has(PermissionFlagsBits.ManageChannels), kick: !!guild.members.me?.permissions.has(PermissionFlagsBits.KickMembers), ban: !!guild.members.me?.permissions.has(PermissionFlagsBits.BanMembers) },
    };
}

export const opsActions: Record<string, (c: Ctx) => Promise<unknown> | unknown> = {
    // 자동 검열 강화
    'automod.filters': c => {
        const domains = Array.isArray(c.b.allowedDomains) ? c.b.allowedDomains.map((d: unknown) => normalizeDomain(String(d))) : autoModSettings(c.guild.id).allowedDomains;
        const ignored = Array.isArray(c.b.ignoredChannelIds) ? c.b.ignoredChannelIds.map((x: unknown) => { const s = String(x); return ID.test(s) && c.guild.channels.cache.has(s) ? s : fail('채널을 다시 골라주세요.'); }) : autoModSettings(c.guild.id).ignoredChannelIds;
        setAutoMod(c.guild.id, { mentions: bool(c.b.mentions, '멘션 폭탄'), mentionLimit: int(c.b.mentionLimit, 2, 50, '멘션 한도'), allLinks: bool(c.b.allLinks, '모든 링크 차단'), caps: bool(c.b.caps, '글자 도배'), allowedDomains: domains, ignoredChannelIds: ignored });
    },
    'automod.punish': c => {
        const list: Punishment[] = (Array.isArray(c.b.punishments) ? c.b.punishments : []).map((p: any) => ({ count: int(p?.count, 1, 50, '경고 횟수'), action: ['timeout', 'kick', 'ban'].includes(p?.action) ? p.action : fail('제재 종류를 골라주세요.'), ...(p?.action === 'timeout' ? { minutes: int(p.minutes, 1, 40320, '타임아웃 시간(분)') } : {}) }));
        setAutoMod(c.guild.id, { punishments: list, warnExpireDays: int(c.b.warnExpireDays, 0, 365, '경고 만료(일)'), dmNotice: bool(c.b.dmNotice, 'DM 알림') });
    },
    // 입장 인증
    'verify.set': async c => {
        const cur = verifySettings(c.guild.id);
        const roleId = c.b.roleId ? assignableRole(c.guild, c.b.roleId).id : undefined;
        const unverifiedRoleId = c.b.unverifiedRoleId ? assignableRole(c.guild, c.b.unverifiedRoleId).id : undefined;
        const channelId = c.b.channelId ? textChannel(c.guild, c.b.channelId).id : undefined;
        const enabled = bool(c.b.enabled, '입장 인증');
        let made: string[] = [], ids = { channelId: channelId ?? cur.channelId, roleId: roleId ?? cur.roleId };
        if (enabled && (!ids.channelId || !ids.roleId)) { const r = await ensureVerifySetup(c.guild, ids); made = r.made; ids = { channelId: r.channelId, roleId: r.roleId }; }
        const m = c.b.mode === 'math' ? 'math' : 'button' as VerifyMode;
        setVerify(c.guild.id, { enabled, ...ids, unverifiedRoleId, mode: m, minAccountDays: int(c.b.minAccountDays, 0, 365, '최소 계정 나이'), title: c.b.title ? text(c.b.title, 200, '제목') : DEFAULT_TITLE, message: c.b.message ? text(c.b.message, 2000, '안내 문구') : DEFAULT_MESSAGE });
        if (enabled && (c.b.post === true || !cur.panelMessageId)) await postVerifyPanel(c.guild);
        return { made };
    },
    'verify.panel': c => postVerifyPanel(c.guild),
    // 고정 메시지
    'sticky.set': async c => {
        const ch = textChannel(c.guild, c.b.channelId);
        setSticky({ guildId: c.guild.id, channelId: ch.id, title: c.b.title ? text(c.b.title, 200, '제목') : '', content: text(c.b.content, 2000, '내용'), color: color(c.b.color), creatorId: c.userId });
        await repost(c.client, ch.id);
    },
    'sticky.toggle': async c => {
        const s = toggleSticky(c.guild.id, String(c.b.channelId || ''), bool(c.b.enabled, '켜기'));
        if (s.enabled) await repost(c.client, s.channelId); else await deleteStickyMessage(c.client, s);
    },
    'sticky.repost': c => repost(c.client, String(c.b.channelId || '')),
    'sticky.remove': async c => { const old = removeSticky(c.guild.id, String(c.b.channelId || '')); await deleteStickyMessage(c.client, old); },
    // 서버 백업
    'backup.create': c => backupSummary(createBackup(c.guild, typeof c.b.name === 'string' ? c.b.name.slice(0, 50) : '', c.userId)),
    'backup.remove': c => removeBackup(c.guild.id, String(c.b.id || '')),
    'backup.auto': c => setBackupAuto(c.guild.id, bool(c.b.auto, '자동 백업')),
    'backup.preview': c => { const p = planRestore(c.guild, getBackup(c.guild.id, String(c.b.id || '')), mode(c.b.mode)); return { ...p, total: planTotal(p) }; },
    'backup.restore': c => {
        if (c.b.confirm !== '복원') fail('확인 칸에 "복원"이라고 적어야 복원해요.');
        return restoreBackup(c.guild, String(c.b.id || ''), mode(c.b.mode), c.userId);
    },
    'backup.data': c => getBackup(c.guild.id, String(c.b.id || '')),
    // 예약 공지 보강
    'announcement.pause': c => pauseAnnouncement(c.guild.id, String(c.b.id || ''), bool(c.b.paused, '멈춤')),
    'announcement.send': c => sendAnnouncementNow(c.client, c.guild.id, String(c.b.id || '')),
};
// 백업 내려받기·미리보기는 어드민만(역할·권한 구조가 다 보여요). 복원도 어드민만.
export const opsAdminActions = ['backup.create', 'backup.remove', 'backup.auto', 'backup.preview', 'backup.restore', 'backup.data'];
