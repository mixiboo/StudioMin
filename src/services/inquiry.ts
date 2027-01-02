import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, type ChatInputCommandInteraction, type Client, type Interaction, type Message, type ModalSubmitInteraction, type User } from 'discord.js';
import { BOT_NAMES, managerClient, memberClient, type BotRole } from '../bots';
import { dashboardButton, publicUrl } from '../utils/dashboardLink';
import { REPO_URL, SUPPORT_URL } from '../utils/credits';
import { guildStore, onUserDelete, shortId } from '../utils/jsonStore';
import { isDeveloperId } from './maintenance';

// 개발자에게 문의하기: 두 봇에게 DM을 보내면, 개발자가 내용을 볼 수 있다고 먼저 알리고 동의한 글만 전달해요.
// - 동의 버튼을 누르기 전에는 아무것도 저장하지 않고 전달하지도 않아요.
// - 개발자는 DM으로 온 카드에서 답장하거나(버튼, 디스코드 답장), 대시보드 'DM 문의함'에서 답해요. 답은 문의한 봇이 DM으로 전해요.
// - 개발자가 한 사람에게 먼저 DM을 보낼 수도 있어요. 그때도 받은 사람의 답장은 동의한 뒤에만 전달돼요.
// - 문의는 약관에 동의하지 않은 사람도 할 수 있어요(약관이 궁금할 수도 있어서). 점검 중에도 받아요.

type From = 'user' | 'dev';
export interface Line { from: From; text: string; at: number; files?: string[] }
export interface Inquiry {
    id: string; bot: BotRole; at: number; last: number; by: From;
    /** 개발자가 볼 수 있다는 안내에 동의했나요? 개발자가 먼저 보낸 대화는 답장하기 전까지 false예요. */
    agreed: boolean;
    closedAt?: number; name: string; unread: number; lines: Line[];
    /** 개발자에게 DM으로 보낸 카드 [채널 id, 메시지 id]. 답장을 잇고, 기록을 지울 때 같이 지워요. */
    cards: [string, string][];
}
interface Person { list: Inquiry[]; /** 개발자가 막은 사람 */ blocked?: boolean; /** 개발자가 먼저 보내는 DM을 받지 않기로 한 사람 */ muted?: boolean }

const DAY = 86_400_000;
export const IDLE_DAYS = 14, KEEP_DAYS = 30, TEXT_MAX = 2000;
const LINES_MAX = 300, NEW_PER_HOUR = 10, PER_MINUTE = 10, FIRST_MAX = 20, FILE_BYTES = 9_000_000;
// 서버가 아니라 사람마다 저장해요(열쇠가 사용자 ID). 서버 ID와 겹치지 않아서 봇이 서버에서 나가도 지워지지 않아요.
const store = guildStore<Person>('INQUIRY_FILE', 'data/inquiries.json', () => ({ list: [] }));

const clientOf = (role: BotRole): Client => {
    const c = role === 'manager' ? managerClient() : memberClient();
    if (!c?.isReady()) throw new Error(`${BOT_NAMES[role]} 연결이 끊겨 있어요. 잠시 뒤 다시 해 주세요.`);
    return c;
};
const developers = () => [...new Set((process.env.DASHBOARD_DEVELOPER_IDS || '').split(/[\s,]+/).filter(Boolean))];
const openOf = (userId: string, bot: BotRole) => store.get(userId).list.find(q => q.bot === bot && !q.closedAt);
function find(id: string): { userId: string; q: Inquiry } | null {
    for (const userId of store.ids()) { const q = store.get(userId).list.find(x => x.id === id); if (q) return { userId, q }; }
    return null;
}
const need = (id: string) => { const f = find(id); if (!f) throw new Error('문의를 찾지 못했어요. 이미 지워졌을 수 있어요.'); return f; };
/** 문의 하나를 바꿔요. 그사이 지워졌으면 false예요. */
const edit = (userId: string, id: string, fn: (q: Inquiry) => void) => !!find(id) && store.update(userId, p => { const q = p.list.find(x => x.id === id); if (q) fn(q); return !!q; });
const push = (q: Inquiry, ...lines: Line[]) => { q.lines = [...q.lines, ...lines].slice(-LINES_MAX); q.last = Math.max(q.last, ...lines.map(l => l.at)); };
const fresh = (bot: BotRole, by: From, name: string, now: number): Inquiry => ({ id: shortId(), bot, at: now, last: now, by, agreed: by === 'user', name, unread: 0, lines: [], cards: [] });
const titleOf = (u: User) => `${u.globalName || u.username} (@${u.username})`.slice(0, 80);

