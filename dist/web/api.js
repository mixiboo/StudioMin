"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.actions = exports.actionLevel = exports.devGuildOnlyActions = exports.developerActions = exports.commandList = exports.WebError = void 0;
exports.guildSummary = guildSummary;
exports.guildState = guildState;
exports.activeVoice = activeVoice;
exports.managerOverview = managerOverview;
exports.myTts = myTts;
exports.stateFor = stateFor;
exports.searchMembers = searchMembers;
exports.memberInfo = memberInfo;
const featureUsage_1 = require("../services/featureUsage");
const playPets_1 = require("../services/playPets");
const discord_js_1 = require("discord.js");
const autoDelete_1 = require("../services/autoDelete");
const ttsSettings_1 = require("../services/ttsSettings");
const tts_1 = require("../services/tts");
const ttsPanel_1 = require("../services/ttsPanel");
const profanity_1 = require("../services/profanity");
const ttsDictionary_1 = require("../services/ttsDictionary");
const moderation_1 = require("../services/moderation");
const serverLog_1 = require("../services/serverLog");
const levels_1 = require("../services/levels");
const polls_1 = require("../services/polls");
const announcements_1 = require("../services/announcements");
const auth_1 = require("./auth");
const ttsSettings_2 = require("../services/ttsSettings");
const speech_1 = require("../services/speech");
const audio_1 = require("../services/audio");
const voiceEffects_1 = require("../services/voiceEffects");
const ttsOptions_1 = require("../services/ttsOptions");
const apiExtra_1 = require("./apiExtra");
const apiDecor_1 = require("./apiDecor");
const apiManageTpl_1 = require("./apiManageTpl");
const apiOps_1 = require("./apiOps");
const apiOpsPlus_1 = require("./apiOpsPlus");
const live_1 = require("./live");
const liveSync_1 = require("../services/liveSync");
const apiTempVoice_1 = require("./apiTempVoice");
const apiFun_1 = require("./apiFun");
const apiPet_1 = require("./apiPet");
const apiPlay_1 = require("./apiPlay");
const apiSpeak_1 = require("./apiSpeak");
const apiInquiry_1 = require("./apiInquiry");
const apiHealth_1 = require("./apiHealth");
const apiSafe_1 = require("./apiSafe");
const apiDesign_1 = require("./apiDesign");
const dashboardAccess_1 = require("../services/dashboardAccess");
const commandCatalog_1 = require("../services/commandCatalog");
const permCategories_1 = require("../services/permCategories");
const permAdmin_1 = require("../services/permAdmin");
const joinRoles_1 = require("../services/joinRoles");
const apiAccess_1 = require("./apiAccess");
const devView_1 = require("./devView");
const voteUnlock_1 = require("../services/voteUnlock");
const azureSpeech_1 = require("../services/azureSpeech");
const features_1 = require("../features");
const tickettype_1 = require("../features/support/tickettype");
const transcript_1 = require("../features/support/transcript");
const sanctionNotice_1 = require("../services/sanctionNotice");
const modActivity_1 = require("../services/modActivity");
class WebError extends Error {
    constructor(message, status = 400) {
        super(message);
        this.status = status;
    }
}
exports.WebError = WebError;
const ID = /^\d{5,25}$/;
const id = (v, what = 'ID') => { const s = String(v ?? '').trim(); if (!ID.test(s))
    throw new WebError(`${what}를 확인해주세요.`); return s; };
const str = (v, max, what, min = 1) => { if (typeof v !== 'string' || v.trim().length < min || v.length > max)
    throw new WebError(`${what}은(는) ${min}~${max}자로 입력해주세요.`); return v.trim(); };
const bool = (v, what) => { if (typeof v !== 'boolean')
    throw new WebError(`${what} 값을 확인해주세요.`); return v; };
const int = (v, lo, hi, what) => { const n = typeof v === 'string' ? Number(v) : v; if (typeof n !== 'number' || !Number.isInteger(n) || n < lo || n > hi)
    throw new WebError(`${what}은(는) ${lo}~${hi} 사이의 정수로 입력해주세요.`); return n; };
