"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SESSION_SECONDS = exports.devGuildAllowed = void 0;
exports.webConfig = webConfig;
exports.cookie = cookie;
exports.setCookie = setCookie;
exports.sessionOf = sessionOf;
exports.endSession = endSession;
exports.rateLimited = rateLimited;
exports.visitorLimited = visitorLimited;
exports.loginRedirect = loginRedirect;
exports.finishLogin = finishLogin;
exports.access = access;
exports.memberGuilds = memberGuilds;
exports.hasPerm = hasPerm;
const bots_1 = require("../bots");
const node_crypto_1 = require("node:crypto");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const dashboardAccess_1 = require("../services/dashboardAccess");
const devGuild_1 = require("../services/devGuild");
Object.defineProperty(exports, "devGuildAllowed", { enumerable: true, get: function () { return devGuild_1.devGuildAllowed; } });
const list = (v) => new Set((v || '').split(/[\s,]+/).map(s => s.trim()).filter(s => /^\d{5,25}$/.test(s)));
function webConfig(env = process.env) {
    const clientId = env.DISCORD_CLIENT_ID?.trim(), clientSecret = env.DISCORD_CLIENT_SECRET?.trim(), raw = env.PUBLIC_DASHBOARD_URL?.trim();
    if (!clientId || !clientSecret || !raw)
        return 'DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, PUBLIC_DASHBOARD_URL이 모두 있어야 웹 관리 패널을 시작합니다.';
    let url;
    try {
        url = new URL(raw);
    }
    catch {
        return 'PUBLIC_DASHBOARD_URL 형식이 잘못되었습니다.';
    }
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
const SESSION_MS = 7 * 86400000;
const sessionFile = () => node_path_1.default.resolve(process.env.WEB_SESSIONS_FILE || 'data/web-sessions.json');
const hash = (t) => (0, node_crypto_1.createHash)('sha256').update(t).digest('hex');
const sessions = new Map();
try {
    const f = sessionFile();
    if (node_fs_1.default.existsSync(f))
        for (const [k, v] of Object.entries(JSON.parse(node_fs_1.default.readFileSync(f, 'utf8'))))
            if (v && v.expires > Date.now())
                sessions.set(k, { ...v, actions: [] });
}
catch {
    console.warn('[웹 패널] 저장된 로그인 세션을 읽지 못해 새로 시작해요.');
}
let saveTimer;
function saveSessions() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
        try {
            const f = sessionFile();
            node_fs_1.default.mkdirSync(node_path_1.default.dirname(f), { recursive: true });
            const out = {};
            for (const [k, v] of sessions)
                out[k] = { userId: v.userId, username: v.username, avatar: v.avatar, expires: v.expires };
            node_fs_1.default.writeFileSync(f + '.tmp', JSON.stringify(out), { mode: 0o600 });
            node_fs_1.default.renameSync(f + '.tmp', f);
        }
        catch {
            console.error('[웹 패널] 로그인 세션 저장 실패');
        }
    }, 200);
    saveTimer.unref?.();
}
const states = new Map();
function cookie(req, name) {
    for (const part of (req.headers.cookie || '').split(';')) {
        const [k, ...v] = part.trim().split('=');
        if (k === name)
            return v.join('=');
    }
    return undefined;
}
function setCookie(cfg, name, value, maxAge) {
    return `${name}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${cfg.secure ? '; Secure' : ''}`;
}
function prune() {
    const now = Date.now();
    for (const [k, s] of sessions)
        if (s.expires < now)
            sessions.delete(k);
    for (const [k, t] of states)
        if (t < now)
            states.delete(k);
}
function sessionOf(req) {
    const token = cookie(req, 'studio_session');
    if (!token)
        return undefined;
    const key = hash(token), s = sessions.get(key);
    if (!s || s.expires < Date.now()) {
        if (sessions.delete(key))
            saveSessions();
        return undefined;
    }
    return s;
}
function endSession(req) { const t = cookie(req, 'studio_session'); if (t && sessions.delete(hash(t)))
    saveSessions(); }
