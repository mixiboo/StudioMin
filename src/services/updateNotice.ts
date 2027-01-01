import { cleanOnLeave, dropKey } from '../utils/jsonStore';
import { botFor } from '../bots';
import * as fs from 'fs';
import * as path from 'path';
import { ChannelType, EmbedBuilder, PermissionFlagsBits, type Client, type Guild, type TextChannel } from 'discord.js';
import { CHANGELOG, levelOf, type ChangelogEntry } from './changelog';
import { dashboardRows } from '../utils/dashboardLink';

// 업데이트 공지: 서버마다 공지 채널을 정해 두면, changelog.ts에 주요 업데이트(level: major)가 생겨 배포될 때
// 봇이 켜지면서 그 채널에 임베드로 한 번씩 올려요. 올린 소식 id는 data/update-notices.json에
// 남기므로 재시작·재배포·롤백이 있어도 같은 공지를 두 번 올리지 않아요.

export interface UpdateNoticeSettings {
    channelId?: string;
    roleId?: string;      // 공지와 함께 멘션할 역할 (선택)
    enabled: boolean;
    posted: string[];     // 이미 올린 changelog id
    lastPostedAt?: number;
}

const file = () => path.resolve(process.env.UPDATE_NOTICE_FILE || 'data/update-notices.json');
const MAX_AT_ONCE = 5;   // 오래 꺼져 있다 켜져도 한 번에 너무 많이 올리지 않아요.
export const NOTICE_COLOR = 0xb9a7f5;

function load(): Record<string, UpdateNoticeSettings> {
    try { return JSON.parse(fs.readFileSync(file(), 'utf8')) || {}; } catch { return {}; }
}
function save(all: Record<string, UpdateNoticeSettings>) {
    fs.mkdirSync(path.dirname(file()), { recursive: true });
    const tmp = file() + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(all, null, 2), 'utf8');
    fs.renameSync(tmp, file());
}

function norm(s?: Partial<UpdateNoticeSettings>): UpdateNoticeSettings {
    return { channelId: s?.channelId, roleId: s?.roleId, enabled: !!s?.enabled, posted: [...(s?.posted || [])], lastPostedAt: s?.lastPostedAt };
}

export function updateNotice(guildId: string): UpdateNoticeSettings {
    return norm(load()[guildId]);
}

/** 채널·멘션 역할·켜기를 바꿔요. 처음 켤 때는 지금까지의 소식을 이미 올린 것으로 쳐서 옛 소식이 쏟아지지 않게 해요. */
export function setUpdateNotice(guildId: string, patch: { channelId?: string | null; roleId?: string | null; enabled?: boolean }) {
    const all = load();
    const cur = norm(all[guildId]);
    // 처음 켜거나 꺼져 있다가 다시 켜면, 그동안의 옛 소식은 올리지 않고 다음 업데이트부터 올려요.
    const turningOn = patch.enabled === true && !cur.enabled;
    if (patch.channelId !== undefined) cur.channelId = patch.channelId || undefined;
    if (patch.roleId !== undefined) cur.roleId = patch.roleId || undefined;
    if (patch.enabled !== undefined) cur.enabled = patch.enabled;
    if (turningOn || !all[guildId]) cur.posted = CHANGELOG.map(e => e.id);
    all[guildId] = cur;
    save(all);
    return cur;
}

function markPosted(guildId: string, ids: string[]) {
    const all = load();
    const cur = norm(all[guildId]);
    cur.posted = [...new Set([...(cur.posted || []), ...ids])];
    cur.lastPostedAt = Date.now();
    all[guildId] = cur;
    save(all);
}

/** 직접 골라 올릴 수 있는 소식. 일반 업데이트는 어디에도 알리지 않아서 빼요. */
export const postableEntries = (): ChangelogEntry[] => CHANGELOG.filter(e => levelOf(e) !== 'normal');

/** 아직 올리지 않은 주요 업데이트, 오래된 것부터 */
export function pendingEntries(guildId: string): ChangelogEntry[] {
    const s = updateNotice(guildId);
    const done = new Set(s.posted);
    return CHANGELOG.filter(e => levelOf(e) === 'major' && !done.has(e.id)).reverse();
}

function dashboardLink(page?: string) {
    const raw = process.env.PUBLIC_DASHBOARD_URL?.trim();
    if (!raw) return null;
    try { const u = new URL(raw); u.hash = page || 'updates'; return u.toString(); } catch { return null; }
}