function textChannel(guild, channelId) {
    const c = guild.channels.cache.get(String(channelId ?? ''));
    if (!c || (c.type !== discord_js_1.ChannelType.GuildText && c.type !== discord_js_1.ChannelType.GuildAnnouncement))
        throw new WebError('채팅 채널을 선택해주세요.');
    return c;
}
function role(guild, roleId) {
    const r = guild.roles.cache.get(String(roleId ?? ''));
    if (!r)
        throw new WebError('역할을 선택해주세요.');
    return r;
}
async function names(guild, ids) {
    const want = [...new Set(ids)].filter(i => ID.test(i) && !guild.members.cache.has(i)).slice(0, 100);
    if (want.length)
        await guild.members.fetch({ user: want }).catch(() => null);
    const out = {};
    for (const i of new Set(ids)) {
        const m = guild.members.cache.get(i), u = m?.user || guild.client.users.cache.get(i);
        out[i] = { name: m?.displayName || u?.username || `알 수 없는 사용자`, avatar: (m || u)?.displayAvatarURL({ size: 64 }) };
    }
    return out;
}
function guildSummary(g) { return { id: g.id, name: g.name, icon: g.iconURL({ size: 64 }), memberCount: g.memberCount }; }
async function guildState(guild) {
    const lb = (0, levels_1.leaderboard)(guild.id, 50), warned = (0, moderation_1.warnedUsers)(guild.id), excluded = (0, ttsDictionary_1.excludedUsers)(guild.id);
    const tm = globalThis.__studioTicketSystem;
    const tickets = (tm?.getActiveTickets?.(guild.id) || []);
    const extra = await (0, apiExtra_1.extraState)(guild);
    const people = await names(guild, [...lb.map(x => x.id), ...warned.map(x => x.userId), ...excluded, ...tickets.map(t => t.userId), ...extra.userIds]);
    const session = tts_1.sessions.get(guild.id), cfg = (0, ttsSettings_1.panelConfig)(guild.id);
    const me = guild.members.me;
    return {
        ...guildSummary(guild),
        channels: guild.channels.cache.filter(c => c.type === discord_js_1.ChannelType.GuildText || c.type === discord_js_1.ChannelType.GuildAnnouncement).sort((a, b) => a.rawPosition - b.rawPosition).map(c => ({ id: c.id, name: c.name })),
        roles: guild.roles.cache.filter(r => !r.managed).sort((a, b) => b.position - a.position).map(r => ({ id: r.id, name: r.id === guild.id ? '@everyone' : r.name, color: r.hexColor, position: r.position, assignable: !!me && r.id !== guild.id && r.position < me.roles.highest.position })),
        bot: { canTimeout: !!me?.permissions.has(discord_js_1.PermissionFlagsBits.ModerateMembers), canManageRoles: !!me?.permissions.has(discord_js_1.PermissionFlagsBits.ManageRoles), highestRole: me?.roles.highest.name },
        people,
        autoDelete: (0, autoDelete_1.rulesFor)(guild.id).map(([channelId, rule]) => ({ channelId, ...rule, scope: rule.scope || 'humans' })),
        tts: { config: cfg, voiceChannelName: guild.channels.cache.get(session?.voiceChannelId || '')?.name, phase: session?.phase, queueLength: session?.queue.length || 0 },
        profanity: (0, profanity_1.filterSettings)(guild.id),
        dictionary: Object.entries((0, ttsDictionary_1.dictionary)(guild.id)).map(([word, reading]) => ({ word, reading })),
        excluded,
        automod: (0, moderation_1.autoModSettings)(guild.id),
        warnings: warned,
        levels: { settings: (0, levels_1.levelSettings)(guild.id), leaderboard: lb },
        polls: (0, polls_1.activePolls)(guild.id).map(([pid, p]) => ({ id: pid, channelId: p.channelId, question: p.question, options: p.options, counts: (0, polls_1.tally)(p).counts, voters: (0, polls_1.tally)(p).voters, multi: p.multi, endsAt: p.endsAt })),
        endedPolls: (0, polls_1.endedPolls)(guild.id).slice(0, 50).map(([pid, p]) => ({ id: pid, channelId: p.channelId, question: p.question, options: p.options, counts: (0, polls_1.tally)(p).counts, voters: (0, polls_1.tally)(p).voters, multi: p.multi, endedAt: p.endedAt, deleteAt: (p.endedAt || 0) + polls_1.KEEP_ENDED_MS })),
        announcements: (0, announcements_1.listAnnouncements)(guild.id),
        tickets: tickets.map(t => ({ channelId: t.channelId, channelName: guild.channels.cache.get(t.channelId)?.name || t.channelId, userId: t.userId, category: (0, tickettype_1.typeName)(t.category || '문의') })),
        ...extra.state,
    };
}
function activeVoice(guild) {
    return guild.channels.cache
        .filter(c => (c.type === discord_js_1.ChannelType.GuildVoice || c.type === discord_js_1.ChannelType.GuildStageVoice) && c.members?.some((m) => !m.user.bot))
        .sort((a, b) => a.rawPosition - b.rawPosition)
        .map((c) => {
        const people = [...c.members.values()].filter((m) => !m.user.bot);
        return { id: c.id, name: c.name, count: people.length, members: people.slice(0, 8).map((m) => ({ name: m.displayName, avatar: m.displayAvatarURL({ size: 64 }) })) };
    });
}
const lastFetch = new Map();
async function managerOverview(guild) {
    if (Date.now() - (lastFetch.get(guild.id) || 0) > 600000) {
        lastFetch.set(guild.id, Date.now());
        await guild.members.fetch().catch(() => null);
    }
    const now = Date.now();
    const rows = [...guild.members.cache.values()].filter(m => !m.user.bot).map(m => {
        const st = (0, levels_1.userStats)(guild.id, m.id);
        return { id: m.id, name: m.displayName, avatar: m.displayAvatarURL({ size: 64 }), messages: st.messages, voiceMinutes: st.voiceMinutes, level: st.level, score: st.messages + st.voiceMinutes, days: m.joinedTimestamp ? Math.floor((now - m.joinedTimestamp) / 86400e3) : null };
    });
    const most = [...rows].sort((a, b) => b.score - a.score).filter(r => r.score > 0).slice(0, 5);
    const least = [...rows].sort((a, b) => a.score - b.score || (b.days ?? 0) - (a.days ?? 0)).slice(0, 5);
    const humans = rows.length;
    return { humans, bots: guild.memberCount - humans, most, least, modActivity: (0, modActivity_1.recentMod)(guild.id, 10) };
}
function myTts(guild, userId) {
    const session = tts_1.sessions.get(guild.id), settings = (0, ttsSettings_2.personal)(guild.id, userId), open = (0, voteUnlock_1.perkOpen)('voice', guild.id, userId), now = (0, ttsSettings_2.basicVoice)(settings.preset);
    return {
        settings, readsAs: open || now.id === settings.preset || settings.shuffle === 'all' ? null : now.label,
        presets: ttsSettings_2.presets.map(p => ({ id: p.id, label: p.label, azureOnly: !!p.edgeVoice, locked: !open && !(0, ttsSettings_2.isBasicVoice)(p) })),
        effects: voiceEffects_1.EFFECTS.map(x => ({ id: x.id, label: !open && (0, ttsSettings_2.isPaidEffect)(x.id) ? `${x.label} (추천하면 열려요)` : x.label })), effectOff: !open && (0, ttsSettings_2.isPaidEffect)(settings.effect), shuffles: ttsSettings_2.SHUFFLES.map(x => ({ id: x.id, label: !open && x.id === 'funny' ? `${x.label} (추천하면 열려요)` : x.label })), limits: ttsSettings_2.LIMITS, endingMax: ttsSettings_2.ENDING_MAX,
        engine: open ? (0, azureSpeech_1.engineStatus)().active : 'edge',
        botVoiceChannel: guild.channels.cache.get(session?.voiceChannelId || '')?.name || null,
    };
}
exports.commandList = commandCatalog_1.commandCatalog;
const STATE_CATS = {
    autoDelete: ['automod'], automod: ['automod'], warnings: ['members', 'automod'],
    tts: ['tts'], ttsOptions: ['tts'], profanity: ['tts'], dictionary: ['tts'], excluded: ['tts', 'members'],
    announcements: ['announce'], updateNotice: ['announce'], tickets: ['tickets'], ticketSetup: ['tickets'],
    welcome: ['welcome', 'decor'], logs: ['logs'], liveSync: ['logs'], reactionRoles: ['roles'], giveaways: ['events'],
    decor: ['decor', 'setup'], manageTpl: ['decor'], tempVoice: ['tempvoice'],
};
const SUB_CATS = {
    ops: { verify: ['welcome'], stickies: ['announce'], backups: ['backup'], backupAuto: ['backup'], restore: ['backup'] },
    opsPlus: { report: ['safety'], raid: ['safety'], stats: ['logs'], notes: ['members'], autoroles: ['roles'], forms: ['forms'] },
};
const SHARED_KEYS = ['bot', 'categories'];
function pickState(full, base, can, manager) {
    const ok = (cats) => cats ? cats.some(c => can[c]) : manager, out = { ...base };
    for (const [k, v] of Object.entries(full)) {
        if (k === 'levels') {
            out.levels = can.levels ? v : { leaderboard: v.leaderboard };
            continue;
        }
        if (SUB_CATS[k]) {
            out[k] = Object.fromEntries(Object.entries(v).filter(([x]) => x === 'botPerms' || ok(SUB_CATS[k][x])));
            continue;
        }
        if (SHARED_KEYS.includes(k) || k in base || ok(STATE_CATS[k]))
            out[k] = v;
    }
    return out;
}
async function stateFor(guild, userId, level, member = null, grants = true) {
    const can = (0, dashboardAccess_1.manageMap)(guild.id, member, level, grants), partial = level === 'user' && Object.values(can).some(Boolean);
    const perm = { can, pages: (0, permCategories_1.pageCategories)(), partial };
    const usage = (0, featureUsage_1.usageReport)(p => level === 'admin' || (p !== 'permissions' && (level === 'manager' || !!(0, permCategories_1.pageCategories)()[p]?.some(c => can[c]))));
    const mine = { perm, usage, ...guildSummary(guild), level, features: features_1.features.state(guild.id, can), myTts: myTts(guild, userId), activeVoice: activeVoice(guild), myPet: (0, playPets_1.myPet)(guild.id, userId) };
    const xp = (0, levels_1.userXp)(guild.id, userId), myLevel = { ...(0, levels_1.levelInfo)(xp), xp, ...(0, levels_1.rankOf)(guild.id, userId) }, withMe = (s) => ({ ...s, levels: { ...s.levels, me: myLevel } });
    if (level === 'user') {
        const g = await guildState(guild);
        const base = {
            ...mine,
            channels: g.channels, roles: g.roles.map(r => ({ id: r.id, name: r.name, color: r.color })), people: g.people,
            levels: { leaderboard: g.levels.leaderboard }, polls: g.polls, endedPolls: g.endedPolls,
            tiers: g.tiers, recruits: g.recruits, gamePresets: g.gamePresets, tierServers: g.tierServers, liveRanking: g.liveRanking,
        };
        if (!partial)
            return withMe(base);
        const more = pickState(await managerState(guild, g), base, can, false);
        return withMe({ ...more, ...mine, roles: g.roles });
    }
    const base = await guildState(guild), full = { ...(await managerState(guild, base)), ...mine, managerOverview: await managerOverview(guild) };
    if (level !== 'admin')
        return withMe(pickState(full, { ...mine, managerOverview: full.managerOverview }, can, true));
    const access = { ...(0, permAdmin_1.accessState)(guild), join: await (0, joinRoles_1.joinState)(guild) };
    return withMe({ ...full, people: { ...(await names(guild, access.userIds)), ...full.people }, access });
}
async function managerState(guild, base) {
    const plus = (0, apiOpsPlus_1.opsPlusState)(guild), live = (0, liveSync_1.liveSyncState)(guild);
    return { ...base, people: { ...(await names(guild, [...plus.userIds, ...live.userIds])), ...base.people }, opsPlus: plus.state, liveSync: live.state, ttsOptions: (0, ttsOptions_1.ttsOptions)(guild.id), decor: (0, apiDecor_1.decorState)(guild), manageTpl: (0, apiManageTpl_1.manageTplState)(guild), tempVoice: (0, apiTempVoice_1.tempVoiceState)(guild), ops: (0, apiOps_1.opsState)(guild) };
}
async function searchMembers(guild, q) {
    const query = q.trim().toLowerCase().slice(0, 50);
    let found;
    if (ID.test(query)) {
        const m = await guild.members.fetch(query).catch(() => null);
        found = m ? [m] : [];
    }
    else if (query)
        found = [...(await guild.members.search({ query, limit: 25 }).catch(() => new Map())).values()];
    else
        found = [...guild.members.cache.values()].slice(0, 25);
    return found.filter(m => !m.user.bot).map(m => memberInfo(m));
}
function memberInfo(m) {
    const xp = (0, levels_1.userXp)(m.guild.id, m.id);
    return {
        id: m.id, name: m.displayName, username: m.user.username, avatar: m.displayAvatarURL({ size: 64 }),
        joinedAt: m.joinedTimestamp, timeoutUntil: m.communicationDisabledUntilTimestamp && m.communicationDisabledUntilTimestamp > Date.now() ? m.communicationDisabledUntilTimestamp : null,
        warnings: (0, moderation_1.warningsOf)(m.guild.id, m.id), level: { xp, ...(0, levels_1.levelInfo)(xp), rank: (0, levels_1.rankOf)(m.guild.id, m.id).rank },
        excluded: (0, ttsDictionary_1.excludedUsers)(m.guild.id).includes(m.id),
    };
}
const need = (c, perm, label, cats = []) => { if (!(0, auth_1.hasPerm)(c.cfg, c.member, c.userId, perm) && !cats.some(x => (0, dashboardAccess_1.isGranted)(c.member, x)))
    throw new WebError(`이 작업에는 디스코드 '${label}' 권한이 필요해요.`, 403); };
