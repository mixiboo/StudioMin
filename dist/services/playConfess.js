"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ANON_NOTE = void 0;
exports.careNote = careNote;
exports.canSeeConfess = canSeeConfess;
exports.confessRow = confessRow;
exports.postConfession = postConfession;
exports.findConfession = findConfession;
exports.anonName = anonName;
exports.replyConfession = replyConfession;
exports.deleteConfession = deleteConfession;
exports.confessAuthor = confessAuthor;
exports.blockConfessor = blockConfessor;
exports.confessPanel = confessPanel;
exports.sendConfessPanel = sendConfessPanel;
const discord_js_1 = require("discord.js");
const playData_1 = require("./playData");
const profanity_1 = require("./profanity");
const dashboardLink_1 = require("../utils/dashboardLink");
const COLOR = 0x8fb8e8, KEEP = 300, COOLDOWN = 60000, DAILY = 10, REPLY_COOLDOWN = 10000, MAX_REPLIES = 100;
exports.ANON_NOTE = '이름은 공개되지 않아요. 문제가 생기면 서버 어드민만 글쓴이를 확인할 수 있어요.';
const lastReply = new Map();
function careNote(text) {
    const t = text.replace(/\s+/g, '');
    return /자살|자해|죽고싶|죽어버리고싶|죽을래|살기싫|살고싶지않|사라지고싶|목숨을끊/.test(t)
        ? '\n\n많이 힘들었겠어요. 혼자 견디지 않아도 돼요. **자살예방 상담전화 109**에서 24시간 언제든 무료로 이야기를 들어 줘요. 지금 위험하다고 느껴지면 112나 119에 바로 연락해 주세요.' : '';
}
function channelOf(guild, id = (0, playData_1.playSettings)(guild.id).confessChannelId) {
    if (!id)
        throw new Error('아직 고민함 채널이 정해지지 않았어요. 관리자가 /고민 설정 이나 대시보드에서 정할 수 있어요.');
    const ch = guild.channels.cache.get(id);
    if (!ch?.isTextBased() || !('send' in ch))
        throw new Error('고민함 채널을 찾지 못했어요. 관리자에게 알려 주세요.');
    return ch;
}
function canSeeConfess(guild, userId) {
    const id = (0, playData_1.playSettings)(guild.id).confessChannelId, ch = id ? guild.channels.cache.get(id) : null, m = guild.members.cache.get(userId);
    return !!(ch && m && ch.permissionsFor(m)?.has(discord_js_1.PermissionFlagsBits.ViewChannel));
}
function cleanText(guildId, raw, max) {
    const t = String(raw ?? '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
    if (t.length < 2 || t.length > max)
        throw new Error(`글은 2~${max}자로 써 주세요.`);
    if ((0, playData_1.playSettings)(guildId).confessFilter && (0, profanity_1.findProfanity)(t, guildId, true))
        throw new Error('욕설이 들어 있어서 올리지 않았어요. 조금만 고쳐서 다시 써 주세요.');
    return t;
}
function confessRow(guildId, id) {
    const row = new discord_js_1.ActionRowBuilder();
    if ((0, playData_1.playSettings)(guildId).confessReplies)
        row.addComponents(new discord_js_1.ButtonBuilder().setCustomId(`confess:reply:${id}`).setLabel('익명으로 답하기').setEmoji('💌').setStyle(discord_js_1.ButtonStyle.Primary));
    row.addComponents(new discord_js_1.ButtonBuilder().setCustomId('confess:open').setLabel('나도 고민 쓰기').setEmoji('✏️').setStyle(discord_js_1.ButtonStyle.Secondary));
    return [row];
}
function guard(guild, userId) {
    if (!canSeeConfess(guild, userId)) {
        channelOf(guild);
        throw new Error('고민함 채널을 볼 수 있는 멤버만 쓸 수 있어요.');
    }
    if ((0, playData_1.playGuild)(guild.id).confessBlocked.includes(userId))
        throw new Error('이 서버의 고민함을 쓸 수 없게 되어 있어요. 관리자에게 문의해 주세요.');
}
const sending = new Set();
async function postConfession(guild, userId, raw, now = Date.now()) {
    const ch = channelOf(guild);
    guard(guild, userId);
    const text = cleanText(guild.id, raw, 1500), g = (0, playData_1.playGuild)(guild.id), mine = g.confessions.filter(c => c.uid === userId), key = `${guild.id}:${userId}`;
    if (sending.has(key) || mine.some(c => now - c.at < COOLDOWN))
        throw new Error('글은 1분에 하나씩 쓸 수 있어요. 잠시 뒤에 다시 써 주세요.');
    if (mine.filter(c => now - c.at < playData_1.DAY_MS).length >= DAILY)
        throw new Error(`하루에 ${DAILY}개까지 쓸 수 있어요.`);
    sending.add(key);
    try {
        const id = g.nextConfess++;
        const msg = await ch.send({ embeds: [new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle(`💌 익명 고민 #${id}`).setDescription(text).setFooter({ text: '익명으로 올라온 글이에요. 따뜻하게 답해 주세요.' })], components: (0, dashboardLink_1.withDashboard)(confessRow(guild.id, id), 'confess', guild.id, '고민함', '🌐'), allowedMentions: { parse: [] } });
        const c = { id, uid: userId, text, at: now, channelId: ch.id, messageId: msg.id, replies: [] };
        g.confessions.push(c);
        if (g.confessions.length > KEEP)
            g.confessions.splice(0, g.confessions.length - KEEP);
        (0, playData_1.savePlay)();
        return { id, message: `💌 익명 고민 #${id}로 올렸어요. ${exports.ANON_NOTE}` + careNote(text) };
    }
    finally {
        sending.delete(key);
    }
}
function findConfession(guildId, id) { const c = (0, playData_1.peekGuild)(guildId)?.confessions.find(x => x.id === Number(id)); if (!c)
    throw new Error('그 번호의 글을 찾지 못했어요.'); return c; }
function anonName(c, userId) {
    if (userId === c.uid)
        return '글쓴이';
    const order = [...new Set(c.replies.map(r => r.uid).filter(u => u !== c.uid))], i = order.indexOf(userId);
    return `익명 ${i < 0 ? order.length + 1 : i + 1}`;
}
async function replyConfession(guild, userId, id, raw, now = Date.now()) {
    if (!(0, playData_1.playSettings)(guild.id).confessReplies)
        throw new Error('이 서버는 익명 답글을 꺼 두었어요. 디스코드 답장으로 답해 주세요.');
    guard(guild, userId);
    const c = findConfession(guild.id, id), text = cleanText(guild.id, raw, 1000), key = `${guild.id}:${userId}`;
    if (c.deleted)
        throw new Error('지워진 글이에요.');
    if (c.replies.length >= MAX_REPLIES)
        throw new Error('이 글에는 익명 답글이 꽉 찼어요.');
    if (now - (lastReply.get(key) || 0) < REPLY_COOLDOWN)
        throw new Error('답글은 10초에 하나씩 쓸 수 있어요.');
    lastReply.set(key, now);
    if (lastReply.size > 5000)
        lastReply.clear();
    const name = anonName(c, userId), entry = { uid: userId, at: now };
    c.replies.push(entry);
    try {
        const msg = await channelOf(guild, c.channelId).send({ embeds: [new discord_js_1.EmbedBuilder().setColor(COLOR).setAuthor({ name: `${name} · #${c.id} 답글` }).setDescription(text)], reply: { messageReference: c.messageId, failIfNotExists: false }, allowedMentions: { parse: [], repliedUser: false } });
        entry.messageId = msg.id;
        (0, playData_1.savePlay)();
    }
    catch (e) {
        c.replies.splice(c.replies.indexOf(entry), 1);
        throw e;
    }
    return { message: `💌 #${c.id}에 '${name}' 이름으로 답했어요.` + careNote(text) };
}
async function deleteConfession(guild, id, userId, manager) {
    const c = findConfession(guild.id, id);
    if (!manager && c.uid !== userId)
        throw new Error('내가 쓴 글만 지울 수 있어요.');
    if (c.deleted)
        throw new Error('이미 지운 글이에요.');
    const ch = guild.channels.cache.get(c.channelId);
    if (ch?.isTextBased())
        for (const mid of [c.messageId, ...c.replies.map(r => r.messageId)])
            if (mid)
                await ch.messages.delete(mid).catch(e => { if (e?.code !== 10008)
                    throw e; });
    c.deleted = true;
    c.text = '';
    (0, playData_1.savePlay)();
    return c.id;
}
function confessAuthor(guildId, id, viewerId, now = Date.now()) {
    const c = findConfession(guildId, id);
    (c.viewed ?? (c.viewed = [])).push({ by: viewerId, at: now });
    if (c.viewed.length > 20)
        c.viewed.splice(0, c.viewed.length - 20);
    (0, playData_1.savePlay)();
    return { uid: c.uid, replies: [...new Map(c.replies.map(r => [r.uid, { name: anonName(c, r.uid), uid: r.uid }])).values()] };
}
function blockConfessor(guildId, id, on) {
    const c = findConfession(guildId, id), g = (0, playData_1.playGuild)(guildId);
    g.confessBlocked = g.confessBlocked.filter(u => u !== c.uid);
    if (on)
        g.confessBlocked.push(c.uid);
    (0, playData_1.savePlay)();
    return c.id;
}
function confessPanel(guild) {
    return { embeds: [new discord_js_1.EmbedBuilder().setColor(COLOR).setTitle('💌 익명 고민함').setDescription(`말하기 어려웠던 이야기를 이름 없이 남겨 보세요.\n아래 버튼을 누르고 쓰면 제가 대신 올려 드려요.\n\n🔒 ${exports.ANON_NOTE}`)],
        components: (0, dashboardLink_1.withDashboard)([new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId('confess:open').setLabel('고민 쓰기').setEmoji('✏️').setStyle(discord_js_1.ButtonStyle.Primary))], 'confess', guild.id, '대시보드에서 쓰기', '🌐') };
}
async function sendConfessPanel(guild) { const ch = channelOf(guild); await ch.send(confessPanel(guild)); return ch.id; }
