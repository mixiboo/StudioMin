"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TEXT_MAX = exports.KEEP_DAYS = exports.IDLE_DAYS = void 0;
exports.noticeCard = noticeCard;
exports.openInquiry = openInquiry;
exports.resetInquiryMemory = resetInquiryMemory;
exports.handleDm = handleDm;
exports.answerInquiry = answerInquiry;
exports.writeFirst = writeFirst;
exports.closeInquiry = closeInquiry;
exports.blockPerson = blockPerson;
exports.removeInquiry = removeInquiry;
exports.findPeople = findPeople;
exports.inquiryBoard = inquiryBoard;
exports.handleInquiryInteraction = handleInquiryInteraction;
exports.sweepInquiries = sweepInquiries;
exports.startInquiries = startInquiries;
const discord_js_1 = require("discord.js");
const bots_1 = require("../bots");
const dashboardLink_1 = require("../utils/dashboardLink");
const credits_1 = require("../utils/credits");
const jsonStore_1 = require("../utils/jsonStore");
const maintenance_1 = require("./maintenance");
const DAY = 86400000;
exports.IDLE_DAYS = 14, exports.KEEP_DAYS = 30, exports.TEXT_MAX = 2000;
const LINES_MAX = 300, NEW_PER_HOUR = 10, PER_MINUTE = 10, FIRST_MAX = 20, FILE_BYTES = 9000000;
const store = (0, jsonStore_1.guildStore)('INQUIRY_FILE', 'data/inquiries.json', () => ({ list: [] }));
const clientOf = (role) => {
    const c = role === 'manager' ? (0, bots_1.managerClient)() : (0, bots_1.memberClient)();
    if (!c?.isReady())
        throw new Error(`${bots_1.BOT_NAMES[role]} 연결이 끊겨 있어요. 잠시 뒤 다시 해 주세요.`);
    return c;
};
const developers = () => [...new Set((process.env.DASHBOARD_DEVELOPER_IDS || '').split(/[\s,]+/).filter(Boolean))];
const openOf = (userId, bot) => store.get(userId).list.find(q => q.bot === bot && !q.closedAt);
function find(id) {
    for (const userId of store.ids()) {
        const q = store.get(userId).list.find(x => x.id === id);
        if (q)
            return { userId, q };
    }
    return null;
}
const need = (id) => { const f = find(id); if (!f)
    throw new Error('문의를 찾지 못했어요. 이미 지워졌을 수 있어요.'); return f; };
const edit = (userId, id, fn) => !!find(id) && store.update(userId, p => { const q = p.list.find(x => x.id === id); if (q)
    fn(q); return !!q; });
