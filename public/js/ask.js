'use strict';
// 묻고 답하는 화면(12-24): 메뉴는 질문, 설정은 문장이에요. 점선이 있는 말을 누르면 그 자리에서 바꿔요.
// admin.html의 전역 함수(render, go, api, act 등)를 함께 써요.
// 예전 화면은 그대로 있어요. 새 화면을 고른 사람에게만 install()이 메뉴와 틀을 바꿔요. 누구에게 보일지는 src/services/newDesign.ts에서 정해요.
//
// 새 화면을 넣을 때
//  1. 예전처럼 admin.html(또는 나눠 둔 파일)에 PAGES, VIEWS, PAGE_INFO를 넣어요.
//  2. 아래 GROUPS에서 어울리는 큰 질문에 [화면 id, 작은 질문]을 한 줄 더해요. 안 적어도 PAGES에서 바로 앞에 있는 화면과 같은 큰 질문에 저절로 들어가요.
//  3. 대답 문장은 SAY[화면 id]에 적어요. 안 적으면 PAGE_INFO의 설명이 대답이 돼요.
(() => {
  const R = document.documentElement;
  const IMG = '?v=1';
  const narrow = matchMedia('(max-width:900px)');

  // ── 질문 표 ── [묶음 id, 봇, 큰 질문, [[화면 id, 작은 질문], …]]
  const GROUPS = [
    ['q-now', 'member', '지금 뭐 하고 있어?', [['overview', '지금 누가 말하고 있어?'], ['updates', '새로 생긴 기능은 뭐야?'], ['guide', '어떻게 쓰는 거야?']]],
    ['q-read', 'member', '글은 어떻게 읽어?', [['mytts', '내 글은 어떻게 읽어?'], ['voices', '어떤 목소리가 있어?'], ['tts', '어느 채널을 읽어?'], ['ttsread', '어디까지 읽어?'], ['profanity', '욕도 읽어?']]],
    ['q-voice', 'member', '음성방은 누가 만들어?', [['myvoice', '내 방은 어떻게 바꿔?'], ['activity', '누가 가장 오래 있었어?'], ['tempvoice', '새 방은 어떻게 생겨?']]],
    ['q-level', 'member', '레벨은 어떻게 올라?', [['levels', '몇 점씩 올라?'], ['ranking', '지금 1등은 누구야?'], ['missions', '이번 주에 할 일은 뭐야?'], ['badges', '뱃지는 몇 개 모았어?'], ['profile', '내 카드는 어떻게 생겼어?']]],
    ['q-play', 'member', '뭐 하고 놀 수 있어?', [['recruit', '같이 할 사람 있어?'], ['tiers', '다들 티어가 뭐야?'], ['games', '혼자서도 할 수 있어?'], ['polls', '지금 하는 투표 있어?'], ['giveaways', '추첨도 해?'], ['quiz', '퀴즈는 어디서 해?'], ['formats', '메시지도 예쁘게 꾸밀 수 있어?']]],
    ['q-point', 'member', '포인트는 어디에 써?', [['points', '어떻게 모아?'], ['shop', '뭘 살 수 있어?']]],
    ['q-pet', 'member', '펫은 잘 지내?', [['pet', '내 펫은 뭐 하고 있어?']]],
    ['q-friend', 'member', '누구랑 친해?', [['friends', '내 친구는 누구야?'], ['birthdays', '곧 생일인 사람은?'], ['confess', '말 못 할 고민이 있어']]],
    ['q-setup', 'member', '채널은 어떻게 준비해?', [['momosetup', '한 번에 만들어 줄 수 있어?']]],
    ['q-day', 'manager', '오늘 별일 없었어?', [['overview', '내가 할 일이 있어?'], ['home', '지금 몇 명이 있어?'], ['updates', '새로 생긴 기능은 뭐야?'], ['guide', '어떻게 쓰는 거야?']]],
    ['q-join', 'manager', '누가 들어오고 나가?', [['welcome', '새 멤버는 누가 맞아 줘?'], ['verify', '아무나 들어올 수 있어?'], ['autoroles', '역할은 누가 줘?'], ['reactionroles', '역할을 직접 고를 수 있어?'], ['newcomers', '누가 초대해서 왔어?']]],
    ['q-safe', 'manager', '말썽이 나면 어떻게 해?', [['moderation', '도배하면 어떻게 돼?'], ['raid', '사람이 몰려오면 어떡해?'], ['reports', '신고는 어디로 와?'], ['autodelete', '오래된 글은 지워 줘?'], ['security', '수상한 링크도 막아 줘?'], ['sanctions', '벌은 어떻게 정해?']]],
    ['q-member', 'manager', '멤버는 어떻게 관리해?', [['members', '경고받은 사람은 누구야?'], ['notes', '적어 둔 메모가 있어?'], ['permissions', '누가 설정을 바꿀 수 있어?']]],
    ['q-help', 'manager', '문의는 어디로 와?', [['tickets', '누가 기다리고 있어?'], ['forms', '지원서는 몇 장 왔어?'], ['support', '자주 묻는 말은 대신 답해 줘?']]],
    ['q-notice', 'manager', '공지는 언제 올려?', [['announcements', '다음 공지는 언제야?'], ['messages', '지금 바로 올릴 수 있어?'], ['sticky', '늘 아래에 붙은 글은 뭐야?'], ['updatenotice', '새 기능도 알려 줘?']]],
    ['q-log', 'manager', '무엇을 기록하고 있어?', [['logs', '어떤 일을 적어 둬?'], ['livesync', '설정이 바뀌면 알려 줘?'], ['serverstats', '언제 가장 붐벼?'], ['operations', '이번 주는 어땠어?']]],
    ['q-decor', 'manager', '서버는 어떻게 꾸며?', [['decor', '채널 이름도 꾸며 줘?'], ['mtemplates', '한 번에 다 꾸밀 수 있어?'], ['backup', '망가지면 되돌릴 수 있어?']]],
    ['q-dev', 'dev', '봇은 어떻게 움직여?', [['dev', '봇 설정은 어디서 바꿔?'], ['devstatus', '상태 멘트는 뭐라고 해?']]],
  ].map(([id, bot, q, subs]) => ({ id, bot, q, subs: subs.map(([p, sq]) => ({ p, q: sq })) }));
  // 개요가 들어 있는 묶음은 개요 화면이 곧 그 묶음의 대답이에요.
  for (const g of GROUPS) g.home = g.subs[0].p === 'overview';
  window.askGroups = GROUPS; // 검사에서 써요

  // ── 예전 화면과 새 화면 오가기 ── 고른 것은 이 브라우저에 기억해요.
  const KEY = 'askUi', picked = () => localStorage.getItem(KEY);
  const wants = () => { const d = me && me.design; return !!d && d.can && (picked() ? picked() === 'new' : d.first); };
  window.askSwitch = to => { localStorage.setItem(KEY, to); history.replaceState(null, '', '/admin' + (guildId ? '?guild=' + guildId + '#' + (page.startsWith('q-') ? 'overview' : page) : '')); location.reload(); };
  {
    // 누구인지 알고 난 뒤(처음 틀을 그릴 때) 어느 화면을 보여 줄지 정해요.
    let real = shell, first = true;
    shell = function () {
      if (first) { first = false; if (wants()) real = install(real); }
      real();
      if (R.classList.contains('ask') || !(me.design && me.design.can)) return;
      const f = document.querySelector('#side .foot');
      if (f) f.insertAdjacentHTML('afterbegin', '<button type="button" class="ak-try" onclick="askSwitch(\'new\')">새 화면 써 보기</button>');
    };
    // 로그인 화면은 지난번에 새 화면을 쓰던 사람에게만 새 모양으로 보여요.
    const old = showLogin; showLogin = function () { if (picked() === 'new') { R.classList.add('ask'); login(); } else old(); };
    // 개발자 설정에 '새 디자인' 카드를 더해요.
    const _d = VIEWS.dev, _a = _d.after;
    VIEWS.dev = () => {
      const d = me.design || {}, opt = [['dev', '나만 봐요', '다른 사람에게는 예전 화면만 보여요.'], ['choose', '원하는 사람만 바꿔 봐요', '메뉴 아래에 “새 화면 써 보기” 버튼이 생겨요.'], ['all', '모두 새 화면으로 봐요', '예전 화면이 편한 사람은 버튼으로 돌아갈 수 있어요.']];
      return _d() + '<div class="card" id="ds_card"><h2>새 디자인</h2><p class="muted">묻고 답하는 새 화면을 누가 볼지 정해요. 예전 화면은 없어지지 않아요.</p><div class="list">' + opt.map(([v, t, s]) => '<label class="check ak-opt"><input type="radio" name="ds_stage" value="' + v + '"' + (d.stage === v ? ' checked' : '') + '><span>' + t + '<small>' + s + '</small></span></label>').join('') + '</div><label class="check"><input type="checkbox" id="ds_msg"' + (d.messages ? ' checked' : '') + '> 디스코드 메시지도 새 모양으로 사용</label><p class="muted">켜면 두 봇이 새로 올리는 메시지가 모든 서버에서 새 모양으로 바뀌어요. 끄면 바로 예전 모양으로 돌아가요.</p></div>';
    };
    VIEWS.dev.after = () => {
      if (_a) _a(); const save = p => act('dev.design.set', p).then(r => { Object.assign(me.design, r.result); toast('저장했어요.'); }).catch(e => toast(e.message, 1));
      for (const r of document.querySelectorAll('[name=ds_stage]')) r.onchange = () => save({ stage: r.value });
      const m = $('ds_msg'); if (m) m.onchange = () => save({ messages: m.checked });
    };
  }

  /** 새 화면으로 바꿔요. 새 틀을 그리는 함수를 돌려줘요. */
  function install(_shell) {
  R.classList.add('ask');
  for (const g of GROUPS) if (!g.home) PAGES.push([g.id, g.q, 'user']);
  const BOT_OF = b => GROUPS.filter(g => g.bot === b);
  const pageRow = p => PAGES.find(x => x[0] === p);
  const has = (b, p) => GROUPS.some(g => (g.bot === b || g.bot === 'dev') && g.subs.some(s => s.p === p));

  // 표에 없는 화면은 PAGES에서 바로 앞에 있는 화면과 같은 큰 질문에 넣어요.
  function adopt() {
    const known = new Set(GROUPS.flatMap(g => g.subs.map(s => s.p))), last = {};
    for (const [p, name, lv] of PAGES) {
      if (p === 'sep' || p.startsWith('q-')) continue;
      const bots = PAGE_BOT[p] ? [PAGE_BOT[p]] : ['member', 'manager'];
      if (!known.has(p)) for (const b of lv === 'developer' ? ['dev'] : bots) {
        const at = b !== 'dev' && last[b], g = at ? at.g : BOT_OF(b)[b === 'dev' ? 0 : BOT_OF(b).length - 1], q = josa(name, '은', '는') + ' 어떻게 해?';
        g.subs.splice(at ? g.subs.findIndex(s => s.p === at.p) + 1 : g.subs.length, 0, { p, q });
      }
      for (const b of bots) { const g = GROUPS.find(x => x.bot === b && x.subs.some(s => s.p === p)); if (g) last[b] = { g, p }; }
    }
  }
  const subsOf = g => g.subs.filter(s => pageRow(s.p) && allowed(s.p));
  const groupsOf = b => [...BOT_OF(b), ...BOT_OF('dev')].filter(g => subsOf(g).length);
  const shownBots = () => curBot === 'all' ? ['member', 'manager'] : [curBot];
  function groupFor(p) {
    const bots = curBot === 'all' ? [PAGE_BOT[p] || 'member', 'member', 'manager', 'dev'] : [curBot, 'dev', curBot === 'member' ? 'manager' : 'member'];
    for (const b of bots) { const g = GROUPS.find(x => x.bot === b && (x.id === p || x.subs.some(s => s.p === p))); if (g) return g; }
    return null;
  }
  const targetOf = g => { const s = subsOf(g); return g.home ? 'overview' : s.length === 1 ? s[0].p : g.id; };
  const askOf = (p, g) => (g && g.subs.find(s => s.p === p) || {}).q || pageName(p);
  const botOf = p => PAGE_BOT[p] || (groupFor(p) || {}).bot === 'manager' || (!PAGE_BOT[p] && curBot === 'manager') ? PAGE_BOT[p] || 'manager' : 'member';

  // ── 말 고르기 ──
  function josa(w, a, b) { const s = String(w).replace(/[^0-9A-Za-z가-힣]+$/, ''), c = s.charCodeAt(s.length - 1); if (c >= 0xac00 && c <= 0xd7a3) return w + ((c - 0xac00) % 28 ? a : b); if (/\d$/.test(s)) return w + ('013678'.includes(s.slice(-1)) ? a : b); return w + (/[LMNRlmnr]$/.test(s) ? a : b); }
  const nim = id => esc(person(id).name) + ' 님';
  const B = s => '<b class="ak-b">' + esc(s) + '</b>';
  const n = v => Number(v || 0).toLocaleString('ko-KR');
  const secs = s => s < 60 ? s + '초' : s % 86400 === 0 ? s / 86400 + '일' : s % 3600 === 0 ? s / 3600 + '시간' : s % 60 === 0 ? s / 60 + '분' : Math.floor(s / 60) + '분 ' + s % 60 + '초';
  const listNames = (a, max = 2) => a.slice(0, max).join(', ') + (a.length > max ? ` 말고도 ${a.length - max}` : '');
  const when = t => { const d = new Date(t), f = o => d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', ...o }), day = x => new Date(x + 9 * 3600e3).toISOString().slice(0, 10), diff = Math.round((Date.parse(day(t)) - Date.parse(day(Date.now()))) / 86400e3); return (diff === 0 ? '오늘' : diff === 1 ? '내일' : diff === -1 ? '어제' : f({ month: 'long', day: 'numeric' })) + ' ' + f({ hour: 'numeric', minute: '2-digit' }); };

  let W = [];
  /** 누르면 고칠 수 있는 말. o: { list: [[값, 보일 말, 작은 설명]], cur, save, ok }. o가 없으면 그냥 굵은 글씨예요. */
  function word(label, o) { if (!o) return B(label); W.push(o); return '<button type="button" class="ak-w" data-w="' + (W.length - 1) + '" aria-haspopup="listbox" title="눌러서 바꾸기">' + esc(label) + '</button>'; }
  const mine = (p, o) => pageMgr(p) ? o : null;
  /** 켜고 끄는 말. words: [켰을 때, 껐을 때] */
  const flip = (p, cur, words, save, free) => word(words[cur ? 0 : 1], free || pageMgr(p) ? { list: [[true, words[0]], [false, words[1]]], cur: !!cur, save } : null);
  /** 숫자를 고르는 말. 지금 값이 목록에 없으면 끼워 넣어요. */
  const pick = (p, cur, nums, fmt, save, free) => word(fmt(cur), free || pageMgr(p) ? { list: [...new Set([...nums, cur])].sort((a, b) => a - b).map(v => [v, fmt(v)]), cur, save } : null);
  /** 채널을 고르는 말. none을 주면 고르지 않기도 할 수 있어요. */
  const chan = (p, cur, none, save, list) => { const all = list || G.channels.map(c => [c.id, '#' + c.name]), now = all.find(c => c[0] === cur); return word(now ? now[1] : cur ? '지워진 채널' : none || '채널 고르기', mine(p, { list: [...(none ? [['', none]] : []), ...all], cur: cur || '', save })); };

  function closePop(back) { const e = document.querySelector('.ak-pop'); if (!e) return; const b = e._btn; e.remove(); if (b) { b.setAttribute('aria-expanded', 'false'); b.classList.remove('on'); if (back && b.isConnected) b.focus(); } }
  function openPop(btn) {
    const o = W[+btn.dataset.w]; const again = btn.classList.contains('on'); closePop(); if (!o || again) return;
    const el = document.createElement('div'); el.className = 'ak-pop'; el.setAttribute('role', 'listbox'); el._btn = btn;
    el.innerHTML = o.list.map(([v, l, s], i) => '<button type="button" role="option" data-i="' + i + '" aria-selected="' + (v === o.cur) + '"><span>' + esc(l) + '</span>' + (s ? '<small>' + esc(s) + '</small>' : '') + '</button>').join('');
    document.body.appendChild(el); btn.classList.add('on'); btn.setAttribute('aria-expanded', 'true');
    const r = btn.getClientRects()[0] || btn.getBoundingClientRect(), h = el.offsetHeight, below = innerHeight - r.bottom - 16;
    el.style.left = Math.max(12, Math.min(r.left, innerWidth - el.offsetWidth - 12)) + 'px';
    el.style.top = (below >= h || below > r.top ? r.bottom + 8 : Math.max(12, r.top - h - 8)) + 'px';
    el.style.maxHeight = Math.min(360, Math.max(below, r.top - 20)) + 'px';
    (el.querySelector('[aria-selected=true]') || el.firstElementChild).focus();
    el.onclick = e => { const b = e.target.closest('[data-i]'); if (b) choose(btn, o, o.list[+b.dataset.i]); };
    el.onkeydown = e => {
      const it = [...el.children], i = it.indexOf(document.activeElement), k = e.key;
      const to = k === 'ArrowDown' ? (i + 1) % it.length : k === 'ArrowUp' ? (i - 1 + it.length) % it.length : k === 'Home' ? 0 : k === 'End' ? it.length - 1 : -1;
      if (to >= 0) { e.preventDefault(); it[to].focus(); } else if (k === 'Escape' || k === 'Tab') { e.preventDefault(); e.stopPropagation(); closePop(true); }
    };
  }
  async function choose(btn, o, [v, label]) {
    const say = btn.closest('[data-say]'), key = say && say.dataset.say, at = say ? [...say.querySelectorAll('.ak-w')].indexOf(btn) : -1;
    closePop(true); if (v === o.cur) return;
    btn.classList.add('wait'); btn.textContent = label;
    try { await o.save(v); toast(o.ok || '바꿨어요. 이제 이렇게 할게요.'); }
    catch (e) { toast(e.message, 1); }
    await reload();
    const s = key && document.querySelector('[data-say="' + key + '"]'), w = s && s.querySelectorAll('.ak-w')[at];
    if (w) { w.focus({ preventScroll: true }); w.classList.add('done'); }
  }
  document.addEventListener('click', e => {
    const w = e.target.closest('.ak-w'); if (w) { openPop(w); return; }
    if (!e.target.closest('.ak-pop')) closePop();
    const h = e.target.closest('[data-hello]'); if (h) { localStorage.setItem('askHello', '1'); h.closest('.ak-hello').remove(); return; }
    const g = e.target.closest('[data-ask-go]'); if (g) { e.preventDefault(); go(g.dataset.askGo); scrollTo(0, 0); }
  });
  addEventListener('resize', () => closePop());
  addEventListener('scroll', e => { if (!(e.target.closest && e.target.closest('.ak-pop'))) closePop(); }, true);

  // ── 따로 받아 오는 이야기(포인트, 펫, 미션 등) ──
  const FAR = { fun: { url: 'fun.me.info' }, play: { url: 'play.me.info' } };
  function far(kind) {
    const f = FAR[kind]; if (f.g !== guildId) Object.assign(f, { g: guildId, d: null, at: 0, bad: false });
    // 그 화면을 열면 화면이 스스로 받아 오니까 두 번 부르지 않아요.
    const own = kind === 'fun' ? FXV[page] : PLV[page];
    if (!f.busy && !own && Date.now() - f.at > 60000) {
      f.busy = true; f.at = Date.now(); const gid = guildId;
      act(f.url).then(r => { if (gid === guildId) { f.d = r.result; if (f.d.news && f.d.news.length) toast(f.d.news.slice(0, 6).join('\n')); } }).catch(() => { f.bad = true; }).finally(() => { f.busy = false; patch(); });
    }
    return f.d;
  }
  const keep = (kind, d) => { if (d) { Object.assign(FAR[kind], { g: guildId, d, at: Date.now(), bad: false }); patch(); } };
  { const _f = fxRender; fxRender = function () { _f(); if (FXV[page]) keep('fun', FX); }; const _p = plRender; plRender = function () { _p(); if (PLV[page]) keep('play', PL); }; }
  const wait = kind => FAR[kind].bad ? null : '잠깐만요, 찾아보고 있어요.';
  function patch() { if (!G) return; for (const el of document.querySelectorAll('[data-say]')) if (FAR_PAGES.has(el.dataset.say)) el.innerHTML = say(el.dataset.say); }
  const FAR_PAGES = new Set(['points', 'shop', 'games', 'quiz', 'birthdays', 'missions', 'badges', 'profile', 'friends', 'activity', 'confess']);

  // ── 대답 ── 화면 id마다 지금 설정과 현황을 문장으로 말해요. null이면 PAGE_INFO의 설명을 써요.
  const meName = () => esc(me.user.name);
  const amSet = p => act('automod.set', { enabled: G.automod.enabled, profanity: G.automod.profanity, links: G.automod.links, spam: G.automod.spam, warnLimit: G.automod.warnLimit, timeoutMinutes: G.automod.timeoutMinutes, exemptRoleIds: G.automod.exemptRoleIds, ...p });
  const raidSet = p => act('raid.set', { ...G.opsPlus.raid.settings, channelId: G.opsPlus.raid.settings.channelId || '', pingRoleId: G.opsPlus.raid.settings.pingRoleId || '', ...p });
  const repSet = p => act('report.set', { ...G.opsPlus.report.settings, channelId: G.opsPlus.report.settings.channelId || '', pingRoleId: G.opsPlus.report.settings.pingRoleId || '', ...p });
  const verSet = p => act('verify.set', { ...G.ops.verify, ...p });
  const ttsSet = p => { const c = G.tts.config; return act('tts.set', { automatic: !!c.automatic, showText: !!c.showText, clearChat: !!c.clearChat, clearDelay: c.clearDelay || 0, ...p }); };
  const syncSet = p => { const x = G.liveSync.notice; return act('livesync.set', { enabled: x.enabled, channelId: x.channelId || '', kinds: x.kinds, skipBot: x.skipBot, ...p }); };
  const mySet = p => act('me.tts.set', p);
  const SAY = {
    overview() { return curBot === 'manager' ? sayDay() : curBot === 'all' ? sayNow() + '<br>' + sayDay() : sayNow(); },
    updates() { const u = updList()[0]; return u ? `${esc(u.date.replace(/^\d+-0?(\d+)-0?(\d+)$/, '$1월 $2일'))}에 ${B('“' + u.title + '”')} 소식을 전했어요.` : '아직 새 소식이 없어요.'; },
    home() { const v = G.activeVoice || [], c = v.reduce((a, x) => a + x.count, 0); return `모두 ${B(n(G.memberCount) + '명')}이 함께 지내요. ` + (c ? `지금 음성방에는 ${B(c + '명')}이 있어요.` : '지금 음성방은 비어 있어요.'); },
    mytts() {
      const s = G.myTts.settings, pf = v => v <= -25 ? '아주 낮은 소리' : v < 0 ? '낮은 소리' : v === 0 ? '보통 높이' : v < 25 ? '높은 소리' : '아주 높은 소리';
      const read = flip('mytts', s.enabled, ['읽어 드리고', '읽지 않고'], v => mySet({ enabled: v }), 1);
      return `${meName()} 님 글은 지금 ${read} 있어요. ` + `${pick('mytts', s.speed, [0.8, 1, 1.1, 1.2, 1.3, 1.5, 2], v => v + '배', v => mySet({ speed: v }), 1)} 빠르기에 ${word(pf(s.pitch), { list: [[-35, '아주 낮은 소리'], [-15, '낮은 소리'], [0, '보통 높이'], [15, '높은 소리'], [35, '아주 높은 소리']], cur: s.pitch, save: v => mySet({ pitch: v }) })}이고, 크기는 ${pick('mytts', s.volume, [30, 50, 70, 80, 100], v => v + '%', v => mySet({ volume: v }), 1)}예요.`;
    },
    voices() { const t = G.myTts, all = t.presets.filter(p => t.engine === 'azure' || !p.azureOnly), cur = t.presets.find(p => p.id === t.settings.preset), nm = p => p ? vname(p) : '기본'; return `지금은 ${word(nm(cur), { list: all.map(p => [p.id, vname(p), vgroup(p)]), cur: t.settings.preset, save: v => mySet({ preset: v }) })} 목소리예요. 모두 ${t.presets.length}가지 중에 고를 수 있어요.`; },
    tts() {
      const c = G.tts && G.tts.config, d = (G.dictionary || []); if (!c) return '아직 읽을 채널이 없어요. 디스코드에서 /음성 설정을 하면 그 채널의 글을 읽을게요.';
      return `${B(chName(c.channelId).replace('# ', '#'))}에 쓴 글을 ${flip('tts', c.automatic, ['바로 읽어요.', '누를 때만 읽어요.'], v => ttsSet({ automatic: v }))} ` + (d.length ? `“${esc(d[0].word)}”은 “${esc(d[0].reading)}”라고 읽고, 이런 말을 모두 ${d.length}개 알고 있어요.` : '따로 배운 발음은 아직 없어요.');
    },
    ttsread() { const o = G.ttsOptions; if (!o) return null; const f = (k, a, b) => flip('ttsread', o[k], [a, b], v => act('tts.options', { [k]: v })); return `음성방 밖에서 쓴 글은 ${f('outsideVoice', '읽고', '읽지 않고')}, 링크는 ${f('linkTitles', '제목을 읽고', '“링크”라고만 하고')}, 사진은 ${f('attachments', '왔다고 말해요.', '말없이 넘어가요.')}`; },
    profanity() { const f = G.profanity; if (!f) return null; return `${f.enabled ? '아니요' : '네'}, ${flip('profanity', f.enabled, ['건너뛰어요.', '그대로 읽어요.'], v => act('profanity.enabled', { enabled: v }))} ` + (f.blocked.length ? `직접 추가한 말 ${B(f.blocked.length + '개')}도 함께 걸러요.` : '직접 추가한 말은 아직 없어요.'); },
    myvoice() { return '내 방이 생기면 이름과 들어올 수 있는 사람 수를 바꾸고, 잠그거나 숨길 수 있어요.'; },
    tempvoice() {
      const t = G.tempVoice; if (!t) return null; const s = t.settings, set = p => act('tv.settings', p), names = s.creatorIds.map(id => (t.voiceChannels.find(c => c.id === id) || {}).name).filter(Boolean);
      if (!s.enabled) return `지금은 ${flip('tempvoice', false, ['새 방을 만들어요.', '새 방을 만들지 않아요.'], v => set({ enabled: v }))}`;
      return (names.length ? `${B(names.join(', '))} 채널에 들어오면 ` : '들어올 채널을 정하면 ') + `새 방이 ${flip('tempvoice', true, ['생기고,', '생기지 않고,'], v => set({ enabled: v }))} 모두 나가면 사라져요. 한 방에는 ${pick('tempvoice', s.defaultLimit, [0, 2, 3, 4, 5, 8, 10], v => v ? v + '명까지' : '몇 명이든', v => set({ defaultLimit: v }))} 들어와요.`;
    },
    levels() {
      const s = G.levels.settings; if (!s) return '채팅 한 번에 15~25점, 음성방 1분에 10점을 드려요.'; const set = p => act('levels.set', { enabled: s.enabled, announceChannelId: s.announceChannelId || '', ...p });
      if (!s.enabled) return `지금은 점수를 ${flip('levels', false, ['세고 있어요.', '세지 않아요.'], v => set({ enabled: v }))}`;
      return `채팅 한 번에 15~25점, 음성방 1분에 10점을 ${flip('levels', true, ['드려요.', '드리지 않아요.'], v => set({ enabled: v }))} 레벨이 오르면 ${chan('levels', s.announceChannelId, '채팅한 채널', v => set({ announceChannelId: v }))}에 알려요.`;
    },
    ranking() {
      const l = G.levels.leaderboard[0], r = G.liveRanking, set = v => v ? act('ranking.set', { channelId: v }) : act('ranking.off');
      return (l ? `레벨 ${l.level}인 ${B(person(l.id).name + ' 님')}이에요. ` : '아직 아무도 점수가 없어요. ') + (r ? `순위는 ${chan('ranking', r.channelId, '올리지 않기', set)}에 5분마다 새로 올려요.` : pageMgr('ranking') ? `순위를 올릴 채널은 ${chan('ranking', '', '아직 없어요', set)}.` : '');
    },
    missions() { const d = far('play'); if (!d) return wait('play'); const m = d.missions.missions, left = m.filter(x => !x.done); return left.length ? `${m.length}개 중에 ${left.length === m.length ? '아직 끝낸 것은 없어요' : B(m.length - left.length + '개') + '를 끝냈어요'}. “${esc(left[0].title)}”${left.length > 1 ? `하고 ${left.length - 1}개가 더` : '만'} 남았어요.` : `이번 주 할 일 ${m.length}개를 모두 끝냈어요!`; },
    badges() { const d = far('play'); if (!d) return wait('play'); const got = d.badges.filter(b => b.at), f = d.featured.map(id => d.badges.find(b => b.id === id)).filter(Boolean); return got.length ? `${B(got.length + '개')} 모았어요. ` + (f.length ? `카드에는 ${B(f.map(b => b.name).join(', '))} 뱃지를 달았어요.` : '아직 카드에 단 뱃지는 없어요.') : '아직 모은 뱃지가 없어요. 출석만 해도 첫 뱃지를 드려요.'; },
    profile() { const d = far('play'); if (!d) return wait('play'); const c = d.card, own = c.bgs.filter(b => c.owned.includes(b.id)), cur = c.bgs.find(b => b.id === c.bg); return `${word(cur ? cur.name : '기본', { list: own.map(b => [b.id, b.name]), cur: c.bg, save: v => act('play.me.bg', { id: v }).then(() => { FAR.play.at = 0; }) })} 배경이에요. ` + (c.bio ? `한마디는 ${B('“' + c.bio + '”')}예요.` : '한마디는 아직 비어 있어요.'); },
    recruit() { const o = (G.recruits || []).filter(r => !r.closed), r = o[0]; if (!r) return '지금은 찾는 사람이 없어요. 먼저 같이 하자고 해 볼까요?'; const left = r.needed ? Math.max(0, r.needed - r.accepted.length) : 0; return `${nim(r.userId)}이 ${B(r.game)}, 같이 할 ${left ? B(left + '명') + '을' : '사람을'} 찾고 있어요.` + (o.length > 1 ? ` 다른 모집도 ${o.length - 1}개 있어요.` : ''); },
    tiers() { const t = (G.tiers || []).filter(x => x.entries.length), my = t.map(x => [x, x.entries.find(e => e.userId === me.user.id)]).find(x => x[1]), ppl = new Set(t.flatMap(x => x.entries.map(e => e.userId))).size; return ppl ? `${B(ppl + '명')}이 알려 줬어요. ` + (my ? `${meName()} 님은 ${B([my[0].game, my[1].current].filter(Boolean).join(' '))}예요.` : `${meName()} 님 티어도 알려 주세요.`) : '아직 아무도 알려 주지 않았어요. 첫 번째로 적어 볼까요?'; },
    games() { const d = far('fun'); return '끝말잇기, 초성 퀴즈, 숫자야구, 가위바위보를 할 수 있어요.' + (d ? ` 이기면 ${B(n(d.settings.gameReward) + '포인트')}를 드려요.` : ''); },
    polls() { const p = G.polls[0]; return p ? `${B('“' + p.question + '”')} 하고 묻고 있어요. ${esc(when(p.endsAt))}에 끝나요.` + (G.polls.length > 1 ? ` 다른 투표도 ${G.polls.length - 1}개 있어요.` : '') : '지금은 없어요. 궁금한 게 있으면 투표를 열어 보세요.'; },
    giveaways() { const a = (G.giveaways || []).filter(x => x.isActive), x = a[0]; return x ? `${B(x.prize)}, ${B(x.winnerCount + '명')}에게 드려요. ${esc(when(x.endTime))}에 뽑을게요.` : '지금은 하는 추첨이 없어요. 상품을 정하면 바로 시작할게요.'; },
    quiz() { const d = far('fun'), q = FXV[page] && FXA ? FXA.quizzes : null; return (q ? `준비된 문제는 ${B(q.length + '개')}예요. ` : '') + '원하는 채널에 문제를 내면 가장 먼저 맞힌 사람에게 ' + (d ? B(n(d.settings.quizReward) + '포인트') + '를' : '포인트를') + ' 드려요.'; },
    points() { const d = far('fun'); if (!d) return wait('fun'); return `출석하면 ${B(n(d.settings.checkinPoints) + '포인트')}를 드려요. ${meName()} 님은 모두 ${B(n(d.me.points) + '포인트')}예요.` + (d.me.checkedIn ? ` 오늘로 ${d.me.streak}일째 왔어요.` : ' 오늘 출석은 아직이에요.'); },
    shop() { const d = far('fun'); if (!d) return wait('fun'); return d.shop.length ? d.shop.slice(0, 2).map(x => `${B(x.name)} ${n(x.price)}포인트`).join(', ') + (d.shop.length > 2 ? `, 그리고 ${d.shop.length - 2}가지가 더 있어요.` : '가 있어요.') : '아직 진열한 물건이 없어요.'; },
    pet() { const p = G.myPet; return p ? `${B(p.name)}, 지금은 “${esc(p.mood)}” 하고 있어요. 레벨 ${p.level}이에요.` : '아직 펫이 없어요. 알 하나를 데려오면 채팅만 해도 함께 자라요.'; },
    friends() { const d = far('play'); if (!d) return wait('play'); const b = [...d.bonds].sort((a, z) => (z.type === 'couple') - (a.type === 'couple'))[0], q = d.requests.received.length; return (b ? `${B((d.people[b.partner] || {}).name + ' 님')}하고 ${n(b.days)}일째 ${esc(d.bondNames[b.type])}예요.`.replace('커플예요', '커플이에요') : '아직 맺은 친구가 없어요.') + (q ? ` 답을 기다리는 신청이 ${B(q + '개')} 있어요.` : ''); },
    birthdays() { const d = far('fun'); if (!d) return wait('fun'); const b = d.birthdays[0]; return (b ? `${B((d.people[b.id] || {}).name + ' 님')}이에요. ` : '두 달 안에 생일인 사람은 없어요. ') + (d.settings.birthdayChannelId ? `그날 ${B(chName(d.settings.birthdayChannelId).replace('# ', '#'))}에서 축하해 드려요.` : '축하할 채널은 아직 정하지 않았어요.'); },
    confess() { const d = far('play'); if (!d) return wait('play'); const c = d.confess; return c.ready ? `적어 주시면 이름 없이 ${c.channelId ? B(chName(c.channelId).replace('# ', '#')) : '고민함'}에 올려 드려요. 누가 썼는지는 비밀이에요.` : '아직 고민함 채널이 없어요. 채널이 정해지면 이름 없이 올려 드릴게요.'; },
    momosetup() { return '네, 카테고리 하나에 채널 여섯 개를 만들고 버튼까지 한 번에 올려 드려요.'; },
    welcome() { const w = G.welcome; if (!w) return null; const set = v => act('welcome.set', { channelId: v, autoRoleId: w.autoRoleId || '' }); return (w.channelId ? `제가 ${chan('welcome', w.channelId, null, set)}에서 인사해요. ` : `제가 맞이할게요. 인사할 채널은 ${chan('welcome', '', '아직 없어요', v => v ? set(v) : Promise.resolve())}. `) + (w.leaveChannelId ? `나갈 때는 ${B(chName(w.leaveChannelId).replace('# ', '#'))}에 알려요.` : '나갈 때는 따로 알리지 않아요.'); },
    verify() {
      const v = G.ops && G.ops.verify; if (!v) return null; const oo = flip('verify', v.enabled, ['확인한 사람만 들어와요.', '누구나 바로 들어와요.'], x => verSet({ enabled: x }));
      return v.enabled ? `아니요, ${oo} ${word(v.mode === 'math' ? '계산 문제를 풀면' : '버튼을 누르면', mine('verify', { list: [['button', '버튼을 누르면'], ['math', '계산 문제를 풀면']], cur: v.mode, save: x => verSet({ mode: x }) }))} 채널이 열려요.` : `네, 지금은 ${oo}`;
    },
    autoroles() { const a = G.opsPlus && G.opsPlus.autoroles; if (!a) return null; return a.rules.length ? `제가 드려요. ${B(a.rules[0].text || '자동 역할')}${a.rules.length > 1 ? ` 말고도 ${a.rules.length - 1}가지 규칙이` : ' 규칙이'} 있어요.` : '아직 정한 규칙이 없어요. 들어온 지 며칠이 되면 역할을 드리게 할 수 있어요.'; },
    reactionroles() { const r = G.reactionRoles; if (!r) return null; return r.length ? `네, ${B(chName(r[0].channelId).replace('# ', '#'))}에서 이모지를 누르면 ${B(new Set(r.map(x => x.roleId)).size + '가지')} 중에 고를 수 있어요.` : '아직은 없어요. 메시지에 이모지를 정해 두면 누를 때 역할을 드려요.'; },
    moderation() {
      const a = G.automod; if (!a) return null; const oo = flip('moderation', a.enabled, ['지우고 경고를 줘요.', '그냥 두고 봐요.'], v => amSet({ enabled: v }));
      const what = [[a.spam, '도배'], [a.profanity, '욕설'], [a.links, '초대 링크']].filter(x => x[0]).map(x => x[1]).join(', ') || '문제 되는 글';
      return `${what} 글이 보이면 ${oo} ` + (a.enabled ? (a.punishments && a.punishments.length ? `경고가 쌓이면 ${B(a.punishments.length + '단계')}로 나눠서 막아요.` : `경고가 ${pick('moderation', a.warnLimit, [2, 3, 4, 5, 7], v => v + '번', v => amSet({ warnLimit: v }))} 쌓이면 ${pick('moderation', a.timeoutMinutes, [10, 30, 60, 360, 1440, 10080], v => secs(v * 60), v => amSet({ timeoutMinutes: v }))} 동안 말할 수 없어요.`) : '');
    },
    raid() {
      const x = G.opsPlus && G.opsPlus.raid; if (!x) return null; const s = x.settings;
      if (x.lock) return `지금 문을 잠가 두었어요. ${esc(when(x.lock.until))}에 저절로 열려요.`;
      if (!s.enabled) return `지금은 사람이 몰려와도 ${flip('raid', false, ['문을 잠가요.', '그냥 두어요.'], v => raidSet({ enabled: v }))}`;
      return `${pick('raid', s.seconds, [10, 20, 30, 60, 120], secs, v => raidSet({ seconds: v }))} 안에 ${pick('raid', s.joinCount, [4, 6, 8, 10, 15], v => v + '명', v => raidSet({ joinCount: v }))}이 한꺼번에 들어오면 ${pick('raid', s.lockMinutes, [10, 30, 60, 180], v => secs(v * 60), v => raidSet({ lockMinutes: v }))} 동안 ${flip('raid', true, ['문을 잠가요.', '그냥 두어요.'], v => raidSet({ enabled: v }))}`;
    },
    reports() { const x = G.opsPlus && G.opsPlus.report; if (!x) return null; const s = x.settings; if (!s.enabled) return `지금은 신고를 ${flip('reports', false, ['받아요.', '받지 않아요.'], v => repSet({ enabled: v }))}`; return `${chan('reports', s.channelId, null, v => repSet({ channelId: v }))}로 와요. ` + (x.openCount ? `아직 안 본 신고가 ${B(x.openCount + '건')} 있어요.` : '지금은 안 본 신고가 없어요.'); },
    autodelete() { const r = G.autoDelete; if (!r) return null; const x = r[0]; return x ? `${B(chName(x.channelId).replace('# ', '#'))}에 쓴 글은 ${pick('autodelete', x.seconds, [30, 60, 300, 1800, 3600, 86400], secs, v => act('autoDelete.set', { channelId: x.channelId, seconds: v, scope: x.scope }))} 뒤에 지워요.` + (r.length > 1 ? ` 다른 채널 ${r.length - 1}곳도 지우고 있어요.` : '') : '아직 지우는 채널이 없어요. 채널과 시간을 정하면 알아서 지울게요.'; },
    members() { const w = (G.warnings || []).filter(x => x.count); return w.length ? `${B(listNames(w.map(x => person(x.userId).name + ' 님')))}${w.length > 2 ? '명이 더 있어요.' : '이에요.'} ${w.length > 1 ? nim(w[0].userId) + '은' : '지금까지'} ${w[0].count}번 받았어요.` : '아무도 없어요. 다들 잘 지내고 있어요.'; },
    notes() { const m = G.opsPlus && G.opsPlus.notes && G.opsPlus.notes.members; if (!m) return null; return m.length ? `${B(m.length + '명')}에게 적어 두었어요. 가장 최근은 ${nim(m[0].userId)} 메모예요.` : '아직 없어요. 멤버마다 우리끼리만 보는 메모를 적을 수 있어요.'; },
    permissions() { const r = G.access && G.access.managerRoleIds; return r && r.length ? `${B(r.map(x => '@' + roleName(x)).join(', '))} 역할이 바꿀 수 있어요. 기능마다 따로 맡길 수도 있어요.` : '지금은 서버 관리 권한이 있는 사람만 바꿀 수 있어요. 기능마다 다른 사람에게 맡길 수도 있어요.'; },
    tickets() { const t = G.tickets; if (!t) return null; return t.length ? `${B(listNames(t.map(x => person(x.userId).name + ' 님')))}${t.length > 2 ? '명이 더' : '이'} 답장을 기다리고 있어요.` : '지금은 기다리는 사람이 없어요.'; },
    forms() { const f = G.opsPlus && G.opsPlus.forms && G.opsPlus.forms.list; if (!f) return null; const x = f.find(y => y.pending), c = f.reduce((a, y) => a + y.pending, 0); return !f.length ? '아직 만든 지원서가 없어요. 질문을 적으면 버튼까지 만들어 드려요.' : c ? `아직 안 본 지원서가 ${B(c + '장')} 있어요. ${B(x.title || x.name || '지원서')}부터 볼까요?` : `지원서는 ${B(f.length + '가지')}이고, 지금은 모두 읽었어요.`; },
    announcements() { const l = (G.announcements || []).filter(a => !a.paused).sort((a, b) => a.nextAt - b.nextAt), a = l[0]; return a ? `${B(when(a.nextAt))}, ${B(chName(a.channelId).replace('# ', '#'))}에 “${esc((a.title || a.content).slice(0, 24))}” 글을 올려요.${a.repeat === 'once' ? '' : ' ' + REPEAT[a.repeat] + ' 되풀이해요.'}` : '지금은 예약한 공지가 없어요. 시각을 정해 두면 제가 올릴게요.'; },
    messages() { return `네, 채널을 고르고 글을 적으면 ${B(BOTS.manager.name)} 이름으로 바로 올려 드려요.`; },
    sticky() { const l = G.ops && G.ops.stickies; if (!l) return null; const s = l[0]; return s ? `${B(chName(s.channelId).replace('# ', '#'))} 맨 아래에 “${esc((s.title || s.content).slice(0, 24))}” 글을 ${flip('sticky', s.enabled, ['붙여 두었어요.', '잠깐 내려 두었어요.'], v => act('sticky.toggle', { channelId: s.channelId, enabled: v }))}` : '아직 없어요. 글을 정해 두면 새 글이 올라와도 늘 맨 아래에 있어요.'; },
    updatenotice() { const u = G.updateNotice; if (!u) return null; const set = v => v ? act('updatenotice.set', { channelId: v, roleId: u.roleId || '' }) : act('updatenotice.off'); return u.enabled ? `네, 새 기능이 생기면 ${chan('updatenotice', u.channelId, '알리지 않기', set)}에 알려요.` : `지금은 ${chan('updatenotice', '', '알리지 않아요', set)}. 채널을 고르면 그다음 소식부터 올릴게요.`; },
    logs() { const l = G.logs; if (!l) return null; const c = Object.values(l.toggles || {}).filter(Boolean).length; return l.channelId ? `${B(chName(l.channelId).replace('# ', '#'))}에 ` + (c ? `${B(c + '가지')} 일을 적어요.` : '서버에서 생긴 일을 적어요.') : '아직 적어 둘 채널이 없어요. 채널을 정하면 그때부터 적을게요.'; },
    livesync() { const x = G.liveSync && G.liveSync.notice; if (!x) return null; return x.enabled ? `네, 채널이나 역할이 바뀌면 ${chan('livesync', x.channelId, null, v => syncSet({ channelId: v }))}에 알려요.` : '이 화면에는 바로 보여 드려요. 디스코드에는 아직 알리지 않아요.'; },
    serverstats() { const s = G.opsPlus && G.opsPlus.stats; if (!s) return null; return `채팅과 음성, 드나든 사람 수를 ${flip('serverstats', s.enabled, ['세고 있어요.', '세지 않아요.'], v => act('stats.enabled', { enabled: v }))} 붐비는 시간은 아래 그래프에 있어요.`.replace('아래 그래프에', page === 'serverstats' ? '아래 그래프에' : '그래프에'); },
    decor() { return '네, 채널 이름의 모양과 이모지, 안내 글까지 어울리게 바꿔 드려요.'; },
    mtemplates() { return '네, 테마를 하나 고르면 환영 인사와 규칙, 역할까지 한 번에 맞춰 드려요.'; },
    backup() { const o = G.ops; if (!o || !o.backupAuto) return null; const b = (o.backups || [])[0]; return `네, ${flip('backup', o.backupAuto.auto, ['매일 한 번 저장해요.', '직접 누를 때만 저장해요.'], v => act('backup.auto', { auto: v }))} ` + (b ? `마지막 저장은 ${esc(when(b.createdAt))}이에요.` : '아직 저장한 것은 없어요.'); },
  };
  function sayNow() {
    const t = G.tts || {}, v = G.activeVoice || [], c = v.reduce((a, x) => a + x.count, 0), bot = t.voiceChannelName || (G.myTts && G.myTts.botVoiceChannel);
    if (bot && t.queueLength) return `${B(bot)}에서 글을 읽고 있어요. 뒤에 ${B(t.queueLength + '개')}가 더 기다려요.`;
    if (bot) return `${B(bot)}에 들어가서 글을 기다리고 있어요.`;
    if (c) return `${v.length > 1 ? `음성방 ${v.length}곳에서` : `${B(v[0].name)}에서`} ${B(c + '명')}이 이야기하고 있어요.`;
    return '지금은 조용해요. 음성방에 들어오시면 글을 읽어 드릴게요.';
  }
  function sayDay() {
    const t = G.tickets || [], r = G.opsPlus && G.opsPlus.report ? G.opsPlus.report.openCount : 0, l = G.opsPlus && G.opsPlus.raid && G.opsPlus.raid.lock;
    if (!canAll()) return '저는 서버를 지키고 정리해요. 새로 생긴 기능은 여기서 볼 수 있어요.';
    if (l) return `사람이 몰려와서 문을 잠가 두었어요. ${esc(when(l.until))}에 저절로 열려요.`;
    if (t.length) return `${r ? '' : '네, 조용했어요. 다만 '}${B(listNames(t.map(x => person(x.userId).name + ' 님')))}${t.length > 2 ? '명이 더' : '이'} 답장을 기다리고 있어요.` + (r ? ` 안 본 신고도 ${B(r + '건')} 있어요.` : '');
    if (r) return `안 본 신고가 ${B(r + '건')} 있어요. 같이 볼까요?`;
    return '네, 조용했어요. 기다리는 문의나 신고도 없어요.';
  }
  function say(p) {
    if (isPageBlocked(p)) return '지금은 점검 중이에요. 끝나면 다시 대답해 드릴게요.';
    let s = null; try { s = SAY[p] ? SAY[p]() : null; } catch (e) { console.error('대답을 만들지 못했어요:', p, e); }
    return s || esc((PAGE_INFO[p] || ['아래에서 보고 바꿀 수 있어요.'])[0]);
  }

  // ── 그림 ──
  const face = b => '<img class="ak-face" src="/img/face-' + (b === 'manager' ? 'manager' : 'member') + '.webp' + IMG + '" alt="">';
  const answer = (p, big, extra = '') => '<div class="ak-a">' + face(p === 'overview' ? curBot : botOf(p)) + '<div class="ak-t"><p class="' + (big ? 'ak-s1' : 'ak-s2') + '" data-say="' + p + '">' + say(p) + '</p>' + extra + '</div></div>';
  const item = (s, g) => '<section class="ak-it"><button type="button" class="ak-bub" data-ask-go="' + s.p + '">' + esc(s.q) + '</button>' + answer(s.p, 0, '<button type="button" class="ak-more" data-ask-go="' + s.p + '">' + esc(pageName(s.p)) + ' 열기</button>') + '</section>';
  const count = c => ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'][c] || c;
  for (const g of GROUPS) if (!g.home) VIEWS[g.id] = () => {
    const s = subsOf(g), edit = s.some(x => pageMgr(x.p)) || g.id === 'q-read';
    return '<header class="ak-big"><h1>' + esc(g.q) + '</h1><p>작은 질문 ' + count(s.length) + ' 개에 한 번에 대답할게요.' + (edit ? ' 점선이 있는 말을 누르면 그 자리에서 바꿀 수 있어요.' : '') + '</p></header>' + s.map(x => item(x, g)).join('');
  };
  pageBanner = function (p) {
    if (p.startsWith('q-') || !PAGE_INFO[p] && !SAY[p]) return ''; const g = groupFor(p), many = g && subsOf(g).length > 1;
    return '<div class="pbanner ak-head"><div class="pbt">' + (many && !g.home ? '<button type="button" class="ak-up" data-ask-go="' + g.id + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>' + esc(g.q) + '</button>' : '') + '<p class="ak-bub">' + esc(askOf(p, g)) + '</p>' + answer(p, 1) + '</div></div>';
  };
  const START = { member: ['mytts', 'tempvoice', 'levels', 'points'], manager: ['moderation', 'raid', 'welcome', 'announcements'] };
  botBanner = function () {
    if (page !== 'overview') return pageBanner(page);
    const mgr = curBot !== 'member' && canAll(), t = (G.tickets || []).length, r = G.opsPlus && G.opsPlus.report && G.opsPlus.report.openCount, b = [];
    if (mgr && t) b.push(['tickets', '답장하러 가기']); if (mgr && r) b.push(['reports', '신고 보러 가기']);
    if (curBot !== 'manager') b.push(['mytts', '내 목소리 바꾸기'], ['pet', G.myPet ? '펫 보러 가기' : '펫 데려오기']); else if (mgr) b.push(['members', '멤버 보기'], ['logs', '기록 보기']);
    const btns = b.filter(x => allowed(x[0])).slice(0, 3).map((x, i) => '<button type="button" class="' + (i ? 'soft' : 'primary') + '" data-ask-go="' + x[0] + '">' + esc(x[1]) + '</button>').join('');
    const more = shownBots().flatMap(k => START[k].map(p => { const g = GROUPS.find(x => x.bot === k && x.subs.some(s => s.p === p)); return { p, q: g.subs.length > 1 && p !== 'raid' ? (p === 'points' ? '포인트는 어떻게 모아?' : p === 'levels' ? g.q : askOf(p, g)) : askOf(p, g) }; })).filter(x => allowed(x.p)).slice(0, curBot === 'all' ? 6 : 3);
    const hello = localStorage.getItem('askHello') ? '' : '<div class="ak-hello"><div><b>메뉴가 질문으로 바뀌었어요.</b><p>메뉴에서 궁금한 것을 누르면 문장으로 대답해 드려요. 점선이 있는 말은 눌러서 바꿀 수 있어요. 예전 메뉴 이름은 작은 질문 옆에 적혀 있고, 그 이름으로 찾아도 나와요.</p></div><div class="ak-btns"><button type="button" class="primary" data-hello>알겠어요</button><button type="button" class="soft" onclick="askSwitch(\'old\')">예전 화면으로 보기</button></div></div>';
    return hello + '<div class="pbanner ak-head ak-home"><div class="pbt"><p class="ak-bub">' + esc(curBot === 'manager' ? '오늘 별일 없었어?' : '지금 뭐 하고 있어?') + '</p>' + answer('overview', 1, '<div class="ak-btns">' + btns + '</div>') + '</div></div>' + (more.length ? '<div class="ak-few">' + more.map(x => item(x)).join('') + '</div><h2 class="ak-sec">지금 상황</h2>' : '');
  };

  // ── 왼쪽 질문 메뉴 ──
  let q = '', opened = null;
  const norm = s => String(s).toLowerCase().replace(/[\s·?“”"'.,!]+/g, '');
  function search(text) {
    const words = text.toLowerCase().split(/\s+/).map(norm).filter(Boolean), out = [];
    for (const g of GROUPS) for (const s of subsOf(g)) {
      if (curBot !== 'all' && out.some(x => x.s.p === s.p)) continue;
      const info = PAGE_INFO[s.p] || ['', []], near = norm(s.q + pageName(s.p) + s.p), far = near + norm(g.q + info[0] + (info[1] || []).join(''));
      const score = words.every(w => near.includes(w)) ? 0 : words.every(w => far.includes(w)) ? 1 : -1;
      if (score >= 0 && !out.some(x => x.s.p === s.p && x.g.bot === g.bot)) out.push({ s, g, score: score + (shownBots().includes(g.bot) ? 0 : .5) });
    }
    return out.sort((a, b) => a.score - b.score).slice(0, 12);
  }
  function smallBtn(s) {
    const off = isPageBlocked(s.p), np = updNewPages();
    return '<button type="button" class="ak-sb' + (off ? ' maint-off' : '') + '" data-p="' + s.p + '"' + (off ? ' disabled title="점검 중이에요. 나중에 다시 시도해 주세요."' : '') + '><span>' + esc(s.q) + '</span><small>' + esc(pageName(s.p)) + (off ? ' · 점검' : np.has(s.p) ? '<em class="newb">NEW</em>' : '') + '</small></button>';
  }
  buildNav = function () {
    const nav = $('nav'); if (!nav || !G) return; const cur = groupFor(page), np = updNewPages();
    if (q.trim()) {
      const f = search(q);
      nav.innerHTML = f.length ? '<div class="ak-res">' + f.map(x => smallBtn(x.s)).join('') + '</div>' : '<p class="navnote">그 말이 들어간 질문이 없어요. 다른 말로 적어 볼까요?</p>';
    } else {
      const list = curBot === 'all' ? ['member', 'manager'].map(b => [b, BOT_OF(b)]).concat([['dev', BOT_OF('dev')]]) : [[curBot, [...BOT_OF(curBot), ...BOT_OF('dev')]]];
      nav.innerHTML = list.map(([b, gs]) => {
        const s = gs.filter(g => subsOf(g).length); if (!s.length) return '';
        return (curBot === 'all' && b !== 'dev' ? '<p class="ak-who">' + face(b) + esc(BOTS[b].name) + '</p>' : '') + s.map(g => {
          const subs = subsOf(g), key = g.id, on = opened === key;
          return '<div class="ak-g' + (on ? ' open' : '') + (cur === g ? ' cur' : '') + '"><button type="button" class="ak-q" data-g="' + key + '" aria-expanded="' + on + '">' + esc(g.q) + (!on && subs.some(x => np.has(x.p)) ? '<i class="ak-dot" aria-label="새 기능"></i>' : '') + '</button>' + (subs.length > 1 ? '<div class="ak-s"' + (on ? '' : ' inert') + '><div>' + subs.map(smallBtn).join('') + '</div></div>' : '') + '</div>';
        }).join('');
      }).join('');
      if (curBot === 'manager' && !canAll()) nav.insertAdjacentHTML('beforeend', '<p class="navnote">다른 질문은 매니저이거나 기능을 맡은 사람에게만 보여요.</p>');
    }
    for (const b of nav.querySelectorAll('.ak-sb')) b.onclick = () => { clearQ(); go(b.dataset.p); scrollTo(0, 0); };
    for (const b of nav.querySelectorAll('.ak-q')) b.onclick = () => {
      const g = GROUPS.find(x => x.id === b.dataset.g), t = targetOf(g);
      if (page === t && opened === g.id && !narrow.matches) { opened = null; paintOpen(); return; }
      const was = page; go(t); if (page === t) { if (was === t) { opened = g.id; paintOpen(); } scrollTo(0, 0); }
    };
  };
  // 펼쳐지는 움직임이 보이게, 다시 그리지 않고 열고 닫기만 바꿔요.
  function paintOpen() { for (const el of document.querySelectorAll('.ak-g')) { const b = el.querySelector('.ak-q'), on = b.dataset.g === opened, s = el.querySelector('.ak-s'); el.classList.toggle('open', on); b.setAttribute('aria-expanded', on); if (s) s.inert = !on; } }
  function clearQ() { q = ''; const i = $('navq'); if (i) { i.value = ''; i.parentNode.classList.remove('has'); } }

  // ── 봇 바꾸기 ──
  botUi = function () {
    botNames(); R.dataset.bot = curBot; const sw = $('botsw'); if (!sw || !G) return;
    sw.innerHTML = ['member', 'manager'].map(b => { const st = botState(b); return '<button type="button" role="tab" aria-selected="' + (b === curBot) + '" data-b="' + b + '" title="' + esc(st.text) + '">' + face(b) + '<span>' + esc(BOTS[b].name) + '</span>' + (st.ok ? '' : '<i class="bd ' + st.dot + '"></i>') + '</button>'; }).join('')
      + (canAll() ? '<button type="button" role="tab" class="ak-both" aria-selected="' + (curBot === 'all') + '" data-b="all" title="통합 관리: 두 봇의 질문을 함께 봐요"><span>둘 다</span></button>' : '');
    for (const b of sw.children) b.onclick = () => { clearQ(); setBot(b.dataset.b); };
    const im = $('ak_char'); if (im) im.className = 'ak-char ' + curBot;
    const c = $('content'), nb = curBot === 'all' ? PAGE_BOT[page] : curBot; if (!c || !nb) return; const st = botState(nb);
    if (!st.ok) c.insertAdjacentHTML('afterbegin', '<div class="note bnote"><span>' + esc(st.text) + '</span>' + (st.invite && canAll() ? '<a href="' + esc(st.invite) + '" target="_blank" rel="noopener"><button class="small primary">' + esc(BOTS[nb].name) + ' 초대하기</button></a>' : '') + '</div>');
  };

  // ── 틀 ──
  const newShell = function () {
    _shell(); adopt(); const side = $('side'), srv = side.querySelector('.srv'), foot = side.querySelector('.foot'), nav = $('nav');
    side.className = 'ak-side'; side.replaceChildren(); side.setAttribute('aria-label', '질문으로 된 메뉴');
    side.insertAdjacentHTML('beforeend', '<div class="ak-top"><div id="botsw" class="ak-sw" role="tablist" aria-label="봇 고르기"></div><button type="button" class="ak-x" aria-label="메뉴 닫기"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>');
    side.appendChild(srv);
    side.insertAdjacentHTML('beforeend', '<p class="ak-ti">무엇이<br>궁금하세요?</p><div class="ak-find" role="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="navq" type="text" placeholder="질문이나 메뉴 이름으로 찾기" aria-label="질문이나 메뉴 이름으로 찾기" autocomplete="off"><button type="button" class="ak-nx" aria-label="찾는 말 지우기">✕</button></div>');
    side.appendChild(nav);
    side.insertAdjacentHTML('beforeend', '<div class="ak-pic" aria-hidden="true"><div id="ak_char" class="ak-char member"><img class="m" src="/img/char-member.webp' + IMG + '" alt=""><img class="k" src="/img/char-manager.webp' + IMG + '" alt=""></div></div>');
    side.appendChild(foot); foot.insertAdjacentHTML('afterbegin', '<button type="button" class="ak-try" onclick="askSwitch(\'old\')">예전 화면으로 돌아가기</button>');
    side.querySelector('.ak-x').onclick = () => side.classList.remove('open');
    const i = $('navq'), box = i.parentNode, sync = () => { q = i.value; box.classList.toggle('has', !!q); buildNav(); mark(); };
    i.addEventListener('input', sync);
    i.addEventListener('keydown', e => { if (e.key === 'Enter') { const b = nav.querySelector('.ak-sb:not([disabled])'); if (b && q.trim()) { i.blur(); b.click(); } } else if (e.key === 'Escape') { clearQ(); sync(); i.blur(); } });
    box.querySelector('.ak-nx').onclick = () => { i.value = ''; sync(); i.focus(); };
    const top = document.querySelector('main .top'), mb = top.querySelector('.menu'); mb.removeAttribute('onclick'); mb.setAttribute('aria-label', '질문 메뉴 열기');
    mb.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg><b id="ak_here"></b>'; mb.onclick = () => { side.classList.add('open'); side.querySelector('.ak-x').focus({ preventScroll: true }); };
    side.addEventListener('keydown', e => { if (e.key === 'Escape' && side.classList.contains('open') && !q) { side.classList.remove('open'); mb.focus(); } });
  };
  const mark = () => { for (const b of document.querySelectorAll('#nav .ak-sb')) { const on = b.dataset.p === page; b.classList.toggle('active', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); } };

  const _render = render;
  render = function () {
    if (!G) return; closePop(); W = [];
    if (curBot === 'all' && !canAll()) curBot = 'member';
    if (!allowed(page)) page = 'overview';
    // 다른 봇의 질문을 열면 그 봇으로 바꿔요.
    const g = groupFor(page); if (g && g.bot !== 'dev' && curBot !== 'all' && g.bot !== curBot) { curBot = g.bot; localStorage.setItem('bot', curBot); }
    opened = g ? g.id : null; R.dataset.bot = curBot;
    _render(); mark();
    const h = $('ak_here'); if (h) h.textContent = g ? g.q : pageName(page);
    if (page.startsWith('q-') && g && !subsOf(g).length) go('overview');
  };

  return newShell;
  }

  // ── 로그인 ──
  function login() {
    const face = b => '<img class="ak-face" src="/img/face-' + b + '.webp' + IMG + '" alt="">', err = new URLSearchParams(location.search).get('error');
    root.innerHTML = '<div class="ak-login"><div><p class="ak-lb">' + face('member') + face('manager') + '</p><h1>무엇이<br>궁금하세요?</h1><p>민쭌봇과 만준봇에게 물어보고, 문장을 눌러 서버를 바꿔요.<br>내 목소리는 누구나, 서버 설정은 매니저부터 바꿀 수 있어요.</p>' + (err ? '<p class="ak-err" role="alert">' + esc(ERRORS[err] || ERRORS.error) + '</p>' : '') + '<a class="ak-in" href="/auth/login">디스코드로 로그인</a></div><img class="ak-l1" src="/img/char-member.webp' + IMG + '" alt=""></div>';
  }
})();
