"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MANAGER_INVITE_PERMS = exports.MEMBER_INVITE_PERMS = exports.COMMAND_BOT = exports.BOT_NAMES = void 0;
exports.withGa = withGa;
exports.actionBot = actionBot;
exports.setBots = setBots;
exports.memberClient = memberClient;
exports.managerClient = managerClient;
exports.managerOnline = managerOnline;
exports.botFor = botFor;
exports.handles = handles;
exports.readsFrom = readsFrom;
exports.botIds = botIds;
exports.botForChannel = botForChannel;
exports.guildIdOf = guildIdOf;
exports.onFor = onFor;
exports.inviteUrl = inviteUrl;
exports.botsInfo = botsInfo;
exports.guildBots = guildBots;
exports.allGuilds = allGuilds;
exports.guildFor = guildFor;
const discord_js_1 = require("discord.js");
const meta_1 = require("./features/meta");
exports.BOT_NAMES = { member: '민쭌봇', manager: '만준봇' };
function withGa(name) {
    const c = name.charCodeAt(name.length - 1);
    const batchim = c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0;
    return name + (batchim ? '이' : '가');
}
exports.COMMAND_BOT = {
    '음성': 'member', '욕설필터': 'member', '발음사전': 'member', '읽기제외': 'member',
    '레벨': 'member', '순위': 'member', '실시간-랭킹': 'member', '레벨설정': 'member',
    '투표': 'member', '추첨': 'member', '게임모집': 'member', '티어': 'member', '음성방': 'member',
    '민쭌봇채널': 'member', '유저정보': 'member', '서버정보': 'member', '메시지꾸미기': 'member', '내정보삭제': 'member',
    '출석': 'member', '포인트': 'member', '상점': 'member', '게임': 'member', '퀴즈': 'member', '생일': 'member',
    '펫': 'member', '펫관리': 'member', '업적': 'member', '프로필': 'member', '단짝': 'member', '미션': 'member', '고민': 'member', '활동': 'member',
    '자동삭제': 'manager', '로그-설정': 'manager', '환영설정': 'manager', '퇴장설정': 'manager',
    '반응역할추가': 'manager', '반응역할제거': 'manager', '반응역할목록': 'manager', '반응역할패널': 'manager',
    '메시지삭제': 'manager', '킥': 'manager', '밴': 'manager', '티켓': 'manager', '티켓-설정': 'manager',
    '메시지': 'manager', '임베드': 'manager', '자동관리': 'manager', '경고': 'manager', '타임아웃': 'manager',
    '예약공지': 'manager', '꾸미기': 'manager', '업데이트공지': 'manager', '관리템플릿': 'manager',
    '입장인증': 'manager', '고정메시지': 'manager', '서버백업': 'manager',
    '변경알림': 'manager',
    '신고함': 'manager', '레이드방어': 'manager', '서버통계': 'manager', '메모': 'manager', '자동역할': 'manager', '지원서': 'manager',
    '권한': 'manager',
    '핑': 'both', '대시보드': 'both', '가이드': 'both', '도움말': 'both', '약관': 'both', '추천': 'both', '문의': 'both', '상태': 'both',
    ...Object.fromEntries(Object.entries(meta_1.FEATURE_COMMAND).map(([name, x]) => [name, x.bot])),
};
const MANAGER_ACTION_PREFIXES = ['message.', 'embed.', 'autoDelete.', 'automod.', 'member.', 'warn.', 'announcement.', 'ticket.', 'decor.', 'welcome.', 'leave.', 'logs.', 'reactionRole.', 'updatenotice.', 'mtpl.', 'verify.', 'sticky.', 'backup.', 'report.', 'raid.', 'stats.', 'note.', 'autorole.', 'form.', 'livesync.'];
function actionBot(action) {
    const tab = (0, meta_1.tabOf)(action, '.');
    if (tab)
        return tab.bot;
    return MANAGER_ACTION_PREFIXES.some(p => action.startsWith(p)) ? 'manager' : 'member';
}
let main = null;
let manager = null;
function setBots(member, mgr) { main = member; manager = mgr ?? null; }
function memberClient() { if (!main)
    throw new Error('민쭌봇이 아직 준비되지 않았어요.'); return main; }
