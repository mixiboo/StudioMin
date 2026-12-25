import fs from 'node:fs';
import path from 'node:path';
import { removeFromAllGuildStores, userDataCleaners, type PostRef } from '../utils/jsonStore';
import { deleteGuildTtsData, deleteUserTtsData } from './ttsSettings';
import { deleteGuildLevelData, deleteUserLevelData } from './levels';
import { deleteGuildFunData, deleteUserFunData } from './fun';
import { deleteGuildPlayData, deleteUserPlayData } from './playData';
import { deleteGuildPetData, deleteUserPetData } from './petData';
import { deleteGuildTierData, deleteUserTierData } from './gameTiers';
import { ticketSystem } from '../utils/ticketSystem';
import { deleteGuildConfig } from '../utils/configManager';

// 봇 추방(guildDelete) 시 서버 데이터 정리 및 이용자 본인 데이터 삭제(/내정보삭제)

export interface UserCleanupResult {
    deleted: string[];
    /** 디스코드에 올라가 있어서 함께 지울 글 */
    posts: PostRef[];
}

/**
 * 이용자가 직접 본인 데이터를 지울 때 호출해요.
 * 서버 안전을 위한 제재·경고·신고·관리자 메모 기록은 삭제하지 않아요.
 */
export function deleteUserData(guildId: string, userId: string): UserCleanupResult {
    const deleted: string[] = [], posts: PostRef[] = [];
    const run = (label: string, fn: () => boolean) => {
        try { if (fn()) deleted.push(label); } catch (e) { console.error(`[데이터 삭제] ${label} 실패:`, e); }
    };
    run('TTS 개인 설정 및 최근 발화 기록', () => deleteUserTtsData(guildId, userId));
    run('레벨·경험치 기록', () => deleteUserLevelData(guildId, userId));
    run('포인트·출석·생일·게임 전적', () => deleteUserFunData(guildId, userId));
    run('펫·프로필·업적·단짝·고민함·활동 기록', () => deleteUserPlayData(guildId, userId));
    run('펫 대결·장비 기록', () => deleteUserPetData(guildId, userId));
    run('게임 티어 기록', () => deleteUserTierData(guildId, userId));
    run('닫힌 문의 기록', () => ticketSystem.deleteUserClosed(guildId, userId));
    for (const c of userDataCleaners()) run(c.label, () => { const r = c.run(guildId, userId); if (Array.isArray(r)) posts.push(...r); return !!r; });
    return { deleted, posts };
}

/**
 * 서버에서 봇이 완전히 제거(guildDelete)되었을 때 해당 서버의 저장 데이터를 정리해요.
 */
export function deleteGuildData(guildId: string): number {
    let cleaned = removeFromAllGuildStores(guildId);
    const run = (fn: () => boolean) => { try { if (fn()) cleaned++; } catch (e) { console.error('[데이터 정리] 저장소 하나를 지우지 못했어요:', e); } };
    run(() => deleteGuildTtsData(guildId));
    run(() => deleteGuildLevelData(guildId));
    run(() => deleteGuildFunData(guildId));
    run(() => deleteGuildPlayData(guildId));
    run(() => deleteGuildPetData(guildId));
    run(() => deleteGuildTierData(guildId));
    run(() => ticketSystem.deleteGuild(guildId));
    run(() => deleteGuildConfig(guildId));

    // 서버 백업 파일 및 관리 템플릿 업로드 이미지 정리
    const safeId = guildId.replace(/\D/g, '');
    if (safeId) {
        const backupFile = path.resolve(process.env.BACKUP_DIR || 'data/backups', `${safeId}.json`);
        try { if (fs.existsSync(backupFile)) { fs.unlinkSync(backupFile); cleaned++; } } catch { /* 무시 */ }
        const imgDir = path.resolve(process.env.MTPL_IMAGE_DIR || 'data/mtpl-images', safeId);
        try { if (fs.existsSync(imgDir)) { fs.rmSync(imgDir, { recursive: true, force: true }); cleaned++; } } catch { /* 무시 */ }
    }
    return cleaned;
}