// ── 보내는 글 모양 ──
const row = (...b: (ButtonBuilder | null)[]) => new ActionRowBuilder<ButtonBuilder>().addComponents(b.filter((x): x is ButtonBuilder => !!x));
const btn = (id: string, label: string, style = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
const color = (r: BotRole) => r === 'manager' ? 0x7FB4E8 : 0xB9A3E3;
const quiet = { parse: [] as never[] };
const privacyUrl = () => publicUrl('/privacy')?.toString() ?? `${REPO_URL}/blob/main/docs/${encodeURIComponent('개인정보처리방침.md')}`;
const blockedSay = `지금은 이 계정의 문의를 받지 않아요. 다른 방법이 필요하면 지원 서버를 찾아 주세요.\n${SUPPORT_URL}`;
const only = (content: string) => ({ content, embeds: [], components: [] });

export function noticeCard(role: BotRole) {
    const e = new EmbedBuilder().setColor(color(role)).setTitle('💌 개발자에게 전달할까요?')
        .setDescription(`${BOT_NAMES[role]}에 대해 궁금한 점이나 불편한 점을 개발자에게 물어볼 수 있어요.`)
        .addFields(
            { name: '⚠️ 개발자가 대화 내용을 볼 수 있어요', value: '전달한 글과 사진, 디스코드 이름과 사용자 ID를 개발자가 봐요. 비밀번호나 전화번호 같은 개인정보는 적지 말아 주세요.' },
            { name: '보내는 방법', value: '아래 버튼을 누르면 방금 쓴 글부터 전달돼요. 그다음에 쓰는 글은 문의를 끝낼 때까지 바로 전달되고, 답이 오면 여기로 알려 드려요.' },
            { name: '보관 기간', value: `문의가 끝나고 ${KEEP_DAYS}일 뒤에 지워요. ${IDLE_DAYS}일 동안 대화가 없으면 저절로 끝나요. 서버에서 \`/내정보삭제\`를 쓰면 바로 지울 수 있어요.` },
        ).setFooter({ text: '버튼을 누르기 전에는 아무것도 저장하거나 전달하지 않아요. 서버 규칙이나 제재는 그 서버 관리진에게 물어봐 주세요.' });
    return { embeds: [e], components: [row(btn('dm:start', '동의하고 보내기', ButtonStyle.Primary), btn('dm:no', '보내지 않기'), new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(privacyUrl()).setLabel('개인정보 처리방침'))] };
}

// ── /문의: 서버 채널에서 바로 쓰기 ── 안내와 동의는 DM 문의와 같고, 답은 DM으로 가요.
const askModal = () => new ModalBuilder().setCustomId('dm:ask').setTitle('개발자에게 문의하기').addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId('text').setLabel('궁금한 점이나 불편한 점').setPlaceholder('어떤 명령어에서 무엇이 안 됐는지 적어 주시면 더 빨리 도와드릴 수 있어요.').setStyle(TextInputStyle.Paragraph).setMaxLength(TEXT_MAX).setRequired(true)));
export async function openInquiry(i: ChatInputCommandInteraction, role: BotRole) {
    if (store.get(i.user.id).blocked) { await i.reply({ content: blockedSay, ephemeral: true }); return; }
    if (openOf(i.user.id, role)?.agreed) { await i.showModal(askModal()); return; }
    const card = noticeCard(role), e = card.embeds[0];
    e.spliceFields(1, 1, { name: '보내는 방법', value: '아래 버튼을 누르면 글을 쓰는 창이 열려요. 답은 봇의 DM으로 가니까, 서버 설정에서 다이렉트 메시지를 켜 두어 주세요.' });
    await i.reply({ embeds: [e], components: [row(btn('dm:write', '동의하고 글쓰기', ButtonStyle.Primary), btn('dm:cancel', '보내지 않기'), new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(privacyUrl()).setLabel('개인정보 처리방침'))], ephemeral: true });
}
async function ask(i: ModalSubmitInteraction, role: BotRole, now: number) {
    const uid = i.user.id, text = i.fields.getTextInputValue('text').trim(); await i.deferReply({ ephemeral: true });
    if (store.get(uid).blocked) { await i.editReply(blockedSay); return; }
    if (!text) { await i.editReply('내용을 적어 주세요.'); return; }
    if (tooFast(uid, now)) { await i.editReply('글을 너무 빨리 보내고 있어요. 1분 뒤에 다시 보내 주세요.'); return; }
    const got: Got = { text, at: now, files: [] }, q = store.update(uid, p => {
        let x = p.list.find(y => y.bot === role && !y.closedAt); if (!x) { x = fresh(role, 'user', titleOf(i.user), now); p.list.push(x); }
        x.agreed = true; x.name = titleOf(i.user); push(x, lineOf(got, 'user')); x.unread++; return structuredClone(x);
    });
    await i.editReply({ content: '✅ 개발자에게 전달했어요. 답이 오면 봇의 DM으로 알려 드려요. 더 쓸 말이 있으면 `/문의`를 다시 쓰거나 봇에게 DM을 보내 주세요.', components: [row(btn(`dm:end:${q.id}`, '문의 끝내기'))] });
    await tellDevs(uid, q, [got]);
}

