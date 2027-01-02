// 개발자 화면 '봇 상태': 서버 수와 인원, 두 봇 사용량, 컴퓨터 상태를 보고 점검하고 고쳐요. 서버 쪽은 src/web/apiHealth.ts예요.
(() => {
  let D = null, C = null, checkedAt = 0, timer = 0, busy = '', drawn = '', lost = false, shape = '';
  // 우리 서버 빼고 보기. 고른 것은 이 브라우저에 기억해요.
  const SKIP = { none: ['모든 서버 보기', '우리 서버까지 모두 더해요.', [], ''], clove: ['클로버 서버만 제외', '서포트 서버는 그대로 보여요.', ['clove'], '클로버 서버를'], support: ['서포트 서버만 제외', '클로버 서버는 그대로 보여요.', ['support'], '서포트 서버를'], both: ['둘 다 제외', '다른 서버만 보여요.', ['clove', 'support'], '클로버와 서포트 서버를'] };
  let skip = localStorage.getItem('bhSkip'), asked = 0; if (!Object.prototype.hasOwnProperty.call(SKIP, skip)) skip = 'none';
  const call = async (name, body) => (await act('dev.health.' + name, body || {})).result;
  const N = n => Math.round(Number(n || 0)).toLocaleString('ko-KR'), here = () => page === 'devhealth' && $('bh');
  const size = n => { for (const [u, k] of [['TB', 2 ** 40], ['GB', 2 ** 30], ['MB', 2 ** 20], ['KB', 1024]]) if (n >= k) return (n / k >= 100 ? Math.round(n / k) : (n / k).toFixed(1).replace(/\.0$/, '')) + u; return Math.round(n) + 'B'; };
  const ago = t => { const m = Math.floor(Math.max(0, D.at - t) / 60000), h = Math.floor(m / 60), d = Math.floor(h / 24); return d ? d + '일 ' + (h % 24 ? h % 24 + '시간' : '') : h ? h + '시간 ' + (m % 60 ? m % 60 + '분' : '') : Math.max(1, m) + '분'; };
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0, lv = (v, w, b) => v >= b ? 'bad' : v >= w ? 'warn' : '';
  const MARK = { ok: ['✓', '괜찮아요'], warn: ['!', '살펴보기'], bad: ['✕', '고쳐야 해요'] };
  const FIX = { ram: '램 비우기', logs: '로그 정리하기', tidy: '남은 파일 지우기', commands: '명령어 다시 올리기', voice: '멈춘 음성 끊기', restart: '봇 다시 켜기' };
  const ASK = { restart: '두 봇을 다시 켤까요? 1분쯤 모든 서버에서 봇이 멈추고, 읽고 있던 TTS도 끊겨요.', logs: '오래된 로그를 지우고 최근 것만 남길까요? 지운 로그는 되돌릴 수 없어요.' };
  const fixBtn = (op, cls) => '<button type="button" class="' + cls + '" data-fix="' + op + '"' + (busy ? ' disabled' : '') + '>' + (busy === op ? '하는 중…' : FIX[op]) + '</button>';
  const big = (l, v, u, s, cls = 'bh-big') => '<div><div class="bh-l">' + l + '</div><div class="' + cls + '">' + v + '<small>' + u + '</small></div>' + (s ? '<div class="bh-s">' + s + '</div>' : '') + '</div>';
  const plus = n => n ? (n > 0 ? '+' : '-') + N(Math.abs(n)) : '그대로';

  function total() {
    const [a, b] = D.bots, p = D.people;
    return '<div class="bh-2"><div class="bh-c">' + big('들어가 있는 서버', N(D.servers), '개', esc(a.name) + ' ' + N(a.servers) + '개' + (b.configured ? ', ' + esc(b.name) + ' ' + N(b.servers) + '개, 둘 다 있는 서버 ' + N(D.both) + '개' : '') + (D.week ? '<br>일주일 전보다 ' + plus(D.week.servers) : '')) + '</div>'
      + '<div class="bh-c">' + big('함께하는 인원', N(D.members), '명', '' + (SKIP[skip][3] ? SKIP[skip][3] + ' 뺀 ' : '모든 ') + '서버의 인원을 더한 수예요.' + (D.week ? ' 일주일 전보다 ' + plus(D.week.members) : ''))
      + '<div class="bh-s">' + (D.counting ? '겹치는 사람을 빼고 세는 중이에요…' : p ? '봇을 빼고 겹치는 사람을 한 번만 세면 <b>' + N(p.people) + '명</b>이에요. (' + kst(p.at) + '에 셈' + (p.failed ? ', 서버 ' + p.failed + '개는 못 셌어요' : '') + ')' : '겹치는 사람을 뺀 수는 아직 세지 않았어요.') + ' <button type="button" class="link" id="bh_count"' + (D.counting ? ' disabled' : '') + '>' + (p ? '다시 세기' : '지금 세기') + '</button></div></div></div>';
  }
  const ring = (v, t, l, s, st) => '<div class="bh-c bh-r"><svg viewBox="0 0 140 92" role="img" aria-label="' + l + ' ' + t + '"><path d="M18 80A54 54 0 0 1 122 80" pathLength="100" class="bh-t"/>' + (v > 0 ? '<path d="M18 80A54 54 0 0 1 122 80" pathLength="100" class="bh-f ' + st + '" stroke-dasharray="' + Math.min(100, Math.max(1, v)) + ' 200"/>' : '') + '<text x="70" y="76">' + t + '</text></svg><div class="bh-l">' + l + '</div><div class="bh-s">' + s + '</div></div>';
  function computer() {
    const c = D.cpu.now, r = pct(D.ram.used, D.ram.total), d = D.disk && pct(D.disk.used, D.disk.total), ping = Math.max(...D.bots.map(b => b.ping ?? -1)), cs = lv(D.cpu.recent || c, 75, 92), rs = lv(r, 85, 94);
    return '<div class="bh-4">' + ring(c, Math.round(c) + '%', 'CPU', '최근 5분 평균 ' + Math.round(D.cpu.recent || c) + '%', cs) + ring(r, r + '%', '램', size(D.ram.total) + ' 중 ' + size(D.ram.used) + '<br>봇이 쓰는 램 ' + size(D.ram.bot), rs)
      + (D.disk ? ring(d, d + '%', '저장 공간', size(D.disk.total) + ' 중 ' + size(D.disk.used), lv(d, 80, 92)) : '') + ring(ping < 0 ? 0 : ping / 5, ping < 0 ? '-' : ping + 'ms', '응답 속도', ping < 0 ? '재는 중이에요' : ping < 400 ? '빨라요' : '느려요', lv(ping, 400, 1500)) + '</div>';
  }
  const bot = b => '<div class="bh-c"><div class="bh-h"><img src="/img/face-' + b.role + '.webp" alt=""><div><h2>' + esc(b.name) + '</h2><div class="bh-s">' + (b.online ? (b.since ? ago(b.since) + '째 켜져 있어요' : '켜져 있어요') : b.configured ? '디스코드에 붙어 있지 않아요' : '아직 연결하지 않았어요') + '</div></div><span class="bh-tag ' + (b.online ? 'ok' : 'bad') + '">' + (b.online ? '일하는 중' : '꺼짐') + '</span></div>'
    + '<div class="bh-in">' + big('서버', N(b.servers), '개', '', 'bh-mid') + big('인원', N(b.members), '명', '', 'bh-mid') + big('오늘 쓴 횟수', N(b.today), '번', '7일 동안 ' + N(b.week) + '번', 'bh-mid') + big('응답 속도', b.ping === null ? '-' : b.ping, b.ping === null ? '' : 'ms', '', 'bh-mid') + '</div></div>';
  const both = () => '<div class="bh-2">' + D.bots.map(bot).join('') + '</div>';
  function check() {
    const bad = C ? C.filter(x => x.state !== 'ok').length : 0;
    return '<div class="bh-c"><div class="bh-h"><div><h2>' + (!C ? '점검하고 있어요…' : bad ? C.length + '가지 가운데 ' + bad + '가지를 살펴봐 주세요' : C.length + '가지 모두 괜찮아요') + '</h2>' + (C ? '<div class="bh-s">' + kst(checkedAt) + '에 점검했어요.</div>' : '') + '</div><button type="button" class="primary" id="bh_check"' + (busy ? ' disabled' : '') + '>' + (busy === 'check' ? '점검하는 중…' : '지금 점검하기') + '</button></div>'
      + (C || []).map(c => '<div class="bh-row"><span class="bh-m ' + c.state + '" role="img" aria-label="' + MARK[c.state][1] + '">' + MARK[c.state][0] + '</span><div><div class="bh-l">' + esc(c.label) + '</div><div class="bh-s">' + esc(c.text) + '</div></div>' + (c.fix && (c.fix !== 'restart' || D.canRestart) ? fixBtn(c.fix, 'small primary') : '') + '</div>').join('') + '</div>';
  }
  const fix = () => '<div class="bh-c"><h2>고치기</h2><p class="bh-s">느리거나 이상할 때 위에서부터 눌러 보세요.</p><div class="bh-b">' + ['ram', 'voice', 'commands', 'tidy'].map(o => fixBtn(o, '')).join('') + (D.logs ? fixBtn('logs', '') : '') + (D.canRestart ? fixBtn('restart', 'danger') : '') + '</div></div>';
  function usage() {
    const row = (l, v, s) => '<div class="bh-row"><div><div class="bh-l">' + l + '</div><div class="bh-s">' + s + '</div></div><b class="bh-v">' + v + '</b></div>';
    const since = D.net.since && D.net.since.slice(8) !== '01' ? +D.net.since.slice(5, 7) + '월 ' + +D.net.since.slice(8) + '일부터 센 값이에요.' : '이번 달 1일부터 센 값이에요.';
    return '<div class="bh-c"><h2>데이터 사용량</h2>' + (D.net.known ? row('이번 달 인터넷', size(D.net.month), '주고받은 양을 더했어요. ' + since) + row('오늘 인터넷', size(D.net.today), '오늘 0시부터 센 값이에요.') : '') + row('봇이 저장한 기록', size(D.data.size), '파일 ' + N(D.data.count) + '개예요. 설정, 레벨, 펫 같은 기록이에요.') + (D.logs ? row('로그', size(D.logs), '봇이 한 일과 오류를 적은 파일이에요.') : '') + '</div>';
  }
  // 하루 그래프. 기록이 끊긴 곳(봇이 꺼져 있던 때)은 잇지 않아요.
  const G4 = [['cpu', 'CPU', v => Math.round(v) + '%', 100], ['ram', '램', v => Math.round(v) + '%', 100], ['net', '인터넷 사용량', v => '5분에 ' + size(v), 0], ['ping', '응답 속도', v => v + 'ms', 0]];
  // 저장된 점 뒤에 지금 값을 이어서, 그래프 끝이 늘 지금이에요.
  const points = () => [...D.points.filter(p => p.at > D.at - 864e5), { at: D.at, cpu: D.cpu.now, ram: D.ram.used / D.ram.total * 100, net: null, ping: D.bots.reduce((a, b) => b.ping === null ? a : Math.max(a ?? 0, b.ping), null) }];
  function graphs() {
    const pts = points(), W = 420, H = 92;
    if (pts.length < 3) return '<div class="bh-c"><h2>하루 그래프</h2><p class="bh-s">5분마다 하나씩 기록해요. 조금 뒤부터 그래프가 보여요.</p></div>';
    const t0 = pts[0].at, span = Math.max(1, pts.at(-1).at - t0);
    return '<div class="bh-2">' + G4.filter(g => g[0] !== 'net' || D.net.known).map(([k, name, fmt, max]) => {
      const a = pts.filter(p => p[k] !== null), top = max || Math.max(1, ...a.map(p => p[k])) * 1.15, x = p => (p.at - t0) / span * W, y = p => H - p[k] / top * (H - 8);
      const parts = []; a.forEach((p, i) => { if (!i || p.at - a[i - 1].at > 9e5) parts.push([]); parts.at(-1).push(p); });
      const d = parts.map(s => 'M' + s.map(p => x(p).toFixed(1) + ' ' + y(p).toFixed(1)).join('L')).join(''), fill = parts.map(s => 'M' + x(s[0]).toFixed(1) + ' ' + H + 'L' + s.map(p => x(p).toFixed(1) + ' ' + y(p).toFixed(1)).join('L') + 'L' + x(s.at(-1)).toFixed(1) + ' ' + H + 'Z').join(''), last = a.at(-1);
      return '<div class="bh-c"><div class="bh-h"><h2>' + name + '</h2><b class="bh-v" data-now="' + k + '">' + (last ? fmt(last[k]) : '-') + '</b></div>' + (last ? '<svg class="bh-g" data-k="' + k + '" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="' + name + ' 그래프. 가장 높을 때 ' + fmt(Math.max(...a.map(p => p[k]))) + '"><path class="ar" d="' + fill + '"/><path class="ln" d="' + d + '"/><line class="cx" y1="0" y2="' + H + '" x1="-9" x2="-9"/></svg><div class="bh-ax"><span>' + kst(t0) + '</span><span>지금</span></div>' : '') + '</div>';
    }).join('') + '</div>';
  }
  // 서버 목록. 서버 탭에서는 모두·민쭌봇·만준봇으로 골라 보고, 두 봇 탭에서는 봇마다 나란히 보여요.
  const ROLES = ['member', 'manager'], inBot = r => D.list.filter(s => s[r]), named = r => esc(BOTS[r].name);
  const none = () => '<p class="bh-s">' + (skip === 'none' ? '들어가 있는 서버가 없어요.' : '제외한 서버 말고는 들어가 있는 서버가 아직 없어요.') + '</p>';
  let only = 'all';
  const servers = () => {
    const rows = only === 'all' ? D.list : inBot(only);
    return '<div class="bh-c" id="bh_list"><h2>서버 목록</h2><div class="bh-tabs bh-only" role="group" aria-label="어느 봇의 서버를 볼지 고르기">' + ['all', ...ROLES].map(r => '<button type="button" id="bh_o_' + r + '" data-only="' + r + '" aria-pressed="' + (r === only) + '">' + (r === 'all' ? '모두 ' + N(D.list.length) : named(r) + ' ' + N(inBot(r).length)) + '</button>').join('') + '</div>'
      + (!rows.length ? none() : '<p class="bh-s">' + (only === 'all' ? '두 봇 가운데 하나라도 들어가 있는 서버예요.' : named(only) + '이 들어가 있는 서버예요.') + ' 인원이 많은 순서예요.</p><div class="bh-sc"><table><thead><tr><th>서버</th><th class="n">인원</th><th class="n">오늘 쓴 횟수</th><th class="n">들어간 봇</th></tr></thead><tbody>'
      + rows.map(s => '<tr><td>' + esc(s.name) + '</td><td class="n">' + N(s.members) + '명</td><td class="n">' + N(s.today) + '번</td><td class="n">' + (s.member && s.manager ? '둘 다' : named(s.manager ? 'manager' : 'member')) + '</td></tr>').join('') + '</tbody></table></div>') + '</div>';
  };
  const byBot = () => '<div class="bh-2">' + ROLES.map(r => { const rows = inBot(r), other = ROLES.find(x => x !== r);
    return '<div class="bh-c" id="bh_in_' + r + '"><h2>' + named(r) + '이 들어간 서버</h2><p class="bh-s">' + N(rows.length) + '개예요. 이 가운데 ' + named(other) + ' 없이 혼자 있는 서버는 ' + N(rows.filter(s => !s[other]).length) + '개예요.</p>'
      + (!rows.length ? '' : '<div class="bh-sc"><table><thead><tr><th>서버</th><th class="n">인원</th></tr></thead><tbody>' + rows.map(s => '<tr><td>' + esc(s.name) + (s[other] ? '' : ' <span class="bh-one">' + named(r) + '만</span>') + '</td><td class="n">' + N(s.members) + '명</td></tr>').join('') + '</tbody></table></div>') + '</div>'; }).join('') + '</div>';
  const errs = () => '<details class="bh-c" id="bh_err"><summary><h2>최근 오류</h2><span class="bh-s">' + (D.errors.length ? D.errors.length + '번' : '없어요') + '</span></summary>' + (D.errors.length ? '<div class="bh-sc">' + D.errors.map(e => '<div class="bh-row"><div><div class="bh-s">' + kst(e.at) + '</div><div class="bh-e">' + esc(e.text) + '</div></div></div>').join('') + '</div>' : '<p class="bh-s">봇을 켠 뒤로 난 오류가 없어요.</p>') + '</details>';

  // 보기 다섯 가지. 고른 보기는 이 브라우저에 기억해요.
  const TABS = {
    all: ['한눈에', () => total() + computer() + '<div class="bh-3"><div>' + check() + '</div><div>' + fix() + usage() + '</div></div>'],
    check: ['점검표', () => check() + fix() + errs()],
    bots: ['두 봇', () => both() + byBot() + total() + usage()],
    graph: ['그래프', () => computer() + graphs() + usage()],
    servers: ['서버', () => total() + servers()],
  };
  let tab = localStorage.getItem('bhTab'); if (!Object.prototype.hasOwnProperty.call(TABS, tab)) tab = 'all';
  const tabs = () => '<div class="bh-tabs" role="group" aria-label="보기 고르기">' + Object.entries(TABS).map(([k, t]) => '<button type="button" id="bh_t_' + k + '" data-tab="' + k + '" aria-pressed="' + (k === tab) + '">' + t[0] + '</button>').join('') + '</div>';
  const top = () => '<div class="bh-top">' + tabs() + '<span class="bh-live' + (lost ? ' lost' : '') + '">' + (lost ? '다시 잇는 중' : '실시간') + '</span><button type="button" id="bh_skip"' + (skip === 'none' ? '' : ' class="on"') + ' aria-haspopup="dialog">' + (skip === 'none' ? '우리 서버 제외하기' : SKIP[skip][3].slice(0, -1) + ' 제외 중') + '</button></div>';
  function askSkip() {
    $('bh_ask')?.remove();
    document.body.insertAdjacentHTML('beforeend', '<dialog id="bh_ask" class="bh-ask" aria-labelledby="bh_ask_h"><h2 id="bh_ask_h">어느 서버를 제외할까요?</h2><p class="bh-s">서버 수, 인원, 쓴 횟수, 서버 목록에서 빼요. CPU, 램, 인터넷은 서버별로 나눌 수 없어서 그대로예요.</p>'
      + Object.entries(SKIP).map(([k, s]) => '<button type="button" class="bh-o" data-skip="' + k + '" aria-pressed="' + (k === skip) + '"><b>' + s[0] + '</b><span>' + s[1] + '</span></button>').join('') + '<button type="button" id="bh_ask_x">닫기</button></dialog>');
    const d = $('bh_ask'), shut = () => d.close();
    d.onclose = () => { d.remove(); $('bh_skip')?.focus({ preventScroll: true }); };
    d.onclick = e => { if (e.target === d) shut(); }; $('bh_ask_x').onclick = shut;
    for (const b of d.querySelectorAll('[data-skip]')) b.onclick = () => { skip = b.dataset.skip; localStorage.setItem('bhSkip', skip); shut(); load(); };
    d.showModal(); d.querySelector('[aria-pressed=true]').focus();
  }

  // 바뀐 글자와 그림만 고쳐요. 통째로 다시 그리면 누르던 버튼이나 펼친 칸, 스크롤이 몇 초마다 풀려요.
  function patch(a, b) {
    for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && name !== 'open') a.removeAttribute(name);
    for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
    const now = [...a.childNodes], next = [...b.childNodes];
    next.forEach((n, i) => { const o = now[i]; if (!o) a.append(n); else if (o.nodeName !== n.nodeName) o.replaceWith(n); else if (n.nodeType === 1) patch(o, n); else if (o.data !== n.data) o.data = n.data; });
    for (const o of now.slice(next.length)) o.remove();
  }
  function draw() {
    const el = here(); if (!el || !D) return;
    const html = top() + TABS[tab][1]();
    if (html === drawn && el.childElementCount > 1) return;
    const same = tab + only + skip;
    if (drawn && shape === same) { const box = document.createElement('div'); box.innerHTML = html; const top = document.createElement('div'); top.id = 'bh'; top.className = el.className; top.append(...box.childNodes); patch(el, top); }
    else { const on = document.activeElement?.id; el.innerHTML = html; if (on) $(on)?.focus({ preventScroll: true }); }
    drawn = html; shape = same;
    for (const b of el.querySelectorAll('[data-tab]')) b.onclick = () => { tab = b.dataset.tab; localStorage.setItem('bhTab', tab); draw(); };
    for (const b of el.querySelectorAll('[data-only]')) b.onclick = () => { only = b.dataset.only; draw(); };
    $('bh_skip').onclick = askSkip;
    if ($('bh_check')) $('bh_check').onclick = () => checkNow();
    if ($('bh_count')) $('bh_count').onclick = async e => { e.target.disabled = true; toast('모든 서버를 훑어서 세고 있어요.'); try { await call('people'); toast('다 셌어요.'); } catch (x) { toast(x.message, 1); } load(); };
    for (const b of el.querySelectorAll('[data-fix]')) b.onclick = () => fixNow(b.dataset.fix);
    for (const g of el.querySelectorAll('.bh-g')) {
      const [k, , fmt] = G4.find(x => x[0] === g.dataset.k), now = el.querySelector('[data-now="' + k + '"]'), was = now.textContent, pts = points(), t0 = pts[0].at, span = pts.at(-1).at - t0, line = g.querySelector('.cx');
      g.onpointermove = e => { const r = g.getBoundingClientRect(), t = t0 + (e.clientX - r.left) / r.width * span, p = pts.filter(q => q[k] !== null).reduce((a, b) => Math.abs(b.at - t) < Math.abs(a.at - t) ? b : a), x = (p.at - t0) / span * 420; line.setAttribute('x1', x); line.setAttribute('x2', x); now.textContent = kst(p.at) + ' · ' + fmt(p[k]); };
      g.onpointerleave = () => { line.setAttribute('x1', -9); line.setAttribute('x2', -9); now.textContent = was; };
    }
  }
  // 고르는 사이에 늦게 온 예전 답은 버려요.
  async function load() {
    const n = ++asked;
    try {
      const d = await call('info', { skip: SKIP[skip][2], have: D?.points.at(-1)?.at }); if (n !== asked) return;
      d.points ??= D.points; D = d; lost = false; draw();
    } catch (e) { if (n !== asked) return; lost = true; const el = here(); if (D) draw(); else if (el) el.innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; }
  }
  async function checkNow() { if (busy) return; busy = 'check'; draw(); try { C = await call('check'); checkedAt = Date.now(); } catch (e) { toast(e.message, 1); } busy = ''; await load(); draw(); }
  // 보고 있을 때만 새로 받아요. 다른 화면이나 다른 탭으로 가면 멈추고, 돌아오면 바로 이어져요.
  const LIVE = 3000, RECHECK = 60000, watching = () => here() && !document.hidden;
  let checking = false;
  async function quietCheck() { if (checking || busy) return; checking = true; try { const c = await call('check'); if (!busy) { C = c; checkedAt = Date.now(); } } catch { /* 다음 차례에 다시 해요 */ } checking = false; }
  async function live() {
    clearTimeout(timer); if (!watching()) return;
    if (!busy && !$('bh').querySelector('.bh-g:hover')) { if (C && Date.now() - checkedAt > RECHECK) void quietCheck(); await load(); }
    clearTimeout(timer); if (watching()) timer = setTimeout(live, LIVE);
  }
  document.addEventListener('visibilitychange', () => { if (watching()) live(); else clearTimeout(timer); });
  async function fixNow(op) {
    if (busy || (ASK[op] && !confirm(ASK[op]))) return;
    busy = op; draw();
    try { const r = await call('fix', { op }); if (r.checks) { C = r.checks; checkedAt = Date.now(); } toast(r.message); } catch (e) { toast(e.message, 1); }
    busy = ''; await load(); draw();
  }

  VIEWS.devhealth = () => '<div class="intro"><h1>봇 상태</h1><p class="muted">두 봇이 몇 명과 함께하는지, 봇이 도는 컴퓨터가 괜찮은지 보고 바로 고쳐요.</p></div><div id="bh" class="bh"><div class="empty">불러오는 중…</div></div>';
  VIEWS.devhealth.after = () => {
    drawn = '';
    live().then(() => { if (D && !C && here()) checkNow(); });
  };
})();
