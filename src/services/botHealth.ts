import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import v8 from 'node:v8';
import type { Client, Guild } from 'discord.js';
import { BOT_NAMES, allGuilds, managerClient, memberClient, type BotRole } from '../bots';
import { usageTotals } from './featureUsage';
import { kstParts } from './serverStats';
import { sessions } from './tts';
import { speedReport } from './commandSpeed';
import { backupInfo } from './dataBackup';

// 개발자 설정 '봇 상태': 서버 수와 인원, 두 봇 사용량, 봇이 도는 컴퓨터(CPU·램·저장 공간·인터넷)를 보고 점검하고 고쳐요.
// 저장하는 것은 숫자뿐이에요(data/bot-health.json). 겹치지 않는 인원을 셀 때 쓰는 사용자 ID는 세고 나면 바로 버려요.

const DAY = 86_400_000, TICK = 10_000, POINT = 5 * 60_000, KEEP_POINTS = 288, KEEP_DAYS = 90, RECOUNT = DAY / 2;
const MB = 1024 * 1024;

// ── 저장 ──
export interface Point { at: number; cpu: number; ram: number; net: number; ping: number | null }
/** except: 우리 서버를 뺐을 때의 인원. 이름은 skipKey가 정해요. */
export interface People { people: number; bots: number; at: number; servers: number; failed: number; except?: Record<string, { people: number; failed: number }> }
/** own: 그날 우리 서버의 인원. 빼고 볼 때 일주일 전과 견주는 데 써요. */
interface DayRow { servers: number; members: number; net: number; own?: Partial<Record<Own, number>> }
interface Saved { points: Point[]; days: Record<string, DayRow>; people: People | null; lastNet: number | null }
const file = () => path.resolve(process.env.BOT_HEALTH_FILE || 'data/bot-health.json');
let saved: Saved | null = null;
function load(): Saved {
    if (saved) return saved;
    const empty: Saved = { points: [], days: {}, people: null, lastNet: null };
    // 지나가는 숫자만 있어서, 파일이 망가졌으면 새로 시작해요.
    try { saved = { ...empty, ...JSON.parse(fs.readFileSync(file(), 'utf8')) }; } catch { saved = empty; }
    return saved!;
}
export function flushHealth() {
    if (!saved) return;
    const f = file(); fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f + '.tmp', JSON.stringify(saved)); fs.renameSync(f + '.tmp', f);
}

// ── 컴퓨터 ──
const read = (f: string) => { try { return fs.readFileSync(f, 'utf8'); } catch { return ''; } };
/** /proc/meminfo에서 실제로 쓸 수 있는 램과 스왑을 읽어요. 리눅스가 아니면 os 값을 써요. */
export function memory(info = read('/proc/meminfo')) {
    const kb = (k: string) => { const m = new RegExp(`^${k}:\\s+(\\d+)`, 'm').exec(info); return m ? Number(m[1]) * 1024 : null; };
    const total = kb('MemTotal') ?? os.totalmem(), free = kb('MemAvailable') ?? os.freemem(), swapTotal = kb('SwapTotal') ?? 0;
    return { total, used: total - free, swapTotal, swapUsed: swapTotal - (kb('SwapFree') ?? 0), bot: process.memoryUsage.rss() };
}
/** 컴퓨터를 켠 뒤로 주고받은 바이트. 컴퓨터 안에서만 도는 연결은 빼요. */
export function netBytes(text = read('/proc/net/dev')): number | null {
    let sum: number | null = null;
    for (const line of text.split('\n')) {
        const m = /^\s*([^:\s]+):\s*(.+)$/.exec(line);
        if (!m || /^(lo|docker|veth|br-|virbr|tun|tap)/.test(m[1])) continue;
        const n = m[2].trim().split(/\s+/).map(Number);
        sum = (sum ?? 0) + (n[0] || 0) + (n[8] || 0);
    }
    return sum;
}
const cpuTimes = () => os.cpus().reduce((a, c) => { const t = Object.values(c.times).reduce((x, y) => x + y, 0); return { idle: a.idle + c.times.idle, all: a.all + t }; }, { idle: 0, all: 0 });
let cpuBefore = cpuTimes(), cpuNow = 0, cpuRecent: number[] = [];
function sampleCpu() {
    const now = cpuTimes(), all = now.all - cpuBefore.all;
    if (all > 0) { cpuNow = Math.max(0, Math.min(100, (1 - (now.idle - cpuBefore.idle) / all) * 100)); cpuRecent = [...cpuRecent, cpuNow].slice(-30); }
    cpuBefore = now;
}
/** 화면을 보고 있을 때만 쓰는 지금 CPU. 앞에 물어본 때부터 지금까지를 재요. 오랜만이면 저절로 재 둔 값으로 시작해요. */
let liveBefore = cpuBefore, liveAt = 0, liveCpu = 0;
function cpuLive(now: number) {
    if (now - liveAt > 2 * TICK || now < liveAt) { liveBefore = cpuTimes(); liveAt = now; return liveCpu = cpuNow; }
    const t = cpuTimes(), all = t.all - liveBefore.all;
    // 너무 짧은 사이에 또 물어보면 값이 튀어서 앞의 값을 그대로 써요.
    if (all > 500) { liveCpu = Math.max(0, Math.min(100, (1 - (t.idle - liveBefore.idle) / all) * 100)); liveBefore = t; liveAt = now; }
    return liveCpu;
}
const avg = (a: number[]) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
async function disk() {
    try { const s = await fs.promises.statfs(process.cwd()), total = s.blocks * s.bsize; return { total, used: total - s.bfree * s.bsize }; } catch { return null; }
}