const reads = new WeakMap();
function rateLimited(s, read = false) {
    const now = Date.now();
    if (read) {
        const l = (reads.get(s) || []).filter(t => now - t < 60000);
        reads.set(s, l);
        if (l.length >= 180)
            return true;
        l.push(now);
        return false;
    }
    s.actions = s.actions.filter(t => now - t < 60000);
    if (s.actions.length >= 60)
        return true;
    s.actions.push(now);
    return false;
}
const visits = new Map();
function visitorLimited(req) {
    const near = req.socket.remoteAddress ?? '', proxy = near === '::1' || /^(::ffff:)?127\./.test(near), far = String(req.headers['x-forwarded-for'] ?? '').split(',').pop().trim();
    const from = proxy && far ? far.slice(0, 64) : near, now = Date.now(), list = (visits.get(from) ?? []).filter(t => now - t < 60000);
    if (list.length >= 40)
        return true;
    if (visits.size > 5000)
        visits.clear();
    list.push(now);
    visits.set(from, list);
    return false;
}
function loginRedirect(cfg) {
    prune();
    if (states.size > 500)
        states.clear();
    const state = (0, node_crypto_1.randomBytes)(16).toString('hex');
    states.set(state, Date.now() + 600000);
    const q = new URLSearchParams({ client_id: cfg.clientId, response_type: 'code', redirect_uri: cfg.redirectUri, scope: 'identify', state, prompt: 'none' });
    return { location: `${cfg.authorizeUrl}?${q}`, cookie: setCookie(cfg, 'studio_oauth', state, 600) };
}
async function finishLogin(cfg, client, req, url) {
    const state = url.searchParams.get('state') || '', code = url.searchParams.get('code');
    if (url.searchParams.get('error'))
        throw new Error('cancelled');
    const expected = cookie(req, 'studio_oauth');
    if (!code || !state || state !== expected || !states.has(state))
        throw new Error('state');
    states.delete(state);
    const tokenRes = await fetch(`${cfg.apiBase}/oauth2/token`, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret, grant_type: 'authorization_code', code, redirect_uri: cfg.redirectUri }),
        signal: AbortSignal.timeout(10000),
    });
    if (!tokenRes.ok)
        throw new Error('token');
    const token = await tokenRes.json();
    if (!token.access_token)
        throw new Error('token');
    const meRes = await fetch(`${cfg.apiBase}/users/@me`, { headers: { Authorization: `Bearer ${token.access_token}` }, signal: AbortSignal.timeout(10000) });
    if (!meRes.ok)
        throw new Error('token');
    const me = await meRes.json();
    if (!me.id || !/^\d+$/.test(me.id))
        throw new Error('token');
    if (!(await memberGuilds(cfg, client, me.id)).length)
        throw new Error('forbidden');
    prune();
    if (sessions.size >= 2000)
        sessions.delete(sessions.keys().next().value);
    const sid = (0, node_crypto_1.randomBytes)(32).toString('hex');
    sessions.set(hash(sid), { userId: me.id, username: me.global_name || me.username || me.id, avatar: me.avatar || undefined, expires: Date.now() + SESSION_MS, actions: [] });
    saveSessions();
    console.log(`[웹 패널] 로그인: ${me.username || me.id} (${me.id})`);
    return sid;
}
exports.SESSION_SECONDS = SESSION_MS / 1000;
async function access(cfg, guild, userId) {
    if (cfg.allowedGuilds.size && !cfg.allowedGuilds.has(guild.id))
        return false;
    const member = await guild.members.fetch(userId).catch(() => null);
    if (cfg.adminIds.has(userId) && (0, devGuild_1.devGuildAllowed)(guild.id))
        return { member, level: 'admin' };
    if (!member)
        return false;
    return { member, level: (0, dashboardAccess_1.levelOf)(member) };
}
async function memberGuilds(cfg, client, userId) {
    const out = [];
    for (const g of (0, bots_1.allGuilds)(client)) {
        const a = await access(cfg, g, userId);
        if (a !== false)
            out.push({ guild: g, level: a.level });
    }
    return out;
}
function hasPerm(cfg, member, userId, perm) {
    if (cfg.adminIds.has(userId) && (!member || (0, devGuild_1.devGuildAllowed)(member.guild.id)))
        return true;
    if (!member)
        return false;
    return member.guild.ownerId === userId || member.permissions.has(perm);
}
