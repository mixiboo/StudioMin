import { asDoer } from './utils/settingWatch';
import { countUse, usageForAction } from './services/featureUsage';
import { packImages } from './services/expressionPack';
import { whyFailed } from './utils/botPerms';
import { createServer, IncomingMessage, ServerResponse } from 'node:http';
import { PERKS, lockedText, perkForAction, voicePerk, perkOpen, publicVotes, voteState } from './services/voteUnlock';
import { DEVELOPER, OPEN_SOURCE, REPO_URL, SUPPORT_URL } from './utils/credits';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { brotliCompress, constants as zlib } from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';
import { URL } from 'node:url';
import type { Client, GuildMember } from 'discord.js';
import { access, endSession, finishLogin, loginRedirect, memberGuilds, rateLimited, SESSION_SECONDS, sessionOf, setCookie, visitorLimited, webConfig, type WebConfig } from './web/auth';
import { DEV_GUILD_ONLY, devGuildAllowed } from './services/devGuild';
import { CHANGELOG } from './services/changelog';
import { active, agree, agreed, withdraw } from './services/consent';
import { blockedText, userBlock } from './services/blocklist';
import { newDesign } from './services/newDesign';
import { sendAppeal, viewAppeal } from './features/sanction/appeal';
import { actionLevel, actions, developerActions, devGuildOnlyActions, guildSummary, searchMembers, stateFor, WebError } from './web/api';
import { viewingAsUser } from './web/devView';
import { ExtraError } from './web/apiExtra';
import { bigManageTplActions } from './web/apiManageTpl';
import { TplError } from './services/manageTemplates';
import { FORMATS, FORMAT_GROUPS } from './services/textFormats';
import { commandFor, guidesFor, startFor, stepsFor } from './services/guides';
import { LEVEL_RANK, canManage, hasAnyGrant, manageMap, minLevel, type Level } from './services/dashboardAccess';
import { categoriesForAction, permCategory } from './services/permCategories';
import { webRoleBlocker } from './services/permRoleGuard';
import { openLive } from './web/live';
import { LIVE_BOOT, liveRev } from './services/liveSync';
import { actionBot, botsInfo, guildBots, guildFor, managerClient } from './bots';
import { featureForAction, isFeatureBlocked, maintenancePlainMessage, partForAction, publicMaintenanceState } from './services/maintenance';

// 디스코드 로그인으로 들어가는 웹 관리 패널. 봇과 같은 프로세스에서 돌아서 설정이 항상 같습니다.

