import { ChannelType, PermissionFlagsBits as P, SlashCommandBuilder, type ChatInputCommandInteraction, type Guild, type GuildBasedChannel, type Message } from 'discord.js';
import { guildAccess } from '../../services/dashboardAccess';
import { intIn, logOps, managerGuild, needPerm, textIn, type Actor } from '../../services/opsShared';
import { withDashboard } from '../../utils/dashboardLink';
import { parseDuration } from '../../utils/duration';
import { F, actorOf, addOptions, answer, card, defaults, eachGuild, featureStore, fieldViews, formSection, kstText, minutesLabel, missingPerms, nameOf, settingsReply, stamp, type Command, type Feature, type Section } from '../kit';
import { flash } from '../safety/shared';
import { canSlow, heldBy, hold, release } from '../slowmode';
import { actorName } from './shared';

// 30. 채널 잠금: 채널을 바로 잠그고(관리진만 쓸 수 있어요) 원래 권한으로 되돌려요. 채팅이 너무 빠르면 느린 모드를 잠깐 켜요.

interface Bits { allow: string; deny: string }
interface Saved { id: string; type: number; was: Bits; now: Bits; /** 잠그면서 새로 만든 칸 */ made: boolean }
interface Lock { at: number; by: string; reason: string; until: number; saved: Saved[] }
export const store = featureStore('chlock', {
    enabled: F.toggle(false, '자동 느린 모드 사용', { slash: '사용' }),
    msgs: F.int(15, 5, 100, '메시지가 몇 개 올라오면', { slash: '메시지수', unit: '개' }),
    secs: F.int(10, 3, 120, '몇 초 안에', { slash: '초', unit: '초' }),
    slow: F.int(5, 1, 600, '걸어 둘 느린 모드', { slash: '느린모드', unit: '초' }),
    calm: F.int(10, 1, 240, '몇 분 잠잠하면 풀기', { slash: '풀기', unit: '분' }),
    ignored: F.channels('지켜보지 않을 채널', { max: 50 }),
}, () => ({ locks: {} as Record<string, Lock>, auto: {} as Record<string, number> }), {
    after: async (guild, n, b) => { if (b.enabled && !n.enabled) for (const id of Object.keys(store.get(guild.id).auto)) await calmDown(managerGuild(guild), id); },
});

// ── 잠그기와 풀기 ────────────────────────────────────────
type Room = GuildBasedChannel & { permissionOverwrites: any; send?: (m: any) => Promise<unknown> };
const TALK = P.SendMessages | P.SendMessagesInThreads | P.CreatePublicThreads | P.CreatePrivateThreads, VOICE = [ChannelType.GuildVoice, ChannelType.GuildStageVoice];
const KINDS = [ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum, ...VOICE];
const roomOf = (guild: Guild, id: unknown): Room => { const c = guild.channels.cache.get(String(id ?? '')); if (!c || !KINDS.includes(c.type)) throw new Error('잠글 채널을 골라주세요.'); return c as Room; };
/** 이 채널에서 막을 권한. 음성 채널은 들어오는 것도 막아요. */
const bitsOf = (c: Room) => VOICE.includes(c.type) ? P.SendMessages | P.Connect : TALK;
/** 권한 칸을 한꺼번에 바꿔요. 한 번에 보내서, 중간에 실패해 반만 바뀌는 일이 없어요. */
type Cell = { id: string; type: number; allow: bigint; deny: bigint };
const cells = (c: Room): Cell[] => [...c.permissionOverwrites.cache.values()].map((o: any) => ({ id: o.id, type: o.type, allow: o.allow.bitfield, deny: o.deny.bitfield }));

