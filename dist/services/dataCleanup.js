"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteUserData = deleteUserData;
exports.deleteGuildData = deleteGuildData;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const jsonStore_1 = require("../utils/jsonStore");
const ttsSettings_1 = require("./ttsSettings");
const levels_1 = require("./levels");
const fun_1 = require("./fun");
const playData_1 = require("./playData");
const petData_1 = require("./petData");
const gameTiers_1 = require("./gameTiers");
const ticketSystem_1 = require("../utils/ticketSystem");
const configManager_1 = require("../utils/configManager");
function deleteUserData(guildId, userId) {
    const deleted = [], posts = [];
    const run = (label, fn) => {
        try {
            if (fn())
                deleted.push(label);
        }
        catch (e) {
            console.error(`[데이터 삭제] ${label} 실패:`, e);
        }
    };
    run('TTS 개인 설정 및 최근 발화 기록', () => (0, ttsSettings_1.deleteUserTtsData)(guildId, userId));
    run('레벨·경험치 기록', () => (0, levels_1.deleteUserLevelData)(guildId, userId));
    run('포인트·출석·생일·게임 전적', () => (0, fun_1.deleteUserFunData)(guildId, userId));
    run('펫·프로필·업적·단짝·고민함·활동 기록', () => (0, playData_1.deleteUserPlayData)(guildId, userId));
    run('펫 대결·장비 기록', () => (0, petData_1.deleteUserPetData)(guildId, userId));
    run('게임 티어 기록', () => (0, gameTiers_1.deleteUserTierData)(guildId, userId));
    run('닫힌 문의 기록', () => ticketSystem_1.ticketSystem.deleteUserClosed(guildId, userId));
    for (const c of (0, jsonStore_1.userDataCleaners)())
        run(c.label, () => { const r = c.run(guildId, userId); if (Array.isArray(r))
            posts.push(...r); return !!r; });
    return { deleted, posts };
}
function deleteGuildData(guildId) {
    let cleaned = (0, jsonStore_1.removeFromAllGuildStores)(guildId);
    const run = (fn) => { try {
        if (fn())
            cleaned++;
    }
    catch (e) {
        console.error('[데이터 정리] 저장소 하나를 지우지 못했어요:', e);
    } };
    run(() => (0, ttsSettings_1.deleteGuildTtsData)(guildId));
    run(() => (0, levels_1.deleteGuildLevelData)(guildId));
    run(() => (0, fun_1.deleteGuildFunData)(guildId));
    run(() => (0, playData_1.deleteGuildPlayData)(guildId));
    run(() => (0, petData_1.deleteGuildPetData)(guildId));
    run(() => (0, gameTiers_1.deleteGuildTierData)(guildId));
    run(() => ticketSystem_1.ticketSystem.deleteGuild(guildId));
    run(() => (0, configManager_1.deleteGuildConfig)(guildId));
    const safeId = guildId.replace(/\D/g, '');
    if (safeId) {
        const backupFile = node_path_1.default.resolve(process.env.BACKUP_DIR || 'data/backups', `${safeId}.json`);
        try {
            if (node_fs_1.default.existsSync(backupFile)) {
                node_fs_1.default.unlinkSync(backupFile);
                cleaned++;
            }
        }
        catch { }
        const imgDir = node_path_1.default.resolve(process.env.MTPL_IMAGE_DIR || 'data/mtpl-images', safeId);
        try {
            if (node_fs_1.default.existsSync(imgDir)) {
                node_fs_1.default.rmSync(imgDir, { recursive: true, force: true });
                cleaned++;
            }
        }
        catch { }
    }
    return cleaned;
}
