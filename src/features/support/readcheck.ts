import { ActionRowBuilder, PermissionFlagsBits as P, SlashCommandBuilder, type ChatInputCommandInteraction, type Guild, type GuildMember } from 'discord.js';
import { managerGuild, needPermIn, textChannelOf, type Actor } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { shortId, onUserDelete } from '../../utils/jsonStore';
import { F, actorOf, answer, btn, card, defaults, eachGuild, featureStore, fieldViews, kstText, loadAll, modal, nameOf, needStaff, paused, readFields, row, stamp, type Command, type Feature, type Item, type Section } from '../kit';

// 34. 공지 확인 버튼: 공지를 누가 읽었고 누가 아직 안 읽었는지 보여 줘요.

interface Post { id: string; title: string; channelId: string; msgId: string; roleId: string; at: number; by: string; read: Record<string, number>; /** 안 읽은 사람을 부를 때 */ remindAt?: number; nudged?: number }
const NEW = {
    channelId: F.channel('올릴 채널', { must: true }), title: F.text('', 200, '제목', { min: 1 }), text: F.area('', 3500, '내용', { min: 1 }),
    roleId: F.role('읽어야 하는 역할', { hint: '비우면 채널을 볼 수 있는 모두' }), ping: F.toggle(false, '올리면서 이 역할 부르기'), remind: F.int(0, 0, 168, '안 읽은 사람 다시 부르기', { unit: '시간 뒤', hint: '0이면 부르지 않아요' }),
};
type New = { [K in keyof typeof NEW]: (typeof NEW)[K]['def'] };
export const store = featureStore('readcheck', {}, () => ({ posts: [] as Post[] }));
const find = (guildId: string, id: unknown) => { const p = store.get(guildId).posts.find(x => x.id === id); if (!p) throw new Error('공지를 찾지 못했어요. 오래된 공지일 수 있어요.'); return p; };
const buttons = (guildId: string, p: Post) => withDashboard([row(btn(`readcheck:ok:${p.id}`, `읽었어요 ${Object.keys(p.read).length}명`, 'green', { emoji: '✅' }), btn(`readcheck:who:${p.id}`, '누가 읽었나요?', 'gray', { emoji: '👀' }))], 'support', guildId);
/** 읽어야 하는 멤버(봇 빼고). 공지가 올라온 뒤에 들어온 멤버도 넣어요. */
function targets(guild: Guild, p: Post): GuildMember[] {
    const ch = guild.channels.cache.get(p.channelId);
    return [...guild.members.cache.values()].filter(m => !m.user.bot && (p.roleId ? m.roles.cache.has(p.roleId) : !ch || !!(ch as any).permissionsFor(m)?.has(P.ViewChannel)));
}
const unread = (guild: Guild, p: Post) => targets(guild, p).filter(m => !p.read[m.id]);
async function post(g: Guild, n: New, a: Actor): Promise<{ p: Post; notes: string[] }> {
    const guild = managerGuild(g), ch = textChannelOf(guild, n.channelId); if (!ch) throw new Error('올릴 채널을 골라주세요.'); needPermIn(a, ch, P.SendMessages, '메시지 보내기', ['announce']);
    const role = n.roleId ? guild.roles.cache.get(n.roleId) : undefined, can = !a.member || a.member.permissions.has(P.MentionEveryone) || !!role?.mentionable, ping = n.ping && !!role && can;
    const p: Post = { id: shortId(), title: n.title, channelId: ch.id, msgId: '', roleId: n.roleId, at: Date.now(), by: a.id, read: {}, ...(n.remind ? { remindAt: Date.now() + n.remind * 3_600_000 } : {}) };
    // 버튼을 바로 눌러도 찾을 수 있게 먼저 적어 둬요.
    store.update(guild.id, d => { d.posts = [p, ...d.posts].slice(0, 50); });
    try {
        const m = await ch.send({ content: ping ? `<@&${role!.id}>` : undefined, embeds: [card('blue', `📢 ${n.title}`, n.text).setFooter({ text: '읽은 다음 아래 버튼을 눌러 주세요' })], components: buttons(guild.id, p), allowedMentions: { roles: ping ? [role!.id] : [] } });
        store.update(guild.id, d => { d.posts = d.posts.map(x => x.id === p.id ? { ...x, msgId: m.id } : x); });
    } catch (e) { store.update(guild.id, d => { d.posts = d.posts.filter(x => x.id !== p.id); }); throw e; }
    return { p, notes: n.ping && !ping ? [role ? '역할을 부를 권한이 없어서 부르지 않고 올렸어요.' : '읽어야 하는 역할을 고르지 않아서 부르지 않고 올렸어요.'] : [] };
}
async function nudge(g: Guild, id: unknown, auto = false): Promise<string> {
    const guild = managerGuild(g), p = find(guild.id, id), now = Date.now(); if (!auto && now - (p.nudged ?? 0) < 600_000) throw new Error('방금 불렀어요. 10분 뒤에 다시 부를 수 있어요.');
    await loadAll(guild); const ch = textChannelOf(guild, p.channelId), left = unread(guild, p); if (!ch) throw new Error('공지를 올린 채널이 없어졌어요.'); if (!left.length) return '모두 읽었어요.';
    store.update(guild.id, d => { d.posts = d.posts.map(x => x.id === p.id ? { ...x, nudged: now } : x); });
    const ids = left.slice(0, 80).map(m => m.id);
    await ch.send({ content: `📢 아직 읽지 않은 공지가 있어요: [${p.title.slice(0, 80)}](https://discord.com/channels/${guild.id}/${p.channelId}/${p.msgId})\n${ids.map(x => `<@${x}>`).join(' ')}`, allowedMentions: { users: ids } });
    return `${ids.length}명을 불렀어요.${left.length > ids.length ? ` 한 번에 80명까지 부를 수 있어서 ${left.length - ids.length}명이 남았어요.` : ''}`;
}
async function who(g: Guild, id: unknown) {
    const guild = managerGuild(g), p = find(guild.id, id); await loadAll(guild); const read = Object.keys(p.read), left = unread(guild, p), names = (ids: string[]) => ids.slice(0, 40).map(x => `<@${x}>`).join(' ') + (ids.length > 40 ? ` 외 ${ids.length - 40}명` : '');
    return { read, left, embed: card('info', `👀 ${p.title}`, '', [[`읽었어요 ${read.length}명`, names(read)], [`아직 ${left.length}명`, names(left.map(m => m.id))]]) };
}

