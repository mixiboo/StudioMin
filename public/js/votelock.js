// 추천해야 열리는 것을 회색으로 보여 주고, 누르면 추천하는 법을 알려 줘요.
// 정말로 막는 일은 서버(src/services/voteUnlock.ts)가 해요. 여기서는 막히는 것을 미리 보여 주기만 해요.
// 새 추천 기능을 만들면 VOTE_LOCK에 [화면, 봇, 회색으로 할 것]을 더해 주세요. 끄기, 지우기, 되돌리기처럼 언제나 되는 것은 넣지 않아요.
(() => {
  'use strict';
  const PET_FREE = ['play.me.release', 'pet.me.house.erase', 'pet.me.adv.dm', 'pet.me.club.leave', 'pet.house.erase', 'pet.settings'].map(a => ':not([data-pl="' + a + '"])').join('');
  const weeklyOn = () => page === 'operations' && !!document.querySelector('[data-kt=weekly].primary');
  /** note: 버튼에 '추천하면 열려요'를 붙여요. if: 이 조건일 때만 잠겨요. */
  const VOTE_LOCK = [
    { page: 'voices', bot: 'member', css: '.vp.lk' },
    { page: 'profile', bot: 'member', css: '.pl-bg:not(.on),#pl_biosave,[data-pl^="play.me.bg"],.ak-r:has([data-k^="profile:"])' },
    { page: 'badges', bot: 'member', css: '.pl-b:not([disabled])' },
    { page: 'pet', bot: 'member', css: '[data-pl^="pet."]' + PET_FREE + ',[data-pl^="play.me."]' + PET_FREE + ',#pl_adopt,#pl_rename,#pt_panel,#pt_call,[data-pg],[data-pv],#pt_guard,#pt_tgo,#pt_cgo,#pt_cdo,#hm_off,#hm_heart,#hm_write,#hm_share,#hm_open,#hm_book' },
    { page: 'games', bot: 'member', css: '[onclick*="fun.game.start"]', note: true },
    { page: 'quiz', bot: 'member', css: '[onclick*="fun.quiz.start"]', note: true },
    { page: 'backup', bot: 'manager', css: '#bk_make', note: true },
    // 켜 둔 자동 백업을 끄는 것은 언제나 돼요.
    { page: 'backup', bot: 'manager', css: '#bk_auto,[data-k^="backup:"]', if: el => !el.checked },
    { page: 'serverstats', bot: 'manager', css: '.ss-d,#ss' },
    { page: 'decor', bot: 'manager', css: '.dct:not([data-k=undo]):not([data-k=presets])', tab: true },
    { page: 'decor', bot: 'manager', css: '#dcbody', if: () => !['undo', 'presets'].includes(decorTab) },
    // 보고서를 끄고 저장하는 것은 언제나 돼요.
    { page: 'operations', bot: 'manager', css: '.kx-save', note: true, if: el => { const on = weeklyOn() && el.closest('[data-kform]')?.querySelector('input[type=checkbox]'); return !!on && on.checked; } },
    { page: 'operations', bot: 'manager', css: '#kx_body [data-kb]', note: true, if: el => { const [s, n] = el.dataset.kb.split('.'); return KX.btns[s]?.[+n]?.action === 'weekly.now'; } },
  ];
  // 메뉴 전체가 추천해야 열리는 화면. 일부만 잠기는 화면은 메뉴를 회색으로 하지 않아요.
  const WHOLE = { pet: 'member', profile: 'member', serverstats: 'manager', decor: 'manager' };
  const shut = bot => !!(G && G.votes && G.votes[bot] && !G.votes[bot].open);
  const PAID = '(추천하면 열려요)';

  function mark() {
    const root = $('content'); if (!root || !G) return;
    const want = new Map();
    for (const r of VOTE_LOCK) if (r.page === page && shut(r.bot)) for (const el of root.querySelectorAll(r.css)) if (!r.if || r.if(el)) want.set(el, r);
    for (const el of root.querySelectorAll('.vl')) if (!want.has(el)) { el.classList.remove('vl', 'vl-n', 'vl-t'); el.removeAttribute('aria-disabled'); delete el.dataset.vl; if (el.title === TIP) el.removeAttribute('title'); }
    for (const [el, r] of want) {
      if (el.dataset.vl === r.bot && el.classList.contains('vl')) continue;
      el.classList.add('vl'); el.classList.toggle('vl-n', !!r.note); el.classList.toggle('vl-t', !!r.tab); el.dataset.vl = r.bot; el.setAttribute('aria-disabled', 'true'); if (!el.title) el.title = TIP;
    }
    for (const o of root.querySelectorAll('select option')) if (o.textContent.endsWith(PAID) && !o.disabled) { o.disabled = true; o.style.color = '#8a8a94'; }
    for (const b of document.querySelectorAll('#nav .ak-i[data-p]')) b.classList.toggle('vl-menu', !!WHOLE[b.dataset.p] && shut(WHOLE[b.dataset.p]));
  }
  const TIP = '추천하면 12시간 동안 열려요';
  function ask(bot) {
    const name = esc(BOTS[bot].name);
    modal('<h2>추천하면 열려요</h2><p class="muted">' + name + '을 추천하면 내 계정에서 12시간 동안 쓸 수 있어요. 한국 디스코드 리스트에서 하트를 누른 뒤 확인 버튼을 누르면 바로 열려요.</p>'
      + '<div class="row"><button class="primary fit" id="vl_go">추천하고 열기</button><button class="fit" id="vl_no">닫기</button></div>');
    $('vl_go').onclick = () => { closeModal(); go('vote' + bot); scrollTo(0, 0); }; $('vl_no').onclick = () => closeModal(); $('vl_go').focus();
  }
  // 회색인 것을 누르면 원래 일은 하지 않고 안내만 띄워요. 꾸미기 메뉴(tab)는 둘러볼 수 있게 그대로 둬요.
  const hit = e => { const el = e.target.closest && e.target.closest('#content .vl'); return el && !el.classList.contains('vl-t') ? el : null; };
  for (const t of ['pointerdown', 'mousedown']) document.addEventListener(t, e => { const el = hit(e); if (el) { e.stopImmediatePropagation(); if (t === 'mousedown') e.preventDefault(); } }, true);
  document.addEventListener('click', e => { const el = hit(e); if (!el) return; e.preventDefault(); e.stopImmediatePropagation(); ask(el.dataset.vl); }, true);
  document.addEventListener('keydown', e => { const el = hit(e); if (!el || e.key === 'Tab' || e.key === 'Escape') return; e.preventDefault(); e.stopImmediatePropagation(); if (e.key === 'Enter' || e.key === ' ') ask(el.dataset.vl); }, true);

  let wait = 0; const later = () => { if (!wait) wait = requestAnimationFrame(() => { wait = 0; mark(); }); };
  const seen = new MutationObserver(later);
  // 로그인한 뒤에 화면 틀이 새로 그려져서, 틀 안이 아니라 문서 전체를 지켜봐요.
  seen.observe(document.body, { childList: true, subtree: true });
  document.addEventListener('change', later);
  later();
})();
