# 민쭌봇(StudioMin) 작업 규칙

- 운영 서버는 GitHub main을 그대로 받아서 `npm ci && pm2 restart studiomin`으로 띄워요. `dist/`도 저장소에 들어 있으니 코드를 바꾸면 `npm run build`로 dist까지 함께 커밋해 주세요.
- 자동 배포: main에 합쳐지고 `빌드와 동작 검사`가 통과하면 `.github/workflows/deploy.yml`이 오라클 서버에서 `scripts/deploy.sh <커밋>`을 실행해요. 패키지가 바뀌었을 때만 `npm ci`, 재시작 후 `/healthz`의 `ready:true`를 90초 안에 못 받으면 이전 커밋으로 되돌려요. 수동 배포는 Actions 탭에서 `오라클 서버 자동 배포` → Run workflow.
- 테스트: `npm test` (dist를 불러와서 검사하므로 먼저 빌드).
- 새 기능을 만들면 꼭 네 가지를 같이 해 주세요.
  1. 디스코드 명령어/버튼 (src/commands, src/services)
  2. 웹 대시보드 화면 (public/admin.html의 PAGES·VIEWS, 서버 작업은 src/web/api*.ts)
  3. 새 소식 기록: `src/services/changelog.ts` 맨 위에 한 줄 추가 (page에 대시보드 화면 id, level에 알림 단계). **합치기 전에 사용자에게 알림 단계를 선택 카드(버튼 3개)로 꼭 물어보고** 고른 값을 level에 적어요. 답을 받기 전에는 main에 합치지 않아요.
     - 주요 업데이트 `major`: 서버 공지 채널에 올리고 대시보드 새 소식 창도 띄워요.
     - 소소한 업데이트 `minor`: 서버 공지 없이 대시보드 새 소식 창만 띄워요.
     - 일반 업데이트 `normal`: 공지도 새 소식 창도 없이 메뉴 옆에 NEW만 붙어요. 새 기능이 아니라 고친 것이면 page를 비워서 NEW도 띄우지 않아요.
      `tests/서버꾸미기검사.cjs`가 page가 실제 메뉴에 있는지 검사해요.
  4. 새 메뉴면 가이드: `src/services/guides.ts`에 하나 추가 (무엇을 하는 곳인지, 순서, 화면에서 짚을 곳 `at`). 화면의 가이드 버튼과 `/가이드`가 같이 써요. 빠뜨리면 `tests/관리템플릿검사.cjs`가 메뉴 이름을 알려 줘요.
