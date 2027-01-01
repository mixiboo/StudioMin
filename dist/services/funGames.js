"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.gameHere = exports.COLOR = void 0;
exports.channelGame = channelGame;
exports.activeGames = activeGames;
exports.busy = busy;
exports.startWordChain = startWordChain;
exports.startChosung = startChosung;
exports.startQuiz = startQuiz;
exports.baseballScore = baseballScore;
exports.makeSecret = makeSecret;
exports.startBaseball = startBaseball;
exports.stopGame = stopGame;
exports.handleFunMessage = handleFunMessage;
exports.rpsResult = rpsResult;
exports.rpsButtons = rpsButtons;
exports.rpsStart = rpsStart;
exports.handleGameInteraction = handleGameInteraction;
exports.resetGames = resetGames;
const botPerms_1 = require("../utils/botPerms");
const discord_js_1 = require("discord.js");
const fun_1 = require("./fun");
const funWords_1 = require("./funWords");
const chatGames_1 = require("./chatGames");
const dashboardLink_1 = require("../utils/dashboardLink");
const bots_1 = require("../bots");
const withGwa = (n) => (0, bots_1.withGa)(n).endsWith('이') && !n.endsWith('이') ? n + '과' : n + '와';
exports.COLOR = 0x9b7fd4;
const games = new Map();
const baseballs = new Map();
const t = (fn, ms) => { const x = setTimeout(fn, ms); x.unref?.(); return x; };
const clear = (x) => { clearTimeout(x.timer); clearTimeout(x.hintTimer); };
const note = (e) => console.error('미니게임 메시지 실패:', e?.message || e);
const rewardText = (n) => n > 0 ? ` (+${n.toLocaleString()}포인트)` : ' (오늘 게임 보상은 다 받았어요)';
function channelGame(channelId) { const x = games.get(channelId); return x ? { kind: x.kind, hostId: x.hostId, startedAt: x.startedAt } : null; }
function activeGames(guildId) {
    const out = [];
    for (const x of games.values())
        if (x.guildId === guildId)
            out.push({ kind: x.kind, name: fun_1.GAME_NAMES[x.kind], channelId: x.channelId, hostId: x.hostId, startedAt: x.startedAt,
                detail: x.kind === 'word' ? `${x.count}개 이어짐` : x.kind === 'chosung' ? `${x.round}/${x.rounds} 라운드` : x.question.slice(0, 60) });
    for (const b of baseballs.values())
        if (b.guildId === guildId)
            out.push({ kind: 'baseball', name: '숫자야구', channelId: b.channelId, hostId: b.userId, startedAt: 0, detail: `${b.tries}/10번째` });
    return out;
}
function busy(channelId) {
    const other = (0, chatGames_1.chatGame)(channelId);
    if (other)
        throw new Error(`이 채널에서는 지금 ${other.name}을 하고 있어요. 끝난 뒤에 시작해 주세요.`);
    const x = games.get(channelId);
    if (x)
        throw new Error(`이 채널에서는 지금 ${fun_1.GAME_NAMES[x.kind]}를 하고 있어요. 끝난 뒤에 시작하거나 /게임 그만으로 끝내 주세요.`);
}
function checkChannel(ch) { if (!(0, fun_1.gameAllowed)(ch.guildId, ch.id))
    throw new Error('이 채널에서는 미니게임을 할 수 없어요. 대시보드의 미니게임 화면에서 정한 게임 채널을 써 주세요.'); }