// ── 저장한 기록 파일 ──
async function dataFiles() {
    const out: { name: string; full: string; size: number; at: number }[] = [];
    const walk = async (dir: string, pre: string, deep: number): Promise<void> => {
        for (const e of await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => [])) {
            const full = path.join(dir, e.name);
            if (e.isDirectory()) { if (deep < 3) await walk(full, pre + e.name + '/', deep + 1); continue; }
            const s = await fs.promises.stat(full).catch(() => null);
            if (e.isFile() && s) out.push({ name: pre + e.name, full, size: s.size, at: s.mtimeMs });
        }
    };
    await walk(path.resolve('data'), '', 0);
    return out;
}
/** 몇 초마다 화면이 물어봐도 파일을 매번 훑지 않게, 크기만 20초 동안 기억해요. */
let sizes: { at: number; size: number; count: number } | null = null;
async function dataSize(now: number) {
    if (!sizes || now - sizes.at > 20_000 || now < sizes.at) { const f = await dataFiles(); sizes = { at: now, size: f.reduce((a, x) => a + x.size, 0), count: f.length }; }
    return { size: sizes.size, count: sizes.count };
}
/** pm2가 남기는 로그 파일. 로그가 쌓이면 저장 공간이 줄어요. */
const logFiles = () => [...new Set([process.env.pm_out_log_path, process.env.pm_err_log_path])].filter((f): f is string => !!f && path.isAbsolute(f) && f.endsWith('.log') && fs.existsSync(f));
const logSize = () => logFiles().reduce((a, f) => a + fs.statSync(f).size, 0);

// ── 오류 ── 최근 것만 메모리에 두고 저장하지 않아요. 토큰처럼 보이는 글자는 가려요.
const errors: { at: number; text: string }[] = [];
export const hideSecrets = (s: string) => s
    .replace(/[\w-]{23,30}\.[\w-]{6,7}\.[\w-]{27,}/g, '(가림)')
    .replace(/(webhooks\/\d+\/)[\w-]+/g, '$1(가림)').replace(/((?:token|secret|key|authorization|password)["']?\s*[:=]\s*["']?)(?:Bot |Bearer )?[^\s"',}]+/gi, '$1(가림)');
export function noteError(args: unknown[], at = Date.now()) {
    const text = args.map(a => a instanceof Error ? a.message : typeof a === 'string' ? a : (a as any)?.message ?? '').filter(Boolean).join(' ').slice(0, 300);
    if (text) errors.push({ at, text: hideSecrets(text) });
    if (errors.length > 50) errors.splice(0, errors.length - 50);
}
let hooked = false;
function watchErrors() {
    if (hooked) return; hooked = true;
    const real = console.error.bind(console);
    console.error = (...args: unknown[]) => { try { noteError(args); } catch { /* 기록하지 못해도 원래 로그는 남겨요 */ } real(...args); };
}