- 길어지는 화면은 `public/js`, `public/css`에 따로 두고 `src/webPanel.ts`의 `ASSETS`에 적은 뒤 admin.html 맨 아래에서 불러요.
- 디스코드에 올리는 패널·알림에는 `src/utils/dashboardLink.ts`의 `withDashboard`/`dashboardRows`로 대시보드 바로 가기 버튼을 붙여 주세요(사용자 요청: 대시보드 이용률 높이기). 주소는 `/admin?guild=<ID>#<화면 id>`.
- 권한: 관리 기능은 `src/services/permCategories.ts`의 기능 묶음 22개 중 하나에 들어가요. 새 기능은 `maintenance.ts` 점검 기능 표에 넣으면 자동으로 묶음이 정해지고, 더 잘게 나눌 때만 COMMAND_CAT·PAGE_CAT·ACTION_CAT에 적어요. 화면에 새 설정 값을 보내면 `src/web/api.ts`의 `STATE_CATS`(맡은 사람에게 보일 묶음)에도 적고, 화면에서는 `can('묶음')`·`pageMgr('화면')`으로 확인해요. `tests/권한관리검사.cjs`가 빠진 것이 있는지 검사해요.
- 작업할 때 점검은 걸지 않아요(사용자가 27-1-1에 정함). 사용자가 부탁할 때만 Actions의 `기능 점검 걸기`(`.github/workflows/maintenance.yml`, 서버에서 `scripts/maintenance.cjs` 실행)를 mode=걸기, features, minutes, reason으로 실행하고, 끝나면 mode=풀기로 되돌려요. 사유와 시간은 모든 사용자에게 보이니 쉬운 말로 적어요. 기능 id는 `src/services/maintenance.ts`의 표에 있어요.
- 디스코드 채널에 남는 패널을 새로 만들면 `src/services/panelNotice.ts`의 `PANELS`에 [버튼 id, 봇, 기능, 이름]을 더해 주세요. 그래야 점검 때 노란색(긴급은 빨간색) 안내로 바뀌고 끝나면 돌아와요. 혼자 도는 작업(타이머)도 `isFeatureBlocked`로 멈춰요.
- 참여 패널(1-2 사용자 요청: 참여할 수 있는 것은 다 패널로): 멤버가 참여하는 기능을 만들면 `src/features/meta.ts`의 `JOIN_PANELS`에 한 줄을 더하고, `src/features` 기능은 `panel`에, 예전 서비스 기능은 `src/features/joinpanel/table.ts`에 글과 버튼을 적어요. 그러면 `/참여패널`, 대시보드 참여 패널 화면, 그 기능 화면의 채널 고르기 칸이 저절로 생겨요. 버튼 id는 `pbtn`으로 만들어요. '새 채널 만들기'(`core.ts`의 `make`)는 채널을 만들고 패널까지 올려요. 채팅으로 답하는 놀이면 `CHATTY`에도 적어요. `tests/참여패널검사.cjs`가 빠진 것을 찾아요.
- 많이 쓰는 기능: `src/services/featureUsage.ts`가 명령어·버튼·대시보드 작업을 기능별 횟수로만 세요(누가 썼는지는 저장하지 않아요). 새 명령어나 기능을 만들면 `USAGE` 표에 한 줄을 더해 주세요. `tests/기능사용검사.cjs`가 빠진 명령어를 찾아요.
- 화면 문구는 한국어 "~해요"체로 써요.
- 대시보드 디자인(12-31부터 "디스코드처럼", 모두 사용): `public/js/ask.js`·`public/css/ask.css`가 admin.html의 틀과 카드 위에 새 메뉴와 겉모습을 씌워요. 메뉴 맨 위 줄에서 봇과 서버를 바꾸고, 그 아래에 모든 메뉴를 펼쳐서 한 번만 누르면 설정이 열려야 해요. 묶음만 보여 주는 중간 화면이나 질문 문구는 쓰지 않아요(테스터가 어렵다고 해서 없앴어요). 추천 버튼은 목록 맨 위에 늘 보여요. 휴대폰은 메뉴 목록이 첫 화면이고 뒤로 가기로 목록에 돌아와요(`history.state.menu`). 새 화면(메뉴)을 만들면 `ask.js`의 `GROUPS`에 [화면 id, 찾는 말](찾는 말은 메뉴 찾기에서만 써요)을, `SAY`에 지금 상태 한 문장을, 바로 바꿀 설정이 있으면 `QUICK`에 한 줄을 더해 주세요. `tests/새디자인검사.cjs`가 빠진 화면을 찾아요. 안에 기능이 여러 개인 화면(KX 화면과 펫 키우기)은 화면 위 탭 대신 왼쪽 메뉴 아래로 세부 항목이 펼쳐져요(1-2 사용자 요청). `ask.js`의 `kids`가 `meta.ts`의 탭이나 `PT_TABS`에서 저절로 만들고, 가이드에서 짚을 때는 `#nav [data-kt="탭 id"]`를 써요. 컴퓨터에서는 누르면 첫 항목이 같이 열리고, 휴대폰에서는 먼저 펼쳐서 골라요. CSS는 `:root.ask` 아래나 `ak-` 이름으로만 적어요.
- 대시보드 그림(1-2부터 "구름 위 민쭌봇"): `ask.js`의 메뉴 구조는 그대로 두고 `public/js/cloud.js`(맨 마지막에 불러요)와 `public/css/cloud.css`가 하늘, 구름, 색, 둥근 글꼴(Jua)을 씌워요. 하늘(`#cl_sky`)은 화면 뒤에 붙어 있고, 글과 설정은 그 위에 뜬 유리 칸("하늘 유리", 사용자가 고름)에 담아요. 칸은 `--gl`로 뒤를 실시간으로 흐리고, 여러 개가 줄지어 있는 작은 칸은 무거워지지 않게 흐림 없이 `--tint` 색만 써요. 흐림은 opacity·filter가 걸린 부모 안에서는 안 보이니 칸에는 위치만 바꾸는 움직임을 써요. 스크롤이 버벅이면 cloud.js가 `data-lite`(1 약하게, 2 흐림 없음)를 적어요. 새 화면에 칸을 만들면 cloud.css의 '하늘 유리' 목록에 들어가는 이름(`.card` 등)을 써요. 어두운 모드는 밤 구름이에요. 글과 설정은 하늘에 바로 두지 말고 유리 칸 안에 넣어요(사용자 요청). 왼쪽 메뉴는 메인 하늘이 흐리게 비치는 유리판이라 `main`이 메뉴 밑까지 깔려요(왼쪽 여백은 `--in`). 봇 고르기(얼굴만)와 서버 고르기는 맨 위 한 줄(`.ak-one`)에 함께 둬요. 추천 버튼은 분홍으로 목록 맨 위에 늘 보여요. 그림이 있는 화면 9개(개요, 내 TTS 설정, 목소리, 레벨, 뱃지, 포인트, 펫, 투표, 내 음성채널)는 cloud.js의 `ART` 표에 있고, `h`(제목 문장)·`s`(설명)·`art`(그림)·`side`(옆 줄)·`move`(원래 설정 칸 옮기기)로 적어요. 그림에는 늘 진짜 값만 쓰고, 설정은 admin.html의 원래 입력 칸을 옮겨서 써요(새로 만들면 저장과 추천 잠금이 어긋나요). CSS는 `:root.ask` 아래나 `cl-` 이름으로만 적어요. 디스코드 미리보기 칸은 디스코드 색 그대로 둬요.
- 추천해야 열리는 것은 회색(1-2): `public/js/votelock.js`의 `VOTE_LOCK` 표가 화면마다 회색으로 할 칸을 정하고, 누르면 추천 안내를 띄워요. 실제로 막는 것은 서버의 `voteUnlock.ts`예요. 추천 기능을 더하면 두 곳에 함께 적고, 끄기·지우기·되돌리기처럼 늘 되는 것은 넣지 않아요.
- 디스코드 메시지의 질문·대답 모양(처음은 꺼짐, 개발자 설정 '디스코드 메시지 모양'에서 켜요): 메시지를 만드는 코드는 예전 제목을 그대로 쓰고, 보내기 직전에 `src/utils/talk.ts`의 `TALK` 표가 [예전 제목 → 질문, 대답]으로 바꿔요. 새 임베드를 만들면 표에 한 줄 더해 주세요. 질문은 반말, 대답은 "~해요"체예요.
- 성능(1-2): 채팅이나 음성 이벤트마다 도는 코드에서는 파일을 바로 읽거나 쓰지 말고, 읽기는 메모리에 둔 값으로, 쓰기는 `src/utils/saver.ts`로 모아서 해요(포인트처럼 잃으면 안 되는 것은 바로 저장해요). 명령어는 `commandSpeed.ts`의 `guardSlow`가 1.5초 안에 대답이 없으면 '생각하는 중'을 나만 보이게 대신 보내요. 모두에게 보여야 하고 오래 걸리는 명령어는 스스로 먼저 `deferReply`를 불러 주세요. 지난 메시지는 `memoryCare.ts`가 정리하니 `messages.cache`에 남아 있을 거라고 믿지 말고 필요하면 `fetch`해요.
- 안전 장치(1-2): 개발자 설정 '안전 장치'(`devsafe`)에서 기록 백업(`dataBackup.ts`, `backup/` 폴더와 개발자 DM, 되살리기는 `scripts/restore-backup.cjs`)과 이용 제한(`blocklist.ts`)을 다뤄요. 저절로 기록되는 멤버 기능은 `agreed`가 아니라 `consent.ts`의 `active`·`mayRecord`로 확인해야 막힌 사람이 빠져요. 새 기록 파일은 `data/` 아래에 두면 백업에 저절로 들어가요. 막힌 사람도 써야 하는 버튼(입장 인증, 문의처럼 서버에 들어가거나 도움을 청하는 것)을 만들면 `blocklist.ts`의 `BUTTONS`에 적어요. 봇이 꺼지면 `.github/workflows/watch.yml`이 이슈와 DM으로 알려요.
