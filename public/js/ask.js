'use strict';
// 대시보드 틀(12-31 "디스코드처럼"): 맨 왼쪽 줄에서 봇을 바꾸고, 옆 목록에 모든 메뉴가 펼쳐져 있어서 한 번만 누르면 설정이 열려요.
// 예전에는 질문 묶음을 누른 다음 한 번 더 눌러야 해서 어렵다는 의견이 많았어요. 화면에는 질문 문구를 쓰지 않아요.
// admin.html의 전역 함수(render, go, api, act 등)를 함께 쓰고, admin.html이 그린 틀과 카드를 받아서 메뉴와 머리말만 바꿔요.
//
// 새 화면을 넣을 때
//  1. 예전처럼 admin.html(또는 나눠 둔 파일)에 PAGES, VIEWS, PAGE_INFO를 넣어요.
//  2. 아래 GROUPS에서 어울리는 묶음에 [화면 id, 찾는 말]을 한 줄 더해요. 찾는 말은 메뉴 찾기에서만 쓰고 화면에는 안 보여요. 안 적어도 PAGES에서 바로 앞에 있는 화면과 같은 묶음에 저절로 들어가요.
//  3. 바로 바꿀 설정은 QUICK에, 지금 상태 문장은 SAY에 적어요. QUICK이 있으면 화면 맨 위에 스위치로, 없으면 SAY 문장이 보여요.
(() => {
  const R = document.documentElement;
  const IMG = '?v=1';
  const narrow = matchMedia('(max-width:900px)');

  // ── 메뉴 표 ── [묶음 id, 봇, 묶음 이름, 찾는 말, [[화면 id, 찾는 말], …]]. 화면 이름은 PAGES에서 가져와요.
  const GROUPS = [
    ['q-now', 'member', '홈', '지금 뭐 하고 있어?', [['overview', '지금 누가 말하고 있어?'], ['updates', '새로 생긴 기능은 뭐야?'], ['guide', '어떻게 쓰는 거야?'], ['votemember', '추천하면 뭐가 좋아?']]],
    ['q-read', 'member', 'TTS 설정', '글은 어떻게 읽어?', [['mytts', '내 글은 어떻게 읽어?'], ['voices', '어떤 목소리가 있어?'], ['tts', '어느 채널을 읽어?'], ['ttsread', '어디까지 읽어?'], ['profanity', '욕도 읽어?']]],
    ['q-voice', 'member', '음성채널', '음성방은 누가 만들어?', [['myvoice', '내 방은 어떻게 바꿔?'], ['voiceplay', '들어갈 때 인사말도 읽어 줘? 효과음 쇠파이프 쿠웅 승리 목소리 즐겨찾기 저장'], ['activity', '누가 가장 오래 있었어?'], ['tempvoice', '새 방은 어떻게 생겨?']]],
    ['q-level', 'member', '레벨·랭킹', '레벨은 어떻게 올라?', [['levels', '몇 점씩 올라?'], ['ranking', '지금 1등은 누구야?'], ['missions', '이번 주에 할 일은 뭐야?'], ['badges', '뱃지는 몇 개 모았어?'], ['profile', '내 카드는 어떻게 생겼어?']]],
    ['q-play', 'member', '게임·이벤트', '뭐 하고 놀 수 있어?', [['recruit', '같이 할 사람 있어?'], ['tiers', '다들 티어가 뭐야?'], ['games', '혼자서도 할 수 있어?'], ['chatplay', '채팅으로 뭐 하고 놀아? 이모지 퀴즈 타자 대결 이어 쓰기 소설 대화 주제'], ['polls', '지금 하는 투표 있어?'], ['giveaways', '추첨도 해?'], ['quiz', '퀴즈는 어디서 해?'], ['formats', '메시지도 예쁘게 꾸밀 수 있어?']]],
    ['q-point', 'member', '포인트', '포인트는 어디에 써?', [['points', '어떻게 모아?'], ['shop', '뭘 살 수 있어?'], ['together', '다 같이 모으면 선물도 줘? 공동 목표 게이지 출석 달력 깜짝 상자 저금통 이자 경매']]],
    ['q-pet', 'member', '펫 키우기', '펫은 잘 지내?', [['pet', '내 펫은 뭐 하고 있어?']]],
    ['q-friend', 'member', '친구·생일', '누구랑 친해?', [['friends', '내 친구는 누구야?'], ['birthdays', '곧 생일인 사람은?'], ['confess', '말 못 할 고민이 있어'], ['memories', '미래의 나에게 편지를 쓸 수 있어? 타임캡슐 디데이 기념일 명예의 전당 1등 일기 기분 펫 사진첩'], ['hangout', '취미가 비슷한 친구도 찾아 줘? 친구 찾기 같이 볼 영화 드라마 목록 뽑기']]],
    ['q-setup', 'member', '채널 세팅', '채널은 어떻게 준비해?', [['momosetup', '한 번에 만들어 줄 수 있어?'], ['joinpanel', '버튼은 어느 채널에 올려? 참여 패널 생일 고민함 타임캡슐 미니게임 채널 설정']]],
    ['q-day', 'manager', '홈', '오늘 별일 없었어?', [['overview', '내가 할 일이 있어?'], ['home', '지금 몇 명이 있어?'], ['updates', '새로 생긴 기능은 뭐야?'], ['guide', '어떻게 쓰는 거야?'], ['votemanager', '추천하면 뭐가 좋아?']]],
    ['q-join', 'manager', '입장·역할', '누가 들어오고 나가?', [['welcome', '새 멤버는 누가 맞아 줘?'], ['verify', '아무나 들어올 수 있어?'], ['autoroles', '역할은 누가 줘?'], ['reactionroles', '역할을 직접 고를 수 있어?'], ['newcomers', '새 멤버에게 다 같이 인사하기 환영 인사 누가 초대해서 왔어? 규칙 퀴즈 초대 이벤트']]],
    ['q-safe', 'manager', '서버 보호', '말썽이 나면 어떻게 해?', [['moderation', '도배하면 어떻게 돼?'], ['raid', '사람이 몰려오면 어떡해?'], ['reports', '신고는 어디로 와?'], ['autodelete', '오래된 글은 지워 줘?'], ['checkup', '우리 서버는 안전해? 보안 점수'], ['security', '수상한 링크도 막아 줘? 개인정보 전화번호 토큰 가리기'], ['sanctions', '벌은 어떻게 정해? 연습 모드'], ['chrules', '사진만 올리는 채널도 돼? 자동 스레드 댓글']]],
    ['q-member', 'manager', '멤버·권한', '멤버는 어떻게 관리해?', [['members', '경고받은 사람은 누구야?'], ['notes', '적어 둔 메모가 있어?'], ['permissions', '누가 설정을 바꿀 수 있어?'], ['staffroom', '오늘은 누가 맡아? 근무표 할 일']]],
    ['q-help', 'manager', '문의·지원서', '문의는 어디로 와?', [['tickets', '누가 기다리고 있어?'], ['forms', '지원서는 몇 장 왔어?'], ['support', '자주 묻는 말은 대신 답해 줘? 별점 만족도 대화 보관']]],
    ['q-notice', 'manager', '공지·메시지', '공지는 언제 올려?', [['announcements', '다음 공지는 언제야?'], ['messages', '지금 바로 올릴 수 있어?'], ['sticky', '늘 아래에 붙은 글은 뭐야?'], ['updatenotice', '새 기능도 알려 줘?'], ['promo', '서버 홍보는 언제 해? bump 범프 디스보드 이벤트 예약 당첨 발표 제휴 서버 여러 서버 공지']]],
    ['q-log', 'manager', '기록·통계', '무엇을 기록하고 있어?', [['logs', '어떤 일을 적어 둬?'], ['livesync', '설정이 바뀌면 알려 줘?'], ['serverstats', '언제 가장 붐벼?'], ['operations', '이번 주는 어땠어?']]],
    ['q-decor', 'manager', '서버 꾸미기', '서버는 어떻게 꾸며?', [['decor', '채널 이름도 꾸며 줘?'], ['mtemplates', '한 번에 다 꾸밀 수 있어?'], ['backup', '망가지면 되돌릴 수 있어?'], ['tidy', '안 쓰는 채널이나 역할도 있어? 정리 별명 규칙'], ['setups', '다른 서버에도 똑같이 쓸 수 있어? 설정 복사 되돌리기 누가 바꿨어']]],
    ['q-dev', 'dev', '개발자 설정', '봇은 어떻게 움직여?', [['dev', '봇 설정은 어디서 바꿔?'], ['devhealth', '봇은 괜찮아? 서버 몇 개 몇 명 사용량 CPU 램 메모리 점검'], ['devinquiry', '문의는 어디로 와? 디엠 DM 답장'], ['devsafe', '백업은 됐어? 기록 열쇠 막기 차단 악용 이용 제한'], ['devstatus', '상태 멘트는 뭐라고 해?']]],
  ].map(([id, bot, name, q, subs]) => ({ id, bot, name, q, subs: subs.map(([p, sq]) => ({ p, q: sq })) }));
  window.askGroups = GROUPS; // 검사에서 써요

  localStorage.removeItem('askUi'); // 예전 화면과 오가던 때 기억해 둔 값이에요.
  R.classList.add('ask'); showLogin = login;
  {
    // 메뉴가 다 모인 뒤(처음 틀을 그릴 때) 한 번만 새 틀을 씌워요.
    let real = shell, first = true;
    shell = function () { if (first) { first = false; real = install(real); } real(); };
    // 개발자 설정에 디스코드 메시지 모양 카드를 더해요.
    const _d = VIEWS.dev, _a = _d.after;
    VIEWS.dev = () => _d() + '<div class="card" id="ds_card"><h2>디스코드 메시지 모양</h2><label class="check"><input type="checkbox" id="ds_msg"' + (me.design && me.design.messages ? ' checked' : '') + '> 질문과 대답 모양 사용</label><p class="muted">켜면 두 봇이 새로 올리는 메시지의 제목이 모든 서버에서 질문과 대답으로 바뀌어요. 끄면 다음 메시지부터 원래 모양이에요.</p></div>';
    VIEWS.dev.after = () => {
      if (_a) _a(); const m = $('ds_msg');
      if (m) m.onchange = () => act('dev.design.set', { messages: m.checked }).then(r => { me.design = r.result; toast('저장했어요.'); }).catch(e => { m.checked = !m.checked; toast(e.message, 1); });
    };
  }

  /** 새 틀을 그리는 함수를 돌려줘요. */
  function install(_shell) {
  const BOT_OF = b => GROUPS.filter(g => g.bot === b);
  const pageRow = p => PAGES.find(x => x[0] === p);

  // 표에 없는 화면은 PAGES에서 바로 앞에 있는 화면과 같은 묶음에 넣어요.
  function adopt() {
    const known = new Set(GROUPS.flatMap(g => g.subs.map(s => s.p))), last = {};
    for (const [p, name, lv] of PAGES) {
      if (p === 'sep') continue;
      const bots = PAGE_BOT[p] ? [PAGE_BOT[p]] : ['member', 'manager'];
      if (!known.has(p)) for (const b of lv === 'developer' ? ['dev'] : bots) {
        const at = b !== 'dev' && last[b], g = at ? at.g : BOT_OF(b)[b === 'dev' ? 0 : BOT_OF(b).length - 1];
        g.subs.splice(at ? g.subs.findIndex(s => s.p === at.p) + 1 : g.subs.length, 0, { p, q: name });
      }
      for (const b of bots) { const g = GROUPS.find(x => x.bot === b && x.subs.some(s => s.p === p)); if (g) last[b] = { g, p }; }
    }
  }
  const subsOf = g => g.subs.filter(s => pageRow(s.p) && allowed(s.p));
  const shownBots = () => curBot === 'all' ? ['member', 'manager'] : [curBot];
  function groupFor(p) {
    const bots = curBot === 'all' ? [PAGE_BOT[p] || 'member', 'member', 'manager', 'dev'] : [curBot, 'dev', curBot === 'member' ? 'manager' : 'member'];
    for (const b of bots) { const g = GROUPS.find(x => x.bot === b && x.subs.some(s => s.p === p)); if (g) return g; }
    return null;
  }

  // ── 말 고르기 ──
  const nim = id => esc(person(id).name) + ' 님';
  const B = s => '<b class="ak-b">' + esc(s) + '</b>';
  const n = v => Number(v || 0).toLocaleString('ko-KR');
  const secs = s => s < 60 ? s + '초' : s % 86400 === 0 ? s / 86400 + '일' : s % 3600 === 0 ? s / 3600 + '시간' : s % 60 === 0 ? s / 60 + '분' : Math.floor(s / 60) + '분 ' + s % 60 + '초';
  const listNames = (a, max = 2) => a.slice(0, max).join(', ') + (a.length > max ? ` 말고도 ${a.length - max}` : '');
  const when = t => { const d = new Date(t), f = o => d.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', ...o }), day = x => new Date(x + 9 * 3600e3).toISOString().slice(0, 10), diff = Math.round((Date.parse(day(t)) - Date.parse(day(Date.now()))) / 86400e3); return (diff === 0 ? '오늘' : diff === 1 ? '내일' : diff === -1 ? '어제' : f({ month: 'long', day: 'numeric' })) + ' ' + f({ hour: 'numeric', minute: '2-digit' }); };

  // ── 바로 바꾸는 칸 ── 스위치(sw), 버튼 고르기(ch), 목록 고르기(sel). 누르면 바로 저장해요.
  let W = [];
  const sw = (label, cur, save) => ({ t: 'sw', label, cur: !!cur, save });
  /** 숫자 고르기. 지금 값이 목록에 없으면 끼워 넣어요. */
  const ch = (label, cur, nums, fmt, save) => ({ t: 'ch', label, cur, save, list: [...new Set([...nums, cur])].sort((a, b) => a - b).map(v => [v, fmt(v)]) });
  const pickOne = (label, cur, list, save) => ({ t: 'ch', label, cur, save, list });
  const sel = (label, cur, list, save) => ({ t: 'sel', label, cur: cur || '', save, list });
  /** 채널 고르기. none을 주면 고르지 않기도 할 수 있어요. */
  const chan = (label, cur, none, save) => { const all = G.channels.map(c => [c.id, '#' + c.name]), gone = cur && !all.some(c => c[0] === cur); return sel(label, cur, [...(none || !cur ? [['', none || '채널을 골라 주세요']] : []), ...(gone ? [[cur, '지워진 채널']] : []), ...all], save); };
  function control(o, p, i) {
    const w = W.push(o) - 1, at = ' data-w="' + w + '" data-k="' + p + ':' + i + '"', lab = esc(o.label);
    if (o.t === 'sw') return '<label class="ak-r"><span>' + lab + '</span><input type="checkbox" role="switch" class="ak-tg"' + at + (o.cur ? ' checked' : '') + '></label>';
    if (o.t === 'sel') return '<label class="ak-r"><span>' + lab + '</span><select' + at + '>' + o.list.map(([v, l]) => '<option value="' + esc(v) + '"' + (v === o.cur ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select></label>';
    return '<div class="ak-r ak-rb" role="group" aria-label="' + lab + '"' + at + '><span>' + lab + '</span><div class="ak-ch">' + o.list.map(([v, l], n) => '<button type="button" data-n="' + n + '" aria-pressed="' + (v === o.cur) + '">' + esc(l) + '</button>').join('') + '</div></div>';
  }
  const rowsOf = p => { if (isPageBlocked(p) || !QUICK[p] || !(FREE.has(p) || pageMgr(p))) return []; try { return QUICK[p]() || []; } catch (e) { console.error('설정 칸을 만들지 못했어요:', p, e); return []; } };
  const quick = p => rowsOf(p).map((o, i) => control(o, p, i)).join('');
  async function change(el, v) {
    const o = W[+el.dataset.w], k = el.dataset.k; if (!o || v === o.cur || el.classList.contains('wait')) return;
    el.classList.add('wait');
    try { await o.save(v); toast('저장했어요.'); } catch (e) { toast(e.message, 1); }
    await reload();
    // 다시 그린 뒤에도 누르던 자리에 그대로 있게 해요.
    const now = document.querySelector('[data-k="' + k + '"]'), f = now && (now.matches('input,select') ? now : now.querySelector('[aria-pressed=true]')); if (f) f.focus({ preventScroll: true });
  }
  document.addEventListener('change', e => { const el = e.target.closest('input[data-w],select[data-w]'); if (el) change(el, el.type === 'checkbox' ? el.checked : el.value); });
  document.addEventListener('click', e => {
    const c = e.target.closest('[data-w] .ak-ch button'); if (c) { const el = c.closest('[data-w]'), o = W[+el.dataset.w]; if (o) change(el, o.list[+c.dataset.n][0]); return; }
    const h = e.target.closest('[data-hello]'); if (h) { localStorage.setItem('askHello', '4'); h.closest('.ak-hello').remove(); return; }
    const g = e.target.closest('[data-ask-go]'); if (g) { e.preventDefault(); go(g.dataset.askGo); scrollTo(0, 0); }
  });

  // ── 따로 받아 오는 이야기(포인트, 펫, 미션 등) ──
  const FAR = { fun: { url: 'fun.me.info' }, play: { url: 'play.me.info' } };
  function far(kind) {
    const f = FAR[kind]; if (f.g !== guildId) Object.assign(f, { g: guildId, d: null, at: 0, bad: false });
    // 그 화면을 열면 화면이 스스로 받아 오니까 두 번 부르지 않아요.
    const own = kind === 'fun' ? FXV[page] : PLV[page];
    if (!f.busy && !own && Date.now() - f.at > 60000) {
      f.busy = true; f.at = Date.now(); const gid = guildId;
      act(f.url).then(r => { if (gid === guildId) { f.d = r.result; if (f.d.news && f.d.news.length) toast(f.d.news.slice(0, 6).join('\n')); } }).catch(() => { f.bad = true; }).finally(() => { f.busy = false; patch(); });
    }
    return f.d;
  }
  const keep = (kind, d) => { if (d) { Object.assign(FAR[kind], { g: guildId, d, at: Date.now(), bad: false }); patch(); } };
  { const _f = fxRender; fxRender = function () { _f(); if (FXV[page]) keep('fun', FX); }; const _p = plRender; plRender = function () { _p(); if (PLV[page]) keep('play', PL); }; }
  const wait = kind => FAR[kind].bad ? null : '잠깐만요, 찾아보고 있어요.';
  function patch() { if (!G) return; for (const el of document.querySelectorAll('[data-qk]')) if (FAR_PAGES.has(el.dataset.qk)) el.innerHTML = quick(el.dataset.qk); for (const el of document.querySelectorAll('[data-say]')) if (FAR_PAGES.has(el.dataset.say)) el.innerHTML = say(el.dataset.say); }
  const FAR_PAGES = new Set(['points', 'shop', 'games', 'quiz', 'birthdays', 'missions', 'badges', 'profile', 'friends', 'activity', 'confess']);

  // ── 지금 상태 ── 화면 id마다 지금 설정과 현황을 한 문장으로 알려요. null이면 PAGE_INFO의 설명을 써요.
  const meName = () => esc(me.user.name);
  const amSet = p => act('automod.set', { enabled: G.automod.enabled, profanity: G.automod.profanity, links: G.automod.links, spam: G.automod.spam, warnLimit: G.automod.warnLimit, timeoutMinutes: G.automod.timeoutMinutes, exemptRoleIds: G.automod.exemptRoleIds, ...p });
  const raidSet = p => act('raid.set', { ...G.opsPlus.raid.settings, channelId: G.opsPlus.raid.settings.channelId || '', pingRoleId: G.opsPlus.raid.settings.pingRoleId || '', ...p });
  const repSet = p => act('report.set', { ...G.opsPlus.report.settings, channelId: G.opsPlus.report.settings.channelId || '', pingRoleId: G.opsPlus.report.settings.pingRoleId || '', ...p });
  const verSet = p => act('verify.set', { ...G.ops.verify, ...p });
  const ttsSet = p => { const c = G.tts.config; return act('tts.set', { automatic: !!c.automatic, showText: !!c.showText, clearChat: !!c.clearChat, clearDelay: c.clearDelay || 0, ...p }); };
  const syncSet = p => { const x = G.liveSync.notice; return act('livesync.set', { enabled: x.enabled, channelId: x.channelId || '', kinds: x.kinds, skipBot: x.skipBot, ...p }); };
  const mySet = p => act('me.tts.set', p);
  const SAY = {
    overview() { return curBot === 'manager' ? sayDay() : curBot === 'all' ? sayNow() + '<br>' + sayDay() : sayNow(); },
    updates() { const u = updList()[0]; return u ? `${esc(u.date.replace(/^\d+-0?(\d+)-0?(\d+)$/, '$1월 $2일'))}에 ${B('“' + u.title + '”')} 소식을 전했어요.` : '아직 새 소식이 없어요.'; },
    home() { const v = G.activeVoice || [], c = v.reduce((a, x) => a + x.count, 0); return `모두 ${B(n(G.memberCount) + '명')}이 함께 지내요. ` + (c ? `지금 음성방에는 ${B(c + '명')}이 있어요.` : '지금 음성방은 비어 있어요.'); },
    mytts() { const s = G.myTts.settings; return s.enabled ? `${meName()} 님 글을 ${B(s.speed + '배')} 빠르기, 크기 ${B(s.volume + '%')}로 읽고 있어요.` : `${meName()} 님 글은 지금 읽지 않아요.`; },
    voices() { const t = G.myTts, cur = t.presets.find(p => p.id === t.settings.preset); return `지금 목소리는 ${B(cur ? vname(cur) : '기본')}이고, ${t.readsAs ? `추천하기 전에는 ${B(esc(t.readsAs))} 목소리로 읽어요.` : `${t.presets.filter(p => !p.locked).length}가지를 쓸 수 있어요.`}`; },
    tts() { const c = G.tts && G.tts.config, d = G.dictionary || []; return c ? `${B(chName(c.channelId).replace('# ', '#'))} 채널의 글을 ${c.automatic ? '바로 읽어요.' : '버튼을 누를 때만 읽어요.'} 발음 사전에는 ${B(d.length + '개')}가 있어요.` : '아직 읽을 채널이 없어요. 디스코드에서 /음성 설정을 하면 그 채널의 글을 읽어요.'; },
    ttsread() { const o = G.ttsOptions; if (!o) return null; const on = [['outsideVoice', '음성방 밖에서 쓴 글'], ['linkTitles', '링크 제목'], ['attachments', '사진 알림']].filter(x => o[x[0]]).map(x => x[1]); return on.length ? `${B(on.join(', '))}도 읽고 있어요.` : '음성방에서 쓴 글만 읽고 있어요.'; },
    profanity() { const f = G.profanity; if (!f) return null; return `욕설 필터가 ${B(f.enabled ? '켜져' : '꺼져')} 있어요. 직접 추가한 말은 ${f.blocked.length}개예요.`; },
    myvoice() { return '내 방이 생기면 이름과 들어올 수 있는 사람 수를 바꾸고, 잠그거나 숨길 수 있어요.'; },
    tempvoice() { const t = G.tempVoice; if (!t) return null; const s = t.settings, names = s.creatorIds.map(id => (t.voiceChannels.find(c => c.id === id) || {}).name).filter(Boolean); return !s.enabled ? '지금은 꺼져 있어요.' : names.length ? `${B(names.join(', '))}에 들어오면 새 방이 생기고, 모두 나가면 사라져요.` : '켜져 있지만 들어올 채널을 아직 정하지 않았어요.'; },
    levels() { const s = G.levels.settings, how = '채팅 한 번에 15~25점, 음성방 1분에 10점을 드려요.'; return !s || s.enabled ? how : '지금은 꺼져 있어서 점수를 세지 않아요.'; },
    ranking() { const l = G.levels.leaderboard[0], r = G.liveRanking; return (l ? `1등은 레벨 ${l.level}인 ${B(person(l.id).name + ' 님')}이에요. ` : '아직 아무도 점수가 없어요. ') + (r ? `순위를 ${B(chName(r.channelId).replace('# ', '#'))}에 5분마다 올려요.` : ''); },
    missions() { const d = far('play'); if (!d) return wait('play'); const m = d.missions.missions, left = m.filter(x => !x.done); return left.length ? `이번 주 미션 ${m.length}개 중에 ${left.length === m.length ? '아직 끝낸 것은 없어요' : B(m.length - left.length + '개') + '를 끝냈어요'}. “${esc(left[0].title)}”${left.length > 1 ? `하고 ${left.length - 1}개가 더` : '만'} 남았어요.` : `이번 주 할 일 ${m.length}개를 모두 끝냈어요!`; },
    badges() { const d = far('play'); if (!d) return wait('play'); const got = d.badges.filter(b => b.at), f = d.featured.map(id => d.badges.find(b => b.id === id)).filter(Boolean); return got.length ? `뱃지를 ${B(got.length + '개')} 모았어요. ` + (f.length ? `카드에는 ${B(f.map(b => b.name).join(', '))} 뱃지를 달았어요.` : '아직 카드에 단 뱃지는 없어요.') : '아직 모은 뱃지가 없어요. 출석만 해도 첫 뱃지를 드려요.'; },
    profile() { const d = far('play'); if (!d) return wait('play'); const c = d.card, cur = c.bgs.find(b => b.id === c.bg); return `지금 배경은 ${B(cur ? cur.name : '기본')}이에요. ` + (c.bio ? `한마디는 ${B('“' + c.bio + '”')}예요.` : '한마디는 아직 비어 있어요.'); },
    recruit() { const o = (G.recruits || []).filter(r => !r.closed), r = o[0]; if (!r) return '지금은 찾는 사람이 없어요. 먼저 같이 하자고 해 볼까요?'; const left = r.needed ? Math.max(0, r.needed - r.accepted.length) : 0; return `${nim(r.userId)}이 ${B(r.game)}, 같이 할 ${left ? B(left + '명') + '을' : '사람을'} 찾고 있어요.` + (o.length > 1 ? ` 다른 모집도 ${o.length - 1}개 있어요.` : ''); },
    tiers() { const t = (G.tiers || []).filter(x => x.entries.length), my = t.map(x => [x, x.entries.find(e => e.userId === me.user.id)]).find(x => x[1]), ppl = new Set(t.flatMap(x => x.entries.map(e => e.userId))).size; return ppl ? `${B(ppl + '명')}이 티어를 등록했어요. ` + (my ? `${meName()} 님은 ${B([my[0].game, my[1].current].filter(Boolean).join(' '))}예요.` : `${meName()} 님 티어도 알려 주세요.`) : '아직 등록한 사람이 없어요. 첫 번째로 적어 볼까요?'; },
    games() { const d = far('fun'); return '끝말잇기, 초성 퀴즈, 숫자야구, 가위바위보를 할 수 있어요.' + (d ? ` 이기면 ${B(n(d.settings.gameReward) + '포인트')}를 드려요.` : ''); },
    polls() { const p = G.polls[0]; return p ? `${B('“' + p.question + '”')} 투표를 하고 있어요. ${esc(when(p.endsAt))}에 끝나요.` + (G.polls.length > 1 ? ` 다른 투표도 ${G.polls.length - 1}개 있어요.` : '') : '지금 하는 투표가 없어요.'; },
    giveaways() { const a = (G.giveaways || []).filter(x => x.isActive), x = a[0]; return x ? `${B(x.prize)}, ${B(x.winnerCount + '명')}에게 드려요. ${esc(when(x.endTime))}에 뽑을게요.` : '지금은 하는 추첨이 없어요. 상품을 정하면 바로 시작할게요.'; },
    quiz() { const d = far('fun'), q = FXV[page] && FXA ? FXA.quizzes : null; return (q ? `준비된 문제는 ${B(q.length + '개')}예요. ` : '') + '원하는 채널에 문제를 내면 가장 먼저 맞힌 사람에게 ' + (d ? B(n(d.settings.quizReward) + '포인트') + '를' : '포인트를') + ' 드려요.'; },
    points() { const d = far('fun'); if (!d) return wait('fun'); return `출석하면 ${B(n(d.settings.checkinPoints) + '포인트')}를 드려요. ${meName()} 님은 모두 ${B(n(d.me.points) + '포인트')}예요.` + (d.me.checkedIn ? ` 오늘로 ${d.me.streak}일째 왔어요.` : ' 오늘 출석은 아직이에요.'); },
    shop() { const d = far('fun'); if (!d) return wait('fun'); return d.shop.length ? d.shop.slice(0, 2).map(x => `${B(x.name)} ${n(x.price)}포인트`).join(', ') + (d.shop.length > 2 ? `, 그리고 ${d.shop.length - 2}가지가 더 있어요.` : '가 있어요.') : '아직 진열한 물건이 없어요.'; },
    pet() { const p = G.myPet; return p ? `${B(p.name)}, 지금은 “${esc(p.mood)}” 하고 있어요. 레벨 ${p.level}이에요.` : '아직 펫이 없어요. 알 하나를 데려오면 채팅만 해도 함께 자라요.'; },
    friends() { const d = far('play'); if (!d) return wait('play'); const b = [...d.bonds].sort((a, z) => (z.type === 'couple') - (a.type === 'couple'))[0], q = d.requests.received.length; return (b ? `${B((d.people[b.partner] || {}).name + ' 님')}하고 ${n(b.days)}일째 ${esc(d.bondNames[b.type])}예요.`.replace('커플예요', '커플이에요') : '아직 맺은 친구가 없어요.') + (q ? ` 답을 기다리는 신청이 ${B(q + '개')} 있어요.` : ''); },
    birthdays() { const d = far('fun'); if (!d) return wait('fun'); const b = d.birthdays[0]; return (b ? `다음 생일은 ${B((d.people[b.id] || {}).name + ' 님')}이에요. ` : '두 달 안에 생일인 사람은 없어요. ') + (d.settings.birthdayChannelId ? `그날 ${B(chName(d.settings.birthdayChannelId).replace('# ', '#'))}에서 축하해 드려요.` : '축하할 채널은 아직 정하지 않았어요.'); },
    confess() { const d = far('play'); if (!d) return wait('play'); const c = d.confess; return c.ready ? `적어 주시면 이름 없이 ${c.channelId ? B(chName(c.channelId).replace('# ', '#')) : '고민함'}에 올려 드려요. 누가 썼는지는 비밀이에요.` : '아직 고민함 채널이 없어요. 채널이 정해지면 이름 없이 올려 드릴게요.'; },
    joinpanel() { return '기능마다 채널을 고르면 버튼이 달린 패널을 올려 드려요. 바뀌는 내용은 저절로 고쳐져요.'; },
    momosetup() { return '카테고리 하나에 채널 여섯 개를 만들고 버튼까지 한 번에 올려 드려요.'; },
    welcome() { const w = G.welcome; if (!w) return null; return (w.channelId ? `${B(chName(w.channelId).replace('# ', '#'))}에서 환영 인사를 해요. ` : '환영 인사를 할 채널을 아직 정하지 않았어요. ') + (w.leaveChannelId ? `퇴장은 ${B(chName(w.leaveChannelId).replace('# ', '#'))}에 알려요.` : '퇴장은 따로 알리지 않아요.'); },
    verify() { const v = G.ops && G.ops.verify; if (!v) return null; return v.enabled ? `${v.mode === 'math' ? '계산 문제를 풀어야' : '버튼을 눌러야'} 채널이 열려요.` : '지금은 꺼져 있어서 누구나 바로 들어와요.'; },
    autoroles() { const a = G.opsPlus && G.opsPlus.autoroles; if (!a) return null; return a.rules.length ? `${B(a.rules[0].text || '자동 역할')}${a.rules.length > 1 ? ` 말고도 ${a.rules.length - 1}가지 규칙이` : ' 규칙이'} 있어요.` : '아직 정한 규칙이 없어요. 들어온 지 며칠이 되면 역할을 드리게 할 수 있어요.'; },
    reactionroles() { const r = G.reactionRoles; if (!r) return null; return r.length ? `${B(chName(r[0].channelId).replace('# ', '#'))}에서 이모지를 누르면 ${B(new Set(r.map(x => x.roleId)).size + '가지')} 중에 고를 수 있어요.` : '아직 반응 역할이 없어요. 메시지에 이모지를 정해 두면 누를 때 역할을 드려요.'; },
    moderation() { const a = G.automod; if (!a) return null; if (!a.enabled) return '지금은 꺼져 있어요.'; const what = [[a.spam, '도배'], [a.profanity, '욕설'], [a.links, '초대 링크']].filter(x => x[0]).map(x => x[1]).join(', '); return what ? `${B(what)}를 지우고 경고를 줘요.`.replace('욕설</b>를', '욕설</b>을') : '켜져 있지만 막을 것을 아직 고르지 않았어요.'; },
    raid() { const x = G.opsPlus && G.opsPlus.raid; if (!x) return null; const s = x.settings; return x.lock ? `지금 서버를 잠가 두었어요. ${esc(when(x.lock.until))}에 저절로 열려요.` : s.enabled ? `${secs(s.seconds)} 안에 ${s.joinCount}명이 들어오면 ${secs(s.lockMinutes * 60)} 동안 서버를 잠가요.` : '지금은 꺼져 있어요.'; },
    reports() { const x = G.opsPlus && G.opsPlus.report; if (!x) return null; const s = x.settings; return !s.enabled ? '지금은 신고를 받지 않아요.' : (s.channelId ? `신고는 ${B(chName(s.channelId).replace('# ', '#'))}로 와요. ` : '') + (x.openCount ? `아직 안 본 신고가 ${B(x.openCount + '건')} 있어요.` : '지금은 안 본 신고가 없어요.'); },
    autodelete() { const r = G.autoDelete; if (!r) return null; const x = r[0]; return x ? `${B(chName(x.channelId).replace('# ', '#'))}에 쓴 글을 ${B(secs(x.seconds))} 뒤에 지워요.` + (r.length > 1 ? ` 다른 채널 ${r.length - 1}곳도 지우고 있어요.` : '') : '아직 자동으로 지우는 채널이 없어요.'; },
    members() { const w = (G.warnings || []).filter(x => x.count); return w.length ? `경고받은 사람은 ${B(listNames(w.map(x => person(x.userId).name + ' 님')))}${w.length > 2 ? '명이 더 있어요.' : '이에요.'} ${w.length > 1 ? nim(w[0].userId) + '은' : '지금까지'} ${w[0].count}번 받았어요.` : '경고받은 사람이 없어요.'; },
    notes() { const m = G.opsPlus && G.opsPlus.notes && G.opsPlus.notes.members; if (!m) return null; return m.length ? `${B(m.length + '명')}의 메모가 있어요. 가장 최근은 ${nim(m[0].userId)} 메모예요.` : '아직 적어 둔 메모가 없어요.'; },
    permissions() { const r = G.access && G.access.managerRoleIds; return r && r.length ? `${B(r.map(x => '@' + roleName(x)).join(', '))} 역할이 설정을 바꿀 수 있어요. 기능마다 따로 맡길 수도 있어요.` : '지금은 서버 관리 권한이 있는 사람만 설정을 바꿀 수 있어요. 기능마다 다른 사람에게 맡길 수도 있어요.'; },
    tickets() { const t = G.tickets; if (!t) return null; return t.length ? `${B(listNames(t.map(x => person(x.userId).name + ' 님')))}${t.length > 2 ? '명이 더' : '이'} 답장을 기다리고 있어요.` : '지금은 기다리는 사람이 없어요.'; },
    forms() { const f = G.opsPlus && G.opsPlus.forms && G.opsPlus.forms.list; if (!f) return null; const x = f.find(y => y.pending), c = f.reduce((a, y) => a + y.pending, 0); return !f.length ? '아직 만든 지원서가 없어요. 질문을 적으면 버튼까지 만들어 드려요.' : c ? `아직 안 본 지원서가 ${B(c + '장')} 있어요. ${B(x.title || x.name || '지원서')}부터 볼까요?` : `지원서는 ${B(f.length + '가지')}이고, 지금은 모두 읽었어요.`; },
    announcements() { const l = (G.announcements || []).filter(a => !a.paused).sort((a, b) => a.nextAt - b.nextAt), a = l[0]; return a ? `${B(when(a.nextAt))}, ${B(chName(a.channelId).replace('# ', '#'))}에 “${esc((a.title || a.content).slice(0, 24))}” 글을 올려요.${a.repeat === 'once' ? '' : ' ' + REPEAT[a.repeat] + ' 되풀이해요.'}` : '지금은 예약한 공지가 없어요. 시각을 정해 두면 제가 올릴게요.'; },
    messages() { return `채널을 고르고 글을 적으면 ${B(BOTS.manager.name)} 이름으로 바로 올려 드려요.`; },
    sticky() { const l = G.ops && G.ops.stickies; if (!l) return null; const s = l[0]; return s ? `${B(chName(s.channelId).replace('# ', '#'))} 맨 아래에 “${esc((s.title || s.content).slice(0, 24))}” 글을 ${s.enabled ? '붙여 두었어요.' : '잠깐 내려 두었어요.'}` : '아직 고정 메시지가 없어요.'; },
    updatenotice() { const u = G.updateNotice; if (!u) return null; return u.enabled ? `새 기능 소식을 ${B(chName(u.channelId).replace('# ', '#'))}에 올려요.` : '지금은 새 기능 소식을 올리지 않아요.'; },
    logs() { const l = G.logs; if (!l) return null; const c = Object.values(l.toggles || {}).filter(Boolean).length; return l.channelId ? `${B(chName(l.channelId).replace('# ', '#'))}에 ` + (c ? `${B(c + '가지')} 일을 적어요.` : '서버에서 생긴 일을 적어요.') : '아직 적어 둘 채널이 없어요. 채널을 정하면 그때부터 적을게요.'; },
    livesync() { const x = G.liveSync && G.liveSync.notice; if (!x) return null; return x.enabled ? `채널이나 역할이 바뀌면 ${B(chName(x.channelId).replace('# ', '#'))}에 알려요.` : '이 화면에는 바로 보여 드리고, 디스코드에는 알리지 않아요.'; },
    serverstats() { const s = G.opsPlus && G.opsPlus.stats; if (!s) return null; return s.enabled ? '채팅과 음성, 드나든 사람 수를 세고 있어요.' : '지금은 꺼져 있어서 숫자를 세지 않아요.'; },
    votemember() { const v = G.votes && G.votes.member; return !v ? null : v.always ? '이 서버는 항상 열려 있어요.' : v.until ? `${B(when(v.until))}까지 열려 있어요.` : '지금은 닫혀 있어요. 추천하면 내 계정에 12시간 동안 열려요.'; },
    votemanager() { const v = G.votes && G.votes.manager; return !v ? null : !v.on ? '지금은 모두 열려 있어요. 앞으로 추천하면 열리는 방식으로 바뀔 예정이에요.' : v.always ? '이 서버는 항상 열려 있어요.' : v.until ? `${B(when(v.until))}까지 열려 있어요.` : '지금은 닫혀 있어요. 추천하면 내 계정에 12시간 동안 열려요.'; },
    decor() { return '채널 이름의 모양과 이모지, 안내 글까지 어울리게 바꿔 드려요.'; },
    mtemplates() { return '테마를 하나 고르면 환영 인사와 규칙, 역할까지 한 번에 맞춰 드려요.'; },
    backup() { const o = G.ops; if (!o || !o.backupAuto) return null; const b = (o.backups || [])[0]; return (o.backupAuto.auto ? '매일 한 번 저장해요. ' : '직접 누를 때만 저장해요. ') + (b ? `마지막 저장은 ${esc(when(b.createdAt))}이에요.` : '아직 저장한 것은 없어요.'); },
  };
  // ── 바로 바꾸는 칸 표 ── 그 화면 맨 위와 홈의 '자주 쓰는 설정'에 보여요. 그 아래에는 admin.html의 자세한 설정 카드가 나와요.
  const FREE = new Set(['mytts', 'voices', 'profile']); // 누구나 자기 것을 바꾸는 화면
  const QUICK = {
    mytts() { const s = G.myTts.settings; return [sw('내 글 읽기', s.enabled, v => mySet({ enabled: v })), ch('빠르기', s.speed, [.8, 1, 1.2, 1.5, 2], v => v + '배', v => mySet({ speed: v })), ch('크기', s.volume, [30, 50, 80, 100], v => v + '%', v => mySet({ volume: v })), sel('효과', s.effect, G.myTts.effects.map(x => [x.id, x.label]), v => mySet({ effect: v }))]; },
    voices() { const t = G.myTts; return [sel('목소리', t.settings.preset, t.presets.filter(p => (!p.locked && (t.engine === 'azure' || !p.azureOnly)) || p.id === t.settings.preset).map(p => [p.id, vname(p) + ' (' + vgroup(p) + ')']), v => mySet({ preset: v }))]; },
    tts() { const c = G.tts && G.tts.config; return c ? [sw('쓴 글 바로 읽기', c.automatic, v => ttsSet({ automatic: v }))] : []; },
    ttsread() { const o = G.ttsOptions, f = (k, l) => sw(l, o[k], v => act('tts.options', { [k]: v })); return o ? [f('outsideVoice', '음성방 밖에서 쓴 글도 읽기'), f('linkTitles', '링크 제목 읽기'), f('attachments', '사진이 오면 말하기'), f('slang', 'ㅋㅋ, ㅇㅇ, ! 풀어 읽기')] : []; },
    profanity() { return G.profanity ? [sw('욕설 필터', G.profanity.enabled, v => act('profanity.enabled', { enabled: v }))] : []; },
    tempvoice() { const t = G.tempVoice, set = p => act('tv.settings', p); if (!t) return []; const s = t.settings; return [sw('새 방 자동으로 만들기', s.enabled, v => set({ enabled: v })), ...(s.enabled ? [ch('한 방 인원', s.defaultLimit, [0, 2, 4, 5, 10], v => v ? v + '명' : '제한 없음', v => set({ defaultLimit: v }))] : [])]; },
    levels() { const s = G.levels.settings; if (!s) return []; const set = p => act('levels.set', { enabled: s.enabled, announceChannelId: s.announceChannelId || '', ...p }); return [sw('레벨 기능', s.enabled, v => set({ enabled: v })), ...(s.enabled ? [chan('레벨업 알림 채널', s.announceChannelId, '채팅한 채널', v => set({ announceChannelId: v }))] : [])]; },
    ranking() { const r = G.liveRanking; return [chan('순위를 올릴 채널', r && r.channelId, '올리지 않기', v => v ? act('ranking.set', { channelId: v }) : act('ranking.off'))]; },
    profile() { const d = far('play'); if (!d) return []; const c = d.card; return [sel('카드 배경', c.bg, c.bgs.filter(b => c.owned.includes(b.id)).map(b => [b.id, b.name]), v => act('play.me.bg', { id: v }).then(() => { FAR.play.at = 0; }))]; },
    welcome() { const w = G.welcome; return w ? [chan('환영 인사 채널', w.channelId, null, v => act('welcome.set', { channelId: v, autoRoleId: w.autoRoleId || '' }))] : []; },
    verify() { const v = G.ops && G.ops.verify; return v ? [sw('입장 인증', v.enabled, x => verSet({ enabled: x })), ...(v.enabled ? [pickOne('인증 방법', v.mode, [['button', '버튼 누르기'], ['math', '계산 문제']], x => verSet({ mode: x }))] : [])] : []; },
    moderation() { const a = G.automod; return a ? [sw('자동 관리', a.enabled, v => amSet({ enabled: v })), ...(a.enabled ? [sw('도배 막기', a.spam, v => amSet({ spam: v })), sw('욕설 막기', a.profanity, v => amSet({ profanity: v })), sw('초대 링크 막기', a.links, v => amSet({ links: v }))] : [])] : []; },
    raid() { const x = G.opsPlus && G.opsPlus.raid; if (!x) return []; const s = x.settings; return [sw('레이드 방어', s.enabled, v => raidSet({ enabled: v })), ...(s.enabled ? [ch('잠그는 시간', s.lockMinutes, [10, 30, 60, 180], v => secs(v * 60), v => raidSet({ lockMinutes: v }))] : [])]; },
    reports() { const x = G.opsPlus && G.opsPlus.report; if (!x) return []; const s = x.settings; return [sw('신고 받기', s.enabled, v => repSet({ enabled: v })), ...(s.enabled ? [chan('신고가 오는 채널', s.channelId, null, v => repSet({ channelId: v }))] : [])]; },
    autodelete() { return (G.autoDelete || []).slice(0, 3).map(x => ch(chName(x.channelId).replace('# ', '#') + ' 글 지우기', x.seconds, [60, 300, 3600, 86400], secs, v => act('autoDelete.set', { channelId: x.channelId, seconds: v, scope: x.scope }))); },
    sticky() { return ((G.ops && G.ops.stickies) || []).slice(0, 3).map(s => sw(chName(s.channelId).replace('# ', '#') + ' 고정 메시지', s.enabled, v => act('sticky.toggle', { channelId: s.channelId, enabled: v }))); },
    updatenotice() { const u = G.updateNotice; return u ? [chan('소식을 올릴 채널', u.enabled ? u.channelId : '', '올리지 않기', v => v ? act('updatenotice.set', { channelId: v, roleId: u.roleId || '' }) : act('updatenotice.off'))] : []; },
    livesync() { const x = G.liveSync && G.liveSync.notice; return x && x.enabled ? [chan('알릴 채널', x.channelId, null, v => syncSet({ channelId: v }))] : []; },
    serverstats() { const s = G.opsPlus && G.opsPlus.stats; return s ? [sw('서버 통계', s.enabled, v => act('stats.enabled', { enabled: v }))] : []; },
    backup() { const o = G.ops; return o && o.backupAuto ? [sw('매일 자동 저장', o.backupAuto.auto, v => act('backup.auto', { auto: v }))] : []; },
  };
  function sayNow() {
    const t = G.tts || {}, v = G.activeVoice || [], c = v.reduce((a, x) => a + x.count, 0), bot = t.voiceChannelName || (G.myTts && G.myTts.botVoiceChannel);
    if (bot && t.queueLength) return `${B(bot)}에서 글을 읽고 있어요. 뒤에 ${B(t.queueLength + '개')}가 더 기다려요.`;
    if (bot) return `${B(bot)}에 들어가서 글을 기다리고 있어요.`;
    if (c) return `${v.length > 1 ? `음성방 ${v.length}곳에서` : `${B(v[0].name)}에서`} ${B(c + '명')}이 이야기하고 있어요.`;
    return '지금은 조용해요. 음성방에 들어오시면 글을 읽어 드릴게요.';
  }
  function sayDay() {
    const t = G.tickets || [], r = G.opsPlus && G.opsPlus.report ? G.opsPlus.report.openCount : 0, l = G.opsPlus && G.opsPlus.raid && G.opsPlus.raid.lock;
    if (!canAll()) return '서버를 지키고 정리하는 봇이에요.';
    if (l) return `사람이 몰려와서 문을 잠가 두었어요. ${esc(when(l.until))}에 저절로 열려요.`;
    if (t.length) return `${r ? '' : ''}${B(listNames(t.map(x => person(x.userId).name + ' 님')))}${t.length > 2 ? '명이 더' : '이'} 답장을 기다리고 있어요.` + (r ? ` 안 본 신고도 ${B(r + '건')} 있어요.` : '');
    if (r) return `안 본 신고가 ${B(r + '건')} 있어요. 같이 볼까요?`;
    return '지금은 할 일이 없어요. 기다리는 문의나 신고도 없어요.';
  }
  function say(p) {
    if (isPageBlocked(p)) { const m = maintOf(PAGE_FEATURE[p]); return (m.urgent ? '🚨 ' : '🛠️ ') + maintWord(m) + '이에요. 점검종료: ' + esc(maintEnd(m)) + (m.reason ? ' · 점검사유: ' + esc(m.reason) : ''); }
    let s = null; try { s = SAY[p] ? SAY[p]() : null; } catch (e) { console.error('지금 상태를 만들지 못했어요:', p, e); }
    return s || esc((PAGE_INFO[p] || ['아래에서 보고 바꿀 수 있어요.'])[0]);
  }

  // ── 그림 ──
  const face = b => '<img class="ak-face" src="/img/face-' + (b === 'manager' ? 'manager' : 'member') + '.webp' + IMG + '" alt="">';
  const pic = b => '<img class="' + b + '" src="/img/char-' + b + '.webp' + IMG + '" alt="">';
  const state = p => '<p class="ak-st" data-say="' + p + '">' + say(p) + '</p>';
  const rowsBox = p => { const rows = quick(p); return rows || (QUICK[p] && FAR_PAGES.has(p)) ? '<div class="ak-rows" data-qk="' + p + '">' + rows + '</div>' : ''; };
  /** 홈에 놓는 카드: 메뉴 이름, 바로 바꾸는 칸(없으면 지금 상태) */
  const item = p => '<section class="ak-it"><header><span class="ak-ic" aria-hidden="true">' + icon(p) + '</span><h2>' + esc(pageName(p)) + '</h2></header>' + (rowsBox(p) || state(p))
    + '<button type="button" class="ak-more" data-ask-go="' + p + '">모두 보기</button></section>';
  const NO_ROWS = new Set(['mytts', 'voices']); // 풍선을 끌거나 이름을 눌러서 바꾸는 화면이라 바로 바꾸는 칸을 또 두지 않아요.
  if (window.CLOUD) CLOUD.use({ rows: rowsBox, say });
  pageBanner = function (p) {
    if (!PAGE_INFO[p] && !SAY[p]) return '';
    const sky = window.CLOUD && CLOUD.head(p, NO_ROWS.has(p) ? '' : rowsBox(p)); if (sky) return sky;
    const info = (PAGE_INFO[p] || [''])[0], rows = rowsBox(p), now = say(p);
    return '<div class="pbanner ak-head"><div class="pbt"><h1>' + esc(pageName(p)) + '</h1>' + (info ? '<p class="ak-info">' + esc(info) + '</p>' : '') + '</div>' + (rows ? rows + '<h2 class="ak-sec">자세한 설정</h2>' : (now !== esc(info) && !isPageBlocked(p) ? '<div class="ak-now">' + state(p) + '</div>' : '')) + '</div>';
  };
  // ── 많이 쓰는 기능 ── 횟수는 서버(src/services/featureUsage.ts)가 세어 줘요. 홈에는 카드로, 메뉴 목록 맨 위에는 다섯 개만 보여요.
  let topDays = 7;
  const topList = days => ((G.usage && G.usage.periods && G.usage.periods[days]) || []).filter(r => shownBots().includes(r.bot));
  const canOpen = p => !!p && !!pageRow(p) && allowed(p);
  const topIcon = p => '<span class="ak-ic" aria-hidden="true">' + icon(p || 'home') + '</span>';
  function topCards() {
    const list = topList(topDays).slice(0, 8);
    const tabs = '<div class="ak-ch" role="group" aria-label="기간">' + [7, 30].map(d => '<button type="button" data-top-days="' + d + '" aria-pressed="' + (d === topDays) + '">' + d + '일</button>').join('') + '</div>';
    const card = (r, i) => {
      const open = canOpen(r.page), off = open && isPageBlocked(r.page), body = '<em aria-hidden="true">' + (i + 1) + '</em>' + topIcon(r.page) + '<b>' + esc(r.label) + '</b><small>' + (off ? '지금은 점검 중이에요' : n(r.count) + '번 썼어요') + '</small>', cls = 'ak-tc' + (i ? '' : ' first');
      return '<li>' + (open ? '<button type="button" class="' + cls + '" data-ask-go="' + r.page + '">' + body + '</button>' : '<div class="' + cls + '">' + body + '</div>') + '</li>';
    };
    return '<section class="ak-top" id="ak_top"><header><h2 class="ak-sec">많이 쓰는 기능</h2>' + tabs + '</header>'
      + (list.length ? '<ol>' + list.map(card).join('') + '</ol>' : '<p class="ak-tn">아직 쓴 기록이 없어요. 기능을 쓰면 여기에 순위가 생겨요.</p>')
      + '<p class="ak-tn">민쭌봇과 만준봇을 쓰는 모든 서버의 횟수를 더했어요. 누가 썼는지는 저장하지 않아요.</p></section>';
  }
  function topMenu() {
    const seen = new Set(), list = topList(7).filter(r => canOpen(r.page) && !seen.has(r.page) && seen.add(r.page)).slice(0, 5);
    return list.length ? '<div class="ak-g ak-tm" role="group" aria-label="많이 쓰는 기능"><p>많이 쓰는 기능</p>' + list.map((r, i) => '<button type="button" class="ak-ti" data-top="' + r.page + '"><i aria-hidden="true">' + (i + 1) + '</i><span>' + esc(r.label) + '</span>' + (isPageBlocked(r.page) ? maintTag(r.page) : '<small>' + n(r.count) + '번</small>') + '</button>').join('') + '</div>' : '';
  }
  document.addEventListener('click', e => {
    const d = e.target.closest('[data-top-days]'); if (!d || !$('ak_top')) return;
    topDays = +d.dataset.topDays; $('ak_top').outerHTML = topCards(); document.querySelector('[data-top-days="' + topDays + '"]').focus({ preventScroll: true });
  });
  const START = { member: ['mytts', 'tempvoice', 'levels', 'points'], manager: ['moderation', 'raid', 'welcome', 'announcements'] };
  botBanner = function () {
    if (page !== 'overview') return pageBanner(page);
    const mgr = curBot !== 'member' && canAll(), t = (G.tickets || []).length, r = G.opsPlus && G.opsPlus.report && G.opsPlus.report.openCount, b = [];
    if (mgr && t) b.push(['tickets', '답장하러 가기']); if (mgr && r) b.push(['reports', '신고 보러 가기']);
    if (curBot !== 'manager') b.push(['mytts', '내 목소리 바꾸기'], ['pet', G.myPet ? '펫 보러 가기' : '펫 데려오기']); else if (mgr) b.push(['members', '멤버 보기'], ['logs', '기록 보기']);
    const btns = b.filter(x => allowed(x[0])).slice(0, 3).map((x, i) => '<button type="button" class="' + (i ? 'soft' : 'primary') + '" data-ask-go="' + x[0] + '">' + esc(x[1]) + '</button>').join('');
    const seen = new Set(), more = shownBots().flatMap(k => START[k]).filter(p => allowed(p) && !seen.has(p) && seen.add(p) && !(p === 'mytts' && curBot !== 'manager' && window.CLOUD)); // 내 TTS 설정은 위쪽에 이미 있어요.
    // 바뀐 점을 한 번 알려 줘요.
    const hello = localStorage.getItem('askHello') === '4' ? '' : '<div class="ak-hello"><div><b>대시보드에 오신 걸 환영해요.</b><p>메뉴를 한 번 누르면 바로 설정이 열려요. 봇은 메뉴 위쪽 얼굴을 눌러서 바꾸고, 추천은 분홍 버튼에서 해요. 메뉴 맨 아래에서 어두운 밤 구름으로도 바꿀 수 있어요.</p></div><div class="ak-btns"><button type="button" class="primary" data-hello>알겠어요</button></div></div>';
    const sky = window.CLOUD && CLOUD.head('overview', '<div class="ak-btns">' + btns + '</div>');
    return hello + (sky || '<div class="pbanner ak-head ak-home"><div class="ak-hi" aria-hidden="true">' + (curBot === 'manager' ? '' : pic('member')) + (curBot === 'member' ? '' : pic('manager')) + '</div><div class="pbt"><h1>' + esc(G.name || (me.guilds || []).find(x => x.id === guildId)?.name || '홈') + '</h1>' + state('overview') + '<div class="ak-btns">' + btns + '</div></div></div>') + topCards() + (more.length ? '<h2 class="ak-sec">자주 쓰는 설정</h2><div class="ak-grid ak-few">' + more.map(item).join('') + '</div><h2 class="ak-sec">지금 상황</h2>' : '');
  };

  // ── 왼쪽 메뉴 ──
  let q = '', lastNav = '', lastVote = {}, thanks = {}, hopY = null;
  const norm = s => String(s).toLowerCase().replace(/[\s·?“”"'.,!]+/g, '');
  function search(text) {
    const words = text.toLowerCase().split(/\s+/).map(norm).filter(Boolean), out = [];
    for (const g of GROUPS) for (const s of subsOf(g)) {
      if (curBot !== 'all' && out.some(x => x.s.p === s.p)) continue;
      const info = PAGE_INFO[s.p] || ['', []], near = norm(s.q + pageName(s.p) + s.p + kids(s.p).map(k => k.name).join('')), far = near + norm(g.name + g.q + info[0] + (info[1] || []).join(''));
      const score = words.every(w => near.includes(w)) ? 0 : words.every(w => far.includes(w)) ? 1 : -1;
      if (score >= 0 && !out.some(x => x.s.p === s.p && x.g.bot === g.bot)) out.push({ s, g, score: score + (shownBots().includes(g.bot) ? 0 : .5) });
    }
    return out.sort((a, b) => a.score - b.score).slice(0, 12);
  }
  // 추천하면 열리는 메뉴에는 '추천', 추천해서 열려 있는 동안에는 '열림'을 붙여요.
  function voteTag(p) {
    const n = VOTE_NOTE[p], v = n && p !== 'mytts' && G.votes && G.votes[n[0]]; if (!v) return '';
    return !v.open ? '<em class="vt" title="추천하면 12시간 동안 열려요">추천</em>' : v.until ? '<em class="vt yes" title="' + esc(when(v.until)) + '까지 열려 있어요">열림</em>' : '';
  }
  const maintTag = p => { const u = maintOf(PAGE_FEATURE[p]).urgent; return '<em class="offb' + (u ? ' urgent' : '') + '">' + (u ? '긴급' : '점검') + '</em>'; };
  function itemBtn(p) {
    const off = isPageBlocked(p), fresh = updNewPages().has(p), list = kids(p), found = q.trim() ? list.filter(k => q.toLowerCase().split(/\s+/).map(norm).filter(Boolean).some(w => norm(k.name).includes(w))) : list, open = q.trim() ? found.length > 0 : wide === p;
    return '<button type="button" class="ak-i' + (off ? ' maint-off' : '') + '" data-p="' + p + '"' + (list.length ? ' aria-expanded="' + open + '"' : '') + (off ? ' title="점검 중이에요. 누르면 점검종료 시간을 볼 수 있어요."' : '') + '>' + icon(p) + '<span>' + esc(pageName(p)) + '</span>' + (off ? maintTag(p) : voteTag(p) + (fresh ? '<em class="newb">NEW</em>' : '')) + (list.length ? '<svg class="ak-dn" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>' : '') + '</button>' + (open && list.length ? subBox(p, found) : '');
  }
  // ── 펼쳐지는 메뉴 ── 안에 기능이 여러 개인 화면은 메뉴를 누르면 그 아래로 세부 항목이 펼쳐져요. 한 번에 하나만 펼쳐요.
  // 세부 항목은 화면 안의 탭(#kx_tabs, .pt-tabs, 눈에는 안 보여요)을 대신 눌러요.
  let wide = '', grown = '';
  const petTab = () => typeof ptTab === 'undefined' ? '' : ptTab;
  function kids(p) {
    if (isPageBlocked(p)) return [];
    const a = p === 'pet' ? PT_TABS.map(([id, name]) => ({ id, name, on: id === 'house' && !!(PT && PT.house && PT.house.news) })) : VIEWS[p] && KX_PAGES.some(x => x[1][0] === p) ? kxTabs(p).map(t => ({ id: t.id, name: t.name, on: t.on === true })) : [];
    return a.length > 1 ? a : [];
  }
  const kidNow = p => p === 'pet' ? petTab() : kxCur(p);
  const kidBtn = (p, k) => '<button type="button" class="ak-s' + (p === page && kidNow(p) === k.id ? ' on" aria-current="true' : '') + '" data-of="' + p + '" data-' + (p === 'pet' ? 'ptab' : 'kt') + '="' + k.id + '"><span>' + esc(k.name) + '</span>' + (k.on ? '<i title="' + (p === 'pet' ? '새 소식이 있어요' : '켜져 있어요') + '" aria-label="' + (p === 'pet' ? '새 소식' : '켜짐') + '"></i>' : '') + '</button>';
  const subBox = (p, list) => '<div class="ak-sub' + (grown === p ? '' : ' grow') + '" role="group" aria-label="' + esc(pageName(p)) + ' 세부 항목"><div>' + list.map(k => kidBtn(p, k)).join('') + '</div></div>';
  /** 메뉴를 펼치거나 접어요. 누르던 단추에 그대로 있게 해요. */
  function spread(p) {
    const at = document.activeElement, back = at && at.closest('#nav') && at.dataset.p; wide = p; buildNav(); mark();
    const nav = $('nav'), b = back && nav.querySelector('.ak-g:not([data-top]) .ak-i[data-p="' + back + '"]'); if (b) b.focus({ preventScroll: true });
    // 아래쪽에서 펼치면 세부 항목이 보이도록 목록을 올려요.
    if (p) setTimeout(() => { const s = nav.querySelector('.ak-sub'); if (!s) return; const a = s.getBoundingClientRect(), n = nav.getBoundingClientRect(), over = a.bottom + 30 - n.bottom, room = a.top - 48 - n.top; if (over > 0) nav.scrollBy({ top: Math.min(over, room), behavior: RM.matches ? 'auto' : 'smooth' }); }, 300);
  }
  /** 세부 항목 열기 */
  function openKid(p, id) {
    const here = page === p && !narrow.matches, tab = () => document.querySelector('#content [data-' + (p === 'pet' ? 'pt' : 'kt') + '="' + id + '"]'); clearQ();
    if (p !== 'pet') KX.tab[p] = id;
    if (here) { const b = tab(); if (b) b.click(); scrollTo(0, 0); } else pick(p);
    if (p === 'pet' && petTab() !== id) { const b = tab(); if (b) b.click(); else ptTab = id; }
    if (q || !here) buildNav(); kidMark(); mark();
  }
  /** 지금 보고 있는 세부 항목과 켜짐 표시를 맞춰요. */
  function kidMark() {
    for (const b of document.querySelectorAll('#nav .ak-s')) {
      const p = b.dataset.of, id = b.dataset.kt || b.dataset.ptab, k = kids(p).find(x => x.id === id), on = p === page && kidNow(p) === id; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      if (k && k.on !== !!b.querySelector('i')) b.outerHTML = kidBtn(p, k);
    }
    const h = $('ak_here'), k = G && kids(page).find(x => x.id === kidNow(page)); if (h && G) h.textContent = k && !(page === 'pet' && k.id === 'home') ? k.name : pageName(page);
  }
  document.addEventListener('click', e => { const b = e.target.closest('#nav .ak-s'); if (b) openKid(b.dataset.of, b.dataset.kt || b.dataset.ptab); });
  { const _l = kxLoad; kxLoad = async function (f) { await _l(f); kidMark(); }; const _d = kxDraw; kxDraw = function () { _d(); kidMark(); }; const _p = plRender; plRender = function () { _p(); if (page === 'pet') kidMark(); }; }
  window.SUBS = { open(p) { if (kids(p).length && wide !== p) spread(p); } };
  const HEART = '<span class="ht" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 21C5 15.5 3 12 3 8.8A4.8 4.8 0 0 1 12 6.5 4.8 4.8 0 0 1 21 8.8C21 12 19 15.5 12 21z"/></svg><i></i></span>';
  const isVote = p => p === 'votemember' || p === 'votemanager';
  /** 추천한 계정에 열린 시간이 남았나요? 남은 동안은 추천 버튼을 숨겨요. */
  const voted = b => { const v = G && G.votes && G.votes[b]; return !!v && v.until > Date.now(); };
  const THANKS = 4000; // 방금 추천했으면 고맙다는 말을 잠깐 보여 준 뒤에 숨겨요.
  /** 목록 맨 위의 추천 버튼. 추천이 필요할 때만 보여요. */
  function paintVote() {
    const box = $('ak_vote'); if (!box) return;
    const fresh = [], now = Date.now(), bots = shownBots().filter(b => allowed('vote' + b));
    for (const b of ['member', 'manager']) {
      if (!(G.votes && G.votes[b])) continue;
      const key = guildId + b, yes = voted(b); if (lastVote[key] === false && yes) { thanks[key] = now + THANKS; fresh.push(b); setTimeout(paintVote, THANKS + 50); } lastVote[key] = yes;
    }
    const show = bots.filter(b => !voted(b) || thanks[guildId + b] > now);
    box.innerHTML = show.map(b => {
      const v = (G.votes && G.votes[b]) || {}, name = BOTS[b].name, yes = voted(b);
      const text = yes ? ['추천 고마워요', when(v.until) + '까지 열려요'] : v.open === false ? [name + ' 추천하기', '잠긴 기능이 12시간 동안 열려요'] : [name + ' 추천하기', v.always ? '이 서버는 모든 기능이 열려 있어요' : '하트 한 번이 큰 힘이 돼요'];
      return '<button type="button" class="ak-v' + (yes ? ' yes' : '') + (page === 'vote' + b ? ' active' : '') + '" data-p="vote' + b + '">' + HEART + '<span><b>' + esc(text[0]) + '</b><small>' + esc(text[1]) + '</small></span></button>';
    }).join('');
    for (const b of box.children) b.onclick = () => { likeBurst(b.querySelector('.ht')); pick(b.dataset.p); };
    // 휴대폰 위쪽의 추천 버튼도 똑같이 움직여요.
    const hv = $('ak_hv'); if (hv) { hv.hidden = !show.length; hv.dataset.to = 'vote' + (show[0] || 'member'); }
    // 추천이 확인되어 막 열린 순간에는 함께 축하해요.
    for (const b of fresh) { const el = box.querySelector('[data-p=vote' + b + ']'); if (el) { restart(el, 'pop'); if (el.offsetParent) confetti(el); } }
  }
  // 열린 시간이 끝나면 새로 고치지 않아도 추천 버튼과 회색 표시가 돌아와요.
  const voteEnd = () => { let over = false; for (const v of Object.values((G && G.votes) || {})) if (v && v.until && v.until <= Date.now()) { v.until = null; v.open = !v.on || !!v.always; over = true; } if (over) { buildNav(); mark(); } };
  setInterval(voteEnd, 15000); document.addEventListener('visibilitychange', () => { if (!document.hidden) voteEnd(); });
  const pick = p => { clearQ(); go(p); scrollTo(0, 0); };
  buildNav = function () {
    const nav = $('nav'); if (!nav || !G) return; paintVote();
    const box = nav.querySelector('.ak-ml'), y = nav.scrollTop, key = guildId + curBot;
    if (q.trim()) {
      const f = search(q);
      box.innerHTML = f.length ? '<div class="ak-g">' + f.map(x => itemBtn(x.s.p)).join('') + '</div>' : '<p class="navnote">찾는 메뉴가 없어요. 다른 말로 적어 볼까요?</p>';
    } else {
      const seen = new Set(); // 두 봇을 함께 볼 때 개요, 새 소식, 가이드가 두 번 나오지 않게 해요.
      box.innerHTML = topMenu() + [...shownBots(), 'dev'].map(b => {
        const s = BOT_OF(b).map(g => [g, subsOf(g).map(x => x.p).filter(p => !isVote(p) && !seen.has(p) && seen.add(p))]).filter(x => x[1].length); if (!s.length) return '';
        return (curBot === 'all' && b !== 'dev' ? '<p class="ak-who">' + face(b) + esc(BOTS[b].name) + '</p>' : '') + s.map(([g, ps]) => '<div class="ak-g" role="group" aria-label="' + esc(g.name) + '"><p>' + esc(g.name) + '</p>' + ps.map(itemBtn).join('') + '</div>').join('');
      }).join('');
      if (curBot === 'manager' && !canAll()) box.insertAdjacentHTML('beforeend', '<p class="navnote">다른 메뉴는 매니저이거나 기능을 맡은 사람에게만 보여요.</p>');
    }
    grown = q.trim() ? grown : wide;
    // 컴퓨터에서는 누르면 화면도 같이 열리고, 휴대폰에서는 먼저 펼쳐서 고르게 해요.
    for (const b of box.querySelectorAll('.ak-i')) b.onclick = () => { const p = b.dataset.p, more = !q.trim() && kids(p).length; if (more && (narrow.matches || p === page)) spread(wide === p ? '' : p); else pick(p); };
    for (const b of box.querySelectorAll('.ak-ti')) b.onclick = () => pick(b.dataset.top);
    // 봇이나 서버를 바꾸면 목록이 차례로 들어와요.
    if (lastNav && lastNav !== key) { nav.scrollTop = 0; restart(box, 'fresh'); clearTimeout(box._f); box._f = setTimeout(() => box.classList.remove('fresh'), 900); [...box.querySelectorAll('.ak-i')].slice(0, 18).forEach((b, i) => b.style.setProperty('--i', i)); } else { nav.scrollTop = y; box.classList.remove('fresh'); }
    lastNav = key;
  };
  function clearQ() { q = ''; const i = $('navq'); if (i) { i.value = ''; i.parentNode.classList.remove('has'); } }

  // ── 봇 바꾸기 ──
  botUi = function () {
    botNames(); R.dataset.bot = curBot; const sw = $('botsw'); if (!sw || !G) return;
    const row = (b, tip, on, body) => '<button type="button" role="tab" aria-selected="' + on + '" data-b="' + b + '" title="' + esc(tip) + '">' + body + '</button>';
    sw.innerHTML = ['member', 'manager'].map(b => { const st = botState(b); return row(b, BOTS[b].name + ' · ' + st.text, b === curBot, '<span class="fc">' + face(b) + (st.ok ? '' : '<i class="bd ' + st.dot + '"></i>') + '</span><small>' + esc(BOTS[b].name) + '</small>'); }).join('')
      + (canAll() ? row('all', '통합 관리: 두 봇의 메뉴를 함께 봐요', curBot === 'all', '<span class="fc two">' + face('member') + face('manager') + '</span><small>둘 다</small>') : '');
    for (const b of sw.children) b.onclick = () => { clearQ(); inList(() => setBot(b.dataset.b)); const now = document.querySelector('#botsw [data-b="' + curBot + '"]'); if (now) { now.focus({ preventScroll: true }); restart(now, 'hop'); } };
    const im = $('ak_char'); if (im) im.className = 'ak-pic ' + curBot;
    const c = $('content'), nb = curBot === 'all' ? PAGE_BOT[page] : curBot; if (!c || !nb) return; const st = botState(nb);
    if (!st.ok) c.insertAdjacentHTML('afterbegin', '<div class="note bnote"><span>' + esc(st.text) + '</span>' + (st.invite && canAll() ? '<a href="' + esc(st.invite) + '" target="_blank" rel="noopener"><button class="small primary">' + esc(BOTS[nb].name) + ' 초대하기</button></a>' : '') + '</div>');
  };

  // ── 화면 읽기 프로그램이 읽을 칸 이름 ──
  // 이름표가 없는 칸은 바로 앞이나 같은 줄에 적힌 글을 이름으로 붙여요. 화면을 다시 그릴 때마다 새 칸만 확인해요.
  const plain = el => { if (!el) return ''; const c = el.cloneNode(true); for (const x of c.querySelectorAll('input,select,textarea,button,output,script,style,svg,.badge')) x.remove(); return c.textContent.replace(/\s+/g, ' ').trim().slice(0, 80); };
  const fieldName = el => {
    for (let e = el, n = 0; e && n < 5 && e.id !== 'content' && e.id !== 'modal'; e = e.parentElement, n++) {
      for (let p = e.previousElementSibling; p; p = p.previousElementSibling) { if (p.matches('p,.empty')) continue; const t = plain(p.querySelector('h2,h3,b,label') || p); if (t) return t; }
      if (e.classList.contains('card') || el.placeholder) break;
    }
    return el.placeholder || plain(el.closest('.card')?.querySelector('h2,h3')) || pageName(page);
  };
  function nameFields(root) {
    if (!root) return; let wait = false;
    const run = () => {
      wait = false;
      for (const el of root.querySelectorAll('input:not([type=hidden]),select,textarea')) {
        if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.title || [...(el.labels || [])].some(l => plain(l))) continue;
        el.setAttribute('aria-label', fieldName(el));
      }
    };
    new MutationObserver(() => { if (!wait) { wait = true; requestAnimationFrame(run); } }).observe(root, { childList: true, subtree: true }); run();
  }

  // ── 틀 ──
  // 휴대폰에서는 메뉴 목록이 첫 화면이고, 메뉴를 누르면 설정 화면이 오른쪽에서 들어와요.
  // 방문 기록은 [목록] → [설정] 순서로 쌓여서, 뒤로 가기를 누르면 목록으로 돌아와요. 목록 자리는 history.state.menu로 알아봐요.
  const atList = () => !!(history.state && history.state.menu);
  const openList = () => { const s = $('side'); if (s) s.classList.add('open'); mark(); };
  /** 목록에서 봇이나 서버를 바꿔도 목록에 그대로 있어요. */
  const inList = fn => { const s = $('side'), stay = narrow.matches && s && s.classList.contains('open'); fn(); if (stay) { history.replaceState({ menu: 1 }, ''); s.classList.add('open'); } };
  addEventListener('popstate', () => {
    const s = $('side'); if (!s) return;
    if (atList() && narrow.matches) { history.replaceState({ menu: 1 }, '', '#' + page); openList(); } else s.classList.remove('open');
  });
  { const _go = go; go = function (p) { if (atList()) { if (narrow.matches) history.pushState(null, '', '#' + p); else history.replaceState(null, '', '#' + p); } _go(p); }; }
  { const _pick = pickGuild; pickGuild = function (id) { inList(() => _pick(id)); }; }
  const newShell = function () {
    _shell(); adopt(); const side = $('side'), srv = side.querySelector('.srv'), foot = side.querySelector('.foot'), nav = $('nav');
    side.className = 'ak-side'; side.replaceChildren(); side.setAttribute('aria-label', '메뉴');
    side.innerHTML = '<div class="ak-one"><div id="botsw" class="ak-rail" role="tablist" aria-label="봇 고르기"></div></div><div class="ak-list"></div>';
    const list = side.lastChild; side.firstChild.appendChild(srv);
    list.insertAdjacentHTML('beforeend', '<div id="ak_vote" class="ak-vote"></div><div class="ak-find" role="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="navq" type="text" placeholder="메뉴 찾기" aria-label="메뉴 찾기" autocomplete="off"><button type="button" class="ak-nx" aria-label="찾는 말 지우기">✕</button></div>');
    nav.innerHTML = '<i class="ak-hl" aria-hidden="true"></i><div class="ak-ml"></div>'; list.append(nav, foot);
    const i = $('navq'), box = i.parentNode, sync = () => { q = i.value; box.classList.toggle('has', !!q); buildNav(); mark(); };
    i.addEventListener('input', sync);
    i.addEventListener('keydown', e => { if (e.key === 'Enter') { const b = nav.querySelector('.ak-i:not([disabled])'); if (b && q.trim()) { i.blur(); b.click(); } } else if (e.key === 'Escape') { clearQ(); sync(); i.blur(); } });
    box.querySelector('.ak-nx').onclick = () => { i.value = ''; sync(); i.focus(); };
    const mb = document.querySelector('main .top .menu'); mb.removeAttribute('onclick'); mb.setAttribute('aria-label', '메뉴 목록으로 돌아가기');
    mb.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>메뉴'; mb.insertAdjacentHTML('afterend', '<b id="ak_here"></b><button type="button" id="ak_hv" class="ak-hv">' + HEART + '추천</button>'); $('ak_hv').onclick = () => pick($('ak_hv').dataset.to || 'votemember');
    mb.onclick = () => { if (!atList()) history.pushState({ menu: 1 }, ''); openList(); };
    document.querySelector('main').insertAdjacentHTML('beforeend', '<p class="ak-legal"><a href="/privacy">개인정보 처리방침</a> · <a href="/terms">이용약관</a> · <a href="https://discord.gg/593ju2EKsn" target="_blank" rel="noopener">지원 서버</a> · <button type="button" onclick="askWithdraw()">동의 취소</button></p><div id="ak_char" class="ak-pic" aria-hidden="true">' + pic('member') + pic('manager') + '</div>'); nameFields(document.querySelector('main')); nameFields($('modal'));
    // 바로 가기 주소로 특정 화면을 열었을 때는 그 화면을 먼저 보여요.
    if (narrow.matches && page === 'overview') { history.replaceState({ menu: 1 }, ''); openList(); }
  };
  // 지금 화면 표시. 색 칸이 이전 자리에서 새 자리로 미끄러져요.
  const mark = () => {
    const nav = $('nav'), hl = nav && nav.querySelector('.ak-hl'); if (!hl) return; let cur = null;
    for (const b of document.querySelectorAll('#nav .ak-i,#ak_vote .ak-v')) { const on = b.dataset.p === page; b.classList.toggle('active', on); if (on) { b.setAttribute('aria-current', 'page'); if (b.matches('.ak-i')) cur = b; } else b.removeAttribute('aria-current'); }
    hl.classList.toggle('on', !!cur); if (!cur) { hopY = null; return; }
    const y = Math.round(cur.getBoundingClientRect().top - nav.getBoundingClientRect().top + nav.scrollTop), moved = hopY !== y; if (hopY === null) { hl.style.transition = 'none'; }
    hl.style.transform = 'translateY(' + y + 'px)'; hl.style.height = cur.offsetHeight + 'px'; if (hopY === null) { void hl.offsetWidth; hl.style.transition = ''; } hopY = y;
    if (moved && (y < nav.scrollTop || y + cur.offsetHeight > nav.scrollTop + nav.clientHeight)) nav.scrollTo({ top: y - nav.clientHeight / 2, behavior: 'instant' });
  };

  let was = '';
  const _render = render;
  render = function () {
    if (!G) return; W = [];
    if (curBot === 'all' && !canAll()) curBot = 'member';
    if (!allowed(page)) page = 'overview';
    // 다른 봇의 메뉴를 열면 그 봇으로 바꿔요.
    const g = groupFor(page); if (g && g.bot !== 'dev' && curBot !== 'all' && g.bot !== curBot) { curBot = g.bot; localStorage.setItem('bot', curBot); }
    R.dataset.bot = curBot;
    if (page !== was) { was = page; wide = kids(page).length ? page : ''; }
    _render(); mark(); if (window.CLOUD) CLOUD.paint(true);
    // 머리말과 똑같은 설명이 바로 아래에 또 나오면 지워요.
    const same = document.querySelector('#content .ak-head~.intro>p'), info = document.querySelector('#content .ak-info');
    if (same && info && !same.children.length && norm(same.textContent) === norm(info.textContent)) { const box = same.parentNode; same.remove(); if (![...box.children].some(e => e.tagName !== 'H1')) box.style.display = 'none'; }
    const h = $('ak_here'); if (h) h.textContent = pageName(page); kidMark();
  };

  return newShell;
  }

  // ── 로그인 ──
  function login() {
    const face = b => '<img class="ak-face" src="/img/face-' + b + '.webp' + IMG + '" alt="">', err = new URLSearchParams(location.search).get('error');
    root.innerHTML = '<div class="ak-login"><div><p class="ak-lb">' + face('member') + face('manager') + '</p><h1>우리 서버<br>대시보드</h1><p>민쭌봇과 만준봇 설정을 스위치와 버튼으로 바꿔요.<br>내 목소리는 누구나, 서버 설정은 매니저부터 바꿀 수 있어요.</p>' + (err ? '<p class="ak-err" role="alert">' + esc(ERRORS[err] || ERRORS.error) + '</p>' : '') + '<a class="ak-in" href="/auth/login">디스코드로 로그인</a><p class="ak-safe">처음 로그인하면 <a href="/terms" style="color:inherit">이용약관</a>과 <a href="/privacy" style="color:inherit">개인정보 처리방침</a>을 읽고 동의해야 쓸 수 있어요. 만 14세 미만은 보호자가 동의해야 쓸 수 있어요.</p><p class="ak-safe">로그인은 디스코드 공식 화면에서 해요. 이 사이트는 비밀번호를 묻지 않아요.<br>민쭌봇과 만준봇은 개인이 만든 봇이에요. 디스코드가 운영하는 사이트가 아니에요.</p><p style="margin-top:16px;font-size:13px;opacity:.75"><a href="/privacy" style="color:inherit">개인정보 처리방침</a> · <a href="/terms" style="color:inherit">이용약관</a> · <a href="https://discord.gg/593ju2EKsn" target="_blank" rel="noopener" style="color:inherit">지원 서버</a></p></div><img class="ak-l1" src="/img/char-member.webp' + IMG + '" alt=""></div>';
  }
})();
