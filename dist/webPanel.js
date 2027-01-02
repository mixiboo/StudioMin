"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.actionBlocker = actionBlocker;
exports.createWebHandler = createWebHandler;
exports.startWebPanel = startWebPanel;
const settingWatch_1 = require("./utils/settingWatch");
const featureUsage_1 = require("./services/featureUsage");
const expressionPack_1 = require("./services/expressionPack");
const botPerms_1 = require("./utils/botPerms");
const node_http_1 = require("node:http");
const voteUnlock_1 = require("./services/voteUnlock");
const credits_1 = require("./utils/credits");
const node_crypto_1 = require("node:crypto");
const node_util_1 = require("node:util");
const node_zlib_1 = require("node:zlib");
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_url_1 = require("node:url");
const auth_1 = require("./web/auth");
const devGuild_1 = require("./services/devGuild");
const changelog_1 = require("./services/changelog");
const consent_1 = require("./services/consent");
const blocklist_1 = require("./services/blocklist");
const newDesign_1 = require("./services/newDesign");
const appeal_1 = require("./features/sanction/appeal");
const api_1 = require("./web/api");
const devView_1 = require("./web/devView");
const apiExtra_1 = require("./web/apiExtra");
const apiManageTpl_1 = require("./web/apiManageTpl");
const manageTemplates_1 = require("./services/manageTemplates");
const textFormats_1 = require("./services/textFormats");
const guides_1 = require("./services/guides");
const dashboardAccess_1 = require("./services/dashboardAccess");
const permCategories_1 = require("./services/permCategories");
const permRoleGuard_1 = require("./services/permRoleGuard");
const live_1 = require("./web/live");
const liveSync_1 = require("./services/liveSync");
const bots_1 = require("./bots");
const maintenance_1 = require("./services/maintenance");
let appealCache, privacyCache, termsCache;
const appealPage = () => (appealCache ?? (appealCache = node_fs_1.default.readFileSync(node_path_1.default.join(__dirname, '..', 'public', 'appeal.html'), 'utf8')));
const privacyPage = () => (privacyCache ?? (privacyCache = node_fs_1.default.readFileSync(node_path_1.default.join(__dirname, '..', 'public', 'privacy.html'), 'utf8')));
const termsPage = () => (termsCache ?? (termsCache = node_fs_1.default.readFileSync(node_path_1.default.join(__dirname, '..', 'public', 'terms.html'), 'utf8')));
const IMAGE_DIR = node_path_1.default.join(__dirname, '..', 'public', 'img');
const IMAGES = new Set(['banner-member.jpg', 'banner-manager.jpg', 'avatar-member.jpg', 'avatar-manager.jpg', 'char-member.webp', 'char-manager.webp', 'face-member.webp', 'face-manager.webp']);
const imageCache = new Map();
const ASSETS = {
    '/js/ask.js': 'text/javascript', '/js/consent.js': 'text/javascript', '/js/guide.js': 'text/javascript', '/js/hear.js': 'text/javascript', '/js/inquiry.js': 'text/javascript', '/js/health.js': 'text/javascript', '/js/safe.js': 'text/javascript', '/js/manage-template.js': 'text/javascript', '/js/message-format.js': 'text/javascript', '/js/dev-maint.js': 'text/javascript', '/js/cloud.js': 'text/javascript', '/js/votelock.js': 'text/javascript', '/js/pet-easy.js': 'text/javascript', '/js/join-panel.js': 'text/javascript',
    '/css/ask.css': 'text/css', '/css/votelock.css': 'text/css', '/css/consent.css': 'text/css', '/css/guide.css': 'text/css', '/css/hear.css': 'text/css', '/css/inquiry.css': 'text/css', '/css/health.css': 'text/css', '/css/manage-template.css': 'text/css', '/css/message-format.css': 'text/css', '/css/dev-maint.css': 'text/css', '/css/cloud.css': 'text/css', '/css/pet-easy.css': 'text/css',
    '/fonts/SUIT-Medium.woff2': 'font/woff2', '/fonts/SUIT-Bold.woff2': 'font/woff2', '/fonts/SUIT-ExtraBold.woff2': 'font/woff2', '/fonts/Jua.woff2': 'font/woff2',
    '/favicon.ico': 'image/x-icon', '/img/icon-32.png': 'image/png', '/img/icon-192.png': 'image/png', '/img/icon-512.png': 'image/png', '/img/apple-touch-icon.png': 'image/png', '/site.webmanifest': 'application/manifest+json',
};
for (const p of (0, expressionPack_1.packImages)())
    ASSETS[p] = 'image/png';