const push = (q, ...lines) => { q.lines = [...q.lines, ...lines].slice(-LINES_MAX); q.last = Math.max(q.last, ...lines.map(l => l.at)); };
const fresh = (bot, by, name, now) => ({ id: (0, jsonStore_1.shortId)(), bot, at: now, last: now, by, agreed: by === 'user', name, unread: 0, lines: [], cards: [] });
const titleOf = (u) => `${u.globalName || u.username} (@${u.username})`.slice(0, 80);
const row = (...b) => new discord_js_1.ActionRowBuilder().addComponents(b.filter((x) => !!x));
const btn = (id, label, style = discord_js_1.ButtonStyle.Secondary) => new discord_js_1.ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style);
const color = (r) => r === 'manager' ? 0x7FB4E8 : 0xB9A3E3;
const quiet = { parse: [] };
const privacyUrl = () => (0, dashboardLink_1.publicUrl)('/privacy')?.toString() ?? `${credits_1.REPO_URL}/blob/main/docs/${encodeURIComponent('개인정보처리방침.md')}`;
const blockedSay = `지금은 이 계정의 문의를 받지 않아요. 다른 방법이 필요하면 지원 서버를 찾아 주세요.\n${credits_1.SUPPORT_URL}`;
const only = (content) => ({ content, embeds: [], components: [] });
function noticeCard(role) {
    const e = new discord_js_1.EmbedBuilder().setColor(color(role)).setTitle('💌 개발자에게 전달할까요?')
        .setDescription(`${bots_1.BOT_NAMES[role]}에 대해 궁금한 점이나 불편한 점을 개발자에게 물어볼 수 있어요.`)
        .addFields({ name: '⚠️ 개발자가 대화 내용을 볼 수 있어요', value: '전달한 글과 사진, 디스코드 이름과 사용자 ID를 개발자가 봐요. 비밀번호나 전화번호 같은 개인정보는 적지 말아 주세요.' }, { name: '보내는 방법', value: '아래 버튼을 누르면 방금 쓴 글부터 전달돼요. 그다음에 쓰는 글은 문의를 끝낼 때까지 바로 전달되고, 답이 오면 여기로 알려 드려요.' }, { name: '보관 기간', value: `문의가 끝나고 ${exports.KEEP_DAYS}일 뒤에 지워요. ${exports.IDLE_DAYS}일 동안 대화가 없으면 저절로 끝나요. 서버에서 \`/내정보삭제\`를 쓰면 바로 지울 수 있어요.` }).setFooter({ text: '버튼을 누르기 전에는 아무것도 저장하거나 전달하지 않아요. 서버 규칙이나 제재는 그 서버 관리진에게 물어봐 주세요.' });
    return { embeds: [e], components: [row(btn('dm:start', '동의하고 보내기', discord_js_1.ButtonStyle.Primary), btn('dm:no', '보내지 않기'), new discord_js_1.ButtonBuilder().setStyle(discord_js_1.ButtonStyle.Link).setURL(privacyUrl()).setLabel('개인정보 처리방침'))] };
}
const askModal = () => new discord_js_1.ModalBuilder().setCustomId('dm:ask').setTitle('개발자에게 문의하기').addComponents(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.TextInputBuilder().setCustomId('text').setLabel('궁금한 점이나 불편한 점').setPlaceholder('어떤 명령어에서 무엇이 안 됐는지 적어 주시면 더 빨리 도와드릴 수 있어요.').setStyle(discord_js_1.TextInputStyle.Paragraph).setMaxLength(exports.TEXT_MAX).setRequired(true)));
async function openInquiry(i, role) {
    if (store.get(i.user.id).blocked) {
        await i.reply({ content: blockedSay, ephemeral: true });
        return;
    }
    if (openOf(i.user.id, role)?.agreed) {
        await i.showModal(askModal());
        return;
    }
    const card = noticeCard(role), e = card.embeds[0];
    e.spliceFields(1, 1, { name: '보내는 방법', value: '아래 버튼을 누르면 글을 쓰는 창이 열려요. 답은 봇의 DM으로 가니까, 서버 설정에서 다이렉트 메시지를 켜 두어 주세요.' });
    await i.reply({ embeds: [e], components: [row(btn('dm:write', '동의하고 글쓰기', discord_js_1.ButtonStyle.Primary), btn('dm:cancel', '보내지 않기'), new discord_js_1.ButtonBuilder().setStyle(discord_js_1.ButtonStyle.Link).setURL(privacyUrl()).setLabel('개인정보 처리방침'))], ephemeral: true });
}
async function ask(i, role, now) {
    const uid = i.user.id, text = i.fields.getTextInputValue('text').trim();
    await i.deferReply({ ephemeral: true });
    if (store.get(uid).blocked) {
        await i.editReply(blockedSay);
        return;
    }
    if (!text) {
        await i.editReply('내용을 적어 주세요.');
        return;
    }
    if (tooFast(uid, now)) {
        await i.editReply('글을 너무 빨리 보내고 있어요. 1분 뒤에 다시 보내 주세요.');
        return;
    }
    const got = { text, at: now, files: [] }, q = store.update(uid, p => {
        let x = p.list.find(y => y.bot === role && !y.closedAt);
        if (!x) {
            x = fresh(role, 'user', titleOf(i.user), now);
            p.list.push(x);
        }
        x.agreed = true;
        x.name = titleOf(i.user);
        push(x, lineOf(got, 'user'));
        x.unread++;
        return structuredClone(x);
    });
    await i.editReply({ content: '✅ 개발자에게 전달했어요. 답이 오면 봇의 DM으로 알려 드려요. 더 쓸 말이 있으면 `/문의`를 다시 쓰거나 봇에게 DM을 보내 주세요.', components: [row(btn(`dm:end:${q.id}`, '문의 끝내기'))] });
    await tellDevs(uid, q, [got]);
}
const read = (m) => ({ text: (m.content || '').trim(), at: m.createdTimestamp, files: [...m.attachments.values()].map(a => ({ name: a.name, url: a.url, size: a.size })) });
const filled = (g) => !!g.text || g.files.length > 0;
const lineOf = (g, from) => ({ from, text: g.text, at: g.at, ...(g.files.length ? { files: g.files.map(f => f.name.slice(0, 100)) } : {}) });
function attach(files) {
    let sum = 0;
    const send = [], links = [];
    for (const f of files) {
        if (send.length < 10 && sum + f.size <= FILE_BYTES) {
            sum += f.size;
            send.push({ attachment: f.url, name: f.name });
        }
        else
            links.push(`[${f.name.replace(/[[\]]/g, '')}](${f.url})`);
    }
    return { send, links };
}
const devRow = (id) => row(btn(`dm:reply:${id}`, '답장하기', discord_js_1.ButtonStyle.Primary), btn(`dm:close:${id}`, '문의 끝내기'), (0, dashboardLink_1.dashboardButton)('devinquiry', undefined, '문의함 열기', '💌'));
async function tellDevs(userId, q, got) {
    const groups = [];
    let size = 0;
    for (const g of got) {
        if (!groups.length || size + g.text.length > 3500 || groups[groups.length - 1].flatMap(x => x.files).length + g.files.length > 10) {
            groups.push([]);
            size = 0;
        }
        groups[groups.length - 1].push(g);
        size += g.text.length + 2;
    }
    const client = clientOf(q.bot);
    for (const dev of developers())
        for (const g of groups) {
            const a = attach(g.flatMap(x => x.files)), text = g.map(x => x.text).filter(Boolean).join('\n\n');
            const e = new discord_js_1.EmbedBuilder().setColor(color(q.bot)).setTitle(`💌 ${q.name} 님의 문의`).setDescription([text, a.links.join('\n').slice(0, 500)].filter(Boolean).join('\n\n').slice(0, 4096) || '(파일만 보냈어요)')
                .setFooter({ text: `${bots_1.BOT_NAMES[q.bot]}에게 온 문의 · ID ${userId} · 이 글에 답장해도 전달돼요` });
            const body = { embeds: [e], components: [devRow(q.id)], allowedMentions: quiet };
            try {
                const u = await client.users.fetch(dev);
                const m = await u.send({ ...body, files: a.send }).catch(err => { if (!a.send.length)
                    throw err; e.addFields({ name: '파일', value: a.send.map(f => `[${f.name.replace(/[[\]]/g, '')}](${f.attachment})`).join('\n').slice(0, 1024) }); return u.send({ ...body, embeds: [e] }); });
                if (!edit(userId, q.id, x => { x.cards.push([m.channelId, m.id]); }))
                    await m.delete().catch(() => { });
            }
            catch (err) {
                console.error('[문의] 개발자 DM을 보내지 못했어요. 대시보드 문의함에는 남아 있어요:', err?.message);
            }
        }
}
async function erase(q) {
    const c = q.bot === 'manager' ? (0, bots_1.managerClient)() : (0, bots_1.memberClient)();
    if (!c)
        return;
    for (const [channelId, messageId] of q.cards) {
        try {
            const ch = await c.channels.fetch(channelId);
            if (ch?.isTextBased())
                await ch.messages.delete(messageId);
        }
        catch (e) {
            if (e?.code !== 10008)
                console.error('[문의] 개발자에게 보낸 카드를 지우지 못했어요:', e?.message);
        }
    }
}
function drop(userId, gone) {
    const p = store.get(userId), out = p.list.filter(gone);
    if (!out.length)
        return false;
    const rest = p.list.filter(q => !out.includes(q));
    if (!rest.length && !p.blocked && !p.muted)
        store.remove(userId);
    else
        store.update(userId, x => { x.list = rest; });
    for (const q of out)
        void erase(q);
    return true;
}
(0, jsonStore_1.onUserDelete)('개발자에게 보낸 DM 문의', (_guildId, userId) => drop(userId, () => true));
const told = new Map(), speed = new Map(), busy = new Set();
function resetInquiryMemory() { told.clear(); speed.clear(); busy.clear(); }
function once(key, gap, now) {
    if ((told.get(key) ?? 0) > now - gap)
        return false;
    if (told.size > 2000)
        for (const [k, at] of told)
            if (at < now - 3600000)
                told.delete(k);
    told.set(key, now);
    return true;
}
function tooFast(userId, now) {
    const list = (speed.get(userId) ?? []).filter(x => x > now - 60000);
    if (list.length >= PER_MINUTE)
        return true;
    if (speed.size > 2000)
        for (const [k, v] of speed)
            if (v[v.length - 1] < now - 60000)
                speed.delete(k);
    speed.set(userId, [...list, now]);
    return false;
}
async function handleDm(m, role, now = Date.now()) {
    if (m.guildId || !m.author || m.author.bot || m.system || m.webhookId)
        return;
    const uid = m.author.id, got = read(m), say = (content) => m.reply({ content, allowedMentions: quiet }).then(() => { }, () => { });
    const ref = m.reference?.messageId;
    if (ref && (0, maintenance_1.isDeveloperId)(uid))
        for (const userId of store.ids()) {
            const q = store.get(userId).list.find(x => x.cards.some(c => c[1] === ref));
            if (!q)
                continue;
            try {
                await answerInquiry(q.id, got.text, got.files, now);
                await m.react('✅').catch(() => { });
            }
            catch (e) {
                await say(friendly(e));
            }
            return;
        }
    const key = `${role}:${uid}`;
    if (store.get(uid).blocked) {
        if (once('block:' + key, 3600000, now))
            await say(blockedSay);
        return;
    }
    if (!filled(got)) {
        if (once('empty:' + key, 60000, now))
            await say('글이나 사진으로 보내 주세요. 스티커는 전달할 수 없어요.');
        return;
    }
    const q = openOf(uid, role);
    if (!q?.agreed) {
        if (once('ask:' + key, 60000, now))
            await m.reply({ ...noticeCard(role), allowedMentions: quiet });
        return;
    }
    if (tooFast(uid, now)) {
        if (once('fast:' + key, 60000, now))
            await say('글을 너무 빨리 보내고 있어요. 지금부터 1분 동안 쓴 글은 전달되지 않을 수 있으니, ✅ 표시가 없는 글은 잠시 뒤 다시 보내 주세요.');
        return;
    }
    edit(uid, q.id, x => { push(x, lineOf(got, 'user')); x.unread++; x.name = titleOf(m.author); });
    await m.react('✅').catch(() => { });
    await tellDevs(uid, { ...q, name: titleOf(m.author) }, [got]);
}
const friendly = (e) => e instanceof Error && !e.code && /[가-힣]/.test(e.message) ? e.message : '지금은 처리하지 못했어요. 잠시 뒤 다시 해 주세요.';
async function start(i, role, now) {
    const uid = i.user.id, key = `${role}:${uid}`;
    await i.deferUpdate();
    if (busy.has(key))
        return;
    busy.add(key);
    try {
        if (store.get(uid).blocked) {
            await i.editReply(only('지금은 이 계정의 문의를 받지 않아요.'));
            return;
        }
        if (openOf(uid, role)?.agreed) {
            await i.editReply(only('이미 문의 중이에요. 여기에 쓰는 글은 바로 전달돼요.'));
            return;
        }
        const ch = i.channel ?? await i.client.channels.fetch(i.channelId), first = i.message.reference?.messageId;
        const list = first ? [...(await ch.messages.fetch({ after: String(BigInt(first) - 1n), limit: 50 })).values()] : [];
        const got = list.filter(m => m.author.id === uid && !m.system).sort((a, b) => a.createdTimestamp - b.createdTimestamp).map(read).filter(filled).slice(0, FIRST_MAX);
        const q = store.update(uid, p => {
            let x = p.list.find(y => y.bot === role && !y.closedAt);
            if (!x) {
                x = fresh(role, 'user', titleOf(i.user), now);
                p.list.push(x);
            }
            x.agreed = true;
            x.name = titleOf(i.user);
            x.last = now;
            push(x, ...got.map(g => lineOf(g, 'user')));
            x.unread += got.length;
            return structuredClone(x);
        });
        told.delete('ask:' + key);
        const e = new discord_js_1.EmbedBuilder().setColor(0x5fd3a0).setTitle(got.length ? '✅ 개발자에게 전달했어요' : '✅ 문의를 시작했어요')
            .setDescription(`${got.length ? `쓰신 글 ${got.length}개를 전달했어요. 답이 오면 여기로 알려 드려요.` : '전달할 글을 찾지 못했어요. 궁금한 점을 여기에 써 주세요.'}\n더 쓰는 글도 바로 전달되고, 전달된 글에는 ✅가 달려요. 다 물어봤으면 아래 버튼으로 끝내 주세요.`);
        await i.editReply({ content: '', embeds: [e], components: [row(btn(`dm:end:${q.id}`, '문의 끝내기'))] });
        if (got.length)
            await tellDevs(uid, q, got);
    }
    finally {
        busy.delete(key);
    }
}
async function deliver(userId, role, text, files, first) {
    const a = attach(files), e = new discord_js_1.EmbedBuilder().setColor(color(role)).setTitle(first ? '📨 개발자가 보낸 메시지예요' : '💬 개발자가 답장했어요')
        .setDescription([text, a.links.join('\n').slice(0, 1500)].filter(Boolean).join('\n\n') || '(파일을 보냈어요)')
        .setFooter({ text: first ? `${bots_1.BOT_NAMES[role]} 개발자가 봇으로 보냈어요. 답장은 안내에 동의한 뒤에만 개발자에게 전달돼요.` : '여기에 이어서 쓰면 개발자에게 전달돼요.' });
    try {
        await (await clientOf(role).users.fetch(userId)).send({ embeds: [e], files: a.send, components: first ? [row(btn('dm:mute', '개발자 메시지 그만 받기'))] : [], allowedMentions: quiet });
    }
    catch (err) {
        const code = err?.code;
        if (code === 50007 || code === 50278)
            throw new Error('보내지 못했어요. 이 사람이 DM을 막아 두었거나, 봇과 함께 있는 서버가 없어요.');
        if (code === 10013)
            throw new Error('없는 사용자예요. 사용자 ID를 확인해 주세요.');
        throw err;
    }
}
const checkText = (v, files = 0) => { const s = typeof v === 'string' ? v.trim() : ''; if ((!s && !files) || s.length > exports.TEXT_MAX)
    throw new Error(`내용은 1~${exports.TEXT_MAX}자로 써 주세요.`); return s; };