let appealCache: string | undefined, privacyCache: string | undefined, termsCache: string | undefined;
// 제재받은 사람이 로그인 없이 여는 이의 제기 페이지
const appealPage = () => (appealCache ??= fs.readFileSync(path.join(__dirname, '..', 'public', 'appeal.html'), 'utf8'));
// 누구나 볼 수 있는 개인정보 처리방침·이용약관 페이지
const privacyPage = () => (privacyCache ??= fs.readFileSync(path.join(__dirname, '..', 'public', 'privacy.html'), 'utf8'));
const termsPage = () => (termsCache ??= fs.readFileSync(path.join(__dirname, '..', 'public', 'terms.html'), 'utf8'));
// 대시보드 위쪽 캐릭터 배너 그림. 정해 둔 파일만 내보내요.
const IMAGE_DIR = path.join(__dirname, '..', 'public', 'img');
const IMAGES = new Set(['banner-member.jpg', 'banner-manager.jpg', 'avatar-member.jpg', 'avatar-manager.jpg', 'char-member.webp', 'char-manager.webp', 'face-member.webp', 'face-manager.webp']);
const imageCache = new Map<string, Buffer>();
// admin.html에서 나눠 둔 화면 파일(새 화면, 가이드, 관리 템플릿)과 글꼴. 정해 둔 파일만 내보내요. 바뀌면 바로 새 파일을 받게 ETag로 확인해요.
const ASSETS: Record<string, string> = {
    '/js/ask.js': 'text/javascript', '/js/consent.js': 'text/javascript', '/js/guide.js': 'text/javascript', '/js/hear.js': 'text/javascript', '/js/inquiry.js': 'text/javascript', '/js/health.js': 'text/javascript', '/js/safe.js': 'text/javascript', '/js/manage-template.js': 'text/javascript', '/js/message-format.js': 'text/javascript', '/js/dev-maint.js': 'text/javascript', '/js/cloud.js': 'text/javascript', '/js/votelock.js': 'text/javascript', '/js/pet-easy.js': 'text/javascript', '/js/join-panel.js': 'text/javascript',
    '/css/ask.css': 'text/css', '/css/votelock.css': 'text/css', '/css/consent.css': 'text/css', '/css/guide.css': 'text/css', '/css/hear.css': 'text/css', '/css/inquiry.css': 'text/css', '/css/health.css': 'text/css', '/css/manage-template.css': 'text/css', '/css/message-format.css': 'text/css', '/css/dev-maint.css': 'text/css', '/css/cloud.css': 'text/css', '/css/pet-easy.css': 'text/css',
    '/fonts/SUIT-Medium.woff2': 'font/woff2', '/fonts/SUIT-Bold.woff2': 'font/woff2', '/fonts/SUIT-ExtraBold.woff2': 'font/woff2', '/fonts/Jua.woff2': 'font/woff2',
    // 사이트 아이콘: 브라우저 탭, 즐겨찾기, 휴대폰 홈 화면
    '/favicon.ico': 'image/x-icon', '/img/icon-32.png': 'image/png', '/img/icon-192.png': 'image/png', '/img/icon-512.png': 'image/png', '/img/apple-touch-icon.png': 'image/png', '/site.webmanifest': 'application/manifest+json',
};
for (const p of packImages()) ASSETS[p] = 'image/png'; // 이모지·스티커 묶음 그림
interface Asset { body: Buffer; tag: string; small?: Promise<Buffer | null> }
const assetCache = new Map<string, Asset>();
function asset(p: string) {
    let a = assetCache.get(p);
    if (!a) { const body = fs.readFileSync(path.join(__dirname, '..', 'public', p)); a = { body, tag: createHash('sha256').update(body).digest('hex').slice(0, 20) }; assetCache.set(p, a); }
    return a;
}
// 화면 파일은 처음 한 번만 작게 줄여서 기억해요. 누가 열 때마다 서버가 다시 줄이지 않아도 돼요.
const shrink = promisify(brotliCompress);
const small = (a: Asset) => a.small ??= shrink(a.body, { params: { [zlib.BROTLI_PARAM_QUALITY]: 9, [zlib.BROTLI_PARAM_SIZE_HINT]: a.body.length } }).catch(() => null);
/** 정해 둔 파일을 보내요. 브라우저가 이미 같은 파일을 갖고 있으면 내용은 보내지 않아요. */
async function sendAsset(req: IncomingMessage, res: ServerResponse, p: string, type: string, cache: string) {
    const a = asset(p), text = /^(text\/|application\/manifest)/.test(type);
    const br = text && /\bbr\b(?!\s*;\s*q=0(?:\.0*)?(?:,|$))/.test(String(req.headers['accept-encoding'] ?? '')) ? await small(a) : null;
    const head = { 'Cache-Control': cache, ETag: `"${a.tag}${br ? '-br' : ''}"`, ...(text ? { Vary: 'Accept-Encoding' } : {}), ...SECURITY_HEADERS };
    // 앞에 있는 Caddy가 이름표 뒤에 -gzip을 붙이기도 해서, 앞부분만 견줘요.
    if (String(req.headers['if-none-match'] ?? '').includes(`"${a.tag}`)) { res.writeHead(304, head); res.end(); return; }
    res.writeHead(200, { 'Content-Type': text ? `${type}; charset=utf-8` : type, ...head, ...(br ? { 'Content-Encoding': 'br' } : {}) }); res.end(br ?? a.body);
}

const SECURITY_HEADERS = {
    'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://cdn.discordapp.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};

function json(res: ServerResponse, status: number, body: unknown) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
    res.end(JSON.stringify(body));
}
function redirect(res: ServerResponse, location: string, cookies: string[] = []) {
    res.writeHead(302, { Location: location, 'Cache-Control': 'no-store', ...(cookies.length ? { 'Set-Cookie': cookies } : {}) });
    res.end();
}
const BODY_MAX = 64_000, BIG_BODY_MAX = 1_400_000;
async function readBody(req: IncomingMessage, max = BODY_MAX): Promise<any> {
    return new Promise((resolve, reject) => {
        let data = '';
        req.setEncoding('utf8'); // 큰 요청이 나뉘어 와도 한글이 깨지지 않게 해요
        req.on('data', chunk => { data += chunk; if (data.length > max) { reject(new WebError('요청이 너무 커요.', 413)); req.destroy(); } });
        req.on('end', () => { try { const v = data ? JSON.parse(data) : {}; resolve(v && typeof v === 'object' ? v : {}); } catch { reject(new WebError('잘못된 요청이에요.')); } });
        req.on('error', reject);
    });
}

