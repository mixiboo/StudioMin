import { SlashCommandBuilder, type ChatInputCommandInteraction, type Guild, type Message } from 'discord.js';
import { guildFor } from '../../bots';
import { addPoints } from '../../services/fun';
import { isStaff, textChannelOf } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { onUserDelete, shortId } from '../../utils/jsonStore';
import { F, actorOf, addOptions, answer, avatarOf, btn, card, eachGuild, featureStore, formSection, kstMinutes, kstText, loadPeople, missingPerms, nameOf, needStaff, paused, row, settingsReply, type Command, type Feature, type Section } from '../kit';

// 깜짝 상자: 아무 때나 채널에 상자가 나타나고, 가장 먼저 연 사람이 포인트를 받아요. 조용할 때는 나오지 않게 할 수 있어요.

const MIN = 60_000, LIFE = 15 * MIN;
interface Box { id: string; channelId: string; msgId: string; points: number; until: number }
interface Data { next: number; boxes: Box[]; log: { at: number; userId: string; points: number }[] }
export const store = featureStore('giftbox', {
    enabled: F.toggle(false, '깜짝 상자 사용', { slash: '켜기' }),
    channels: F.channels('상자가 나올 채널', { max: 10, hint: '여러 곳이면 그때그때 한 곳을 골라요' }),
    perDay: F.int(3, 1, 20, '하루에 나올 상자 수', { slash: '개수' }),
    low: F.int(50, 1, 100_000, '가장 적은 포인트', { slash: '최소' }), high: F.int(200, 1, 100_000, '가장 많은 포인트', { slash: '최대' }),
    from: F.time('12:00', '나오기 시작하는 시각'), to: F.time('23:30', '그만 나오는 시각'),
    busy: F.toggle(true, '30분 안에 대화가 있을 때만 나오기', { slash: '대화있을때만', hint: '아무도 없을 때 혼자 열리지 않게 해요' }),
}, (): Data => ({ next: 0, boxes: [], log: [] }), { check: s => { if (s.enabled && !s.channels.length) throw new Error('상자가 나올 채널을 하나 이상 골라주세요.'); if (s.low > s.high) throw new Error('가장 적은 포인트가 가장 많은 포인트보다 클 수 없어요.'); }, after: (g, s, b) => { if (!s.enabled || !b.enabled || s.perDay !== b.perDay || s.from !== b.from || s.to !== b.to) store.update(g.id, d => { d.next = 0; }); } });
const lastChat = new Map<string, number>();
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const span = (s: { from: string; to: string }) => (mins(s.to) - mins(s.from) + 1440) % 1440 || 1440;
export const open = (s: { from: string; to: string }, now: number) => (kstMinutes(now) - mins(s.from) + 1440) % 1440 < span(s);
/** 다음 상자까지의 시간. 평균은 하루 개수에 맞고, 언제 나올지는 짐작할 수 없게 섞어요. */
const gap = (s: { from: string; to: string; perDay: number }) => Math.round(span(s) * MIN / s.perDay * (0.4 + Math.random() * 1.2));
const memberGuild = (g: Guild) => guildFor('member', g.id, g.client) ?? g;
async function drop(guild: Guild, channelId: string, now = Date.now()) {
    const s = store.settings(guild.id), ch = textChannelOf(guild, channelId); if (!ch) throw new Error('상자를 놓을 채널을 찾지 못했어요.');
    const b: Box = { id: shortId(), channelId, msgId: '', points: s.low + Math.floor(Math.random() * (s.high - s.low + 1)), until: now + LIFE }; store.update(guild.id, d => { d.boxes.push(b); });
    try { const m = await ch.send({ embeds: [card('pink', '🎁 깜짝 상자가 나타났어요', '가장 먼저 여는 사람이 안에 든 포인트를 가져가요.')], components: withDashboard([row(btn(`giftbox:open:${b.id}`, '상자 열기', 'green', { emoji: '🎁' }))], 'together', guild.id) } as any); store.update(guild.id, d => { const x = d.boxes.find(y => y.id === b.id); if (x) x.msgId = m.id; }); }
    catch (e) { store.update(guild.id, d => { d.boxes = d.boxes.filter(x => x.id !== b.id); }); throw e; }
}
function take(guildId: string, id: string, userId: string, now = Date.now()) {
    const b = store.get(guildId).boxes.find(x => x.id === id); if (!b || b.until < now) throw new Error('아쉬워요. 이미 열렸거나 사라진 상자예요.');
    store.update(guildId, d => { d.boxes = d.boxes.filter(x => x.id !== id); d.log = [{ at: now, userId, points: b.points }, ...d.log].slice(0, 50); }); addPoints(guildId, userId, b.points, '깜짝 상자'); return b;
}
async function tick(guild: Guild, now: number) {
    const s = store.settings(guild.id), d = store.get(guild.id), gone = d.boxes.filter(b => b.until < now);
    if (gone.length) { store.update(guild.id, x => { x.boxes = x.boxes.filter(b => b.until >= now); }); for (const b of gone) await textChannelOf(guild, b.channelId)?.messages.edit(b.msgId, { embeds: [card('warn', '🎁 상자가 사라졌어요', '아무도 열지 않아서 사라졌어요. 다음에는 빨리 열어 봐요.')], components: [] }).catch(() => {}); }
    if (!s.enabled) return; if (!d.next) { store.update(guild.id, x => { x.next = now + gap(s); }); return; } if (now < d.next || !open(s, now)) return;
    const list = s.channels.filter(c => textChannelOf(guild, c) && (!s.busy || now - (lastChat.get(c) ?? 0) < 30 * MIN)); if (!list.length) return; // 대화가 시작될 때까지 기다려요
    store.update(guild.id, x => { x.next = now + gap(s); }); await drop(guild, list[Math.floor(Math.random() * list.length)], now);
}
const data = new SlashCommandBuilder().setName('깜짝상자').setDescription('가장 먼저 열면 포인트를 받는 상자가 나타나요').setDMPermission(false)
    .addSubcommand(s => s.setName('기록').setDescription('최근에 누가 열었는지 봐요')).addSubcommand(s => s.setName('놓기').setDescription('이 채널에 지금 상자를 놓아요 (관리진)'))
    .addSubcommand(s => addOptions(s.setName('설정').setDescription('개수와 포인트를 정해요 (관리진)').addChannelOption(o => o.setName('채널').setDescription('상자가 나올 채널 하나').addChannelTypes(0, 5)), store.fields));
