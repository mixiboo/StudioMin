"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extraActions = exports.extraDeveloperActions = exports.LOG_EVENTS = exports.ExtraError = void 0;
exports.extraState = extraState;
const joinRoles_1 = require("../services/joinRoles");
const discord_js_1 = require("discord.js");
const database_1 = require("../services/database");
const serverLog_1 = require("../services/serverLog");
Object.defineProperty(exports, "LOG_EVENTS", { enumerable: true, get: function () { return serverLog_1.LOG_EVENTS; } });
const giveaway_utils_1 = require("../giveaway-utils");
const gameRecruit_1 = require("../services/gameRecruit");
const gameIcons_1 = require("../services/gameIcons");
const gameTiers_1 = require("../services/gameTiers");
const liveRanking_1 = require("../services/liveRanking");
const statusRotator_1 = require("../services/statusRotator");
const maintenance_1 = require("../services/maintenance");
const bots_1 = require("../bots");
const tickettype_1 = require("../features/support/tickettype");
const updateNotice_1 = require("../services/updateNotice");
class E extends Error {
    constructor(message, status = 400) {
        super(message);
        this.status = status;
    }
}
exports.ExtraError = E;
const ID = /^\d{5,25}$/;
const id = (v, what = 'ID') => { const s = String(v ?? '').trim(); if (!ID.test(s))
    throw new E(`${what}를 확인해주세요.`); return s; };
const optStr = (v, max, what) => { if (v === undefined || v === null || v === '')
    return undefined; if (typeof v !== 'string' || v.length > max)
    throw new E(`${what}은(는) ${max}자까지 쓸 수 있어요.`); return v.trim() || undefined; };
const int = (v, lo, hi, what) => { const n = typeof v === 'string' ? Number(v) : v; if (typeof n !== 'number' || !Number.isInteger(n) || n < lo || n > hi)
    throw new E(`${what}은(는) ${lo}~${hi} 사이의 정수로 입력해주세요.`); return n; };
