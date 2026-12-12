"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tempVoiceActions = exports.tempVoiceUserActions = exports.tempVoiceState = void 0;
const discord_js_1 = require("discord.js");
const tempVoice_1 = require("../services/tempVoice");
Object.defineProperty(exports, "tempVoiceState", { enumerable: true, get: function () { return tempVoice_1.tempVoiceState; } });
const ID = /^\d{5,25}$/;
const idOr = (v) => (typeof v === 'string' && ID.test(v) ? v : undefined);
function opFrom(b) {
    switch (String(b.op || '')) {
        case 'mute':
        case 'deaf':
        case 'kick':
        case 'transfer': return { op: b.op, targetId: String(b.targetId || '') };
        case 'name': return { op: 'name', name: String(b.name ?? '') };
        case 'limit': return { op: 'limit', limit: Number(b.limit) };
        case 'bitrate': return { op: 'bitrate', kbps: Number(b.kbps) };
        case 'region': return { op: 'region', region: String(b.region ?? '') };
        case 'lock': return { op: 'lock', locked: b.locked === true };
    }
    throw new Error('알 수 없는 작업이에요.');
}
exports.tempVoiceUserActions = ['tv.me.state', 'tv.me.op', 'tv.me.claim'];
const rawActions = {
    'tv.me.state': c => (0, tempVoice_1.myVoiceState)(c.guild, c.userId),
    'tv.me.op': async (c) => ({ message: await (0, tempVoice_1.roomOp)(c.guild, c.userId, opFrom(c.b)) }),
    'tv.me.claim': async (c) => ({ message: await (0, tempVoice_1.claimRoom)(c.guild, c.userId) }),
    'tv.state': c => (0, tempVoice_1.tempVoiceState)(c.guild),
    'tv.settings': c => {
        const b = c.b, patch = {};
        if (b.enabled !== undefined)
            patch.enabled = b.enabled === true;
        if (Array.isArray(b.creatorIds)) {
            const ids = b.creatorIds.map(String).filter((x) => ID.test(x));
            for (const id of ids)
                if (c.guild.channels.cache.get(id)?.type !== discord_js_1.ChannelType.GuildVoice || (0, tempVoice_1.roomOf)(id))
                    throw new Error('생성 채널은 음성채널로 골라 주세요.');
            patch.creatorIds = ids;
        }
        if (b.panelChannelId !== undefined) {
            const id = idOr(b.panelChannelId);
            if (id && c.guild.channels.cache.get(id)?.type !== discord_js_1.ChannelType.GuildText)
                throw new Error('패널 채널은 채팅 채널로 골라 주세요.');
            if ((id ?? null) !== (0, tempVoice_1.tvSettings)(c.guild.id).panelChannelId)
                patch.panelMessageId = null;
            patch.panelChannelId = id ?? null;
        }
        if (b.categoryId !== undefined) {
            const id = idOr(b.categoryId);
            if (id && c.guild.channels.cache.get(id)?.type !== discord_js_1.ChannelType.GuildCategory)
                throw new Error('카테고리를 다시 골라 주세요.');
            patch.categoryId = id ?? null;
        }
        if (b.templates !== undefined)
            patch.templates = b.templates;
        if (typeof b.defaultTemplate === 'string')
            patch.defaultTemplate = b.defaultTemplate;
        if (b.defaultLimit !== undefined)
            patch.defaultLimit = Number(b.defaultLimit);
        if (b.defaultBitrate !== undefined)
            patch.defaultBitrate = Number(b.defaultBitrate);
        if (typeof b.defaultRegion === 'string')
            patch.defaultRegion = b.defaultRegion;
        return (0, tempVoice_1.setTvSettings)(c.guild.id, patch);
    },
    'tv.setup': c => (0, tempVoice_1.setupTempVoice)(c.guild, { creatorId: idOr(c.b.creatorId), panelChannelId: idOr(c.b.panelChannelId), categoryId: idOr(c.b.categoryId) }, `웹 패널 ${c.userId}`),
    'tv.panel': async (c) => ({ messageId: await (0, tempVoice_1.postPanel)(c.guild) }),
    'tv.room.op': async (c) => ({ message: await (0, tempVoice_1.roomOp)(c.guild, c.userId, opFrom(c.b), { channelId: String(c.b.channelId || '') }) }),
    'tv.room.delete': async (c) => {
        const id = String(c.b.channelId || '');
        if (!(0, tempVoice_1.roomOf)(id))
            throw new Error('그 음성방을 찾지 못했어요.');
        await (0, tempVoice_1.deleteRoom)(c.guild, id, `웹 패널(${c.userId})에서 음성방 삭제`);
    },
};
const plain = (g, t) => t
    .replace(/<@!?(\d+)>/g, (_, id) => g.members.cache.get(id)?.displayName ?? '다른 멤버')
    .replace(/<#(\d+)>/g, (_, id) => `🔊 ${g.channels.cache.get(id)?.name ?? '채널'}`);
exports.tempVoiceActions = Object.fromEntries(Object.entries(rawActions).map(([k, f]) => [k, async (c) => {
        try {
            const r = await f(c);
            return r && typeof r.message === 'string' ? { ...r, message: plain(c.guild, r.message) } : r;
        }
        catch (e) {
            if (e instanceof Error && !e.code && /[가-힣]/.test(e.message))
                throw new Error(plain(c.guild, e.message));
            throw e;
        }
    }]));