const command: Command = {
    data,
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        const sub = i.options.getSubcommand(), guild = memberGuild(i.guild!), log = store.get(guild.id).log.slice(0, 10);
        if (sub === '기록') return { embeds: [card('info', '🎁 깜짝 상자 기록', log.map(x => `<@${x.userId}> · ${x.points.toLocaleString('ko-KR')} 포인트 · <t:${Math.floor(x.at / 1000)}:R>`).join('\n') || '아직 아무도 열지 않았어요.')], components: withDashboard([], 'together', guild.id) };
        needStaff(actorOf(i as any), 'fun'); if (sub === '놓기') { await drop(guild, i.channelId); return '상자를 놓았어요.'; }
        const ch = i.options.getChannel('채널'); if (ch) await store.save(guild, { channels: [ch.id] }, actorOf(i as any)); return settingsReply(i, 'giftbox', store, ch ? [`상자는 <#${ch.id}> 채널에 나와요.`] : []);
    }),
};
export const giftbox: Feature = {
    id: 'giftbox', store, commands: [command],
    on: { messageCreate: (m: Message) => { if (m.guild && !m.author.bot && store.settings(m.guild.id).enabled) lastChat.set(m.channelId, m.createdTimestamp); } },
    interact: (i, [, id]) => answer(i, () => { const b = take(i.guildId, id, i.user.id); return { embeds: [card('ok', '🎁 상자가 열렸어요', `<@${i.user.id}> 님이 가장 먼저 열어서 **${b.points.toLocaleString('ko-KR')} 포인트**를 받았어요.`)], components: [] }; }, { update: true }),
    tick: (client, now) => paused('giftbox') ? undefined : eachGuild(store, 'member', client, g => tick(g, now)),
    actions: { drop: async c => { const g = memberGuild(c.guild), s = store.settings(g.id); if (!s.channels.length) throw new Error('상자가 나올 채널을 먼저 골라 저장해 주세요.'); await drop(g, s.channels[Math.floor(Math.random() * s.channels.length)]); } },
    sections: async c => {
        const s = store.settings(c.guild.id), log = store.get(c.guild.id).log.slice(0, 15), staff = isStaff(c.member, 'fun'); await loadPeople(c.guild, log.map(x => x.userId));
        return [
            { kind: 'intro', on: s.enabled, text: '채널에 갑자기 상자가 나타나요. 가장 먼저 열면 포인트를 받아요.', commands: ['/깜짝상자 기록', '/깜짝상자 놓기'], warn: staff ? missingPerms(c.guild, 'SendMessages', 'EmbedLinks') : [] },
            ...(staff ? [formSection('설정', store.fields, s, c.guild, { action: 'giftbox.save' }), { kind: 'note', title: '지금 하나 놓아 보기', text: '고른 채널 중 한 곳에 상자를 바로 놓아요. 15분 동안 아무도 안 열면 사라져요.', buttons: [{ label: '상자 놓기', action: 'giftbox.drop', ok: '상자를 놓았어요' }] }] : []),
            { kind: 'list', title: '최근에 연 사람', empty: '아직 없어요.', items: log.map(x => ({ title: nameOf(c.guild, x.userId), avatar: avatarOf(c.guild, x.userId), sub: kstText(x.at), badge: `${x.points.toLocaleString('ko-KR')} 포인트`, tone: 'ok' })) },
        ] as Section[];
    },
};
onUserDelete('깜짝 상자 기록', (guildId, userId) => { if (!store.get(guildId).log.some(x => x.userId === userId)) return false; store.update(guildId, d => { d.log = d.log.filter(x => x.userId !== userId); }); return true; });
