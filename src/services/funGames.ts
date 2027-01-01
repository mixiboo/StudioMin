import { whyFailed } from '../utils/botPerms';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, escapeMarkdown, type Interaction, type Message } from 'discord.js';
import { GAME_NAMES, gameAllowed, logQuiz, rewardGame, type QuizQuestion } from './fun';
import { CHOSUNG_TOPICS, CHOSUNG_WORDS, normalizeAnswer, pick, startOptions, toChosung } from './funWords';
import { chatGame } from './chatGames';
import { withDashboard } from '../utils/dashboardLink';
import { BOT_NAMES, withGa } from '../bots';
/** 이름 뒤 '과/와' */
const withGwa = (n: string) => withGa(n).endsWith('이') && !n.endsWith('이') ? n + '과' : n + '와';

// 미니게임(가위바위보·숫자야구·끝말잇기·초성 퀴즈)과 서버 퀴즈가 돌아가는 곳이에요.
// 진행 중인 게임은 메모리에만 있어서 봇을 다시 켜면 끝나요(포인트와 전적은 data/fun.json에 남아요).

export const COLOR = 0x9b7fd4;
type Sendable = { id: string; guildId: string; send: (o: any) => Promise<Message> };

interface Base { guildId: string; channelId: string; hostId: string; timer?: NodeJS.Timeout; hintTimer?: NodeJS.Timeout; startedAt: number; send: Sendable['send'] }
interface WordGame extends Base { kind: 'word'; last: string; used: Set<string>; lastUser: string | null; count: number; seconds: number; players: Record<string, number> }
interface ChosungGame extends Base { kind: 'chosung'; topic: string | null; round: number; rounds: number; word: string; wordTopic: string; seconds: number; scores: Record<string, number>; used: Set<string>; open: boolean }
interface QuizGame extends Base { kind: 'quiz'; question: string; answers: string[]; shown: string[]; reward: number; seconds: number; hint?: string; open: boolean }
type ChannelGame = WordGame | ChosungGame | QuizGame;
interface Baseball { guildId: string; channelId: string; userId: string; secret: string; tries: number; history: string[]; timer?: NodeJS.Timeout; send: Sendable['send'] }

const games = new Map<string, ChannelGame>();
const baseballs = new Map<string, Baseball>();
const t = (fn: () => void, ms: number) => { const x = setTimeout(fn, ms); x.unref?.(); return x; };
const clear = (x: Base) => { clearTimeout(x.timer); clearTimeout(x.hintTimer); };
const note = (e: unknown) => console.error('미니게임 메시지 실패:', (e as Error)?.message || e);
const rewardText = (n: number) => n > 0 ? ` (+${n.toLocaleString()}포인트)` : ' (오늘 게임 보상은 다 받았어요)';

/** 지금 이 채널에서 하는 게임 */
export function channelGame(channelId: string) { const x = games.get(channelId); return x ? { kind: x.kind, hostId: x.hostId, startedAt: x.startedAt } : null; }
/** 서버에서 지금 진행 중인 게임 목록(대시보드용) */
export function activeGames(guildId: string) {
    const out: { kind: string; name: string; channelId: string; hostId: string; startedAt: number; detail: string }[] = [];
    for (const x of games.values()) if (x.guildId === guildId) out.push({ kind: x.kind, name: GAME_NAMES[x.kind], channelId: x.channelId, hostId: x.hostId, startedAt: x.startedAt,
        detail: x.kind === 'word' ? `${x.count}개 이어짐` : x.kind === 'chosung' ? `${x.round}/${x.rounds} 라운드` : x.question.slice(0, 60) });
    for (const b of baseballs.values()) if (b.guildId === guildId) out.push({ kind: 'baseball', name: '숫자야구', channelId: b.channelId, hostId: b.userId, startedAt: 0, detail: `${b.tries}/10번째` });
    return out;
}
export function busy(channelId: string) {
    const other = chatGame(channelId); if (other) throw new Error(`이 채널에서는 지금 ${other.name}을 하고 있어요. 끝난 뒤에 시작해 주세요.`);
    const x = games.get(channelId);
    if (x) throw new Error(`이 채널에서는 지금 ${GAME_NAMES[x.kind]}를 하고 있어요. 끝난 뒤에 시작하거나 /게임 그만으로 끝내 주세요.`);
}
function checkChannel(ch: Sendable) { if (!gameAllowed(ch.guildId, ch.id)) throw new Error('이 채널에서는 미니게임을 할 수 없어요. 대시보드의 미니게임 화면에서 정한 게임 채널을 써 주세요.'); }

