"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.messageLink = exports.reportsAgainst = exports.reportOf = exports.listReports = exports.reportSettings = exports.REPORT_ACTIONS = exports.REPORT_CATEGORIES = void 0;
exports.setReportSettings = setReportSettings;
exports.saveReportSettings = saveReportSettings;
exports.addReport = addReport;
exports.reportCard = reportCard;
exports.postReportCard = postReportCard;
exports.handleReport = handleReport;
exports.openReportModal = openReportModal;
exports.handleReportInteraction = handleReportInteraction;
const settingWatch_1 = require("../utils/settingWatch");
const botPerms_1 = require("../utils/botPerms");
const discord_js_1 = require("discord.js");
const jsonStore_1 = require("../utils/jsonStore");
const dashboardLink_1 = require("../utils/dashboardLink");
const moderation_1 = require("./moderation");
const opsShared_1 = require("./opsShared");
const sanctionNotice_1 = require("./sanctionNotice");
exports.REPORT_CATEGORIES = { abuse: '욕설·비방', spam: '도배·광고', nsfw: '음란·혐오 내용', scam: '사기·피싱 링크', privacy: '개인정보 노출', other: '기타' };
exports.REPORT_ACTIONS = { done: '처리 완료', reject: '문제없음', warn: '경고', timeout: '1시간 타임아웃', delete: '메시지 삭제' };
const KEEP = 300;
const store = (0, jsonStore_1.guildStore)('REPORTS_FILE', 'data/reports.json', () => ({ settings: {}, reports: [] }));
const reportSettings = (guildId) => ({ enabled: false, cooldownSec: 60, notifyReporter: true, ...store.get(guildId).settings });
exports.reportSettings = reportSettings;
function setReportSettings(guildId, patch) {
    const next = { ...(0, exports.reportSettings)(guildId), ...patch };
    if (!Number.isInteger(next.cooldownSec) || next.cooldownSec < 0 || next.cooldownSec > 3600)
        throw new Error('신고 간격은 0~3600초로 입력해주세요.');
    if (next.enabled && !next.channelId)
        throw new Error('신고를 받을 채널을 먼저 정해주세요.');
    const before = (0, exports.reportSettings)(guildId);
    store.update(guildId, d => { d.settings = next; });
    (0, settingWatch_1.settingChanged)('reports', guildId, before, next);
    return next;
}
async function saveReportSettings(guild, patch) {
    let made = false;
    const next = { ...(0, exports.reportSettings)(guild.id), ...patch };
    if (next.enabled && !(0, opsShared_1.textChannelOf)(guild, next.channelId)) {
        const r = await (0, opsShared_1.ensureStaffChannel)(guild, '🚨신고함', '멤버들이 보낸 신고가 올라와요.', 'safety');
        next.channelId = r.id;
        made = r.made;
    }
    return { settings: setReportSettings(guild.id, next), made };
}
const listReports = (guildId) => [...store.get(guildId).reports].reverse();
exports.listReports = listReports;
const reportOf = (guildId, id) => store.get(guildId).reports.find(r => r.id === id);
exports.reportOf = reportOf;
const reportsAgainst = (guildId, userId) => store.get(guildId).reports.filter(r => r.targetId === userId && r.status !== 'rejected');
exports.reportsAgainst = reportsAgainst;
const lastAt = new Map();
function addReport(guildId, input, now = Date.now()) {
    const s = (0, exports.reportSettings)(guildId);
    if (!s.enabled)
        throw new Error('이 서버는 아직 신고 기능을 켜지 않았어요. 관리자에게 직접 알려 주세요.');
    if (input.reporterId === input.targetId)
        throw new Error('나 자신은 신고할 수 없어요.');
    if (!(input.category in exports.REPORT_CATEGORIES))
        throw new Error('신고 이유를 골라주세요.');
    const list = store.get(guildId).reports;
    const same = list.some(r => r.status === 'open' && r.reporterId === input.reporterId && r.targetId === input.targetId && r.messageId === input.messageId);
    if (same)
        throw new Error('이미 신고한 내용이에요. 관리진이 확인하고 있어요.');
    const key = `${guildId}:${input.reporterId}`, wait = (lastAt.get(key) || 0) + s.cooldownSec * 1000 - now;
    if (wait > 0)
        throw new Error(`신고는 ${s.cooldownSec}초에 한 번 할 수 있어요. ${Math.ceil(wait / 1000)}초 뒤에 다시 해 주세요.`);
    const report = { ...input, detail: input.detail.slice(0, 500), content: input.content?.slice(0, 1000), attachments: input.attachments?.slice(0, 5), id: (0, jsonStore_1.shortId)(), at: now, status: 'open', steps: [] };
    store.update(guildId, d => {
        d.reports.push(report);
        while (d.reports.length > KEEP) {
            const n = d.reports.findIndex(r => r.status !== 'open');
            d.reports.splice(n < 0 ? 0 : n, 1);
        }
    });
    lastAt.set(key, now);
    if (lastAt.size > 2000)
        for (const [k, at] of lastAt)
            if (at < now - 3600000)
                lastAt.delete(k);
    return report;
}
const messageLink = (guildId, r) => r.channelId && r.messageId ? `https://discord.com/channels/${guildId}/${r.channelId}/${r.messageId}` : null;
exports.messageLink = messageLink;
function reportCard(guildId, r) {
    const link = (0, exports.messageLink)(guildId, r), done = r.status !== 'open';
    const e = new discord_js_1.EmbedBuilder().setColor(r.status === 'open' ? 0xF29A9A : r.status === 'done' ? 0x9FE3C4 : 0xA1A6B0)
        .setTitle(`🚨 신고 · ${exports.REPORT_CATEGORIES[r.category]}${done ? (r.status === 'done' ? ' (처리 완료)' : ' (문제없음)') : ''}`)
        .addFields({ name: '신고 대상', value: `<@${r.targetId}>\n경고 ${(0, moderation_1.warningsOf)(guildId, r.targetId).length}회 · 신고 ${(0, exports.reportsAgainst)(guildId, r.targetId).length}번`, inline: true }, { name: '신고한 사람', value: `<@${r.reporterId}>`, inline: true }, ...(r.channelId ? [{ name: '채널', value: `<#${r.channelId}>`, inline: true }] : []), ...(r.detail ? [{ name: '설명', value: r.detail }] : [])).setFooter({ text: `신고 번호 ${r.id}` }).setTimestamp(r.at);
    if (r.messageId)
        e.setDescription(`**신고된 메시지**\n${(r.content || '(글 없음)').slice(0, 1000)}${r.attachments?.length ? `\n📎 첨부 ${r.attachments.length}개` : ''}`);
    if (r.steps.length)
        e.addFields({ name: '처리 기록', value: r.steps.map(s => `${exports.REPORT_ACTIONS[s.action]} · <@${s.by}> <t:${Math.floor(s.at / 1000)}:R>`).join('\n').slice(0, 1000) });
    const btn = (a, style) => new discord_js_1.ButtonBuilder().setCustomId(`report:do:${a}:${r.id}`).setLabel(exports.REPORT_ACTIONS[a]).setStyle(style);
    const rows = [];
    if (!done) {
        rows.push(new discord_js_1.ActionRowBuilder().addComponents(btn('done', discord_js_1.ButtonStyle.Success), btn('reject', discord_js_1.ButtonStyle.Secondary), btn('warn', discord_js_1.ButtonStyle.Danger), btn('timeout', discord_js_1.ButtonStyle.Danger), ...(r.messageId ? [btn('delete', discord_js_1.ButtonStyle.Danger)] : [])));
    }
    if (link)
        rows.push(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setStyle(discord_js_1.ButtonStyle.Link).setURL(link).setLabel('메시지로 가기')));
    return { embeds: [e], components: (0, dashboardLink_1.withDashboard)(rows, 'reports', guildId), allowedMentions: { parse: [] } };
}
async function postReportCard(guild, r) {
    const s = (0, exports.reportSettings)(guild.id), g = (0, opsShared_1.managerGuild)(guild), ch = (0, opsShared_1.textChannelOf)(g, s.channelId);
    if (!ch)
        return false;
    const card = reportCard(guild.id, r), ping = s.pingRoleId;
    const msg = await ch.send({ ...card, ...(ping ? { content: `<@&${ping}>`, allowedMentions: { roles: [ping] } } : {}) }).catch(() => null);
    if (!msg)
        return false;
    store.update(guild.id, d => { const x = d.reports.find(y => y.id === r.id); if (x) {
        x.cardChannelId = ch.id;
        x.cardMessageId = msg.id;
    } });
    return true;
}
async function refreshCard(guild, id) {
    const r = (0, exports.reportOf)(guild.id, id), ch = (0, opsShared_1.textChannelOf)((0, opsShared_1.managerGuild)(guild), r?.cardChannelId);
    if (r?.cardMessageId && ch)
        await ch.messages.edit(r.cardMessageId, reportCard(guild.id, r)).catch(() => { });
}
const busy = new Set();
async function handleReport(guild, id, action, actor) {
    const key = `${guild.id}:${id}`;
    if (!Object.keys(exports.REPORT_ACTIONS).includes(action))
        throw new Error('할 작업을 골라주세요.');
    if (busy.has(key))
        throw new Error('다른 관리자가 지금 처리하고 있어요.');
    busy.add(key);
    try {
        const r = (0, exports.reportOf)(guild.id, id);
        if (!r)
            throw new Error('신고를 찾지 못했어요.');
        if (r.status !== 'open')
            throw new Error('이미 처리가 끝난 신고예요.');
        let text = '';
        if (action === 'warn' || action === 'timeout') {
            (0, opsShared_1.needPerm)(actor, discord_js_1.PermissionFlagsBits.ModerateMembers, '멤버 타임아웃', ['safety', 'members']);
            const target = await guild.members.fetch(r.targetId).catch(() => null);
            if (!target)
                throw new Error('신고당한 사람이 이미 서버를 나갔어요.');
            if (target.user.bot)
                throw new Error('봇에게는 경고나 타임아웃을 줄 수 없어요.');
            (0, opsShared_1.checkAbove)(actor, target);
            const why = `신고 처리: ${exports.REPORT_CATEGORIES[r.category]}`;
            if (action === 'warn') {
                const w = await (0, moderation_1.addWarning)(target, why, actor.id, actor.member ?? undefined);
                text = `경고를 줬어요. 누적 ${w.count}회. ${(0, moderation_1.warnResultText)(w)}`.trim();
            }
            else {
                const block = (0, moderation_1.timeoutBlocker)(target, await guild.members.fetchMe(), actor.member ?? undefined);
                if (block)
                    throw new Error(block);
                await (0, sanctionNotice_1.withNotice)(guild, { kind: 'timeout', userId: target.id, reason: why, by: actor.id, until: Date.now() + 3600000 }, () => target.timeout(3600000, `${why} (${actor.id})`));
                text = '1시간 동안 타임아웃했어요.';
            }
        }
        else if (action === 'delete') {
            (0, opsShared_1.needPerm)(actor, discord_js_1.PermissionFlagsBits.ManageMessages, '메시지 관리', ['safety', 'automod']);
            const ch = r.channelId ? await guild.channels.fetch(r.channelId).catch(() => null) : null;
            if (!r.messageId || !ch?.isTextBased())
                throw new Error('메시지를 찾지 못했어요.');
            try {
                await ch.messages.delete(r.messageId);
            }
            catch (e) {
                throw new Error(e.code === 10008 ? '이미 지워진 메시지예요.' : '메시지를 지우지 못했어요. 봇의 메시지 관리 권한을 확인해주세요.');
            }
            text = '메시지를 지웠어요.';
        }
        else
            text = action === 'done' ? '신고를 처리 완료로 바꿨어요.' : '문제없음으로 닫았어요.';
        store.update(guild.id, d => {
            const x = d.reports.find(y => y.id === id);
            if (!x)
                return;
            x.steps.push({ action, by: actor.id, at: Date.now() });
            if (action === 'done')
                x.status = 'done';
            else if (action === 'reject')
                x.status = 'rejected';
        });
        await refreshCard(guild, id);
        if (action === 'done' || action === 'reject') {
            await (0, opsShared_1.logOps)(guild, 'opsReport', `🚨 신고 ${exports.REPORT_ACTIONS[action]}`, [{ name: '대상', value: `<@${r.targetId}>`, inline: true }, { name: '이유', value: exports.REPORT_CATEGORIES[r.category], inline: true }, { name: '처리자', value: `<@${actor.id}>`, inline: true }]);
            if ((0, exports.reportSettings)(guild.id).notifyReporter) {
                const m = await guild.members.fetch(r.reporterId).catch(() => null);
                await m?.send(`**${guild.name}** 서버에 보낸 신고를 관리진이 확인했어요. 알려 줘서 고마워요.`).catch(() => { });
            }
        }
        return text;
    }
    finally {
        busy.delete(key);
    }
}
const drafts = new Map();
async function openReportModal(i) {
    const say = (content) => i.reply({ content, ephemeral: true });
    if (!i.inCachedGuild())
        return say('서버에서만 신고할 수 있어요.');
    if (!(0, exports.reportSettings)(i.guildId).enabled)
        return say('이 서버는 아직 신고 기능을 켜지 않았어요. 관리자에게 직접 알려 주세요.');
    const now = Date.now(), draft = { targetId: '', by: i.user.id, until: now + 15 * 60000 };
    if (i.isMessageContextMenuCommand()) {
        const m = i.targetMessage;
        Object.assign(draft, { targetId: m.author.id, channelId: m.channelId, messageId: m.id, content: m.content || m.embeds[0]?.description || '', attachments: [...m.attachments.values()].map(a => a.url) });
    }
    else if (i.isUserContextMenuCommand())
        draft.targetId = i.targetUser.id;
    if (draft.targetId === i.user.id)
        return say('나 자신은 신고할 수 없어요.');
    if (draft.targetId === i.client.user.id)
        return say('저는 신고할 수 없어요. 문제가 있으면 관리자에게 알려 주세요.');
    for (const [k, v] of drafts)
        if (v.until < now)
            drafts.delete(k);
    const id = (0, jsonStore_1.shortId)();
    drafts.set(id, draft);
    await i.showModal(new discord_js_1.ModalBuilder().setCustomId(`report:new:${id}`).setTitle('신고하기').addLabelComponents(new discord_js_1.LabelBuilder().setLabel('신고 이유').setStringSelectMenuComponent(new discord_js_1.StringSelectMenuBuilder().setCustomId('category').setPlaceholder('이유를 골라 주세요').addOptions(Object.entries(exports.REPORT_CATEGORIES).map(([value, label]) => ({ value, label })))), new discord_js_1.LabelBuilder().setLabel('설명 (선택)').setDescription('관리진만 볼 수 있어요. 상대에게는 알려지지 않아요.').setTextInputComponent(new discord_js_1.TextInputBuilder().setCustomId('detail').setStyle(discord_js_1.TextInputStyle.Paragraph).setMaxLength(500).setRequired(false))));
}
async function handleReportInteraction(i) {
    if (!('customId' in i) || typeof i.customId !== 'string' || !i.customId.startsWith('report:'))
        return false;
    if (!i.inCachedGuild() || !i.isRepliable())
        return true;
    const [, kind, a, b] = i.customId.split(':');
    await i.deferReply({ ephemeral: true });
    try {
        if (i.isModalSubmit() && kind === 'new') {
            const d = drafts.get(a);
            if (!d || d.by !== i.user.id || d.until < Date.now())
                throw new Error('신고 창을 연 지 오래됐어요. 다시 신고해 주세요.');
            const r = addReport(i.guildId, { reporterId: i.user.id, targetId: d.targetId, channelId: d.channelId, messageId: d.messageId, content: d.content, attachments: d.attachments, category: i.fields.getStringSelectValues('category')[0], detail: i.fields.getTextInputValue('detail').trim() });
            drafts.delete(a);
            const posted = await postReportCard(i.guild, r);
            if (!posted)
                console.error('신고 카드 전송 실패(대시보드에는 저장됨)');
            await i.editReply('🚨 신고를 접수했어요. 관리진이 확인할게요. 상대에게는 알려지지 않아요.');
        }
        else if (i.isButton() && kind === 'do') {
            if (!(0, opsShared_1.isStaff)(i.member, 'safety'))
                throw new Error('신고함을 맡은 사람이나 매니저 이상만 신고를 처리할 수 있어요.');
            await i.editReply(await handleReport(i.guild, b, a, { id: i.user.id, member: i.member }));
        }
        else
            await i.editReply('알 수 없는 버튼이에요.');
    }
    catch (e) {
        await i.editReply((0, botPerms_1.whyFailed)(e, '신고를 처리하지 못했어요. 잠시 뒤 다시 해 주세요.'));
    }
    return true;
}
