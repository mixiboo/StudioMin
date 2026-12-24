"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.night = exports.store = void 0;
exports.force = force;
const discord_js_1 = require("discord.js");
const opsShared_1 = require("../../services/opsShared");
const serverLog_1 = require("../../services/serverLog");
const kit_1 = require("../kit");
const slowmode_1 = require("../slowmode");
const phish_1 = require("./phish");
const shared_1 = require("./shared");
exports.store = (0, kit_1.featureStore)('night', {
    enabled: kit_1.F.toggle(false, '매일 저절로 켜기', { slash: '사용' }),
    start: kit_1.F.time('01:00', '시작 시각', { slash: '시작', hint: '한국 시각이에요' }),
    end: kit_1.F.time('08:00', '끝 시각', { slash: '끝' }),
    slow: kit_1.F.int(10, 0, 3600, '느린 모드', { slash: '느린모드', unit: '초', hint: '한 사람이 이 간격으로만 쓸 수 있어요. 0이면 걸지 않아요' }),
    links: kit_1.F.toggle(true, '링크와 초대 주소 지우기', { slash: '링크' }),
    images: kit_1.F.toggle(false, '사진과 파일 지우기', { slash: '사진' }),
    mentions: kit_1.F.int(3, 0, 20, '한 번에 멘션할 수 있는 수', { slash: '멘션', unit: '명', hint: '이 수만큼 부르면 지워요. 0이면 보지 않아요' }),
    channels: kit_1.F.channels('야간 모드를 쓸 채널', { hint: '비우면 모든 채팅 채널에 써요(50개까지)', max: 50 }),
    notice: kit_1.F.channel('시작과 끝을 알릴 채널', { slash: '알림채널' }),
}, () => ({ active: false, since: 0, deleted: 0, force: null, until: 0 }), {
    check: n => { if (n.start === n.end)
        throw new Error('시작 시각과 끝 시각이 같아요. 다르게 정해 주세요.'); },
    after: async (guild, n, b) => { if (JSON.stringify(n) !== JSON.stringify(b))
        return sync((0, opsShared_1.managerGuild)(guild), Date.now(), true); },
});
const targets = (guild) => { const s = exports.store.settings(guild.id); return s.channels.length ? s.channels : [...guild.channels.cache.values()].filter(c => c.type === discord_js_1.ChannelType.GuildText).slice(0, 50).map(c => c.id); };
const inside = (guildId, m) => { const c = exports.store.settings(guildId).channels; return !c.length || c.includes(m.channelId) || c.includes(m.channel?.parentId); };
function wanted(guildId, now) {
    const s = exports.store.settings(guildId), d = exports.store.get(guildId);
    return d.force && d.until > now ? d.force === 'on' : s.enabled && (0, kit_1.inHours)(s.start, s.end, now);
}
async function sync(guild, now = Date.now(), again = false) {
    const d = exports.store.get(guild.id), want = wanted(guild.id, now), s = exports.store.settings(guild.id);
    if (d.force && d.until <= now)
        exports.store.update(guild.id, x => { x.force = null; x.until = 0; });
    if (!want) {
        if (d.active)
            await stop(guild);
        return undefined;
    }
    if (d.active && !again)
        return undefined;
    if (!d.active && (0, kit_1.paused)('night'))
        return undefined;
    if (!d.active)
        exports.store.update(guild.id, x => { x.active = true; x.since = now; x.deleted = 0; });
    const list = s.slow ? targets(guild).filter(id => (0, slowmode_1.canSlow)(guild.channels.cache.get(id))) : [];
    let failed = 0;
    for (const id of (0, slowmode_1.heldChannels)(guild, 'night'))
        if (!list.includes(id))
            await (0, slowmode_1.release)(guild.channels.cache.get(id), 'night', '야간 모드').catch(() => { failed++; });
    for (const id of list)
        await (0, slowmode_1.hold)(guild.channels.cache.get(id), 'night', s.slow, '야간 모드').catch(() => { failed++; });
    const problem = failed ? `채널 ${failed}개에는 느린 모드를 걸지 못했어요. 봇의 채널 관리 권한을 확인해 주세요.` : undefined;
    if (!d.active) {
        const rules = [s.slow && `채팅은 ${s.slow}초에 한 번만 보낼 수 있어요`, s.links && '링크와 초대 주소는 지워져요', s.images && '사진과 파일은 지워져요', s.mentions && `한 번에 ${s.mentions}명 이상 멘션하면 지워져요`].filter(Boolean).map(x => '• ' + x).join('\n');
        (0, shared_1.record)(guild, 'night', `야간 모드를 켰어요${problem ? ` · ${problem}` : ''}`);
        await (0, opsShared_1.textChannelOf)(guild, s.notice)?.send({ embeds: [(0, kit_1.card)('blue', '🌙 야간 모드를 시작했어요', `${(0, kit_1.stamp)(ends(guild.id, now), 't')}까지 이렇게 할게요.\n${rules}`)] }).catch(() => { });
    }
    return problem;
}
const ends = (guildId, now = Date.now()) => { const d = exports.store.get(guildId); return d.force === 'on' && d.until > now ? d.until : (0, kit_1.nextKst)(exports.store.settings(guildId).end, now); };
async function stop(guild) {
    const d = exports.store.get(guild.id), s = exports.store.settings(guild.id);
    exports.store.update(guild.id, x => { x.active = false; });
    for (const id of (0, slowmode_1.heldChannels)(guild, 'night'))
        await (0, slowmode_1.release)(guild.channels.cache.get(id), 'night', '야간 모드 끝').catch(() => { });
    (0, shared_1.record)(guild, 'night', `야간 모드를 껐어요 · 그동안 지운 메시지 ${d.deleted}개`);
    await (0, opsShared_1.textChannelOf)(guild, s.notice)?.send({ embeds: [(0, kit_1.card)('warn', '☀️ 야간 모드를 끝냈어요', '느린 모드와 규칙을 원래대로 돌렸어요. 좋은 하루 보내세요.')] }).catch(() => { });
}
async function force(g, on) {
    const guild = (0, opsShared_1.managerGuild)(g), s = exports.store.settings(guild.id), now = Date.now(), d = exports.store.get(guild.id);
    if (on === d.active)
        throw new Error(on ? '이미 야간 모드예요.' : '지금은 야간 모드가 아니에요.');
    if (on && (0, kit_1.paused)('night'))
        throw new Error('지금은 점검 중이라서 켤 수 없어요.');
    exports.store.update(guild.id, x => { x.force = on ? 'on' : 'off'; x.until = (0, kit_1.nextKst)(on ? s.end : s.start, now); });
    const problem = await sync(guild, now);
    return (on ? `🌙 야간 모드를 켰어요. ${(0, kit_1.stamp)(ends(guild.id, now), 't')}에 저절로 꺼져요.` : '☀️ 야간 모드를 껐어요.') + (problem ? `\n${problem}` : '');
}
const LINK = /https?:[\\/]+\S|(?:discord\.gg|discord(?:app)?\.com\/invite)\/\S/i, told = new Map();
function check(m) {
    if (!m.guild || !m.author || m.author.bot || m.webhookId || m.system || !exports.store.get(m.guild.id).active || !inside(m.guild.id, m) || (0, shared_1.isTrusted)(m.member))
        return undefined;
    const s = exports.store.settings(m.guild.id), files = m.attachments.size, called = m.mentions.users.size + m.mentions.roles.size + (m.mentions.everyone ? 20 : 0);
    const why = s.links && LINK.test((0, phish_1.contentOf)(m)) ? '링크는' : s.images && files ? '사진과 파일은' : s.mentions && called >= s.mentions ? `${s.mentions}명 이상 멘션한 글은` : null;
    if (!why)
        return undefined;
    (0, serverLog_1.quietDelete)(m.id);
    const guildId = m.guild.id, key = `${guildId}:${m.author.id}`, now = Date.now();
    return m.delete().then(() => {
        exports.store.update(guildId, d => { d.deleted++; });
        if ((told.get(key) ?? 0) < now - 60000) {
            told.set(key, now);
            void (0, shared_1.flash)(m.channel, `🌙 <@${m.author.id}> 님, 지금은 야간 모드라서 ${why} 올릴 수 없어요. ${(0, kit_1.stamp)(ends(guildId), 't')}에 끝나요.`, m.author.id);
        }
        if (told.size > 500)
            told.clear();
        return true;
    }, () => true);
}
exports.night = {
    id: 'night', store: exports.store,
    on: { messageCreate: check, messageUpdate: (o, n) => n.content && o?.content !== n.content ? check(n) : undefined },
    tick: (client, now) => (0, kit_1.eachGuild)(exports.store, 'manager', client, g => sync(g, now)),
    actions: { now: async (c) => { if (typeof c.b.on !== 'boolean')
            throw new Error('켤지 끌지 골라 주세요.'); return { notes: [(await force(c.guild, c.b.on)).replace(/<t:(\d+):t>/g, (_, t) => (0, kit_1.kstText)(Number(t) * 1000))] }; } },
    sections: c => {
        const s = exports.store.settings(c.guild.id), d = exports.store.get(c.guild.id), off = d.force === 'off' && d.until > Date.now();
        return [
            { kind: 'intro', on: s.enabled, text: `관리진이 자는 시간(${s.start}~${s.end})에만 느린 모드와 더 센 규칙을 켜고, 아침에 원래대로 돌려요. 관리진이 쓴 글은 지우지 않아요.`, commands: ['/보안 야간'], warn: (0, kit_1.missingPerms)(c.guild, 'ManageChannels', 'ManageMessages') },
            { kind: 'note', tone: d.active ? 'warn' : 'ok', title: d.active ? '지금 야간 모드예요' : '지금은 야간 모드가 아니에요', text: d.active ? `${(0, kit_1.kstText)(ends(c.guild.id))}에 저절로 꺼져요. 지금까지 메시지 ${d.deleted}개를 지웠어요.` : off ? `직접 꺼서 ${(0, kit_1.kstText)(d.until)}까지 쉬어요.` : s.enabled ? `${(0, kit_1.kstText)((0, kit_1.nextKst)(s.start))}에 저절로 켜져요.` : '매일 저절로 켜거나, 필요할 때 바로 켤 수 있어요.', buttons: [d.active ? { label: '지금 끄기', action: 'night.now', data: { on: false }, tone: 'primary' } : { label: '지금 켜기', action: 'night.now', data: { on: true }, tone: 'primary' }] },
            (0, kit_1.formSection)('설정', exports.store.fields, s, c.guild, { action: 'night.save' }),
            { kind: 'list', title: '기록', empty: '아직 켠 적이 없어요.', items: (0, shared_1.recordsOf)(c.guild.id, 'night').slice(0, 10).map(r => ({ title: r.text, sub: (0, kit_1.kstText)(r.at) })) },
        ];
    },
};
