// 펫 화면의 쉬운 전투, 한 번에 돌보기, 효과 모음, 개발자 조절. 서버 쪽은 src/services/petEasy.ts와 petDev.ts예요.
// admin.html의 PTV(펫 화면 탭)와 plBtn, plDo를 그대로 써요.
(() => {
  let run = null, dev = null; // run: 방금 한 전투 결과, dev: 개발자 조절에 쓸 목록
  const isDev = () => !!(me && me.developer && !me.viewAsUser && G && G.devHere);
  const chips = l => l.map(x => '<span class="pe-chip" title="' + esc(x.desc) + ' (최대 ' + x.cap + '%)">' + x.emoji + ' ' + esc(x.text) + '</span>').join('');
  window.peEffects = (list, empty) => {
    const part = (battle, name, none) => { const l = list.filter(x => x.battle === battle); return '<div class="pe-ef"><b>' + name + '</b><div>' + (l.length ? chips(l) : '<span class="muted">' + none + '</span>') + '</div></div>'; };
    return part(true, '👕 옷 · 싸울 때', empty ? '옷을 입히면 공격력, 방어력, 체력이 올라요.' : '아직 없어요.') + part(false, '🛋️ 가구 · 키울 때', empty ? '가구를 놓으면 밥, 놀아주기, 포인트 효과가 붙어요.' : '아직 없어요.');
  };
  const careLabel = p => '💛 ' + (p.any ? '한 번에 돌보기' + (p.cost ? ' <small>' + fxN(p.cost) + 'P</small>' : '') : '돌보기 완료');
  const careWhat = p => [p.meals ? '사료 ' + p.meals + '번 주기' : '', p.play ? '놀아 주기' : '', p.trips ? '탐험 간 펫 맞이하기' : ''].filter(Boolean).join(', ');
  const careBtn = (cls = 'primary') => plBtn(careLabel(PT.easy.plan), 'pet.me.care', {}, { cls: cls + ' pe-care', off: !PT.easy.plan.any });
  // 다음 할 일마다 어느 탭을 열지. care는 바로 돌봐요.
  const GO = { fight: 'easy', raid: 'raid', egg: 'dex', points: 'games', rest: 'house' };
  const goBtn = (tab, label, cls = '') => '<button data-pego="' + tab + '" class="' + cls + '">' + label + '</button>';

  function quick() {
    const x = PT.easy, s = x.step, p = x.plan, tab = GO[s.id];
    return '<div class="card pe-now"><span class="pe-big" aria-hidden="true">' + s.emoji + '</span><div class="pe-say"><small class="muted">지금 하면 좋아요</small><b>' + esc(s.text) + '</b>'
      + (p.any ? '<p class="muted">한 번에 돌보기를 누르면 ' + careWhat(p) + '까지 해요.</p>' : '') + '</div>'
      + '<div class="pe-btns">' + (tab ? goBtn(tab, esc(s.button), 'primary') : '') + careBtn(tab ? '' : 'primary') + (tab === 'easy' ? '' : goBtn('easy', '⚡ 쉬운 전투')) + '</div></div>';
  }
  function effectCard() {
    return '<div class="card"><h2>옷과 가구 효과</h2>' + peEffects(PT.easy.effects, true) + '<div class="pe-btns pe-left">' + plBtn('🪄 가진 것으로 자동 꾸미기', 'pet.me.easy.dress', {}, { cls: 'small' }) + goBtn('house', '펫 집에서 더 꾸미기', 'small') + '</div><p class="note">입거나 놓아 둔 동안에만 효과가 나요. 비싼 물건일수록 효과가 커요. 멤버끼리 겨루는 대결에서는 옷 효과를 절반만 반영해요.</p></div>';
  }
  function devCard() {
    if (!isDev() || !PL.pet) return '';
    const v = { points: PT.points, level: PL.pet.level, stars: PL.pet.stars, full: PL.pet.full, happy: PL.pet.happy, energy: PT.energy.value, trophy: PT.me.trophy };
    return '<div class="card pe-dev"><h2>🛠️ 내 펫 조절 <span class="badge">개발자</span></h2><p class="muted">개발자 계정에만 보여요. 이 서버에 있는 내 펫과 내 포인트만 바뀌어요.</p>'
      + (dev ? '<div class="pe-form">' + Object.keys(dev.names).map(k => '<label>' + dev.names[k] + '<input type="number" inputmode="numeric" data-dvf="' + k + '" data-was="' + v[k] + '" value="' + v[k] + '" min="' + (k === 'level' ? 1 : 0) + '" max="' + dev.limits[k] + '"></label>').join('') + '</div><button class="primary" id="pe_dvsave">바꾼 값 저장</button>'
        + '<div class="pe-btns pe-left" style="margin-top:14px">' + dev.gifts.map(x => '<button class="small" data-pl="dev.pet.gift" data-body="' + esc(JSON.stringify({ kind: x.id })) + '" title="' + esc(x.desc) + '">' + esc(x.name) + '</button>').join('') + '</div><p class="note">여기서 넣은 포인트는 번 포인트로 세지 않아요. 레벨을 올려도 레벨 보상은 따로 나오지 않아요.</p>' : ptEmpty('불러오는 중이에요...')) + '</div>';
  }
  const home = PTV.home, homeBind = PTV.home.bind;
  PTV.home = () => (PL.pet ? quick() : '') + home();
  // 관리 카드보다 위에, 내 것부터 보여 줘요.
  const admin = ptAdmin; ptAdmin = () => (PL.pet ? effectCard() : '') + devCard() + admin();
  PTV.home.bind = () => {
    homeBind(); wire();
    if (isDev() && PL.pet && !dev) act('dev.pet.info').then(r => { dev = r.result; if (page === 'pet' && ptTab === 'home') plRender(); }).catch(e => toast(e.message, 1));
    const b = $('pe_dvsave'); if (b) b.onclick = () => {
      const values = {}; for (const i of document.querySelectorAll('[data-dvf]')) if (i.value !== i.dataset.was) values[i.dataset.dvf] = i.value;
      if (!Object.keys(values).length) { toast('바뀐 값이 없어요.', 1); return; } plDo(b, 'dev.pet.set', { values });
    };
  };

  const STOP = { lose: '아쉽게 졌어요. 돌봐 주거나 장비와 옷을 갖추면 더 강해져요.', energy: '기력을 다 썼어요. 쉬는 동안 저절로 다시 차요.', done: '' };
  function result() {
    if (!run || run.guild !== guildId) return ''; const r = run.easyRun, f = run.easyFight;
    const head = r ? '<div class="card pe-res"><h2>' + (r.fights.length > 1 ? r.fights.length + '번 싸워서 ' + r.wins + '번 이겼어요' : r.wins ? '🎉 이겼어요!' : '😢 졌어요') + '</h2><div class="pe-fs">' + r.fights.map(x => '<span class="' + (x.win ? 'win' : '') + '"><i>' + x.emoji + '</i><b>' + esc(x.region) + ' ' + x.stage + '단계</b><small>' + (x.win ? '⭐'.repeat(x.stars) + ' 승리' : '패배') + '</small></span>').join('') + '</div><p class="pe-text">' + esc(r.text.split('\n\n').slice(1).join('\n')) + '</p>' + (STOP[r.stop] && !r.text.includes(STOP[r.stop]) ? '<p class="muted">' + STOP[r.stop] + '</p>' : '') + '</div>' : '';
    if (!f || (r && r.fights.length > 1)) return head;
    const old = ptFight; ptFight = f; const card = ptFightCard(); ptFight = old; return head + card;
  }
  PTV.easy = () => {
    if (!PL.pet) return ptEgg(); const x = PT.easy, k = x.pick, e = PT.energy, off = !k || e.value < k.cost, foes = PT.boards.power.some(b => b.id !== me.user.id);
    return result() + '<div class="grid"><div class="card pe-fight"><h2>⚡ 쉬운 전투</h2>'
      + (k ? '<div class="pt-vs"><div><i>' + PL.pet.emoji + '</i><b>' + esc(PL.pet.name) + '</b> <span class="lvl">레벨 ' + PL.pet.level + '</span><br><small class="muted">전투력 ' + fxN(x.power) + '</small></div><strong>VS</strong><div><i>' + k.emoji + '</i><b>' + esc(k.name) + '</b> <span class="lvl">레벨 ' + k.level + '</span><br><small class="muted">전투력 ' + fxN(k.power) + '</small></div></div>'
        + '<div class="pe-odds"><span>' + k.regionEmoji + ' ' + esc(k.region) + ' ' + k.stage + '단계' + (k.boss ? ' 보스' : '') + '</span><b>예상 승률 ' + k.chance + '% · ' + esc(k.text) + '</b></div>' + plBar(k.chance, 100)
        + (k.boss ? '<p class="muted">👑 보스는 모험 메뉴에서 힌트를 읽고 전술을 고르면 이길 확률이 올라가요.</p>' : '')
        + '<div class="pe-btns pe-fill">' + plBtn('⚔️ 바로 싸우기 <small>기력 ' + k.cost + '</small>', 'pet.me.easy.fight', {}, { cls: 'primary', off }) + plBtn('🔁 연속 전투' + (x.runs > 1 ? ' <small>' + x.runs + '번까지</small>' : ''), 'pet.me.easy.fight', { all: true }, { off: off || x.runs < 2 }) + '</div>'
        + '<p class="note">' + (off ? '기력이 모자라요. ' + x.regen + '분에 1씩 차고, 상점의 기력 드링크로 바로 채울 수도 있어요.' : '이길 만한 상대와 전술을 저절로 골라요. 연속 전투는 기력을 다 쓰거나 지면 멈춰요.') + '</p>' : ptEgg() + '<div class="pe-btns pe-fill">' + careBtn() + goBtn('games', '🎮 미니게임 하기') + '</div>') + '</div>'
      + '<div class="card"><h2>더 강해지기</h2><div class="pe-rows">'
      + '<div><span><b>장비</b><small class="muted">가진 것 가운데 가장 센 조합으로 바꿔요</small></span>' + plBtn('좋은 장비 끼우기', 'pet.me.easy.equip', {}, { cls: 'small' }) + '</div>'
      + '<div><span><b>옷과 가구</b><small class="muted">가장 센 옷을 입히고 빈자리에 가구를 놓아요</small></span>' + plBtn('자동 꾸미기', 'pet.me.easy.dress', {}, { cls: 'small' }) + '</div>'
      + '<div><span><b>돌보기</b><small class="muted">' + (x.plan.any ? careWhat(x.plan) : '배도 부르고 방금 놀았어요') + '</small></span>' + careBtn('small') + '</div></div>'
      + peEffects(x.effects, false) + '</div>'
      + '<div class="card"><h2>다른 싸움</h2><div class="pe-rows"><div><span><b>멤버와 대결</b><small class="muted">비슷한 실력의 멤버를 저절로 골라요</small></span>' + plBtn('바로 대결 <small>기력 ' + PT.costs.pvp + '</small>', 'pet.me.easy.duel', {}, { cls: 'small', off: !ptReady() || !foes || e.value < PT.costs.pvp }) + '</div>'
      + '<div><span><b>레이드</b><small class="muted">' + (PT.raid ? PT.raid.emoji + ' ' + esc(PT.raid.name) + ' 진행 중' : '지금은 보스가 없어요') + '</small></span>' + goBtn('raid', '레이드 가기', 'small' + (PT.raid ? ' primary' : '')) + '</div>'
      + '<div><span><b>모험</b><small class="muted">단계와 전술을 직접 골라요</small></span>' + goBtn('adv', '모험 가기', 'small') + '</div></div></div></div>';
  };
  const openTab = t => { const b = document.querySelector('[data-pt="' + t + '"]'); if (b) b.click(); const el = $('pl_body'); if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
  const wire = () => { for (const b of document.querySelectorAll('[data-pego]')) b.onclick = () => openTab(b.dataset.pego); };
  PTV.easy.bind = wire;
  PT_TABS.splice(1, 0, ['easy', '⚡ 쉬운 전투']);

  // 다른 탭으로 가면 지난 전투 결과를 치워요.
  const bind = PLV.pet.bind;
  PLV.pet.bind = () => { bind(); for (const b of document.querySelectorAll('[data-pt]')) b.addEventListener('click', () => { run = null; }, true); };
  const before = plDo;
  plDo = async (btn, action, body, ok) => {
    const r = await before(btn, action, body, ok);
    if (r && (r.easyRun || r.easyFight) && page === 'pet') { run = { ...r, guild: guildId }; plRender(); const el = $('pl_body'); if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
    return r;
  };

  // 놀아 주기는 3분마다 할 수 있어서, 남은 시간을 초 단위로 보여 주고 다 되면 버튼을 켜요.
  setInterval(() => {
    if (page !== 'pet' || !PL || !PL.pet || !PT) return; const b = document.querySelector('[data-pl="play.me.play"]'); if (!b) return;
    const s = Math.ceil((PL.pet.playAt - Date.now()) / 1000); if (s > 0) { b.textContent = '🧶 ' + (s >= 60 ? Math.floor(s / 60) + '분 ' : '') + s % 60 + '초 뒤에'; b.dataset.peWait = '1'; return; }
    if (!b.dataset.peWait) return; delete b.dataset.peWait; b.textContent = '🧶 놀아주기'; b.disabled = false;
    if (!PT.easy.plan.any && PL.pet.full >= 10) { PT.easy.plan = { ...PT.easy.plan, play: true, any: true }; for (const c of document.querySelectorAll('.pe-care')) { c.innerHTML = careLabel(PT.easy.plan); c.disabled = false; } }
  }, 1000);
})();
