"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sanction = exports.store = void 0;
exports.nextStep = nextStep;
exports.give = give;
exports.undo = undo;
const discord_js_1 = require("discord.js");
const moderation_1 = require("../../services/moderation");
const opsShared_1 = require("../../services/opsShared");
const sanctionNotice_1 = require("../../services/sanctionNotice");
const dashboardLink_1 = require("../../utils/dashboardLink");
const josa_1 = require("../../utils/josa");
const kit_1 = require("../kit");
const shared_1 = require("./shared");
const tempban_1 = require("./tempban");
const STEPS = {
    warn: { label: '경고', kind: 'warn' },
    ...Object.fromEntries([['t10', 10, '10분'], ['t60', 60, '1시간'], ['t360', 360, '6시간'], ['t1440', 1440, '1일'], ['t4320', 4320, '3일'], ['t10080', 10080, '7일'], ['t40320', 40320, '28일']].map(([k, minutes, l]) => [k, { label: `${l} 타임아웃`, kind: 'timeout', minutes }])),
    kick: { label: '추방', kind: 'kick' },
    ...Object.fromEntries([1, 3, 7, 14, 30, 90].map(d => [`b${d}`, { label: `${d}일 차단`, kind: 'tempban', minutes: d * 1440 }])),
    ban: { label: '영구 차단', kind: 'ban' },
};
const NEED = { warn: [discord_js_1.PermissionFlagsBits.ModerateMembers, '멤버 타임아웃'], timeout: [discord_js_1.PermissionFlagsBits.ModerateMembers, '멤버 타임아웃'], kick: [discord_js_1.PermissionFlagsBits.KickMembers, '멤버 추방'], ban: [discord_js_1.PermissionFlagsBits.BanMembers, '멤버 차단'], tempban: [discord_js_1.PermissionFlagsBits.BanMembers, '멤버 차단'] };
const CHOICES = Object.fromEntries(Object.entries(STEPS).map(([k, s]) => [k, s.label])), LATER = { '': '앞과 같게', ...CHOICES };
const COLS = {
    name: kit_1.F.text('', 30, '규칙 이름', { min: 1, ph: '도배·광고' }), desc: kit_1.F.text('', 100, '설명', { ph: '같은 글이나 광고를 되풀이해요' }),
    s1: kit_1.F.select('warn', CHOICES, '첫 번째 제재'), s2: kit_1.F.select('', LATER, '두 번째'), s3: kit_1.F.select('', LATER, '세 번째'), s4: kit_1.F.select('', LATER, '네 번째부터'),
    days: kit_1.F.int(90, 0, 365, '세는 기간', { unit: '일', hint: '이만큼 지나면 다시 첫 번째부터예요. 0이면 계속 세요' }),
};
const start = (name, desc, s1, s2 = '', s3 = '', s4 = '') => ({ name, desc, s1, s2, s3, s4, days: 90 });
exports.store = (0, kit_1.featureStore)('sanction', {
    rules: kit_1.F.rows(COLS, 20, '규칙', { add: '규칙 더하기', hint: '이름을 바꾸면 처음부터 다시 세요', def: [
            start('욕설·비하', '다른 사람을 욕하거나 깎아내려요', 'warn', 't60', 't1440', 'b7'), start('도배·광고', '같은 글이나 광고를 되풀이해요', 'warn', 't360', 't4320', 'b30'),
            start('분쟁 유도', '싸움을 붙이거나 편을 갈라요', 'warn', 't1440', 'b7', 'ban'), start('부적절한 사진·글', '야하거나 잔인한 것을 올려요', 't1440', 'b7', 'ban'), start('개인정보 유출', '다른 사람의 정보를 허락 없이 올려요', 'b7', 'ban'),
        ] }),
    dm: kit_1.F.toggle(true, '제재할 때 본인에게 알리기', { hint: '어긴 규칙과 몇 번째인지 DM으로 보내요' }),
}, () => ({ log: [], posted: null }), {
    check: n => { const names = n.rules.map(r => r.name); if (new Set(names).size !== names.length)
        throw new Error('같은 이름의 규칙이 있어요. 이름을 다르게 적어 주세요.'); if (!names.length)
        throw new Error('규칙을 하나 이상 적어 주세요.'); },
    after: async (guild) => { const g = (0, opsShared_1.managerGuild)(guild), p = exports.store.get(g.id).posted; if (p)
        await (0, opsShared_1.textChannelOf)(g, p.channelId)?.messages.edit(p.messageId, { embeds: [table(g)] }).catch(() => { }); },
});
const ruleOf = (guildId, name) => { const r = exports.store.settings(guildId).rules.find(x => x.name === name); if (!r)
    throw new Error('그런 규칙이 없어요. 규칙을 다시 골라주세요.'); return r; };