interface Got { text: string; at: number; files: { name: string; url: string; size: number }[] }
const read = (m: Message): Got => ({ text: (m.content || '').trim(), at: m.createdTimestamp, files: [...m.attachments.values()].map(a => ({ name: a.name, url: a.url, size: a.size })) });
const filled = (g: Got) => !!g.text || g.files.length > 0;
const lineOf = (g: Got, from: From): Line => ({ from, text: g.text, at: g.at, ...(g.files.length ? { files: g.files.map(f => f.name.slice(0, 100)) } : {}) });
/** 작은 파일은 그대로 붙이고, 한 번에 보내기 어려운 파일은 주소로 적어요. */
function attach(files: Got['files']) {
    let sum = 0; const send: { attachment: string; name: string }[] = [], links: string[] = [];
    for (const f of files) { if (send.length < 10 && sum + f.size <= FILE_BYTES) { sum += f.size; send.push({ attachment: f.url, name: f.name }); } else links.push(`[${f.name.replace(/[[\]]/g, '')}](${f.url})`); }
    return { send, links };
}

// ── 개발자에게 알리기 ──
const devRow = (id: string) => row(btn(`dm:reply:${id}`, '답장하기', ButtonStyle.Primary), btn(`dm:close:${id}`, '문의 끝내기'), dashboardButton('devinquiry', undefined, '문의함 열기', '💌'));
async function tellDevs(userId: string, q: Inquiry, got: Got[]) {
    // 여러 글을 카드 하나에 모으되, 너무 길면 나눠요.
    const groups: Got[][] = []; let size = 0;
    for (const g of got) { if (!groups.length || size + g.text.length > 3500 || groups[groups.length - 1].flatMap(x => x.files).length + g.files.length > 10) { groups.push([]); size = 0; } groups[groups.length - 1].push(g); size += g.text.length + 2; }
    const client = clientOf(q.bot);
    for (const dev of developers()) for (const g of groups) {
        const a = attach(g.flatMap(x => x.files)), text = g.map(x => x.text).filter(Boolean).join('\n\n');
        const e = new EmbedBuilder().setColor(color(q.bot)).setTitle(`💌 ${q.name} 님의 문의`).setDescription([text, a.links.join('\n').slice(0, 500)].filter(Boolean).join('\n\n').slice(0, 4096) || '(파일만 보냈어요)')
            .setFooter({ text: `${BOT_NAMES[q.bot]}에게 온 문의 · ID ${userId} · 이 글에 답장해도 전달돼요` });
        const body = { embeds: [e], components: [devRow(q.id)], allowedMentions: quiet };
        try {
            const u = await client.users.fetch(dev);
            const m = await u.send({ ...body, files: a.send }).catch(err => { if (!a.send.length) throw err; e.addFields({ name: '파일', value: a.send.map(f => `[${f.name.replace(/[[\]]/g, '')}](${f.attachment})`).join('\n').slice(0, 1024) }); return u.send({ ...body, embeds: [e] }); });
            // 보내는 사이에 본인이 기록을 지웠으면 방금 보낸 카드도 지워요.
            if (!edit(userId, q.id, x => { x.cards.push([m.channelId, m.id]); })) await m.delete().catch(() => {});
        } catch (err) { console.error('[문의] 개발자 DM을 보내지 못했어요. 대시보드 문의함에는 남아 있어요:', (err as Error)?.message); }
    }
}
async function erase(q: Inquiry) {
    const c = q.bot === 'manager' ? managerClient() : memberClient(); if (!c) return;
    for (const [channelId, messageId] of q.cards) {
        try { const ch = await c.channels.fetch(channelId); if (ch?.isTextBased()) await ch.messages.delete(messageId); } catch (e) { if ((e as { code?: number })?.code !== 10008) console.error('[문의] 개발자에게 보낸 카드를 지우지 못했어요:', (e as Error)?.message); }
    }
}
/** 문의 기록을 지워요. 막은 것과 받지 않기로 한 것만 남겨요. */
function drop(userId: string, gone: (q: Inquiry) => boolean) {
    const p = store.get(userId), out = p.list.filter(gone); if (!out.length) return false;
    const rest = p.list.filter(q => !out.includes(q));
    if (!rest.length && !p.blocked && !p.muted) store.remove(userId); else store.update(userId, x => { x.list = rest; });
    for (const q of out) void erase(q);
    return true;
}
onUserDelete('개발자에게 보낸 DM 문의', (_guildId, userId) => drop(userId, () => true));

