"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.decorActions = void 0;
exports.decorState = decorState;
const discord_js_1 = require("discord.js");
const serverDecor_1 = require("../services/serverDecor");
const expressionPack_1 = require("../services/expressionPack");
const momoSetup_1 = require("../services/momoSetup");
const ids = (v) => Array.isArray(v) ? v.map(String).filter(x => /^\d{5,25}$/.test(x)).slice(0, 500) : undefined;
const str = (v) => (typeof v === 'string' && v.length <= 40 ? v : undefined);
const emojis = (v) => { if (!v || typeof v !== 'object')
    return undefined; const out = {}; for (const [k, x] of Object.entries(v).slice(0, 500))
    if (/^\d{5,25}$/.test(k) && typeof x === 'string')
        out[k] = x; return out; };
const pat = (v) => (typeof v === 'string' && v.length <= 80 ? v : undefined);
const text = (v) => (typeof v === 'string' && v.length <= 20000 ? v : undefined);
const chOpts = (b) => ({ channelStyle: str(b.channelStyle), categoryStyle: str(b.categoryStyle), categoryIds: ids(b.categoryIds), emojiTheme: str(b.emojiTheme), emojis: emojis(b.emojis), channelPattern: pat(b.channelPattern), categoryPattern: pat(b.categoryPattern), numberStyle: str(b.numberStyle), numberScope: b.numberScope === 'all' ? 'all' : 'category' });
const strMap = (v, max) => { if (!v || typeof v !== 'object')
    return undefined; const out = {}; for (const [k, x] of Object.entries(v).slice(0, 500))
    if (/^\d{5,25}$/.test(k) && typeof x === 'string' && x.length <= max)
        out[k] = x; return out; };
