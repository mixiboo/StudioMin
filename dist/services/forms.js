"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.formPerms = exports.listSubs = exports.formOf = exports.listForms = exports.SUB_KEEP = exports.FORM_MAX = void 0;
exports.saveForm = saveForm;
exports.formPanel = formPanel;
exports.postForm = postForm;
exports.setFormOpen = setFormOpen;
exports.removeForm = removeForm;
exports.submitBlocker = submitBlocker;
exports.submitForm = submitForm;
exports.subCard = subCard;
exports.decideSub = decideSub;
exports.handleFormInteraction = handleFormInteraction;
const botPerms_1 = require("../utils/botPerms");
const discord_js_1 = require("discord.js");
const jsonStore_1 = require("../utils/jsonStore");
const dashboardLink_1 = require("../utils/dashboardLink");
const opsShared_1 = require("./opsShared");
exports.FORM_MAX = 10, exports.SUB_KEEP = 500;
const store = (0, jsonStore_1.guildStore)('FORMS_FILE', 'data/forms.json', () => ({ forms: [], subs: [] }));
const listForms = (guildId) => store.get(guildId).forms;
exports.listForms = listForms;
const formOf = (guildId, id) => (0, exports.listForms)(guildId).find(f => f.id === id);
exports.formOf = formOf;
const listSubs = (guildId) => [...store.get(guildId).subs].reverse();
exports.listSubs = listSubs;
const mustForm = (guildId, id) => { const f = (0, exports.formOf)(guildId, id); if (!f)
    throw new Error('지원서를 찾지 못했어요. 지워졌을 수 있어요.'); return f; };
