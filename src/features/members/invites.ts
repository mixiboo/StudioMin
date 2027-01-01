import { onUserDelete } from '../../utils/jsonStore';
import { SlashCommandBuilder, type ChatInputCommandInteraction, type Guild, type GuildMember } from 'discord.js';
import { managerGuild, textChannelOf } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { F, actorOf, addOptions, answer, avatarOf, card, eachGuild, featureStore, formSection, kstText, loadPeople, missingPerms, nameOf, needStaff, paused, settingsReply, stamp, type Command, type Feature, type Section } from '../kit';
import { inOrder } from '../lock';

// 35. 초대 추적: 디스코드는 누구 초대로 왔는지 알려 주지 않아서, 초대마다 쓴 횟수를 기억해 뒀다가 들어온 순간 늘어난 초대를 찾아요.

/** by: 초대한 사람. ''이면 알 수 없어요. */
interface Join { u: string; by: string; code: string; at: number; /** 만든 지 얼마 안 된 계정 */ young?: boolean; /** 전에 들어온 적이 있어요 */ again?: boolean; left?: number }
export const store = featureStore('invites', {
    enabled: F.toggle(false, '초대 추적 사용', { slash: '켜기' }),
    channelId: F.channel('들어올 때 알릴 채널', { slash: '채널', hint: '비우면 알리지 않고 기록만 해요' }),
    minDays: F.int(3, 0, 90, '이보다 새 계정은 순위에서 빼기', { unit: '일', slash: '최소계정나이', hint: '새 계정을 만들어서 순위를 올리지 못하게 해요' }),
}, () => ({ joins: [] as Join[] }), { after: (guild, next) => { if (next.enabled) return load(managerGuild(guild)).then(ok => ok ? undefined : '초대 목록을 볼 수 없어요. 봇에 서버 관리 권한을 주세요.'); cache.delete(guild.id); } });

interface Inv { by: string; uses: number; max: number }
const cache = new Map<string, { at: number; list: Map<string, Inv> }>();
async function read(guild: Guild): Promise<Map<string, Inv> | null> {
    const l = await guild.invites.fetch().catch(() => null); if (!l) return null;
    return new Map([...l.values()].map(v => [v.code, { by: v.inviterId ?? '', uses: v.uses ?? 0, max: v.maxUses ?? 0 }]));
}
const load = (guild: Guild) => inOrder('invite:' + guild.id, async () => { const list = await read(guild); if (list) cache.set(guild.id, { at: Date.now(), list }); return !!list; });
const tracking = (guildId: string) => store.settings(guildId).enabled && !paused('invites');

