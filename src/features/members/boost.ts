import { onUserDelete } from '../../utils/jsonStore';
import { MessageType, type Guild, type GuildMember, type Message } from 'discord.js';
import { addPoints } from '../../services/fun';
import { justBoosted } from '../../services/manageTemplates';
import { managerGuild } from '../../services/opsShared';
import { F, avatarOf, card, eachGuild, featureStore, formSection, kstText, loadPeople, nameOf, paused, stamp, type Feature, type Section } from '../kit';

// 38. 부스트 감사: 부스트한 멤버에게 포인트를 선물해요. 채널에 올리는 감사 글은 관리 템플릿이 맡아서, 여기서는 채널에 아무것도 올리지 않아요.

const MONTH = 30 * 86_400_000, TYPES = [MessageType.GuildBoost, MessageType.GuildBoostTier1, MessageType.GuildBoostTier2, MessageType.GuildBoostTier3];
export const store = featureStore('boost', {
    enabled: F.toggle(false, '부스트하면 포인트 선물하기', { slash: '켜기' }),
    points: F.int(1000, 1, 1_000_000, '부스트할 때 선물', { unit: '포인트', slash: '포인트' }),
    monthly: F.int(0, 0, 1_000_000, '부스트를 이어 가면 30일마다 선물', { unit: '포인트', slash: '다달이', hint: '0이면 주지 않아요' }),
    dm: F.toggle(false, '선물을 받았다고 DM으로 알리기', { slash: '알림' }),
}, () => ({ gifts: [] as { u: string; n: number; at: number; again?: boolean }[], next: {} as Record<string, number> }));
/** 부스트하면 주는 포인트. 꺼져 있으면 0이에요(감사 글에서 함께 보여 줄 때 써요). */
export const boostGift = (guildId: string) => { const s = store.settings(guildId); return s.enabled ? s.points : 0; };
const recent = new Map<string, number>();
async function gift(guild: Guild, m: GuildMember, n: number, again: boolean, now: number) {
    addPoints(guild.id, m.id, n, again ? '부스트를 이어 준 선물' : '부스트 감사 선물');
    store.update(guild.id, d => { d.gifts = [{ u: m.id, n, at: now, ...(again ? { again } : {}) }, ...d.gifts].slice(0, 200); d.next = { ...d.next, [m.id]: now + MONTH }; });
    if (store.settings(guild.id).dm) await m.send({ embeds: [card('pink', '💜 부스트해 주셔서 고마워요', `**${guild.name}**에서 **${n.toLocaleString('ko-KR')} 포인트**를 선물로 드렸어요.`)] }).catch(() => {});
}
async function boosted(m: GuildMember) {
    const s = store.settings(m.guild.id), key = `${m.guild.id}:${m.id}`, now = Date.now(); if (!s.enabled || paused('boost')) return;
    // 멤버 변화와 디스코드 안내 글이 함께 와도 한 번만 줘요.
    if (now - (recent.get(key) ?? 0) < 60_000) return; recent.set(key, now); if (recent.size > 500) for (const [k, t] of recent) if (now - t > 60_000) recent.delete(k);
    await gift(m.guild, m, s.points, false, now);
}
export const boost: Feature = {
    id: 'boost', store,
    on: {
        guildMemberUpdate: (a: GuildMember, b: GuildMember) => { if (justBoosted(a, b)) return boosted(b).then(() => {}); },
        messageCreate: (m: Message) => { if (m.guild && m.member && TYPES.includes(m.type)) return boosted(m.member).then(() => {}); },
    },
    tick: (client, now) => paused('boost') ? undefined : eachGuild(store, 'manager', client, async g => {
        const s = store.settings(g.id); if (!s.enabled) return;
        for (const [id, at] of Object.entries(store.get(g.id).next)) {
            if (at > now) continue; const m = await g.members.fetch(id).catch(() => null);
            if (!m?.premiumSinceTimestamp) { store.update(g.id, d => { const { [id]: _, ...rest } = d.next; d.next = rest; }); continue; }
            if (s.monthly) await gift(g, m, s.monthly, true, now); else store.update(g.id, d => { d.next = { ...d.next, [id]: now + MONTH }; });
        }
    }),
    sections: async c => {
        const guild = managerGuild(c.guild), s = store.settings(guild.id), { gifts } = store.get(guild.id), now = [...guild.members.cache.values()].filter(m => m.premiumSinceTimestamp).sort((a, b) => a.premiumSinceTimestamp! - b.premiumSinceTimestamp!); await loadPeople(guild, gifts.slice(0, 40).map(x => x.u));
        return [
            { kind: 'intro', on: s.enabled, text: '서버를 부스트한 멤버에게 포인트를 선물해요. 채널에 올리는 감사 글은 관리 템플릿에서 꾸밀 수 있어요.', commands: ['/운영 부스트'], buttons: [{ label: '감사 글 꾸미기', go: 'mtemplates' }] },
            { kind: 'stats', items: [{ label: '지금 부스트', value: `${guild.premiumSubscriptionCount ?? 0}개` }, { label: '부스트한 멤버', value: `${now.length}명` }, { label: '지금까지 선물', value: `${gifts.reduce((a, x) => a + x.n, 0).toLocaleString('ko-KR')}포인트` }] },
            formSection('선물', store.fields, s, guild, { action: 'boost.save' }),
            { kind: 'list', title: '부스트한 멤버', empty: '지금은 없어요.', items: now.slice(0, 50).map(m => ({ title: m.displayName, sub: `${kstText(m.premiumSinceTimestamp!)}부터`, avatar: avatarOf(guild, m.id) })) },
            { kind: 'table', title: '선물 기록', head: ['언제', '멤버', '포인트', '종류'], rows: gifts.slice(0, 40).map(x => [kstText(x.at), nameOf(guild, x.u), x.n.toLocaleString('ko-KR'), x.again ? '이어서 부스트' : '부스트']), empty: '아직 선물한 적이 없어요.' },
        ] as Section[];
    },
};
/** /운영 부스트 */
export function boostCard(g: Guild) {
    const s = store.settings(g.id), list = [...managerGuild(g).members.cache.values()].filter(m => m.premiumSinceTimestamp);
    return { embeds: [card('pink', `💜 부스트한 멤버 ${list.length}명`, `${list.slice(0, 30).map(m => `• <@${m.id}> · ${stamp(m.premiumSinceTimestamp!, 'D')}부터`).join('\n') || '지금은 없어요.'}\n\n${s.enabled ? `부스트하면 **${s.points.toLocaleString('ko-KR')} 포인트**를 선물해요.` : '포인트 선물은 꺼져 있어요.'}`)], allowedMentions: { parse: [] as never[] } };
}

onUserDelete('부스트 선물 내역', (guildId, userId) => {
    // 다음 선물 날짜(next)는 부스트하는 동안 필요해서 두고, 부스트가 끝나면 저절로 지워져요.
    if (!store.get(guildId).gifts.some(x => x.u === userId)) return false;
    store.update(guildId, d => { d.gifts = d.gifts.filter(x => x.u !== userId); }); return true;
});