// ── 우리 서버 ── 숫자를 볼 때 뺄 수 있는, 개발자가 직접 운영하는 서버예요.
export const OWN_SERVERS = { clove: '1461997759925190902', support: '1533763217086484480' } as const;
export type Own = keyof typeof OWN_SERVERS;
const OWN = Object.keys(OWN_SERVERS) as Own[], COMBOS: Own[][] = [['clove'], ['support'], ['clove', 'support']];
/** 화면에서 온 값에서 아는 서버만 골라요. */
export const ownList = (v: unknown): Own[] => Array.isArray(v) ? OWN.filter(k => v.includes(k)) : [];
const skipKey = (skip: Own[]) => OWN.filter(k => skip.includes(k)).join('+');
const without = <T extends { id: string }>(list: Iterable<T>, skip: Own[]) => { const ids = new Set<string>(skip.map(k => OWN_SERVERS[k])); return [...list].filter(g => !ids.has(g.id)); };

// ── 서버와 인원 ──
const bots = (): [BotRole, Client | null][] => [['member', memberClient()], ['manager', managerClient()]];
const sumMembers = (list: Iterable<{ memberCount: number }>) => { let n = 0; for (const g of list) n += g.memberCount || 0; return n; };
let counting: Promise<People> | null = null;
/** 모든 서버의 멤버를 훑어서 겹치는 사람을 한 번만 세요. 램을 아끼려고 멤버 정보는 남기지 않아요. */
export function countPeople(guilds: Guild[] = allGuilds()): Promise<People> {
    return counting ??= (async () => {
        const people = new Set<string>(), botIds = new Set<string>(), failedIds: string[] = [];
        // 우리 서버에만 있는 사람을 가려내려고, 다른 서버에 있는 사람과 우리 서버마다 있는 사람을 따로 모아요.
        const rest = new Set<string>(), own = new Map<string, Set<string>>(OWN.map(k => [OWN_SERVERS[k], new Set<string>()]));
        for (const g of guilds) {
            const here = own.get(g.id) ?? rest;
            try {
                for (let after: string | undefined; ;) {
                    const page = await g.members.list({ limit: 1000, after, cache: false });
                    for (const m of page.values()) if (m.user.bot) botIds.add(m.id); else { people.add(m.id); here.add(m.id); }
                    if (page.size < 1000) break;
                    after = [...page.keys()].reduce((a, b) => BigInt(a) > BigInt(b) ? a : b);
                }
            } catch { failedIds.push(g.id); }
        }
        const failed = failedIds.length, except: NonNullable<People['except']> = {};
        for (const skip of COMBOS) {
            const left = OWN.filter(k => !skip.includes(k)).map(k => own.get(OWN_SERVERS[k])!), extra = new Set<string>();
            for (const s of left) for (const id of s) if (!rest.has(id)) extra.add(id);
            except[skipKey(skip)] = { people: rest.size + extra.size, failed: without(failedIds.map(id => ({ id })), skip).length };
        }
        const r: People = { people: people.size, bots: botIds.size, at: Date.now(), servers: guilds.length - failed, failed, except };
        // 하나도 못 셌으면 앞에 센 값을 그대로 둬요.
        if (r.servers) { load().people = r; flushHealth(); }
        return r;
    })().finally(() => { counting = null; });
}

// ── 화면에 보여 줄 값 ──
const started = Date.now() - process.uptime() * 1000;
const online = (c: Client | null) => !!c?.isReady();
const pingOf = (c: Client | null) => online(c) && c!.ws?.ping >= 0 ? Math.round(c!.ws.ping) : null;
/** have: 화면이 이미 가진 마지막 그래프 점의 시각. 새 점이 없으면 그래프를 다시 보내지 않아요.
 * skip에 적은 우리 서버는 서버 수, 인원, 쓴 횟수, 목록에서 빼요. CPU·램·인터넷은 서버별로 나눌 수 없어서 그대로예요. */