async function sendable(guild, channelId, extra = []) {
    const c = guild.channels.cache.get(String(channelId ?? ''));
    if (!c || (c.type !== discord_js_1.ChannelType.GuildText && c.type !== discord_js_1.ChannelType.GuildAnnouncement))
        throw new E('채팅 채널을 선택해주세요.');
    const me = guild.members.me ?? await guild.members.fetchMe();
    if (!c.permissionsFor(me)?.has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.EmbedLinks, ...extra]))
        throw new E('봇에 그 채널의 보기·메시지 보내기·임베드 권한이 필요해요.', 403);
    return c;
}
function roleOf(guild, roleId, what = '역할') {
    const r = guild.roles.cache.get(String(roleId ?? ''));
    if (!r)
        throw new E(`${what}을 선택해주세요.`);
    if (r.id === guild.id)
        throw new E('@everyone은 고를 수 없어요.');
    return r;
}
const KO_WELCOME = '{user}님, {server}에 오신 걸 환영해요! {memberCount}번째 멤버예요.';
const KO_LEAVE = '{username}님이 서버를 떠났어요.';
const koWelcome = (m) => !m || m.startsWith('Welcome {user}!') ? KO_WELCOME : m;
const koLeave = (m) => !m || m === '{user} has left the server.' ? KO_LEAVE : m;
function channelTree(guild) {
    const all = [...guild.channels.cache.values()].filter((c) => ![10, 11, 12].includes(c.type));
    const pos = (c) => (c.type === discord_js_1.ChannelType.GuildVoice || c.type === discord_js_1.ChannelType.GuildStageVoice ? 10000 : 0) + (c.rawPosition ?? 0);
    const kids = (pid) => all.filter(c => c.type !== discord_js_1.ChannelType.GuildCategory && (c.parentId || null) === pid).sort((a, b) => pos(a) - pos(b));
    const cats = all.filter(c => c.type === discord_js_1.ChannelType.GuildCategory).sort((a, b) => (a.rawPosition ?? 0) - (b.rawPosition ?? 0));
    return [...kids(null), ...cats.flatMap(c => [c, ...kids(c.id)])].map(c => ({ id: c.id, name: c.name, type: c.type, parentId: c.parentId || null }));
}
async function extraState(guild) {
    const g = await database_1.db.guild.findUnique({ where: { id: guild.id } });
    const log = (0, serverLog_1.logSettings)(guild.id);
    const rr = await database_1.db.reactionRole.findMany({ where: { guildId: guild.id } });
    const mineG = (0, giveaway_utils_1.loadGiveaways)().filter(x => x.guildId === guild.id);
    const giveaways = [...mineG.filter(x => x.isActive).sort((a, b) => a.endTime - b.endTime), ...mineG.filter(x => !x.isActive).sort((a, b) => (0, giveaway_utils_1.endedAtOf)(b) - (0, giveaway_utils_1.endedAtOf)(a)).slice(0, 50)];
    const tm = globalThis.__studioTicketSystem;
    const recruits = (0, gameRecruit_1.listRecruits)(guild.id, 20);
    const games = (0, gameTiers_1.guildGames)(guild.id);
    const tiers = games.map(x => ({ key: x.key, game: x.game, entries: (0, gameTiers_1.gameEntries)(guild.id, x.key).map(e => ({ userId: e.userId, ...e.entry })) }));
    const userIds = [...giveaways.map(x => x.hostId), ...giveaways.flatMap(x => x.winners || []), ...recruits.flatMap(([, r]) => [r.userId, ...r.accepted, ...r.declined.map(d => d.id)]), ...tiers.flatMap(t => t.entries.map(e => e.userId))];
    const live = (0, liveRanking_1.liveRanking)(guild.id);
    return {
        userIds,
        state: {
            categories: guild.channels.cache.filter(c => c.type === discord_js_1.ChannelType.GuildCategory).sort((a, b) => a.rawPosition - b.rawPosition).map(c => ({ id: c.id, name: c.name })),
            welcome: { channelId: g?.welcomeChannelId || null, message: koWelcome(g?.welcomeMessage), autoRoleId: g?.autoRoleId || null, leaveChannelId: g?.leaveChannelId || null, leaveMessage: koLeave(g?.leaveMessage),
                welcomeTitle: g?.welcomeTitle || '', welcomeColor: g?.welcomeColor ?? null, welcomeFooter: g?.welcomeFooter || '', leaveTitle: g?.leaveTitle || '', leaveColor: g?.leaveColor ?? null, leaveFooter: g?.leaveFooter || '', welcomeTheme: g?.welcomeTheme || null, leaveTheme: g?.leaveTheme || null },
            logs: { ...log, events: serverLog_1.LOG_EVENTS, groups: serverLog_1.LOG_GROUPS, cards: serverLog_1.LOG_CARDS, templateDefaults: serverLog_1.TEMPLATE_DEFAULTS, templateTags: serverLog_1.TEMPLATE_TAGS,
                allChannels: channelTree(guild) },
            reactionRoles: rr.map(x => ({ id: x.id, channelId: x.channelId, messageId: x.messageId, emoji: x.emoji, emojiUrl: /^\d+$/.test(x.emoji) ? `https://cdn.discordapp.com/emojis/${x.emoji}.png?size=32` : null, roleId: x.roleId })),
            giveaways: giveaways.map(x => ({ messageId: x.messageId, channelId: x.channelId, prize: x.prize, winnerCount: x.winnerCount, endTime: x.endTime, hostId: x.hostId, isActive: x.isActive, winners: x.winners || [], endedAt: x.isActive ? null : (0, giveaway_utils_1.endedAtOf)(x), deleteAt: x.isActive ? null : (0, giveaway_utils_1.endedAtOf)(x) + giveaway_utils_1.KEEP_ENDED_MS })),
            ticketSetup: tm?.getSetup?.(guild.id) || null,
            recruits: recruits.map(([mid, r]) => ({ messageId: mid, channelId: r.channelId, userId: r.userId, roleId: r.roleId, game: r.game, needed: r.needed ?? null, at: r.at, accepted: r.accepted, declined: r.declined, closed: !!r.closed, icon: r.icon || null })),
            tiers,
            updateNotice: (() => { const u = (0, updateNotice_1.updateNotice)(guild.id); return { channelId: u.channelId || null, roleId: u.roleId || null, enabled: !!(u.enabled && u.channelId), pending: u.enabled ? (0, updateNotice_1.pendingEntries)(guild.id).length : 0, lastPostedAt: u.lastPostedAt || null, entries: (0, updateNotice_1.postableEntries)().slice(0, 25).map(e => ({ id: e.id, date: e.date, title: e.title })) }; })(),
            liveRanking: live ? { channelId: live.channelId, messageId: live.messageId || null } : null,
            gamePresets: [...gameIcons_1.GAME_PRESETS.map(p => ({ id: p.value, label: p.label })), { id: gameIcons_1.OTHER_GAME, label: '기타 (직접 입력)' }],
            tierServers: gameTiers_1.SERVERS.map(s => ({ id: s.value, label: s.label })),
        },
    };
}
function looks(b, k) {
    const out = {};
    if ('title' in b)
        out[k + 'Title'] = optStr(b.title, 256, '제목');
    if ('footer' in b)
        out[k + 'Footer'] = optStr(b.footer, 200, '꼬리말');
    if ('color' in b) {
        if (b.color === '' || b.color === null)
            out[k + 'Color'] = undefined;
        else if (typeof b.color === 'string' && /^#?[0-9a-f]{6}$/i.test(b.color))
            out[k + 'Color'] = parseInt(b.color.replace('#', ''), 16);
        else
            throw new E('색상은 #B9A3E3 같은 모양으로 골라 주세요.');
    }
    if (Object.keys(out).length)
        out[k + 'Theme'] = undefined;
    return out;
}
exports.extraDeveloperActions = ['dev.status.get', 'dev.status.set', 'dev.maintenance.get', 'dev.maintenance.set', 'dev.maintenance.feature', 'dev.maintenance.extend'];
exports.extraActions = {
    'welcome.set': async (c) => {
        const channelId = c.b.channelId ? (await sendable(c.guild, c.b.channelId)).id : undefined;
        const autoRoleId = c.b.autoRoleId ? roleOf(c.guild, c.b.autoRoleId, '자동 역할').id : undefined;
        if (autoRoleId) {
            const me = c.guild.members.me ?? await c.guild.members.fetchMe();
            const r = c.guild.roles.cache.get(autoRoleId), old = (await database_1.db.guild.findUnique({ where: { id: c.guild.id } }))?.autoRoleId;
            if (r.managed || r.position >= me.roles.highest.position)
                throw new E('봇 역할보다 낮은 역할만 자동 역할로 줄 수 있어요. 디스코드 역할 순서를 확인해 주세요.');
            const why = old === autoRoleId ? null : (0, joinRoles_1.joinRoleBlocker)(c.guild, autoRoleId);
            if (why)
                throw new E(why);
        }
        const message = optStr(c.b.message, 1500, '환영 메시지');
        const patch = { welcomeChannelId: channelId, autoRoleId, ...(message ? { welcomeMessage: message } : {}), ...looks(c.b, 'welcome') };
        await database_1.db.guild.upsert({ where: { id: c.guild.id }, update: patch, create: patch });
    },
    'leave.set': async (c) => {
        const channelId = c.b.channelId ? (await sendable(c.guild, c.b.channelId)).id : undefined;
        const message = optStr(c.b.message, 1500, '퇴장 메시지');
        const patch = { leaveChannelId: channelId, ...(message ? { leaveMessage: message } : {}), ...looks(c.b, 'leave') };
        await database_1.db.guild.upsert({ where: { id: c.guild.id }, update: patch, create: patch });
    },
    'logs.channel': async (c) => {
        const card = c.b.card ? String(c.b.card) : null;
        if (card && !serverLog_1.LOG_CARDS.some(x => x.id === card))
            throw new E('알 수 없는 로그 종류예요.');
        (0, serverLog_1.setLogChannelFor)(c.guild.id, card, c.b.channelId ? (await sendable(c.guild, c.b.channelId)).id : null);
    },
    'logs.toggle': c => {
        const ev = String(c.b.event || '');
        if (!serverLog_1.LOG_EVENTS.some(([k]) => k === ev))
            throw new E('알 수 없는 로그 종류예요.');
        if (typeof c.b.enabled !== 'boolean')
            throw new E('켜기/끄기 값을 확인해주세요.');
        (0, serverLog_1.setLogToggle)(c.guild.id, ev, c.b.enabled);
    },
    'logs.card': c => {
        const card = String(c.b.card || '');
        if (card !== 'all' && !serverLog_1.LOG_CARDS.some(x => x.id === card))
            throw new E('알 수 없는 로그 종류예요.');
        if (typeof c.b.enabled !== 'boolean')
            throw new E('켜기/끄기 값을 확인해주세요.');
        (0, serverLog_1.setCardToggles)(c.guild.id, card, c.b.enabled);
    },
    'logs.template': c => {
        const key = String(c.b.key || '');
        if (!(key in serverLog_1.TEMPLATE_DEFAULTS))
            throw new E('알 수 없는 템플릿이에요.');
        (0, serverLog_1.setLogTemplate)(c.guild.id, key, optStr(c.b.text, 1000, '메시지 템플릿') || null);
    },
    'logs.ignore': c => {
        const kind = c.b.kind === 'roles' ? 'roles' : c.b.kind === 'channels' ? 'channels' : null;
        if (!kind)
            throw new E('제외 종류를 확인해주세요.');
        if (!Array.isArray(c.b.ids) || c.b.ids.length > 500)
            throw new E('목록을 확인해주세요.');
        const ids = c.b.ids.map((x) => id(x));
        const known = kind === 'roles' ? (x) => c.guild.roles.cache.has(x) : (x) => c.guild.channels.cache.has(x);
        (0, serverLog_1.setLogIgnore)(c.guild.id, kind, ids.filter(known));
    },
    'reactionRole.add': async (c) => {
        const ch = await sendable(c.guild, c.b.channelId, [discord_js_1.PermissionFlagsBits.AddReactions, discord_js_1.PermissionFlagsBits.ReadMessageHistory]);
        const messageId = id(c.b.messageId, '메시지 ID');
        const role = roleOf(c.guild, c.b.roleId);
        const me = c.guild.members.me ?? await c.guild.members.fetchMe();
        if (!me.permissions.has(discord_js_1.PermissionFlagsBits.ManageRoles))
            throw new E('봇에 역할 관리 권한이 필요해요.', 403);
        if (role.managed || role.position >= me.roles.highest.position)
            throw new E('봇 역할보다 낮은 역할만 줄 수 있어요. 디스코드 역할 순서를 확인해 주세요.');
        const raw = String(c.b.emoji ?? '').trim();
        if (!raw || raw.length > 80)
            throw new E('이모지를 입력해주세요.');
        const custom = raw.match(/^<a?:\w+:(\d+)>$/);
        const emoji = custom ? custom[1] : raw;
        const msg = await ch.messages.fetch(messageId).catch(() => null);
        if (!msg)
            throw new E('그 채널에서 메시지를 찾지 못했어요. 메시지 ID와 채널을 확인해 주세요.');
        if (await database_1.db.reactionRole.findUnique({ where: { messageId_emoji: { messageId, emoji } } }))
            throw new E('그 메시지에 이미 같은 이모지 반응 역할이 있어요.');
        try {
            await msg.react(custom ? custom[1] : raw);
        }
        catch {
            throw new E('그 이모지로 반응을 달 수 없어요. 기본 이모지나 이 서버의 이모지를 써 주세요.');
        }
        await database_1.db.reactionRole.create({ data: { guildId: c.guild.id, messageId, channelId: ch.id, emoji, roleId: role.id } });
    },
    'reactionRole.remove': async (c) => {
        const rid = int(c.b.id, 1, 1e9, '반응 역할');
        const list = await database_1.db.reactionRole.findMany({ where: { guildId: c.guild.id } });
        const rr = list.find(x => x.id === rid);
        if (!rr)
            throw new E('반응 역할을 찾지 못했어요.');
        await database_1.db.reactionRole.delete({ where: { id: rid } });
        try {
            const ch = c.guild.channels.cache.get(rr.channelId);
            const msg = await ch?.messages.fetch(rr.messageId);
            await msg?.reactions.cache.get(rr.emoji)?.users.remove(c.client.user.id);
        }
        catch { }
    },
    'giveaway.start': async (c) => {
        const ch = await sendable(c.guild, c.b.channelId, [discord_js_1.PermissionFlagsBits.AddReactions]);
        const prize = String(c.b.prize ?? '').trim();
        if (!prize || prize.length > 200)
            throw new E('경품은 1~200자로 입력해주세요.');
        const winners = int(c.b.winners, 1, 50, '당첨자 수');
        const minutes = int(c.b.minutes, 1, 60 * 24 * 30, '진행 시간(분)');
        const end = Date.now() + minutes * 60000;
        const msg = await ch.send({ embeds: [new discord_js_1.EmbedBuilder().setTitle('🎉 추첨 이벤트 🎉').setDescription(`**경품:** ${prize}`).addFields({ name: '당첨자 수', value: `${winners}명`, inline: true }, { name: '종료 시간', value: `<t:${Math.floor(end / 1000)}:R>`, inline: true }).setColor(0x00FF00).setFooter({ text: '🎉 반응을 눌러 참여하세요!' }).setTimestamp()], allowedMentions: { parse: [] } });
        await msg.react('🎉').catch(() => { });
        const data = { messageId: msg.id, channelId: ch.id, guildId: c.guild.id, prize, winnerCount: winners, endTime: end, hostId: c.userId, isActive: true };
        const all = (0, giveaway_utils_1.loadGiveaways)();
        all.push(data);
        (0, giveaway_utils_1.saveGiveaways)(all);
        (0, giveaway_utils_1.scheduleGiveaway)(c.client, msg.id, end);
    },
    'giveaway.end': async (c) => {
        const mid = id(c.b.messageId, '추첨');
        const g = (0, giveaway_utils_1.loadGiveaways)().find(x => x.messageId === mid && x.guildId === c.guild.id);
        if (!g)
            throw new E('추첨을 찾지 못했어요.');
        if (!g.isActive)
            throw new E('이미 끝난 추첨이에요.');
        const r = await (0, giveaway_utils_1.endGiveaway)(c.client, mid);
        if (!r.ended)
            throw new E(r.notice || '추첨을 끝내지 못했어요.');
        return { winners: r.winners.length, notice: r.notice || null };
    },
    'giveaway.delete': c => {
        const mid = id(c.b.messageId, '추첨');
        if (!(0, giveaway_utils_1.deleteGiveaway)(mid, c.guild.id))
            throw new E('추첨을 찾지 못했어요.');
    },
    'ticket.setup': async (c) => {
        const tm = globalThis.__studioTicketSystem;
        if (!tm)
            throw new E('티켓 기능을 불러오지 못했어요.');
        const me = c.guild.members.me ?? await c.guild.members.fetchMe();
        if (!me.permissions.has(discord_js_1.PermissionFlagsBits.ManageChannels))
            throw new E('티켓 채널을 만들려면 봇에 채널 관리 권한이 필요해요.', 403);
        const panel = await sendable(c.guild, c.b.panelChannelId);
        const log = await sendable(c.guild, c.b.logChannelId);
        const staff = roleOf(c.guild, c.b.staffRoleId, '스태프 역할');
        const cat = c.guild.channels.cache.get(String(c.b.categoryId ?? ''));
        if (!cat || cat.type !== discord_js_1.ChannelType.GuildCategory)
            throw new E('티켓 채널을 만들 카테고리를 선택해주세요.');
        tm.setSetup(c.guild.id, { panelChannel: panel.id, staffRole: staff.id, categoryParent: cat.id, logChannel: log.id });
        if (c.b.postPanel !== false)
            await (0, tickettype_1.postTicketPanel)(c.guild.id, panel);
    },
    'recruit.panel': async (c) => {
        const ch = await sendable(c.guild, c.b.channelId);
        const role = roleOf(c.guild, c.b.roleId, '대상 역할');
        await (0, gameRecruit_1.assertCanPing)(c.guild, role.id);
        await ch.send((0, gameRecruit_1.panelMessage)(role.id, optStr(c.b.description, 300, '설명')));
    },
    'recruit.send': async (c) => {
        const ch = await sendable(c.guild, c.b.channelId);
        const role = roleOf(c.guild, c.b.roleId, '대상 역할');
        const game = (0, gameRecruit_1.resolveGame)(String(c.b.game || ''), optStr(c.b.custom, 80, '게임 이름'));
        const needed = (0, gameRecruit_1.parseNeeded)(c.b.needed === '' || c.b.needed === undefined ? undefined : c.b.needed);
        await (0, gameRecruit_1.sendRecruit)({ guild: c.guild, channel: ch, user: { id: c.userId } }, role.id, game, needed);
    },
    'recruit.close': async (c) => { await (0, gameRecruit_1.closeRecruit)(c.client, c.guild.id, id(c.b.messageId, '모집')); },
    'tier.panel': async (c) => {
        const ch = await sendable(c.guild, c.b.channelId);
        const key = (0, gameTiers_1.panelGameKey)(c.guild.id);
        const msg = await ch.send((0, gameTiers_1.panelMessage)(c.guild.id, key, c.guild));
        (0, gameTiers_1.rememberPanel)(msg.id, { guildId: c.guild.id, channelId: ch.id, game: key });
    },
    'tier.set': async (c) => {
        const userId = id(c.b.userId, '멤버');
        const m = await c.guild.members.fetch(userId).catch(() => null);
        if (!m)
            throw new E('서버에서 그 멤버를 찾지 못했어요.');
        const game = c.b.key ? ((0, gameTiers_1.guildGames)(c.guild.id).find(g => g.key === c.b.key)?.game ?? '') : (0, gameRecruit_1.resolveGame)(String(c.b.game || ''), optStr(c.b.custom, 80, '게임 이름'));
        if (!game)
            throw new E('게임을 골라 주세요.');
        const prev = (0, gameTiers_1.getTier)(c.guild.id, userId, (0, gameTiers_1.gameKey)(game));
        if (prev && c.b.create === true)
            throw new E('이미 그 게임에 등록한 멤버예요. 오른쪽 목록에서 수정해 주세요.');
        const nickIn = c.b.nick === undefined ? undefined : String(c.b.nick).trim();
        const nick = nickIn === undefined ? (prev && !prev.nickIsDefault ? prev.nick : '') : nickIn;
        const server = c.b.server === undefined ? undefined : String(c.b.server);
        const r = (0, gameTiers_1.setTier)(c.guild.id, userId, { game, nick, defaultNick: m.displayName, best: optStr(c.b.best, 30, '최고 티어'), current: optStr(c.b.current, 30, '현재 티어'), server });
        await (0, gameTiers_1.refreshPanels)(c.client, c.guild.id);
        return r;
    },
    'me.tier.set': async (c) => exports.extraActions['tier.set']({ ...c, b: { ...c.b, userId: c.userId } }),
    'me.tier.remove': async (c) => exports.extraActions['tier.remove']({ ...c, b: { ...c.b, userId: c.userId } }),
    'tier.remove': async (c) => {
        const userId = id(c.b.userId, '멤버');
        const key = String(c.b.key || '');
        if (!(0, gameTiers_1.removeTier)(c.guild.id, userId, key))
            throw new E('그 티어 등록을 찾지 못했어요.');
        await (0, gameTiers_1.refreshPanels)(c.client, c.guild.id);
    },
    'ranking.set': async (c) => {
        const ch = await sendable(c.guild, c.b.channelId, [discord_js_1.PermissionFlagsBits.ReadMessageHistory]);
        const old = (0, liveRanking_1.liveRanking)(c.guild.id);
        (0, liveRanking_1.setLiveRanking)(c.guild.id, { channelId: ch.id, messageId: old?.channelId === ch.id ? old.messageId : undefined });
        await (0, liveRanking_1.refreshRanking)(c.client, c.guild.id);
    },
    'ranking.off': c => { if (!(0, liveRanking_1.liveRanking)(c.guild.id))
        throw new E('실시간 랭킹이 켜져 있지 않아요.'); (0, liveRanking_1.setLiveRanking)(c.guild.id, undefined); },
    'ranking.refresh': async (c) => { if (!(0, liveRanking_1.liveRanking)(c.guild.id))
        throw new E('실시간 랭킹이 켜져 있지 않아요.'); await (0, liveRanking_1.refreshRanking)(c.client, c.guild.id); },
    'updatenotice.set': async (c) => {
        const ch = await sendable(c.guild, c.b.channelId);
        const roleId = c.b.roleId ? roleOf(c.guild, c.b.roleId, '멘션 역할').id : null;
        (0, updateNotice_1.setUpdateNotice)(c.guild.id, { channelId: ch.id, roleId, enabled: true });
    },
    'updatenotice.off': c => { (0, updateNotice_1.setUpdateNotice)(c.guild.id, { enabled: false }); },
    'updatenotice.post': async (c) => {
        const entryId = c.b.entryId ? String(c.b.entryId) : undefined;
        if (entryId && !(0, updateNotice_1.postableEntries)().some(e => e.id === entryId))
            throw new E('그 소식을 찾지 못했어요.');
        try {
            await (0, updateNotice_1.postUpdateNow)(c.client, c.guild, entryId);
        }
        catch (err) {
            throw new E(err.message);
        }
    },
    'dev.status.get': () => ({ ...(0, statusRotator_1.statusSettings)(), managerMessages: [...statusRotator_1.MANAGER_STATUS_MESSAGES] }),
    'dev.status.set': c => (0, statusRotator_1.setStatusSettings)({ messages: c.b.messages, intervalSec: c.b.intervalSec, showServers: c.b.showServers, reset: c.b.reset === true }),
    'dev.maintenance.get': c => ({ ...(0, maintenance_1.maintenanceSettings)(), guilds: maintGuilds(c.client) }),
    'dev.maintenance.set': c => ({
        ...(0, maintenance_1.setMaintenance)(c.b.role, {
            enabled: c.b.enabled,
            urgent: c.b.urgent,
            startAt: c.b.startAt,
            endAt: c.b.endAt,
            reason: c.b.reason,
            allowedFeatures: c.b.allowedFeatures,
            allowDeveloperBypass: c.b.allowDeveloperBypass,
            reset: c.b.reset === true,
        }),
        guilds: maintGuilds(c.client),
    }),
    'dev.maintenance.feature': c => {
        const list = Array.isArray(c.b.features) ? c.b.features.map(String) : [String(c.b.feature ?? '')];
        return {
            ...(0, maintenance_1.setFeatureMaintenance)(list, {
                off: c.b.off === true,
                urgent: c.b.urgent,
                startAt: c.b.startAt,
                endAt: c.b.endAt,
                reason: c.b.reason,
                parts: c.b.parts,
                where: c.b.where,
                guilds: c.b.guilds,
                users: c.b.users,
                devPass: c.b.devPass,
                notice: c.b.notice,
            }),
            guilds: maintGuilds(c.client),
        };
    },
    'dev.maintenance.extend': c => {
        const mins = Number(c.b.minutes ?? 30);
        const res = c.b.role
            ? (0, maintenance_1.extendBotMaintenance)(c.b.role, mins)
            : (0, maintenance_1.extendFeatureMaintenance)(Array.isArray(c.b.features) ? c.b.features.map(String) : [String(c.b.feature ?? '')], mins);
        return { ...res, guilds: maintGuilds(c.client) };
    },
};
function maintGuilds(client) {
    const map = new Map();
    for (const c of [client, (0, bots_1.managerClient)()]) {
        if (!c?.guilds?.cache)
            continue;
        for (const g of c.guilds.cache.values())
            map.set(g.id, g.name);
    }
    return [...map.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}
