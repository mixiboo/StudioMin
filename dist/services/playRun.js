"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.takeNews = takeNews;
exports.addNews = addNews;
exports.newsText = newsText;
exports.progress = progress;
exports.doAdopt = doAdopt;
exports.doFeed = doFeed;
exports.doPlayPet = doPlayPet;
exports.requestByDm = requestByDm;
exports.handlePlayMessage = handlePlayMessage;
exports.tickPlayVoice = tickPlayVoice;
exports.runAnniversaries = runAnniversaries;
exports.startPlay = startPlay;
const discord_js_1 = require("discord.js");
const fun_1 = require("./fun");
const playData_1 = require("./playData");
const playActivity_1 = require("./playActivity");
const playBadges_1 = require("./playBadges");
const playBonds_1 = require("./playBonds");
const playMissions_1 = require("./playMissions");
const playPets_1 = require("./playPets");
const maintenance_1 = require("./maintenance");
const consent_1 = require("./consent");
const dashboardLink_1 = require("../utils/dashboardLink");
const playViews_1 = require("./playViews");
let bot = null;
const news = new Map();
const newsKey = (g, u) => `${g}:${u}`;
function takeNews(guildId, userId) { const k = newsKey(guildId, userId), l = news.get(k) || []; news.delete(k); return l; }
function addNews(guildId, userId, line) { const k = newsKey(guildId, userId); if (news.size > 5000)
    news.clear(); news.set(k, [...(news.get(k) || []), line].slice(-6)); }
