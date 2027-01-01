import { settingChanged } from '../utils/settingWatch';
import { whyFailed } from '../utils/botPerms';
import {
    ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, LabelBuilder, ModalBuilder, PermissionFlagsBits, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle,
    type ContextMenuCommandInteraction, type Guild, type GuildMember, type Interaction,
} from 'discord.js';
import { guildStore, shortId } from '../utils/jsonStore';
import { withDashboard } from '../utils/dashboardLink';
import { addWarning, timeoutBlocker, warnResultText, warningsOf } from './moderation';
import { checkAbove, ensureStaffChannel, isStaff, logOps, managerGuild, needPerm, textChannelOf, type Actor } from './opsShared';
import { withNotice } from './sanctionNotice';

// 신고 시스템: 메시지나 멤버를 우클릭 → 앱 → 신고하기. 관리자 채널에 카드가 올라오고, 버튼이나 대시보드에서 처리해요.
// 신고한 사람은 관리진만 볼 수 있고, 신고당한 사람에게는 알리지 않아요.

export const REPORT_CATEGORIES: Record<string, string> = { abuse: '욕설·비방', spam: '도배·광고', nsfw: '음란·혐오 내용', scam: '사기·피싱 링크', privacy: '개인정보 노출', other: '기타' };
export type ReportAction = 'done' | 'reject' | 'warn' | 'timeout' | 'delete';
export const REPORT_ACTIONS: Record<ReportAction, string> = { done: '처리 완료', reject: '문제없음', warn: '경고', timeout: '1시간 타임아웃', delete: '메시지 삭제' };
export interface ReportSettings { enabled: boolean; channelId?: string; pingRoleId?: string; cooldownSec: number; notifyReporter: boolean }
export interface Report {
    id: string; at: number; reporterId: string; targetId: string; category: string; detail: string;
    channelId?: string; messageId?: string; content?: string; attachments?: string[];
    status: 'open' | 'done' | 'rejected'; steps: { action: ReportAction; by: string; at: number }[];
    cardChannelId?: string; cardMessageId?: string;
}
type Data = { settings: Partial<ReportSettings>; reports: Report[] };
const KEEP = 300;
const store = guildStore<Data>('REPORTS_FILE', 'data/reports.json', () => ({ settings: {}, reports: [] }));

export const reportSettings = (guildId: string): ReportSettings => ({ enabled: false, cooldownSec: 60, notifyReporter: true, ...store.get(guildId).settings });
export function setReportSettings(guildId: string, patch: Partial<ReportSettings>) {
    const next = { ...reportSettings(guildId), ...patch };
    if (!Number.isInteger(next.cooldownSec) || next.cooldownSec < 0 || next.cooldownSec > 3600) throw new Error('신고 간격은 0~3600초로 입력해주세요.');
    if (next.enabled && !next.channelId) throw new Error('신고를 받을 채널을 먼저 정해주세요.');
    const before = reportSettings(guildId); store.update(guildId, d => { d.settings = next; }); settingChanged('reports', guildId, before, next);
    return next;
}
/** 켤 때 채널이 없으면 관리진만 보는 #🚨신고함을 만들어요. */
export async function saveReportSettings(guild: Guild, patch: Partial<ReportSettings>) {
    let made = false;
    const next = { ...reportSettings(guild.id), ...patch };
    if (next.enabled && !textChannelOf(guild, next.channelId)) { const r = await ensureStaffChannel(guild, '🚨신고함', '멤버들이 보낸 신고가 올라와요.', 'safety'); next.channelId = r.id; made = r.made; }
    return { settings: setReportSettings(guild.id, next), made };
}
/** 최근 신고부터 돌려줘요. */
export const listReports = (guildId: string) => [...store.get(guildId).reports].reverse();
export const reportOf = (guildId: string, id: string) => store.get(guildId).reports.find(r => r.id === id);
/** 이 멤버가 받은 신고 중 '문제없음'이 아닌 것 */
export const reportsAgainst = (guildId: string, userId: string) => store.get(guildId).reports.filter(r => r.targetId === userId && r.status !== 'rejected');