async function answerInquiry(id, text, files = [], now = Date.now()) {
    const { userId, q } = need(id), s = checkText(text, files.length);
    if (!q.agreed && store.get(userId).muted)
        throw new Error('이 사람은 개발자가 먼저 보내는 DM을 받지 않기로 했어요.');
    if (q.closedAt && openOf(userId, q.bot))
        throw new Error('이 사람이 새로 연 문의가 있어요. 그 문의에서 답해 주세요.');
    await deliver(userId, q.bot, s, files, !q.agreed);
    edit(userId, id, x => { delete x.closedAt; push(x, lineOf({ text: s, at: now, files }, 'dev')); x.unread = 0; });
}
async function writeFirst(role, userId, text, now = Date.now()) {
    const uid = String(userId ?? '').trim(), s = checkText(text);
    if (!/^\d{5,25}$/.test(uid))
        throw new Error('받는 사람을 골라 주세요.');
    const open = openOf(uid, role);
    if (open) {
        await answerInquiry(open.id, s, [], now);
        return open.id;
    }
    const p = store.get(uid);
    if (p.blocked)
        throw new Error('문의를 막아 둔 사람이에요. 먼저 막기를 풀어 주세요.');
    if (p.muted)
        throw new Error('이 사람은 개발자가 먼저 보내는 DM을 받지 않기로 했어요.');
    const recent = store.ids().flatMap(x => store.get(x).list).filter(q => q.by === 'dev' && q.at > now - 3600000).length;
    if (recent >= NEW_PER_HOUR)
        throw new Error(`새로 보내는 DM은 한 시간에 ${NEW_PER_HOUR}명까지예요. 디스코드가 스팸으로 보고 봇을 막을 수 있어서 정해 뒀어요.`);
    const u = await clientOf(role).users.fetch(uid).catch(() => null);
    if (!u)
        throw new Error('없는 사용자예요. 사용자 ID를 확인해 주세요.');
    if (u.bot)
        throw new Error('봇에게는 보낼 수 없어요.');
    await deliver(uid, role, s, [], true);
    const q = fresh(role, 'dev', titleOf(u), now);
    push(q, { from: 'dev', text: s, at: now });
    store.update(uid, x => { x.list.push(q); });
    return q.id;
}
async function closeInquiry(id, by, now = Date.now()) {
    const { userId, q } = need(id);
    if (q.closedAt)
        return;
    edit(userId, id, x => { x.closedAt = now; x.unread = 0; });
    if (by === 'dev' && q.agreed)
        await (await clientOf(q.bot).users.fetch(userId)).send({ embeds: [new discord_js_1.EmbedBuilder().setColor(0x8b8f9c).setTitle('📪 문의가 끝났어요').setDescription('더 궁금한 점이 있으면 언제든지 여기에 새로 써 주세요.')] }).catch(() => { });
}
function blockPerson(id, on) { const { userId } = need(id); store.update(userId, p => { if (on)
    p.blocked = true;
else
    delete p.blocked; }); }