// ── 사용자가 DM을 보냈을 때 ──
const told = new Map<string, number>(), speed = new Map<string, number[]>(), busy = new Set<string>();
export function resetInquiryMemory() { told.clear(); speed.clear(); busy.clear(); }
function once(key: string, gap: number, now: number) {
    if ((told.get(key) ?? 0) > now - gap) return false;
    if (told.size > 2000) for (const [k, at] of told) if (at < now - 3_600_000) told.delete(k);
    told.set(key, now); return true;
}
function tooFast(userId: string, now: number) {
    const list = (speed.get(userId) ?? []).filter(x => x > now - 60_000); if (list.length >= PER_MINUTE) return true;
    if (speed.size > 2000) for (const [k, v] of speed) if (v[v.length - 1] < now - 60_000) speed.delete(k);
    speed.set(userId, [...list, now]); return false;
}
export async function handleDm(m: Message, role: BotRole, now = Date.now()): Promise<void> {
    if (m.guildId || !m.author || m.author.bot || m.system || m.webhookId) return;
    const uid = m.author.id, got = read(m), say = (content: string) => m.reply({ content, allowedMentions: quiet }).then(() => {}, () => {});
    // 개발자가 문의 카드에 디스코드 답장을 했으면 그 사람에게 전해요.
    const ref = m.reference?.messageId;
    if (ref && isDeveloperId(uid)) for (const userId of store.ids()) {
        const q = store.get(userId).list.find(x => x.cards.some(c => c[1] === ref)); if (!q) continue;
        try { await answerInquiry(q.id, got.text, got.files, now); await m.react('✅').catch(() => {}); } catch (e) { await say(friendly(e)); }
        return;
    }
    const key = `${role}:${uid}`;
    if (store.get(uid).blocked) { if (once('block:' + key, 3_600_000, now)) await say(blockedSay); return; }
    if (!filled(got)) { if (once('empty:' + key, 60_000, now)) await say('글이나 사진으로 보내 주세요. 스티커는 전달할 수 없어요.'); return; }
    const q = openOf(uid, role);
    if (!q?.agreed) { // 안내는 1분에 한 번만. 그사이에 쓴 글도 버튼을 누르면 함께 전달돼요.
        if (once('ask:' + key, 60_000, now)) await m.reply({ ...noticeCard(role), allowedMentions: quiet });
        return;
    }
    if (tooFast(uid, now)) { if (once('fast:' + key, 60_000, now)) await say('글을 너무 빨리 보내고 있어요. 지금부터 1분 동안 쓴 글은 전달되지 않을 수 있으니, ✅ 표시가 없는 글은 잠시 뒤 다시 보내 주세요.'); return; }
    edit(uid, q.id, x => { push(x, lineOf(got, 'user')); x.unread++; x.name = titleOf(m.author); });
    await m.react('✅').catch(() => {});
    await tellDevs(uid, { ...q, name: titleOf(m.author) }, [got]);
}

