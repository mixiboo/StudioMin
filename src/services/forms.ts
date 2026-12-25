import { whyFailed } from '../utils/botPerms';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, LabelBuilder, ModalBuilder, PermissionFlagsBits, TextInputBuilder, TextInputStyle, escapeMarkdown, type Guild, type Interaction } from 'discord.js';
import { guildStore, shortId, onUserDelete, type PostRef } from '../utils/jsonStore';
import { dashboardRows, withDashboard } from '../utils/dashboardLink';
import { checkRole, ensureStaffChannel, intIn, isStaff, logOps, managerGuild, textChannelOf, textIn, type Actor } from './opsShared';

// 지원서·신청 폼: 채널에 올린 패널의 버튼을 누르면 질문 창이 열려요. 낸 지원서는 검토 채널과 대시보드에서 합격·불합격으로 처리해요.

export interface Question { label: string; long: boolean; required: boolean }
export interface Form {
    id: string; title: string; description: string; questions: Question[]; open: boolean;
    channelId?: string; messageId?: string; reviewChannelId?: string; roleId?: string;
    retry: boolean;       // 결과가 나온 뒤 다시 낼 수 있는지
    maxAccept: number;    // 합격 인원이 차면 자동으로 닫아요. 0이면 제한 없음
    by: string; at: number;
}
export interface Submission { id: string; formId: string; userId: string; answers: { q: string; a: string }[]; at: number; status: 'pending' | 'accepted' | 'rejected'; by?: string; doneAt?: number; reason?: string; cardChannelId?: string; cardMessageId?: string }
type Data = { forms: Form[]; subs: Submission[] };
export const FORM_MAX = 10, SUB_KEEP = 500;
const store = guildStore<Data>('FORMS_FILE', 'data/forms.json', () => ({ forms: [], subs: [] }));

export const listForms = (guildId: string) => store.get(guildId).forms;
export const formOf = (guildId: string, id: string) => listForms(guildId).find(f => f.id === id);
export const listSubs = (guildId: string) => [...store.get(guildId).subs].reverse();
const mustForm = (guildId: string, id: string) => { const f = formOf(guildId, id); if (!f) throw new Error('지원서를 찾지 못했어요. 지워졌을 수 있어요.'); return f; };