// ── 끝말잇기 ──
export async function startWordChain(ch: Sendable, hostId: string, seconds = 30) {
    checkChannel(ch); busy(ch.id);
    const all = Object.values(CHOSUNG_WORDS).flat().filter(w => /^[가-힣]+$/.test(w));
    const first = pick(all);
    const gme: WordGame = { kind: 'word', guildId: ch.guildId, channelId: ch.id, hostId, startedAt: Date.now(), send: o => ch.send(o), last: first, used: new Set([first]), lastUser: null, count: 0, seconds, players: {} };
    games.set(ch.id, gme);
    arm(gme);
    await ch.send({ embeds: [new EmbedBuilder().setColor(COLOR).setTitle('🔤 끝말잇기 시작!').setDescription(`첫 단어는 **${first}**예요.\n**${nextHint(first)}**(으)로 시작하는 단어를 채팅에 써 주세요.`)
        .addFields({ name: '규칙', value: `• 한글 2~15글자 단어, 같은 사람이 연달아 쓸 수 없어요.\n• 이미 나온 단어는 안 돼요. 두음법칙(라→나, 리→이)은 쓸 수 있어요.\n• ${seconds}초 동안 아무도 못 이으면 마지막으로 이은 사람이 이겨요.\n• 사전 확인은 하지 않으니 서로 양심껏 해 주세요!` })], allowedMentions: { parse: [] } });
}
const nextHint = (w: string) => startOptions(w[w.length - 1]).join(' 또는 ');
function arm(gme: WordGame) {
    clearTimeout(gme.timer);
    gme.timer = t(() => { void endWord(gme).catch(note); }, gme.seconds * 1000);
}
async function endWord(gme: WordGame, stopped = false) {
    if (games.get(gme.channelId) !== gme) return;
    games.delete(gme.channelId); clear(gme);
    const ranking = Object.entries(gme.players).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n], i) => `${i + 1}. <@${id}> ${n}개`).join('\n');
    let text: string;
    if (stopped) text = '끝말잇기를 그만했어요.';
    else if (!gme.lastUser) text = `⏰ ${gme.seconds}초 동안 아무도 잇지 못해서 끝났어요.`;
    else text = `⏰ 시간 끝! 마지막 단어 **${gme.last}**를 쓴 <@${gme.lastUser}>님이 이겼어요!${rewardText(rewardGame(gme.guildId, gme.lastUser, 'word'))}`;
    await gme.send({ embeds: [new EmbedBuilder().setColor(COLOR).setTitle('🔤 끝말잇기 끝').setDescription(`${text}\n이어진 단어: **${gme.count}개**` + (ranking ? `\n\n**많이 이은 사람**\n${ranking}` : ''))], components: withDashboard([], 'games', gme.guildId, '전적 보기', '🎮'), allowedMentions: { parse: [] } });
}
async function onWord(gme: WordGame, m: Message) {
    const w = m.content.trim();
    if (!/^[가-힣]{2,15}$/.test(w)) return;
    const reject = async (why: string) => { const r = await m.reply({ content: `❌ ${why}`, allowedMentions: { repliedUser: false } }).catch(() => null); if (r) t(() => { void r.delete().catch(() => {}); }, 5000); };
    if (gme.lastUser === m.author.id) return reject('같은 사람이 연달아 쓸 수 없어요.');
    if (!startOptions(gme.last[gme.last.length - 1]).includes(w[0])) return reject(`**${nextHint(gme.last)}**(으)로 시작해야 해요.`);
    if (gme.used.has(w)) return reject('이미 나온 단어예요.');
    gme.used.add(w); gme.last = w; gme.lastUser = m.author.id; gme.count++; gme.players[m.author.id] = (gme.players[m.author.id] || 0) + 1;
    arm(gme);
    await m.react('✅').catch(() => {});
    await m.reply({ content: `➡️ 다음 글자: **${nextHint(w)}** (${gme.seconds}초)`, allowedMentions: { repliedUser: false } }).catch(note);
}

