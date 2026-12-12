"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.canManagePoll = void 0;
exports.getPoll = getPoll;
exports.activePolls = activePolls;
exports.tally = tally;
exports.vote = vote;
exports.pollEmbed = pollEmbed;
exports.pollButtons = pollButtons;
exports.createPoll = createPoll;
exports.endPoll = endPoll;
exports.startPolls = startPolls;
exports.handlePollInteraction = handlePollInteraction;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const discord_js_1 = require("discord.js");
const dashboardLink_1 = require("../utils/dashboardLink");
const file = node_path_1.default.resolve(process.env.POLLS_FILE || 'data/polls.json');
let data = { polls: {} };
if (node_fs_1.default.existsSync(file)) {
    const loaded = JSON.parse(node_fs_1.default.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.polls !== 'object')
        throw new Error('투표 파일 형식이 잘못되었습니다.');
    data = loaded;
}
function save() { node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true }); node_fs_1.default.writeFileSync(file + '.tmp', JSON.stringify(data)); node_fs_1.default.renameSync(file + '.tmp', file); }
const timers = new Map();
let client;
function getPoll(id) { return data.polls[id]; }
function activePolls(guildId) { return Object.entries(data.polls).filter(([, p]) => p.guildId === guildId); }
function tally(p) {
    const counts = p.options.map(() => 0);
    for (const choice of Object.values(p.votes))
        for (const n of choice)
            if (counts[n] !== undefined)
                counts[n]++;
    return { counts, voters: Object.keys(p.votes).length };
}
function vote(id, userId, option) {
    const p = data.polls[id];
    if (!p || p.endsAt <= Date.now())
        throw new Error('이미 끝난 투표예요.');
    if (!Number.isInteger(option) || option < 0 || option >= p.options.length)
        throw new Error('선택지를 다시 골라주세요.');
    const old = p.votes[userId] || [];
    let next;
    if (old.includes(option))
        next = old.filter(n => n !== option);
    else
        next = p.multi ? [...old, option].sort((a, b) => a - b) : [option];
    if (next.length)
        p.votes[userId] = next;
    else
        delete p.votes[userId];
    try {
        save();
    }
    catch (e) {
        if (old.length)
            p.votes[userId] = old;
        else
            delete p.votes[userId];
        throw e;
    }
    return next;
}
const BAR = 10;
function pollEmbed(p, ended = false) {
    const { counts, voters } = tally(p), total = counts.reduce((a, b) => a + b, 0), max = Math.max(...counts);
    const lines = p.options.map((o, n) => {
        const pct = total ? Math.round(counts[n] / total * 100) : 0, fill = total ? Math.round(counts[n] / total * BAR) : 0;
        const win = ended && max > 0 && counts[n] === max ? ' 🏆' : '';
        return `**${n + 1}. ${(0, discord_js_1.escapeMarkdown)(o)}**${win}\n${'█'.repeat(fill)}${'░'.repeat(BAR - fill)} ${counts[n]}표 (${pct}%)`;
    });
    return new discord_js_1.EmbedBuilder().setColor(ended ? 0x95A5A6 : 0x5865F2).setTitle(`📊 ${p.question}`).setDescription(lines.join('\n\n'))
        .addFields({ name: ended ? '마감' : '마감 시각', value: `<t:${Math.floor(p.endsAt / 1000)}:${ended ? 'f' : 'R'}>`, inline: true }, { name: '참여', value: `${voters}명`, inline: true }, { name: '방식', value: p.multi ? '여러 개 선택' : '하나만 선택', inline: true })
        .setFooter({ text: ended ? '투표가 끝났어요.' : '버튼을 누르면 투표하고, 다시 누르면 취소돼요.' });
}
function pollButtons(p, disabled = false) {
    const rows = [];
    p.options.forEach((o, n) => {
        if (n % 5 === 0)
            rows.push(new discord_js_1.ActionRowBuilder());
        rows[rows.length - 1].addComponents(new discord_js_1.ButtonBuilder().setCustomId(`poll:${n}`).setLabel(`${n + 1}. ${o}`.slice(0, 80)).setStyle(discord_js_1.ButtonStyle.Primary).setDisabled(disabled));
    });
    return (0, dashboardLink_1.withDashboard)(rows, 'polls', p.guildId, '대시보드에서 결과 보기', '📊');
}
function createPoll(messageId, poll) {
    if (activePolls(poll.guildId).length >= 20)
        throw new Error('진행 중인 투표는 서버마다 20개까지 만들 수 있어요.');
    data.polls[messageId] = poll;
    try {
        save();
    }
    catch (e) {
        delete data.polls[messageId];
        throw e;
    }
    schedule(messageId);
}
async function endPoll(id) {
    const p = data.polls[id];
    if (!p)
        return undefined;
    clearTimeout(timers.get(id));
    timers.delete(id);
    p.endsAt = Math.min(p.endsAt, Date.now());
    delete data.polls[id];
    save();
    if (client) {
        const ch = await client.channels.fetch(p.channelId).catch(() => null);
        if (ch?.isTextBased() && 'messages' in ch) {
            const msg = await ch.messages.fetch(id).catch(() => null);
            if (msg) {
                await msg.edit({ embeds: [pollEmbed(p, true)], components: pollButtons(p, true) }).catch(() => { });
                const { counts } = tally(p), max = Math.max(...counts);
                const winners = max > 0 ? p.options.filter((_, n) => counts[n] === max) : [];
                await msg.reply({ content: `📊 **${(0, discord_js_1.escapeMarkdown)(p.question)}** 투표가 끝났어요! ` + (winners.length ? `가장 많은 표: ${winners.map(w => `**${(0, discord_js_1.escapeMarkdown)(w)}**`).join(', ')} (${max}표)` : '투표한 사람이 없어요.'), allowedMentions: { parse: [] } }).catch(() => { });
            }
        }
    }
    return p;
}
function schedule(id) {
    const p = data.polls[id];
    if (!p || !client)
        return;
    clearTimeout(timers.get(id));
    const t = setTimeout(() => { void endPoll(id).catch(() => console.error('투표 마감 실패')); }, Math.max(0, p.endsAt - Date.now()));
    t.unref();
    timers.set(id, t);
}
function startPolls(c) { client = c; for (const id of Object.keys(data.polls))
    schedule(id); }
async function handlePollInteraction(i) {
    if (!i.isButton() || !i.customId.startsWith('poll:'))
        return false;
    try {
        const p = getPoll(i.message.id);
        if (!p)
            throw new Error('이미 끝난 투표예요.');
        const mine = vote(i.message.id, i.user.id, Number(i.customId.slice(5)));
        await i.update({ embeds: [pollEmbed(p)] });
        await i.followUp({ content: mine.length ? `✅ 내 선택: ${mine.map(n => `**${(0, discord_js_1.escapeMarkdown)(p.options[n])}**`).join(', ')}` : '✅ 투표를 취소했어요.', ephemeral: true });
    }
    catch (error) {
        const content = error instanceof Error ? error.message : '투표 처리에 실패했습니다.';
        if (i.deferred || i.replied)
            await i.followUp({ content, ephemeral: true }).catch(() => { });
        else
            await i.reply({ content, ephemeral: true }).catch(() => { });
    }
    return true;
}
const canManagePoll = (p, userId, perms) => p.hostId === userId || Boolean(perms?.has(discord_js_1.PermissionFlagsBits.ManageMessages));
exports.canManagePoll = canManagePoll;
