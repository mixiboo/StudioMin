import { ChannelType, type Client, type Guild, type GuildMember } from 'discord.js';
import { devGuildAllowed } from './auth';
import {
    claimRoom, deleteRoom, devAdoptRoom, devEditVoiceChannel, devSetRoomOwner, devVoiceMember, devVoiceState, myVoiceState, postPanel, resetPref, roomOf, roomOp,
    setPref, setTvSettings, setupTempVoice, tempVoiceState, tvSettings, type RoomOp,
} from '../services/tempVoice';

// 웹 대시보드 '음성채널 자동 생성'(매니저)·'내 음성채널'(누구나) 화면. 디스코드 패널과 같은 함수를 써요.

type Ctx = { client: Client; guild: Guild; member: GuildMember | null; userId: string; b: any };

const ID = /^\d{5,25}$/;
const idOr = (v: unknown) => (typeof v === 'string' && ID.test(v) ? v : undefined);

/** 화면 버튼이 보내는 작업 이름을 RoomOp로 바꿔요. */
function opFrom(b: any): RoomOp {
    switch (String(b.op || '')) {
        case 'mute': case 'deaf': case 'kick': case 'transfer': return { op: b.op, targetId: String(b.targetId || '') };
        case 'name': return { op: 'name', name: String(b.name ?? '') };
        case 'limit': return { op: 'limit', limit: Number(b.limit) };
        case 'bitrate': return { op: 'bitrate', kbps: Number(b.kbps) };
        case 'region': return { op: 'region', region: String(b.region ?? '') };
        case 'lock': return { op: 'lock', locked: b.locked === true };
    }
    throw new Error('알 수 없는 작업이에요.');
}

export { tempVoiceState };

/** 유저 등급도 쓸 수 있는 작업 (자기 방만 관리해요) */
export const tempVoiceUserActions = ['tv.me.state', 'tv.me.op', 'tv.me.claim'];
/** 개발자 계정만 쓸 수 있는 작업 (개발자 설정의 음성채널 관리) */
export const tempVoiceDevActions = ['dev.voice.state', 'dev.voice.settings', 'dev.voice.channel', 'dev.voice.member', 'dev.voice.room', 'dev.voice.delete', 'dev.voice.pref'];

const rawActions: Record<string, (c: Ctx) => Promise<unknown> | unknown> = {
    'tv.me.state': c => myVoiceState(c.guild, c.userId),
    'tv.me.op': async c => ({ message: await roomOp(c.guild, c.userId, opFrom(c.b)) }),
    'tv.me.claim': async c => ({ message: await claimRoom(c.guild, c.userId) }),
    'tv.state': c => tempVoiceState(c.guild),
    'tv.settings': c => saveSettings(c),
    'dev.voice.state': c => devVoiceState(c.guild),
    'dev.voice.settings': c => saveSettings(c),
    'dev.voice.channel': async c => ({ message: await devEditVoiceChannel(c.guild, String(c.b.channelId || ''), {
        name: typeof c.b.name === 'string' ? c.b.name.slice(0, 100) : undefined, limit: c.b.limit !== undefined ? Number(c.b.limit) : undefined,
        bitrate: c.b.bitrate !== undefined ? Number(c.b.bitrate) : undefined, region: typeof c.b.region === 'string' ? c.b.region : undefined }) }),
    'dev.voice.member': async c => {
        const op = String(c.b.op || '');
        if (!['mute', 'deaf', 'kick', 'move'].includes(op)) throw new Error('알 수 없는 작업이에요.');
        return { message: await devVoiceMember(c.guild, String(c.b.userId || ''), op as 'mute', idOr(c.b.toChannelId)) };
    },
    'dev.voice.room': async c => {
        const id = String(c.b.channelId || '');
        switch (String(c.b.op || '')) {
            case 'owner': return { message: devSetRoomOwner(c.guild, id, String(c.b.userId || '')) };
            case 'lock': return { message: await roomOp(c.guild, c.userId, { op: 'lock', locked: c.b.locked === true }, { channelId: id }) };
            case 'adopt': return { message: devAdoptRoom(c.guild, id, idOr(c.b.userId) ?? null) };
            case 'release': return { message: devAdoptRoom(c.guild, id, null) };
            case 'delete': await deleteRoom(c.guild, id, `개발자 설정(${c.userId})에서 삭제`); return { message: '음성방을 지웠어요.' };
        }
        throw new Error('알 수 없는 작업이에요.');
    },
    'dev.voice.delete': async c => {
        const id = String(c.b.channelId || ''), ch = c.guild.channels.cache.get(id);
        if (!ch || (ch.type !== ChannelType.GuildVoice && ch.type !== ChannelType.GuildStageVoice)) throw new Error('음성채널을 찾지 못했어요.');
        if (roomOf(id)) await deleteRoom(c.guild, id, `개발자 설정(${c.userId})에서 삭제`); else await ch.delete(`개발자 설정(${c.userId})에서 삭제`);
        return { message: `${ch.name} 채널을 지웠어요.` };
    },
    'dev.voice.pref': c => {
        const uid = String(c.b.userId || '');
        if (!ID.test(uid)) throw new Error('멤버를 다시 골라 주세요.');
        if (c.b.reset === true) { resetPref(c.guild.id, uid); return { message: '음성방 개인 설정을 초기화했어요.' }; }
        const p = c.b.pref || {};
        setPref(c.guild.id, uid, {
            ...(typeof p.name === 'string' && p.name.trim() ? { name: p.name.trim().slice(0, 100) } : {}),
            ...(p.limit !== undefined ? { limit: Math.min(99, Math.max(0, Math.round(Number(p.limit)) || 0)) } : {}),
            ...(p.bitrate !== undefined ? { bitrate: Math.min(384, Math.max(8, Math.round(Number(p.bitrate)) || 64)) } : {}),
            ...(typeof p.region === 'string' ? { region: p.region } : {}),
        });
        return { message: '음성방 개인 설정을 저장했어요.' };
    },
};

