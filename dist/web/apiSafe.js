"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.safeDevActions = exports.safeActions = void 0;
const bots_1 = require("../bots");
const dataBackup_1 = require("../services/dataBackup");
const blocklist_1 = require("../services/blocklist");
const kindOf = (c) => { if (c.b.kind !== 'users' && c.b.kind !== 'guilds')
    throw new Error('사람인지 서버인지 골라 주세요.'); return c.b.kind; };
const info = () => ({ backup: (0, dataBackup_1.backupInfo)(), blocked: (0, blocklist_1.blockedList)() });
exports.safeActions = {
    'dev.safe.info': info,
    'dev.safe.backup': async () => { await (0, dataBackup_1.runBackup)(); return info(); },
    'dev.safe.key': () => ({ key: (0, dataBackup_1.backupKey)() }),
    'dev.safe.keysaved': () => { (0, dataBackup_1.markKeySaved)(); return info(); },
    'dev.safe.block': async (c) => {
        const kind = kindOf(c), id = String(c.b.id ?? '').trim(), ok = /^\d{5,25}$/.test(id);
        const name = !ok ? '' : kind === 'guilds' ? (0, bots_1.allGuilds)().find(g => g.id === id)?.name ?? '' : await (0, bots_1.memberClient)().users.fetch(id).then(u => u.globalName || u.username, () => '');
        if (ok && kind === 'users' && !name)
            throw new Error('없는 사용자예요. 사용자 ID를 확인해 주세요.');
        (0, blocklist_1.block)(kind, id, c.b.reason, name || '이름을 모르는 서버');
        let failed = false;
        if (kind === 'guilds')
            for (const bot of [(0, bots_1.memberClient)(), (0, bots_1.managerClient)()]) {
                const g = bot?.guilds.cache.get(id);
                if (g)
                    await (0, blocklist_1.leaveIfBlocked)(g).catch(e => { failed = true; console.error('[이용 제한] 서버에서 나오지 못했어요:', e?.message); });
            }
        return { ...info(), failed };
    },
    'dev.safe.unblock': c => { (0, blocklist_1.unblock)(kindOf(c), c.b.id); return info(); },
};
exports.safeDevActions = Object.keys(exports.safeActions);
