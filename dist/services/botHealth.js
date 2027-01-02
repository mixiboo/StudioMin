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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.isFix = exports.fixes = exports.canRestart = exports.ownList = exports.OWN_SERVERS = exports.hideSecrets = void 0;
exports.flushHealth = flushHealth;
exports.memory = memory;
exports.netBytes = netBytes;
exports.noteError = noteError;
exports.countPeople = countPeople;
exports.healthInfo = healthInfo;
exports.runChecks = runChecks;
exports.addNet = addNet;
exports.addPoint = addPoint;
exports.startHealth = startHealth;
exports.resetHealthMemory = resetHealthMemory;
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const node_vm_1 = __importDefault(require("node:vm"));
const node_v8_1 = __importDefault(require("node:v8"));
const bots_1 = require("../bots");
const featureUsage_1 = require("./featureUsage");
const serverStats_1 = require("./serverStats");
const tts_1 = require("./tts");
const commandSpeed_1 = require("./commandSpeed");
const dataBackup_1 = require("./dataBackup");
const DAY = 86400000, TICK = 10000, POINT = 5 * 60000, KEEP_POINTS = 288, KEEP_DAYS = 90, RECOUNT = DAY / 2;
const MB = 1024 * 1024;
const file = () => node_path_1.default.resolve(process.env.BOT_HEALTH_FILE || 'data/bot-health.json');
let saved = null;
function load() {
    if (saved)
        return saved;
    const empty = { points: [], days: {}, people: null, lastNet: null };
    try {
        saved = { ...empty, ...JSON.parse(node_fs_1.default.readFileSync(file(), 'utf8')) };
    }
    catch {
        saved = empty;
    }
    return saved;
}
function flushHealth() {
    if (!saved)
        return;
    const f = file();
    node_fs_1.default.mkdirSync(node_path_1.default.dirname(f), { recursive: true });
    node_fs_1.default.writeFileSync(f + '.tmp', JSON.stringify(saved));
    node_fs_1.default.renameSync(f + '.tmp', f);
}
const read = (f) => { try {
    return node_fs_1.default.readFileSync(f, 'utf8');
}
catch {
    return '';
} };
function memory(info = read('/proc/meminfo')) {
    const kb = (k) => { const m = new RegExp(`^${k}:\\s+(\\d+)`, 'm').exec(info); return m ? Number(m[1]) * 1024 : null; };
    const total = kb('MemTotal') ?? node_os_1.default.totalmem(), free = kb('MemAvailable') ?? node_os_1.default.freemem(), swapTotal = kb('SwapTotal') ?? 0;
    return { total, used: total - free, swapTotal, swapUsed: swapTotal - (kb('SwapFree') ?? 0), bot: process.memoryUsage.rss() };
}
function netBytes(text = read('/proc/net/dev')) {
    let sum = null;
    for (const line of text.split('\n')) {
        const m = /^\s*([^:\s]+):\s*(.+)$/.exec(line);
        if (!m || /^(lo|docker|veth|br-|virbr|tun|tap)/.test(m[1]))
            continue;
        const n = m[2].trim().split(/\s+/).map(Number);
        sum = (sum ?? 0) + (n[0] || 0) + (n[8] || 0);
    }
    return sum;
}
const cpuTimes = () => node_os_1.default.cpus().reduce((a, c) => { const t = Object.values(c.times).reduce((x, y) => x + y, 0); return { idle: a.idle + c.times.idle, all: a.all + t }; }, { idle: 0, all: 0 });
let cpuBefore = cpuTimes(), cpuNow = 0, cpuRecent = [];
function sampleCpu() {
    const now = cpuTimes(), all = now.all - cpuBefore.all;
    if (all > 0) {
        cpuNow = Math.max(0, Math.min(100, (1 - (now.idle - cpuBefore.idle) / all) * 100));
        cpuRecent = [...cpuRecent, cpuNow].slice(-30);
    }
    cpuBefore = now;
}
let liveBefore = cpuBefore, liveAt = 0, liveCpu = 0;
function cpuLive(now) {
    if (now - liveAt > 2 * TICK || now < liveAt) {
        liveBefore = cpuTimes();
        liveAt = now;
        return liveCpu = cpuNow;
    }
    const t = cpuTimes(), all = t.all - liveBefore.all;
    if (all > 500) {
        liveCpu = Math.max(0, Math.min(100, (1 - (t.idle - liveBefore.idle) / all) * 100));
        liveBefore = t;
        liveAt = now;
    }
    return liveCpu;
}
const avg = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
async function disk() {
    try {
        const s = await node_fs_1.default.promises.statfs(process.cwd()), total = s.blocks * s.bsize;
        return { total, used: total - s.bfree * s.bsize };
    }
    catch {
        return null;
    }
}
async function dataFiles() {
    const out = [];
    const walk = async (dir, pre, deep) => {
        for (const e of await node_fs_1.default.promises.readdir(dir, { withFileTypes: true }).catch(() => [])) {
            const full = node_path_1.default.join(dir, e.name);
            if (e.isDirectory()) {
                if (deep < 3)
                    await walk(full, pre + e.name + '/', deep + 1);
                continue;
            }
            const s = await node_fs_1.default.promises.stat(full).catch(() => null);
            if (e.isFile() && s)
                out.push({ name: pre + e.name, full, size: s.size, at: s.mtimeMs });
        }
    };
    await walk(node_path_1.default.resolve('data'), '', 0);
    return out;
}
let sizes = null;
async function dataSize(now) {
    if (!sizes || now - sizes.at > 20000 || now < sizes.at) {
        const f = await dataFiles();
        sizes = { at: now, size: f.reduce((a, x) => a + x.size, 0), count: f.length };
    }
    return { size: sizes.size, count: sizes.count };
}
const logFiles = () => [...new Set([process.env.pm_out_log_path, process.env.pm_err_log_path])].filter((f) => !!f && node_path_1.default.isAbsolute(f) && f.endsWith('.log') && node_fs_1.default.existsSync(f));
const logSize = () => logFiles().reduce((a, f) => a + node_fs_1.default.statSync(f).size, 0);
const errors = [];
const hideSecrets = (s) => s
    .replace(/[\w-]{23,30}\.[\w-]{6,7}\.[\w-]{27,}/g, '(가림)')
    .replace(/(webhooks\/\d+\/)[\w-]+/g, '$1(가림)').replace(/((?:token|secret|key|authorization|password)["']?\s*[:=]\s*["']?)(?:Bot |Bearer )?[^\s"',}]+/gi, '$1(가림)');
