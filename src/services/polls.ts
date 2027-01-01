import { isFeatureBlocked } from './maintenance';
import { whyFailed } from '../utils/botPerms';
import { cleanOnLeave, nobody, onUserDelete } from '../utils/jsonStore';
import fs from 'node:fs';
import path from 'node:path';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, PermissionFlagsBits, escapeMarkdown, type Client, type Interaction } from 'discord.js';
import { withDashboard } from '../utils/dashboardLink';

export interface Poll { guildId: string; channelId: string; question: string; options: string[]; votes: Record<string, number[]>; multi: boolean; endsAt: number; hostId: string; endedAt?: number }
/** 끝난 투표는 이 기간 동안 대시보드에 남았다가 자동으로 지워져요. */
export const KEEP_ENDED_MS = 7 * 86_400_000;
type Data = { polls: Record<string, Poll> };
const file = path.resolve(process.env.POLLS_FILE || 'data/polls.json');
let data: Data = { polls: {} };
if (fs.existsSync(file)) {
    const loaded = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.polls !== 'object') throw new Error('투표 파일 형식이 잘못되었습니다.');
    data = loaded;
}
function save() { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(data)); fs.renameSync(file + '.tmp', file); }
const timers = new Map<string, NodeJS.Timeout>();
let client: Client | undefined;

export function getPoll(id: string) { return data.polls[id]; }
/** 진행 중인 투표 */
export function activePolls(guildId: string) { return Object.entries(data.polls).filter(([, p]) => p.guildId === guildId && !p.endedAt); }
/** 끝난 투표(7일 동안 보관), 최근에 끝난 것부터 */
export function endedPolls(guildId: string) { return Object.entries(data.polls).filter(([, p]) => p.guildId === guildId && p.endedAt).sort((a, b) => (b[1].endedAt || 0) - (a[1].endedAt || 0)); }
/** 끝난 투표 기록을 지워요(디스코드 메시지는 그대로 둬요). */
export function deletePoll(id: string) {
    const p = data.polls[id]; if (!p) return false;
    if (!p.endedAt) throw new Error('진행 중인 투표는 먼저 끝낸 뒤에 지울 수 있어요.');
    delete data.polls[id];
    try { save(); } catch (e) { data.polls[id] = p; throw e; }
    return true;
}
/** 끝난 지 7일이 지난 투표를 지워요. 지운 개수를 돌려줘요. */
export function cleanupPolls(now = Date.now()) {
    const old = Object.entries(data.polls).filter(([, p]) => p.endedAt && now - p.endedAt >= KEEP_ENDED_MS);
    if (!old.length) return 0;
    for (const [id] of old) delete data.polls[id];
    save();
    return old.length;
}

export function tally(p: Poll) {
    const counts = p.options.map(() => 0);
    for (const choice of Object.values(p.votes)) for (const n of choice) if (counts[n] !== undefined) counts[n]++;
    return { counts, voters: Object.keys(p.votes).length };
}

/** 표를 넣거나 뺍니다. 중복 투표가 아니면 다른 선택지를 고르면 바꿉니다. 결과로 내 선택을 돌려줍니다. */
export function vote(id: string, userId: string, option: number): number[] {
    const p = data.polls[id];
    if (!p || p.endedAt || p.endsAt <= Date.now()) throw new Error('이미 끝난 투표예요.');
    if (!Number.isInteger(option) || option < 0 || option >= p.options.length) throw new Error('선택지를 다시 골라주세요.');
    const old = p.votes[userId] || [];
    let next: number[];
    if (old.includes(option)) next = old.filter(n => n !== option);
    else next = p.multi ? [...old, option].sort((a, b) => a - b) : [option];
    if (next.length) p.votes[userId] = next; else delete p.votes[userId];
    try { save(); } catch (e) { if (old.length) p.votes[userId] = old; else delete p.votes[userId]; throw e; }
    return next;
}