// ── 초성 퀴즈 ──
export async function startChosung(ch: Sendable, hostId: string, opts: { rounds?: number; topic?: string | null; seconds?: number } = {}) {
    checkChannel(ch); busy(ch.id);
    const topic = opts.topic && CHOSUNG_TOPICS.includes(opts.topic) ? opts.topic : null;
    const gme: ChosungGame = { kind: 'chosung', guildId: ch.guildId, channelId: ch.id, hostId, startedAt: Date.now(), send: o => ch.send(o), topic, round: 0, rounds: Math.min(10, Math.max(1, opts.rounds || 5)), word: '', wordTopic: '', seconds: Math.min(120, Math.max(10, opts.seconds || 30)), scores: {}, used: new Set(), open: false };
    games.set(ch.id, gme);
    await ch.send({ embeds: [new EmbedBuilder().setColor(COLOR).setTitle('🔡 초성 퀴즈 시작!').setDescription(`주제: **${topic || '아무거나'}** · ${gme.rounds}라운드 · 라운드마다 ${gme.seconds}초\n초성을 보고 정답을 채팅에 먼저 쓰는 사람이 이겨요. 반쯤 지나면 힌트가 나와요.`)] });
    await nextRound(gme);
}
async function nextRound(gme: ChosungGame) {
    if (games.get(gme.channelId) !== gme) return;
    gme.round++;
    const topic = gme.topic || pick(CHOSUNG_TOPICS);
    const pool = CHOSUNG_WORDS[topic].filter(w => !gme.used.has(w));
    gme.word = pick(pool.length ? pool : CHOSUNG_WORDS[topic]); gme.wordTopic = topic; gme.used.add(gme.word); gme.open = true;
    await gme.send({ embeds: [new EmbedBuilder().setColor(COLOR).setTitle(`🔡 ${gme.round}/${gme.rounds} 라운드 · ${topic}`).setDescription(`# ${toChosung(gme.word).split('').join(' ')}`).setFooter({ text: `${gme.seconds}초 안에 맞혀 주세요!` })] }).catch(note);
    const word = gme.word;
    gme.hintTimer = t(() => { if (gme.open && gme.word === word) void gme.send({ content: `💡 힌트: **${word[0]}${toChosung(word.slice(1))}** (${word.length}글자)` }).catch(note); }, gme.seconds * 500);
    gme.timer = t(() => { if (gme.open && gme.word === word) void roundEnd(gme, null).catch(note); }, gme.seconds * 1000);
}
async function roundEnd(gme: ChosungGame, winner: Message | null) {
    gme.open = false; clear(gme);
    if (winner) {
        gme.scores[winner.author.id] = (gme.scores[winner.author.id] || 0) + 1;
        await winner.react('🎉').catch(() => {});
        await winner.reply({ content: `🎉 정답! **${gme.word}**${rewardText(rewardGame(gme.guildId, winner.author.id, 'chosung'))}`, allowedMentions: { repliedUser: false } }).catch(note);
    } else await gme.send({ content: `⏰ 시간 끝! 정답은 **${gme.word}**였어요.` }).catch(note);
    if (gme.round >= gme.rounds) return endChosung(gme);
    gme.timer = t(() => { void nextRound(gme).catch(note); }, 3000);
}
async function endChosung(gme: ChosungGame, stopped = false) {
    if (games.get(gme.channelId) !== gme) return;
    games.delete(gme.channelId); clear(gme);
    const ranking = Object.entries(gme.scores).sort((a, b) => b[1] - a[1]).map(([id, n], i) => `${['🥇', '🥈', '🥉'][i] || `${i + 1}.`} <@${id}> ${n}문제`).join('\n');
    await gme.send({ embeds: [new EmbedBuilder().setColor(COLOR).setTitle('🔡 초성 퀴즈 끝').setDescription((stopped ? '초성 퀴즈를 그만했어요.\n\n' : '') + (ranking || '맞힌 사람이 없어요.'))], components: withDashboard([], 'games', gme.guildId, '전적 보기', '🎮'), allowedMentions: { parse: [] } });
}

