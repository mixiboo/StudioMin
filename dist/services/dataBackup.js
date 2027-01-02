"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_PARTS = exports.PART = exports.KEEP_DAYS = void 0;
exports.backupKey = backupKey;
exports.seal = seal;
exports.unseal = unseal;
exports.runBackup = runBackup;
exports.backupDue = backupDue;
exports.backupInfo = backupInfo;
exports.markKeySaved = markKeySaved;
exports.startDataBackup = startDataBackup;
const node_crypto_1 = __importDefault(require("node:crypto"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_util_1 = require("node:util");
const node_zlib_1 = __importDefault(require("node:zlib"));
const discord_js_1 = require("discord.js");
const bots_1 = require("../bots");
const saver_1 = require("../utils/saver");
exports.KEEP_DAYS = 14, exports.PART = 8000000, exports.MAX_PARTS = 9;
const DAY = 86400000, HOUR = 3600000, MAGIC = Buffer.from('SMBK1');
const gzip = (0, node_util_1.promisify)(node_zlib_1.default.gzip), gunzip = (0, node_util_1.promisify)(node_zlib_1.default.gunzip);
const dir = () => node_path_1.default.resolve(process.env.DATA_BACKUP_DIR || 'backup');
const keyFile = () => node_path_1.default.join(dir(), 'key'), stateFile = () => node_path_1.default.join(dir(), 'state.json');
const EMPTY = { at: 0, size: 0, files: 0, tried: 0, error: '', sentAt: 0, sendError: '', keySaved: false, dms: [] };
function state() { try {
    return { ...EMPTY, ...JSON.parse(node_fs_1.default.readFileSync(stateFile(), 'utf8')) };
}
catch {
    return { ...EMPTY, dms: [] };
} }
function write(f, body) { node_fs_1.default.mkdirSync(node_path_1.default.dirname(f), { recursive: true, mode: 0o700 }); node_fs_1.default.writeFileSync(f + '.tmp', body, { mode: 0o600 }); node_fs_1.default.renameSync(f + '.tmp', f); }
const change = (x) => write(stateFile(), JSON.stringify({ ...state(), ...x }));
function backupKey() {
    try {
        const k = node_fs_1.default.readFileSync(keyFile(), 'utf8').trim();
        if (Buffer.from(k, 'base64url').length === 32)
            return k;
    }
    catch { }
    const k = node_crypto_1.default.randomBytes(32).toString('base64url');
    write(keyFile(), k);
    change({ keySaved: false });
    return k;
}
function seal(plain, key) {
    const iv = node_crypto_1.default.randomBytes(12), c = node_crypto_1.default.createCipheriv('aes-256-gcm', Buffer.from(key, 'base64url'), iv), body = Buffer.concat([c.update(plain), c.final()]);
    return Buffer.concat([MAGIC, iv, c.getAuthTag(), body]);
}
function unseal(box, key) {
    if (!box.subarray(0, 5).equals(MAGIC))
        throw new Error('백업 파일이 아니에요.');
    const d = node_crypto_1.default.createDecipheriv('aes-256-gcm', Buffer.from(key, 'base64url'), box.subarray(5, 17));
    d.setAuthTag(box.subarray(17, 33));
    return Buffer.concat([d.update(box.subarray(33)), d.final()]);
}
const skip = (name) => name.startsWith('.env') || /\.(tmp|log)$/.test(name) || name === 'web-sessions.json';
async function collect() {
    const files = {}, root = process.cwd();
    const add = async (full) => { try {
        files[node_path_1.default.relative(root, full).split(node_path_1.default.sep).join('/')] = (await node_fs_1.default.promises.readFile(full)).toString('base64');
    }
    catch (e) {
        if (e.code !== 'ENOENT')
            throw e;
    } };
    const walk = async (d) => {
        for (const e of await node_fs_1.default.promises.readdir(d, { withFileTypes: true }).catch(e => { if (e.code === 'ENOENT')
            return []; throw e; })) {
            if (skip(e.name))
                continue;
            if (e.isDirectory())
                await walk(node_path_1.default.join(d, e.name));
            else if (e.isFile())
                await add(node_path_1.default.join(d, e.name));
        }
    };
    await walk(node_path_1.default.resolve('data'));
    for (const f of ['ticket_system.json', 'giveaways.json', 'config.json'])
        await add(node_path_1.default.resolve(f));
    return files;
}
const developers = () => [...new Set((process.env.DASHBOARD_DEVELOPER_IDS || '').split(/[\s,]+/).filter(Boolean))];
const stampOf = (now) => new Date(now + 9 * HOUR).toISOString().slice(0, 10);
async function prune(now) {
    for (const f of await node_fs_1.default.promises.readdir(dir()))
        if (f.endsWith('.smbk')) {
            const full = node_path_1.default.join(dir(), f);
            if ((await node_fs_1.default.promises.stat(full)).mtimeMs < now - exports.KEEP_DAYS * DAY)
                await node_fs_1.default.promises.unlink(full);
        }
    const keep = [];
    for (const x of state().dms) {
        if (x[2] >= now - exports.KEEP_DAYS * DAY) {
            keep.push(x);
            continue;
        }
        try {
            const ch = await (0, bots_1.memberClient)().channels.fetch(x[0]);
            if (ch?.isTextBased())
                await ch.messages.delete(x[1]);
        }
        catch (e) {
            if (e?.code !== 10008)
                keep.push(x);
        }
    }
    change({ dms: keep });
}
async function send(box, name, now) {
    const parts = Math.ceil(box.length / exports.PART), to = developers();
    if (!to.length)
        throw new Error('개발자 계정이 정해져 있지 않아요.');
    if (parts > exports.MAX_PARTS)
        throw new Error(`백업이 너무 커서(${Math.round(box.length / 1e6)}MB) DM으로 보내지 못했어요.`);
    let ok = 0, why = '';
    for (const dev of to)
        try {
            const u = await (0, bots_1.memberClient)().users.fetch(dev);
            for (let n = 0; n < parts; n++) {
                const m = await u.send({
                    content: n ? '' : `🗄️ 오늘의 기록 백업이에요. ${exports.KEEP_DAYS}일 뒤에 저절로 지워져요.\n열쇠가 있어야 열 수 있고, 열쇠는 대시보드의 '안전 장치'에서 볼 수 있어요.`,
                    files: [{ attachment: box.subarray(n * exports.PART, (n + 1) * exports.PART), name: parts > 1 ? `${name}.${n + 1}` : name }], flags: discord_js_1.MessageFlags.SuppressNotifications,
                });
                change({ dms: [...state().dms, [m.channelId, m.id, now]] });
            }
            ok++;
        }
        catch (e) {
            why = e?.message || '알 수 없는 오류';
            console.error('[백업] DM으로 보내지 못했어요:', why);
        }
    if (!ok)
        throw new Error(`DM으로 보내지 못했어요. 봇의 DM을 받을 수 있는지 확인해 주세요. (${why})`);
}
let running = null;
function runBackup(now = Date.now()) {
    return running ?? (running = (async () => {
        change({ tried: now });
        try {
            (0, saver_1.flushSavers)();
            const files = await collect(), count = Object.keys(files).length, key = backupKey();
            const box = seal(await gzip(Buffer.from(JSON.stringify({ at: now, files }))), key), name = `studiomin-${stampOf(now)}.smbk`;
            if (Object.keys(JSON.parse((await gunzip(unseal(box, key))).toString('utf8')).files).length !== count)
                throw new Error('백업을 확인하지 못했어요.');
            write(node_path_1.default.join(dir(), name), box);
            change({ at: now, size: box.length, files: count, error: '' });
            try {
                await send(box, name, now);
                change({ sentAt: now, sendError: '' });
            }
            catch (e) {
                change({ sendError: e.message });
            }
            await prune(now).catch(e => console.error('[백업] 오래된 백업을 지우지 못했어요:', e?.message));
        }
        catch (e) {
            change({ error: e?.message || '알 수 없는 오류' });
            console.error('[백업] 실패:', e?.message);
            throw new Error('백업하지 못했어요. 저장 공간이 남아 있는지 확인해 주세요.');
        }
    })().finally(() => { running = null; }));
}
function backupDue(now = Date.now(), s = state()) {
    const since = Math.floor((now + 5 * HOUR) / DAY) * DAY - 5 * HOUR;
    return Math.min(s.at, s.sentAt) < since && now - s.tried >= HOUR - 60000;
}
function backupInfo(now = Date.now()) {
    const s = state();
    return { at: s.at, size: s.size, files: s.files, error: s.error, sentAt: s.sentAt, sendError: s.sendError, keySaved: s.keySaved, running: !!running, keepDays: exports.KEEP_DAYS, ok: !s.error && !s.sendError && Math.min(s.at, s.sentAt) > now - 2 * DAY };
}
function markKeySaved() { backupKey(); change({ keySaved: true }); }
function startDataBackup() {
    const run = () => { if (backupDue())
        void runBackup().catch(() => { }); };
    setTimeout(run, 3 * 60000).unref();
    setInterval(run, 10 * 60000).unref();
}