export async function lock(g: Guild, channelId: unknown, minutes: number, reason: string, actor: Actor): Promise<Room> {
    const guild = managerGuild(g); needPerm(actor, P.ManageChannels, '채널 관리', ['automod']); const c = roomOf(guild, channelId), bits = bitsOf(c);
    if (store.get(guild.id).locks[c.id]) throw new Error('이미 잠근 채널이에요.');
    const me = await guild.members.fetchMe(), managers = guildAccess(guild.id).managerRoleIds;
    const staff = [...guild.roles.cache.values()].filter(r => r.id !== guild.id && !r.managed && !r.permissions.has(P.Administrator) && (managers.includes(r.id) || r.permissions.has(P.ManageMessages) || r.permissions.has(P.ManageChannels) || r.permissions.has(P.ManageGuild))).map(r => r.id);
    const now = cells(c), saved: Saved[] = [];
    const change = (id: string, type: number, fn: (x: Cell) => void) => {
        const had = now.find(x => x.id === id), x = had ?? { id, type, allow: 0n, deny: 0n }, was = { allow: String(x.allow & bits), deny: String(x.deny & bits) }; fn(x);
        const next = { allow: String(x.allow & bits), deny: String(x.deny & bits) }; if (was.allow === next.allow && was.deny === next.deny) return;
        if (!had) now.push(x); saved.push({ id, type, was, now: next, made: !had });
    };
    // 모두를 막고, 따로 허용해 둔 역할·멤버도 거둬요. 관리진과 봇은 계속 쓸 수 있어요.
    change(guild.id, 0, x => { x.allow &= ~bits; x.deny |= bits; });
    for (const x of [...now]) if (x.id !== guild.id && x.id !== me.id && !staff.includes(x.id)) { const m = x.type === 1 ? guild.members.cache.get(x.id) : null; if (!m?.user.bot && !m?.permissions.has(P.ManageMessages)) change(x.id, x.type, y => { y.allow &= ~bits; }); }
    for (const id of staff) change(id, 0, x => { x.allow |= bits; x.deny &= ~bits; });
    if (!me.permissions.has(P.Administrator)) change(me.id, 1, x => { x.allow |= bits; x.deny &= ~bits; });
    const l: Lock = { at: Date.now(), by: actor.id, reason, until: minutes ? Date.now() + minutes * 60_000 : 0, saved };
    put(guild.id, c.id, l); // 잠근 직후에 꺼져도 원래 권한을 알 수 있게 먼저 적어요
    try { await c.permissionOverwrites.set(now, `채널 잠금${reason ? `: ${reason}` : ''} (처리: ${actorName(actor)})`.slice(0, 500)); } catch (e) { put(guild.id, c.id, null); throw e; }
    await c.send?.({ embeds: [card('alarm', '🔒 이 채널을 잠갔어요', [reason && `이유: ${reason}`, l.until ? `${stamp(l.until)}에 저절로 열려요.` : '관리진이 다시 열 때까지 쓸 수 없어요.'].filter(Boolean).join('\n'))] })?.catch(() => {});
    void logOps(guild, 'opsSanction', '🔒 채널 잠금', [{ name: '채널', value: `<#${c.id}>`, inline: true }, { name: '처리자', value: `<@${actor.id}>`, inline: true }, { name: '내용', value: `${reason || '이유 없음'}${minutes ? ` · ${minutesLabel(minutes)}` : ''}` }]);
    return c;
}
const put = (guildId: string, id: string, l: Lock | null) => store.update(guildId, d => { d.locks = { ...d.locks }; if (l) d.locks[id] = l; else delete d.locks[id]; });
/** 우리가 바꾼 칸만 원래대로 돌려요. 그사이 다른 사람이 바꾼 칸은 그대로 둬요. */
export async function unlock(guild: Guild, channelId: string, by?: Actor): Promise<Room> {
    const l = store.get(guild.id).locks[channelId]; if (!l) throw new Error('잠근 채널이 아니에요.');
    const c = roomOf(guild, channelId), bits = bitsOf(c), now = cells(c);
    for (const s of l.saved) {
        const x = now.find(y => y.id === s.id); if (!x || String(x.allow & bits) !== s.now.allow || String(x.deny & bits) !== s.now.deny) continue;
        x.allow = (x.allow & ~bits) | BigInt(s.was.allow); x.deny = (x.deny & ~bits) | BigInt(s.was.deny);
        if (s.made && !x.allow && !x.deny) now.splice(now.indexOf(x), 1);
    }
    await c.permissionOverwrites.set(now.filter(x => x.type === 1 || guild.roles.cache.has(x.id)), by ? `채널 잠금 풀기 (처리: ${actorName(by)})` : '정한 시간이 지나서 채널 잠금 풀기');
    put(guild.id, channelId, null);
    await c.send?.({ embeds: [card('ok', '🔓 채널을 다시 열었어요', '이제 이야기해도 돼요.')] })?.catch(() => {});
    void logOps(guild, 'opsSanction', '🔓 채널 잠금 풀기', [{ name: '채널', value: `<#${c.id}>`, inline: true }, { name: '처리자', value: by ? `<@${by.id}>` : '자동', inline: true }]);
    return c;
}