// ── 서버 퀴즈 ──
export async function startQuiz(ch: Sendable, hostId: string, q: Pick<QuizQuestion, 'question' | 'answers' | 'hint'>, reward: number, seconds: number) {
    busy(ch.id);
    const gme: QuizGame = { kind: 'quiz', guildId: ch.guildId, channelId: ch.id, hostId, startedAt: Date.now(), send: o => ch.send(o), question: q.question, answers: q.answers.map(normalizeAnswer), shown: q.answers, reward, seconds, hint: q.hint, open: true };
    games.set(ch.id, gme);
    await ch.send({ embeds: [new EmbedBuilder().setColor(0xf5b041).setTitle('❓ 서버 퀴즈!').setDescription(`**${escapeMarkdown(q.question)}**`)
        .addFields({ name: '보상', value: `${reward.toLocaleString()}포인트`, inline: true }, { name: '제한 시간', value: `${seconds}초`, inline: true })
        .setFooter({ text: '정답을 채팅에 가장 먼저 쓰는 사람이 이겨요!' })] });
    if (q.hint) gme.hintTimer = t(() => { if (gme.open) void gme.send({ content: `💡 힌트: ${q.hint}` }).catch(note); }, seconds * 500);
    gme.timer = t(() => { void endQuiz(gme, null).catch(note); }, seconds * 1000);
}
async function endQuiz(gme: QuizGame, winner: Message | null, stopped = false) {
    if (games.get(gme.channelId) !== gme) return;
    games.delete(gme.channelId); clear(gme); gme.open = false;
    let got = 0;
    if (winner) {
        got = rewardGame(gme.guildId, winner.author.id, 'quiz', gme.reward);
        await winner.react('🏆').catch(() => {});
    }
    logQuiz(gme.guildId, { at: Date.now(), question: gme.question, winnerId: winner?.author.id ?? null, reward: got });
    const text = winner ? `🏆 <@${winner.author.id}>님이 가장 먼저 맞혔어요! (+${got.toLocaleString()}포인트)` : stopped ? '퀴즈를 그만했어요.' : '⏰ 시간 안에 아무도 맞히지 못했어요.';
    await gme.send({ embeds: [new EmbedBuilder().setColor(0xf5b041).setTitle('❓ 서버 퀴즈 끝').setDescription(`${text}\n\n문제: ${escapeMarkdown(gme.question)}\n정답: **${gme.shown.map(a => escapeMarkdown(a)).join(', ')}**`)], components: withDashboard([], 'points', gme.guildId, '포인트 순위', '🏅'), allowedMentions: { parse: [] } });
}

// ── 숫자야구 ──
export function baseballScore(secret: string, guess: string) {
    let s = 0, b = 0;
    for (let i = 0; i < 3; i++) { if (guess[i] === secret[i]) s++; else if (secret.includes(guess[i])) b++; }
    return { s, b };
}
export function makeSecret(rand = Math.random) {
    const d = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
    for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
    return d.slice(0, 3).join('');
}
export async function startBaseball(ch: Sendable, userId: string) {
    checkChannel(ch);
    const key = `${ch.id}:${userId}`;
    if (baseballs.has(key)) throw new Error('이 채널에서 이미 숫자야구를 하고 있어요. 세 자리 숫자를 채팅에 써 주세요.');
    const b: Baseball = { guildId: ch.guildId, channelId: ch.id, userId, secret: makeSecret(), tries: 0, history: [], send: o => ch.send(o) };
    baseballs.set(key, b); idle(b);
    await ch.send({ content: `⚾ <@${userId}>님의 숫자야구 시작! 1~9 중 서로 다른 숫자 세 개를 맞혀 보세요. 채팅에 **세 자리 숫자**(예: 123)를 쓰면 돼요. 기회는 10번이에요.`, allowedMentions: { users: [userId] } });
}
function idle(b: Baseball) {
    clearTimeout(b.timer);
    b.timer = t(() => { if (baseballs.get(`${b.channelId}:${b.userId}`) === b) { baseballs.delete(`${b.channelId}:${b.userId}`); void b.send({ content: `⚾ <@${b.userId}>님, 10분 동안 아무 입력이 없어서 숫자야구를 끝냈어요. 정답은 **${b.secret}**였어요.`, allowedMentions: { parse: [] } }).catch(note); } }, 600_000);
}
async function onBaseball(b: Baseball, m: Message) {
    const guess = m.content.trim();
    if (new Set(guess).size !== 3 || guess.includes('0')) { await m.reply({ content: '1~9 중 **서로 다른** 숫자 세 개로 써 주세요.', allowedMentions: { repliedUser: false } }).catch(note); return; }
    b.tries++; idle(b);
    const { s, b: ball } = baseballScore(b.secret, guess);
    b.history.push(`${guess} → ${s ? s + 'S ' : ''}${ball ? ball + 'B' : ''}${!s && !ball ? '아웃' : ''}`.trim());
    const key = `${b.channelId}:${b.userId}`;
    if (s === 3) {
        baseballs.delete(key); clearTimeout(b.timer);
        await m.reply({ content: `🎉 홈런! **${b.secret}** 정답이에요. ${b.tries}번 만에 맞혔어요!${rewardText(rewardGame(b.guildId, b.userId, 'baseball'))}`, allowedMentions: { repliedUser: false } }).catch(note);
        return;
    }
    if (b.tries >= 10) { baseballs.delete(key); clearTimeout(b.timer); await m.reply({ content: `😢 기회를 다 썼어요. 정답은 **${b.secret}**였어요.\n${b.history.join('\n')}`, allowedMentions: { repliedUser: false } }).catch(note); return; }
    await m.reply({ content: `⚾ ${b.history[b.history.length - 1]} · 남은 기회 ${10 - b.tries}번`, allowedMentions: { repliedUser: false } }).catch(note);
}

