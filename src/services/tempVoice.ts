import { cleanOnLeave, dropKey, onUserDelete } from '../utils/jsonStore';
import fs from 'node:fs';
import path from 'node:path';
import {
    ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, OverwriteType, PermissionFlagsBits,
    type CategoryChannel, type Client, type Guild, type GuildMember, type TextChannel, type VoiceBasedChannel, type VoiceChannel, type VoiceState,
} from 'discord.js';
import { withDashboard } from '../utils/dashboardLink';

// 음성채널 자동 생성(내 음성방).
// '생성 채널'에 들어가면 그 사람 전용 음성채널이 생기고, 비면 지워져요.
// 방을 만든 사람(관리자)은 패널 채널의 버튼이나 웹 대시보드에서 멤버 음소거·헤드셋 음소거·연결 끊기,
// 이름·인원·음질·지역·잠금을 바꿀 수 있어요. 디스코드 패널과 웹은 아래 roomOp 하나를 같이 써요.

export const TV_COLOR = 0xB9A3E3;

export const DEFAULT_TEMPLATES = [
    '{name}의 음성채널', '{name}의 방', '{name}꺼', '🎧 {name}의 방', 'ʚ🎧ɞ {name}의 방',
    '🌙 {name}의 아지트', '🎮 {name}의 게임방', '☕ {name}의 수다방', '🎤 {name}의 노래방', '✨ {name}의 공간',
];

export const REGIONS: [string, string][] = [
    ['', '자동 (가장 가까운 곳)'], ['south-korea', '대한민국'], ['japan', '일본'], ['hongkong', '홍콩'], ['singapore', '싱가포르'],
    ['india', '인도'], ['sydney', '시드니'], ['us-west', '미국 서부'], ['us-central', '미국 중부'], ['us-east', '미국 동부'],
    ['us-south', '미국 남부'], ['rotterdam', '유럽 (로테르담)'], ['brazil', '브라질'], ['southafrica', '남아프리카'],
];
const BITRATES = [8, 16, 32, 48, 64, 96, 128, 192, 256, 384];
export const LIMITS = [0, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 50, 99];

export interface TvSettings {
    enabled: boolean;
    creatorIds: string[];          // 들어가면 방이 생기는 음성채널
    panelChannelId: string | null; // 관리 패널이 올라가는 채팅 채널
    panelMessageId: string | null;
    categoryId: string | null;     // 새 방을 만들 카테고리 (비우면 생성 채널과 같은 곳)
    templates: string[];           // 이름 모양 목록 ({name} = 만든 사람 닉네임)
    defaultTemplate: string;
    defaultLimit: number;          // 0 = 제한 없음
    defaultBitrate: number;        // kbps
    defaultRegion: string;         // '' = 자동
}
export interface Room { guildId: string; channelId: string; ownerId: string; createdAt: number; muted: string[]; deafened: string[]; locked: boolean; nameEdits: number[] }
export interface Pref { name?: string; limit?: number; bitrate?: number; region?: string }
interface Data { settings: Record<string, TvSettings>; rooms: Record<string, Room>; prefs: Record<string, Record<string, Pref>>; pending: Record<string, Record<string, { mute: boolean; deaf: boolean }>> }

const defaults = (): TvSettings => ({ enabled: false, creatorIds: [], panelChannelId: null, panelMessageId: null, categoryId: null, templates: [...DEFAULT_TEMPLATES], defaultTemplate: DEFAULT_TEMPLATES[1], defaultLimit: 0, defaultBitrate: 64, defaultRegion: '' });

// ── 저장 ──
const file = () => path.resolve(process.env.TEMP_VOICE_FILE || 'data/temp-voice.json');
let cache: Data | null = null;
function data(): Data {
    if (cache) return cache;
    let d: Partial<Data> = {};
    try { d = JSON.parse(fs.readFileSync(file(), 'utf8')) ?? {}; } catch { /* 처음이면 빈 파일 */ }
    cache = { settings: d.settings ?? {}, rooms: d.rooms ?? {}, prefs: d.prefs ?? {}, pending: d.pending ?? {} };
    return cache;
}
function save() {
    try {
        fs.mkdirSync(path.dirname(file()), { recursive: true });
        fs.writeFileSync(file() + '.tmp', JSON.stringify(data(), null, 2)); fs.renameSync(file() + '.tmp', file());
    } catch { console.error('음성방 설정 저장 실패'); }
}
/** 테스트용: 파일을 다시 읽게 해요. */
export function _resetTempVoiceCache() { cache = null; }