const stepsOf = (r) => { const out = [r.s1]; for (const s of [r.s2, r.s3, r.s4])
    out.push(s || out[out.length - 1]); return out; };
function nextStep(guildId, userId, name, now = Date.now()) {
    const r = ruleOf(guildId, name), n = 1 + exports.store.get(guildId).log.filter(x => x.userId === userId && x.rule === name && !x.undone && (!r.days || x.at > now - r.days * 86400000)).length;
    const key = stepsOf(r)[Math.min(n, 4) - 1];
    return { n, key, step: STEPS[key], rule: r };
}
const stairs = (r) => { const s = stepsOf(r); let end = 3; while (end > 0 && s[end] === s[end - 1])
    end--; return s.slice(0, end + 1).map((k, n) => `${n + 1}번째${n === end && end < 3 ? '부터' : ''} ${STEPS[k].label}`.replace(/^1번째부터 /, '1번째 ')).join(' → '); };
function table(guild) {
    const rules = exports.store.settings(guild.id).rules;
    return (0, kit_1.card)('info', '📋 제재 기준표', rules.map((r, n) => `**${n + 1}. ${r.name}**${r.desc ? ` · ${r.desc}` : ''}\n${stairs(r)}${r.days ? ` (${r.days}일 동안 세요)` : ''}`).join('\n\n'));
}
async function give(g, userId, name, memo, actor) {
    const guild = (0, opsShared_1.managerGuild)(g);
    ruleOf(guild.id, name);
    const { user, member } = await (0, shared_1.findTarget)(guild, userId, actor);
    const { n, key, step, rule } = nextStep(guild.id, user.id, String(name)), s = exports.store.settings(guild.id), reason = (rule.name + (memo ? `: ${memo}` : '')).slice(0, 200), now = Date.now(), why = `${reason} (${n}번째, 처리: ${(0, shared_1.actorName)(actor)})`.slice(0, 500);
    (0, opsShared_1.needPerm)(actor, ...NEED[step.kind]);
    const e = { id: now.toString(36) + Math.random().toString(36).slice(2, 5), userId: user.id, name: member?.displayName ?? user.username, rule: rule.name, n, step: key, memo, at: now, by: actor.id };
    const here = () => { if (!member)
        throw new Error(`서버에 없는 사람에게는 ${(0, josa_1.josa)(step.label, '을', '를')} 할 수 없어요.`); if (user.bot)
        throw new Error('봇에게는 할 수 없어요.'); return member; };
    let extra = '';
    if (step.kind === 'warn') {
        const r = await (0, moderation_1.addWarning)(here(), reason, actor.id, actor.member ?? undefined), list = (0, moderation_1.warningsOf)(guild.id, user.id);
        e.warnAt = list[list.length - 1]?.at;
        if (r.punishment)
            extra = (0, moderation_1.warnResultText)(r);
        if (s.dm && !(0, moderation_1.autoModSettings)(guild.id).dmNotice)
            await tell(guild, user, rule, n, step, memo);
    }
    else if (step.kind === 'tempban') {
        const r = await (0, tempban_1.addTempBan)(guild, user.id, step.minutes * 60000, `${reason} (${n}번째)`, actor);
        e.until = r.until;
    }
    else {
        const m = step.kind === 'ban' ? member : here(), until = step.minutes ? now + step.minutes * 60000 : undefined;
        const no = step.kind === 'timeout' ? (0, moderation_1.timeoutBlocker)(m, await guild.members.fetchMe(), actor.member ?? undefined) : m && (step.kind === 'kick' ? !m.kickable : !m.bannable) ? `봇이 이 멤버를 ${step.label}할 수 없어요. 봇 권한과 역할 순서를 확인해 주세요.` : undefined;
        if (no)
            throw new Error(no);
        const notice = await (0, sanctionNotice_1.noticeSanction)(guild, { kind: step.kind, userId: user.id, reason: `${reason} (${n}번째)`, by: actor.id, until }, false);
        if (s.dm)
            await tell(guild, user, rule, n, step, memo, notice?.url, until);
        try {
            if (step.kind === 'timeout')
                await m.timeout(step.minutes * 60000, why);
            else if (step.kind === 'kick')
                await m.kick(why);
            else
                await guild.members.ban(user.id, { reason: why });
        }
        catch (x) {
            notice?.drop();
            throw x;
        }
        e.until = until;
    }
    exports.store.update(guild.id, d => { d.log = [e, ...d.log].slice(0, 2000); });
    (0, shared_1.logSanction)(guild, '📋 기준표 제재', step.kind, { id: user.id, name: e.name }, actor.id, `${rule.name} ${n}번째 → ${step.label}${memo ? `\n${memo}` : ''}`);
    return { entry: e, text: `**${e.name}** 님은 '${rule.name}' ${n}번째라서 **${step.label}** 처리했어요.${memo ? `\n메모: ${memo}` : ''}${extra ? `\n${extra}` : ''}` };
}
async function tell(guild, user, r, n, step, memo, url, until) {
    const next = STEPS[stepsOf(r)[Math.min(n + 1, 4) - 1]], text = `어긴 규칙: **${r.name}** (${n}번째)${r.desc ? `\n${r.desc}` : ''}\n제재: **${step.label}**${until ? ` · ${(0, kit_1.stamp)(until)}에 풀려요` : ''}${memo ? `\n설명: ${memo}` : ''}\n\n다음에 또 어기면 ${next.label}이에요.`;
    await user.send({ embeds: [(0, kit_1.card)('warn', `${guild.name} 서버에서 알려요`, text)], components: url ? [new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setStyle(discord_js_1.ButtonStyle.Link).setLabel('이의 제기하기').setURL(url))] : [] }).catch(() => { });
}
async function undo(g, id, actor) {
    const guild = (0, opsShared_1.managerGuild)(g), e = exports.store.get(guild.id).log.find(x => x.id === id);
    if (!e)
        throw new Error('기록을 찾을 수 없어요.');
    if (e.undone)
        throw new Error('이미 되돌린 제재예요.');
    const step = STEPS[e.step] ?? STEPS.warn;
    (0, opsShared_1.needPerm)(actor, ...NEED[step.kind]);
    if (step.kind === 'warn') {
        const n = (0, moderation_1.warningsOf)(guild.id, e.userId).findIndex(w => w.at === e.warnAt);
        if (n >= 0)
            (0, moderation_1.clearWarnings)(guild.id, e.userId, n + 1);
    }
    else if (step.kind === 'timeout') {
        const m = await guild.members.fetch(e.userId).catch(() => null), end = m?.communicationDisabledUntilTimestamp ?? 0;
        if (m && end > Date.now() && Math.abs(end - (e.until ?? 0)) < 60000)
            await m.timeout(null, `기준표 제재 되돌리기 (처리: ${(0, shared_1.actorName)(actor)})`);
    }
    else if (step.kind === 'tempban') {
        if (tempban_1.store.get(guild.id).bans[e.userId])
            await (0, tempban_1.endTempBan)(guild, e.userId, 'by', actor.id);
    }
    else if (step.kind === 'ban')
        await guild.members.unban(e.userId, `기준표 제재 되돌리기 (처리: ${(0, shared_1.actorName)(actor)})`).catch(x => { if (x?.code !== 10026)
            throw x; });
    exports.store.update(guild.id, d => { d.log = d.log.map(x => x.id === id ? { ...x, undone: { by: actor.id, at: Date.now() } } : x); });
    (0, shared_1.logSanction)(guild, '↩️ 제재 되돌리기', 'undo', { id: e.userId, name: e.name }, actor.id, `${e.rule} ${e.n}번째 ${step.label}`);
    return `↩️ ${e.name} 님의 '${e.rule}' ${(0, josa_1.josa)(step.label, '을', '를')} 되돌렸어요.${step.kind === 'kick' ? ' 추방은 되돌릴 수 없어서 횟수에서만 뺐어요. 초대 주소를 보내 주세요.' : ''}`;
}
async function post(g, channelId) {
    const guild = (0, opsShared_1.managerGuild)(g), ch = (0, opsShared_1.textChannelOf)(guild, String(channelId ?? ''));
    if (!ch)
        throw new Error('표를 올릴 채널을 골라주세요.');
    const old = exports.store.get(guild.id).posted, m = await ch.send({ embeds: [table(guild)] });
    exports.store.update(guild.id, d => { d.posted = { channelId: ch.id, messageId: m.id }; });
    if (old)
        await (0, opsShared_1.textChannelOf)(guild, old.channelId)?.messages.delete(old.messageId).catch(() => { });
    return ch;
}
const line = (guildId, userId, r) => { const x = nextStep(guildId, userId, r.name); return `이번이 ${x.n}번째, ${x.step.label}`; };
const history = (guild, userId) => exports.store.get(guild.id).log.filter(x => x.userId === userId).slice(0, 15).map(x => `• ${(0, kit_1.stamp)(x.at, 'D')} **${x.rule}** ${x.n}번째 · ${STEPS[x.step]?.label ?? x.step}${x.undone ? ' (되돌림)' : ''} · 처리 <@${x.by}>${x.memo ? `\n  ${x.memo}` : ''}`).join('\n');
const userOpt = (o) => o.setName('유저').setDescription('대상').setRequired(true);
const data = new discord_js_1.SlashCommandBuilder().setName('제재').setDescription('어긴 규칙만 고르면 기준표대로 제재해요').setDMPermission(false).setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ModerateMembers)
    .addSubcommand(s => s.setName('주기').setDescription('규칙을 고르면 몇 번째인지 세서 알맞은 제재를 해요').addUserOption(userOpt)
    .addStringOption(o => o.setName('규칙').setDescription('어긴 규칙').setRequired(true).setAutocomplete(true)).addStringOption(o => o.setName('메모').setDescription('무슨 일이 있었는지. 본인에게도 보여요').setMaxLength(150)))
    .addSubcommand(s => s.setName('기록').setDescription('이 멤버가 받은 제재를 봐요').addUserOption(userOpt))
    .addSubcommand(s => s.setName('취소').setDescription('이 멤버가 마지막에 받은 제재를 되돌려요').addUserOption(userOpt))
    .addSubcommand(s => s.setName('기준표').setDescription('기준표를 보거나 채널에 올려요').addChannelOption(o => o.setName('채널').setDescription('고르면 그 채널에 올려요')));