export interface FormInput { id?: unknown; title?: unknown; description?: unknown; questions?: unknown; reviewChannelId?: unknown; roleId?: unknown; retry?: unknown; maxAccept?: unknown }
export async function saveForm(guild: Guild, input: FormInput, actor: Actor) {
    const old = input.id ? mustForm(guild.id, String(input.id)) : undefined;
    const raw = Array.isArray(input.questions) ? input.questions as { label?: unknown; long?: unknown; required?: unknown }[] : [];
    // 디스코드 창에는 질문을 5개까지, 질문 글은 45자까지 넣을 수 있어요.
    if (raw.length < 1 || raw.length > 5) throw new Error('질문은 1~5개를 넣어주세요.');
    const questions = raw.map((q, n) => ({ label: textIn(q?.label, 45, `${n + 1}번 질문`), long: q?.long === true, required: q?.required !== false }));
    const base = {
        title: textIn(input.title, 45, '제목'), description: input.description ? textIn(input.description, 1500, '설명') : '', questions,
        roleId: input.roleId ? checkRole(guild, input.roleId, actor).id : undefined, retry: input.retry === true, maxAccept: intIn(input.maxAccept ?? 0, 0, 1000, '모집 인원'),
    };
    if (!old && listForms(guild.id).length >= FORM_MAX) throw new Error(`지원서는 ${FORM_MAX}개까지 만들 수 있어요.`);
    let reviewChannelId = textChannelOf(guild, input.reviewChannelId ? String(input.reviewChannelId) : undefined)?.id, made = false;
    if (!reviewChannelId) { const r = await ensureStaffChannel(guild, '📋지원서검토', '멤버들이 낸 지원서가 올라와요.', 'forms'); reviewChannelId = r.id; made = r.made; }
    const form: Form = { open: true, by: actor.id, at: Date.now(), id: shortId(), ...old, ...base, reviewChannelId };
    store.update(guild.id, d => { const n = d.forms.findIndex(f => f.id === form.id); if (n >= 0) d.forms[n] = form; else d.forms.push(form); });
    if (old?.messageId) await refreshPanel(guild, form.id);
    return { form, made };
}
export function formPanel(f: Form, guildId: string) {
    const e = new EmbedBuilder().setColor(0x97C9F0).setTitle(`📋 ${f.title}`).setDescription((f.description || '아래 버튼을 눌러 신청해 주세요.').replace(/\\n/g, '\n'))
        .setFooter({ text: f.open ? `질문 ${f.questions.length}개${f.maxAccept ? ` · ${f.maxAccept}명 모집` : ''}` : '지금은 받지 않아요.' });
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setCustomId(`form:open:${f.id}`).setLabel(f.open ? '신청하기' : '마감').setEmoji('✏️').setStyle(ButtonStyle.Primary).setDisabled(!f.open));
    return { embeds: [e], components: [row], allowedMentions: { parse: [] as never[] } };
}
async function refreshPanel(guild: Guild, id: string) {
    const f = formOf(guild.id, id), ch = textChannelOf(managerGuild(guild), f?.channelId);
    if (f?.messageId && ch) await ch.messages.edit(f.messageId, formPanel(f, guild.id)).catch(() => {});
}
export async function postForm(guild: Guild, id: string, channelId: unknown) {
    const f = mustForm(guild.id, id), g = managerGuild(guild), ch = textChannelOf(g, String(channelId ?? ''));
    if (!ch) throw new Error('채팅 채널을 선택해주세요.');
    const msg = await ch.send(formPanel(f, guild.id)).catch(() => { throw new Error('패널을 올리지 못했어요. 봇의 보기·메시지 보내기·임베드 권한을 확인해주세요.'); });
    const old = f.messageId ? textChannelOf(g, f.channelId) : null;
    if (old && f.messageId) await old.messages.delete(f.messageId).catch(() => {});
    store.update(guild.id, d => { const x = d.forms.find(y => y.id === id); if (x) { x.channelId = ch.id; x.messageId = msg.id; } });
}
export async function setFormOpen(guild: Guild, id: string, open: boolean) {
    mustForm(guild.id, id);
    store.update(guild.id, d => { d.forms.find(f => f.id === id)!.open = open; });
    await refreshPanel(guild, id);
}
/** 지원서와 그 지원서로 낸 답변을 지우고, 올려 둔 패널도 내려요. */
export async function removeForm(guild: Guild, id: string) {
    const f = mustForm(guild.id, id);
    store.update(guild.id, d => { d.forms = d.forms.filter(x => x.id !== id); d.subs = d.subs.filter(s => s.formId !== id); });
    const ch = textChannelOf(managerGuild(guild), f.channelId);
    if (ch && f.messageId) await ch.messages.delete(f.messageId).catch(() => {});
}
/** 낼 수 없으면 이유를 돌려줘요. */
export function submitBlocker(guildId: string, f: Form, userId: string): string | undefined {
    if (!f.open) return '지금은 신청을 받지 않아요.';
    const mine = store.get(guildId).subs.filter(s => s.formId === f.id && s.userId === userId);
    if (mine.some(s => s.status === 'pending')) return '이미 신청했어요. 결과가 나올 때까지 기다려 주세요.';
    if (mine.some(s => s.status === 'accepted')) return '이미 합격한 신청이에요.';
    if (mine.length && !f.retry) return '이 신청은 한 번만 할 수 있어요.';
    return undefined;
}
export function submitForm(guildId: string, formId: string, userId: string, answers: string[], now = Date.now()): Submission {
    const f = mustForm(guildId, formId), why = submitBlocker(guildId, f, userId);
    if (why) throw new Error(why);
    const sub: Submission = { id: shortId(), formId, userId, at: now, status: 'pending', answers: f.questions.map((q, n) => ({ q: q.label, a: (answers[n] || '').trim().slice(0, 1000) })) };
    store.update(guildId, d => {
        d.subs.push(sub);
        while (d.subs.length > SUB_KEEP) { const n = d.subs.findIndex(s => s.status !== 'pending'); if (n < 0) throw new Error('기다리는 신청이 너무 많아요. 관리자에게 알려 주세요.'); d.subs.splice(n, 1); }
    });
    return sub;
}
const STATUS = { pending: '검토 전', accepted: '합격', rejected: '불합격' } as const;
export function subCard(guildId: string, s: Submission) {
    const f = formOf(guildId, s.formId);
    const e = new EmbedBuilder().setColor(s.status === 'pending' ? 0x97C9F0 : s.status === 'accepted' ? 0x9FE3C4 : 0xA1A6B0).setTitle(`📋 ${f?.title ?? '지워진 지원서'} · ${STATUS[s.status]}`)
        .setDescription(`<@${s.userId}> (${s.userId})`).addFields(s.answers.map(a => ({ name: a.q, value: escapeMarkdown(a.a || '(답 없음)').slice(0, 1000) }))).setTimestamp(s.at);
    if (s.by) e.addFields({ name: '처리', value: `<@${s.by}> <t:${Math.floor((s.doneAt || s.at) / 1000)}:R>${s.reason ? `\n${escapeMarkdown(s.reason)}` : ''}` });
    const rows = s.status === 'pending' ? withDashboard([new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setCustomId(`form:accept:${s.id}`).setLabel('합격').setStyle(ButtonStyle.Success), new ButtonBuilder().setCustomId(`form:reject:${s.id}`).setLabel('불합격').setStyle(ButtonStyle.Danger))], 'forms', guildId) : dashboardRows([['forms', '대시보드에서 보기', '🌐']], guildId);
    return { embeds: [e], components: rows, allowedMentions: { parse: [] as never[] } };
}
async function postSub(guild: Guild, s: Submission) {
    const ch = textChannelOf(managerGuild(guild), formOf(guild.id, s.formId)?.reviewChannelId);
    const msg = await ch?.send(subCard(guild.id, s)).catch(() => null);
    if (ch && msg) store.update(guild.id, d => { const x = d.subs.find(y => y.id === s.id); if (x) { x.cardChannelId = ch.id; x.cardMessageId = msg.id; } });
    else console.error('지원서 검토 카드 전송 실패(대시보드에는 저장됨)');
}
const busy = new Set<string>();
export async function decideSub(guild: Guild, id: string, accept: boolean, actor: Actor, reason = ''): Promise<string> {
    const key = `${guild.id}:${id}`;
    if (busy.has(key)) throw new Error('다른 관리자가 지금 처리하고 있어요.');
    busy.add(key);
    try {
        const s = store.get(guild.id).subs.find(x => x.id === id);
        if (!s) throw new Error('신청을 찾지 못했어요.');
        if (s.status !== 'pending') throw new Error('이미 처리한 신청이에요.');
        const f = mustForm(guild.id, s.formId), m = await guild.members.fetch(s.userId).catch(() => null);
        if (accept && !m) throw new Error('신청한 사람이 이미 서버를 나갔어요.');
        // 역할을 못 주면 합격으로 바꾸지 않아요(합격인데 역할이 없는 상태를 막으려고).
        if (accept && f.roleId && m) { const role = checkRole(guild, f.roleId, actor); try { await m.roles.add(role, `지원서 합격: ${f.title}`); } catch { throw new Error('합격 역할을 주지 못했어요. 봇의 역할 관리 권한과 역할 순서를 확인해주세요.'); } }
        reason = reason.trim().slice(0, 500);
        const full = store.update(guild.id, d => {
            const x = d.subs.find(y => y.id === id); if (x) Object.assign(x, { status: accept ? 'accepted' : 'rejected', by: actor.id, doneAt: Date.now(), ...(reason ? { reason } : {}) });
            const form = d.forms.find(y => y.id === f.id);
            const hit = !!form && form.open && form.maxAccept > 0 && d.subs.filter(y => y.formId === f.id && y.status === 'accepted').length >= form.maxAccept;
            if (hit) form!.open = false;
            return hit;
        });
        const now = store.get(guild.id).subs.find(x => x.id === id)!, ch = textChannelOf(managerGuild(guild), now.cardChannelId);
        if (ch && now.cardMessageId) await ch.messages.edit(now.cardMessageId, subCard(guild.id, now)).catch(() => {});
        if (full) await refreshPanel(guild, f.id);
        const dm = await m?.send(`**${guild.name}** 서버의 **${f.title}** 신청 결과: ${accept ? '합격이에요! 🎉' : '아쉽지만 이번에는 함께하지 못하게 됐어요.'}${reason ? `\n남긴 말: ${reason}` : ''}`).then(() => true, () => false);
        await logOps(guild, 'opsForm', `📋 지원서 ${accept ? '합격' : '불합격'}`, [{ name: '지원서', value: f.title, inline: true }, { name: '신청한 사람', value: `<@${s.userId}>`, inline: true }, { name: '처리자', value: `<@${actor.id}>`, inline: true }]);
        return `${accept ? '합격' : '불합격'}으로 처리했어요.${dm ? '' : ' 결과 DM은 보내지 못했어요.'}${full ? ' 모집 인원이 차서 신청을 닫았어요.' : ''}`;
    } finally { busy.delete(key); }
}

