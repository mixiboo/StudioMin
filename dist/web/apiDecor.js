"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.decorActions = void 0;
exports.decorState = decorState;
const discord_js_1 = require("discord.js");
const serverDecor_1 = require("../services/serverDecor");
const ids = (v) => Array.isArray(v) ? v.map(String).filter(x => /^\d{5,25}$/.test(x)).slice(0, 500) : undefined;
const str = (v) => (typeof v === 'string' && v.length <= 40 ? v : undefined);
const chOpts = (b) => ({ channelStyle: str(b.channelStyle), categoryStyle: str(b.categoryStyle), categoryIds: ids(b.categoryIds) });
const roleOpts = (b) => ({ palette: str(b.palette), nameStyle: str(b.nameStyle), roleIds: ids(b.roleIds) });
const tplOpts = (b) => ({ channelStyle: str(b.channelStyle), categoryStyle: str(b.categoryStyle), postRules: b.postRules !== false });
const embedIn = (b) => (b && typeof b.embed === 'object' && b.embed ? b.embed : {});
function decorState(guild) {
    return { catalog: (0, serverDecor_1.decorCatalog)(), job: (0, serverDecor_1.decorJob)(guild.id), backups: (0, serverDecor_1.backups)(guild.id) };
}
exports.decorActions = {
    'decor.status': c => ({ job: (0, serverDecor_1.decorJob)(c.guild.id), backups: (0, serverDecor_1.backups)(c.guild.id) }),
    'decor.channels.preview': c => (0, serverDecor_1.channelPreview)(c.guild, chOpts(c.b)),
    'decor.channels.apply': c => (0, serverDecor_1.applyChannelDecor)(c.guild, chOpts(c.b), c.userId),
    'decor.roles.preview': c => (0, serverDecor_1.rolePreview)(c.guild, roleOpts(c.b)),
    'decor.roles.apply': c => (0, serverDecor_1.applyRoleDecor)(c.guild, roleOpts(c.b), c.userId),
    'decor.embed.preview': c => (0, serverDecor_1.decorEmbed)(embedIn(c.b)).toJSON(),
    'decor.embed.send': async (c) => {
        const ch = c.guild.channels.cache.get(String(c.b.channelId ?? ''));
        if (!ch || (ch.type !== discord_js_1.ChannelType.GuildText && ch.type !== discord_js_1.ChannelType.GuildAnnouncement))
            throw new Error('채팅 채널을 선택해주세요.');
        const me = c.guild.members.me ?? await c.guild.members.fetchMe();
        if (!ch.permissionsFor(me)?.has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.EmbedLinks]))
            throw new Error('봇에 그 채널의 보기·메시지 보내기·임베드 권한이 필요해요.');
        await ch.send({ embeds: [(0, serverDecor_1.decorEmbed)(embedIn(c.b))], allowedMentions: { parse: [] } });
    },
    'decor.template.preview': c => (0, serverDecor_1.templatePlan)(c.guild, String(c.b.templateId || ''), tplOpts(c.b)),
    'decor.template.apply': async (c) => { const r = await (0, serverDecor_1.applyTemplate)(c.guild, String(c.b.templateId || ''), tplOpts(c.b), c.userId); return { total: r.total }; },
    'decor.undo': c => {
        const w = String(c.b.what || '');
        if (w === 'channels')
            return (0, serverDecor_1.undoChannelDecor)(c.guild);
        if (w === 'roles')
            return (0, serverDecor_1.undoRoleDecor)(c.guild);
        if (w === 'template')
            return (0, serverDecor_1.undoTemplate)(c.guild);
        throw new Error('되돌릴 작업을 골라 주세요.');
    },
};
