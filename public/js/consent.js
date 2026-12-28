'use strict';
// 약관 동의 화면이에요. 로그인했지만 아직 동의하지 않은 사람에게 대시보드 대신 보여 줘요.
// 글은 /terms와 /privacy에서 그대로 가져와요. 끝까지 내려야 체크할 수 있어요. 서버도 동의를 확인해서, 이 화면을 건너뛰어도 대시보드 정보는 나오지 않아요.
(() => {
  const DOCS = [['terms', '이용약관'], ['privacy', '개인정보 처리방침']];
  const done = () => DOCS.every(([id]) => $('cs_' + id).checked);

  window.showConsent = function () {
    if ($('cs_go')) return;
    G = null; closeModal();
    root.innerHTML = '<main class="cs"><div class="cs-in"><h1>약관을 읽고 동의해 주세요</h1><p class="cs-lead">민쭌봇과 만준봇, 대시보드를 쓰려면 동의가 필요해요. 한 번만 동의하면 디스코드에서도 다시 묻지 않아요.</p>'
      + DOCS.map(([id, name]) => '<section class="cs-doc"><h2 id="cs_h_' + id + '">' + name + '</h2><div class="cs-text" id="cs_t_' + id + '" tabindex="0" role="region" aria-labelledby="cs_h_' + id + '" aria-busy="true"><p>불러오는 중이에요.</p></div>'
        + '<label class="cs-ck"><input type="checkbox" id="cs_' + id + '" disabled aria-describedby="cs_n_' + id + '"><span>' + name + '을 읽었고 동의해요</span></label><p class="cs-note" id="cs_n_' + id + '">끝까지 읽으면 체크할 수 있어요.</p></section>').join('')
      + '<p class="cs-age">만 14세 미만은 보호자가 동의해야 쓸 수 있어요. 동의하지 않아도 되지만, 그러면 봇 기능과 대시보드를 쓸 수 없어요. 동의는 언제든 취소할 수 있어요.</p>'
      + '<div class="cs-btns"><button class="primary" id="cs_go" disabled>동의하고 시작하기</button><button id="cs_out">동의하지 않고 로그아웃</button></div></div></main>';
    for (const [id] of DOCS) { $('cs_' + id).onchange = e => { $('cs_go').disabled = !done(); $('cs_n_' + id).textContent = e.target.checked ? '동의했어요.' : '이제 체크할 수 있어요.'; }; load(id); }
    $('cs_out').onclick = logout;
    $('cs_go').onclick = async () => {
      const b = $('cs_go'); b.disabled = true;
      try { await api('/api/consent', { terms: true, privacy: true }); root.innerHTML = ''; await start(); }
      catch (e) { toast(e.message, 1); if ($('cs_go')) b.disabled = !done(); }
    };
  };

  function unlock(id) { const c = $('cs_' + id); if (!c || !c.disabled) return; c.disabled = false; $('cs_n_' + id).textContent = '이제 체크할 수 있어요.'; }

  async function load(id) {
    const box = $('cs_t_' + id);
    try {
      const r = await fetch('/' + id, { credentials: 'same-origin' }); if (!r.ok) throw Error();
      const doc = new DOMParser().parseFromString(await r.text(), 'text/html').querySelector('main'); if (!doc) throw Error();
      doc.querySelector('h1')?.remove();
      for (const a of doc.querySelectorAll('a')) { a.target = '_blank'; a.rel = 'noopener'; }
      box.replaceChildren(...doc.childNodes);
      const check = () => { if (box.scrollTop + box.clientHeight >= box.scrollHeight - 24) unlock(id); };
      box.addEventListener('scroll', check, { passive: true }); check();
    } catch {
      // 글을 못 불러오면 새 창에서 읽고 체크할 수 있게 해요.
      box.innerHTML = '<p>글을 불러오지 못했어요. <a href="/' + id + '" target="_blank" rel="noopener">새 창에서 읽기</a></p>';
      box.querySelector('a').addEventListener('click', () => unlock(id));
    }
    box.removeAttribute('aria-busy');
  }

  /** 대시보드 맨 아래 '동의 취소' */
  window.askWithdraw = function () {
    modal('<h2>약관 동의를 취소할까요?</h2><p>취소하면 바로 로그아웃되고, 디스코드에서도 봇 기능을 쓸 수 없어요. 레벨과 활동도 새로 기록하지 않아요.</p><p class="muted">이미 저장된 기록은 남아 있어요. 디스코드에서 /내정보삭제로 지울 수 있어요.</p><div class="row"><button id="cs_wno">그대로 두기</button><button class="danger" id="cs_wyes">동의 취소하기</button></div>');
    $('cs_wno').onclick = closeModal;
    $('cs_wyes').onclick = async e => { e.target.disabled = true; try { await api('/api/consent', { withdraw: true }); await logout(); } catch (x) { toast(x.message, 1); e.target.disabled = false; } };
  };
})();