async function startWordChain(ch, hostId, seconds = 30) {
    checkChannel(ch);
    busy(ch.id);
    const all = Object.values(funWords_1.CHOSUNG_WORDS).flat().filter(w => /^[가-힣]+$/.test(w));
    const first = (0, funWords_1.pick)(all);
    const gme = { kind: 'word', guildId: ch.guildId, channelId: ch.id, hostId, startedAt: Date.now(), send: o => ch.send(o), last: first, used: new Set([first]), lastUser: null, count: 0, seconds, players: {} };
    games.set(ch.id, gme);
    arm(gme);
    await ch.send({ embeds: [new discord_js_1.EmbedBuilder().setColor(exports.COLOR).setTitle('🔤 끝말잇기 시작!').setDescription(`첫 단어는 **${first}**예요.\n**${nextHint(first)}**(으)로 시작하는 단어를 채팅에 써 주세요.`)
                .addFields({ name: '규칙', value: `• 한글 2~15글자 단어, 같은 사람이 연달아 쓸 수 없어요.\n• 이미 나온 단어는 안 돼요. 두음법칙(라→나, 리→이)은 쓸 수 있어요.\n• ${seconds}초 동안 아무도 못 이으면 마지막으로 이은 사람이 이겨요.\n• 사전 확인은 하지 않으니 서로 양심껏 해 주세요!` })], allowedMentions: { parse: [] } });
}
const nextHint = (w) => (0, funWords_1.startOptions)(w[w.length - 1]).join(' 또는 ');
function arm(gme) {
    clearTimeout(gme.timer);
    gme.timer = t(() => { void endWord(gme).catch(note); }, gme.seconds * 1000);
}
async function endWord(gme, stopped = false) {
    if (games.get(gme.channelId) !== gme)
        return;
    games.delete(gme.channelId);
    clear(gme);
    const ranking = Object.entries(gme.players).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n], i) => `${i + 1}. <@${id}> ${n}개`).join('\n');
    let text;
    if (stopped)
        text = '끝말잇기를 그만했어요.';
    else if (!gme.lastUser)
        text = `⏰ ${gme.seconds}초 동안 아무도 잇지 못해서 끝났어요.`;
    else
        text = `⏰ 시간 끝! 마지막 단어 **${gme.last}**를 쓴 <@${gme.lastUser}>님이 이겼어요!${rewardText((0, fun_1.rewardGame)(gme.guildId, gme.lastUser, 'word'))}`;
    await gme.send({ embeds: [new discord_js_1.EmbedBuilder().setColor(exports.COLOR).setTitle('🔤 끝말잇기 끝').setDescription(`${text}\n이어진 단어: **${gme.count}개**` + (ranking ? `\n\n**많이 이은 사람**\n${ranking}` : ''))], components: (0, dashboardLink_1.withDashboard)([], 'games', gme.guildId, '전적 보기', '🎮'), allowedMentions: { parse: [] } });
}
async function onWord(gme, m) {
    const w = m.content.trim();
    if (!/^[가-힣]{2,15}$/.test(w))
        return;
    const reject = async (why) => { const r = await m.reply({ content: `❌ ${why}`, allowedMentions: { repliedUser: false } }).catch(() => null); if (r)
        t(() => { void r.delete().catch(() => { }); }, 5000); };
    if (gme.lastUser === m.author.id)
        return reject('같은 사람이 연달아 쓸 수 없어요.');
    if (!(0, funWords_1.startOptions)(gme.last[gme.last.length - 1]).includes(w[0]))
        return reject(`**${nextHint(gme.last)}**(으)로 시작해야 해요.`);
    if (gme.used.has(w))
        return reject('이미 나온 단어예요.');
    gme.used.add(w);
    gme.last = w;
    gme.lastUser = m.author.id;
    gme.count++;
    gme.players[m.author.id] = (gme.players[m.author.id] || 0) + 1;
    arm(gme);
    await m.react('✅').catch(() => { });
    await m.reply({ content: `➡️ 다음 글자: **${nextHint(w)}** (${gme.seconds}초)`, allowedMentions: { repliedUser: false } }).catch(note);
}
async function startChosung(ch, hostId, opts = {}) {
    checkChannel(ch);
    busy(ch.id);
    const topic = opts.topic && funWords_1.CHOSUNG_TOPICS.includes(opts.topic) ? opts.topic : null;
    const gme = { kind: 'chosung', guildId: ch.guildId, channelId: ch.id, hostId, startedAt: Date.now(), send: o => ch.send(o), topic, round: 0, rounds: Math.min(10, Math.max(1, opts.rounds || 5)), word: '', wordTopic: '', seconds: Math.min(120, Math.max(10, opts.seconds || 30)), scores: {}, used: new Set(), open: false };
    games.set(ch.id, gme);
    await ch.send({ embeds: [new discord_js_1.EmbedBuilder().setColor(exports.COLOR).setTitle('🔡 초성 퀴즈 시작!').setDescription(`주제: **${topic || '아무거나'}** · ${gme.rounds}라운드 · 라운드마다 ${gme.seconds}초\n초성을 보고 정답을 채팅에 먼저 쓰는 사람이 이겨요. 반쯤 지나면 힌트가 나와요.`)] });
    await nextRound(gme);
}
async function nextRound(gme) {
    if (games.get(gme.channelId) !== gme)
        return;
    gme.round++;
    const topic = gme.topic || (0, funWords_1.pick)(funWords_1.CHOSUNG_TOPICS);
    const pool = funWords_1.CHOSUNG_WORDS[topic].filter(w => !gme.used.has(w));
    gme.word = (0, funWords_1.pick)(pool.length ? pool : funWords_1.CHOSUNG_WORDS[topic]);
    gme.wordTopic = topic;
    gme.used.add(gme.word);
    gme.open = true;
    await gme.send({ embeds: [new discord_js_1.EmbedBuilder().setColor(exports.COLOR).setTitle(`🔡 ${gme.round}/${gme.rounds} 라운드 · ${topic}`).setDescription(`# ${(0, funWords_1.toChosung)(gme.word).split('').join(' ')}`).setFooter({ text: `${gme.seconds}초 안에 맞혀 주세요!` })] }).catch(note);
    const word = gme.word;
    gme.hintTimer = t(() => { if (gme.open && gme.word === word)
        void gme.send({ content: `💡 힌트: **${word[0]}${(0, funWords_1.toChosung)(word.slice(1))}** (${word.length}글자)` }).catch(note); }, gme.seconds * 500);
    gme.timer = t(() => { if (gme.open && gme.word === word)
        void roundEnd(gme, null).catch(note); }, gme.seconds * 1000);
}
async function roundEnd(gme, winner) {
    gme.open = false;
    clear(gme);
    if (winner) {
        gme.scores[winner.author.id] = (gme.scores[winner.author.id] || 0) + 1;
        await winner.react('🎉').catch(() => { });
        await winner.reply({ content: `🎉 정답! **${gme.word}**${rewardText((0, fun_1.rewardGame)(gme.guildId, winner.author.id, 'chosung'))}`, allowedMentions: { repliedUser: false } }).catch(note);
    }
    else
        await gme.send({ content: `⏰ 시간 끝! 정답은 **${gme.word}**였어요.` }).catch(note);
    if (gme.round >= gme.rounds)
        return endChosung(gme);
    gme.timer = t(() => { void nextRound(gme).catch(note); }, 3000);
}
async function endChosung(gme, stopped = false) {
    if (games.get(gme.channelId) !== gme)
        return;
    games.delete(gme.channelId);
    clear(gme);
    const ranking = Object.entries(gme.scores).sort((a, b) => b[1] - a[1]).map(([id, n], i) => `${['🥇', '🥈', '🥉'][i] || `${i + 1}.`} <@${id}> ${n}문제`).join('\n');
    await gme.send({ embeds: [new discord_js_1.EmbedBuilder().setColor(exports.COLOR).setTitle('🔡 초성 퀴즈 끝').setDescription((stopped ? '초성 퀴즈를 그만했어요.\n\n' : '') + (ranking || '맞힌 사람이 없어요.'))], components: (0, dashboardLink_1.withDashboard)([], 'games', gme.guildId, '전적 보기', '🎮'), allowedMentions: { parse: [] } });
}
async function startQuiz(ch, hostId, q, reward, seconds) {
    busy(ch.id);
    const gme = { kind: 'quiz', guildId: ch.guildId, channelId: ch.id, hostId, startedAt: Date.now(), send: o => ch.send(o), question: q.question, answers: q.answers.map(funWords_1.normalizeAnswer), shown: q.answers, reward, seconds, hint: q.hint, open: true };
    games.set(ch.id, gme);
    await ch.send({ embeds: [new discord_js_1.EmbedBuilder().setColor(0xf5b041).setTitle('❓ 서버 퀴즈!').setDescription(`**${(0, discord_js_1.escapeMarkdown)(q.question)}**`)
                .addFields({ name: '보상', value: `${reward.toLocaleString()}포인트`, inline: true }, { name: '제한 시간', value: `${seconds}초`, inline: true })
                .setFooter({ text: '정답을 채팅에 가장 먼저 쓰는 사람이 이겨요!' })] });
    if (q.hint)
        gme.hintTimer = t(() => { if (gme.open)
            void gme.send({ content: `💡 힌트: ${q.hint}` }).catch(note); }, seconds * 500);
    gme.timer = t(() => { void endQuiz(gme, null).catch(note); }, seconds * 1000);
}
async function endQuiz(gme, winner, stopped = false) {
    if (games.get(gme.channelId) !== gme)
        return;
    games.delete(gme.channelId);
    clear(gme);
    gme.open = false;
    let got = 0;
    if (winner) {
        got = (0, fun_1.rewardGame)(gme.guildId, winner.author.id, 'quiz', gme.reward);
        await winner.react('🏆').catch(() => { });
    }
    (0, fun_1.logQuiz)(gme.guildId, { at: Date.now(), question: gme.question, winnerId: winner?.author.id ?? null, reward: got });
    const text = winner ? `🏆 <@${winner.author.id}>님이 가장 먼저 맞혔어요! (+${got.toLocaleString()}포인트)` : stopped ? '퀴즈를 그만했어요.' : '⏰ 시간 안에 아무도 맞히지 못했어요.';
    await gme.send({ embeds: [new discord_js_1.EmbedBuilder().setColor(0xf5b041).setTitle('❓ 서버 퀴즈 끝').setDescription(`${text}\n\n문제: ${(0, discord_js_1.escapeMarkdown)(gme.question)}\n정답: **${gme.shown.map(a => (0, discord_js_1.escapeMarkdown)(a)).join(', ')}**`)], components: (0, dashboardLink_1.withDashboard)([], 'points', gme.guildId, '포인트 순위', '🏅'), allowedMentions: { parse: [] } });
}
function baseballScore(secret, guess) {
    let s = 0, b = 0;
    for (let i = 0; i < 3; i++) {
        if (guess[i] === secret[i])
            s++;
        else if (secret.includes(guess[i]))
            b++;
    }
    return { s, b };
}
function makeSecret(rand = Math.random) {
    const d = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
    for (let i = d.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [d[i], d[j]] = [d[j], d[i]];
    }
    return d.slice(0, 3).join('');
}
async function startBaseball(ch, userId) {
    checkChannel(ch);
    const key = `${ch.id}:${userId}`;
    if (baseballs.has(key))
        throw new Error('이 채널에서 이미 숫자야구를 하고 있어요. 세 자리 숫자를 채팅에 써 주세요.');
    const b = { guildId: ch.guildId, channelId: ch.id, userId, secret: makeSecret(), tries: 0, history: [], send: o => ch.send(o) };
    baseballs.set(key, b);
    idle(b);
    await ch.send({ content: `⚾ <@${userId}>님의 숫자야구 시작! 1~9 중 서로 다른 숫자 세 개를 맞혀 보세요. 채팅에 **세 자리 숫자**(예: 123)를 쓰면 돼요. 기회는 10번이에요.`, allowedMentions: { users: [userId] } });
}
function idle(b) {
    clearTimeout(b.timer);
    b.timer = t(() => { if (baseballs.get(`${b.channelId}:${b.userId}`) === b) {
        baseballs.delete(`${b.channelId}:${b.userId}`);
        void b.send({ content: `⚾ <@${b.userId}>님, 10분 동안 아무 입력이 없어서 숫자야구를 끝냈어요. 정답은 **${b.secret}**였어요.`, allowedMentions: { parse: [] } }).catch(note);
    } }, 600000);
}
async function onBaseball(b, m) {
    const guess = m.content.trim();
    if (new Set(guess).size !== 3 || guess.includes('0')) {
        await m.reply({ content: '1~9 중 **서로 다른** 숫자 세 개로 써 주세요.', allowedMentions: { repliedUser: false } }).catch(note);
        return;
    }
    b.tries++;
    idle(b);
    const { s, b: ball } = baseballScore(b.secret, guess);
    b.history.push(`${guess} → ${s ? s + 'S ' : ''}${ball ? ball + 'B' : ''}${!s && !ball ? '아웃' : ''}`.trim());
    const key = `${b.channelId}:${b.userId}`;
    if (s === 3) {
        baseballs.delete(key);
        clearTimeout(b.timer);
        await m.reply({ content: `🎉 홈런! **${b.secret}** 정답이에요. ${b.tries}번 만에 맞혔어요!${rewardText((0, fun_1.rewardGame)(b.guildId, b.userId, 'baseball'))}`, allowedMentions: { repliedUser: false } }).catch(note);
        return;
    }
    if (b.tries >= 10) {
        baseballs.delete(key);
        clearTimeout(b.timer);
        await m.reply({ content: `😢 기회를 다 썼어요. 정답은 **${b.secret}**였어요.\n${b.history.join('\n')}`, allowedMentions: { repliedUser: false } }).catch(note);
        return;
    }
    await m.reply({ content: `⚾ ${b.history[b.history.length - 1]} · 남은 기회 ${10 - b.tries}번`, allowedMentions: { repliedUser: false } }).catch(note);
}
async function stopGame(channelId, userId, canManage) {
    const mine = baseballs.get(`${channelId}:${userId}`);
    if (mine) {
        baseballs.delete(`${channelId}:${userId}`);
        clearTimeout(mine.timer);
        return `숫자야구를 그만했어요. 정답은 **${mine.secret}**였어요.`;
    }
    const x = games.get(channelId);
    if (!x)
        throw new Error('이 채널에서 진행 중인 게임이 없어요.');
    if (x.hostId !== userId && !canManage)
        throw new Error('게임을 시작한 사람이나 메시지 관리 권한이 있는 사람만 끝낼 수 있어요.');
    if (x.kind === 'word')
        await endWord(x, true);
    else if (x.kind === 'chosung')
        await endChosung(x, true);
    else
        await endQuiz(x, null, true);
    return `${fun_1.GAME_NAMES[x.kind]}를 끝냈어요.`;
}
const gameHere = (channelId) => games.has(channelId);
exports.gameHere = gameHere;
async function handleFunMessage(m) {
    if (m.author.bot || !m.inGuild() || !m.content)
        return;
    const b = baseballs.get(`${m.channelId}:${m.author.id}`);
    if (b && /^\d{3}$/.test(m.content.trim()))
        return onBaseball(b, m);
    const gme = games.get(m.channelId);
    if (!gme)
        return;
    if (gme.kind === 'word')
        return onWord(gme, m);
    const ans = (0, funWords_1.normalizeAnswer)(m.content);
    if (gme.kind === 'chosung') {
        if (gme.open && ans === (0, funWords_1.normalizeAnswer)(gme.word))
            return roundEnd(gme, m);
        return;
    }
    if (gme.kind === 'quiz' && gme.open && gme.answers.includes(ans))
        return endQuiz(gme, m);
}
const RPS = ['rock', 'scissors', 'paper'];
const RPS_LABEL = { rock: '✊ 바위', scissors: '✌️ 가위', paper: '🖐️ 보' };
function rpsResult(a, b) { if (a === b)
    return 0; return (a === 'rock' && b === 'scissors') || (a === 'scissors' && b === 'paper') || (a === 'paper' && b === 'rock') ? 1 : -1; }
