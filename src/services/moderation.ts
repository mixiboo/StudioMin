import { settingChanged } from '../utils/settingWatch';
import { cleanOnLeave, dropKey } from '../utils/jsonStore';
import fs from 'node:fs';
import { isQuietDeleted, logWarning, quietDelete } from './serverLog';
import path from 'node:path';
import { PermissionFlagsBits, type Guild, type GuildMember, type Message } from 'discord.js';
import { findProfanity } from './profanity';
import { db } from './database';
import { noticeSanction, type Notice } from './sanctionNotice';

export type PunishAction = 'timeout' | 'kick' | 'ban';
/** 경고가 count회가 되면 내릴 제재. minutes는 타임아웃일 때만 써요. */
export interface Punishment { count: number; action: PunishAction; minutes?: number }
export interface AutoModSettings {
    enabled: boolean; profanity: boolean; links: boolean; spam: boolean; warnLimit: number; timeoutMinutes: number; exemptRoleIds: string[];
    // 자동 검열 강화(12-19)
    mentions: boolean; mentionLimit: number; allLinks: boolean; allowedDomains: string[]; caps: boolean; ignoredChannelIds: string[];
    // 경고 누적 제재(12-19): 비어 있으면 예전처럼 warnLimit회마다 타임아웃
    punishments: Punishment[]; warnExpireDays: number; dmNotice: boolean;
}
export const PUNISH_LABELS: Record<PunishAction, string> = { timeout: '타임아웃', kick: '추방', ban: '차단' };
export interface Warning { reason: string; moderatorId: string; at: number }
type Data = { guilds: Record<string, Partial<AutoModSettings>>; warnings: Record<string, Record<string, Warning[]>> };
const file = path.resolve(process.env.AUTOMOD_FILE || 'data/automod.json');
let data: Data = { guilds: {}, warnings: {} };
if (fs.existsSync(file)) {
    const loaded = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.guilds !== 'object' || typeof loaded.warnings !== 'object') throw new Error('자동 관리 설정 파일 형식이 잘못되었습니다.');
    data = loaded;
}
function save() { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(data)); fs.renameSync(file + '.tmp', file); }
function guarded<T>(fn: () => T): T { const old = structuredClone(data); try { const r = fn(); save(); return r; } catch (e) { data = old; throw e; } }

