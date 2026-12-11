import { ChannelType, EmbedBuilder, PermissionFlagsBits, TextChannel, type Client, type Guild, type GuildMember } from 'discord.js';
import { db } from '../services/database';
import { getDefaultToggles, getGuildConfig, setEventToggle, setLogChannel, readConfig, writeConfig, type GuildConfig } from '../utils/configManager';
import { endGiveaway, cancelGiveaway, loadGiveaways, saveGiveaways, scheduleGiveaway, type GiveawayData } from '../giveaway-utils';
import { closeRecruit, listRecruits, panelMessage as recruitPanel, parseNeeded, resolveGame, sendRecruit, assertCanPing } from '../services/gameRecruit';
import { GAME_PRESETS, OTHER_GAME } from '../services/gameIcons';
import { SERVERS, gameEntries, gameKey, getTier, guildGames, panelGameKey, panelMessage as tierPanel, refreshPanels, rememberPanel, removeTier, setTier } from '../services/gameTiers';
import { liveRanking, refreshRanking, setLiveRanking } from '../services/liveRanking';
import { setStatusSettings, statusSettings } from '../services/statusRotator';
import { ticketPanel } from '../commands/ticket-setup';

// 웹 대시보드에서 다루는 기능 중 나중에 추가된 것들: 환영·퇴장, 서버 로그, 반응 역할, 추첨,
// 티켓 설치, 게임 모집, 게임 티어, 실시간 랭킹, 상태 멘트(개발자).

class E extends Error { constructor(message: string, readonly status = 400) { super(message); } }
export { E as ExtraError };

const ID = /^\d{5,25}$/;
const id = (v: unknown, what = 'ID') => { const s = String(v ?? '').trim(); if (!ID.test(s)) throw new E(`${what}를 확인해주세요.`); return s; };
const optStr = (v: unknown, max: number, what: string) => { if (v === undefined || v === null || v === '') return undefined; if (typeof v !== 'string' || v.length > max) throw new E(`${what}은(는) ${max}자까지 쓸 수 있어요.`); return v.trim() || undefined; };
const int = (v: unknown, lo: number, hi: number, what: string) => { const n = typeof v === 'string' ? Number(v) : v; if (typeof n !== 'number' || !Number.isInteger(n) || n < lo || n > hi) throw new E(`${what}은(는) ${lo}~${hi} 사이의 정수로 입력해주세요.`); return n; };

export const LOG_EVENTS: [keyof GuildConfig['toggles'], string][] = [
    ['messageDelete', '메시지 삭제'], ['messageUpdate', '메시지 수정'], ['messageDeleteBulk', '메시지 대량 삭제'],
    ['memberJoin', '멤버 입장'], ['memberLeave', '멤버 퇴장'], ['memberUpdate', '멤버 정보 변경'], ['memberBan', '멤버 차단'], ['memberUnban', '멤버 차단 해제'],
    ['channelCreate', '채널 생성'], ['channelDelete', '채널 삭제'], ['channelUpdate', '채널 변경'],
    ['roleCreate', '역할 생성'], ['roleDelete', '역할 삭제'], ['roleUpdate', '역할 변경'],
    ['voiceStateUpdate', '음성 채널 입장·퇴장'], ['inviteCreate', '초대 링크 생성'], ['inviteDelete', '초대 링크 삭제'],
    ['emojiCreate', '이모지 추가'], ['emojiDelete', '이모지 삭제'], ['emojiUpdate', '이모지 변경'],
    ['stickerCreate', '스티커 추가'], ['stickerDelete', '스티커 삭제'], ['stickerUpdate', '스티커 변경'],
];

async function sendable(guild: Guild, channelId: unknown, extra: bigint[] = []) {
    const c = guild.channels.cache.get(String(channelId ?? ''));
    if (!c || (c.type !== ChannelType.GuildText && c.type !== ChannelType.GuildAnnouncement)) throw new E('채팅 채널을 선택해주세요.');
    const me = guild.members.me ?? await guild.members.fetchMe();
    if (!c.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks, ...extra])) throw new E('봇에 그 채널의 보기·메시지 보내기·임베드 권한이 필요해요.', 403);
    return c as TextChannel;
}
function roleOf(guild: Guild, roleId: unknown, what = '역할') {
    const r = guild.roles.cache.get(String(roleId ?? ''));
    if (!r) throw new E(`${what}을 선택해주세요.`);
    if (r.id === guild.id) throw new E('@everyone은 고를 수 없어요.');
    return r;
}

