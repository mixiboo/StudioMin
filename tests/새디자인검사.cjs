const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'new-design-'));
process.env.NEW_DESIGN_FILE = path.join(tmp, 'new-design.json');
const { newDesign, setNewDesign } = require(path.join(root, 'dist/services/newDesign'));
const { TALK, TONE, installTalk, talk } = require(path.join(root, 'dist/utils/talk'));
const { developerActions } = require(path.join(root, 'dist/web/api'));
const { setBots } = require(path.join(root, 'dist/bots'));
const { EmbedBuilder, MessagePayload } = require(path.join(root, 'node_modules/discord.js'));

const html = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8');
const askJs = fs.readFileSync(path.join(root, 'public/js/ask.js'), 'utf8');

test('모두 새 화면을 쓰고, 메시지 모양은 개발자만 바꿔요', () => {
    assert.match(html, /<html lang="ko" class="ask">/); assert.doesNotMatch(askJs, /askSwitch|예전 화면으로/);
    assert.equal(newDesign().messages, false);
    setNewDesign({ messages: true }); assert.equal(JSON.parse(fs.readFileSync(process.env.NEW_DESIGN_FILE, 'utf8')).messages, true);
    setNewDesign({ messages: false });
    assert.ok(developerActions.has('dev.design.set'));
});