/** 방금 쓴 초대를 찾아요. 여럿이 한꺼번에 들어오면 한 명에 하나씩 세요. */
async function used(guild: Guild): Promise<{ code: string; by: string } | null> {
    const old = cache.get(guild.id)?.list, now = await read(guild); if (!now) return null;
    if (!old) { cache.set(guild.id, { at: Date.now(), list: now }); return null; }
    let hit: { code: string; by: string } | null = null; const next = new Map(old);
    for (const [code, v] of now) { const was = old.get(code)?.uses ?? 0; if (!hit && v.uses > was) { hit = { code, by: v.by }; next.set(code, { ...v, uses: was + 1 }); } else next.set(code, { ...v, uses: Math.min(was, v.uses) }); }
    for (const [code, v] of old) if (!now.has(code)) { next.delete(code); if (!hit && v.max && v.uses + 1 >= v.max) hit = { code, by: v.by }; } // 다 쓴 초대는 목록에서 사라져요
    cache.set(guild.id, { at: Date.now(), list: next }); return hit;
}
async function onJoin(m: GuildMember) {
    if (m.user.bot || !tracking(m.guild.id)) return; const guild = m.guild, s = store.settings(guild.id);
    await inOrder('invite:' + guild.id, async () => {
        const hit = await used(guild), vanity = !hit && !!guild.vanityURLCode, by = hit?.by && hit.by !== m.id ? hit.by : '', again = store.get(guild.id).joins.some(j => j.u === m.id);
        const j: Join = { u: m.id, by, code: hit?.code ?? (vanity ? guild.vanityURLCode! : ''), at: Date.now(), ...(Date.now() - m.user.createdTimestamp < s.minDays * 86_400_000 ? { young: true } : {}), ...(again ? { again: true } : {}) };
        store.update(guild.id, d => { d.joins = [j, ...d.joins].slice(0, 5000); });
        const ch = textChannelOf(guild, s.channelId); if (!ch) return; if (by) await loadPeople(guild, [by]);
        await ch.send({ embeds: [card('info', '📨 새 멤버가 들어왔어요', `<@${m.id}> 님이 ${by ? `**${nameOf(guild, by)}** 님의 초대로 왔어요. 지금까지 ${tally(guild.id).get(by)?.n ?? 0}명을 초대했어요.` : vanity ? '서버 전용 주소로 왔어요.' : '들어왔어요. 누구 초대인지는 알 수 없었어요.'}`)], allowedMentions: { parse: [] } }).catch(() => {});
    });
}
interface Tally { n: number; left: number; young: number; again: number }
/** 초대한 사람마다 지금도 있는 사람, 나간 사람, 새 계정, 다시 들어온 사람을 세요. */
export function tally(guildId: string, since = 0, until = Infinity): Map<string, Tally> {
    const out = new Map<string, Tally>();
    for (const j of store.get(guildId).joins) { if (!j.by || j.at < since || j.at > until) continue; const t = out.get(j.by) ?? { n: 0, left: 0, young: 0, again: 0 }; if (j.again) t.again++; else if (j.left) t.left++; else if (j.young) t.young++; else t.n++; out.set(j.by, t); }
    return out;
}
const board = (guildId: string, since = 0) => [...tally(guildId, since)].filter(([, t]) => t.n).sort((a, b) => b[1].n - a[1].n);
const extra = (t?: Tally) => [t?.left && `나간 사람 ${t.left}명`, t?.young && `새 계정 ${t.young}명`, t?.again && `다시 들어온 사람 ${t.again}명`].filter(Boolean).join(' · ');
const howCame = (guild: Guild, j?: Join) => !j ? '들어온 기록이 없어서 알 수 없어요. 초대 추적을 켠 뒤에 들어온 멤버만 볼 수 있어요.' : `${stamp(j.at, 'f')} · ${j.by ? `<@${j.by}> 님의 초대 (${j.code})` : j.code ? `서버 전용 주소 (${j.code})` : '누구 초대인지 알 수 없어요'}`;

const data = new SlashCommandBuilder().setName('초대').setDescription('누구 초대로 왔는지 보고, 초대 순위를 봐요').setDMPermission(false)
    .addSubcommand(s => s.setName('순위').setDescription('초대를 많이 한 멤버를 봐요').addStringOption(o => o.setName('기간').setDescription('비우면 전체').addChoices({ name: '최근 30일', value: '30' }, { name: '전체', value: '0' })))
    .addSubcommand(s => s.setName('내초대').setDescription('내가 초대한 사람이 몇 명인지 봐요'))
    .addSubcommand(s => s.setName('확인').setDescription('이 멤버가 누구 초대로 왔는지 봐요 (관리진)').addUserOption(o => o.setName('멤버').setDescription('찾아볼 멤버').setRequired(true)))
    .addSubcommand(s => addOptions(s.setName('설정').setDescription('초대 추적을 켜고 채널을 정해요 (관리진)'), store.fields));
