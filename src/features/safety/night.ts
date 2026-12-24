import { ChannelType, type Guild, type Message } from 'discord.js';
import { managerGuild, textChannelOf } from '../../services/opsShared';
import { quietDelete } from '../../services/serverLog';
import { F, card, eachGuild, featureStore, formSection, inHours, kstText, missingPerms, nextKst, paused, stamp, type Feature, type Section } from '../kit';
import { canSlow, heldChannels, hold, release } from '../slowmode';
import { contentOf } from './phish';
import { flash, isTrusted, record, recordsOf } from './shared';

// 25. 야간 모드: 관리진이 자는 시간에만 느린 모드와 더 센 검열을 켜고, 아침에 원래대로 돌려요.

interface Data { active: boolean; since: number; deleted: number; force: 'on' | 'off' | null; /** 직접 켜거나 끈 상태가 이때까지 이어져요 */ until: number }
export const store = featureStore('night', {
    enabled: F.toggle(false, '매일 저절로 켜기', { slash: '사용' }),
    start: F.time('01:00', '시작 시각', { slash: '시작', hint: '한국 시각이에요' }),
    end: F.time('08:00', '끝 시각', { slash: '끝' }),
    slow: F.int(10, 0, 3600, '느린 모드', { slash: '느린모드', unit: '초', hint: '한 사람이 이 간격으로만 쓸 수 있어요. 0이면 걸지 않아요' }),
    links: F.toggle(true, '링크와 초대 주소 지우기', { slash: '링크' }),
    images: F.toggle(false, '사진과 파일 지우기', { slash: '사진' }),
    mentions: F.int(3, 0, 20, '한 번에 멘션할 수 있는 수', { slash: '멘션', unit: '명', hint: '이 수만큼 부르면 지워요. 0이면 보지 않아요' }),
    channels: F.channels('야간 모드를 쓸 채널', { hint: '비우면 모든 채팅 채널에 써요(50개까지)', max: 50 }),
    notice: F.channel('시작과 끝을 알릴 채널', { slash: '알림채널' }),
}, (): Data => ({ active: false, since: 0, deleted: 0, force: null, until: 0 }), {
    check: n => { if (n.start === n.end) throw new Error('시작 시각과 끝 시각이 같아요. 다르게 정해 주세요.'); },
    after: async (guild, n, b) => { if (JSON.stringify(n) !== JSON.stringify(b)) return sync(managerGuild(guild), Date.now(), true); },
});
const targets = (guild: Guild) => { const s = store.settings(guild.id); return s.channels.length ? s.channels : [...guild.channels.cache.values()].filter(c => c.type === ChannelType.GuildText).slice(0, 50).map(c => c.id); };
const inside = (guildId: string, m: Message) => { const c = store.settings(guildId).channels; return !c.length || c.includes(m.channelId) || c.includes((m.channel as any)?.parentId); };

function wanted(guildId: string, now: number): boolean {
    const s = store.settings(guildId), d = store.get(guildId);
    return d.force && d.until > now ? d.force === 'on' : s.enabled && inHours(s.start, s.end, now);
}
/** 지금 켜져 있어야 하는지 보고 맞춰요. again이면 이미 켜져 있어도 바뀐 설정을 다시 걸어요. */
async function sync(guild: Guild, now = Date.now(), again = false): Promise<string | undefined> {
    const d = store.get(guild.id), want = wanted(guild.id, now), s = store.settings(guild.id);
    if (d.force && d.until <= now) store.update(guild.id, x => { x.force = null; x.until = 0; });
    if (!want) { if (d.active) await stop(guild); return undefined; }
    if (d.active && !again) return undefined;
    if (!d.active && paused('night')) return undefined;
    if (!d.active) store.update(guild.id, x => { x.active = true; x.since = now; x.deleted = 0; });
    const list = s.slow ? targets(guild).filter(id => canSlow(guild.channels.cache.get(id))) : []; let failed = 0;
    for (const id of heldChannels(guild, 'night')) if (!list.includes(id)) await release(guild.channels.cache.get(id), 'night', '야간 모드').catch(() => { failed++; });
    for (const id of list) await hold(guild.channels.cache.get(id), 'night', s.slow, '야간 모드').catch(() => { failed++; });
    const problem = failed ? `채널 ${failed}개에는 느린 모드를 걸지 못했어요. 봇의 채널 관리 권한을 확인해 주세요.` : undefined;
    if (!d.active) {
        const rules = [s.slow && `채팅은 ${s.slow}초에 한 번만 보낼 수 있어요`, s.links && '링크와 초대 주소는 지워져요', s.images && '사진과 파일은 지워져요', s.mentions && `한 번에 ${s.mentions}명 이상 멘션하면 지워져요`].filter(Boolean).map(x => '• ' + x).join('\n');
        record(guild, 'night', `야간 모드를 켰어요${problem ? ` · ${problem}` : ''}`);
        await textChannelOf(guild, s.notice)?.send({ embeds: [card('blue', '🌙 야간 모드를 시작했어요', `${stamp(ends(guild.id, now), 't')}까지 이렇게 할게요.\n${rules}`)] }).catch(() => {});
    }
    return problem;
}
/** 켜져 있을 때 언제 끝나는지 */
const ends = (guildId: string, now = Date.now()) => { const d = store.get(guildId); return d.force === 'on' && d.until > now ? d.until : nextKst(store.settings(guildId).end, now); };
async function stop(guild: Guild) {
    const d = store.get(guild.id), s = store.settings(guild.id);
    store.update(guild.id, x => { x.active = false; });
    for (const id of heldChannels(guild, 'night')) await release(guild.channels.cache.get(id), 'night', '야간 모드 끝').catch(() => {});
    record(guild, 'night', `야간 모드를 껐어요 · 그동안 지운 메시지 ${d.deleted}개`);
    await textChannelOf(guild, s.notice)?.send({ embeds: [card('warn', '☀️ 야간 모드를 끝냈어요', '느린 모드와 규칙을 원래대로 돌렸어요. 좋은 하루 보내세요.')] }).catch(() => {});
}
/** 지금 켜거나 끄기. 켜면 다음 끝 시각까지, 끄면 다음 시작 시각까지 이어져요. */
export async function force(g: Guild, on: boolean): Promise<string> {
    const guild = managerGuild(g), s = store.settings(guild.id), now = Date.now(), d = store.get(guild.id);
    if (on === d.active) throw new Error(on ? '이미 야간 모드예요.' : '지금은 야간 모드가 아니에요.');
    if (on && paused('night')) throw new Error('지금은 점검 중이라서 켤 수 없어요.');
    store.update(guild.id, x => { x.force = on ? 'on' : 'off'; x.until = nextKst(on ? s.end : s.start, now); });
    const problem = await sync(guild, now);
    return (on ? `🌙 야간 모드를 켰어요. ${stamp(ends(guild.id, now), 't')}에 저절로 꺼져요.` : '☀️ 야간 모드를 껐어요.') + (problem ? `\n${problem}` : '');
}