function newsText(guildId, userId) { const l = takeNews(guildId, userId); return l.length ? '\n\n' + l.join('\n') : ''; }
function report(guildId, userId, missions, badges) {
    if (!missions.length && !badges.length)
        return;
    const lines = [...missions.map(m => `🎯 **${m.title}** 미션 완료! +${m.reward.toLocaleString()}포인트`), ...badges.map(b => `${b.emoji} **${b.name}** 뱃지를 얻었어요! +${playBadges_1.TIER_POINTS[b.tier]}포인트`)];
    const k = newsKey(guildId, userId);
    if (news.size > 5000)
        news.clear();
    const brief = lines.length > 6 ? [...lines.slice(0, 5), `그 밖에 ${lines.length - 5}개를 더 얻었어요!`] : lines;
    news.set(k, [...(news.get(k) || []), ...brief].slice(-6));
    const id = (0, playData_1.playSettings)(guildId).noticeChannelId, ch = id ? bot?.guilds.cache.get(guildId)?.channels.cache.get(id) : null;
    if (!ch?.isTextBased() || !('send' in ch))
        return;
    const shown = lines.length > 8 ? [...lines.slice(0, 8), `그 밖에 ${lines.length - 8}개 더`] : lines;
    void ch.send({ embeds: [new discord_js_1.EmbedBuilder().setColor(0xf3cf8a).setDescription(`<@${userId}>님\n${shown.join('\n')}`)], components: (0, dashboardLink_1.withDashboard)([], badges.length ? 'badges' : 'missions', guildId, '대시보드에서 보기', '🏅'), allowedMentions: { parse: [] } })
        .catch(e => console.error('뱃지·미션 소식을 올리지 못했어요:', e?.message ?? e));
}
function progress(guildId, userId, kind, n = 1, badges = true) {
    const done = kind ? (0, playMissions_1.trackMission)(guildId, userId, kind, n) : [];
    report(guildId, userId, done, badges || done.length ? (0, playBadges_1.checkBadges)(guildId, userId) : []);
}
const blocked = () => (0, maintenance_1.isFeatureBlocked)('member', 'play');
(0, fun_1.onFun)((event, guildId, userId) => {
    if (blocked())
        return;
    const r = (0, playPets_1.growByActivity)(guildId, userId, event === 'checkin' ? 'checkin' : 'win');
    if (r && event === 'checkin')
        addNews(guildId, userId, `🐾 ${(0, discord_js_1.escapeMarkdown)(r.pet.name)}도 경험치 **+${r.exp}**${r.leveled ? ` · 레벨 ${r.pet.level} 달성!` : ''}`);
    progress(guildId, userId, event === 'checkin' ? 'checkin' : event === 'win' ? 'win' : undefined);
});
function doAdopt(guildId, userId, species, name) { const p = (0, playPets_1.adoptPet)(guildId, userId, species, name); progress(guildId, userId); return p; }
function doFeed(guildId, userId, ownerId, food) {
    const r = (0, playPets_1.feedPet)(guildId, userId, ownerId, food);
    progress(guildId, userId, ownerId === userId ? 'feed' : 'help');
    if (ownerId !== userId)
        progress(guildId, ownerId);
    return r;
}
function doPlayPet(guildId, userId) { const r = (0, playPets_1.playWithPet)(guildId, userId); progress(guildId, userId, 'petplay'); return r; }
async function requestByDm(guild, type, from, to) {
    const m = await guild.members.fetch(to).catch(() => null);
    if (!m || m.user.bot)
        throw new Error('서버에서 그 멤버를 찾지 못했어요.');
    const r = (0, playBonds_1.requestBond)(guild.id, type, from, to);
    const sent = await m.send((0, playViews_1.requestMessage)(guild, r, true)).then(() => true, () => false);
    return `${m.displayName}님에게 ${playBonds_1.BOND_NAMES[type]} 신청을 보냈어요.` + (sent ? '' : ' DM이 막혀 있어서, 상대가 대시보드나 /단짝 목록 에서 볼 수 있어요.');
}
const lastChat = new Map();
function handlePlayMessage(m, now = Date.now()) {
    if (!m.guildId || m.author.bot || m.webhookId || m.system)
        return;
    (0, playActivity_1.addChat)(m.guildId, m.author.id, now);
    const k = newsKey(m.guildId, m.author.id), c = lastChat.get(k) || { at: 0, n: 0, pet: 0 };
    if (now - c.at < 5000)
        return;
    if (lastChat.size > 5000)
        lastChat.clear();
    c.at = now;
    c.n++;
    lastChat.set(k, c);
    if (now - c.pet >= 60000) {
        c.pet = now;
        (0, playPets_1.growByActivity)(m.guildId, m.author.id, 'chat', now);
    }
    progress(m.guildId, m.author.id, 'chat', 1, c.n % 20 === 1);
}
function tickPlayVoice(client, may = () => true) {
    for (const p of (0, playActivity_1.voicePeople)(client)) {
        if (!may(p.userId))
            continue;
        (0, playActivity_1.addVoiceMinute)(p.guildId, p.userId);
        if (p.together)
            (0, playPets_1.growByActivity)(p.guildId, p.userId, 'voice');
        progress(p.guildId, p.userId, p.together ? 'voice' : undefined);
    }
}
async function runAnniversaries(guild, now = Date.now()) {
    const s = (0, playData_1.playSettings)(guild.id);
    let n = 0;
    if ((0, fun_1.kstHour)(now) < s.bondHour)
        return 0;
    const ch = s.bondChannelId ? guild.channels.cache.get(s.bondChannelId) : null, room = ch?.isTextBased() && 'send' in ch ? ch : null;
    if (!room && !s.bondDm)
        return 0;
    for (const { bond, name } of (0, playBonds_1.dueAnniversaries)(guild.id, now)) {
        (0, playBonds_1.markNoticed)(guild.id, bond.id, now);
        const [a, b] = await Promise.all([bond.a, bond.b].map(u => guild.members.fetch(u).catch(() => null)));
        if (!a || !b)
            continue;
        const text = `${playBonds_1.BOND_EMOJI[bond.type]} 오늘은 <@${a.id}>님과 <@${b.id}>님이 ${(0, playData_1.josa)(playBonds_1.BOND_NAMES[bond.type], '이', '가')} 된 지 **${name}**이에요! 축하해요!`;
        const msg = { embeds: [new discord_js_1.EmbedBuilder().setColor(0xf7a8c8).setTitle(`${playBonds_1.BOND_EMOJI[bond.type]} ${name} 축하해요`).setDescription(text)], components: (0, dashboardLink_1.withDashboard)([], 'friends', guild.id, '단짝 보기', '💕') };
        if (room)
            await room.send({ content: `<@${a.id}> <@${b.id}>`, ...msg, allowedMentions: { users: [a.id, b.id] } }).then(() => n++, e => console.error('기념일 알림 실패:', e?.message ?? e));
        else
            for (const m of [a, b])
                await m.send(msg).then(() => n++, () => { });
    }
    return n;
}
function startPlay(client) {
    bot = client;
    setInterval(() => { if (blocked())
        return; try {
        tickPlayVoice(client, consent_1.agreed);
    }
    catch (e) {
        console.error('음성 활동 처리 실패:', e?.message ?? e);
    } }, 60000).unref();
    setInterval(() => { try {
        (0, playData_1.flushPlay)();
    }
    catch {
        console.error('함께 놀기 저장 실패');
    } }, 30000).unref();
    const day = async () => { if (blocked())
        return; for (const id of (0, playData_1.playGuildIds)()) {
        const g = client.guilds.cache.get(id);
        if (g)
            await runAnniversaries(g).catch(() => console.error('기념일 알림 처리 실패'));
    } };
    void day();
    setInterval(() => { void day(); }, 600000).unref();
}
