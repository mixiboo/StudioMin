'use strict';
// 메뉴 가이드: 화면마다 붙는 '가이드' 버튼, 오른쪽에서 열리는 설명, 화면에서 한 단계씩 짚어 주기, 가이드 메뉴.
// 내용은 서버의 src/services/guides.ts에서 받아요. admin.html의 전역 함수(render, go, api, esc 등)를 함께 써요.
(() => {
  const GD = { level: '', list: null, start: [], load: null, tour: null };
  const ls = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
  const seen = () => ls('guideSeen', []);
  const markSeen = id => { const s = seen(); if (!s.includes(id)) localStorage.setItem('guideSeen', JSON.stringify([...s, id])); };
  const strip = s => s.replace(/\s+/g, '').toLowerCase();
  const levelKey = () => (G ? G.level : '') + (me && me.viewAsUser ? 'v' : '') + (me && me.developer ? 'd' : '') + JSON.stringify(G && G.perm ? G.perm.can : '');

  function load() {
    const key = levelKey();
    if (GD.list && GD.level === key) return Promise.resolve(GD.list);
    if (GD.load && GD.level === key) return GD.load;
    GD.level = key; GD.list = null;
    return GD.load = api('/api/guides?guildId=' + guildId).then(d => { if (GD.level === key) { GD.list = d.guides; GD.start = d.start || []; GD.about = d.about; } return d.guides; }).finally(() => { GD.load = null; });
  }
  // 가이드가 아직 없는 새 메뉴는 화면 소개로 짧게 보여 줘요.
  function guideFor(id) {
    const g = GD.list && GD.list.find(x => x.id === id); if (g) return g;
    const info = PAGE_INFO[id], name = pageName(id); if (!name) return null;
    return { id, group: '', emoji: '📖', label: name, what: info ? info[0] : name + ' 화면이에요.', steps: info ? info[1].map(t => ({ text: t })) : [], tips: [], faq: [], short: true };
  }

  // ── 화면 위쪽 버튼 ──
  const book = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5C10 5 7.3 4.5 4 4.5v13c3.3 0 6 .5 8 2 2-1.5 4.7-2 8-2v-13c-3.3 0-6 .5-8 2zM12 6.5v13"/></svg>';
  function addButton() {
    const c = $('content'); if (!c || page === 'guide' || c.querySelector('.gd-btn')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'gd-btn'; b.innerHTML = book + '<span>가이드</span>'; b.title = '이 화면 사용법 보기';
    b.onclick = () => open(page);
    const p = c.querySelector('.pbanner .pbt'), bb = c.querySelector('.bbanner'), intro = c.querySelector('.intro');
    if (p) p.appendChild(b); else if (bb) { b.classList.add('on-pic'); bb.appendChild(b); } else if (intro) intro.appendChild(b); else c.prepend(b);
  }

  // ── 오른쪽 설명 ──
  let lastFocus = null;
  function drawer() {
    let d = $('gd_drawer'); if (d) return d;
    document.body.insertAdjacentHTML('beforeend', '<div id="gd_drawer" class="gd-drawer" role="dialog" aria-label="가이드" tabindex="-1" inert></div>');
    d = $('gd_drawer');
    d.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    return d;
  }
  function detail(g, here) {
    const canTour = g.steps.some(s => s.at);
    return '<div class="gd-head"><span class="gd-emoji" aria-hidden="true">' + esc(g.emoji) + '</span><div><h2>' + esc(g.label) + '</h2>' + (g.group ? '<span class="muted">' + esc(g.group) + '</span>' : '') + '</div><button type="button" class="gd-x" aria-label="가이드 닫기">✕</button></div>'
      + '<div class="gd-body"><p class="gd-what">' + esc(g.what) + '</p>'
      + (g.short ? '<h3>이 화면에서 하는 일</h3><ul class="gd-tips">' + g.steps.map(s => '<li>' + esc(s.text) + '</li>').join('') + '</ul>'
        : '<h3>이렇게 해요</h3><ol class="gd-steps">' + g.steps.map((s, n) => '<li><span>' + esc(s.text) + '</span>' + (s.at ? '<button type="button" class="small gd-at" data-n="' + n + '">어디예요?</button>' : '') + '</li>').join('') + '</ol>')
      + (g.tips.length ? '<h3>알아 두면 좋아요</h3><ul class="gd-tips">' + g.tips.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul>' : '')
      + (g.faq.length ? '<h3>자주 묻는 질문</h3>' + g.faq.map(([q, a]) => '<details><summary>' + esc(q) + '</summary><p>' + esc(a) + '</p></details>').join('') : '')
      + (g.command ? '<h3>디스코드에서는</h3><button type="button" class="gd-cmd" title="눌러서 복사해요"><code>' + esc(g.command) + '</code><span>복사</span></button>' : '')
      + '</div><div class="gd-foot">' + (canTour ? '<button type="button" class="primary gd-go">화면에서 따라 하기</button>' : here ? '' : '<button type="button" class="primary gd-open">이 화면 열기</button>')
      + (page === 'guide' ? '' : '<button type="button" class="gd-all">다른 메뉴 가이드</button>') + '</div>';
  }
  async function open(id) {
    const d = drawer(); lastFocus = document.activeElement; endTour();
    d.innerHTML = '<div class="gd-body"><div class="sk sk-h"></div><div class="sk sk-p"></div><div class="sk sk-line"></div><div class="sk sk-line"></div></div>';
    d.classList.add('open'); d.inert = false; document.documentElement.classList.add('gd-on');
    try { await load(); } catch (e) { toast(e.message, 1); }
    const g = guideFor(id); if (!g) return close();
    d.innerHTML = detail(g, page === id); d.dataset.id = id; d.scrollTop = 0; d.focus({ preventScroll: true });
    markSeen(id); if (page === 'guide') marks();
    d.querySelector('.gd-x').onclick = close;
    for (const b of d.querySelectorAll('.gd-at')) b.onclick = () => tour(g, +b.dataset.n, true);
    const go1 = d.querySelector('.gd-go'), op = d.querySelector('.gd-open'), all = d.querySelector('.gd-all'), cmd = d.querySelector('.gd-cmd');
    if (go1) go1.onclick = () => tour(g, 0);
    if (op) op.onclick = () => { close(); go(g.id); };
    if (all) all.onclick = () => { close(); go('guide'); };
    if (cmd) cmd.onclick = () => copy(g.command, '명령어를 복사했어요. 디스코드 채팅 칸에 붙여 넣어 주세요.');
  }
  function close() {
    const d = $('gd_drawer'); if (!d || !d.classList.contains('open')) return;
    d.classList.remove('open'); d.inert = true; document.documentElement.classList.remove('gd-on');
    if (lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true });
  }
  async function copy(text, ok) {
    try { await navigator.clipboard.writeText(text); toast(ok); }
    catch { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); const did = document.execCommand('copy'); t.remove(); toast(did ? ok : '복사하지 못했어요. 직접 골라서 복사해 주세요.', did ? 0 : 1); }
  }

  // ── 화면에서 짚어 주기 ──
  /** at: '#아이디'·'.클래스'는 그대로 찾고, 글자는 그 글자로 시작하는 카드 제목을 찾아요. */
  function find(at) {
    if (!at) return null;
    const vis = e => e && e.getClientRects().length > 0;
    if (/^[#.]/.test(at)) {
      for (const e of document.querySelectorAll(at)) {
        // 스위치로 숨긴 체크 칸이나 꾸민 고르기 메뉴는 보이는 바깥쪽을 짚어요.
        const box = e.matches('input[type=checkbox],input[type=radio],input[type=file]') ? e.closest('label') || e : e.matches('select.native') ? e.parentElement.querySelector('.dd') || e.parentElement : e;
        if (vis(box)) return box;
      }
      return null;
    }
    const k = strip(at);
    for (const h of document.querySelectorAll('#content h2, #content h3, #content .pl-h')) if (vis(h) && strip(h.textContent).startsWith(k)) return h.closest('.card') || h.parentElement;
    return null;
  }
  function tour(g, n, one) {
    close(); endTour();
    const start = () => {
      document.body.insertAdjacentHTML('beforeend', '<div id="gd_ring" class="gd-ring" aria-hidden="true"></div><div id="gd_pop" class="gd-pop" role="dialog" aria-live="polite" tabindex="-1"></div>');
      const ready = VIEWS[g.id] && VIEWS[g.id].tour; if (ready) ready(); // 화면이 짚을 곳을 먼저 준비해요
      GD.tour = { g, n, one, el: null, timer: setInterval(place, 250) };
      addEventListener('scroll', place, true); addEventListener('resize', place); document.addEventListener('keydown', keys);
      step(n);
    };
    if (page !== g.id) { go(g.id); setTimeout(start, 450); } else start();
  }
  function keys(e) {
    const t = GD.tour; if (!t) return;
    if (e.key === 'Escape') { endTour(); return; }
    if (e.target.matches && e.target.matches('input,textarea,select')) return;
    if (e.key === 'ArrowRight' && t.n < t.g.steps.length - 1) step(t.n + 1); else if (e.key === 'ArrowLeft' && t.n > 0) step(t.n - 1);
  }
  function step(n) {
    const t = GD.tour; if (!t) return;
    t.n = n; const s = t.g.steps[n], last = n === t.g.steps.length - 1, p = $('gd_pop');
    // 왼쪽 메뉴에 있는 것을 짚을 때는 휴대폰에서 메뉴를 열어 줘요.
    const side = $('side'), at = s.at && /^#(nav|guild|quick|botsw)\b/.test(s.at); if (at && window.SIDE) { if (SIDE.open()) setTimeout(() => { if (GD.tour === t && t.n === n && t.el) { t.el.scrollIntoView({ block: 'center' }); place(); } }, 520); } if (at && window.SUBS) SUBS.open(page); if (side) side.classList.toggle('open', !!at && innerWidth <= 900);
    t.el = find(s.at);
    p.innerHTML = '<div class="gd-pt"><b>' + (n + 1) + ' / ' + t.g.steps.length + '</b><button type="button" class="gd-x" aria-label="그만 보기">✕</button></div><p>' + esc(s.text) + '</p>'
      + (s.at && !t.el ? '<p class="muted">지금 화면에는 이 칸이 보이지 않아요. 앞 단계를 먼저 하면 나와요.</p>' : '')
      + '<div class="gd-pb">' + (t.one ? '<button type="button" class="small primary gd-end">알겠어요</button>' : (n ? '<button type="button" class="small gd-prev">이전</button>' : '') + '<button type="button" class="small primary gd-next">' + (last ? '다 봤어요' : '다음') + '</button>') + '</div>';
    p.querySelector('.gd-x').onclick = endTour;
    const nx = p.querySelector('.gd-next'), pv = p.querySelector('.gd-prev'), en = p.querySelector('.gd-end');
    if (nx) nx.onclick = () => { if (last) { endTour(); toast('가이드를 끝까지 봤어요.'); } else step(n + 1); };
    if (pv) pv.onclick = () => step(n - 1);
    if (en) en.onclick = endTour;
    if (t.el) { const r = t.el.getBoundingClientRect(); t.el.scrollIntoView({ block: r.height > innerHeight * .6 ? 'start' : 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
    place(); p.focus({ preventScroll: true });
  }
  function place() {
    const t = GD.tour, ring = $('gd_ring'), p = $('gd_pop'); if (!t || !ring || !p) return;
    if (t.g.id !== page) { endTour(); return; }
    const s = t.g.steps[t.n]; if (s.at && (!t.el || !t.el.isConnected)) t.el = find(s.at);
    const w = p.offsetWidth, h = p.offsetHeight, m = 12;
    if (!t.el) { ring.classList.remove('on'); p.style.left = Math.max(m, (innerWidth - w) / 2) + 'px'; p.style.top = innerHeight - h - 24 + 'px'; return; }
    const r = t.el.getBoundingClientRect(), pad = 6;
    ring.classList.add('on'); Object.assign(ring.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
    // 아래, 위, 옆 순서로 자리가 있는 곳에 설명을 둬요. 자리가 없으면 화면 아래에 붙여요.
    let x = r.left, y = r.bottom + pad + m;
    if (y + h > innerHeight - m) y = r.top - pad - m - h;
    if (y < m) { y = Math.max(m, Math.min(innerHeight - h - m, r.top)); x = r.right + pad + m; if (x + w > innerWidth - m) x = r.left - pad - m - w; if (x < m) { x = innerWidth - w - m; y = innerHeight - h - m; } }
    p.style.left = Math.max(m, Math.min(innerWidth - w - m, x)) + 'px'; p.style.top = y + 'px';
  }
  function endTour() {
    const t = GD.tour; if (!t) return; GD.tour = null; clearInterval(t.timer);
    removeEventListener('scroll', place, true); removeEventListener('resize', place); document.removeEventListener('keydown', keys);
    for (const id of ['gd_ring', 'gd_pop']) { const e = $(id); if (e) e.remove(); }
  }

  // ── 가이드 메뉴 ──
  let q = '';
  const card = g => '<button type="button" class="gd-card" data-g="' + esc(g.id) + '"><span class="gd-emoji" aria-hidden="true">' + esc(g.emoji) + '</span><span class="gd-ct"><b>' + esc(g.label) + '</b><span>' + esc(g.what) + '</span></span><em hidden>봤어요</em></button>';
  function hits(list) {
    const k = strip(q); if (!k) return list;
    const has = s => strip(s).includes(k), score = g => has(g.label) ? 3 : has(g.what) ? 2 : has([...g.steps.map(s => s.text), ...g.tips, ...g.faq.flat(), g.command || ''].join(' ')) ? 1 : 0;
    return list.map(g => [g, score(g)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  }
  function listHtml() {
    const all = GD.list; if (!all) return '<div class="gd-cards">' + '<div class="sk sk-m"></div>'.repeat(6) + '</div>';
    const list = hits(all);
    if (q.trim()) return list.length ? '<h2 class="gd-gt">찾은 가이드 ' + list.length + '개</h2><div class="gd-cards">' + list.map(card).join('') + '</div>' : '<div class="card empty">' + esc(q) + '에 맞는 가이드가 없어요. 짧은 말로 다시 찾아 주세요. 예: 환영, 역할, 포인트</div>';
    const start = GD.start.map(id => all.find(g => g.id === id)).filter(Boolean);
    return (start.length ? '<div class="card gd-start"><h2>처음이라면 이 순서로 봐 주세요</h2><ol>' + start.map(g => '<li><button type="button" class="gd-s" data-g="' + esc(g.id) + '"><i aria-hidden="true"></i><span>' + esc(g.label) + '</span></button></li>').join('') + '</ol></div>' : '')
      + [...new Set(all.map(g => g.group))].map(gr => '<h2 class="gd-gt">' + esc(gr) + '</h2><div class="gd-cards">' + all.filter(g => g.group === gr).map(card).join('') + '</div>').join('');
  }
  // 만든 사람과 오픈소스 출처(디스코드 /도움말과 같은 내용)
  function aboutHtml() {
    const a = GD.about; if (!a || q.trim()) return '';
    const link = (u, t) => '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(t) + '</a>';
    return '<div class="card gd-about"><h2>만든 사람과 출처</h2><p>민쭌봇과 만준봇은 디스코드의 ' + esc(a.developer) + ' 님이 만들어요. 궁금한 점은 봇에게 DM을 보내거나 ' + link(a.support, '지원 서버') + '에 남겨 주세요.</p><p class="note">'
      + esc(a.source.author) + '의 ' + link(a.source.url, a.source.name) + ' (' + esc(a.source.license) + ' 라이선스)를 바탕으로 만들었어요. ' + link(a.repo, '소스 코드 보기') + '</p></div>';
  }
  function marks() { const s = seen(); for (const b of document.querySelectorAll('.gd-card,.gd-s')) { const did = s.includes(b.dataset.g); b.classList.toggle('did', did); const e = b.querySelector('em'); if (e) e.hidden = !did; } }
  function draw() { const l = $('gd_list'); if (!l) return; l.innerHTML = listHtml() + aboutHtml(); marks(); for (const b of l.querySelectorAll('[data-g]')) b.onclick = () => open(b.dataset.g); }
  VIEWS.guide = () => '<div class="intro"><h1>가이드</h1></div><div class="gd-find"><input id="gd_q" type="text" placeholder="하고 싶은 것을 적어 주세요. 예: 환영 메시지, 역할, 투표" aria-label="가이드 찾기" autocomplete="off" value="' + esc(q) + '"></div><div id="gd_list"></div>';
  VIEWS.guide.after = () => { draw(); if (!GD.list || GD.level !== levelKey()) load().then(draw).catch(e => toast(e.message, 1)); const i = $('gd_q'); i.oninput = () => { q = i.value; draw(); }; };

  const _r = render; render = function () { _r(); if (!G || !$('content')) return; addButton(); };
  const _g = go; go = function (p) { if (GD.tour && GD.tour.g.id !== p) endTour(); close(); _g(p); };
  window.gdOpen = open; window.gdCopy = copy; window.gdFind = find;
})();
