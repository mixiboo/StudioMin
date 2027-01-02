import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import { MessageFlags } from 'discord.js';
import { memberClient } from '../bots';
import { flushSavers } from '../utils/saver';

// 기록 자동 백업: 레벨, 포인트, 펫, 서버 설정 같은 기록 파일을 하루에 한 번 묶어서 잠그고(AES-256-GCM),
// 서버 컴퓨터의 backup 폴더에 두고 개발자 DM으로도 보내요. 서버 컴퓨터가 고장 나도 DM에 있는 파일로 되살릴 수 있어요.
// 열쇠가 있어야 열 수 있어요. 열쇠는 DM으로 보내지 않고 대시보드에서만 보여 줘요. 되살리기는 scripts/restore-backup.cjs예요.
// 봇 토큰이 든 .env와 로그인 기록은 넣지 않아요.

export const KEEP_DAYS = 14, PART = 8_000_000, MAX_PARTS = 9;
const DAY = 86_400_000, HOUR = 3_600_000, MAGIC = Buffer.from('SMBK1');
const gzip = promisify(zlib.gzip), gunzip = promisify(zlib.gunzip);
const dir = () => path.resolve(process.env.DATA_BACKUP_DIR || 'backup');
const keyFile = () => path.join(dir(), 'key'), stateFile = () => path.join(dir(), 'state.json');

interface State { at: number; size: number; files: number; tried: number; error: string; sentAt: number; sendError: string; keySaved: boolean; dms: [channelId: string, messageId: string, at: number][] }
const EMPTY: State = { at: 0, size: 0, files: 0, tried: 0, error: '', sentAt: 0, sendError: '', keySaved: false, dms: [] };
function state(): State { try { return { ...EMPTY, ...JSON.parse(fs.readFileSync(stateFile(), 'utf8')) }; } catch { return { ...EMPTY, dms: [] }; } }
function write(f: string, body: string | Buffer) { fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 }); fs.writeFileSync(f + '.tmp', body, { mode: 0o600 }); fs.renameSync(f + '.tmp', f); }
const change = (x: Partial<State>) => write(stateFile(), JSON.stringify({ ...state(), ...x }));

/** 백업을 여는 열쇠. 처음 한 번 만들어요. */
export function backupKey(): string {
    try { const k = fs.readFileSync(keyFile(), 'utf8').trim(); if (Buffer.from(k, 'base64url').length === 32) return k; } catch { /* 아직 없어요 */ }
    const k = crypto.randomBytes(32).toString('base64url'); write(keyFile(), k); change({ keySaved: false }); return k;
}
export function seal(plain: Buffer, key: string) {
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', Buffer.from(key, 'base64url'), iv), body = Buffer.concat([c.update(plain), c.final()]);
    return Buffer.concat([MAGIC, iv, c.getAuthTag(), body]);
}
export function unseal(box: Buffer, key: string) {
    if (!box.subarray(0, 5).equals(MAGIC)) throw new Error('백업 파일이 아니에요.');
    const d = crypto.createDecipheriv('aes-256-gcm', Buffer.from(key, 'base64url'), box.subarray(5, 17)); d.setAuthTag(box.subarray(17, 33));
    return Buffer.concat([d.update(box.subarray(33)), d.final()]);
}

const skip = (name: string) => name.startsWith('.env') || /\.(tmp|log)$/.test(name) || name === 'web-sessions.json';
async function collect() {
    const files: Record<string, string> = {}, root = process.cwd();
    const add = async (full: string) => { try { files[path.relative(root, full).split(path.sep).join('/')] = (await fs.promises.readFile(full)).toString('base64'); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; } };
    const walk = async (d: string): Promise<void> => {
        for (const e of await fs.promises.readdir(d, { withFileTypes: true }).catch(e => { if (e.code === 'ENOENT') return []; throw e; })) {
            if (skip(e.name)) continue;
            if (e.isDirectory()) await walk(path.join(d, e.name)); else if (e.isFile()) await add(path.join(d, e.name));
        }
    };
    await walk(path.resolve('data'));
    for (const f of ['ticket_system.json', 'giveaways.json', 'config.json']) await add(path.resolve(f));
    return files;
}
const developers = () => [...new Set((process.env.DASHBOARD_DEVELOPER_IDS || '').split(/[\s,]+/).filter(Boolean))];
const stampOf = (now: number) => new Date(now + 9 * HOUR).toISOString().slice(0, 10);

