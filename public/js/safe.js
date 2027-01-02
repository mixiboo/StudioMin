// 개발자 화면 '안전 장치': 기록 백업과 이용 제한이에요. 서버 쪽은 src/web/apiSafe.ts예요. 모양은 '봇 상태'의 bh- 스타일을 같이 써요.
(() => {
  let D = null, busy = '', key = '';
  const call = async (name, body) => (await act('dev.safe.' + name, body || {})).result, here = () => page === 'devsafe' && $('sf');
  const size = n => n >= 1e6 ? (n / 1e6).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1e3)) + 'KB';

  function backup() {
    const b = D.backup, bad = b.error || b.sendError, tag = b.running ? ['warn', '하는 중'] : b.ok ? ['ok', '잘 되고 있어요'] : b.at ? ['warn', '확인해 주세요'] : ['warn', '아직 없어요'];
    return '<section class="bh-c"><div class="bh-h"><h2>기록 백업</h2><span class="bh-tag ' + tag[0] + '">' + tag[1] + '</span></div>'
      + '<p class="bh-s">레벨, 포인트, 펫, 서버 설정 같은 기록을 날마다 새벽 4시가 지나면 잠가서 보관하고, 내 디스코드 DM으로도 보내요. ' + b.keepDays + '일이 지나면 지워요.</p>'
      + '<div class="bh-row"><div>마지막 백업</div><b class="bh-v">' + (b.at ? kst(b.at) : '아직 없어요') + '</b></div>'
      + '<div class="bh-row"><div>크기</div><b class="bh-v">' + (b.at ? size(b.size) + ' · 파일 ' + b.files + '개' : '-') + '</b></div>'
      + '<div class="bh-row"><div>DM으로 보낸 때</div><b class="bh-v">' + (b.sentAt ? kst(b.sentAt) : '아직 없어요') + '</b></div>'
      + (bad ? '<div class="bh-row"><div class="bh-e">' + esc(bad) + '</div></div>' : '')
      + '<div class="bh-b"><button type="button" class="primary" id="sf_now"' + (busy ? ' disabled' : '') + '>' + (busy === 'backup' ? '백업하는 중…' : '지금 백업하기') + '</button></div></section>';
  }
  function keyCard() {
    const saved = D.backup.keySaved;
    return '<section class="bh-c" id="sf_key"><div class="bh-h"><h2>백업 열쇠</h2><span class="bh-tag ' + (saved ? 'ok' : 'bad') + '">' + (saved ? '보관했어요' : '아직 보관하지 않았어요') + '</span></div>'
      + '<p class="bh-s">백업을 여는 비밀번호 같은 것이에요. 봇이 도는 컴퓨터가 고장 나면 열쇠도 함께 사라지니, 나만 아는 안전한 곳에 적어 두세요. 다른 사람에게 보여 주거나 디스코드에 올리지 마세요.</p>'
      + (key ? '<label>열쇠<input id="sf_k" readonly value="' + esc(key) + '"></label>' : '')
      + '<div class="bh-b">' + (key ? '<button type="button" id="sf_copy">복사하기</button>' + (saved ? '' : '<button type="button" class="primary" id="sf_saved">보관했어요</button>') + '<button type="button" id="sf_hide">가리기</button>' : '<button type="button" id="sf_show">백업 열쇠 보기</button>') + '</div></section>';
  }
  const row = (kind, x) => '<div class="bh-row"><div><b>' + esc(x.name) + '</b><div class="bh-s">' + (kind === 'users' ? '사람' : '서버') + ' · ID ' + esc(x.id) + ' · ' + kst(x.at) + '</div><div class="bh-e">' + esc(x.reason) + '</div></div><button type="button" data-free="' + kind + ':' + esc(x.id) + '" aria-label="' + esc(x.name) + ' 막기 풀기">풀기</button></div>';
  function blocked() {
    const l = [...D.blocked.users.map(x => ['users', x]), ...D.blocked.guilds.map(x => ['guilds', x])].sort((a, b) => b[1].at - a[1].at);
    return '<h2>막은 목록</h2>' + (l.length ? '<div class="bh-sc">' + l.map(x => row(...x)).join('') + '</div>' : '<p class="bh-s">막은 사람이나 서버가 없어요.</p>');
  }
  VIEWS.devsafe = () => '<div class="intro"><h1>안전 장치</h1><p class="muted">두 봇의 기록을 날마다 백업하고, 봇을 악용하는 사람과 서버를 막아요.</p></div><div id="sf" class="bh"><div class="bh-2"><div id="sf_b"><div class="empty">불러오는 중…</div></div><div id="sf_kc"></div></div>'
    + '<div class="bh-2"><section class="bh-c" id="sf_block"><h2>이용 막기</h2><p class="bh-s">사람을 막으면 모든 서버에서 두 봇과 대시보드를 쓸 수 없어요. 서버를 막으면 두 봇이 나가고 다시 초대해도 바로 나와요.</p>'
    + '<label>막을 대상<select id="sf_kind"><option value="users">사람</option><option value="guilds">서버</option></select></label><label>ID<input id="sf_id" inputmode="numeric" maxlength="25" placeholder="숫자로 된 ID"></label>'
    + '<label>사유<input id="sf_why" maxlength="200" placeholder="막힌 사람에게도 보여요"></label><div class="bh-b"><button type="button" class="danger" id="sf_go">막기</button></div></section><section class="bh-c" id="sf_list"></section></div></div>';
  function draw() {
    if (!here() || !D) return;
    $('sf_b').innerHTML = backup(); $('sf_kc').innerHTML = keyCard(); $('sf_list').innerHTML = blocked();
    $('sf_now').onclick = () => go('backup', {}, '백업하고 DM으로 보냈어요.', r => r.backup.sendError);
    if ($('sf_show')) $('sf_show').onclick = async () => { try { key = (await call('key')).key; draw(); $('sf_k').select(); } catch (e) { toast(e.message, 1); } };
    if (key) {
      $('sf_hide').onclick = () => { key = ''; draw(); };
      $('sf_copy').onclick = async () => { try { await navigator.clipboard.writeText(key); toast('복사했어요.'); } catch { $('sf_k').select(); toast('직접 복사해 주세요.', 1); } };
      if ($('sf_saved')) $('sf_saved').onclick = () => { key = ''; go('keysaved', {}, '좋아요. 잘 보관해 주세요.'); };
    }
    for (const b of $('sf_list').querySelectorAll('[data-free]')) b.onclick = () => { const [kind, id] = b.dataset.free.split(':'); go('unblock', { kind, id }, '풀었어요.'); };
  }
  async function go(name, body, ok, bad) {
    if (busy) return; busy = name; draw(); let done = false;
    try { const r = await call(name, body); D = r; const why = bad && bad(r); toast(why || ok, !!why); done = true; } catch (e) { toast(e.message, 1); }
    busy = ''; draw(); return done;
  }
  VIEWS.devsafe.after = async () => {
    key = ''; busy = '';
    $('sf_go').onclick = async () => {
      const kind = val('sf_kind'), id = val('sf_id').trim();
      if (!confirm(kind === 'users' ? '이 사람이 모든 서버에서 두 봇을 쓸 수 없게 막을까요?' : '이 서버에서 두 봇이 나갈까요? 그 서버의 설정과 기록은 모두 지워지고 되돌릴 수 없어요.')) return;
      if (await go('block', { kind, id, reason: val('sf_why') }, '막았어요.', r => r.failed && '막았지만 서버에서 나오지 못했어요. 봇을 다시 켜면 한 번 더 나가요.') && $('sf_id')) $('sf_id').value = $('sf_why').value = '';
    };
    try { D = await call('info'); draw(); } catch (e) { if (here()) $('sf_b').innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; }
  };
})();