// 예전 기본 문구(영어)는 화면에 한국어 기본 문구로 보여 줘요. 저장하면 한국어로 바뀝니다.
const KO_WELCOME = '{user}님, {server}에 오신 걸 환영해요! {memberCount}번째 멤버예요.';
const KO_LEAVE = '{username}님이 서버를 떠났어요.';
const koWelcome = (m?: string) => !m || m.startsWith('Welcome {user}!') ? KO_WELCOME : m;
const koLeave = (m?: string) => !m || m === '{user} has left the server.' ? KO_LEAVE : m;

/** guildState에 더할 화면 데이터. people에 넣을 사용자 ID도 함께 돌려줘요. */
export async function extraState(guild: Guild) {
    const g = await db.guild.findUnique({ where: { id: guild.id } });
    const log = getGuildConfig(guild.id);
    const rr = await db.reactionRole.findMany({ where: { guildId: guild.id } });
    const giveaways = loadGiveaways().filter(x => x.guildId === guild.id).sort((a, b) => b.endTime - a.endTime).slice(0, 20);
    const tm = (globalThis as any).__studioTicketSystem;
    const recruits = listRecruits(guild.id, 20);
    const games = guildGames(guild.id);
    const tiers = games.map(x => ({ key: x.key, game: x.game, entries: gameEntries(guild.id, x.key).map(e => ({ userId: e.userId, ...e.entry })) }));
    const userIds = [...giveaways.map(x => x.hostId), ...giveaways.flatMap(x => x.winners || []), ...recruits.flatMap(([, r]) => [r.userId, ...r.accepted, ...r.declined.map(d => d.id)]), ...tiers.flatMap(t => t.entries.map(e => e.userId))];
    const live = liveRanking(guild.id);
    return {
        userIds,
        state: {
            categories: guild.channels.cache.filter(c => c.type === ChannelType.GuildCategory).sort((a: any, b: any) => a.rawPosition - b.rawPosition).map(c => ({ id: c.id, name: c.name })),
            welcome: { channelId: g?.welcomeChannelId || null, message: koWelcome(g?.welcomeMessage), autoRoleId: g?.autoRoleId || null, leaveChannelId: g?.leaveChannelId || null, leaveMessage: koLeave(g?.leaveMessage) },
            logs: { channelId: log?.logChannel || null, toggles: { ...getDefaultToggles(), ...(log?.toggles || {}) }, events: LOG_EVENTS },
            reactionRoles: rr.map(x => ({ id: x.id, channelId: x.channelId, messageId: x.messageId, emoji: x.emoji, emojiUrl: /^\d+$/.test(x.emoji) ? `https://cdn.discordapp.com/emojis/${x.emoji}.png?size=32` : null, roleId: x.roleId })),
            giveaways: giveaways.map(x => ({ messageId: x.messageId, channelId: x.channelId, prize: x.prize, winnerCount: x.winnerCount, endTime: x.endTime, hostId: x.hostId, isActive: x.isActive, winners: x.winners || [] })),
            ticketSetup: tm?.getSetup?.(guild.id) || null,
            recruits: recruits.map(([mid, r]) => ({ messageId: mid, channelId: r.channelId, userId: r.userId, roleId: r.roleId, game: r.game, needed: r.needed ?? null, at: r.at, accepted: r.accepted, declined: r.declined, closed: !!r.closed, icon: r.icon || null })),
            tiers,
            liveRanking: live ? { channelId: live.channelId, messageId: live.messageId || null } : null,
            gamePresets: [...GAME_PRESETS.map(p => ({ id: p.value, label: p.label })), { id: OTHER_GAME, label: '기타 (직접 입력)' }],
            tierServers: SERVERS.map(s => ({ id: s.value, label: s.label })),
        },
    };
}

