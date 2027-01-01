"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.STICKY_DELAY_MS = exports.STICKY_MAX = void 0;
exports.listStickies = listStickies;
exports.stickyOf = stickyOf;
exports.setSticky = setSticky;
exports.removeSticky = removeSticky;
exports.toggleSticky = toggleSticky;
exports.stickyPayload = stickyPayload;
exports.repost = repost;
exports.handleSticky = handleSticky;
exports.deleteStickyMessage = deleteStickyMessage;
const maintenance_1 = require("./maintenance");
const jsonStore_1 = require("../utils/jsonStore");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const discord_js_1 = require("discord.js");
const bots_1 = require("../bots");
const file = node_path_1.default.resolve(process.env.STICKY_FILE || 'data/sticky.json');
let data = { items: {} };
if (node_fs_1.default.existsSync(file)) {
    const loaded = JSON.parse(node_fs_1.default.readFileSync(file, 'utf8'));
    if (!loaded || typeof loaded.items !== 'object')
        throw new Error('고정 메시지 파일 형식이 잘못되었습니다.');
    data = loaded;
}
function save() { node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true }); node_fs_1.default.writeFileSync(file + '.tmp', JSON.stringify(data, null, 2)); node_fs_1.default.renameSync(file + '.tmp', file); }
exports.STICKY_MAX = 15;
exports.STICKY_DELAY_MS = 4000;
function listStickies(guildId) { return Object.values(data.items).filter(s => s.guildId === guildId); }
function stickyOf(channelId) { return data.items[channelId]; }
function setSticky(s) {
    if (!s.content.trim() || s.content.length > 2000)
        throw new Error('내용은 1~2000자로 입력해주세요.');
    if (s.title.length > 200)
        throw new Error('제목은 200자까지 쓸 수 있어요.');
    const old = data.items[s.channelId];
    if (!old && listStickies(s.guildId).length >= exports.STICKY_MAX)
        throw new Error(`고정 메시지는 서버마다 ${exports.STICKY_MAX}개까지 만들 수 있어요.`);
    data.items[s.channelId] = { ...s, enabled: s.enabled ?? true, lastMessageId: old?.lastMessageId, updatedAt: Date.now() };
    try {
        save();
    }
    catch (e) {
        if (old)
            data.items[s.channelId] = old;
        else
            delete data.items[s.channelId];
        throw e;
    }
    return data.items[s.channelId];
}
function removeSticky(guildId, channelId) {
    const old = data.items[channelId];
    if (!old || old.guildId !== guildId)
        throw new Error('그 채널에는 고정 메시지가 없어요.');
    delete data.items[channelId];
    try {
        save();
    }
    catch (e) {
        data.items[channelId] = old;
        throw e;
    }
    return old;
}
function toggleSticky(guildId, channelId, enabled) {
    const s = data.items[channelId];
    if (!s || s.guildId !== guildId)
        throw new Error('그 채널에는 고정 메시지가 없어요.');
    s.enabled = enabled;
    save();
    return s;
}
function setLast(channelId, id) {
    const s = data.items[channelId];
    if (!s)
        return;
    s.lastMessageId = id;
    try {
        save();
    }
    catch {
        console.error('고정 메시지 저장 실패');
    }
}
function stickyPayload(s) {
    const e = new discord_js_1.EmbedBuilder().setColor(s.color).setDescription(s.content.replace(/\\n/g, '\n').slice(0, 4000)).setFooter({ text: '📌 고정 메시지' });
    if (s.title)
        e.setTitle(s.title.slice(0, 256));
    return { embeds: [e], allowedMentions: { parse: [] } };
}
const timers = new Map();
const posting = new Set();
async function repost(client, channelId) {
    const s = data.items[channelId];
    if (!s || !s.enabled || posting.has(channelId))
        return;
    posting.add(channelId);
    try {
        const bot = (0, bots_1.botForChannel)('manager', channelId, client);
        const ch = await bot.channels.fetch(channelId).catch(() => null);
        if (!ch || !ch.isTextBased() || !('send' in ch))
            return;
        if (s.lastMessageId)
            await ch.messages.delete(s.lastMessageId).catch(() => { });
        const msg = await ch.send(stickyPayload(s)).catch(() => null);
        setLast(channelId, msg?.id);
    }
    finally {
        posting.delete(channelId);
    }
}
function handleSticky(message) {
    const s = data.items[message.channelId];
    if (!s || !s.enabled || !message.guildId)
        return;
    if (message.id === s.lastMessageId)
        return;
    if (message.author.id === message.client.user?.id && (posting.has(message.channelId) || message.embeds[0]?.footer?.text === '📌 고정 메시지'))
        return;
    clearTimeout(timers.get(message.channelId));
    const t = setTimeout(() => { timers.delete(message.channelId); if ((0, maintenance_1.isFeatureBlocked)('manager', 'announce'))
        return; void repost(message.client, message.channelId).catch(() => console.error('고정 메시지 다시 올리기 실패')); }, exports.STICKY_DELAY_MS);
    t.unref?.();
    timers.set(message.channelId, t);
}
async function deleteStickyMessage(client, s) {
    if (!s.lastMessageId)
        return;
    const ch = await (0, bots_1.botForChannel)('manager', s.channelId, client).channels.fetch(s.channelId).catch(() => null);
    await ch?.messages?.delete(s.lastMessageId).catch(() => { });
}
(0, jsonStore_1.cleanOnLeave)(id => {
    const mine = listStickies(id);
    for (const s of mine) {
        clearTimeout(timers.get(s.channelId));
        timers.delete(s.channelId);
        delete data.items[s.channelId];
    }
    if (mine.length)
        save();
    return mine.length > 0;
});
