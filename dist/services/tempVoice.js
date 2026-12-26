"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TvError = exports.regionName = exports.bitrateChoices = exports.maxBitrate = exports.isVoiceDeveloper = exports.allPrefs = exports.prefOf = exports.roomsIn = exports.roomOf = exports.tvSettings = exports.LIMITS = exports.REGIONS = exports.DEFAULT_TEMPLATES = exports.TV_COLOR = void 0;
exports._resetTempVoiceCache = _resetTempVoiceCache;
exports.setTvSettings = setTvSettings;
exports.cleanTemplates = cleanTemplates;
exports.setPref = setPref;
exports.resetPref = resetPref;
exports.renderName = renderName;
exports.deleteRoom = deleteRoom;
exports.handleTempVoice = handleTempVoice;
exports.startTempVoice = startTempVoice;
exports.managedRoom = managedRoom;
exports.roomOp = roomOp;
exports.claimRoom = claimRoom;
exports.describeRoom = describeRoom;
exports.tvOptions = tvOptions;
exports.myVoiceState = myVoiceState;
exports.tempVoiceState = tempVoiceState;
exports.panelEmbed = panelEmbed;
exports.panelRows = panelRows;
exports.postPanel = postPanel;
exports.setupTempVoice = setupTempVoice;
exports.devVoiceState = devVoiceState;
exports.devEditVoiceChannel = devEditVoiceChannel;
exports.devVoiceMember = devVoiceMember;
exports.devSetRoomOwner = devSetRoomOwner;
exports.devAdoptRoom = devAdoptRoom;
const jsonStore_1 = require("../utils/jsonStore");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const discord_js_1 = require("discord.js");
const dashboardLink_1 = require("../utils/dashboardLink");
exports.TV_COLOR = 0xB9A3E3;
exports.DEFAULT_TEMPLATES = [
    '{name}의 음성채널', '{name}의 방', '{name}꺼', '🎧 {name}의 방', 'ʚ🎧ɞ {name}의 방',
    '🌙 {name}의 아지트', '🎮 {name}의 게임방', '☕ {name}의 수다방', '🎤 {name}의 노래방', '✨ {name}의 공간',
];
exports.REGIONS = [
    ['', '자동 (가장 가까운 곳)'], ['south-korea', '대한민국'], ['japan', '일본'], ['hongkong', '홍콩'], ['singapore', '싱가포르'],
    ['india', '인도'], ['sydney', '시드니'], ['us-west', '미국 서부'], ['us-central', '미국 중부'], ['us-east', '미국 동부'],
    ['us-south', '미국 남부'], ['rotterdam', '유럽 (로테르담)'], ['brazil', '브라질'], ['southafrica', '남아프리카'],
];
const BITRATES = [8, 16, 32, 48, 64, 96, 128, 192, 256, 384];
exports.LIMITS = [0, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 50, 99];
const defaults = () => ({ enabled: false, creatorIds: [], panelChannelId: null, panelMessageId: null, categoryId: null, templates: [...exports.DEFAULT_TEMPLATES], defaultTemplate: exports.DEFAULT_TEMPLATES[1], defaultLimit: 0, defaultBitrate: 64, defaultRegion: '' });
const file = () => node_path_1.default.resolve(process.env.TEMP_VOICE_FILE || 'data/temp-voice.json');
let cache = null;
function data() {
    if (cache)
        return cache;
    let d = {};
    try {
        d = JSON.parse(node_fs_1.default.readFileSync(file(), 'utf8')) ?? {};
    }
    catch { }
    cache = { settings: d.settings ?? {}, rooms: d.rooms ?? {}, prefs: d.prefs ?? {}, pending: d.pending ?? {} };
    return cache;
}
function save() {
    try {
        node_fs_1.default.mkdirSync(node_path_1.default.dirname(file()), { recursive: true });
        node_fs_1.default.writeFileSync(file() + '.tmp', JSON.stringify(data(), null, 2));
        node_fs_1.default.renameSync(file() + '.tmp', file());
    }
    catch {
        console.error('음성방 설정 저장 실패');
    }
}
function _resetTempVoiceCache() { cache = null; }
const tvSettings = (guildId) => ({ ...defaults(), ...(data().settings[guildId] ?? {}) });
exports.tvSettings = tvSettings;
function setTvSettings(guildId, patch) {
    const cur = (0, exports.tvSettings)(guildId), next = { ...cur, ...patch };
    next.templates = cleanTemplates(next.templates);
    if (!next.templates.includes(next.defaultTemplate))
        next.defaultTemplate = next.templates[0];
    next.defaultLimit = clampInt(next.defaultLimit, 0, 99);
    next.defaultBitrate = clampInt(next.defaultBitrate, 8, 384);
    if (!exports.REGIONS.some(([id]) => id === next.defaultRegion))
        next.defaultRegion = '';
    next.creatorIds = [...new Set(next.creatorIds.map(String))].slice(0, 10);
    data().settings[guildId] = next;
    save();
    return next;
}
function cleanTemplates(list) {
    const out = (Array.isArray(list) ? list : []).map(x => String(x).trim().slice(0, 60)).filter(Boolean);
    const uniq = [...new Set(out)].slice(0, 25);
    return uniq.length ? uniq : [...exports.DEFAULT_TEMPLATES];
}
const clampInt = (v, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; };
const roomOf = (channelId) => (channelId ? data().rooms[channelId] : undefined);
exports.roomOf = roomOf;
const roomsIn = (guildId) => Object.values(data().rooms).filter(r => r.guildId === guildId);
exports.roomsIn = roomsIn;
const prefOf = (guildId, userId) => data().prefs[guildId]?.[userId] ?? {};
exports.prefOf = prefOf;
function setPref(guildId, userId, patch) {
    var _a;
    const d = data();
    ((_a = d.prefs)[guildId] ?? (_a[guildId] = {}))[userId] = { ...(0, exports.prefOf)(guildId, userId), ...patch };
    save();
}
function resetPref(guildId, userId) { const d = data(); if (d.prefs[guildId]) {
    delete d.prefs[guildId][userId];
    save();
} }
const allPrefs = (guildId) => Object.entries(data().prefs[guildId] ?? {});
exports.allPrefs = allPrefs;
const isVoiceDeveloper = (userId, guildId) => {
    if (!(process.env.DASHBOARD_DEVELOPER_IDS || '').split(/[\s,]+/).filter(Boolean).includes(userId))
        return false;
    if (!guildId)
        return true;
    const allowed = (process.env.DASHBOARD_DEV_GUILD_IDS || '').split(/[\s,]+/).filter(Boolean);
    return !allowed.length || allowed.includes(guildId);
};
exports.isVoiceDeveloper = isVoiceDeveloper;
function renderName(template, member) {
    const n = template.replace(/\{name\}/g, member.displayName).replace(/\{username\}/g, member.user.username).trim();
    return (n || `${member.displayName}의 방`).slice(0, 100);
}
const maxBitrate = (guild) => Math.round((guild.maximumBitrate || 96000) / 1000);
exports.maxBitrate = maxBitrate;
const bitrateChoices = (guild) => BITRATES.filter(b => b <= (0, exports.maxBitrate)(guild));
exports.bitrateChoices = bitrateChoices;
const regionName = (id) => (exports.REGIONS.find(([r]) => r === (id || '')) ?? exports.REGIONS[0])[1];
exports.regionName = regionName;
class TvError extends Error {
}
exports.TvError = TvError;
const voiceChannel = (guild, id) => {
    const c = guild.channels.cache.get(id);
    return c && c.type === discord_js_1.ChannelType.GuildVoice ? c : undefined;
};
const humans = (ch) => [...ch.members.values()].filter(m => !m.user.bot);
async function within(p, ms, msg) {
    let t;
    try {
        return await Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new TvError(msg)), ms); })]);
    }
    finally {
        if (t)
            clearTimeout(t);
    }
}
const creating = new Set();
async function createRoom(member, creator) {
    const guild = member.guild, s = (0, exports.tvSettings)(guild.id);
    const owned = (0, exports.roomsIn)(guild.id).find(r => r.ownerId === member.id && voiceChannel(guild, r.channelId));
    if (owned) {
        await member.voice.setChannel(owned.channelId).catch(() => { });
        return;
    }
    if (creating.has(member.id))
        return;
    creating.add(member.id);
    try {
        const pref = (0, exports.prefOf)(guild.id, member.id);
        const parentId = (s.categoryId && guild.channels.cache.get(s.categoryId)?.type === discord_js_1.ChannelType.GuildCategory ? s.categoryId : creator.parentId) || null;
        const parent = parentId ? guild.channels.cache.get(parentId) : undefined;
        const overwrites = parent ? [...parent.permissionOverwrites.cache.values()].map(o => ({ id: o.id, type: o.type, allow: o.allow.bitfield, deny: o.deny.bitfield })) : [];
        const template = pref.name ?? s.defaultTemplate;
        const kbps = Math.min(pref.bitrate ?? s.defaultBitrate, (0, exports.maxBitrate)(guild));
        const ch = await guild.channels.create({
            name: renderName(template, member), type: discord_js_1.ChannelType.GuildVoice, parent: parentId ?? undefined,
            bitrate: kbps * 1000, userLimit: clampInt(pref.limit ?? s.defaultLimit, 0, 99),
            rtcRegion: (pref.region ?? s.defaultRegion) || undefined,
            permissionOverwrites: [...overwrites.filter(o => o.id !== member.id), { id: member.id, type: discord_js_1.OverwriteType.Member, allow: discord_js_1.PermissionFlagsBits.ViewChannel | discord_js_1.PermissionFlagsBits.Connect | discord_js_1.PermissionFlagsBits.Speak }],
            reason: `${member.user.username}님의 음성방 자동 생성`,
        });
        data().rooms[ch.id] = { guildId: guild.id, channelId: ch.id, ownerId: member.id, createdAt: Date.now(), muted: [], deafened: [], locked: false, nameEdits: [] };
        save();
        await member.voice.setChannel(ch).catch(async () => {
            if (!humans(ch).length)
                await deleteRoom(guild, ch.id, '주인이 바로 나가서 정리');
        });
    }
    catch (e) {
        console.error('음성방 만들기 실패:', e instanceof Error ? e.message : e);
    }
    finally {
        creating.delete(member.id);
    }
}
async function deleteRoom(guild, channelId, reason = '빈 음성방 정리') {
    const room = (0, exports.roomOf)(channelId);
    if (room) {
        const ch = voiceChannel(guild, channelId);
        for (const uid of new Set([...room.muted, ...room.deafened])) {
            const m = ch?.members.get(uid);
            if (m)
                await m.voice.setMute(false).catch(() => { }), await m.voice.setDeaf(false).catch(() => { });
            else
                addPending(guild.id, uid, room.muted.includes(uid), room.deafened.includes(uid));
        }
        delete data().rooms[channelId];
        save();
    }
    const ch = guild.channels.cache.get(channelId);
    if (ch)
        await ch.delete(reason).catch(() => { });
}
function addPending(guildId, userId, mute, deaf) {
    var _a;
    if (!mute && !deaf)
        return;
    const d = data(), cur = d.pending[guildId]?.[userId];
    ((_a = d.pending)[guildId] ?? (_a[guildId] = {}))[userId] = { mute: mute || !!cur?.mute, deaf: deaf || !!cur?.deaf };
    save();
}
async function handleTempVoice(o, n, refuse) {
    const guild = n.guild, member = n.member ?? o.member;
    if (!member)
        return;
    if (n.channelId && n.channelId !== o.channelId) {
        const p = data().pending[guild.id]?.[member.id];
        if (p) {
            if (p.mute && n.serverMute)
                await n.setMute(false).catch(() => { });
            if (p.deaf && n.serverDeaf)
                await n.setDeaf(false).catch(() => { });
            delete data().pending[guild.id][member.id];
            save();
        }
    }
    const left = o.channelId && o.channelId !== n.channelId ? (0, exports.roomOf)(o.channelId) : undefined;
    if (left) {
        const wasMuted = left.muted.includes(member.id), wasDeaf = left.deafened.includes(member.id);
        if (wasMuted || wasDeaf) {
            left.muted = left.muted.filter(x => x !== member.id);
            left.deafened = left.deafened.filter(x => x !== member.id);
            save();
            if (n.channelId) {
                if (wasMuted)
                    await n.setMute(false).catch(() => { });
                if (wasDeaf)
                    await n.setDeaf(false).catch(() => { });
            }
            else
                addPending(guild.id, member.id, wasMuted, wasDeaf);
        }
        const ch = voiceChannel(guild, left.channelId);
        if (!ch || !humans(ch).length)
            await deleteRoom(guild, left.channelId);
    }
    const s = (0, exports.tvSettings)(guild.id);
    if (n.channelId && n.channelId !== o.channelId && s.enabled && s.creatorIds.includes(n.channelId) && !member.user.bot) {
        const creator = voiceChannel(guild, n.channelId);
        if (creator && !refuse?.(member, creator))
            await createRoom(member, creator);
    }
}
async function startTempVoice(client) {
    for (const room of Object.values(data().rooms)) {
        const guild = client.guilds.cache.get(room.guildId);
        if (!guild)
            continue;
        const ch = voiceChannel(guild, room.channelId);
        if (!ch) {
            delete data().rooms[room.channelId];
            save();
            continue;
        }
        if (!humans(ch).length)
            await deleteRoom(guild, ch.id, '봇이 다시 켜졌을 때 빈 음성방 정리');
    }
}
const creatorHint = (guild) => {
    const s = (0, exports.tvSettings)(guild.id);
    const c = s.creatorIds.find(id => guild.channels.cache.has(id));
    return c ? `<#${c}>에 들어가면 내 전용 음성채널이 생겨요.` : '아직 음성채널 생성 채널이 설정되지 않았어요.';
};
function managedRoom(guild, userId) {
    const devHere = (0, exports.isVoiceDeveloper)(userId, guild.id) ? (0, exports.roomOf)(guild.voiceStates.cache.get(userId)?.channelId) : undefined;
    if (devHere && voiceChannel(guild, devHere.channelId))
        return { room: devHere, channel: voiceChannel(guild, devHere.channelId) };
    const own = (0, exports.roomsIn)(guild.id).find(r => r.ownerId === userId && voiceChannel(guild, r.channelId));
    if (own)
        return { room: own, channel: voiceChannel(guild, own.channelId) };
    const here = (0, exports.roomOf)(guild.voiceStates.cache.get(userId)?.channelId);
    if (here)
        throw new TvError(`이 음성채널의 관리자는 <@${here.ownerId}>님이에요. 음성채널 관리자가 아니라서 설정을 바꿀 수 없어요.`);
    throw new TvError(`지금 관리하고 있는 음성채널이 없어요. ${creatorHint(guild)}`);
}
async function roomOp(guild, actorId, op, opts = {}) {
    let room, channel;
    if (opts.channelId) {
        const r = (0, exports.roomOf)(opts.channelId), ch = voiceChannel(guild, opts.channelId);
        if (!r || r.guildId !== guild.id || !ch)
            throw new TvError('그 음성방을 찾지 못했어요. 이미 사라졌을 수 있어요.');
        room = r;
        channel = ch;
    }
    else
        ({ room, channel } = managedRoom(guild, actorId));
    const owner = guild.members.cache.get(room.ownerId);
    const target = () => {
        const id = 'targetId' in op ? String(op.targetId) : '';
        const m = channel.members.get(id);
        if (!m)
            throw new TvError('그 멤버는 지금 이 음성채널에 없어요.');
        if (op.op !== 'transfer' && m.id === actorId)
            throw new TvError('나 본인에게는 쓸 수 없어요.');
        if (m.id === guild.members.me?.id)
            throw new TvError('민쭌봇에게는 쓸 수 없어요.');
        return m;
    };
    const perm = (p, label) => { if (!guild.members.me?.permissions.has(p))
        throw new TvError(`민쭌봇에게 '${label}' 권한이 없어서 할 수 없어요.`); };
    switch (op.op) {
        case 'mute':
        case 'deaf': {
            const m = target(), key = op.op === 'mute' ? 'muted' : 'deafened', label = op.op === 'mute' ? '마이크' : '헤드셋';
            perm(op.op === 'mute' ? discord_js_1.PermissionFlagsBits.MuteMembers : discord_js_1.PermissionFlagsBits.DeafenMembers, op.op === 'mute' ? '멤버 마이크 음소거' : '멤버 헤드셋 음소거');
            const on = room[key].includes(m.id);
            if (!on && (op.op === 'mute' ? m.voice.serverMute : m.voice.serverDeaf))
                throw new TvError(`${m.displayName}님은 이미 서버에서 ${label} 음소거된 상태라 여기서는 바꿀 수 없어요.`);
            if (op.op === 'mute')
                await m.voice.setMute(!on, '음성방 관리자 요청');
            else
                await m.voice.setDeaf(!on, '음성방 관리자 요청');
            room[key] = on ? room[key].filter(x => x !== m.id) : [...room[key], m.id];
            save();
            return on ? `🔊 ${m.displayName}님의 ${label} 음소거를 풀었어요.` : `🔇 ${m.displayName}님의 ${label}를 음소거했어요. 이 방을 나가면 자동으로 풀려요.`;
        }
        case 'kick': {
            const m = target();
            perm(discord_js_1.PermissionFlagsBits.MoveMembers, '멤버 이동');
            await m.voice.disconnect('음성방 관리자 요청');
            return `👋 ${m.displayName}님의 연결을 끊었어요.`;
        }
        case 'transfer': {
            const m = target();
            if (m.user.bot)
                throw new TvError('봇에게는 관리자를 넘길 수 없어요.');
            if (m.id === room.ownerId)
                throw new TvError('이미 이 음성채널의 관리자예요.');
            if ((0, exports.roomsIn)(guild.id).some(r => r.ownerId === m.id))
                throw new TvError(`${m.displayName}님은 이미 다른 음성채널의 관리자예요.`);
            room.ownerId = m.id;
            save();
            await channel.permissionOverwrites.edit(m.id, { ViewChannel: true, Connect: true, Speak: true }).catch(() => { });
            return `👑 이제 ${m.displayName}님이 이 음성채널의 관리자예요.`;
        }
        case 'name': {
            const raw = String(op.name ?? '').trim().slice(0, 100);
            if (!raw)
                throw new TvError('이름을 적어 주세요.');
            const name = owner ? renderName(raw, owner) : raw.replace(/\{name\}|\{username\}/g, '').trim() || raw;
            const now = Date.now();
            room.nameEdits = room.nameEdits.filter(t => now - t < 10 * 60000);
            if (room.nameEdits.length >= 2) {
                const wait = Math.ceil((10 * 60000 - (now - room.nameEdits[0])) / 60000);
                throw new TvError(`디스코드 규칙상 채널 이름은 10분에 두 번까지만 바꿀 수 있어요. 약 ${wait}분 뒤에 다시 해 주세요.`);
            }
            await within(channel.setName(name, '음성방 이름 변경'), 8000, '디스코드가 이름 변경을 잠시 막고 있어요. 조금 뒤 다시 해 주세요.');
            room.nameEdits.push(now);
            save();
            setPref(guild.id, room.ownerId, { name: raw });
            return `✏️ 이름을 **${name}**(으)로 바꿨어요. 다음에 만들 방도 이 모양으로 만들어요.`;
        }
        case 'limit': {
            const n = clampInt(op.limit, 0, 99);
            await within(channel.setUserLimit(n, '음성방 인원 변경'), 8000, '잠시 뒤 다시 해 주세요.');
            setPref(guild.id, room.ownerId, { limit: n });
            return n ? `👥 최대 인원을 ${n}명으로 정했어요.` : '👥 인원 제한을 없앴어요.';
        }
        case 'bitrate': {
            const k = clampInt(op.kbps, 8, 384), max = (0, exports.maxBitrate)(guild);
            if (k > max)
                throw new TvError(`이 서버는 부스트 단계상 ${max}kbps까지만 쓸 수 있어요.`);
            await within(channel.setBitrate(k * 1000, '음성방 음질 변경'), 8000, '잠시 뒤 다시 해 주세요.');
            setPref(guild.id, room.ownerId, { bitrate: k });
            return `🎵 음질을 ${k}kbps로 바꿨어요.`;
        }
        case 'region': {
            const r = String(op.region ?? '');
            if (!exports.REGIONS.some(([id]) => id === r))
                throw new TvError('지역을 다시 골라 주세요.');
            await within(channel.setRTCRegion(r || null, '음성방 지역 변경'), 8000, '잠시 뒤 다시 해 주세요.');
            setPref(guild.id, room.ownerId, { region: r });
            return `🌍 지역을 ${(0, exports.regionName)(r)}(으)로 바꿨어요.`;
        }
        case 'lock': {
            perm(discord_js_1.PermissionFlagsBits.ManageRoles, '역할 관리');
            const me = guild.members.me;
            if (op.locked) {
                await channel.permissionOverwrites.edit(guild.roles.everyone, { Connect: false }, { reason: '음성방 잠금' });
                await channel.permissionOverwrites.edit(me.id, { ViewChannel: true, Connect: true }).catch(() => { });
                for (const m of channel.members.values())
                    await channel.permissionOverwrites.edit(m.id, { Connect: true }).catch(() => { });
            }
            else
                await channel.permissionOverwrites.edit(guild.roles.everyone, { Connect: null }, { reason: '음성방 잠금 해제' });
            room.locked = op.locked;
            save();
            return op.locked ? '🔒 방을 잠갔어요. 지금 있는 사람만 다시 들어올 수 있어요.' : '🔓 잠금을 풀었어요. 누구나 들어올 수 있어요.';
        }
    }
    throw new TvError('알 수 없는 작업이에요.');
}
async function claimRoom(guild, userId) {
    const room = (0, exports.roomOf)(guild.voiceStates.cache.get(userId)?.channelId);
    if (!room)
        throw new TvError('자동으로 만들어진 음성채널에 들어가 있을 때만 쓸 수 있어요.');
    if (room.ownerId === userId)
        throw new TvError('이미 이 음성채널의 관리자예요.');
    const ch = voiceChannel(guild, room.channelId);
    if (ch?.members.has(room.ownerId))
        throw new TvError(`관리자 <@${room.ownerId}>님이 방에 있어서 가져올 수 없어요.`);
    if ((0, exports.roomsIn)(guild.id).some(r => r.ownerId === userId))
        throw new TvError('이미 다른 음성채널의 관리자예요.');
    room.ownerId = userId;
    save();
    await ch?.permissionOverwrites.edit(userId, { ViewChannel: true, Connect: true, Speak: true }).catch(() => { });
    return '👑 이제 내가 이 음성채널의 관리자예요.';
}
function describeRoom(guild, room) {
    const ch = voiceChannel(guild, room.channelId);
    const owner = guild.members.cache.get(room.ownerId);
    return {
        channelId: room.channelId, name: ch?.name ?? '(사라진 방)', ownerId: room.ownerId, ownerName: owner?.displayName ?? room.ownerId,
        ownerPresent: !!ch?.members.has(room.ownerId), locked: room.locked, createdAt: room.createdAt,
        limit: ch?.userLimit ?? 0, bitrate: Math.round((ch?.bitrate ?? 64000) / 1000), region: ch?.rtcRegion ?? '',
        members: ch ? [...ch.members.values()].map(m => ({
            id: m.id, name: m.displayName, avatar: m.displayAvatarURL({ size: 64 }), bot: m.user.bot, owner: m.id === room.ownerId,
            mute: !!m.voice.serverMute, deaf: !!m.voice.serverDeaf, roomMute: room.muted.includes(m.id), roomDeaf: room.deafened.includes(m.id),
        })) : [],
    };
}
function tvOptions(guild) {
    return { regions: exports.REGIONS, bitrates: (0, exports.bitrateChoices)(guild), maxBitrate: (0, exports.maxBitrate)(guild), limits: exports.LIMITS };
}
function myVoiceState(guild, userId) {
    const s = (0, exports.tvSettings)(guild.id);
    const member = guild.members.cache.get(userId);
    const here = (0, exports.roomOf)(guild.voiceStates.cache.get(userId)?.channelId);
    const own = ((0, exports.isVoiceDeveloper)(userId, guild.id) && here && voiceChannel(guild, here.channelId) ? here : undefined)
        ?? (0, exports.roomsIn)(guild.id).find(r => r.ownerId === userId && voiceChannel(guild, r.channelId));
    const pref = (0, exports.prefOf)(guild.id, userId);
    return {
        enabled: s.enabled, creators: s.creatorIds.map(id => ({ id, name: guild.channels.cache.get(id)?.name ?? '(사라진 채널)' })),
        panelChannelId: s.panelChannelId,
        room: own ? describeRoom(guild, own) : null,
        other: !own && here ? { ...describeRoom(guild, here), canClaim: !voiceChannel(guild, here.channelId)?.members.has(here.ownerId) } : null,
        templates: s.templates.map(t => ({ template: t, preview: member ? renderName(t, member) : t })),
        myTemplate: pref.name ?? s.defaultTemplate,
        ...tvOptions(guild),
    };
}
function tempVoiceState(guild) {
    const s = (0, exports.tvSettings)(guild.id);
    const vc = [...guild.channels.cache.values()].filter(c => c.type === discord_js_1.ChannelType.GuildVoice && !(0, exports.roomOf)(c.id)).sort((a, b) => a.rawPosition - b.rawPosition);
    return {
        settings: s, voiceChannels: vc.map(c => ({ id: c.id, name: c.name })),
        rooms: (0, exports.roomsIn)(guild.id).filter(r => voiceChannel(guild, r.channelId)).map(r => describeRoom(guild, r)),
        defaultTemplates: exports.DEFAULT_TEMPLATES, ...tvOptions(guild),
    };
}
function panelEmbed(guild) {
    const s = (0, exports.tvSettings)(guild.id);
    const creators = s.creatorIds.filter(id => guild.channels.cache.has(id)).map(id => `<#${id}>`).join(', ') || '(생성 채널 없음)';
    return new discord_js_1.EmbedBuilder().setColor(exports.TV_COLOR).setTitle('🎧 내 음성채널 관리')
        .setDescription([
        `${creators}에 들어가면 **내 전용 음성채널**이 바로 생겨요. 모두 나가면 자동으로 사라져요.`,
        '',
        '**아래 버튼으로 지금 내 음성채널을 관리해요.**',
        '> 🔇 마이크 음소거 · 🎧 헤드셋 음소거 · 👋 연결 끊기 · 👑 관리자 넘기기',
        '> ✏️ 이름 · 👥 인원 · 🎵 음질 · 🌍 지역 · 🔒 잠금',
        '',
        '방을 만든 사람(음성채널 관리자)만 설정을 바꿀 수 있어요. 관리자가 방을 비웠다면 🙋 관리자 가져오기로 넘겨받을 수 있어요.',
    ].join('\n'))
        .setFooter({ text: '웹 대시보드의 \'내 음성채널\' 화면에서도 똑같이 관리할 수 있어요.' });
}
function panelRows(guildId) {
    const b = (id, label, emoji, style = discord_js_1.ButtonStyle.Secondary) => new discord_js_1.ButtonBuilder().setCustomId(`tv:${id}`).setLabel(label).setEmoji(emoji).setStyle(style);
    const rows = [
        new discord_js_1.ActionRowBuilder().addComponents(b('mute', '마이크 음소거', '🔇'), b('deaf', '헤드셋 음소거', '🎧'), b('kick', '연결 끊기', '👋', discord_js_1.ButtonStyle.Danger), b('transfer', '관리자 넘기기', '👑')),
        new discord_js_1.ActionRowBuilder().addComponents(b('name', '이름', '✏️', discord_js_1.ButtonStyle.Primary), b('limit', '인원', '👥', discord_js_1.ButtonStyle.Primary), b('bitrate', '음질', '🎵', discord_js_1.ButtonStyle.Primary), b('region', '지역', '🌍', discord_js_1.ButtonStyle.Primary)),
        new discord_js_1.ActionRowBuilder().addComponents(b('lock', '잠금 / 열기', '🔒'), b('claim', '관리자 가져오기', '🙋'), b('info', '내 방 정보', '📋', discord_js_1.ButtonStyle.Success)),
    ];
    return (0, dashboardLink_1.withDashboard)(rows, 'myvoice', guildId, '웹에서 관리');
}
async function postPanel(guild) {
    const s = (0, exports.tvSettings)(guild.id);
    const ch = s.panelChannelId ? guild.channels.cache.get(s.panelChannelId) : undefined;
    if (!ch || ch.type !== discord_js_1.ChannelType.GuildText)
        throw new TvError('패널 채널(채팅 채널)을 먼저 정해 주세요.');
    const me = guild.members.me ?? await guild.members.fetchMe();
    if (!ch.permissionsFor(me)?.has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.EmbedLinks]))
        throw new TvError('민쭌봇에게 패널 채널의 보기·메시지 보내기·임베드 권한이 필요해요.');
    const payload = { embeds: [panelEmbed(guild)], components: panelRows(guild.id) };
    if (s.panelMessageId) {
        const old = await ch.messages.fetch(s.panelMessageId).catch(() => null);
        if (old) {
            await old.edit(payload);
            return old.id;
        }
    }
    const msg = await ch.send(payload);
    setTvSettings(guild.id, { panelMessageId: msg.id });
    return msg.id;
}
async function setupTempVoice(guild, o, by) {
    const created = [];
    const reason = `음성방 세팅${by ? ` (${by})` : ''}`;
    let categoryId = o.categoryId && guild.channels.cache.get(o.categoryId)?.type === discord_js_1.ChannelType.GuildCategory ? o.categoryId : undefined;
    let creator = o.creatorId ? voiceChannel(guild, o.creatorId) : undefined;
    if (o.creatorId && !creator)
        throw new TvError('생성 채널은 음성채널로 골라 주세요.');
    const panelGiven = o.panelChannelId ? guild.channels.cache.get(o.panelChannelId) : undefined;
    if (o.panelChannelId && panelGiven?.type !== discord_js_1.ChannelType.GuildText)
        throw new TvError('패널 채널은 채팅 채널로 골라 주세요.');
    if (!categoryId && !(creator?.parentId)) {
        const cat = await guild.channels.create({ name: 'ʚ🎧ɞ 음성방', type: discord_js_1.ChannelType.GuildCategory, reason });
        categoryId = cat.id;
        created.push(`카테고리 ${cat.name}`);
    }
    categoryId ?? (categoryId = creator?.parentId ?? undefined);
    if (!creator) {
        creator = await guild.channels.create({ name: '➕ 음성채널 만들기', type: discord_js_1.ChannelType.GuildVoice, parent: categoryId, reason });
        created.push(`생성 채널 ${creator.name}`);
    }
    let panel = panelGiven;
    if (!panel) {
        panel = await guild.channels.create({
            name: 'ʚ🎧ɞ음성방-관리', type: discord_js_1.ChannelType.GuildText, parent: categoryId, reason, topic: '내 음성채널을 버튼으로 관리해요.',
            permissionOverwrites: [{ id: guild.roles.everyone.id, deny: discord_js_1.PermissionFlagsBits.SendMessages }, ...(guild.members.me ? [{ id: guild.members.me.id, allow: discord_js_1.PermissionFlagsBits.SendMessages | discord_js_1.PermissionFlagsBits.EmbedLinks }] : [])],
        });
        created.push(`패널 채널 #${panel.name}`);
    }
    const prev = (0, exports.tvSettings)(guild.id);
    setTvSettings(guild.id, {
        enabled: true, creatorIds: [...new Set([creator.id, ...prev.creatorIds.filter(id => guild.channels.cache.has(id))])],
        panelChannelId: panel.id, panelMessageId: prev.panelChannelId === panel.id ? prev.panelMessageId : null,
        categoryId: prev.categoryId ?? categoryId ?? null,
    });
    const messageId = await postPanel(guild);
    return { creatorId: creator.id, panelChannelId: panel.id, categoryId: categoryId ?? null, messageId, created };
}
function devVoiceState(guild) {
    const s = (0, exports.tvSettings)(guild.id);
    const voice = [...guild.channels.cache.values()].filter(c => c.type === discord_js_1.ChannelType.GuildVoice || c.type === discord_js_1.ChannelType.GuildStageVoice)
        .sort((a, b) => (a.parent?.rawPosition ?? -1) - (b.parent?.rawPosition ?? -1) || a.rawPosition - b.rawPosition);
    return {
        settings: s, ...tvOptions(guild), defaultTemplates: exports.DEFAULT_TEMPLATES,
        channels: voice.map(ch => {
            const room = (0, exports.roomOf)(ch.id);
            return {
                id: ch.id, name: ch.name, stage: ch.type === discord_js_1.ChannelType.GuildStageVoice, parent: ch.parent?.name ?? null,
                limit: ch.userLimit ?? 0, bitrate: Math.round((ch.bitrate ?? 64000) / 1000), region: ch.rtcRegion ?? '',
                creator: s.creatorIds.includes(ch.id), room: room ? { ownerId: room.ownerId, ownerName: guild.members.cache.get(room.ownerId)?.displayName ?? room.ownerId, locked: room.locked, createdAt: room.createdAt } : null,
                members: [...ch.members.values()].map(m => ({
                    id: m.id, name: m.displayName, avatar: m.displayAvatarURL({ size: 64 }), bot: m.user.bot, owner: room?.ownerId === m.id,
                    mute: !!m.voice.serverMute, deaf: !!m.voice.serverDeaf, selfMute: !!m.voice.selfMute, selfDeaf: !!m.voice.selfDeaf, stream: !!m.voice.streaming, video: !!m.voice.selfVideo,
                })),
            };
        }),
        prefs: (0, exports.allPrefs)(guild.id).map(([userId, pref]) => ({ userId, name: guild.members.cache.get(userId)?.displayName ?? userId, pref })),
    };
}
async function devEditVoiceChannel(guild, channelId, o) {
    const ch = guild.channels.cache.get(channelId);
    if (!ch || (ch.type !== discord_js_1.ChannelType.GuildVoice && ch.type !== discord_js_1.ChannelType.GuildStageVoice))
        throw new TvError('음성채널을 찾지 못했어요.');
    const vc = ch, done = [];
    const room = (0, exports.roomOf)(channelId);
    if (o.name !== undefined && o.name.trim() && o.name.trim() !== vc.name) {
        const owner = room ? guild.members.cache.get(room.ownerId) : undefined;
        const name = owner ? renderName(o.name.trim(), owner) : o.name.trim().slice(0, 100);
        await within(vc.setName(name, '개발자 설정에서 이름 변경'), 8000, '디스코드가 이름 변경을 잠시 막고 있어요(10분에 두 번). 조금 뒤 다시 해 주세요.');
        if (room) {
            room.nameEdits.push(Date.now());
            save();
        }
        done.push(`이름 ${name}`);
    }
    if (o.limit !== undefined && ch.type === discord_js_1.ChannelType.GuildVoice && clampInt(o.limit, 0, 99) !== vc.userLimit) {
        await within(vc.setUserLimit(clampInt(o.limit, 0, 99)), 8000, '잠시 뒤 다시 해 주세요.');
        done.push(`인원 ${clampInt(o.limit, 0, 99) || '제한 없음'}`);
    }
    if (o.bitrate !== undefined) {
        const k = clampInt(o.bitrate, 8, 384);
        if (k > (0, exports.maxBitrate)(guild))
            throw new TvError(`이 서버는 ${(0, exports.maxBitrate)(guild)}kbps까지만 쓸 수 있어요.`);
        if (k * 1000 !== vc.bitrate) {
            await within(vc.setBitrate(k * 1000), 8000, '잠시 뒤 다시 해 주세요.');
            done.push(`음질 ${k}kbps`);
        }
    }
    if (o.region !== undefined && (o.region || '') !== (vc.rtcRegion ?? '')) {
        if (!exports.REGIONS.some(([id]) => id === o.region))
            throw new TvError('지역을 다시 골라 주세요.');
        await within(vc.setRTCRegion(o.region || null), 8000, '잠시 뒤 다시 해 주세요.');
        done.push(`지역 ${(0, exports.regionName)(o.region)}`);
    }
    return done.length ? `${vc.name}: ${done.join(', ')}(으)로 바꿨어요.` : '바뀐 것이 없어요.';
}
async function devVoiceMember(guild, targetId, op, toChannelId) {
    const vs = guild.voiceStates.cache.get(targetId), m = vs?.member ?? guild.members.cache.get(targetId);
    if (!vs?.channelId || !m)
        throw new TvError('그 멤버는 지금 음성채널에 없어요.');
    if (m.id === guild.members.me?.id && op !== 'move')
        throw new TvError('민쭌봇에게는 쓸 수 없어요.');
    const room = (0, exports.roomOf)(vs.channelId);
    if (op === 'mute' || op === 'deaf') {
        const on = op === 'mute' ? !vs.serverMute : !vs.serverDeaf;
        if (op === 'mute')
            await vs.setMute(on, '개발자 설정');
        else
            await vs.setDeaf(on, '개발자 설정');
        if (room) {
            const key = op === 'mute' ? 'muted' : 'deafened';
            room[key] = on ? [...new Set([...room[key], m.id])] : room[key].filter(x => x !== m.id);
            save();
        }
        return `${m.displayName}님의 ${op === 'mute' ? '마이크' : '헤드셋'} 음소거를 ${on ? '켰어요' : '풀었어요'}.`;
    }
    if (op === 'kick') {
        await vs.disconnect('개발자 설정');
        return `${m.displayName}님의 연결을 끊었어요.`;
    }
    const to = toChannelId ? guild.channels.cache.get(toChannelId) : undefined;
    if (!to || (to.type !== discord_js_1.ChannelType.GuildVoice && to.type !== discord_js_1.ChannelType.GuildStageVoice))
        throw new TvError('옮길 음성채널을 골라 주세요.');
    await vs.setChannel(to.id, '개발자 설정');
    return `${m.displayName}님을 ${to.name}(으)로 옮겼어요.`;
}
function devSetRoomOwner(guild, channelId, userId) {
    const room = (0, exports.roomOf)(channelId);
    if (!room || room.guildId !== guild.id)
        throw new TvError('음성방을 찾지 못했어요.');
    if (!guild.members.cache.has(userId))
        throw new TvError('서버에서 그 멤버를 찾지 못했어요.');
    room.ownerId = userId;
    save();
    void voiceChannel(guild, channelId)?.permissionOverwrites.edit(userId, { ViewChannel: true, Connect: true, Speak: true }).catch(() => { });
    return `관리자를 ${guild.members.cache.get(userId).displayName}님으로 바꿨어요.`;
}
function devAdoptRoom(guild, channelId, ownerId) {
    const ch = voiceChannel(guild, channelId);
    if (!ch)
        throw new TvError('음성채널을 찾지 못했어요.');
    if (ownerId === null) {
        delete data().rooms[channelId];
        save();
        return `${ch.name}을(를) 음성방 목록에서 뺐어요. 채널은 지우지 않아요.`;
    }
    if ((0, exports.tvSettings)(guild.id).creatorIds.includes(channelId))
        throw new TvError('생성 채널은 음성방으로 만들 수 없어요.');
    if (!guild.members.cache.has(ownerId))
        throw new TvError('관리자로 정할 멤버를 찾지 못했어요.');
    data().rooms[channelId] = { guildId: guild.id, channelId, ownerId, createdAt: Date.now(), muted: [], deafened: [], locked: false, nameEdits: [] };
    save();
    return `${ch.name}을(를) 음성방으로 등록했어요. 비면 자동으로 지워져요.`;
}
(0, jsonStore_1.cleanOnLeave)(id => {
    const d = data(), rooms = (0, exports.roomsIn)(id);
    for (const r of rooms)
        delete d.rooms[r.channelId];
    const dropped = [(0, jsonStore_1.dropKey)(d.settings, id), (0, jsonStore_1.dropKey)(d.prefs, id), (0, jsonStore_1.dropKey)(d.pending, id), rooms.length > 0].some(Boolean);
    if (dropped)
        save();
    return dropped;
});
(0, jsonStore_1.onUserDelete)('내 음성방 설정', (guildId, userId) => { const p = data().prefs[guildId]; return !!p && (0, jsonStore_1.dropKey)(p, userId) && (save(), true); });
