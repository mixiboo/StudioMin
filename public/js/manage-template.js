'use strict';
// 관리 템플릿 스튜디오: 처음 시작하기(4단계), 글 고치기(내용·꾸미기·그림·역할·버튼), 디스코드 미리보기, 지금 쓰는 글, 내 템플릿.
// 서버 작업은 src/web/apiManageTpl.ts, 메시지를 만드는 곳은 src/services/mtplDesign.ts예요. 미리보기도 서버가 만든 메시지를 그대로 그려요.
(() => {
  const S = {
    gid: '', cat: null, view: 'edit', item: 'welcome', tab: 'text', theme: 'lavender', kind: '', items: {},
    use: { auto: [], posts: [] }, saved: [], history: [], images: [], suggest: {}, vars: {}, emojis: [],
    prev: {}, err: {}, variant: 0, names: {}, dc: 'dark', phone: false, side: 'edit', save: '', wiz: null, undo: [], redo: [], lastKey: '', lastAt: 0, field: null, code: '', made: new Set(),
  };
  const big = (action, data = {}) => api('/api/action?big=1', { guildId, action, ...data }).then(r => r.result);
  const call = (action, data = {}) => act(action, data).then(r => r.result);
  const clone = v => JSON.parse(JSON.stringify(v)), len = s => [...String(s ?? '')].length;
  const info = id => S.cat.items.find(i => i.id === id), themeOf = id => S.cat.themes.find(t => t.id === id) || S.cat.themes[0], bgOf = id => S.cat.bgs.find(b => b.id === id) || S.cat.bgs[0];
  const it = () => S.items[S.item], D = () => it().design, isAuto = id => info(id).type === 'auto';
  const ids = () => S.cat.items.map(i => i.id), onIds = () => ids().filter(i => S.items[i].on);
  const LOOK = ['color', 'deco', 'bullet', 'customBullet', 'divider', 'customDivider', 'spacing', 'roleLine'];
  const here = () => page === 'mtemplates' && !!$('ms2');
  const nameOf = id => S.names[id] || person(id).name;
  const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };
  const eul = w => josa(w, '을', '를');

  // ── 불러오기 ──
  function put(d) { S.use = d.use; S.saved = d.saved; S.history = d.history; S.images = d.images; S.suggest = d.suggest; S.vars = d.vars; S.emojis = d.emojis || []; S.names = d.names || {}; }
  const lastPost = id => S.use.posts.find(p => p.item === id);
  async function load() {
    const gid = guildId, d = await call('mtpl.load.info'); if (gid !== guildId) return;
    S.cat = d.catalog; put(d);
    const dr = d.draft; S.theme = dr?.theme || S.use.auto.find(a => a.themeId)?.themeId || S.use.posts[0]?.themeId || 'lavender'; S.kind = dr?.kind || '';
    const base = await call('mtpl.designs.info', { theme: S.theme, kind: S.kind || undefined }); if (gid !== guildId) return;
    S.items = {};
    for (const id of ids()) {
      const a = S.use.auto.find(x => x.id === id), p = lastPost(id), x = dr?.items[id], liveAt = isAuto(id) ? a?.at || 0 : p?.at || 0, live = isAuto(id) ? a?.design : p?.design;
      // 적던 내용이 있으면 이어서, 그 뒤에 디스코드에서 고쳤으면 지금 쓰는 내용으로 열어요.
      const useLive = live && (!x || liveAt > dr.at);
      S.items[id] = {
        on: x ? x.on : !!(isAuto(id) ? a?.on : p), channelId: x?.channelId || (isAuto(id) && a?.channelId) || d.suggest[id]?.value || '',
        design: useLive ? { ...base[id], ...clone(live) } : x ? { ...base[id], ...x.design } : base[id], touched: useLive || !!x?.touched, editId: p && id !== 'notice' ? p.messageId : '',
      };
    }
    S.gid = gid; S.made = new Set(); S.undo = []; S.redo = []; S.prev = {}; S.err = {}; S.cards = new Map(); S.save = dr ? '적던 내용을 이어서 열었어요' : '';
    S.view = 'edit'; S.wiz = null; if (!onIds().includes(S.item)) S.item = onIds()[0] || 'welcome';
    if (!dr && !S.use.posts.length && !S.use.auto.some(a => a.design)) startWizard();
  }
  /** 글은 그대로 두고 목록만 다시 받아요(올리거나 지운 뒤). */
  async function refresh() { const d = await call('mtpl.load.info'); put(d); for (const id of ids()) if (S.items[id].editId && !S.use.posts.some(p => p.messageId === S.items[id].editId)) S.items[id].editId = id !== 'notice' ? lastPost(id)?.messageId || '' : ''; if (here()) drawAll(); }

  // ── 바꾸기, 되돌리기, 저장 ──
  const snap = () => JSON.stringify({ theme: S.theme, kind: S.kind, items: S.items });
  function change(fn, { key = '', touch = true, draw = false } = {}) {
    const now = Date.now(); if (!key || key !== S.lastKey || now - S.lastAt > 1500) { S.undo.push(snap()); if (S.undo.length > 60) S.undo.shift(); S.redo = []; }
    S.lastKey = key; S.lastAt = now; fn();
    // 처음 고친 글은 한꺼번에 올릴 때도 들어가게 체크해 둬요.
    if (touch) { const x = it(); if (!x.touched) { x.touched = x.on = true; drawItems(); } }
    touched(); if (draw) drawAll(); else drawTop();
  }
  function touched() { later('save', saveDraft, 1500); preview(); S.save = '저장하는 중'; }
  function travel(from, to) { if (!from.length) return; to.push(snap()); Object.assign(S, JSON.parse(from.pop())); S.lastKey = ''; touched(); drawAll(); }
  const timers = {}; function later(k, fn, ms) { clearTimeout(timers[k]); timers[k] = setTimeout(fn, ms); }
  async function saveDraft() {
    clearTimeout(timers.save); const gid = S.gid; if (gid !== guildId) return;
    try {
      const r = await big('mtpl.draft.info', { theme: S.theme, kind: S.kind, items: Object.fromEntries(ids().map(i => [i, { on: S.items[i].on, channelId: S.items[i].channelId, design: S.items[i].design, touched: S.items[i].touched }])) });
      S.save = r.skipped.length ? r.skipped.map(i => info(i).label).join(', ') + '에 고칠 칸이 있어요' : '적던 내용을 저장했어요';
    } catch (e) { S.save = '저장하지 못했어요. 곧 다시 해 볼게요'; later('save', saveDraft, 8000); }
    const s = $('ms2_save'); if (s) s.textContent = S.save;
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && timers.save && S.gid === guildId && S.save === '저장하는 중') saveDraft(); });

  const set = (path, v) => { const k = path.split('.'); let o = D(); while (k.length > 1) o = o[k.shift()]; o[k[0]] = v; };
  const get = path => path.split('.').reduce((o, k) => o?.[k], D());

  // ── 테마 ──
  const fetchDesigns = (theme, kind, roleSet) => call('mtpl.designs.info', { theme, kind: kind || undefined, roleSet });
  /** 직접 고친 글은 남기고 색과 장식만 바꿔요. 손대지 않은 글은 새 테마의 글로 바꿔요. */
  async function setTheme(theme, kind = S.kind, { only = '' } = {}) {
    const base = await fetchDesigns(theme, kind);
    change(() => {
      for (const id of only ? [only] : ids()) {
        const x = S.items[id], b = base[id];
        if (!x.touched) x.design = b; else { for (const k of LOOK) x.design[k] = b[k]; x.design.card = { ...x.design.card, bg: b.card.bg }; }
      }
      if (!only) { S.theme = theme; S.kind = kind; }
    }, { touch: false, draw: true });
  }
  const themeCard = (t, on) => { const b = bgOf(t.card); return '<button type="button" class="ms2-th' + (on ? ' on' : '') + '" data-th="' + t.id + '" style="--a:' + b.from + ';--b:' + b.to + ';--c:' + t.color + '"><span class="ms2-tv"><i>' + esc(t.title) + '</i></span><b>' + esc(t.label) + '</b><small>' + esc(t.description) + '</small></button>'; };
  const themeGroups = (cur, first = []) => {
    const all = S.cat.themes, top = first.map(themeOf), grp = (n, l) => l.length ? '<h3>' + n + '</h3><div class="ms2-ths">' + l.map(t => themeCard(t, t.id === cur)).join('') + '</div>' : '';
    return grp('이 서버에 잘 어울려요', top) + [...new Set(all.map(t => t.group))].map(g => grp(g + ' 테마', all.filter(t => t.group === g && !first.includes(t.id)))).join('');
  };
  function themeModal() {
    modal('<div class="ms2-mh"><h2>테마 고르기</h2><button type="button" onclick="closeModal()">닫기</button></div><p class="muted">직접 고친 글은 그대로 두고 색과 장식만 바꿔요.</p><div class="ms2-seg" id="ms2_scope"><button type="button" class="on" data-v="">모든 글에</button><button type="button" data-v="' + S.item + '">' + esc(info(S.item).label) + '에만</button></div>' + themeGroups(S.theme));
    let only = ''; for (const b of document.querySelectorAll('#ms2_scope button')) b.onclick = () => { only = b.dataset.v; for (const x of document.querySelectorAll('#ms2_scope button')) x.classList.toggle('on', x === b); };
    for (const b of document.querySelectorAll('#modalBody .ms2-th')) b.onclick = async () => { try { await setTheme(b.dataset.th, S.kind, { only }); closeModal(); toast(themeOf(b.dataset.th).label + ' 테마로 바꿨어요.'); } catch (e) { toast(e.message, 1); } };
  }

  // ── 미리보기 ──
  let pvAt = 0, cardAt = 0, pvSeq = 0;
  const cardKey = id => { const d = S.items[id].design; return JSON.stringify([id, d.card]); };
  function preview(now) { later('pv', () => runPreview(S.item), Math.max(now ? 0 : 350, 800 - (Date.now() - pvAt))); }
  async function runPreview(id) {
    if (!here() || !S.items[id]) return; pvAt = Date.now(); const seq = ++pvSeq, gid = guildId;
    try { const r = await call('mtpl.preview.info', { item: id, theme: S.theme, design: S.items[id].design, variant: S.variant }); if (gid !== guildId || seq !== pvSeq) return; S.prev[id] = r; delete S.err[id]; }
    catch (e) { if (/너무 많/.test(e.message)) { later('pv', () => runPreview(S.item), 2500); return; } S.err[id] = e.message; }
    drawPreview(); drawItems(); picture(id);
  }
  /** 그림 카드와 올린 그림은 따로 받아서 끼워 넣어요. */
  function picture(id) {
    const d = S.items[id].design;
    if (d.image === 'upload' && d.imageId && !S.cards.has(d.imageId)) { S.cards.set(d.imageId, ''); call('mtpl.image.info', { id: d.imageId }).then(r => { S.cards.set(d.imageId, r.data || ''); drawPreview(); }).catch(() => S.cards.delete(d.imageId)); }
    if (d.image !== 'card') return; const k = cardKey(id); if (S.cards.has(k)) return;
    later('card' + (S.view === 'wiz' ? id : ''), async () => {
      cardAt = Date.now(); if (S.cards.size > 60) S.cards.clear();
      try { const r = await call('mtpl.card.info', { item: id, theme: S.theme, design: d }); S.cards.set(k, r.image || ''); drawPreview(); } catch { later('card', () => picture(id), 3000); }
    }, Math.max(200, 1200 - (Date.now() - cardAt)));
  }

  function md(s) {
    const keep = [], hold = h => '\u0001' + (keep.push(h) - 1) + '\u0002';
    let t = esc(String(s ?? '').replace(/\\([*_~|`>#\\])/g, (_, c) => '\u0003' + c.charCodeAt(0) + '\u0004'));
    t = t.replace(/```(?:\w+\n)?\n?([\s\S]+?)```/g, (_, c) => hold('<pre>' + c + '</pre>')).replace(/`([^`\n]+)`/g, (_, c) => hold('<code>' + c + '</code>'))
      .replace(/&lt;a?:(\w+):(\d+)&gt;/g, (_, n, i) => hold('<img class="em" src="https://cdn.discordapp.com/emojis/' + i + '.png" alt=":' + n + ':">'))
      .replace(/&lt;#(\d+)&gt;/g, (_, i) => hold('<span class="mn">#' + esc(G.channels.find(c => c.id === i)?.name || '채널') + '</span>'))
      .replace(/&lt;@&amp;(\d+)&gt;/g, (_, i) => hold('<span class="mn">@' + esc(G.roles.find(r => r.id === i)?.name || '역할') + '</span>'))
      .replace(/&lt;@!?(\d+)&gt;/g, () => hold('<span class="mn">@멤버</span>'))
      .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, a) => hold('<span class="lk">' + a + '</span>')).replace(/https?:\/\/[^\s<]+/g, u => hold('<span class="lk">' + u + '</span>'));
    if (S.vars.mention) t = t.split(esc(S.vars.mention)).join(hold('<span class="mn">' + esc(S.vars.mention) + '</span>'));
    t = t.replace(/\*\*\*([^\n]+?)\*\*\*/g, '<b><em>$1</em></b>').replace(/\*\*([\s\S]+?)\*\*/g, '<b>$1</b>').replace(/__([\s\S]+?)__/g, '<u>$1</u>').replace(/~~([\s\S]+?)~~/g, '<s>$1</s>').replace(/\|\|([\s\S]+?)\|\|/g, '<span class="sp">$1</span>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>').replace(/(^|[^\w])_([^_\n]+)_(?!\w)/g, '$1<em>$2</em>');
    t = t.split('\n').map(l => { let m; return (m = /^(#{1,3}) (.+)/.exec(l)) ? '<div class="h' + m[1].length + '">' + m[2] + '</div>' : (m = /^-# (.+)/.exec(l)) ? '<div class="sub">' + m[1] + '</div>' : (m = /^&gt; ?(.*)/.exec(l)) ? '<div class="q">' + (m[1] || '&nbsp;') + '</div>' : (m = /^[-*] (.+)/.exec(l)) ? '<div class="li">' + m[1] + '</div>' : '<div>' + (l || '&nbsp;') + '</div>'; }).join('');
    return t.replace(/\u0001(\d+)\u0002/g, (_, n) => keep[n]).replace(/\u0003(\d+)\u0004/g, (_, c) => esc(String.fromCharCode(c)));
  }
  const emo = e => !e ? '' : e.id ? '<img class="em" src="https://cdn.discordapp.com/emojis/' + esc(e.id) + '.png" alt="">' : typeof e === 'string' ? /^<a?:\w+:\d+>$/.test(e) ? md(e) : '<span>' + esc(e) + '</span>' : '<span>' + esc(e.name || '') + '</span>';
  const face = (url, name, cls) => url && /^https:\/\/cdn\.discordapp\.com\//.test(url) ? '<img class="' + cls + '" src="' + esc(url) + '" alt="">' : '<span class="' + cls + ' ph">' + esc([...(name || '?')][0]) + '</span>';
  function image(id, url) {
    const d = S.items[id].design;
    if (d.image === 'card' || d.image === 'upload') { const src = S.cards.get(d.image === 'card' ? cardKey(id) : d.imageId); return src ? '<img class="im" src="' + src + '" alt="올라갈 그림">' : '<div class="im wait">그림을 그리고 있어요</div>'; }
    return /^https:\/\/cdn\.discordapp\.com\//.test(url) ? '<img class="im" src="' + esc(url) + '" alt="">' : '<div class="im wait">주소로 넣은 그림은 디스코드에서 보여요</div>';
  }
  function message(id) {
    const p = S.prev[id], e = p?.embed, d = S.items[id].design; if (!p) return '<div class="ms2-dcw"><div class="sk sk-h"></div><div class="sk sk-p"></div><div class="sk sk-line"></div></div>';
    const time = new Date().toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: 'numeric', minute: '2-digit' });
    const eb = e ? '<div class="eb" style="--c:#' + (e.color ?? 0).toString(16).padStart(6, '0') + '"><div class="ebm">' + (e.author ? '<div class="au">' + esc(e.author.name) + '</div>' : '') + (e.title ? '<div class="tt">' + md(e.title) + '</div>' : '') + (e.description && e.description !== '\u200b' ? '<div class="ds">' + md(e.description) + '</div>' : '')
      + (e.fields?.length ? '<div class="fs">' + e.fields.map(f => '<div class="' + (f.inline ? 'in' : '') + '"><b>' + md(f.name) + '</b>' + md(f.value) + '</div>').join('') + '</div>' : '') + '</div>'
      + (d.thumb !== 'none' ? '<div class="tn">' + (d.thumb === 'avatar' ? face(S.vars.avatar, S.vars.username, 'tni') : d.thumb === 'server' ? face(S.vars.serverIcon, S.vars.server, 'tni') : d.thumbUrl ? '<span class="tni ph">그림</span>' : '') + '</div>' : '')
      + (e.image ? '<div class="ebi">' + image(id, e.image.url) + '</div>' : '') + (e.footer || e.timestamp ? '<div class="ft">' + esc(e.footer?.text || '') + (e.timestamp ? (e.footer ? ' • ' : '') + '오늘 ' + time : '') + '</div>' : '') + '</div>' : '';
    const comp = p.components.map(r => '<div class="cr">' + r.components.map(c => c.type === 3 ? '<div class="se">' + esc(c.placeholder || '고르기') + '<i>⌄</i></div>' : '<span class="bt">' + emo(c.emoji) + (c.label ? '<span>' + esc(c.label) + '</span>' : '') + (c.url ? '<i>↗</i>' : '') + '</span>').join('') + '</div>').join('');
    const bot = BOTS.manager;
    return '<div class="ms2-msg"><img class="pf" src="/img/avatar-manager.jpg?v=' + IMG_V + '" alt=""><div class="bd"><div class="nm"><b>' + esc(bot.name) + '</b><span class="app">앱</span><small>오늘 ' + time + '</small></div>'
      + (p.content ? '<div class="ct">' + md(p.content) + '</div>' : '') + (d.format === 'plain' && d.image !== 'none' ? image(id, d.imageUrl) : '') + eb + comp + (p.reactions.length ? '<div class="rc">' + p.reactions.map(r => '<span>' + emo(r) + '<b>1</b></span>').join('') + '</div>' : '') + '</div></div>';
  }
  const place = id => { const x = S.items[id]; if (id === 'dm') return '@ ' + BOTS.manager.name + '의 개인 메시지'; const p = x.editId && S.use.posts.find(q => q.messageId === x.editId); const c = p ? p.channelId : x.channelId; return c === 'new' ? '# ' + info(id).newChannel : c === 'welcome' ? place('welcome') : c ? chName(c) : '# 채널을 골라 주세요'; };
  const frame = id => '<div class="ms2-dc ' + S.dc + (S.phone ? ' phone' : '') + '"><div class="ch">' + esc(place(id)) + '</div>' + message(id) + '</div>';
  function drawPreview() {
    if (S.view === 'wiz') { for (const e of document.querySelectorAll('[data-pv]')) e.innerHTML = frame(e.dataset.pv); return; }
    const p = $('ms2_pv'); if (!p) return; const pool = 1 + D().variants.filter(v => v.trim()).length;
    p.innerHTML = '<div class="ms2-pt"><h2>미리보기</h2><button type="button" class="small" data-act="dc">' + (S.dc === 'dark' ? '밝은 화면' : '어두운 화면') + '</button><button type="button" class="small" data-act="phone">' + (S.phone ? 'PC 크기' : '휴대폰 크기') + '</button></div>'
      + (S.err[S.item] ? '<div class="ms2-er">' + esc(S.err[S.item]) + '</div>' : '') + frame(S.item)
      + (pool > 1 ? '<button type="button" class="small" data-act="variant">다른 문구 보기 (' + (S.variant % pool + 1) + '/' + pool + ')</button>' : '') + (S.item === 'roles' ? roleNote() : '') + (isAuto(S.item) ? '<p class="muted">이름과 사진은 내 것으로 채워 보여 드려요.</p>' : '');
  }
  function roleNote() {
    const r = S.prev.roles?.roles || [], made = r.filter(x => !x.existingId), bad = r.filter(x => x.problem);
    return (made.length ? '<p class="muted">새로 만들 역할 ' + made.length + '개: ' + esc(made.map(x => x.name).join(', ')) + '</p>' : '') + bad.map(x => '<p class="ms2-er">' + esc(x.name) + ' 역할은 빠져요. ' + esc(x.problem) + '</p>').join('');
  }

  // ── 화면 틀 ──
  const curAuto = id => S.use.auto.find(a => a.id === id);
  function status(id) { if (S.err[id]) return '<small class="bad">고칠 칸이 있어요</small>'; if (isAuto(id)) { const a = curAuto(id); return a?.on ? '<small class="ok">보내는 중</small>' : a?.design ? '<small>잠깐 꺼 둠</small>' : ''; } const n = S.use.posts.filter(p => p.item === id).length; return n ? '<small class="ok">올린 글 ' + n + '개</small>' : ''; }
  function drawTop() {
    const t = $('ms2_top'); if (!t) return; const th = themeOf(S.theme), n = S.use.posts.length + S.use.auto.filter(a => a.design).length;
    const v = (id, l, c) => '<button type="button" data-act="view" data-v="' + id + '" class="' + (S.view === id ? 'on' : '') + '"' + (S.view === id ? ' aria-current="true"' : '') + '>' + l + (c ? ' <i>' + c + '</i>' : '') + '</button>';
    t.innerHTML = '<div class="ms2-seg">' + v('edit', '글 고치기') + v('use', '지금 쓰는 글', n) + v('saved', '내 템플릿', S.saved.length) + '</div><button type="button" class="ms2-tb" data-act="theme"><i style="background:' + th.color + '"></i>' + esc(th.label) + '<span>바꾸기</span></button><span class="grow"></span>'
      + (S.view === 'edit' ? '<span class="muted" id="ms2_save" role="status">' + esc(S.save) + '</span><button type="button" class="small ms2-ic" data-act="undo" title="되돌리기" aria-label="되돌리기"' + (S.undo.length ? '' : ' disabled') + '>↶</button><button type="button" class="small ms2-ic" data-act="redo" title="다시 하기" aria-label="다시 하기"' + (S.redo.length ? '' : ' disabled') + '>↷</button>' : '')
      + '<button type="button" class="small" id="ms2_wiz" data-act="wiz">처음 시작하기</button>';
  }
  function drawItems() {
    const l = $('ms2_items'); if (!l) return;
    const row = i => '<div class="ms2-it' + (i.id === S.item ? ' sel' : '') + '"><input type="checkbox" data-on="' + i.id + '"' + (S.items[i.id].on ? ' checked' : '') + ' title="한꺼번에 올릴 때 넣기" aria-label="' + esc(i.label) + ' 한꺼번에 올릴 때 넣기"><button type="button" data-act="item" data-v="' + i.id + '"' + (i.id === S.item ? ' aria-current="true"' : '') + '><span aria-hidden="true">' + i.emoji + '</span><span><b>' + esc(i.label) + '</b>' + status(i.id) + '</span></button></div>';
    l.innerHTML = '<h3>봇이 알아서 보내요</h3>' + S.cat.items.filter(i => i.type === 'auto').map(row).join('') + '<h3>채널에 올려 둬요</h3>' + S.cat.items.filter(i => i.type === 'post').map(row).join('');
    const sel = l.querySelector('.sel'); if (sel && l.scrollWidth > l.clientWidth) l.scrollLeft = sel.offsetLeft - l.offsetLeft - 40;
    drawBar();
  }
  function drawBar() {
    const b = $('ms2_bar'); if (!b) return; const n = onIds().length, x = it(), one = info(S.item).label, verb = isAuto(S.item) ? '적용하기' : x.editId ? '올린 글 고치기' : '새로 올리기';
    b.hidden = S.view !== 'edit'; if (S.view !== 'edit') return;
    b.innerHTML = '<div class="grow"><b>' + esc(one) + '</b><div class="muted">' + esc(place(S.item)) + '</div></div><button type="button" data-act="test">내 DM으로 보기</button><button type="button" data-act="applyAll"' + (n ? '' : ' disabled') + '>체크한 ' + n + '개 모두 올리기</button><button type="button" class="primary" id="ms2_apply" data-act="applyOne">' + verb + '</button>';
  }
  function drawAll() {
    if (!here()) return; drawTop(); const m = $('ms2_main'); m.className = 'v-' + S.view;
    if (S.view === 'wiz') { $('ms2_top').innerHTML = ''; $('ms2_bar').hidden = true; m.innerHTML = wizHtml(); return; }
    if (S.view === 'use') m.innerHTML = useHtml(); else if (S.view === 'saved') m.innerHTML = savedHtml();
    else {
      m.innerHTML = '<div class="ms2-sw ms2-seg"><button type="button" data-act="side" data-v="edit" class="' + (S.side === 'edit' ? 'on' : '') + '">고치기</button><button type="button" data-act="side" data-v="pv" class="' + (S.side === 'pv' ? 'on' : '') + '">미리보기</button></div><div class="ms2-st s-' + S.side + '"><div class="ms2-items" id="ms2_items"></div><div class="ms2-edit card" id="ms2_edit"></div><div class="ms2-pv" id="ms2_pv"></div></div>';
      drawItems(); drawEdit(); drawPreview(); if (!S.prev[S.item]) preview(1); else picture(S.item);
    }
    drawBar();
  }

  // ── 글 고치기 ──
  const count = (v, max) => '<small class="ms2-n">' + len(v) + '/' + max + '</small>';
  const inp = (k, label, max, ph = '', hint = '') => '<label class="ms2-f"><span>' + label + count(get(k), max) + '</span><input data-k="' + k + '" data-max="' + max + '" value="' + esc(get(k)) + '" placeholder="' + esc(ph) + '">' + (hint ? '<small class="muted">' + hint + '</small>' : '') + '</label>';
  const area = (k, label, max, ph = '', rows = 4) => '<label class="ms2-f"><span>' + label + count(get(k), max) + '</span><textarea data-k="' + k + '" data-max="' + max + '" rows="' + rows + '" placeholder="' + esc(ph) + '">' + esc(get(k)) + '</textarea></label>';
  const chips = (k, list) => '<div class="ms2-ch">' + list.map(([v, l, d]) => '<button type="button" data-pick="' + k + '" data-v="' + esc(v) + '" class="' + (String(get(k)) === String(v) ? 'on' : '') + '"' + (d ? ' title="' + esc(d) + '"' : '') + ' aria-pressed="' + (String(get(k)) === String(v)) + '">' + l + '</button>').join('') + '</div>';
  const tick = (k, l) => '<label class="check"><input type="checkbox" data-k="' + k + '"' + (get(k) ? ' checked' : '') + '>' + l + '</label>';
  const sec = (h, b, right = '') => '<section><div class="ms2-sh"><h3>' + h + '</h3>' + right + '</div>' + b + '</section>';
  const rowBtns = (k, n, l) => '<span class="ms2-rb"><button type="button" data-act="up" data-k="' + k + '" data-n="' + n + '" aria-label="위로"' + (n ? '' : ' disabled') + '>↑</button><button type="button" data-act="down" data-k="' + k + '" data-n="' + n + '" aria-label="아래로"' + (n < l - 1 ? '' : ' disabled') + '>↓</button><button type="button" data-act="del" data-k="' + k + '" data-n="' + n + '" aria-label="지우기">✕</button></span>';

  const TOOLS = [['**', '**', '<b>가</b>', '굵게'], ['*', '*', '<i>가</i>', '기울임'], ['__', '__', '<u>가</u>', '밑줄'], ['~~', '~~', '<s>가</s>', '취소선'], ['||', '||', '가림', '눌러야 보이는 글'], ['`', '`', '코드', '회색 상자 글']], LINES = [['> ', '인용'], ['## ', '큰 글씨'], ['- ', '점 목록'], ['-# ', '작은 글씨']];
  function toolbar() {
    const auto = isAuto(S.item);
    return '<div class="ms2-tools" role="toolbar" aria-label="글 도구"><div>' + TOOLS.map(([a, b, l, t]) => '<button type="button" data-wrap="' + esc(a) + '" title="' + t + '" aria-label="' + t + '">' + l + '</button>').join('') + LINES.map(([a, l]) => '<button type="button" data-line="' + esc(a) + '">' + l + '</button>').join('')
      + '<button type="button" data-act="emoji">이모지·기호</button><button type="button" data-act="mention">채널·역할 넣기</button></div><div class="ms2-vars"><span class="muted">자동으로 바뀌는 말</span>' + S.cat.variables.filter(v => auto || v.on === 'all').map(v => '<button type="button" data-ins="' + esc(v.key) + '" title="' + esc(v.key) + '">' + esc(v.label) + '</button>').join('') + '</div></div>';
  }
  function tabText() {
    const d = D(), L = S.cat.limits, id = S.item, what = id === 'rules' ? '규칙' : id === 'guide' ? '안내할 것' : id === 'intro' ? '양식 칸' : '목록';
    return toolbar() + inp('title', '제목', L.title, '제목을 적어 주세요') + area('body', '내용', L.body, '내용을 적어 주세요', 5)
      + (id === 'roles' ? '' : sec(what + ' ' + d.lines.length + '개', '<div class="ms2-rows">' + d.lines.map((l, n) => '<div class="ms2-row"><input data-k="lines.' + n + '" data-ln="' + n + '" value="' + esc(l) + '" aria-label="' + what + ' ' + (n + 1) + '">' + rowBtns('lines', n, d.lines.length) + '</div>').join('') + '</div>' + (d.lines.length < L.lines ? '<button type="button" class="small" data-act="addLine">한 줄 더하기</button>' : '')))
      + (d.fields.length || id === 'faq' || id === 'guide' || id === 'notice' ? sec(id === 'faq' ? '질문과 답' : '나란히 놓는 칸', fieldRows(d, L)) : '')
      + inp('footer', '맨 아래 작은 글', L.footer, '없으면 비워 두세요')
      + (isAuto(id) ? sec('번갈아 보낼 문구', '<p class="muted">적어 두면 위 내용과 섞어서 무작위로 하나를 보내요.</p>' + d.variants.map((v, n) => '<div class="ms2-row"><textarea data-k="variants.' + n + '" rows="2" aria-label="번갈아 보낼 문구 ' + (n + 1) + '">' + esc(v) + '</textarea>' + rowBtns('variants', n, d.variants.length) + '</div>').join('') + (d.variants.length < L.variants ? '<button type="button" class="small" data-act="addVariant">문구 더하기</button>' : '')) : '')
      + '<div class="ms2-end"><label>다른 테마의 글 가져오기<select data-act="words"><option value="">테마를 골라 주세요</option>' + S.cat.themes.map(t => '<option value="' + t.id + '">' + esc(t.label) + '</option>').join('') + '</select></label>' + (d.fields.length || ['faq', 'guide', 'notice'].includes(id) ? '' : '<button type="button" class="small" data-act="addField">나란히 놓는 칸 쓰기</button>') + '<button type="button" class="small" data-act="reset">처음 글로 되돌리기</button></div>';
  }
  const fieldRows = (d, L) => d.fields.map((f, n) => '<div class="ms2-box"><div class="ms2-row"><input data-k="fields.' + n + '.name" value="' + esc(f.name) + '" placeholder="' + (S.item === 'faq' ? '질문' : '칸 이름') + '" aria-label="이름">' + rowBtns('fields', n, d.fields.length) + '</div><textarea data-k="fields.' + n + '.value" rows="2" placeholder="' + (S.item === 'faq' ? '답' : '칸 내용') + '" aria-label="내용">' + esc(f.value) + '</textarea>' + (S.item === 'faq' ? '' : tick('fields.' + n + '.inline', '옆 칸과 나란히 놓기')) + '</div>').join('') + (d.fields.length < L.fields ? '<button type="button" class="small" data-act="addField">' + (S.item === 'faq' ? '질문 더하기' : '칸 더하기') + '</button>' : '');

  const SWATCH = ['#B9A3E3', '#FFB7C5', '#FFAFD8', '#FF7AE0', '#FF4B5C', '#FF9E7A', '#F6C177', '#D4AF37', '#8FCB6B', '#7BC47F', '#39FF88', '#4FB3E8', '#7289DA', '#5B6CCF', '#C89F7A', '#2B2D31', '#FFFFFF'];
  function tabLook() {
    const d = D(), list = S.item === 'roles' ? [] : d.lines;
    return sec('모양', chips('format', [['embed', '색 띠가 있는 상자'], ['plain', '일반 글']]))
      + (d.format === 'plain' ? '<p class="muted">일반 글에는 색, 작은 그림, 시각이 나오지 않아요.</p>' : sec('색', '<div class="ms2-sws">' + SWATCH.map(c => '<button type="button" data-pick="color" data-v="' + c + '" style="background:' + c + '" class="' + (d.color.toUpperCase() === c ? 'on' : '') + '" aria-label="' + c + '"></button>').join('') + '<label title="직접 고르기"><input type="color" data-k="color" value="' + d.color + '"></label></div>'))
      + sec('제목 장식', chips('deco', S.cat.decos.map(x => [x.id, x.id === 'none' ? '없음' : esc(x.sample)])))
      + (list.length ? sec('줄 앞 기호', chips('bullet', S.cat.bullets.map(x => [x.id, x.id === 'none' ? '없음' : x.id === 'custom' ? '직접' : esc(x.sample.replace(/[*`]/g, ''))])) + (d.bullet === 'custom' ? '<input class="ms2-sm" data-k="customBullet" maxlength="12" placeholder="기호나 이모지" value="' + esc(d.customBullet) + '">' : '')) + tick('spacing', '줄 사이 띄우기') : '')
      + sec('구분선', chips('divider', S.cat.dividers.map(x => [x.id, x.id === 'none' ? '없음' : x.id === 'custom' ? '직접' : esc([...x.sample].slice(0, 16).join(''))])) + (d.divider === 'custom' ? '<input data-k="customDivider" maxlength="60" placeholder="구분선으로 쓸 글자" value="' + esc(d.customDivider) + '">' : ''))
      + (S.item === 'roles' ? sec('역할 줄 모양', '<input data-k="roleLine" maxlength="60" value="' + esc(d.roleLine) + '"><p class="muted">{emoji}는 이모지, {role}은 역할 이름으로 바뀌어요.</p>') : '')
      + (d.format === 'plain' ? '' : sec('작은 글', inp('author', '제목 위 작은 줄', S.cat.limits.author, '예: {server} 운영팀') + tick('timestamp', '보낸 시각 보여 주기')))
      + '<div class="ms2-end"><button type="button" class="small" data-act="lookAll">이 색과 장식을 모든 글에 쓰기</button></div>';
  }
  function tabImage() {
    const d = D(), c = d.card, L = S.cat.limits;
    let x = d.format === 'plain' ? '' : sec('오른쪽 위 작은 그림', chips('thumb', [['none', '없음'], ...(isAuto(S.item) ? [['avatar', '멤버 사진']] : []), ['server', '서버 아이콘'], ['url', '그림 주소']]) + (d.thumb === 'url' ? '<input data-k="thumbUrl" placeholder="https://" value="' + esc(d.thumbUrl) + '">' : ''));
    x += sec('아래 큰 그림', chips('image', [['none', '없음'], ['card', '그림 카드 만들기'], ['upload', '내 그림 올리기'], ['url', '그림 주소']]));
    if (d.image === 'card') x += sec('카드 배경', '<div class="ms2-bgs">' + S.cat.bgs.map(b => '<button type="button" data-pick="card.bg" data-v="' + b.id + '" class="' + (c.bg === b.id ? 'on' : '') + '" style="background:linear-gradient(135deg,' + b.from + ',' + b.to + ');color:' + b.accent + '">' + esc(b.name) + '</button>').join('') + '<button type="button" data-pick="card.bg" data-v="custom" class="' + (c.bg === 'custom' ? 'on' : '') + '">직접 고르기</button></div>'
      + (c.bg === 'custom' ? '<div class="ms2-cc"><label>왼쪽 색<input type="color" data-k="card.from" value="' + esc(c.from || '#d9cdfb') + '"></label><label>오른쪽 색<input type="color" data-k="card.to" value="' + esc(c.to || '#f4e8ff') + '"></label><label>무늬<select data-k="card.pattern">' + S.cat.patterns.map(p => '<option value="' + p.id + '"' + ((c.pattern || 'dots') === p.id ? ' selected' : '') + '>' + esc(p.label) + '</option>').join('') + '</select></label></div>' : ''))
      + sec('카드 글', inp('card.title', '큰 글', L.cardTitle) + inp('card.sub', '작은 글', L.cardSub) + '<div class="ms2-vars">' + S.cat.variables.filter(v => isAuto(S.item) || v.on === 'all').map(v => '<button type="button" data-ins="' + esc(v.key) + '">' + esc(v.label) + '</button>').join('') + '</div>')
      + sec('카드 배치', chips('card.layout', S.cat.layouts.map(l => [l.id, esc(l.label)])) + tick('card.picture', isAuto(S.item) && S.item !== 'dm' ? '멤버 사진 넣기' : '서버 아이콘 넣기') + tick('card.panel', '글 뒤에 밝은 판 깔기'));
    if (d.image === 'upload') x += sec('올린 그림 ' + S.images.length + '/' + L.images, '<div class="ms2-ims">' + S.images.map(i => '<div class="' + (d.imageId === i ? 'on' : '') + '"><button type="button" data-pick="imageId" data-v="' + i + '" data-im="' + i + '" aria-label="이 그림 쓰기"></button><button type="button" class="x" data-act="imgDel" data-v="' + i + '" aria-label="그림 지우기">✕</button></div>').join('') + '<label class="add">그림 올리기<input type="file" id="ms2_file" accept="image/png,image/jpeg,image/webp"></label></div><p class="muted">큰 그림은 알맞은 크기로 줄여서 올려요.</p>');
    if (d.image === 'url') x += '<input data-k="imageUrl" placeholder="https://" value="' + esc(d.imageUrl) + '"><p class="muted">디스코드에서 열리는 그림 주소를 넣어 주세요. 여기 미리보기에는 자리만 보여요.</p>';
    return x;
  }
  function tabRoles() {
    const d = D(), roles = G.roles.filter(r => r.id !== G.id);
    return sec('역할 묶음 불러오기', '<div class="ms2-ch">' + S.cat.roleSets.map(s => '<button type="button" data-act="roleSet" data-v="' + s.id + '" title="' + esc(s.description) + '">' + esc(s.roles[0].emoji) + ' ' + esc(s.label) + '</button>').join('') + '</div>')
      + sec('받는 방법', chips('panel', S.cat.panelStyles.map(p => [p.id, esc(p.label), p.desc])) + '<p class="muted">' + esc(S.cat.panelStyles.find(p => p.id === d.panel).desc) + '</p>' + tick('single', '하나만 고를 수 있게 하기'))
      + sec('역할 ' + d.roles.length + '개', d.roles.map((r, n) => '<div class="ms2-box ms2-ro"><div class="ms2-row"><button type="button" class="ms2-em" data-act="pickEmoji" data-k="roles.' + n + '.emoji" aria-label="이모지 고르기">' + (r.emoji ? emo(r.emoji) : '＋') + '</button><select data-role="' + n + '" aria-label="역할"><option value="">새 역할 만들기</option>' + opt(roles, r.roleId) + '</select>' + rowBtns('roles', n, d.roles.length) + '</div><div class="ms2-row">' + (r.roleId ? '' : '<input data-k="roles.' + n + '.name" value="' + esc(r.name) + '" placeholder="역할 이름" aria-label="역할 이름"><input type="color" data-k="roles.' + n + '.color" value="' + esc(r.color || '#99aab5') + '" title="역할 색" aria-label="역할 색">') + '<input data-k="roles.' + n + '.desc" value="' + esc(r.desc) + '" maxlength="80" placeholder="짧은 설명" aria-label="설명"></div></div>').join('')
        + (d.roles.length < S.cat.limits.roles ? '<button type="button" class="small" data-act="addRole">역할 더하기</button>' : '') + '<p class="muted">이름이 같은 역할이 서버에 있으면 새로 만들지 않고 그 역할을 써요.</p>');
  }
  function tabExtra() {
    const d = D(), L = S.cat.limits, texts = G.channels;
    return sec('바로 가기 버튼', '<p class="muted">누르면 채널이나 홈페이지로 가는 버튼이에요.</p>' + d.buttons.map((b, n) => '<div class="ms2-box"><div class="ms2-row"><button type="button" class="ms2-em" data-act="pickEmoji" data-k="buttons.' + n + '.emoji" aria-label="이모지 고르기">' + (b.emoji ? emo(b.emoji) : '＋') + '</button><input data-k="buttons.' + n + '.label" maxlength="60" value="' + esc(b.label) + '" placeholder="버튼 이름" aria-label="버튼 이름">' + rowBtns('buttons', n, d.buttons.length) + '</div><div class="ms2-row"><select data-btype="' + n + '" aria-label="어디로 갈까요"><option value="channel"' + (b.type === 'channel' ? ' selected' : '') + '>채널로</option><option value="url"' + (b.type === 'url' ? ' selected' : '') + '>인터넷 주소로</option></select>' + (b.type === 'url' ? '<input data-k="buttons.' + n + '.value" value="' + esc(b.value) + '" placeholder="https://" aria-label="주소">' : '<select data-k="buttons.' + n + '.value" aria-label="채널"><option value="">채널 선택</option>' + texts.map(c => '<option value="' + c.id + '"' + (c.id === b.value ? ' selected' : '') + '># ' + esc(c.name) + '</option>').join('') + '</select>') + '</div></div>').join('')
        + (d.buttons.length < L.buttons ? '<button type="button" class="small" data-act="addButton">버튼 더하기</button>' : ''))
      + (S.item === 'roles' && d.panel === 'reaction' ? '' : sec('글 아래 반응', '<div class="ms2-ch">' + d.reactions.map((r, n) => '<button type="button" class="on" data-act="del" data-k="reactions" data-n="' + n + '" title="빼기">' + emo(r) + ' ✕</button>').join('') + (d.reactions.length < L.reactions ? '<button type="button" data-act="addReact">반응 더하기</button>' : '') + '</div>'))
      + sec('상자 위에 붙이는 글', area('top', '위쪽 글', L.top, '없으면 비워 두세요', 2) + (isAuto(S.item) && S.item !== 'dm' ? tick('mention', '들어온 멤버를 불러서 알림 보내기') : '') + '<p class="muted">@everyone을 적어도 모두에게 알림이 가지는 않아요.</p>');
  }
  const TABS = { text: ['내용', tabText], roles: ['역할', tabRoles], look: ['꾸미기', tabLook], image: ['그림', tabImage], extra: ['버튼·반응', tabExtra] };
  function drawEdit() {
    const e = $('ms2_edit'); if (!e) return; const x = it(), i = info(S.item), a = isAuto(S.item) && curAuto(S.item), posts = S.use.posts.filter(p => p.item === S.item), why = S.suggest[S.item]; S.field = null;
    if (S.tab === 'roles' && S.item !== 'roles') S.tab = 'text';
    const tabs = Object.keys(TABS).filter(t => t !== 'roles' || S.item === 'roles');
    e.innerHTML = '<div class="ms2-eh"><h2><span aria-hidden="true">' + i.emoji + '</span> ' + esc(i.label) + '</h2>' + (a?.design ? '<button type="button" class="small" data-act="autoToggle" data-v="' + (a.on ? '' : '1') + '">' + (a.on ? '보내는 중 · 잠깐 끄기' : '꺼 둠 · 다시 켜기') + '</button>' : '') + '</div><p class="muted">' + esc(i.hint) + '</p>'
      + (S.item === 'dm' ? '' : '<div class="row ms2-to">' + (posts.length ? '<label>올리는 방법<select data-act="editId"><option value="">새 글로 올리기</option>' + posts.map(p => '<option value="' + p.messageId + '"' + (p.messageId === x.editId ? ' selected' : '') + '>' + esc(chName(p.channelId)) + '에 올린 글 고치기 (' + esc(kst(p.at)) + ')</option>').join('') + '</select></label>' : '') + (x.editId ? '' : '<label>보낼 채널<select data-act="channel">' + chanOpts(S.item, x.channelId) + '</select></label>') + '</div>' + (!x.editId && why && x.channelId === why.value ? '<p class="muted ms2-why">' + esc(why.why) + '</p>' : ''))
      + '<div class="ms2-tabs" role="tablist">' + tabs.map(t => '<button type="button" role="tab" data-act="tab" data-v="' + t + '" aria-selected="' + (t === S.tab) + '" class="' + (t === S.tab ? 'on' : '') + '">' + TABS[t][0] + '</button>').join('') + '</div><div class="ms2-tab" role="tabpanel">' + TABS[S.tab][1]() + '</div>';
    for (const t of e.querySelectorAll('textarea')) grow(t); if (S.tab === 'image' && D().image === 'upload') thumbs();
  }
  function chanOpts(id, sel) {
    const i = info(id), o = (v, l) => '<option value="' + v + '"' + (v === sel ? ' selected' : '') + '>' + esc(l) + '</option>';
    return (sel ? '' : o('', '채널 선택')) + o('new', '새 채널 만들기 (#' + i.newChannel + ')') + (id === 'leave' ? o('welcome', '환영 메시지와 같은 채널') : '') + (/^\d+$/.test(sel || '') && !G.channels.some(c => c.id === sel) ? o(sel, '(삭제된 채널)') : '') + G.channels.map(c => o(c.id, '# ' + c.name)).join('');
  }
  const grow = t => { t.style.height = 'auto'; t.style.height = Math.min(420, t.scrollHeight + 4) + 'px'; };
  function thumbs() { for (const b of document.querySelectorAll('[data-im]')) { const id = b.dataset.im, put1 = d => { if (d) b.style.backgroundImage = 'url(' + d + ')'; }; if (S.cards.get(id)) put1(S.cards.get(id)); else call('mtpl.image.info', { id }).then(r => { S.cards.set(id, r.data || ''); put1(r.data); }).catch(() => {}); } }

  // ── 글 넣기 ──
  const target = () => (S.field && S.field.isConnected ? S.field : document.querySelector(S.tab === 'image' ? '#ms2_edit [data-k="card.title"]' : '#ms2_edit [data-k="body"]'));
  const fire = t => { t.dispatchEvent(new Event('input', { bubbles: true })); t.focus(); };
  function insert(s) { const t = target(); if (!t) return; t.setRangeText(s, t.selectionStart, t.selectionEnd, 'end'); fire(t); }
  function wrap(m) { const t = target(); if (!t) return; const a = t.selectionStart, b = t.selectionEnd, s = t.value.slice(a, b) || '글'; t.setRangeText(m + s + m, a, b); t.setSelectionRange(a + m.length, a + m.length + s.length); fire(t); }
  function linePre(p) { const t = target(); if (!t) return; const a = t.value.lastIndexOf('\n', t.selectionStart - 1) + 1; let b = t.value.indexOf('\n', t.selectionEnd); if (b < 0) b = t.value.length; const ls = t.value.slice(a, b).split('\n'), off = ls.every(l => l.startsWith(p)); t.setRangeText(ls.map(l => off ? l.slice(p.length) : p + l).join('\n'), a, b, 'end'); fire(t); }

  // ── 고르기 창 ──
  let popEl = null; const closePop = () => { if (popEl) { popEl.remove(); popEl = null; } };
  function pop(anchor, html) {
    closePop(); popEl = document.createElement('div'); popEl.className = 'ms2-pop'; popEl.innerHTML = html; document.body.appendChild(popEl);
    const r = anchor.getBoundingClientRect(), w = popEl.offsetWidth, h = popEl.offsetHeight; popEl.style.left = Math.max(10, Math.min(innerWidth - w - 10, r.left)) + 'px'; popEl.style.top = (r.bottom + h + 14 > innerHeight ? Math.max(10, r.top - h - 8) : r.bottom + 8) + 'px'; return popEl;
  }
  document.addEventListener('pointerdown', e => { if (popEl && !popEl.contains(e.target)) closePop(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closePop(); if (!here() || S.view !== 'edit' || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || e.target.matches('input,textarea,select')) return; e.preventDefault(); e.shiftKey ? travel(S.redo, S.undo) : travel(S.undo, S.redo); });
  const EMOJI = [['자주 써요', '💜 🌸 ✨ 🎉 👋 📜 📢 🎮 💬 🔔 ⭐ ✅ ❗ ❓ 🔥 💎 🎁 🏆 🎂 📌'], ['얼굴', '😀 😆 🥰 😍 😎 🤗 🥳 😺 🤔 😴 😭 😱 🙏 👍 👏 🙌 💪 🤝 ✌️ 🫶'], ['마음', '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💖 💗 💓 💞 💕 💌 💝'], ['동물과 자연', '🐱 🐶 🐰 🐻 🐼 🦊 🐥 🐸 🐳 🦋 🌙 ☀️ ⛅ 🌈 ❄️ 🌊 🌿 🍀 🌷 🌻 🍁 🌳 ⭐ 🌌'], ['음식', '☕ 🧋 🍰 🍩 🍪 🍓 🍑 🍋 🍭 🍜 🍕 🍔 🍣 🍿 🍺 🥂'], ['활동과 물건', '🎨 🎵 🎤 🎧 📺 📸 📚 ✏️ 💻 📱 🕹️ 🎲 ⚽ 🏀 🚀 ✈️ 🏠 🔒 🔑 🛡️ ⚔️ 👑 📅 ⏰ 💡 📎'], ['숫자', '1️⃣ 2️⃣ 3️⃣ 4️⃣ 5️⃣ 6️⃣ 7️⃣ 8️⃣ 9️⃣ 🔟']];
  const SYMS = [['꾸밈 글자', '✦ ✧ ⋆ ˚ ♡ ♥ ✿ ❀ ☾ ☽ ♪ ♫ ♔ ❄ • · ▸ ➜ ┊ ┃ 「 」 『 』 【 】 ꒰ ꒱ ୨ ୧ ˚₊‧ ‧₊˚ ⊹ ࣪˖ 𓂃'], ['구분선', '━━━━━━━━━━ ┈┈┈┈┈┈┈┈ ─────────── ✦─────✧─────✦ ⋆｡°✩━━━✩°｡⋆ ୨୧┈┈┈┈୨୧ ꒷꒦꒷꒦꒷꒦꒷ ▰▱▰▱▰▱▰▱']];
  function emojiPop(anchor, cb, syms) {
    const grp = ([t, l], c) => '<h4>' + t + '</h4><div class="' + (c || '') + '">' + l.split(' ').map(e => '<button type="button" data-e="' + esc(e) + '">' + esc(e) + '</button>').join('') + '</div>';
    const p = pop(anchor, (S.emojis.length ? '<h4>우리 서버 이모지</h4><div>' + S.emojis.map(e => '<button type="button" title="' + esc(e.name) + '" data-e="<' + (e.animated ? 'a' : '') + ':' + esc(e.name) + ':' + e.id + '>"><img src="https://cdn.discordapp.com/emojis/' + e.id + '.png?size=48" alt="' + esc(e.name) + '" loading="lazy"></button>').join('') + '</div>' : '') + EMOJI.map(x => grp(x)).join('') + (syms ? SYMS.map(x => grp(x, 'wide')).join('') : '<h4>직접 넣기</h4><div class="ms2-row"><input id="ms2_eown" placeholder="이모지 하나"><button type="button" class="small primary" id="ms2_eok">넣기</button></div><button type="button" class="small" data-e="">이모지 빼기</button>'));
    for (const b of p.querySelectorAll('[data-e]')) b.onclick = () => { closePop(); cb(b.dataset.e); }; const ok = p.querySelector('#ms2_eok'); if (ok) ok.onclick = () => { const v = p.querySelector('#ms2_eown').value.trim(); closePop(); if (v) cb(v); };
  }
  function mentionPop(anchor) {
    const p = pop(anchor, '<input id="ms2_mq" placeholder="채널이나 역할 이름" aria-label="찾기"><div class="lst"></div>'), draw = () => { const q = p.querySelector('input').value.trim().toLowerCase(), h = n => !q || n.toLowerCase().includes(q); p.querySelector('.lst').innerHTML = G.channels.filter(c => h(c.name)).slice(0, 40).map(c => '<button type="button" data-e="<#' + c.id + '>"># ' + esc(c.name) + '</button>').join('') + G.roles.filter(r => r.id !== G.id && h(r.name)).slice(0, 40).map(r => '<button type="button" data-e="<@&' + r.id + '>">@ ' + esc(r.name) + '</button>').join('') || '<div class="empty">찾은 것이 없어요.</div>'; for (const b of p.querySelectorAll('[data-e]')) b.onclick = () => { closePop(); insert(b.dataset.e); }; };
    p.querySelector('input').oninput = draw; draw(); p.querySelector('input').focus();
  }
  async function upload(file) {
    if (!file) return; toast('그림을 올리고 있어요.');
    const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(Error('그림 파일을 읽지 못했어요.')); r.readAsDataURL(file); });
    const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(Error('PNG나 JPG 그림만 올릴 수 있어요.')); i.src = url; });
    let side = 1600, data = '';
    for (const q of [null, .9, .8, .7, .6]) {
      const k = Math.min(1, side / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k)); const x = c.getContext('2d');
      if (q !== null) { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.drawImage(im, 0, 0, c.width, c.height);
      data = q === null ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', q); if (data.length * .75 < S.cat.limits.imageBytes) break; if (q !== null) side *= .8;
    }
    const r = await big('mtpl.image.upload', { data }); S.cards.set(r.id, data); if (!S.images.includes(r.id)) S.images.unshift(r.id); change(() => { D().imageId = r.id; }, { draw: true }); toast('그림을 올렸어요.');
  }

  // ── 올리기 ──
  const payload = list => ({ theme: S.theme, kind: S.kind || undefined, items: list.map(id => ({ id, channelId: S.items[id].channelId, design: S.items[id].design, editId: S.items[id].editId || undefined })) });
  /** 직접 고른 채널을 기억해요. '새 채널 만들기'를 직접 골랐으면 다시 묻지 않아요. */
  const pickChannel = (id, v) => { S.items[id].channelId = v; S.made[v === 'new' ? 'add' : 'delete'](id); };
  /** 올릴 채널이 없을 때 새로 만들지 물어봐요. 답을 정하면 이어서 올리기 전 확인으로 가요. */
  function askChannels(list, need, blocked) {
    const one = need.length === 1, opts = m => '<option value="new"' + (blocked ? ' disabled' : ' selected') + '>새로 만들기 (#' + esc(m.name) + ')</option>' + (blocked ? '<option value="" selected>채널 선택</option>' : '') + G.channels.map(c => '<option value="' + c.id + '"># ' + esc(c.name) + '</option>').join('');
    modal('<h2>채널이 없어요. 새로 만들까요?</h2><p class="muted">' + (one ? '이 글을' : '아래 글 ' + need.length + '개를') + ' 올릴 채널을 찾지 못했어요. 있는 채널을 골라도 돼요.</p>' + (blocked ? '<div class="ms2-er">' + esc(blocked) + '</div>' : '') + '<div class="ms2-ck">'
      + need.map(m => '<div class="warn"><span aria-hidden="true">' + info(m.id).emoji + '</span><div><b>' + esc(info(m.id).label) + '</b><div class="muted">' + (m.deleted ? '쓰던 채널이 지워졌어요' : '알맞은 채널이 없어요') + '</div><select data-ask="' + m.id + '" aria-label="' + esc(info(m.id).label) + ' 채널" style="margin-top:8px;width:100%">' + opts(m) + '</select></div></div>').join('')
      + '</div><div class="row ms2-mr"><button type="button" class="fit" onclick="closeModal()">취소</button><button type="button" class="primary fit" id="ms2_ask"></button></div>');
    const sel = [...document.querySelectorAll('[data-ask]')], y = $('ms2_ask');
    const label = () => { const n = sel.filter(s => s.value === 'new').length; y.disabled = sel.some(s => !s.value); y.textContent = !n ? '고른 채널에 올리기' : n < sel.length ? '이대로 하기' : one ? '새로 만들기' : n + '개 새로 만들기'; };
    for (const s of sel) s.onchange = label; label();
    y.onclick = () => { change(() => { for (const s of sel) { pickChannel(s.dataset.ask, s.value); S.items[s.dataset.ask].editId = ''; } }, { touch: false, draw: true }); apply(list); };
  }
  async function apply(list) {
    if (!list.length) return; modal('<h2>확인하고 있어요</h2><div class="sk sk-line"></div><div class="sk sk-line"></div>');
    let rows; try {
      const ch = await big('mtpl.channels.info', payload(list)), need = ch.missing.filter(m => S.items[m.id].editId || S.items[m.id].channelId !== 'new' || !S.made.has(m.id));
      if (need.length) { askChannels(list, need, ch.blocked); return; }
      rows = await big('mtpl.check.info', payload(list));
    } catch (e) { closeModal(); toast(e.message, 1); return; }
    const bad = rows.some(r => r.level === 'bad'), made = list.filter(i => i !== 'dm' && !S.items[i].editId && S.items[i].channelId === 'new');
    modal('<h2>' + (bad ? '먼저 고칠 것이 있어요' : list.length > 1 ? list.length + '개를 올릴까요?' : eul(info(list[0]).label) + ' 올릴까요?') + '</h2><div class="ms2-ck">' + list.map(id => { const rs = rows.filter(r => r.id === id && r.level !== 'ok'); return '<div class="' + (rs.some(r => r.level === 'bad') ? 'bad' : rs.length ? 'warn' : 'ok') + '"><span aria-hidden="true">' + info(id).emoji + '</span><div><b>' + esc(info(id).label) + '</b><div class="muted">' + esc(place(id)) + (S.items[id].editId ? ' · 올린 글을 고쳐요' : isAuto(id) ? ' · 앞으로 알아서 보내요' : ' · 새 글을 올려요') + '</div>' + rs.map(r => '<p>' + esc(r.text) + '</p>').join('') + '</div>' + (rs.some(r => r.level === 'bad') ? '<button type="button" class="small" data-fix="' + id + '">고치러 가기</button>' : '') + '</div>'; }).join('') + '</div>'
      + (made.length ? '<p class="muted">채널 ' + made.length + '개를 새로 만들어요: ' + esc(made.map(i => '#' + info(i).newChannel).join(', ')) + '</p>' : '') + (bad ? '' : '<p class="muted">올린 뒤에도 지금 쓰는 글에서 되돌릴 수 있어요.</p>') + '<div class="row ms2-mr"><button type="button" class="fit" onclick="closeModal()">취소</button>' + (bad ? '' : '<button type="button" class="primary fit" id="ms2_yes">올리기</button>') + '</div>');
    for (const b of document.querySelectorAll('[data-fix]')) b.onclick = () => { closeModal(); S.view = 'edit'; S.wiz = null; S.item = b.dataset.fix; drawAll(); };
    const y = $('ms2_yes'); if (y) y.onclick = async () => {
      y.disabled = true; y.textContent = '올리는 중';
      try {
        const old = new Set(S.use.posts.map(p => p.messageId)), r = await big('mtpl.apply', payload(list)); S.use = r.use;
        for (const id of list) { const n = S.use.posts.find(p => p.item === id && !old.has(p.messageId)); if (n && id !== 'notice') S.items[id].editId = n.messageId; const a = curAuto(id); if (a?.channelId) S.items[id].channelId = a.channelId; else if (n) S.items[id].channelId = n.channelId; }
        S.wiz = null; if (S.view === 'wiz') S.view = 'use'; if (typeof confetti === 'function') confetti(y);
        modal('<h2>' + (r.done.length ? '올렸어요' : '올리지 못했어요') + '</h2><div class="ms2-ck">' + r.done.map(x => '<div class="ok"><div>' + esc(x.text) + '</div>' + (x.url ? '<a class="ms2-a" href="' + esc(x.url) + '" target="_blank" rel="noopener">디스코드에서 보기</a>' : '') + '</div>').join('') + r.warnings.map(w => '<div class="warn"><div>' + esc(w) + '</div></div>').join('') + '</div><div class="row ms2-mr"><button type="button" class="primary fit" onclick="closeModal()">확인</button></div>');
        saveDraft(); await reload(); refresh();
      } catch (e) { closeModal(); toast(e.message, 1); }
    };
  }

  // ── 지금 쓰는 글 ──
  function useHtml() {
    const row = (i, x, btns) => '<div class="ms2-us"><i class="dot" style="background:' + esc(x.design?.color || 'var(--line)') + '"></i><span class="ms2-ue" aria-hidden="true">' + i.emoji + '</span><div class="grow"><b>' + esc(i.label) + '</b><div class="muted">' + esc(x.title || '제목 없음') + '</div><div class="muted">' + (i.id === 'dm' ? '새 멤버의 개인 메시지' : esc(x.channelId ? chName(x.channelId) : '')) + (x.at ? ' · ' + esc(kst(x.at)) : '') + (x.by ? ' · ' + esc(nameOf(x.by)) : '') + '</div></div>' + btns + '</div>';
    const autos = S.use.auto.filter(a => a.design), h = S.history;
    return '<div class="card"><h2>봇이 알아서 보내는 글</h2>' + (autos.map(a => row(info(a.id), a, '<label class="sw" title="' + (a.on ? '끄기' : '켜기') + '"><input type="checkbox" data-auto="' + a.id + '"' + (a.on ? ' checked' : '') + ' aria-label="' + esc(info(a.id).label) + ' 켜기"><i></i></label><button type="button" class="small" data-act="editAuto" data-v="' + a.id + '">고치기</button>')).join('') || '<div class="empty">아직 없어요. 글 고치기에서 환영 메시지를 골라 적용해 보세요.</div>') + '</div>'
      + '<div class="card"><h2>채널에 올린 글</h2>' + (S.use.posts.map(p => row(info(p.item), p, '<a class="ms2-a" href="' + esc(p.url) + '" target="_blank" rel="noopener">보기</a><button type="button" class="small" data-act="editPost" data-v="' + p.messageId + '">고치기</button><button type="button" class="small danger" data-act="delPost" data-v="' + p.messageId + '">지우기</button>')).join('') || '<div class="empty">아직 올린 글이 없어요.</div>') + '</div>'
      + '<div class="card"><h2>올린 기록</h2>' + (h.map((x, n) => '<div class="ms2-us"><div class="grow"><b>' + esc(kst(x.at)) + '</b><div class="muted">' + esc(x.theme) + ' · ' + esc(x.items.map(i => info(i)?.label).filter(Boolean).join(', ')) + (x.by ? ' · ' + esc(nameOf(x.by)) : '') + '</div></div>' + (n ? '' : '<button type="button" class="small" data-act="undoApply">이 작업 되돌리기</button>') + '</div>').join('') || '<div class="empty">아직 기록이 없어요.</div>') + '</div>';
  }
  function openDesign(id, x, extra = {}) { change(() => { S.item = id; Object.assign(S.items[id], { design: { ...D0(id), ...clone(x.design) }, touched: true, on: true, ...extra }); }, { touch: false }); S.view = 'edit'; S.tab = id === 'roles' ? 'roles' : 'text'; S.variant = 0; delete S.prev[id]; drawAll(); }
  const D0 = id => S.items[id].design;

  // ── 내 템플릿 ──
  function savedHtml() {
    return '<div class="card"><h2>지금 고친 글 저장하기</h2><p class="muted">체크한 글 ' + onIds().length + '개와 나머지 내용까지 함께 저장해요. 같은 이름이면 새 내용으로 바뀌어요.</p><div class="ms2-row"><input id="ms2_name" maxlength="40" placeholder="예: 봄 이벤트용" aria-label="템플릿 이름"><button type="button" class="primary" data-act="saveTpl">저장</button></div></div>'
      + '<div class="card"><h2>내 템플릿 ' + S.saved.length + '/20</h2>' + (S.saved.map(t => '<div class="ms2-us"><i class="dot" style="background:' + esc(t.color) + '"></i><div class="grow"><b>' + esc(t.name) + '</b><div class="muted">' + esc(t.themeLabel) + ' · ' + esc(kst(t.at)) + (t.by ? ' · ' + esc(nameOf(t.by)) : '') + '</div></div><button type="button" class="small primary" data-act="loadTpl" data-v="' + t.id + '">불러오기</button><button type="button" class="small" data-act="shareTpl" data-v="' + t.id + '">공유 코드</button><button type="button" class="small" data-act="nameTpl" data-v="' + t.id + '">이름 바꾸기</button><button type="button" class="small danger" data-act="delTpl" data-v="' + t.id + '">지우기</button></div>').join('') || '<div class="empty">아직 저장한 템플릿이 없어요. 마음에 드는 모양을 만들면 위에서 이름을 적고 저장해 주세요.</div>') + '</div>'
      + '<div class="card"><h2>공유 코드로 가져오기</h2><p class="muted">다른 서버에서 받은 코드를 붙여 넣으면 내 템플릿에 들어와요.</p><textarea id="ms2_code" rows="3" placeholder="MT1. 으로 시작하는 코드" aria-label="공유 코드"></textarea><button type="button" class="primary" data-act="importTpl" style="margin-top:10px">가져오기</button></div>';
  }

  // ── 처음 시작하기 ──
  function startWizard() { S.view = 'wiz'; S.wiz = { step: 1, kind: S.kind, theme: S.theme, pvs: [] }; }
  const WS = ['서버 종류', '분위기', '올릴 글', '확인'];
  function wizHtml() {
    const w = S.wiz, k = S.cat.kinds.find(x => x.id === w.kind); let b = '', next = '';
    if (w.step === 1) b = '<h2>어떤 서버인가요?</h2><p class="muted">고르면 규칙과 안내 글을 서버에 맞게 채워 드려요. 글은 나중에 모두 바꿀 수 있어요.</p><div class="ms2-kinds">' + S.cat.kinds.map(x => '<button type="button" data-act="wKind" data-v="' + x.id + '" class="' + (x.id === w.kind ? 'on' : '') + '"><span aria-hidden="true">' + x.emoji + '</span><b>' + esc(x.label) + '</b><small>' + esc(x.description) + '</small></button>').join('') + '</div>';
    if (w.step === 2) b = '<h2>어떤 분위기가 좋아요?</h2><p class="muted">색, 장식, 말투가 함께 바뀌어요.</p>' + themeGroups(w.theme, k?.themes || []);
    if (w.step === 3) { b = '<h2>무엇을 올릴까요?</h2><p class="muted">필요한 것만 체크해 주세요. 채널은 이름을 보고 미리 골라 뒀어요.</p><div class="ms2-wi">' + S.cat.items.map(i => { const x = S.items[i.id]; return '<div class="' + (x.on ? 'on' : '') + '"><label class="check"><input type="checkbox" data-on="' + i.id + '"' + (x.on ? ' checked' : '') + '><span aria-hidden="true">' + i.emoji + '</span><span><b>' + esc(i.label) + '</b><small>' + esc(i.hint) + '</small></span></label>' + (i.id === 'dm' ? '' : x.editId ? '<span class="muted">' + esc(place(i.id)) + '에 올린 글을 고쳐요</span>' : '<select data-wch="' + i.id + '" aria-label="' + esc(i.label) + ' 채널">' + chanOpts(i.id, x.channelId) + '</select>') + '</div>'; }).join('') + '</div>'; next = '<button type="button" class="primary" data-act="wNext"' + (onIds().length ? '' : ' disabled') + '>다음</button>'; }
    if (w.step === 4) { b = '<h2>이렇게 올라가요</h2><p class="muted">마음에 들면 바로 올리고, 글을 바꾸고 싶으면 고치기로 가 주세요.</p><div class="ms2-wp">' + onIds().map(id => '<figure><figcaption><b>' + info(id).emoji + ' ' + esc(info(id).label) + '</b><button type="button" class="small" data-act="wEdit" data-v="' + id + '">이 글 고치기</button></figcaption><div data-pv="' + id + '">' + frame(id) + '</div></figure>').join('') + '</div>'; next = '<button type="button" data-act="wEdit" data-v="' + onIds()[0] + '">글 더 고치기</button><button type="button" class="primary" data-act="wApply">' + onIds().length + '개 올리기</button>'; }
    return '<div class="card ms2-wz"><ol class="ms2-wn">' + WS.map((t, n) => '<li class="' + (n + 1 === w.step ? 'on' : n + 1 < w.step ? 'did' : '') + '"' + (n + 1 === w.step ? ' aria-current="step"' : '') + '>' + t + '</li>').join('') + '</ol>' + b + '<div class="ms2-wf"><button type="button" data-act="wQuit">' + (w.step === 1 ? '건너뛰고 직접 고치기' : '그만두고 직접 고치기') + '</button><span class="grow"></span>' + (w.step > 1 ? '<button type="button" data-act="wBack">이전</button>' : '') + next + '</div></div>';
  }
  async function wizPreviews() { const list = onIds(), w = S.wiz; S.prev = {}; for (const id of list) { if (S.wiz !== w || S.view !== 'wiz' || !here()) return; try { S.prev[id] = await call('mtpl.preview.info', { item: id, theme: S.theme, design: S.items[id].design }); drawPreview(); picture(id); } catch (e) { S.err[id] = e.message; } } }
  const wGo = n => { S.wiz.step = n; drawAll(); $('ms2').scrollIntoView({ block: 'start' }); if (n === 4) wizPreviews(); };

  // ── 누르기 ──
  const NEWROLE = () => ({ emoji: '', name: '', desc: '', color: '', roleId: '' });
  const A = {
    view: b => { S.view = b.dataset.v; drawAll(); }, theme: themeModal, undo: () => travel(S.undo, S.redo), redo: () => travel(S.redo, S.undo),
    wiz: () => { startWizard(); drawAll(); }, side: b => { S.side = b.dataset.v; drawAll(); }, item: b => { S.item = b.dataset.v; S.variant = 0; S.lastKey = ''; if (S.item !== 'roles' && S.tab === 'roles') S.tab = 'text'; drawAll(); preview(1); }, tab: b => { S.tab = b.dataset.v; drawEdit(); },
    dc: () => { S.dc = S.dc === 'dark' ? 'light' : 'dark'; drawPreview(); }, phone: () => { S.phone = !S.phone; drawPreview(); }, variant: () => { S.variant++; preview(1); },
    up: b => move(b, -1), down: b => move(b, 1), del: b => change(() => { D()[b.dataset.k].splice(+b.dataset.n, 1); }, { draw: true }),
    addLine: () => addTo('lines', ''), addVariant: () => addTo('variants', ''), addField: () => addTo('fields', { name: '', value: '', inline: false }), addButton: () => addTo('buttons', { label: '', emoji: '', type: 'channel', value: '' }), addRole: () => addTo('roles', NEWROLE()),
    emoji: b => emojiPop(b, insert, true), mention: mentionPop, pickEmoji: b => emojiPop(b, e => change(() => set(b.dataset.k, e), { draw: true })), addReact: b => emojiPop(b, e => { if (e && !D().reactions.includes(e)) change(() => { D().reactions.push(e); }, { draw: true }); }),
    reset: async () => { if (!confirm(eul(info(S.item).label) + ' 테마의 처음 글로 되돌릴까요? 고친 내용은 되돌리기 버튼으로 다시 살릴 수 있어요.')) return; const b = await fetchDesigns(S.theme, S.kind); change(() => { it().design = b[S.item]; it().touched = false; }, { touch: false, draw: true }); },
    lookAll: () => { const d = D(); change(() => { for (const id of ids()) if (id !== S.item) for (const k of LOOK) if (k !== 'roleLine') S.items[id].design[k] = d[k]; }, { touch: false, draw: true }); toast('모든 글의 색과 장식을 맞췄어요.'); },
    roleSet: async b => { const s = S.cat.roleSets.find(x => x.id === b.dataset.v), old = D().roles; if (old.length && !confirm('지금 역할 목록을 ' + s.label + ' 묶음으로 바꿀까요?')) return; const n = (await fetchDesigns(S.theme, S.kind, s.id)).roles, wasEdit = !!it().editId; change(() => { Object.assign(D(), { roles: n.roles, single: n.single, panel: n.panel, title: n.title, card: { ...D().card, title: n.card.title } }); it().editId = ''; }, { draw: true }); if (wasEdit) toast('다른 묶음이라 새 글로 올릴게요. 올린 글을 바꾸려면 위에서 골라 주세요.'); },
    imgDel: async b => { if (!confirm('이 그림을 지울까요?')) return; await call('mtpl.image.delete', { id: b.dataset.v }); S.images = S.images.filter(x => x !== b.dataset.v); if (D().imageId === b.dataset.v) change(() => { D().imageId = ''; }, { draw: true }); else drawEdit(); },
    autoToggle: b => toggle(S.item, !!b.dataset.v), test: async b => { b.disabled = true; try { await call('mtpl.test', { item: S.item, theme: S.theme, design: D() }); toast('내 디스코드 DM으로 보냈어요.'); } finally { b.disabled = false; } },
    applyOne: () => apply([S.item]), applyAll: () => apply(onIds()),
    editAuto: b => { const a = curAuto(b.dataset.v); openDesign(a.id, a, a.channelId ? { channelId: a.channelId } : {}); }, editPost: b => { const p = S.use.posts.find(x => x.messageId === b.dataset.v); openDesign(p.item, p, { editId: p.messageId }); },
    delPost: async b => { if (!confirm('이 글을 디스코드에서 지울까요? 지운 글은 되돌릴 수 없어요.')) return; await call('mtpl.post.remove', { messageId: b.dataset.v }); toast('글을 지웠어요.'); await refresh(); },
    undoApply: async () => { const l = S.history[0]; if (!confirm(kst(l.at) + '에 올린 것을 되돌릴까요?\n올린 글과 새로 만든 역할, 빈 채널은 지우고 설정과 고친 글은 전으로 돌려요.')) return; const r = await call('mtpl.undo'); modal('<h2>되돌렸어요</h2><div class="ms2-ck">' + r.done.map(x => '<div class="ok"><div>' + esc(x) + '</div></div>').join('') + r.warnings.map(x => '<div class="warn"><div>' + esc(x) + '</div></div>').join('') + '</div><div class="row ms2-mr"><button type="button" class="primary fit" onclick="closeModal()">확인</button></div>'); await reload(); await refresh(); },
    saveTpl: async () => { const name = val('ms2_name').trim(); if (!name) { toast('템플릿 이름을 적어 주세요.', 1); $('ms2_name').focus(); return; } await big('mtpl.save', { name, theme: S.theme, kind: S.kind, items: Object.fromEntries(ids().map(i => [i, { on: S.items[i].on, design: S.items[i].design }])) }); toast(name + ' 템플릿으로 저장했어요.'); await refresh(); },
    loadTpl: async b => { const t = await call('mtpl.saved.load.info', { id: b.dataset.v }); change(() => { S.theme = t.theme; S.kind = t.kind || ''; for (const id of ids()) if (t.items[id]) Object.assign(S.items[id], { design: { ...D0(id), ...t.items[id] }, touched: true, on: t.on.includes(id) }); }, { touch: false }); S.prev = {}; S.view = 'edit'; if (!S.items[S.item].on) S.item = onIds()[0] || S.item; drawAll(); preview(1); toast(t.name + ' 템플릿을 불러왔어요. 올리기 전까지 디스코드는 바뀌지 않아요.'); },
    shareTpl: async b => { const r = await call('mtpl.export.info', { id: b.dataset.v }); modal('<h2>공유 코드</h2><p class="muted">다른 서버의 관리 템플릿 → 내 템플릿 → 공유 코드로 가져오기에 붙여 넣어 주세요. 채널, 역할, 직접 올린 그림은 담기지 않아요.</p><textarea readonly rows="6" id="ms2_out">' + esc(r.code) + '</textarea><div class="row ms2-mr"><button type="button" class="fit" onclick="closeModal()">닫기</button><button type="button" class="primary fit" id="ms2_cp">코드 복사</button></div>'); $('ms2_cp').onclick = () => gdCopy(r.code, '공유 코드를 복사했어요.'); },
    nameTpl: b => { const t = S.saved.find(x => x.id === b.dataset.v); modal('<h2>이름 바꾸기</h2><input id="ms2_nn" maxlength="40" value="' + esc(t.name) + '" aria-label="새 이름"><div class="row ms2-mr"><button type="button" class="fit" onclick="closeModal()">취소</button><button type="button" class="primary fit" id="ms2_nk">바꾸기</button></div>'); $('ms2_nk').onclick = async () => { try { await call('mtpl.saved.rename', { id: t.id, name: val('ms2_nn') }); closeModal(); toast('이름을 바꿨어요.'); await refresh(); } catch (e) { toast(e.message, 1); } }; },
    delTpl: async b => { const t = S.saved.find(x => x.id === b.dataset.v); if (!confirm(t.name + ' 템플릿을 지울까요? 디스코드에 올린 글은 그대로 있어요.')) return; await call('mtpl.saved.delete', { id: t.id }); toast('템플릿을 지웠어요.'); await refresh(); },
    importTpl: async () => { const r = await big('mtpl.import', { code: val('ms2_code') }); toast(r.name + ' 템플릿을 가져왔어요. 불러오기를 누르면 고칠 수 있어요.'); await refresh(); },
    wKind: b => { const k = S.cat.kinds.find(x => x.id === b.dataset.v); Object.assign(S.wiz, { kind: k.id, theme: k.theme }); wGo(2); }, wBack: () => wGo(S.wiz.step - 1), wNext: () => wGo(S.wiz.step + 1), wQuit: () => { S.view = 'edit'; S.wiz = null; drawAll(); },
    wEdit: b => { S.view = 'edit'; S.wiz = null; S.item = b.dataset.v || 'welcome'; drawAll(); preview(1); }, wApply: () => apply(onIds()),
  };
  const move = (b, n) => change(() => { const l = D()[b.dataset.k], i = +b.dataset.n;[l[i], l[i + n]] = [l[i + n], l[i]]; }, { draw: true });
  function addTo(k, v) { change(() => { D()[k].push(v); }, { draw: true }); const p = '[data-k^="' + k + '.' + (D()[k].length - 1) + '"]'; document.querySelector('#ms2_edit input' + p + ',#ms2_edit textarea' + p)?.focus(); }
  async function toggle(id, on) { await call('mtpl.auto.toggle', { item: id, on }); toast(eul(info(id).label) + (on ? ' 다시 보내요.' : ' 껐어요. 내용은 그대로 남아 있어요.')); await reload(); await refresh(); }
  const safe = async (fn, ...a) => { try { await fn(...a); } catch (e) { toast(e.message, 1); if (S.view === 'use') drawAll(); } };

  async function onClick(e) {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.wrap) return wrap(b.dataset.wrap); if (b.dataset.line) return linePre(b.dataset.line); if (b.dataset.ins) return insert(b.dataset.ins);
    if (b.dataset.pick) { const k = b.dataset.pick; return change(() => { set(k, b.dataset.v); if (k === 'image' && b.dataset.v === 'upload' && !D().imageId) D().imageId = S.images[0] || ''; }, { touch: !LOOK.includes(k) && k !== 'card.bg', draw: true }); }
    if (S.view === 'wiz' && b.dataset.th) { S.wiz.theme = b.dataset.th; return safe(async () => { await setTheme(S.wiz.theme, S.wiz.kind); const k = S.cat.kinds.find(x => x.id === S.wiz.kind); if (k) for (const id of ids()) S.items[id].on = k.items.includes(id); if (!S.items.roles.touched) S.items.roles.editId = ''; wGo(3); }); }
    if (b.dataset.act && A[b.dataset.act]) safe(A[b.dataset.act], b);
  }
  function onInput(e) {
    const t = e.target, k = t.dataset.k; if (!k) return; const v = t.type === 'checkbox' ? t.checked : t.type === 'color' ? t.value.toUpperCase() : t.value;
    if (t.tagName === 'TEXTAREA') grow(t); const n = t.closest('.ms2-f')?.querySelector('.ms2-n'); if (n) { const c = len(v), m = +t.dataset.max; n.textContent = c + '/' + m; n.classList.toggle('over', c > m); }
    if (get(k) === v) return; change(() => set(k, v), { key: S.item + k, touch: !LOOK.includes(k) });
  }
  function onChange(e) {
    const t = e.target, d = t.dataset;
    if (d.on) { change(() => { S.items[d.on].on = t.checked; }, { touch: false }); if (S.view === 'wiz') drawAll(); else drawBar(); return; }
    if (d.auto) return safe(toggle, d.auto, t.checked); if (d.wch) { change(() => { pickChannel(d.wch, t.value); }, { touch: false }); return; }
    if (d.act === 'channel') return change(() => { pickChannel(S.item, t.value); }, { touch: false, draw: true }); if (d.act === 'editId') return change(() => { it().editId = t.value; if (t.value) { const p = S.use.posts.find(x => x.messageId === t.value); it().design = { ...D(), ...clone(p.design) }; it().touched = true; } }, { touch: false, draw: true });
    if (d.act === 'words' && t.value) return safe(async () => { const b = (await fetchDesigns(t.value, S.kind))[S.item]; change(() => { Object.assign(D(), { title: b.title, body: b.body, footer: b.footer }); }, { draw: true }); toast('제목과 내용을 가져왔어요.'); });
    if (d.role !== undefined) return change(() => { const r = D().roles[+d.role], g = G.roles.find(x => x.id === t.value); r.roleId = t.value; if (g) r.name = g.name; }, { draw: true });
    if (d.btype !== undefined) return change(() => { Object.assign(D().buttons[+d.btype], { type: t.value, value: '' }); }, { draw: true });
    if (t.id === 'ms2_file') return safe(upload, t.files[0]);
  }
  function onKey(e) { const n = e.target.dataset?.ln; if (n === undefined || e.key !== 'Enter' || e.isComposing) return; e.preventDefault(); if (D().lines.length >= S.cat.limits.lines) return; change(() => { D().lines.splice(+n + 1, 0, ''); }, { draw: true }); document.querySelector('[data-ln="' + (+n + 1) + '"]')?.focus(); }
  function onPaste(e) { const n = e.target.dataset?.ln; if (n === undefined) return; const l = (e.clipboardData?.getData('text') || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean); if (l.length < 2) return; e.preventDefault(); change(() => { const a = D().lines, i = +n; a.splice(a[i] ? i + 1 : i, a[i] ? 0 : 1, ...l); a.length = Math.min(a.length, S.cat.limits.lines); }, { draw: true }); }

  VIEWS.mtemplates = () => '<div class="intro"><h1>관리 템플릿</h1></div><div id="ms2"><div class="ms2-top" id="ms2_top"></div><div id="ms2_main"><div class="card"><div class="sk sk-h"></div><div class="sk sk-p"></div><div class="sk sk-line"></div><div class="sk sk-line"></div></div></div><div class="ms2-bar" id="ms2_bar" hidden></div></div>';
  // 따라 하기를 누르면 짚을 곳이 보이게 글 고치기 화면으로 가요
  VIEWS.mtemplates.tour = () => { if (S.cat && S.view !== 'edit') { S.view = 'edit'; S.wiz = null; drawAll(); preview(1); } };
  VIEWS.mtemplates.after = () => {
    const r = $('ms2'); r.addEventListener('click', onClick); r.addEventListener('input', onInput); r.addEventListener('change', onChange); r.addEventListener('keydown', onKey); r.addEventListener('paste', onPaste);
    // 글 도구를 눌러도 적던 칸의 커서가 남아 있게 해요.
    r.addEventListener('pointerdown', e => { if (e.target.closest('.ms2-tools button,.ms2-vars button')) e.preventDefault(); }); r.addEventListener('mousedown', e => { if (e.target.closest('.ms2-tools button,.ms2-vars button')) e.preventDefault(); });
    r.addEventListener('focusin', e => { if (e.target.dataset.k && e.target.matches('textarea,input:not([type=color]):not([type=checkbox])')) S.field = e.target; });
    // 고친 내용은 S에 따로 있어서, 서버가 바뀌어 화면을 다시 그려도 지워지지 않아요.
    for (const ev of ['click', 'input', 'change']) r.addEventListener(ev, () => { if (typeof lvTouched !== 'undefined') lvTouched = false; });
    if (S.gid === guildId && S.cat) { drawAll(); return; }
    load().then(drawAll).catch(e => { $('ms2_main').innerHTML = '<div class="card"><p>' + esc(e.message) + '</p><button type="button" class="primary" onclick="reload(1)">다시 불러오기</button></div>'; });
  };
})();
