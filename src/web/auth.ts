import { allGuilds } from '../bots';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage } from 'node:http';
import { type Client, type Guild, type GuildMember } from 'discord.js';
import { levelOf, type Level } from '../services/dashboardAccess';

// 디스코드 로그인(OAuth2)과 접근 권한 확인

export interface WebConfig {
    clientId: string;
    clientSecret: string;
    publicUrl: string;
    redirectUri: string;
    apiBase: string;
    authorizeUrl: string;
    secure: boolean;
    adminIds: Set<string>;
    /** 개발자 설정을 볼 수 있는 디스코드 ID (.env DASHBOARD_DEVELOPER_IDS) */
    developerIds: Set<string>;
    allowedGuilds: Set<string>;
}
export interface Session { userId: string; username: string; avatar?: string; expires: number; actions: number[] }

const list = (v?: string) => new Set((v || '').split(/[\s,]+/).map(s => s.trim()).filter(s => /^\d{5,25}$/.test(s)));

export function webConfig(env = process.env): WebConfig | string {
    const clientId = env.DISCORD_CLIENT_ID?.trim(), clientSecret = env.DISCORD_CLIENT_SECRET?.trim(), raw = env.PUBLIC_DASHBOARD_URL?.trim();
    if (!clientId || !clientSecret || !raw) return 'DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, PUBLIC_DASHBOARD_URL이 모두 있어야 웹 관리 패널을 시작합니다.';
    let url: URL;
    try { url = new URL(raw); } catch { return 'PUBLIC_DASHBOARD_URL 형식이 잘못되었습니다.'; }
    const publicUrl = url.origin;
    return {
        clientId, clientSecret, publicUrl, redirectUri: publicUrl + '/auth/callback',
        apiBase: (env.DISCORD_API_BASE || 'https://discord.com/api').replace(/\/$/, ''),
        authorizeUrl: env.DISCORD_AUTHORIZE_URL || 'https://discord.com/oauth2/authorize',
        secure: url.protocol === 'https:',
        adminIds: list(env.DASHBOARD_ADMIN_IDS),
        developerIds: list(env.DASHBOARD_DEVELOPER_IDS),
        allowedGuilds: list(env.DASHBOARD_GUILD_IDS),
    };
}

const SESSION_MS = 7 * 86_400_000;
// 로그인 세션은 파일에도 저장해서 봇이 재시작해도 로그인이 유지돼요. 토큰 원문 대신 해시만 저장해요.
const sessionFile = () => path.resolve(process.env.WEB_SESSIONS_FILE || 'data/web-sessions.json');
const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const sessions = new Map<string, Session>();
try {
    const f = sessionFile();
    if (fs.existsSync(f)) for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(f, 'utf8')) as Record<string, Session>)) if (v && v.expires > Date.now()) sessions.set(k, { ...v, actions: [] });
} catch { console.warn('[웹 패널] 저장된 로그인 세션을 읽지 못해 새로 시작해요.'); }
let saveTimer: NodeJS.Timeout | undefined;
function saveSessions() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
        try {
            const f = sessionFile(); fs.mkdirSync(path.dirname(f), { recursive: true });
            const out: Record<string, Omit<Session, 'actions'>> = {};
            for (const [k, v] of sessions) out[k] = { userId: v.userId, username: v.username, avatar: v.avatar, expires: v.expires };
            fs.writeFileSync(f + '.tmp', JSON.stringify(out), { mode: 0o600 }); fs.renameSync(f + '.tmp', f);
        } catch { console.error('[웹 패널] 로그인 세션 저장 실패'); }
    }, 200);
    saveTimer.unref?.();
}
const states = new Map<string, number>();

export function cookie(req: IncomingMessage, name: string) {
    for (const part of (req.headers.cookie || '').split(';')) {
        const [k, ...v] = part.trim().split('=');
        if (k === name) return v.join('=');
    }
    return undefined;
}
export function setCookie(cfg: WebConfig, name: string, value: string, maxAge: number) {
    return `${name}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${cfg.secure ? '; Secure' : ''}`;
}

function prune() {
    const now = Date.now();
    for (const [k, s] of sessions) if (s.expires < now) sessions.delete(k);
    for (const [k, t] of states) if (t < now) states.delete(k);
}

export function sessionOf(req: IncomingMessage): Session | undefined {
    const token = cookie(req, 'studio_session');
    if (!token) return undefined;
    const key = hash(token), s = sessions.get(key);
    if (!s || s.expires < Date.now()) { if (sessions.delete(key)) saveSessions(); return undefined; }
    return s;
}
export function endSession(req: IncomingMessage) { const t = cookie(req, 'studio_session'); if (t && sessions.delete(hash(t))) saveSessions(); }

/** 1분에 60번까지만 변경 요청을 받습니다. */
const reads = new WeakMap<Session, number[]>();
/** 1분에 바꾸는 작업 60번, 화면을 불러오기만 하는 작업(.info) 180번까지 받아요. */
export function rateLimited(s: Session, read = false) {
    const now = Date.now();
    if (read) { const l = (reads.get(s) || []).filter(t => now - t < 60_000); reads.set(s, l); if (l.length >= 180) return true; l.push(now); return false; }
    s.actions = s.actions.filter(t => now - t < 60_000);
    if (s.actions.length >= 60) return true;
    s.actions.push(now); return false;
}