const LINK = /https?:[\\/]+\S|(?:discord\.gg|discord(?:app)?\.com\/invite)\/\S/i, told = new Map<string, number>();
function check(m: Message): Promise<true> | undefined {
    if (!m.guild || !m.author || m.author.bot || m.webhookId || m.system || !store.get(m.guild.id).active || !inside(m.guild.id, m) || isTrusted(m.member)) return undefined;
    const s = store.settings(m.guild.id), files = m.attachments.size, called = m.mentions.users.size + m.mentions.roles.size + (m.mentions.everyone ? 20 : 0);
    const why = s.links && LINK.test(contentOf(m)) ? '링크는' : s.images && files ? '사진과 파일은' : s.mentions && called >= s.mentions ? `${s.mentions}명 이상 멘션한 글은` : null;
    if (!why) return undefined;
    quietDelete(m.id); const guildId = m.guild.id, key = `${guildId}:${m.author.id}`, now = Date.now();
    return m.delete().then(() => {
        store.update(guildId, d => { d.deleted++; });
        if ((told.get(key) ?? 0) < now - 60_000) { told.set(key, now); void flash(m.channel, `🌙 <@${m.author.id}> 님, 지금은 야간 모드라서 ${why} 올릴 수 없어요. ${stamp(ends(guildId), 't')}에 끝나요.`, m.author.id); }
        if (told.size > 500) told.clear();
        return true as const;
    }, () => true as const);
}

export const night: Feature = {
    id: 'night', store,
    on: { messageCreate: check, messageUpdate: (o: Message, n: Message) => n.content && o?.content !== n.content ? check(n) : undefined },
    tick: (client, now) => eachGuild(store, 'manager', client, g => sync(g, now)),
    actions: { now: async c => { if (typeof c.b.on !== 'boolean') throw new Error('켤지 끌지 골라 주세요.'); return { notes: [(await force(c.guild, c.b.on)).replace(/<t:(\d+):t>/g, (_, t) => kstText(Number(t) * 1000))] }; } },
    sections: c => {
        const s = store.settings(c.guild.id), d = store.get(c.guild.id), off = d.force === 'off' && d.until > Date.now();
        return [
            { kind: 'intro', on: s.enabled, text: `관리진이 자는 시간(${s.start}~${s.end})에만 느린 모드와 더 센 규칙을 켜고, 아침에 원래대로 돌려요. 관리진이 쓴 글은 지우지 않아요.`, commands: ['/보안 야간'], warn: missingPerms(c.guild, 'ManageChannels', 'ManageMessages') },
            { kind: 'note', tone: d.active ? 'warn' : 'ok', title: d.active ? '지금 야간 모드예요' : '지금은 야간 모드가 아니에요', text: d.active ? `${kstText(ends(c.guild.id))}에 저절로 꺼져요. 지금까지 메시지 ${d.deleted}개를 지웠어요.` : off ? `직접 꺼서 ${kstText(d.until)}까지 쉬어요.` : s.enabled ? `${kstText(nextKst(s.start))}에 저절로 켜져요.` : '매일 저절로 켜거나, 필요할 때 바로 켤 수 있어요.', buttons: [d.active ? { label: '지금 끄기', action: 'night.now', data: { on: false }, tone: 'primary' } : { label: '지금 켜기', action: 'night.now', data: { on: true }, tone: 'primary' }] },
            formSection('설정', store.fields, s, c.guild, { action: 'night.save' }),
            { kind: 'list', title: '기록', empty: '아직 켠 적이 없어요.', items: recordsOf(c.guild.id, 'night').slice(0, 10).map(r => ({ title: r.text, sub: kstText(r.at) })) },
        ] as Section[];
    },
};
