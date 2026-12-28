import { ChannelType, PermissionFlagsBits, type Client, type Guild, type GuildMember, type TextChannel } from 'discord.js';
import {
    applyChannelDecor, applyRoleDecor, applyTemplate, backups, channelPreview, decorCatalog, decorEmbed, decorJob, rolePreview, templatePlan,
    undoChannelDecor, undoRoleDecor, undoTemplate, roleListText, channelStructureText, templateRoleText, templateStructureText, roleRebuildPlan, rebuildRoles, channelRebuildPlan, rebuildChannels,
    topicPreview, applyTopicDecor, undoTopicDecor, serverNamePreview, applyServerName, undoServerName, listPresets, savePreset, deletePreset, retryFailed, canWipe, channelWipePlan, wipeChannels, freshPlan, freshStart,
} from '../services/serverDecor';
import { applyPack, expressionPacks, packPlan, undoPack } from '../services/expressionPack';
import { applyMomoSetup, momoSetupPlan, momoSetupRecord } from '../services/momoSetup';

// 웹 대시보드 '서버 꾸미기' 화면. 디스코드 /꾸미기 명령어와 같은 함수를 써요.

type Ctx = { client: Client; guild: Guild; member: GuildMember | null; userId: string; b: any };

const ids = (v: unknown) => Array.isArray(v) ? v.map(String).filter(x => /^\d{5,25}$/.test(x)).slice(0, 500) : undefined;
const str = (v: unknown) => (typeof v === 'string' && v.length <= 40 ? v : undefined);
const emojis = (v: unknown) => { if (!v || typeof v !== 'object') return undefined; const out: Record<string, string> = {}; for (const [k, x] of Object.entries(v as Record<string, unknown>).slice(0, 500)) if (/^\d{5,25}$/.test(k) && typeof x === 'string') out[k] = x; return out; };
const pat = (v: unknown) => (typeof v === 'string' && v.length <= 80 ? v : undefined);
const text = (v: unknown) => (typeof v === 'string' && v.length <= 20000 ? v : undefined);
const chOpts = (b: any) => ({ channelStyle: str(b.channelStyle), categoryStyle: str(b.categoryStyle), categoryIds: ids(b.categoryIds), emojiTheme: str(b.emojiTheme), emojis: emojis(b.emojis), channelPattern: pat(b.channelPattern), categoryPattern: pat(b.categoryPattern), numberStyle: str(b.numberStyle), numberScope: b.numberScope === 'all' ? 'all' as const : 'category' as const });
const strMap = (v: unknown, max: number) => { if (!v || typeof v !== 'object') return undefined; const out: Record<string, string> = {}; for (const [k, x] of Object.entries(v as Record<string, unknown>).slice(0, 500)) if (/^\d{5,25}$/.test(k) && typeof x === 'string' && x.length <= max) out[k] = x; return out; };
const roleOpts = (b: any) => ({ palette: str(b.palette), nameStyle: str(b.nameStyle), roleIds: ids(b.roleIds), colors: Array.isArray(b.colors) ? b.colors.slice(0, 6).map(String) : undefined, reverse: b.reverse === true, prefix: typeof b.prefix === 'string' ? b.prefix.slice(0, 20) : undefined, suffix: typeof b.suffix === 'string' ? b.suffix.slice(0, 20) : undefined, roleColors: strMap(b.roleColors, 7) });
const topicOpts = (b: any) => ({ topicStyle: str(b.topicStyle), source: str(b.source), topicPattern: typeof b.topicPattern === 'string' ? b.topicPattern.slice(0, 60) : undefined, categoryIds: ids(b.categoryIds), texts: strMap(b.texts, 900) });
const serverOpts = (b: any) => ({ nameStyle: str(b.nameStyle), prefix: typeof b.prefix === 'string' ? b.prefix.slice(0, 20) : undefined, suffix: typeof b.suffix === 'string' ? b.suffix.slice(0, 20) : undefined, name: typeof b.name === 'string' ? b.name.slice(0, 100) : undefined });
const tplOpts = (b: any) => ({ channelStyle: str(b.channelStyle), categoryStyle: str(b.categoryStyle), postRules: b.postRules !== false });
const packOpts = (b: any) => ({ packId: str(b.packId), keys: Array.isArray(b.keys) ? b.keys.slice(0, 400).map(String) : undefined, agree: typeof b.agree === 'number' ? b.agree : undefined, typed: str(b.typed) });
const embedIn = (b: any) => (b && typeof b.embed === 'object' && b.embed ? b.embed : {});

export function decorState(guild: Guild) {
    return { catalog: { ...decorCatalog(), packs: expressionPacks().map(p => ({ id: p.id, label: p.label, description: p.description })) }, job: decorJob(guild.id), backups: backups(guild.id), presets: listPresets(guild.id), momo: { ...momoSetupPlan(guild), record: momoSetupRecord(guild.id) ?? null } };
}