function saveSettings(c: Ctx) {
        const b = c.b, patch: Record<string, unknown> = {};
        if (b.enabled !== undefined) patch.enabled = b.enabled === true;
        if (Array.isArray(b.creatorIds)) {
            const ids = b.creatorIds.map(String).filter((x: string) => ID.test(x));
            for (const id of ids) if (c.guild.channels.cache.get(id)?.type !== ChannelType.GuildVoice || roomOf(id)) throw new Error('생성 채널은 음성채널로 골라 주세요.');
            patch.creatorIds = ids;
        }
        if (b.panelChannelId !== undefined) {
            const id = idOr(b.panelChannelId);
            if (id && c.guild.channels.cache.get(id)?.type !== ChannelType.GuildText) throw new Error('패널 채널은 채팅 채널로 골라 주세요.');
            if ((id ?? null) !== tvSettings(c.guild.id).panelChannelId) patch.panelMessageId = null;
            patch.panelChannelId = id ?? null;
        }
        if (b.categoryId !== undefined) {
            const id = idOr(b.categoryId);
            if (id && c.guild.channels.cache.get(id)?.type !== ChannelType.GuildCategory) throw new Error('카테고리를 다시 골라 주세요.');
            patch.categoryId = id ?? null;
        }
        if (b.templates !== undefined) patch.templates = b.templates;
        if (typeof b.defaultTemplate === 'string') patch.defaultTemplate = b.defaultTemplate;
        if (b.defaultLimit !== undefined) patch.defaultLimit = Number(b.defaultLimit);
        if (b.defaultBitrate !== undefined) patch.defaultBitrate = Number(b.defaultBitrate);
        if (typeof b.defaultRegion === 'string') patch.defaultRegion = b.defaultRegion;
        return setTvSettings(c.guild.id, patch);
}

const rawActions2: Record<string, (c: Ctx) => Promise<unknown> | unknown> = {
    'tv.setup': c => setupTempVoice(c.guild, { creatorId: idOr(c.b.creatorId), panelChannelId: idOr(c.b.panelChannelId), categoryId: idOr(c.b.categoryId) }, `웹 패널 ${c.userId}`),
    'tv.panel': async c => ({ messageId: await postPanel(c.guild) }),
    'tv.room.op': async c => ({ message: await roomOp(c.guild, c.userId, opFrom(c.b), { channelId: String(c.b.channelId || '') }) }),
    'tv.room.delete': async c => {
        const id = String(c.b.channelId || '');
        if (!roomOf(id)) throw new Error('그 음성방을 찾지 못했어요.');
        await deleteRoom(c.guild, id, `웹 패널(${c.userId})에서 음성방 삭제`);
    },
};

/** 디스코드용 멘션(<@id>, <#id>)을 웹 화면에서 읽히는 이름으로 바꿔요. */
const plain = (g: Guild, t: string) => t
    .replace(/<@!?(\d+)>/g, (_, id) => g.members.cache.get(id)?.displayName ?? '다른 멤버')
    .replace(/<#(\d+)>/g, (_, id) => `🔊 ${g.channels.cache.get(id)?.name ?? '채널'}`);

export const tempVoiceActions: Record<string, (c: Ctx) => Promise<unknown>> = Object.fromEntries(Object.entries({ ...rawActions, ...rawActions2 }).map(([k, f]) => [k, async (c: Ctx) => {
    if (tempVoiceDevActions.includes(k) && !devGuildAllowed(c.guild.id)) throw new Error('개발자 음성 관리는 테스트 서버(DASHBOARD_DEV_GUILD_IDS)에서만 쓸 수 있어요.');
    try {
        const r: any = await f(c);
        return r && typeof r.message === 'string' ? { ...r, message: plain(c.guild, r.message) } : r;
    } catch (e) {
        // 디스코드 오류(권한 부족 등)는 그대로 넘겨서 웹 패널이 알맞은 안내를 붙이게 해요.
        if (e instanceof Error && !(e as { code?: unknown }).code && /[가-힣]/.test(e.message)) throw new Error(plain(c.guild, e.message));
        throw e;
    }
}]));
