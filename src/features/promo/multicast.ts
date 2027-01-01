import { PermissionFlagsBits as P, SlashCommandBuilder, type ChatInputCommandInteraction, type Client, type Guild } from 'discord.js';
import { allGuilds, guildFor } from '../../bots';
import { isStaff, managerGuild, needPermIn, textChannelOf } from '../../services/opsShared';
import { dashboardUrl, withDashboard } from '../../utils/dashboardLink';
import { onUserDelete, shortId } from '../../utils/jsonStore';
import { ensureNoRace } from '../lock';
import { F, actorOf, answer, btn, card, defaults, featureStore, fieldViews, formSection, friendly, kstText, needStaff, readFields, row, settingsReply, type Command, type Feature, type Fields, type Item, type Section } from '../kit';

// 공지 여러 곳에 보내기: 내가 공지를 맡은 서버들에 같은 글을 한 번에 올려요. 받을 채널은 서버마다 따로 정해요.

const HOUR = 3_600_000;
interface Sent { guildId: string; name: string; channelId: string; msgId: string }
interface Post { id: string; title: string; at: number; by: string; sent: Sent[] }
interface Draft { title: string; text: string; color: string; to: string[]; from: string; by: string; at: number }
export const store = featureStore('multicast', { channelId: F.channel('여러 서버 공지를 받을 채널', { slash: '채널', hint: '정하지 않으면 이 서버에는 올리지 않아요' }) }, () => ({ log: [] as Post[] }));
const NEW = { title: F.text('', 200, '제목', { min: 1, ph: '예: 새해 이벤트 안내' }), text: F.area('', 3500, '내용', { min: 1 }), color: F.color('#9DB8FF', '옆줄 색') };
const drafts = new Map<string, Draft>();
const member = async (g: Guild, userId: string) => g.members.cache.get(userId) ?? await g.members.fetch(userId).catch(() => null);
/** 그 서버에서 공지를 맡았고 봇도 글을 쓸 수 있는지 봐요. 안 되면 이유를 돌려줘요. */
async function why(g: Guild, userId: string): Promise<string> {
    const m = await member(g, userId); if (!m || !isStaff(m, 'announce')) return '공지 권한이 없어요'; const ch = textChannelOf(g, store.settings(g.id).channelId); if (!ch) return '받을 채널을 정하지 않았어요';
    try { needPermIn({ id: userId, member: m }, ch, P.SendMessages, '메시지 보내기', ['announce']); } catch { return '그 채널에 글을 쓸 권한이 없어요'; }
    const me = g.members.me; return me && !ch.permissionsFor(me)?.has([P.ViewChannel, P.SendMessages, P.EmbedLinks]) ? '봇이 그 채널에 글을 쓸 수 없어요' : '';
}
/** 내가 공지를 맡은 서버 목록. 맡지 않은 서버는 이름도 보여 주지 않아요. */
export async function targets(client: Client, userId: string): Promise<{ guild: Guild; no: string }[]> {
    const all = await Promise.all(allGuilds(client).map(async x => { const guild = guildFor('manager', x.id, client) ?? x; return guild.available === false ? null : { guild, no: await why(guild, userId) }; }));
    return all.filter((x): x is { guild: Guild; no: string } => !!x && x.no !== '공지 권한이 없어요').sort((a, b) => a.guild.name.localeCompare(b.guild.name, 'ko'));
}
const look = (d: Pick<Draft, 'title' | 'text' | 'color'>) => { const c = card('info', d.title, d.text); c.setColor(parseInt(d.color.slice(1), 16)); return c; };
/** 보내기 전에 미리 봐요. 30분 안에 보내지 않으면 사라져요. */
export async function prepare(guild: Guild, input: any, ids: string[], userId: string) {
    const a = { id: userId, member: await member(guild, userId) }, v = readFields(NEW, input, guild, a, true), ok = (await targets(guild.client, userId)).filter(t => !t.no && ids.includes(t.guild.id)); if (!ok.length) throw new Error('보낼 서버를 하나 이상 골라 주세요. 받을 채널을 정한 서버에만 보낼 수 있어요.');
    for (const [k, d] of drafts) if (Date.now() - d.at > HOUR / 2) drafts.delete(k); const id = shortId(); drafts.set(id, { ...v, to: ok.map(t => t.guild.id), from: guild.id, by: userId, at: Date.now() }); return { id, draft: drafts.get(id)!, names: ok.map(t => t.guild.name) };
}
export async function send(client: Client, from: string, id: unknown, userId: string) {
    const d = drafts.get(String(id)); if (!d || d.by !== userId || d.from !== from || Date.now() - d.at > HOUR / 2) throw new Error('미리 본 지 오래됐거나 이미 보낸 공지예요. 다시 적어 주세요.'); drafts.delete(String(id)); // 두 번 눌러도 한 번만 보내요
    const sent: Sent[] = [], fails: string[] = [];
    for (const gid of d.to) {
        const raw = allGuilds(client).find(g => g.id === gid), g = raw && (guildFor('manager', gid, client) ?? raw); if (!g) { fails.push('봇이 나간 서버가 있어요.'); continue; }
        const no = await why(g, userId); if (no) { fails.push(`${g.name}: ${no}`); continue; } // 미리 본 뒤에 권한이 바뀌었을 수 있어서 다시 봐요
        const ch = textChannelOf(g, store.settings(gid).channelId)!; try { const m = await ch.send({ embeds: [look(d)], allowedMentions: { parse: [] } }); sent.push({ guildId: gid, name: g.name, channelId: ch.id, msgId: m.id }); } catch (e) { fails.push(`${g.name}: ${friendly(e)}`); }
    }
    if (sent.length) store.update(from, x => { x.log = [{ id: shortId(), title: d.title, at: Date.now(), by: userId, sent }, ...x.log].slice(0, 20); }); return { sent, fails };
}
export async function erase(client: Client, from: string, id: unknown, userId: string) {
    return ensureNoRace(`multicast:${from}`, async () => {
        const p = store.get(from).log.find(x => x.id === id && x.by === userId); if (!p) throw new Error('보낸 공지를 찾지 못했어요.'); const left: Sent[] = [];
        for (const s of p.sent) { const raw = allGuilds(client).find(g => g.id === s.guildId), g = raw && (guildFor('manager', s.guildId, client) ?? raw), m = g && await member(g, userId); if (!g) continue; if (!isStaff(m ?? null, 'announce')) { left.push(s); continue; } await textChannelOf(g, s.channelId)?.messages.delete(s.msgId).catch(e => { if ((e as any)?.code !== 10008) left.push(s); }); }
        store.update(from, x => { x.log = left.length ? x.log.map(y => y.id === p.id ? { ...y, sent: left } : y) : x.log.filter(y => y.id !== p.id); }); return { gone: p.sent.length - left.length, left };
    });
}
const notes = (r: Awaited<ReturnType<typeof send>>) => [`${r.sent.length}개 서버에 올렸어요${r.sent.length ? `: ${r.sent.map(s => s.name).join(', ')}` : '.'}`, ...r.fails.map(x => `올리지 못했어요. ${x}`)];
const data = new SlashCommandBuilder().setName('공지보내기').setDescription('내가 공지를 맡은 서버들에 같은 공지를 한 번에 올려요 (관리진)').setDMPermission(false)
    .addSubcommand(s => s.setName('쓰기').setDescription('공지를 쓰고 미리 본 다음 보내요').addStringOption(o => o.setName('제목').setDescription('공지 제목').setRequired(true).setMaxLength(200)).addStringOption(o => o.setName('내용').setDescription('공지 내용. \\n을 적으면 줄이 바뀌어요').setRequired(true).setMaxLength(3500)).addStringOption(o => o.setName('서버').setDescription('비우면 받을 채널을 정한 모든 서버에 보내요').setAutocomplete(true)))
    .addSubcommand(s => s.setName('받을채널').setDescription('이 서버에서 공지를 받을 채널을 정해요').addChannelOption(o => o.setName('채널').setDescription('받을 채널').addChannelTypes(0, 5)));
