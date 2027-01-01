"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.endedAtOf = exports.KEEP_ENDED_MS = void 0;
exports.loadGiveaways = loadGiveaways;
exports.saveGiveaways = saveGiveaways;
exports.endGiveaway = endGiveaway;
exports.deleteGiveaway = deleteGiveaway;
exports.cleanupGiveaways = cleanupGiveaways;
exports.scheduleGiveaway = scheduleGiveaway;
exports.cancelGiveaway = cancelGiveaway;
exports.restoreGiveaways = restoreGiveaways;
const maintenance_1 = require("./services/maintenance");
const jsonStore_1 = require("./utils/jsonStore");
const discord_js_1 = require("discord.js");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const GIVEAWAYS_FILE = process.env.GIVEAWAYS_FILE ? path.resolve(process.env.GIVEAWAYS_FILE) : path.join(process.cwd(), 'giveaways.json');
exports.KEEP_ENDED_MS = 7 * 86400000;
const activeTimers = new Map();
const ending = new Set();
function loadGiveaways() { try {
    if (!fs.existsSync(GIVEAWAYS_FILE)) {
        fs.writeFileSync(GIVEAWAYS_FILE, '[]', 'utf-8');
        return [];
    }
    return JSON.parse(fs.readFileSync(GIVEAWAYS_FILE, 'utf-8'));
}
catch {
    return [];
} }
function saveGiveaways(giveaways) { fs.writeFileSync(GIVEAWAYS_FILE + '.tmp', JSON.stringify(giveaways, null, 2), 'utf-8'); fs.renameSync(GIVEAWAYS_FILE + '.tmp', GIVEAWAYS_FILE); }
const endedAtOf = (g) => g.endedAt ?? g.endTime;
exports.endedAtOf = endedAtOf;
async function participantsOf(message) {
    const reaction = message.reactions.cache.get('🎉');
    if (!reaction)
        return [];
    const ids = [];
    let after;
    for (let n = 0; n < 50; n++) {
        const page = await reaction.users.fetch({ limit: 100, after });
        for (const u of page.values())
            if (!u.bot)
                ids.push(u.id);
        if (page.size < 100)
            break;
        after = page.lastKey();
    }
    return [...new Set(ids)];
}
function pick(ids, count) {
    const a = [...ids];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a.slice(0, Math.min(count, a.length));
}
async function endGiveaway(client, messageId) {
    if (ending.has(messageId))
        return { ended: false, winners: [], notice: '이미 끝내는 중이에요.' };
    ending.add(messageId);
    try {
        cancelGiveaway(messageId);
        const g0 = loadGiveaways().find(g => g.messageId === messageId);
        if (!g0)
            return { ended: false, winners: [], notice: '추첨을 찾지 못했어요.' };
        if (!g0.isActive)
            return { ended: false, winners: g0.winners || [], notice: '이미 끝난 추첨이에요.' };
        let winners = [], participants = 0, notice;
        const channel = await client.channels.fetch(g0.channelId).catch(() => null);
        if (!channel?.isTextBased() || !('send' in channel))
            notice = '추첨 채널을 찾지 못해서 당첨자 없이 끝냈어요.';
        else {
            const message = await channel.messages.fetch({ message: messageId, force: true }).catch(() => null);
            if (!message)
                notice = '추첨 메시지가 지워져 있어서 당첨자 없이 끝냈어요.';
            else {
                let ids = [];
                try {
                    ids = await participantsOf(message);
                }
                catch (e) {
                    console.error('추첨 참가자 불러오기 실패:', e?.message || e);
                    notice = '참가자를 불러오지 못해서 당첨자 없이 끝냈어요.';
                }
                participants = ids.length;
                winners = pick(ids, g0.winnerCount);
                await channel.send({ content: winners.length ? `🎉 축하합니다! ${winners.map(id => `<@${id}>`).join(', ')} 님!\n**${g0.prize}**에 당첨되셨습니다!` : '🎉 추첨이 종료되었습니다!\n\n참가자가 없어 당첨자가 없습니다.', reply: { messageReference: message.id, failIfNotExists: false } })
                    .catch(e => { console.error('추첨 결과 글 실패:', e?.message || e); notice ?? (notice = '결과 글을 올리지 못했어요. 봇 권한을 확인해주세요.'); });
                const embed = new discord_js_1.EmbedBuilder().setTitle('🎉 추첨 종료 🎉').setDescription(`**경품:** ${g0.prize}`).addFields({ name: '당첨자 수', value: `${g0.winnerCount}명`, inline: true }, { name: '참가자 수', value: `${participants}명`, inline: true }, { name: '당첨자', value: winners.length ? winners.map(id => `<@${id}>`).join('\n').slice(0, 1024) : '당첨자 없음' }).setColor(0xFF0000).setTimestamp();
                await message.edit({ embeds: [embed] }).catch(e => { console.error('추첨 메시지 수정 실패:', e?.message || e); notice ?? (notice = '디스코드 추첨 메시지를 고치지 못했어요. 봇 권한을 확인해주세요.'); });
            }
        }
        const all = loadGiveaways(), i = all.findIndex(g => g.messageId === messageId);
        if (i !== -1) {
            all[i].isActive = false;
            all[i].winners = winners;
            all[i].endedAt = Date.now();
            saveGiveaways(all);
        }
        return { ended: true, winners, notice };
    }
    catch (error) {
        console.error('추첨 종료 오류:', error);
        throw error;
    }
    finally {
        ending.delete(messageId);
    }
}
function deleteGiveaway(messageId, guildId) {
    const all = loadGiveaways(), g = all.find(x => x.messageId === messageId && (!guildId || x.guildId === guildId));
    if (!g)
        return false;
    if (g.isActive)
        throw new Error('진행 중인 추첨은 먼저 끝낸 뒤에 지울 수 있어요.');
    saveGiveaways(all.filter(x => x !== g));
    return true;
}
function cleanupGiveaways(now = Date.now()) {
    const all = loadGiveaways(), keep = all.filter(g => g.isActive || now - (0, exports.endedAtOf)(g) < exports.KEEP_ENDED_MS);
    if (keep.length !== all.length)
        saveGiveaways(keep);
    return all.length - keep.length;
}
const endQuietly = (client, messageId) => { endGiveaway(client, messageId).catch(() => { }); };
function scheduleGiveaway(client, messageId, endTime) { cancelGiveaway(messageId); const left = endTime - Date.now(), paused = (0, maintenance_1.isFeatureBlocked)('member', 'events'); if (left <= 0 && !paused)
    endQuietly(client, messageId);
else {
    const t = setTimeout(() => scheduleGiveaway(client, messageId, endTime), Math.min(Math.max(left, paused ? 15000 : 0), 2147000000));
    activeTimers.set(messageId, t);
} }
function cancelGiveaway(messageId) { const t = activeTimers.get(messageId); if (t) {
    clearTimeout(t);
    activeTimers.delete(messageId);
} }
let cleanTimer;
function restoreGiveaways(client) {
    for (const g of loadGiveaways().filter(g => g.isActive))
        scheduleGiveaway(client, g.messageId, g.endTime);
    const clean = () => { try {
        const n = cleanupGiveaways();
        if (n)
            console.log(`끝난 지 7일 지난 추첨 ${n}개를 지웠어요.`);
    }
    catch {
        console.error('추첨 정리 실패');
    } };
    clean();
    if (!cleanTimer) {
        cleanTimer = setInterval(clean, 3600000);
        cleanTimer.unref();
    }
}
(0, jsonStore_1.cleanOnLeave)(id => {
    const all = loadGiveaways(), mine = all.filter(g => g.guildId === id);
    for (const g of mine)
        cancelGiveaway(g.messageId);
    if (mine.length)
        saveGiveaways(all.filter(g => g.guildId !== id));
    return mine.length > 0;
});
