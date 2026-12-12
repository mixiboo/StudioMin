import { ChannelType, PermissionFlagsBits, type Client, type Guild, type GuildMember, type TextChannel } from 'discord.js';
import {
    applyChannelDecor, applyRoleDecor, applyTemplate, backups, channelPreview, decorCatalog, decorEmbed, decorJob, rolePreview, templatePlan,
    undoChannelDecor, undoRoleDecor, undoTemplate,
} from '../services/serverDecor';

// 웹 대시보드 '서버 꾸미기' 화면. 디스코드 /꾸미기 명령어와 같은 함수를 써요.

type Ctx = { client: Client; guild: Guild; member: GuildMember | null; userId: string; b: any };

const ids = (v: unknown) => Array.isArray(v) ? v.map(String).filter(x => /^\d{5,25}$/.test(x)).slice(0, 500) : undefined;
const str = (v: unknown) => (typeof v === 'string' && v.length <= 40 ? v : undefined);
const chOpts = (b: any) => ({ channelStyle: str(b.channelStyle), categoryStyle: str(b.categoryStyle), categoryIds: ids(b.categoryIds) });
const roleOpts = (b: any) => ({ palette: str(b.palette), nameStyle: str(b.nameStyle), roleIds: ids(b.roleIds) });
const tplOpts = (b: any) => ({ channelStyle: str(b.channelStyle), categoryStyle: str(b.categoryStyle), postRules: b.postRules !== false });
const embedIn = (b: any) => (b && typeof b.embed === 'object' && b.embed ? b.embed : {});

export function decorState(guild: Guild) {
    return { catalog: decorCatalog(), job: decorJob(guild.id), backups: backups(guild.id) };
}

export const decorActions: Record<string, (c: Ctx) => Promise<unknown> | unknown> = {
    'decor.status': c => ({ job: decorJob(c.guild.id), backups: backups(c.guild.id) }),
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
    'decor.undo': c => {
        const w = String(c.b.what || '');
        if (w === 'channels') return undoChannelDecor(c.guild);
        if (w === 'roles') return undoRoleDecor(c.guild);
        if (w === 'template') return undoTemplate(c.guild);
        throw new Error('되돌릴 작업을 골라 주세요.');
    },
};