type Ctx = { client: Client; guild: Guild; member: GuildMember | null; userId: string; b: any };

export const extraDeveloperActions = ['dev.status.get', 'dev.status.set'];

export const extraActions: Record<string, (c: Ctx) => Promise<unknown> | unknown> = {
    // ── 환영·퇴장 ──
    'welcome.set': async c => {
        const channelId = c.b.channelId ? (await sendable(c.guild, c.b.channelId)).id : undefined;
        const autoRoleId = c.b.autoRoleId ? roleOf(c.guild, c.b.autoRoleId, '자동 역할').id : undefined;
        if (autoRoleId) {
            const me = c.guild.members.me ?? await c.guild.members.fetchMe();
            const r = c.guild.roles.cache.get(autoRoleId)!;
            if (r.managed || r.position >= me.roles.highest.position) throw new E('봇 역할보다 낮은 역할만 자동 역할로 줄 수 있어요. 디스코드 역할 순서를 확인해 주세요.');
        }
        const message = optStr(c.b.message, 1500, '환영 메시지');
        const patch = { welcomeChannelId: channelId, autoRoleId, ...(message ? { welcomeMessage: message } : {}) };
        await db.guild.upsert({ where: { id: c.guild.id }, update: patch, create: patch });
    },
    'leave.set': async c => {
        const channelId = c.b.channelId ? (await sendable(c.guild, c.b.channelId)).id : undefined;
        const message = optStr(c.b.message, 1500, '퇴장 메시지');
        const patch = { leaveChannelId: channelId, ...(message ? { leaveMessage: message } : {}) };
        await db.guild.upsert({ where: { id: c.guild.id }, update: patch, create: patch });
    },

    // ── 서버 로그 ──
    'logs.channel': async c => {
        if (!c.b.channelId) {
            const cfg = readConfig();
            if (cfg[c.guild.id]) { delete cfg[c.guild.id].logChannel; writeConfig(cfg); }
            return;
        }
        setLogChannel(c.guild.id, (await sendable(c.guild, c.b.channelId)).id);
    },
    'logs.toggle': c => {
        const ev = String(c.b.event || '') as keyof GuildConfig['toggles'];
        if (!LOG_EVENTS.some(([k]) => k === ev)) throw new E('알 수 없는 로그 종류예요.');
        if (typeof c.b.enabled !== 'boolean') throw new E('켜기/끄기 값을 확인해주세요.');
        setEventToggle(c.guild.id, ev, c.b.enabled);
    },

    // ── 반응 역할 ──
    'reactionRole.add': async c => {
        const ch = await sendable(c.guild, c.b.channelId, [PermissionFlagsBits.AddReactions, PermissionFlagsBits.ReadMessageHistory]);
        const messageId = id(c.b.messageId, '메시지 ID');
        const role = roleOf(c.guild, c.b.roleId);
        const me = c.guild.members.me ?? await c.guild.members.fetchMe();
        if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) throw new E('봇에 역할 관리 권한이 필요해요.', 403);
        if (role.managed || role.position >= me.roles.highest.position) throw new E('봇 역할보다 낮은 역할만 줄 수 있어요. 디스코드 역할 순서를 확인해 주세요.');
        const raw = String(c.b.emoji ?? '').trim();
        if (!raw || raw.length > 80) throw new E('이모지를 입력해주세요.');
        const custom = raw.match(/^<a?:\w+:(\d+)>$/);
        const emoji = custom ? custom[1] : raw;
        const msg = await ch.messages.fetch(messageId).catch(() => null);
        if (!msg) throw new E('그 채널에서 메시지를 찾지 못했어요. 메시지 ID와 채널을 확인해 주세요.');
        if (await db.reactionRole.findUnique({ where: { messageId_emoji: { messageId, emoji } } })) throw new E('그 메시지에 이미 같은 이모지 반응 역할이 있어요.');
        try { await msg.react(custom ? custom[1] : raw); } catch { throw new E('그 이모지로 반응을 달 수 없어요. 기본 이모지나 이 서버의 이모지를 써 주세요.'); }
        await db.reactionRole.create({ data: { guildId: c.guild.id, messageId, channelId: ch.id, emoji, roleId: role.id } });
    },
    'reactionRole.remove': async c => {
        const rid = int(c.b.id, 1, 1e9, '반응 역할');
        const list = await db.reactionRole.findMany({ where: { guildId: c.guild.id } });
        const rr = list.find(x => x.id === rid);
        if (!rr) throw new E('반응 역할을 찾지 못했어요.');
        await db.reactionRole.delete({ where: { id: rid } });
        try {
            const ch = c.guild.channels.cache.get(rr.channelId) as TextChannel | undefined;
            const msg = await ch?.messages.fetch(rr.messageId);
            await msg?.reactions.cache.get(rr.emoji)?.users.remove(c.client.user!.id);
        } catch { /* 메시지가 없으면 넘어감 */ }
    },

    // ── 추첨 ──
    'giveaway.start': async c => {
        const ch = await sendable(c.guild, c.b.channelId, [PermissionFlagsBits.AddReactions]);
        const prize = String(c.b.prize ?? '').trim();
        if (!prize || prize.length > 200) throw new E('경품은 1~200자로 입력해주세요.');
        const winners = int(c.b.winners, 1, 50, '당첨자 수');
        const minutes = int(c.b.minutes, 1, 60 * 24 * 30, '진행 시간(분)');
        const end = Date.now() + minutes * 60_000;
        const msg = await ch.send({ embeds: [new EmbedBuilder().setTitle('🎉 추첨 이벤트 🎉').setDescription(`**경품:** ${prize}`).addFields({ name: '당첨자 수', value: `${winners}명`, inline: true }, { name: '종료 시간', value: `<t:${Math.floor(end / 1000)}:R>`, inline: true }).setColor(0x00FF00).setFooter({ text: '🎉 반응을 눌러 참여하세요!' }).setTimestamp()], allowedMentions: { parse: [] } });
        await msg.react('🎉').catch(() => {});
        const data: GiveawayData = { messageId: msg.id, channelId: ch.id, guildId: c.guild.id, prize, winnerCount: winners, endTime: end, hostId: c.userId, isActive: true };
        const all = loadGiveaways(); all.push(data); saveGiveaways(all);
        scheduleGiveaway(c.client, msg.id, end);
    },
    'giveaway.end': async c => {
        const mid = id(c.b.messageId, '추첨');
        const g = loadGiveaways().find(x => x.messageId === mid && x.guildId === c.guild.id);
        if (!g) throw new E('추첨을 찾지 못했어요.');
        if (!g.isActive) throw new E('이미 끝난 추첨이에요.');
        cancelGiveaway(mid);
        await endGiveaway(c.client, mid);
    },

    // ── 티켓 설치 ──
    'ticket.setup': async c => {
        const tm = (globalThis as any).__studioTicketSystem;
        if (!tm) throw new E('티켓 기능을 불러오지 못했어요.');
        const me = c.guild.members.me ?? await c.guild.members.fetchMe();
        if (!me.permissions.has(PermissionFlagsBits.ManageChannels)) throw new E('티켓 채널을 만들려면 봇에 채널 관리 권한이 필요해요.', 403);
        const panel = await sendable(c.guild, c.b.panelChannelId);
        const log = await sendable(c.guild, c.b.logChannelId);
        const staff = roleOf(c.guild, c.b.staffRoleId, '스태프 역할');
        const cat = c.guild.channels.cache.get(String(c.b.categoryId ?? ''));
        if (!cat || cat.type !== ChannelType.GuildCategory) throw new E('티켓 채널을 만들 카테고리를 선택해주세요.');
        tm.setSetup(c.guild.id, { panelChannel: panel.id, staffRole: staff.id, categoryParent: cat.id, logChannel: log.id });
        if (c.b.postPanel !== false) await panel.send(ticketPanel());
    },

    // ── 게임 모집 ──
    'recruit.panel': async c => {
        const ch = await sendable(c.guild, c.b.channelId);
        const role = roleOf(c.guild, c.b.roleId, '대상 역할');
        await assertCanPing(c.guild, role.id);
        await ch.send(recruitPanel(role.id, optStr(c.b.description, 300, '설명')));
    },
    'recruit.send': async c => {
        const ch = await sendable(c.guild, c.b.channelId);
        const role = roleOf(c.guild, c.b.roleId, '대상 역할');
        const game = resolveGame(String(c.b.game || ''), optStr(c.b.custom, 80, '게임 이름'));
        const needed = parseNeeded(c.b.needed === '' || c.b.needed === undefined ? undefined : c.b.needed);
        await sendRecruit({ guild: c.guild, channel: ch, user: { id: c.userId } }, role.id, game, needed);
    },
    'recruit.close': async c => { await closeRecruit(c.client as any, c.guild.id, id(c.b.messageId, '모집')); },

    // ── 게임 티어 ──
    'tier.panel': async c => {
        const ch = await sendable(c.guild, c.b.channelId);
        const key = panelGameKey(c.guild.id);
        const msg = await ch.send(tierPanel(c.guild.id, key, c.guild));
        rememberPanel(msg.id, { guildId: c.guild.id, channelId: ch.id, game: key });
    },
    'tier.set': async c => {
        const userId = id(c.b.userId, '멤버');
        const m = await c.guild.members.fetch(userId).catch(() => null);
        if (!m) throw new E('서버에서 그 멤버를 찾지 못했어요.');
        const game = c.b.key ? (guildGames(c.guild.id).find(g => g.key === c.b.key)?.game ?? '') : resolveGame(String(c.b.game || ''), optStr(c.b.custom, 80, '게임 이름'));
        if (!game) throw new E('게임을 골라 주세요.');
        const prev = getTier(c.guild.id, userId, gameKey(game));
        if (prev && c.b.create === true) throw new E('이미 그 게임에 등록한 멤버예요. 오른쪽 목록에서 수정해 주세요.');
        const nickIn = c.b.nick === undefined ? undefined : String(c.b.nick).trim();
        const nick = nickIn === undefined ? (prev && !prev.nickIsDefault ? prev.nick : '') : nickIn;
        const server = c.b.server === undefined ? undefined : String(c.b.server);
        const r = setTier(c.guild.id, userId, { game, nick, defaultNick: m.displayName, best: optStr(c.b.best, 30, '최고 티어'), current: optStr(c.b.current, 30, '현재 티어'), server });
        await refreshPanels(c.client, c.guild.id);
        return r;
    },
    // 유저: 내 티어만 등록·수정·삭제
    'me.tier.set': async c => extraActions['tier.set']({ ...c, b: { ...c.b, userId: c.userId } }),
    'me.tier.remove': async c => extraActions['tier.remove']({ ...c, b: { ...c.b, userId: c.userId } }),
    'tier.remove': async c => {
        const userId = id(c.b.userId, '멤버');
        const key = String(c.b.key || '');
        if (!removeTier(c.guild.id, userId, key)) throw new E('그 티어 등록을 찾지 못했어요.');
        await refreshPanels(c.client, c.guild.id);
    },

    // ── 실시간 랭킹 ──
    'ranking.set': async c => {
        const ch = await sendable(c.guild, c.b.channelId, [PermissionFlagsBits.ReadMessageHistory]);
        const old = liveRanking(c.guild.id);
        setLiveRanking(c.guild.id, { channelId: ch.id, messageId: old?.channelId === ch.id ? old.messageId : undefined });
        await refreshRanking(c.client, c.guild.id);
    },
    'ranking.off': c => { if (!liveRanking(c.guild.id)) throw new E('실시간 랭킹이 켜져 있지 않아요.'); setLiveRanking(c.guild.id, undefined); },
    'ranking.refresh': async c => { if (!liveRanking(c.guild.id)) throw new E('실시간 랭킹이 켜져 있지 않아요.'); await refreshRanking(c.client, c.guild.id); },

    // ── 상태 멘트 (개발자, 봇 전체에 적용) ──
    'dev.status.get': () => statusSettings(),
    'dev.status.set': c => setStatusSettings({ messages: c.b.messages, intervalSec: c.b.intervalSec, reset: c.b.reset === true }),
};
