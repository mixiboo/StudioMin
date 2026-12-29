"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.serverNameOf = exports.PET_CHANNEL = void 0;
exports.touchPanel = touchPanel;
exports.showEvolution = showEvolution;
exports.setPetChannel = setPetChannel;
exports.createPetChannel = createPetChannel;
exports.shareHouse = shareHouse;
exports.setWarJoin = setWarJoin;
exports.tickPets = tickPets;
exports.remindTrips = remindTrips;
exports.startPets = startPets;
const voteUnlock_1 = require("./voteUnlock");
const discord_js_1 = require("discord.js");
const fun_1 = require("./fun");
const playPets_1 = require("./playPets");
const playCard_1 = require("./playCard");
const playData_1 = require("./playData");
const playRun_1 = require("./playRun");
const petCatalog_1 = require("./petCatalog");
const petData_1 = require("./petData");
const petArena_1 = require("./petArena");
const maintenance_1 = require("./maintenance");
const petViews_1 = require("./petViews");
const petAdventure_1 = require("./petAdventure");
const petHouse_1 = require("./petHouse");
const petRoom_1 = require("./petRoom");
const petWorld_1 = require("./petWorld");
const dashboardLink_1 = require("../utils/dashboardLink");
let bot = null;
const dirty = new Set(), shown = new Map(), busy = new Map();
exports.PET_CHANNEL = '펫-키우기';
const serverNameOf = (id) => bot?.guilds.cache.get(id)?.name ?? '다른 서버';
exports.serverNameOf = serverNameOf;
function touchPanel(guildId) { dirty.add(guildId); }
(0, playPets_1.onPetLevel)((guildId, userId, level) => {
    const p = (0, petData_1.player)(guildId, userId), from = p.rewarded;
    if (level <= from)
        return;
    let points = 0, boxes = 0, gold = 0, egg1 = 0, egg2 = 0;
    for (let l = from + 1; l <= level; l++) {
        points += Math.min(l * 10, petCatalog_1.LEVEL_POINTS_MAX);
        if (l >= 30 && l <= 50 && l % 10 === 0) {
            gold++;
            egg2++;
        }
        else if (l % 5 === 0) {
            boxes++;
            if (l === 10 || l === 20)
                egg1++;
        }
    }
    p.rewarded = level;
    if (boxes)
        (0, petData_1.giveItem)(guildId, userId, 'box1', boxes);
    if (gold)
        (0, petData_1.giveItem)(guildId, userId, 'box2', gold);
    if (egg1)
        (0, petData_1.giveItem)(guildId, userId, 'egg1', egg1);
    if (egg2)
        (0, petData_1.giveItem)(guildId, userId, 'egg2', egg2);
    (0, petData_1.savePets)();
    touchPanel(guildId);
    (0, fun_1.addPoints)(guildId, userId, points, `펫 레벨 ${level} 달성`);
    (0, playRun_1.addNews)(guildId, userId, `🎁 레벨 ${level} 보상: ${points.toLocaleString()}포인트${boxes ? ` · ${petCatalog_1.ITEMS.box1.name} ${boxes}개` : ''}${gold ? ` · ${petCatalog_1.ITEMS.box2.name} ${gold}개` : ''}${egg1 ? ` · ${petCatalog_1.ITEMS.egg1.name} ${egg1}개` : ''}${egg2 ? ` · ${petCatalog_1.ITEMS.egg2.name} ${egg2}개` : ''}`);
    if ((0, playPets_1.petStage)(level) !== (0, playPets_1.petStage)(from))
        void showEvolution(guildId, userId).catch(e => console.error('펫 진화 소식을 올리지 못했어요:', e?.message ?? e));
});
async function showEvolution(guildId, userId) {
    const guild = bot?.guilds.cache.get(guildId), pet = (0, playPets_1.petOf)(guildId, userId);
    if (!guild || !pet)
        return;
    const home = channelOf(guild), other = home ? null : guild.channels.cache.get((0, playData_1.playSettings)(guildId).noticeChannelId ?? ''), ch = home ?? (other?.isTextBased() && 'send' in other ? other : null);
    if (!ch)
        return;
    const owner = guild.members.cache.get(userId)?.displayName ?? '', img = await (0, playCard_1.renderEvolve)(pet, owner), name = (0, discord_js_1.escapeMarkdown)(pet.name);
    const embed = new discord_js_1.EmbedBuilder().setColor(0xf3cf8a).setTitle(`${pet.crown || '✨'} ${name}, ${pet.stage === 'baby' ? '알에서 태어났어요!' : `${pet.stageName} 단계로 진화했어요!`}`)
        .setDescription(`<@${userId}>님의 ${pet.emoji} **${name}** 레벨 ${pet.level}이에요. 다 함께 축하해 주세요!`);
    if (img)
        embed.setImage('attachment://pet.png');
    const rows = [new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId('pet:open:home').setLabel('나도 키우기').setEmoji('🐾').setStyle(discord_js_1.ButtonStyle.Success))];
    const message = { embeds: [embed], files: img ? [new discord_js_1.AttachmentBuilder(img, { name: 'pet.png' })] : [], components: (0, dashboardLink_1.withDashboard)(rows, 'pet', guildId, '대시보드에서 보기', '🌐'), allowedMentions: { parse: [] } };
    if (home)
        await queue(guildId, async () => { await ch.send(message); await postPanel(guild, ch); });
    else
        await ch.send(message);
}
function queue(guildId, fn) {
    const p = (busy.get(guildId) ?? Promise.resolve()).then(fn, fn);
    busy.set(guildId, p.catch(() => { }));
    return p;
}
function channelOf(guild) { const id = (0, petData_1.petSettings)(guild.id).channelId, ch = id ? guild.channels.cache.get(id) : null; return ch?.isTextBased() && 'send' in ch ? ch : null; }
const key = (guild) => { const m = (0, petViews_1.panelMessage)(guild); return JSON.stringify([m.embeds, m.components]); };
async function postPanel(guild, ch) {
    const g = (0, petData_1.petGuild)(guild.id), old = g.panelId, m = await ch.send((0, petViews_1.panelMessage)(guild));
    g.panelId = m.id;
    (0, petData_1.savePets)();
    shown.set(guild.id, key(guild));
    dirty.delete(guild.id);
    if (old && old !== m.id)
        await ch.messages.delete(old).catch(() => { });
}
function setPetChannel(guild, ch) {
    return queue(guild.id, async () => {
        const me = guild.members.me;
        if (me && !ch.permissionsFor(me)?.has([discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.EmbedLinks]))
            throw new Error('그 채널에 글을 쓸 권한이 없어요. 봇에 채널 보기, 메시지 보내기, 링크 첨부 권한을 주세요.');
        const before = channelOf(guild), old = (0, petData_1.peekPets)(guild.id).panelId;
        if (before && before.id !== ch.id && old) {
            await before.messages.delete(old).catch(() => { });
            (0, petData_1.petGuild)(guild.id).panelId = null;
        }
        (0, petData_1.setPetSettings)(guild.id, { channelId: ch.id });
        await postPanel(guild, ch);
        return ch.id;
    });
}
async function createPetChannel(guild) {
    const now = channelOf(guild);
    if (now)
        return setPetChannel(guild, now);
    const me = guild.members.me ?? await guild.members.fetchMe();
    if (!me.permissions.has(discord_js_1.PermissionFlagsBits.ManageChannels))
        throw new Error('채널을 만들려면 봇에 채널 관리 권한이 필요해요. 이미 있는 채널을 골라도 돼요.');
    const ch = await guild.channels.create({ name: exports.PET_CHANNEL, type: discord_js_1.ChannelType.GuildText, topic: '대시보드에서 펫을 키우고, 여기서는 레이드와 대항전 소식을 봐요.', reason: '펫 키우기 채널',
        permissionOverwrites: [{ id: me.id, allow: [discord_js_1.PermissionFlagsBits.ViewChannel, discord_js_1.PermissionFlagsBits.SendMessages, discord_js_1.PermissionFlagsBits.EmbedLinks, discord_js_1.PermissionFlagsBits.ReadMessageHistory] }, { id: guild.roles.everyone.id, deny: [discord_js_1.PermissionFlagsBits.SendMessages] }] });
    return setPetChannel(guild, ch);
}
async function refresh(guild) {
    const ch = channelOf(guild), id = (0, petData_1.peekPets)(guild.id).panelId;
    dirty.delete(guild.id);
    if (!ch || !id)
        return;
    const k = key(guild);
    if (shown.get(guild.id) === k)
        return;
    try {
        await ch.messages.edit(id, (0, petViews_1.panelMessage)(guild));
        shown.set(guild.id, k);
    }
    catch (e) {
        if (e.code === 10008)
            await postPanel(guild, ch);
        else
            throw e;
    }
}
async function announce(guild, n) {
    const ch = channelOf(guild);
    if (!ch)
        return;
    await ch.send({ embeds: [new discord_js_1.EmbedBuilder().setColor(n.color ?? 0x9b7fd4).setTitle(n.title).setDescription(n.text)], components: (0, dashboardLink_1.withDashboard)([], 'pet', guild.id, '대시보드에서 보기', '🐾'), allowedMentions: { parse: [] } });
    await postPanel(guild, ch);
}
async function shareHouse(guild, userId, here) {
    const g = guild.id, pet = (0, playPets_1.petOf)(g, userId), wait = (0, petHouse_1.shareReadyAt)(g, userId), home = channelOf(guild), ch = home ?? here;
    if (!pet)
        throw new Error('아직 펫이 없어요. 먼저 펫을 데려와 주세요!');
    if ((0, petHouse_1.houseOf)(g, userId).closed)
        throw new Error('문을 닫아 둔 집이에요. 먼저 문을 열어 주세요.');
    if (wait)
        throw new Error(`자랑하기는 6시간에 한 번 할 수 있어요. ${Math.ceil((wait - Date.now()) / 60000).toLocaleString()}분 뒤에 다시 해 주세요.`);
    if (!ch)
        throw new Error('올릴 채널이 없어요. 관리자가 펫 전용 채널을 정하면 자랑할 수 있어요.');
    const old = (0, petHouse_1.markShared)(g, userId, Date.now());
    try {
        const name = guild.members.cache.get(userId)?.displayName ?? '', img = await (0, petRoom_1.renderRoom)((0, petHouse_1.roomOf)(g, (0, petHouse_1.openHouse)(g, userId), name)), h = (0, petHouse_1.houseOf)(g, userId);
        const embed = new discord_js_1.EmbedBuilder().setColor(0xe8a6c4).setTitle(`🏠 ${(0, discord_js_1.escapeMarkdown)(name || '멤버')}님의 펫 집에 놀러 오세요!`).setDescription(`<@${userId}>님과 ${pet.emoji} **${(0, discord_js_1.escapeMarkdown)(pet.name)}** 레벨 ${pet.level}의 집이에요.\n집 레벨 **${(0, petHouse_1.houseLevel)(g, userId).level}** · 💗 **${h.hearts.toLocaleString()}**`);
        if (img)
            embed.setImage('attachment://house.webp');
        const rows = [new discord_js_1.ActionRowBuilder().addComponents(new discord_js_1.ButtonBuilder().setCustomId(`pet:hin:${userId}`).setLabel('놀러 가기').setEmoji('🚪').setStyle(discord_js_1.ButtonStyle.Success), new discord_js_1.ButtonBuilder().setCustomId('pet:open:house').setLabel('내 집 꾸미기').setEmoji('🏠').setStyle(discord_js_1.ButtonStyle.Primary))];
        const message = { embeds: [embed], files: img ? [new discord_js_1.AttachmentBuilder(img, { name: 'house.webp' })] : [], components: (0, dashboardLink_1.withDashboard)(rows, 'pet', g, '대시보드', '🌐'), allowedMentions: { parse: [] } };
        if (home)
            await queue(g, async () => { await ch.send(message); await postPanel(guild, ch); });
        else
            await ch.send(message);
        return ch.id;
    }
    catch (e) {
        (0, petHouse_1.markShared)(g, userId, old);
        if (e?.code) {
            console.error('펫 집을 자랑하지 못했어요:', e?.message ?? e);
            throw new Error(`<#${ch.id}> 채널에 올리지 못했어요. 봇이 그 채널에 글과 파일을 올릴 수 있는지 확인해 주세요.`);
        }
        throw e;
    }
}
function setWarJoin(guildId, on) { const w = (0, petArena_1.warOf)(guildId); (0, petData_1.setPetSettings)(guildId, { war: on }); if (!on && w)
    (0, petArena_1.endWar)(w, exports.serverNameOf, Date.now(), guildId); touchPanel(guildId); }