async function saveForm(guild, input, actor) {
    const old = input.id ? mustForm(guild.id, String(input.id)) : undefined;
    const raw = Array.isArray(input.questions) ? input.questions : [];
    if (raw.length < 1 || raw.length > 5)
        throw new Error('질문은 1~5개를 넣어주세요.');
    const questions = raw.map((q, n) => ({ label: (0, opsShared_1.textIn)(q?.label, 45, `${n + 1}번 질문`), long: q?.long === true, required: q?.required !== false }));
    const base = {
        title: (0, opsShared_1.textIn)(input.title, 45, '제목'), description: input.description ? (0, opsShared_1.textIn)(input.description, 1500, '설명') : '', questions,
        roleId: input.roleId ? (0, opsShared_1.checkRole)(guild, input.roleId, actor).id : undefined, retry: input.retry === true, maxAccept: (0, opsShared_1.intIn)(input.maxAccept ?? 0, 0, 1000, '모집 인원'),
    };
    if (!old && (0, exports.listForms)(guild.id).length >= exports.FORM_MAX)
        throw new Error(`지원서는 ${exports.FORM_MAX}개까지 만들 수 있어요.`);
    let reviewChannelId = (0, opsShared_1.textChannelOf)(guild, input.reviewChannelId ? String(input.reviewChannelId) : undefined)?.id, made = false;
    if (!reviewChannelId) {
        const r = await (0, opsShared_1.ensureStaffChannel)(guild, '📋지원서검토', '멤버들이 낸 지원서가 올라와요.', 'forms');
        reviewChannelId = r.id;
        made = r.made;
    }
    const form = { open: true, by: actor.id, at: Date.now(), id: (0, jsonStore_1.shortId)(), ...old, ...base, reviewChannelId };
    store.update(guild.id, d => { const n = d.forms.findIndex(f => f.id === form.id); if (n >= 0)
        d.forms[n] = form;
    else
        d.forms.push(form); });
    if (old?.messageId)
        await refreshPanel(guild, form.id);
    return { form, made };
}
function formPanel(f, guildId) {
    const e = new discord_js_1.EmbedBuilder().setColor(0x97C9F0).setTitle(`📋 ${f.title}`).setDescription((f.description || '아래 버튼을 눌러 신청해 주세요.').replace(/\\n/g, '\n'))
        .setFooter({ text: f.open ? `질문 ${f.questions.length}개${f.maxAccept ? ` · ${f.maxAccept}명 모집` : ''}` : '지금은 받지 않아요.' });
    const row = new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId(`form:open:${f.id}`).setLabel(f.open ? '신청하기' : '마감').setEmoji('✏️').setStyle(discord_js_1.ButtonStyle.Primary).setDisabled(!f.open));
    return { embeds: [e], components: [row], allowedMentions: { parse: [] } };
}
async function refreshPanel(guild, id) {
    const f = (0, exports.formOf)(guild.id, id), ch = (0, opsShared_1.textChannelOf)((0, opsShared_1.managerGuild)(guild), f?.channelId);
    if (f?.messageId && ch)
        await ch.messages.edit(f.messageId, formPanel(f, guild.id)).catch(() => { });
}
async function postForm(guild, id, channelId) {
    const f = mustForm(guild.id, id), g = (0, opsShared_1.managerGuild)(guild), ch = (0, opsShared_1.textChannelOf)(g, String(channelId ?? ''));
    if (!ch)
        throw new Error('채팅 채널을 선택해주세요.');
    const msg = await ch.send(formPanel(f, guild.id)).catch(() => { throw new Error('패널을 올리지 못했어요. 봇의 보기·메시지 보내기·임베드 권한을 확인해주세요.'); });
    const old = f.messageId ? (0, opsShared_1.textChannelOf)(g, f.channelId) : null;
    if (old && f.messageId)
        await old.messages.delete(f.messageId).catch(() => { });
    store.update(guild.id, d => { const x = d.forms.find(y => y.id === id); if (x) {
        x.channelId = ch.id;
        x.messageId = msg.id;
    } });
}
async function setFormOpen(guild, id, open) {
    mustForm(guild.id, id);
    store.update(guild.id, d => { d.forms.find(f => f.id === id).open = open; });
    await refreshPanel(guild, id);
}
async function removeForm(guild, id) {
    const f = mustForm(guild.id, id);
    store.update(guild.id, d => { d.forms = d.forms.filter(x => x.id !== id); d.subs = d.subs.filter(s => s.formId !== id); });
    const ch = (0, opsShared_1.textChannelOf)((0, opsShared_1.managerGuild)(guild), f.channelId);
    if (ch && f.messageId)
        await ch.messages.delete(f.messageId).catch(() => { });
}
function submitBlocker(guildId, f, userId) {
    if (!f.open)
        return '지금은 신청을 받지 않아요.';
    const mine = store.get(guildId).subs.filter(s => s.formId === f.id && s.userId === userId);
    if (mine.some(s => s.status === 'pending'))
        return '이미 신청했어요. 결과가 나올 때까지 기다려 주세요.';
    if (mine.some(s => s.status === 'accepted'))
        return '이미 합격한 신청이에요.';
    if (mine.length && !f.retry)
        return '이 신청은 한 번만 할 수 있어요.';
    return undefined;
}
function submitForm(guildId, formId, userId, answers, now = Date.now()) {
    const f = mustForm(guildId, formId), why = submitBlocker(guildId, f, userId);
    if (why)
        throw new Error(why);
    const sub = { id: (0, jsonStore_1.shortId)(), formId, userId, at: now, status: 'pending', answers: f.questions.map((q, n) => ({ q: q.label, a: (answers[n] || '').trim().slice(0, 1000) })) };
    store.update(guildId, d => {
        d.subs.push(sub);
        while (d.subs.length > exports.SUB_KEEP) {
            const n = d.subs.findIndex(s => s.status !== 'pending');
            if (n < 0)
                throw new Error('기다리는 신청이 너무 많아요. 관리자에게 알려 주세요.');
            d.subs.splice(n, 1);
        }
    });
    return sub;
}
const STATUS = { pending: '검토 전', accepted: '합격', rejected: '불합격' };
function subCard(guildId, s) {
    const f = (0, exports.formOf)(guildId, s.formId);
    const e = new discord_js_1.EmbedBuilder().setColor(s.status === 'pending' ? 0x97C9F0 : s.status === 'accepted' ? 0x9FE3C4 : 0xA1A6B0).setTitle(`📋 ${f?.title ?? '지워진 지원서'} · ${STATUS[s.status]}`)
        .setDescription(`<@${s.userId}> (${s.userId})`).addFields(s.answers.map(a => ({ name: a.q, value: (0, discord_js_1.escapeMarkdown)(a.a || '(답 없음)').slice(0, 1000) }))).setTimestamp(s.at);
    if (s.by)
        e.addFields({ name: '처리', value: `<@${s.by}> <t:${Math.floor((s.doneAt || s.at) / 1000)}:R>${s.reason ? `\n${(0, discord_js_1.escapeMarkdown)(s.reason)}` : ''}` });
    const rows = s.status === 'pending' ? (0, dashboardLink_1.withDashboard)([new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId(`form:accept:${s.id}`).setLabel('합격').setStyle(discord_js_1.ButtonStyle.Success), new discord_js_1.ButtonBuilder().setCustomId(`form:reject:${s.id}`).setLabel('불합격').setStyle(discord_js_1.ButtonStyle.Danger))], 'forms', guildId) : (0, dashboardLink_1.dashboardRows)([['forms', '대시보드에서 보기', '🌐']], guildId);
    return { embeds: [e], components: rows, allowedMentions: { parse: [] } };
}
async function postSub(guild, s) {
    const ch = (0, opsShared_1.textChannelOf)((0, opsShared_1.managerGuild)(guild), (0, exports.formOf)(guild.id, s.formId)?.reviewChannelId);
    const msg = await ch?.send(subCard(guild.id, s)).catch(() => null);
    if (ch && msg)
        store.update(guild.id, d => { const x = d.subs.find(y => y.id === s.id); if (x) {
            x.cardChannelId = ch.id;
            x.cardMessageId = msg.id;
        } });
    else
        console.error('지원서 검토 카드 전송 실패(대시보드에는 저장됨)');
}
const busy = new Set();
async function decideSub(guild, id, accept, actor, reason = '') {
    const key = `${guild.id}:${id}`;
    if (busy.has(key))
        throw new Error('다른 관리자가 지금 처리하고 있어요.');
    busy.add(key);
    try {
        const s = store.get(guild.id).subs.find(x => x.id === id);
        if (!s)
            throw new Error('신청을 찾지 못했어요.');
        if (s.status !== 'pending')
            throw new Error('이미 처리한 신청이에요.');
        const f = mustForm(guild.id, s.formId), m = await guild.members.fetch(s.userId).catch(() => null);
        if (accept && !m)
            throw new Error('신청한 사람이 이미 서버를 나갔어요.');
        if (accept && f.roleId && m) {
            const role = (0, opsShared_1.checkRole)(guild, f.roleId, actor);
            try {
                await m.roles.add(role, `지원서 합격: ${f.title}`);
            }
            catch {
                throw new Error('합격 역할을 주지 못했어요. 봇의 역할 관리 권한과 역할 순서를 확인해주세요.');
            }
        }
        reason = reason.trim().slice(0, 500);
        const full = store.update(guild.id, d => {
            const x = d.subs.find(y => y.id === id);
            if (x)
                Object.assign(x, { status: accept ? 'accepted' : 'rejected', by: actor.id, doneAt: Date.now(), ...(reason ? { reason } : {}) });
            const form = d.forms.find(y => y.id === f.id);
            const hit = !!form && form.open && form.maxAccept > 0 && d.subs.filter(y => y.formId === f.id && y.status === 'accepted').length >= form.maxAccept;
            if (hit)
                form.open = false;
            return hit;
        });
        const now = store.get(guild.id).subs.find(x => x.id === id), ch = (0, opsShared_1.textChannelOf)((0, opsShared_1.managerGuild)(guild), now.cardChannelId);
        if (ch && now.cardMessageId)
            await ch.messages.edit(now.cardMessageId, subCard(guild.id, now)).catch(() => { });
        if (full)
            await refreshPanel(guild, f.id);
        const dm = await m?.send(`**${guild.name}** 서버의 **${f.title}** 신청 결과: ${accept ? '합격이에요! 🎉' : '아쉽지만 이번에는 함께하지 못하게 됐어요.'}${reason ? `\n남긴 말: ${reason}` : ''}`).then(() => true, () => false);
        await (0, opsShared_1.logOps)(guild, 'opsForm', `📋 지원서 ${accept ? '합격' : '불합격'}`, [{ name: '지원서', value: f.title, inline: true }, { name: '신청한 사람', value: `<@${s.userId}>`, inline: true }, { name: '처리자', value: `<@${actor.id}>`, inline: true }]);
        return `${accept ? '합격' : '불합격'}으로 처리했어요.${dm ? '' : ' 결과 DM은 보내지 못했어요.'}${full ? ' 모집 인원이 차서 신청을 닫았어요.' : ''}`;
    }
    finally {
        busy.delete(key);
    }
}
async function handleFormInteraction(i) {
    if (!('customId' in i) || typeof i.customId !== 'string' || !i.customId.startsWith('form:'))
        return false;
    if (!i.inCachedGuild() || !i.isRepliable())
        return true;
    const [, kind, id] = i.customId.split(':');
    try {
        if (i.isButton() && kind === 'open') {
            const f = mustForm(i.guildId, id), why = submitBlocker(i.guildId, f, i.user.id);
            if (why)
                throw new Error(why);
            await i.showModal(new discord_js_1.ModalBuilder().setCustomId(`form:send:${f.id}`).setTitle(f.title).addLabelComponents(f.questions.map((q, n) => new discord_js_1.LabelBuilder().setLabel(q.label).setTextInputComponent(new discord_js_1.TextInputBuilder().setCustomId(`q${n}`).setStyle(q.long ? discord_js_1.TextInputStyle.Paragraph : discord_js_1.TextInputStyle.Short).setMaxLength(q.long ? 1000 : 200).setRequired(q.required)))));
            return true;
        }
        if (i.isButton() && (kind === 'accept' || kind === 'reject') && !(0, opsShared_1.isStaff)(i.member, 'forms'))
            throw new Error('지원서를 맡은 사람이나 매니저 이상만 처리할 수 있어요.');
        if (i.isButton() && kind === 'reject') {
            await i.showModal(new discord_js_1.ModalBuilder().setCustomId(`form:why:${id}`).setTitle('불합격 처리').addLabelComponents(new discord_js_1.LabelBuilder().setLabel('남길 말 (선택)').setDescription('신청한 사람에게 DM으로 같이 보내요.').setTextInputComponent(new discord_js_1.TextInputBuilder().setCustomId('reason').setStyle(discord_js_1.TextInputStyle.Paragraph).setMaxLength(500).setRequired(false))));
            return true;
        }
        await i.deferReply({ ephemeral: true });
        if (i.isModalSubmit() && kind === 'send') {
            const f = mustForm(i.guildId, id);
            const s = submitForm(i.guildId, id, i.user.id, f.questions.map((_, n) => { try {
                return i.fields.getTextInputValue(`q${n}`);
            }
            catch {
                return '';
            } }));
            await postSub(i.guild, s);
            await i.editReply(`✅ **${(0, discord_js_1.escapeMarkdown)(f.title)}** 신청을 보냈어요. 결과는 DM으로 알려 줄게요.`);
        }
        else if (i.isButton() && kind === 'accept')
            await i.editReply(await decideSub(i.guild, id, true, { id: i.user.id, member: i.member }));
        else if (i.isModalSubmit() && kind === 'why') {
            if (!(0, opsShared_1.isStaff)(i.member, 'forms'))
                throw new Error('지원서를 맡은 사람이나 매니저 이상만 처리할 수 있어요.');
            await i.editReply(await decideSub(i.guild, id, false, { id: i.user.id, member: i.member }, i.fields.getTextInputValue('reason')));
        }
        else
            await i.editReply('알 수 없는 버튼이에요.');
    }
    catch (e) {
        const content = (0, botPerms_1.whyFailed)(e, '처리하지 못했어요. 잠시 뒤 다시 해 주세요.');
        if (i.deferred)
            await i.editReply(content);
        else if (!i.replied)
            await i.reply({ content, ephemeral: true });
    }
    return true;
}
const formPerms = (guild) => ({ manageRoles: !!guild.members.me?.permissions.has(discord_js_1.PermissionFlagsBits.ManageRoles) });
exports.formPerms = formPerms;
(0, jsonStore_1.onUserDelete)('지원서', (guildId, userId) => {
    const mine = store.get(guildId).subs.filter(s => s.userId === userId);
    if (!mine.length)
        return false;
    store.update(guildId, d => { d.subs = d.subs.filter(s => s.userId !== userId); });
    return mine.flatMap((s) => s.cardChannelId && s.cardMessageId ? [[s.cardChannelId, s.cardMessageId]] : []);
});