/** 오래된 백업을 서버 컴퓨터와 DM에서 지워요. 지운 사람의 기록이 백업에 계속 남지 않게 해요. */
async function prune(now: number) {
    for (const f of await fs.promises.readdir(dir())) if (f.endsWith('.smbk')) { const full = path.join(dir(), f); if ((await fs.promises.stat(full)).mtimeMs < now - KEEP_DAYS * DAY) await fs.promises.unlink(full); }
    const keep: State['dms'] = [];
    for (const x of state().dms) {
        if (x[2] >= now - KEEP_DAYS * DAY) { keep.push(x); continue; }
        try { const ch = await memberClient().channels.fetch(x[0]); if (ch?.isTextBased()) await ch.messages.delete(x[1]); }
        catch (e) { if ((e as { code?: number })?.code !== 10008) keep.push(x); } // 못 지운 것은 내일 다시 해요
    }
    change({ dms: keep });
}
async function send(box: Buffer, name: string, now: number) {
    const parts = Math.ceil(box.length / PART), to = developers();
    if (!to.length) throw new Error('개발자 계정이 정해져 있지 않아요.');
    if (parts > MAX_PARTS) throw new Error(`백업이 너무 커서(${Math.round(box.length / 1e6)}MB) DM으로 보내지 못했어요.`);
    let ok = 0, why = '';
    for (const dev of to) try {
        const u = await memberClient().users.fetch(dev);
        for (let n = 0; n < parts; n++) {
            const m = await u.send({
                content: n ? '' : `🗄️ 오늘의 기록 백업이에요. ${KEEP_DAYS}일 뒤에 저절로 지워져요.\n열쇠가 있어야 열 수 있고, 열쇠는 대시보드의 '안전 장치'에서 볼 수 있어요.`,
                files: [{ attachment: box.subarray(n * PART, (n + 1) * PART), name: parts > 1 ? `${name}.${n + 1}` : name }], flags: MessageFlags.SuppressNotifications,
            });
            change({ dms: [...state().dms, [m.channelId, m.id, now]] });
        }
        ok++;
    } catch (e) { why = (e as Error)?.message || '알 수 없는 오류'; console.error('[백업] DM으로 보내지 못했어요:', why); }
    if (!ok) throw new Error(`DM으로 보내지 못했어요. 봇의 DM을 받을 수 있는지 확인해 주세요. (${why})`);
}

let running: Promise<void> | null = null;
export function runBackup(now = Date.now()): Promise<void> {
    return running ??= (async () => {
        change({ tried: now });
        try {
            flushSavers(); // 모아 둔 기록까지 넣어요
            const files = await collect(), count = Object.keys(files).length, key = backupKey();
            const box = seal(await gzip(Buffer.from(JSON.stringify({ at: now, files }))), key), name = `studiomin-${stampOf(now)}.smbk`;
            // 저장하기 전에 정말 열리는지 확인해요.
            if (Object.keys(JSON.parse((await gunzip(unseal(box, key))).toString('utf8')).files).length !== count) throw new Error('백업을 확인하지 못했어요.');
            write(path.join(dir(), name), box);
            change({ at: now, size: box.length, files: count, error: '' });
            try { await send(box, name, now); change({ sentAt: now, sendError: '' }); } catch (e) { change({ sendError: (e as Error).message }); }
            await prune(now).catch(e => console.error('[백업] 오래된 백업을 지우지 못했어요:', (e as Error)?.message));
        } catch (e) { change({ error: (e as Error)?.message || '알 수 없는 오류' }); console.error('[백업] 실패:', (e as Error)?.message); throw new Error('백업하지 못했어요. 저장 공간이 남아 있는지 확인해 주세요.'); }
    })().finally(() => { running = null; });
}
/** 지금 백업할 때인가요? 한국 시간 새벽 4시가 지나면 하루에 한 번, 실패하면 한 시간마다 다시 해요. */
export function backupDue(now = Date.now(), s: Pick<State, 'at' | 'sentAt' | 'tried'> = state()) {
    const since = Math.floor((now + 5 * HOUR) / DAY) * DAY - 5 * HOUR; // 가장 최근의 한국 시간 새벽 4시(UTC 19시)
    return Math.min(s.at, s.sentAt) < since && now - s.tried >= HOUR - 60_000;
}
export function backupInfo(now = Date.now()) {
    const s = state();
    return { at: s.at, size: s.size, files: s.files, error: s.error, sentAt: s.sentAt, sendError: s.sendError, keySaved: s.keySaved, running: !!running, keepDays: KEEP_DAYS, ok: !s.error && !s.sendError && Math.min(s.at, s.sentAt) > now - 2 * DAY };
}
export function markKeySaved() { backupKey(); change({ keySaved: true }); }
export function startDataBackup() {
    const run = () => { if (backupDue()) void runBackup().catch(() => {}); };
    setTimeout(run, 3 * 60_000).unref(); setInterval(run, 10 * 60_000).unref();
}