export function autoModSettings(guildId: string): AutoModSettings {
    return {
        enabled: false, profanity: true, links: true, spam: true, warnLimit: 3, timeoutMinutes: 10, exemptRoleIds: [],
        mentions: true, mentionLimit: 5, allLinks: false, allowedDomains: [], caps: false, ignoredChannelIds: [],
        punishments: [], warnExpireDays: 0, dmNotice: !!data.guilds[guildId], // 저절로 보내는 DM은 처음에 꺼 둬요. 예전에 자동 관리를 저장한 서버는 쓰던 대로 켜 둬요.
        ...data.guilds[guildId],
    };
}
/** "https://www.YouTube.com/abc" → "youtube.com" 처럼 도메인만 남겨요. */
export function normalizeDomain(text: string) {
    const d = text.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#:]/)[0];
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) || d.length > 100) throw new Error('도메인은 youtube.com 같은 모양으로 입력해주세요.');
    return d;
}
function checkPunishments(list: Punishment[]) {
    if (!Array.isArray(list) || list.length > 10) throw new Error('제재 단계는 10개까지 만들 수 있어요.');
    const seen = new Set<number>();
    for (const p of list) {
        if (!Number.isInteger(p.count) || p.count < 1 || p.count > 50) throw new Error('제재 경고 횟수는 1~50회로 입력해주세요.');
        if (seen.has(p.count)) throw new Error(`경고 ${p.count}회 단계가 이미 있어요.`);
        seen.add(p.count);
        if (!['timeout', 'kick', 'ban'].includes(p.action)) throw new Error('제재 종류를 골라주세요.');
        if (p.action === 'timeout' && (!Number.isInteger(p.minutes) || p.minutes! < 1 || p.minutes! > 40320)) throw new Error('타임아웃 시간은 1분~28일(40320분)로 입력해주세요.');
    }
    return [...list].sort((a, b) => a.count - b.count).map(p => p.action === 'timeout' ? { count: p.count, action: p.action, minutes: p.minutes } : { count: p.count, action: p.action });
}
export function setAutoMod(guildId: string, patch: Partial<AutoModSettings>) {
    const next = { ...autoModSettings(guildId), ...patch };
    if (!Number.isInteger(next.warnLimit) || next.warnLimit < 1 || next.warnLimit > 20) throw new Error('경고 한도는 1~20회로 입력해주세요.');
    if (!Number.isInteger(next.timeoutMinutes) || next.timeoutMinutes < 1 || next.timeoutMinutes > 40320) throw new Error('타임아웃 시간은 1분~28일(40320분)로 입력해주세요.');
    if (next.exemptRoleIds.length > 25) throw new Error('예외 역할은 25개까지 지정할 수 있어요.');
    if (!Number.isInteger(next.mentionLimit) || next.mentionLimit < 2 || next.mentionLimit > 50) throw new Error('멘션 한도는 2~50개로 입력해주세요.');
    if (next.allowedDomains.length > 30) throw new Error('허용 도메인은 30개까지 넣을 수 있어요.');
    next.allowedDomains = [...new Set(next.allowedDomains.map(normalizeDomain))];
    if (next.ignoredChannelIds.length > 25) throw new Error('검사 제외 채널은 25개까지 지정할 수 있어요.');
    if (!Number.isInteger(next.warnExpireDays) || next.warnExpireDays < 0 || next.warnExpireDays > 365) throw new Error('경고 만료는 0~365일로 입력해주세요. 0은 만료 없음이에요.');
    next.punishments = checkPunishments(next.punishments);
    const before = autoModSettings(guildId), saved = guarded(() => (data.guilds[guildId] = next)); settingChanged('automod', guildId, before, saved); return saved;
}

export function warningsOf(guildId: string, userId: string): Warning[] { return data.warnings[guildId]?.[userId] || []; }
/** 만료되지 않은 경고. 경고 만료(warnExpireDays)가 0이면 전부예요. 제재 횟수는 이걸로 세요. */
export function activeWarnings(guildId: string, userId: string, now = Date.now()): Warning[] {
    const days = autoModSettings(guildId).warnExpireDays, list = warningsOf(guildId, userId);
    return days ? list.filter(w => w.at > now - days * 86_400_000) : list;
}
/** 경고를 받은 사용자 목록(최근 경고 순). count는 유효한 경고, total은 전체 기록이에요. */
export function warnedUsers(guildId: string) {
    return Object.entries(data.warnings[guildId] || {}).map(([userId, list]) => ({ userId, count: activeWarnings(guildId, userId).length, total: list.length, last: list[list.length - 1] })).sort((a, b) => (b.last?.at || 0) - (a.last?.at || 0));
}
/** 경고 count회째에 내릴 제재. 단계가 없으면 예전처럼 warnLimit회마다 타임아웃해요. */
export function punishmentFor(guildId: string, count: number): Punishment | undefined {
    const s = autoModSettings(guildId);
    if (s.punishments.length) return s.punishments.find(p => p.count === count);
    return count % s.warnLimit === 0 ? { count, action: 'timeout', minutes: s.timeoutMinutes } : undefined;
}
/** 다음 제재 단계(안내용) */
export function nextPunishment(guildId: string, count: number): Punishment | undefined {
    const s = autoModSettings(guildId);
    if (s.punishments.length) return s.punishments.find(p => p.count > count);
    const n = Math.floor(count / s.warnLimit + 1) * s.warnLimit;
    return { count: n, action: 'timeout', minutes: s.timeoutMinutes };
}
export function punishText(p: Punishment) { return p.action === 'timeout' ? `${p.minutes}분 타임아웃` : PUNISH_LABELS[p.action]; }
export function clearWarnings(guildId: string, userId: string, index?: number) {
    const list = warningsOf(guildId, userId);
    if (!list.length) throw new Error('받은 경고가 없어요.');
    if (index !== undefined && (index < 1 || index > list.length)) throw new Error(`경고 번호는 1~${list.length} 사이로 입력해주세요.`);
    return guarded(() => {
        const next = index === undefined ? [] : list.filter((_, n) => n !== index - 1);
        if (next.length) data.warnings[guildId][userId] = next; else delete data.warnings[guildId][userId];
        return next.length;
    });
}