const friendly = (e: unknown) => e instanceof Error && !(e as { code?: unknown }).code && /[가-힣]/.test(e.message) ? e.message : '지금은 처리하지 못했어요. 잠시 뒤 다시 해 주세요.';
async function start(i: any, role: BotRole, now: number) {
    const uid: string = i.user.id, key = `${role}:${uid}`; await i.deferUpdate();
    if (busy.has(key)) return; busy.add(key);
    try {
        if (store.get(uid).blocked) { await i.editReply(only('지금은 이 계정의 문의를 받지 않아요.')); return; }
        if (openOf(uid, role)?.agreed) { await i.editReply(only('이미 문의 중이에요. 여기에 쓰는 글은 바로 전달돼요.')); return; }
        // 안내가 답장으로 달린 그 글부터, 버튼을 누를 때까지 본인이 쓴 글을 모아요.
        const ch = i.channel ?? await i.client.channels.fetch(i.channelId), first = i.message.reference?.messageId as string | undefined;
        const list: Message[] = first ? [...(await ch.messages.fetch({ after: String(BigInt(first) - 1n), limit: 50 })).values()] : [];
        const got = list.filter(m => m.author.id === uid && !m.system).sort((a, b) => a.createdTimestamp - b.createdTimestamp).map(read).filter(filled).slice(0, FIRST_MAX);
        const q = store.update(uid, p => {
            let x = p.list.find(y => y.bot === role && !y.closedAt); if (!x) { x = fresh(role, 'user', titleOf(i.user), now); p.list.push(x); }
            x.agreed = true; x.name = titleOf(i.user); x.last = now; push(x, ...got.map(g => lineOf(g, 'user'))); x.unread += got.length; return structuredClone(x);
        });
        told.delete('ask:' + key);
        const e = new EmbedBuilder().setColor(0x5fd3a0).setTitle(got.length ? '✅ 개발자에게 전달했어요' : '✅ 문의를 시작했어요')
            .setDescription(`${got.length ? `쓰신 글 ${got.length}개를 전달했어요. 답이 오면 여기로 알려 드려요.` : '전달할 글을 찾지 못했어요. 궁금한 점을 여기에 써 주세요.'}\n더 쓰는 글도 바로 전달되고, 전달된 글에는 ✅가 달려요. 다 물어봤으면 아래 버튼으로 끝내 주세요.`);
        await i.editReply({ content: '', embeds: [e], components: [row(btn(`dm:end:${q.id}`, '문의 끝내기'))] });
        if (got.length) await tellDevs(uid, q, got);
    } finally { busy.delete(key); }
}