export async function handleFormInteraction(i: Interaction): Promise<boolean> {
    if (!('customId' in i) || typeof i.customId !== 'string' || !i.customId.startsWith('form:')) return false;
    if (!i.inCachedGuild() || !i.isRepliable()) return true;
    const [, kind, id] = i.customId.split(':');
    try {
        if (i.isButton() && kind === 'open') {
            const f = mustForm(i.guildId, id), why = submitBlocker(i.guildId, f, i.user.id);
            if (why) throw new Error(why);
            await i.showModal(new ModalBuilder().setCustomId(`form:send:${f.id}`).setTitle(f.title).addLabelComponents(f.questions.map((q, n) => new LabelBuilder().setLabel(q.label).setTextInputComponent(
                new TextInputBuilder().setCustomId(`q${n}`).setStyle(q.long ? TextInputStyle.Paragraph : TextInputStyle.Short).setMaxLength(q.long ? 1000 : 200).setRequired(q.required)))));
            return true;
        }
        if (i.isButton() && (kind === 'accept' || kind === 'reject') && !isStaff(i.member, 'forms')) throw new Error('지원서를 맡은 사람이나 매니저 이상만 처리할 수 있어요.');
        if (i.isButton() && kind === 'reject') {
            await i.showModal(new ModalBuilder().setCustomId(`form:why:${id}`).setTitle('불합격 처리').addLabelComponents(new LabelBuilder().setLabel('남길 말 (선택)').setDescription('신청한 사람에게 DM으로 같이 보내요.').setTextInputComponent(new TextInputBuilder().setCustomId('reason').setStyle(TextInputStyle.Paragraph).setMaxLength(500).setRequired(false))));
            return true;
        }
        await i.deferReply({ ephemeral: true });
        if (i.isModalSubmit() && kind === 'send') {
            const f = mustForm(i.guildId, id);
            const s = submitForm(i.guildId, id, i.user.id, f.questions.map((_, n) => { try { return i.fields.getTextInputValue(`q${n}`); } catch { return ''; } }));
            await postSub(i.guild, s);
            await i.editReply(`✅ **${escapeMarkdown(f.title)}** 신청을 보냈어요. 결과는 DM으로 알려 줄게요.`);
        } else if (i.isButton() && kind === 'accept') await i.editReply(await decideSub(i.guild, id, true, { id: i.user.id, member: i.member }));
        else if (i.isModalSubmit() && kind === 'why') {
            if (!isStaff(i.member, 'forms')) throw new Error('지원서를 맡은 사람이나 매니저 이상만 처리할 수 있어요.');
            await i.editReply(await decideSub(i.guild, id, false, { id: i.user.id, member: i.member }, i.fields.getTextInputValue('reason')));
        } else await i.editReply('알 수 없는 버튼이에요.');
    } catch (e) {
        const content = whyFailed(e, '처리하지 못했어요. 잠시 뒤 다시 해 주세요.');
        if (i.deferred) await i.editReply(content); else if (!i.replied) await i.reply({ content, ephemeral: true });
    }
    return true;
}
export const formPerms = (guild: Guild) => ({ manageRoles: !!guild.members.me?.permissions.has(PermissionFlagsBits.ManageRoles) });

onUserDelete('지원서', (guildId, userId) => {
    const mine = store.get(guildId).subs.filter(s => s.userId === userId); if (!mine.length) return false;
    store.update(guildId, d => { d.subs = d.subs.filter(s => s.userId !== userId); });
    return mine.flatMap((s): PostRef[] => s.cardChannelId && s.cardMessageId ? [[s.cardChannelId, s.cardMessageId]] : []);
});
