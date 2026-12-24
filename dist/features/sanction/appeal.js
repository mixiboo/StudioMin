"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.appeal = exports.store = void 0;
exports.viewAppeal = viewAppeal;
exports.sendAppeal = sendAppeal;
exports.decide = decide;
const node_crypto_1 = require("node:crypto");
const discord_js_1 = require("discord.js");
const bots_1 = require("../../bots");
const moderation_1 = require("../../services/moderation");
const opsShared_1 = require("../../services/opsShared");
const sanctionNotice_1 = require("../../services/sanctionNotice");
const dashboardLink_1 = require("../../utils/dashboardLink");
const kit_1 = require("../kit");
const shared_1 = require("./shared");
const sanction_1 = require("./sanction");
const tempban_1 = require("./tempban");
const DAY = 86400000, KEEP = 90 * DAY, MAX = 500, MIN_TEXT = 10, MAX_TEXT = 1000;
exports.store = (0, kit_1.featureStore)('appeal', {
    enabled: kit_1.F.toggle(false, '이의 제기 사용', { slash: '사용', hint: '제재할 때 본인에게 주소를 DM으로 보내요' }),
    channelId: kit_1.F.channel('이의 제기를 받을 채널', { slash: '채널', hint: '비우면 관리진만 보는 채널을 만들어요', auto: { name: '📨이의제기', topic: '제재받은 사람이 보낸 이의 제기가 올라와요.', when: s => s.enabled } }),
    days: kit_1.F.int(14, 1, 90, '받는 기간', { slash: '기간', unit: '일', hint: '제재한 날부터 세요' }),
    warns: kit_1.F.toggle(true, '경고에도 받기', { slash: '경고' }),
    invite: kit_1.F.toggle(true, '추방·차단을 풀어 줄 때 초대 주소 주기', { hint: '결과 페이지에 한 번만 쓸 수 있는 주소가 나와요' }),
    guide: kit_1.F.area('', 500, '페이지에 보여 줄 안내', { ph: '예: 하루 안에 답해 드려요. 사진이 있으면 주소를 적어 주세요.' }),
}, () => ({ list: [] }), { check: n => { if (n.enabled && !(0, dashboardLink_1.publicUrl)('/appeal'))
        throw new Error('봇의 웹 주소가 없어서 켤 수 없어요. 서버의 PUBLIC_DASHBOARD_URL을 확인해 주세요.'); } });