/** 게임을 그만해요. 채널 게임은 시작한 사람이나 관리자만, 숫자야구는 자기 것만 끝내요. */
export async function stopGame(channelId: string, userId: string, canManage: boolean) {
    const mine = baseballs.get(`${channelId}:${userId}`);
    if (mine) { baseballs.delete(`${channelId}:${userId}`); clearTimeout(mine.timer); return `숫자야구를 그만했어요. 정답은 **${mine.secret}**였어요.`; }
    const x = games.get(channelId);
    if (!x) throw new Error('이 채널에서 진행 중인 게임이 없어요.');
    if (x.hostId !== userId && !canManage) throw new Error('게임을 시작한 사람이나 메시지 관리 권한이 있는 사람만 끝낼 수 있어요.');
    if (x.kind === 'word') await endWord(x, true); else if (x.kind === 'chosung') await endChosung(x, true); else await endQuiz(x, null, true);
    return `${GAME_NAMES[x.kind]}를 끝냈어요.`;
}

/** 채팅으로 하는 게임(끝말잇기·초성 퀴즈·서버 퀴즈·숫자야구)의 답을 확인해요. */
/** 지금 이 채널에서 채팅으로 하는 게임이 있나요? */
export const gameHere = (channelId: string) => games.has(channelId);
export async function handleFunMessage(m: Message) {
    if (m.author.bot || !m.inGuild() || !m.content) return;
    const b = baseballs.get(`${m.channelId}:${m.author.id}`);
    if (b && /^\d{3}$/.test(m.content.trim())) return onBaseball(b, m);
    const gme = games.get(m.channelId);
    if (!gme) return;
    if (gme.kind === 'word') return onWord(gme, m);
    const ans = normalizeAnswer(m.content);
    if (gme.kind === 'chosung') { if (gme.open && ans === normalizeAnswer(gme.word)) return roundEnd(gme, m); return; }
    if (gme.kind === 'quiz' && gme.open && gme.answers.includes(ans)) return endQuiz(gme, m);
}