/** 소식 하나를 임베드로 만들어요. */
export function noticeEmbed(entry: ChangelogEntry, client?: Client) {
    const e = new EmbedBuilder()
        .setColor(NOTICE_COLOR)
        .setAuthor({ name: '🛠 민쭌봇 업데이트 안내', ...(client?.user ? { iconURL: client.user.displayAvatarURL() } : {}) })
        .setTitle(`✨ ${entry.title}`.slice(0, 256))
        .setDescription(entry.summary.slice(0, 4000))
        .setFooter({ text: `${entry.date} 업데이트` })
        .setTimestamp(new Date(`${entry.date}T12:00:00+09:00`));
    if (entry.items.length) e.addFields({ name: '📌 바뀐 점', value: entry.items.map(x => `• ${x}`).join('\n').slice(0, 1024) });
    const how: string[] = [];
    if (entry.command) how.push(`명령어: **${entry.command}**`);
    const link = entry.page ? dashboardLink(entry.page) : null;
    if (link) how.push(`대시보드: [바로 가기](${link})`);
    if (how.length) e.addFields({ name: '🔗 써 보기', value: how.join('\n') });
    return e;
}

async function noticeChannel(guild: Guild, channelId?: string) {
    if (!channelId) return null;
    const c = guild.channels.cache.get(channelId) ?? await guild.channels.fetch(channelId).catch(() => null);
    if (!c || (c.type !== ChannelType.GuildText && c.type !== ChannelType.GuildAnnouncement)) return null;
    const me = guild.members.me ?? await guild.members.fetchMe().catch(() => null);
    if (!me || !c.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) return null;
    return c as TextChannel;
}

/** 소식 여러 개를 한 메시지(임베드 최대 10개)로 올려요. */
async function send(client: Client, guild: Guild, s: UpdateNoticeSettings, entries: ChangelogEntry[]) {
    const ch = await noticeChannel(guild, s.channelId);
    if (!ch) throw new Error('공지 채널을 찾지 못했거나 봇에 보기·메시지 보내기·임베드 권한이 없어요.');
    const role = s.roleId && guild.roles.cache.has(s.roleId) ? s.roleId : null;
    await ch.send({
        content: role ? `<@&${role}> 민쭌봇이 업데이트됐어요!` : undefined,
        embeds: entries.slice(0, 10).map(e => noticeEmbed(e, guild.client as Client)),
        components: noticeButtons(entries.slice(0, 10), guild.id),
        allowedMentions: role ? { roles: [role] } : { parse: [] },
    });
}

/** 소식마다 대시보드의 그 화면으로 가는 버튼 (같은 화면은 한 번만, 최대 5개) */
export function noticeButtons(entries: ChangelogEntry[], guildId?: string) {
    const seen = new Set<string>(), links: [string, string, string][] = [];
    for (const e of entries) if (e.page && !seen.has(e.page) && links.length < 5) { seen.add(e.page); links.push([e.page, e.title.slice(0, 70), '✨']); }
    return dashboardRows(links.length ? links : [['updates', '새 소식 모두 보기', '🔔']], guildId);
}

let running = false;
/** 봇이 켜질 때 부르면, 공지 채널이 켜진 서버마다 아직 안 올린 새 소식을 올려요. */
export async function announcePendingUpdates(client: Client) {
    if (running) return;
    running = true;
    try {
        for (const [guildId, s] of Object.entries(load())) {
            if (!s.enabled || !s.channelId) continue;
            const guild = botFor('manager', guildId, client).guilds.cache.get(guildId) ?? client.guilds.cache.get(guildId);
            if (!guild) continue;
            const pend = pendingEntries(guildId);
            if (!pend.length) continue;
            const toPost = pend.slice(-MAX_AT_ONCE);
            try {
                await send(client, guild, s, toPost);
                markPosted(guildId, pend.map(e => e.id));
                console.log(`[업데이트 공지] ${guild.name}: ${toPost.length}개 올림`);
            } catch (err) {
                console.warn(`[업데이트 공지] ${guild.name}: 올리지 못했어요 -`, (err as Error).message);
            }
        }
    } finally { running = false; }
}

/** 지금 바로 올리기. entryId가 없으면 가장 최근 주요 업데이트예요. 이미 올린 소식도 다시 올릴 수 있어요. */
export async function postUpdateNow(client: Client, guild: Guild, entryId?: string) {
    const s = updateNotice(guild.id);
    if (!s.channelId) throw new Error('공지 채널을 먼저 정해 주세요.');
    const entry = entryId ? postableEntries().find(e => e.id === entryId) : CHANGELOG.find(e => levelOf(e) === 'major');
    if (!entry) throw new Error('그 소식을 찾지 못했어요.');
    await send(client, guild, s, [entry]);
    markPosted(guild.id, [entry.id]);
    return entry;
}

/** 봇 시작 후 잠깐 기다렸다가(길드 캐시 준비) 새 소식을 올려요. */
export function startUpdateNotices(client: Client, delayMs = 15_000) {
    setTimeout(() => { announcePendingUpdates(client).catch(err => console.warn('[업데이트 공지] 실패:', err)); }, delayMs).unref?.();
}

/** 봇이 서버에서 나가면 그 서버의 데이터를 지워요. */
cleanOnLeave(id => { const d = load(); return dropKey(d, id) && (save(d), true); });