const change = (guildId, id, p) => exports.store.update(guildId, d => { d.list = d.list.map(c => c.id === id ? { ...c, ...p } : c); });
const linkOf = (c) => { const u = (0, dashboardLink_1.publicUrl)('/appeal'); u?.searchParams.set('t', c.token); return u?.toString() ?? null; };
const what = (c) => `${shared_1.KIND_NAME[c.kind]}${c.until && c.until > c.at ? ` (${(0, kit_1.stamp)(c.until, 'f')}까지)` : ''}`;
(0, sanctionNotice_1.onSanction)(async (g, info, dm) => {
    const guild = (0, opsShared_1.managerGuild)(g), s = exports.store.settings(guild.id);
    if (!s.enabled || (info.kind === 'warn' && !s.warns) || (0, kit_1.paused)('appeal'))
        return null;
    const user = await guild.client.users.fetch(info.userId).catch(() => null);
    if (!user || user.bot)
        return null;
    const now = Date.now(), c = { id: (0, node_crypto_1.randomBytes)(6).toString('hex'), token: (0, node_crypto_1.randomBytes)(24).toString('base64url'), userId: user.id, name: guild.members.cache.get(user.id)?.displayName ?? user.username, kind: info.kind, reason: info.reason.trim().slice(0, 300) || '사유 없음', by: info.by, at: now, due: now + s.days * DAY, until: info.until, warnAt: info.warnAt, state: 'open' };
    const url = linkOf(c);
    if (!url)
        return null;
    exports.store.update(guild.id, d => { d.list = [c, ...d.list].slice(0, MAX); });
    const n = { url, sent: false, drop: () => change(guild.id, c.id, { state: 'void' }) };
    if (dm) {
        const text = `제재: **${shared_1.KIND_NAME[c.kind]}**${c.until ? ` · ${(0, kit_1.stamp)(c.until)}에 풀려요` : ''}\n사유: ${c.reason}\n\n잘못된 제재라고 생각하면 아래 버튼을 눌러 사정을 적어 주세요. ${(0, kit_1.stamp)(c.due, 'D')}까지 받아요.`;
        n.sent = await user.send({ embeds: [(0, kit_1.card)('warn', `${guild.name} 서버에서 알려요`, text)], components: (0, kit_1.linkRow)('이의 제기하기', url) }).then(() => true, () => false);
        change(guild.id, c.id, { dm: n.sent });
    }
    return n;
});
function lookup(client, token) {
    if (typeof token !== 'string' || !/^[\w-]{32}$/.test(token))
        return null;
    for (const id of exports.store.ids()) {
        const c = exports.store.get(id).list.find(x => x.token === token);
        if (!c)
            continue;
        const guild = (0, bots_1.guildFor)('manager', id, client);
        return guild ? { guild, c } : null;
    }
    return null;
}
const shownState = (guildId, c) => c.state !== 'open' ? c.state : !exports.store.settings(guildId).enabled ? 'off' : Date.now() > c.due ? 'late' : 'open';
function viewAppeal(client, token) {
    const f = lookup(client, token);
    if (!f)
        return null;
    const { guild, c } = f;
    return {
        state: shownState(guild.id, c), server: { name: guild.name, icon: guild.iconURL({ size: 128, extension: 'png' }) }, kind: shared_1.KIND_NAME[c.kind], reason: c.reason, at: c.at, until: c.until, deadline: c.due,
        guide: exports.store.settings(guild.id).guide, text: c.text, sentAt: c.sentAt, reply: c.reply, doneAt: c.doneAt, invite: c.invite, min: MIN_TEXT, max: MAX_TEXT,
    };
}
async function sendAppeal(client, token, text) {
    const f = lookup(client, token);
    if (!f)
        return null;
    const { guild, c } = f, state = shownState(guild.id, c);
    if (state === 'sent' || state === 'accepted' || state === 'rejected')
        throw new Error('이미 이의 제기를 냈어요. 한 번만 낼 수 있어요.');
    if (state === 'late')
        throw new Error('이의 제기를 낼 수 있는 기한이 지났어요.');
    if (state !== 'open')
        throw new Error('지금은 이의 제기를 받지 않아요.');
    if ((0, kit_1.paused)('appeal'))
        throw new Error('지금은 점검 중이에요. 잠시 뒤 다시 보내 주세요.');
    change(guild.id, c.id, { state: 'sent', text: (0, opsShared_1.textIn)(text, MAX_TEXT, '사정', MIN_TEXT), sentAt: Date.now() });
    const ch = (0, opsShared_1.textChannelOf)(guild, exports.store.settings(guild.id).channelId), m = await ch?.send({ ...cardOf(guild, caseOf(guild.id, c.id)), allowedMentions: { parse: [] } }).catch(e => { console.error('이의 제기 카드 전송 실패:', e?.message); return null; });
    if (m)
        change(guild.id, c.id, { card: { channelId: m.channelId, messageId: m.id } });
    return viewAppeal(client, token);
}
const caseOf = (guildId, id) => { const c = exports.store.get(guildId).list.find(x => x.id === id); if (!c)
    throw new Error('이의 제기를 찾을 수 없어요.'); return c; };
