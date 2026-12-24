"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.chlock = exports.store = void 0;
exports.lock = lock;
exports.unlock = unlock;
const discord_js_1 = require("discord.js");
const dashboardAccess_1 = require("../../services/dashboardAccess");
const opsShared_1 = require("../../services/opsShared");
const dashboardLink_1 = require("../../utils/dashboardLink");
const duration_1 = require("../../utils/duration");
const kit_1 = require("../kit");
const shared_1 = require("../safety/shared");
const slowmode_1 = require("../slowmode");
const shared_2 = require("./shared");
exports.store = (0, kit_1.featureStore)('chlock', {
    enabled: kit_1.F.toggle(false, '자동 느린 모드 사용', { slash: '사용' }),
    msgs: kit_1.F.int(15, 5, 100, '메시지가 몇 개 올라오면', { slash: '메시지수', unit: '개' }),
    secs: kit_1.F.int(10, 3, 120, '몇 초 안에', { slash: '초', unit: '초' }),
    slow: kit_1.F.int(5, 1, 600, '걸어 둘 느린 모드', { slash: '느린모드', unit: '초' }),
    calm: kit_1.F.int(10, 1, 240, '몇 분 잠잠하면 풀기', { slash: '풀기', unit: '분' }),
    ignored: kit_1.F.channels('지켜보지 않을 채널', { max: 50 }),
}, () => ({ locks: {}, auto: {} }), {
    after: async (guild, n, b) => { if (b.enabled && !n.enabled)
        for (const id of Object.keys(exports.store.get(guild.id).auto))
            await calmDown((0, opsShared_1.managerGuild)(guild), id); },
});
const TALK = discord_js_1.PermissionFlagsBits.SendMessages | discord_js_1.PermissionFlagsBits.SendMessagesInThreads | discord_js_1.PermissionFlagsBits.CreatePublicThreads | discord_js_1.PermissionFlagsBits.CreatePrivateThreads, VOICE = [discord_js_1.ChannelType.GuildVoice, discord_js_1.ChannelType.GuildStageVoice];
const KINDS = [discord_js_1.ChannelType.GuildText, discord_js_1.ChannelType.GuildAnnouncement, discord_js_1.ChannelType.GuildForum, ...VOICE];
const roomOf = (guild, id) => { const c = guild.channels.cache.get(String(id ?? '')); if (!c || !KINDS.includes(c.type))
    throw new Error('잠글 채널을 골라주세요.'); return c; };