exports.hideSecrets = hideSecrets;
function noteError(args, at = Date.now()) {
    const text = args.map(a => a instanceof Error ? a.message : typeof a === 'string' ? a : a?.message ?? '').filter(Boolean).join(' ').slice(0, 300);
    if (text)
        errors.push({ at, text: (0, exports.hideSecrets)(text) });
    if (errors.length > 50)
        errors.splice(0, errors.length - 50);
}
let hooked = false;
function watchErrors() {
    if (hooked)
        return;
    hooked = true;
    const real = console.error.bind(console);
    console.error = (...args) => { try {
        noteError(args);
    }
    catch { } real(...args); };
}
exports.OWN_SERVERS = { clove: '1461997759925190902', support: '1533763217086484480' };
const OWN = Object.keys(exports.OWN_SERVERS), COMBOS = [['clove'], ['support'], ['clove', 'support']];
const ownList = (v) => Array.isArray(v) ? OWN.filter(k => v.includes(k)) : [];
exports.ownList = ownList;
const skipKey = (skip) => OWN.filter(k => skip.includes(k)).join('+');
const without = (list, skip) => { const ids = new Set(skip.map(k => exports.OWN_SERVERS[k])); return [...list].filter(g => !ids.has(g.id)); };
const bots = () => [['member', (0, bots_1.memberClient)()], ['manager', (0, bots_1.managerClient)()]];
const sumMembers = (list) => { let n = 0; for (const g of list)
    n += g.memberCount || 0; return n; };
