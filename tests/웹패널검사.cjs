const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

// 데이터 파일은 임시 폴더에 둡니다.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'webpanel-'));
for (const [k, f] of Object.entries({ PROFANITY_FILE: 'profanity.json', TTS_DICTIONARY_FILE: 'dict.json', AUTOMOD_FILE: 'automod.json', LEVELS_FILE: 'levels.json', POLLS_FILE: 'polls.json', ANNOUNCEMENTS_FILE: 'ann.json' })) process.env[k] = path.join(tmp, f);
process.chdir(tmp);

const root = path.join(__dirname, '..');
const { Collection, PermissionFlagsBits } = require(path.join(root, 'node_modules/discord.js'));
const { createWebHandler } = require(path.join(root, 'dist/webPanel'));
const { webConfig } = require(path.join(root, 'dist/web/auth'));

const listen = (server) => new Promise(r => server.listen(0, '127.0.0.1', () => r(server.address().port)));

function fakeGuild(id, name, perms) {
    const roles = new Collection([[id, { id, name: '@everyone', managed: false, position: 0, hexColor: '#000000' }], ['900001', { id: '900001', name: '회원', managed: false, position: 1, hexColor: '#00ff00' }]]);
    const member = (uid) => ({ id: uid, displayName: '민준', user: { id: uid, username: 'minjun', bot: false }, permissions: { has: (p) => perms.some(x => (p & x) === p) }, roles: { highest: { position: 5 } }, guild, displayAvatarURL: () => null, joinedTimestamp: 0, communicationDisabledUntilTimestamp: null });
    const me = { id: 'bot', permissions: { has: () => true }, roles: { highest: { position: 10, name: '민쭌봇' } } };
    const guild = {
        id, name, ownerId: '1', memberCount: 3, iconURL: () => null,
        channels: { cache: new Collection([['800001', { id: '800001', name: '일반', type: 0, rawPosition: 0 }]]) },
        roles: { cache: roles },
        members: { me, cache: new Collection(), fetch: async (q) => { if (typeof q === 'string') { if (q === '555555') return member(q); throw new Error('Unknown Member'); } return new Collection(); }, fetchMe: async () => me, search: async () => new Collection() },
        client: { users: { cache: new Collection() } },
    };
    return guild;
}