const command: Command = {
    data,
    autocomplete: async i => { const q = String(i.options.getFocused()); await i.respond((await targets(i.client, i.user.id)).filter(t => !t.no && t.guild.name.includes(q)).slice(0, 25).map(t => ({ name: t.guild.name.slice(0, 100), value: t.guild.id }))); },
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        const guild = managerGuild(i.guild!); needStaff(actorOf(i as any), 'announce'); if (i.options.getSubcommand() === '받을채널') return settingsReply(i, 'multicast', store);
        const one = i.options.getString('서버'), ids = one ? [one] : (await targets(i.client, i.user.id)).map(t => t.guild.id), p = await prepare(guild, { ...defaults(NEW), title: i.options.getString('제목', true), text: i.options.getString('내용', true).replace(/\\n/g, '\n') }, ids, i.user.id);
        return { content: `**${p.names.length}개 서버**에 이렇게 올라가요: ${p.names.join(', ')}`.slice(0, 1900), embeds: [look(p.draft)], components: withDashboard([row(btn(`multicast:go:${p.id}`, `${p.names.length}개 서버에 보내기`, 'green'))], 'promo', guild.id) };
    }),
};
export const multicast: Feature = {
    id: 'multicast', store, commands: [command], isOn: () => null,
    interact: (i, [what, id]) => answer(i, async () => { if (what !== 'go') throw new Error('알 수 없는 버튼이에요.'); needStaff(actorOf(i), 'announce'); return { content: notes(await send(i.client, i.guildId, id, i.user.id)).join('\n').slice(0, 1900), embeds: [], components: [] }; }, { update: true }),
    actions: {
        preview: async c => {
            const g = managerGuild(c.guild), p = await prepare(g, c.b, Object.keys(c.b).filter(k => k.startsWith('to_') && c.b[k] === true).map(k => k.slice(3)), c.userId);
            return { title: '이렇게 올라가요', show: [{ kind: 'note', title: p.draft.title, text: p.draft.text, buttons: [{ label: `${p.names.length}개 서버에 보내기`, action: 'multicast.send', data: { id: p.id }, tone: 'primary', confirm: `${p.names.join(', ')}에 지금 올릴까요?`, ok: '보내기' }] }, { kind: 'list', title: '보낼 서버', empty: '', items: p.names.map(title => ({ title })) }] };
        },
        send: async c => { const r = await send(c.client, c.guild.id, c.b.id, c.userId); return { toast: r.sent.length ? '공지를 보냈어요.' : '보내지 못했어요.', notes: notes(r) }; },
        erase: async c => { const r = await erase(c.client, c.guild.id, c.b.id, c.userId); return { toast: `${r.gone}개 서버에서 지웠어요.`, notes: r.left.map(s => `${s.name}: 지우지 못했어요. 권한을 확인해 주세요.`) }; },
    },
    sections: async c => {
        const guild = managerGuild(c.guild), list = await targets(c.client, c.userId), ok = list.filter(t => !t.no), no = list.filter(t => t.no), pick: Fields = Object.fromEntries(ok.map(t => [`to_${t.guild.id}`, F.toggle(true, t.guild.name, { group: '보낼 서버' })]));
        return [
            { kind: 'intro', text: '내가 공지를 맡은 서버들에 같은 공지를 한 번에 올려요. 서버마다 공지를 받을 채널을 먼저 정해 주세요.', commands: ['/공지보내기 쓰기', '/공지보내기 받을채널'] },
            formSection('이 서버에서 받을 채널', store.fields, store.settings(guild.id), guild, { action: 'multicast.save' }),
            ok.length ? { kind: 'form', title: '공지 쓰기', note: '보내기 전에 어떻게 보이는지 먼저 보여 드려요. 멘션은 알림이 가지 않아요.', action: 'multicast.preview', button: '미리 보기', fields: fieldViews({ ...NEW, ...pick }, { ...defaults(NEW), ...defaults(pick) }, guild) } : { kind: 'note', title: '보낼 수 있는 서버가 없어요', text: '공지를 받을 채널을 정하면 여기에서 공지를 쓸 수 있어요.' },
            ...(no.length ? [{ kind: 'list' as const, title: '아직 보낼 수 없는 서버', empty: '', items: no.map((t): Item => ({ title: t.guild.name, sub: t.no, badge: '준비 안 됨', tone: 'off', buttons: [{ label: '설정하러 가기', href: dashboardUrl('promo', t.guild.id) ?? '' }] })) }] : []),
            { kind: 'list', title: '내가 보낸 공지', note: '보낸 사람에게만 보여요.', empty: '아직 없어요.', items: store.get(guild.id).log.filter(p => p.by === c.userId).map((p): Item => ({ title: p.title, sub: kstText(p.at), text: p.sent.map(s => s.name).join(', '), badge: `${p.sent.length}개 서버`, buttons: [{ label: '모두 지우기', action: 'multicast.erase', data: { id: p.id }, tone: 'danger', confirm: '올린 공지를 모든 서버에서 지울까요?' }] })) },
        ] as Section[];
    },
};
onUserDelete('여러 서버에 보낸 공지 기록', (guildId, userId) => { if (!store.get(guildId).log.some(p => p.by === userId)) return false; store.update(guildId, d => { d.log = d.log.filter(p => p.by !== userId); }); return true; });
