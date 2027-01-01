import { ChannelType, PermissionFlagsBits as P, SlashCommandBuilder, SnowflakeUtil, type ChatInputCommandInteraction, type Guild, type TextChannel } from 'discord.js';
import { managerGuild, needPermIn, textChannelOf, type Actor } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { ensureNoRace } from '../lock';
import { F, actorOf, addOptions, answer, card, eachGuild, featureStore, formSection, kstText, minutesLabel, missingPerms, needStaff, paused, settingsReply, type Command, type Feature, type Item, type Section } from '../kit';

// 조용한 채널 찾기: 오래 글이 없는 채널을 찾아 보관함으로 옮겨요. 지우지 않고 글쓰기만 잠가서 언제든 되돌릴 수 있어요.

const DAY = 86_400_000, BOX = '📦 보관함';
interface Kept { id: string; name: string; parentId: string | null; at: number; by: string; /** 옮기기 전 권한 */ ow: { id: string; type: number; allow: string; deny: string }[] }
export const store = featureStore('quietch', {
    days: F.int(30, 3, 365, '며칠 동안 글이 없으면 조용한 채널로 보기', { unit: '일', slash: '기준' }),
    except: F.channels('찾지 않을 채널', { hint: '규칙이나 공지처럼 원래 조용한 채널을 넣어 주세요' }),
    monthly: F.toggle(false, '한 달에 한 번 알려 주기', { slash: '매달알림' }),
    channelId: F.channel('알림을 올릴 채널', { slash: '채널', hint: '비우면 관리진만 보는 채널을 만들어요', auto: { name: '운영진-알림', topic: '만준봇이 운영진에게 알려 줄 일을 올려요.', when: s => s.monthly } }),
}, () => ({ kept: [] as Kept[], told: 0 }));
const TYPES = [ChannelType.GuildText, ChannelType.GuildAnnouncement];
/** 마지막 글이 올라온 때. 글이 한 번도 없었으면 채널을 만든 때예요. 지워진 글이 마지막이었으면 그 글의 시각이에요. */
export function lastAt(ch: TextChannel): number { const id = ch.lastMessageId ?? ch.id; try { return SnowflakeUtil.timestampFrom(id); } catch { return ch.createdTimestamp ?? Date.now(); } }
export function quiet(guild: Guild, now = Date.now()) {
    const s = store.settings(guild.id), kept = new Set(store.get(guild.id).kept.map(k => k.id)), skip = new Set([...s.except, guild.rulesChannelId, guild.publicUpdatesChannelId, guild.systemChannelId, guild.safetyAlertsChannelId].filter(Boolean));
    return ([...guild.channels.cache.values()].filter(c => TYPES.includes(c.type)) as TextChannel[]).filter(c => !skip.has(c.id) && !kept.has(c.id)).map(ch => ({ ch, at: lastAt(ch), empty: !ch.lastMessageId })).filter(x => now - x.at >= s.days * DAY).sort((a, b) => a.at - b.at);
}
const SHUT = P.SendMessages | P.SendMessagesInThreads | P.CreatePublicThreads | P.CreatePrivateThreads;
async function keep(guild: Guild, id: unknown, a: Actor) {
    const ch = textChannelOf(guild, String(id ?? '')); if (!ch) throw new Error('채널을 찾지 못했어요.'); needPermIn(a, ch, P.ManageChannels, '채널 관리', ['decor']);
    return ensureNoRace(`keep:${ch.id}`, async () => {
        if (store.get(guild.id).kept.some(k => k.id === ch.id)) throw new Error('이미 보관한 채널이에요.'); const fail = () => { throw new Error('채널을 옮기지 못했어요. 봇에 채널 관리와 역할 관리 권한이 있는지 확인해 주세요.'); };
        const ow = [...ch.permissionOverwrites.cache.values()].map(o => ({ id: o.id, type: Number(o.type), allow: String(o.allow.bitfield), deny: String(o.deny.bitfield) })), k: Kept = { id: ch.id, name: ch.name, parentId: ch.parentId, at: Date.now(), by: a.id, ow };
        const count = (c: { id: string }) => guild.channels.cache.filter(x => x.parentId === c.id).size, box = guild.channels.cache.find(c => c.type === ChannelType.GuildCategory && c.name === BOX && count(c) < 50) ?? await guild.channels.create({ name: BOX, type: ChannelType.GuildCategory, reason: '조용한 채널 보관함' }).catch(fail);
        store.update(guild.id, d => { d.kept = [k, ...d.kept].slice(0, 200); });
        try {
            await ch.setParent(box.id, { lockPermissions: false, reason: '조용한 채널 보관' }); const me = guild.members.me!.id, all = ow.some(o => o.id === guild.id) ? ow : [{ id: guild.id, type: 0, allow: '0', deny: '0' }, ...ow];
            await ch.permissionOverwrites.set(all.map(o => o.id === me ? { id: o.id, type: o.type, allow: BigInt(o.allow), deny: BigInt(o.deny) } : { id: o.id, type: o.type, allow: BigInt(o.allow) & ~SHUT, deny: BigInt(o.deny) | SHUT }), '조용한 채널 보관');
        } catch { if (ch.parentId !== k.parentId) await ch.setParent(k.parentId, { lockPermissions: false }).catch(() => {}); store.update(guild.id, d => { d.kept = d.kept.filter(x => x.id !== k.id); }); fail(); } return ch.name;
    });
}
async function back(guild: Guild, id: unknown, a: Actor) {
    const k = store.get(guild.id).kept.find(x => x.id === id), ch = textChannelOf(guild, k?.id); if (!k) throw new Error('보관한 기록을 찾지 못했어요.'); if (!ch) { store.update(guild.id, d => { d.kept = d.kept.filter(x => x.id !== k.id); }); throw new Error('디스코드에서 지워진 채널이라 되돌릴 수 없어요.'); } needPermIn(a, ch, P.ManageChannels, '채널 관리', ['decor']);
    try {
        await ch.permissionOverwrites.set(k.ow.filter(o => o.type === 1 || guild.roles.cache.has(o.id)).map(o => ({ id: o.id, type: o.type, allow: BigInt(o.allow), deny: BigInt(o.deny) })), '보관한 채널 되돌리기'); await ch.setParent(k.parentId && guild.channels.cache.has(k.parentId) ? k.parentId : null, { lockPermissions: false, reason: '보관한 채널 되돌리기' });
    } catch { throw new Error('되돌리지 못했어요. 봇에 채널 관리와 역할 관리 권한이 있는지 확인해 주세요.'); } store.update(guild.id, d => { d.kept = d.kept.filter(x => x.id !== k.id); }); return ch.name;
}
const ago = (at: number, now = Date.now()) => minutesLabel(Math.max(1, Math.floor((now - at) / DAY)) * 1440);
async function monthly(guild: Guild, now: number) {
    const s = store.settings(guild.id), d = store.get(guild.id); if (!s.monthly || now - d.told < 30 * DAY) return; store.update(guild.id, x => { x.told = now; }); const l = quiet(guild, now); if (!l.length) return;
    await textChannelOf(guild, s.channelId)?.send({ embeds: [card('info', '🍃 조용한 채널이 있어요', `${s.days}일 넘게 글이 없는 채널 ${l.length}개예요.\n\n${l.slice(0, 20).map(x => `• <#${x.ch.id}> · ${ago(x.at, now)} 전`).join('\n')}`)], components: withDashboard([], 'tidy', guild.id), allowedMentions: { parse: [] } }).catch(() => {});
}
const data = new SlashCommandBuilder().setName('조용한채널').setDescription('오래 글이 없는 채널을 찾고 보관해요 (관리진)').setDMPermission(false)
    .addSubcommand(s => s.setName('찾기').setDescription('조용한 채널을 봐요'))
    .addSubcommand(s => s.setName('보관').setDescription('보관함으로 옮기고 글쓰기를 잠가요').addChannelOption(o => o.setName('채널').setDescription('보관할 채널').setRequired(true).addChannelTypes(0, 5)))
    .addSubcommand(s => s.setName('되돌리기').setDescription('보관한 채널을 원래 자리로 옮겨요').addChannelOption(o => o.setName('채널').setDescription('되돌릴 채널').setRequired(true).addChannelTypes(0, 5)))
    .addSubcommand(s => addOptions(s.setName('설정').setDescription('며칠을 기준으로 볼지 정해요'), store.fields));
const command: Command = {
    data,
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        const a = actorOf(i as any), sub = i.options.getSubcommand(), guild = managerGuild(i.guild!); needStaff(a, 'decor'); if (sub === '설정') return settingsReply(i, 'quietch', store);
        if (sub === '보관') return `#${await keep(guild, i.options.getChannel('채널', true).id, a)} 채널을 보관함으로 옮겼어요. /조용한채널 되돌리기로 되돌릴 수 있어요.`; if (sub === '되돌리기') return `#${await back(guild, i.options.getChannel('채널', true).id, a)} 채널을 원래대로 되돌렸어요.`;
        const l = quiet(guild), s = store.settings(guild.id); return { embeds: [card('info', '🍃 조용한 채널', l.slice(0, 25).map(x => `• <#${x.ch.id}> · ${x.empty ? '글이 없었어요' : `${ago(x.at)} 전`}`).join('\n') || `${s.days}일 넘게 조용한 채널이 없어요.`)], components: withDashboard([], 'tidy', guild.id) };
    }),
};
export const quietch: Feature = {
    id: 'quietch', store, commands: [command], isOn: () => null,
    on: { channelDelete: (c: { id: string; guild?: Guild }) => { if (c.guild && store.get(c.guild.id).kept.some(k => k.id === c.id)) store.update(c.guild.id, d => { d.kept = d.kept.filter(k => k.id !== c.id); }); } },
    tick: (client, now) => paused('quietch') ? undefined : eachGuild(store, 'manager', client, g => monthly(g, now)),
    actions: {
        keep: async c => ({ toast: `#${await keep(managerGuild(c.guild), c.b.id, actorOf(c))} 채널을 보관함으로 옮겼어요.` }), back: async c => ({ toast: `#${await back(managerGuild(c.guild), c.b.id, actorOf(c))} 채널을 되돌렸어요.` }),
        skip: c => { const s = store.settings(c.guild.id), id = String(c.b.id); if (!c.guild.channels.cache.has(id)) throw new Error('채널을 찾지 못했어요.'); if (s.except.length >= 25) throw new Error('찾지 않을 채널은 25개까지 정할 수 있어요.'); store.patch(c.guild.id, { except: [...new Set([...s.except, id])] }); },
    },
    sections: async c => {
        const guild = managerGuild(c.guild), s = store.settings(guild.id), l = quiet(guild), kept = store.get(guild.id).kept;
        return [
            { kind: 'intro', text: '오래 글이 올라오지 않은 채널을 찾아요. 보관하면 보관함 카테고리로 옮기고 글쓰기만 잠가요. 지난 글은 그대로 남아요.', commands: ['/조용한채널 찾기', '/조용한채널 보관'], warn: missingPerms(guild, 'ManageChannels', 'ManageRoles') },
            { kind: 'list', title: `조용한 채널 ${l.length}개`, empty: `${s.days}일 넘게 조용한 채널이 없어요.`, items: l.slice(0, 60).map((x): Item => ({ title: `#${x.ch.name}`, sub: x.empty ? '글이 한 번도 없었어요' : `마지막 글 ${kstText(x.at)}`, badge: `${ago(x.at)} 조용`, tone: 'warn', buttons: [{ label: '보관하기', action: 'quietch.keep', data: { id: x.ch.id }, confirm: '보관함으로 옮기고 글쓰기를 잠글까요? 나중에 되돌릴 수 있어요.' }, { label: '이 채널은 빼기', action: 'quietch.skip', data: { id: x.ch.id }, ok: '다음부터 찾지 않아요' }, { label: '채널 열기', href: `https://discord.com/channels/${guild.id}/${x.ch.id}` }] })) },
            { kind: 'list', title: '보관한 채널', empty: '아직 없어요.', items: kept.map((k): Item => ({ title: `#${guild.channels.cache.get(k.id)?.name ?? k.name}`, sub: `${kstText(k.at)}에 보관`, badge: '보관 중', tone: 'off', buttons: [{ label: '되돌리기', action: 'quietch.back', data: { id: k.id } }] })) },
            formSection('설정', store.fields, s, guild, { action: 'quietch.save' }),
        ] as Section[];
    },
};