const assetCache = new Map();
function asset(p) {
    let a = assetCache.get(p);
    if (!a) {
        const body = node_fs_1.default.readFileSync(node_path_1.default.join(__dirname, '..', 'public', p));
        a = { body, tag: (0, node_crypto_1.createHash)('sha256').update(body).digest('hex').slice(0, 20) };
        assetCache.set(p, a);
    }
    return a;
}
const shrink = (0, node_util_1.promisify)(node_zlib_1.brotliCompress);
const small = (a) => a.small ?? (a.small = shrink(a.body, { params: { [node_zlib_1.constants.BROTLI_PARAM_QUALITY]: 9, [node_zlib_1.constants.BROTLI_PARAM_SIZE_HINT]: a.body.length } }).catch(() => null));
async function sendAsset(req, res, p, type, cache) {
    const a = asset(p), text = /^(text\/|application\/manifest)/.test(type);
    const br = text && /\bbr\b(?!\s*;\s*q=0(?:\.0*)?(?:,|$))/.test(String(req.headers['accept-encoding'] ?? '')) ? await small(a) : null;
    const head = { 'Cache-Control': cache, ETag: `"${a.tag}${br ? '-br' : ''}"`, ...(text ? { Vary: 'Accept-Encoding' } : {}), ...SECURITY_HEADERS };
    if (String(req.headers['if-none-match'] ?? '').includes(`"${a.tag}`)) {
        res.writeHead(304, head);
        res.end();
        return;
    }
    res.writeHead(200, { 'Content-Type': text ? `${type}; charset=utf-8` : type, ...head, ...(br ? { 'Content-Encoding': 'br' } : {}) });
    res.end(br ?? a.body);
}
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
const BODY_MAX = 64000, BIG_BODY_MAX = 1400000;
async function readBody(req, max = BODY_MAX) {
    return new Promise((resolve, reject) => {
        let data = '';
        req.setEncoding('utf8');
        req.on('data', chunk => { data += chunk; if (data.length > max) {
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
                await sendAsset(req, res, 'admin.html', 'text/html', 'no-cache');
                return;
            }
            if (req.method === 'GET' && p.startsWith('/img/') && IMAGES.has(p.slice(5))) {
                const name = p.slice(5);
                let buf = imageCache.get(name);
                if (!buf) {
                    buf = node_fs_1.default.readFileSync(node_path_1.default.join(IMAGE_DIR, name));
                    imageCache.set(name, buf);
                }
                res.writeHead(200, { 'Content-Type': name.endsWith('.webp') ? 'image/webp' : 'image/jpeg', 'Cache-Control': 'public, max-age=86400', ...SECURITY_HEADERS });
                res.end(buf);
                return;
            }
            if (req.method === 'GET' && Object.prototype.hasOwnProperty.call(ASSETS, p)) {
                await sendAsset(req, res, p, ASSETS[p], p.startsWith('/fonts/') ? 'public, max-age=2592000' : 'no-cache');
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
            if (p === '/privacy' && req.method === 'GET') {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ...SECURITY_HEADERS });
                res.end(privacyPage());
                return;
            }
            if (p === '/terms' && req.method === 'GET') {
                res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ...SECURITY_HEADERS });
                res.end(termsPage());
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
            if (req.method === 'POST' && p === '/api/consent') {
                const b = await readBody(req);
                if (b.withdraw === true)
                    (0, consent_1.withdraw)(session.userId);
                else if (b.terms === true && b.privacy === true)
                    (0, consent_1.agree)(session.userId, 'dashboard');
                else {
                    json(res, 400, { error: '이용약관과 개인정보 처리방침에 모두 동의해 주세요.' });
                    return;
                }
                json(res, 200, { ok: true, consent: (0, consent_1.agreed)(session.userId) });
                return;
            }
            if (!(0, consent_1.agreed)(session.userId)) {
                if (req.method === 'GET' && p === '/api/me') {
                    json(res, 200, { consent: false, user: { id: session.userId, name: session.username }, guilds: [] });
                    return;
                }
                json(res, 403, { error: '약관을 읽고 동의해야 쓸 수 있어요.', consent: true });
                return;
            }
            const blocked = (0, blocklist_1.userBlock)(session.userId);
            if (blocked) {
                json(res, 403, { error: (0, blocklist_1.blockedText)(blocked).replace(/`/g, ''), blocked: true });
                return;
            }
            if (req.method === 'GET' && p === '/api/me') {
                const guilds = await (0, auth_1.memberGuilds)(cfg, client, session.userId);
                const dev = cfg.developerIds.has(session.userId), asUser = dev && (0, devView_1.viewingAsUser)(session.userId);
                json(res, 200, { consent: true, user: { id: session.userId, name: session.username, avatar: session.avatar ? `https://cdn.discordapp.com/avatars/${session.userId}/${session.avatar}.png?size=64` : null }, guilds: guilds.map(g => ({ ...(0, api_1.guildSummary)(g.guild), level: asUser ? 'user' : g.level, bots: (0, bots_1.guildBots)(g.guild.id) })), bots: (0, bots_1.botsInfo)(), maintenance: (0, maintenance_1.publicMaintenanceState)(), votes: (0, voteUnlock_1.publicVotes)(), developer: dev, viewAsUser: asUser, ready: client.isReady(), changelog: changelog_1.CHANGELOG, ...(dev ? { design: (0, newDesign_1.newDesign)() } : {}) });
                return;
            }
            const big = p === '/api/action' && url.searchParams.get('big') === '1';
            const body = req.method === 'POST' ? await readBody(req, big ? BIG_BODY_MAX : BODY_MAX) : {};
            if (big && !apiManageTpl_1.bigManageTplActions.includes(String(body.action || ''))) {
                json(res, 413, { error: '요청이 너무 커요.' });
                return;
            }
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
            const devHere = isDev && !asUser && (0, devGuild_1.devGuildAllowed)(guild.id);
            if (req.method === 'GET' && p === '/api/guild') {
                const live = { boot: liveSync_1.LIVE_BOOT, rev: (0, liveSync_1.liveRev)(guild.id) };
                json(res, 200, { ...(await (0, api_1.stateFor)(guild, session.userId, level, member, !asUser)), bots: (0, bots_1.guildBots)(guild.id), votes: { member: (0, voteUnlock_1.voteState)('member', guild.id, session.userId), manager: (0, voteUnlock_1.voteState)('manager', guild.id, session.userId) }, live, ...(isDev ? { devHere } : {}) });
                return;
            }
            if (req.method === 'GET' && p === '/api/live') {
                const canOf = (g, m, lv, view) => JSON.stringify((0, dashboardAccess_1.manageMap)(g.id, m, lv, !view));
                const ok = (0, live_1.openLive)(req, res, SECURITY_HEADERS, {
                    guildId: guild.id, userId: session.userId, level, can: canOf(guild, member, level, asUser),
                    alive: () => (0, auth_1.sessionOf)(req) === session && (0, consent_1.active)(session.userId),
                    check: async () => {
                        const g = (0, bots_1.guildFor)('member', guild.id, client);
                        if ((0, auth_1.sessionOf)(req) !== session || !(0, consent_1.active)(session.userId) || !g)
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
            if (req.method === 'GET' && p === '/api/guides') {
                const can = (0, dashboardAccess_1.manageMap)(guild.id, member, level, !asUser), who = { level, can: (c) => !!can[c], developer: isDev && !asUser };
                const list = (0, guides_1.guidesFor)(who).map(g => ({ id: g.id, group: g.group, emoji: g.emoji, label: g.label, what: g.what, steps: (0, guides_1.stepsFor)(g, who), tips: g.tips, faq: g.faq, command: (0, guides_1.commandFor)(g, who) }));
                json(res, 200, { level, guides: list, start: (0, guides_1.startFor)(who), about: { developer: credits_1.DEVELOPER, support: credits_1.SUPPORT_URL, repo: credits_1.REPO_URL, source: credits_1.OPEN_SOURCE } });
                return;
            }
            if (req.method === 'GET' && p === '/api/formats') {
                json(res, 200, { groups: textFormats_1.FORMAT_GROUPS, formats: textFormats_1.FORMATS });
                return;
            }
            if (req.method === 'GET' && p === '/api/members') {
                if (level === 'user' && (asUser || (!devHere && !(0, dashboardAccess_1.hasAnyGrant)(member)))) {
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
                    if (api_1.devGuildOnlyActions.has(name) && !devHere) {
                        json(res, 403, { error: devGuild_1.DEV_GUILD_ONLY });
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
                    const maintPart = maintTarget ? (0, maintenance_1.partForAction)(name) : undefined;
                    if (maintTarget && (0, maintenance_1.isFeatureBlocked)(maintTarget.role, maintTarget.feature, { userId: session.userId, isDeveloper: isDev && !asUser, guildId: guild.id, part: maintPart })) {
                        json(res, 503, { error: (0, maintenance_1.maintenancePlainMessage)(maintTarget.role, Date.now(), maintTarget.feature, { guildId: guild.id, part: maintPart }), maintenance: true });
                        return;
                    }
                }
                const perk = (0, voteUnlock_1.perkForAction)(name, body) ?? (name === 'me.tts.set' ? (0, voteUnlock_1.voicePerk)(guild.id, session.userId, body) : null);
                if (perk && !(0, voteUnlock_1.perkOpen)(perk, guild.id, session.userId)) {
                    json(res, 403, { error: (0, voteUnlock_1.lockedText)(perk), vote: voteUnlock_1.PERKS[perk].bot });
                    return;
                }
                const result = await (0, settingWatch_1.asDoer)(session.userId, true, async () => fn({ cfg, client: guild.client, guild, member, userId: session.userId, level, b: body }));
                if (!asUser)
                    (0, featureUsage_1.countUse)(guild.id, (0, featureUsage_1.usageForAction)(name), session.userId);
                if (!name.endsWith('.info') && !name.startsWith('me.') && !name.startsWith('confess.me.') && name !== 'dev.user' && name !== 'dev.members' && name !== 'dev.viewas' && name !== 'dev.health.check')
                    console.log(`[웹 패널] ${session.username}(${session.userId}) ${guild.name}: ${name}`);
                json(res, 200, { ok: true, result: result ?? null });
                return;
            }
            json(res, 404, { error: '페이지를 찾을 수 없어요.' });
        }
        catch (error) {
            if (error instanceof api_1.WebError || error instanceof apiExtra_1.ExtraError || error instanceof manageTemplates_1.TplError) {
                json(res, error.status, { error: error.message });
                return;
            }
            const msg = error instanceof Error ? error.message : '';
            const discord = error?.code;
            if (msg && !discord && /[가-힣]/.test(msg)) {
                json(res, 400, { error: msg });
                return;
            }
            json(res, 500, { error: (0, botPerms_1.whyFailed)(error, '요청을 처리하지 못했어요.') });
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