const bitsOf = (c) => VOICE.includes(c.type) ? discord_js_1.PermissionFlagsBits.SendMessages | discord_js_1.PermissionFlagsBits.Connect : TALK;
const cells = (c) => [...c.permissionOverwrites.cache.values()].map((o) => ({ id: o.id, type: o.type, allow: o.allow.bitfield, deny: o.deny.bitfield }));
async function lock(g, channelId, minutes, reason, actor) {
    const guild = (0, opsShared_1.managerGuild)(g);
    (0, opsShared_1.needPerm)(actor, discord_js_1.PermissionFlagsBits.ManageChannels, '채널 관리', ['automod']);
    const c = roomOf(guild, channelId), bits = bitsOf(c);
    if (exports.store.get(guild.id).locks[c.id])
        throw new Error('이미 잠근 채널이에요.');
    const me = await guild.members.fetchMe(), managers = (0, dashboardAccess_1.guildAccess)(guild.id).managerRoleIds;
    const staff = [...guild.roles.cache.values()].filter(r => r.id !== guild.id && !r.managed && !r.permissions.has(discord_js_1.PermissionFlagsBits.Administrator) && (managers.includes(r.id) || r.permissions.has(discord_js_1.PermissionFlagsBits.ManageMessages) || r.permissions.has(discord_js_1.PermissionFlagsBits.ManageChannels) || r.permissions.has(discord_js_1.PermissionFlagsBits.ManageGuild))).map(r => r.id);
    const now = cells(c), saved = [];
    const change = (id, type, fn) => {
        const had = now.find(x => x.id === id), x = had ?? { id, type, allow: 0n, deny: 0n }, was = { allow: String(x.allow & bits), deny: String(x.deny & bits) };
        fn(x);
        const next = { allow: String(x.allow & bits), deny: String(x.deny & bits) };
        if (was.allow === next.allow && was.deny === next.deny)
            return;
        if (!had)
            now.push(x);
        saved.push({ id, type, was, now: next, made: !had });
    };
    change(guild.id, 0, x => { x.allow &= ~bits; x.deny |= bits; });
    for (const x of [...now])
        if (x.id !== guild.id && x.id !== me.id && !staff.includes(x.id)) {
            const m = x.type === 1 ? guild.members.cache.get(x.id) : null;
            if (!m?.user.bot && !m?.permissions.has(discord_js_1.PermissionFlagsBits.ManageMessages))
                change(x.id, x.type, y => { y.allow &= ~bits; });
        }
    for (const id of staff)
        change(id, 0, x => { x.allow |= bits; x.deny &= ~bits; });
    if (!me.permissions.has(discord_js_1.PermissionFlagsBits.Administrator))
        change(me.id, 1, x => { x.allow |= bits; x.deny &= ~bits; });
    const l = { at: Date.now(), by: actor.id, reason, until: minutes ? Date.now() + minutes * 60000 : 0, saved };
    put(guild.id, c.id, l);
    try {
        await c.permissionOverwrites.set(now, `채널 잠금${reason ? `: ${reason}` : ''} (처리: ${(0, shared_2.actorName)(actor)})`.slice(0, 500));
    }
    catch (e) {
        put(guild.id, c.id, null);
        throw e;
    }
    await c.send?.({ embeds: [(0, kit_1.card)('alarm', '🔒 이 채널을 잠갔어요', [reason && `이유: ${reason}`, l.until ? `${(0, kit_1.stamp)(l.until)}에 저절로 열려요.` : '관리진이 다시 열 때까지 쓸 수 없어요.'].filter(Boolean).join('\n'))] })?.catch(() => { });
    void (0, opsShared_1.logOps)(guild, 'opsSanction', '🔒 채널 잠금', [{ name: '채널', value: `<#${c.id}>`, inline: true }, { name: '처리자', value: `<@${actor.id}>`, inline: true }, { name: '내용', value: `${reason || '이유 없음'}${minutes ? ` · ${(0, kit_1.minutesLabel)(minutes)}` : ''}` }]);
    return c;
}
const put = (guildId, id, l) => exports.store.update(guildId, d => { d.locks = { ...d.locks }; if (l)
    d.locks[id] = l;
else
    delete d.locks[id]; });