test('디스코드 로그인, 권한별 서버 접근, 설정 변경', async () => {
    let tokenCalls = 0;
    const discord = http.createServer((req, res) => {
        let body = ''; req.on('data', c => body += c); req.on('end', () => {
            if (req.url === '/oauth2/token') {
                tokenCalls++;
                const p = new URLSearchParams(body);
                assert.equal(p.get('client_secret'), 'test-secret');
                res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ access_token: p.get('code') === 'nobody' ? 'tok-nobody' : 'tok-admin', token_type: 'Bearer' })); return;
            }
            if (req.url === '/users/@me') {
                const nobody = req.headers.authorization === 'Bearer tok-nobody';
                res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ id: nobody ? '666666' : '555555', username: nobody ? 'nobody' : 'minjun' })); return;
            }
            res.writeHead(404); res.end();
        });
    });
    const dport = await listen(discord);
    const g1 = fakeGuild('700001', '스튜디오 민', [PermissionFlagsBits.ManageGuild]);
    const g2 = fakeGuild('700002', '다른 서버', []);
    const client = { isReady: () => true, guilds: { cache: new Collection([[g1.id, g1], [g2.id, g2]]) } };

    const web = http.createServer();
    const port = await listen(web);
    const base = `http://127.0.0.1:${port}`;
    const cfg = webConfig({ DISCORD_CLIENT_ID: '123456789', DISCORD_CLIENT_SECRET: 'test-secret', PUBLIC_DASHBOARD_URL: base, DISCORD_API_BASE: `http://127.0.0.1:${dport}` });
    assert.equal(typeof cfg, 'object');
    assert.match(String(webConfig({})), /DISCORD_CLIENT_SECRET/);
    web.on('request', createWebHandler(client, cfg));
    const json = { 'Content-Type': 'application/json' };
    try {
        // 화면과 스크립트 문법
        const html = await (await fetch(base + '/admin')).text();
        const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
        new vm.Script(script);
        assert.match(html, /디스코드로 로그인/);
        // 디스코드 패널의 설정 버튼 주소도 같은 화면
        assert.equal((await fetch(base + '/settings?guild=700001')).status, 200);
        assert.equal((await fetch(base + '/api/me')).status, 401);

        // 로그인 시작
        const login = await fetch(base + '/auth/login', { redirect: 'manual' });
        assert.equal(login.status, 302);
        const loc = new URL(login.headers.get('location'));
        assert.equal(loc.searchParams.get('redirect_uri'), base + '/auth/callback');
        assert.equal(loc.searchParams.get('scope'), 'identify');
        const state = loc.searchParams.get('state');
        const oauthCookie = login.headers.get('set-cookie').split(';')[0];
        assert.match(login.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);

        // 잘못된 state는 거절
        const bad = await fetch(`${base}/auth/callback?code=x&state=wrong`, { redirect: 'manual', headers: { cookie: oauthCookie } });
        assert.equal(bad.headers.get('location'), '/admin?error=state');
        assert.equal(tokenCalls, 0);

        // 권한 없는 사용자는 세션 없이 돌려보냄
        const l2 = await fetch(base + '/auth/login', { redirect: 'manual' });
        const s2 = new URL(l2.headers.get('location')).searchParams.get('state');
        const nob = await fetch(`${base}/auth/callback?code=nobody&state=${s2}`, { redirect: 'manual', headers: { cookie: l2.headers.get('set-cookie').split(';')[0] } });
        assert.equal(nob.headers.get('location'), '/admin?error=forbidden');
        assert.doesNotMatch(String(nob.headers.get('set-cookie')), /studio_session=[0-9a-f]/);

        // 정상 로그인
        const cb = await fetch(`${base}/auth/callback?code=good&state=${state}`, { redirect: 'manual', headers: { cookie: oauthCookie } });
        assert.equal(cb.headers.get('location'), '/admin');
        const cookie = cb.headers.getSetCookie().find(c => c.startsWith('studio_session=')).split(';')[0];
        // 같은 state 재사용 금지
        assert.equal((await fetch(`${base}/auth/callback?code=good&state=${state}`, { redirect: 'manual', headers: { cookie: oauthCookie } })).headers.get('location'), '/admin?error=state');

        // 약관에 동의하기 전에는 서버 정보도 작업도 막혀요
        const send = (p, b, h = {}) => fetch(base + p, { method: 'POST', headers: { cookie, 'Content-Type': 'application/json', ...h }, body: JSON.stringify(b) });
        const before = await (await fetch(base + '/api/me', { headers: { cookie } })).json();
        assert.equal(before.consent, false); assert.deepEqual(before.guilds, []); assert.equal(before.maintenance, undefined);
        for (const p of ['/api/guild?guildId=700001', '/api/live?guildId=700001', '/api/guides?guildId=700001', '/api/members?guildId=700001&q=a']) { const r = await fetch(base + p, { headers: { cookie } }); assert.equal(r.status, 403, p); assert.equal((await r.json()).consent, true, p); }
        assert.equal((await send('/api/action', { guildId: '700001', action: 'me.tts.save' })).status, 403);
        for (const b of [{}, { terms: true }, { privacy: true }, { terms: 'true', privacy: 1 }]) assert.equal((await send('/api/consent', b)).status, 400);
        assert.equal((await fetch(base + '/api/consent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"terms":true,"privacy":true}' })).status, 401);
        assert.equal((await send('/api/consent', { terms: true, privacy: true }, { Origin: 'https://evil.example' })).status, 403);
        assert.equal((await send('/api/consent', { terms: true, privacy: true })).status, 200);
        // 취소하면 다시 막히고, 다시 동의하면 열려요
        assert.equal((await send('/api/consent', { withdraw: true })).status, 200); assert.equal((await fetch(base + '/api/guild?guildId=700001', { headers: { cookie } })).status, 403);
        assert.equal((await send('/api/consent', { terms: true, privacy: true })).status, 200);

        const me = await (await fetch(base + '/api/me', { headers: { cookie } })).json();
        assert.equal(me.consent, true); assert.equal(me.user.id, '555555');
        assert.deepEqual(me.guilds.map(g => [g.id, g.level]), [['700001', 'manager'], ['700002', 'user']]);

        // 화면 파일: 정해 둔 것만 보내고, 안 바뀌었으면 다시 받지 않아요
        for (const f of ['/js/ask.js', '/css/ask.css', '/js/guide.js', '/js/manage-template.js', '/js/message-format.js', '/js/consent.js', '/css/consent.css', '/css/guide.css', '/css/manage-template.css', '/css/message-format.css']) {
            assert.ok(html.includes(f), f);
            const r = await fetch(base + f); assert.equal(r.status, 200, f); await r.text();
            assert.equal((await fetch(base + f, { headers: { 'if-none-match': r.headers.get('etag') } })).status, 304, f);
        }
        // 사이트 아이콘: 로그인하지 않아도 받고, 모든 화면에 들어 있어요
        const icons = { '/favicon.ico': 'image/x-icon', '/img/icon-32.png': 'image/png', '/img/icon-192.png': 'image/png', '/img/apple-touch-icon.png': 'image/png', '/site.webmanifest': 'application/manifest+json; charset=utf-8' };
        for (const page of ['/admin', '/appeal', '/terms', '/privacy']) { const h = await (await fetch(base + page)).text(); for (const f of Object.keys(icons)) assert.ok(h.includes(`href="${f}"`), page + ' ' + f); }
        for (const [f, type] of Object.entries(icons)) { const r = await fetch(base + f); assert.equal(r.status, 200, f); assert.equal(r.headers.get('content-type'), type); await r.arrayBuffer(); }
        for (const i of (await (await fetch(base + '/site.webmanifest')).json()).icons) assert.equal((await fetch(base + i.src)).status, 200, i.src);
        assert.equal((await fetch(base + '/js/..%2f..%2fpackage.json')).status, 404);
        // 메뉴 가이드: 내 등급에 맞는 것만
        const guidesOf = async id => (await fetch(`${base}/api/guides?guildId=${id}`, { headers: { cookie } })).json();
        const gm = await guidesOf('700001'), gu = await guidesOf('700002');
        assert.ok(gm.guides.some(x => x.id === 'mtemplates')); assert.ok(!gu.guides.some(x => x.id === 'mtemplates'));
        assert.ok(gu.guides.length > 5); assert.ok(!gm.guides.some(x => x.id === 'developer'));
        // 큰 요청은 그림을 다루는 작업만 받아요
        const bigBody = action => fetch(base + '/api/action?big=1', { method: 'POST', headers: { ...json, cookie, origin: base }, body: JSON.stringify({ guildId: '700001', action, data: 'a'.repeat(200000) }) });
        assert.equal((await bigBody('welcome.set')).status, 413);
        assert.notEqual((await bigBody('mtpl.image.upload')).status, 413);

        // 일반 유저 서버: 내 TTS 설정만 보이고 바꿀 수 있음
        const userView = await (await fetch(base + '/api/guild?guildId=700002', { headers: { cookie } })).json();
        assert.equal(userView.level, 'user');
        assert.equal(userView.profanity, undefined);
        assert.equal(userView.myTts.settings.preset, '선히');
        assert.equal((await fetch(base + '/api/members?guildId=700002', { headers: { cookie } })).status, 403);
        const state1 = await (await fetch(base + '/api/guild?guildId=700001', { headers: { cookie } })).json();
        assert.equal(state1.profanity.enabled, true);
        assert.equal(state1.automod.enabled, false);
        assert.equal(state1.channels[0].name, '일반');

        const act = (body, extra = {}) => fetch(base + '/api/action', { method: 'POST', headers: { ...json, cookie, ...extra }, body: JSON.stringify({ guildId: '700001', ...body }) });
        assert.equal((await act({ action: 'profanity.add', list: 'blocked', word: '나쁜말' })).status, 200);
        const dup = await act({ action: 'profanity.add', list: 'blocked', word: '나쁜말' });
        assert.equal(dup.status, 400); assert.equal((await dup.json()).error, '이미 등록된 단어예요.');
        assert.equal((await act({ action: 'dictionary.set', word: 'ㅋㅋ', reading: '크크' })).status, 200);
        assert.equal((await act({ action: 'automod.set', enabled: true, profanity: true, links: false, spam: true, warnLimit: 3, timeoutMinutes: 10, exemptRoleIds: ['900001'] })).status, 200);
        assert.equal((await act({ action: 'automod.set', enabled: true, profanity: true, links: false, spam: true, warnLimit: 99, timeoutMinutes: 10, exemptRoleIds: [] })).status, 400);
        assert.equal((await act({ action: 'levels.reward', level: 5, roleId: '900001' })).status, 200);
        assert.equal((await act({ action: 'levels.reward', level: 5, roleId: '123' })).status, 400);
        assert.equal((await act({ action: 'announcement.add', channelId: '800001', content: '안녕', when: '2099-01-01T09:00', repeat: 'once' })).status, 400); // 1년 넘음
        assert.equal((await act({ action: 'nope' })).status, 400);
        assert.equal((await act({ action: 'member.kick', userId: '555555' })).status, 403); // 추방 권한 없음
        assert.equal((await act({ action: 'profanity.add', list: 'blocked', word: 'x' }, { origin: 'https://evil.example' })).status, 403);
        assert.equal((await fetch(base + '/api/action', { method: 'POST', headers: { cookie }, body: '{}' })).status, 415);
        assert.equal((await act({ guildId: '700002', action: 'profanity.enabled', enabled: false })).status, 403);
        assert.equal((await act({ guildId: '700002', action: 'tts.options', readBots: true })).status, 403);
        const mine = await act({ guildId: '700002', action: 'me.tts.set', preset: '현수', speed: 1.3, pitch: -10, volume: 60 });
        assert.equal(mine.status, 200);
        assert.equal((await mine.json()).result.preset, '현수');
        assert.equal((await act({ guildId: '700002', action: 'me.tts.set', speed: 9 })).status, 400);
        assert.equal((await act({ guildId: '700002', action: 'me.tts.set', preset: '없는목소리' })).status, 400);
        assert.equal((await act({ guildId: '700002', action: 'me.tts.preview' })).status, 400); // 봇이 음성 채널에 없음
        // 매니저는 서버 TTS 읽기 설정을 바꿀 수 있지만 권한 탭은 못 바꿈
        assert.equal((await act({ action: 'tts.options', readBots: true, notifyJoin: true })).status, 200);
        assert.equal((await act({ action: 'tts.options', readBots: 'yes' })).status, 400);
        assert.equal((await act({ action: 'access.roles', roleIds: ['900001'] })).status, 403);
        assert.equal((await act({ action: 'access.command', command: 'tts', tier: 'admin' })).status, 403);

        const after = await (await fetch(base + '/api/guild?guildId=700001', { headers: { cookie } })).json();
        assert.deepEqual(after.profanity.blocked, ['나쁜말']);
        assert.deepEqual(after.dictionary, [{ word: 'ㅋㅋ', reading: '크크' }]);
        assert.equal(after.automod.enabled, true);
        assert.equal(after.level, 'manager');
        assert.equal(after.ttsOptions.readBots, true);
        assert.equal(after.access, undefined); // 어드민만 받음
        assert.deepEqual(after.levels.settings.rewards, { 5: '900001' });
        // 봇과 같은 데이터 파일에 저장됨
        assert.deepEqual(JSON.parse(fs.readFileSync(process.env.PROFANITY_FILE, 'utf8')).guilds['700001'].blocked, ['나쁜말']);

        // 개발자 설정: 개발자 계정이 아니면 막힘
        assert.equal(me.developer, false);
        assert.equal((await act({ action: 'dev.stats.set', userId: '555555', level: 3 })).status, 403);
        assert.equal((await act({ action: 'dev.tts.reset', userId: '555555' })).status, 403);
        assert.equal((await act({ action: 'dev.members' })).status, 403);
        cfg.developerIds.add('555555');
        try {
            assert.equal((await (await fetch(base + '/api/me', { headers: { cookie } })).json()).developer, true);
            assert.equal((await fetch(base + '/api/members?guildId=700002', { headers: { cookie } })).status, 200); // 유저 등급 서버도 검색 가능
            const st = await (await act({ guildId: '700002', action: 'dev.stats.set', userId: '555555', level: 3, messages: 42, voiceMinutes: 90 })).json();
            assert.deepEqual([st.result.level, st.result.current, st.result.messages, st.result.voiceMinutes], [3, 0, 42, 90]);
            assert.equal((await act({ guildId: '700002', action: 'dev.stats.set', userId: '555555', messages: -1 })).status, 400);
            const r = await (await act({ guildId: '700002', action: 'dev.tts.reset', userId: '555555' })).json();
            assert.equal(r.result.preset, '선히');
            const info = await (await act({ guildId: '700002', action: 'dev.user', userId: '555555' })).json();
            assert.equal(info.result.stats.messages, 42); assert.equal(info.result.tts.speed, 1);
            const list = await (await act({ guildId: '700002', action: 'dev.members' })).json();
            assert.ok(Array.isArray(list.result));
            // 고급 멤버 관리: TTS 직접 바꾸기, 활동 초기화, 여러 명 한꺼번에
            const ts = await (await act({ guildId: '700002', action: 'dev.tts.set', userId: '555555', speed: 1.5, volume: 60, enabled: false })).json();
            assert.deepEqual([ts.result.speed, ts.result.volume, ts.result.enabled], [1.5, 60, false]);
            assert.equal((await act({ guildId: '700002', action: 'dev.tts.set', userId: '555555', speed: 9 })).status, 400);
            const sr = await (await act({ guildId: '700002', action: 'dev.stats.reset', userId: '555555' })).json();
            assert.deepEqual([sr.result.xp, sr.result.messages, sr.result.voiceMinutes], [0, 0, 0]);
            const bk = await (await act({ guildId: '700002', action: 'dev.bulk', op: 'tts.reset', userIds: ['555555', '555556'] })).json();
            assert.equal(bk.result.done, 2);
            assert.equal((await act({ guildId: '700002', action: 'dev.bulk', op: 'nope', userIds: ['555555'] })).status, 400);
            // 테스트 서버를 정해 두면 다른 서버에서는 개발자용 멤버 관리와 펫 조절이 막혀요.
            process.env.DASHBOARD_DEV_GUILD_IDS = '700001';
            try {
                const { devGuildOnlyActions, developerActions } = require(path.join(root, 'dist/web/api'));
                for (const a of ['dev.stats.set', 'dev.stats.reset', 'dev.bulk', 'dev.members', 'dev.user', 'dev.tts.set', 'dev.tts.reset', 'dev.exclude', 'dev.warn.clear', 'dev.pet.info', 'dev.pet.set', 'dev.pet.gift']) assert.ok(devGuildOnlyActions.has(a) && developerActions.has(a), a);
                for (const action of devGuildOnlyActions) {
                    const r = await act({ guildId: '700002', action, userId: '555555', level: 9, op: 'stats.reset', userIds: ['555555'] });
                    assert.equal(r.status, 403, action); assert.match((await r.json()).error, /테스트 서버/, action);
                }
                const guildInfo = async id => (await fetch(`${base}/api/guild?guildId=${id}`, { headers: { cookie } })).json();
                assert.equal((await guildInfo('700002')).devHere, false); assert.equal((await guildInfo('700001')).devHere, true);
                assert.equal((await fetch(base + '/api/members?guildId=700002', { headers: { cookie } })).status, 403);
                const here = await (await act({ guildId: '700001', action: 'dev.stats.set', userId: '555555', level: 2 })).json();
                assert.equal(here.result.level, 2);
                assert.equal((await act({ guildId: '700002', action: 'dev.tts.engine' })).status, 200); // 서버와 상관없는 개발자 설정은 그대로
            } finally { delete process.env.DASHBOARD_DEV_GUILD_IDS; }
            // 일반 유저 시점으로 보기: 서버에서도 유저 등급으로 다뤄요.
            assert.equal((await (await act({ guildId: '700001', action: 'dev.viewas', enabled: true })).json()).result, true);
            const meView = await (await fetch(base + '/api/me', { headers: { cookie } })).json();
            assert.equal(meView.viewAsUser, true); assert.ok(meView.guilds.every(g => g.level === 'user'));
            assert.equal((await (await fetch(base + '/api/guild?guildId=700001', { headers: { cookie } })).json()).level, 'user');
            assert.equal((await act({ guildId: '700001', action: 'profanity.enabled', enabled: true })).status, 403);
            assert.equal((await act({ guildId: '700001', action: 'dev.members' })).status, 403);
            assert.equal((await fetch(base + '/api/members?guildId=700001', { headers: { cookie } })).status, 403);
            await act({ guildId: '700001', action: 'dev.viewas', enabled: false });
            assert.equal((await (await fetch(base + '/api/guild?guildId=700001', { headers: { cookie } })).json()).level, 'manager');
        } finally { cfg.developerIds.delete('555555'); }

        // 봇이 재시작해도 로그인이 유지됨 (새 프로세스에서 같은 쿠키로 세션 확인)
        await new Promise(r => setTimeout(r, 400));
        const saved = fs.readFileSync(path.join(tmp, 'data/web-sessions.json'), 'utf8');
        assert.doesNotMatch(saved, new RegExp(cookie.split('=')[1])); // 토큰 원문은 저장하지 않음
        const { spawnSync } = require('node:child_process');
        const child = spawnSync(process.execPath, ['-e', `const a=require(${JSON.stringify(path.join(root, 'dist/web/auth'))});const s=a.sessionOf({headers:{cookie:${JSON.stringify(cookie)}}});console.log(s?s.userId:'none')`], { cwd: tmp, encoding: 'utf8' });
        assert.equal(child.stdout.trim(), '555555');

        await fetch(base + '/auth/logout', { method: 'POST', headers: { ...json, cookie }, body: '{}' });
        assert.equal((await fetch(base + '/api/me', { headers: { cookie } })).status, 401);
    } finally { web.close(); discord.close(); }
});