// ── 자동 느린 모드 ───────────────────────────────────────
const times = new Map<string, number[]>(), resting = new Map<string, number>();
function count(m: Message): Promise<void> | undefined {
    if (!m.guild || !m.author || m.author.bot || m.webhookId || m.system) return undefined;
    const s = store.settings(m.guild.id), c = m.channel as unknown as GuildBasedChannel; if (!s.enabled || !canSlow(c) || s.ignored.includes(c.id) || s.ignored.includes(c.parentId ?? '')) return undefined;
    const now = Date.now(), list = [...(times.get(c.id) ?? []).filter(t => t > now - s.secs * 1000), now].slice(-s.msgs); times.set(c.id, list);
    if (list.length < s.msgs || (resting.get(c.id) ?? 0) > now) return undefined;
    const guild = m.guild, on = heldBy(guild.id, c.id, 'auto') !== undefined;
    store[on ? 'touch' : 'update'](guild.id, d => { d.auto = { ...d.auto, [c.id]: now }; });
    if (on) return undefined;
    times.delete(c.id);
    return hold(c, 'auto', s.slow, '채팅이 너무 빨라서 켠 느린 모드').then(() => flash(c, `💨 채팅이 빨라서 느린 모드를 ${s.slow}초로 켰어요. 잠잠해지면 저절로 풀어요.`), e => {
        resting.set(c.id, now + 600_000); store.update(guild.id, d => { d.auto = { ...d.auto }; delete d.auto[c.id]; }); console.error('자동 느린 모드 실패:', e?.message);
    });
}
async function calmDown(guild: Guild, channelId: string) {
    await release(guild.channels.cache.get(channelId), 'auto', '잠잠해져서 느린 모드 풀기');
    store.update(guild.id, d => { d.auto = { ...d.auto }; delete d.auto[channelId]; });
}
async function tick(guild: Guild, now: number) {
    if (guild.available === false) return;
    const d = store.get(guild.id), s = store.settings(guild.id);
    for (const [id, l] of Object.entries(d.locks)) { if (!guild.channels.cache.has(id)) put(guild.id, id, null); else if (l.until && l.until <= now) await unlock(guild, id).catch(e => console.error('채널 잠금 풀기 실패:', e?.message)); }
    for (const [id, last] of Object.entries(d.auto)) if (!guild.channels.cache.has(id) || now - last >= s.calm * 60_000) await calmDown(guild, id).catch(e => console.error('느린 모드 풀기 실패:', e?.message));
}

// ── 명령어와 화면 ────────────────────────────────────────
const data = new SlashCommandBuilder().setName('채널잠금').setDescription('채널을 바로 잠그거나, 채팅이 빠를 때 느린 모드를 켜요').setDMPermission(false).setDefaultMemberPermissions(P.ManageChannels)
    .addSubcommand(s => s.setName('잠그기').setDescription('관리진만 쓸 수 있게 잠가요').addStringOption(o => o.setName('시간').setDescription('예: 10분, 2시간. 비우면 직접 풀 때까지예요').setMaxLength(20)).addStringOption(o => o.setName('사유').setDescription('채널에 보여 줄 이유').setMaxLength(200)).addChannelOption(o => o.setName('채널').setDescription('비우면 지금 채널').addChannelTypes(...KINDS as any[])))
    .addSubcommand(s => s.setName('풀기').setDescription('원래 권한으로 되돌려요').addChannelOption(o => o.setName('채널').setDescription('비우면 지금 채널').addChannelTypes(...KINDS as any[])))
    .addSubcommand(s => s.setName('목록').setDescription('잠근 채널을 봐요'))
    .addSubcommand(s => addOptions(s.setName('자동').setDescription('채팅이 너무 빠르면 느린 모드를 저절로 켜요'), store.fields));