async function unlock(guild, channelId, by) {
    const l = exports.store.get(guild.id).locks[channelId];
    if (!l)
        throw new Error('잠근 채널이 아니에요.');
    const c = roomOf(guild, channelId), bits = bitsOf(c), now = cells(c);
    for (const s of l.saved) {
        const x = now.find(y => y.id === s.id);
        if (!x || String(x.allow & bits) !== s.now.allow || String(x.deny & bits) !== s.now.deny)
            continue;
        x.allow = (x.allow & ~bits) | BigInt(s.was.allow);
        x.deny = (x.deny & ~bits) | BigInt(s.was.deny);
        if (s.made && !x.allow && !x.deny)
            now.splice(now.indexOf(x), 1);
    }
    await c.permissionOverwrites.set(now.filter(x => x.type === 1 || guild.roles.cache.has(x.id)), by ? `채널 잠금 풀기 (처리: ${(0, shared_2.actorName)(by)})` : '정한 시간이 지나서 채널 잠금 풀기');
    put(guild.id, channelId, null);
    await c.send?.({ embeds: [(0, kit_1.card)('ok', '🔓 채널을 다시 열었어요', '이제 이야기해도 돼요.')] })?.catch(() => { });
    void (0, opsShared_1.logOps)(guild, 'opsSanction', '🔓 채널 잠금 풀기', [{ name: '채널', value: `<#${c.id}>`, inline: true }, { name: '처리자', value: by ? `<@${by.id}>` : '자동', inline: true }]);
    return c;
}
const times = new Map(), resting = new Map();
function count(m) {
    if (!m.guild || !m.author || m.author.bot || m.webhookId || m.system)
        return undefined;
    const s = exports.store.settings(m.guild.id), c = m.channel;
    if (!s.enabled || !(0, slowmode_1.canSlow)(c) || s.ignored.includes(c.id) || s.ignored.includes(c.parentId ?? ''))
        return undefined;
    const now = Date.now(), list = [...(times.get(c.id) ?? []).filter(t => t > now - s.secs * 1000), now].slice(-s.msgs);
    times.set(c.id, list);
    if (list.length < s.msgs || (resting.get(c.id) ?? 0) > now)
        return undefined;
    const guild = m.guild, on = (0, slowmode_1.heldBy)(guild.id, c.id, 'auto') !== undefined;
    exports.store[on ? 'touch' : 'update'](guild.id, d => { d.auto = { ...d.auto, [c.id]: now }; });
    if (on)
        return undefined;
    times.delete(c.id);
    return (0, slowmode_1.hold)(c, 'auto', s.slow, '채팅이 너무 빨라서 켠 느린 모드').then(() => (0, shared_1.flash)(c, `💨 채팅이 빨라서 느린 모드를 ${s.slow}초로 켰어요. 잠잠해지면 저절로 풀어요.`), e => {
        resting.set(c.id, now + 600000);
        exports.store.update(guild.id, d => { d.auto = { ...d.auto }; delete d.auto[c.id]; });
        console.error('자동 느린 모드 실패:', e?.message);
    });
}
async function calmDown(guild, channelId) {
    await (0, slowmode_1.release)(guild.channels.cache.get(channelId), 'auto', '잠잠해져서 느린 모드 풀기');
    exports.store.update(guild.id, d => { d.auto = { ...d.auto }; delete d.auto[channelId]; });
}
async function tick(guild, now) {
    if (guild.available === false)
        return;
    const d = exports.store.get(guild.id), s = exports.store.settings(guild.id);
    for (const [id, l] of Object.entries(d.locks)) {
        if (!guild.channels.cache.has(id))
            put(guild.id, id, null);
        else if (l.until && l.until <= now)
            await unlock(guild, id).catch(e => console.error('채널 잠금 풀기 실패:', e?.message));
    }
    for (const [id, last] of Object.entries(d.auto))
        if (!guild.channels.cache.has(id) || now - last >= s.calm * 60000)
            await calmDown(guild, id).catch(e => console.error('느린 모드 풀기 실패:', e?.message));
}
const data = new discord_js_1.SlashCommandBuilder().setName('채널잠금').setDescription('채널을 바로 잠그거나, 채팅이 빠를 때 느린 모드를 켜요').setDMPermission(false).setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ManageChannels)
    .addSubcommand(s => s.setName('잠그기').setDescription('관리진만 쓸 수 있게 잠가요').addStringOption(o => o.setName('시간').setDescription('예: 10분, 2시간. 비우면 직접 풀 때까지예요').setMaxLength(20)).addStringOption(o => o.setName('사유').setDescription('채널에 보여 줄 이유').setMaxLength(200)).addChannelOption(o => o.setName('채널').setDescription('비우면 지금 채널').addChannelTypes(...KINDS)))
    .addSubcommand(s => s.setName('풀기').setDescription('원래 권한으로 되돌려요').addChannelOption(o => o.setName('채널').setDescription('비우면 지금 채널').addChannelTypes(...KINDS)))
    .addSubcommand(s => s.setName('목록').setDescription('잠근 채널을 봐요'))
    .addSubcommand(s => (0, kit_1.addOptions)(s.setName('자동').setDescription('채팅이 너무 빠르면 느린 모드를 저절로 켜요'), exports.store.fields));
