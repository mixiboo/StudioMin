import { ChannelType, EmbedBuilder, PermissionFlagsBits, type Guild, type GuildBasedChannel, type GuildMember, type Role, type TextChannel } from 'discord.js';
import { botFor } from '../bots';
import { LEVEL_RANK, canPress, guildAccess, isGranted, memberLevel } from './dashboardAccess';
import { DANGEROUS } from './permRoleGuard';
import { sendLog } from './serverLog';

// 신고·레이드 방어·메모·자동 역할·지원서가 같이 쓰는 도구예요.

/** 누가 처리하는지. member가 없으면(대시보드 개발자·.env 관리자가 서버에 없을 때) 어드민으로 봐요. */
export interface Actor { id: string; member: GuildMember | null; /** 이 명령어나 버튼만 따로 맡아서 할 수 있는 묶음 */ cats?: string[] }
const adminIds = () => new Set((process.env.DASHBOARD_ADMIN_IDS || '').split(/[\s,]+/).filter(Boolean));
export { memberLevel };
/** 운영 버튼을 눌러도 되나요? cat(권한 묶음)을 주면 그 묶음을 맡은 사람도 되고, 어드민만으로 잠갔으면 매니저도 막아요. */
export const isStaff = (m: GuildMember | null, cat?: string) => cat ? canPress(m, cat) : LEVEL_RANK[memberLevel(m)] >= LEVEL_RANK.manager;
const holds = (a: Actor, cat: string) => isGranted(a.member, cat) || !!a.cats?.includes(cat);
/** 디스코드 권한이 있는지 봐요. cats 중 하나를 맡은 사람은 통과해요. */
export function needPerm(actor: Actor, perm: bigint, label: string, cats: string[] = []) {
    if (actor.member && !adminIds().has(actor.id) && !actor.member.permissions.has(perm) && !cats.some(c => holds(actor, c))) throw new Error(`이 작업에는 디스코드 '${label}' 권한이 필요해요.`);
}
/** 서버 전체가 아니라 그 채널에서의 권한을 봐요. 볼 수 없는 채널이면 막아요. */
export function needPermIn(actor: Actor, channel: GuildBasedChannel, perm: bigint, label: string, cats: string[] = []) {
    if (!actor.member || adminIds().has(actor.id)) return;
    const m = channel.guild.members.cache.get(actor.id) ?? actor.member;
    if (!channel.permissionsFor(m)?.has(cats.some(c => holds(actor, c)) ? [PermissionFlagsBits.ViewChannel] : [PermissionFlagsBits.ViewChannel, perm])) throw new Error(`이 채널에서 '${label}' 권한이 있어야 할 수 있어요.`);
}
export function checkAbove(actor: Actor, target: GuildMember) {
    if (target.id === target.guild.ownerId) throw new Error('서버 주인은 처리할 수 없어요.');
    if (actor.member && actor.id !== target.guild.ownerId && target.roles.highest.position >= actor.member.roles.highest.position) throw new Error('나보다 높거나 같은 역할의 멤버는 처리할 수 없어요.');
}
/** 봇이 줄 수 있고, 정하는 사람도 줄 자격이 있는 역할인지 봐요. safeOnly면 관리 권한이 있는 역할도 막아요(자동으로 퍼지면 위험해서). */
export function checkRole(guild: Guild, roleId: unknown, actor: Actor, safeOnly = false): Role {
    const r = guild.roles.cache.get(String(roleId ?? ''));
    if (!r || r.id === guild.id || r.managed) throw new Error('줄 수 있는 역할을 골라주세요.');
    const me = guild.members.me;
    if (me && r.position >= me.roles.highest.position) throw new Error(`봇이 ${r.name} 역할을 줄 수 없어요. 봇 역할을 더 위로 올려 주세요.`);
    if (actor.member && actor.id !== guild.ownerId && r.position >= actor.member.roles.highest.position) throw new Error('나보다 높거나 같은 역할은 정할 수 없어요.');
    if (safeOnly) { const bad = DANGEROUS.find(([p]) => r.permissions.has(p)); if (bad) throw new Error(`${r.name} 역할에는 '${bad[1]}' 권한이 있어서 자동으로 줄 수 없어요. 관리 권한이 없는 역할을 골라주세요.`); }
    return r;
}
export function managerGuild(guild: Guild): Guild {
    try { return botFor('manager', guild.id).guilds.cache.get(guild.id) ?? guild; } catch { return guild; }
}
export function textChannelOf(guild: Guild, channelId?: string | null): TextChannel | null {
    const c = channelId ? guild.channels.cache.get(channelId) : undefined;
    return c && (c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement) ? c as TextChannel : null;
}
/** 관리진만 보는 채널을 만들어요. 같은 이름이 있으면 그 채널을 써요(@everyone에게 보이는 채널이면 쓰지 않아요). */
export async function ensureStaffChannel(guild: Guild, name: string, topic: string, cat?: string): Promise<{ id: string; made: boolean }> {
    const same = guild.channels.cache.find(c => c.type === ChannelType.GuildText && c.name === name);
    if (same && !same.permissionsFor(guild.roles.everyone)?.has(PermissionFlagsBits.ViewChannel)) return { id: same.id, made: false };
    const see = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.EmbedLinks];
    const a = guildAccess(guild.id);
    const staff = [...new Set([...(cat && a.categories[cat]?.min === 'admin' ? [] : a.managerRoleIds), ...(cat ? a.categories[cat]?.roles ?? [] : [])])].filter(r => guild.roles.cache.has(r));
    const me = await guild.members.fetchMe();
    const ch = await guild.channels.create({
        name, topic, type: ChannelType.GuildText, reason: '운영 채널 자동 생성',
        permissionOverwrites: [{ id: guild.id, deny: [PermissionFlagsBits.ViewChannel] }, { id: me.id, allow: see }, ...staff.map(id => ({ id, allow: see }))],
    }).catch(() => { throw new Error('채널을 만들지 못했어요. 봇에 채널 관리 권한을 주거나, 채널을 직접 골라주세요.'); });
    return { id: ch.id, made: true };
}
/** 운영 기능 기록을 서버 로그에 남겨요(서버 로그 '운영 기능' 카드). */
export async function logOps(guild: Guild, key: 'opsReport' | 'opsRaid' | 'opsRole' | 'opsForm' | 'opsNote' | 'opsSecurity' | 'opsSanction', title: string, fields: { name: string; value: string; inline?: boolean }[]) {
    await sendLog(guild, key, new EmbedBuilder().setTitle(title).addFields(fields.map(f => ({ ...f, value: f.value.slice(0, 1000) || '-' })))).catch(() => false);
}
export const intIn = (v: unknown, lo: number, hi: number, what: string) => { const n = typeof v === 'string' && v.trim() ? Number(v) : v; if (typeof n !== 'number' || !Number.isInteger(n) || n < lo || n > hi) throw new Error(`${what}은(는) ${lo}~${hi} 사이의 정수로 입력해주세요.`); return n; };
export const textIn = (v: unknown, max: number, what: string, min = 1) => { if (typeof v !== 'string' || v.trim().length < min || v.trim().length > max) throw new Error(`${what}은(는) ${min}~${max}자로 입력해주세요.`); return v.trim(); };