/** 타임아웃 가능 여부를 확인합니다. 문제가 있으면 이유를 돌려줍니다. */
export function timeoutBlocker(target: GuildMember, me: GuildMember, moderator?: GuildMember): string | undefined {
    if (target.id === target.guild.ownerId) return '서버 주인은 타임아웃할 수 없어요.';
    if (target.user.bot) return '봇은 타임아웃할 수 없어요.';
    if (target.permissions.has(PermissionFlagsBits.Administrator)) return '관리자 권한이 있는 멤버는 타임아웃할 수 없어요.';
    if (!me.permissions.has(PermissionFlagsBits.ModerateMembers)) return '봇에 멤버 타임아웃 권한이 필요해요.';
    if (target.roles.highest.position >= me.roles.highest.position) return '봇 역할이 대상보다 높아야 해요.';
    if (moderator && moderator.id !== target.guild.ownerId && target.roles.highest.position >= moderator.roles.highest.position) return '나보다 높거나 같은 역할의 멤버는 처리할 수 없어요.';
    return undefined;
}

async function log(guild: Guild, title: string, fields: { name: string; value: string; inline?: boolean }[]) {
    await logWarning(guild, title, fields).catch(() => {});
}

/** 경고를 주고, 제재 단계에 닿으면 자동으로 타임아웃·추방·차단합니다. */
export async function addWarning(member: GuildMember, reason: string, moderatorId: string, moderator?: GuildMember, o: { /** 경고 DM은 부른 쪽이 보내요 */ quiet?: boolean } = {}) {
    const guild = member.guild, s = autoModSettings(guild.id), at = Date.now(), auto = moderatorId === guild.client.user?.id;
    guarded(() => {
        data.warnings[guild.id] ??= {};
        const list = data.warnings[guild.id][member.id] ??= [];
        list.push({ reason: reason.slice(0, 200), moderatorId, at });
        if (list.length > 50) list.splice(0, list.length - 50);
    });
    const count = activeWarnings(guild.id, member.id).length;
    await db.moderationLog.create({ data: { guildId: guild.id, moderatorId, targetId: member.id, action: 'warn', reason } }).catch(() => {});
    const step = punishmentFor(guild.id, count);
    const dm = (text: string) => Promise.resolve().then(() => member.send(text)).catch(() => {});
    // 이의 제기를 켠 서버면 DM에 주소를 덧붙여요. 경고 DM을 꺼 둔 서버에는 이의 제기 안내를 따로 보내요.
    const appeal = (info: { kind: 'warn' | 'timeout' | 'kick' | 'ban'; reason: string; until?: number }, tell: boolean) => noticeSanction(guild, { ...info, userId: member.id, by: moderatorId, warnAt: at }, tell);
    const link = (n: Notice | null) => n ? `\n\n잘못된 제재라고 생각하면 여기에 사정을 적어 주세요: ${n.url}` : '';
    let punished = false, punishError: string | undefined, notice: Notice | null = null;
    if (step) {
        const me = await guild.members.fetchMe();
        const why = `경고 ${count}회 누적`;
        if (step.action === 'timeout') punishError = timeoutBlocker(member, me);
        else if (member.id === guild.ownerId || member.permissions.has(PermissionFlagsBits.Administrator)) punishError = '서버 주인이나 관리자는 자동으로 처리할 수 없어요.';
        else if (step.action === 'kick' && !member.kickable) punishError = '봇이 이 멤버를 추방할 수 없어요. 권한과 역할 순서를 확인해주세요.';
        else if (step.action === 'ban' && !member.bannable) punishError = '봇이 이 멤버를 차단할 수 없어요. 권한과 역할 순서를 확인해주세요.';
        if (!punishError) {
            // 추방·차단되면 DM을 못 보내니까 먼저 알려요.
            notice = await appeal({ kind: step.action, reason: `${why} · 마지막 사유: ${reason.slice(0, 200)}`, until: step.action === 'timeout' ? Date.now() + step.minutes! * 60_000 : undefined }, !s.dmNotice);
            if (s.dmNotice) await dm(`⚠️ **${guild.name}** 서버에서 경고가 ${count}회 쌓여 ${punishText(step)} 처리되었어요.\n마지막 사유: ${reason.slice(0, 200)}${link(notice)}`);
            try {
                if (step.action === 'timeout') await member.timeout(step.minutes! * 60_000, why);
                else if (step.action === 'kick') await member.kick(why);
                else await member.ban({ reason: why });
                punished = true;
            } catch { notice?.drop(); notice = null; punishError = `${PUNISH_LABELS[step.action]}에 실패했어요. 봇 권한과 역할 순서를 확인해주세요.`; }
        }
    }
    if (!punished) {
        const mine = !step && !auto && !o.quiet; // 자동 관리 경고는 채널에 안내가 떠서 DM을 보내지 않아요
        notice = await appeal({ kind: 'warn', reason: reason.slice(0, 200) }, mine && !s.dmNotice);
        if (mine && s.dmNotice) await dm(`⚠️ **${guild.name}** 서버에서 경고를 받았어요. (유효한 경고 ${count}회)\n사유: ${reason.slice(0, 200)}${link(notice)}`);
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
        // 예전 이름(타임아웃만 있던 시절)도 그대로 돌려줘요.
        timedOut: punished && step?.action === 'timeout', timeoutError: step?.action === 'timeout' ? punishError : undefined, timeoutMinutes: step?.minutes ?? s.timeoutMinutes, limit: s.warnLimit,
    };
}
/** 경고 결과를 한 줄로 설명해요(디스코드·웹 공용). */
export function warnResultText(r: Awaited<ReturnType<typeof addWarning>>) {
    if (r.punishment && r.punished) return `경고 ${r.count}회 누적으로 ${punishText(r.punishment)} 처리되었어요.`;
    if (r.punishment && r.punishError) return `자동 제재 실패: ${r.punishError}`;
    return r.next ? `다음 제재: 경고 ${r.next.count}회에 ${punishText(r.next)}` : '';
}