export const tvSettings = (guildId: string): TvSettings => ({ ...defaults(), ...(data().settings[guildId] ?? {}) });
export function setTvSettings(guildId: string, patch: Partial<TvSettings>) {
    const cur = tvSettings(guildId), next = { ...cur, ...patch };
    next.templates = cleanTemplates(next.templates);
    if (!next.templates.includes(next.defaultTemplate)) next.defaultTemplate = next.templates[0];
    next.defaultLimit = clampInt(next.defaultLimit, 0, 99);
    next.defaultBitrate = clampInt(next.defaultBitrate, 8, 384);
    if (!REGIONS.some(([id]) => id === next.defaultRegion)) next.defaultRegion = '';
    next.creatorIds = [...new Set(next.creatorIds.map(String))].slice(0, 10);
    data().settings[guildId] = next; save();
    return next;
}
export function cleanTemplates(list: unknown): string[] {
    const out = (Array.isArray(list) ? list : []).map(x => String(x).trim().slice(0, 60)).filter(Boolean);
    const uniq = [...new Set(out)].slice(0, 25);
    return uniq.length ? uniq : [...DEFAULT_TEMPLATES];
}
const clampInt = (v: unknown, lo: number, hi: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; };

export const roomOf = (channelId: string | null | undefined) => (channelId ? data().rooms[channelId] : undefined);
export const roomsIn = (guildId: string) => Object.values(data().rooms).filter(r => r.guildId === guildId);
export const prefOf = (guildId: string, userId: string): Pref => data().prefs[guildId]?.[userId] ?? {};
export function setPref(guildId: string, userId: string, patch: Pref) {
    const d = data(); (d.prefs[guildId] ??= {})[userId] = { ...prefOf(guildId, userId), ...patch }; save();
}

export function resetPref(guildId: string, userId: string) { const d = data(); if (d.prefs[guildId]) { delete d.prefs[guildId][userId]; save(); } }
export const allPrefs = (guildId: string) => Object.entries(data().prefs[guildId] ?? {});

/** 개발자 계정(.env DASHBOARD_DEVELOPER_IDS)은 테스트 서버(DASHBOARD_DEV_GUILD_IDS)에서 어느 음성방이든 관리할 수 있어요. */
export const isVoiceDeveloper = (userId: string, guildId?: string) => {
    if (!(process.env.DASHBOARD_DEVELOPER_IDS || '').split(/[\s,]+/).filter(Boolean).includes(userId)) return false;
    if (!guildId) return true;
    const allowed = (process.env.DASHBOARD_DEV_GUILD_IDS || '').split(/[\s,]+/).filter(Boolean);
    return !allowed.length || allowed.includes(guildId);
};

// ── 이름 ──
export function renderName(template: string, member: Pick<GuildMember, 'displayName'> & { user: { username: string } }) {
    const n = template.replace(/\{name\}/g, member.displayName).replace(/\{username\}/g, member.user.username).trim();
    return (n || `${member.displayName}의 방`).slice(0, 100);
}
export const maxBitrate = (guild: Guild) => Math.round((guild.maximumBitrate || 96_000) / 1000);
export const bitrateChoices = (guild: Guild) => BITRATES.filter(b => b <= maxBitrate(guild));
export const regionName = (id: string | null | undefined) => (REGIONS.find(([r]) => r === (id || '')) ?? REGIONS[0])[1];

export class TvError extends Error {}

const voiceChannel = (guild: Guild, id: string) => {
    const c = guild.channels.cache.get(id);
    return c && c.type === ChannelType.GuildVoice ? (c as VoiceChannel) : undefined;
};
const humans = (ch: VoiceChannel) => [...ch.members.values()].filter(m => !m.user.bot);

/** 다른 사람이 보낸 요청이 오래 걸리면(디스코드 속도 제한) 기다리지 않고 안내해요. */
async function within<T>(p: Promise<T>, ms: number, msg: string): Promise<T> {
    let t: NodeJS.Timeout | undefined;
    try { return await Promise.race([p, new Promise<T>((_, rej) => { t = setTimeout(() => rej(new TvError(msg)), ms); })]); }
    finally { if (t) clearTimeout(t); }
}

// ── 방 만들기·지우기 ──
const creating = new Set<string>();

async function createRoom(member: GuildMember, creator: VoiceChannel) {
    const guild = member.guild, s = tvSettings(guild.id);
    const owned = roomsIn(guild.id).find(r => r.ownerId === member.id && voiceChannel(guild, r.channelId));
    if (owned) { await member.voice.setChannel(owned.channelId).catch(() => {}); return; }
    if (creating.has(member.id)) return;
    creating.add(member.id);
    try {
        const pref = prefOf(guild.id, member.id);
        const parentId = (s.categoryId && guild.channels.cache.get(s.categoryId)?.type === ChannelType.GuildCategory ? s.categoryId : creator.parentId) || null;
        const parent = parentId ? (guild.channels.cache.get(parentId) as CategoryChannel | undefined) : undefined;
        const overwrites = parent ? [...parent.permissionOverwrites.cache.values()].map(o => ({ id: o.id, type: o.type, allow: o.allow.bitfield, deny: o.deny.bitfield })) : [];
        const template = pref.name ?? s.defaultTemplate;
        const kbps = Math.min(pref.bitrate ?? s.defaultBitrate, maxBitrate(guild));
        const ch = await guild.channels.create({
            name: renderName(template, member), type: ChannelType.GuildVoice, parent: parentId ?? undefined,
            bitrate: kbps * 1000, userLimit: clampInt(pref.limit ?? s.defaultLimit, 0, 99),
            rtcRegion: (pref.region ?? s.defaultRegion) || undefined,
            permissionOverwrites: [...overwrites.filter(o => o.id !== member.id), { id: member.id, type: OverwriteType.Member, allow: PermissionFlagsBits.ViewChannel | PermissionFlagsBits.Connect | PermissionFlagsBits.Speak }],
            reason: `${member.user.username}님의 음성방 자동 생성`,
        });
        data().rooms[ch.id] = { guildId: guild.id, channelId: ch.id, ownerId: member.id, createdAt: Date.now(), muted: [], deafened: [], locked: false, nameEdits: [] };
        save();
        await member.voice.setChannel(ch).catch(async () => {
            // 옮기기 전에 나가 버렸으면 빈 방을 바로 지워요.
            if (!humans(ch).length) await deleteRoom(guild, ch.id, '주인이 바로 나가서 정리');
        });
    } catch (e) {
        console.error('음성방 만들기 실패:', e instanceof Error ? e.message : e);
    } finally { creating.delete(member.id); }
}