export async function healthInfo(now = Date.now(), skip: Own[] = [], have = 0, bytes = netBytes()) {
    const d = load(), list = without(allGuilds(), skip), use = usageTotals(now, skip.map(k => OWN_SERVERS[k])), today = kstParts(now).day, month = today.slice(0, 7), data = await dataSize(now);
    const m = memberClient(), g = managerClient(), on = (c: Client | null, id: string) => online(c) && c!.guilds.cache.has(id);
    // 5분마다 저장하는 값에, 그 뒤로 지금까지 주고받은 양을 얹어요.
    const more = bytes === null || d.lastNet === null ? 0 : bytes >= d.lastNet ? bytes - d.lastNet : bytes;
    const netDays = Object.keys(d.days).filter(k => k.startsWith(month)).sort();
    const day = d.days[kstParts(now - 7 * DAY).day], own = day?.own;
    const before = !day || !skip.length ? day : own && { servers: day.servers - skip.filter(k => own[k] !== undefined).length, members: day.members - skip.reduce((a, k) => a + (own[k] ?? 0), 0) };
    const p = d.people, cut = p && (skip.length ? p.except?.[skipKey(skip)] : p), people = p && cut ? { people: cut.people, bots: p.bots, failed: cut.failed, at: p.at } : null;
    return {
        at: now, servers: list.length, members: sumMembers(list), both: list.filter(x => on(m, x.id) && on(g, x.id)).length,
        skip, people, counting: !!counting,
        week: before ? { servers: list.length - before.servers, members: sumMembers(list) - before.members } : null,
        bots: bots().map(([role, c]) => { const mine = online(c) ? without(c!.guilds.cache.values(), skip) : []; return {
            role, name: BOT_NAMES[role], configured: !!c, online: online(c), ping: pingOf(c),
            servers: mine.length, members: sumMembers(mine),
            today: use.today[role], week: use.week[role], since: c?.readyTimestamp ?? null,
        }; }),
        cpu: { now: cpuLive(now), recent: avg(cpuRecent), cores: os.cpus().length }, ram: memory(), disk: await disk(),
        net: { month: netDays.reduce((a, k) => a + d.days[k].net, more), today: (d.days[today]?.net ?? 0) + more, since: netDays[0] ?? null, known: bytes !== null },
        data,
        logs: logSize(), voice: sessions.size, started, canRestart: canRestart(), points: have && d.points[d.points.length - 1]?.at === have ? null : d.points,
        errors: [...errors].reverse(),
        list: list.map(x => ({ id: x.id, name: x.name, members: x.memberCount || 0, member: on(m, x.id), manager: on(g, x.id), today: use.guilds[x.id] ?? 0 })).sort((a, b) => b.members - a.members),
    };
}

// ── 점검 ──
export type State = 'ok' | 'warn' | 'bad';
export type Fix = 'ram' | 'logs' | 'tidy' | 'commands' | 'voice' | 'restart';
export interface Check { id: string; label: string; state: State; text: string; fix?: Fix }
const gb = (n: number) => n >= 1024 * MB ? `${(n / 1024 / MB).toFixed(1)}GB` : `${Math.round(n / MB)}MB`;
const level = (v: number, warn: number, bad: number): State => v >= bad ? 'bad' : v >= warn ? 'warn' : 'ok';
const STALE_TMP = 10 * 60_000, LOG_BIG = 50 * MB, LOG_KEEP = MB;
const isStale = (f: { name: string; at: number }, now: number) => f.name.endsWith('.tmp') && now - f.at > STALE_TMP;
/** 20초 넘게 연결되지 못한 음성 연결 */
const stuck = new Map<string, number>();
const voiceReady = (s: any) => s.connection?.state?.status === 'ready';
function watchVoice(now = Date.now()) {
    for (const [id, s] of sessions) if (voiceReady(s)) stuck.delete(id); else if (!stuck.has(id)) stuck.set(id, now);
    for (const id of stuck.keys()) if (!sessions.has(id)) stuck.delete(id);
}
const stuckIds = (now = Date.now()) => [...stuck].filter(([id, at]) => now - at > 20_000 && sessions.has(id) && !voiceReady(sessions.get(id))).map(([id]) => id);

