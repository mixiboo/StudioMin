// scripts/set-server-settings.sh 를 가짜 명령어(caddy, pm2, curl 등)로 돌려 봐요.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const SCRIPT = path.join(__dirname, '..', 'scripts', 'set-server-settings.sh');
const OLD = '129-225-162-78.sslip.io', NEW = 'studiomin.duckdns.org', GUILD = '123456789012345678';
const ENV = `DISCORD_TOKEN=secret-token-value\nDASHBOARD_ADMIN_IDS=931818671972708402\nPUBLIC_DASHBOARD_URL=https://${OLD}\nWEB_PORT=3000`;
const CADDY = `other.example.com {\n\trespond hi\n}\n${OLD} {\n\tencode gzip\n\treverse_proxy 127.0.0.1:3000\n}\n`;

function setup() {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'studiomin-settings-'));
    const bin = path.join(home, '.local/bin'), app = path.join(home, 'StudioMin'), caddy = path.join(home, 'Caddyfile');
    fs.mkdirSync(bin, { recursive: true }); fs.mkdirSync(app);
    const cmd = (n, body) => fs.writeFileSync(path.join(bin, n), `#!/bin/bash\n${body}\n`, { mode: 0o755 });
    cmd('sudo', '[ "$1" = -n ] && shift; exec "$@"');
    cmd('caddy', 'exit ${FAKE_CADDY:-0}');
    cmd('systemctl', 'echo "$@" >> "$HOME/calls"');
    cmd('pm2', 'echo "pm2 $1" >> "$HOME/calls"');
    cmd('sleep', 'exit 0');
    cmd('getent', 'echo "${FAKE_DNS:-1.2.3.4} STREAM"');
    // 봇은 .env에 BROKEN이 들어 있거나 FAKE_BOT=down이면(새 설정일 때만) 응답하지 않아요.
    cmd('curl', `case "$*" in
  *checkip*) echo 1.2.3.4;;
  *https://*) exit \${FAKE_TLS:-0};;
  *) if [ "$FAKE_BOT" = down ] && grep -q '^DASHBOARD_ADMIN_IDS=$' "$HOME/StudioMin/.env"; then exit 7; fi; echo '{"ok":true,"ready":true}';;
esac`);
    fs.writeFileSync(path.join(app, '.env'), ENV, { mode: 0o600 });
    fs.writeFileSync(caddy, CADDY);
    const run = (req, extra = {}) => {
        fs.writeFileSync(path.join(home, '.server-settings.tmp'), Object.entries(req).map(([k, v]) => `${k}=${v}\n`).join(''));
        const r = spawnSync('bash', ['-s'], { input: fs.readFileSync(SCRIPT), env: { PATH: process.env.PATH, HOME: home, CADDYFILE: caddy, ...extra }, encoding: 'utf8' });
        return { code: r.status, out: r.stdout + r.stderr };
    };
    return { home, run, env: () => fs.readFileSync(path.join(app, '.env'), 'utf8'), envMode: () => fs.statSync(path.join(app, '.env')).mode & 0o777, caddy: () => fs.readFileSync(caddy, 'utf8') };
}
const all = { APPLY: 'true', DOMAIN: `https://${NEW}/`, DEV_GUILD_IDS: `${GUILD}, 223456789012345678`, CLEAR_ADMIN_IDS: 'true' };
const unchanged = s => { assert.equal(s.env(), ENV); assert.equal(s.caddy(), CADDY); };

test('확인만 하면 아무것도 바꾸지 않고 비밀값과 ID를 숨겨요', () => {
    const s = setup(), r = s.run({ ...all, APPLY: 'false' });
    assert.equal(r.code, 0, r.out); unchanged(s);
    assert.match(r.out, /DASHBOARD_ADMIN_IDS: 1개/); assert.match(r.out, /DISCORD_TOKEN: 설정됨/);
    assert.doesNotMatch(r.out, /secret-token-value|931818671972708402/);
    assert.ok(!fs.existsSync(path.join(s.home, '.server-settings.tmp')));
});

test('주소·테스트 서버·관리자 비우기를 한 번에 바꾸고 예전 주소는 새 주소로 이어요', () => {
    const s = setup(), r = s.run(all);
    assert.equal(r.code, 0, r.out);
    assert.match(s.env(), new RegExp(`^PUBLIC_DASHBOARD_URL=https://${NEW}$`, 'm'));
    assert.match(s.env(), new RegExp(`^DASHBOARD_DEV_GUILD_IDS=${GUILD},223456789012345678$`, 'm'));
    assert.match(s.env(), /^DASHBOARD_ADMIN_IDS=$/m);
    assert.match(s.env(), /^DISCORD_TOKEN=secret-token-value$/m); assert.match(s.env(), /^WEB_PORT=3000$/m);
    assert.equal(s.envMode(), 0o600);
    assert.ok(s.caddy().includes(`${NEW} {\n\tencode gzip\n\treverse_proxy`));
    assert.ok(s.caddy().includes(`${OLD} {\n\tredir https://${NEW}{uri}`));
    assert.ok(s.caddy().startsWith('other.example.com {\n\trespond hi\n}'));
    assert.doesNotMatch(r.out, new RegExp(GUILD));
    // 주소를 한 번 더 바꿔도 예전 주소가 모두 이어져요.
    const r2 = s.run({ APPLY: 'true', DOMAIN: 'minjjun.duckdns.org' });
    assert.equal(r2.code, 0, r2.out);
    assert.ok(s.caddy().includes(`${OLD}, ${NEW} {\n\tredir https://minjjun.duckdns.org{uri}`), s.caddy());
    assert.equal(s.caddy().match(/redir/g).length, 1);
    // 처음 주소로 돌아가도 같은 주소가 두 번 적히지 않아요.
    const r3 = s.run({ APPLY: 'true', DOMAIN: OLD });
    assert.equal(r3.code, 0, r3.out);
    assert.equal(s.caddy().split(OLD + ' {').length, 2);
});

test('잘못된 값이나 다른 곳을 가리키는 주소면 바꾸기 전에 멈춰요', () => {
    for (const [req, extra] of [
        [{ ...all, DOMAIN: 'a.com {evil' }], [{ ...all, DOMAIN: 'nodots' }], [{ ...all, DEV_GUILD_IDS: '12;rm' }],
        [{ APPLY: 'true' }], [all, { FAKE_DNS: '9.9.9.9' }], [all, { FAKE_CADDY: '1' }],
    ]) { const s = setup(), r = s.run(req, extra); assert.equal(r.code, 1, r.out); unchanged(s); }
});

test('인증서나 봇 로그인이 실패하면 원래대로 되돌려요', () => {
    const a = setup(), r1 = a.run(all, { FAKE_TLS: '35' });
    assert.equal(r1.code, 1); assert.match(r1.out, /되돌려요/); unchanged(a);
    const b = setup(), r2 = b.run(all, { FAKE_BOT: 'down' });
    assert.equal(r2.code, 1); assert.match(r2.out, /되돌리기 완료/); unchanged(b);
});
