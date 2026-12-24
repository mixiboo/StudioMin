"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.tempban = exports.store = void 0;
exports.addTempBan = addTempBan;
exports.endTempBan = endTempBan;
const discord_js_1 = require("discord.js");
const opsShared_1 = require("../../services/opsShared");
const sanctionNotice_1 = require("../../services/sanctionNotice");
const dashboardLink_1 = require("../../utils/dashboardLink");
const duration_1 = require("../../utils/duration");
const kit_1 = require("../kit");
const shared_1 = require("./shared");
exports.store = (0, kit_1.featureStore)('tempban', {
    dm: kit_1.F.toggle(true, '차단하기 전에 본인에게 알리기', { hint: '이유와 풀리는 때를 DM으로 보내요' }),
    invite: kit_1.F.toggle(false, '풀린 뒤 들어올 초대 주소도 보내기', { hint: '한 번만 쓸 수 있는 주소예요. DM에 함께 보내요' }),
}, () => ({ bans: {}, past: [] }));
const UNITS = { h: 3600000, d: 86400000 }, MAX = 365 * 86400000;
const LENGTH = { amount: kit_1.F.int(7, 1, 365, '기간'), unit: kit_1.F.select('d', { d: '일', h: '시간' }, '단위') };
const NEW = { userId: kit_1.F.member('대상', { must: true, byId: true, hint: '서버에 없는 사람은 ID를 넣어 주세요' }), ...LENGTH, reason: kit_1.F.text('', 200, '사유', { ph: '본인에게도 보여요' }), deleteDays: kit_1.F.int(0, 0, 7, '지울 메시지', { unit: '일', hint: '최근 며칠 동안 쓴 메시지를 함께 지울까요? 0이면 두어요' }) };
const working = new Set();
const lengthOf = (b) => { const n = (0, opsShared_1.intIn)(b.amount, 1, 365, '기간'), u = b.unit === 'h' ? 'h' : 'd'; return n * UNITS[u]; };
const label = (ms) => (0, kit_1.minutesLabel)(Math.round(ms / 60000));
async function addTempBan(g, userId, ms, why, actor, deleteDays = 0) {
    const guild = (0, opsShared_1.managerGuild)(g);
    (0, opsShared_1.needPerm)(actor, discord_js_1.PermissionFlagsBits.BanMembers, '멤버 차단');
    if (!Number.isFinite(ms) || ms < 60000 || ms > MAX)
        throw new Error('기간은 1분부터 365일까지, 7일이나 12시간처럼 적어 주세요.');
    const { user, member } = await (0, shared_1.findTarget)(guild, userId, actor), reason = why.trim() || '사유 없음', until = Date.now() + ms, name = member?.displayName ?? user.username;
    if (member && !member.bannable)
        throw new Error('봇이 이 멤버를 차단할 수 없어요. 봇 권한과 역할 순서를 확인해 주세요.');
    const already = !member && !!await guild.bans.fetch(user.id).catch(() => null), s = exports.store.settings(guild.id), notice = already ? null : await (0, sanctionNotice_1.noticeSanction)(guild, { kind: 'tempban', userId: user.id, reason, by: actor.id, until }, false);
    let dm = false;
    if (s.dm && !already) {
        const invite = s.invite ? await makeInvite(guild) : null;
        const link = notice ? [new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setStyle(discord_js_1.ButtonStyle.Link).setLabel('이의 제기하기').setURL(notice.url))] : [];
        dm = await user.send({ embeds: [(0, kit_1.card)('alarm', `${guild.name} 서버에서 차단되었어요`, `사유: ${reason}\n풀리는 때: ${(0, kit_1.stamp)(until, 'F')} (${(0, kit_1.stamp)(until)})${invite ? `\n\n풀린 뒤에는 이 주소로 다시 들어올 수 있어요: ${invite}` : ''}`)], components: link }).then(() => true, () => false);
    }
    const old = exports.store.get(guild.id).bans[user.id], put = (v) => exports.store.update(guild.id, d => { d.bans = { ...d.bans }; if (v)
        d.bans[user.id] = v;
    else
        delete d.bans[user.id]; });
    put({ userId: user.id, name, reason, by: actor.id, at: Date.now(), until });
    if (!already)
        try {
            await guild.members.ban(user.id, { reason: `${label(ms)} 차단: ${reason} (처리: ${(0, shared_1.actorName)(actor)})`.slice(0, 500), deleteMessageSeconds: deleteDays * 86400 });
        }
        catch (e) {
            put(old);
            notice?.drop();
            throw e;
        }
    (0, shared_1.logSanction)(guild, '⏳ 기간 차단', 'tempban', { id: user.id, name }, actor.id, `${label(ms)} · ${reason}`);
    return { name, until, dm, already };
}
async function makeInvite(guild) {
    const ch = guild.rulesChannel ?? guild.systemChannel ?? guild.channels.cache.find(c => c.isTextBased() && !c.isThread() && !!c.permissionsFor(guild.roles.everyone)?.has(discord_js_1.PermissionFlagsBits.ViewChannel));
    return ch?.createInvite?.({ maxUses: 1, maxAge: 0, unique: true, reason: '기간 차단이 풀린 뒤 들어올 주소' }).then((x) => x.url, () => null) ?? null;
}
async function endTempBan(guild, userId, how, by) {
    const b = exports.store.get(guild.id).bans[userId], key = `${guild.id}:${userId}`;
    if (!b)
        throw new Error('기간 차단 중이 아니에요.');
    working.add(key);
    try {
        await guild.members.unban(userId, how === 'time' ? '정한 기간이 끝남' : `기간 차단 풀기 (처리: ${by ?? '봇'})`).catch(e => { if (e?.code !== 10026)
            throw e; });
        finish(guild.id, b, how, by);
        return b;
    }
    finally {
        working.delete(key);
    }
}
function finish(guildId, b, how, by) {
    exports.store.update(guildId, d => { d.bans = { ...d.bans }; delete d.bans[b.userId]; d.past = [{ userId: b.userId, name: b.name, reason: b.reason, at: b.at, endedAt: Date.now(), how, by }, ...d.past].slice(0, 50); });
}
async function release(guild, id, actor) {
    (0, opsShared_1.needPerm)(actor, discord_js_1.PermissionFlagsBits.BanMembers, '멤버 차단');
    const b = await endTempBan(guild, id, 'by', actor.id);
    (0, shared_1.logSanction)(guild, '🔓 기간 차단 풀기', 'unban', { id, name: b.name }, actor.id, `원래는 ${(0, kit_1.kstText)(b.until)}에 풀릴 차단이었어요.`);
    return b;
}
async function tick(guild, now) {
    for (const b of Object.values(exports.store.get(guild.id).bans)) {
        if (b.until > now || (b.next ?? 0) > now)
            continue;
        try {
            await endTempBan(guild, b.userId, 'time');
            (0, shared_1.logSanction)(guild, '🔓 기간 차단이 끝났어요', 'unban', { id: b.userId, name: b.name }, guild.client.user.id, `사유: ${b.reason}`);
        }
        catch (e) {
            const tries = (b.tries ?? 0) + 1;
            exports.store.update(guild.id, d => { d.bans = { ...d.bans, [b.userId]: { ...b, tries, next: now + Math.min(360, 5 * 2 ** Math.min(tries - 1, 10)) * 60000, error: (0, kit_1.friendly)(e, '차단을 풀지 못했어요.') } }; });
        }
    }
}
const data = new discord_js_1.SlashCommandBuilder().setName('기간차단').setDescription('정한 날이 지나면 저절로 풀리는 차단이에요').setDMPermission(false).setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.BanMembers)
    .addSubcommand(s => s.setName('걸기').setDescription('기간을 정해서 차단해요')
    .addUserOption(o => o.setName('유저').setDescription('차단할 사람(서버에 없으면 ID)').setRequired(true))
    .addStringOption(o => o.setName('기간').setDescription('예: 7일, 12시간, 2주').setRequired(true).setMaxLength(20))
    .addStringOption(o => o.setName('사유').setDescription('본인에게도 보여요').setMaxLength(200))
    .addIntegerOption(o => o.setName('삭제일수').setDescription('최근 며칠 동안 쓴 메시지를 함께 지워요').setMinValue(0).setMaxValue(7)))
    .addSubcommand(s => s.setName('목록').setDescription('기간 차단 중인 사람을 봐요'))
    .addSubcommand(s => s.setName('풀기').setDescription('기간이 남았어도 지금 풀어요').addUserOption(o => o.setName('유저').setDescription('풀어 줄 사람(ID도 돼요)').setRequired(true)));