// ── 개발자가 하는 일 ──
async function deliver(userId: string, role: BotRole, text: string, files: Got['files'], first: boolean) {
    const a = attach(files), e = new EmbedBuilder().setColor(color(role)).setTitle(first ? '📨 개발자가 보낸 메시지예요' : '💬 개발자가 답장했어요')
        .setDescription([text, a.links.join('\n').slice(0, 1500)].filter(Boolean).join('\n\n') || '(파일을 보냈어요)')
        .setFooter({ text: first ? `${BOT_NAMES[role]} 개발자가 봇으로 보냈어요. 답장은 안내에 동의한 뒤에만 개발자에게 전달돼요.` : '여기에 이어서 쓰면 개발자에게 전달돼요.' });
    try { await (await clientOf(role).users.fetch(userId)).send({ embeds: [e], files: a.send, components: first ? [row(btn('dm:mute', '개발자 메시지 그만 받기'))] : [], allowedMentions: quiet }); }
    catch (err) {
        const code = (err as { code?: number })?.code;
        if (code === 50007 || code === 50278) throw new Error('보내지 못했어요. 이 사람이 DM을 막아 두었거나, 봇과 함께 있는 서버가 없어요.');
        if (code === 10013) throw new Error('없는 사용자예요. 사용자 ID를 확인해 주세요.');
        throw err;
    }
}
const checkText = (v: unknown, files = 0) => { const s = typeof v === 'string' ? v.trim() : ''; if ((!s && !files) || s.length > TEXT_MAX) throw new Error(`내용은 1~${TEXT_MAX}자로 써 주세요.`); return s; };
/** 문의에 답해요. 끝난 문의에 답하면 다시 열려요. */
export async function answerInquiry(id: string, text: unknown, files: Got['files'] = [], now = Date.now()) {
    const { userId, q } = need(id), s = checkText(text, files.length);
    if (!q.agreed && store.get(userId).muted) throw new Error('이 사람은 개발자가 먼저 보내는 DM을 받지 않기로 했어요.');
    if (q.closedAt && openOf(userId, q.bot)) throw new Error('이 사람이 새로 연 문의가 있어요. 그 문의에서 답해 주세요.');
    await deliver(userId, q.bot, s, files, !q.agreed);
    edit(userId, id, x => { delete x.closedAt; push(x, lineOf({ text: s, at: now, files }, 'dev')); x.unread = 0; });
}
/** 한 사람에게 먼저 DM을 보내요. 여러 사람에게 한꺼번에 보내는 기능은 디스코드가 스팸으로 볼 수 있어서 만들지 않아요. */
export async function writeFirst(role: BotRole, userId: unknown, text: unknown, now = Date.now()): Promise<string> {
    const uid = String(userId ?? '').trim(), s = checkText(text); if (!/^\d{5,25}$/.test(uid)) throw new Error('받는 사람을 골라 주세요.');
    const open = openOf(uid, role); if (open) { await answerInquiry(open.id, s, [], now); return open.id; }
    const p = store.get(uid); if (p.blocked) throw new Error('문의를 막아 둔 사람이에요. 먼저 막기를 풀어 주세요.');
    if (p.muted) throw new Error('이 사람은 개발자가 먼저 보내는 DM을 받지 않기로 했어요.');
    const recent = store.ids().flatMap(x => store.get(x).list).filter(q => q.by === 'dev' && q.at > now - 3_600_000).length;
    if (recent >= NEW_PER_HOUR) throw new Error(`새로 보내는 DM은 한 시간에 ${NEW_PER_HOUR}명까지예요. 디스코드가 스팸으로 보고 봇을 막을 수 있어서 정해 뒀어요.`);
    const u = await clientOf(role).users.fetch(uid).catch(() => null); if (!u) throw new Error('없는 사용자예요. 사용자 ID를 확인해 주세요.');
    if (u.bot) throw new Error('봇에게는 보낼 수 없어요.');
    await deliver(uid, role, s, [], true);
    const q = fresh(role, 'dev', titleOf(u), now); push(q, { from: 'dev', text: s, at: now }); store.update(uid, x => { x.list.push(q); });
    return q.id;
}
export async function closeInquiry(id: string, by: From, now = Date.now()) {
    const { userId, q } = need(id); if (q.closedAt) return;
    edit(userId, id, x => { x.closedAt = now; x.unread = 0; });
    if (by === 'dev' && q.agreed) await (await clientOf(q.bot).users.fetch(userId)).send({ embeds: [new EmbedBuilder().setColor(0x8b8f9c).setTitle('📪 문의가 끝났어요').setDescription('더 궁금한 점이 있으면 언제든지 여기에 새로 써 주세요.')] }).catch(() => {});
}
export function blockPerson(id: string, on: boolean) { const { userId } = need(id); store.update(userId, p => { if (on) p.blocked = true; else delete p.blocked; }); }
export function removeInquiry(id: string) { const { userId } = need(id); drop(userId, q => q.id === id); }

