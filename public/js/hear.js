// 미리듣기: 정해진 한 문장을 이 기기에서 바로 들려줘요. 음성 채널에 들어가지 않아도 돼요.
// 갑자기 큰 소리가 나지 않게, 대시보드를 연 뒤 처음 누를 때는 소리를 내지 않고 음량부터 물어봐요.
// 버튼 만드는 법: 목소리 하나는 class="vhear" data-h="목소리 id", 화면에서 고른 값으로 들을 때는 data-hear="my"(내 TTS 설정)·"rs"(원격 TTS 말하기)예요.
(() => {
  'use strict';
  const BTN = '.vhear,[data-hear]', KEEP = 40, heard = new Map();
  const name = id => { const p = G.myTts.presets.find(x => x.id === id); return p ? p.label : id; };
  const FORMS = {
    my() { const { speed, pitch, shift, bass, treble, effectAmount, effect, ending } = myForm(), preset = G.myTts.settings.preset; return { label: name(preset), body: { preset, speed, pitch, shift, bass, treble, effectAmount, effect, ending } }; },
    rs() { const { preset, speed, pitch } = rsForm; return { label: name(preset), body: { preset, speed, pitch } }; },
  };
  const keyOf = b => b.dataset.hear || 'v:' + b.dataset.h;
  const read = b => b.dataset.hear ? FORMS[b.dataset.hear]() : { label: name(b.dataset.h), body: { preset: b.dataset.h } };
  let volume = 30, asked = false, want = null, now = null, ctx = null, gain = null, src = null, where = '', back = null;
  try { const v = parseInt(localStorage.getItem('hearVolume'), 10); if (v >= 0 && v <= 100) volume = v; } catch { /* 저장을 막아 둔 브라우저 */ }

  const card = document.createElement('section');
  card.id = 'hear'; card.hidden = true; card.setAttribute('role', 'dialog'); card.setAttribute('aria-labelledby', 'hear_h');
  card.innerHTML = '<div class="hear-top"><b id="hear_h"></b><button type="button" id="hear_x" aria-label="미리듣기 닫기">✕</button></div><p id="hear_n"></p>'
    + '<label class="hear-vol"><span>음량</span><input type="range" id="hear_v" min="0" max="100" step="1"><output id="hear_o"></output></label>'
    + '<button type="button" class="primary" id="hear_go"></button><small>이 음량은 지금 쓰는 기기에서 미리들을 때만 쓰여요.</small>';
  document.body.appendChild(card);
  const el = id => card.querySelector('#' + id);
  el('hear_v').value = volume;

  const put = (b, t) => { if (b.textContent !== t) b.textContent = t; };
  const idle = b => b.dataset.hear ? '미리듣기' : '듣기';
  function paint() {
    for (const b of document.querySelectorAll(BTN)) { const on = now?.key === keyOf(b); put(b, on ? (now.on ? '멈추기' : '준비 중') : idle(b)); b.classList.toggle('on', on); }
    put(el('hear_go'), now ? (now.on ? '멈추기' : '준비 중') : '듣기'); el('hear_go').disabled = !!now && !now.on;
    put(el('hear_h'), asked ? '미리듣기' : '미리듣기 전에 음량 조절 했나요?'); put(el('hear_n'), want ? want.label : '');
    put(el('hear_o'), volume + '%'); el('hear_v').style.setProperty('--p', volume + '%');
  }
  /** 귀에는 막대의 절반이 절반 크기로 들리도록 제곱으로 줄여요. */
  const setGain = () => { if (gain) gain.gain.value = (volume / 100) ** 2; };
  function stop() { const s = src; src = null; now = null; if (s) { s.onended = null; s.stop(); } paint(); }
  function open(from) { where = page; if (card.hidden) { card.hidden = false; back = from; } document.documentElement.classList.add('hear-on'); paint(); }
  function close() { if (card.hidden) return; const focus = card.contains(document.activeElement); stop(); card.hidden = true; document.documentElement.classList.remove('hear-on'); if (focus && back?.isConnected) back.focus(); }

  async function play() {
    if (!want || now) return;
    asked = true; const my = now = { key: want.key, on: false }, body = want.body, id = JSON.stringify(body); paint();
    try {
      if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); gain = ctx.createGain(); gain.connect(ctx.destination); }
      ctx.resume(); setGain(); // 휴대폰은 누른 순간에 켜야 소리가 나요
      let buf = heard.get(id);
      if (!buf) {
        const wav = atob((await act('me.tts.listen', body)).result.wav), u = new Uint8Array(wav.length); for (let i = 0; i < u.length; i++) u[i] = wav.charCodeAt(i);
        buf = await ctx.decodeAudioData(u.buffer); heard.set(id, buf); if (heard.size > KEEP) heard.delete(heard.keys().next().value);
      }
      if (now !== my) return;
      const s = src = ctx.createBufferSource(); s.buffer = buf; s.connect(gain); s.onended = () => { if (src === s) stop(); };
      my.on = true; s.start(); paint();
    } catch (e) { if (now === my) stop(); toast(e.message, 1); }
  }

  document.addEventListener('click', e => {
    const b = e.target.closest?.(BTN); if (!b) return;
    const key = keyOf(b);
    if (now && !now.on) { toast('앞에 누른 목소리를 준비하고 있어요.'); return; }
    if (now?.key === key) { stop(); return; }
    stop(); want = { key, ...read(b) }; open(b);
    if (asked) play(); else el('hear_v').focus();
  });
  el('hear_go').onclick = () => {
    if (now) { stop(); return; }
    const b = [...document.querySelectorAll(BTN)].find(x => keyOf(x) === want.key); if (b) want = { key: want.key, ...read(b) }; // 그사이 바꾼 값으로 들어요
    play();
  };
  el('hear_x').onclick = close;
  el('hear_v').oninput = e => { volume = +e.target.value; setGain(); paint(); try { localStorage.setItem('hearVolume', volume); } catch { /* 저장을 막아 둔 브라우저 */ } };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !card.hidden) close(); });
  // 화면이 다시 그려지면 버튼 글자를 맞추고, 다른 메뉴로 가면 소리를 멈춰요.
  let soon = 0;
  new MutationObserver(() => { if (soon || card.hidden) return; soon = requestAnimationFrame(() => { soon = 0; if (page !== where) close(); else paint(); }); }).observe(document.body, { childList: true, subtree: true });
})();
