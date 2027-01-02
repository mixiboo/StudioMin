"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.flushDeletions = exports.scopeLabels = void 0;
exports.matchesScope = matchesScope;
exports.rulesFor = rulesFor;
exports.setRule = setRule;
exports.scheduleDeletion = scheduleDeletion;
exports.scheduleTtsDeletion = scheduleTtsDeletion;
exports.processDeletions = processDeletions;
exports.startAutoDelete = startAutoDelete;
const saver_1 = require("../utils/saver");
const maintenance_1 = require("./maintenance");
const jsonStore_1 = require("../utils/jsonStore");
const bots_1 = require("../bots");
const node_fs_1 = __importDefault(require("node:fs"));
const serverLog_1 = require("./serverLog");
const node_path_1 = __importDefault(require("node:path"));
const ttsSettings_1 = require("./ttsSettings");
exports.scopeLabels = { all: '모든 메시지', bots: '봇 메시지만', humans: '사람 메시지만' };
function matchesScope(message, scope) {
    if (message.pinned || message.system || (message.guildId && (0, ttsSettings_1.panelConfig)(message.guildId)?.messageId === message.id))
        return false;
    const bot = Boolean(message.author.bot || message.webhookId);
    return scope === 'all' || (scope === 'bots' ? bot : !bot);
}
const file = node_path_1.default.resolve(process.env.AUTO_DELETE_FILE || 'data/auto-delete.json');
let state = node_fs_1.default.existsSync(file) ? JSON.parse(node_fs_1.default.readFileSync(file, 'utf8')) : { rules: {}, pending: [] };
if (!state.rules || !Array.isArray(state.pending))
    throw new Error('자동 삭제 설정 파일을 확인해주세요.');
function save() { node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true }); node_fs_1.default.writeFileSync(file + '.tmp', JSON.stringify(state)); node_fs_1.default.renameSync(file + '.tmp', file); }
const queue = (0, saver_1.saver)('자동 삭제 예약', save, 1000);
const flushDeletions = () => queue.flush();
exports.flushDeletions = flushDeletions;
function rulesFor(guildId) { return Object.entries(state.rules).filter(([, r]) => r.guildId === guildId); }
function setRule(guildId, channelId, seconds, scope = 'humans') {
    if (!Object.prototype.hasOwnProperty.call(exports.scopeLabels, scope))
        throw new Error('삭제 범위를 다시 선택해주세요.');
    if (seconds !== undefined && (!Number.isInteger(seconds) || seconds < 1 || seconds > 604800))
        throw new Error('삭제 시간은 1초부터 7일까지 설정할 수 있습니다.');
    const old = structuredClone(state);
    if (seconds === undefined)
        delete state.rules[channelId];
    else
        state.rules[channelId] = { guildId, seconds, scope };
    state.pending = state.pending.filter(p => p.channelId !== channelId);
    try {
        save();
    }
    catch (e) {
        state = old;
        throw e;
    }
}
function scheduleDeletion(message) {
    const rule = state.rules[message.channelId];
    if (!rule || rule.guildId !== message.guildId || !matchesScope(message, rule.scope || 'humans'))
        return;
    if (state.pending.some(p => p.messageId === message.id))
        return;
    if (state.pending.length >= 10000)
        throw new Error('자동 삭제 예약 한도에 도달했습니다.');
    const entry = { channelId: message.channelId, messageId: message.id, due: message.createdTimestamp + rule.seconds * 1000 };
    state.pending.push(entry);
    queue.soon();
}
function scheduleTtsDeletion(message, seconds) {
    if (state.pending.some(p => p.messageId === message.id))
        return;
    if (state.pending.length >= 10000)
        throw new Error('자동 삭제 예약 한도에 도달했습니다.');
    const entry = { channelId: message.channelId, messageId: message.id, due: (message.createdTimestamp || Date.now()) + seconds * 1000, tts: true };
    state.pending.push(entry);
    queue.soon();
}
let working = false;
async function processDeletions(client, now = Date.now()) {
    if (working || (0, maintenance_1.isFeatureBlocked)('manager', 'moderation'))
        return;
    working = true;
    try {
        const due = state.pending.filter(p => p.due <= now && (p.retryAt || 0) <= now).slice(0, 10);
        for (const item of due) {
            if (!state.pending.includes(item))
                continue;
            let done = false;
            try {
                const channel = await (0, bots_1.botForChannel)('manager', item.channelId, client).channels.fetch(item.channelId);
                if (!state.pending.includes(item))
                    continue;
                if (!channel || !channel.isTextBased() || !('messages' in channel))
                    done = true;
                else {
                    const message = await channel.messages.fetch(item.messageId);
                    if (!state.pending.includes(item))
                        continue;
                    const rule = state.rules[item.channelId];
                    if (item.tts) {
                        const cfg = message.guildId ? (0, ttsSettings_1.panelConfig)(message.guildId) : undefined;
                        if (cfg?.clearChat && cfg.channelId === item.channelId && !message.pinned) {
                            (0, serverLog_1.quietDelete)(message.id);
                            await message.delete();
                        }
                    }
                    else if (rule && matchesScope(message, rule.scope || 'humans')) {
                        (0, serverLog_1.quietDelete)(message.id);
                        await message.delete();
                    }
                    done = true;
                }
            }
            catch (error) {
                const code = error.code;
                if (code === 10008 || code === 10003)
                    done = true;
                else {
                    item.retryAt = now + 60000;
                    console.error('자동 삭제 실패: 채널 접근 권한과 메시지 관리 권한을 확인해주세요.');
                }
            }
            if (done)
                state.pending = state.pending.filter(p => p !== item);
            queue.soon();
        }
    }
    finally {
        working = false;
    }
}
function startAutoDelete(client) {
    const timer = setInterval(() => { void processDeletions(client).catch(() => console.error('자동 삭제 예약 저장 실패')); }, 1000);
    timer.unref();
    return timer;
}
(0, jsonStore_1.cleanOnLeave)(id => {
    const rules = rulesFor(id).map(([channelId]) => channelId), channels = new Set([...rules, (0, ttsSettings_1.panelConfig)(id)?.channelId]);
    const pending = state.pending.filter(p => !channels.has(p.channelId));
    if (!rules.length && pending.length === state.pending.length)
        return false;
    for (const c of rules)
        delete state.rules[c];
    state.pending = pending;
    save();
    return true;
});
