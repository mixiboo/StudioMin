"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.serverNameOf = exports.PET_CHANNEL = void 0;
exports.touchPanel = touchPanel;
exports.setPetChannel = setPetChannel;
exports.createPetChannel = createPetChannel;
exports.setWarJoin = setWarJoin;
exports.tickPets = tickPets;
exports.startPets = startPets;
const discord_js_1 = require("discord.js");
const fun_1 = require("./fun");
const playPets_1 = require("./playPets");
const playRun_1 = require("./playRun");
const petCatalog_1 = require("./petCatalog");
const petData_1 = require("./petData");
const petArena_1 = require("./petArena");
const maintenance_1 = require("./maintenance");
const petViews_1 = require("./petViews");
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
    let points = 0, boxes = 0;
    for (let l = from + 1; l <= level; l++) {
        points += l * 10;
        if (l % 5 === 0)
            boxes++;
    }
    p.rewarded = level;
    if (boxes)
        (0, petData_1.giveItem)(guildId, userId, 'box1', boxes);
    (0, petData_1.savePets)();
    (0, fun_1.addPoints)(guildId, userId, points, `펫 레벨 ${level} 달성`);
    (0, playRun_1.addNews)(guildId, userId, `🎁 레벨 ${level} 보상: ${points.toLocaleString()}포인트${boxes ? ` · ${petCatalog_1.ITEMS.box1.name} ${boxes}개` : ''}`);
});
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
    const ch = await guild.channels.create({ name: exports.PET_CHANNEL, type: discord_js_1.ChannelType.GuildText, topic: '버튼을 눌러 펫을 키우고 대결과 레이드에 참가해요.', reason: '펫 키우기 채널',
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
function setWarJoin(guildId, on) { const w = (0, petArena_1.warOf)(guildId); (0, petData_1.setPetSettings)(guildId, { war: on }); if (!on && w)
    (0, petArena_1.endWar)(w, exports.serverNameOf, Date.now(), guildId); touchPanel(guildId); }
function tickPets(client, now = Date.now()) {
    const ids = (0, petData_1.petGuilds)().filter(id => client.guilds.cache.has(id));
    for (const id of ids)
        try {
            (0, petArena_1.rollSeason)(id, now);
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
        return; tickPets(client); paint((0, petData_1.petGuilds)()); };
    slow();
    setInterval(slow, 120000).unref();
}