test('어드민 등급과 권한 탭, 명령어 등급', async () => {
    const { levelOf, commandAllowed, setManagerRoles, setCommandTier, guildAccess } = require(path.join(root, 'dist/services/dashboardAccess'));
    const mk = (perms, roles = [], owner = false) => ({ id: '42', guild: { id: '7001', ownerId: owner ? '42' : '1' }, permissions: { has: p => perms.some(x => (p & x) === p) }, roles: { cache: new Map(roles.map(r => [r, {}])) } });
    assert.equal(levelOf(mk([])), 'user');
    assert.equal(levelOf(mk([], [], true)), 'admin');
    assert.equal(levelOf(mk([PermissionFlagsBits.Administrator])), 'admin');
    assert.equal(levelOf(mk([PermissionFlagsBits.ManageGuild])), 'manager');
    assert.equal(levelOf(mk([], ['r1'])), 'user');
    setManagerRoles('7001', ['r1']);
    assert.equal(levelOf(mk([], ['r1'])), 'manager');
    assert.equal(commandAllowed(mk([]), 'tts'), null);
    setCommandTier('7001', 'tts', 'manager');
    assert.equal(commandAllowed(mk([]), 'tts'), false);
    assert.equal(commandAllowed(mk([], ['r1']), 'tts'), true);
    setCommandTier('7001', 'tts', 'admin');
    assert.equal(commandAllowed(mk([], ['r1']), 'tts'), false);
    setCommandTier('7001', 'tts', 'default');
    assert.deepEqual(guildAccess('7001').commands, {});
});