test('메뉴: 모든 화면이 묶음 하나에 들어가고, 예전 이름도 그대로 있어요', () => {
    new vm.Script(askJs);
    const pages = vm.runInNewContext(html.match(/const PAGES=(\[\[[\s\S]*?\]\]);/)[1]).filter(p => p[0] !== 'sep').map(p => p[0]);
    // 새 기능 화면(KX_PAGES)은 따로 적혀 있어서 함께 모아요
    const kx = [...(html.match(/const KX_PAGES=\[([\s\S]*?)\n\];/)?.[1] ?? '').matchAll(/^ \['\w+',\['(\w+)'/gm)].map(m => m[1]);
    assert.ok(kx.length); pages.push(...kx);
    const pageBot = html.match(/const PAGE_BOT=/) ? html : '';
    assert.ok(pageBot);
    const src = askJs.match(/const GROUPS = (\[[\s\S]*?\n  \])\.map/)[1], groups = vm.runInNewContext(src);
    const all = groups.flatMap(g => g[4].map(s => s[0]));
    for (const p of pages) assert.ok(all.includes(p), `${p} 화면이 메뉴에 없어요`);
    for (const g of groups) { assert.match(g[0], /^q-/); assert.ok(!pages.includes(g[0])); const ids = g[4].map(s => s[0]); assert.equal(new Set(ids).size, ids.length); }
    // 같은 봇 안에서는 한 화면이 한 묶음에만 들어가요
    for (const bot of ['member', 'manager']) { const ids = groups.filter(g => g[1] === bot).flatMap(g => g[4].map(s => s[0])); assert.equal(new Set(ids).size, ids.length); }
});

test('메뉴를 한 번 누르면 설정이 열리고, 추천 버튼은 목록 맨 위에 있어요', () => {
    // 묶음만 보여 주는 중간 화면을 다시 만들지 않아요
    assert.doesNotMatch(askJs, /PAGES\.push|VIEWS\[g\.id\]/);
    // 찾는 말은 메뉴 찾기에서만 쓰고 화면에는 안 보여요
    assert.doesNotMatch(askJs, /esc\([sg]\.q\)/);
    assert.match(askJs, /id="ak_vote"[^\n]*id="navq"/); assert.match(askJs, /history\.pushState\(\{ menu: 1 \}/);
});

test('추천한 계정에는 열린 동안 추천 버튼을 숨기고, 끝나면 다시 보여 줘요', () => {
    const src = askJs.match(/const voted = (.*);\n/)[1], voted = (votes, b) => new Function('G', 'b', 'return (' + src + ')(b)')({ votes }, b);
    const on = Date.now() + 60_000, off = Date.now() - 1;
    assert.equal(voted({ member: { until: on }, manager: { until: null } }, 'member'), true);
    assert.equal(voted({ member: { until: on }, manager: { until: null } }, 'manager'), false); // 봇마다 따로
    assert.equal(voted({ member: { until: off } }, 'member'), false);
    assert.equal(voted({ member: { until: null, open: true, always: true } }, 'member'), false); // 늘 열린 서버에서도 추천은 할 수 있어요
});

test('구름 위 민쭌봇: 구름 파일을 서버가 보내고, 그림이 있는 화면은 실제 메뉴예요', () => {
    const cloud = fs.readFileSync(path.join(root, 'public/js/cloud.js'), 'utf8'), css = fs.readFileSync(path.join(root, 'public/css/cloud.css'), 'utf8');
    const panel = fs.readFileSync(path.join(root, 'src/webPanel.ts'), 'utf8');
    new vm.Script(cloud);
    for (const f of ['/js/cloud.js', '/css/cloud.css', '/fonts/Jua.woff2']) { assert.ok(panel.includes(f), f + '를 ASSETS에 적어 주세요'); assert.ok(fs.existsSync(path.join(root, 'public', f))); }
    assert.ok(html.indexOf('/js/cloud.js') > html.indexOf('/js/ask.js')); assert.match(html, /\/css\/cloud\.css/);
    const groups = vm.runInNewContext(askJs.match(/const GROUPS = (\[[\s\S]*?\n  \])\.map/)[1]), menus = new Set(groups.flatMap(g => g[4].map(s => s[0])));
    const art = [...cloud.slice(cloud.indexOf('ART = {')).matchAll(/^    (\w+): \{/gm)].map(m => m[1]);
    assert.equal(art.length, 9); for (const p of art) assert.ok(menus.has(p), p + ' 화면이 메뉴에 없어요');
    // 바깥 글꼴이나 그림을 부르지 않아요
    assert.doesNotMatch(css, /url\(['"]?https?:/);
});

test('메시지: 제목이 질문과 대답으로 바뀌고 내용은 그대로예요', () => {
    const t = talk({ title: '📅 출석체크 · 포인트', description: '원래 글', color: 1 }, 'member');
    assert.deepEqual([t.author.name, t.title, t.description, t.color], ['포인트는 어떻게 모아?', '하루에 한 번 출석하면 바로 드려요', '원래 글', TONE.member]);
    assert.equal(talk({ title: '🏷️ 닉네임 변경' }, 'manager').color, TONE.manager);
    // 사용자가 쓴 글은 손대지 않아요
    for (const title of ['오늘 공지', '📊 매출 보고', '🎮 게임하는 방', '✨ 반가워요']) { const e = { title, description: 'x', color: 5 }; assert.equal(talk(e, 'member'), e); }
    // 투표 질문은 그대로 질문 자리에
    const p = talk({ title: '📊 저녁 뭐 먹을까?', footer: { text: '버튼을 누르면 투표하고, 다시 누르면 취소돼요.' } }, 'member');
    assert.equal(p.author.name, '저녁 뭐 먹을까?');
    assert.equal(talk({ title: '🎉 추첨 이벤트 🎉', description: '**경품:** 문화상품권', fields: [{ name: '당첨자 수', value: '2명' }] }, 'member').title, '문화상품권을 2명에게 드려요');
    assert.equal(talk({ title: '🔊 스튜디오 민 · TTS', fields: [{ name: '연결', value: '<#1> · 대기' }, { name: '💬 지금 읽는 말', value: '지금 읽는 문장이 없어요.' }] }, 'member').title, '음성방에서 글을 기다리고 있어요');
    assert.match(talk({ author: { name: '민준' }, fields: [{ name: '레벨', value: '**12**' }, { name: '순위', value: '1위' }] }, 'member').title, /민준 님은 레벨 12예요/);
});

test('메시지 표: 서버 기록 제목이 모두 표에 있어요', () => {
    const log = fs.readFileSync(path.join(root, 'src/services/serverLog.ts'), 'utf8');
    const titles = [...log.matchAll(/setTitle\(([^)]*)\)/g)].flatMap(m => [...m[1].matchAll(/'([^']*[가-힣][^']*)'/g)].map(x => x[1]))
        .concat([...log.matchAll(/(?:sticker|emoji|scheduled|stage)\w+: '([^']+)'/g)].map(m => m[1]).filter(t => /^[^가-힣\w]/.test(t)));
    assert.ok(titles.length > 25);
    for (const t of new Set(titles)) assert.ok(TALK.some(([re]) => re.test(t)), `${t} 제목이 표에 없어요`);
});

test('보내기 직전에 바꾸고, 꺼져 있으면 예전 모양 그대로 나가요', () => {
    const client = { options: {} }; setBots(client, null); installTalk(); installTalk();
    const send = () => { const p = new MessagePayload({ client }, { embeds: [new EmbedBuilder().setTitle('🛍️ 포인트 상점').setDescription('물건')] }); p.resolveBody(); return p.body.embeds[0]; };
    setNewDesign({ messages: false }); assert.equal(send().title, '🛍️ 포인트 상점');
    setNewDesign({ messages: true }); const e = send();
    assert.deepEqual([e.author.name, e.title, e.description], ['포인트로 뭘 살 수 있어?', '아래에서 골라 보세요', '물건']);
});

// 1-2 사용자 요청: 안에 기능이 여러 개인 화면은 위쪽 탭 대신 왼쪽 메뉴 아래로 세부 항목이 펼쳐져요.
test('세부 항목은 왼쪽 메뉴 아래로 펼쳐지고, 가이드도 그곳을 짚어요', () => {
    const js = fs.readFileSync(path.join(root, 'public/js/ask.js'), 'utf8'), css = fs.readFileSync(path.join(root, 'public/css/ask.css'), 'utf8');
    assert.match(css, /#kx_tabs,:root\.ask \.pt-tabs\{display:none\}/); assert.match(js, /kxTabs\(p\)\.map/); assert.match(js, /PT_TABS\.map/);
    // 컴퓨터에서는 메뉴를 한 번만 눌러도 화면이 열려요. 펼치기만 하는 것은 휴대폰이거나 이미 열어 둔 화면일 때뿐이에요.
    assert.ok(js.includes('if (more && (narrow.matches || p === page)) spread(wide === p ? \'\' : p); else pick(p);'));
    const { SCREENS } = require('../dist/features/meta'), ids = new Set(SCREENS.flatMap(s => s.tabs.map(t => t.id)));
    const at = [...fs.readFileSync(path.join(root, 'src/services/guides.ts'), 'utf8').matchAll(/#(\w+) \[data-kt="(\w+)"\]/g)]; assert.ok(at.length > 40);
    for (const [, box, id] of at) { assert.equal(box, 'nav', id + '는 왼쪽 메뉴를 짚어야 해요'); assert.ok(ids.has(id), id); }
});

// 1-2 사용자 요청: 컴퓨터에서 왼쪽 메뉴를 안 쓰면 10초 뒤 아이콘만 남고, 많이 쓰는 기능과 다크 모드는 숨겨요.
test('왼쪽 메뉴는 컴퓨터에서만 10초 뒤에 접히고, 가이드가 짚을 때는 펼쳐져요', () => {
    const read = f => fs.readFileSync(path.join(root, 'public', f), 'utf8'), js = read('js/cloud.js'), css = read('css/cloud.css');
    assert.match(js, /WAIT = 10000/); assert.match(js, /if \(narrow\.matches\) return; if \(busy\(\)\)/);
    assert.match(css, /\.cl-mini \.ak-side :is\(\.ak-tm,\.navnote,\.theme\)\{max-height:0;opacity:0/);
    assert.match(read('js/guide.js'), /if \(at && window\.SIDE\) \{ if \(SIDE\.open\(\)\)/);
    // 접힌 모양은 컴퓨터 너비 안에만 적어요
    const from = css.indexOf('/* 접힌 메뉴'), wide = css.lastIndexOf('@media', from); assert.ok(from > 0); assert.match(css.slice(wide, wide + 30), /min-width:901px/);
});
