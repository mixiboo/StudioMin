/* 개발자 설정 왼쪽 메뉴 분할(1번) + 섞은 점검 화면(3번 버튼판 · 5번 문장 · 2번 접히는 세부 조절 · 4번 시간표) */
(() => {
  const TABS = [
    ['maint', '점검'],
    ['speak', '원격으로 말하기'],
    ['members', '멤버 관리'],
    ['voice', '음성채널 관리'],
    ['news', '업데이트 소식'],
    ['vote', '추천하면 열기'],
    ['tts', 'TTS 엔진'],
    ['msg', '메시지 모양'],
    ['viewas', '일반 유저로 보기'],
  ];
  window.DEV_TABS = TABS;
  window.devTab = 'maint';

  /** 왼쪽 메뉴의 작은 점 표시: 걸린 점검이 있거나 켜진 설정이 있으면 알려 줘요. */
  window.devTabOn = id => {
    if (id === 'maint') {
      const m = me?.maintenance;
      if (!m) return false;
      return ['member', 'manager'].some(r => m[r]?.status !== 'off' || Object.keys(m[r]?.features || {}).length > 0);
    }
    if (id === 'msg') return !!(me?.design && me.design.messages);
    if (id === 'viewas') return !!me?.viewAsUser;
    return false;
  };

  // 버튼판에 쓸 짧고 쉬운 기능 이름(없으면 원래 이름 그대로)
  const SHORT = {
    tts: 'TTS 읽기', tempvoice: '음성방', levels: '레벨·랭킹', games_recruit: '게임 모집',
    events: '투표·추첨', fun: '포인트·게임', play: '펫·뱃지', confess: '익명 고민함', info: '기본 기능',
    moderation: '멤버 관리', safety: '보안·신고', stats: '서버 통계', forms: '지원서',
    welcome: '환영·역할', logs: '서버 로그', tickets: '티켓·문의', decor: '서버 꾸미기',
    announce: '공지·메시지', backup: '서버 백업', basic: '기본 명령어',
  };
  const REASONS = [
    '더 빨라지게 고치고 있어요.',
    '새 기능을 넣고 있어요.',
    '안 되는 것을 고치고 있어요.',
    '서버 상태를 점검하고 있어요.',
    '',
  ];
  const STARTS = [
    ['now', '지금부터'],
    ['10', '10분 뒤'],
    ['30', '30분 뒤'],
    ['60', '1시간 뒤'],
    ['custom', '직접 정하기'],
  ];
  const DURS = [
    ['30', '30분'],
    ['60', '1시간'],
    ['120', '2시간'],
    ['360', '6시간'],
    ['0', '끝날 때까지'],
    ['custom', '종료 시각 정하기'],
  ];
  const NOTICES = [
    [0, '안 함'],
    [10, '10분 전'],
    [30, '30분 전'],
    [60, '1시간 전'],
  ];
  const WHERES = [
    ['all', '모든 서버'],
    ['only', '고른 서버만'],
    ['except', '고른 서버 빼고'],
  ];

  // 점검 작성 상태
  const S = {
    picked: new Set(),
    startMode: 'now',
    startCustom: '',
    durMode: '60',
    endCustom: '',
    urgent: false,
    reason: '더 빨라지게 고치고 있어요.',
    parts: [],
    where: 'all',
    guilds: [],
    users: [],
    devPass: true,
    notice: 0,
    pop: '',
    moreOpen: false,
    botOpen: false,
    gQuery: '',
  };

  // ── 시간과 이름 도우미 ──
  const shortName = f => SHORT[f.id] || f.label;
  const allFeats = () => dmData ? [...(dmData.features.member || []), ...(dmData.features.manager || [])] : [];
  const featById = id => allFeats().find(f => f.id === id);
  const featRole = id => (dmData?.features?.member || []).some(f => f.id === id) ? 'member' : 'manager';
  const kstHm = ts => new Date(ts).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: 'numeric', minute: '2-digit' });
  const kstHour = ts => Number(new Date(ts).toLocaleString('en-US', { timeZone: 'Asia/Seoul', hour: 'numeric', hour12: false })) % 24;
  const durText = (startAt, endAt) => {
    if (!endAt) return '끝날 때까지';
    const m = Math.max(1, Math.round((endAt - startAt) / 60000));
    if (m < 60) return m + '분';
    const h = Math.floor(m / 60), r = m % 60;
    return r ? h + '시간 ' + r + '분' : h + '시간';
  };
  function resolveTimes(now = Date.now()) {
    let startAt = now;
    if (S.startMode === 'custom') startAt = fromKstInput(S.startCustom) || now;
    else if (S.startMode !== 'now') startAt = now + Number(S.startMode) * 60000;
    let endAt = null;
    if (S.durMode === '0') endAt = null;
    else if (S.durMode === 'custom') endAt = fromKstInput(S.endCustom);
    else endAt = startAt + Number(S.durMode) * 60000;
    return { startAt, endAt };
  }
  function pickedTitle() {
    const ids = [...S.picked];
    if (!ids.length) return '';
    const first = featById(ids[0]);
    const name = first ? shortName(first) : ids[0];
    return ids.length === 1 ? name : name + ' 외 ' + (ids.length - 1) + '개';
  }
  function pickedFullLabel() {
    const ids = [...S.picked];
    if (!ids.length) return '고른 기능';
    const first = featById(ids[0]);
    const name = first ? first.label : ids[0];
    return ids.length === 1 ? name : name + ' 외 ' + (ids.length - 1) + '개';
  }
  function startLabel() {
    if (S.startMode === 'custom') return S.startCustom ? kst(fromKstInput(S.startCustom)) + '부터' : '시각 정하기';
    return (STARTS.find(x => x[0] === S.startMode) || STARTS[0])[1];
  }
  function durLabel() {
    if (S.durMode === 'custom') return S.endCustom ? kst(fromKstInput(S.endCustom)) + '까지' : '끝나는 시각 정하기';
    return (DURS.find(x => x[0] === S.durMode) || DURS[1])[1];
  }
  function loadFeatureToForm(id) {
    const m = dmData?.single?.[id];
    S.picked = new Set([id]);
    S.pop = '';
    if (!m) { S.parts = []; return; }
    const now = Date.now();
    S.urgent = !!m.urgent;
    S.reason = m.reason || '';
    S.parts = [...(m.parts || [])];
    S.where = m.where || 'all';
    S.guilds = [...(m.guilds || [])];
    S.users = [...(m.users || [])];
    S.devPass = m.devPass !== false;
    S.notice = m.notice || 0;
    if (m.startAt > now + 60000) {
      S.startMode = 'custom';
      S.startCustom = toKstInput(m.startAt);
    } else {
      S.startMode = 'now';
      S.startCustom = '';
    }
    if (!m.endAt) {
      S.durMode = '0';
      S.endCustom = '';
    } else {
      S.durMode = 'custom';
      S.endCustom = toKstInput(m.endAt);
    }
    if (S.parts.length || S.where !== 'all' || S.users.length || !S.devPass || S.notice) S.moreOpen = true;
  }

  // ── 4번: 지금 점검 + 시간표 막대 ──
  function activeEntries(now) {
    const list = [];
    for (const r of ['member', 'manager']) {
      const b = dmData[r];
      if (b && b.status !== 'off') {
        list.push({
          kind: 'bot', role: r, id: 'bot:' + r,
          name: b.name + ' 전체',
          urgent: !!b.urgent,
          status: b.status === 'active' ? (b.urgent ? 'urgent' : 'active') : 'sched',
          startAt: b.startAt || now,
          endAt: b.endAt,
          reason: b.reason || '',
          tags: b.allowedFeatures?.length ? ['허용 ' + b.allowedFeatures.length + '개'] : [],
          notice: 0,
        });
      }
    }
    for (const [id, m] of Object.entries(dmData.single || {})) {
      const f = featById(id); if (!f) continue;
      const on = maintNow(m);
      const tags = [];
      if (m.parts?.length) {
        const names = m.parts.map(p => ((dmData.parts?.[id] || []).find(x => x.id === p) || {}).label || p);
        tags.push(names.length <= 2 ? names.join('·') : '세부 ' + names.length + '개');
      }
      if (m.where === 'only' && m.guilds?.length) tags.push('서버 ' + m.guilds.length + '곳만');
      else if (m.where === 'except' && m.guilds?.length) tags.push('서버 ' + m.guilds.length + '곳 제외');
      if (m.users?.length) tags.push('예외 ' + m.users.length + '명');
      if (m.devPass === false) tags.push('개발자도 막음');
      if (m.notice) tags.push(m.notice + '분 전 알림');
      list.push({
        kind: 'feat', role: featRole(id), id,
        name: shortName(f),
        urgent: !!m.urgent,
        status: on ? (m.urgent ? 'urgent' : 'active') : 'sched',
        startAt: m.startAt,
        endAt: m.endAt,
        reason: m.reason || '',
        tags,
        notice: m.notice || 0,
      });
    }
    const order = { urgent: 0, active: 1, sched: 2 };
    return list.sort((a, b) => order[a.status] - order[b.status] || a.startAt - b.startAt);
  }

  function timelineHtml(entries, now) {
    if (!entries.length) return '';
    // 현재 시각의 정시부터 최소 8시간(예약이 더 뒤면 최대 12시간까지) 보여 줘요.
    const base = now - (now % 3600000);
    let hours = 8;
    for (const e of entries) {
      const target = e.endAt || e.startAt + 3600000;
      if (target > base + hours * 3600000 && e.startAt < base + 12 * 3600000) {
        hours = Math.min(12, Math.ceil((target - base) / 3600000));
      }
    }
    const span = hours * 3600000, endWin = base + span;
    const pct = t => Math.max(0, Math.min(100, ((t - base) / span) * 100));
    const nowPct = pct(now);
    const ticks = Array.from({ length: hours + 1 }, (_, i) => kstHour(base + i * 3600000) + '시');

    const rows = entries.map(e => {
      const s = e.startAt, end = e.endAt;
      let bar = '';
      if (s >= endWin) {
        bar = '<span class="dm-tl-far">' + esc(kst(s)) + ' 예약</span>';
      } else {
        const left = pct(Math.max(s, base));
        const right = end ? pct(Math.min(end, endWin)) : 100;
        const w = Math.max(4, right - left);
        const pre = e.notice && s > now
          ? (() => {
            const pL = pct(Math.max(s - e.notice * 60000, base)), pR = pct(Math.min(s, endWin));
            return pR > pL ? '<span class="dm-tl-pre" style="left:' + pL.toFixed(2) + '%;width:' + (pR - pL).toFixed(2) + '%" title="' + e.notice + '분 전 미리 알림"></span>' : '';
          })()
          : '';
        const lbl = e.status === 'urgent' ? '긴급 · ' + durText(s, end) : durText(s, end);
        bar = pre + '<span class="dm-tl-bar ' + e.status + (end ? '' : ' open') + '" style="left:' + left.toFixed(2) + '%;width:' + w.toFixed(2) + '%">' + esc(lbl) + '</span>';
      }
      return '<div class="dm-tl-row" data-tl-pick="' + esc(e.id) + '" title="눌러서 바로 고치기"><span class="dm-tl-name">' + esc(e.name) + '</span><div class="dm-tl-track"><span class="dm-tl-now" style="left:' + nowPct.toFixed(2) + '%"></span>' + bar + '</div></div>';
    }).join('');

    return '<div class="dm-tl"><div class="dm-tl-in"><div class="dm-tl-axis"><span>점검 시간표</span><div class="dm-tl-hours">' + ticks.map(t => '<span>' + t + '</span>').join('') + '</div></div>' + rows + '</div></div>';
  }

  function activeSectionHtml(now) {
    const entries = activeEntries(now);
    const onCount = entries.filter(e => e.status !== 'sched').length;
    const schedCount = entries.length - onCount;
    const badge = entries.length
      ? '<div class="dm-pills">' + (onCount ? '<span class="dm-tag active">점검 중 ' + onCount + '개</span>' : '') + (schedCount ? '<span class="dm-tag sched">예약 ' + schedCount + '개</span>' : '') + '</div>'
      : '';
    if (!entries.length) {
      return '<div class="card"><div class="dm-head"><h2>지금 점검</h2></div><div class="dm-calm"><i></i><span>지금 걸린 점검이 없어요. 아래 버튼판에서 멈출 기능을 골라 시작할 수 있어요.</span></div></div>';
    }
    const items = entries.map(e => {
      const badgeCls = e.status, badgeTxt = e.status === 'urgent' ? '긴급 점검' : e.status === 'active' ? '점검 중' : '예약';
      const timeLine = e.status === 'sched'
        ? kst(e.startAt) + ' 시작 · ' + (e.endAt ? kstHm(e.endAt) + ' 끝나요' : '끝날 때까지')
        : (e.endAt ? kst(e.endAt) + '에 끝나요' : '직접 끝낼 때까지 멈춰요');
      return '<div class="dm-item"><div class="dm-item-body"><div class="dm-item-top"><b>' + esc(e.name) + '</b><span class="dm-tag ' + badgeCls + '">' + badgeTxt + '</span>'
        + e.tags.map(t => '<span class="dm-tag soft">' + esc(t) + '</span>').join('')
        + '</div><div class="dm-item-meta">' + esc(timeLine) + (e.reason ? ' · ' + esc(e.reason) : '') + '</div></div>'
        + '<div class="dm-item-acts">'
        + '<button type="button" class="small" data-ext="' + esc(e.id) + '">30분 더</button>'
        + (e.kind === 'feat' ? '<button type="button" class="small" data-edit="' + esc(e.id) + '">고치기</button>' : '')
        + '<button type="button" class="small danger" data-off="' + esc(e.id) + '">' + (e.status === 'sched' ? '예약 취소' : '끝내기') + '</button>'
        + '</div></div>';
    }).join('');
    return '<div class="card"><div class="dm-head"><h2>지금 점검</h2>' + badge + '</div>' + timelineHtml(entries, now) + '<div class="dm-list">' + items + '</div></div>';
  }

  // ── 3번: 버튼판 ──
  function tileHtml(f, role) {
    const m = dmData.single?.[f.id], bot = dmData[role];
    const botHit = bot?.status === 'active' && !(bot.allowedFeatures || []).includes(f.id);
    const on = m && maintNow(m);
    const picked = S.picked.has(f.id);
    let cls = '', statusTxt = '괜찮아요';
    if (on) {
      cls = m.urgent ? 'is-urgent' : 'is-active';
      statusTxt = m.endAt ? kstHm(m.endAt) + '까지' : (m.urgent ? '긴급 점검 중' : '점검 중');
      if (m.parts?.length) statusTxt += ' · 일부';
    } else if (m) {
      cls = 'is-sched';
      statusTxt = kstHm(m.startAt) + ' 예약';
    } else if (botHit) {
      cls = bot.urgent ? 'is-urgent' : 'is-active';
      statusTxt = '봇 전체 점검';
    }
    return '<button type="button" class="dm-tile ' + cls + (picked ? ' is-picked' : '') + '" data-pick="' + esc(f.id) + '" aria-pressed="' + picked + '" title="' + esc(f.label + ' — ' + f.desc) + '">'
      + '<span class="dm-chk" aria-hidden="true">✓</span>'
      + '<b>' + esc(shortName(f)) + '</b><small>' + esc(statusTxt) + '</small></button>';
  }
  function boardGroupHtml(role) {
    const feats = dmData.features[role] || [];
    const allPicked = feats.length > 0 && feats.every(f => S.picked.has(f.id));
    return '<div class="dm-group"><div class="dm-ghead"><h3>' + esc(dmData[role].name) + '</h3>'
      + '<button type="button" class="small" data-pickall="' + role + '">' + (allPicked ? '선택 비우기' : '모두 고르기') + '</button></div>'
      + '<div class="dm-board">' + feats.map(f => tileHtml(f, role)).join('') + '</div></div>';
  }
  function boardSectionHtml() {
    const count = S.picked.size;
    return '<div class="card" id="dm_board"><div class="dm-head"><h2>멈출 기능을 눌러 주세요</h2></div>'
      + '<p class="dm-sub">노란 칸은 점검 중, 빨간 칸은 긴급 점검, 파란 칸은 예약이에요. 여러 개를 한꺼번에 골라 시작할 수 있어요.</p>'
      + boardGroupHtml('member') + boardGroupHtml('manager')
      + (count ? '<div class="dm-pickbar"><span><b>' + count + '개</b> 골랐어요: ' + esc(pickedTitle()) + '</span><button type="button" class="small" id="dm_clear_pick">선택 비우기</button></div>' : '')
      + '</div>';
  }

  // ── 5번: 문장으로 정하기 + 2번: 접히는 자세한 조절 + 디스코드 미리보기 ──
  function popoverHtml() {
    if (!S.pop) return '';
    if (S.pop === 'start') {
      return '<div class="dm-pop"><div class="dm-pop-title">언제 시작할까요?</div><div class="dm-chips">'
        + STARTS.map(([k, n]) => '<button type="button" class="dm-chip' + (S.startMode === k ? ' on' : '') + '" data-st="' + k + '">' + n + '</button>').join('')
        + '</div>'
        + (S.startMode === 'custom' ? '<div class="dm-pop-field"><input id="dm_start_in" type="datetime-local" value="' + esc(S.startCustom || toKstInput(Date.now() + 600000)) + '"></div>' : '')
        + '</div>';
    }
    if (S.pop === 'dur') {
      return '<div class="dm-pop"><div class="dm-pop-title">얼마나 멈출까요?</div><div class="dm-chips">'
        + DURS.map(([k, n]) => '<button type="button" class="dm-chip' + (S.durMode === k ? ' on' : '') + '" data-du="' + k + '">' + n + '</button>').join('')
        + '</div>'
        + (S.durMode === 'custom' ? '<div class="dm-pop-field"><input id="dm_end_in" type="datetime-local" value="' + esc(S.endCustom || toKstInput(Date.now() + 3600000)) + '"></div>' : '')
        + '</div>';
    }
    if (S.pop === 'kind') {
      return '<div class="dm-pop"><div class="dm-pop-title">어느 점검으로 알릴까요?</div><div class="dm-chips">'
        + '<button type="button" class="dm-chip' + (!S.urgent ? ' on' : '') + '" data-ur="0">🛠️ 일반 점검 (노란색)</button>'
        + '<button type="button" class="dm-chip urgent' + (S.urgent ? ' on' : '') + '" data-ur="1">🚨 긴급 점검 (빨간색)</button>'
        + '</div></div>';
    }
    if (S.pop === 'reason') {
      return '<div class="dm-pop"><div class="dm-pop-title">이유를 고르거나 직접 적어 주세요 (최대 200자)</div><div class="dm-chips">'
        + REASONS.map(r => '<button type="button" class="dm-chip' + (S.reason === r ? ' on' : '') + '" data-rs="' + esc(r) + '">' + (r || '사유 적지 않기') + '</button>').join('')
        + '</div><div class="dm-pop-field"><input id="dm_reason_in" maxlength="200" value="' + esc(S.reason) + '" placeholder="예: 목소리를 더 빠르게 고치고 있어요."></div></div>';
    }
    return '';
  }

  function moreSummaryTags() {
    const tags = [];
    if (S.parts.length) tags.push('세부 ' + S.parts.length + '개');
    if (S.notice) tags.push(S.notice + '분 전 알림');
    if (S.where === 'only' && S.guilds.length) tags.push('서버 ' + S.guilds.length + '곳만');
    else if (S.where === 'except' && S.guilds.length) tags.push('서버 ' + S.guilds.length + '곳 제외');
    if (S.users.length) tags.push('예외 ' + S.users.length + '명');
    if (!S.devPass) tags.push('개발자도 막기');
    return tags;
  }

  function moreDetailsHtml() {
    const ids = [...S.picked];
    const singleId = ids.length === 1 ? ids[0] : '';
    const partList = singleId ? (dmData.parts?.[singleId] || []) : [];
    const partsBlock = singleId && partList.length
      ? '<div class="dm-sec"><b>세부 항목 (일부만 멈추기)</b><div class="dm-chips">'
        + partList.map(p => '<button type="button" class="dm-chip' + (S.parts.includes(p.id) ? ' on' : '') + '" data-part="' + esc(p.id) + '">' + esc(p.label) + '</button>').join('')
        + '</div><small>아무것도 고르지 않으면 이 기능 전체가 멈춰요.</small></div>'
      : '<div class="dm-sec"><b>세부 항목 (일부만 멈추기)</b><small>' + (ids.length > 1 ? '여러 기능을 한꺼번에 고르면 각 기능 전체가 멈춰요. 일부만 멈추려면 기능 하나만 골라 주세요.' : '위 버튼판에서 기능 하나를 고르면 안쪽 세부 항목을 고를 수 있어요.') + '</small></div>';

    const noticeBlock = '<div class="dm-sec"><b>미리 알림</b><div class="dm-chips">'
      + NOTICES.map(([m, label]) => '<button type="button" class="dm-chip' + (S.notice === m ? ' on' : '') + '" data-nt="' + m + '">' + label + '</button>').join('')
      + '</div><small>시작을 나중에로 예약했을 때, 시작 전 이 시간부터 패널과 대시보드에 곧 점검한다는 안내를 먼저 띄워요.</small></div>';

    const guilds = dmData.guilds || [];
    const q = S.gQuery.trim().toLowerCase();
    const shownGuilds = q ? guilds.filter(g => g.name.toLowerCase().includes(q) || g.id.includes(q)) : guilds;
    const whereBlock = '<div class="dm-sec"><b>멈출 곳 (서버)</b><div class="dm-chips">'
      + WHERES.map(([w, label]) => '<button type="button" class="dm-chip' + (S.where === w ? ' on' : '') + '" data-wh="' + w + '">' + label + '</button>').join('')
      + '</div>'
      + (S.where !== 'all'
        ? (guilds.length > 8 ? '<div class="dm-urow"><input id="dm_gq" value="' + esc(S.gQuery) + '" placeholder="서버 이름으로 찾기"></div>' : '')
          + '<div class="dm-glist">' + (shownGuilds.length
            ? shownGuilds.map(g => '<button type="button" class="dm-chip' + (S.guilds.includes(g.id) ? ' on' : '') + '" data-gid="' + esc(g.id) + '">' + esc(g.name) + '</button>').join('')
            : '<span class="muted">맞는 서버가 없어요.</span>') + '</div>'
          + '<small>' + (S.guilds.length ? S.guilds.length + '곳 골랐어요.' : '서버를 하나 이상 골라 주세요.') + '</small>'
        : '<small>봇이 들어간 모든 서버에 적용돼요.</small>')
      + '</div>';

    const usersBlock = '<div class="dm-sec"><b>점검 중에도 쓸 사람 (예외)</b>'
      + '<label class="check" style="margin:4px 0 8px"><input type="checkbox" id="dm_devpass"' + (S.devPass ? ' checked' : '') + '>개발자 계정은 점검 중에도 쓰기</label>'
      + '<div class="dm-urow"><input id="dm_user_in" placeholder="디스코드 사용자 ID (예: 123456789012345678)"><button type="button" class="small" id="dm_user_add">추가</button></div>'
      + (S.users.length ? '<div class="dm-uchips">' + S.users.map(u => '<span class="dm-uchip">' + esc(u) + '<button type="button" data-udel="' + esc(u) + '" aria-label="빼기">✕</button></span>').join('') + '</div>' : '')
      + '<small>여기에 적은 사람은 점검 중에도 명령어, 버튼, 대시보드를 그대로 쓸 수 있어요.</small></div>';

    const tags = moreSummaryTags();
    return '<details class="dm-more" id="dm_more"' + (S.moreOpen ? ' open' : '') + '><summary><span>자세히 조절하기</span>'
      + tags.map(t => '<span class="dm-tag soft">' + esc(t) + '</span>').join('')
      + '</summary><div class="dm-more-body">' + partsBlock + noticeBlock + whereBlock + usersBlock + '</div></details>';
  }

  function discordPreviewHtml(now = Date.now()) {
    const { startAt, endAt } = resolveTimes(now);
    const titleName = pickedFullLabel();
    const ids = [...S.picked];
    const singleId = ids.length === 1 ? ids[0] : '';
    const partNames = singleId && S.parts.length
      ? S.parts.map(p => ((dmData?.parts?.[singleId] || []).find(x => x.id === p) || {}).label || p)
      : [];
    const notes = [];
    if (S.notice && startAt > now) {
      notes.push('⏰ 시작 ' + S.notice + '분 전(' + kst(Math.max(now, startAt - S.notice * 60000)) + ')부터 패널 아래에 미리 알림 카드가 먼저 붙어요.');
    }
    if (S.where === 'only' && S.guilds.length) notes.push('📍 고른 서버 ' + S.guilds.length + '곳에서만 멈춰요.');
    else if (S.where === 'except' && S.guilds.length) notes.push('📍 고른 서버 ' + S.guilds.length + '곳을 빼고 멈춰요.');
    if (S.users.length) notes.push('👤 예외 사용자 ' + S.users.length + '명은 점검 중에도 쓸 수 있어요.');
    if (!S.devPass) notes.push('🔒 개발자 계정도 점검 중에는 막혀요.');

    return '<div class="dm-dc' + (S.urgent ? ' urgent' : '') + '">'
      + '<div class="dm-dc-t">' + (S.urgent ? '🚨 ' : '🛠️ ') + esc(titleName) + ' 기능은 ' + (S.urgent ? '긴급 점검중' : '점검중') + '입니다.</div>'
      + '<div class="dm-dc-f"><b>점검일시</b><span>' + esc(kst(startAt)) + '</span></div>'
      + '<div class="dm-dc-f"><b>점검종료</b><span>' + esc(endAt ? kst(endAt) : '아직 정해지지 않았어요') + '</span></div>'
      + (partNames.length ? '<div class="dm-dc-f"><b>점검항목</b><span>' + esc(partNames.join(', ')) + '</span></div>' : '')
      + (S.reason.trim() ? '<div class="dm-dc-f"><b>점검사유</b><span>' + esc(S.reason.trim()) + '</span></div>' : '')
      + '<div class="dm-dc-ft">점검하는 동안 이 기능은 잠시 멈춰요. 끝나면 저절로 다시 열려요.</div>'
      + '</div>'
      + (notes.length ? '<div class="dm-dc-note">' + notes.map(esc).join('<br>') + '</div>' : '');
  }

  function composeSectionHtml(now) {
    const picked = pickedTitle();
    const { startAt } = resolveTimes(now);
    const isSched = startAt > now + 30000;
    const anyPickedActive = [...S.picked].some(id => dmData.single?.[id]);
    const goLabel = S.urgent
      ? (isSched ? '긴급 점검 예약하기' : '긴급 점검 시작하기')
      : (isSched ? '점검 예약하기' : '점검 시작하기');

    const sent = '<div class="dm-sent">'
      + '<button type="button" class="dm-w' + (picked ? '' : ' empty') + '" data-pop="feat">' + esc(picked || '위에서 기능 고르기') + '</button> 기능을 '
      + '<button type="button" class="dm-w' + (S.pop === 'start' ? ' open' : '') + '" data-pop="start">' + esc(startLabel()) + ' ▾</button> '
      + '<button type="button" class="dm-w' + (S.pop === 'dur' ? ' open' : '') + '" data-pop="dur">' + esc(durLabel()) + ' ▾</button> 동안 '
      + '<button type="button" class="dm-w' + (S.urgent ? ' urgent' : '') + (S.pop === 'kind' ? ' open' : '') + '" data-pop="kind">' + (S.urgent ? '긴급 점검' : '점검') + ' ▾</button>할게요.<br>'
      + '이유는 <button type="button" id="dm_w_reason" class="dm-w' + (S.pop === 'reason' ? ' open' : '') + (S.reason.trim() ? '' : ' empty') + '" data-pop="reason">' + esc(S.reason.trim() || '사유 적지 않기') + ' ▾</button>예요.'
      + '</div>';

    return '<div class="dm-compose" id="dm_compose">'
      + '<div class="card"><div class="dm-head"><h2>점검 정하기</h2></div>'
      + sent + popoverHtml() + moreDetailsHtml()
      + '<div class="dm-go-row">'
      + '<button type="button" class="primary' + (S.urgent ? ' urgent' : '') + '" id="dm_apply"' + (S.picked.size ? '' : ' disabled') + '>' + goLabel + '</button>'
      + (anyPickedActive ? '<button type="button" class="danger" id="dm_stop_picked">고른 기능 점검 끝내기</button>' : '')
      + '</div></div>'
      + '<div class="card"><div class="dm-head"><h2>디스코드에는 이렇게 보여요</h2></div><div id="dm_preview">' + discordPreviewHtml(now) + '</div></div>'
      + '</div>';
  }

  function botWideHtml() {
    const anyBot = dmData.member?.status !== 'off' || dmData.manager?.status !== 'off';
    return '<details class="card dm-botwide" id="dm_botwide"' + (S.botOpen || anyBot ? ' open' : '') + '>'
      + '<summary><span>봇 전체 점검 (허용할 기능만 남기고 모두 멈추기)</span>' + (anyBot ? '<span class="dm-tag active">켜짐</span>' : '') + '</summary>'
      + '<div class="dm-botwide-body"><div class="grid mt-grid">' + dmCard('member') + dmCard('manager') + '</div></div>'
      + '</details>';
  }

  function updateLivePreview() {
    const pv = $('dm_preview'); if (pv) pv.innerHTML = discordPreviewHtml();
    const rw = $('dm_w_reason');
    if (rw) {
      rw.textContent = (S.reason.trim() || '사유 적지 않기') + ' ▾';
      rw.classList.toggle('empty', !S.reason.trim());
    }
  }

  // ── 서버 저장 후 공통 마무리 ──
  async function afterSave(nextData, msg) {
    dmData = nextData;
    me = await api('/api/me');
    maintRender();
    if ($('maint')) $('maint').innerHTML = ['member', 'manager'].map(maintBanner).concat(maintSoonBanners()).join('');
    maintWatch();
    buildNav();
    botUi();
    railUi();
    if (window.SUBS?.mark) SUBS.mark();
    if (msg) toast(msg);
  }
  maintAfter = async function () {
    me = await api('/api/me');
    maintRender();
    if ($('maint')) $('maint').innerHTML = ['member', 'manager'].map(maintBanner).concat(maintSoonBanners()).join('');
    maintWatch();
    buildNav();
    botUi();
    railUi();
    if (window.SUBS?.mark) SUBS.mark();
  };

  maintRender = function () {
    const el = $('dmaint'); if (!el) return;
    if (!dmData) { el.innerHTML = '<div class="empty">불러오는 중…</div>'; return; }
    const now = Date.now();
    el.innerHTML = '<div class="dm-wrap">'
      + activeSectionHtml(now)
      + boardSectionHtml()
      + composeSectionHtml(now)
      + botWideHtml()
      + '</div>';

    // 지금 점검 & 시간표 동작
    for (const b of el.querySelectorAll('[data-tl-pick],[data-edit]')) b.onclick = () => {
      const id = b.dataset.tlPick || b.dataset.edit;
      if (id.startsWith('bot:')) { S.botOpen = true; maintRender(); $('dm_botwide')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      loadFeatureToForm(id);
      maintRender();
      $('dm_compose')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };
    for (const b of el.querySelectorAll('[data-ext]')) b.onclick = async () => {
      const id = b.dataset.ext; b.disabled = true;
      try {
        const body = id.startsWith('bot:') ? { role: id.slice(4), minutes: 30 } : { features: [id], minutes: 30 };
        const r = (await act('dev.maintenance.extend', body)).result;
        await afterSave(r, '점검 시간을 30분 늘렸어요.');
      } catch (x) { toast(x.message, 1); b.disabled = false; }
    };
    for (const b of el.querySelectorAll('[data-off]')) b.onclick = async () => {
      const id = b.dataset.off; b.disabled = true;
      try {
        const r = id.startsWith('bot:')
          ? (await act('dev.maintenance.set', { role: id.slice(4), reset: true })).result
          : (await act('dev.maintenance.feature', { features: [id], off: true })).result;
        await afterSave(r, '점검을 끝냈어요.');
      } catch (x) { toast(x.message, 1); b.disabled = false; }
    };

    // 3번 버튼판 동작
    for (const b of el.querySelectorAll('[data-pick]')) b.onclick = () => {
      const id = b.dataset.pick;
      if (S.picked.has(id)) {
        S.picked.delete(id);
        if (S.picked.size !== 1) S.parts = [];
      } else {
        S.picked.add(id);
        if (S.picked.size === 1 && dmData.single?.[id]) loadFeatureToForm(id);
        else if (S.picked.size !== 1) S.parts = [];
      }
      maintRender();
    };
    for (const b of el.querySelectorAll('[data-pickall]')) b.onclick = () => {
      const list = dmData.features[b.dataset.pickall] || [];
      const allOn = list.length > 0 && list.every(f => S.picked.has(f.id));
      for (const f of list) allOn ? S.picked.delete(f.id) : S.picked.add(f.id);
      if (S.picked.size !== 1) S.parts = [];
      maintRender();
    };
    if ($('dm_clear_pick')) $('dm_clear_pick').onclick = () => { S.picked.clear(); S.parts = []; maintRender(); };

    // 5번 문장 단어 클릭 & 팝오버 동작
    for (const b of el.querySelectorAll('[data-pop]')) b.onclick = () => {
      const k = b.dataset.pop;
      if (k === 'feat') { $('dm_board')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      S.pop = S.pop === k ? '' : k;
      maintRender();
      if (S.pop === 'reason') $('dm_reason_in')?.focus({ preventScroll: true });
    };
    for (const b of el.querySelectorAll('[data-st]')) b.onclick = () => {
      S.startMode = b.dataset.st;
      if (S.startMode === 'custom' && !S.startCustom) S.startCustom = toKstInput(Date.now() + 600000);
      if (S.startMode !== 'custom') S.pop = '';
      maintRender();
    };
    if ($('dm_start_in')) $('dm_start_in').onchange = e => { S.startCustom = e.target.value; maintRender(); };
    for (const b of el.querySelectorAll('[data-du]')) b.onclick = () => {
      S.durMode = b.dataset.du;
      if (S.durMode === 'custom' && !S.endCustom) S.endCustom = toKstInput(Date.now() + 3600000);
      if (S.durMode !== 'custom') S.pop = '';
      maintRender();
    };
    if ($('dm_end_in')) $('dm_end_in').onchange = e => { S.endCustom = e.target.value; maintRender(); };
    for (const b of el.querySelectorAll('[data-ur]')) b.onclick = () => { S.urgent = b.dataset.ur === '1'; S.pop = ''; maintRender(); };
    for (const b of el.querySelectorAll('[data-rs]')) b.onclick = () => { S.reason = b.dataset.rs; S.pop = ''; maintRender(); };
    if ($('dm_reason_in')) $('dm_reason_in').oninput = e => { S.reason = e.target.value; updateLivePreview(); };

    // 2번 접히는 자세한 조절 동작
    if ($('dm_more')) $('dm_more').ontoggle = e => { S.moreOpen = e.target.open; };
    for (const b of el.querySelectorAll('[data-part]')) b.onclick = () => {
      const p = b.dataset.part;
      S.parts = S.parts.includes(p) ? S.parts.filter(x => x !== p) : [...S.parts, p];
      maintRender();
    };
    for (const b of el.querySelectorAll('[data-nt]')) b.onclick = () => { S.notice = Number(b.dataset.nt); maintRender(); };
    for (const b of el.querySelectorAll('[data-wh]')) b.onclick = () => { S.where = b.dataset.wh; maintRender(); };
    if ($('dm_gq')) $('dm_gq').oninput = e => { S.gQuery = e.target.value; maintRender(); $('dm_gq')?.focus(); };
    for (const b of el.querySelectorAll('[data-gid]')) b.onclick = () => {
      const id = b.dataset.gid;
      S.guilds = S.guilds.includes(id) ? S.guilds.filter(x => x !== id) : [...S.guilds, id];
      maintRender();
    };
    if ($('dm_devpass')) $('dm_devpass').onchange = e => { S.devPass = e.target.checked; updateLivePreview(); };
    const addUser = () => {
      const inp = $('dm_user_in'); if (!inp) return;
      const found = inp.value.split(/[\s,]+/).map(x => x.trim()).filter(x => /^\d{5,25}$/.test(x));
      if (!found.length) return toast('숫자로 된 디스코드 사용자 ID를 적어 주세요.', 1);
      S.users = [...new Set([...S.users, ...found])];
      maintRender();
    };
    if ($('dm_user_add')) $('dm_user_add').onclick = addUser;
    if ($('dm_user_in')) $('dm_user_in').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addUser(); } };
    for (const b of el.querySelectorAll('[data-udel]')) b.onclick = () => { S.users = S.users.filter(x => x !== b.dataset.udel); maintRender(); };

    // 점검 시작 / 고른 점검 끝내기
    if ($('dm_apply')) $('dm_apply').onclick = async e => {
      const list = [...S.picked]; if (!list.length) return toast('먼저 멈출 기능을 골라 주세요.', 1);
      const { startAt, endAt } = resolveTimes(Date.now());
      e.target.disabled = true;
      try {
        const body = {
          features: list,
          urgent: S.urgent,
          startAt,
          endAt,
          reason: S.reason.trim(),
          parts: list.length === 1 ? S.parts : [],
          where: S.where,
          guilds: S.where === 'all' ? [] : S.guilds,
          users: S.users,
          devPass: S.devPass,
          notice: S.notice,
        };
        const r = (await act('dev.maintenance.feature', body)).result;
        S.pop = '';
        await afterSave(r, startAt > Date.now() + 30000 ? '점검을 예약했어요.' : '점검을 시작했어요.');
      } catch (x) { toast(x.message, 1); e.target.disabled = false; }
    };
    if ($('dm_stop_picked')) $('dm_stop_picked').onclick = async e => {
      const list = [...S.picked].filter(id => dmData.single?.[id]);
      if (!list.length) return;
      e.target.disabled = true;
      try {
        const r = (await act('dev.maintenance.feature', { features: list, off: true })).result;
        await afterSave(r, '고른 기능의 점검을 끝냈어요.');
      } catch (x) { toast(x.message, 1); e.target.disabled = false; }
    };

    // 접어 둔 봇 전체 점검 동작
    if ($('dm_botwide')) $('dm_botwide').ontoggle = e => { S.botOpen = e.target.open; };
    for (const b of el.querySelectorAll('[data-mq]')) b.onclick = () => {
      const [role, mins] = b.dataset.mq.split(':'), p = 'dm_' + role;
      if (mins === 'off') { $(p + '_on').checked = false; $(p + '_start').value = ''; $(p + '_end').value = ''; return maintSave(role, b); }
      const now2 = Date.now(), m = Number(mins);
      $(p + '_on').checked = true; $(p + '_start').value = toKstInput(now2); $(p + '_end').value = m > 0 ? toKstInput(now2 + m * 60000) : '';
    };
    for (const b of el.querySelectorAll('[data-mfa]')) b.onclick = () => {
      const [role, mode] = b.dataset.mfa.split(':');
      for (const c of el.querySelectorAll('.dm_' + role + '_f')) c.checked = mode === 'all';
    };
    for (const role of ['member', 'manager']) {
      const btn = $('dm_' + role + '_save');
      if (btn) btn.onclick = e => maintSave(role, e.target);
    }
  };

  // ── 1번: 개발자 설정 왼쪽 메뉴 분할 ──
  function tabHtml(tab) {
    if (tab === 'maint') return '<div id="dmaint"><div class="empty">불러오는 중…</div></div>';
    if (tab === 'speak') return rsCard();
    if (tab === 'members') {
      return G.devHere
        ? '<div class="metrics" id="dmetrics">' + devMetrics() + '</div>'
          + '<div class="grid dx-grid"><div class="card"><h2>서버 멤버 <span id="dcount" class="muted"></span></h2><input id="dq" placeholder="이름, 아이디, 사용자 ID로 찾기">'
          + '<div class="row dx-tools"><select id="dsort">' + DSORT.map(([k, n]) => '<option value="' + k + '"' + (k === devSort ? ' selected' : '') + '>' + n + '</option>').join('') + '</select><select id="dfilter">' + DFILTER.map(([k, n]) => '<option value="' + k + '"' + (k === devFilter ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></div>'
          + '<div class="dx-bulk"><label class="dx-all"><input type="checkbox" id="dall"> 보이는 멤버 모두 고르기</label><span id="dselc" class="muted"></span><div class="row"><select id="dbop">' + opt(DBULK.map(([id, label]) => ({ id, label })), '', '여러 명에게 할 작업') + '</select><button class="fit" id="dbrun">실행</button><button class="fit" id="dcsv" title="지금 보이는 목록을 엑셀에서 열 수 있는 CSV로 받아요">CSV 받기</button><button class="fit" id="dref" title="멤버 목록 새로 불러오기">↻</button></div></div>'
          + '<div id="dres" class="list dx-list"><div class="empty">불러오는 중…</div></div></div>'
          + '<div class="card dx-detail" id="dcard">' + devCard() + '</div></div>'
        : '<div class="card" id="dhere"><h2>멤버 관리</h2><div class="empty">멤버 기록 관리는 테스트 서버에서만 쓸 수 있어요. 위에서 테스트 서버를 골라 주세요.</div></div>';
    }
    if (tab === 'voice') {
      return G.devHere
        ? '<div class="card"><h2>음성채널 전체 관리</h2><p class="muted" style="margin:2px 0 8px">서버의 모든 음성채널과 음성방을 관리자가 아니어도 관리해요.</p><div id="dvoice"><div class="empty">불러오는 중…</div></div></div>'
        : '<div class="card"><h2>음성채널 전체 관리</h2><div class="empty">음성채널 전체 관리는 테스트 서버에서만 쓸 수 있어요. 위에서 테스트 서버를 골라 주세요.</div></div>';
    }
    if (tab === 'news') return nrCard();
    if (tab === 'vote') return '<div class="card"><h2>추천하면 열기</h2><div id="dvote"><div class="empty">불러오는 중…</div></div></div>';
    if (tab === 'tts') return '<div class="card"><h2>TTS 엔진 (Azure)</h2><div id="deng"><div class="empty">불러오는 중…</div></div></div>';
    if (tab === 'msg') {
      return '<div class="card" id="ds_card"><h2>디스코드 메시지 모양</h2>'
        + '<label class="check"><input type="checkbox" id="ds_msg"' + (me.design && me.design.messages ? ' checked' : '') + '> 질문과 대답 모양 사용</label>'
        + '<p class="muted">켜면 두 봇이 새로 올리는 메시지의 제목이 모든 서버에서 질문과 대답으로 바뀌어요. 끄면 다음 메시지부터 원래 모양이에요.</p></div>';
    }
    if (tab === 'viewas') {
      return '<div class="card dx-viewas"><div class="grow"><h2 style="margin:0">일반 유저 시점으로 보기</h2>'
        + '<p class="muted" style="margin:4px 0 0">켜면 관리자 권한이 없는 유저가 보는 대시보드를 그대로 볼 수 있어요. 서버 설정 화면은 숨겨지고 실제로도 바꿀 수 없어요. 위쪽 띠의 버튼으로 언제든 돌아와요.</p></div>'
        + sw('dv_viewas', !!me.viewAsUser) + '</div>'
        + botCards();
    }
    return '';
  }

  function bindTab(tab) {
    if (tab === 'maint') { maintLoad(); return; }
    if (tab === 'speak') { rsBind(); return; }
    if (tab === 'news') { nrBind(); return; }
    if (tab === 'vote') { voteLoad(); return; }
    if (tab === 'tts') { engLoad(); return; }
    if (tab === 'msg') {
      const m = $('ds_msg');
      if (m) m.onchange = () => act('dev.design.set', { messages: m.checked }).then(r => { me.design = r.result; toast('저장했어요.'); if (window.SUBS?.mark) SUBS.mark(); }).catch(e => { m.checked = !m.checked; toast(e.message, 1); });
      return;
    }
    if (tab === 'viewas') {
      const v = $('dv_viewas');
      if (v) v.onchange = e => setViewAs(e.target.checked);
      return;
    }
    if (tab === 'members' && G.devHere) {
      $('dq').oninput = devRows;
      $('dsort').onchange = e => { devSort = e.target.value; devRows(); };
      $('dfilter').onchange = e => { devFilter = e.target.value; devRows(); };
      $('dall').onchange = e => { for (const m of devFiltered().slice(0, 500)) e.target.checked ? devSel.add(m.id) : devSel.delete(m.id); devRows(); };
      $('dbrun').onclick = async e => {
        const op = val('dbop'); if (!op) return toast('할 작업을 골라 주세요.', 1);
        if (!devSel.size) return toast('멤버를 먼저 골라 주세요.', 1);
        const n = DBULK.find(x => x[0] === op)[1];
        if (!confirm(devSel.size + '명에게 \'' + n + '\'을(를) 할까요? 되돌릴 수 없어요.')) return;
        e.target.disabled = true;
        try {
          const r = (await act('dev.bulk', { op, userIds: [...devSel] })).result;
          toast(r.done + '명 완료' + (r.failed ? ', ' + r.failed + '명 실패' : '') + '했어요.');
          devSel.clear(); await devLoad(1); if (devUser) devOpen(devUser.id);
        } catch (x) { toast(x.message, 1); } finally { e.target.disabled = false; }
      };
      $('dcsv').onclick = devCsv;
      $('dref').onclick = () => devLoad(1).then(() => toast('멤버 목록을 새로 불러왔어요.'));
      devLoad(); devBind();
      return;
    }
    if (tab === 'voice' && G.devHere) {
      if (dvData) dvRender();
      dvLoad();
    }
  }

  window.devSwitch = id => {
    if (!TABS.some(t => t[0] === id)) id = 'maint';
    window.devTab = id;
    const pane = $('dv_pane');
    if (pane) {
      pane.innerHTML = tabHtml(id);
      bindTab(id);
    }
    for (const b of document.querySelectorAll('#dv_tabs button')) b.classList.toggle('on', b.dataset.dt === id);
    if (window.SUBS?.mark) SUBS.mark();
  };

  VIEWS.dev = () => {
    if (devGuild && devGuild !== guildId) { devUser = null; devList = null; devSel.clear(); }
    const cur = TABS.some(t => t[0] === window.devTab) ? window.devTab : (window.devTab = 'maint');
    const pills = '<div class="dv-tabs" id="dv_tabs" role="tablist" aria-label="개발자 설정 항목">'
      + TABS.map(([id, name]) => '<button type="button" role="tab" data-dt="' + id + '" class="' + (id === cur ? 'on' : '') + '">' + esc(name) + (devTabOn(id) ? '<i></i>' : '') + '</button>').join('')
      + '</div>';
    return pills + '<div class="dv-pane" id="dv_pane">' + tabHtml(cur) + '</div>';
  };
  VIEWS.dev.after = () => {
    for (const b of document.querySelectorAll('#dv_tabs button')) b.onclick = () => window.devSwitch(b.dataset.dt);
    bindTab(window.devTab || 'maint');
    if (window.SUBS?.mark) SUBS.mark();
  };
})();