const lastAt = new Map<string, number>();
/** 신고를 저장해요. 끝난 오래된 신고부터 지워서 300개까지만 남겨요. */
export function addReport(guildId: string, input: Omit<Report, 'id' | 'at' | 'status' | 'steps'>, now = Date.now()): Report {
    const s = reportSettings(guildId);
    if (!s.enabled) throw new Error('이 서버는 아직 신고 기능을 켜지 않았어요. 관리자에게 직접 알려 주세요.');
    if (input.reporterId === input.targetId) throw new Error('나 자신은 신고할 수 없어요.');
    if (!(input.category in REPORT_CATEGORIES)) throw new Error('신고 이유를 골라주세요.');
    const list = store.get(guildId).reports;
    const same = list.some(r => r.status === 'open' && r.reporterId === input.reporterId && r.targetId === input.targetId && r.messageId === input.messageId);
    if (same) throw new Error('이미 신고한 내용이에요. 관리진이 확인하고 있어요.');
    const key = `${guildId}:${input.reporterId}`, wait = (lastAt.get(key) || 0) + s.cooldownSec * 1000 - now;
    if (wait > 0) throw new Error(`신고는 ${s.cooldownSec}초에 한 번 할 수 있어요. ${Math.ceil(wait / 1000)}초 뒤에 다시 해 주세요.`);
    const report: Report = { ...input, detail: input.detail.slice(0, 500), content: input.content?.slice(0, 1000), attachments: input.attachments?.slice(0, 5), id: shortId(), at: now, status: 'open', steps: [] };
    store.update(guildId, d => {
        d.reports.push(report);
        while (d.reports.length > KEEP) { const n = d.reports.findIndex(r => r.status !== 'open'); d.reports.splice(n < 0 ? 0 : n, 1); }
    });
    lastAt.set(key, now);
    if (lastAt.size > 2000) for (const [k, at] of lastAt) if (at < now - 3_600_000) lastAt.delete(k);
    return report;
}

export const messageLink = (guildId: string, r: Report) => r.channelId && r.messageId ? `https://discord.com/channels/${guildId}/${r.channelId}/${r.messageId}` : null;
export function reportCard(guildId: string, r: Report) {
    const link = messageLink(guildId, r), done = r.status !== 'open';
    const e = new EmbedBuilder().setColor(r.status === 'open' ? 0xF29A9A : r.status === 'done' ? 0x9FE3C4 : 0xA1A6B0)
        .setTitle(`🚨 신고 · ${REPORT_CATEGORIES[r.category]}${done ? (r.status === 'done' ? ' (처리 완료)' : ' (문제없음)') : ''}`)
        .addFields(
            { name: '신고 대상', value: `<@${r.targetId}>\n경고 ${warningsOf(guildId, r.targetId).length}회 · 신고 ${reportsAgainst(guildId, r.targetId).length}번`, inline: true },
            { name: '신고한 사람', value: `<@${r.reporterId}>`, inline: true },
            ...(r.channelId ? [{ name: '채널', value: `<#${r.channelId}>`, inline: true }] : []),
            ...(r.detail ? [{ name: '설명', value: r.detail }] : []),
        ).setFooter({ text: `신고 번호 ${r.id}` }).setTimestamp(r.at);
    if (r.messageId) e.setDescription(`**신고된 메시지**\n${(r.content || '(글 없음)').slice(0, 1000)}${r.attachments?.length ? `\n📎 첨부 ${r.attachments.length}개` : ''}`);
    if (r.steps.length) e.addFields({ name: '처리 기록', value: r.steps.map(s => `${REPORT_ACTIONS[s.action]} · <@${s.by}> <t:${Math.floor(s.at / 1000)}:R>`).join('\n').slice(0, 1000) });
    const btn = (a: ReportAction, style: ButtonStyle) => new ButtonBuilder().setCustomId(`report:do:${a}:${r.id}`).setLabel(REPORT_ACTIONS[a]).setStyle(style);
    const rows: ActionRowBuilder<ButtonBuilder>[] = [];
    if (!done) {
        rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(btn('done', ButtonStyle.Success), btn('reject', ButtonStyle.Secondary), btn('warn', ButtonStyle.Danger), btn('timeout', ButtonStyle.Danger), ...(r.messageId ? [btn('delete', ButtonStyle.Danger)] : [])));
    }
    if (link) rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(link).setLabel('메시지로 가기')));
    return { embeds: [e], components: withDashboard(rows, 'reports', guildId), allowedMentions: { parse: [] as never[] } };
}