export async function deleteRoom(guild: Guild, channelId: string, reason = '빈 음성방 정리') {
    const room = roomOf(channelId);
    if (room) {
        // 방에서 걸어 둔 음소거가 남지 않게 정리해요.
        const ch = voiceChannel(guild, channelId);
        for (const uid of new Set([...room.muted, ...room.deafened])) {
            const m = ch?.members.get(uid);
            if (m) await m.voice.setMute(false).catch(() => {}), await m.voice.setDeaf(false).catch(() => {});
            else addPending(guild.id, uid, room.muted.includes(uid), room.deafened.includes(uid));
        }
        delete data().rooms[channelId]; save();
    }
    const ch = guild.channels.cache.get(channelId);
    if (ch) await ch.delete(reason).catch(() => {});
}

function addPending(guildId: string, userId: string, mute: boolean, deaf: boolean) {
    if (!mute && !deaf) return;
    const d = data(), cur = d.pending[guildId]?.[userId];
    (d.pending[guildId] ??= {})[userId] = { mute: mute || !!cur?.mute, deaf: deaf || !!cur?.deaf };
    save();
}

/** VoiceStateUpdate마다 불러요. */
/** refuse가 true를 돌려주면(약관에 동의하지 않은 사람) 새 방만 만들지 않아요. 방 정리는 그대로 해요. */
export async function handleTempVoice(o: VoiceState, n: VoiceState, refuse?: (member: GuildMember, creator: VoiceBasedChannel) => boolean) {
    const guild = n.guild, member = n.member ?? o.member;
    if (!member) return;
    // 1) 방에서 음소거된 채로 나갔던 사람은 다른 채널에 들어오면 풀어 줘요.
    if (n.channelId && n.channelId !== o.channelId) {
        const p = data().pending[guild.id]?.[member.id];
        if (p) {
            if (p.mute && n.serverMute) await n.setMute(false).catch(() => {});
            if (p.deaf && n.serverDeaf) await n.setDeaf(false).catch(() => {});
            delete data().pending[guild.id][member.id]; save();
        }
    }
    // 2) 음성방에서 나가면 방 음소거를 풀고, 방이 비었으면 지워요.
    const left = o.channelId && o.channelId !== n.channelId ? roomOf(o.channelId) : undefined;
    if (left) {
        const wasMuted = left.muted.includes(member.id), wasDeaf = left.deafened.includes(member.id);
        if (wasMuted || wasDeaf) {
            left.muted = left.muted.filter(x => x !== member.id); left.deafened = left.deafened.filter(x => x !== member.id); save();
            if (n.channelId) { if (wasMuted) await n.setMute(false).catch(() => {}); if (wasDeaf) await n.setDeaf(false).catch(() => {}); }
            else addPending(guild.id, member.id, wasMuted, wasDeaf);
        }
        const ch = voiceChannel(guild, left.channelId);
        if (!ch || !humans(ch).length) await deleteRoom(guild, left.channelId);
    }
    // 3) 생성 채널에 들어오면 내 방을 만들어요.
    const s = tvSettings(guild.id);
    if (n.channelId && n.channelId !== o.channelId && s.enabled && s.creatorIds.includes(n.channelId) && !member.user.bot) {
        const creator = voiceChannel(guild, n.channelId);
        if (creator && !refuse?.(member, creator)) await createRoom(member, creator);
    }
}

/** 봇이 꺼져 있던 동안 빈 방이나 지워진 방이 있으면 정리해요. */
export async function startTempVoice(client: Client) {
    for (const room of Object.values(data().rooms)) {
        const guild = client.guilds.cache.get(room.guildId);
        if (!guild) continue;
        const ch = voiceChannel(guild, room.channelId);
        if (!ch) { delete data().rooms[room.channelId]; save(); continue; }
        if (!humans(ch).length) await deleteRoom(guild, ch.id, '봇이 다시 켜졌을 때 빈 음성방 정리');
    }
}

