import { SlashCommandBuilder, type ChatInputCommandInteraction, type Guild, type Message } from 'discord.js';
import { addPoints } from '../../services/fun';
import { managerGuild, textChannelOf } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { dropKey, onUserDelete } from '../../utils/jsonStore';
import { F, actorOf, addOptions, answer, card, eachGuild, featureStore, formSection, kstDay, kstText, loadPeople, minutesLabel, missingPerms, nameOf, needStaff, paused, settingsReply, stamp, type Command, type Feature, type Section } from '../kit';

// bump 알림: DISBOARD에서 /bump를 쓰면 2시간 뒤에 다시 올릴 수 있다고 알려 줘요. bump는 사람이 직접 눌러야 해서(DISBOARD 규칙) 봇이 대신 올리지는 않아요.

export const DISBOARD = '302050872383242240';
const WAIT_MIN = 120, DONE = /bump done|갱신 완료|表示順をアップ/i, LEFT = /(\d{1,3})\s*(?:minutes?|분|分)/i;
interface Data { /** 다음에 올릴 수 있는 시각 */ next: number; /** 알림을 올릴 채널(설정이 비었을 때 쓸, bump한 곳) */ where: string; lastBy: string; lastAt: number; /** 마지막으로 센 DISBOARD 글 */ seen: string; told: boolean; /** 달마다 누가 몇 번 */ months: Record<string, Record<string, number>> }
export const store = featureStore('bump', {
    enabled: F.toggle(false, 'bump 알림 사용', { slash: '켜기' }),
    channelId: F.channel('알림을 올릴 채널', { slash: '채널', hint: '비우면 마지막으로 bump한 채널에 올려요' }),
    roleId: F.role('함께 부를 역할', { slash: '역할', hint: '비우면 아무도 부르지 않아요' }),
    message: F.text('서버를 다시 올릴 시간이에요. /bump를 입력해 주세요!', 200, '알림 글', { min: 1, slash: '글' }),
    points: F.int(0, 0, 100_000, 'bump한 사람에게 줄 포인트', { unit: '포인트', slash: '포인트', hint: '0이면 주지 않아요' }),
    thanks: F.toggle(true, 'bump하면 고맙다고 답하기', { slash: '감사' }),
}, (): Data => ({ next: 0, where: '', lastBy: '', lastAt: 0, seen: '', told: true, months: {} }));
const keepMonths = (m: Data['months']) => Object.fromEntries(Object.entries(m).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12));
/** DISBOARD 글을 읽어요. 올렸으면 done, 아직 못 올리면 남은 분, 상관없는 글이면 null이에요. */
export function readBump(m: Pick<Message, 'embeds' | 'content'>): 'done' | number | null {
    const text = [m.content, ...m.embeds.flatMap(e => [e.title, e.description])].filter(Boolean).join('\n');
    if (DONE.test(text) || m.embeds.some(e => /image-bump/i.test(e.image?.url ?? ''))) return 'done';
    const left = text.match(LEFT), n = left ? Number(left[1]) : 0; return /bump|갱신|up/i.test(text) && n >= 1 && n <= WAIT_MIN ? n : null;
}
function record(guild: Guild, userId: string, channelId: string, seen: string, now: number) {
    const s = store.settings(guild.id), month = kstDay(now).slice(0, 7);
    store.update(guild.id, d => { Object.assign(d, { next: now + WAIT_MIN * 60_000, where: channelId, lastBy: userId, lastAt: now, seen, told: false }); if (userId) { const m = d.months[month] ??= {}; m[userId] = (m[userId] ?? 0) + 1; } d.months = keepMonths(d.months); });
    if (userId && s.points) addPoints(guild.id, userId, s.points, 'DISBOARD bump');
    return s;
}
async function heard(m: Message) {
    if (!m.guild || m.author?.id !== DISBOARD || !store.settings(m.guild.id).enabled || store.get(m.guild.id).seen === m.id) return;
    const r = readBump(m), now = Date.now(), d = store.get(m.guild.id); if (r === null) return;
    // 아직 못 올린다는 답이면 남은 시간에 맞춰 알림만 다시 잡아요.
    if (r !== 'done') { store.update(m.guild.id, x => { Object.assign(x, { next: now + r * 60_000, where: m.channelId, told: false }); }); return; }
    // 수동으로 적은 직후에 DISBOARD 글이 고쳐져 와도 두 번 세지 않아요.
    if (now - d.lastAt < 60_000) return;
    const user = (m as any).interactionMetadata?.user ?? m.interaction?.user, s = record(m.guild, user?.id ?? '', m.channelId, m.id, now);
    if (s.thanks) await (m.channel as any).send({ embeds: [card('ok', '📣 서버를 올렸어요', `${user ? `<@${user.id}> 님, 고마워요. ` : ''}${stamp(now + WAIT_MIN * 60_000)}에 다시 알려 드릴게요.${user && s.points ? `\n**${s.points.toLocaleString('ko-KR')} 포인트**를 드렸어요.` : ''}`)], components: withDashboard([], 'promo', m.guild.id), allowedMentions: { parse: [] } }).catch(() => {});
}
async function remind(guild: Guild, now: number) {
    const s = store.settings(guild.id), d = store.get(guild.id); if (!s.enabled || d.told || !d.next || now < d.next) return;
    store.update(guild.id, x => { x.told = true; });
    const ch = textChannelOf(guild, s.channelId) ?? textChannelOf(guild, d.where), role = s.roleId && guild.roles.cache.has(s.roleId) ? s.roleId : '';
    await ch?.send({ content: role ? `<@&${role}>` : undefined, embeds: [card('info', '⏰ 서버를 올릴 시간이에요', s.message)], components: withDashboard([], 'promo', guild.id), allowedMentions: { parse: [], roles: role ? [role] : [] } }).catch(e => console.error('[bump] 알림을 올리지 못함:', (e as Error)?.message));
}
function manual(guild: Guild, userId: string, channelId: string, now = Date.now()) {
    if (!store.settings(guild.id).enabled) throw new Error('bump 알림을 먼저 켜 주세요.'); const d = store.get(guild.id);
    if (d.next > now) throw new Error(`이미 적혀 있어요. ${minutesLabel(Math.ceil((d.next - now) / 60_000))} 뒤에 다시 올릴 수 있어요.`);
    record(guild, userId, channelId, '', now);
}
function board(guildId: string, month = kstDay().slice(0, 7)) { return Object.entries(store.get(guildId).months[month] ?? {}).sort((a, b) => b[1] - a[1]); }
const nextText = (d: Data, now = Date.now()) => !d.lastAt && !d.next ? '아직 bump한 기록이 없어요.' : d.next > now ? `${stamp(d.next)} 다시 올릴 수 있어요.` : '지금 올릴 수 있어요.';
const data = new SlashCommandBuilder().setName('범프').setDescription('DISBOARD에 서버를 다시 올릴 시간을 알려 줘요').setDMPermission(false)
    .addSubcommand(s => s.setName('상태').setDescription('언제 다시 올릴 수 있는지와 이번 달 순위를 봐요'))
    .addSubcommand(s => s.setName('기록').setDescription('봇이 알아채지 못했을 때 방금 bump했다고 적어요 (관리진)'))
    .addSubcommand(s => addOptions(s.setName('설정').setDescription('알림을 켜고 채널을 정해요 (관리진)'), store.fields));
