'use strict';
// 구름 위 민쭌봇 디자인(1-2)의 그림. 하늘 머리말과 메뉴마다 다른 그림을 그려요. 겉모습은 css/cloud.css에 있어요.
// ask.js가 머리말을 만들 때 CLOUD.head()로 자리를 만들고, 화면을 다 그린 뒤 CLOUD.paint()를 불러요. 이 파일이 안 와도 ask.js의 머리말로 쓸 수 있어요.
//
// 그림이 있는 화면을 더하려면 ART에 [화면 id]를 더해요.
//  ready(데이터가 왔는지), h(제목), s(설명), art(그림), side(그림 옆 칸), move(그린 뒤 카드를 옮기는 일)
// 그림은 꾸밈이 아니라 지금 값을 보여 줘요. 없는 값을 지어내서 그리지 않아요.
(() => {
  const narrow = matchMedia('(max-width:900px)'), still = matchMedia('(prefers-reduced-motion:reduce)');
  const el = id => document.getElementById(id), num = v => Number(v || 0).toLocaleString('ko-KR');
  let K = null; // ask.js가 주는 도우미(rows, say, face 주소)
  const fresh = {}; // 어느 서버의 자료인지. 서버를 바꾸면 새 자료가 올 때까지 비워 둬요.
  const COUNT = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
  const count = k => COUNT[k] || String(k);
  /** 숫자 뒤에 붙는 말: 2, 4, 5, 9로 끝나면 '예요', 나머지는 '이에요' */
  const isNum = k => num(k) + ('2459'.includes(String(k).slice(-1)) ? '예요' : '이에요');
  const short = (s, k) => { const a = [...String(s)]; return a.length > k ? a.slice(0, k - 1).join('') + '…' : a.join(''); };
  /** 받침이 있으면 앞의 말, 없으면 뒤의 말 */
  const josa = (w, a, b) => { const c = String(w).charCodeAt(String(w).length - 1); return w + (c >= 0xac00 && c <= 0xd7a3 ? ((c - 0xac00) % 28 ? a : b) : b); };

  // ── 그림 조각 ──
  const svg = (w, h, body, label, role) => '<svg class="cl-svg" viewBox="0 0 ' + w + ' ' + h + '"' + (role ? ' role="group"' : ' role="img"') + ' aria-label="' + esc(label) + '">' + body + '</svg>';
  const f1 = v => (+v).toFixed(1);
  /** 흰 구름. x는 가운데, y는 위쪽이에요. */
  const puff = (x, y, w, cls = '') => '<path class="cl-puff ' + cls + '" transform="translate(' + f1(x - w / 2) + ' ' + f1(y) + ') scale(' + (w / 200).toFixed(3) + ')" d="M30 92a26 26 0 0 1-2-52a38 38 0 0 1 66-18a32 32 0 0 1 52 16a28 28 0 0 1 22 54z"/>';
  const text = (x, y, size, t, cls = '', anchor = 'middle') => '<text x="' + f1(x) + '" y="' + f1(y) + '" font-size="' + size + '" text-anchor="' + anchor + '" class="' + cls + '">' + t + '</text>';
  let clip = 0;
  /** 동그란 얼굴. 그림이 없으면 이름 첫 글자를 적어요. */
  const avatar = (x, y, r, name, src) => {
    const id = 'clc' + (++clip);
    return '<circle class="cl-tip" cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + r + '"/>' + (src ? '<clipPath id="' + id + '"><circle cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + r + '"/></clipPath><image href="' + esc(src) + '" x="' + f1(x - r) + '" y="' + f1(y - r) + '" width="' + r * 2 + '" height="' + r * 2 + '" clip-path="url(#' + id + ')" preserveAspectRatio="xMidYMid slice"/>' : text(x, y + r * .36, Math.round(r * .95), esc([...String(name || '?')][0]), 'cl-big'));
  };
  const row = (label, body) => '<div class="cl-row"><span>' + label + '</span>' + body + '</div>';
  const val = t => '<b class="cl-val">' + t + '</b>';
  const meter = (v, max, t) => '<span class="cl-bar"><i style="width:' + Math.max(2, Math.min(100, v / Math.max(1, max) * 100)).toFixed(1) + '%"></i></span><b class="cl-val">' + t + '</b>';
  const goBtn = (p, t, cls = 'soft') => '<button type="button" class="' + cls + '" data-ask-go="' + p + '">' + t + '</button>';
  const btns = list => '<div class="ak-btns">' + list.join('') + '</div>';

  // ── 메뉴마다 다른 그림 ──
  let cat = null, poll = 0;
  const plReady = () => fresh.play === guildId && typeof PL !== 'undefined' && PL, fxReady = () => fresh.fun === guildId && typeof FX !== 'undefined' && FX;

  /** 날마다 그날까지 며칠을 이어서 왔는지 */
  function runs(m) {
    const last = m.lastCheckin && m.lastCheckin.slice(0, 7) === m.today.slice(0, 7) ? +m.lastCheckin.slice(8) : 0, out = {};
    for (const d of [...m.days].sort((a, b) => a - b)) out[d] = (out[d - 1] || 0) + 1;
    for (let d = last, k = m.streak; d > 0 && k > 0; d--, k--) out[d] = Math.max(out[d] || 0, k);
    return out;
  }
  /** 지금도 이어지고 있는 연속 출석 */
  const alive = m => { const y = new Date(Date.parse(m.today + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10); return m.lastCheckin === m.today || m.lastCheckin === y ? m.streak : 0; };
  const nextPoint = () => { const m = FX.me, s = FX.settings; return s.checkinPoints + Math.min(s.streakBonus * (m.checkedIn ? m.streak : alive(m)), s.streakBonusMax); };

  const SKINS = ['#ff8fb8', '#ffb36b', '#ffd95a', '#7fd9a6', '#6bb8ff', '#8d9bff', '#c08bff'];
  const KNOBS = [['speed', '속도'], ['pitch', '피치'], ['volume', '음량'], ['shift', '변조'], ['bass', '저음'], ['treble', '고음'], ['effectAmount', '효과']];
  const SK = { x: i => 44 + i * 72, top: 68, bot: 366 };
  const knobText = (k, v) => k === 'shift' ? (+v ? (+v > 0 ? '+' : '') + v : '0') : myText(k, v).replace('그대로', '0');

  const ART = {
    overview: {
      ok: () => curBot !== 'manager' && !!(G.myTts && G.levels && G.levels.me),
      h: () => G.myTts.settings.enabled === false ? esc(short(person(me.user.id).name, 12)) + ' 님,<br>반가워요' : esc(short(person(me.user.id).name, 12)) + ' 님의 글을<br>읽고 있어요',
      s: () => K.say('overview'),
      art() {
        const t = G.myTts, now = curVoice(), list = [now, ...t.presets.filter(p => !p.locked && p !== now)].filter(Boolean).slice(0, 6), m = G.levels.me, top = G.levels.leaderboard.slice(0, 4), p = G.myPet;
        return '<section><h2>목소리</h2><div class="cl-chips">' + list.map(v => '<button type="button" data-cv="' + esc(v.id) + '" aria-pressed="' + (v === now) + '">' + esc(vname(v)) + '</button>').join('') + '<button type="button" class="cl-all" data-ask-go="voices">모두 보기</button></div>'
          + '<h2>레벨 ' + m.level + '</h2><div class="cl-row"><span class="cl-bar"><i style="width:' + Math.max(3, Math.min(100, m.current / Math.max(1, m.needed) * 100)).toFixed(1) + '%"></i></span></div><p class="cl-mu">' + num(m.needed - m.current) + '점을 더 모으면 레벨 ' + isNum(m.level + 1) + '.</p></section>'
          + '<section><h2>레벨 순위</h2>' + (top.length ? top.map(u => { const w = person(u.id); return '<div class="cl-rk">' + (w.avatar ? '<img src="' + esc(w.avatar) + '" alt="">' : '<i aria-hidden="true">' + esc([...String(w.name || '?')][0]) + '</i>') + '<span>' + esc(w.name) + '</span><b>레벨 ' + u.level + '</b></div>'; }).join('') : '<p class="cl-mu">채팅하거나 음성방에서 놀면 순위가 생겨요.</p>') + '</section>'
          + (p && allowed('pet') && !isPageBlocked('pet') ? '<div class="cl-petl"><span aria-hidden="true">' + p.emoji + '</span><p>' + esc(p.name) + (p.full < 40 ? esc(josa(p.name, '이', '').slice(p.name.length)) + '가 배가 고파 보여요' : esc(josa(p.name, '이', '').slice(p.name.length)) + '는 지금 ' + esc(p.mood)) + '</p><button type="button" data-ask-go="pet">돌봐 주기</button></div>' : '');
      },
      side: () => '<h2>내 TTS 설정</h2>' + K.rows('mytts'),
      bind(box) { for (const b of box.querySelectorAll('[data-cv]')) b.onclick = () => { if (b.getAttribute('aria-pressed') !== 'true') saveMine({ preset: b.dataset.cv }, '목소리를 바꿨어요.'); }; },
    },
    voices: {
      h: () => '어떤 목소리로 읽을까요?', s: () => '이름을 누르면 바로 바뀌어요. 듣기를 누르면 이 기기에서 들려줘요.', wide: 'art',
      side() {
        const t = G.myTts, v = curVoice(), id = t.settings.preset; let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
        const w = Array.from({ length: 16 }, (_, i) => { h = (h * 1103515245 + 12345) >>> 0; return 10 + (h >>> 16) % 52 * Math.sin((i + 1) / 17 * Math.PI); });
        return '<h2>' + esc(v ? vname(v) : id) + '</h2><p class="cl-mu">지금 쓰는 목소리예요.</p>' + svg(436, 140, w.map((q, i) => '<rect class="cl-wave" x="' + (2 + i * 28) + '" y="' + f1(70 - q) + '" width="13" height="' + f1(q * 2) + '" rx="6.5"/>').join(''), '목소리 물결')
          + btns(['<button type="button" class="primary vhear" data-h="' + esc(id) + '">듣기</button>', goBtn('mytts', '세부 조절')]);
      },
      // 목소리 목록은 admin.html이 그린 것을 그대로 옮겨요. 잠긴 목소리와 듣기 버튼이 함께 와요.
      move(art) { for (const x of [...el('content').children]) if (x.matches('.intro,.pills,.voices,.note:not(.bnote)')) art.appendChild(x); },
    },
    mytts: {
      h: () => '풍선으로 목소리를 바꿔요', s: () => '풍선을 잡고 올리거나 내려서 속도, 높낮이, 음량을 맞춰요. 저장하기를 누르면 다음 글부터 그 목소리로 읽어요.',
      art() {
        const f = narrow.matches ? 21 : 16;
        const tip = '<div class="cl-how"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M7 8l5-5 5 5M7 16l5 5 5-5"/></svg><p><b>풍선을 잡고 위아래로 움직여 보세요</b><span>올리면 커지고, 내리면 작아져요. 줄을 눌러도 풍선이 그 자리로 가요.</span></p></div>';
        return tip + svg(520, 440, KNOBS.map(([k, name], i) => '<rect class="cl-rope" data-k="' + k + '" x="' + (SK.x(i) - 34) + '" y="30" width="68" height="386"/><path class="cl-col" id="cl_s_' + k + '" d=""/>' + text(SK.x(i), 434, f, name, 'cl-b') + text(SK.x(i), 20, f, '', 'cl-b').replace('<text', '<text id="cl_o_' + k + '"')
          + '<g class="cl-knob" id="cl_k_' + k + '" data-k="' + k + '" role="slider" tabindex="0" aria-orientation="vertical" aria-label="' + name + '" style="--c:' + SKINS[i] + '"><circle class="cl-hit" r="35"/><path class="cl-bal" d="M0 27C-15 24-24 10-24-4a24 24 0 0 1 48 0C24 10 15 24 0 27l6 8h-12z"/><ellipse class="cl-shine" cx="-9" cy="-12" rx="5" ry="8" transform="rotate(28 -9 -12)"/><path class="cl-ud up" d="M-6-37l6-6 6 6"/><path class="cl-ud dn" d="M-6 43l6 6 6-6"/></g>').join('') + (played() ? '' : '<g class="cl-hand" id="cl_hand" aria-hidden="true"><path d="M-3 0v-17a4 4 0 0 1 8 0v11l9 2c4 1 6 4 5 8l-2 9c-1 4-4 6-8 6H3c-3 0-5-1-7-4l-8-11c-2-4 3-7 6-4z"/></g>'), '목소리 조절 일곱 가지', 1);
      },
      move(art, side) {
        const c = el('content'); for (const x of [...c.children]) if (x.matches('.card')) side.appendChild(x);
        for (const [k] of KNOBS) { const r = el('my_' + k); if (!r) return; r.closest('.slider').classList.add('cl-dup'); r.addEventListener('input', knobs); }
        const fx = el('my_effect').closest('label'), read = el('my_enabled').closest('.card'); let p = el('my_shift').closest('.slider').previousElementSibling;
        if (p && p.matches('p')) { const note = p; p = p.previousElementSibling; note.className = 'note'; art.appendChild(note); } if (p && p.matches('h2')) p.remove(); fx.classList.add('cl-first');
        side.prepend(read); art.insertBefore(el('my_save').closest('.row'), art.querySelector('.note')); knobs(); drag(art);
      },
    },
    levels: {
      h() { const t = G.levels.leaderboard[0]; return t ? '가장 높은 구름에는 ' + esc(short(person(t.id).name, 12)) + ' 님이 있어요' : '아직 구름이 비어 있어요'; },
      s: () => G.levels.leaderboard.length ? '레벨이 높을수록 높은 구름에 올라가요. 채팅하거나 음성방에서 놀면 점수가 쌓여요.' : '채팅하거나 음성방에서 놀면 가장 먼저 구름에 올라가요.',
      art() {
        const l = G.levels.leaderboard, mine = l.findIndex(x => x.id === me.user.id), pick = l.slice(0, 4); if (mine > 3) pick[3] = l[mine];
        const at = [306, 172, 446, 54], R = i => i ? 34 : 46, hi = pick.length ? pick[0].level : 0, lo = pick.length ? pick[pick.length - 1].level : 0, f = narrow.matches ? 21 : 16;
        const pts = pick.map((u, i) => ({ u, i, x: at[i], y: hi === lo ? 120 : 62 + (hi - u.level) / (hi - lo) * 210 }));
        return svg(520, 450, pts.map(p => { const r = R(p.i), who = person(p.u.id), my = p.u.id === me.user.id, w = r * 4.1;
          return puff(p.x, p.y + r - 22, w) + '<circle class="cl-ring' + (my ? ' my' : '') + '" cx="' + p.x + '" cy="' + f1(p.y) + '" r="' + (r + 4) + '"/>' + avatar(p.x, p.y, r, who.name, who.avatar) + text(p.x, p.y + r + w * .46 + f - 20, f, esc(short(who.name, narrow.matches ? 6 : 8)) + (my ? ' (나)' : ''), 'cl-b') + text(p.x, p.y + r + w * .46 + f * 2 - 14, f, '레벨 ' + p.u.level, 'cl-gold cl-b'); }).join(''), '레벨 순위를 구름 높이로 나타낸 그림');
      },
      side() { const m = G.levels.me; return m ? row('내 레벨', val('레벨 ' + m.level)) + row('다음 레벨까지', meter(m.current, m.needed, num(m.needed - m.current) + '점')) + (m.xp ? row('내 순위', val(m.total + '명 가운데 ' + m.rank + '위')) : '') : ''; },
      move(art, side) { const c = [...el('content').querySelectorAll('.card')].find(x => x.querySelector(':scope>h2')?.textContent === '순위'); if (c) { const g = c.parentNode; side.appendChild(c); if (g.matches('.grid') && g.children.length === 1) g.classList.add('cl-one'); } },
    },
    badges: {
      ready: plReady,
      h() { const g = PL.badges.filter(b => b.at).length, a = PL.badges.length; return g === a ? '뱃지 ' + a + '개를 모두 모았어요' : '뱃지 ' + a + '개 가운데 ' + g + '개를 모았어요'; },
      s: () => '동그라미를 누르면 그 안의 뱃지를 볼 수 있어요. 뱃지를 모을수록 테두리가 차올라요.',
      art() {
        const m = narrow.matches, cols = m ? 3 : 4, keys = Object.keys(PL.badgeCats), W = 560, step = W / cols, high = m ? 190 : 176, scale = m ? .84 : .76, f = m ? 25 : 17; if (!keys.includes(cat)) cat = keys[0];
        return svg(W, Math.ceil(keys.length / cols) * high, keys.map((k, i) => {
          const y = Math.floor(i / cols), inRow = Math.min(cols, keys.length - y * cols), x = W / 2 + (i % cols - (inRow - 1) / 2) * step, cy = y * high + 68, all = PL.badges.filter(b => b.cat === k), got = all.filter(b => b.at).length;
          const R = m ? 54 : 46;
          return '<g class="cl-cat" role="button" tabindex="0" data-cat="' + esc(k) + '" aria-pressed="' + (k === cat) + '" aria-label="' + esc(PL.badgeCats[k]) + ', ' + all.length + '개 가운데 ' + got + '개"><circle class="cl-disc" cx="' + f1(x) + '" cy="' + cy + '" r="' + R + '"/><circle class="cl-track" cx="' + f1(x) + '" cy="' + cy + '" r="' + R + '"/>' + (got ? '<circle class="cl-fill" cx="' + f1(x) + '" cy="' + cy + '" r="' + R + '" pathLength="100" stroke-dasharray="' + f1(got / all.length * 100) + ' 100" transform="rotate(-90 ' + f1(x) + ' ' + cy + ')"/>' : '') + text(x, cy + 8, m ? 28 : 23, got + '<tspan class="cl-of"> / ' + all.length + '</tspan>', 'cl-big') + text(x, cy + R + f + 12, f, esc(PL.badgeCats[k]), 'cl-b') + '</g>';
        }).join(''), '뱃지 묶음마다 모은 개수를 나타낸 그림', 1);
      },
      side() {
        const all = PL.badges.filter(b => b.cat === cat), left = all.filter(b => !b.at).sort((a, b) => b.now / b.goal - a.now / a.goal), got = all.filter(b => b.at).sort((a, b) => b.at - a.at), list = [...left.slice(0, 3), ...got].slice(0, 5);
        return '<h2>' + esc(PL.badgeCats[cat]) + ' 뱃지 <small class="cl-mu">' + got.length + ' / ' + all.length + '</small></h2>' + list.map(b => row('<span class="cl-bd' + (b.at ? ' on' : '') + '" aria-hidden="true">' + b.emoji + '</span><span><b>' + esc(b.name) + '</b><small>' + esc(b.desc) + '</small></span>', val(b.at ? '받았어요' : num(b.now) + ' / ' + num(b.goal)))).join('');
      },
      bind(box) { for (const g of box.querySelectorAll('.cl-cat')) { const on = () => { cat = g.dataset.cat; paint(); box.querySelector('[data-cat="' + cat + '"]')?.focus({ preventScroll: true }); }; g.onclick = on; g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); on(); } }; } },
      after() { el('pl_body')?.querySelector('.metrics')?.remove(); },
    },
    points: {
      ready: fxReady,
      h() { const k = alive(FX.me); return k ? '출석 ' + k + '일째예요' : '오늘 출석하고 시작해요'; },
      s: () => '출석한 날은 노란 해가 떠요. 이어서 오면 포인트를 더 받아요.',
      art() {
        const m = FX.me, [y, mo, today] = m.today.split('-').map(Number), last = new Date(Date.UTC(y, mo, 0)).getUTCDate(), first = (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 6) % 7, r = runs(m), n = narrow.matches, f = n ? 21 : 15, high = n ? 74 : 66, R = n ? 31 : 27, rows = Math.ceil((first + last) / 7);
        return svg(520, 36 + rows * high, ['월', '화', '수', '목', '금', '토', '일'].map((d, i) => text(38 + i * 74, 18, n ? 22 : 16, d, 'cl-mut cl-b')).join('') + Array.from({ length: last }, (_, i) => {
          const d = i + 1, c = (i + first) % 7, x = 38 + c * 74, Y = 66 + Math.floor((i + first) / 7) * high, t = d === today;
          return '<circle class="cl-day' + (r[d] ? ' on' : '') + (t ? ' now' : '') + '" cx="' + x + '" cy="' + Y + '" r="' + R + '"/>' + text(x, Y + f * .36, f, d, r[d] ? 'cl-b cl-sun' : t ? 'cl-b' : 'cl-num');
        }).join(''), mo + '월 출석 달력, ' + Object.keys(r).length + '일 출석했어요');
      },
      side() {
        const m = FX.me;
        return '<h2>' + (m.checkedIn ? '오늘은 출석했어요' : '오늘 출석하면 ' + num(nextPoint()) + '포인트') + '</h2>' + row('내 포인트', val(num(m.points) + '포인트')) + row('연속 출석', val(m.streak + '일째')) + row('모두 출석한 날', val(num(m.checkins) + '번')) + row('포인트 순위', val(m.rank.rank ? m.rank.total + '명 가운데 ' + m.rank.rank + '위' : '아직 없어요'))
          + btns([m.checkedIn ? '<button type="button" class="soft" disabled>내일 또 만나요</button>' : '<button type="button" class="primary" id="cl_in">출석하기</button>', goBtn('shop', '상점 가기')]) + (m.checkedIn ? '<p class="cl-mu">내일 출석하면 ' + num(nextPoint()) + '포인트를 받아요.</p>' : '');
      },
      bind() { const b = el('cl_in'); if (b) b.onclick = () => fxDo(b, 'fun.me.checkin'); },
      // 위에서 보여 준 숫자와 출석 버튼은 아래 카드에서 빼요. 규칙과 선물하기는 남아요.
      after() { const b = el('fx_body'); if (!b) return; b.querySelector('.metrics')?.remove(); const c = b.querySelector('.card'), h = c && c.querySelector(':scope>h3'); if (!h) return; for (const x of [...c.children]) { if (x === h) break; if (!x.matches('.note')) x.remove(); } const t = document.createElement('h2'); t.textContent = h.textContent; h.remove(); c.prepend(t); },
    },
    pet: {
      ready: plReady, ok: () => typeof ptTab === 'undefined' || ptTab === 'home',
      h() { const p = PL.pet; return p ? esc(p.name) + (p.full < 40 ? josa(p.name, '이', '').slice(p.name.length) + '가 밥을 기다리고 있어요' : p.happy < 40 ? josa(p.name, '이', '').slice(p.name.length) + '가 같이 놀고 싶어 해요' : josa(p.name, '이', '').slice(p.name.length) + '는 지금 기분이 좋아요') : '어떤 친구를 데려올까요?'; },
      s: () => PL.pet ? esc(PL.pet.stageName + ' ' + PL.pet.speciesName) + ', 지금은 “' + esc(PL.pet.mood) + '” 하고 있어요.' : '알 하나를 데려오면 채팅만 해도 함께 자라요.',
      art() {
        const p = PL.pet, n = narrow.matches;
        return svg(520, 440, puff(110, 40, 130, 'far') + puff(430, 90, 150, 'far') + puff(260, 190, 440) + text(260, 244, 180, p ? p.emoji : '🥚', 'cl-pet') + (p ? text(260, 334, n ? 36 : 30, esc(p.name), 'cl-big') + text(260, 366, n ? 23 : 17, '레벨 ' + p.level, 'cl-b') : ''), p ? p.name + ', 레벨 ' + p.level : '아직 깨어나지 않은 알');
      },
      side() {
        const p = PL.pet, t = typeof PT !== 'undefined' && PT; if (!p) return '<h2>아직 펫이 없어요</h2><p class="cl-mu">아래에서 마음에 드는 친구를 고르고 이름을 지어 주세요. 처음 한 마리는 무료예요.</p>';
        const plan = t && t.easy && t.easy.plan;
        return '<h2>' + esc(p.name) + ' 상태</h2>' + row('배부름', meter(p.full, 100, p.full + '%')) + row('기분', meter(p.happy, 100, p.happy + '%')) + row('경험치', meter(p.current, p.needed, num(p.current) + ' / ' + num(p.needed))) + (t ? row('기력', val(t.energy.max + '칸 가운데 ' + t.energy.value + '칸')) : '')
          + btns([plan ? plBtn(plan.any ? '한 번에 돌보기' + (plan.cost ? ' <small>' + num(plan.cost) + '포인트</small>' : '') : '돌보기를 마쳤어요', 'pet.me.care', {}, { cls: 'primary', off: !plan.any }) : '', t ? '<button type="button" class="soft" id="cl_fight">쉬운 전투</button>' : '']);
      },
      bind(box) { for (const b of box.querySelectorAll('[data-pl]')) b.onclick = () => plDo(b, b.dataset.pl, JSON.parse(b.dataset.body || '{}')); const f = el('cl_fight'); if (f) f.onclick = () => { ptTab = 'easy'; plRender(); el('pl_body').scrollIntoView({ block: 'start', behavior: still.matches ? 'auto' : 'smooth' }); }; },
      after() { const c = el('pl_body')?.querySelector('.pl-pet'); if (!c) return; for (const x of [...c.children]) if (x.matches('.pl-pic,.pl-g,h2,h2+.muted')) x.classList.add('cl-dup'); for (const x of document.querySelectorAll('.pe-now .pe-care,.pe-now [data-pego=easy]')) x.remove(); if (!c.querySelector('.cl-h')) c.insertAdjacentHTML('afterbegin', '<h2 class="cl-h">밥 주기와 놀아 주기</h2>'); },
    },
    polls: {
      h: () => G.polls.length ? esc(short((G.polls[Math.min(poll, G.polls.length - 1)]).question, 60)) : '지금 하는 투표가 없어요',
      s() { const p = G.polls[Math.min(poll, G.polls.length - 1)]; return p ? esc(chName(p.channelId)) + ' 투표예요. ' + p.voters + '명이 골랐고 ' + esc(kst(p.endsAt)) + '에 끝나요.' + (p.multi ? ' 여러 개를 고를 수 있어요.' : '') : '투표를 올리면 여기에서 결과를 바로 볼 수 있어요.'; },
      art() {
        poll = Math.max(0, Math.min(poll, G.polls.length - 1)); const p = G.polls[poll], n = narrow.matches, f = n ? 24 : 19, gap = n ? 96 : 88;
        if (!p) return svg(520, 300, puff(150, 60, 200, 'far') + puff(330, 110, 260), '아직 투표가 없어요');
        const max = Math.max(1, ...p.counts);
        return (G.polls.length > 1 ? '<div class="pills">' + G.polls.map((x, i) => '<button type="button" data-np="' + i + '" aria-pressed="' + (i === poll) + '"' + (i === poll ? ' class="primary"' : '') + '>' + esc(short(x.question, 14)) + '</button>').join('') + '</div>' : '')
          + svg(520, 24 + p.options.length * gap, p.options.map((o, i) => { const y = 24 + i * gap, c = p.counts[i], w = c / max * 520, top = c > 0 && c === max;
            return text(0, y, f, esc(short(o, n ? 15 : 22)), top ? 'cl-b' : 'cl-num', 'start') + text(520, y, f, c + '표', 'cl-b', 'end') + '<rect class="cl-pt" y="' + (y + 13) + '" width="520" height="22" rx="11"/>' + (c ? '<rect class="cl-pf' + (top ? ' win' : '') + '" y="' + (y + 13) + '" width="' + f1(Math.max(22, w)) + '" height="22" rx="11"/>' : ''); }).join(''), '투표 결과. ' + p.options.map((o, i) => o + ' ' + p.counts[i] + '표').join(', '))
          + (canEnd() ? btns(['<button type="button" class="soft" id="cl_end">지금 투표 끝내기</button>']) : '');
      },
      bind(box) { for (const b of box.querySelectorAll('[data-np]')) b.onclick = () => { poll = +b.dataset.np; paint(); el('cl_art').querySelector('[data-np="' + poll + '"]')?.focus({ preventScroll: true }); }; const e = el('cl_end'); if (e) e.onclick = () => pollEnd(e, G.polls[poll].id); },
      move(art, side) { for (const c of [...el('content').querySelectorAll('.card')]) { const h = c.querySelector(':scope>h2')?.textContent; if (h === '새 투표') side.appendChild(c); else if (h === '진행 중인 투표' || !h) c.remove(); } const g = el('content').querySelector(':scope>.grid'); if (g) g.classList.add('cl-one'); },
      solo: () => !pageMgr('polls'),
    },
    myvoice: {
      ready: () => fresh.voice === guildId && mvData,
      h() { const r = mvData.room || mvData.other; return mvData.room ? '내 방에 ' + count(mvData.room.members.length) + ' 명이 모였어요' : r ? '지금 ' + esc(short(r.name, 20)) + '에 있어요' : '아직 내 방이 없어요'; },
      s: () => mvData.room ? '방에 들어온 친구들이 구름 둘레에 모여 있어요.' : mvData.creators.length ? esc(mvData.creators.map(c => c.name).join(', ')) + '에 들어가면 내 방이 생겨요.' : '내 방이 생기면 이름과 인원을 바꾸고, 잠그거나 숨길 수 있어요.',
      art() {
        const r = mvData.room || mvData.other, n = narrow.matches, f = n ? 22 : 16, list = r ? r.members.slice(0, 8) : [], many = list.length > 5, cy = 235, R = 190, a0 = list.length === 2 ? Math.PI : -Math.PI / 2 - (list.length % 2 ? 0 : Math.PI / list.length);
        return svg(520, 490, puff(260, cy - 82, 300) + text(260, r ? cy + 12 : cy + 20, n ? 26 : 22, esc(r ? short(r.name, 7) : '빈 방'), 'cl-big cl-ink') + (r ? text(260, cy + 38, n ? 21 : 16, r.members.length + '명' + (r.limit ? ' / ' + r.limit + '명' : ''), 'cl-b cl-ink') : '')
          + list.map((m, i) => { const a = a0 + i / list.length * Math.PI * 2, x = 260 + Math.cos(a) * R, y = cy + Math.sin(a) * R, s = many ? 28 : 36, nm = short(m.name, n ? 6 : 8) + (m.id === me.user.id ? ' (나)' : ''), w = [...nm].length * f * .88 + 18;
            return '<circle class="cl-ring" cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + (s + 3) + '"/>' + avatar(x, y, s, m.name, m.avatar) + '<rect class="cl-tip" x="' + f1(x - w / 2) + '" y="' + f1(y + s + 8) + '" width="' + f1(w) + '" height="' + (f + 12) + '" rx="8"/>' + text(x, y + s + 9 + f, f, esc(nm), 'cl-b'); }).join(''), r ? '방에 있는 친구 ' + r.members.length + '명' : '아직 비어 있는 방');
      },
      move(art, side) { const b = el('mv_body'); if (b) side.appendChild(b); },
    },
  };

  // ── 목소리 풍선 끌기 ── 진짜 값은 admin.html의 막대(#my_...)에 있고, 풍선은 그 막대를 움직여요.
  function knobs() {
    KNOBS.forEach(([k], i) => {
      const r = el('my_' + k), g = el('cl_k_' + k); if (!r || !g) return; const y = SK.bot - (r.value - r.min) / (r.max - r.min) * (SK.bot - SK.top), t = knobText(k, r.value);
      g.setAttribute('transform', 'translate(' + SK.x(i) + ' ' + f1(y) + ')'); g.classList.toggle('top', +r.value >= +r.max); g.classList.toggle('end', +r.value <= +r.min); g.setAttribute('aria-valuemin', r.min); g.setAttribute('aria-valuemax', r.max); g.setAttribute('aria-valuenow', r.value); g.setAttribute('aria-valuetext', myText(k, r.value)); el('cl_o_' + k).textContent = t; el('cl_s_' + k).setAttribute('d', 'M' + SK.x(i) + ' ' + f1(y + 34) + 'Q' + (SK.x(i) + 7) + ' ' + f1((y + 34 + 412) / 2) + ' ' + SK.x(i) + ' 412');
    });
  }
  // 풍선을 한 번도 안 움직여 본 사람에게는 첫 풍선이 오르내리고 손가락이 따라다녀요. 움직여 보면 사라져요.
  const played = () => { try { return !!localStorage.getItem('balloonOk'); } catch { return true; } };
  function learned() { try { localStorage.setItem('balloonOk', '1'); } catch { /* 저장을 막은 브라우저 */ } const h = el('cl_hand'); if (h) h.remove(); for (const g of document.querySelectorAll('.cl-knob.try')) g.classList.remove('try'); }
  function drag(art) {
    const put = (k, v) => { learned(); const r = el('my_' + k); r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); };
    if (!played()) { const g = art.querySelector('.cl-knob'), h = el('cl_hand'); if (g && h) { g.classList.add('try'); g.appendChild(h); } }
    for (const c of art.querySelectorAll('.cl-rope')) c.onclick = e => { const r = el('my_' + c.dataset.k), y = new DOMPoint(e.clientX, e.clientY).matrixTransform(c.ownerSVGElement.getScreenCTM().inverse()).y; put(c.dataset.k, +r.min + Math.max(0, Math.min(1, (SK.bot - y) / (SK.bot - SK.top))) * (r.max - r.min)); };
    for (const g of art.querySelectorAll('.cl-knob')) {
      const k = g.dataset.k, r = el('my_' + k), lo = +r.min, hi = +r.max, step = +r.step || 1;
      g.onpointerdown = e => {
        e.preventDefault(); g.focus({ preventScroll: true }); g.setPointerCapture(e.pointerId); g.classList.add('hold'); const box = g.ownerSVGElement;
        const at = ev => { const q = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(box.getScreenCTM().inverse()); return q.y; }, off = at(e) - (SK.bot - (r.value - lo) / (hi - lo) * (SK.bot - SK.top));
        g.onpointermove = ev => put(k, lo + Math.max(0, Math.min(1, (SK.bot - at(ev) + off) / (SK.bot - SK.top))) * (hi - lo));
        g.onpointerup = g.onpointercancel = () => { g.onpointermove = g.onpointerup = g.onpointercancel = null; g.classList.remove('hold'); };
      };
      g.onkeydown = e => { const big = Math.max(step, (hi - lo) / 10), d = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step, PageUp: big, PageDown: -big }[e.key]; if (d) put(k, +r.value + d); else if (e.key === 'Home') put(k, lo); else if (e.key === 'End') put(k, hi); else return; e.preventDefault(); };
    }
  }

  // ── 그리기 ──
  const usable = p => ART[p] && !isPageBlocked(p) && (!ART[p].ok || ART[p].ok());
  const ready = p => !ART[p].ready || ART[p].ready();
  /** ask.js의 머리말 자리. 그림이 없는 화면이면 null */
  function head(p, rows) {
    if (!K || !ART[p] || isPageBlocked(p) || (p === 'overview' && !usable(p))) return null; const a = ART[p], ok = ready(p) && usable(p);
    return '<div class="pbanner ak-head cl-head' + (p === 'overview' ? ' cl-home' : '') + '"><div class="pbt"><h1 id="cl_h">' + (ok ? a.h() : esc(pageName(p))) + '</h1><p class="ak-info" id="cl_s">' + (ok ? a.s() : '불러오는 중이에요.') + '</p>' + (p === 'overview' ? rows : '') + '</div></div><div class="cl-split cl-' + p + (a.solo && a.solo() ? ' solo' : '') + '" id="cl_split"><div class="cl-art" id="cl_art"></div><div class="cl-side" id="cl_side"><div id="cl_rows"></div>' + (p === 'overview' ? '' : rows || '') + '</div></div>';
  }
  /** 머리말 앞이나 안에 있는 알림과 설정을 머리말 아래로 내려요. */
  function floor() {
    const h = document.querySelector('#content>.ak-head'); if (!h) return; let at = h;
    for (const x of [...h.parentNode.children].slice(0, [...h.parentNode.children].indexOf(h)).concat([...h.querySelectorAll(':scope>.ak-rows,:scope>.ak-sec')])) { at.after(x); at = x; }
  }
  /** 그림과 옆 칸을 채워요. first면 카드도 제자리로 옮겨요. */
  function paint(first) {
    if (first) floor();
    const box = el('cl_split'); if (!box || !G) return; const p = page, a = ART[p]; if (!a) return;
    const show = usable(p); box.hidden = !show; if (!show) { el('cl_h').textContent = pageName(p); el('cl_s').textContent = (PAGE_INFO[p] || [''])[0]; return; } if (first && a.ready && a.move) a.move(el('cl_art'), el('cl_side')); if (!ready(p)) return;
    try {
      el('cl_h').innerHTML = a.h(); el('cl_s').innerHTML = a.s(); const art = el('cl_art');
      if (a.art && !(p === 'mytts' && !first)) art.innerHTML = a.art(); if (a.side) el('cl_rows').innerHTML = a.side();
      if (first && a.move && !a.ready) a.move(art, el('cl_side')); if (a.bind) a.bind(box); if (a.after) a.after();
    } catch (e) { console.error('그림을 그리지 못했어요:', p, e); }
  }
  // 화면 뒤에 붙어 있는 하늘. 유리 칸이 이 위를 지나가며 뒤를 흐려요.
  {
    const c = (x, y, w) => '<svg viewBox="0 0 200 100" style="' + x + ';top:' + y + ';width:' + w + 'px"><path d="M30 92a26 26 0 0 1-2-52a38 38 0 0 1 66-18a32 32 0 0 1 52 16a28 28 0 0 1 22 54z"/></svg>';
    const sky = document.createElement('div'); sky.id = 'cl_sky'; sky.setAttribute('aria-hidden', 'true');
    sky.innerHTML = c('left:3%', '8%', 230) + c('left:57%', '2%', 210) + c('right:-3%', '24%', 300) + c('left:27%', '40%', 330) + c('left:56%', '52%', 360) + c('left:-4%', '58%', 300) + c('right:6%', '76%', 280) + c('left:30%', '80%', 340);
    document.body.prepend(sky);
  }
  // 아이폰 저전력 모드는 늘 한 장면에 33ms라서, 그보다 느릴 때만 줄여요.
  // 스크롤이 버벅이면 흐림을 한 단계씩 줄여요(0 보통, 1 약하게, 2 흐림 없음). 이 탭을 닫으면 처음부터 다시 재요.
  {
    const root = document.documentElement, KEY = 'glassLite'; let lite = 0, last = 0, until = 0, on = false, gaps = [];
    const put = n => { lite = n; if (n) root.dataset.lite = n; else delete root.dataset.lite; };
    try { put(Math.min(2, +sessionStorage.getItem(KEY) || 0)); } catch { /* 저장을 막은 브라우저 */ }
    const tick = t => {
      if (last && t - last < 400) gaps.push(t - last); last = t;
      if (gaps.length >= 30) { const mid = gaps.sort((a, b) => a - b)[15]; gaps = []; if (mid > 36) { put(lite + 1); try { sessionStorage.setItem(KEY, lite); } catch { /* 저장을 막은 브라우저 */ } } }
      if (lite < 2 && t < until && !document.hidden) requestAnimationFrame(tick); else { on = false; last = 0; }
    };
    addEventListener('scroll', () => { if (lite > 1) return; until = performance.now() + 200; if (!on) { on = true; requestAnimationFrame(tick); } }, { passive: true });
  }
  // ── 접히는 왼쪽 메뉴(컴퓨터만) ── 마우스가 메뉴를 떠나 10초가 지나면 아이콘만 남고, 올리면 다시 펼쳐져요.
  {
    const root = document.documentElement, WAIT = 10000; let over = false, down = false, timer = 0, soon = 0;
    const side = () => el('side'), mini = () => root.classList.contains('cl-mini');
    /** 접히고 펼쳐지는 동안 지금 메뉴의 색 칸이 아이콘을 따라가게 해요. 목록을 내려 둔 채라면 가리킨 메뉴도 제자리에 둬요. */
    const follow = at => {
      const nav = el('nav'), hl = nav && nav.querySelector('.ak-hl'), end = performance.now() + (still.matches ? 30 : 500); if (!hl) return;
      const top = at && nav.scrollTop > 0 ? at.getBoundingClientRect().top : null;
      const step = t => {
        if (!hl.isConnected) return;
        if (top !== null && at.isConnected) nav.scrollTop += at.getBoundingClientRect().top - top;
        const cur = nav.querySelector('.ak-i.active');
        if (cur) { hl.style.transition = 'right .45s var(--fold)'; hl.style.transform = 'translateY(' + (cur.getBoundingClientRect().top - nav.getBoundingClientRect().top + nav.scrollTop) + 'px)'; }
        if (t < end) requestAnimationFrame(step); else { void hl.offsetWidth; hl.style.transition = ''; }
      };
      requestAnimationFrame(step);
    };
    const set = (on, at) => { if (mini() === on) return; root.classList.toggle('cl-mini', on); follow(at); };
    // 메뉴를 쓰는 중이거나(글 적기, 서버 고르기, 가이드) 무언가를 끌고 있으면 접지 않고 기다려요.
    const busy = () => { const s = side(), f = document.activeElement; return !s || !G || over || down || (s.contains(f) && f.matches(':focus-visible')) || !!s.querySelector('.srv.open') || !!el('gd_pop'); };
    const fold = () => { if (narrow.matches) return; if (busy()) timer = setTimeout(fold, 1000); else set(true); };
    const count = () => { clearTimeout(timer); timer = setTimeout(fold, WAIT); };
    const open = at => { const was = mini(); clearTimeout(soon); set(false, at); count(); return was; };
    document.addEventListener('pointerover', e => {
      const on = !!e.target.closest('#side'); if (on === over) return; over = on; clearTimeout(soon);
      // 지나가다 살짝 스친 것은 펼치지 않아요.
      if (!on) count(); else if (mini()) soon = setTimeout(() => open(document.querySelector('#nav .ak-i:hover')), e.pointerType === 'mouse' ? 90 : 0); else clearTimeout(timer);
    });
    root.addEventListener('pointerleave', () => { if (over) { over = false; clearTimeout(soon); count(); } });
    addEventListener('pointerdown', () => { down = true; }, true); for (const t of ['pointerup', 'pointercancel', 'dragend']) addEventListener(t, () => { down = false; }, true);
    document.addEventListener('focusin', e => { if (e.target.closest('#side') && e.target.matches(':focus-visible')) open(); });
    count(); window.SIDE = { open };
  }
  narrow.addEventListener('change', () => { if (G && page !== 'mytts' && page !== 'voices') paint(); });

  // 나중에 오는 자료(포인트, 뱃지, 펫, 내 방)는 온 다음 다시 그려요.
  { const f = fxRender; fxRender = function () { f(); if (FX && FXV[page]) { fresh.fun = guildId; paint(); } }; }
  { const f = plRender; plRender = function () { f(); if (PL && PLV[page]) { fresh.play = guildId; paint(); } }; }
  { const f = mvRender; mvRender = function () { f(); if (mvData) { fresh.voice = guildId; paint(); } }; }

  window.CLOUD = { use(k) { K = k; }, head, paint, has: p => !!ART[p] };
})();