// ── 방 관리 (디스코드 패널·웹 공용) ──
export type RoomOp =
    | { op: 'mute' | 'deaf' | 'kick' | 'transfer'; targetId: string }
    | { op: 'name'; name: string }
    | { op: 'limit'; limit: number }
    | { op: 'bitrate'; kbps: number }
    | { op: 'region'; region: string }
    | { op: 'lock'; locked: boolean };

const creatorHint = (guild: Guild) => {
    const s = tvSettings(guild.id);
    const c = s.creatorIds.find(id => guild.channels.cache.has(id));
    return c ? `<#${c}>에 들어가면 내 전용 음성채널이 생겨요.` : '아직 음성채널 생성 채널이 설정되지 않았어요.';
};

/** 이 사람이 관리할 수 있는 방을 찾아요. 관리자가 아니면 알맞은 안내로 막아요. */
export function managedRoom(guild: Guild, userId: string): { room: Room; channel: VoiceChannel } {
    // 개발자는 지금 들어가 있는 음성방을 관리자가 아니어도 관리해요.
    const devHere = isVoiceDeveloper(userId, guild.id) ? roomOf(guild.voiceStates.cache.get(userId)?.channelId) : undefined;
    if (devHere && voiceChannel(guild, devHere.channelId)) return { room: devHere, channel: voiceChannel(guild, devHere.channelId)! };
    const own = roomsIn(guild.id).find(r => r.ownerId === userId && voiceChannel(guild, r.channelId));
    if (own) return { room: own, channel: voiceChannel(guild, own.channelId)! };
    const here = roomOf(guild.voiceStates.cache.get(userId)?.channelId);
    if (here) throw new TvError(`이 음성채널의 관리자는 <@${here.ownerId}>님이에요. 음성채널 관리자가 아니라서 설정을 바꿀 수 없어요.`);
    throw new TvError(`지금 관리하고 있는 음성채널이 없어요. ${creatorHint(guild)}`);
}

export async function roomOp(guild: Guild, actorId: string, op: RoomOp, opts: { channelId?: string } = {}): Promise<string> {
    // opts.channelId가 있으면 서버 매니저가 웹에서 특정 방을 관리하는 경우예요.
    let room: Room, channel: VoiceChannel;
    if (opts.channelId) {
        const r = roomOf(opts.channelId), ch = voiceChannel(guild, opts.channelId);
        if (!r || r.guildId !== guild.id || !ch) throw new TvError('그 음성방을 찾지 못했어요. 이미 사라졌을 수 있어요.');
        room = r; channel = ch;
    } else ({ room, channel } = managedRoom(guild, actorId));
    const owner = guild.members.cache.get(room.ownerId);

    const target = () => {
        const id = 'targetId' in op ? String(op.targetId) : '';
        const m = channel.members.get(id);
        if (!m) throw new TvError('그 멤버는 지금 이 음성채널에 없어요.');
        if (op.op !== 'transfer' && m.id === actorId) throw new TvError('나 본인에게는 쓸 수 없어요.');
        if (m.id === guild.members.me?.id) throw new TvError('민쭌봇에게는 쓸 수 없어요.');
        return m;
    };
    const perm = (p: bigint, label: string) => { if (!guild.members.me?.permissions.has(p)) throw new TvError(`민쭌봇에게 '${label}' 권한이 없어서 할 수 없어요.`); };

    switch (op.op) {
        case 'mute': case 'deaf': {
            const m = target(), key = op.op === 'mute' ? 'muted' : 'deafened', label = op.op === 'mute' ? '마이크' : '헤드셋';
            perm(op.op === 'mute' ? PermissionFlagsBits.MuteMembers : PermissionFlagsBits.DeafenMembers, op.op === 'mute' ? '멤버 마이크 음소거' : '멤버 헤드셋 음소거');
            const on = room[key].includes(m.id);
            if (!on && (op.op === 'mute' ? m.voice.serverMute : m.voice.serverDeaf)) throw new TvError(`${m.displayName}님은 이미 서버에서 ${label} 음소거된 상태라 여기서는 바꿀 수 없어요.`);
            if (op.op === 'mute') await m.voice.setMute(!on, '음성방 관리자 요청'); else await m.voice.setDeaf(!on, '음성방 관리자 요청');
            room[key] = on ? room[key].filter(x => x !== m.id) : [...room[key], m.id]; save();
            return on ? `🔊 ${m.displayName}님의 ${label} 음소거를 풀었어요.` : `🔇 ${m.displayName}님의 ${label}를 음소거했어요. 이 방을 나가면 자동으로 풀려요.`;
        }
        case 'kick': {
            const m = target();
            perm(PermissionFlagsBits.MoveMembers, '멤버 이동');
            await m.voice.disconnect('음성방 관리자 요청');
            return `👋 ${m.displayName}님의 연결을 끊었어요.`;
        }
        case 'transfer': {
            const m = target();
            if (m.user.bot) throw new TvError('봇에게는 관리자를 넘길 수 없어요.');
            if (m.id === room.ownerId) throw new TvError('이미 이 음성채널의 관리자예요.');
            if (roomsIn(guild.id).some(r => r.ownerId === m.id)) throw new TvError(`${m.displayName}님은 이미 다른 음성채널의 관리자예요.`);
            room.ownerId = m.id; save();
            await channel.permissionOverwrites.edit(m.id, { ViewChannel: true, Connect: true, Speak: true }).catch(() => {});
            return `👑 이제 ${m.displayName}님이 이 음성채널의 관리자예요.`;
        }
        case 'name': {
            const raw = String(op.name ?? '').trim().slice(0, 100);
            if (!raw) throw new TvError('이름을 적어 주세요.');
            const name = owner ? renderName(raw, owner) : raw.replace(/\{name\}|\{username\}/g, '').trim() || raw;
            const now = Date.now(); room.nameEdits = room.nameEdits.filter(t => now - t < 10 * 60_000);
            if (room.nameEdits.length >= 2) {
                const wait = Math.ceil((10 * 60_000 - (now - room.nameEdits[0])) / 60_000);
                throw new TvError(`디스코드 규칙상 채널 이름은 10분에 두 번까지만 바꿀 수 있어요. 약 ${wait}분 뒤에 다시 해 주세요.`);
            }
            await within(channel.setName(name, '음성방 이름 변경'), 8000, '디스코드가 이름 변경을 잠시 막고 있어요. 조금 뒤 다시 해 주세요.');
            room.nameEdits.push(now); save();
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
            const k = clampInt(op.kbps, 8, 384), max = maxBitrate(guild);
            if (k > max) throw new TvError(`이 서버는 부스트 단계상 ${max}kbps까지만 쓸 수 있어요.`);
            await within(channel.setBitrate(k * 1000, '음성방 음질 변경'), 8000, '잠시 뒤 다시 해 주세요.');
            setPref(guild.id, room.ownerId, { bitrate: k });
            return `🎵 음질을 ${k}kbps로 바꿨어요.`;
        }
        case 'region': {
            const r = String(op.region ?? '');
            if (!REGIONS.some(([id]) => id === r)) throw new TvError('지역을 다시 골라 주세요.');
            await within(channel.setRTCRegion(r || null, '음성방 지역 변경'), 8000, '잠시 뒤 다시 해 주세요.');
            setPref(guild.id, room.ownerId, { region: r });
            return `🌍 지역을 ${regionName(r)}(으)로 바꿨어요.`;
        }
        case 'lock': {
            perm(PermissionFlagsBits.ManageRoles, '역할 관리');
            const me = guild.members.me!;
            if (op.locked) {
                await channel.permissionOverwrites.edit(guild.roles.everyone, { Connect: false }, { reason: '음성방 잠금' });
                await channel.permissionOverwrites.edit(me.id, { ViewChannel: true, Connect: true }).catch(() => {});
                for (const m of channel.members.values()) await channel.permissionOverwrites.edit(m.id, { Connect: true }).catch(() => {});
            } else await channel.permissionOverwrites.edit(guild.roles.everyone, { Connect: null }, { reason: '음성방 잠금 해제' });
            room.locked = op.locked; save();
            return op.locked ? '🔒 방을 잠갔어요. 지금 있는 사람만 다시 들어올 수 있어요.' : '🔓 잠금을 풀었어요. 누구나 들어올 수 있어요.';
        }
    }
    throw new TvError('알 수 없는 작업이에요.');
}