/** 로그인 없이 여는 페이지(이의 제기)에서 쓰는 제한: 한 곳에서 1분에 40번까지예요. Caddy를 거쳐 오면 Caddy가 적어 준 주소로 사람을 나눠요. */
const visits = new Map<string, number[]>();
export function visitorLimited(req: IncomingMessage): boolean {
    const near = req.socket.remoteAddress ?? '', proxy = near === '::1' || /^(::ffff:)?127\./.test(near), far = String(req.headers['x-forwarded-for'] ?? '').split(',').pop()!.trim();
    const from = proxy && far ? far.slice(0, 64) : near, now = Date.now(), list = (visits.get(from) ?? []).filter(t => now - t < 60_000);
    if (list.length >= 40) return true;
    if (visits.size > 5000) visits.clear();
    list.push(now); visits.set(from, list); return false;
}

export function loginRedirect(cfg: WebConfig) {
    prune();
    if (states.size > 500) states.clear();
    const state = randomBytes(16).toString('hex');
    states.set(state, Date.now() + 600_000);
    const q = new URLSearchParams({ client_id: cfg.clientId, response_type: 'code', redirect_uri: cfg.redirectUri, scope: 'identify', state, prompt: 'none' });
    return { location: `${cfg.authorizeUrl}?${q}`, cookie: setCookie(cfg, 'studio_oauth', state, 600) };
}

/** 디스코드에서 돌아온 요청을 처리하고 새 세션 토큰을 돌려줍니다. 실패하면 오류 코드를 던집니다. */
export async function finishLogin(cfg: WebConfig, client: Client, req: IncomingMessage, url: URL): Promise<string> {
    const state = url.searchParams.get('state') || '', code = url.searchParams.get('code');
    if (url.searchParams.get('error')) throw new Error('cancelled');
    const expected = cookie(req, 'studio_oauth');
    if (!code || !state || state !== expected || !states.has(state)) throw new Error('state');
    states.delete(state);
    const tokenRes = await fetch(`${cfg.apiBase}/oauth2/token`, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret, grant_type: 'authorization_code', code, redirect_uri: cfg.redirectUri }),
        signal: AbortSignal.timeout(10_000),
    });
    if (!tokenRes.ok) throw new Error('token');
    const token = await tokenRes.json() as { access_token?: string; token_type?: string };
    if (!token.access_token) throw new Error('token');
    const meRes = await fetch(`${cfg.apiBase}/users/@me`, { headers: { Authorization: `Bearer ${token.access_token}` }, signal: AbortSignal.timeout(10_000) });
    if (!meRes.ok) throw new Error('token');
    const me = await meRes.json() as { id?: string; username?: string; global_name?: string; avatar?: string };
    if (!me.id || !/^\d+$/.test(me.id)) throw new Error('token');
    if (!(await memberGuilds(cfg, client, me.id)).length) throw new Error('forbidden');
    prune();
    if (sessions.size >= 2000) sessions.delete(sessions.keys().next().value!);
    const sid = randomBytes(32).toString('hex');
    sessions.set(hash(sid), { userId: me.id, username: me.global_name || me.username || me.id, avatar: me.avatar || undefined, expires: Date.now() + SESSION_MS, actions: [] });
    saveSessions();
    console.log(`[웹 패널] 로그인: ${me.username || me.id} (${me.id})`);
    return sid;
}
export const SESSION_SECONDS = SESSION_MS / 1000;

/**
 * 개발자 전용 원격 도구·어드민 우회(.env DASHBOARD_ADMIN_IDS)를 허용할 테스트 서버인지 확인해요.
 * DASHBOARD_DEV_GUILD_IDS가 비어 있으면 제한 없이 허용하고, 적혀 있으면 그 서버들에서만 허용해요.
 */
export function devGuildAllowed(guildId: string, env = process.env): boolean {
    const allowed = list(env.DASHBOARD_DEV_GUILD_IDS);
    return !allowed.size || allowed.has(guildId);
}

export interface Access { member: GuildMember | null; level: Level }

/**
 * 이 사용자가 그 서버 멤버면 멤버와 등급(유저·매니저·어드민)을 돌려줍니다.
 * 관리자 ID로 등록됐지만 서버에 없으면 member는 null입니다. 들어갈 수 없으면 false.
 */
export async function access(cfg: WebConfig, guild: Guild, userId: string): Promise<Access | false> {
    if (cfg.allowedGuilds.size && !cfg.allowedGuilds.has(guild.id)) return false;
    const member = await guild.members.fetch(userId).catch(() => null);
    if (cfg.adminIds.has(userId) && devGuildAllowed(guild.id)) return { member, level: 'admin' };
    if (!member) return false;
    return { member, level: levelOf(member) };
}

export async function memberGuilds(cfg: WebConfig, client: Client, userId: string) {
    const out: { guild: Guild; level: Level }[] = [];
    for (const g of allGuilds(client)) { const a = await access(cfg, g, userId); if (a !== false) out.push({ guild: g, level: a.level }); }
    return out;
}

/** 관리 작업별로 필요한 디스코드 권한이 있는지 확인합니다. 관리자 ID와 서버 주인은 통과합니다. */
export function hasPerm(cfg: WebConfig, member: GuildMember | null, userId: string, perm: bigint) {
    if (cfg.adminIds.has(userId) && (!member || devGuildAllowed(member.guild.id))) return true;
    if (!member) return false;
    return member.guild.ownerId === userId || member.permissions.has(perm);
}