function managerClient() { return manager; }
function managerOnline() { return !!manager?.isReady(); }
function botFor(role, guildId, fallback) {
    if (!main && fallback)
        return fallback;
    const m = memberClient();
    if (role === 'manager' && manager?.isReady() && guildId && manager.guilds.cache.has(guildId))
        return manager;
    return m;
}
function handles(client, role, guildId) {
    if (!main)
        return true;
    if (role === 'member')
        return client === main;
    return client === botFor('manager', guildId);
}
function readsFrom(client, guildId) {
    return !main || client === main || !main.guilds.cache.has(guildId);
}
function botIds() {
    return new Set([main?.user?.id, manager?.user?.id].filter((x) => !!x));
}
function botForChannel(role, channelId, fallback) {
    if (!main)
        return fallback;
    if (role === 'manager' && manager?.isReady()) {
        const ch = manager.channels.cache.get(channelId);
        if (ch?.guildId)
            return manager;
    }
    return main;
}
function guildIdOf(args) {
    for (const a of args) {
        if (!a || typeof a !== 'object')
            continue;
        if (typeof a.guildId === 'string')
            return a.guildId;
        if (a.guild?.id)
            return a.guild.id;
        if (a.message?.guildId)
            return a.message.guildId;
        if (typeof a.first === 'function') {
            const f = a.first();
            if (f?.guildId)
                return f.guildId;
        }
        if (a.constructor?.name === 'Guild' && typeof a.id === 'string')
            return a.id;
    }
    return null;
}
function onFor(client, role, event, fn) {
    client.on(event, (...args) => { if (handles(client, role, guildIdOf(args)))
        return fn(...args); });
}
exports.MEMBER_INVITE_PERMS = discord_js_1.PermissionFlagsBits.ViewChannel | discord_js_1.PermissionFlagsBits.SendMessages | discord_js_1.PermissionFlagsBits.SendMessagesInThreads | discord_js_1.PermissionFlagsBits.EmbedLinks | discord_js_1.PermissionFlagsBits.AttachFiles |
    discord_js_1.PermissionFlagsBits.ReadMessageHistory | discord_js_1.PermissionFlagsBits.AddReactions | discord_js_1.PermissionFlagsBits.ManageMessages | discord_js_1.PermissionFlagsBits.Connect | discord_js_1.PermissionFlagsBits.Speak |
    discord_js_1.PermissionFlagsBits.MoveMembers | discord_js_1.PermissionFlagsBits.ManageChannels | discord_js_1.PermissionFlagsBits.ManageRoles;
exports.MANAGER_INVITE_PERMS = discord_js_1.PermissionFlagsBits.ViewChannel | discord_js_1.PermissionFlagsBits.SendMessages | discord_js_1.PermissionFlagsBits.SendMessagesInThreads | discord_js_1.PermissionFlagsBits.EmbedLinks | discord_js_1.PermissionFlagsBits.AttachFiles |
    discord_js_1.PermissionFlagsBits.ReadMessageHistory | discord_js_1.PermissionFlagsBits.AddReactions | discord_js_1.PermissionFlagsBits.ManageMessages | discord_js_1.PermissionFlagsBits.ManageRoles | discord_js_1.PermissionFlagsBits.ManageChannels |
    discord_js_1.PermissionFlagsBits.KickMembers | discord_js_1.PermissionFlagsBits.BanMembers | discord_js_1.PermissionFlagsBits.ModerateMembers | discord_js_1.PermissionFlagsBits.ManageNicknames | discord_js_1.PermissionFlagsBits.ManageGuild |
    discord_js_1.PermissionFlagsBits.ViewAuditLog | discord_js_1.PermissionFlagsBits.CreateInstantInvite | discord_js_1.PermissionFlagsBits.CreateGuildExpressions;
function inviteUrl(clientId, guildId, role = 'member') {
    const perms = role === 'manager' ? exports.MANAGER_INVITE_PERMS : exports.MEMBER_INVITE_PERMS;
    const q = new URLSearchParams({ client_id: clientId, scope: 'bot applications.commands', permissions: perms.toString() });
    if (guildId) {
        q.set('guild_id', guildId);
        q.set('disable_guild_select', 'true');
    }
    return `https://discord.com/oauth2/authorize?${q}`;
}
function botsInfo() {
    const one = (role, c, configured) => ({
        role, name: exports.BOT_NAMES[role], nameGa: withGa(exports.BOT_NAMES[role]), configured, online: !!c?.isReady(),
        id: c?.user?.id ?? null, tag: c?.user?.username ?? null,
        avatar: c?.user ? c.user.displayAvatarURL({ size: 64 }) : null,
    });
    return {
        split: !!manager,
        member: one('member', main, true),
        manager: one('manager', manager, !!manager),
    };
}
function guildBots(guildId) {
    const m = main, g = manager;
    const managerId = g?.user?.id ?? process.env.MANAGER_CLIENT_ID?.trim() ?? null;
    const memberId = m?.user?.id ?? process.env.DISCORD_CLIENT_ID?.trim() ?? null;
    return {
        member: { in: !!m?.guilds.cache.has(guildId), invite: memberId ? inviteUrl(memberId, guildId, 'member') : null },
        manager: { in: !!(g?.isReady() && g.guilds.cache.has(guildId)), invite: g && managerId ? inviteUrl(managerId, guildId, 'manager') : null },
    };
}
function allGuilds(fallback) {
    const base = main ?? fallback;
    const out = new Map();
    for (const g of base?.guilds.cache.values() ?? [])
        out.set(g.id, g);
    if (manager?.isReady())
        for (const g of manager.guilds.cache.values())
            if (!out.has(g.id))
                out.set(g.id, g);
    return [...out.values()];
}
function guildFor(role, guildId, fallback) {
    if (!main)
        return fallback?.guilds.cache.get(guildId);
    return botFor(role, guildId).guilds.cache.get(guildId) ?? main.guilds.cache.get(guildId) ?? (manager?.isReady() ? manager.guilds.cache.get(guildId) : undefined);
}