const BAR = 10;
export function pollEmbed(p: Poll, ended = false) {
    const { counts, voters } = tally(p), total = counts.reduce((a, b) => a + b, 0), max = Math.max(...counts);
    const lines = p.options.map((o, n) => {
        const pct = total ? Math.round(counts[n] / total * 100) : 0, fill = total ? Math.round(counts[n] / total * BAR) : 0;
        const win = ended && max > 0 && counts[n] === max ? ' 🏆' : '';
        return `**${n + 1}. ${escapeMarkdown(o)}**${win}\n${'█'.repeat(fill)}${'░'.repeat(BAR - fill)} ${counts[n]}표 (${pct}%)`;
    });
    return new EmbedBuilder().setColor(ended ? 0x95A5A6 : 0x5865F2).setTitle(`📊 ${p.question}`).setDescription(lines.join('\n\n'))
        .addFields({ name: ended ? '마감' : '마감 시각', value: `<t:${Math.floor(p.endsAt / 1000)}:${ended ? 'f' : 'R'}>`, inline: true }, { name: '참여', value: `${voters}명`, inline: true }, { name: '방식', value: p.multi ? '여러 개 선택' : '하나만 선택', inline: true })
        .setFooter({ text: ended ? '투표가 끝났어요.' : '버튼을 누르면 투표하고, 다시 누르면 취소돼요.' });
}
export function pollButtons(p: Poll, disabled = false) {
    const rows: ActionRowBuilder<ButtonBuilder>[] = [];
    p.options.forEach((o, n) => {
        if (n % 5 === 0) rows.push(new ActionRowBuilder<ButtonBuilder>());
        rows[rows.length - 1].addComponents(new ButtonBuilder().setCustomId(`poll:${n}`).setLabel(`${n + 1}. ${o}`.slice(0, 80)).setStyle(ButtonStyle.Primary).setDisabled(disabled));
    });
    return withDashboard(rows, 'polls', p.guildId, '대시보드에서 결과 보기', '📊');
}

export function createPoll(messageId: string, poll: Poll) {
    if (activePolls(poll.guildId).length >= 20) throw new Error('진행 중인 투표는 서버마다 20개까지 만들 수 있어요.');
    data.polls[messageId] = poll;
    try { save(); } catch (e) { delete data.polls[messageId]; throw e; }
    schedule(messageId);
}

/**
 * 투표를 끝내요. 기록은 7일 동안 '끝난 투표'로 남겨요.
 * 디스코드 메시지를 고치지 못해도 투표는 끝난 것으로 저장하고, 그 이유를 notice로 돌려줘요.
 */
export async function endPoll(id: string, via?: Client): Promise<(Poll & { notice?: string }) | undefined> {
    const p = data.polls[id]; if (!p) return undefined;
    if (p.endedAt) return p;
    clearTimeout(timers.get(id)); timers.delete(id);
    const before = { endsAt: p.endsAt };
    const now = Date.now();
    p.endsAt = Math.min(p.endsAt, now); p.endedAt = now;
    try { save(); } catch (e) { p.endsAt = before.endsAt; delete p.endedAt; schedule(id); throw e; }
    let notice: string | undefined;
    const c = via || client;
    if (!c) notice = '봇이 아직 준비되지 않아 디스코드 메시지는 고치지 못했어요.';
    else {
        const ch = await c.channels.fetch(p.channelId).catch(() => null);
        if (!ch?.isTextBased() || !('messages' in ch)) notice = '투표 채널을 찾지 못해 디스코드 메시지는 고치지 못했어요.';
        else {
            const msg = await ch.messages.fetch({ message: id, force: true }).catch(() => null);
            if (!msg) notice = '투표 메시지가 지워져 있어서 결과 글은 올리지 못했어요.';
            else {
                const edited = await msg.edit({ embeds: [pollEmbed(p, true)], components: pollButtons(p, true) }).then(() => true, e => { console.error('투표 메시지 수정 실패:', e?.message || e); return false; });
                if (!edited) notice = '디스코드 투표 메시지를 고치지 못했어요. 봇 권한을 확인해주세요.';
                const { counts } = tally(p), max = Math.max(...counts);
                const winners = max > 0 ? p.options.filter((_, n) => counts[n] === max) : [];
                await msg.reply({ content: `📊 **${escapeMarkdown(p.question)}** 투표가 끝났어요! ` + (winners.length ? `가장 많은 표: ${winners.map(w => `**${escapeMarkdown(w)}**`).join(', ')} (${max}표)` : '투표한 사람이 없어요.'), allowedMentions: { parse: [] } }).catch(e => { console.error('투표 결과 글 실패:', e?.message || e); });
            }
        }
    }
    return notice ? { ...p, notice } : p;
}