/** 이름이나 ID로 받을 사람을 찾아요. 봇과 같은 서버에 있는 사람만 나와요. */
export async function findPeople(role: BotRole, query: unknown) {
    const s = String(query ?? '').trim().toLowerCase(), c = clientOf(role), out = new Map<string, { id: string; name: string; avatar: string }>(); if (!s) return [];
    const add = (u: User) => { if (!u.bot) out.set(u.id, { id: u.id, name: titleOf(u), avatar: u.displayAvatarURL({ size: 64 }) }); };
    if (/^\d{15,25}$/.test(s)) { const u = await c.users.fetch(s).catch(() => null); if (u) add(u); return [...out.values()]; }
    for (const g of c.guilds.cache.values()) for (const m of g.members.cache.values()) {
        if ([m.user.username, m.user.globalName, m.nickname].some(n => n?.toLowerCase().includes(s))) add(m.user);
        if (out.size >= 10) return [...out.values()];
    }
    return [...out.values()];
}
/** 대시보드 문의함. id를 주면 그 대화도 돌려주고 읽음으로 바꿔요. */
export function inquiryBoard(id?: string) {
    const f = id ? find(id) : null; if (f?.q.unread) edit(f.userId, f.q.id, q => { q.unread = 0; });
    const avatar = (uid: string, bot: BotRole) => (bot === 'manager' ? managerClient() : memberClient())?.users?.cache.get(uid)?.displayAvatarURL({ size: 64 }) ?? null;
    const list = store.ids().flatMap(userId => { const p = store.get(userId); return p.list.map(q => ({ id: q.id, userId, name: q.name, avatar: avatar(userId, q.bot), bot: q.bot, at: q.at, last: q.last, by: q.by, agreed: q.agreed, closedAt: q.closedAt ?? null, unread: q.unread, blocked: !!p.blocked, muted: !!p.muted, preview: (l => l ? (l.from === 'dev' ? '나: ' : '') + (l.text || `파일 ${l.files?.length ?? 0}개`).slice(0, 80) : '')(q.lines[q.lines.length - 1]) })); });
    return {
        list: list.sort((a, b) => Number(!!a.closedAt) - Number(!!b.closedAt) || b.last - a.last).slice(0, 200), lines: f ? find(f.q.id)!.q.lines : null,
        bots: (['member', 'manager'] as BotRole[]).filter(r => r === 'member' || managerClient()), keepDays: KEEP_DAYS, idleDays: IDLE_DAYS, max: TEXT_MAX,
    };
}

