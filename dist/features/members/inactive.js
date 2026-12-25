"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.inactive = exports.store = void 0;
exports.quiet = quiet;
exports.inactiveCard = inactiveCard;
const jsonStore_1 = require("../../utils/jsonStore");
const discord_js_1 = require("discord.js");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const kit_1 = require("../kit");
const DAY = 86400000, GREET = 30, KICK = 20;
exports.store = (0, kit_1.featureStore)('inactive', {
    enabled: kit_1.F.toggle(false, '마지막 활동 기록하기', { hint: '채팅과 음성채널에 들어온 때만 적어요. 글 내용은 저장하지 않아요' }),
    days: kit_1.F.int(60, 14, 365, '이만큼 조용하면 잠수 멤버로 보기', { unit: '일' }),
    exempt: kit_1.F.roles('빼고 볼 역할', { hint: '관리진은 언제나 빼고 봐요' }),
    text: kit_1.F.area('요즘 잘 지내세요? 오랜만에 놀러 와 주세요. 서버에 글을 하나만 남겨도 돼요.', 1000, '안부 글', { min: 1, group: '안부 묻기' }),
    wait: kit_1.F.int(7, 1, 60, '안부를 묻고 기다릴 날', { unit: '일', group: '안부 묻기', hint: '이만큼 지나도 조용한 멤버만 내보낼 수 있어요' }),
}, () => ({ since: 0, seen: {}, asked: {} }), {
    after: (guild, next, before) => { if (next.enabled && !before.enabled) {
        exports.store.update(guild.id, d => { d.since = Date.now(); });
        return `오늘부터 활동을 기록해요. 잠수 멤버는 ${next.days}일 뒤부터 보여요.`;
    } },
});
const last = (d, m) => Math.max(d.seen[m.id] ?? 0, d.since, m.joinedTimestamp ?? 0);
function quiet(guild, now = Date.now()) {
    const s = exports.store.settings(guild.id), d = exports.store.get(guild.id);
    if (!s.enabled || !d.since)
        return [];
    return [...guild.members.cache.values()].filter(m => !m.user.bot && !m.voice?.channelId && !m.roles.cache.some(r => s.exempt.includes(r.id)) && !(0, opsShared_1.isStaff)(m) && now - last(d, m) >= s.days * DAY)
        .map(m => ({ id: m.id, m, at: last(d, m), asked: d.asked[m.id] })).sort((a, b) => a.at - b.at);
}
function seen(guildId, userId) {
    if (!exports.store.settings(guildId).enabled)
        return;
    const d = exports.store.get(guildId), now = Date.now();
    if (now - (d.seen[userId] ?? 0) < 600000 && !d.asked[userId])
        return;
    exports.store.touch(guildId, x => { x.seen[userId] = now; delete x.asked[userId]; });
}
const canKick = (guild, now = Date.now()) => { const w = exports.store.settings(guild.id).wait * DAY; return quiet(guild, now).filter(q => q.asked && now - q.asked >= w); };
async function greet(g) {
    const guild = (0, opsShared_1.managerGuild)(g);
    await (0, kit_1.loadAll)(guild);
    const s = exports.store.settings(guild.id), list = quiet(guild).filter(q => !q.asked), now = Date.now();
    if (!list.length)
        throw new Error('안부를 물을 멤버가 없어요.');
    let ok = 0;
    const some = list.slice(0, GREET);
    for (const q of some) {
        const sent = await q.m.send({ embeds: [(0, kit_1.card)('info', `${guild.name}에서 안부를 전해요`, s.text)], components: (0, dashboardLink_1.withDashboard)([], 'overview', guild.id) }).then(() => true, () => false);
        if (sent)
            ok++;
        exports.store.update(guild.id, d => { d.asked = { ...d.asked, [q.id]: now }; });
    }
    return [`${ok}명에게 안부를 물었어요.`, ...(some.length > ok ? [`${some.length - ok}명은 DM을 막아 둬서 보내지 못했어요.`] : []), ...(list.length > some.length ? [`한 번에 ${GREET}명까지 보내요. ${list.length - some.length}명이 남았어요.`] : [])];
}
async function kick(g, a, only) {
    const guild = (0, opsShared_1.managerGuild)(g);
    (0, opsShared_1.needPerm)(a, discord_js_1.PermissionFlagsBits.KickMembers, '멤버 추방하기', ['kickban']);
    await (0, kit_1.loadAll)(guild);
    const ready = canKick(guild), list = only ? ready.filter(q => q.id === only) : ready;
    if (!list.length)
        throw new Error(`내보낼 멤버가 없어요. 안부를 묻고 ${exports.store.settings(guild.id).wait}일이 지나도 조용한 멤버만 내보낼 수 있어요.`);
    const out = [];
    let fail = 0;
    for (const q of list.slice(0, KICK)) {
        try {
            (0, opsShared_1.checkAbove)(a, q.m);
            await q.m.kick(`오래 활동하지 않음 (처리: ${a.id})`);
            out.push(q.m.displayName);
        }
        catch {
            fail++;
        }
    }
    exports.store.update(guild.id, d => { for (const q of list)
        if (!guild.members.cache.has(q.id)) {
            delete d.asked[q.id];
            delete d.seen[q.id];
        } });
    if (out.length)
        await (0, opsShared_1.logOps)(guild, 'opsSanction', '잠수 멤버를 내보냈어요', [{ name: `${out.length}명`, value: out.join(', ') }, { name: '처리한 사람', value: `<@${a.id}>` }]);
    return [`${out.length}명을 내보냈어요.`, ...(fail ? [`${fail}명은 역할이 높아서 내보내지 못했어요.`] : []), ...(list.length > KICK ? [`한 번에 ${KICK}명까지 내보내요. ${list.length - KICK}명이 남았어요.`] : [])];
}
async function inactiveCard(g) {
    const guild = (0, opsShared_1.managerGuild)(g), s = exports.store.settings(guild.id);
    if (!s.enabled)
        throw new Error('마지막 활동 기록이 꺼져 있어요. 대시보드의 멤버 챙기기 → 잠수 멤버에서 켜 주세요.');
    await (0, kit_1.loadAll)(guild);
    const list = quiet(guild);
    return { embeds: [(0, kit_1.card)('info', `💤 ${s.days}일 넘게 조용한 멤버 ${list.length}명`, list.slice(0, 20).map(q => `• <@${q.id}> · 마지막 활동 ${(0, kit_1.kstText)(q.at)}${q.asked ? ' · 안부를 물었어요' : ''}`).join('\n') || '아직 없어요.')], components: (0, dashboardLink_1.withDashboard)([], 'newcomers', guild.id), allowedMentions: { parse: [] } };
}
exports.inactive = {
    id: 'inactive', store: exports.store,
    on: {
        messageCreate: (m) => { if (m.guild && !m.author?.bot && !m.webhookId)
            seen(m.guild.id, m.author.id); },
        voiceStateUpdate: (a, b) => { if (a.channelId !== b.channelId && b.member && !b.member.user.bot)
            seen(b.guild.id, b.member.id); },
        guildMemberRemove: (m) => { const d = exports.store.get(m.guild.id); if (d.seen[m.id] || d.asked[m.id])
            exports.store.touch(m.guild.id, x => { delete x.seen[m.id]; delete x.asked[m.id]; }); },
    },
    actions: { greet: async (c) => ({ notes: await greet(c.guild) }), kick: async (c) => ({ notes: await kick(c.guild, (0, kit_1.actorOf)(c)) }), one: async (c) => ({ notes: await kick(c.guild, (0, kit_1.actorOf)(c), String(c.b.id ?? '')) }) },
    sections: async (c) => {
        const guild = (0, opsShared_1.managerGuild)(c.guild), s = exports.store.settings(guild.id), d = exports.store.get(guild.id);
        if (s.enabled)
            await (0, kit_1.loadAll)(guild);
        const list = quiet(guild), ready = new Set(canKick(guild).map(q => q.id)), fresh = list.filter(q => !q.asked).length;
        return [
            { kind: 'intro', on: s.enabled, text: '오래 활동하지 않은 멤버를 모아 보고, 안부를 물어요. 안부를 물어도 조용한 멤버는 관리진이 직접 눌러서 내보내요. 저절로 내보내지는 않아요.', commands: ['/운영 잠수'], warn: (0, kit_1.missingPerms)(guild, 'KickMembers') },
            { kind: 'stats', items: [{ label: '조용한 멤버', value: `${list.length}명` }, { label: '안부를 물은 멤버', value: `${list.length - fresh}명` }, { label: '기록을 시작한 날', value: d.since ? (0, kit_1.kstText)(d.since) : '-' }] },
            (0, kit_1.formSection)('설정', exports.store.fields, s, guild, { action: 'inactive.save' }),
            { kind: 'list', title: '조용한 멤버', note: '기록을 시작하기 전 활동은 알 수 없어서, 기록을 시작한 날부터 세요.', empty: s.enabled ? '지금은 없어요.' : '기록을 켜면 여기에 보여요.', buttons: [...(fresh ? [{ label: `안부 묻기 (${Math.min(GREET, fresh)}명)`, action: 'inactive.greet', confirm: `${Math.min(GREET, fresh)}명에게 DM으로 안부를 물을까요?` }] : []), ...(ready.size ? [{ label: `모두 내보내기 (${Math.min(KICK, ready.size)}명)`, action: 'inactive.kick', tone: 'danger', confirm: `안부를 묻고 ${s.wait}일이 지나도 조용한 ${Math.min(KICK, ready.size)}명을 서버에서 내보낼까요? DM을 막아 둬서 안부를 받지 못한 멤버도 있을 수 있어요.` }] : [])], items: list.slice(0, 60).map((q) => ({ title: (0, kit_1.nameOf)(guild, q.id), sub: `마지막 활동 ${(0, kit_1.kstText)(q.at)}`, avatar: (0, kit_1.avatarOf)(guild, q.id), badge: ready.has(q.id) ? '내보낼 수 있어요' : q.asked ? '기다리는 중' : `${Math.floor((Date.now() - q.at) / DAY)}일째`, tone: ready.has(q.id) ? 'off' : 'warn', buttons: ready.has(q.id) ? [{ label: '내보내기', tone: 'danger', action: 'inactive.one', data: { id: q.id }, confirm: `${(0, kit_1.nameOf)(guild, q.id)} 님을 서버에서 내보낼까요?` }] : [] })) },
        ];
    },
};
(0, jsonStore_1.onUserDelete)('최근 활동 시각', (guildId, userId) => {
    const d = exports.store.get(guildId);
    if (!(userId in d.seen) && !(userId in d.asked))
        return false;
    exports.store.update(guildId, x => { delete x.seen[userId]; delete x.asked[userId]; });
    return true;
});