const data = new SlashCommandBuilder().setName('공지확인').setDescription('누가 읽었는지 알 수 있는 공지를 올려요').setDMPermission(false).setDefaultMemberPermissions(P.ManageGuild)
    .addSubcommand(s => s.setName('올리기').setDescription('읽었어요 버튼이 붙은 공지를 올려요').addChannelOption(o => o.setName('채널').setDescription('비우면 이 채널에 올려요').addChannelTypes(0, 5))
        .addRoleOption(o => o.setName('멘션역할').setDescription('읽어야 하는 역할. 올리면서 불러요')).addIntegerOption(o => o.setName('다시부르기').setDescription('몇 시간 뒤에 안 읽은 사람을 부를까요?').setMinValue(1).setMaxValue(168)))
    .addSubcommand(s => s.setName('현황').setDescription('최근 공지를 몇 명이 읽었는지 봐요'));
const command: Command = {
    data,
    execute: async (i: ChatInputCommandInteraction) => {
        const guild = i.guild!; if (i.options.getSubcommand() === '올리기') return i.showModal(modal(`readcheck:new:${i.options.getChannel('채널')?.id ?? i.channelId}:${i.options.getRole('멘션역할')?.id ?? ''}:${i.options.getInteger('다시부르기') ?? 0}`, '확인이 필요한 공지', [{ id: 'title', label: '제목', max: 200, min: 1 }, { id: 'text', label: '내용', max: 3500, min: 1, para: true }]));
        return answer(i, async () => { const g = managerGuild(guild); await loadAll(g); return { embeds: [card('info', '📢 공지 확인', store.get(guild.id).posts.slice(0, 10).map(p => `• [${p.title.slice(0, 60)}](https://discord.com/channels/${guild.id}/${p.channelId}/${p.msgId}) · ${stamp(p.at)} · 읽음 ${Object.keys(p.read).length}명 · 아직 ${unread(g, p).length}명`).join('\n') || '아직 올린 공지가 없어요.')], components: withDashboard([] as ActionRowBuilder<any>[], 'support', guild.id) }; });
    },
};
export const readcheck: Feature = {
    id: 'readcheck', store, commands: [command], isOn: () => null,
    interact: async (i, [what, id, roleId, hours]) => {
        if (what === 'ok') {
            let had = false;
            await answer(i, () => { had = !!find(i.guildId, id).read[i.user.id]; const p = store.update(i.guildId, (d): Post => { const x = d.posts.find(y => y.id === id)!; x.read[i.user.id] ??= Date.now(); return x; }); return { components: buttons(i.guildId, p) }; }, { update: true });
            if (had) await i.followUp({ content: '이미 확인한 공지예요.', ephemeral: true }); return;
        }
        if (what === 'who') return answer(i, async () => { needStaff(actorOf(i), 'announce'); return { embeds: [(await who(i.guild, id)).embed], components: [row(btn(`readcheck:nudge:${id}`, '안 읽은 사람 부르기', 'blue', { emoji: '🔔' }))] }; });
        if (what === 'nudge') return answer(i, () => { needStaff(actorOf(i), 'announce'); return nudge(i.guild, id); });
        if (what === 'new') return answer(i, async () => { const a = actorOf(i); needStaff(a, 'announce'); const n = readFields(NEW, { channelId: id, title: i.fields.getTextInputValue('title'), text: i.fields.getTextInputValue('text'), roleId, ping: !!roleId, remind: Number(hours) }, i.guild, a, true) as New; const r = await post(i.guild, n, a); return ['공지를 올렸어요.', ...r.notes].join('\n'); });
    },
    tick: (client, now) => paused('readcheck') ? undefined : eachGuild(store, 'manager', client, async g => {
        for (const p of store.get(g.id).posts) if (p.remindAt && p.remindAt <= now) { store.update(g.id, d => { d.posts = d.posts.map(x => x.id === p.id ? { ...x, remindAt: undefined } : x); }); await nudge(g, p.id, true).catch(() => {}); }
    }),
    actions: {
        post: async c => ({ notes: (await post(c.guild, readFields(NEW, c.b, managerGuild(c.guild), actorOf(c), true) as New, actorOf(c))).notes }),
        nudge: async c => ({ toast: await nudge(c.guild, c.b.id) }),
        who: async c => { const p = find(c.guild.id, c.b.id), r = await who(c.guild, p.id), item = (id: string): Item => ({ title: nameOf(c.guild, id), sub: p.read[id] ? kstText(p.read[id]) : undefined }); return { title: p.title, show: [{ kind: 'list', title: `아직 읽지 않은 사람 ${r.left.length}명`, empty: '모두 읽었어요.', items: r.left.slice(0, 200).map(m => item(m.id)) }, { kind: 'list', title: `읽은 사람 ${r.read.length}명`, empty: '아직 없어요.', items: r.read.slice(0, 200).map(item) }] }; },
        remove: c => { const p = find(c.guild.id, c.b.id); store.update(c.guild.id, d => { d.posts = d.posts.filter(x => x.id !== p.id); }); },
    },
    sections: async c => {
        const guild = managerGuild(c.guild), posts = store.get(guild.id).posts; if (posts.length) await loadAll(guild);
        return [
            { kind: 'intro', text: '공지에 "읽었어요" 버튼을 붙여서 누가 읽었고 누가 아직 안 읽었는지 보여 줘요. 안 읽은 사람만 다시 부를 수 있어요.', commands: ['/공지확인'] },
            { kind: 'form', title: '공지 올리기', fields: fieldViews(NEW, defaults(NEW), guild), action: 'readcheck.post', button: '공지 올리기', ok: '공지를 올렸어요', fresh: true },
            { kind: 'list', title: '올린 공지', empty: '아직 올린 공지가 없어요.', items: posts.slice(0, 30).map((p): Item => { const left = unread(guild, p).length, n = Object.keys(p.read).length; return { title: p.title, sub: `${kstText(p.at)} · #${guild.channels.cache.get(p.channelId)?.name ?? '없는 채널'}${p.remindAt ? ` · ${kstText(p.remindAt)}에 다시 불러요` : ''}`, text: `읽음 ${n}명 · 아직 ${left}명`, badge: left ? `${Math.round(n / (n + left) * 100)}%` : '모두 읽음', tone: left ? 'warn' : 'ok', buttons: [{ label: '누가 읽었나요?', action: 'readcheck.who', data: { id: p.id } }, ...(left ? [{ label: '안 읽은 사람 부르기', action: 'readcheck.nudge', data: { id: p.id }, confirm: `아직 읽지 않은 ${Math.min(80, left)}명을 채널에서 부를까요?` }] : []), { label: '목록에서 빼기', action: 'readcheck.remove', data: { id: p.id }, confirm: '목록에서 빼면 확인 기록도 지워져요. 올린 공지는 그대로 있어요.', ok: '뺐어요' }] }; }) },
        ] as Section[];
    },
};

onUserDelete('공지 확인 기록', (guildId, userId) => {
    if (!store.get(guildId).posts.some(p => userId in p.read)) return false;
    store.update(guildId, d => { for (const p of d.posts) delete p.read[userId]; }); return true;
});