let counting = null;
function countPeople(guilds = (0, bots_1.allGuilds)()) {
    return counting ?? (counting = (async () => {
        const people = new Set(), botIds = new Set(), failedIds = [];
        const rest = new Set(), own = new Map(OWN.map(k => [exports.OWN_SERVERS[k], new Set()]));
        for (const g of guilds) {
            const here = own.get(g.id) ?? rest;
            try {
                for (let after;;) {
                    const page = await g.members.list({ limit: 1000, after, cache: false });
                    for (const m of page.values())
                        if (m.user.bot)
                            botIds.add(m.id);
                        else {
                            people.add(m.id);
                            here.add(m.id);
                        }
                    if (page.size < 1000)
                        break;
                    after = [...page.keys()].reduce((a, b) => BigInt(a) > BigInt(b) ? a : b);
                }
            }
            catch {
                failedIds.push(g.id);
            }
        }
        const failed = failedIds.length, except = {};
        for (const skip of COMBOS) {
            const left = OWN.filter(k => !skip.includes(k)).map(k => own.get(exports.OWN_SERVERS[k])), extra = new Set();
            for (const s of left)
                for (const id of s)
                    if (!rest.has(id))
                        extra.add(id);
            except[skipKey(skip)] = { people: rest.size + extra.size, failed: without(failedIds.map(id => ({ id })), skip).length };
        }
        const r = { people: people.size, bots: botIds.size, at: Date.now(), servers: guilds.length - failed, failed, except };
        if (r.servers) {
            load().people = r;
            flushHealth();
        }
        return r;
    })().finally(() => { counting = null; }));
}
const started = Date.now() - process.uptime() * 1000;
const online = (c) => !!c?.isReady();
const pingOf = (c) => online(c) && c.ws?.ping >= 0 ? Math.round(c.ws.ping) : null;
async function healthInfo(now = Date.now(), skip = [], have = 0, bytes = netBytes()) {
    const d = load(), list = without((0, bots_1.allGuilds)(), skip), use = (0, featureUsage_1.usageTotals)(now, skip.map(k => exports.OWN_SERVERS[k])), today = (0, serverStats_1.kstParts)(now).day, month = today.slice(0, 7), data = await dataSize(now);
    const m = (0, bots_1.memberClient)(), g = (0, bots_1.managerClient)(), on = (c, id) => online(c) && c.guilds.cache.has(id);
    const more = bytes === null || d.lastNet === null ? 0 : bytes >= d.lastNet ? bytes - d.lastNet : bytes;
    const netDays = Object.keys(d.days).filter(k => k.startsWith(month)).sort();
    const day = d.days[(0, serverStats_1.kstParts)(now - 7 * DAY).day], own = day?.own;
    const before = !day || !skip.length ? day : own && { servers: day.servers - skip.filter(k => own[k] !== undefined).length, members: day.members - skip.reduce((a, k) => a + (own[k] ?? 0), 0) };
    const p = d.people, cut = p && (skip.length ? p.except?.[skipKey(skip)] : p), people = p && cut ? { people: cut.people, bots: p.bots, failed: cut.failed, at: p.at } : null;
    return {
        at: now, servers: list.length, members: sumMembers(list), both: list.filter(x => on(m, x.id) && on(g, x.id)).length,
        skip, people, counting: !!counting,
        week: before ? { servers: list.length - before.servers, members: sumMembers(list) - before.members } : null,
        bots: bots().map(([role, c]) => {
            const mine = online(c) ? without(c.guilds.cache.values(), skip) : [];
            return {
                role, name: bots_1.BOT_NAMES[role], configured: !!c, online: online(c), ping: pingOf(c),
                servers: mine.length, members: sumMembers(mine),
                today: use.today[role], week: use.week[role], since: c?.readyTimestamp ?? null,
            };
        }),
        cpu: { now: cpuLive(now), recent: avg(cpuRecent), cores: node_os_1.default.cpus().length }, ram: memory(), disk: await disk(),
        net: { month: netDays.reduce((a, k) => a + d.days[k].net, more), today: (d.days[today]?.net ?? 0) + more, since: netDays[0] ?? null, known: bytes !== null },
        data,
        logs: logSize(), voice: tts_1.sessions.size, started, canRestart: (0, exports.canRestart)(), points: have && d.points[d.points.length - 1]?.at === have ? null : d.points,
        errors: [...errors].reverse(),
        list: list.map(x => ({ id: x.id, name: x.name, members: x.memberCount || 0, member: on(m, x.id), manager: on(g, x.id), today: use.guilds[x.id] ?? 0 })).sort((a, b) => b.members - a.members),
    };
}
const gb = (n) => n >= 1024 * MB ? `${(n / 1024 / MB).toFixed(1)}GB` : `${Math.round(n / MB)}MB`;
const level = (v, warn, bad) => v >= bad ? 'bad' : v >= warn ? 'warn' : 'ok';
const STALE_TMP = 10 * 60000, LOG_BIG = 50 * MB, LOG_KEEP = MB;
const isStale = (f, now) => f.name.endsWith('.tmp') && now - f.at > STALE_TMP;
const stuck = new Map();
const voiceReady = (s) => s.connection?.state?.status === 'ready';
function watchVoice(now = Date.now()) {
    for (const [id, s] of tts_1.sessions)
        if (voiceReady(s))
            stuck.delete(id);
        else if (!stuck.has(id))
            stuck.set(id, now);
    for (const id of stuck.keys())
        if (!tts_1.sessions.has(id))
            stuck.delete(id);
}
const stuckIds = (now = Date.now()) => [...stuck].filter(([id, at]) => now - at > 20000 && tts_1.sessions.has(id) && !voiceReady(tts_1.sessions.get(id))).map(([id]) => id);
async function missingCommands() {
    const { expectedCommands } = await Promise.resolve().then(() => __importStar(require('../deploy-commands')));
    const out = [];
    for (const [role, c] of bots()) {
        if (!c?.isReady())
            continue;
        const live = await c.application.commands.fetch(), names = new Set([...live.values()].map(x => x.name));
        out.push(...expectedCommands(role).filter(n => !names.has(n)));
    }
    return out;
}
async function runChecks(now = Date.now()) {
    sampleCpu();
    watchVoice(now);
    const out = [], add = (id, label, state, text, fix) => out.push({ id, label, state, text, ...(fix && state !== 'ok' ? { fix } : {}) });
    for (const [role, c] of bots()) {
        if (!c)
            continue;
        const p = pingOf(c), s = online(c) ? level(p ?? 0, 400, 1500) : 'bad';
        add('bot-' + role, `${bots_1.BOT_NAMES[role]} 연결`, s, !online(c) ? '디스코드에 붙어 있지 않아요. 저절로 다시 붙지 않으면 봇을 다시 켜 주세요.' : p === null ? '디스코드에 붙어 있어요.' : s === 'ok' ? `디스코드에 잘 붙어 있어요. 응답은 ${p}ms예요.` : `붙어 있지만 응답이 ${p}ms로 느려요.`, online(c) ? undefined : 'restart');
    }
    const cpu = Math.round(avg(cpuRecent)), mem = memory(), ram = Math.round(mem.used / mem.total * 100), dsk = await disk(), logs = logSize();
    const cs = level(cpu, 75, 92), rs = level(ram, 85, 94);
    add('cpu', 'CPU', cs, `최근 5분 동안 평균 ${cpu}%를 썼어요.${cs === 'ok' ? '' : ' 계속 높으면 봇을 다시 켜 보세요.'}`, 'restart');
    add('ram', '램', rs, `${gb(mem.total)} 가운데 ${gb(mem.used)}(${ram}%)를 쓰고 있어요.${rs === 'ok' ? '' : ' 비워도 그대로면 봇을 다시 켜 주세요.'}`, 'ram');
    if (dsk) {
        const v = Math.round(dsk.used / dsk.total * 100), s = level(v, 80, 92);
        add('disk', '저장 공간', s, `${gb(dsk.total)} 가운데 ${gb(dsk.used)}(${v}%)를 썼어요.`, logs > LOG_KEEP * 2 ? 'logs' : undefined);
    }
    if (logFiles().length)
        add('logs', '로그', logs > LOG_BIG ? 'warn' : 'ok', `봇이 남긴 로그가 ${gb(logs)}예요.`, 'logs');
    const files = await dataFiles(), broken = [], stale = files.filter(f => isStale(f, now)), jsons = files.filter(f => f.name.endsWith('.json'));
    for (const f of jsons) {
        try {
            JSON.parse(await node_fs_1.default.promises.readFile(f.full, 'utf8'));
        }
        catch (e) {
            if (e.code !== 'ENOENT')
                broken.push(f.name);
        }
    }
    add('data', '기록 파일', broken.length ? 'bad' : stale.length ? 'warn' : 'ok', broken.length ? `읽을 수 없는 파일이 있어요: ${broken.slice(0, 3).join(', ')}. 봇을 다시 켜기 전에 먼저 확인해 주세요.` : stale.length ? `저장하다 만 파일이 ${stale.length}개 남아 있어요.` : `파일 ${jsons.length}개를 모두 읽을 수 있어요.`, broken.length ? undefined : 'tidy');
    const bk = (0, dataBackup_1.backupInfo)(now), day = bk.at ? (0, serverStats_1.kstParts)(bk.at).day : '';
    add('backup', '기록 백업', bk.ok ? 'ok' : bk.at || now - started > DAY ? 'warn' : 'ok', bk.ok ? `${day}에 기록을 백업하고 DM으로도 보냈어요.` : bk.error || bk.sendError ? `백업에 문제가 있어요: ${bk.error || bk.sendError}` : bk.at ? `마지막 백업이 ${day}예요. 안전 장치 화면에서 지금 백업해 주세요.` : '봇을 켜고 몇 분 뒤에 첫 백업을 해요.');
    try {
        const miss = await missingCommands();
        add('commands', '명령어', miss.length ? 'warn' : 'ok', miss.length ? `디스코드에 없는 명령어가 있어요: ${miss.slice(0, 4).map(n => '/' + n).join(', ')}` : '명령어가 모두 디스코드에 올라가 있어요.', 'commands');
    }
    catch {
        add('commands', '명령어', 'warn', '디스코드에서 명령어 목록을 받지 못했어요. 잠시 뒤 다시 점검해 주세요.');
    }
    const sp = (0, commandSpeed_1.speedReport)(), late = sp.slow.reduce((a, r) => a + r.rescued, 0), sec = (ms) => (ms / 1000).toFixed(1);
    add('speed', '명령어 속도', late > 2 && late / sp.n > 0.05 ? 'warn' : 'ok', !sp.n ? '봇을 켠 뒤로 아직 쓴 명령어가 없어요.' : `명령어 ${sp.n}번에 평균 ${sec(sp.avg)}초 만에 대답했어요.${late ? ` 늦어서 기다려 달라고 한 명령어: ${sp.slow.slice(0, 3).map(r => `/${r.name} ${r.rescued}번(최대 ${sec(r.max)}초)`).join(', ')}` : ''}`);
    const hung = stuckIds(now).length;
    add('voice', '음성채널', hung ? 'warn' : 'ok', hung ? `연결되지 못하고 멈춘 음성채널이 ${hung}곳 있어요.` : tts_1.sessions.size ? `지금 음성채널 ${tts_1.sessions.size}곳에 들어가 있어요.` : '지금 들어가 있는 음성채널은 없어요.', 'voice');
    const hour = errors.filter(e => now - e.at < 3600000).length;
    add('errors', '오류', level(hour, 5, 30), hour ? `지난 1시간 동안 오류가 ${hour}번 났어요.` : '지난 1시간 동안 오류가 없었어요.');
    const rank = { bad: 0, warn: 1, ok: 2 };
    return out.sort((a, b) => rank[a.state] - rank[b.state]);
}
const canRestart = (env = process.env) => env.pm_id !== undefined;
exports.canRestart = canRestart;
let lastCommands = 0;
exports.fixes = {
    ram() {
        const before = process.memoryUsage.rss();
        for (const [, c] of bots())
            for (const ch of c?.channels.cache.values() ?? [])
                if ('messages' in ch)
                    ch.messages.cache.sweep((m) => Date.now() - m.createdTimestamp > 3600000);
        try {
            node_v8_1.default.setFlagsFromString('--expose-gc');
            node_vm_1.default.runInNewContext('gc')();
        }
        catch { }
        const freed = before - process.memoryUsage.rss();
        return freed >= MB ? `램 ${gb(freed)}를 비웠어요.` : '더 비울 것이 없어요.';
    },
    logs() {
        let freed = 0;
        for (const f of logFiles()) {
            const size = node_fs_1.default.statSync(f).size;
            if (size <= LOG_KEEP)
                continue;
            const fd = node_fs_1.default.openSync(f, 'r+');
            try {
                const buf = Buffer.alloc(LOG_KEEP);
                const n = node_fs_1.default.readSync(fd, buf, 0, LOG_KEEP, size - LOG_KEEP);
                node_fs_1.default.ftruncateSync(fd, 0);
                node_fs_1.default.writeSync(fd, buf, 0, n, 0);
                freed += size - n;
            }
            finally {
                node_fs_1.default.closeSync(fd);
            }
        }
        return freed ? `오래된 로그 ${gb(freed)}를 지우고 최근 것만 남겼어요.` : '지울 만큼 쌓인 로그가 없어요.';
    },
    async tidy() {
        const now = Date.now();
        let n = 0;
        for (const f of await dataFiles())
            if (isStale(f, now)) {
                await node_fs_1.default.promises.unlink(f.full);
                n++;
            }
        return n ? `저장하다 만 파일 ${n}개를 지웠어요.` : '지울 파일이 없어요.';
    },
    async commands() {
        if (Date.now() - lastCommands < 60000)
            throw new Error('방금 올렸어요. 1분 뒤에 다시 해 주세요.');
        lastCommands = Date.now();
        const { redeployCommands } = await Promise.resolve().then(() => __importStar(require('../deploy-commands')));
        await redeployCommands();
        return '명령어를 다시 올렸어요. 디스코드에 보이기까지 조금 걸릴 수 있어요.';
    },
    voice() {
        const ids = stuckIds();
        for (const id of ids) {
            tts_1.sessions.get(id)?.destroy();
            stuck.delete(id);
        }
        return ids.length ? `멈춘 음성 연결 ${ids.length}곳을 끊었어요. 봇을 다시 부르면 돼요.` : '멈춘 음성 연결이 없어요.';
    },
    restart() {
        if (!(0, exports.canRestart)())
            throw new Error('저절로 다시 켜 주는 프로그램(pm2)으로 켠 봇이 아니라서 여기서는 다시 켤 수 없어요.');
        setTimeout(() => process.kill(process.pid, 'SIGTERM'), 800);
        return '봇을 다시 켜고 있어요. 1분 안에 돌아와요.';
    },
};
const isFix = (v) => typeof v === 'string' && Object.prototype.hasOwnProperty.call(exports.fixes, v);
exports.isFix = isFix;
let netAcc = 0;
function addNet(bytes, now = Date.now()) {
    var _a, _b;
    if (bytes === null)
        return;
    const d = load(), plus = d.lastNet === null ? 0 : bytes >= d.lastNet ? bytes - d.lastNet : bytes;
    d.lastNet = bytes;
    netAcc += plus;
    ((_a = d.days)[_b = (0, serverStats_1.kstParts)(now).day] ?? (_a[_b] = { servers: 0, members: 0, net: 0 })).net += plus;
}
function addPoint(now = Date.now()) {
    var _a, _b;
    const d = load(), list = (0, bots_1.allGuilds)(), mem = memory(), pings = bots().map(([, c]) => pingOf(c)).filter((p) => p !== null);
    d.points = [...d.points, { at: now, cpu: Math.round(avg(cpuRecent) * 10) / 10, ram: Math.round(mem.used / mem.total * 1000) / 10, net: netAcc, ping: pings.length ? Math.max(...pings) : null }].slice(-KEEP_POINTS);
    netAcc = 0;
    const day = (_a = d.days)[_b = (0, serverStats_1.kstParts)(now).day] ?? (_a[_b] = { servers: 0, members: 0, net: 0 });
    if (bots().every(([, c]) => !c || online(c))) {
        day.servers = list.length;
        day.members = sumMembers(list);
        day.own = Object.fromEntries(OWN.flatMap(k => { const g = list.find(x => x.id === exports.OWN_SERVERS[k]); return g ? [[k, g.memberCount || 0]] : []; }));
    }
    const old = (0, serverStats_1.kstParts)(now - KEEP_DAYS * DAY).day;
    for (const k of Object.keys(d.days))
        if (k <= old)
            delete d.days[k];
}
function startHealth() {
    watchErrors();
    load();
    addNet(netBytes());
    const every = (ms, run) => setInterval(() => { try {
        run();
    }
    catch (e) {
        console.warn('[봇 상태] 기록하지 못했어요:', e?.message);
    } }, ms).unref();
    every(TICK, () => { sampleCpu(); watchVoice(); });
    every(POINT, () => { addNet(netBytes()); addPoint(); flushHealth(); });
    const recount = () => { if (!load().people?.except || Date.now() - (load().people?.at ?? 0) > RECOUNT)
        void countPeople().catch(() => console.warn('[봇 상태] 인원을 세지 못했어요.')); };
    setTimeout(recount, 120000).unref();
    every(3600000, recount);
}
function resetHealthMemory() { saved = null; errors.length = 0; stuck.clear(); netAcc = 0; lastCommands = 0; sizes = null; }