/** 디스코드에 올라가 있는 명령어가 코드와 같은지 봐요. */
async function missingCommands() {
    // deploy-commands는 명령어를 모두 불러와서, 서로 부르는 일이 없게 쓸 때 불러요.
    const { expectedCommands } = await import('../deploy-commands');
    const out: string[] = [];
    for (const [role, c] of bots()) {
        if (!c?.isReady()) continue;
        const live = await c.application.commands.fetch(), names = new Set([...live.values()].map(x => x.name));
        out.push(...expectedCommands(role).filter(n => !names.has(n)));
    }
    return out;
}

export async function runChecks(now = Date.now()): Promise<Check[]> {
    sampleCpu(); watchVoice(now);
    const out: Check[] = [], add = (id: string, label: string, state: State, text: string, fix?: Fix) => out.push({ id, label, state, text, ...(fix && state !== 'ok' ? { fix } : {}) });
    for (const [role, c] of bots()) {
        if (!c) continue;
        const p = pingOf(c), s: State = online(c) ? level(p ?? 0, 400, 1500) : 'bad';
        add('bot-' + role, `${BOT_NAMES[role]} 연결`, s, !online(c) ? '디스코드에 붙어 있지 않아요. 저절로 다시 붙지 않으면 봇을 다시 켜 주세요.' : p === null ? '디스코드에 붙어 있어요.' : s === 'ok' ? `디스코드에 잘 붙어 있어요. 응답은 ${p}ms예요.` : `붙어 있지만 응답이 ${p}ms로 느려요.`, online(c) ? undefined : 'restart');
    }
    const cpu = Math.round(avg(cpuRecent)), mem = memory(), ram = Math.round(mem.used / mem.total * 100), dsk = await disk(), logs = logSize();
    const cs = level(cpu, 75, 92), rs = level(ram, 85, 94);
    add('cpu', 'CPU', cs, `최근 5분 동안 평균 ${cpu}%를 썼어요.${cs === 'ok' ? '' : ' 계속 높으면 봇을 다시 켜 보세요.'}`, 'restart');
    add('ram', '램', rs, `${gb(mem.total)} 가운데 ${gb(mem.used)}(${ram}%)를 쓰고 있어요.${rs === 'ok' ? '' : ' 비워도 그대로면 봇을 다시 켜 주세요.'}`, 'ram');
    if (dsk) { const v = Math.round(dsk.used / dsk.total * 100), s = level(v, 80, 92); add('disk', '저장 공간', s, `${gb(dsk.total)} 가운데 ${gb(dsk.used)}(${v}%)를 썼어요.`, logs > LOG_KEEP * 2 ? 'logs' : undefined); }
    if (logFiles().length) add('logs', '로그', logs > LOG_BIG ? 'warn' : 'ok', `봇이 남긴 로그가 ${gb(logs)}예요.`, 'logs');

    const files = await dataFiles(), broken: string[] = [], stale = files.filter(f => isStale(f, now)), jsons = files.filter(f => f.name.endsWith('.json'));
    for (const f of jsons) { try { JSON.parse(await fs.promises.readFile(f.full, 'utf8')); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') broken.push(f.name); } }
    add('data', '기록 파일', broken.length ? 'bad' : stale.length ? 'warn' : 'ok', broken.length ? `읽을 수 없는 파일이 있어요: ${broken.slice(0, 3).join(', ')}. 봇을 다시 켜기 전에 먼저 확인해 주세요.` : stale.length ? `저장하다 만 파일이 ${stale.length}개 남아 있어요.` : `파일 ${jsons.length}개를 모두 읽을 수 있어요.`, broken.length ? undefined : 'tidy');
    const bk = backupInfo(now), day = bk.at ? kstParts(bk.at).day : '';
    add('backup', '기록 백업', bk.ok ? 'ok' : bk.at || now - started > DAY ? 'warn' : 'ok', bk.ok ? `${day}에 기록을 백업하고 DM으로도 보냈어요.` : bk.error || bk.sendError ? `백업에 문제가 있어요: ${bk.error || bk.sendError}` : bk.at ? `마지막 백업이 ${day}예요. 안전 장치 화면에서 지금 백업해 주세요.` : '봇을 켜고 몇 분 뒤에 첫 백업을 해요.');
    try { const miss = await missingCommands(); add('commands', '명령어', miss.length ? 'warn' : 'ok', miss.length ? `디스코드에 없는 명령어가 있어요: ${miss.slice(0, 4).map(n => '/' + n).join(', ')}` : '명령어가 모두 디스코드에 올라가 있어요.', 'commands'); }
    catch { add('commands', '명령어', 'warn', '디스코드에서 명령어 목록을 받지 못했어요. 잠시 뒤 다시 점검해 주세요.'); }
    const sp = speedReport(), late = sp.slow.reduce((a, r) => a + r.rescued, 0), sec = (ms: number) => (ms / 1000).toFixed(1);
    add('speed', '명령어 속도', late > 2 && late / sp.n > 0.05 ? 'warn' : 'ok', !sp.n ? '봇을 켠 뒤로 아직 쓴 명령어가 없어요.' : `명령어 ${sp.n}번에 평균 ${sec(sp.avg)}초 만에 대답했어요.${late ? ` 늦어서 기다려 달라고 한 명령어: ${sp.slow.slice(0, 3).map(r => `/${r.name} ${r.rescued}번(최대 ${sec(r.max)}초)`).join(', ')}` : ''}`);
    const hung = stuckIds(now).length;
    add('voice', '음성채널', hung ? 'warn' : 'ok', hung ? `연결되지 못하고 멈춘 음성채널이 ${hung}곳 있어요.` : sessions.size ? `지금 음성채널 ${sessions.size}곳에 들어가 있어요.` : '지금 들어가 있는 음성채널은 없어요.', 'voice');
    const hour = errors.filter(e => now - e.at < 3_600_000).length;
    add('errors', '오류', level(hour, 5, 30), hour ? `지난 1시간 동안 오류가 ${hour}번 났어요.` : '지난 1시간 동안 오류가 없었어요.');
    const rank = { bad: 0, warn: 1, ok: 2 };
    return out.sort((a, b) => rank[a.state] - rank[b.state]);
}

// ── 고치기 ──
/** pm2가 돌보고 있을 때만 다시 켜요. 아니면 꺼진 채로 남아요. */
export const canRestart = (env = process.env) => env.pm_id !== undefined;
let lastCommands = 0;
export const fixes: Record<Fix, () => Promise<string> | string> = {
    ram() {
        const before = process.memoryUsage.rss();
        // 1시간 지난 메시지만 잊어요. 최근 메시지는 서버 로그의 삭제·수정 기록에 쓰여요.
        for (const [, c] of bots()) for (const ch of c?.channels.cache.values() ?? []) if ('messages' in ch) (ch as any).messages.cache.sweep((m: any) => Date.now() - m.createdTimestamp > 3_600_000);
        try { v8.setFlagsFromString('--expose-gc'); (vm.runInNewContext('gc') as () => void)(); } catch { /* 못 해도 노드가 알아서 비워요 */ }
        const freed = before - process.memoryUsage.rss();
        return freed >= MB ? `램 ${gb(freed)}를 비웠어요.` : '더 비울 것이 없어요.';
    },
    logs() {
        let freed = 0;
        for (const f of logFiles()) {
            const size = fs.statSync(f).size; if (size <= LOG_KEEP) continue;
            const fd = fs.openSync(f, 'r+');
            try { const buf = Buffer.alloc(LOG_KEEP); const n = fs.readSync(fd, buf, 0, LOG_KEEP, size - LOG_KEEP); fs.ftruncateSync(fd, 0); fs.writeSync(fd, buf, 0, n, 0); freed += size - n; } finally { fs.closeSync(fd); }
        }
        return freed ? `오래된 로그 ${gb(freed)}를 지우고 최근 것만 남겼어요.` : '지울 만큼 쌓인 로그가 없어요.';
    },
    async tidy() {
        const now = Date.now(); let n = 0;
        for (const f of await dataFiles()) if (isStale(f, now)) { await fs.promises.unlink(f.full); n++; }
        return n ? `저장하다 만 파일 ${n}개를 지웠어요.` : '지울 파일이 없어요.';
    },
    async commands() {
        if (Date.now() - lastCommands < 60_000) throw new Error('방금 올렸어요. 1분 뒤에 다시 해 주세요.');
        lastCommands = Date.now();
        const { redeployCommands } = await import('../deploy-commands');
        await redeployCommands();
        return '명령어를 다시 올렸어요. 디스코드에 보이기까지 조금 걸릴 수 있어요.';
    },
    voice() {
        const ids = stuckIds(); for (const id of ids) { sessions.get(id)?.destroy(); stuck.delete(id); }
        return ids.length ? `멈춘 음성 연결 ${ids.length}곳을 끊었어요. 봇을 다시 부르면 돼요.` : '멈춘 음성 연결이 없어요.';
    },
    restart() {
        if (!canRestart()) throw new Error('저절로 다시 켜 주는 프로그램(pm2)으로 켠 봇이 아니라서 여기서는 다시 켤 수 없어요.');
        // 답을 먼저 보내고, 끄기 전에 하던 대로 기록을 저장한 뒤 꺼져요. pm2가 바로 다시 켜요.
        setTimeout(() => process.kill(process.pid, 'SIGTERM'), 800);
        return '봇을 다시 켜고 있어요. 1분 안에 돌아와요.';
    },
};
export const isFix = (v: unknown): v is Fix => typeof v === 'string' && Object.prototype.hasOwnProperty.call(fixes, v);

// ── 기록하기 ──
let netAcc = 0;
/** 인터넷 사용량을 더해요. 컴퓨터를 다시 켜면 숫자가 0부터 시작해서, 줄었으면 지금 값을 그대로 더해요. */
export function addNet(bytes: number | null, now = Date.now()) {
    if (bytes === null) return;
    const d = load(), plus = d.lastNet === null ? 0 : bytes >= d.lastNet ? bytes - d.lastNet : bytes;
    d.lastNet = bytes; netAcc += plus;
    (d.days[kstParts(now).day] ??= { servers: 0, members: 0, net: 0 }).net += plus;
}
export function addPoint(now = Date.now()) {
    const d = load(), list = allGuilds(), mem = memory(), pings = bots().map(([, c]) => pingOf(c)).filter((p): p is number => p !== null);
    d.points = [...d.points, { at: now, cpu: Math.round(avg(cpuRecent) * 10) / 10, ram: Math.round(mem.used / mem.total * 1000) / 10, net: netAcc, ping: pings.length ? Math.max(...pings) : null }].slice(-KEEP_POINTS);
    netAcc = 0;
    const day = d.days[kstParts(now).day] ??= { servers: 0, members: 0, net: 0 };
    if (bots().every(([, c]) => !c || online(c))) { day.servers = list.length; day.members = sumMembers(list); day.own = Object.fromEntries(OWN.flatMap(k => { const g = list.find(x => x.id === OWN_SERVERS[k]); return g ? [[k, g.memberCount || 0]] : []; })); }
    const old = kstParts(now - KEEP_DAYS * DAY).day; for (const k of Object.keys(d.days)) if (k <= old) delete d.days[k];
}
export function startHealth() {
    watchErrors(); load(); addNet(netBytes());
    const every = (ms: number, run: () => void) => setInterval(() => { try { run(); } catch (e) { console.warn('[봇 상태] 기록하지 못했어요:', (e as Error)?.message); } }, ms).unref();
    every(TICK, () => { sampleCpu(); watchVoice(); });
    every(POINT, () => { addNet(netBytes()); addPoint(); flushHealth(); });
    const recount = () => { if (!load().people?.except || Date.now() - (load().people?.at ?? 0) > RECOUNT) void countPeople().catch(() => console.warn('[봇 상태] 인원을 세지 못했어요.')); };
    setTimeout(recount, 120_000).unref(); every(3_600_000, recount);
}
export function resetHealthMemory() { saved = null; errors.length = 0; stuck.clear(); netAcc = 0; lastCommands = 0; sizes = null; }