export async function postReportCard(guild: Guild, r: Report) {
    const s = reportSettings(guild.id), g = managerGuild(guild), ch = textChannelOf(g, s.channelId);
    if (!ch) return false;
    const card = reportCard(guild.id, r), ping = s.pingRoleId;
    const msg = await ch.send({ ...card, ...(ping ? { content: `<@&${ping}>`, allowedMentions: { roles: [ping] } } : {}) }).catch(() => null);
    if (!msg) return false;
    store.update(guild.id, d => { const x = d.reports.find(y => y.id === r.id); if (x) { x.cardChannelId = ch.id; x.cardMessageId = msg.id; } });
    return true;
}
async function refreshCard(guild: Guild, id: string) {
    const r = reportOf(guild.id, id), ch = textChannelOf(managerGuild(guild), r?.cardChannelId);
    if (r?.cardMessageId && ch) await ch.messages.edit(r.cardMessageId, reportCard(guild.id, r)).catch(() => {});
}

const busy = new Set<string>();
/** 신고를 처리해요(디스코드 버튼·대시보드 공용). 경고·타임아웃·삭제를 해도 신고는 '처리 완료'를 눌러야 끝나요. */
export async function handleReport(guild: Guild, id: string, action: ReportAction, actor: Actor): Promise<string> {
    const key = `${guild.id}:${id}`;
    if (!Object.keys(REPORT_ACTIONS).includes(action)) throw new Error('할 작업을 골라주세요.');
    if (busy.has(key)) throw new Error('다른 관리자가 지금 처리하고 있어요.');
    busy.add(key);
    try {
        const r = reportOf(guild.id, id);
        if (!r) throw new Error('신고를 찾지 못했어요.');
        if (r.status !== 'open') throw new Error('이미 처리가 끝난 신고예요.');
        let text = '';
        if (action === 'warn' || action === 'timeout') {
            needPerm(actor, PermissionFlagsBits.ModerateMembers, '멤버 타임아웃', ['safety', 'members']);
            const target = await guild.members.fetch(r.targetId).catch(() => null);
            if (!target) throw new Error('신고당한 사람이 이미 서버를 나갔어요.');
            if (target.user.bot) throw new Error('봇에게는 경고나 타임아웃을 줄 수 없어요.');
            checkAbove(actor, target);
            const why = `신고 처리: ${REPORT_CATEGORIES[r.category]}`;
            if (action === 'warn') { const w = await addWarning(target, why, actor.id, actor.member ?? undefined); text = `경고를 줬어요. 누적 ${w.count}회. ${warnResultText(w)}`.trim(); }
            else {
                const block = timeoutBlocker(target, await guild.members.fetchMe(), actor.member ?? undefined);
                if (block) throw new Error(block);
                await withNotice(guild, { kind: 'timeout', userId: target.id, reason: why, by: actor.id, until: Date.now() + 3_600_000 }, () => target.timeout(3_600_000, `${why} (${actor.id})`)); text = '1시간 동안 타임아웃했어요.';
            }
        } else if (action === 'delete') {
            needPerm(actor, PermissionFlagsBits.ManageMessages, '메시지 관리', ['safety', 'automod']);
            const ch = r.channelId ? await guild.channels.fetch(r.channelId).catch(() => null) : null;
            if (!r.messageId || !ch?.isTextBased()) throw new Error('메시지를 찾지 못했어요.');
            try { await ch.messages.delete(r.messageId); } catch (e) { throw new Error((e as { code?: number }).code === 10008 ? '이미 지워진 메시지예요.' : '메시지를 지우지 못했어요. 봇의 메시지 관리 권한을 확인해주세요.'); }
            text = '메시지를 지웠어요.';
        } else text = action === 'done' ? '신고를 처리 완료로 바꿨어요.' : '문제없음으로 닫았어요.';
        store.update(guild.id, d => {
            const x = d.reports.find(y => y.id === id); if (!x) return;
            x.steps.push({ action, by: actor.id, at: Date.now() });
            if (action === 'done') x.status = 'done'; else if (action === 'reject') x.status = 'rejected';
        });
        await refreshCard(guild, id);
        if (action === 'done' || action === 'reject') {
            await logOps(guild, 'opsReport', `🚨 신고 ${REPORT_ACTIONS[action]}`, [{ name: '대상', value: `<@${r.targetId}>`, inline: true }, { name: '이유', value: REPORT_CATEGORIES[r.category], inline: true }, { name: '처리자', value: `<@${actor.id}>`, inline: true }]);
            if (reportSettings(guild.id).notifyReporter) {
                const m = await guild.members.fetch(r.reporterId).catch(() => null);
                await m?.send(`**${guild.name}** 서버에 보낸 신고를 관리진이 확인했어요. 알려 줘서 고마워요.`).catch(() => {});
            }
        }
        return text;
    } finally { busy.delete(key); }
}