const command = {
    data,
    execute: (i) => (0, kit_1.answer)(i, async () => {
        const guild = (0, opsShared_1.managerGuild)(i.guild), sub = i.options.getSubcommand(), a = (0, kit_1.actorOf)(i), id = sub === '자동' ? '' : i.options.getChannel?.('채널')?.id ?? i.channelId;
        if (sub === '자동')
            return (0, kit_1.settingsReply)(i, 'chlock', exports.store);
        if (sub === '목록')
            return { embeds: [(0, kit_1.card)('info', '🔒 잠근 채널', Object.entries(exports.store.get(guild.id).locks).map(([k, l]) => `• <#${k}> · ${l.until ? `${(0, kit_1.stamp)(l.until)}에 열려요` : '직접 풀 때까지'}${l.reason ? ` · ${l.reason}` : ''}`).join('\n') || '지금은 없어요.')], components: (0, dashboardLink_1.withDashboard)([], 'sanctions', guild.id) };
        if (sub === '풀기') {
            (0, opsShared_1.needPerm)(a, discord_js_1.PermissionFlagsBits.ManageChannels, '채널 관리', ['automod']);
            return `🔓 <#${(await unlock(guild, id, a)).id}> 채널을 다시 열었어요.`;
        }
        const t = i.options.getString('시간'), ms = t ? (0, duration_1.parseDuration)(t) : 0;
        if (!Number.isFinite(ms) || (t && ms < 60000) || ms > 30 * 86400000)
            throw new Error('시간은 1분부터 30일까지, 10분이나 2시간처럼 적어 주세요.');
        const c = await lock(guild, id, Math.round(ms / 60000), (i.options.getString('사유') ?? '').trim(), a);
        return `🔒 <#${c.id}> 채널을 잠갔어요. ${ms ? `${(0, kit_1.stamp)(Date.now() + ms)}에 저절로 열려요.` : '`/채널잠금 풀기`로 다시 열 수 있어요.'}`;
    }),
};
const NEW = { channelId: kit_1.F.channel('잠글 채널', { must: true, kind: 'any' }), minutes: kit_1.F.int(0, 0, 43200, '몇 분 뒤에 열까요?', { unit: '분', hint: '0이면 직접 열 때까지 잠가요' }), reason: kit_1.F.text('', 200, '이유', { ph: '채널에 보여 줘요' }) };
exports.chlock = {
    id: 'chlock', store: exports.store, commands: [command],
    on: { messageCreate: count },
    tick: (client, now) => (0, kit_1.eachGuild)(exports.store, 'manager', client, g => tick(g, now)),
    actions: {
        lock: async (c) => { await lock(c.guild, c.b.channelId, (0, opsShared_1.intIn)(c.b.minutes ?? 0, 0, 43200, '시간'), c.b.reason ? (0, opsShared_1.textIn)(c.b.reason, 200, '이유', 0) : '', (0, kit_1.actorOf)(c)); },
        unlock: async (c) => { const a = (0, kit_1.actorOf)(c); (0, opsShared_1.needPerm)(a, discord_js_1.PermissionFlagsBits.ManageChannels, '채널 관리', ['automod']); await unlock((0, opsShared_1.managerGuild)(c.guild), String(c.b.channelId ?? ''), a); },
    },
    sections: c => {
        const guild = (0, opsShared_1.managerGuild)(c.guild), s = exports.store.settings(guild.id), d = exports.store.get(guild.id), name = (id) => '#' + (guild.channels.cache.get(id)?.name ?? '지워진 채널'), auto = Object.keys(d.auto);
        return [
            { kind: 'intro', on: s.enabled, text: '채널을 잠그면 관리진만 쓸 수 있고, 풀면 원래 권한 그대로 돌아가요. 채팅이 너무 빠를 때는 느린 모드를 저절로 켰다가 잠잠해지면 풀어요.', commands: ['/채널잠금'], warn: (0, kit_1.missingPerms)(guild, 'ManageChannels', 'ManageRoles') },
            { kind: 'form', title: '채널 잠그기', fields: (0, kit_1.fieldViews)(NEW, (0, kit_1.defaults)(NEW), guild), action: 'chlock.lock', button: '잠그기', ok: '잠갔어요', fresh: true },
            { kind: 'list', title: '잠근 채널', empty: '지금은 없어요.', items: Object.entries(d.locks).map(([id, l]) => ({ title: name(id), sub: `${(0, kit_1.kstText)(l.at)} · 처리: ${(0, kit_1.nameOf)(guild, l.by)}`, text: l.reason, badge: l.until ? `${(0, kit_1.kstText)(l.until)}에 열려요` : '직접 풀 때까지', buttons: [{ label: '다시 열기', action: 'chlock.unlock', data: { channelId: id }, ok: '채널을 다시 열었어요' }] })) },
            { ...(0, kit_1.formSection)('자동 느린 모드', exports.store.fields, s, guild, { action: 'chlock.save' }), note: auto.length ? `지금 켜져 있는 채널: ${auto.map(name).join(', ')}` : '한 채널에 채팅이 너무 빨리 올라오면 켜요. 지금은 켜진 채널이 없어요.' },
        ];
    },
};
