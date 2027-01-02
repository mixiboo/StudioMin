'use strict';
// 밤하늘 별자리 디자인(1-2)의 그림. 화면 뒤 하늘, 오른쪽 위 달, 메뉴마다 다른 별자리를 그려요. 겉모습은 css/night.css에 있어요.
// ask.js가 머리말을 만들 때 NIGHT.head()로 자리를 만들고, 화면을 다 그린 뒤 NIGHT.paint()를 불러요. 이 파일이 안 와도 ask.js의 머리말로 쓸 수 있어요.
//
// 그림이 있는 화면을 더하려면 ART에 [화면 id]를 더해요.
//  ready(데이터가 왔는지), h(제목), s(설명), art(그림 SVG), side(그림 옆 칸), move(그린 뒤 카드를 옮기는 일)
// 그림은 꾸밈이 아니라 지금 값을 보여 줘요. 없는 값을 지어내서 그리지 않아요.
(() => {
  const narrow = matchMedia('(max-width:900px)'), still = matchMedia('(prefers-reduced-motion:reduce)');
  const el = id => document.getElementById(id), num = v => Number(v || 0).toLocaleString('ko-KR');
  let K = null; // ask.js가 주는 도우미(rows, say, face 주소)
  const fresh = {}; // 어느 서버의 자료인지. 서버를 바꾸면 새 자료가 올 때까지 비워 둬요.
  const COUNT = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'], DAYS = ['', '하루', '이틀', '사흘', '나흘', '닷새', '엿새'];
  const count = k => COUNT[k] || String(k);
  /** 숫자 뒤에 붙는 말: 2, 4, 5, 9로 끝나면 '예요', 나머지는 '이에요' */
  const isNum = k => num(k) + ('2459'.includes(String(k).slice(-1)) ? '예요' : '이에요');
  const short = (s, k) => { const a = [...String(s)]; return a.length > k ? a.slice(0, k - 1).join('') + '…' : a.join(''); };
  /** 받침이 있으면 앞의 말, 없으면 뒤의 말 */
  const josa = (w, a, b) => { const c = String(w).charCodeAt(String(w).length - 1); return w + (c >= 0xac00 && c <= 0xd7a3 ? ((c - 0xac00) % 28 ? a : b) : b); };

  // ── 그림 조각 ──
  const svg = (w, h, body, label, role) => '<svg class="nt-svg" viewBox="0 0 ' + w + ' ' + h + '"' + (role ? ' role="group"' : ' role="img"') + ' aria-label="' + esc(label) + '">' + body + '</svg>';
  const f1 = v => (+v).toFixed(1);
  const star = (x, y, r, on = true) => on ? '<circle class="nt-gl" cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + f1(r * 2.1) + '"/><circle class="nt-on" cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + r + '"/>' : '<circle class="nt-off" cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + r + '"/>';
  const line = (pts, on = true) => pts.length > 1 ? '<path class="' + (on ? 'nt-ln' : 'nt-dl') + '" d="M' + pts.map(p => f1(p[0]) + ' ' + f1(p[1])).join('L') + '"/>' : '';
  const text = (x, y, size, t, cls = '', anchor = 'middle') => '<text x="' + f1(x) + '" y="' + f1(y) + '" font-size="' + size + '" text-anchor="' + anchor + '" class="' + cls + '">' + t + '</text>';
  let clip = 0;
  /** 동그란 얼굴. 그림이 없으면 이름 첫 글자를 적어요. */
  const avatar = (x, y, r, name, src) => {
    const id = 'ntc' + (++clip);
    return '<circle class="nt-tip" cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + r + '"/>' + (src ? '<clipPath id="' + id + '"><circle cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + r + '"/></clipPath><image href="' + esc(src) + '" x="' + f1(x - r) + '" y="' + f1(y - r) + '" width="' + r * 2 + '" height="' + r * 2 + '" clip-path="url(#' + id + ')" preserveAspectRatio="xMidYMid slice"/>' : text(x, y + r * .36, Math.round(r * .95), esc([...String(name || '?')][0]), 'nt-serif nt-gold'));
  };
  const row = (label, body) => '<div class="nt-row"><span>' + label + '</span>' + body + '</div>';
  const val = t => '<b class="nt-val">' + t + '</b>';
  const meter = (v, max, t) => '<span class="nt-bar"><i style="width:' + Math.max(2, Math.min(100, v / Math.max(1, max) * 100)).toFixed(1) + '%"></i></span><b class="nt-val">' + t + '</b>';
  const goBtn = (p, t, cls = 'soft') => '<button type="button" class="' + cls + '" data-ask-go="' + p + '">' + t + '</button>';
  const btns = list => '<div class="ak-btns">' + list.join('') + '</div>';

  // ── 메뉴마다 다른 그림 ──
  // 네잎클로버 별자리: 별 28개. 다음 레벨까지 모은 만큼 켜져요.
  const CLOVER = []; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; for (const [t, r] of [[-.52, 120], [-.42, 190], [-.16, 212], [0, 172], [.16, 212], [.42, 190], [.52, 120]]) CLOVER.push([260 + Math.cos(a + t) * r, 225 + Math.sin(a + t) * r]); }
  const litStars = m => Math.min(27, Math.floor(m.current / Math.max(1, m.needed) * 28));

  const DEF = { // 뱃지 묶음마다 다른 별자리 모양
    attend: [[-66, 2], [-36, 34], [-14, 58], [20, 14], [46, -22], [72, -56]], point: [[0, -62], [44, -44], [62, 0], [44, 44], [0, 62], [-44, 44], [-62, 0], [-44, -44], [0, -62]],
    game: [[0, 62], [-60, 62], [-72, -24], [-32, 16], [0, -56], [32, 16], [72, -24], [60, 62], [0, 62]], chat: [[-64, -46], [0, -58], [64, -46], [68, 16], [14, 26], [-22, 60], [-26, 26], [-68, 16], [-64, -46]],
    voice: [[-76, 6], [-50, -22], [-26, 34], [0, -58], [26, 48], [50, -22], [76, 6]], pet: [[-52, -58], [-22, -30], [22, -30], [52, -58], [60, 8], [30, 54], [0, 64], [-30, 54], [-60, 8], [-52, -58]],
    bond: [[0, 62], [-44, 22], [-66, -14], [-46, -50], [-14, -48], [0, -20], [14, -48], [46, -50], [66, -14], [44, 22], [0, 62]], mission: [[-46, 64], [-46, 0], [-46, -60], [6, -48], [56, -60], [56, 0], [6, 12], [-46, 0]],
    style: [[0, 0], [-66, -42], [-66, 42], [0, 0], [66, -42], [66, 42], [0, 0]], collect: [[-66, 46], [-70, -34], [-34, 4], [0, -56], [34, 4], [70, -34], [66, 46], [-66, 46]],
  };
  let cat = null, poll = 0;
  const plReady = () => fresh.play === guildId && typeof PL !== 'undefined' && PL, fxReady = () => fresh.fun === guildId && typeof FX !== 'undefined' && FX;

  /** 달 모양. k는 0(비어 있음)부터 1(보름달) */
  const moon = (x, y, r, k) => {
    if (!k) return '<circle class="nt-new" cx="' + x + '" cy="' + y + '" r="' + r + '"/>';
    if (k >= 1) return '<circle class="nt-gl" cx="' + x + '" cy="' + y + '" r="' + f1(r * 1.3) + '"/><circle class="nt-on" cx="' + x + '" cy="' + y + '" r="' + r + '"/>';
    const w = r * (1 - 2 * k);
    return '<circle class="nt-dark" cx="' + x + '" cy="' + y + '" r="' + r + '"/><path class="nt-on" d="M' + x + ' ' + (y - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + x + ' ' + (y + r) + 'A' + Math.abs(w).toFixed(2) + ' ' + r + ' 0 0 ' + (w > 0 ? 0 : 1) + ' ' + x + ' ' + (y - r) + 'z"/>';
  };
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

  const STARS = [['speed', '속도'], ['pitch', '피치'], ['volume', '음량'], ['shift', '변조'], ['bass', '저음'], ['treble', '고음'], ['effectAmount', '효과']];
  const SK = { x: i => 44 + i * 72, top: 62, bot: 392 };
  const starText = (k, v) => k === 'shift' ? (+v ? (+v > 0 ? '+' : '') + v : '0') : myText(k, v).replace('그대로', '0');

  const ART = {
    overview: {
      ok: () => curBot !== 'manager' && !!(G.levels && G.levels.me),
      h() { const m = G.levels.me, left = 28 - litStars(m); return '별이 ' + count(left) + ' 개만 더 켜지면 레벨 ' + isNum(m.level + 1); },
      s: () => '이야기할수록 네잎클로버 별자리가 밝아져요. ' + K.say('overview'),
      art() {
        const m = G.levels.me, lit = litStars(m), path = k => 'M260 225' + CLOVER.slice(0, k).map((p, i) => (i % 7 === 0 && i ? 'L260 225' : '') + 'L' + f1(p[0]) + ' ' + f1(p[1])).join('');
        return svg(520, 480, '<path class="nt-dl" d="' + path(28) + 'L260 225Q270 400 330 474"/>' + (lit ? '<path class="nt-ln" d="' + path(lit) + '"/>' : '') + CLOVER.map((p, i) => star(p[0], p[1], i < lit ? (i % 3 ? 5 : 8) : 3.5, i < lit)).join('') + '<circle class="nt-sh" cx="260" cy="225" r="62"/>' + text(260, m.level > 99 ? 245 : 253, m.level > 99 ? 56 : 80, m.level, 'nt-serif'), '지금 레벨 ' + m.level + ', 다음 레벨까지 별 28개 가운데 ' + lit + '개가 켜져 있어요');
      },
      side() { const v = curVoice(); return '<h2>내 TTS 설정</h2>' + K.rows('mytts') + row('목소리', '<button type="button" class="nt-link" data-ask-go="voices">' + esc(v ? vname(v) : '고르기') + '</button>') + row('경험치', val(num(G.levels.me.current) + ' / ' + num(G.levels.me.needed))); },
    },
    voices: {
      h: () => '어떤 목소리로 읽을까요?', s: () => '이름을 누르면 바로 바뀌어요. 듣기를 누르면 이 기기에서 들려줘요.', wide: 'art',
      side() {
        const t = G.myTts, v = curVoice(), id = t.settings.preset; let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
        const w = Array.from({ length: 16 }, (_, i) => { h = (h * 1103515245 + 12345) >>> 0; return [8 + i * 28, 70 + (i % 2 ? 1 : -1) * (i === 0 || i === 15 ? 4 : 12 + (h >>> 16) % 46) * Math.sin((i + 1) / 17 * Math.PI)]; });
        return '<h2>' + esc(v ? vname(v) : id) + '</h2><p class="nt-mu">지금 쓰는 목소리예요.</p>' + svg(436, 140, line(w) + w.map((p, i) => star(p[0], p[1], i % 3 ? 3.5 : 5.5)).join(''), '목소리 물결')
          + btns(['<button type="button" class="primary vhear" data-h="' + esc(id) + '">듣기</button>', goBtn('mytts', '세부 조절')]);
      },
      // 목소리 목록은 admin.html이 그린 것을 그대로 옮겨요. 잠긴 목소리와 듣기 버튼이 함께 와요.
      move(art) { for (const x of [...el('content').children]) if (x.matches('.intro,.pills,.voices,.note:not(.bnote)')) art.appendChild(x); },
    },
    mytts: {
      h: () => '내 목소리는 이런 모양이에요', s: () => '별을 위아래로 끌면 목소리가 바뀌어요. 저장하기를 누르면 다음 글부터 그 목소리로 읽어요.',
      art() {
        const f = narrow.matches ? 21 : 16;
        return svg(520, 440, '<path class="nt-ln" id="nt_ln" d=""/>' + STARS.map(([k, name], i) => '<path class="nt-col" d="M' + SK.x(i) + ' ' + SK.top + 'V' + SK.bot + '"/>' + text(SK.x(i), 434, f, name, 'nt-b') + text(SK.x(i), 26, f, '', 'nt-gold nt-b').replace('<text', '<text id="nt_o_' + k + '"')
          + '<g class="nt-knob" id="nt_k_' + k + '" data-k="' + k + '" role="slider" tabindex="0" aria-orientation="vertical" aria-label="' + name + '"><circle class="nt-hit" r="34"/><circle class="nt-gl" r="24"/><circle class="nt-on" r="12"/></g>').join(''), '목소리 조절 일곱 가지', 1);
      },
      move(art, side) {
        const c = el('content'); for (const x of [...c.children]) if (x.matches('.card')) side.appendChild(x);
        for (const [k] of STARS) { const r = el('my_' + k); if (!r) return; r.closest('.slider').classList.add('nt-dup'); r.addEventListener('input', knobs); }
        const fx = el('my_effect').closest('label'), read = el('my_enabled').closest('.card'); let p = el('my_shift').closest('.slider').previousElementSibling;
        if (p && p.matches('p')) { const note = p; p = p.previousElementSibling; note.className = 'note'; art.appendChild(note); } if (p && p.matches('h2')) p.remove(); fx.classList.add('nt-first');
        side.prepend(read); art.insertBefore(el('my_save').closest('.row'), art.querySelector('.note')); knobs(); drag(art);
      },
    },
    levels: {
      h() { const t = G.levels.leaderboard[0]; return t ? '가장 높이 뜬 별은 ' + esc(josa(short(person(t.id).name, 12), '이에요', '예요')) : '아직 하늘에 뜬 별이 없어요'; },
      s: () => G.levels.leaderboard.length ? '레벨이 높을수록 하늘 위쪽에 떠요. 채팅하거나 음성방에서 놀면 점수가 쌓여요.' : '채팅하거나 음성방에서 놀면 내 별이 가장 먼저 떠요.',
      art() {
        const l = G.levels.leaderboard, mine = l.findIndex(x => x.id === me.user.id), pick = l.slice(0, 4); if (mine > 3) pick[3] = l[mine];
        const at = [306, 172, 446, 54], R = i => i ? 34 : 46, hi = pick.length ? pick[0].level : 0, lo = pick.length ? pick[pick.length - 1].level : 0, f = narrow.matches ? 21 : 16;
        const pts = pick.map((u, i) => ({ u, i, x: at[i], y: hi === lo ? 120 : 62 + (hi - u.level) / (hi - lo) * 210 })), o = [...pts].sort((a, b) => a.x - b.x);
        return svg(520, 470, pts.map(p => '<path class="nt-dl" d="M' + p.x + ' ' + f1(p.y + R(p.i) + f * 2 + 30) + 'V470"/>').join('') + line(o.map(p => [p.x, p.y])) + pts.map(p => { const r = R(p.i), who = person(p.u.id), my = p.u.id === me.user.id;
          return '<circle class="nt-gl" cx="' + p.x + '" cy="' + f1(p.y) + '" r="' + (r + 11) + '"/><circle class="nt-on" cx="' + p.x + '" cy="' + f1(p.y) + '" r="' + (r + (my ? 5 : 3)) + '"/>' + avatar(p.x, p.y, r, who.name, who.avatar) + text(p.x, p.y + r + 12 + f, f, esc(short(who.name, narrow.matches ? 6 : 8)) + (my ? ' (나)' : ''), 'nt-b') + text(p.x, p.y + r + 18 + f * 2, f, '레벨 ' + p.u.level, 'nt-gold nt-b'); }).join(''), '레벨 순위를 별 높이로 나타낸 그림');
      },
      side() { const m = G.levels.me; return m ? row('내 레벨', val('레벨 ' + m.level)) + row('다음 레벨까지', meter(m.current, m.needed, num(m.needed - m.current) + '점')) + (m.xp ? row('내 순위', val(m.total + '명 가운데 ' + m.rank + '위')) : '') : ''; },
      move(art, side) { const c = [...el('content').querySelectorAll('.card')].find(x => x.querySelector(':scope>h2')?.textContent === '순위'); if (c) { const g = c.parentNode; side.appendChild(c); if (g.matches('.grid') && g.children.length === 1) g.classList.add('nt-one'); } },
    },
    badges: {
      ready: plReady,
      h() { const g = PL.badges.filter(b => b.at).length, a = PL.badges.length; return g === a ? '뱃지 ' + a + '개를 모두 모았어요' : '뱃지 ' + a + '개 가운데 ' + g + '개를 모았어요'; },
      s: () => '뱃지를 받으면 별자리가 이어져요. 별자리를 누르면 그 안의 뱃지를 볼 수 있어요.',
      art() {
        const m = narrow.matches, cols = m ? 3 : 4, keys = Object.keys(PL.badgeCats), W = 560, step = W / cols, high = m ? 190 : 176, scale = m ? .84 : .76, f = m ? 25 : 17; if (!keys.includes(cat)) cat = keys[0];
        return svg(W, Math.ceil(keys.length / cols) * high, keys.map((k, i) => {
          const y = Math.floor(i / cols), inRow = Math.min(cols, keys.length - y * cols), x = W / 2 + (i % cols - (inRow - 1) / 2) * step, cy = y * high + 68, all = PL.badges.filter(b => b.cat === k), got = all.filter(b => b.at).length;
          const p = (DEF[k] || DEF.point).map(q => [x + q[0] * scale, cy + q[1] * scale]), on = got ? Math.max(1, Math.round(got / all.length * p.length)) : 0;
          return '<g class="nt-cat" role="button" tabindex="0" data-cat="' + esc(k) + '" aria-pressed="' + (k === cat) + '" aria-label="' + esc(PL.badgeCats[k]) + ', ' + all.length + '개 가운데 ' + got + '개"><circle class="nt-pick" cx="' + f1(x) + '" cy="' + cy + '" r="' + (high / 2 - 20) + '"/>' + line(p, false) + line(p.slice(0, on)) + p.map((q, j) => star(q[0], q[1], j < on ? 5 : 3.2, j < on)).join('') + text(x, cy + high / 2 + (m ? 4 : 2), f, esc(PL.badgeCats[k]), 'nt-b') + '</g>';
        }).join(''), '뱃지 묶음을 별자리로 나타낸 그림', 1);
      },
      side() {
        const all = PL.badges.filter(b => b.cat === cat), left = all.filter(b => !b.at).sort((a, b) => b.now / b.goal - a.now / a.goal), got = all.filter(b => b.at).sort((a, b) => b.at - a.at), list = [...left.slice(0, 3), ...got].slice(0, 5);
        return '<h2>' + esc(PL.badgeCats[cat]) + ' 뱃지 <small class="nt-mu">' + got.length + ' / ' + all.length + '</small></h2>' + list.map(b => row('<span class="nt-bd' + (b.at ? ' on' : '') + '" aria-hidden="true">' + b.emoji + '</span><span><b>' + esc(b.name) + '</b><small>' + esc(b.desc) + '</small></span>', val(b.at ? '받았어요' : num(b.now) + ' / ' + num(b.goal)))).join('');
      },
      bind(box) { for (const g of box.querySelectorAll('.nt-cat')) { const on = () => { cat = g.dataset.cat; paint(); box.querySelector('[data-cat="' + cat + '"]')?.focus({ preventScroll: true }); }; g.onclick = on; g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); on(); } }; } },
      after() { el('pl_body')?.querySelector('.metrics')?.remove(); },
    },
    points: {
      ready: fxReady,
      h() { const k = alive(FX.me); return k >= 7 ? k + '일째 만나서 보름달이 떠 있어요' : k ? DAYS[7 - k] + '만 더 오면 보름달이 떠요' : '오늘 출석하면 초승달이 떠요'; },
      s: () => '매일 출석하면 초승달이 차올라서 이레째에 보름달이 돼요.',
      art() {
        const m = FX.me, [y, mo, today] = m.today.split('-').map(Number), last = new Date(Date.UTC(y, mo, 0)).getUTCDate(), first = (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 6) % 7, r = runs(m), n = narrow.matches, f = n ? 21 : 15, high = n ? 88 : 76, R = n ? 24 : 21, rows = Math.ceil((first + last) / 7);
        return svg(520, 44 + rows * high, ['월', '화', '수', '목', '금', '토', '일'].map((d, i) => text(38 + i * 74, 18, n ? 22 : 16, d, 'nt-gold nt-b')).join('') + Array.from({ length: last }, (_, i) => {
          const d = i + 1, c = (i + first) % 7, x = 38 + c * 74, Y = 60 + Math.floor((i + first) / 7) * high, t = d === today;
          return (t ? '<circle class="nt-today" cx="' + x + '" cy="' + Y + '" r="' + (R + 7) + '"/>' : '') + moon(x, Y, R, Math.min(1, (r[d] || 0) / 7)) + text(x, Y + R + (n ? 24 : 21) + (t ? 4 : 0), f, t ? '오늘' : d, t ? 'nt-gold nt-b' : 'nt-num');
        }).join(''), mo + '월 출석 달력, ' + Object.keys(r).length + '일 출석했어요');
      },
      side() {
        const m = FX.me;
        return '<h2>' + (m.checkedIn ? '오늘은 출석했어요' : '오늘 출석하면 ' + num(nextPoint()) + '포인트') + '</h2>' + row('내 포인트', val(num(m.points) + '포인트')) + row('연속 출석', val(m.streak + '일째')) + row('모두 출석한 날', val(num(m.checkins) + '번')) + row('포인트 순위', val(m.rank.rank ? m.rank.total + '명 가운데 ' + m.rank.rank + '위' : '아직 없어요'))
          + btns([m.checkedIn ? '<button type="button" class="soft" disabled>내일 또 만나요</button>' : '<button type="button" class="primary" id="nt_in">출석하기</button>', goBtn('shop', '상점 가기')]) + (m.checkedIn ? '<p class="nt-mu">내일 출석하면 ' + num(nextPoint()) + '포인트를 받아요.</p>' : '');
      },
      bind() { const b = el('nt_in'); if (b) b.onclick = () => fxDo(b, 'fun.me.checkin'); },
      // 위에서 보여 준 숫자와 출석 버튼은 아래 카드에서 빼요. 규칙과 선물하기는 남아요.
      after() { const b = el('fx_body'); if (!b) return; b.querySelector('.metrics')?.remove(); const c = b.querySelector('.card'), h = c && c.querySelector(':scope>h3'); if (!h) return; for (const x of [...c.children]) { if (x === h) break; if (!x.matches('.note')) x.remove(); } const t = document.createElement('h2'); t.textContent = h.textContent; h.remove(); c.prepend(t); },
    },
    pet: {
      ready: plReady, ok: () => typeof ptTab === 'undefined' || ptTab === 'home',
      h() { const p = PL.pet; return p ? esc(p.name) + (p.full < 40 ? josa(p.name, '이', '').slice(p.name.length) + '가 밥을 기다리고 있어요' : p.happy < 40 ? josa(p.name, '이', '').slice(p.name.length) + '가 같이 놀고 싶어 해요' : josa(p.name, '이', '').slice(p.name.length) + '는 지금 기분이 좋아요') : '어떤 친구를 데려올까요?'; },
      s: () => PL.pet ? esc(PL.pet.stageName + ' ' + PL.pet.speciesName) + ', 지금은 “' + esc(PL.pet.mood) + '” 하고 있어요.' : '알 하나를 데려오면 채팅만 해도 함께 자라요.',
      art() {
        const p = PL.pet, n = narrow.matches;
        return svg(520, 470, '<circle class="nt-gl" cx="260" cy="190" r="172"/>' + line([[70, 96], [126, 44]], false) + line([[420, 60], [470, 138]], false) + star(70, 96, 5) + star(126, 44, 4) + star(420, 60, 6) + star(470, 138, 4) + '<linearGradient id="nt_hg" x1="0" x2="0" y1="0" y2="1"><stop offset=".72" class="nt-h0"/><stop offset="1" class="nt-h1"/></linearGradient><path class="nt-hill" d="M-20 470C110 462 130 300 260 300S410 462 540 470Z"/>' + text(260, 308, 200, p ? p.emoji : '🥚', 'nt-pet') + (p ? text(260, 392, n ? 34 : 28, esc(p.name), 'nt-serif') + text(260, 428, n ? 23 : 17, '레벨 ' + p.level, 'nt-b') : ''), p ? p.name + ', 레벨 ' + p.level : '아직 깨어나지 않은 알');
      },
      side() {
        const p = PL.pet, t = typeof PT !== 'undefined' && PT; if (!p) return '<h2>아직 펫이 없어요</h2><p class="nt-mu">아래에서 마음에 드는 친구를 고르고 이름을 지어 주세요. 처음 한 마리는 무료예요.</p>';
        const plan = t && t.easy && t.easy.plan;
        return '<h2>' + esc(p.name) + ' 상태</h2>' + row('배부름', meter(p.full, 100, p.full + '%')) + row('기분', meter(p.happy, 100, p.happy + '%')) + row('경험치', meter(p.current, p.needed, num(p.current) + ' / ' + num(p.needed))) + (t ? row('기력', val(t.energy.max + '칸 가운데 ' + t.energy.value + '칸')) : '')
          + btns([plan ? plBtn(plan.any ? '한 번에 돌보기' + (plan.cost ? ' <small>' + num(plan.cost) + '포인트</small>' : '') : '돌보기를 마쳤어요', 'pet.me.care', {}, { cls: 'primary', off: !plan.any }) : '', t ? '<button type="button" class="soft" id="nt_fight">쉬운 전투</button>' : '']);
      },
      bind(box) { for (const b of box.querySelectorAll('[data-pl]')) b.onclick = () => plDo(b, b.dataset.pl, JSON.parse(b.dataset.body || '{}')); const f = el('nt_fight'); if (f) f.onclick = () => { ptTab = 'easy'; plRender(); el('pl_body').scrollIntoView({ block: 'start', behavior: still.matches ? 'auto' : 'smooth' }); }; },
      after() { const c = el('pl_body')?.querySelector('.pl-pet'); if (!c) return; for (const x of [...c.children]) if (x.matches('.pl-pic,.pl-g,h2,h2+.muted')) x.classList.add('nt-dup'); for (const x of document.querySelectorAll('.pe-now .pe-care,.pe-now [data-pego=easy]')) x.remove(); if (!c.querySelector('.nt-h')) c.insertAdjacentHTML('afterbegin', '<h2 class="nt-h">밥 주기와 놀아 주기</h2>'); },
    },
    polls: {
      h: () => G.polls.length ? esc(short((G.polls[Math.min(poll, G.polls.length - 1)]).question, 60)) : '지금 하는 투표가 없어요',
      s() { const p = G.polls[Math.min(poll, G.polls.length - 1)]; return p ? esc(chName(p.channelId)) + ' 투표예요. ' + p.voters + '명이 골랐고 ' + esc(kst(p.endsAt)) + '에 끝나요.' + (p.multi ? ' 여러 개를 고를 수 있어요.' : '') : '투표를 올리면 표를 많이 받은 별똥별이 멀리 날아가요.'; },
      art() {
        poll = Math.max(0, Math.min(poll, G.polls.length - 1)); const p = G.polls[poll], n = narrow.matches, f = n ? 24 : 19, gap = n ? 96 : 88;
        if (!p) { const w = [[40, 210, 300, 90], [150, 330, 430, 200]]; return svg(520, 380, w.map(q => '<path class="nt-dl" d="M' + q[0] + ' ' + q[1] + 'L' + q[2] + ' ' + q[3] + '"/>' + star(q[2], q[3], 8, false)).join(''), '아직 날아가는 별똥별이 없어요'); }
        const max = Math.max(1, ...p.counts);
        return (G.polls.length > 1 ? '<div class="pills">' + G.polls.map((x, i) => '<button type="button" data-np="' + i + '" aria-pressed="' + (i === poll) + '"' + (i === poll ? ' class="primary"' : '') + '>' + esc(short(x.question, 14)) + '</button>').join('') + '</div>' : '')
          + svg(520, 24 + p.options.length * gap, p.options.map((o, i) => { const y = 24 + i * gap, c = p.counts[i], w = c / max * 490, top = c > 0 && c === max;
            return text(0, y, f, esc(short(o, n ? 15 : 22)), top ? 'nt-b' : 'nt-num', 'start') + text(520, y, f, c + '표', 'nt-gold nt-b', 'end') + '<path class="nt-dl" d="M0 ' + (y + 28) + 'H520"/>' + (c ? '<linearGradient id="ntg' + i + '" gradientUnits="userSpaceOnUse" x1="0" x2="' + f1(w) + '" y1="0" y2="0"><stop class="nt-g0"/><stop offset="1" class="nt-g1"/></linearGradient><path d="M0 ' + (y + 28) + 'L' + f1(w) + ' ' + (y + (top ? 19 : 23)) + 'V' + (y + (top ? 37 : 33)) + 'z" fill="url(#ntg' + i + ')"/>' + star(w, y + 28, top ? 12 : 8) : star(4, y + 28, 4, false)); }).join(''), '투표 결과. ' + p.options.map((o, i) => o + ' ' + p.counts[i] + '표').join(', '))
          + (canEnd() ? btns(['<button type="button" class="soft" id="nt_end">지금 투표 끝내기</button>']) : '');
      },
      bind(box) { for (const b of box.querySelectorAll('[data-np]')) b.onclick = () => { poll = +b.dataset.np; paint(); el('nt_art').querySelector('[data-np="' + poll + '"]')?.focus({ preventScroll: true }); }; const e = el('nt_end'); if (e) e.onclick = () => pollEnd(e, G.polls[poll].id); },
      move(art, side) { for (const c of [...el('content').querySelectorAll('.card')]) { const h = c.querySelector(':scope>h2')?.textContent; if (h === '새 투표') side.appendChild(c); else if (h === '진행 중인 투표' || !h) c.remove(); } const g = el('content').querySelector(':scope>.grid'); if (g) g.classList.add('nt-one'); },
      solo: () => !pageMgr('polls'),
    },
    myvoice: {
      ready: () => fresh.voice === guildId && mvData,
      h() { const r = mvData.room || mvData.other; return mvData.room ? '내 방에 ' + count(mvData.room.members.length) + ' 명이 모였어요' : r ? '지금 ' + esc(short(r.name, 20)) + '에 있어요' : '아직 내 방이 없어요'; },
      s: () => mvData.room ? '방에 들어온 친구들이 달 주위를 돌아요.' : mvData.creators.length ? esc(mvData.creators.map(c => c.name).join(', ')) + '에 들어가면 내 방이 생겨요.' : '내 방이 생기면 이름과 인원을 바꾸고, 잠그거나 숨길 수 있어요.',
      art() {
        const r = mvData.room || mvData.other, n = narrow.matches, f = n ? 22 : 16, list = r ? r.members.slice(0, 8) : [], many = list.length > 5, cy = 235, R = 190, a0 = list.length === 2 ? Math.PI : -Math.PI / 2 - (list.length % 2 ? 0 : Math.PI / list.length);
        return svg(520, 490, '<circle class="nt-dl" cx="260" cy="' + cy + '" r="' + R + '"/><circle class="nt-halo" cx="260" cy="' + cy + '" r="104"/><circle class="nt-moonc" cx="260" cy="' + cy + '" r="82"/>' + text(260, r ? cy - 1 : cy + 8, n ? 26 : 22, esc(r ? short(r.name, 7) : '빈 방'), 'nt-serif nt-ink') + (r ? text(260, cy + 27, n ? 21 : 16, r.members.length + '명' + (r.limit ? ' / ' + r.limit + '명' : ''), 'nt-b nt-ink') : '')
          + list.map((m, i) => { const a = a0 + i / list.length * Math.PI * 2, x = 260 + Math.cos(a) * R, y = cy + Math.sin(a) * R, s = many ? 28 : 36, nm = short(m.name, n ? 6 : 8) + (m.id === me.user.id ? ' (나)' : ''), w = [...nm].length * f * .88 + 18;
            return '<circle class="nt-gl" cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + (s + 9) + '"/><circle class="nt-on" cx="' + f1(x) + '" cy="' + f1(y) + '" r="' + (s + 3) + '"/>' + avatar(x, y, s, m.name, m.avatar) + '<rect class="nt-tip" x="' + f1(x - w / 2) + '" y="' + f1(y + s + 8) + '" width="' + f1(w) + '" height="' + (f + 12) + '" rx="8"/>' + text(x, y + s + 9 + f, f, esc(nm), 'nt-b'); }).join(''), r ? '방에 있는 친구 ' + r.members.length + '명' : '아직 비어 있는 방');
      },
      move(art, side) { const b = el('mv_body'); if (b) side.appendChild(b); },
    },
  };

  // ── 목소리 별 끌기 ── 진짜 값은 admin.html의 막대(#my_...)에 있고, 별은 그 막대를 움직여요.
  function knobs() {
    const p = [];
    STARS.forEach(([k], i) => {
      const r = el('my_' + k), g = el('nt_k_' + k); if (!r || !g) return; const y = SK.bot - (r.value - r.min) / (r.max - r.min) * (SK.bot - SK.top), t = starText(k, r.value);
      g.setAttribute('transform', 'translate(' + SK.x(i) + ' ' + f1(y) + ')'); g.setAttribute('aria-valuemin', r.min); g.setAttribute('aria-valuemax', r.max); g.setAttribute('aria-valuenow', r.value); g.setAttribute('aria-valuetext', myText(k, r.value)); el('nt_o_' + k).textContent = t; p.push([SK.x(i), y]);
    });
    const l = el('nt_ln'); if (l && p.length) l.setAttribute('d', 'M' + p.map(q => q[0] + ' ' + f1(q[1])).join('L'));
  }
  function drag(art) {
    const put = (k, v) => { const r = el('my_' + k); r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); };
    for (const g of art.querySelectorAll('.nt-knob')) {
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
    return '<div class="pbanner ak-head nt-head"><div class="pbt"><h1 id="nt_h">' + (ok ? a.h() : esc(pageName(p))) + '</h1><p class="ak-info" id="nt_s">' + (ok ? a.s() : '불러오는 중이에요.') + '</p></div></div><div class="nt-split nt-' + p + (a.solo && a.solo() ? ' solo' : '') + '" id="nt_split"><div class="nt-art" id="nt_art"></div><div class="nt-side" id="nt_side"><div id="nt_rows"></div>' + (rows || '') + '</div></div>';
  }
  /** 그림과 옆 칸을 채워요. first면 카드도 제자리로 옮겨요. */
  function paint(first) {
    const box = el('nt_split'); if (!box || !G) return; const p = page, a = ART[p]; if (!a) return;
    const show = usable(p); box.hidden = !show; if (!show) { el('nt_h').textContent = pageName(p); el('nt_s').textContent = (PAGE_INFO[p] || [''])[0]; return; } if (first && a.ready && a.move) a.move(el('nt_art'), el('nt_side')); if (!ready(p)) return;
    try {
      el('nt_h').innerHTML = a.h(); el('nt_s').innerHTML = a.s(); const art = el('nt_art');
      if (a.art && !(p === 'mytts' && !first)) art.innerHTML = a.art(); if (a.side) el('nt_rows').innerHTML = a.side();
      if (first && a.move && !a.ready) a.move(art, el('nt_side')); if (a.bind) a.bind(box); if (a.after) a.after();
    } catch (e) { console.error('별자리를 그리지 못했어요:', p, e); }
  }
  narrow.addEventListener('change', () => { if (G && page !== 'mytts' && page !== 'voices') paint(); });

  // 나중에 오는 자료(포인트, 뱃지, 펫, 내 방)는 온 다음 다시 그려요.
  { const f = fxRender; fxRender = function () { f(); if (FX && FXV[page]) { fresh.fun = guildId; paint(); } }; }
  { const f = plRender; plRender = function () { f(); if (PL && PLV[page]) { fresh.play = guildId; paint(); } }; }
  { const f = mvRender; mvRender = function () { f(); if (mvData) { fresh.voice = guildId; paint(); } }; }

  // ── 하늘 ── 별은 늘 같은 자리에 떠요.
  function sky() {
    if (el('nt_sky')) return; let s = 20270102; const r = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648, d = document.createElement('div'); d.id = 'nt_sky'; d.setAttribute('aria-hidden', 'true');
    d.innerHTML = '<svg class="nt-stars" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMin slice">' + Array.from({ length: 170 }, (_, i) => '<circle cx="' + Math.round(r() * 1440) + '" cy="' + Math.round(r() * 720) + '" r="' + (r() * 1.3 + .4).toFixed(1) + '" opacity="' + (r() * .5 + .15).toFixed(2) + '"' + (i % 14 ? '' : ' class="tw" style="animation-delay:-' + (r() * 5).toFixed(1) + 's"') + '/>').join('') + '</svg><svg class="nt-hills" viewBox="0 0 1440 150" preserveAspectRatio="none"><path d="M0 90Q288 20 605 84T1152 70T1440 60V150H0z"/></svg>';
    document.body.prepend(d);
  }
  sky();
  window.NIGHT = { use(k) { K = k; }, head, paint, has: p => !!ART[p] };
})();
