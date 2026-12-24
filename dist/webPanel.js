"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.actionBlocker = actionBlocker;
exports.createWebHandler = createWebHandler;
exports.startWebPanel = startWebPanel;
const node_http_1 = require("node:http");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const auth_1 = require("./web/auth");
const changelog_1 = require("./services/changelog");
const appeal_1 = require("./features/sanction/appeal");
const api_1 = require("./web/api");
const devView_1 = require("./web/devView");
const apiExtra_1 = require("./web/apiExtra");
const dashboardAccess_1 = require("./services/dashboardAccess");
const permCategories_1 = require("./services/permCategories");
const permRoleGuard_1 = require("./services/permRoleGuard");
const live_1 = require("./web/live");
const liveSync_1 = require("./services/liveSync");
const bots_1 = require("./bots");
const maintenance_1 = require("./services/maintenance");
const PAGE_FILE = node_path_1.default.join(__dirname, '..', 'public', 'admin.html');
let pageCache, appealCache;
const page = () => (pageCache ?? (pageCache = node_fs_1.default.readFileSync(PAGE_FILE, 'utf8')));
const appealPage = () => (appealCache ?? (appealCache = node_fs_1.default.readFileSync(node_path_1.default.join(__dirname, '..', 'public', 'appeal.html'), 'utf8')));
const IMAGE_DIR = node_path_1.default.join(__dirname, '..', 'public', 'img');
const IMAGES = new Set(['banner-member.jpg', 'banner-manager.jpg', 'avatar-member.jpg', 'avatar-manager.jpg']);
const imageCache = new Map();
const SECURITY_HEADERS = {
    'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://cdn.discordapp.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
function json(res, status, body) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
    res.end(JSON.stringify(body));
}
function redirect(res, location, cookies = []) {
    res.writeHead(302, { Location: location, 'Cache-Control': 'no-store', ...(cookies.length ? { 'Set-Cookie': cookies } : {}) });
    res.end();
}
async function readBody(req) {
    return new Promise((resolve, reject) => {
        let data = '';
        req.on('data', chunk => { data += chunk; if (data.length > 64000) {
            reject(new api_1.WebError('요청이 너무 커요.', 413));
            req.destroy();
        } });
        req.on('end', () => { try {
            const v = data ? JSON.parse(data) : {};
            resolve(v && typeof v === 'object' ? v : {});
        }
        catch {
            reject(new api_1.WebError('잘못된 요청이에요.'));
        } });
        req.on('error', reject);
    });
}
const ADMIN_ONLY = (name) => name.startsWith('access.') || name === 'confess.author';
function actionBlocker(name, level, guildId, member) {
    const base = api_1.actionLevel[name] || 'manager';
    if (level === 'admin' || base === 'user')
        return null;
    const cats = ADMIN_ONLY(name) ? null : (0, permCategories_1.categoriesForAction)(name);
    if (!cats)
        return dashboardAccess_1.LEVEL_RANK[level] >= dashboardAccess_1.LEVEL_RANK[base] ? null : base === 'admin' ? '이 작업은 어드민(서버 주인·관리자 권한)만 할 수 있어요.' : '서버 설정은 매니저 이상만 바꿀 수 있어요.';
    if (cats.some(c => (0, dashboardAccess_1.canManage)(member, c, level) || dashboardAccess_1.LEVEL_RANK[level] >= dashboardAccess_1.LEVEL_RANK[(0, dashboardAccess_1.minLevel)(guildId, c)]))
        return null;
    const c = (0, permCategories_1.permCategory)(cats[0]);
    return (0, dashboardAccess_1.minLevel)(guildId, c.id) === 'admin' ? `'${c.label}' 기능은 어드민이나 맡은 사람만 바꿀 수 있어요.` : `'${c.label}' 기능을 맡은 사람이나 매니저 이상만 바꿀 수 있어요.`;
}
function createWebHandler(client, cfg) {
    const publicOrigin = new node_url_1.URL(cfg.publicUrl).origin;
    return async (req, res) => {
        try {
            const url = new node_url_1.URL(req.url || '/', cfg.publicUrl);
            const p = url.pathname;
            if (req.method === 'GET' && p === '/healthz') {
                json(res, 200, { ok: true, ready: client.isReady(), manager: (0, bots_1.managerClient)() ? !!(0, bots_1.managerClient)()?.isReady() : null });
                return;
            }
            if (req.method === 'GET' && (p === '/' || p === '/admin' || p === '/admin/' || p === '/settings')) {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
                res.end(page());
                return;
            }
            if (req.method === 'GET' && p.startsWith('/img/') && IMAGES.has(p.slice(5))) {
                const name = p.slice(5);
                let buf = imageCache.get(name);
                if (!buf) {
                    buf = node_fs_1.default.readFileSync(node_path_1.default.join(IMAGE_DIR, name));
                    imageCache.set(name, buf);
                }
                res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400', ...SECURITY_HEADERS });
                res.end(buf);
                return;
            }
            if (req.method === 'GET' && p === '/auth/login') {
                const r = (0, auth_1.loginRedirect)(cfg);
                redirect(res, r.location, [r.cookie]);
                return;
            }
            if (req.method === 'GET' && p === '/auth/callback') {
                const clear = (0, auth_1.setCookie)(cfg, 'studio_oauth', '', 0);
                try {
                    const sid = await (0, auth_1.finishLogin)(cfg, client, req, url);
                    redirect(res, '/admin', [clear, (0, auth_1.setCookie)(cfg, 'studio_session', sid, auth_1.SESSION_SECONDS)]);
                }
                catch (e) {
                    const code = e instanceof Error && ['cancelled', 'state', 'token', 'forbidden'].includes(e.message) ? e.message : 'error';
                    if (code === 'error')
                        console.error('[웹 패널] 로그인 오류:', e);
                    redirect(res, `/admin?error=${code}`, [clear]);
                }
                return;
            }
            if (req.method === 'POST') {
                if (req.headers.origin && req.headers.origin !== publicOrigin) {
                    json(res, 403, { error: '허용되지 않은 요청 출처예요.' });
                    return;
                }
                if (!String(req.headers['content-type'] || '').startsWith('application/json')) {
                    json(res, 415, { error: 'JSON 요청만 받아요.' });
                    return;
                }
            }
            if (req.method === 'POST' && p === '/auth/logout') {
                (0, auth_1.endSession)(req);
                res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Set-Cookie': (0, auth_1.setCookie)(cfg, 'studio_session', '', 0) });
                res.end('{"ok":true}');
                return;
            }
            if (p === '/appeal' && req.method === 'GET') {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
                res.end(appealPage());
                return;
            }
            if ((p === '/appeal/info' && req.method === 'GET') || (p === '/appeal/send' && req.method === 'POST')) {
                if ((0, auth_1.visitorLimited)(req)) {
                    json(res, 429, { error: '너무 자주 열었어요. 1분 뒤에 다시 해 주세요.' });
                    return;
                }
                const b = req.method === 'POST' ? await readBody(req) : null, r = b ? await (0, appeal_1.sendAppeal)(client, b.t, b.text) : (0, appeal_1.viewAppeal)(client, url.searchParams.get('t'));
                json(res, r ? 200 : 404, r ?? { error: '주소가 맞지 않아요. DM으로 받은 버튼을 다시 눌러 주세요.' });
                return;
            }
            if (!p.startsWith('/api/')) {
                json(res, 404, { error: '페이지를 찾을 수 없어요.' });
                return;
            }
            const session = (0, auth_1.sessionOf)(req);
            if (!session) {
                json(res, 401, { error: '로그인이 필요해요.' });
                return;
            }
            if (req.method === 'GET' && p === '/api/me') {
                const guilds = await (0, auth_1.memberGuilds)(cfg, client, session.userId);
                const dev = cfg.developerIds.has(session.userId), asUser = dev && (0, devView_1.viewingAsUser)(session.userId);
                json(res, 200, { user: { id: session.userId, name: session.username, avatar: session.avatar ? `https://cdn.discordapp.com/avatars/${session.userId}/${session.avatar}.png?size=64` : null }, guilds: guilds.map(g => ({ ...(0, api_1.guildSummary)(g.guild), level: asUser ? 'user' : g.level, bots: (0, bots_1.guildBots)(g.guild.id) })), bots: (0, bots_1.botsInfo)(), maintenance: (0, maintenance_1.publicMaintenanceState)(), developer: dev, viewAsUser: asUser, ready: client.isReady(), changelog: changelog_1.CHANGELOG });
                return;
            }
            const body = req.method === 'POST' ? await readBody(req) : {};
            const guildId = String(req.method === 'POST' ? body.guildId : url.searchParams.get('guildId') || '');
            const role = req.method === 'POST' && p === '/api/action' ? (0, bots_1.actionBot)(String(body.action || '')) : 'member';
            const guild = (0, bots_1.guildFor)(role, guildId, client);
            if (!guild) {
                json(res, 404, { error: '서버를 찾을 수 없어요.' });
                return;
            }
            const acc = await (0, auth_1.access)(cfg, guild, session.userId);
            if (acc === false) {
                json(res, 403, { error: '이 서버에 들어가 있지 않아요.' });
                return;
            }
            const { member } = acc;
            const isDev = cfg.developerIds.has(session.userId), asUser = isDev && (0, devView_1.viewingAsUser)(session.userId);
            const level = asUser ? 'user' : acc.level;
            if (req.method === 'GET' && p === '/api/guild') {
                const live = { boot: liveSync_1.LIVE_BOOT, rev: (0, liveSync_1.liveRev)(guild.id) };
                json(res, 200, { ...(await (0, api_1.stateFor)(guild, session.userId, level, member, !asUser)), bots: (0, bots_1.guildBots)(guild.id), live });
                return;
            }
            if (req.method === 'GET' && p === '/api/live') {
                const canOf = (g, m, lv, view) => JSON.stringify((0, dashboardAccess_1.manageMap)(g.id, m, lv, !view));
                const ok = (0, live_1.openLive)(req, res, SECURITY_HEADERS, {
                    guildId: guild.id, userId: session.userId, level, can: canOf(guild, member, level, asUser),
                    alive: () => (0, auth_1.sessionOf)(req) === session,
                    check: async () => {
                        const g = (0, bots_1.guildFor)('member', guild.id, client);
                        if ((0, auth_1.sessionOf)(req) !== session || !g)
                            return null;
                        const now = await (0, auth_1.access)(cfg, g, session.userId);
                        if (now === false)
                            return null;
                        const view = isDev && (0, devView_1.viewingAsUser)(session.userId), lv = view ? 'user' : now.level;
                        return { guild: g, level: lv, can: canOf(g, now.member, lv, view) };
                    },
                });
                if (!ok)
                    json(res, 429, { error: '열려 있는 대시보드가 너무 많아요.' });
                return;
            }
            if (req.method === 'GET' && p === '/api/members') {
                if (level === 'user' && (asUser || (!isDev && !(0, dashboardAccess_1.hasAnyGrant)(member)))) {
                    json(res, 403, { error: '서버 설정은 매니저 이상만 볼 수 있어요.' });
                    return;
                }
                json(res, 200, { members: await (0, api_1.searchMembers)(guild, String(url.searchParams.get('q') || '')) });
                return;
            }
            if (req.method === 'POST' && p === '/api/action') {
                const name = String(body.action || '');
                if ((0, auth_1.rateLimited)(session, name.endsWith('.info'))) {
                    json(res, 429, { error: '요청이 너무 많아요. 잠시 뒤 다시 해주세요.' });
                    return;
                }
                const fn = Object.prototype.hasOwnProperty.call(api_1.actions, name) ? api_1.actions[name] : undefined;
                if (!fn) {
                    json(res, 400, { error: '알 수 없는 작업이에요.' });
                    return;
                }
                if (api_1.developerActions.has(name)) {
                    if (!isDev) {
                        json(res, 403, { error: '개발자 계정만 쓸 수 있어요.' });
                        return;
                    }
                    if (asUser && name !== 'dev.viewas') {
                        json(res, 403, { error: '일반 유저 시점으로 보는 중이에요. 개발자 화면으로 돌아간 뒤 해 주세요.' });
                        return;
                    }
                }
                else {
                    const why = actionBlocker(name, level, guild.id, asUser ? null : member);
                    if (why) {
                        json(res, 403, { error: why });
                        return;
                    }
                    if (level === 'user' && !asUser && member && (api_1.actionLevel[name] || 'manager') !== 'user') {
                        const bad = (0, permRoleGuard_1.webRoleBlocker)(guild, name, body, member);
                        if (bad) {
                            json(res, 403, { error: bad });
                            return;
                        }
                    }
                    const maintTarget = (0, maintenance_1.featureForAction)(name);
                    if (maintTarget && (0, maintenance_1.isFeatureBlocked)(maintTarget.role, maintTarget.feature, { userId: session.userId, isDeveloper: isDev && !asUser })) {
                        json(res, 503, { error: (0, maintenance_1.maintenancePlainMessage)(maintTarget.role), maintenance: true });
                        return;
                    }
                }
                const result = await fn({ cfg, client: guild.client, guild, member, userId: session.userId, level, b: body });
                if (!name.endsWith('.info') && !name.startsWith('me.') && !name.startsWith('confess.me.') && name !== 'dev.user' && name !== 'dev.members' && name !== 'dev.viewas')
                    console.log(`[웹 패널] ${session.username}(${session.userId}) ${guild.name}: ${name}`);
                json(res, 200, { ok: true, result: result ?? null });
                return;
            }
            json(res, 404, { error: '페이지를 찾을 수 없어요.' });
        }
        catch (error) {
            if (error instanceof api_1.WebError || error instanceof apiExtra_1.ExtraError) {
                json(res, error.status, { error: error.message });
                return;
            }
            const msg = error instanceof Error ? error.message : '';
            const discord = error?.code;
            if (msg && !discord && /[가-힣]/.test(msg)) {
                json(res, 400, { error: msg });
                return;
            }
            console.error('[웹 패널] 오류:', error);
            json(res, 500, { error: discord === 50013 ? '봇 권한이 부족해요. 디스코드에서 봇 역할 권한과 순서를 확인해주세요.' : '요청을 처리하지 못했어요.' });
        }
    };
}
function startWebPanel(client) {
    const cfg = (0, auth_1.webConfig)();
    if (typeof cfg === 'string') {
        console.warn(`⚠️ ${cfg}`);
        return;
    }
    if (process.env.ADMIN_PASSWORD)
        console.warn('ℹ️ ADMIN_PASSWORD는 더 이상 쓰지 않아요. 웹 패널은 디스코드 로그인으로 들어갑니다.');
    const port = Number.parseInt(process.env.WEB_PORT || process.env.PORT || '3000', 10) || 3000;
    const host = process.env.WEB_HOST || '127.0.0.1';
    const server = (0, node_http_1.createServer)(createWebHandler(client, cfg));
    server.headersTimeout = 15000;
    server.requestTimeout = 30000;
    server.on('error', e => console.error('[웹 패널] 서버를 시작하지 못했어요:', e.message));
    server.listen(port, host, () => console.log(`🌐 웹 관리 패널: ${cfg.publicUrl}/admin (내부 ${host}:${port})`));
    return server;
}