// 신고 창을 여는 동안 메시지가 지워져도 내용이 남게, 우클릭한 순간의 내용을 잠깐 기억해요.
type Draft = Pick<Report, 'targetId' | 'channelId' | 'messageId' | 'content' | 'attachments'> & { by: string; until: number };
const drafts = new Map<string, Draft>();
export async function openReportModal(i: ContextMenuCommandInteraction) {
    const say = (content: string) => i.reply({ content, ephemeral: true });
    if (!i.inCachedGuild()) return say('서버에서만 신고할 수 있어요.');
    if (!reportSettings(i.guildId).enabled) return say('이 서버는 아직 신고 기능을 켜지 않았어요. 관리자에게 직접 알려 주세요.');
    const now = Date.now(), draft: Draft = { targetId: '', by: i.user.id, until: now + 15 * 60_000 };
    if (i.isMessageContextMenuCommand()) {
        const m = i.targetMessage;
        Object.assign(draft, { targetId: m.author.id, channelId: m.channelId, messageId: m.id, content: m.content || m.embeds[0]?.description || '', attachments: [...m.attachments.values()].map(a => a.url) });
    } else if (i.isUserContextMenuCommand()) draft.targetId = i.targetUser.id;
    if (draft.targetId === i.user.id) return say('나 자신은 신고할 수 없어요.');
    if (draft.targetId === i.client.user.id) return say('저는 신고할 수 없어요. 문제가 있으면 관리자에게 알려 주세요.');
    for (const [k, v] of drafts) if (v.until < now) drafts.delete(k);
    const id = shortId(); drafts.set(id, draft);
    await i.showModal(new ModalBuilder().setCustomId(`report:new:${id}`).setTitle('신고하기').addLabelComponents(
        new LabelBuilder().setLabel('신고 이유').setStringSelectMenuComponent(new StringSelectMenuBuilder().setCustomId('category').setPlaceholder('이유를 골라 주세요').addOptions(Object.entries(REPORT_CATEGORIES).map(([value, label]) => ({ value, label })))),
        new LabelBuilder().setLabel('설명 (선택)').setDescription('관리진만 볼 수 있어요. 상대에게는 알려지지 않아요.').setTextInputComponent(new TextInputBuilder().setCustomId('detail').setStyle(TextInputStyle.Paragraph).setMaxLength(500).setRequired(false)),
    ));
}

export async function handleReportInteraction(i: Interaction): Promise<boolean> {
    if (!('customId' in i) || typeof i.customId !== 'string' || !i.customId.startsWith('report:')) return false;
    if (!i.inCachedGuild() || !i.isRepliable()) return true;
    const [, kind, a, b] = i.customId.split(':');
    await i.deferReply({ ephemeral: true });
    try {
        if (i.isModalSubmit() && kind === 'new') {
            const d = drafts.get(a);
            if (!d || d.by !== i.user.id || d.until < Date.now()) throw new Error('신고 창을 연 지 오래됐어요. 다시 신고해 주세요.');
            const r = addReport(i.guildId, { reporterId: i.user.id, targetId: d.targetId, channelId: d.channelId, messageId: d.messageId, content: d.content, attachments: d.attachments, category: i.fields.getStringSelectValues('category')[0], detail: i.fields.getTextInputValue('detail').trim() });
            drafts.delete(a);
            const posted = await postReportCard(i.guild, r);
            if (!posted) console.error('신고 카드 전송 실패(대시보드에는 저장됨)');
            await i.editReply('🚨 신고를 접수했어요. 관리진이 확인할게요. 상대에게는 알려지지 않아요.');
        } else if (i.isButton() && kind === 'do') {
            if (!isStaff(i.member as GuildMember, 'safety')) throw new Error('신고함을 맡은 사람이나 매니저 이상만 신고를 처리할 수 있어요.');
            await i.editReply(await handleReport(i.guild, b, a as ReportAction, { id: i.user.id, member: i.member }));
        } else await i.editReply('알 수 없는 버튼이에요.');
    } catch (e) { await i.editReply(whyFailed(e, '신고를 처리하지 못했어요. 잠시 뒤 다시 해 주세요.')); }
    return true;
}