const command = {
    data,
    autocomplete: async (i) => {
        const q = i.options.getFocused().trim(), id = String(i.options.get('유저')?.value ?? ''), rules = i.guildId ? exports.store.settings(i.guildId).rules : [];
        await i.respond(rules.filter(r => r.name.includes(q)).slice(0, 25).map(r => ({ name: `${r.name} · ${id ? line(i.guildId, id, r) : stairs(r)}`.slice(0, 100), value: r.name })));
    },
    execute: (i) => {
        const sub = i.options.getSubcommand(), guild = i.guild, a = (0, kit_1.actorOf)(i);
        return (0, kit_1.answer)(i, async () => {
            if (sub === '기준표') {
                const ch = i.options.getChannel('채널');
                if (!ch)
                    return { embeds: [table(guild)], components: (0, dashboardLink_1.withDashboard)([], 'sanctions', guild.id) };
                (0, kit_1.needStaff)(a.member);
                return `<#${(await post(guild, ch.id)).id}>에 기준표를 올렸어요. 규칙을 바꾸면 올린 표도 바뀌어요.`;
            }
            const user = i.options.getUser('유저', true);
            if (sub === '주기')
                return (await give(guild, user.id, i.options.getString('규칙', true), (i.options.getString('메모') ?? '').trim(), a)).text;
            if (sub === '기록')
                return { embeds: [(0, kit_1.card)('info', `📋 ${(0, kit_1.nameOf)(guild, user.id)} 님이 받은 제재`, history(guild, user.id) || '기준표로 받은 제재가 없어요.')], components: (0, dashboardLink_1.withDashboard)([], 'sanctions', guild.id) };
            const last = exports.store.get(guild.id).log.find(x => x.userId === user.id && !x.undone);
            if (!last)
                throw new Error('되돌릴 제재가 없어요.');
            return undo(guild, last.id, a);
        }, { public: sub === '주기' || sub === '취소' });
    },
};
const menu = {
    data: new discord_js_1.ContextMenuCommandBuilder().setName('기준표로 제재').setType(discord_js_1.ApplicationCommandType.User).setDMPermission(false).setDefaultMemberPermissions(discord_js_1.PermissionFlagsBits.ModerateMembers),
    execute: i => (0, kit_1.answer)(i, async () => {
        (0, kit_1.needStaff)(i.member);
        const guild = i.guild, { user, member } = await (0, shared_1.findTarget)((0, opsShared_1.managerGuild)(guild), i.targetId, (0, kit_1.actorOf)(i)), rules = exports.store.settings(guild.id).rules;
        const pick = new discord_js_1.StringSelectMenuBuilder().setCustomId(`sanction:pick:${user.id}`).setPlaceholder('어긴 규칙을 골라 주세요').addOptions(rules.map(r => ({ label: r.name, value: r.name, description: line(guild.id, user.id, r).slice(0, 100) })));
        return { embeds: [(0, kit_1.card)('warn', `📋 ${member?.displayName ?? user.username} 님이 어긴 규칙`, history(guild, user.id).slice(0, 1500) || '아직 기준표로 받은 제재가 없어요.')], components: [new discord_js_1.ActionRowBuilder().addComponents(pick)] };
    }),
};
const itemOf = (guild, e) => ({
    title: e.name, sub: `${(0, kit_1.kstText)(e.at)} · 처리: ${(0, kit_1.nameOf)(guild, e.by)}`, text: `${e.rule} ${e.n}번째${e.memo ? `\n${e.memo}` : ''}`, avatar: (0, kit_1.avatarOf)(guild, e.userId), badge: e.undone ? '되돌림' : STEPS[e.step]?.label ?? e.step, tone: e.undone ? 'off' : undefined,
    buttons: e.undone ? [] : [{ label: '되돌리기', action: 'sanction.undo', data: { id: e.id }, confirm: `${e.name} 님의 제재를 되돌릴까요? 횟수에서도 빠져요.`, ok: '되돌렸어요' }],
});
exports.sanction = {
    id: 'sanction', store: exports.store, commands: [command], menus: [menu],
    interact: (i, [what, userId, ...rest]) => {
        if (what === 'pick')
            return i.showModal((0, kit_1.modal)(`sanction:give:${userId}:${i.values[0]}`, `${i.values[0]} 제재하기`, [{ id: 'memo', label: '무슨 일이 있었나요? (본인에게도 보여요)', para: true, max: 150, optional: true }]));
        return (0, kit_1.answer)(i, async () => { (0, kit_1.needStaff)(i.member); return (await give(i.guild, userId, rest.join(':'), i.fields.getTextInputValue('memo').trim(), (0, kit_1.actorOf)(i))).text; });
    },
    actions: {
        preview: async (c) => {
            const guild = (0, opsShared_1.managerGuild)(c.guild), { user, member } = await (0, shared_1.findTarget)(guild, c.b.userId, (0, kit_1.actorOf)(c)), { n, step, rule } = nextStep(guild.id, user.id, String(c.b.rule)), memo = String(c.b.memo ?? '').trim().slice(0, 150), name = member?.displayName ?? user.username;
            return { title: '이렇게 제재할까요?', show: [{ kind: 'note', tone: 'warn', title: `${name} 님 · ${step.label}`, text: `'${rule.name}' 규칙을 이번에 어기면 ${n}번째예요.\n기준표: ${stairs(rule)}${memo ? `\n설명: ${memo}` : ''}`, buttons: [{ label: `${step.label} 하기`, action: 'sanction.give', data: { userId: user.id, rule: rule.name, memo }, tone: 'danger', ok: '제재했어요' }] }] };
        },
        give: async (c) => { const r = await give(c.guild, c.b.userId, c.b.rule, String(c.b.memo ?? '').trim().slice(0, 150), (0, kit_1.actorOf)(c)); return { notes: [r.text.replace(/\*\*/g, '')] }; },
        undo: async (c) => ({ notes: [await undo(c.guild, String(c.b.id ?? ''), (0, kit_1.actorOf)(c))] }),
        post: async (c) => { const ch = await post(c.guild, c.b.channelId); return { notes: [`#${ch.name} 채널에 올렸어요. 규칙을 바꾸면 올린 표도 바뀌어요.`] }; },
    },
    sections: async (c) => {
        const s = exports.store.settings(c.guild.id), d = exports.store.get(c.guild.id), log = d.log.slice(0, 30), posted = (0, opsShared_1.textChannelOf)(c.guild, d.posted?.channelId);
        await (0, kit_1.loadPeople)(c.guild, log.flatMap(x => [x.by, x.userId]));
        const NEW = { userId: kit_1.F.member('어긴 멤버', { must: true, byId: true }), memo: kit_1.F.text('', 150, '무슨 일이 있었나요?', { ph: '본인에게도 보여요' }) }, fields = (0, kit_1.fieldViews)(NEW, (0, kit_1.defaults)(NEW), c.guild);
        const rule = { key: 'rule', t: 'select', label: '어긴 규칙', value: s.rules[0]?.name, opts: s.rules.map(r => [r.name, r.name]) };
        return [
            { kind: 'intro', text: '규칙마다 몇 번째 어겼을 때 무슨 제재를 할지 정해 두면, 규칙만 골라도 알맞은 제재가 나가요. 누가 처리해도 똑같아요.', commands: ['/제재 주기', '멤버 우클릭 → 앱 → 기준표로 제재'], warn: (0, kit_1.missingPerms)(c.guild, 'ModerateMembers', 'KickMembers', 'BanMembers') },
            { kind: 'form', title: '기준표로 제재하기', fields: [fields[0], rule, fields[1]], action: 'sanction.preview', button: '몇 번째인지 보기', fresh: false },
            (0, kit_1.formSection)('기준표', exports.store.fields, s, c.guild, { action: 'sanction.save' }),
            { kind: 'note', title: '서버 사람들에게 기준표 보여 주기', text: posted ? `지금은 #${posted.name} 채널에 올라가 있어요. 규칙을 바꾸면 올린 표도 바뀌어요.` : '채널에 올려 두면 누구나 볼 수 있어요. 규칙을 바꾸면 올린 표도 바뀌어요.', buttons: [{ label: posted ? '다시 올리기' : '채널에 올리기', action: 'sanction.post', ask: (0, kit_1.fieldViews)({ channelId: kit_1.F.channel('올릴 채널', { must: true }) }, { channelId: posted?.id ?? '' }, c.guild), askTitle: '기준표 올리기' }] },
            { kind: 'list', title: '최근 제재', empty: '아직 기준표로 제재한 적이 없어요.', items: log.map(e => itemOf(c.guild, e)) },
        ];
    },
};
