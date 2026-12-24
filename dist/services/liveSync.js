"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.liveRev = exports.LIVE_BOOT = exports.recentChanges = exports.liveNotice = exports.LIVE_COLOR = exports.LIVE_KINDS = void 0;
exports.setLiveNotice = setLiveNotice;
exports.overlapKinds = overlapKinds;
exports.changeText = changeText;
exports.onLive = onLive;
exports.mergeChange = mergeChange;
exports.noteAudit = noteAudit;
exports.accessChanged = accessChanged;
exports.noticeEmbed = noticeEmbed;
exports.postNotice = postNotice;
exports.testNotice = testNotice;
exports.registerLiveSync = registerLiveSync;
exports.liveSyncState = liveSyncState;
const discord_js_1 = require("discord.js");
const bots_1 = require("../bots");
const maintenance_1 = require("./maintenance");
const opsShared_1 = require("./opsShared");
const serverLog_1 = require("./serverLog");
const tempVoice_1 = require("./tempVoice");
const jsonStore_1 = require("../utils/jsonStore");
const dashboardLink_1 = require("../utils/dashboardLink");
exports.LIVE_KINDS = { channel: '채널', role: '역할', server: '서버 정보', emoji: '이모지·스티커' };
exports.LIVE_COLOR = 0xa7d3f5;
const KIND_ICON = { channel: '#️⃣', role: '🔰', server: '🛡️', emoji: '😊' };
const RECENT_MAX = 30;
const store = (0, jsonStore_1.guildStore)('LIVE_SYNC_FILE', 'data/live-sync.json', () => ({ notice: { enabled: false, channelId: null, kinds: Object.keys(exports.LIVE_KINDS), skipBot: true }, recent: [] }));
const liveNotice = (guildId) => structuredClone(store.get(guildId).notice);
exports.liveNotice = liveNotice;
const recentChanges = (guildId) => structuredClone(store.get(guildId).recent);
exports.recentChanges = recentChanges;
function checkChannel(guild, channelId) {
    const g = (0, opsShared_1.managerGuild)(guild), ch = (0, opsShared_1.textChannelOf)(g, channelId);
    if (!ch)
        throw new Error('알림을 올릴 채팅 채널을 골라주세요.');
    const me = g.members.me;
    if (!me || !ch.permissionsFor(me)?.has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.EmbedLinks]))
        throw new Error(`봇에 #${ch.name} 채널의 보기, 메시지 보내기, 링크 첨부 권한이 필요해요.`);
    return ch;
}
function setLiveNotice(guild, patch) {
    const next = { ...(0, exports.liveNotice)(guild.id), ...patch };
    next.kinds = Object.keys(exports.LIVE_KINDS).filter(k => next.kinds.includes(k));
    if (next.enabled) {
        checkChannel(guild, next.channelId);
        if (!next.kinds.length)
            throw new Error('알릴 변경을 하나 이상 골라주세요.');
    }
    store.update(guild.id, s => { s.notice = next; });
    return next;
}
function overlapKinds(guild) {
    const { channelId, kinds } = (0, exports.liveNotice)(guild.id);
    const keys = { channel: 'channelUpdate', role: 'roleUpdate', server: 'guildUpdate', emoji: 'emojiCreate' };
    return channelId ? kinds.filter(k => (0, serverLog_1.logTarget)(guild, keys[k])?.id === channelId) : [];
}
function changeText(c, md = false) {
    const hash = c.kind === 'channel' && c.noun === '채널' ? '#' : c.kind === 'role' ? '@' : '';
    const plain = (n) => (c.kind === 'role' && n.startsWith('@') ? '' : hash) + n;
    const show = (n) => md ? `**${(0, discord_js_1.escapeMarkdown)(plain(n))}**` : plain(n);
    const now = md && c.op !== 'delete' && c.kind === 'channel' ? `<#${c.id}>` : show(c.name);
    if (c.op === 'order')
        return `${c.noun} 순서 변경`;
    if (c.op === 'create')
        return `${c.noun} 추가 · ${now}`;
    if (c.op === 'delete')
        return `${c.noun} 삭제 · ${now}`;
    const more = c.fields.length ? ` (${c.fields.join(', ')})` : '';
    if (c.was !== undefined)
        return `${c.noun} 이름 변경 · ${show(c.was)} → ${now}${more}`;
    return c.kind === 'server' ? `서버 설정 변경${more}` : `${c.noun} 설정 변경 · ${now}${more}`;
}
const NOUN = { [discord_js_1.ChannelType.GuildCategory]: '카테고리', [discord_js_1.ChannelType.GuildVoice]: '음성채널', [discord_js_1.ChannelType.GuildStageVoice]: '스테이지', [discord_js_1.ChannelType.GuildForum]: '포럼', [discord_js_1.ChannelType.GuildMedia]: '미디어 채널' };
const channelNoun = (c) => NOUN[c.type] ?? '채널';
const overwrites = (c) => [...(c.permissionOverwrites?.cache?.values?.() ?? [])].map((x) => `${x.id}:${x.allow?.bitfield}:${x.deny?.bitfield}`).sort().join('|');
const CHANNEL_RULES = [
    ['종류', c => c.type], ['주제', c => c.topic || ''], ['카테고리', c => c.parentId ?? null], ['권한', overwrites], ['연령 제한', c => !!c.nsfw],
    ['슬로우 모드', c => c.rateLimitPerUser || 0], ['인원 제한', c => c.userLimit || 0], ['음질', c => c.bitrate || 0], ['지역', c => c.rtcRegion ?? null],
    ['태그', c => JSON.stringify(c.availableTags ?? [])],
];
const ROLE_RULES = [
    ['권한', r => String(r.permissions?.bitfield ?? '')], ['색', r => `${r.color}|${JSON.stringify(r.colors ?? null)}`], ['따로 표시', r => !!r.hoist],
    ['멘션 허용', r => !!r.mentionable], ['아이콘', r => `${r.icon}|${r.unicodeEmoji}`],
];
const GUILD_RULES = [
    ['아이콘', g => g.icon ?? null], ['배너', g => g.banner ?? null], ['초대 배경', g => g.splash ?? null], ['설명', g => g.description ?? null],
    ['보안 수준', g => g.verificationLevel], ['유해 미디어 필터', g => g.explicitContentFilter], ['기본 알림', g => g.defaultMessageNotifications],
    ['잠수 채널', g => `${g.afkChannelId ?? null}|${g.afkTimeout ?? null}`], ['시스템 메시지 채널', g => g.systemChannelId ?? null], ['규칙 채널', g => g.rulesChannelId ?? null],
    ['고유 초대 주소', g => g.vanityURLCode ?? null], ['부스트 단계', g => g.premiumTier], ['서버 주인', g => g.ownerId],
];
const diff = (rules, o, n) => rules.filter(([, read]) => read(o) !== read(n)).map(([label]) => label);
function compare(kind, noun, rules, o, n) {
    const fields = diff(rules, o, n), was = o.name !== n.name ? String(o.name) : undefined;
    if (fields.length || was !== undefined)
        return { kind, op: 'update', id: n.id, name: n.name, was, noun, fields };
    if ((o.rawPosition ?? null) !== (n.rawPosition ?? null))
        return { kind, op: 'order', id: kind, name: '', noun: exports.LIVE_KINDS[kind], fields: [] };
    return null;
}
const wait = (key, ms) => { const v = Number(process.env[key]); return Number.isFinite(v) && v > 0 ? v : ms; };
const PUSH = { quiet: wait('LIVE_PUSH_MS', 1200), max: 4 };
const POST = { quiet: wait('LIVE_POST_MS', 6000), max: 5 };
const PEOPLE_MS = wait('LIVE_PEOPLE_MS', 5000);
const pushes = new Map(), posts = new Map();
const people = new Map();
const revs = new Map();
exports.LIVE_BOOT = Date.now().toString(36);
const liveRev = (guildId) => revs.get(guildId) ?? 0;
exports.liveRev = liveRev;
const listeners = new Set();
function onLive(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; }
function emit(b) { for (const fn of [...listeners]) {
    try {
        fn(b);
    }
    catch (e) {
        console.error('실시간 변경 전달 실패:', e?.message);
    }
} }
function mergeChange(map, c) {
    const key = `${c.kind}:${c.op === 'order' ? 'order' : c.id}`, old = map.get(key);
    if (!old) {
        map.set(key, c);
        return;
    }
    if (old.op === 'create' && c.op === 'delete') {
        map.delete(key);
        return;
    }
    if (old.op === 'create' && c.op === 'update') {
        Object.assign(old, { name: c.name, noun: c.noun, at: c.at });
        return;
    }
    if (old.op === 'update' && c.op === 'update') {
        const was = old.was ?? c.was;
        Object.assign(old, { name: c.name, noun: c.noun, at: c.at, was: was === c.name ? undefined : was, fields: [...new Set([...old.fields, ...c.fields])] });
        if (old.was === undefined && !old.fields.length)
            map.delete(key);
        return;
    }
    map.set(key, old.op === 'update' && c.op === 'delete' ? { ...c, name: old.was ?? c.name } : c);
}
function enqueue(all, t, guildId, list, flush) {
    let q = all.get(guildId);
    if (!q)
        all.set(guildId, q = { changes: new Map(), since: Date.now() });
    for (const c of list)
        mergeChange(q.changes, c);
    clearTimeout(q.timer);
    const left = q.since + t.quiet * t.max - Date.now();
    q.timer = setTimeout(() => { const cur = all.get(guildId); all.delete(guildId); if (cur)
        flush(guildId, [...cur.changes.values()]); }, Math.max(0, Math.min(t.quiet, left)));
    q.timer.unref?.();
}
const actors = new Map();
const ACTOR_KEEP = 60000;
function auditKind(action) {
    if (action === discord_js_1.AuditLogEvent.GuildUpdate)
        return 'server';
    if (action >= discord_js_1.AuditLogEvent.ChannelCreate && action <= discord_js_1.AuditLogEvent.ChannelOverwriteDelete)
        return 'channel';
    if (action >= discord_js_1.AuditLogEvent.RoleCreate && action <= discord_js_1.AuditLogEvent.RoleDelete)
        return 'role';
    if ((action >= discord_js_1.AuditLogEvent.EmojiCreate && action <= discord_js_1.AuditLogEvent.EmojiDelete) || (action >= discord_js_1.AuditLogEvent.StickerCreate && action <= discord_js_1.AuditLogEvent.StickerDelete))
        return 'emoji';
    return null;
}
function noteAudit(entry) {
    const kind = auditKind(entry.action);
    if (!kind || !entry.targetId || !entry.executorId)
        return;
    const now = Date.now();
    actors.set(`${kind}:${entry.targetId}`, { by: entry.executorId, at: now });
    if (actors.size > 300)
        for (const [k, v] of actors)
            if (now - v.at > ACTOR_KEEP)
                actors.delete(k);
}
function fillActors(list) {
    const bots = (0, bots_1.botIds)(), now = Date.now();
    for (const c of list) {
        const a = actors.get(`${c.kind}:${c.id}`);
        if (a && now - a.at < ACTOR_KEEP)
            c.by = a.by;
        if (c.kind === 'channel' && (0, tempVoice_1.roomOf)(c.id))
            c.room = true;
        if ((c.by && bots.has(c.by)) || c.room)
            c.byBot = true;
    }
    return list;
}
function change(guild, c) {
    if (!c)
        return;
    const full = { ...c, name: String(c.name ?? ''), at: Date.now() };
    if (c.kind === 'channel' && (0, tempVoice_1.roomOf)(c.id))
        full.room = true;
    enqueue(pushes, PUSH, guild.id, [full], flushPush);
}
function flushPush(guildId, raw) {
    const changes = fillActors(raw.filter(c => c.op !== 'order' || !raw.some(x => x.kind === c.kind && (x.op === 'create' || x.op === 'delete'))));
    revs.set(guildId, (0, exports.liveRev)(guildId) + 1);
    const keep = changes.filter(c => !c.byBot);
    if (keep.length) {
        try {
            store.update(guildId, s => { s.recent = [...keep].reverse().concat(s.recent).slice(0, RECENT_MAX); });
        }
        catch (e) {
            console.error('최근 변경 기록 저장 실패:', e?.message);
        }
    }
    emit({ guildId, rev: (0, exports.liveRev)(guildId), changes });
    if (changes.length && store.get(guildId).notice.enabled)
        enqueue(posts, POST, guildId, structuredClone(changes), (id, list) => { void postNotice(id, list).catch(e => console.error('실시간 변경 알림 올리기 실패:', e?.message)); });
}
function peopleChanged(guildId) {
    if (people.has(guildId))
        return;
    const t = setTimeout(() => { people.delete(guildId); revs.set(guildId, (0, exports.liveRev)(guildId) + 1); emit({ guildId, rev: (0, exports.liveRev)(guildId), changes: [] }); }, PEOPLE_MS);
    t.unref?.();
    people.set(guildId, t);
}
function accessChanged(guildId) { revs.set(guildId, (0, exports.liveRev)(guildId) + 1); emit({ guildId, rev: (0, exports.liveRev)(guildId), changes: [], access: true }); }
let anyClient;
const MAX_LINES = 10;
function noticeEmbed(changes, at = Date.now()) {
    const lines = changes.slice(0, MAX_LINES).map(c => `${KIND_ICON[c.kind]} ${changeText(c, true)}${c.by ? ` · <@${c.by}>` : ''}`);
    if (changes.length > MAX_LINES)
        lines.push(`그 밖에 ${changes.length - MAX_LINES}건이 더 있어요.`);
    return new discord_js_1.EmbedBuilder().setColor(exports.LIVE_COLOR).setTitle('🔄 서버 변경사항을 바로 불러왔어요')
        .setDescription(lines.join('\n').slice(0, 4000)).setFooter({ text: `${bots_1.BOT_NAMES.member}·${bots_1.BOT_NAMES.manager}과 대시보드에 반영됐어요` }).setTimestamp(at);
}
async function postNotice(guildId, raw) {
    const s = (0, exports.liveNotice)(guildId);
    if (!s.enabled || (0, maintenance_1.isFeatureBlocked)('manager', 'logs'))
        return false;
    const list = fillActors(raw).filter(c => s.kinds.includes(c.kind) && !(s.skipBot && c.byBot));
    const guild = (0, bots_1.guildFor)('member', guildId, anyClient);
    if (!list.length || !guild)
        return false;
    const ch = (0, opsShared_1.textChannelOf)((0, opsShared_1.managerGuild)(guild), s.channelId);
    if (!ch)
        return false;
    await ch.send({ embeds: [noticeEmbed(list)], components: (0, dashboardLink_1.dashboardRows)([['livesync', '대시보드에서 보기', '🌐']], guildId), allowedMentions: { parse: [] } });
    return true;
}
async function testNotice(guild) {
    const ch = checkChannel(guild, (0, exports.liveNotice)(guild.id).channelId);
    const e = noticeEmbed([{ kind: 'channel', op: 'update', id: ch.id, name: ch.name, noun: '채널', fields: ['주제'], at: Date.now() }]).setFooter({ text: '시험으로 올린 알림이에요. 실제로 바뀐 것은 없어요.' });
    await ch.send({ embeds: [e], components: (0, dashboardLink_1.dashboardRows)([['livesync', '대시보드에서 보기', '🌐']], guild.id), allowedMentions: { parse: [] } });
}
function registerLiveSync(client) {
    anyClient ?? (anyClient = client);
    const on = (ev, guildOf, fn) => client.on(ev, (...a) => {
        try {
            const g = guildOf(...a);
            if (g && (0, bots_1.readsFrom)(client, g.id))
                fn(g, ...a);
        }
        catch (e) {
            console.error(`실시간 변경 처리 실패(${ev}):`, e?.message);
        }
    });
    const real = (c) => c?.guild && !c.isThread?.() ? c.guild : null;
    on(discord_js_1.Events.ChannelCreate, real, (g, c) => change(g, { kind: 'channel', op: 'create', id: c.id, name: c.name, noun: channelNoun(c), fields: [] }));
    on(discord_js_1.Events.ChannelDelete, real, (g, c) => change(g, { kind: 'channel', op: 'delete', id: c.id, name: c.name, noun: channelNoun(c), fields: [] }));
    on(discord_js_1.Events.ChannelUpdate, (_o, n) => real(n), (g, o, n) => change(g, compare('channel', channelNoun(n), CHANNEL_RULES, o, n)));
    on(discord_js_1.Events.GuildRoleCreate, r => r.guild, (g, r) => change(g, { kind: 'role', op: 'create', id: r.id, name: r.name, noun: '역할', fields: [] }));
    on(discord_js_1.Events.GuildRoleDelete, r => r.guild, (g, r) => change(g, { kind: 'role', op: 'delete', id: r.id, name: r.name, noun: '역할', fields: [] }));
    on(discord_js_1.Events.GuildRoleUpdate, (_o, n) => n.guild, (g, o, n) => change(g, compare('role', '역할', ROLE_RULES, o, n)));
    on(discord_js_1.Events.GuildUpdate, (_o, n) => n, (g, o, n) => change(g, compare('server', '서버', GUILD_RULES, o, n)));
    for (const [noun, made, gone, edited] of [['이모지', discord_js_1.Events.GuildEmojiCreate, discord_js_1.Events.GuildEmojiDelete, discord_js_1.Events.GuildEmojiUpdate], ['스티커', discord_js_1.Events.GuildStickerCreate, discord_js_1.Events.GuildStickerDelete, discord_js_1.Events.GuildStickerUpdate]]) {
        on(made, x => x.guild, (g, x) => change(g, { kind: 'emoji', op: 'create', id: x.id, name: x.name, noun, fields: [] }));
        on(gone, x => x.guild, (g, x) => change(g, { kind: 'emoji', op: 'delete', id: x.id, name: x.name, noun, fields: [] }));
        on(edited, (_o, n) => n.guild, (g, o, n) => change(g, compare('emoji', noun, [], o, n)));
    }
    on(discord_js_1.Events.GuildMemberAdd, m => m.guild, g => peopleChanged(g.id));
    on(discord_js_1.Events.GuildMemberRemove, m => m.guild, g => peopleChanged(g.id));
    on(discord_js_1.Events.GuildMemberUpdate, (_o, n) => n.guild, (g, _o, n) => emit({ guildId: g.id, rev: (0, exports.liveRev)(g.id), changes: [], memberId: n.id }));
    client.on(discord_js_1.Events.GuildAuditLogEntryCreate, entry => { try {
        noteAudit(entry);
    }
    catch { } });
}
function liveSyncState(guild) {
    const recent = (0, exports.recentChanges)(guild.id).map(c => ({ kind: c.kind, op: c.op, text: changeText(c), by: c.by ?? null, at: c.at }));
    const me = (0, opsShared_1.managerGuild)(guild).members.me;
    return {
        state: { notice: (0, exports.liveNotice)(guild.id), kinds: exports.LIVE_KINDS, recent, overlap: overlapKinds((0, opsShared_1.managerGuild)(guild)).map(k => exports.LIVE_KINDS[k]), audit: !!me?.permissions.has(discord_js_1.PermissionFlagsBits.ViewAuditLog) },
        userIds: [...new Set(recent.map(r => r.by).filter((x) => !!x))],
    };
}
