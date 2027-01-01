// 개발자 화면 'DM 문의함': 두 봇에게 온 DM 문의를 보고 답하고, 한 사람에게 먼저 DM을 보내요. 서버 쪽은 src/web/apiInquiry.ts예요.
(() => {
  let D = null, cur = '', drawn = '', who = null, timer = 0;
  const call = async (name, body) => (await act('dev.inquiry.' + name, body || {})).result;
  const face = (x, sz) => x.avatar ? '<img class="av" style="width:' + sz + 'px;height:' + sz + 'px" src="' + esc(x.avatar) + '" alt="">' : '<span class="av iq-no" style="width:' + sz + 'px;height:' + sz + 'px" aria-hidden="true">💬</span>';
  const badge = q => q.closedAt ? '<span class="badge off">끝남</span>' : !q.agreed ? '<span class="badge off">답장 기다리는 중</span>' : q.unread ? '<span class="badge">새 글 ' + q.unread + '</span>' : '<span class="badge">진행 중</span>';
  const one = () => D && D.list.find(x => x.id === cur);

  VIEWS.devinquiry = () => '<div class="intro"><h1>DM 문의함</h1><p class="muted">두 봇에게 온 DM 문의를 보고 답해요. 안내에 동의한 글만 여기에 와요.</p></div>'
    + '<div class="iq"><div class="card"><h2>문의 목록</h2><div id="iq_list" class="list"><div class="empty">불러오는 중…</div></div></div>'
    + '<div class="card" id="iq_talk"><div class="empty">왼쪽에서 문의를 골라 주세요.</div></div></div>'
    + '<div class="card"><h2>먼저 DM 보내기</h2><p class="muted">한 번에 한 사람에게만 보낼 수 있어요. 봇과 같은 서버에 있고 DM을 열어 둔 사람만 받아요.</p>'
    + '<div class="row"><label>보낼 봇<select id="iq_bot"></select></label><label>받는 사람<input id="iq_q" maxlength="40" placeholder="이름이나 사용자 ID"></label><button class="fit" id="iq_find">찾기</button></div>'
    + '<div id="iq_found" class="list"></div><label>내용<textarea id="iq_first" maxlength="2000"></textarea></label><button class="primary fit" id="iq_send">보내기</button></div>';

  function list() {
    const el = $('iq_list'); if (!el) return;
    el.innerHTML = D.list.map(q => '<button type="button" class="item iq-item' + (q.id === cur ? ' on' : '') + '" data-q="' + esc(q.id) + '"' + (q.id === cur ? ' aria-current="true"' : '') + '>' + face(q, 36) + '<span class="grow"><b>' + esc(q.name) + '</b> ' + badge(q)
      + '<span class="muted iq-pre">' + esc(q.preview) + '</span><span class="muted">' + esc(BOTS[q.bot].name) + ' · ' + kst(q.last) + '</span></span></button>').join('') || '<div class="empty">아직 온 문의가 없어요.</div>';
    for (const b of el.querySelectorAll('[data-q]')) b.onclick = () => { cur = b.dataset.q; drawn = ''; load(); };
  }
  const lines = () => (D.lines || []).map(l => '<div class="iq-line' + (l.from === 'dev' ? ' mine' : '') + '"><div class="iq-bub">' + (l.text ? esc(l.text) : '') + ((l.files || []).length ? '<div class="iq-file">📎 ' + l.files.map(esc).join(', ') + '</div>' : '') + '</div><span class="muted">' + kst(l.at) + '</span></div>').join('');
  function talk() {
    const el = $('iq_talk'), q = one(); if (!el) return;
    if (!q) { drawn = ''; el.innerHTML = '<div class="empty">' + (D.list.length ? '목록에서 문의를 골라 주세요.' : '봇에게 DM이 오면 여기에서 답할 수 있어요.') + '</div>'; return; }
    // 쓰던 답장이 지워지지 않게, 같은 문의를 다시 읽을 때는 대화만 바꿔요.
    const shape = [q.id, !!q.closedAt, q.blocked, q.agreed].join();
    if (drawn !== shape) {
      const keep = drawn.split(',')[0] === q.id && $('iq_t') ? val('iq_t') : ''; drawn = shape;
      el.innerHTML = '<div class="iq-head">' + face(q, 40) + '<div class="grow"><b>' + esc(q.name) + '</b><div class="muted">' + esc(BOTS[q.bot].name) + ' · ID ' + esc(q.userId) + '</div></div></div><div class="iq-lines" id="iq_lines" tabindex="0" aria-label="대화 내용"></div>'
        + (D.lines && D.lines.some(l => l.files) ? '<p class="note">사진과 파일은 저장하지 않아요. 디스코드로 온 문의 DM에서 볼 수 있어요.</p>' : '')
        + '<label>답장<textarea id="iq_t" maxlength="' + D.max + '"></textarea></label><div class="row"><button class="primary fit" id="iq_r">' + (q.closedAt ? '다시 열고 보내기' : '보내기') + '</button>'
        + (q.closedAt ? '' : '<button class="fit" id="iq_c">문의 끝내기</button>') + '<button class="fit" id="iq_b">' + (q.blocked ? '막기 풀기' : '이 사람 문의 막기') + '</button><button class="fit danger" id="iq_d">기록 지우기</button></div>'
        + '<p class="note">' + (q.closedAt ? '끝난 지 ' + D.keepDays + '일이 지나면 저절로 지워져요.' : D.idleDays + '일 동안 대화가 없으면 저절로 끝나요.') + '</p>';
      $('iq_t').value = keep;
      const go = (b, name, body, ok, sure) => { $(b) && ($(b).onclick = async e => { if (sure && !confirm(sure)) return; const t = e.currentTarget; t.disabled = true; try { await call(name, { id: q.id, ...body() }); if (name === 'reply' && $('iq_t')) $('iq_t').value = ''; toast(ok); await load(); } catch (x) { toast(x.message, 1); } t.disabled = false; }); };
      go('iq_r', 'reply', () => ({ text: val('iq_t') }), '답장을 보냈어요.'); go('iq_c', 'close', () => ({}), '문의를 끝냈어요.', '이 문의를 끝낼까요? 상대방에게도 알려 드려요.');
      go('iq_b', 'block', () => ({ on: !q.blocked }), q.blocked ? '막기를 풀었어요.' : '이제 이 사람의 문의를 받지 않아요.', q.blocked ? '' : '이 사람이 보내는 문의를 받지 않을까요?');
      go('iq_d', 'remove', () => ({}), '기록을 지웠어요.', '이 대화 기록을 지울까요? 되돌릴 수 없어요.');
    }
    const box = $('iq_lines'), html = lines(); if (box._h !== html) { box._h = html; box.innerHTML = html; box.scrollTop = box.scrollHeight; }
  }
  async function load() {
    const ask = cur;
    try { const d = await call('info', ask ? { id: ask } : {}); if (ask !== cur) return; D = d; if (cur && !one()) cur = ''; if (page !== 'devinquiry' || !$('iq_list')) return; list(); talk(); const s = $('iq_bot'); if (s && !s.options.length) s.innerHTML = D.bots.map(b => '<option value="' + b + '">' + esc(BOTS[b].name) + '</option>').join(''); }
    catch (e) { const el = $('iq_list'); if (el && !D) el.innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; }
  }
  function found(people) {
    $('iq_found').innerHTML = people.map((p, n) => '<button type="button" class="item iq-item' + (who && who.id === p.id ? ' on' : '') + '" data-n="' + n + '" aria-pressed="' + !!(who && who.id === p.id) + '">' + face(p, 32) + '<span class="grow"><b>' + esc(p.name) + '</b><span class="muted iq-pre">ID ' + esc(p.id) + '</span></span></button>').join('') || '<div class="empty">찾지 못했어요. 사용자 ID로 찾아봐 주세요.</div>';
    for (const b of $('iq_found').querySelectorAll('[data-n]')) b.onclick = () => { who = people[+b.dataset.n]; found(people); };
  }
  VIEWS.devinquiry.after = () => {
    drawn = ''; who = null; load(); clearInterval(timer);
    timer = setInterval(() => { if (page !== 'devinquiry') { clearInterval(timer); return; } if (!document.hidden) load(); }, 15000);
    const find = async () => { who = null; try { found((await call('find', { bot: val('iq_bot'), q: val('iq_q') })).people); } catch (e) { toast(e.message, 1); } };
    $('iq_find').onclick = find; $('iq_q').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) find(); };
    $('iq_bot').onchange = () => { who = null; $('iq_found').innerHTML = ''; };
    $('iq_send').onclick = async e => {
      if (!who) { toast('받는 사람을 찾아서 골라 주세요.', 1); return; }
      if (!confirm(who.name + ' 님에게 보낼까요? 보낸 뒤에는 되돌릴 수 없어요.')) return;
      const b = e.currentTarget; b.disabled = true;
      try { cur = (await call('first', { bot: val('iq_bot'), userId: who.id, text: val('iq_first') })).id; drawn = ''; $('iq_first').value = ''; $('iq_found').innerHTML = ''; $('iq_q').value = ''; who = null; toast('DM을 보냈어요.'); await load(); } catch (x) { toast(x.message, 1); }
      b.disabled = false;
    };
  };
})();