const command: Command = {
    data,
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        const sub = i.options.getSubcommand(), guild = managerGuild(i.guild!); if (sub !== '상태') needStaff(actorOf(i as any), 'announce'); if (sub === '설정') return settingsReply(i, 'bump', store);
        if (sub === '기록') { manual(guild, i.user.id, i.channelId); return '방금 bump한 것으로 적었어요. 2시간 뒤에 알려 드릴게요.'; }
        const list = board(guild.id).slice(0, 10); return { embeds: [card('info', '📣 bump 알림', `${store.settings(guild.id).enabled ? nextText(store.get(guild.id)) : 'bump 알림이 꺼져 있어요.'}`, [['이번 달에 많이 올린 멤버', list.map(([id, n], k) => `**${k + 1}.** <@${id}> · ${n}번`).join('\n') || '아직 없어요.']])], components: withDashboard([], 'promo', guild.id), allowedMentions: { parse: [] } };
    }),
};
export const bump: Feature = {
    id: 'bump', store, commands: [command],
    on: { messageCreate: (m: Message) => m.author?.id === DISBOARD ? heard(m) : undefined, messageUpdate: (_: Message, m: Message) => m.author?.id === DISBOARD ? heard(m) : undefined },
    tick: (client, now) => paused('bump') ? undefined : eachGuild(store, 'manager', client, g => remind(g, now)),
    actions: { now: c => { manual(managerGuild(c.guild), c.userId, store.get(c.guild.id).where); } },
    sections: async c => {
        const guild = managerGuild(c.guild), s = store.settings(guild.id), d = store.get(guild.id), list = board(guild.id).slice(0, 10), now = Date.now(); await loadPeople(guild, [...list.map(x => x[0]), d.lastBy]);
        return [
            { kind: 'intro', on: s.enabled, text: 'DISBOARD에서 /bump를 쓰면 2시간 뒤에 다시 올릴 수 있다고 알려 드려요.', commands: ['/범프 상태', '/범프 설정'], warn: missingPerms(guild, 'SendMessages', 'EmbedLinks') },
            { kind: 'stats', items: [{ label: '다음 bump', value: !d.next ? '기록 없음' : d.next > now ? `${minutesLabel(Math.ceil((d.next - now) / 60_000))} 뒤` : '지금 가능' }, { label: '마지막으로 올린 사람', value: d.lastBy ? nameOf(guild, d.lastBy) : '-', hint: d.lastAt ? kstText(d.lastAt) : undefined }, { label: '이번 달', value: `${list.reduce((a, x) => a + x[1], 0)}번` }] },
            formSection('설정', store.fields, s, guild, { action: 'bump.save' }),
            { kind: 'note', title: '봇이 알아채지 못했나요?', text: '만준봇이 볼 수 있는 채널에서 /bump를 써야 해요. 놓쳤으면 직접 적을 수 있어요. bump는 DISBOARD 규칙에 따라 사람이 직접 눌러야 해서 봇이 대신 올리지는 않아요.', buttons: s.enabled ? [{ label: '방금 bump했어요', action: 'bump.now', ok: '적었어요' }] : [] },
            { kind: 'bars', title: '이번 달에 많이 올린 멤버', empty: '아직 없어요.', items: list.map(([id, value]) => ({ label: nameOf(guild, id), value, text: `${value}번` })) },
        ] as Section[];
    },
};
onUserDelete('bump 기록', (guildId, userId) => {
    const d = store.get(guildId); if (d.lastBy !== userId && !Object.values(d.months).some(m => m[userId])) return false;
    store.update(guildId, x => { if (x.lastBy === userId) x.lastBy = ''; for (const m of Object.values(x.months)) dropKey(m, userId); }); return true;
});
