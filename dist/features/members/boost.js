"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.boost = exports.boostGift = exports.store = void 0;
exports.boostCard = boostCard;
const jsonStore_1 = require("../../utils/jsonStore");
const discord_js_1 = require("discord.js");
const fun_1 = require("../../services/fun");
const manageTemplates_1 = require("../../services/manageTemplates");
const opsShared_1 = require("../../services/opsShared");
const kit_1 = require("../kit");
const MONTH = 30 * 86400000, TYPES = [discord_js_1.MessageType.GuildBoost, discord_js_1.MessageType.GuildBoostTier1, discord_js_1.MessageType.GuildBoostTier2, discord_js_1.MessageType.GuildBoostTier3];
exports.store = (0, kit_1.featureStore)('boost', {
    enabled: kit_1.F.toggle(false, '부스트하면 포인트 선물하기', { slash: '켜기' }),
    points: kit_1.F.int(1000, 1, 1000000, '부스트할 때 선물', { unit: '포인트', slash: '포인트' }),
    monthly: kit_1.F.int(0, 0, 1000000, '부스트를 이어 가면 30일마다 선물', { unit: '포인트', slash: '다달이', hint: '0이면 주지 않아요' }),
    dm: kit_1.F.toggle(false, '선물을 받았다고 DM으로 알리기', { slash: '알림' }),
}, () => ({ gifts: [], next: {} }));
const boostGift = (guildId) => { const s = exports.store.settings(guildId); return s.enabled ? s.points : 0; };
exports.boostGift = boostGift;
const recent = new Map();
async function gift(guild, m, n, again, now) {
    (0, fun_1.addPoints)(guild.id, m.id, n, again ? '부스트를 이어 준 선물' : '부스트 감사 선물');
    exports.store.update(guild.id, d => { d.gifts = [{ u: m.id, n, at: now, ...(again ? { again } : {}) }, ...d.gifts].slice(0, 200); d.next = { ...d.next, [m.id]: now + MONTH }; });
    if (exports.store.settings(guild.id).dm)
        await m.send({ embeds: [(0, kit_1.card)('pink', '💜 부스트해 주셔서 고마워요', `**${guild.name}**에서 **${n.toLocaleString('ko-KR')} 포인트**를 선물로 드렸어요.`)] }).catch(() => { });
}
async function boosted(m) {
    const s = exports.store.settings(m.guild.id), key = `${m.guild.id}:${m.id}`, now = Date.now();
    if (!s.enabled || (0, kit_1.paused)('boost'))
        return;
    if (now - (recent.get(key) ?? 0) < 60000)
        return;
    recent.set(key, now);
    if (recent.size > 500)
        for (const [k, t] of recent)
            if (now - t > 60000)
                recent.delete(k);
    await gift(m.guild, m, s.points, false, now);
}
exports.boost = {
    id: 'boost', store: exports.store,
    on: {
        guildMemberUpdate: (a, b) => { if ((0, manageTemplates_1.justBoosted)(a, b))
            return boosted(b).then(() => { }); },
        messageCreate: (m) => { if (m.guild && m.member && TYPES.includes(m.type))
            return boosted(m.member).then(() => { }); },
    },
    tick: (client, now) => (0, kit_1.paused)('boost') ? undefined : (0, kit_1.eachGuild)(exports.store, 'manager', client, async (g) => {
        const s = exports.store.settings(g.id);
        if (!s.enabled)
            return;
        for (const [id, at] of Object.entries(exports.store.get(g.id).next)) {
            if (at > now)
                continue;
            const m = await g.members.fetch(id).catch(() => null);
            if (!m?.premiumSinceTimestamp) {
                exports.store.update(g.id, d => { const { [id]: _, ...rest } = d.next; d.next = rest; });
                continue;
            }
            if (s.monthly)
                await gift(g, m, s.monthly, true, now);
            else
                exports.store.update(g.id, d => { d.next = { ...d.next, [id]: now + MONTH }; });
        }
    }),
    sections: async (c) => {
        const guild = (0, opsShared_1.managerGuild)(c.guild), s = exports.store.settings(guild.id), { gifts } = exports.store.get(guild.id), now = [...guild.members.cache.values()].filter(m => m.premiumSinceTimestamp).sort((a, b) => a.premiumSinceTimestamp - b.premiumSinceTimestamp);
        await (0, kit_1.loadPeople)(guild, gifts.slice(0, 40).map(x => x.u));
        return [
            { kind: 'intro', on: s.enabled, text: '서버를 부스트한 멤버에게 포인트를 선물해요. 채널에 올리는 감사 글은 관리 템플릿에서 꾸밀 수 있어요.', commands: ['/운영 부스트'], buttons: [{ label: '감사 글 꾸미기', go: 'mtemplates' }] },
            { kind: 'stats', items: [{ label: '지금 부스트', value: `${guild.premiumSubscriptionCount ?? 0}개` }, { label: '부스트한 멤버', value: `${now.length}명` }, { label: '지금까지 선물', value: `${gifts.reduce((a, x) => a + x.n, 0).toLocaleString('ko-KR')}포인트` }] },
            (0, kit_1.formSection)('선물', exports.store.fields, s, guild, { action: 'boost.save' }),
            { kind: 'list', title: '부스트한 멤버', empty: '지금은 없어요.', items: now.slice(0, 50).map(m => ({ title: m.displayName, sub: `${(0, kit_1.kstText)(m.premiumSinceTimestamp)}부터`, avatar: (0, kit_1.avatarOf)(guild, m.id) })) },
            { kind: 'table', title: '선물 기록', head: ['언제', '멤버', '포인트', '종류'], rows: gifts.slice(0, 40).map(x => [(0, kit_1.kstText)(x.at), (0, kit_1.nameOf)(guild, x.u), x.n.toLocaleString('ko-KR'), x.again ? '이어서 부스트' : '부스트']), empty: '아직 선물한 적이 없어요.' },
        ];
    },
};
function boostCard(g) {
    const s = exports.store.settings(g.id), list = [...(0, opsShared_1.managerGuild)(g).members.cache.values()].filter(m => m.premiumSinceTimestamp);
    return { embeds: [(0, kit_1.card)('pink', `💜 부스트한 멤버 ${list.length}명`, `${list.slice(0, 30).map(m => `• <@${m.id}> · ${(0, kit_1.stamp)(m.premiumSinceTimestamp, 'D')}부터`).join('\n') || '지금은 없어요.'}\n\n${s.enabled ? `부스트하면 **${s.points.toLocaleString('ko-KR')} 포인트**를 선물해요.` : '포인트 선물은 꺼져 있어요.'}`)], allowedMentions: { parse: [] } };
}
(0, jsonStore_1.onUserDelete)('부스트 선물 내역', (guildId, userId) => {
    if (!exports.store.get(guildId).gifts.some(x => x.u === userId))
        return false;
    exports.store.update(guildId, d => { d.gifts = d.gifts.filter(x => x.u !== userId); });
    return true;
});
