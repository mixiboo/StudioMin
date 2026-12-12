const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-'));
for (const [k, f] of Object.entries({ TEMP_VOICE_FILE: 'tv.json', POLLS_FILE: 'p.json', TIERS_FILE: 't.json' })) process.env[k] = path.join(tmp, f);
process.env.PUBLIC_DASHBOARD_URL = 'https://momo.example.com/';
const root = path.join(__dirname, '..');
const L = require(path.join(root, 'dist/utils/dashboardLink'));
const urls = rows => rows.flatMap(r => r.toJSON().components).filter(c => c.style === 5).map(c => c.url);

test('주소: 서버와 화면이 들어가요', () => {
    assert.equal(L.dashboardUrl('myvoice', '123456789'), 'https://momo.example.com/admin?guild=123456789#myvoice');
    assert.equal(L.dashboardUrl('tiers'), 'https://momo.example.com/admin#tiers');
    const old = process.env.PUBLIC_DASHBOARD_URL; delete process.env.PUBLIC_DASHBOARD_URL;
    assert.equal(L.dashboardUrl('x'), null);
    assert.deepEqual(L.withDashboard([], 'x', '1'), [], '주소가 없으면 버튼을 안 붙여요');
    process.env.PUBLIC_DASHBOARD_URL = old;
});

test('패널마다 바로 가기 버튼이 붙어요', () => {
    const T = require(path.join(root, 'dist/services/tempVoice'));
    assert.deepEqual(urls(T.panelRows('555555')), ['https://momo.example.com/admin?guild=555555#myvoice']);
    const R = require(path.join(root, 'dist/services/gameRecruit'));
    assert.match(urls(R.panelMessage('777777', null, '555555').components)[0], /#recruit$/);
    assert.match(urls(R.recruitButtons({ guildId: '555555', accepted: [], declined: [] }))[0], /#recruit$/);
    const G = require(path.join(root, 'dist/services/gameTiers'));
    assert.match(urls(G.panelButtons('555555'))[0], /#tiers$/);
    const P = require(path.join(root, 'dist/services/polls'));
    const rows = P.pollButtons({ guildId: '555555', options: Array.from({ length: 10 }, (_, n) => '선택' + n) });
    assert.equal(rows.length, 3); assert.match(urls(rows)[0], /#polls$/);
    const M = require(path.join(root, 'dist/services/music/panel'));
    assert.match(urls(M.musicPanelPayload('555555').components)[0], /#music$/);
    const U = require(path.join(root, 'dist/services/updateNotice'));
    const { CHANGELOG } = require(path.join(root, 'dist/services/changelog'));
    assert.ok(urls(U.noticeButtons(CHANGELOG.slice(0, 3), '555555')).length >= 1);
});

test('/대시보드 명령어와 대시보드 화면 열기', () => {
    const { commands } = require(path.join(root, 'dist/commands'));
    assert.ok(Object.values(commands).some(c => c.data.name === '대시보드'));
    const html = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8');
    assert.ok(html.includes("else if(hp&&PAGES.some(x=>x[0]===hp)){page=hp;localStorage.setItem('afterLogin',hp)}"));
});
