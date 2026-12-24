import { EmbedBuilder, PermissionFlagsBits as P, type ActionRowBuilder, type Guild, type GuildMember, type TextChannel } from 'discord.js';
import { managerClient, memberClient } from '../../bots';
import { timeoutBlocker } from '../../services/moderation';
import { ensureStaffChannel, isStaff, logOps, managerGuild, textChannelOf } from '../../services/opsShared';
import { raidSettings } from '../../services/raidGuard';
import { noticeSanction } from '../../services/sanctionNotice';
import { withDashboard } from '../../utils/dashboardLink';
import { F, featureStore, minutesLabel } from '../kit';

// 보안 지킴이 다섯 기능(피싱, 해킹 계정, 관리자 보호, 사칭, 야간 모드)이 함께 쓰는 알림 채널과 기록이에요.

export type SecKind = 'phish' | 'hacked' | 'adminguard' | 'impersonate' | 'night';
export const SEC_NAMES: Record<SecKind, string> = { phish: '피싱 링크', hacked: '해킹 계정', adminguard: '관리자 보호', impersonate: '사칭', night: '야간 모드' };
export interface SecRecord { at: number; kind: SecKind; userId?: string; name?: string; text: string }
const ALERT = '🛡️보안알림';
export const secStore = featureStore('security', {
    channelId: F.channel('알림 채널', { slash: '채널', hint: '비우면 레이드 방어 알림 채널에 올려요' }),
    pingRoleId: F.role('알림 때 부를 역할', { slash: '역할' }),
}, () => ({ log: [] as SecRecord[] }));

/** 알림을 올릴 채널. 정한 채널이 없으면 레이드 방어 채널을 같이 써요. */
export const alertChannel = (guild: Guild): TextChannel | null => textChannelOf(guild, secStore.settings(guild.id).channelId) ?? textChannelOf(guild, raidSettings(guild.id).channelId);
/** 기능을 켤 때 불러요. 알림 채널이 하나도 없으면 관리진만 보는 채널을 만들어요. */
export async function readyAlerts(guild: Guild): Promise<string | undefined> {
    if (alertChannel(guild)) return undefined;
    const r = await ensureStaffChannel(guild, ALERT, '보안 지킴이와 레이드 방어 알림이 올라와요.');
    secStore.patch(guild.id, { channelId: r.id });
    return r.made ? `관리진만 보는 ${ALERT} 채널을 만들었어요.` : `알림은 ${ALERT} 채널에 올릴게요.`;
}
export async function sendAlert(guild: Guild, embed: EmbedBuilder, rows: ActionRowBuilder<any>[] = [], ping = true) {
    const g = managerGuild(guild), ch = alertChannel(g), role = secStore.settings(guild.id).pingRoleId;
    if (!ch) return null;
    return ch.send({ embeds: [embed], components: withDashboard(rows, 'security', guild.id), ...(ping && role ? { content: `<@&${role}>`, allowedMentions: { roles: [role] } } : { allowedMentions: { parse: [] } }) })
        .catch(e => { console.error('보안 알림 전송 실패:', (e as Error)?.message); return null; });
}
/** 대시보드 기록과 서버 로그에 남겨요. */
export function record(guild: Guild, kind: SecKind, text: string, who?: { id: string; name: string }) {
    secStore.update(guild.id, d => { d.log.push({ at: Date.now(), kind, text: text.slice(0, 300), ...(who ? { userId: who.id, name: who.name } : {}) }); d.log = d.log.slice(-60); });
    void logOps(guild, 'opsSecurity', `🛡️ ${SEC_NAMES[kind]}`, [...(who ? [{ name: '대상', value: `<@${who.id}> (${who.id})`, inline: true }] : []), { name: '내용', value: text }]);
}
export const recordsOf = (guildId: string, kind?: SecKind) => secStore.get(guildId).log.filter(r => !kind || r.kind === kind).reverse();

/** 관리진이나 메시지 관리 권한이 있는 사람 */
export const isTrusted = (m: GuildMember | null) => !!m && (isStaff(m) || m.permissions.has(P.ManageMessages));
/** 우리 봇 두 개의 ID */
export function ownBots(guild: Guild): Set<string> {
    const ids = new Set<string>(); if (guild.members.me) ids.add(guild.members.me.id);
    try { const m = memberClient().user?.id; if (m) ids.add(m); } catch { /* 봇 등록 전(테스트) */ }
    const x = managerClient()?.user?.id; if (x) ids.add(x);
    return ids;
}

export type AutoAction = 'delete' | 'timeout' | 'kick' | 'ban';
export const ACTION_NAMES: Record<AutoAction, string> = { delete: '메시지만 지우기', timeout: '타임아웃', kick: '추방', ban: '차단' };
/** 봇이 스스로 하거나 알림의 버튼으로 하는 제재. 못 했으면 이유를 돌려줘서 알림에 적어요. quiet면 이의 제기 주소를 DM으로 보내지 않고 돌려주기만 해요. */
export async function autoPunish(member: GuildMember, action: AutoAction, minutes: number, reason: string, o: { by?: { id: string; username: string }; quiet?: boolean } = {}): Promise<{ done?: string; problem?: string; url?: string }> {
    if (action === 'delete') return {};
    const me = await member.guild.members.fetchMe(), why = o.by ? `${reason} (처리: ${o.by.username})` : reason;
    const run = async (done: string, fail: string, fn: () => Promise<unknown>) => {
        const n = await noticeSanction(member.guild, { kind: action, userId: member.id, reason, by: o.by?.id ?? me.id, until: action === 'timeout' ? Date.now() + minutes * 60_000 : undefined }, !o.quiet);
        try { await fn(); return { done, url: n?.url }; } catch { n?.drop(); return { problem: fail }; }
    };
    if (action === 'timeout') {
        const no = timeoutBlocker(member, me); if (no) return { problem: no };
        return run(`${minutesLabel(minutes)} 타임아웃`, '타임아웃하지 못했어요. 봇 권한과 역할 순서를 확인해주세요.', () => member.timeout(minutes * 60_000, why));
    }
    if (member.id === member.guild.ownerId || member.permissions.has(P.Administrator)) return { problem: '서버 주인이나 관리자는 자동으로 처리하지 않아요.' };
    if (action === 'kick') return member.kickable ? run('추방', '추방하지 못했어요. 봇 권한을 확인해주세요.', () => member.kick(why)) : { problem: '봇이 이 멤버를 추방할 수 없어요. 역할 순서를 확인해주세요.' };
    return member.bannable ? run('차단', '차단하지 못했어요. 봇 권한을 확인해주세요.', () => member.ban({ reason: why })) : { problem: '봇이 이 멤버를 차단할 수 없어요. 역할 순서를 확인해주세요.' };
}
/** 채널에 잠깐 떴다가 사라지는 안내(8초) */
export async function flash(channel: any, content: string, userId?: string) {
    if (!channel || !('send' in channel)) return;
    const n = await channel.send({ content, allowedMentions: { users: userId ? [userId] : [] } }).catch(() => null);
    if (n) { const t = setTimeout(() => { void n.delete().catch(() => {}); }, 8000); t.unref(); }
}
/** 글 안의 주소를 눌러지지 않는 모양으로 바꿔요. */
export const unlink = (text: string) => text.replace(/https?:[\\/]+/gi, '').replace(/([^\s.])\.(?=[^\s.])/g, '$1[.]').replace(/`/g, "'").trim();
/** 문제가 된 글을 알림에 실을 때 쓰는 회색 칸 */
export const defang = (text: string, max = 600) => { const s = unlink(text); return s ? '```\n' + s.slice(0, max) + '\n```' : ''; };