function cardOf(guild, c) {
    const done = c.state === 'accepted' || c.state === 'rejected';
    const e = (0, kit_1.card)(c.state === 'accepted' ? 'ok' : done ? 'info' : 'warn', done ? '📨 처리한 이의 제기' : '📨 이의 제기가 왔어요', (0, discord_js_1.escapeMarkdown)(c.text ?? '', { maskedLink: true, heading: true }), [
        ['누가', `<@${c.userId}> (${c.name})`, true], ['받은 제재', `${what(c)}\n${(0, kit_1.stamp)(c.at)}`, true], ['처리한 사람', c.by === guild.client.user?.id ? '자동' : `<@${c.by}>`, true], ['제재 사유', c.reason],
        ...(done ? [['결과', `${c.state === 'accepted' ? '받아들임' : '거절'} · <@${c.doneBy}>${c.reply ? `\n${c.reply}` : ''}`]] : []),
    ]);
    return { embeds: [e], components: (0, dashboardLink_1.withDashboard)(done ? [] : [(0, kit_1.row)((0, kit_1.btn)(`appeal:yes:${c.id}`, '받아들이기', 'green'), (0, kit_1.btn)(`appeal:no:${c.id}`, '거절하기', 'red'))], 'sanctions', guild.id) };
}
function ready(guildId, id, actor) {
    const c = caseOf(guildId, id);
    if (c.state !== 'sent')
        throw new Error(c.state === 'open' ? '아직 본인이 이의 제기를 내지 않았어요.' : '이미 처리한 이의 제기예요.');
    (0, opsShared_1.needPerm)(actor, ...shared_1.NEED[c.kind]);
    return c;
}
const working = new Set();
async function decide(g, id, yes, reply, actor) {
    const guild = (0, opsShared_1.managerGuild)(g), c = ready(guild.id, id, actor), key = `${guild.id}:${c.id}`;
    if (working.has(key))
        throw new Error('다른 관리자가 지금 처리하고 있어요.');
    working.add(key);
    try {
        const r = yes ? await lift(guild, c, actor) : { notes: [] };
        change(guild.id, c.id, { state: yes ? 'accepted' : 'rejected', reply: reply || undefined, doneBy: actor.id, doneAt: Date.now(), invite: r.invite });
        const now = caseOf(guild.id, c.id);
        if (now.card)
            await (0, opsShared_1.textChannelOf)(guild, now.card.channelId)?.messages.edit(now.card.messageId, cardOf(guild, now)).catch(() => { });
        const url = linkOf(now), text = `**${guild.name}** 서버에서 받은 ${shared_1.KIND_NAME[c.kind]}에 낸 이의 제기예요.${reply ? `\n\n답장: ${reply}` : ''}${r.invite ? `\n\n다시 들어오는 주소: ${r.invite}` : ''}`;
        const told = await guild.client.users.fetch(c.userId).then(u => u.send({ embeds: [(0, kit_1.card)(yes ? 'ok' : 'info', yes ? '이의 제기를 받아들였어요' : '이의 제기를 받아들이지 않았어요', text)], components: (0, kit_1.linkRow)('결과 보기', url) })).then(() => true, () => false);
        (0, shared_1.logSanction)(guild, yes ? '📨 이의 제기 받아들임' : '📨 이의 제기 거절', yes ? 'appeal-accept' : 'appeal-reject', { id: c.userId, name: c.name }, actor.id, `${shared_1.KIND_NAME[c.kind]} · ${c.reason}${reply ? `\n답장: ${reply}` : ''}`);
        return [yes ? `${c.name} 님의 이의 제기를 받아들였어요.` : `${c.name} 님의 이의 제기를 거절했어요. 제재는 그대로예요.`, ...r.notes, told ? '결과를 DM으로 알렸어요.' : 'DM을 보낼 수 없어서, 본인이 받은 주소를 열면 결과가 보여요.'].join('\n');
    }
    finally {
        working.delete(key);
    }
}
async function lift(guild, c, actor) {
    const notes = [], near = (a, b) => Math.abs((a ?? 0) - (b ?? 0)) < 60000, why = `이의 제기 받아들임 (처리: ${(0, shared_1.actorName)(actor)})`;
    const newer = (c.kind === 'ban' || c.kind === 'tempban') && exports.store.get(guild.id).list.some(x => x.userId === c.userId && x.at > c.at && (x.kind === 'ban' || x.kind === 'tempban') && x.state !== 'void' && x.state !== 'accepted');
    const e = sanction_1.store.get(guild.id).log.find(x => x.userId === c.userId && !x.undone && (c.warnAt ? x.warnAt === c.warnAt : (0, sanction_1.stepKind)(x.step) === c.kind && near(x.at, c.at)));
    if (e && !newer)
        await (0, sanction_1.undo)(guild, e.id, actor);
    else if (c.warnAt) {
        const n = (0, moderation_1.warningsOf)(guild.id, c.userId).findIndex(w => w.at === c.warnAt);
        if (n >= 0)
            (0, moderation_1.clearWarnings)(guild.id, c.userId, n + 1);
    }
    if (c.kind === 'timeout') {
        const m = await guild.members.fetch(c.userId).catch(() => null), end = m?.communicationDisabledUntilTimestamp ?? 0;
        if (m && end > Date.now()) {
            if (!c.until || near(end, c.until))
                await m.timeout(null, why);
            else
                notes.push('지금 걸려 있는 타임아웃은 나중에 받은 다른 제재라서 그대로 두었어요.');
        }
    }
    else if (newer)
        notes.push('나중에 다시 차단된 기록이 있어서 지금 차단은 그대로 두었어요.');
    else if (c.kind === 'tempban') {
        if (near(tempban_1.store.get(guild.id).bans[c.userId]?.at, c.at))
            await (0, tempban_1.endTempBan)(guild, c.userId, 'by', actor.id);
    }
    else if (c.kind === 'ban')
        await guild.members.unban(c.userId, why).catch(x => { if (x?.code !== 10026)
            throw x; });
    const out = ['kick', 'ban', 'tempban'].includes(c.kind) && !newer && !await guild.members.fetch(c.userId).catch(() => null);
    const invite = out && exports.store.settings(guild.id).invite ? await (0, tempban_1.makeInvite)(guild, '이의 제기를 받아들여서 다시 들어올 주소') : null;
    if (out && !invite)
        notes.push('초대 주소는 직접 보내 주세요.');
    else if (invite)
        notes.push('본인의 결과 페이지에 초대 주소를 넣었어요.');
    return { invite: invite ?? undefined, notes };
}
const command = {
    data: new discord_js_1.SlashCommandBuilder().setName('이의제기').setDescription('받은 제재가 잘못됐다고 생각하면 사정을 적어서 내요').setDMPermission(false)
        .addSubcommand(s => s.setName('내기').setDescription('내가 받은 제재를 보고 이의 제기를 내요(나에게만 보여요)'))
        .addSubcommand(s => (0, kit_1.addOptions)(s.setName('설정').setDescription('이의 제기를 켜고 끄거나 받는 방법을 정해요(매니저)'), exports.store.fields)),
    execute: (i) => (0, kit_1.answer)(i, async () => {
        if (i.options.getSubcommand() === '설정') {
            (0, kit_1.needStaff)((0, kit_1.actorOf)(i), 'members', 'kickban');
            return (0, kit_1.settingsReply)(i, 'appeal', exports.store);
        }
        const guild = (0, opsShared_1.managerGuild)(i.guild), mine = exports.store.get(guild.id).list.filter(c => c.userId === i.user.id && ['open', 'sent', 'accepted', 'rejected'].includes(shownState(guild.id, c))).slice(0, 5);
        if (!mine.length)
            return '이의 제기를 낼 수 있는 제재가 없어요.';
        const label = { open: '아직 내지 않았어요', sent: '관리진이 보고 있어요', accepted: '받아들여졌어요', rejected: '받아들여지지 않았어요' };
        return {
            embeds: [(0, kit_1.card)('info', '📨 내가 받은 제재', mine.map((c, n) => `**${n + 1}. ${what(c)}** · ${(0, kit_1.stamp)(c.at)}\n사유: ${c.reason}\n${label[c.state]}`).join('\n\n'))],
            components: [(0, kit_1.row)(...mine.map((c, n) => new discord_js_1.ButtonBuilder().setStyle(discord_js_1.ButtonStyle.Link).setLabel(`${n + 1}번 ${c.state === 'open' ? '이의 제기하기' : '결과 보기'}`).setURL(linkOf(c))))],
        };
    }),
};
const REPLY = { reply: kit_1.F.area('', 500, '본인에게 보여 줄 답장', { ph: '비워 두어도 돼요' }) };
const replyIn = (v) => v ? (0, opsShared_1.textIn)(v, 500, '답장', 0) : '';
exports.appeal = {
    id: 'appeal', store: exports.store, commands: [command],
    interact: (i, [step, a, b]) => {
        if (step === 'done')
            return (0, kit_1.answer)(i, () => decide(i.guild, b, a === 'yes', replyIn(i.fields.getTextInputValue('reply').trim()), (0, kit_1.actorOf)(i)));
        try {
            ready(i.guildId, a, (0, kit_1.actorOf)(i));
            (0, kit_1.needStaff)((0, kit_1.actorOf)(i), 'members', 'kickban');
        }
        catch (e) {
            return (0, kit_1.answer)(i, () => { throw e; });
        }
        return i.showModal((0, kit_1.modal)(`appeal:done:${step}:${a}`, step === 'yes' ? '이의 제기 받아들이기' : '이의 제기 거절하기', [{ id: 'reply', label: '본인에게 보여 줄 답장(비워도 돼요)', para: true, max: 500, optional: true }]));
    },
    tick: (client, now) => (0, kit_1.eachGuild)(exports.store, 'manager', client, g => { const l = exports.store.get(g.id).list; if (l.length && l[l.length - 1].at < now - KEEP)
        exports.store.update(g.id, d => { d.list = d.list.filter(c => c.at >= now - KEEP); }); }),
    actions: {
        yes: async (c) => ({ notes: [await decide(c.guild, c.b.id, true, replyIn(c.b.reply), (0, kit_1.actorOf)(c))] }),
        no: async (c) => ({ notes: [await decide(c.guild, c.b.id, false, replyIn(c.b.reply), (0, kit_1.actorOf)(c))] }),
    },
    sections: async (c) => {
        const guild = (0, opsShared_1.managerGuild)(c.guild), s = exports.store.settings(guild.id), { list } = exports.store.get(guild.id), ch = (0, opsShared_1.textChannelOf)(guild, s.channelId);
        const wait = list.filter(x => x.state === 'sent'), open = list.filter(x => shownState(guild.id, x) === 'open').slice(0, 20), done = list.filter(x => x.state === 'accepted' || x.state === 'rejected').slice(0, 20);
        await (0, kit_1.loadPeople)(guild, [...wait, ...open, ...done].flatMap(x => [x.by, x.userId, x.doneBy]));
        const item = (x, rest) => ({ title: x.name, sub: `${shared_1.KIND_NAME[x.kind]} · ${(0, kit_1.kstText)(x.at)} · 처리: ${(0, kit_1.nameOf)(guild, x.by)}`, avatar: (0, kit_1.avatarOf)(guild, x.userId), ...rest });
        const ask = (x, yes) => ({ label: yes ? '받아들이기' : '거절하기', action: yes ? 'appeal.yes' : 'appeal.no', data: { id: x.id }, tone: yes ? 'primary' : undefined, ask: (0, kit_1.fieldViews)(REPLY, (0, kit_1.defaults)(REPLY), guild), askTitle: `${x.name} 님의 이의 제기 ${yes ? '받아들이기' : '거절하기'}`, ok: yes ? '받아들였어요' : '거절했어요' });
        return [
            { kind: 'intro', on: s.enabled, text: '제재할 때 본인에게 이의 제기 주소를 DM으로 보내요. 본인이 웹 페이지에 사정을 적으면 여기와 관리진 채널에 올라오고, 받아들이면 그 제재만 풀어요. 누가 처리했는지는 본인에게 보이지 않아요.', commands: ['/이의제기 내기', '/이의제기 설정'], warn: s.enabled && !ch ? ['이의 제기를 받을 채널이 없어졌어요. 채널을 다시 골라주세요.'] : [] },
            { kind: 'list', title: '답을 기다리는 이의 제기', empty: '지금은 없어요.', items: wait.map(x => item(x, { text: `제재 사유: ${x.reason}\n\n${x.text}`, badge: `${(0, kit_1.kstText)(x.sentAt)}에 냄`, tone: 'warn', buttons: [ask(x, true), ask(x, false)] })) },
            (0, kit_1.formSection)('설정', exports.store.fields, s, guild, { action: 'appeal.save' }),
            { kind: 'list', title: '주소를 보낸 제재', note: 'DM이 막혀 있는 사람에게는 주소를 복사해서 직접 보내 주세요. 주소를 가진 사람은 누구나 낼 수 있으니 본인에게만 보내 주세요.', empty: '아직 없어요.', items: open.map(x => item(x, { text: x.reason, ...(x.dm === false ? { badge: 'DM 막힘', tone: 'warn' } : { badge: `${(0, kit_1.kstText)(x.due)}까지` }), buttons: [{ label: '주소 복사', copy: linkOf(x) ?? '' }] })) },
            { kind: 'list', title: '처리한 이의 제기', empty: '아직 없어요.', items: done.map(x => item(x, { sub: `${shared_1.KIND_NAME[x.kind]} · ${(0, kit_1.kstText)(x.doneAt)} · 처리: ${(0, kit_1.nameOf)(guild, x.doneBy)}`, text: `${x.text}${x.reply ? `\n\n답장: ${x.reply}` : ''}`, badge: x.state === 'accepted' ? '받아들임' : '거절', tone: x.state === 'accepted' ? 'ok' : 'off' })) },
        ];
    },
};