function removeInquiry(id) { const { userId } = need(id); drop(userId, q => q.id === id); }
async function findPeople(role, query) {
    const s = String(query ?? '').trim().toLowerCase(), c = clientOf(role), out = new Map();
    if (!s)
        return [];
    const add = (u) => { if (!u.bot)
        out.set(u.id, { id: u.id, name: titleOf(u), avatar: u.displayAvatarURL({ size: 64 }) }); };
    if (/^\d{15,25}$/.test(s)) {
        const u = await c.users.fetch(s).catch(() => null);
        if (u)
            add(u);
        return [...out.values()];
    }
    for (const g of c.guilds.cache.values())
        for (const m of g.members.cache.values()) {
            if ([m.user.username, m.user.globalName, m.nickname].some(n => n?.toLowerCase().includes(s)))
                add(m.user);
            if (out.size >= 10)
                return [...out.values()];
        }
    return [...out.values()];
}
function inquiryBoard(id) {
    const f = id ? find(id) : null;
    if (f?.q.unread)
        edit(f.userId, f.q.id, q => { q.unread = 0; });
    const avatar = (uid, bot) => (bot === 'manager' ? (0, bots_1.managerClient)() : (0, bots_1.memberClient)())?.users?.cache.get(uid)?.displayAvatarURL({ size: 64 }) ?? null;
    const list = store.ids().flatMap(userId => { const p = store.get(userId); return p.list.map(q => ({ id: q.id, userId, name: q.name, avatar: avatar(userId, q.bot), bot: q.bot, at: q.at, last: q.last, by: q.by, agreed: q.agreed, closedAt: q.closedAt ?? null, unread: q.unread, blocked: !!p.blocked, muted: !!p.muted, preview: (l => l ? (l.from === 'dev' ? '나: ' : '') + (l.text || `파일 ${l.files?.length ?? 0}개`).slice(0, 80) : '')(q.lines[q.lines.length - 1]) })); });
    return {
        list: list.sort((a, b) => Number(!!a.closedAt) - Number(!!b.closedAt) || b.last - a.last).slice(0, 200), lines: f ? find(f.q.id).q.lines : null,
        bots: ['member', 'manager'].filter(r => r === 'member' || (0, bots_1.managerClient)()), keepDays: exports.KEEP_DAYS, idleDays: exports.IDLE_DAYS, max: exports.TEXT_MAX,
    };
}
async function handleInquiryInteraction(i, now = Date.now()) {
    const customId = 'customId' in i && typeof i.customId === 'string' ? i.customId : '';
    if (!customId.startsWith('dm:') || !(i.isButton() || i.isModalSubmit()))
        return false;
    const [, what, id] = customId.split(':'), uid = i.user.id, role = (0, bots_1.managerClient)() && i.client === (0, bots_1.managerClient)() ? 'manager' : 'member';
    const mine = (x) => find(x)?.userId === uid;
    if (i.isModalSubmit()) {
        if (what === 'ask') {
            try {
                await ask(i, role, now);
            }
            catch (e) {
                console.error('[문의] 전달하지 못했어요:', e?.message);
                await i.editReply(friendly(e)).catch(() => { });
            }
            return true;
        }
        if (what !== 'send' || !(0, maintenance_1.isDeveloperId)(uid))
            return true;
        await i.deferReply();
        try {
            const text = i.fields.getTextInputValue('text');
            await answerInquiry(id, text, [], now);
            await i.editReply({ content: `✅ 답장을 보냈어요.\n>>> ${text.slice(0, 1800)}`, allowedMentions: quiet });
        }
        catch (e) {
            await i.editReply(friendly(e));
        }
        return true;
    }
    if (what === 'start') {
        try {
            await start(i, role, now);
        }
        catch (e) {
            console.error('[문의] 시작하지 못했어요:', e?.message);
            await i.followUp('지금은 전달하지 못했어요. 잠시 뒤 버튼을 다시 눌러 주세요.').catch(() => { });
        }
        return true;
    }
    if (what === 'write') {
        await i.showModal(askModal());
        return true;
    }
    if (what === 'cancel') {
        await i.update(only('보내지 않았어요. 물어보고 싶은 게 생기면 `/문의`를 다시 써 주세요.'));
        return true;
    }
    if (what === 'no') {
        told.delete(`ask:${role}:${uid}`);
        await i.update(only('보내지 않았어요. 쓰신 글은 저장하지 않았어요. 물어보고 싶은 게 생기면 언제든지 다시 써 주세요.'));
        return true;
    }
    if (what === 'mute') {
        store.update(uid, p => { p.muted = true; for (const q of p.list)
            if (!q.agreed && !q.closedAt)
                q.closedAt = now; });
        await i.update({ components: [] });
        await i.followUp('앞으로 개발자가 먼저 보내는 메시지는 받지 않아요. 궁금한 점이 생기면 여기에 쓰면 돼요.');
        return true;
    }
    if (what === 'end') {
        if (!mine(id)) {
            await i.update(only('이미 지워진 문의예요.'));
            return true;
        }
        await closeInquiry(id, 'user', now);
        await i.update(only('문의를 끝냈어요. 더 궁금한 점이 있으면 언제든지 여기에 새로 써 주세요.'));
        return true;
    }
    if (!(0, maintenance_1.isDeveloperId)(uid)) {
        await i.reply({ content: '개발자 계정만 쓸 수 있어요.', ephemeral: true });
        return true;
    }
    if (!find(id)) {
        await i.reply('문의를 찾지 못했어요. 이미 지워졌을 수 있어요.');
        return true;
    }
    if (what === 'reply') {
        await i.showModal(new discord_js_1.ModalBuilder().setCustomId(`dm:send:${id}`).setTitle('문의에 답장하기').addComponents(new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.TextInputBuilder().setCustomId('text').setLabel('보낼 내용').setStyle(discord_js_1.TextInputStyle.Paragraph).setMaxLength(exports.TEXT_MAX).setRequired(true))));
    }
    else if (what === 'close') {
        await i.deferReply();
        try {
            await closeInquiry(id, 'dev', now);
            await i.editReply('문의를 끝냈어요.');
        }
        catch (e) {
            await i.editReply(friendly(e));
        }
    }
    return true;
}
function sweepInquiries(now = Date.now()) {
    for (const userId of store.ids()) {
        if (store.get(userId).list.some(q => !q.closedAt && q.last < now - exports.IDLE_DAYS * DAY))
            store.update(userId, p => { for (const q of p.list)
                if (!q.closedAt && q.last < now - exports.IDLE_DAYS * DAY) {
                    q.closedAt = now;
                    q.unread = 0;
                } });
        drop(userId, q => !!q.closedAt && q.closedAt < now - exports.KEEP_DAYS * DAY);
    }
}
function startInquiries() {
    const run = () => { try {
        sweepInquiries();
    }
    catch {
        console.error('[문의] 오래된 문의 정리 실패');
    } };
    setTimeout(run, 60000).unref();
    setInterval(run, 3600000).unref();
}