async function target(c) {
    const m = await c.guild.members.fetch(id(c.b.userId, '사용자')).catch(() => null);
    if (!m)
        throw new WebError('서버에서 그 사용자를 찾지 못했어요.');
    return m;
}
function above(c, m) {
    if (c.member && c.member.id !== c.guild.ownerId && !c.cfg.adminIds.has(c.userId) && m.roles.highest.position >= c.member.roles.highest.position)
        throw new WebError('나보다 높거나 같은 역할의 멤버는 처리할 수 없어요.', 403);
}
const who = (c) => `웹 패널(${c.userId})`;
const notice = (c, m, kind) => ({ kind, userId: m.id, reason: String(c.b.reason ?? '').trim().slice(0, 200) || '사유 없음', by: c.userId });
exports.developerActions = new Set(['dev.members', 'dev.user', 'dev.tts.reset', 'dev.stats.set', 'dev.tts.set', 'dev.stats.reset', 'dev.exclude', 'dev.warn.clear', 'dev.bulk', 'dev.viewas', 'dev.tts.engine', 'dev.tts.engine.set', 'dev.tts.engine.test', 'dev.vote.get', 'dev.vote.set', 'dev.vote.always', ...apiExtra_1.extraDeveloperActions, ...apiTempVoice_1.tempVoiceDevActions, ...apiSpeak_1.speakDevActions, ...apiInquiry_1.inquiryDevActions, ...apiDesign_1.designDevActions, ...apiHealth_1.healthDevActions, ...apiSafe_1.safeDevActions, ...Object.keys(apiPet_1.petDevActions), ...Object.keys(live_1.newsDevActions)]);
exports.devGuildOnlyActions = new Set(['dev.members', 'dev.user', 'dev.stats.set', 'dev.stats.reset', 'dev.tts.set', 'dev.tts.reset', 'dev.exclude', 'dev.warn.clear', 'dev.bulk', ...Object.keys(apiPet_1.petDevActions)]);
const listening = new Set();
exports.actionLevel = { 'me.tts.set': 'user', 'me.tts.reset': 'user', 'me.tts.preview': 'user', 'me.tts.listen': 'user', 'me.tier.set': 'user', 'me.tier.remove': 'user', 'recruit.send': 'user', 'access.roles': 'admin', 'access.command': 'admin', ...Object.fromEntries(apiAccess_1.accessAdminActions.map(a => [a, 'admin'])), ...Object.fromEntries(apiTempVoice_1.tempVoiceUserActions.map(a => [a, 'user'])), ...Object.fromEntries(apiFun_1.funUserActions.map(a => [a, 'user'])), ...Object.fromEntries(apiPet_1.petUserActions.map(a => [a, 'user'])), ...Object.fromEntries(apiPlay_1.playUserActions.map(a => [a, 'user'])), ...Object.fromEntries(apiPlay_1.playAdminActions.map(a => [a, 'admin'])), ...Object.fromEntries(apiOps_1.opsAdminActions.map(a => [a, 'admin'])), ...features_1.features.level };
function ttsPatch(b) {
    const patch = {};
    if (b.preset !== undefined) {
        if (!ttsSettings_2.presets.some(p => p.id === b.preset))
            throw new WebError('목소리를 다시 골라주세요.');
        patch.preset = b.preset;
    }
    for (const k of ttsSettings_2.NUMBER_KEYS)
        if (b[k] !== undefined) {
            const { lo, hi, name } = ttsSettings_2.LIMITS[k], n = typeof b[k] === 'string' && b[k].trim() ? Number(b[k]) : b[k];
            if (typeof n !== 'number' || !Number.isFinite(n) || n < lo || n > hi)
                throw new WebError(`${name}은(는) ${lo}~${hi} 사이로 정해주세요.`);
            patch[k] = k === 'speed' ? Math.round(n * 100) / 100 : Math.round(n);
        }
    if (b.effect !== undefined) {
        const e = voiceEffects_1.EFFECTS.find(x => x.id === b.effect);
        if (!e)
            throw new WebError('효과를 다시 골라주세요.');
        patch.effect = e.id;
    }
    if (b.shuffle !== undefined) {
        const e = ttsSettings_2.SHUFFLES.find(x => x.id === b.shuffle);
        if (!e)
            throw new WebError('글마다 목소리 바꾸기를 다시 골라주세요.');
        patch.shuffle = e.id;
    }
    if (b.ending !== undefined) {
        if (typeof b.ending !== 'string')
            throw new WebError('말끝을 다시 적어주세요.');
        patch.ending = b.ending;
    }
    if (b.enabled !== undefined)
        patch.enabled = bool(b.enabled, '내 읽기');
    if (b.announce !== undefined)
        patch.announce = bool(b.announce, '이름 읽기');
    return patch;
}
exports.actions = {
    'me.tts.set': c => {
        return (0, ttsSettings_2.setPersonal)(c.guild.id, c.userId, ttsPatch(c.b));
    },
    'me.tts.reset': c => (0, ttsSettings_2.resetPersonal)(c.guild.id, c.userId),
    'dev.members': async (c) => {
        const all = await c.guild.members.fetch().catch(() => c.guild.members.cache);
        const excluded = new Set((0, ttsDictionary_1.excludedUsers)(c.guild.id));
        return [...all.values()].filter(m => !m.user.bot).slice(0, 5000).map(m => {
            const st = (0, levels_1.userStats)(c.guild.id, m.id), tts = (0, ttsSettings_2.personal)(c.guild.id, m.id), top = m.roles?.highest;
            return {
                id: m.id, name: m.displayName, username: m.user.username, avatar: m.displayAvatarURL({ size: 64 }),
                level: st.level, xp: st.xp, messages: st.messages, voiceMinutes: st.voiceMinutes,
                tier: m.id === c.guild.ownerId ? 'owner' : (0, dashboardAccess_1.levelOf)(m, c.cfg.adminIds.has(m.id)),
                joinedAt: m.joinedTimestamp, createdAt: m.user.createdTimestamp,
                warnings: (0, moderation_1.warningsOf)(c.guild.id, m.id).length, excluded: excluded.has(m.id), ttsOn: tts.enabled,
                timeout: !!(m.communicationDisabledUntilTimestamp && m.communicationDisabledUntilTimestamp > Date.now()),
                topRole: top && top.id !== c.guild.id ? { name: top.name, color: top.hexColor } : null,
            };
        }).sort((a, b) => b.xp - a.xp || a.name.localeCompare(b.name, 'ko'));
    },
    'dev.user': async (c) => {
        const userId = id(c.b.userId, '사용자');
        const m = await c.guild.members.fetch(userId).catch(() => null);
        return {
            id: userId, name: m?.displayName || m?.user.username || userId, username: m?.user.username, avatar: m?.displayAvatarURL({ size: 64 }) || null,
            tts: (0, ttsSettings_2.personal)(c.guild.id, userId), stats: (0, levels_1.userStats)(c.guild.id, userId), rank: (0, levels_1.rankOf)(c.guild.id, userId).rank,
            inServer: !!m, tier: !m ? null : m.id === c.guild.ownerId ? 'owner' : (0, dashboardAccess_1.levelOf)(m, c.cfg.adminIds.has(m.id)),
            joinedAt: m?.joinedTimestamp ?? null, createdAt: m?.user?.createdTimestamp ?? null,
            timeoutUntil: m?.communicationDisabledUntilTimestamp && m.communicationDisabledUntilTimestamp > Date.now() ? m.communicationDisabledUntilTimestamp : null,
            roles: m?.roles?.cache ? [...m.roles.cache.values()].filter(r => r.id !== c.guild.id).sort((a, b) => b.position - a.position).map(r => ({ id: r.id, name: r.name, color: r.hexColor })) : [],
            warnings: (0, moderation_1.warningsOf)(c.guild.id, userId), excluded: (0, ttsDictionary_1.excludedUsers)(c.guild.id).includes(userId),
            voice: m?.voice?.channel?.name || null,
        };
    },
    'dev.tts.reset': c => (0, ttsSettings_2.resetPersonal)(c.guild.id, id(c.b.userId, '사용자')),
    'dev.tts.set': c => {
        const patch = ttsPatch(c.b);
        if (!Object.keys(patch).length)
            throw new WebError('바꿀 설정이 없어요.');
        return (0, ttsSettings_2.setPersonal)(c.guild.id, id(c.b.userId, '사용자'), patch);
    },
    'dev.stats.set': c => {
        const n = (v, what) => v === undefined || v === '' || v === null ? undefined : int(v, 0, 100000000, what);
        const uid = id(c.b.userId, '사용자'), before = (0, levels_1.userStats)(c.guild.id, uid);
        const res = (0, levels_1.setUserStats)(c.guild.id, uid, { level: n(c.b.level, '레벨'), xp: n(c.b.xp, '경험치'), messages: n(c.b.messages, '채팅 횟수'), voiceMinutes: n(c.b.voiceMinutes, '음성 시간(분)') });
        const after = (0, levels_1.userStats)(c.guild.id, uid);
        void (0, serverLog_1.logLevelChange)(c.guild, c.userId, uid, before, after, '대시보드 개발자 설정').catch(() => { });
        return res;
    },
    'dev.stats.reset': c => (0, levels_1.setUserStats)(c.guild.id, id(c.b.userId, '사용자'), { xp: 0, messages: 0, voiceMinutes: 0 }),
    'dev.exclude': c => (0, ttsDictionary_1.setExcluded)(c.guild.id, id(c.b.userId, '사용자'), bool(c.b.excluded, '읽기 제외')),
    'dev.warn.clear': c => (0, moderation_1.clearWarnings)(c.guild.id, id(c.b.userId, '사용자')),
    'dev.bulk': c => {
        const ops = {
            'tts.reset': u => (0, ttsSettings_2.resetPersonal)(c.guild.id, u),
            'stats.reset': u => (0, levels_1.setUserStats)(c.guild.id, u, { xp: 0, messages: 0, voiceMinutes: 0 }),
            'exclude': u => (0, ttsDictionary_1.setExcluded)(c.guild.id, u, true),
            'include': u => (0, ttsDictionary_1.setExcluded)(c.guild.id, u, false),
            'warn.clear': u => { if ((0, moderation_1.warningsOf)(c.guild.id, u).length)
                (0, moderation_1.clearWarnings)(c.guild.id, u); },
        };
        const op = ops[String(c.b.op)];
        if (!op)
            throw new WebError('할 작업을 골라주세요.');
        if (!Array.isArray(c.b.userIds) || !c.b.userIds.length)
            throw new WebError('멤버를 한 명 이상 골라주세요.');
        if (c.b.userIds.length > 500)
            throw new WebError('한 번에 500명까지 할 수 있어요.');
        const ids = [...new Set(c.b.userIds.map((u) => id(u, '사용자')))];
        let done = 0, failed = 0;
        for (const u of ids) {
            try {
                op(u);
                done++;
            }
            catch {
                failed++;
            }
        }
        return { done, failed };
    },
    'dev.viewas': c => (0, devView_1.setViewAsUser)(c.userId, bool(c.b.enabled, '유저 시점 보기')),
    'dev.tts.engine': () => (0, azureSpeech_1.engineStatus)(),
    'dev.vote.get': () => (0, voteUnlock_1.voteAdmin)(),
    'dev.vote.set': async (c) => { await (0, voteUnlock_1.setVoting)(c.b.role, c.b.on, c.userId); return (0, voteUnlock_1.voteAdmin)(); },
    'dev.vote.always': c => { (0, voteUnlock_1.setAlways)(c.b.role, c.b.id, c.b.on); return (0, voteUnlock_1.voteAdmin)(); },
    'dev.tts.engine.set': c => { (0, azureSpeech_1.setEngineMode)(String(c.b.mode || '')); return (0, azureSpeech_1.engineStatus)(); },
    'dev.tts.engine.test': async (c) => {
        const p = ttsSettings_2.presets.find(x => x.id === String(c.b.preset || '선히')) || ttsSettings_2.presets[0];
        const started = Date.now();
        try {
            const audio = await (0, azureSpeech_1.azureSynthesize)('안녕하세요. 민쭌봇의 Azure 음성 검사예요.', p.voice, 1, 0);
            return { ok: true, ms: Date.now() - started, bytes: audio.length, voice: p.voice };
        }
        catch (e) {
            throw new WebError(e instanceof Error ? e.message : String(e));
        }
    },
    'me.tts.listen': async (c) => {
        if (!ttsSettings_2.presets.some(x => x.id === c.b.preset))
            throw new WebError('목소리를 다시 골라주세요.');
        const v = { ...ttsSettings_2.DEFAULT_VOICE, ...ttsPatch(c.b), ending: (0, ttsSettings_2.cleanEnding)(c.b.ending) };
        if (listening.has(c.userId))
            throw new WebError('앞에 누른 목소리를 준비하고 있어요. 잠깐만 기다려 주세요.');
        listening.add(c.userId);
        try {
            const audio = await (0, speech_1.synthesize)((0, ttsSettings_2.addEnding)(tts_1.TEST_VOICE_TEXT, v.ending), v.preset, v.speed, v.pitch, (0, voteUnlock_1.perkOpen)('voice', c.guild.id, c.userId), { urgent: false, cancelled: false });
            return { wav: (await (0, audio_1.speechWav)(audio, (0, ttsSettings_2.soundOf)(v))).toString('base64') };
        }
        catch (e) {
            console.warn(`[TTS] 대시보드 듣기 실패(${v.preset}): ${e instanceof Error ? e.message : e}`);
            throw new WebError('지금은 이 목소리를 들려줄 수 없어요. 잠시 뒤 다시 눌러 주세요.');
        }
        finally {
            listening.delete(c.userId);
        }
    },
    'me.tts.preview': async (c) => {
        const s = tts_1.sessions.get(c.guild.id);
        if (!s)
            throw new WebError('봇이 음성 채널에 있을 때 들어볼 수 있어요. 디스코드에서 먼저 봇을 불러 주세요.');
        const m = c.member || await c.guild.members.fetch(c.userId).catch(() => null);
        if (m?.voice.channelId !== s.voiceChannelId)
            throw new WebError('봇과 같은 음성 채널에 들어가 있을 때 들어볼 수 있어요.');
        s.enqueue(tts_1.TEST_VOICE_TEXT, (0, ttsSettings_1.panelConfig)(c.guild.id)?.channelId || s.textChannelId || '', c.userId);
    },
    'tts.options': c => {
        const patch = {};
        for (const k of ttsOptions_1.OPTION_KEYS)
            if (c.b[k] !== undefined)
                patch[k] = bool(c.b[k], '설정');
        if (!Object.keys(patch).length)
            throw new WebError('바꿀 설정이 없어요.');
        return (0, ttsOptions_1.setTtsOptions)(c.guild.id, patch);
    },
    'access.roles': c => {
        const ids = Array.isArray(c.b.roleIds) ? c.b.roleIds.map((r) => role(c.guild, r).id) : null;
        if (!ids)
            throw new WebError('역할 목록을 확인해주세요.');
        if (ids.includes(c.guild.id))
            throw new WebError('@everyone은 매니저 역할로 정할 수 없어요.');
        (0, permAdmin_1.changeAccess)(c.guild, { managerRoleIds: ids }, c.userId, 'web');
    },
    'access.command': c => {
        const name = str(c.b.command, 40, '명령어');
        if (!(0, exports.commandList)().some(x => x.name === name))
            throw new WebError('그런 명령어가 없어요.');
        if (!['default', 'manager', 'admin'].includes(c.b.tier))
            throw new WebError('등급을 골라주세요.');
        (0, permAdmin_1.changeAccess)(c.guild, { commands: { [name]: { tier: c.b.tier } } }, c.userId, 'web');
    },
    'message.send': async (c) => {
        const ch = textChannel(c.guild, c.b.channelId);
        await ch.send({ content: str(c.b.content, 2000, '메시지'), allowedMentions: { parse: [] } });
    },
    'embed.send': async (c) => {
        const ch = textChannel(c.guild, c.b.channelId);
        const color = String(c.b.color || '5865F2').replace(/^#/, '');
        if (!/^[0-9a-fA-F]{6}$/.test(color))
            throw new WebError('색상은 #5865F2 같은 6자리 값으로 입력해주세요.');
        const url = (v) => { if (!v)
            return undefined; if (typeof v !== 'string' || !/^https:\/\/\S+$/i.test(v) || v.length > 1000)
            throw new WebError('이미지 주소는 https로 시작해야 해요.'); return v; };
        const e = { title: str(c.b.title, 256, '제목'), description: str(c.b.content, 4096, '내용'), color: parseInt(color, 16) };
        if (c.b.footer)
            e.footer = { text: str(c.b.footer, 2048, '푸터') };
        if (url(c.b.thumbnail))
            e.thumbnail = { url: c.b.thumbnail };
        if (url(c.b.image))
            e.image = { url: c.b.image };
        await ch.send({ embeds: [e], allowedMentions: { parse: [] } });
    },
    'autoDelete.set': async (c) => {
        const ch = c.guild.channels.cache.get(String(c.b.channelId));
        if (!ch || ch.type !== discord_js_1.ChannelType.GuildText)
            throw new WebError('일반 채팅 채널을 선택해주세요.');
        if (c.b.disable === true) {
            (0, autoDelete_1.setRule)(c.guild.id, ch.id, undefined);
            return;
        }
        const seconds = int(c.b.seconds, 1, 604800, '삭제 시간(초)');
        if (!Object.prototype.hasOwnProperty.call(autoDelete_1.scopeLabels, c.b.scope))
            throw new WebError('삭제 범위를 선택해주세요.');
        const me = await c.guild.members.fetchMe();
        if (!ch.permissionsFor(me).has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.ReadMessageHistory, discord_js_1.PermissionFlagsBits.ManageMessages]))
            throw new WebError('봇에 채널 보기, 기록 보기, 메시지 관리 권한이 필요해요.', 403);
        (0, autoDelete_1.setRule)(c.guild.id, ch.id, seconds, c.b.scope);
    },
    'tts.set': c => {
        const cfg = (0, ttsSettings_1.panelConfig)(c.guild.id);
        if (!cfg)
            throw new WebError('디스코드에서 /tts 로 TTS 채널을 먼저 설정해주세요.');
        const clearDelay = c.b.clearDelay === undefined ? (cfg.clearDelay || 0) : Number(c.b.clearDelay);
        if (!ttsSettings_2.CLEAR_DELAYS.includes(clearDelay))
            throw new WebError('자동삭제 간격을 골라주세요.');
        (0, ttsSettings_1.setPanel)(c.guild.id, { ...cfg, automatic: bool(c.b.automatic, '자동 읽기'), showText: bool(c.b.showText, '문장 표시'), clearChat: bool(c.b.clearChat, '채팅 삭제'), clearDelay });
        (0, ttsPanel_1.schedulePanel)(c.guild.id);
    },
    'profanity.enabled': c => { (0, profanity_1.setFilterEnabled)(c.guild.id, bool(c.b.enabled, '욕설 필터')); },
    'profanity.add': c => { if (c.b.list !== 'blocked' && c.b.list !== 'allowed')
        throw new WebError('목록을 선택해주세요.'); (0, profanity_1.addWord)(c.guild.id, c.b.list, str(c.b.word, 30, '단어')); },
    'profanity.remove': c => { if (c.b.list !== 'blocked' && c.b.list !== 'allowed')
        throw new WebError('목록을 선택해주세요.'); (0, profanity_1.removeWord)(c.guild.id, c.b.list, str(c.b.word, 30, '단어')); },
    'dictionary.set': c => { (0, ttsDictionary_1.setPronunciation)(c.guild.id, str(c.b.word, 30, '단어'), str(c.b.reading, 50, '읽는 법')); },
    'dictionary.remove': c => { (0, ttsDictionary_1.removePronunciation)(c.guild.id, str(c.b.word, 30, '단어')); },
    'exclude.set': async (c) => { const m = await target(c); (0, ttsDictionary_1.setExcluded)(c.guild.id, m.id, bool(c.b.excluded, '읽기 제외')); },
    'automod.set': c => {
        const roles = Array.isArray(c.b.exemptRoleIds) ? c.b.exemptRoleIds.map((r) => role(c.guild, r).id) : [];
        (0, moderation_1.setAutoMod)(c.guild.id, { enabled: bool(c.b.enabled, '자동 관리'), profanity: bool(c.b.profanity, '욕설 감지'), links: bool(c.b.links, '링크 차단'), spam: bool(c.b.spam, '도배 감지'), warnLimit: int(c.b.warnLimit, 1, 20, '경고 한도'), timeoutMinutes: int(c.b.timeoutMinutes, 1, 40320, '타임아웃 시간(분)'), exemptRoleIds: roles });
    },
    'member.info': async (c) => memberInfo(await target(c)),
    'warn.add': async (c) => {
        need(c, discord_js_1.PermissionFlagsBits.ModerateMembers, '멤버 타임아웃', ['members']);
        const m = await target(c);
        above(c, m);
        if (m.user.bot)
            throw new WebError('봇에게는 경고를 줄 수 없어요.');
        return (0, moderation_1.addWarning)(m, str(c.b.reason, 200, '사유'), c.userId, c.member || undefined);
    },
    'warn.clear': async (c) => {
        need(c, discord_js_1.PermissionFlagsBits.ModerateMembers, '멤버 타임아웃', ['members']);
        const userId = id(c.b.userId, '사용자');
        return (0, moderation_1.clearWarnings)(c.guild.id, userId, c.b.index === undefined || c.b.index === null ? undefined : int(c.b.index, 1, 50, '경고 번호'));
    },
    'member.timeout': async (c) => {
        need(c, discord_js_1.PermissionFlagsBits.ModerateMembers, '멤버 타임아웃', ['members']);
        const m = await target(c), minutes = int(c.b.minutes, 0, 40320, '타임아웃 시간(분)');
        const blocker = (0, moderation_1.timeoutBlocker)(m, await c.guild.members.fetchMe(), c.member || undefined);
        if (blocker)
            throw new WebError(blocker, 403);
        if (!c.member)
            above(c, m);
        const set = () => m.timeout(minutes ? minutes * 60000 : null, `${who(c)} ${c.b.reason ? String(c.b.reason).slice(0, 200) : ''}`.trim());
        if (minutes)
            await (0, sanctionNotice_1.withNotice)(c.guild, { ...notice(c, m, 'timeout'), until: Date.now() + minutes * 60000 }, set);
        else
            await set();
    },
    'member.kick': async (c) => {
        need(c, discord_js_1.PermissionFlagsBits.KickMembers, '멤버 추방', ['kickban']);
        const m = await target(c);
        above(c, m);
        if (!m.kickable)
            throw new WebError('봇이 이 사용자를 추방할 수 없어요. 봇 역할 순서를 확인해주세요.', 403);
        await (0, sanctionNotice_1.withNotice)(c.guild, notice(c, m, 'kick'), () => m.kick(`${who(c)} ${c.b.reason ? String(c.b.reason).slice(0, 200) : ''}`.trim()));
    },
    'member.ban': async (c) => {
        need(c, discord_js_1.PermissionFlagsBits.BanMembers, '멤버 차단', ['kickban']);
        const m = await target(c);
        above(c, m);
        if (!m.bannable)
            throw new WebError('봇이 이 사용자를 차단할 수 없어요. 봇 역할 순서를 확인해주세요.', 403);
        await (0, sanctionNotice_1.withNotice)(c.guild, notice(c, m, 'ban'), () => m.ban({ reason: `${who(c)} ${c.b.reason ? String(c.b.reason).slice(0, 200) : ''}`.trim() }));
    },
    'levels.set': c => {
        const announce = c.b.announceChannelId ? textChannel(c.guild, c.b.announceChannelId).id : undefined;
        (0, levels_1.setLevelSettings)(c.guild.id, { enabled: bool(c.b.enabled, '레벨 시스템'), announceChannelId: announce });
    },
    'levels.reward': c => {
        const lv = String(int(c.b.level, 1, 1000, '레벨')), rewards = { ...(0, levels_1.levelSettings)(c.guild.id).rewards };
        if (c.b.roleId) {
            const r = role(c.guild, c.b.roleId);
            if (r.id === c.guild.id)
                throw new WebError('@everyone은 보상으로 줄 수 없어요.');
            rewards[lv] = r.id;
        }
        else if (!rewards[lv])
            throw new WebError('그 레벨에는 보상이 없어요.');
        else
            delete rewards[lv];
        (0, levels_1.setLevelSettings)(c.guild.id, { rewards });
    },
    'levels.xp': c => {
        const uid = id(c.b.userId, '사용자'), before = (0, levels_1.userStats)(c.guild.id, uid);
        (0, levels_1.setXp)(c.guild.id, uid, int(c.b.xp, 0, 100000000, '경험치'));
        const after = (0, levels_1.userStats)(c.guild.id, uid);
        void (0, serverLog_1.logLevelChange)(c.guild, c.userId, uid, { level: before.level, xp: before.xp }, { level: after.level, xp: after.xp }, '대시보드 레벨 화면').catch(() => { });
    },
    'poll.create': async (c) => {
        const ch = textChannel(c.guild, c.b.channelId);
        const options = [...new Set((Array.isArray(c.b.options) ? c.b.options : []).map((o) => String(o).trim()).filter(Boolean))];
        if (options.length < 2 || options.length > 10)
            throw new WebError('선택지는 서로 다른 2~10개를 입력해주세요.');
        if (options.some(o => o.length > 70))
            throw new WebError('선택지는 하나당 70자까지 쓸 수 있어요.');
        const minutes = int(c.b.minutes, 1, 43200, '투표 시간(분)');
        const poll = { guildId: c.guild.id, channelId: ch.id, question: str(c.b.question, 200, '질문'), options, votes: {}, multi: c.b.multi === true, endsAt: Date.now() + minutes * 60000, hostId: c.userId };
        const msg = await ch.send({ embeds: [(0, polls_1.pollEmbed)(poll)], components: (0, polls_1.pollButtons)(poll), allowedMentions: { parse: [] } });
        try {
            (0, polls_1.createPoll)(msg.id, poll);
        }
        catch (e) {
            await msg.delete().catch(() => { });
            throw e;
        }
    },
    'poll.end': async (c) => {
        const pid = id(c.b.id, '투표');
        if (!(0, polls_1.activePolls)(c.guild.id).some(([x]) => x === pid))
            throw new WebError('진행 중인 투표를 찾지 못했어요.');
        const ended = await (0, polls_1.endPoll)(pid, c.client);
        if (!ended)
            throw new WebError('투표를 끝내지 못했어요.');
        return { notice: ended.notice || null };
    },
    'poll.delete': c => {
        const pid = id(c.b.id, '투표'), p = (0, polls_1.getPoll)(pid);
        if (!p || p.guildId !== c.guild.id)
            throw new WebError('투표를 찾지 못했어요.');
        (0, polls_1.deletePoll)(pid);
    },
    'announcement.add': c => {
        const ch = textChannel(c.guild, c.b.channelId);
        const when = String(c.b.when || '');
        if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when))
            throw new WebError('날짜와 시각을 선택해주세요.');
        const at = Date.parse(when + ':00+09:00');
        if (!['once', 'daily', 'weekly'].includes(c.b.repeat))
            throw new WebError('반복 방식을 선택해주세요.');
        const color = String(c.b.color || '5865F2').replace(/^#/, '');
        if (!/^[0-9a-fA-F]{6}$/.test(color))
            throw new WebError('색상은 6자리 값으로 입력해주세요.');
        const mention = c.b.mentionRoleId ? role(c.guild, c.b.mentionRoleId).id : undefined;
        return (0, announcements_1.addAnnouncement)({ guildId: c.guild.id, channelId: ch.id, title: c.b.title ? str(c.b.title, 256, '제목') : '', content: str(c.b.content, 4000, '내용'), color: parseInt(color, 16), mentionRoleId: mention, nextAt: at, repeat: c.b.repeat, creatorId: c.userId });
    },
    'announcement.remove': c => { (0, announcements_1.removeAnnouncement)(c.guild.id, str(c.b.id, 20, 'ID')); },
    'ticket.close': async (c) => {
        const tm = globalThis.__studioTicketSystem, chId = String(c.b.channelId || '');
        const ticket = tm?.getTicketByChannel(c.guild.id, chId), ch = c.guild.channels.cache.get(chId);
        if (!ticket?.active || !ch || ch.type !== discord_js_1.ChannelType.GuildText)
            throw new WebError('열려 있는 티켓 채널을 찾지 못했어요.');
        if (!await (0, transcript_1.ticketEnding)(c.guild, ch.id, c.userId))
            throw new WebError('이미 닫고 있는 티켓이에요.');
        await ch.delete(`${who(c)} 티켓 종료`);
        tm.closeTicket(c.guild.id, ch.id);
    },
    ...apiAccess_1.accessActions,
    ...apiExtra_1.extraActions,
    ...apiDecor_1.decorActions,
    ...apiManageTpl_1.manageTplActions,
    ...apiTempVoice_1.tempVoiceActions,
    ...apiFun_1.funActions,
    ...apiPlay_1.playActions,
    ...apiPet_1.petActions, ...apiPet_1.petDevActions,
    ...apiOps_1.opsActions,
    ...apiOpsPlus_1.opsPlusActions,
    ...live_1.liveSyncActions,
    ...live_1.newsDevActions,
    ...apiSpeak_1.speakActions,
    ...apiInquiry_1.inquiryActions,
    ...apiHealth_1.healthActions,
    ...apiSafe_1.safeActions,
    ...apiDesign_1.designActions,
    ...features_1.features.actions,
};