const command: Command = {
    data,
    execute: (i: ChatInputCommandInteraction) => answer(i, async () => {
        const guild = managerGuild(i.guild!), sub = i.options.getSubcommand(), a = actorOf(i as any), id = sub === '자동' ? '' : i.options.getChannel?.('채널')?.id ?? i.channelId;
        if (sub === '자동') return settingsReply(i, 'chlock', store);
        if (sub === '목록') return { embeds: [card('info', '🔒 잠근 채널', Object.entries(store.get(guild.id).locks).map(([k, l]) => `• <#${k}> · ${l.until ? `${stamp(l.until)}에 열려요` : '직접 풀 때까지'}${l.reason ? ` · ${l.reason}` : ''}`).join('\n') || '지금은 없어요.')], components: withDashboard([], 'sanctions', guild.id) };
        if (sub === '풀기') { needPerm(a, P.ManageChannels, '채널 관리', ['automod']); return `🔓 <#${(await unlock(guild, id, a)).id}> 채널을 다시 열었어요.`; }
        const t = i.options.getString('시간'), ms = t ? parseDuration(t) : 0; if (!Number.isFinite(ms) || (t && ms < 60_000) || ms > 30 * 86_400_000) throw new Error('시간은 1분부터 30일까지, 10분이나 2시간처럼 적어 주세요.');
        const c = await lock(guild, id, Math.round(ms / 60_000), (i.options.getString('사유') ?? '').trim(), a);
        return `🔒 <#${c.id}> 채널을 잠갔어요. ${ms ? `${stamp(Date.now() + ms)}에 저절로 열려요.` : '`/채널잠금 풀기`로 다시 열 수 있어요.'}`;
    }),
};
const NEW = { channelId: F.channel('잠글 채널', { must: true, kind: 'any' }), minutes: F.int(0, 0, 43_200, '몇 분 뒤에 열까요?', { unit: '분', hint: '0이면 직접 열 때까지 잠가요' }), reason: F.text('', 200, '이유', { ph: '채널에 보여 줘요' }) };

export const chlock: Feature = {
    id: 'chlock', store, commands: [command],
    on: { messageCreate: count },
    tick: (client, now) => eachGuild(store, 'manager', client, g => tick(g, now)),
    actions: {
        lock: async c => { await lock(c.guild, c.b.channelId, intIn(c.b.minutes ?? 0, 0, 43_200, '시간'), c.b.reason ? textIn(c.b.reason, 200, '이유', 0) : '', actorOf(c)); },
        unlock: async c => { const a = actorOf(c); needPerm(a, P.ManageChannels, '채널 관리', ['automod']); await unlock(managerGuild(c.guild), String(c.b.channelId ?? ''), a); },
    },
    sections: c => {
        const guild = managerGuild(c.guild), s = store.settings(guild.id), d = store.get(guild.id), name = (id: string) => '#' + (guild.channels.cache.get(id)?.name ?? '지워진 채널'), auto = Object.keys(d.auto);
        return [
            { kind: 'intro', on: s.enabled, text: '채널을 잠그면 관리진만 쓸 수 있고, 풀면 원래 권한 그대로 돌아가요. 채팅이 너무 빠를 때는 느린 모드를 저절로 켰다가 잠잠해지면 풀어요.', commands: ['/채널잠금'], warn: missingPerms(guild, 'ManageChannels', 'ManageRoles') },
            { kind: 'form', title: '채널 잠그기', fields: fieldViews(NEW, defaults(NEW), guild), action: 'chlock.lock', button: '잠그기', ok: '잠갔어요', fresh: true },
            { kind: 'list', title: '잠근 채널', empty: '지금은 없어요.', items: Object.entries(d.locks).map(([id, l]) => ({ title: name(id), sub: `${kstText(l.at)} · 처리: ${nameOf(guild, l.by)}`, text: l.reason, badge: l.until ? `${kstText(l.until)}에 열려요` : '직접 풀 때까지', buttons: [{ label: '다시 열기', action: 'chlock.unlock', data: { channelId: id }, ok: '채널을 다시 열었어요' }] })) },
            { ...formSection('자동 느린 모드', store.fields, s, guild, { action: 'chlock.save' }), note: auto.length ? `지금 켜져 있는 채널: ${auto.map(name).join(', ')}` : '한 채널에 채팅이 너무 빨리 올라오면 켜요. 지금은 켜진 채널이 없어요.' },
        ] as Section[];
    },
};
