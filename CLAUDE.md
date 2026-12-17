# 민쭌봇(StudioMin) 작업 규칙

- 운영 서버는 GitHub main을 그대로 받아서 `npm ci && pm2 restart studiomin`으로 띄워요. `dist/`도 저장소에 들어 있으니 코드를 바꾸면 `npm run build`로 dist까지 함께 커밋해 주세요.
- 자동 배포: main에 합쳐지고 `빌드와 동작 검사`가 통과하면 `.github/workflows/deploy.yml`이 오라클 서버에서 `scripts/deploy.sh <커밋>`을 실행해요. 패키지가 바뀌었을 때만 `npm ci`, 재시작 후 `/healthz`의 `ready:true`를 90초 안에 못 받으면 이전 커밋으로 되돌려요. 수동 배포는 Actions 탭에서 `오라클 서버 자동 배포` → Run workflow.
- 테스트: `npm test` (dist를 불러와서 검사하므로 먼저 빌드).
- 새 기능을 만들면 꼭 세 가지를 같이 해 주세요.
  1. 디스코드 명령어/버튼 (src/commands, src/services)
  2. 웹 대시보드 화면 (public/admin.html의 PAGES·VIEWS, 서버 작업은 src/web/api*.ts)
  3. 새 소식 기록: `src/services/changelog.ts` 맨 위에 한 줄 추가 (page에 대시보드 화면 id). 대시보드가 알림 창과 NEW 표시를 자동으로 띄워요. `tests/서버꾸미기검사.cjs`가 page가 실제 메뉴에 있는지 검사해요.
- 디스코드에 올리는 패널·알림에는 `src/utils/dashboardLink.ts`의 `withDashboard`/`dashboardRows`로 대시보드 바로 가기 버튼을 붙여 주세요(사용자 요청: 대시보드 이용률 높이기). 주소는 `/admin?guild=<ID>#<화면 id>`.
- 화면 문구는 한국어 "~해요"체로 써요.
