'use strict';
// 메시지 꾸미기: 디스코드 서식을 예시로 보고, 직접 써 보면서 미리 보고, 복사하는 화면이에요.
// 서식 목록은 서버의 src/services/textFormats.ts에서 받아요. admin.html의 전역 함수(api, esc, toast, go 등)와 guide.js의 gdCopy를 함께 써요.

// ── 디스코드 글 미리보기 ── 디스코드와 거의 같은 규칙으로 글을 HTML로 바꿔요. 모든 글자는 esc를 거쳐요.
const mfRender = (() => {
  const FG = ['#4f545c', '#dc322f', '#859900', '#b58900', '#268bd2', '#d33682', '#2aa198', '#ffffff'], BG = ['#002b36', '#cb4b16', '#586e75', '#657b83', '#839496', '#6c71c4', '#93a1a1', '#fdf6e3'];
  const FENCE = /^```(?:([a-z0-9_+\-.#]+)\n)?\n*([\s\S]*?\S[\s\S]*?)\n*```/i;
  const span = (c, s) => '<span class="' + c + '">' + s + '</span>';

  function time(sec, style) {
    const d = new Date(sec * 1000); if (isNaN(d)) return null;
    const p = o => new Intl.DateTimeFormat('ko-KR', o).format(d), day = { year: 'numeric', month: 'long', day: 'numeric' }, num = { year: 'numeric', month: 'numeric', day: 'numeric' }, hm = { hour: 'numeric', minute: '2-digit' }, hms = { ...hm, second: '2-digit' };
    if (style === 'R') {
      const s = Math.round((d - Date.now()) / 1000), a = Math.abs(s), f = new Intl.RelativeTimeFormat('ko-KR');
      const [n, u] = a < 60 ? [s, 'second'] : a < 3600 ? [s / 60, 'minute'] : a < 86400 ? [s / 3600, 'hour'] : a < 2592000 ? [s / 86400, 'day'] : a < 31536000 ? [s / 2592000, 'month'] : [s / 31536000, 'year'];
      return f.format(Math.round(n), u);
    }
    return p({ t: hm, T: hms, d: num, D: day, F: { ...day, weekday: 'long', ...hm }, s: { ...num, ...hm }, S: { ...num, ...hms } }[style] || { ...day, ...hm });
  }

  // 코드 상자 색. 디스코드와 꼭 같지는 않지만 어디에 색이 들어가는지는 같아요.
  const STR = '"(?:\\\\.|[^"\\\\\\n])*"|\'(?:\\\\.|[^\'\\\\\\n])*\'', NUM = '\\b\\d+(?:\\.\\d+)?\\b';
  const LANGS = {
    cs: [[STR + '|\\$?@?"[^"\\n]*"', 'str'], ['\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/', 'com'], ['\\b(?:using|namespace|class|public|private|static|void|string|int|bool|var|new|return|if|else|for|foreach|while|true|false|null)\\b', 'key'], [NUM, 'num']],
    js: [[STR + '|`[^`]*`', 'str'], ['\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/', 'com'], ['\\b(?:const|let|var|function|return|if|else|for|while|class|new|import|from|export|async|await|true|false|null|undefined|type|interface)\\b', 'key'], ['\\b[\\w$]+(?=\\()', 'fn'], [NUM, 'num']],
    py: [[STR, 'str'], ['#[^\\n]*', 'com'], ['\\b(?:def|class|return|if|elif|else|for|while|import|from|as|in|not|and|or|with|try|except|True|False|None|async|await)\\b', 'key'], ['\\b\\w+(?=\\()', 'fn'], [NUM, 'num']],
    json: [['"(?:\\\\.|[^"\\\\\\n])*"(?=\\s*:)', 'attr'], [STR, 'str'], ['\\b(?:true|false|null)\\b', 'key'], [NUM, 'num']],
    yaml: [['#[^\\n]*', 'com'], ['^[ \\t]*(?:- )?[^:\\n#]+:(?=\\s|$)', 'attr'], [STR, 'str'], ['(?<=:[ \\t]+)\\d+(?=[ \\t]*$)', 'num'], ['(?<=:[ \\t]+)[^\\n"\'#]+', 'str']],
    ini: [['^[ \\t]*[;#][^\\n]*', 'com'], ['^[ \\t]*\\[[^\\]\\n]*\\]', 'fn'], ['^[^=\\n\\[]+(?==)', 'attr'], [STR, 'str'], [NUM, 'num']],
    css: [['\\/\\*[\\s\\S]*?\\*\\/', 'com'], ['[.#][\\p{L}_-][\\p{L}\\w-]*', 'fn'], ['[\\w-]+(?=\\s*:)', 'attr'], [STR, 'str'], [NUM + '(?:px|em|rem|%|s)?', 'num']],
    md: [['^#{1,6} [^\\n]*', 'fn'], ['\\*\\*[^*\\n]+\\*\\*', 'key'], ['`[^`\\n]+`', 'str'], ['^[ \\t]*(?:[-*]|\\d+\\.)(?= )', 'num']],
    bash: [[STR, 'str'], ['#[^\\n]*', 'com'], ['\\b(?:if|then|fi|for|do|done|echo|cd|sudo|export)\\b', 'key'], [NUM, 'num']],
  };
  const ALIAS = { csharp: 'cs', 'c#': 'cs', javascript: 'js', ts: 'js', typescript: 'js', jsx: 'js', java: 'cs', cpp: 'cs', c: 'cs', python: 'py', yml: 'yaml', toml: 'ini', markdown: 'md', sh: 'bash', shell: 'bash', patch: 'diff' };
  const RX = {};
  function ansi(t) {
    let out = '', st = {};
    for (const part of t.split(/(\u001b\[[\d;]*m)/)) {
      const m = /^\u001b\[([\d;]*)m$/.exec(part);
      if (!m) { if (part) { const css = (st.f != null ? 'color:' + FG[st.f] + ';' : '') + (st.b != null ? 'background:' + BG[st.b] + ';' : '') + (st.w ? 'font-weight:700;' : '') + (st.u ? 'text-decoration:underline;' : ''); out += css ? '<span style="' + css + '">' + esc(part) + '</span>' : esc(part); } continue; }
      for (const c of (m[1] || '0').split(';').map(Number)) { if (c === 0) st = {}; else if (c === 1) st.w = 1; else if (c === 4) st.u = 1; else if (c >= 30 && c <= 37) st.f = c - 30; else if (c >= 40 && c <= 47) st.b = c - 40; }
    }
    return out;
  }
  function code(lang, t) {
    const l = ALIAS[(lang || '').toLowerCase()] || (lang || '').toLowerCase();
    if (l === 'ansi') return ansi(t);
    if (l === 'diff') return t.split('\n').map(x => /^\+/.test(x) ? span('mf-add', esc(x)) : /^-/.test(x) ? span('mf-del', esc(x)) : /^@@/.test(x) ? span('mf-attr', esc(x)) : esc(x)).join('\n');
    const rules = Object.prototype.hasOwnProperty.call(LANGS, l) ? LANGS[l] : null; if (!rules) return esc(t);
    const rx = RX[l] || (RX[l] = new RegExp(rules.map(r => '(' + r[0] + ')').join('|'), 'gmu'));
    let out = '', at = 0;
    for (const m of t.matchAll(rx)) { if (!m[0]) continue; out += esc(t.slice(at, m.index)) + span('mf-' + rules[m.slice(1).findIndex(x => x !== undefined)][1], esc(m[0])); at = m.index + m[0].length; }
    return out + esc(t.slice(at));
  }

  const NAV = { customize: '채널 및 역할', browse: '채널 둘러보기', guide: '서버 가이드', 'linked-roles': '연결된 역할' };
  const men = s => span('mf-men', esc(s));
  const byId = (list, id) => (typeof G !== 'undefined' && G && G[list] || []).find(x => x.id === id);
  // [글 모양, HTML로 바꾸는 함수]. 앞에 있는 것부터 맞춰 봐요.
  const INLINE = [
    [/^\\([^0-9A-Za-z\s])/, m => esc(m[1])],
    [/^(`+)(?!`)([\s\S]*?[^`])\1(?!`)/, m => '<code>' + esc(m[2].replace(/^ (?=`)|(`) $/g, '$1')) + '</code>'],
    [/^<t:(-?\d{1,13})(?::([tTdDfFsSR]))?>/, m => { const t = time(+m[1], m[2]); return t ? span('mf-time', esc(t)) : null; }],
    [/^<@!?([^<>\s&]+)>/, m => men('@' + (/^\d+$/.test(m[1]) ? (typeof G !== 'undefined' && G && G.people && G.people[m[1]] || {}).name || '이름' : '이름'))],
    [/^<@&([^<>\s]+)>/, m => men('@' + ((byId('roles', m[1]) || {}).name || '역할'))],
    [/^<#([^<>\s]+)>/, m => men('# ' + ((byId('channels', m[1]) || {}).name || '채널'))],
    [/^<id:(customize|browse|guide|linked-roles)>/, m => men('# ' + NAV[m[1]])],
    [/^<\/([^:<>\n]+):[^<>\s]+>/, m => men('/' + m[1])],
    [/^<(a?):([^:<>\s]+):([^<>\s]+)>/, m => /^\d+$/.test(m[3]) ? '<img class="mf-em" src="https://cdn.discordapp.com/emojis/' + m[3] + (m[1] ? '.gif' : '.png') + '" alt=":' + esc(m[2]) + ':">' : span('mf-emn', '🙂')],
    [/^@(?:everyone|here)(?![\w])/, m => men(m[0])],
    [/^<(https?:\/\/[^\s<>]+)>/, m => span('mf-ln', esc(m[1]))],
    [/^\[([^\]\n]+)\]\(<?(https?:\/\/[^\s<>)]+)>?\)/, (m, d) => '<span class="mf-ln" title="' + esc(m[2]) + '">' + inline(m[1], d) + '</span>'],
    [/^https?:\/\/[^\s<]*[^\s<.,:;"')\]]/, m => span('mf-ln', esc(m[0]))],
    [/^\|\|([\s\S]+?)\|\|/, (m, d) => '<span class="mf-sp" tabindex="0" role="button" title="눌러서 보기">' + inline(m[1], d) + '</span>'],
    [/^\*\*((?:\\[\s\S]|[^\\])+?)\*\*(?!\*)/, (m, d) => '<strong>' + inline(m[1], d) + '</strong>'],
    [/^__((?:\\[\s\S]|[^\\])+?)__(?!_)/, (m, d) => '<u>' + inline(m[1], d) + '</u>'],
    [/^~~((?:\\[\s\S]|[^\\])+?)~~(?!_)/, (m, d) => '<s>' + inline(m[1], d) + '</s>'],
    [/^\*(?![\s*])((?:\\[\s\S]|\*\*[^*]+\*\*|[^*\\])+?)\*(?!\*)/, (m, d) => /\s$/.test(m[1]) ? null : '<em>' + inline(m[1], d) + '</em>'],
    [/^_((?:\\[\s\S]|__[^_]+__|[^_\\])+?)_(?![\p{L}\d_])/u, (m, d, prev) => /[\p{L}\d_]/u.test(prev) ? null : '<em>' + inline(m[1], d) + '</em>'],
  ];
  function inline(s, depth = 0) {
    if (depth > 12) return esc(s);
    let out = '', plain = '', prev = '';
    const flush = () => { out += esc(plain).replace(/\n/g, '<br>'); plain = ''; };
    while (s) {
      let hit = null;
      // 서식은 기호로만 시작해요. 보통 글자는 다음 기호까지 한 번에 넘어가요.
      if (/^[\\`<@[|*_~h]/.test(s)) for (const [rx, fn] of INLINE) { const m = rx.exec(s), h = m && fn(m, depth + 1, prev); if (h != null) { hit = [m[0], h]; break; } }
      if (hit) { flush(); out += hit[1]; prev = hit[0].slice(-1); s = s.slice(hit[0].length); continue; }
      const n = /^[\s\S][^\\`<@[|*_~h]*/.exec(s)[0]; plain += n; prev = n.slice(-1); s = s.slice(n.length);
    }
    flush(); return out;
  }

  const LIST = /^( *)([-*]|\d{1,9}\.) +(\S.*)$/;
  function blocks(s, depth = 0) {
    if (depth > 4) return esc(s);
    let out = '', para = '';
    const flush = () => { if (para) out += '<div class="mf-p">' + inline(para.replace(/\n$/, '')) + '</div>'; para = ''; };
    while (s) {
      const fence = FENCE.exec(s);
      if (fence) { flush(); out += '<pre>' + code(fence[1], fence[2]) + '</pre>'; s = s.slice(fence[0].length).replace(/^\n/, ''); continue; }
      const start = !para || para.endsWith('\n'); let line = /^[^\n]*/.exec(s)[0], m;
      if (start) {
        if (depth === 0 && s.startsWith('>>> ')) { flush(); return out + '<div class="mf-q">' + blocks(s.slice(4), depth + 1) + '</div>'; }
        if (depth === 0 && /^> /.test(s)) { flush(); const q = /^(?:>(?: [^\n]*)?(?:\n|$))+/.exec(s)[0]; out += '<div class="mf-q">' + blocks(q.replace(/\n$/, '').replace(/^> ?/gm, ''), depth + 1) + '</div>'; s = s.slice(q.length); continue; }
        if ((m = /^(#{1,3}) +(\S.*)$/.exec(line))) { flush(); out += '<div class="mf-h' + m[1].length + '">' + inline(m[2]) + '</div>'; s = s.slice(line.length + 1); continue; }
        if ((m = /^-# +(\S.*)$/.exec(line))) { flush(); out += '<div class="mf-sub">' + inline(m[1]) + '</div>'; s = s.slice(line.length + 1); continue; }
        if (LIST.test(line)) {
          flush(); const next = {};
          while ((m = LIST.exec(line))) {
            const lv = Math.min(5, Math.floor(m[1].length / 2)), num = /^\d/.test(m[2]);
            for (const k of Object.keys(next)) if (+k > lv || (+k === lv && !num)) delete next[k];
            if (num) next[lv] = next[lv] != null ? next[lv] + 1 : +m[2].slice(0, -1);
            out += '<div class="mf-li" style="--l:' + lv + '"><i>' + (num ? next[lv] + '.' : lv ? '◦' : '•') + '</i><span>' + inline(m[3]) + '</span></div>';
            s = s.slice(line.length + 1); line = /^[^\n]*/.exec(s)[0];
          }
          continue;
        }
      }
      // 줄 중간에서 코드 상자가 시작될 수 있어서 ``` 앞까지만 가져와요.
      const f = line.indexOf('```', 1), cut = f > 0 && FENCE.test(s.slice(f)) ? f : line.length;
      para += line.slice(0, cut); s = s.slice(cut);
      if (cut === line.length && s) { para += '\n'; s = s.slice(1); }
    }
    flush(); return out;
  }
  // 색 글자 만들기에서도 같은 색을 써요.
  return Object.assign(t => blocks(String(t).replace(/\r/g, '')), { FG, BG, time });
})();

(() => {
  if (typeof PAGES === 'undefined') return; // 검사에서는 미리보기만 써요
  const E = '\u001b', F = '```';
  const MF = { data: null, load: null, group: 'all', q: '', panel: '', fg: 1, bg: -1, bold: false, line: false, word: '', when: '', style: 'R', lang: 'diff' };
  const FGN = ['회색', '빨강', '초록', '노랑', '파랑', '분홍', '청록', '흰색'], BGN = ['남색', '주황', '진한 회색', '회색', '밝은 회색', '보라', '연한 회색', '흰색'];
  const STYLES = [['R', '남은 시간'], ['F', '날짜, 요일, 시각'], ['f', '날짜와 시각'], ['D', '긴 날짜'], ['d', '짧은 날짜'], ['t', '시각'], ['T', '초까지 시각'], ['s', '짧은 날짜와 시각'], ['S', '짧은 날짜와 초']];
  const LANGS = [['diff', 'diff 초록과 빨강'], ['cs', 'cs 따옴표와 숫자'], ['yaml', 'yaml 이름: 내용'], ['ini', 'ini 대괄호'], ['css', 'css'], ['js', 'js'], ['py', 'py'], ['json', 'json'], ['', '색 없음']];
  const START = '# 안녕하세요\n여기에 글을 쓰면 **디스코드에서 보일 모습**이 바로 나와요.\n' + F + 'diff\n+ 초록 글자\n- 빨간 글자\n' + F;
  const draft = () => localStorage.getItem('mfDraft') ?? START;
  // [버튼 글자, 이름, 앞, 뒤, 고른 글이 없을 때 넣을 말]
  const WRAP = [['<b>B</b>', '굵게', '**', '**', '굵은 글자'], ['<em>I</em>', '기울임', '*', '*', '기울인 글자'], ['<u>U</u>', '밑줄', '__', '__', '밑줄 친 글자'], ['<s>S</s>', '취소선', '~~', '~~', '취소된 내용'], ['가림', '스포일러', '||', '||', '숨길 내용'], ['` `', '한 줄 코드', '`', '`', '코드']];
  const LINE = [['큰 제목', '# '], ['중간 제목', '## '], ['작은 제목', '### '], ['작은 글씨', '-# '], ['점 목록', '- '], ['번호', '1. '], ['인용', '> ']];

  ICON.formats = '<path d="M4 6V4h12v2M10 4v13M7.5 17h5"/><path d="M15 14l4.5-4.5 2 2L17 16l-2.5.5z"/>';
  PAGE_INFO.formats = ['굵게, 제목, 색 글자, 코드 상자까지 디스코드 서식을 보고 바로 복사해요.', ['예시 보고 복사', '써 보며 미리 보기', '색 글자, 시간 만들기'], ['messages', 'guide']];

  const load = () => MF.data ? Promise.resolve() : MF.load || (MF.load = api('/api/formats?guildId=' + guildId).then(d => { MF.data = d; }).finally(() => { MF.load = null; }));
  const strip = s => s.replace(/\s+/g, '').toLowerCase();
  const showEsc = s => esc(s).replace(/\u001b/g, '<span class="mf-esc" title="눈에 안 보이는 특수 글자예요">␛</span>');

  VIEWS.formats = () => '<div class="intro"><h1>메시지 꾸미기</h1></div>'
    + '<div class="card mf-ed"><div class="mf-two"><div><h2>직접 써 보기</h2><div class="mf-tools" role="toolbar" aria-label="서식 넣기">'
    + WRAP.map((w, n) => '<button type="button" data-w="' + n + '" title="' + w[1] + '" aria-label="' + w[1] + '">' + w[0] + '</button>').join('')
    + LINE.map((w, n) => '<button type="button" data-l="' + n + '">' + w[0] + '</button>').join('')
    + [['code', '코드 상자'], ['color', '색 글자'], ['time', '시간']].map(x => '<button type="button" data-p="' + x[0] + '" aria-expanded="' + (MF.panel === x[0]) + '" aria-controls="mf_panel">' + x[1] + '</button>').join('')
    + '</div><div id="mf_panel"></div><textarea id="mf_t" aria-label="꾸밀 글" spellcheck="false" maxlength="4000" placeholder="여기에 글을 써 주세요">' + esc(draft()) + '</textarea>'
    + '<div class="mf-under"><span id="mf_n" class="muted"></span><button type="button" class="link" id="mf_clear">모두 지우기</button></div></div>'
    + '<div><h2>디스코드에서 보일 모습</h2><div class="mf-dc" id="mf_pv" aria-live="polite"></div></div></div>'
    + '<div class="mf-act"><button type="button" class="primary" id="mf_copy">복사하기</button>' + (allowed('messages') ? '<button type="button" id="mf_send">봇 이름으로 올리기</button>' : '') + '<span class="muted">색은 기기에 따라 조금 다르게 보일 수 있어요.</span></div></div>'
    + '<div class="mf-find"><h2>서식 모음</h2><input id="mf_q" type="text" autocomplete="off" placeholder="찾기. 예: 굵게, diff, 스포일러" aria-label="서식 찾기" value="' + esc(MF.q) + '"></div><div id="mf_chips" class="mf-chips"></div><div id="mf_list"></div>';

  function preview() {
    const t = $('mf_t').value, n = $('mf_n');
    $('mf_pv').innerHTML = t.trim() ? mfRender(t) : '<span class="mf-none">글을 쓰면 여기에 보여요.</span>';
    n.textContent = t.length + ' / 2000자' + (t.length > 2000 ? ' · 니트로가 없으면 2000자까지만 보낼 수 있어요' : ''); n.classList.toggle('mf-over', t.length > 2000);
    localStorage.setItem('mfDraft', t);
  }
  /** 고른 자리에 글을 넣어요. 실행 취소(Ctrl+Z)가 되도록 브라우저의 입력 기능을 먼저 써요. */
  function put(text, a, b, selA, selB) {
    const t = $('mf_t'), before = t.value; t.focus(); t.setSelectionRange(a, b);
    let ok = false; try { ok = document.execCommand('insertText', false, text); } catch { }
    if (!ok || (t.value === before && text !== before.slice(a, b))) t.setRangeText(text, a, b, 'end');
    if (selA != null) t.setSelectionRange(selA, selB);
    preview();
  }
  function wrap([, , a, b, hint]) {
    const t = $('mf_t'), s = t.selectionStart, e = t.selectionEnd, v = t.value, sel = v.slice(s, e);
    // 이미 감싼 글이면 서식을 벗겨요.
    if (sel && v.slice(s - a.length, s) === a && v.slice(e, e + b.length) === b && !(a === '*' && v[s - 2] === '*')) return put(sel, s - a.length, e + b.length, s - a.length, e - a.length);
    const x = sel || hint; put(a + x + b, s, e, s + a.length, s + a.length + x.length);
  }
  function linePut(p) {
    const t = $('mf_t'), v = t.value, s = v.lastIndexOf('\n', t.selectionStart - 1) + 1; let e = v.indexOf('\n', t.selectionEnd); if (e < 0) e = v.length;
    const rows = v.slice(s, e).split('\n'), had = rows.every(r => (p === '1. ' ? /^\d+\. / : { test: r => r.startsWith(p) }).test(r));
    const out = rows.map((r, n) => { const c = r.replace(/^(?:#{1,3} |-# |[-*] |\d+\. |> )/, ''); return had ? c : (p === '1. ' ? n + 1 + '. ' : p) + (c || (rows.length === 1 ? '내용' : '')); }).join('\n');
    put(out, s, e, s, s + out.length);
  }
  /** 상자처럼 줄을 따로 써야 하는 글은 앞뒤로 줄을 바꿔서 넣어요. */
  function putBlock(text) {
    const t = $('mf_t'), v = t.value, s = t.selectionStart, e = t.selectionEnd, x = (s && v[s - 1] !== '\n' ? '\n' : '') + text + (v[e] && v[e] !== '\n' ? '\n' : ''); put(x, s, e);
  }
  const ansiText = () => { const c = [MF.bold ? 1 : '', MF.line ? 4 : '', MF.fg >= 0 ? 30 + MF.fg : '', MF.bg >= 0 ? 40 + MF.bg : ''].filter(x => x !== ''); const w = MF.word || '색 글자'; return F + 'ansi\n' + (c.length ? E + '[' + c.join(';') + 'm' + w + E + '[0m' : w) + '\n' + F; };
  const localNow = () => { const d = new Date(Math.ceil((Date.now() + 36e5) / 36e5) * 36e5); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
  const stamp = s => { const t = Math.floor(new Date(MF.when).getTime() / 1000); return isNaN(t) ? '' : '<t:' + t + ':' + s + '>'; };

  function panel() {
    const p = $('mf_panel'); for (const b of document.querySelectorAll('.mf-tools [data-p]')) { const o = b.dataset.p === MF.panel; b.classList.toggle('on', o); b.setAttribute('aria-expanded', o); }
    if (!MF.panel) { p.innerHTML = ''; return; }
    if (MF.panel === 'code') {
      p.innerHTML = '<div class="mf-panel"><label>상자 종류<select id="mf_lang">' + LANGS.map(l => '<option value="' + l[0] + '"' + (l[0] === MF.lang ? ' selected' : '') + '>' + l[1] + '</option>').join('') + '</select></label><button type="button" class="primary" id="mf_in">상자 넣기</button><p class="muted">글을 먼저 고르고 누르면 그 글이 상자 안에 들어가요.</p></div>';
      $('mf_lang').onchange = e => { MF.lang = e.target.value; };
      $('mf_in').onclick = () => { const t = $('mf_t'), sel = t.value.slice(t.selectionStart, t.selectionEnd); putBlock(F + MF.lang + '\n' + (sel || (MF.lang === 'diff' ? '+ 추가된 내용\n- 없어진 내용' : MF.lang === 'cs' ? '"제목" 내용 1' : MF.lang === 'yaml' ? '이름: 내용' : MF.lang === 'ini' ? '[ 제목 ]' : '내용')) + '\n' + F); };
      return;
    }
    if (MF.panel === 'color') {
      const sw = (list, names, k) => '<div class="mf-sws" role="group" aria-label="' + (k === 'fg' ? '글자색' : '배경색') + '"><button type="button" class="mf-no' + (MF[k] < 0 ? ' on' : '') + '" data-' + k + '="-1" aria-pressed="' + (MF[k] < 0) + '">없음</button>' + list.map((c, n) => '<button type="button" data-' + k + '="' + n + '" style="background:' + c + '" title="' + names[n] + '" aria-label="' + names[n] + '" aria-pressed="' + (MF[k] === n) + '"' + (MF[k] === n ? ' class="on"' : '') + '></button>').join('') + '</div>';
      p.innerHTML = '<div class="mf-panel"><label class="mf-wide">색을 넣을 글<input id="mf_word" maxlength="200" placeholder="색 글자" value="' + esc(MF.word) + '"></label><div class="mf-lb">글자색</div>' + sw(mfRender.FG, FGN, 'fg') + '<div class="mf-lb">배경색</div>' + sw(mfRender.BG, BGN, 'bg')
        + '<div class="mf-cks"><label class="check"><input type="checkbox" id="mf_b"' + (MF.bold ? ' checked' : '') + '>굵게</label><label class="check"><input type="checkbox" id="mf_u"' + (MF.line ? ' checked' : '') + '>밑줄</label></div>'
        + '<div class="mf-dc mf-mini" id="mf_cv"></div><button type="button" class="primary" id="mf_in">글에 넣기</button><p class="muted">색 글자는 상자 안에서만 보여요. 휴대폰에서는 색이 안 보일 수 있어요.</p></div>';
      const show = () => { $('mf_cv').innerHTML = mfRender(ansiText()); }; show();
      $('mf_word').oninput = e => { MF.word = e.target.value; show(); }; $('mf_b').onchange = e => { MF.bold = e.target.checked; show(); }; $('mf_u').onchange = e => { MF.line = e.target.checked; show(); };
      for (const k of ['fg', 'bg']) for (const b of p.querySelectorAll('[data-' + k + ']')) b.onclick = () => { MF[k] = +b.dataset[k]; for (const o of b.parentElement.children) { const on = o === b; o.classList.toggle('on', on); o.setAttribute('aria-pressed', on); } show(); };
      $('mf_in').onclick = () => putBlock(ansiText());
      return;
    }
    if (!MF.when) MF.when = localNow();
    const opts = () => STYLES.map(([k, n]) => { const t = stamp(k), r = t && mfRender.time(+t.split(':')[1], k); return '<option value="' + k + '"' + (k === MF.style ? ' selected' : '') + '>' + n + (r ? ' · ' + esc(r) : '') + '</option>'; }).join('');
    p.innerHTML = '<div class="mf-panel"><label>날짜와 시각<input type="datetime-local" id="mf_when" value="' + esc(MF.when) + '"></label><label>보여 줄 모양<select id="mf_style">' + opts() + '</select></label><button type="button" class="primary" id="mf_in">글에 넣기</button><p class="muted">다른 나라에 있는 사람에게는 그 나라 시간으로 보여요.</p></div>';
    $('mf_when').onchange = e => { MF.when = e.target.value; panel(); };
    $('mf_style').onchange = e => { MF.style = e.target.value; };
    $('mf_in').onclick = () => { const x = stamp(MF.style); if (!x) return toast('날짜와 시각을 골라 주세요.', 1); const t = $('mf_t'); put(x, t.selectionStart, t.selectionEnd); };
  }

  function list() {
    const d = MF.data, box = $('mf_list'); if (!box) return;
    if (!d) { box.innerHTML = '<div class="sk sk-line"></div><div class="sk sk-line"></div>'; return; }
    const k = strip(MF.q), hit = d.formats.filter(x => (k || MF.group === 'all' || x.group === MF.group) && (!k || strip([x.name, x.words || '', x.desc, x.note || '', x.code].join(' ')).includes(k)));
    $('mf_chips').innerHTML = [{ id: 'all', label: '전체', emoji: '✨' }, ...d.groups].map(g => '<button type="button" data-g="' + g.id + '" aria-pressed="' + (!k && MF.group === g.id) + '"' + (!k && MF.group === g.id ? ' class="on"' : '') + '>' + g.emoji + ' ' + esc(g.label) + '</button>').join('');
    for (const b of $('mf_chips').children) b.onclick = () => { MF.group = b.dataset.g; MF.q = ''; $('mf_q').value = ''; list(); };
    box.innerHTML = d.groups.map(g => { const l = hit.filter(x => x.group === g.id); return l.length ? '<section class="mf-sec"><h3>' + g.emoji + ' ' + esc(g.label) + '</h3><p class="muted">' + esc(g.desc) + '</p><div class="mf-cards' + (g.id === 'sample' ? ' big' : '') + '">' + l.map(card).join('') + '</div></section>' : ''; }).join('')
      || '<div class="card"><p class="muted">맞는 서식이 없어요. 다른 말로 찾아 주세요.</p></div>';
    for (const b of box.querySelectorAll('[data-copy]')) b.onclick = () => gdCopy(d.formats.find(x => x.id === b.dataset.copy).code, '복사했어요. 디스코드 채팅 칸에 붙여 넣어 주세요.');
    for (const b of box.querySelectorAll('[data-try]')) b.onclick = () => { const t = $('mf_t'), x = d.formats.find(y => y.id === b.dataset.try); if (t.value === START) t.value = ''; t.setSelectionRange(t.value.length, t.value.length); putBlock(x.code); t.scrollTop = t.scrollHeight; document.querySelector('.mf-ed').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); toast('위쪽 글 끝에 넣었어요.'); };
  }
  const card = x => '<article class="mf-card"><div class="mf-ch"><b>' + esc(x.name) + '</b><span class="muted">' + esc(x.desc) + '</span></div><div class="mf-lb">이렇게 적어요</div><pre class="mf-src">' + showEsc(x.code) + '</pre><div class="mf-lb">이렇게 보여요</div><div class="mf-dc">' + mfRender(x.code) + '</div>'
    + (x.note ? '<p class="mf-note">' + esc(x.note) + '</p>' : '') + '<div class="mf-cb"><button type="button" class="small primary" data-copy="' + x.id + '" aria-label="' + esc(x.name) + ' 복사">복사</button><button type="button" class="small" data-try="' + x.id + '" aria-label="' + esc(x.name) + ' 써 보기">써 보기</button></div></article>';

  VIEWS.formats.after = () => {
    const t = $('mf_t'); t.oninput = preview; preview(); panel(); list(); if (!MF.data) load().then(list).catch(e => toast(e.message, 1));
    for (const b of document.querySelectorAll('.mf-tools button')) { b.onmousedown = e => e.preventDefault(); b.onclick = () => { if (b.dataset.w) wrap(WRAP[b.dataset.w]); else if (b.dataset.l) linePut(LINE[b.dataset.l][1]); else { MF.panel = MF.panel === b.dataset.p ? '' : b.dataset.p; panel(); } }; }
    t.onkeydown = e => { if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return; const n = { b: 0, i: 1, u: 2 }[e.key.toLowerCase()]; if (n != null) { e.preventDefault(); wrap(WRAP[n]); } };
    $('mf_clear').onclick = () => { put('', 0, t.value.length); };
    $('mf_copy').onclick = () => t.value.trim() ? gdCopy(t.value, '복사했어요. 디스코드 채팅 칸에 붙여 넣어 주세요.') : toast('먼저 글을 써 주세요.', 1);
    if ($('mf_send')) $('mf_send').onclick = () => { const v = t.value; if (!v.trim()) return toast('먼저 글을 써 주세요.', 1); if (v.length > 2000) return toast('봇은 2000자까지만 올릴 수 있어요. 글을 줄여 주세요.', 1); go('messages'); const m = $('m_t'); if (m) { m.value = v; m.focus(); toast('글을 옮겨 왔어요. 채널을 고르고 보내기를 눌러 주세요.'); } };
    $('mf_q').oninput = e => { MF.q = e.target.value; list(); };
  };
  // 스포일러는 디스코드처럼 눌러서 열어요.
  const reveal = e => { const s = e.target.closest && e.target.closest('.mf-sp'); if (s && (e.type === 'click' || e.key === 'Enter' || e.key === ' ')) { if (e.type !== 'click') e.preventDefault(); s.classList.toggle('open'); } };
  document.addEventListener('click', reveal); document.addEventListener('keydown', reveal);
})();
if (typeof module !== 'undefined') module.exports = { mfRender };