export const decorActions: Record<string, (c: Ctx) => Promise<unknown> | unknown> = {
    'momosetup.preview': c => momoSetupPlan(c.guild, c.b.recruitRoleId ? String(c.b.recruitRoleId) : undefined),
    'momosetup.apply': c => {
        const roleId = c.b.recruitRoleId ? String(c.b.recruitRoleId) : undefined;
        const role = roleId ? c.guild.roles.cache.get(roleId) : undefined;
        if (roleId && (!role || role.id === c.guild.id || role.managed)) throw new Error('그 역할은 게임 모집 대상으로 쓸 수 없어요.');
        return applyMomoSetup(c.client, c.guild, { recruitRoleId: roleId, readOnly: c.b.readOnly !== false }, c.userId);
    },
    'decor.status': c => ({ job: decorJob(c.guild.id), backups: backups(c.guild.id) }),
    'decor.retry': c => retryFailed(c.guild),
    'decor.topics.preview': c => topicPreview(c.guild, topicOpts(c.b)),
    'decor.topics.apply': c => applyTopicDecor(c.guild, topicOpts(c.b), c.userId),
    'decor.server.preview': c => serverNamePreview(c.guild, serverOpts(c.b)),
    'decor.server.apply': c => applyServerName(c.guild, serverOpts(c.b), c.userId),
    'decor.presets.save': c => { savePreset(c.guild.id, String(c.b.kind || ''), c.b.name, c.b.opts, c.userId); return listPresets(c.guild.id); },
    'decor.presets.delete': c => { deletePreset(c.guild.id, String(c.b.id || '')); return listPresets(c.guild.id); },
    'decor.channels.preview': c => channelPreview(c.guild, chOpts(c.b)),
    'decor.channels.apply': c => applyChannelDecor(c.guild, chOpts(c.b), c.userId),
    'decor.roles.preview': c => rolePreview(c.guild, roleOpts(c.b)),
    'decor.roles.apply': c => applyRoleDecor(c.guild, roleOpts(c.b), c.userId),
    'decor.embed.preview': c => decorEmbed(embedIn(c.b)).toJSON(),
    'decor.embed.send': async c => {
        const ch = c.guild.channels.cache.get(String(c.b.channelId ?? ''));
        if (!ch || (ch.type !== ChannelType.GuildText && ch.type !== ChannelType.GuildAnnouncement)) throw new Error('채팅 채널을 선택해주세요.');
        const me = c.guild.members.me ?? await c.guild.members.fetchMe();
        if (!ch.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) throw new Error('봇에 그 채널의 보기·메시지 보내기·임베드 권한이 필요해요.');
        await (ch as TextChannel).send({ embeds: [decorEmbed(embedIn(c.b))], allowedMentions: { parse: [] } });
    },
    'decor.template.preview': c => templatePlan(c.guild, String(c.b.templateId || ''), tplOpts(c.b)),
    'decor.template.apply': async c => { const r = await applyTemplate(c.guild, String(c.b.templateId || ''), tplOpts(c.b), c.userId); return { total: r.total }; },
    'decor.template.fresh.preview': c => { const f = freshPlan(c.guild, String(c.b.templateId || ''), tplOpts(c.b)); return { create: f.plan.create, delete: f.delete, kept: f.kept.map(x => x.name), locked: f.locked, moves: f.moves.length, owner: canWipe(c.guild, c.userId) }; },
    'decor.template.fresh.apply': c => freshStart(c.guild, String(c.b.templateId || ''), { ...tplOpts(c.b), confirm: String(c.b.confirm ?? '') }, c.userId),
    'decor.rebuild.text': c => ({ roles: roleListText(c.guild), channels: channelStructureText(c.guild), template: c.b.templateId ? templateStructureText(String(c.b.templateId)) : null, templateRoles: c.b.templateId ? templateRoleText(String(c.b.templateId)) : null }),
    'decor.rebuild.roles.preview': c => roleRebuildPlan(c.guild, { ...roleOpts(c.b), text: text(c.b.text) }),
    'decor.rebuild.roles.apply': c => rebuildRoles(c.guild, { ...roleOpts(c.b), text: text(c.b.text), confirm: String(c.b.confirm ?? '') }, c.userId),
    'decor.rebuild.channels.preview': c => channelRebuildPlan(c.guild, { ...chOpts(c.b), text: text(c.b.text) }),
    'decor.rebuild.channels.apply': c => rebuildChannels(c.guild, { ...chOpts(c.b), text: text(c.b.text), confirm: String(c.b.confirm ?? '') }, c.userId),
    'decor.wipe.preview': c => ({ ...channelWipePlan(c.guild, ids(c.b.keepIds)), owner: canWipe(c.guild, c.userId) }),
    'decor.wipe.apply': c => wipeChannels(c.guild, { keepIds: ids(c.b.keepIds), confirm: String(c.b.confirm ?? '') }, c.userId),
    'decor.pack.preview': c => packPlan(c.guild, packOpts(c.b)),
    'decor.pack.apply': c => applyPack(c.guild, packOpts(c.b), c.userId),
    'decor.undo': c => {
        const w = String(c.b.what || '');
        if (w === 'channels') return undoChannelDecor(c.guild);
        if (w === 'roles') return undoRoleDecor(c.guild);
        if (w === 'template') return undoTemplate(c.guild);
        if (w === 'topics') return undoTopicDecor(c.guild);
        if (w === 'server') return undoServerName(c.guild);
        if (w === 'pack') return undoPack(c.guild);
        throw new Error('되돌릴 작업을 골라 주세요.');
    },
};