function tickPets(client, now = Date.now()) {
    const ids = (0, petData_1.petGuilds)().filter(id => client.guilds.cache.has(id));
    for (const id of ids)
        try {
            (0, petArena_1.rollSeason)(id, now);
            if ((0, voteUnlock_1.perkOpen)('play', id, now))
                (0, petArena_1.tickRaid)(id, now);
        }
        catch (e) {
            console.error('펫 레이드·시즌 처리 실패:', e?.message ?? e);
        }
    try {
        (0, petArena_1.tickWars)(id => client.guilds.cache.has(id), ids, exports.serverNameOf, now);
    }
    catch (e) {
        console.error('펫 대항전 처리 실패:', e?.message ?? e);
    }
}
async function remindTrips(client, now = Date.now()) {
    for (const guildId of (0, petData_1.petGuilds)()) {
        const guild = client.guilds.cache.get(guildId);
        if (!guild || !(0, voteUnlock_1.perkOpen)('play', guildId, now))
            continue;
        for (const { id, trips } of (0, petAdventure_1.dueTrips)(guildId, now)) {
            const pets = (0, playPets_1.petsOf)(guildId, id), names = trips.map(t => { const p = pets.find(x => x.species === t.species); return `${p?.emoji ?? '🐾'} **${(0, discord_js_1.escapeMarkdown)((0, playData_1.josa)(p?.name ?? '펫', '이', '가'))}** ${petWorld_1.REGIONS[t.region].name}에서 돌아왔어요.`; }), ch = (0, petData_1.petSettings)(guildId).channelId, link = (0, dashboardLink_1.dashboardButton)('pet', guildId, '대시보드에서 맞이하기', '🌐');
            const buttons = [...(ch ? [new discord_js_1.ButtonBuilder().setStyle(discord_js_1.ButtonStyle.Link).setURL(`https://discord.com/channels/${guildId}/${ch}`).setLabel('펫 채널로 가기').setEmoji('🐾')] : []), ...(link ? [link] : [])];
            await client.users.send(id, { embeds: [new discord_js_1.EmbedBuilder().setColor(0x7fa8e8).setTitle('🧭 탐험이 끝났어요').setDescription(`${names.join('\n')}\n\n**${(0, discord_js_1.escapeMarkdown)(guild.name)}** 서버의 펫 메뉴 → 탐험 보내기에서 맞이해 주세요. 알림도 거기서 끌 수 있어요.`)], components: buttons.length ? [new discord_js_1.ActionRowBuilder().addComponents(buttons)] : [] }).catch(() => { });
        }
    }
}
function startPets(client) {
    bot = client;
    (0, petData_1.onPetNotice)((guildId, n) => { const g = client.guilds.cache.get(guildId); if (g)
        void queue(guildId, () => announce(g, n)).catch(e => console.error('펫 소식을 올리지 못했어요:', e?.message ?? e)); });
    const off = () => (0, maintenance_1.isFeatureBlocked)('member', 'play');
    const paint = (list) => { for (const id of list) {
        const g = client.guilds.cache.get(id);
        if (g)
            void queue(id, () => refresh(g)).catch(e => console.error('펫 패널 새로 고침 실패:', e?.message ?? e));
        else
            dirty.delete(id);
    } };
    setInterval(() => { if (!off())
        paint([...dirty]); }, 30000).unref();
    const slow = () => { if (off())
        return; tickPets(client); void remindTrips(client).catch(e => console.error('탐험 알림을 보내지 못했어요:', e?.message ?? e)); paint((0, petData_1.petGuilds)()); };
    slow();
    setInterval(slow, 120000).unref();
}
