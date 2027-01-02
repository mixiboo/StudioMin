import { allGuilds, managerClient, memberClient } from '../bots';
import { backupInfo, backupKey, markKeySaved, runBackup } from '../services/dataBackup';
import { block, blockedList, leaveIfBlocked, unblock, type BlockKind } from '../services/blocklist';

// 개발자 화면 '안전 장치': 기록 백업과 이용 제한. 모두 개발자 계정만 쓸 수 있어요.
type Ctx = { b: any };
const kindOf = (c: Ctx): BlockKind => { if (c.b.kind !== 'users' && c.b.kind !== 'guilds') throw new Error('사람인지 서버인지 골라 주세요.'); return c.b.kind; };
const info = () => ({ backup: backupInfo(), blocked: blockedList() });

export const safeActions: Record<string, (c: Ctx) => unknown> = {
    'dev.safe.info': info,
    'dev.safe.backup': async () => { await runBackup(); return info(); },
    'dev.safe.key': () => ({ key: backupKey() }),
    'dev.safe.keysaved': () => { markKeySaved(); return info(); },
    'dev.safe.block': async c => {
        const kind = kindOf(c), id = String(c.b.id ?? '').trim(), ok = /^\d{5,25}$/.test(id);
        const name = !ok ? '' : kind === 'guilds' ? allGuilds().find(g => g.id === id)?.name ?? '' : await memberClient().users.fetch(id).then(u => u.globalName || u.username, () => '');
        if (ok && kind === 'users' && !name) throw new Error('없는 사용자예요. 사용자 ID를 확인해 주세요.');
        block(kind, id, c.b.reason, name || '이름을 모르는 서버');
        let failed = false;
        if (kind === 'guilds') for (const bot of [memberClient(), managerClient()]) { const g = bot?.guilds.cache.get(id); if (g) await leaveIfBlocked(g).catch(e => { failed = true; console.error('[이용 제한] 서버에서 나오지 못했어요:', (e as Error)?.message); }); }
        return { ...info(), failed };
    },
    'dev.safe.unblock': c => { unblock(kindOf(c), c.b.id); return info(); },
};
export const safeDevActions = Object.keys(safeActions);