// ── 가위바위보 ──
const RPS = ['rock', 'scissors', 'paper'] as const;
type Rps = typeof RPS[number];
const RPS_LABEL: Record<Rps, string> = { rock: '✊ 바위', scissors: '✌️ 가위', paper: '🖐️ 보' };
/** a가 이기면 1, 지면 -1, 비기면 0 */
export function rpsResult(a: Rps, b: Rps) { if (a === b) return 0; return (a === 'rock' && b === 'scissors') || (a === 'scissors' && b === 'paper') || (a === 'paper' && b === 'rock') ? 1 : -1; }
const duels = new Map<string, { a: string; b: string; picks: Record<string, Rps>; guildId: string }>();
export function rpsButtons(owner: string, opponent?: string) {
    return [new ActionRowBuilder<ButtonBuilder>().addComponents(RPS.map(r => new ButtonBuilder().setCustomId(`rps:${r}:${owner}${opponent ? ':' + opponent : ''}`).setLabel(RPS_LABEL[r]).setStyle(ButtonStyle.Secondary)))];
}
export function rpsStart(guildId: string, channelId: string, userId: string, opponentId?: string) {
    if (!gameAllowed(guildId, channelId)) throw new Error('이 채널에서는 미니게임을 할 수 없어요. 대시보드의 미니게임 화면에서 정한 게임 채널을 써 주세요.');
    if (opponentId === userId) throw new Error('나 자신과는 대결할 수 없어요.');
    return opponentId
        ? { content: `✊✌️🖐️ <@${userId}>님이 <@${opponentId}>님에게 가위바위보 대결을 신청했어요! 두 사람 모두 버튼을 눌러 주세요. 무엇을 냈는지는 둘 다 고른 뒤에 공개돼요.`, components: rpsButtons(userId, opponentId), allowedMentions: { users: [opponentId] } }
        : { content: `✊✌️🖐️ <@${userId}>님, ${withGwa(BOT_NAMES.member)} 가위바위보! 하나를 골라 주세요.`, components: rpsButtons(userId), allowedMentions: { parse: [] as const } };
}
export async function handleGameInteraction(i: Interaction): Promise<boolean> {
    if (!i.isButton() || !i.customId.startsWith('rps:') || !i.inGuild()) return false;
    const [, pickRaw, owner, opponent] = i.customId.split(':');
    const mine = pickRaw as Rps;
    if (!RPS.includes(mine)) return true;
    try {
        if (!opponent) {
            if (i.user.id !== owner) { await i.reply({ content: '다른 사람의 게임이에요. /게임 가위바위보로 직접 해 보세요!', ephemeral: true }); return true; }
            const bot = pick(RPS), r = rpsResult(mine, bot);
            const got = r === 1 ? rewardGame(i.guildId, i.user.id, 'rps') : 0;
            const text = r === 1 ? `🎉 이겼어요!${rewardText(got)}` : r === 0 ? '🤝 비겼어요! 한 번 더?' : '😝 졌어요! 다시 도전해 보세요.';
            await i.update({ content: `<@${owner}> ${RPS_LABEL[mine]} vs ${BOT_NAMES.member} ${RPS_LABEL[bot]}\n${text}`, components: rpsButtons(owner), allowedMentions: { parse: [] } });
            return true;
        }
        if (i.user.id !== owner && i.user.id !== opponent) { await i.reply({ content: '이 대결에 참가한 두 사람만 고를 수 있어요.', ephemeral: true }); return true; }
        const d = duels.get(i.message.id) ?? { a: owner, b: opponent, picks: {}, guildId: i.guildId };
        duels.set(i.message.id, d);
        if (d.picks[i.user.id]) { await i.reply({ content: '이미 골랐어요. 상대를 기다려 주세요!', ephemeral: true }); return true; }
        d.picks[i.user.id] = mine;
        if (!d.picks[d.a] || !d.picks[d.b]) { await i.reply({ content: `${RPS_LABEL[mine]}를 골랐어요. 상대가 고르면 결과가 나와요!`, ephemeral: true }); return true; }
        duels.delete(i.message.id);
        const r = rpsResult(d.picks[d.a], d.picks[d.b]);
        const winner = r === 1 ? d.a : r === -1 ? d.b : null;
        const got = winner ? rewardGame(d.guildId, winner, 'rps') : 0;
        await i.update({ content: `<@${d.a}> ${RPS_LABEL[d.picks[d.a]]} vs <@${d.b}> ${RPS_LABEL[d.picks[d.b]]}\n${winner ? `🎉 <@${winner}>님 승리!${rewardText(got)}` : '🤝 비겼어요!'}`, components: [], allowedMentions: { parse: [] } });
    } catch (e) {
        const content = whyFailed(e, '게임 처리에 실패했어요.');
        if (i.replied || i.deferred) await i.followUp({ content, ephemeral: true }).catch(() => {}); else await i.reply({ content, ephemeral: true }).catch(() => {});
    }
    return true;
}

/** 테스트용: 진행 중인 게임을 모두 끝내요. */
export function resetGames() { for (const x of games.values()) clear(x); games.clear(); for (const b of baseballs.values()) clearTimeout(b.timer); baseballs.clear(); duels.clear(); }
