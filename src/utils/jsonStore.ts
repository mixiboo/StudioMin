import fs from 'node:fs';
import path from 'node:path';

const allGuildStores: Array<{ remove(guildId: string): boolean }> = [];

/** 봇이 서버에서 제거되었을 때 모든 guildStore/featureStore에서 해당 서버 데이터를 지워요. */
export function removeFromAllGuildStores(guildId: string): number {
    let removed = 0;
    for (const s of allGuildStores) {
        try { if (s.remove(guildId)) removed++; } catch (e) { console.error('[데이터 정리] 저장소 하나를 지우지 못했어요:', e); }
    }
    return removed;
}

/** guildStore를 쓰지 않는 저장소는 이걸로 '봇이 나갈 때 지울 일'을 등록해요. 지운 것이 있으면 true를 돌려주세요. */
export function cleanOnLeave(remove: (guildId: string) => boolean) { allGuildStores.push({ remove }); }
/** 이용자가 /내정보삭제를 쓸 때 지울 일. 디스코드에 올려 둔 글도 지워야 하면 [채널 id, 메시지 id] 목록을 돌려주세요. */
export type PostRef = [channelId: string, messageId: string];
type UserCleaner = { label: string; run: (guildId: string, userId: string) => boolean | PostRef[] };
const userCleaners: UserCleaner[] = [];
/** 사람마다 남는 기록이 있는 저장소는 이걸로 등록해요. 지운 것이 있으면 true나 글 목록을 돌려주고, 없으면 false예요. */
export function onUserDelete(label: string, run: UserCleaner['run']) { userCleaners.push({ label, run }); }
export const userDataCleaners = (): readonly UserCleaner[] => userCleaners;
/** 이미 끝난 투표처럼 숫자는 남겨야 할 때, 누구인지 알 수 없는 이름으로 바꿔요. 디스코드 ID는 숫자뿐이라 겹치지 않아요. */
export const nobody = () => `x${Math.random().toString(36).slice(2, 12)}`;
/** 값이 있을 때만 지우고, 지웠는지 알려 줘요. */
export function dropKey(record: Record<string, unknown>, key: string) { return Object.prototype.hasOwnProperty.call(record, key) && delete record[key]; }

/** 서버(길드)마다 값을 하나씩 두는 작은 JSON 저장소. 임시 파일에 쓰고 이름을 바꿔서 쓰다 만 파일이 남지 않아요. */
export function guildStore<T>(envKey: string, fallback: string, empty: () => T) {
    const file = path.resolve(process.env[envKey] || fallback);
    let data: Record<string, T> = {};
    if (fs.existsSync(file)) {
        const loaded = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (!loaded || typeof loaded.guilds !== 'object') throw new Error(`${path.basename(file)} 파일 형식이 잘못되었습니다. 원본을 백업하고 확인해주세요.`);
        data = loaded.guilds;
    }
    let dirty = false;
    const flush = () => {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file + '.tmp', JSON.stringify({ guilds: data }));
        fs.renameSync(file + '.tmp', file);
        dirty = false;
    };
    const store = {
        /** 읽기 전용으로 써 주세요. 바꿀 때는 update를 써요. */
        get: (guildId: string): T => data[guildId] ?? empty(),
        ids: () => Object.keys(data),
        /** 값을 바꾸고 바로 저장해요. 바꾸다가 오류가 나거나 저장에 실패하면 원래 값으로 돌아가요. */
        update<R>(guildId: string, fn: (value: T) => R): R {
            const old = data[guildId], next = structuredClone(old ?? empty());
            const result = fn(next);
            data[guildId] = next;
            try { flush(); } catch (e) { if (old === undefined) delete data[guildId]; else data[guildId] = old; throw e; }
            return result;
        },
        /** 자주 바뀌는 숫자용: 메모리에서 바로 바꾸고 저장은 flushIfDirty가 해요. */
        touch(guildId: string, fn: (value: T) => void) { fn(data[guildId] ??= empty()); dirty = true; },
        flushIfDirty() { if (dirty) flush(); },
        /** 서버 전체 데이터를 지워요. */
        remove(guildId: string): boolean {
            if (!(guildId in data)) return false;
            delete data[guildId];
            flush();
            return true;
        },
    };
    allGuildStores.push(store);
    return store;
}
let seq = 0;
/** 짧고 겹치지 않는 ID (버튼 customId에 넣어요) */
export const shortId = () => Date.now().toString(36) + (seq = (seq + 1) % 1296).toString(36).padStart(2, '0') + Math.floor(Math.random() * 1296).toString(36).padStart(2, '0');
