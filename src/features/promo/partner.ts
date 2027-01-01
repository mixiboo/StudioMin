import { PermissionFlagsBits as P, SlashCommandBuilder, type ChatInputCommandInteraction, type Guild } from 'discord.js';
import { managerGuild, needPermIn, textChannelOf, type Actor } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { onUserDelete, shortId } from '../../utils/jsonStore';
import { ensureNoRace } from '../lock';
import { F, actorOf, addOptions, answer, card, defaults, eachGuild, featureStore, fieldViews, formSection, kstText, linkRow, missingPerms, needStaff, paused, readFields, readOptions, settingsReply, type Command, type Feature, type Item, type Section } from '../kit';

// 제휴 서버 관리: 제휴한 서버의 홍보 글을 올려 두고, 초대 링크가 끊기면 알려 줘요.

const DAY = 86_400_000, MAX = 50;
interface Mate { id: string; name: string; code: string; text: string; contact: string; channelId: string; msgId: string; at: number; by: string; checked: number; /** 링크가 끊긴 것을 안 때 */ bad?: number; members?: number; serverId?: string }
export const store = featureStore('partner', {
    channelId: F.channel('홍보 글을 올릴 채널', { slash: '채널', hint: '제휴 서버를 더하면 여기에 글을 올려요' }),
    check: F.toggle(true, '날마다 초대 링크 확인하기', { slash: '링크확인', hint: '링크가 끊기면 한 번 알려요' }),
    alertId: F.channel('끊긴 링크를 알릴 채널', { slash: '알림채널', hint: '비우면 관리진만 보는 채널을 만들어요', auto: { name: '운영진-알림', topic: '만준봇이 운영진에게 알려 줄 일을 올려요.', when: s => s.check } }),
}, () => ({ list: [] as Mate[] }));
const NEW = {
    invite: F.text('', 100, '초대 링크', { min: 2, slash: '링크', ph: 'https://discord.gg/...', hint: '끝나지 않는 초대 링크를 받아 주세요' }), text: F.area('', 1500, '홍보 글', { slash: '글', ph: '비우면 서버 이름과 링크만 올려요' }),
    name: F.text('', 60, '서버 이름', { slash: '이름', hint: '비우면 링크에서 가져와요' }), contact: F.text('', 100, '담당자 메모', { slash: '담당자', hint: '관리진만 봐요' }),
};
export const codeOf = (s: string) => { const m = s.trim().match(/^(?:(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/)?([A-Za-z0-9-]{2,32})\/?$/i); if (!m) throw new Error('디스코드 초대 링크를 넣어 주세요. discord.gg/로 시작해요.'); return m[1]; };
/** 링크가 살아 있는지 봐요. 디스코드가 대답하지 않은 것과 끊긴 것을 구분해요. */
async function peek(guild: Guild, code: string): Promise<{ name: string; members?: number; serverId?: string; ends: boolean } | 'gone' | 'unknown'> {
    try { const v = await guild.client.fetchInvite(code) as any; return v.guild ? { name: v.guild.name, members: v.memberCount ?? undefined, serverId: v.guild.id, ends: !!v.expiresTimestamp } : 'gone'; } catch (e) { return (e as any)?.code === 10006 || (e as any)?.status === 404 ? 'gone' : 'unknown'; }
}
const url = (m: Mate) => `https://discord.gg/${m.code}`;
const post = (m: Mate) => ({ embeds: [card('pink', `🤝 ${m.name}`, m.text || '우리 서버와 함께하는 서버예요. 놀러 가 보세요.')], components: linkRow('서버 구경하기', url(m)), allowedMentions: { parse: [] } }) as any;
const find = (guildId: string, id: unknown) => { const m = store.get(guildId).list.find(x => x.id === id); if (!m) throw new Error('제휴 서버를 찾지 못했어요.'); return m; };
const edit = (guildId: string, id: string, p: Partial<Mate>) => store.update(guildId, d => { d.list = d.list.map(m => m.id === id ? { ...m, ...p } : m); return d.list.find(m => m.id === id)!; });
async function see(guild: Guild, raw: string) { const code = codeOf(raw), v = await peek(guild, code); if (v === 'gone') throw new Error('끊긴 초대 링크예요. 새 링크를 받아 주세요.'); if (v === 'unknown') throw new Error('디스코드에서 링크를 확인하지 못했어요. 잠시 뒤 다시 해 주세요.'); if (v.serverId === guild.id) throw new Error('우리 서버의 초대 링크예요. 제휴한 서버의 링크를 넣어 주세요.'); return { code, ...v }; }
export async function add(guild: Guild, input: any, a: Actor) {
    const v = readFields(NEW, input, guild, a, true), ch = textChannelOf(guild, store.settings(guild.id).channelId); if (!ch) throw new Error('홍보 글을 올릴 채널을 먼저 정해 주세요.'); needPermIn(a, ch, P.SendMessages, '메시지 보내기', ['announce']);
    return ensureNoRace(`partner:${guild.id}`, async () => {
        const list = store.get(guild.id).list; if (list.length >= MAX) throw new Error(`제휴 서버는 ${MAX}개까지 넣을 수 있어요.`); const s = await see(guild, v.invite); if (list.some(m => m.code === s.code || (m.serverId && m.serverId === s.serverId))) throw new Error('이미 넣은 서버예요.');
        const m: Mate = { id: shortId(), name: v.name || s.name, code: s.code, text: v.text, contact: v.contact, channelId: ch.id, msgId: '', at: Date.now(), by: a.id, checked: Date.now(), members: s.members, serverId: s.serverId };
        const sent = await ch.send(post(m)).catch(() => { throw new Error('홍보 글을 올리지 못했어요. 봇 권한을 확인해 주세요.'); }); store.update(guild.id, d => { d.list = [{ ...m, msgId: sent.id }, ...d.list]; }); return { name: m.name, notes: s.ends ? ['이 링크는 정해진 때가 되면 끊겨요. 끝나지 않는 링크를 받아 두면 좋아요.'] : [] };
    });
}
async function change(guild: Guild, id: unknown, input: any, a: Actor) {
    const m = find(guild.id, id), v = readFields(NEW, input, guild, a, true), code = codeOf(v.invite), s = code !== m.code || m.bad ? await see(guild, v.invite) : null;
    const n = edit(guild.id, m.id, { text: v.text, contact: v.contact, name: v.name || s?.name || m.name, ...(s ? { code: s.code, members: s.members, serverId: s.serverId, bad: undefined, checked: Date.now() } : {}) }), ch = textChannelOf(guild, m.channelId);
    if (!await ch?.messages.edit(m.msgId, post(n)).then(() => true, () => false)) { const to = textChannelOf(guild, store.settings(guild.id).channelId); if (!to) throw new Error('홍보 글을 올릴 채널을 먼저 정해 주세요.'); const sent = await to.send(post(n)); edit(guild.id, m.id, { msgId: sent.id, channelId: to.id }); return '홍보 글이 지워져 있어서 새로 올렸어요.'; } return '홍보 글을 고쳤어요.';
}
async function drop(guild: Guild, id: unknown) { const m = find(guild.id, id); await textChannelOf(guild, m.channelId)?.messages.delete(m.msgId).catch(() => {}); store.update(guild.id, d => { d.list = d.list.filter(x => x.id !== m.id); }); return m.name; }
async function look(guild: Guild, m: Mate, now = Date.now()): Promise<boolean> {
    const v = await peek(guild, m.code); if (v === 'unknown') return false; if (v !== 'gone') { edit(guild.id, m.id, { checked: now, bad: undefined, members: v.members }); return false; } edit(guild.id, m.id, { checked: now, bad: m.bad ?? now }); return !m.bad;
}
async function daily(guild: Guild, now: number) {
    const s = store.settings(guild.id); if (!s.check) return; const due = store.get(guild.id).list.filter(m => now - m.checked >= DAY).slice(0, 5), broken: Mate[] = []; // 한꺼번에 묻지 않게 다섯 개씩 봐요
    for (const m of due) { store.touch(guild.id, d => { const x = d.list.find(y => y.id === m.id); if (x) x.checked = now; }); if (await look(guild, m, now)) broken.push(m); } if (!broken.length) return;
    await textChannelOf(guild, s.alertId)?.send({ embeds: [card('warn', '🔗 끊긴 제휴 링크가 있어요', `${broken.map(m => `• **${m.name}**${m.contact ? ` · 담당자 ${m.contact}` : ''}`).join('\n')}\n\n새 초대 링크를 받아서 바꿔 주세요.`)], components: withDashboard([], 'promo', guild.id), allowedMentions: { parse: [] } }).catch(() => {});
}
const state = (m: Mate) => m.bad ? '링크 끊김' : '정상';
const data = new SlashCommandBuilder().setName('제휴').setDescription('제휴 서버의 홍보 글과 초대 링크를 관리해요 (관리진)').setDMPermission(false)
    .addSubcommand(s => s.setName('목록').setDescription('제휴 서버와 링크 상태를 봐요')).addSubcommand(s => { s.setName('추가').setDescription('제휴 서버를 더하고 홍보 글을 올려요'); s.addStringOption(o => o.setName('링크').setDescription('초대 링크').setRequired(true).setMaxLength(100)); const { invite, ...rest } = NEW; void invite; return addOptions(s, rest); })
    .addSubcommand(s => s.setName('빼기').setDescription('제휴를 끝내고 홍보 글을 지워요').addStringOption(o => o.setName('서버').setDescription('뺄 서버').setRequired(true).setAutocomplete(true))).addSubcommand(s => addOptions(s.setName('설정').setDescription('올릴 채널과 링크 확인을 정해요'), store.fields));
const command: Command = {
    data,
    autocomplete: async i => { const q = String(i.options.getFocused()); await i.respond(store.get(i.guildId).list.filter(m => m.name.includes(q)).slice(0, 25).map(m => ({ name: m.name, value: m.id }))); },
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        const guild = managerGuild(i.guild!), sub = i.options.getSubcommand(), a = actorOf(i as any); needStaff(a, 'announce'); if (sub === '설정') return settingsReply(i, 'partner', store); if (sub === '빼기') return `${await drop(guild, i.options.getString('서버', true))} 서버와의 제휴를 끝내고 홍보 글을 지웠어요.`;
        if (sub === '추가') { const r = await add(guild, { ...defaults(NEW), ...readOptions(i, NEW) }, a); return [`${r.name} 서버의 홍보 글을 올렸어요.`, ...r.notes].join('\n'); }
        const l = store.get(guild.id).list; return { embeds: [card('info', '🤝 제휴 서버', l.map(m => `${m.bad ? '⚠️' : '•'} [${m.name}](${url(m)})${m.members ? ` · ${m.members.toLocaleString('ko-KR')}명` : ''}${m.bad ? ' · 링크 끊김' : ''}`).join('\n') || '아직 제휴 서버가 없어요.')], components: withDashboard([], 'promo', guild.id) };
    }),
};
export const partner: Feature = {
    id: 'partner', store, commands: [command], isOn: () => null,
    tick: (client, now) => paused('partner') ? undefined : eachGuild(store, 'manager', client, g => daily(g, now)),
    actions: {
        add: async c => { const r = await add(managerGuild(c.guild), c.b, actorOf(c)); return { toast: `${r.name} 서버의 홍보 글을 올렸어요.`, notes: r.notes }; }, change: async c => ({ toast: await change(managerGuild(c.guild), c.b.id, c.b, actorOf(c)) }), drop: async c => ({ toast: `${await drop(managerGuild(c.guild), c.b.id)} 서버를 뺐어요.` }),
        look: async c => { const g = managerGuild(c.guild), m = find(g.id, c.b.id); await look(g, m); return { toast: find(g.id, m.id).bad ? '링크가 끊겼어요.' : '링크가 잘 열려요.' }; },
    },
    sections: c => {
        const guild = managerGuild(c.guild), s = store.settings(guild.id), l = store.get(guild.id).list;
        return [
            { kind: 'intro', text: '제휴한 서버의 홍보 글을 올려 두고, 초대 링크가 끊기면 알려 드려요.', commands: ['/제휴 목록', '/제휴 추가'], warn: [...(s.channelId ? [] : ['홍보 글을 올릴 채널을 먼저 정해 주세요.']), ...missingPerms(guild, 'SendMessages', 'EmbedLinks')] },
            { kind: 'stats', items: [{ label: '제휴 서버', value: `${l.length}개` }, { label: '끊긴 링크', value: `${l.filter(m => m.bad).length}개` }] }, formSection('설정', store.fields, s, guild, { action: 'partner.save' }),
            { kind: 'form', title: '제휴 서버 더하기', note: '더하면 정한 채널에 홍보 글을 바로 올려요.', action: 'partner.add', button: '더하기', fresh: true, fields: fieldViews(NEW, defaults(NEW), guild) },
            { kind: 'list', title: '제휴 서버', empty: '아직 없어요.', items: [...l].sort((a, b) => Number(!!b.bad) - Number(!!a.bad)).map((m): Item => ({ title: m.name, sub: `${m.members ? `멤버 ${m.members.toLocaleString('ko-KR')}명 · ` : ''}${kstText(m.at)}부터${m.contact ? ` · 담당자 ${m.contact}` : ''}`, text: m.text.slice(0, 150), badge: state(m), tone: m.bad ? 'warn' : 'ok', buttons: [{ label: '고치기', action: 'partner.change', data: { id: m.id }, askTitle: m.name, ask: fieldViews(NEW, { invite: url(m), text: m.text, name: m.name, contact: m.contact }, guild) }, { label: '링크 확인', action: 'partner.look', data: { id: m.id } }, { label: '빼기', action: 'partner.drop', data: { id: m.id }, tone: 'danger', confirm: `${m.name} 서버를 빼고 홍보 글을 지울까요?` }] })) },
        ] as Section[];
    },
};
onUserDelete('제휴를 더한 사람 기록', (guildId, userId) => { if (!store.get(guildId).list.some(m => m.by === userId)) return false; store.update(guildId, d => { d.list = d.list.map(m => m.by === userId ? { ...m, by: '' } : m); }); return true; });