const command: Command = {
    data,
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        const guild = managerGuild(i.guild!), sub = i.options.getSubcommand(), off = store.settings(guild.id).enabled ? '' : '\n-# 초대 추적이 꺼져 있어서 새로 세지 않아요.';
        if (sub === '설정') { needStaff(actorOf(i as any), 'welcome'); return settingsReply(i, 'invites', store); }
        if (sub === '확인') { needStaff(actorOf(i as any), 'welcome'); const u = i.options.getUser('멤버', true); return { embeds: [card('info', `📨 ${u.username}`, howCame(guild, store.get(guild.id).joins.find(j => j.u === u.id)))], allowedMentions: { parse: [] } }; }
        if (sub === '내초대') { const t = tally(guild.id).get(i.user.id); return { embeds: [card('info', '📨 내 초대', `지금 서버에 있는 사람 **${t?.n ?? 0}명**${extra(t) ? `\n${extra(t)} (세지 않아요)` : ''}${off}`)] }; }
        const days = Number(i.options.getString('기간') ?? 0), list = board(guild.id, days ? Date.now() - days * 86_400_000 : 0).slice(0, 15); await loadPeople(guild, list.map(x => x[0]));
        return { embeds: [card('info', `🏆 초대 순위${days ? ` (최근 ${days}일)` : ''}`, (list.map(([id, t], n) => `**${n + 1}.** ${nameOf(guild, id)} · ${t.n}명`).join('\n') || '아직 기록이 없어요.') + off)], components: withDashboard([], 'newcomers', guild.id) };
    }),
};
export const invites: Feature = {
    id: 'invites', store, commands: [command],
    on: {
        guildMemberAdd: onJoin,
        guildMemberRemove: (m: GuildMember) => { if (store.get(m.guild.id).joins.some(j => j.u === m.id && !j.left)) store.update(m.guild.id, d => { d.joins = d.joins.map(j => j.u === m.id && !j.left ? { ...j, left: Date.now() } : j); }); },
        inviteCreate: (v: any) => { if (v.guild) cache.get(v.guild.id)?.list.set(v.code, { by: v.inviterId ?? '', uses: v.uses ?? 0, max: v.maxUses ?? 0 }); },
    },
    // 놓친 초대가 다음 사람에게 잘못 붙지 않게 10분마다 다시 맞춰요.
    tick: client => eachGuild(store, 'manager', client, async g => { if (tracking(g.id) && (cache.get(g.id)?.at ?? 0) < Date.now() - 600_000) await load(g); }),
    sections: async c => {
        const guild = managerGuild(c.guild), s = store.settings(guild.id), joins = store.get(guild.id).joins, top = board(guild.id).slice(0, 15), recent = joins.slice(0, 40); await loadPeople(guild, [...top.map(x => x[0]), ...recent.flatMap(j => [j.u, j.by])]);
        const t = tally(guild.id);
        return [
            { kind: 'intro', on: s.enabled, text: '새 멤버가 누구 초대로 왔는지 찾아서 기록하고, 초대를 많이 한 멤버의 순위를 보여 줘요. 켠 뒤에 들어온 멤버부터 세요.', commands: ['/초대 순위', '/초대 내초대'], warn: missingPerms(guild, 'ManageGuild') },
            formSection('설정', store.fields, s, guild, { action: 'invites.save' }),
            { kind: 'bars', title: '초대 순위', note: '나간 사람, 새 계정, 다시 들어온 사람은 빼고 세요.', empty: '아직 기록이 없어요.', items: top.map(([id, x]) => ({ label: nameOf(guild, id), value: x.n, text: `${x.n}명${extra(t.get(id)) ? ` (${extra(t.get(id))})` : ''}` })) },
            { kind: 'list', title: '최근에 들어온 멤버', empty: '아직 기록이 없어요.', items: recent.map(j => ({ title: nameOf(guild, j.u), sub: `${kstText(j.at)} · ${j.by ? `${nameOf(guild, j.by)} 님의 초대` : j.code ? '서버 전용 주소' : '누구 초대인지 알 수 없음'}`, avatar: avatarOf(guild, j.u), badge: j.left ? '나갔어요' : j.young ? '새 계정' : j.again ? '다시 들어옴' : '있어요', tone: j.left ? 'off' as const : j.young || j.again ? 'warn' as const : 'ok' as const })) },
        ] as Section[];
    },
};

onUserDelete('초대 기록', (guildId, userId) => {
    if (!store.get(guildId).joins.some(j => j.u === userId || j.by === userId)) return false;
    store.update(guildId, d => { d.joins = d.joins.filter(j => j.u !== userId).map(j => j.by === userId ? { ...j, by: '', code: '' } : j); }); return true;
});