// ── 버튼과 입력 창 ──
export async function handleInquiryInteraction(i: Interaction, now = Date.now()): Promise<boolean> {
    const customId = 'customId' in i && typeof i.customId === 'string' ? i.customId : ''; if (!customId.startsWith('dm:') || !(i.isButton() || i.isModalSubmit())) return false;
    const [, what, id] = customId.split(':'), uid = i.user.id, role: BotRole = managerClient() && i.client === managerClient() ? 'manager' : 'member';
    const mine = (x: string) => find(x)?.userId === uid;
    if (i.isModalSubmit()) {
        if (what === 'ask') { try { await ask(i, role, now); } catch (e) { console.error('[문의] 전달하지 못했어요:', (e as Error)?.message); await i.editReply(friendly(e)).catch(() => {}); } return true; }
        if (what !== 'send' || !isDeveloperId(uid)) return true;
        await i.deferReply();
        try { const text = i.fields.getTextInputValue('text'); await answerInquiry(id, text, [], now); await i.editReply({ content: `✅ 답장을 보냈어요.\n>>> ${text.slice(0, 1800)}`, allowedMentions: quiet }); } catch (e) { await i.editReply(friendly(e)); }
        return true;
    }
    if (what === 'start') { try { await start(i, role, now); } catch (e) { console.error('[문의] 시작하지 못했어요:', (e as Error)?.message); await i.followUp('지금은 전달하지 못했어요. 잠시 뒤 버튼을 다시 눌러 주세요.').catch(() => {}); } return true; }
    if (what === 'write') { await i.showModal(askModal()); return true; }
    if (what === 'cancel') { await i.update(only('보내지 않았어요. 물어보고 싶은 게 생기면 `/문의`를 다시 써 주세요.')); return true; }
    if (what === 'no') { told.delete(`ask:${role}:${uid}`); await i.update(only('보내지 않았어요. 쓰신 글은 저장하지 않았어요. 물어보고 싶은 게 생기면 언제든지 다시 써 주세요.')); return true; }
    if (what === 'mute') {
        store.update(uid, p => { p.muted = true; for (const q of p.list) if (!q.agreed && !q.closedAt) q.closedAt = now; });
        await i.update({ components: [] }); await i.followUp('앞으로 개발자가 먼저 보내는 메시지는 받지 않아요. 궁금한 점이 생기면 여기에 쓰면 돼요.'); return true;
    }
    if (what === 'end') {
        if (!mine(id)) { await i.update(only('이미 지워진 문의예요.')); return true; }
        await closeInquiry(id, 'user', now); await i.update(only('문의를 끝냈어요. 더 궁금한 점이 있으면 언제든지 여기에 새로 써 주세요.')); return true;
    }
    if (!isDeveloperId(uid)) { await i.reply({ content: '개발자 계정만 쓸 수 있어요.', ephemeral: true }); return true; }
    if (!find(id)) { await i.reply('문의를 찾지 못했어요. 이미 지워졌을 수 있어요.'); return true; }
    if (what === 'reply') {
        await i.showModal(new ModalBuilder().setCustomId(`dm:send:${id}`).setTitle('문의에 답장하기').addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(new TextInputBuilder().setCustomId('text').setLabel('보낼 내용').setStyle(TextInputStyle.Paragraph).setMaxLength(TEXT_MAX).setRequired(true))));
    } else if (what === 'close') { await i.deferReply(); try { await closeInquiry(id, 'dev', now); await i.editReply('문의를 끝냈어요.'); } catch (e) { await i.editReply(friendly(e)); } }
    return true;
}

/** 오래 조용한 문의는 끝내고, 끝난 지 오래된 문의는 지워요. */
export function sweepInquiries(now = Date.now()) {
    for (const userId of store.ids()) {
        if (store.get(userId).list.some(q => !q.closedAt && q.last < now - IDLE_DAYS * DAY)) store.update(userId, p => { for (const q of p.list) if (!q.closedAt && q.last < now - IDLE_DAYS * DAY) { q.closedAt = now; q.unread = 0; } });
        drop(userId, q => !!q.closedAt && q.closedAt < now - KEEP_DAYS * DAY);
    }
}
export function startInquiries() {
    const run = () => { try { sweepInquiries(); } catch { console.error('[문의] 오래된 문의 정리 실패'); } };
    setTimeout(run, 60_000).unref(); setInterval(run, 3_600_000).unref();
}