/** 권한 관리에서 맡길 수 없고 늘 어드민만 하는 작업 */
const ADMIN_ONLY = (name: string) => name.startsWith('access.') || name === 'confess.author';
/** 이 작업을 해도 되는지 봐요. 막아야 하면 이유를 돌려줘요. */
export function actionBlocker(name: string, level: Level, guildId: string, member: GuildMember | null): string | null {
    const base = actionLevel[name] || 'manager';
    if (level === 'admin' || base === 'user') return null;
    const cats = ADMIN_ONLY(name) ? null : categoriesForAction(name);
    if (!cats) return LEVEL_RANK[level] >= LEVEL_RANK[base] ? null : base === 'admin' ? '이 작업은 어드민(서버 주인·관리자 권한)만 할 수 있어요.' : '서버 설정은 매니저 이상만 바꿀 수 있어요.';
    if (cats.some(c => canManage(member, c, level) || LEVEL_RANK[level] >= LEVEL_RANK[minLevel(guildId, c)])) return null;
    const c = permCategory(cats[0])!;
    return minLevel(guildId, c.id) === 'admin' ? `'${c.label}' 기능은 어드민이나 맡은 사람만 바꿀 수 있어요.` : `'${c.label}' 기능을 맡은 사람이나 매니저 이상만 바꿀 수 있어요.`;
}