const roleOpts = (b) => ({ palette: str(b.palette), nameStyle: str(b.nameStyle), roleIds: ids(b.roleIds), colors: Array.isArray(b.colors) ? b.colors.slice(0, 6).map(String) : undefined, reverse: b.reverse === true, prefix: typeof b.prefix === 'string' ? b.prefix.slice(0, 20) : undefined, suffix: typeof b.suffix === 'string' ? b.suffix.slice(0, 20) : undefined, roleColors: strMap(b.roleColors, 7) });
const topicOpts = (b) => ({ topicStyle: str(b.topicStyle), source: str(b.source), topicPattern: typeof b.topicPattern === 'string' ? b.topicPattern.slice(0, 60) : undefined, categoryIds: ids(b.categoryIds), texts: strMap(b.texts, 900) });
const serverOpts = (b) => ({ nameStyle: str(b.nameStyle), prefix: typeof b.prefix === 'string' ? b.prefix.slice(0, 20) : undefined, suffix: typeof b.suffix === 'string' ? b.suffix.slice(0, 20) : undefined, name: typeof b.name === 'string' ? b.name.slice(0, 100) : undefined });
const tplOpts = (b) => ({ channelStyle: str(b.channelStyle), categoryStyle: str(b.categoryStyle), postRules: b.postRules !== false });
const packOpts = (b) => ({ packId: str(b.packId), keys: Array.isArray(b.keys) ? b.keys.slice(0, 400).map(String) : undefined, agree: typeof b.agree === 'number' ? b.agree : undefined, typed: str(b.typed) });
const embedIn = (b) => (b && typeof b.embed === 'object' && b.embed ? b.embed : {});
function decorState(guild) {
    return { catalog: { ...(0, serverDecor_1.decorCatalog)(), packs: (0, expressionPack_1.expressionPacks)().map(p => ({ id: p.id, label: p.label, description: p.description })) }, job: (0, serverDecor_1.decorJob)(guild.id), backups: (0, serverDecor_1.backups)(guild.id), presets: (0, serverDecor_1.listPresets)(guild.id), momo: { ...(0, momoSetup_1.momoSetupPlan)(guild), record: (0, momoSetup_1.momoSetupRecord)(guild.id) ?? null } };
}
exports.decorActions = {
    'momosetup.preview': c => (0, momoSetup_1.momoSetupPlan)(c.guild, c.b.recruitRoleId ? String(c.b.recruitRoleId) : undefined),
    'momosetup.apply': c => {
        const roleId = c.b.recruitRoleId ? String(c.b.recruitRoleId) : undefined;
        const role = roleId ? c.guild.roles.cache.get(roleId) : undefined;
        if (roleId && (!role || role.id === c.guild.id || role.managed))
            throw new Error('그 역할은 게임 모집 대상으로 쓸 수 없어요.');
        return (0, momoSetup_1.applyMomoSetup)(c.client, c.guild, { recruitRoleId: roleId, readOnly: c.b.readOnly !== false }, c.userId);
    },
    'decor.status': c => ({ job: (0, serverDecor_1.decorJob)(c.guild.id), backups: (0, serverDecor_1.backups)(c.guild.id) }),
    'decor.retry': c => (0, serverDecor_1.retryFailed)(c.guild),
    'decor.topics.preview': c => (0, serverDecor_1.topicPreview)(c.guild, topicOpts(c.b)),
    'decor.topics.apply': c => (0, serverDecor_1.applyTopicDecor)(c.guild, topicOpts(c.b), c.userId),
    'decor.server.preview': c => (0, serverDecor_1.serverNamePreview)(c.guild, serverOpts(c.b)),
    'decor.server.apply': c => (0, serverDecor_1.applyServerName)(c.guild, serverOpts(c.b), c.userId),
    'decor.presets.save': c => { (0, serverDecor_1.savePreset)(c.guild.id, String(c.b.kind || ''), c.b.name, c.b.opts, c.userId); return (0, serverDecor_1.listPresets)(c.guild.id); },
    'decor.presets.delete': c => { (0, serverDecor_1.deletePreset)(c.guild.id, String(c.b.id || '')); return (0, serverDecor_1.listPresets)(c.guild.id); },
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
    'decor.template.fresh.preview': c => { const f = (0, serverDecor_1.freshPlan)(c.guild, String(c.b.templateId || ''), tplOpts(c.b)); return { create: f.plan.create, delete: f.delete, kept: f.kept.map(x => x.name), locked: f.locked, moves: f.moves.length, owner: (0, serverDecor_1.canWipe)(c.guild, c.userId) }; },
    'decor.template.fresh.apply': c => (0, serverDecor_1.freshStart)(c.guild, String(c.b.templateId || ''), { ...tplOpts(c.b), confirm: String(c.b.confirm ?? '') }, c.userId),
    'decor.rebuild.text': c => ({ roles: (0, serverDecor_1.roleListText)(c.guild), channels: (0, serverDecor_1.channelStructureText)(c.guild), template: c.b.templateId ? (0, serverDecor_1.templateStructureText)(String(c.b.templateId)) : null, templateRoles: c.b.templateId ? (0, serverDecor_1.templateRoleText)(String(c.b.templateId)) : null }),
    'decor.rebuild.roles.preview': c => (0, serverDecor_1.roleRebuildPlan)(c.guild, { ...roleOpts(c.b), text: text(c.b.text) }),
    'decor.rebuild.roles.apply': c => (0, serverDecor_1.rebuildRoles)(c.guild, { ...roleOpts(c.b), text: text(c.b.text), confirm: String(c.b.confirm ?? '') }, c.userId),
    'decor.rebuild.channels.preview': c => (0, serverDecor_1.channelRebuildPlan)(c.guild, { ...chOpts(c.b), text: text(c.b.text) }),
    'decor.rebuild.channels.apply': c => (0, serverDecor_1.rebuildChannels)(c.guild, { ...chOpts(c.b), text: text(c.b.text), confirm: String(c.b.confirm ?? '') }, c.userId),
    'decor.wipe.preview': c => ({ ...(0, serverDecor_1.channelWipePlan)(c.guild, ids(c.b.keepIds)), owner: (0, serverDecor_1.canWipe)(c.guild, c.userId) }),
    'decor.wipe.apply': c => (0, serverDecor_1.wipeChannels)(c.guild, { keepIds: ids(c.b.keepIds), confirm: String(c.b.confirm ?? '') }, c.userId),
    'decor.pack.preview': c => (0, expressionPack_1.packPlan)(c.guild, packOpts(c.b)),
    'decor.pack.apply': c => (0, expressionPack_1.applyPack)(c.guild, packOpts(c.b), c.userId),
    'decor.undo': c => {
        const w = String(c.b.what || '');
        if (w === 'channels')
            return (0, serverDecor_1.undoChannelDecor)(c.guild);
        if (w === 'roles')
            return (0, serverDecor_1.undoRoleDecor)(c.guild);
        if (w === 'template')
            return (0, serverDecor_1.undoTemplate)(c.guild);
        if (w === 'topics')
            return (0, serverDecor_1.undoTopicDecor)(c.guild);
        if (w === 'server')
            return (0, serverDecor_1.undoServerName)(c.guild);
        if (w === 'pack')
            return (0, expressionPack_1.undoPack)(c.guild);
        throw new Error('되돌릴 작업을 골라 주세요.');
    },
};