// 도배 감지용 최근 기록(메모리에만 둡니다)
const recent = new Map<string, { at: number; content: string; links: number }[]>();
const INVITE = /(discord\.gg|discord(app)?\.com\/invite)\/\S+/i;
const LINK = /https?:\/\/\S+/gi;
let lastPrune = 0;

/** 메시지가 규칙에 걸리면 이유를 돌려줍니다. now는 테스트용입니다. */
export function checkMessage(guildId: string, userId: string, content: string, now = Date.now(), meta: { mentions?: number; channelId?: string } = {}): string | undefined {
    const s = autoModSettings(guildId);
    if (!s.enabled) return undefined;
    if (meta.channelId && s.ignoredChannelIds.includes(meta.channelId)) return undefined;
    const key = `${guildId}:${userId}`, links = (content.match(LINK) || []).length;
    const history = (recent.get(key) || []).filter(h => h.at > now - 30_000);
    history.push({ at: now, content: content.trim().toLowerCase(), links });
    recent.set(key, history.slice(-20));
    if (now - lastPrune > 60_000) { lastPrune = now; for (const [k, v] of recent) if (!v.length || v[v.length - 1].at < now - 30_000) recent.delete(k); }
    if (s.profanity && content && findProfanity(content, guildId, true)) return '욕설';
    // 도배로 걸리면 기록을 비워, 한 번의 도배에 경고가 여러 번 쌓이지 않게 합니다.
    const hit = (reason: string) => { recent.delete(key); return reason; };
    if (s.mentions && (meta.mentions || 0) >= s.mentionLimit) return hit(`멘션 폭탄(${meta.mentions}명)`);
    if (s.allLinks) {
        const bad = (content.match(LINK) || []).find(u => { try { const h = new URL(u).hostname.toLowerCase().replace(/^www\./, ''); return !s.allowedDomains.some(d => h === d || h.endsWith('.' + d)); } catch { return true; } });
        if (bad) return '허용되지 않은 링크';
    }
    if (s.caps) {
        const letters = content.replace(/[^A-Za-z]/g, '');
        if (letters.length >= 12 && letters.replace(/[^A-Z]/g, '').length / letters.length > 0.75) return '대문자 도배';
        if (/(.)\1{14,}/su.test(content.replace(/\s/g, ''))) return '같은 글자 도배';
    }
    if (s.links) {
        if (INVITE.test(content)) return '다른 서버 초대 링크';
        if (links && history.reduce((n, h) => n + h.links, 0) > 3) return hit('링크 도배');
    }
    if (s.spam) {
        if (history.filter(h => h.at > now - 5_000).length > 5) return hit('도배(빠른 연속 채팅)');
        if (content.trim() && history.filter(h => h.content === content.trim().toLowerCase()).length >= 3) return hit('도배(같은 내용 반복)');
    }
    return undefined;
}