export function createWebHandler(client: Client, cfg: WebConfig) {
    const publicOrigin = new URL(cfg.publicUrl).origin;
    return async (req: IncomingMessage, res: ServerResponse) => {
        try {
            const url = new URL(req.url || '/', cfg.publicUrl);
            const p = url.pathname;
            if (req.method === 'GET' && p === '/healthz') { json(res, 200, { ok: true, ready: client.isReady(), manager: managerClient() ? !!managerClient()?.isReady() : null }); return; }
            if (req.method === 'GET' && (p === '/' || p === '/admin' || p === '/admin/' || p === '/settings')) {
                await sendAsset(req, res, 'admin.html', 'text/html', 'no-cache'); return;
            }
            if (req.method === 'GET' && p.startsWith('/img/') && IMAGES.has(p.slice(5))) {
                const name = p.slice(5);
                let buf = imageCache.get(name);
                if (!buf) { buf = fs.readFileSync(path.join(IMAGE_DIR, name)); imageCache.set(name, buf); }
                res.writeHead(200, { 'Content-Type': name.endsWith('.webp') ? 'image/webp' : 'image/jpeg', 'Cache-Control': 'public, max-age=86400', ...SECURITY_HEADERS });
                res.end(buf); return;
            }
            if (req.method === 'GET' && Object.prototype.hasOwnProperty.call(ASSETS, p)) {
                await sendAsset(req, res, p, ASSETS[p], p.startsWith('/fonts/') ? 'public, max-age=2592000' : 'no-cache'); return;
            }
            if (req.method === 'GET' && p === '/auth/login') { const r = loginRedirect(cfg); redirect(res, r.location, [r.cookie]); return; }
            if (req.method === 'GET' && p === '/auth/callback') {
                const clear = setCookie(cfg, 'studio_oauth', '', 0);
                try {
                    const sid = await finishLogin(cfg, client, req, url);
                    redirect(res, '/admin', [clear, setCookie(cfg, 'studio_session', sid, SESSION_SECONDS)]);
                } catch (e) {
                    const code = e instanceof Error && ['cancelled', 'state', 'token', 'forbidden'].includes(e.message) ? e.message : 'error';
                    if (code === 'error') console.error('[웹 패널] 로그인 오류:', e);
                    redirect(res, `/admin?error=${code}`, [clear]);
                }
                return;
            }
            if (req.method === 'POST') {
                // 다른 사이트에서 보낸 요청을 막습니다.
                if (req.headers.origin && req.headers.origin !== publicOrigin) { json(res, 403, { error: '허용되지 않은 요청 출처예요.' }); return; }
                if (!String(req.headers['content-type'] || '').startsWith('application/json')) { json(res, 415, { error: 'JSON 요청만 받아요.' }); return; }
            }
            if (req.method === 'POST' && p === '/auth/logout') {
                endSession(req);
                res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Set-Cookie': setCookie(cfg, 'studio_session', '', 0) });
                res.end('{"ok":true}'); return;
            }
            if (p === '/privacy' && req.method === 'GET') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ...SECURITY_HEADERS }); res.end(privacyPage()); return; }
            if (p === '/terms' && req.method === 'GET') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', ...SECURITY_HEADERS }); res.end(termsPage()); return; }
            if (p === '/appeal' && req.method === 'GET') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS }); res.end(appealPage()); return; }
            if ((p === '/appeal/info' && req.method === 'GET') || (p === '/appeal/send' && req.method === 'POST')) {
                if (visitorLimited(req)) { json(res, 429, { error: '너무 자주 열었어요. 1분 뒤에 다시 해 주세요.' }); return; }
                const b = req.method === 'POST' ? await readBody(req) : null, r = b ? await sendAppeal(client, b.t, b.text) : viewAppeal(client, url.searchParams.get('t'));
                json(res, r ? 200 : 404, r ?? { error: '주소가 맞지 않아요. DM으로 받은 버튼을 다시 눌러 주세요.' }); return;
            }
            if (!p.startsWith('/api/')) { json(res, 404, { error: '페이지를 찾을 수 없어요.' }); return; }

            const session = sessionOf(req);
            if (!session) { json(res, 401, { error: '로그인이 필요해요.' }); return; }

            // 이용약관과 처리방침에 동의하거나 취소해요. 두 가지에 모두 체크해야 동의로 봐요.
            if (req.method === 'POST' && p === '/api/consent') {
                const b = await readBody(req);
                if (b.withdraw === true) withdraw(session.userId);
                else if (b.terms === true && b.privacy === true) agree(session.userId, 'dashboard');
                else { json(res, 400, { error: '이용약관과 개인정보 처리방침에 모두 동의해 주세요.' }); return; }
                json(res, 200, { ok: true, consent: agreed(session.userId) }); return;
            }
            // 동의하기 전에는 이름만 알려 주고, 서버 정보와 작업은 모두 막아요.
            if (!agreed(session.userId)) {
                if (req.method === 'GET' && p === '/api/me') { json(res, 200, { consent: false, user: { id: session.userId, name: session.username }, guilds: [] }); return; }
                json(res, 403, { error: '약관을 읽고 동의해야 쓸 수 있어요.', consent: true }); return;
            }

            // 개발자가 이용을 막은 사람은 동의 취소만 할 수 있어요.
            const blocked = userBlock(session.userId);
            if (blocked) { json(res, 403, { error: blockedText(blocked).replace(/`/g, ''), blocked: true }); return; }

            if (req.method === 'GET' && p === '/api/me') {
                const guilds = await memberGuilds(cfg, client, session.userId);
                const dev = cfg.developerIds.has(session.userId), asUser = dev && viewingAsUser(session.userId);
                json(res, 200, { consent: true, user: { id: session.userId, name: session.username, avatar: session.avatar ? `https://cdn.discordapp.com/avatars/${session.userId}/${session.avatar}.png?size=64` : null }, guilds: guilds.map(g => ({ ...guildSummary(g.guild), level: asUser ? 'user' : g.level, bots: guildBots(g.guild.id) })), bots: botsInfo(), maintenance: publicMaintenanceState(), votes: publicVotes(), developer: dev, viewAsUser: asUser, ready: client.isReady(), changelog: CHANGELOG, ...(dev ? { design: newDesign() } : {}) });
                return;
            }

            // 그림과 긴 글을 보내는 작업만 ?big=1로 큰 요청을 받아요. 다른 작업 이름이면 아래에서 막아요.
            const big = p === '/api/action' && url.searchParams.get('big') === '1';
            const body = req.method === 'POST' ? await readBody(req, big ? BIG_BODY_MAX : BODY_MAX) : {};
            if (big && !bigManageTplActions.includes(String(body.action || ''))) { json(res, 413, { error: '요청이 너무 커요.' }); return; }
            const guildId = String(req.method === 'POST' ? body.guildId : url.searchParams.get('guildId') || '');
            // 작업을 맡은 봇 쪽 서버 정보로 처리해요(관리봇 기능은 관리봇이 메시지를 올려요).
            const role = req.method === 'POST' && p === '/api/action' ? actionBot(String(body.action || '')) : 'member';
            const guild = guildFor(role, guildId, client);
            if (!guild) { json(res, 404, { error: '서버를 찾을 수 없어요.' }); return; }
            const acc = await access(cfg, guild, session.userId);
            if (acc === false) { json(res, 403, { error: '이 서버에 들어가 있지 않아요.' }); return; }
            const { member } = acc;
            // 개발자가 '일반 유저 시점으로 보기'를 켜면 서버에서도 유저 등급으로 다뤄요(화면만 숨기는 게 아니에요).
            const isDev = cfg.developerIds.has(session.userId), asUser = isDev && viewingAsUser(session.userId);
            const level = asUser ? 'user' : acc.level;
            // 멤버 관리와 펫 조절 같은 개발자 기능은 테스트 서버에서만 열어요.
            const devHere = isDev && !asUser && devGuildAllowed(guild.id);

            if (req.method === 'GET' && p === '/api/guild') {
                // 번호는 정보를 모으기 전에 적어 둬요. 모으는 사이에 바뀌면 화면이 한 번 더 불러와요.
                const live = { boot: LIVE_BOOT, rev: liveRev(guild.id) };
                json(res, 200, { ...(await stateFor(guild, session.userId, level, member, !asUser)), bots: guildBots(guild.id), votes: { member: voteState('member', guild.id, session.userId), manager: voteState('manager', guild.id, session.userId) }, live, ...(isDev ? { devHere } : {}) }); return;
            }
            if (req.method === 'GET' && p === '/api/live') {
                const canOf = (g: typeof guild, m: typeof member, lv: Level, view: boolean) => JSON.stringify(manageMap(g.id, m, lv, !view));
                const ok = openLive(req, res, SECURITY_HEADERS, {
                    guildId: guild.id, userId: session.userId, level, can: canOf(guild, member, level, asUser),
                    alive: () => sessionOf(req) === session && active(session.userId),
                    check: async () => {
                        const g = guildFor('member', guild.id, client);
                        if (sessionOf(req) !== session || !active(session.userId) || !g) return null;
                        const now = await access(cfg, g, session.userId);
                        if (now === false) return null;
                        const view = isDev && viewingAsUser(session.userId), lv = view ? 'user' : now.level;
                        return { guild: g, level: lv, can: canOf(g, now.member, lv, view) };
                    },
                });
                if (!ok) json(res, 429, { error: '열려 있는 대시보드가 너무 많아요.' });
                return;
            }
            if (req.method === 'GET' && p === '/api/guides') {
                const can = manageMap(guild.id, member, level, !asUser), who = { level, can: (c: string) => !!can[c], developer: isDev && !asUser };
                const list = guidesFor(who).map(g => ({ id: g.id, group: g.group, emoji: g.emoji, label: g.label, what: g.what, steps: stepsFor(g, who), tips: g.tips, faq: g.faq, command: commandFor(g, who) }));
                json(res, 200, { level, guides: list, start: startFor(who), about: { developer: DEVELOPER, support: SUPPORT_URL, repo: REPO_URL, source: OPEN_SOURCE } }); return;
            }
            if (req.method === 'GET' && p === '/api/formats') { json(res, 200, { groups: FORMAT_GROUPS, formats: FORMATS }); return; }
            if (req.method === 'GET' && p === '/api/members') {
                if (level === 'user' && (asUser || (!devHere && !hasAnyGrant(member)))) { json(res, 403, { error: '서버 설정은 매니저 이상만 볼 수 있어요.' }); return; } json(res, 200, { members: await searchMembers(guild, String(url.searchParams.get('q') || '')) }); return; }
            if (req.method === 'POST' && p === '/api/action') {
                const name = String(body.action || '');
                if (rateLimited(session, name.endsWith('.info'))) { json(res, 429, { error: '요청이 너무 많아요. 잠시 뒤 다시 해주세요.' }); return; }
                const fn = Object.prototype.hasOwnProperty.call(actions, name) ? actions[name] : undefined;
                if (!fn) { json(res, 400, { error: '알 수 없는 작업이에요.' }); return; }
                if (developerActions.has(name)) {
                    if (!isDev) { json(res, 403, { error: '개발자 계정만 쓸 수 있어요.' }); return; }
                    if (asUser && name !== 'dev.viewas') { json(res, 403, { error: '일반 유저 시점으로 보는 중이에요. 개발자 화면으로 돌아간 뒤 해 주세요.' }); return; }
                    if (devGuildOnlyActions.has(name) && !devHere) { json(res, 403, { error: DEV_GUILD_ONLY }); return; }
                } else {
                    const why = actionBlocker(name, level, guild.id, asUser ? null : member);
                    if (why) { json(res, 403, { error: why }); return; }
                    // 맡아서 쓰는 사람은 관리 권한이 있는 역할을 남에게 주도록 정할 수 없어요.
                    if (level === 'user' && !asUser && member && (actionLevel[name] || 'manager') !== 'user') { const bad = webRoleBlocker(guild, name, body, member); if (bad) { json(res, 403, { error: bad }); return; } }
                    const maintTarget = featureForAction(name);
                    const maintPart = maintTarget ? partForAction(name) : undefined;
                    if (maintTarget && isFeatureBlocked(maintTarget.role, maintTarget.feature, { userId: session.userId, isDeveloper: isDev && !asUser, guildId: guild.id, part: maintPart })) {
                        json(res, 503, { error: maintenancePlainMessage(maintTarget.role, Date.now(), maintTarget.feature, { guildId: guild.id, part: maintPart }), maintenance: true }); return;
                    }
                }
                const perk = perkForAction(name, body) ?? (name === 'me.tts.set' ? voicePerk(guild.id, session.userId, body) : null);
                if (perk && !perkOpen(perk, guild.id, session.userId)) { json(res, 403, { error: lockedText(perk), vote: PERKS[perk].bot }); return; }
                const result = await asDoer(session.userId, true, async () => fn({ cfg, client: guild.client as Client, guild, member, userId: session.userId, level, b: body }));
                if (!asUser) countUse(guild.id, usageForAction(name), session.userId);
                if (!name.endsWith('.info') && !name.startsWith('me.') && !name.startsWith('confess.me.') && name !== 'dev.user' && name !== 'dev.members' && name !== 'dev.viewas' && name !== 'dev.health.check') console.log(`[웹 패널] ${session.username}(${session.userId}) ${guild.name}: ${name}`);
                json(res, 200, { ok: true, result: result ?? null }); return;
            }
            json(res, 404, { error: '페이지를 찾을 수 없어요.' });
        } catch (error) {
            if (error instanceof WebError || error instanceof ExtraError || error instanceof TplError) { json(res, error.status, { error: error.message }); return; }
            // 서비스 함수가 던지는 안내 문구(예: '이미 등록된 단어예요.')는 그대로 보여 줍니다.
            const msg = error instanceof Error ? error.message : '';
            const discord = (error as { code?: unknown })?.code;
            if (msg && !discord && /[가-힣]/.test(msg)) { json(res, 400, { error: msg }); return; }
            json(res, 500, { error: whyFailed(error, '요청을 처리하지 못했어요.') });
        }
    };
}

export function startWebPanel(client: Client) {
    const cfg = webConfig();
    if (typeof cfg === 'string') { console.warn(`⚠️ ${cfg}`); return; }
    if (process.env.ADMIN_PASSWORD) console.warn('ℹ️ ADMIN_PASSWORD는 더 이상 쓰지 않아요. 웹 패널은 디스코드 로그인으로 들어갑니다.');
    const port = Number.parseInt(process.env.WEB_PORT || process.env.PORT || '3000', 10) || 3000;
    const host = process.env.WEB_HOST || '127.0.0.1';
    const server = createServer(createWebHandler(client, cfg));
    server.headersTimeout = 15_000; server.requestTimeout = 30_000;
    server.on('error', e => console.error('[웹 패널] 서버를 시작하지 못했어요:', e.message));
    server.listen(port, host, () => console.log(`🌐 웹 관리 패널: ${cfg.publicUrl}/admin (내부 ${host}:${port})`));
    return server;
}