/** 점검하는 동안에는 투표할 수 없어서 마감도 점검이 끝난 뒤로 미뤄요. */
const votePaused = () => isFeatureBlocked('member', 'events');
function schedule(id: string) {
    const p = data.polls[id]; if (!p || p.endedAt || !client) return;
    clearTimeout(timers.get(id));
    const t = setTimeout(() => { if (votePaused()) { schedule(id); return; } void endPoll(id).catch(() => console.error('투표 마감 실패')); }, Math.max(votePaused() ? 15_000 : 0, p.endsAt - Date.now()));
    t.unref(); timers.set(id, t);
}
export function startPolls(c: Client) {
    client = c;
    for (const id of Object.keys(data.polls)) schedule(id);
    const clean = () => { try { const n = cleanupPolls(); if (n) console.log(`끝난 지 7일 지난 투표 ${n}개를 지웠어요.`); } catch { console.error('투표 정리 실패'); } };
    clean(); setInterval(clean, 3_600_000).unref();
}

export async function handlePollInteraction(i: Interaction): Promise<boolean> {
    if (!i.isButton() || !i.customId.startsWith('poll:')) return false;
    try {
        const p = getPoll(i.message.id);
        if (!p || p.endedAt) throw new Error('이미 끝난 투표예요.');
        const mine = vote(i.message.id, i.user.id, Number(i.customId.slice(5)));
        await i.update({ embeds: [pollEmbed(p)] });
        await i.followUp({ content: mine.length ? `✅ 내 선택: ${mine.map(n => `**${escapeMarkdown(p.options[n])}**`).join(', ')}` : '✅ 투표를 취소했어요.', ephemeral: true });
    } catch (error) {
        const content = whyFailed(error, '투표 처리에 실패했습니다.');
        if (i.deferred || i.replied) await i.followUp({ content, ephemeral: true }).catch(() => {}); else await i.reply({ content, ephemeral: true }).catch(() => {});
    }
    return true;
}
export const canManagePoll = (p: Poll, userId: string, perms?: Readonly<{ has(x: bigint): boolean }> | null) => p.hostId === userId || Boolean(perms?.has(PermissionFlagsBits.ManageMessages));

/** 봇이 서버에서 나가면 그 서버의 데이터를 지워요. */
cleanOnLeave(id => {
    const mine = Object.entries(data.polls).filter(([, p]) => p.guildId === id);
    for (const [key] of mine) { clearTimeout(timers.get(key)); timers.delete(key); delete data.polls[key]; }
    if (mine.length) save();
    return mine.length > 0;
});

onUserDelete('투표에서 고른 것', (guildId, userId) => {
    const mine = Object.values(data.polls).filter(p => p.guildId === guildId && userId in p.votes);
    // 끝난 투표는 결과 숫자가 바뀌지 않게 누구인지만 지워요.
    for (const p of mine) { if (p.endedAt) p.votes[nobody()] = p.votes[userId]; delete p.votes[userId]; }
    if (mine.length) save();
    return mine.length > 0;
});
