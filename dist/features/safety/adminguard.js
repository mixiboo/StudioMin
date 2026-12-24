"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.adminguard = exports.store = void 0;
const discord_js_1 = require("discord.js");
const opsShared_1 = require("../../services/opsShared");
const kit_1 = require("../kit");
const shared_1 = require("./shared");
exports.store = (0, kit_1.featureStore)('adminguard', {
    enabled: kit_1.F.toggle(false, '관리자 보호 사용', { slash: '사용', hint: '채널을 정리할 때는 잠깐 꺼 두세요' }),
    deletes: kit_1.F.int(3, 2, 20, '채널·역할을 몇 개 지우면', { slash: '삭제수', unit: '개' }),
    bans: kit_1.F.int(5, 2, 50, '멤버를 몇 명 차단·추방하면', { slash: '차단수', unit: '명' }),
    seconds: kit_1.F.int(60, 10, 600, '몇 초 안에', { slash: '초', unit: '초' }),
    bots: kit_1.F.toggle(true, '다른 봇도 지켜보기', { hint: '다른 봇이 해킹돼서 서버를 망가뜨리는 일을 막아요' }),
    dmOwner: kit_1.F.toggle(true, '서버 주인에게 DM으로도 알리기'),
    trusted: kit_1.F.roles('지켜보지 않을 역할', { max: 10, hint: '서버 주인과 민쭌봇, 만준봇은 항상 지켜보지 않아요' }),
}, () => ({ cases: [] }), { check: (n, guild, b) => n.enabled && !b.enabled ? (0, shared_1.readyAlerts)(guild) : undefined });
const RISKY = [discord_js_1.PermissionFlagsBits.Administrator, discord_js_1.PermissionFlagsBits.ManageGuild, discord_js_1.PermissionFlagsBits.ManageRoles, discord_js_1.PermissionFlagsBits.ManageChannels, discord_js_1.PermissionFlagsBits.ManageWebhooks, discord_js_1.PermissionFlagsBits.BanMembers, discord_js_1.PermissionFlagsBits.KickMembers, discord_js_1.PermissionFlagsBits.ModerateMembers, discord_js_1.PermissionFlagsBits.ManageMessages];
const risky = (r) => RISKY.some(p => r.permissions.has(p, false));
const DELETES = new Set([discord_js_1.AuditLogEvent.ChannelDelete, discord_js_1.AuditLogEvent.RoleDelete]);
const BANS = new Set([discord_js_1.AuditLogEvent.MemberBanAdd, discord_js_1.AuditLogEvent.MemberKick, discord_js_1.AuditLogEvent.MemberPrune]);
const seen = new Map();
const handled = new Map();
function watch(e, guild) {
    const kind = DELETES.has(e.action) ? 'del' : BANS.has(e.action) ? 'ban' : null, who = e.executorId;
    if (!kind || !who || !guild?.id)
        return undefined;
    const s = exports.store.settings(guild.id);
    if (!s.enabled || who === guild.ownerId || (0, shared_1.ownBots)(guild).has(who))
        return undefined;
    const now = Date.now(), key = `${guild.id}:${who}`, k = `${key}:${kind}`;
    if ((handled.get(key) ?? 0) > now)
        return undefined;
    const n = e.action === discord_js_1.AuditLogEvent.MemberPrune ? Math.max(1, Number(e.extra?.removed) || 1) : 1;
    const list = [...(seen.get(k) ?? []).filter(x => x.at > now - s.seconds * 1000), { at: now, n }];
    seen.set(k, list);
    if (seen.size > 500)
        for (const [x, v] of seen)
            if (v[v.length - 1].at < now - 600000)
                seen.delete(x);
    const total = list.reduce((a, x) => a + x.n, 0);
    if (total < (kind === 'del' ? s.deletes : s.bans))
        return undefined;
    const member = guild.members.cache.get(who);
    if (member && ((member.user.bot && !s.bots) || member.roles.cache.some(r => s.trusted.includes(r.id))))
        return undefined;
    handled.set(key, now + 300000);
    seen.delete(k);
    return pause(guild, who, `${s.seconds}초 안에 ${kind === 'del' ? `채널·역할을 ${total}번 지웠어요` : `멤버를 ${total}명 차단하거나 추방했어요`}`);
}
async function pause(guild, userId, why) {
    const s = exports.store.settings(guild.id), member = await guild.members.fetch(userId).catch(() => null);
    if (member && ((member.user.bot && !s.bots) || member.roles.cache.some(r => s.trusted.includes(r.id)))) {
        handled.delete(`${guild.id}:${userId}`);
        return;
    }
    const me = await guild.members.fetchMe(), top = me.roles.highest.position, bot = !!member?.user.bot;
    const bad = member ? [...member.roles.cache.values()].filter(r => risky(r) && r.id !== guild.id) : [];
    const low = bad.filter(r => r.position < top), take = low.filter(r => !r.managed), trim = low.filter(r => r.managed), high = bad.filter(r => r.position >= top);
    const c = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: Date.now(), userId, name: member?.displayName ?? (0, kit_1.nameOf)(guild, userId), bot, why, roles: take.map(r => r.id), trimmed: trim.map(r => ({ id: r.id, perms: r.permissions.bitfield.toString() })) };
    exports.store.update(guild.id, d => { d.cases = [c, ...d.cases].slice(0, 30); });
    const no = [], reason = `관리자 보호: ${why}`;
    for (const r of take)
        await member.roles.remove(r, reason).catch(() => { no.push(r.id); });
    for (const r of trim)
        await r.setPermissions(new discord_js_1.PermissionsBitField(r.permissions.bitfield & ~RISKY.reduce((a, p) => a | p, 0n)), reason).catch(() => { no.push(r.id); });
    const names = (list) => list.map(r => r.name).join(', '), left = [...take, ...trim].filter(r => no.includes(r.id));
    const problem = [!member && '이미 서버를 나갔어요.', high.length && `${names(high)} 역할이 봇 역할보다 높아서 막지 못했어요. 서버 주인이 바로 확인해 주세요.`, left.length && `${names(left)} 역할을 빼지 못했어요. 봇의 역할 관리 권한을 확인해 주세요.`].filter(Boolean).join(' ');
    const done = edit(guild.id, c.id, x => { x.roles = x.roles.filter(r => !no.includes(r)); x.trimmed = x.trimmed.filter(r => !no.includes(r.id)); if (problem)
        x.problem = problem; });
    const took = [...take, ...trim].filter(r => !no.includes(r.id));
    (0, shared_1.record)(guild, 'adminguard', `${why}${took.length ? ` · 관리 권한 멈춤: ${names(took)}` : ''}${problem ? ` · ${problem}` : ''}`, { id: userId, name: c.name });
    const e = (0, kit_1.card)('alarm', '🚨 관리 권한을 잠깐 멈췄어요', `${bot ? '봇 ' : ''}<@${userId}> (${c.name}) 계정이 ${why}.\n계정이 해킹됐거나 실수했을 수 있어요. 본인에게 확인한 뒤 돌려주세요.`, [['멈춘 역할', took.length ? names(took) : '없음'], ...(problem ? [['확인해 주세요', problem]] : [])]);
    if (!took.length)
        e.setTitle('🚨 관리 권한을 멈추지 못했어요');
    await (0, shared_1.sendAlert)(guild, e, [(0, kit_1.row)(...(done.roles.length || done.trimmed.length ? [(0, kit_1.btn)(`adminguard:back:${c.id}`, '권한 돌려주기', 'green')] : []), (0, kit_1.btn)(`adminguard:kick:${c.id}`, bot ? '봇 내보내기' : '추방', 'red'), (0, kit_1.btn)(`adminguard:ban:${c.id}`, '차단', 'red'))]);
    if (s.dmOwner) {
        const o = await guild.fetchOwner().catch(() => null);
        await o?.send({ embeds: [(0, kit_1.card)('alarm', `🚨 ${guild.name} 서버를 확인해 주세요`, e.data.description, [['멈춘 역할', took.length ? names(took) : '없음'], ...(problem ? [['확인해 주세요', problem]] : [])])] }).catch(() => { });
    }
}
function edit(guildId, id, fn) {
    return exports.store.update(guildId, d => { const n = d.cases.findIndex(x => x.id === id); if (n < 0)
        throw new Error('오래된 기록이라 찾을 수 없어요.'); const c = structuredClone(d.cases[n]); fn(c); d.cases = d.cases.map((x, k) => k === n ? c : x); return c; });
}
function open(guild, id, actor) {
    const c = exports.store.get(guild.id).cases.find(x => x.id === id);
    if (!c)
        throw new Error('오래된 기록이라 찾을 수 없어요.');
    if (actor.id === c.userId)
        throw new Error('본인 일은 본인이 처리할 수 없어요. 다른 어드민에게 부탁해 주세요.');
    if (actor.member && (0, opsShared_1.memberLevel)(actor.member) !== 'admin')
        throw new Error('어드민만 할 수 있어요.');
    return c;
}
async function giveBack(g, id, actor) {
    const guild = (0, opsShared_1.managerGuild)(g), c = open(guild, id, actor);
    if (c.backAt)
        throw new Error('이미 돌려줬어요.');
    if (!c.roles.length && !c.trimmed.length)
        throw new Error('멈춘 역할이 없어요.');
    const m = await guild.members.fetch(c.userId).catch(() => { throw new Error('이미 서버를 나간 멤버예요.'); });
    const roles = c.roles.filter(r => guild.roles.cache.has(r) && !m.roles.cache.has(r)), why = `관리자 보호 풀기 (처리: ${actor.id})`;
    if (roles.length)
        await m.roles.add(roles, why);
    for (const t of c.trimmed)
        await guild.roles.cache.get(t.id)?.setPermissions(new discord_js_1.PermissionsBitField(BigInt(t.perms)), why);
    edit(guild.id, id, x => { x.backAt = Date.now(); x.backBy = actor.id; });
    handled.delete(`${guild.id}:${c.userId}`);
    (0, shared_1.record)(guild, 'adminguard', `관리 권한을 돌려줬어요 (처리: <@${actor.id}>)`, { id: c.userId, name: c.name });
    return m.displayName;
}
exports.adminguard = {
    id: 'adminguard', store: exports.store,
    on: { guildAuditLogEntryCreate: watch },
    interact: (i, [what, id]) => (0, kit_1.answer)(i, async () => {
        const a = (0, kit_1.actorOf)(i), guild = i.guild;
        if (what === 'back')
            return `🔓 ${await giveBack(guild, id, a)} 님의 관리 권한을 돌려줬어요.`;
        const c = open(guild, id, a), ban = what === 'ban';
        (0, opsShared_1.needPerm)(a, ban ? discord_js_1.PermissionFlagsBits.BanMembers : discord_js_1.PermissionFlagsBits.KickMembers, ban ? '멤버 차단' : '멤버 추방', ['kickban']);
        const m = await guild.members.fetch(c.userId).catch(() => null), why = `관리자 보호 (처리: ${i.user.username})`;
        if (m)
            (0, opsShared_1.checkAbove)(a, m);
        else if (!ban)
            throw new Error('이미 서버를 나간 멤버예요.');
        if (ban)
            await guild.members.ban(c.userId, { reason: why });
        else
            await m.kick(why);
        (0, shared_1.record)(guild, 'adminguard', `${ban ? '차단' : '추방'}했어요 (처리: <@${a.id}>)`, { id: c.userId, name: c.name });
        return `${c.name} 님을 ${ban ? '차단' : '추방'}했어요.`;
    }),
    adminActions: { back: async (c) => { await giveBack(c.guild, String(c.b.id ?? ''), (0, kit_1.actorOf)(c)); } },
    sections: c => {
        const s = exports.store.settings(c.guild.id), role = (r) => c.guild.roles.cache.get(r)?.name ?? '지워진 역할';
        return [
            { kind: 'intro', on: s.enabled, text: `한 계정이 ${s.seconds}초 안에 채널·역할을 ${s.deletes}개 이상 지우거나 멤버를 ${s.bans}명 이상 내보내면, 그 계정의 관리 권한만 잠깐 빼고 바로 알려요. 계정이 해킹됐을 때 서버가 통째로 지워지는 일을 막아 줘요.`, commands: ['/보안 관리자보호'], warn: (0, kit_1.missingPerms)(c.guild, 'ViewAuditLog', 'ManageRoles') },
            (0, kit_1.formSection)('설정', exports.store.fields, s, c.guild, { action: 'adminguard.save' }),
            {
                kind: 'list', title: '권한을 멈춘 기록', empty: '아직 멈춘 적이 없어요.', note: '돌려주기는 어드민만 할 수 있어요.', items: exports.store.get(c.guild.id).cases.map(x => ({
                    title: x.name + (x.bot ? ' (봇)' : ''), sub: (0, kit_1.kstText)(x.at), avatar: (0, kit_1.avatarOf)(c.guild, x.userId), text: [x.why, [...x.roles, ...x.trimmed.map(t => t.id)].length ? `멈춘 역할: ${[...x.roles, ...x.trimmed.map(t => t.id)].map(role).join(', ')}` : '', x.problem].filter(Boolean).join('\n'),
                    badge: x.backAt ? '돌려줌' : x.roles.length || x.trimmed.length ? '멈춤' : '못 막음', tone: x.backAt ? 'ok' : 'warn',
                    buttons: !x.backAt && (x.roles.length || x.trimmed.length) && c.level === 'admin' && c.userId !== x.userId ? [{ label: '권한 돌려주기', action: 'adminguard.back', data: { id: x.id }, confirm: `${x.name} 님에게 관리 권한을 돌려줄까요? 본인에게 확인한 뒤 눌러 주세요.`, ok: '권한을 돌려줬어요' }] : [],
                })),
            },
        ];
    },
};