/** 관리자가 방을 비운 사이에는 방에 있는 사람이 관리자를 가져올 수 있어요. */
export async function claimRoom(guild: Guild, userId: string) {
    const room = roomOf(guild.voiceStates.cache.get(userId)?.channelId);
    if (!room) throw new TvError('자동으로 만들어진 음성채널에 들어가 있을 때만 쓸 수 있어요.');
    if (room.ownerId === userId) throw new TvError('이미 이 음성채널의 관리자예요.');
    const ch = voiceChannel(guild, room.channelId);
    if (ch?.members.has(room.ownerId)) throw new TvError(`관리자 <@${room.ownerId}>님이 방에 있어서 가져올 수 없어요.`);
    if (roomsIn(guild.id).some(r => r.ownerId === userId)) throw new TvError('이미 다른 음성채널의 관리자예요.');
    room.ownerId = userId; save();
    await ch?.permissionOverwrites.edit(userId, { ViewChannel: true, Connect: true, Speak: true }).catch(() => {});
    return '👑 이제 내가 이 음성채널의 관리자예요.';
}

/** 화면에 보여 줄 방 정보 */
export function describeRoom(guild: Guild, room: Room) {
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

export function tvOptions(guild: Guild) {
    return { regions: REGIONS, bitrates: bitrateChoices(guild), maxBitrate: maxBitrate(guild), limits: LIMITS };
}

/** 웹 '내 음성채널' 화면 */
export function myVoiceState(guild: Guild, userId: string) {
    const s = tvSettings(guild.id);
    const member = guild.members.cache.get(userId);
    const here = roomOf(guild.voiceStates.cache.get(userId)?.channelId);
    // 개발자는 지금 들어가 있는 음성방을 내 방처럼 관리해요.
    const own = (isVoiceDeveloper(userId, guild.id) && here && voiceChannel(guild, here.channelId) ? here : undefined)
        ?? roomsIn(guild.id).find(r => r.ownerId === userId && voiceChannel(guild, r.channelId));
    const pref = prefOf(guild.id, userId);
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

/** 웹 매니저 '음성채널 자동 생성' 화면 */
export function tempVoiceState(guild: Guild) {
    const s = tvSettings(guild.id);
    const vc = [...guild.channels.cache.values()].filter(c => c.type === ChannelType.GuildVoice && !roomOf(c.id)).sort((a: any, b: any) => a.rawPosition - b.rawPosition);
    return {
        settings: s, voiceChannels: vc.map(c => ({ id: c.id, name: c.name })),
        rooms: roomsIn(guild.id).filter(r => voiceChannel(guild, r.channelId)).map(r => describeRoom(guild, r)),
        defaultTemplates: DEFAULT_TEMPLATES, ...tvOptions(guild),
    };
}

// ── 패널 ──
export function panelEmbed(guild: Guild) {
    const s = tvSettings(guild.id);
    const creators = s.creatorIds.filter(id => guild.channels.cache.has(id)).map(id => `<#${id}>`).join(', ') || '(생성 채널 없음)';
    return new EmbedBuilder().setColor(TV_COLOR).setTitle('🎧 내 음성채널 관리')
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
export function panelRows(guildId?: string) {
    const b = (id: string, label: string, emoji: string, style = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId(`tv:${id}`).setLabel(label).setEmoji(emoji).setStyle(style);
    const rows = [
        new ActionRowBuilder<ButtonBuilder>().addComponents(b('mute', '마이크 음소거', '🔇'), b('deaf', '헤드셋 음소거', '🎧'), b('kick', '연결 끊기', '👋', ButtonStyle.Danger), b('transfer', '관리자 넘기기', '👑')),
        new ActionRowBuilder<ButtonBuilder>().addComponents(b('name', '이름', '✏️', ButtonStyle.Primary), b('limit', '인원', '👥', ButtonStyle.Primary), b('bitrate', '음질', '🎵', ButtonStyle.Primary), b('region', '지역', '🌍', ButtonStyle.Primary)),
        new ActionRowBuilder<ButtonBuilder>().addComponents(b('lock', '잠금 / 열기', '🔒'), b('claim', '관리자 가져오기', '🙋'), b('info', '내 방 정보', '📋', ButtonStyle.Success)),
    ];
    return withDashboard(rows, 'myvoice', guildId, '웹에서 관리');
}

export async function postPanel(guild: Guild) {
    const s = tvSettings(guild.id);
    const ch = s.panelChannelId ? guild.channels.cache.get(s.panelChannelId) : undefined;
    if (!ch || ch.type !== ChannelType.GuildText) throw new TvError('패널 채널(채팅 채널)을 먼저 정해 주세요.');
    const me = guild.members.me ?? await guild.members.fetchMe();
    if (!(ch as TextChannel).permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) throw new TvError('민쭌봇에게 패널 채널의 보기·메시지 보내기·임베드 권한이 필요해요.');
    const payload = { embeds: [panelEmbed(guild)], components: panelRows(guild.id) };
    if (s.panelMessageId) {
        const old = await (ch as TextChannel).messages.fetch(s.panelMessageId).catch(() => null);
        if (old) { await old.edit(payload); return old.id; }
    }
    const msg = await (ch as TextChannel).send(payload);
    setTvSettings(guild.id, { panelMessageId: msg.id });
    return msg.id;
}

/** 한 번에 설치: 비어 있는 것만 새로 만들어요. */
export async function setupTempVoice(guild: Guild, o: { creatorId?: string; panelChannelId?: string; categoryId?: string }, by?: string) {
    const created: string[] = [];
    const reason = `음성방 세팅${by ? ` (${by})` : ''}`;
    let categoryId = o.categoryId && guild.channels.cache.get(o.categoryId)?.type === ChannelType.GuildCategory ? o.categoryId : undefined;
    let creator = o.creatorId ? voiceChannel(guild, o.creatorId) : undefined;
    if (o.creatorId && !creator) throw new TvError('생성 채널은 음성채널로 골라 주세요.');
    const panelGiven = o.panelChannelId ? guild.channels.cache.get(o.panelChannelId) : undefined;
    if (o.panelChannelId && panelGiven?.type !== ChannelType.GuildText) throw new TvError('패널 채널은 채팅 채널로 골라 주세요.');
    if (!categoryId && !(creator?.parentId)) {
        const cat = await guild.channels.create({ name: 'ʚ🎧ɞ 음성방', type: ChannelType.GuildCategory, reason });
        categoryId = cat.id; created.push(`카테고리 ${cat.name}`);
    }
    categoryId ??= creator?.parentId ?? undefined;
    if (!creator) {
        creator = await guild.channels.create({ name: '➕ 음성채널 만들기', type: ChannelType.GuildVoice, parent: categoryId, reason }) as VoiceChannel;
        created.push(`생성 채널 ${creator.name}`);
    }
    let panel = panelGiven as TextChannel | undefined;
    if (!panel) {
        panel = await guild.channels.create({
            name: 'ʚ🎧ɞ음성방-관리', type: ChannelType.GuildText, parent: categoryId, reason, topic: '내 음성채널을 버튼으로 관리해요.',
            permissionOverwrites: [{ id: guild.roles.everyone.id, deny: PermissionFlagsBits.SendMessages }, ...(guild.members.me ? [{ id: guild.members.me.id, allow: PermissionFlagsBits.SendMessages | PermissionFlagsBits.EmbedLinks }] : [])],
        }) as TextChannel;
        created.push(`패널 채널 #${panel.name}`);
    }
    const prev = tvSettings(guild.id);
    setTvSettings(guild.id, {
        enabled: true, creatorIds: [...new Set([creator.id, ...prev.creatorIds.filter(id => guild.channels.cache.has(id))])],
        panelChannelId: panel.id, panelMessageId: prev.panelChannelId === panel.id ? prev.panelMessageId : null,
        categoryId: prev.categoryId ?? categoryId ?? null,
    });
    const messageId = await postPanel(guild);
    return { creatorId: creator.id, panelChannelId: panel.id, categoryId: categoryId ?? null, messageId, created };
}

// ── 개발자 설정: 서버의 모든 음성채널 관리 ──
export function devVoiceState(guild: Guild) {
    const s = tvSettings(guild.id);
    const voice = [...guild.channels.cache.values()].filter(c => c.type === ChannelType.GuildVoice || c.type === ChannelType.GuildStageVoice)
        .sort((a: any, b: any) => (a.parent?.rawPosition ?? -1) - (b.parent?.rawPosition ?? -1) || a.rawPosition - b.rawPosition) as VoiceChannel[];
    return {
        settings: s, ...tvOptions(guild), defaultTemplates: DEFAULT_TEMPLATES,
        channels: voice.map(ch => {
            const room = roomOf(ch.id);
            return {
                id: ch.id, name: ch.name, stage: (ch.type as ChannelType) === ChannelType.GuildStageVoice, parent: ch.parent?.name ?? null,
                limit: ch.userLimit ?? 0, bitrate: Math.round((ch.bitrate ?? 64000) / 1000), region: ch.rtcRegion ?? '',
                creator: s.creatorIds.includes(ch.id), room: room ? { ownerId: room.ownerId, ownerName: guild.members.cache.get(room.ownerId)?.displayName ?? room.ownerId, locked: room.locked, createdAt: room.createdAt } : null,
                members: [...ch.members.values()].map(m => ({
                    id: m.id, name: m.displayName, avatar: m.displayAvatarURL({ size: 64 }), bot: m.user.bot, owner: room?.ownerId === m.id,
                    mute: !!m.voice.serverMute, deaf: !!m.voice.serverDeaf, selfMute: !!m.voice.selfMute, selfDeaf: !!m.voice.selfDeaf, stream: !!m.voice.streaming, video: !!m.voice.selfVideo,
                })),
            };
        }),
        prefs: allPrefs(guild.id).map(([userId, pref]) => ({ userId, name: guild.members.cache.get(userId)?.displayName ?? userId, pref })),
    };
}

/** 어느 음성채널이든 이름·인원·음질·지역을 바꿔요. */
export async function devEditVoiceChannel(guild: Guild, channelId: string, o: { name?: string; limit?: number; bitrate?: number; region?: string }) {
    const ch = guild.channels.cache.get(channelId);
    if (!ch || (ch.type !== ChannelType.GuildVoice && ch.type !== ChannelType.GuildStageVoice)) throw new TvError('음성채널을 찾지 못했어요.');
    const vc = ch as VoiceChannel, done: string[] = [];
    const room = roomOf(channelId);
    if (o.name !== undefined && o.name.trim() && o.name.trim() !== vc.name) {
        const owner = room ? guild.members.cache.get(room.ownerId) : undefined;
        const name = owner ? renderName(o.name.trim(), owner) : o.name.trim().slice(0, 100);
        await within(vc.setName(name, '개발자 설정에서 이름 변경'), 8000, '디스코드가 이름 변경을 잠시 막고 있어요(10분에 두 번). 조금 뒤 다시 해 주세요.');
        if (room) { room.nameEdits.push(Date.now()); save(); }
        done.push(`이름 ${name}`);
    }
    if (o.limit !== undefined && ch.type === ChannelType.GuildVoice && clampInt(o.limit, 0, 99) !== vc.userLimit) { await within(vc.setUserLimit(clampInt(o.limit, 0, 99)), 8000, '잠시 뒤 다시 해 주세요.'); done.push(`인원 ${clampInt(o.limit, 0, 99) || '제한 없음'}`); }
    if (o.bitrate !== undefined) {
        const k = clampInt(o.bitrate, 8, 384);
        if (k > maxBitrate(guild)) throw new TvError(`이 서버는 ${maxBitrate(guild)}kbps까지만 쓸 수 있어요.`);
        if (k * 1000 !== vc.bitrate) { await within(vc.setBitrate(k * 1000), 8000, '잠시 뒤 다시 해 주세요.'); done.push(`음질 ${k}kbps`); }
    }
    if (o.region !== undefined && (o.region || '') !== (vc.rtcRegion ?? '')) {
        if (!REGIONS.some(([id]) => id === o.region)) throw new TvError('지역을 다시 골라 주세요.');
        await within(vc.setRTCRegion(o.region || null), 8000, '잠시 뒤 다시 해 주세요.'); done.push(`지역 ${regionName(o.region)}`);
    }
    return done.length ? `${vc.name}: ${done.join(', ')}(으)로 바꿨어요.` : '바뀐 것이 없어요.';
}

/** 어느 음성채널의 멤버든 마이크·헤드셋 음소거, 연결 끊기, 다른 채널로 옮기기 */
export async function devVoiceMember(guild: Guild, targetId: string, op: 'mute' | 'deaf' | 'kick' | 'move', toChannelId?: string) {
    const vs = guild.voiceStates.cache.get(targetId), m = vs?.member ?? guild.members.cache.get(targetId);
    if (!vs?.channelId || !m) throw new TvError('그 멤버는 지금 음성채널에 없어요.');
    if (m.id === guild.members.me?.id && op !== 'move') throw new TvError('민쭌봇에게는 쓸 수 없어요.');
    const room = roomOf(vs.channelId);
    if (op === 'mute' || op === 'deaf') {
        const on = op === 'mute' ? !vs.serverMute : !vs.serverDeaf;
        if (op === 'mute') await vs.setMute(on, '개발자 설정'); else await vs.setDeaf(on, '개발자 설정');
        if (room) {
            // 음성방에서 건 음소거는 방을 나가면 풀리도록 같이 기록해요.
            const key = op === 'mute' ? 'muted' : 'deafened';
            room[key] = on ? [...new Set([...room[key], m.id])] : room[key].filter(x => x !== m.id); save();
        }
        return `${m.displayName}님의 ${op === 'mute' ? '마이크' : '헤드셋'} 음소거를 ${on ? '켰어요' : '풀었어요'}.`;
    }
    if (op === 'kick') { await vs.disconnect('개발자 설정'); return `${m.displayName}님의 연결을 끊었어요.`; }
    const to = toChannelId ? guild.channels.cache.get(toChannelId) : undefined;
    if (!to || (to.type !== ChannelType.GuildVoice && to.type !== ChannelType.GuildStageVoice)) throw new TvError('옮길 음성채널을 골라 주세요.');
    await vs.setChannel(to.id, '개발자 설정');
    return `${m.displayName}님을 ${to.name}(으)로 옮겼어요.`;
}

/** 개발자: 음성방 관리자를 아무에게나 넘겨요(방에 없어도 돼요). */
export function devSetRoomOwner(guild: Guild, channelId: string, userId: string) {
    const room = roomOf(channelId);
    if (!room || room.guildId !== guild.id) throw new TvError('음성방을 찾지 못했어요.');
    if (!guild.members.cache.has(userId)) throw new TvError('서버에서 그 멤버를 찾지 못했어요.');
    room.ownerId = userId; save();
    void voiceChannel(guild, channelId)?.permissionOverwrites.edit(userId, { ViewChannel: true, Connect: true, Speak: true }).catch(() => {});
    return `관리자를 ${guild.members.cache.get(userId)!.displayName}님으로 바꿨어요.`;
}

/** 개발자: 일반 음성채널을 음성방으로 등록하거나 등록을 풀어요(채널은 그대로). */
export function devAdoptRoom(guild: Guild, channelId: string, ownerId: string | null) {
    const ch = voiceChannel(guild, channelId);
    if (!ch) throw new TvError('음성채널을 찾지 못했어요.');
    if (ownerId === null) { delete data().rooms[channelId]; save(); return `${ch.name}을(를) 음성방 목록에서 뺐어요. 채널은 지우지 않아요.`; }
    if (tvSettings(guild.id).creatorIds.includes(channelId)) throw new TvError('생성 채널은 음성방으로 만들 수 없어요.');
    if (!guild.members.cache.has(ownerId)) throw new TvError('관리자로 정할 멤버를 찾지 못했어요.');
    data().rooms[channelId] = { guildId: guild.id, channelId, ownerId, createdAt: Date.now(), muted: [], deafened: [], locked: false, nameEdits: [] }; save();
    return `${ch.name}을(를) 음성방으로 등록했어요. 비면 자동으로 지워져요.`;
}

/** 봇이 서버에서 나가면 그 서버의 데이터를 지워요. */
cleanOnLeave(id => {
    const d = data(), rooms = roomsIn(id);
    for (const r of rooms) delete d.rooms[r.channelId];
    const dropped = [dropKey(d.settings, id), dropKey(d.prefs, id), dropKey(d.pending, id), rooms.length > 0].some(Boolean);
    if (dropped) save();
    return dropped;
});

onUserDelete('내 음성방 설정', (guildId, userId) => { const p = data().prefs[guildId]; return !!p && dropKey(p, userId) && (save(), true); });