const lastNotice = new Map<string, number>();
type Rehearsal = (message: Message, member: GuildMember, reason: string) => boolean;
let rehearsal: Rehearsal | null = null;
/** 연습 모드(features/sanction/practice)가 여기에 이어요. true를 돌려주면 실제로는 아무것도 하지 않아요. */
export function setRehearsal(fn: Rehearsal) { rehearsal = fn; }
export async function handleAutoMod(message: Message): Promise<void> {
    // 보안 지킴이가 이미 지운 메시지는 다시 경고하지 않아요.
    if (!message.guild || message.author.bot || message.webhookId || message.system || isQuietDeleted(message.id)) return;
    if (!autoModSettings(message.guild.id).enabled) return;
    const member = message.member ?? await message.guild.members.fetch(message.author.id).catch(() => null);
    if (!member) return;
    const s = autoModSettings(message.guild.id);
    if (member.permissions.has(PermissionFlagsBits.ManageMessages) || member.roles.cache.some(r => s.exemptRoleIds.includes(r.id))) return;
    const mentions = message.mentions.users.filter(u => u.id !== member.id).size + message.mentions.roles.size + (message.mentions.everyone ? 5 : 0);
    const reason = checkMessage(message.guild.id, member.id, message.content || '', Date.now(), { mentions, channelId: message.channelId });
    if (!reason) return;
    if (rehearsal?.(message, member, reason)) return; // 연습 모드면 지우거나 경고하지 않고 결과만 알려요
    quietDelete(message.id);
    await message.delete().catch(() => {});
    const result = await addWarning(member, `자동 관리: ${reason}`, message.client.user.id);
    const key = `${message.guild.id}:${member.id}`, now = Date.now();
    if ((lastNotice.get(key) || 0) > now - 5_000 && !result.punished) return;
    lastNotice.set(key, now);
    if (lastNotice.size > 1000) for (const [k, at] of lastNotice) if (at < now - 60_000) lastNotice.delete(k);
    const extra = result.punishment && result.punished ? ` · ${punishText(result.punishment)} 처리되었어요.` : result.next ? ` (경고 ${result.next.count}회에 ${punishText(result.next)})` : '';
    const text = `⚠️ <@${member.id}> 님, ${reason}(으)로 메시지를 지웠어요. 경고 ${result.count}회` + extra;
    if (!('send' in message.channel)) return;
    const notice = await message.channel.send({ content: text, allowedMentions: { users: [member.id] } }).catch(() => null);
    if (notice) { const t = setTimeout(() => { void notice.delete().catch(() => {}); }, 8000); t.unref(); }
}

/** 봇이 서버에서 나가면 그 서버의 데이터를 지워요. */
cleanOnLeave(id => {
    const settings = dropKey(data.guilds, id), warnings = dropKey(data.warnings, id);
    if (settings || warnings) save();
    return settings || warnings;
});