const duels = new Map();
function rpsButtons(owner, opponent) {
    return [new discord_js_1.ActionRowBuilder().addComponents(RPS.map(r => new discord_js_1.ButtonBuilder().setCustomId(`rps:${r}:${owner}${opponent ? ':' + opponent : ''}`).setLabel(RPS_LABEL[r]).setStyle(discord_js_1.ButtonStyle.Secondary)))];
}
function rpsStart(guildId, channelId, userId, opponentId) {
    if (!(0, fun_1.gameAllowed)(guildId, channelId))
        throw new Error('이 채널에서는 미니게임을 할 수 없어요. 대시보드의 미니게임 화면에서 정한 게임 채널을 써 주세요.');
    if (opponentId === userId)
        throw new Error('나 자신과는 대결할 수 없어요.');
    return opponentId
        ? { content: `✊✌️🖐️ <@${userId}>님이 <@${opponentId}>님에게 가위바위보 대결을 신청했어요! 두 사람 모두 버튼을 눌러 주세요. 무엇을 냈는지는 둘 다 고른 뒤에 공개돼요.`, components: rpsButtons(userId, opponentId), allowedMentions: { users: [opponentId] } }
        : { content: `✊✌️🖐️ <@${userId}>님, ${withGwa(bots_1.BOT_NAMES.member)} 가위바위보! 하나를 골라 주세요.`, components: rpsButtons(userId), allowedMentions: { parse: [] } };
}
async function handleGameInteraction(i) {
    if (!i.isButton() || !i.customId.startsWith('rps:') || !i.inGuild())
        return false;
    const [, pickRaw, owner, opponent] = i.customId.split(':');
    const mine = pickRaw;
    if (!RPS.includes(mine))
        return true;
    try {
        if (!opponent) {
            if (i.user.id !== owner) {
                await i.reply({ content: '다른 사람의 게임이에요. /게임 가위바위보로 직접 해 보세요!', ephemeral: true });
                return true;
            }
            const bot = (0, funWords_1.pick)(RPS), r = rpsResult(mine, bot);
            const got = r === 1 ? (0, fun_1.rewardGame)(i.guildId, i.user.id, 'rps') : 0;
            const text = r === 1 ? `🎉 이겼어요!${rewardText(got)}` : r === 0 ? '🤝 비겼어요! 한 번 더?' : '😝 졌어요! 다시 도전해 보세요.';
            await i.update({ content: `<@${owner}> ${RPS_LABEL[mine]} vs ${bots_1.BOT_NAMES.member} ${RPS_LABEL[bot]}\n${text}`, components: rpsButtons(owner), allowedMentions: { parse: [] } });
            return true;
        }
        if (i.user.id !== owner && i.user.id !== opponent) {
            await i.reply({ content: '이 대결에 참가한 두 사람만 고를 수 있어요.', ephemeral: true });
            return true;
        }
        const d = duels.get(i.message.id) ?? { a: owner, b: opponent, picks: {}, guildId: i.guildId };
        duels.set(i.message.id, d);
        if (d.picks[i.user.id]) {
            await i.reply({ content: '이미 골랐어요. 상대를 기다려 주세요!', ephemeral: true });
            return true;
        }
        d.picks[i.user.id] = mine;
        if (!d.picks[d.a] || !d.picks[d.b]) {
            await i.reply({ content: `${RPS_LABEL[mine]}를 골랐어요. 상대가 고르면 결과가 나와요!`, ephemeral: true });
            return true;
        }
        duels.delete(i.message.id);
        const r = rpsResult(d.picks[d.a], d.picks[d.b]);
        const winner = r === 1 ? d.a : r === -1 ? d.b : null;
        const got = winner ? (0, fun_1.rewardGame)(d.guildId, winner, 'rps') : 0;
        await i.update({ content: `<@${d.a}> ${RPS_LABEL[d.picks[d.a]]} vs <@${d.b}> ${RPS_LABEL[d.picks[d.b]]}\n${winner ? `🎉 <@${winner}>님 승리!${rewardText(got)}` : '🤝 비겼어요!'}`, components: [], allowedMentions: { parse: [] } });
    }
    catch (e) {
        const content = (0, botPerms_1.whyFailed)(e, '게임 처리에 실패했어요.');
        if (i.replied || i.deferred)
            await i.followUp({ content, ephemeral: true }).catch(() => { });
        else
            await i.reply({ content, ephemeral: true }).catch(() => { });
    }
    return true;
}
function resetGames() { for (const x of games.values())
    clear(x); games.clear(); for (const b of baseballs.values())
    clearTimeout(b.timer); baseballs.clear(); duels.clear(); }
