// 예전부터 있던 화면(생일, 고민함, 미니게임 등)에 '디스코드 채널에 패널 올리기' 칸을 넣어요. 관리진에게만 보여요.
// 1-1부터 만든 화면(추억 상자 등)은 서버가 같은 칸을 보내 줘요(src/features/joinpanel/joinpanel.ts의 panelSection).
// 패널을 올리고 고치는 일은 서버(src/features/joinpanel/core.ts)가 해요. 화면과 패널을 더하면 PANEL에 한 줄을 더해 주세요.
(() => {
  'use strict';
  // [화면]: 어느 칸 앞에 넣을지. 비우면 화면 맨 아래에 넣어요. home: 그 기능이 글을 올리는 채널도 여기에서 정해요.
  const PANEL = {
    birthdays: { before: '#fx_br', home: true }, confess: { before: '#pl_csave', home: true }, points: { before: '#fx_cp' }, shop: { before: '#fx_sn' }, games: {},
    missions: {}, badges: {}, profile: {}, friends: {}, activity: {}, levels: {},
  };
  const SAY = {
    birthdays: '다가오는 생일 목록과 생일 등록 버튼을 올려요. 생일이 바뀌면 저절로 고쳐져요.', confess: '고민 쓰기 버튼을 올려요. 쓴 고민은 아래에서 정한 채널에 이름 없이 올라가요.',
    points: '출석하기, 내 포인트, 상점, 순위 버튼을 올려요.', games: '가위바위보, 숫자야구, 끝말잇기, 초성 퀴즈 버튼을 올려요. 멤버가 채팅할 수 있는 채널에 올려 주세요.',
  };
  const got = new Map(); let soon = 0, was = '';
  const key = () => guildId + ':' + page;
  async function load() {
    const k = key(), id = page; if (got.has(k)) return; got.set(k, null);
    try { const r = await act('joinpanel.one.info', { id }); got.set(k, r.result); } catch { got.set(k, false); }
    if (k === key()) paint();
  }
  function html(d) {
    const at = d.channelId;
    return '<h2>디스코드 채널에 패널 올리기</h2><p class="muted">' + esc(SAY[d.id] || '버튼이 달린 패널을 올려요. 멤버는 명령어를 몰라도 버튼만 눌러서 참여해요.') + '</p>'
      + '<label>버튼을 올릴 채널<select id="jp_ch">' + chOpt(at, '올리지 않음') + '</select></label>'
      + (d.home && PANEL[d.id].home ? '<label>' + esc(d.home.label) + '<select id="jp_home">' + chOpt(d.home.channelId, d.id === 'confess' ? '쓰지 않음' : '보내지 않음') + '</select></label>' : '')
      + '<div class="kx-btns"><button class="primary" id="jp_save">저장</button>' + (d.make ? '<button id="jp_make">새 채널 만들기</button>' : '') + (at ? '<button id="jp_again">맨 아래에 다시 올리기</button>' : '') + '<button id="jp_all">다른 패널도 보기</button></div>'
      + '<p class="note">' + (at ? '지금 ' + esc(chName(at)) + ' 채널에 있어요. 채널을 비우고 저장하면 패널을 내려요.' : '아직 올린 패널이 없어요.') + '</p>';
  }
  async function send(b, action, body) {
    b.disabled = true; const k = key();
    try {
      const r = (await act(action, body)).result || {}; toast([r.toast || '저장했어요.', ...(r.notes || [])].join('\n')); got.delete(k);
      if (k !== key()) return;
      $('jp_card')?.remove(); if ($('fx_body')) await fxLoad(); else if ($('pl_body')) await plLoad(); paint();
    } catch (e) { toast(e.message, 1); b.disabled = false; }
  }
  function paint() {
    soon = 0; if (G && key() !== was) { got.delete(was); was = key(); } // 다른 화면에 다녀오면 다시 물어봐요. 디스코드에서 바꾼 것도 보이게요.
    const root = $('content'), p = PANEL[page]; if (!root || !G || !p || !pageMgr(page) || isPageBlocked(page)) return;
    const d = got.get(key()); if (d === undefined) { load(); return; } if (!d || $('jp_card')) return;
    const near = p.before && root.querySelector(p.before)?.closest('.card'); if ((p.before || $('fx_body') || $('pl_body')) && !root.querySelector('.card')) return; // 아직 화면을 불러오는 중이에요
    const el = document.createElement('div'); el.className = 'card'; el.id = 'jp_card'; el.innerHTML = html(d);
    if (near) near.before(el); else ($('fx_body') || $('pl_body') || root).append(el);
    $('jp_save').onclick = e => send(e.target, 'joinpanel.set', { id: d.id, channelId: val('jp_ch'), ...($('jp_home') ? { homeId: val('jp_home') } : {}) });
    if ($('jp_again')) $('jp_again').onclick = e => send(e.target, 'joinpanel.again', { id: d.id });
    if ($('jp_make')) $('jp_make').onclick = e => kxPress(e.target, d.make);
    $('jp_all').onclick = () => { go('joinpanel'); scrollTo(0, 0); };
  }
  document.addEventListener('kxmade', () => got.clear()); // 새 채널을 만들면 화면을 다시 그리니까 값도 새로 물어봐요.
  const later = () => { if (!soon) soon = requestAnimationFrame(paint); };
  // 로그인한 뒤에 화면 틀이 새로 그려져서, 틀 안이 아니라 문서 전체를 지켜봐요.
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
})();