const command = {
    data,
    execute: (i) => {
        const sub = i.options.getSubcommand(), guild = i.guild;
        return (0, kit_1.answer)(i, async () => {
            if (sub === '목록') {
                const list = Object.values(exports.store.get(guild.id).bans).sort((a, b) => a.until - b.until);
                return { embeds: [(0, kit_1.card)('info', '⏳ 기간 차단 중인 사람', list.slice(0, 30).map(b => `• **${b.name}** (<@${b.userId}>) · ${(0, kit_1.stamp)(b.until)}에 풀려요 · ${b.reason.slice(0, 60)}${b.error ? `\n  ⚠️ ${b.error}` : ''}`).join('\n') || '지금은 없어요.')], components: (0, dashboardLink_1.withDashboard)([], 'sanctions', guild.id) };
            }
            const user = i.options.getUser('유저', true), a = (0, kit_1.actorOf)(i);
            if (sub === '풀기')
                return `🔓 ${(await release((0, opsShared_1.managerGuild)(guild), user.id, a)).name} 님의 차단을 풀었어요.`;
            const ms = (0, duration_1.parseDuration)(i.options.getString('기간', true)), reason = i.options.getString('사유') ?? '', r = await addTempBan(guild, user.id, ms, reason, a, i.options.getInteger('삭제일수') ?? 0);
            return `⏳ **${r.name}** 님${r.already ? '은 이미 차단 중이라서 기간만 정했어요.' : `을 ${label(ms)} 동안 차단했어요.`} ${(0, kit_1.stamp)(r.until)}에 저절로 풀려요.\n사유: ${reason || '사유 없음'}${r.already || !exports.store.settings(guild.id).dm ? '' : r.dm ? '\n본인에게 DM으로 알렸어요.' : '\nDM이 막혀 있어서 본인에게 알리지 못했어요.'}`;
        }, { public: sub !== '목록' });
    },
};
exports.tempban = {
    id: 'tempban', store: exports.store, commands: [command],
    on: { guildBanRemove: (x) => { const b = exports.store.get(x.guild.id).bans[x.user.id]; if (b && !working.has(`${x.guild.id}:${x.user.id}`))
            finish(x.guild.id, b, 'other'); } },
    tick: (client, now) => (0, kit_1.eachGuild)(exports.store, 'manager', client, g => tick(g, now)),
    actions: {
        add: async (c) => { const r = await addTempBan(c.guild, c.b.userId, lengthOf(c.b), c.b.reason ? (0, opsShared_1.textIn)(c.b.reason, 200, '사유', 0) : '', (0, kit_1.actorOf)(c), c.b.deleteDays ? (0, opsShared_1.intIn)(c.b.deleteDays, 0, 7, '지울 메시지') : 0); return { notes: [r.already ? '이미 차단 중인 사람이라서 기간만 정했어요.' : exports.store.settings(c.guild.id).dm ? r.dm ? '본인에게 DM으로 알렸어요.' : 'DM이 막혀 있어서 본인에게 알리지 못했어요.' : ''].filter(Boolean) }; },
        change: c => {
            (0, opsShared_1.needPerm)((0, kit_1.actorOf)(c), discord_js_1.PermissionFlagsBits.BanMembers, '멤버 차단');
            const id = String(c.b.userId ?? ''), b = exports.store.get(c.guild.id).bans[id], ms = lengthOf(c.b);
            if (!b)
                throw new Error('기간 차단 중이 아니에요.');
            exports.store.update(c.guild.id, d => { d.bans = { ...d.bans, [id]: { ...b, until: Date.now() + ms, tries: 0, next: 0, error: undefined } }; });
            (0, shared_1.logSanction)((0, opsShared_1.managerGuild)(c.guild), '⏳ 차단 기간 바꾸기', 'tempban', { id, name: b.name }, c.userId, `지금부터 ${label(ms)}`);
        },
        release: async (c) => { await release((0, opsShared_1.managerGuild)(c.guild), String(c.b.userId ?? ''), (0, kit_1.actorOf)(c)); },
    },
    sections: async (c) => {
        const s = exports.store.settings(c.guild.id), d = exports.store.get(c.guild.id), list = Object.values(d.bans).sort((a, b) => a.until - b.until);
        await (0, kit_1.loadPeople)(c.guild, [...list, ...d.past.slice(0, 20)].map(x => x.by));
        const how = { time: '기간이 끝나서 풀림', by: '직접 풂', other: '다른 곳에서 풀림' };
        return [
            { kind: 'intro', text: '정한 날이 지나면 저절로 풀리는 차단이에요. 서버에 없는 사람도 ID로 차단할 수 있고, 이미 차단한 사람에게 기간만 정할 수도 있어요.', commands: ['/기간차단'], warn: (0, kit_1.missingPerms)(c.guild, 'BanMembers') },
            { kind: 'form', title: '기간을 정해서 차단하기', fields: (0, kit_1.fieldViews)(NEW, (0, kit_1.defaults)(NEW), c.guild), action: 'tempban.add', button: '차단하기', ok: '차단했어요', fresh: true },
            {
                kind: 'list', title: '기간 차단 중인 사람', empty: '지금은 없어요.', items: list.map((b) => ({
                    title: b.name, sub: `${(0, kit_1.kstText)(b.until)}에 풀려요 · 처리: ${(0, kit_1.nameOf)(c.guild, b.by)}`, text: b.error ? `${b.reason}\n${b.error}` : b.reason, avatar: (0, kit_1.avatarOf)(c.guild, b.userId), badge: b.error ? '풀지 못함' : `${label(Math.max(60000, b.until - Date.now()))} 남음`, tone: b.error ? 'warn' : undefined,
                    buttons: [{ label: '기간 바꾸기', action: 'tempban.change', data: { userId: b.userId }, ask: (0, kit_1.fieldViews)(LENGTH, (0, kit_1.defaults)(LENGTH), c.guild), askTitle: `${b.name} 님의 차단 기간`, ok: '지금부터 다시 세요' }, { label: '지금 풀기', action: 'tempban.release', data: { userId: b.userId }, confirm: `${b.name} 님의 차단을 지금 풀까요?`, ok: '차단을 풀었어요' }],
                })),
            },
            (0, kit_1.formSection)('설정', exports.store.fields, s, c.guild, { action: 'tempban.save' }),
            { kind: 'list', title: '지난 기록', empty: '아직 없어요.', items: d.past.slice(0, 20).map(x => ({ title: x.name, sub: `${(0, kit_1.kstText)(x.at)} ~ ${(0, kit_1.kstText)(x.endedAt)}`, text: x.reason, badge: how[x.how], tone: 'off' })) },
        ];
    },
};
