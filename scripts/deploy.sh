#!/usr/bin/env bash
# 오라클 서버에서 실행되는 자동 배포 스크립트예요.
# 사용법: bash deploy.sh <배포할 커밋>
# 새 커밋으로 바꾸고 재시작한 뒤 /healthz가 정상이 아니면 이전 커밋으로 되돌려요.
set -euo pipefail

TARGET="${1:?배포할 커밋을 알려 주세요}"
APP_DIR="${APP_DIR:-$HOME/StudioMin}"
APP_NAME="${APP_NAME:-studiomin}"
cd "$APP_DIR"

# pm2가 PATH에 없을 때(비대화형 ssh) 대비
export PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:$PATH"

# 같은 서버에서 배포가 겹치지 않게 잠금
exec 9>"$APP_DIR/.deploy.lock"
if ! flock -w 600 9; then echo "다른 배포가 끝나지 않아서 멈췄어요."; exit 1; fi

PORT="$(grep -E '^WEB_PORT=' .env 2>/dev/null | tail -1 | cut -d= -f2 | tr -d '\r" ' || true)"
PORT="${PORT:-3000}"

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "서버에 직접 고친 파일이 있어서 자동 배포를 멈췄어요:"; git status --short --untracked-files=no; exit 1
fi

PREV="$(git rev-parse HEAD)"
git fetch --quiet origin main
git cat-file -e "${TARGET}^{commit}"
TARGET="$(git rev-parse "${TARGET}^{commit}")"
LATEST="$(git rev-parse origin/main)"
if [ "$PREV" = "$TARGET" ]; then echo "이미 ${TARGET:0:7} 버전이에요."; exit 0; fi
# 늦게 도착한 옛 배포가 새 버전을 덮어쓰지 않게 막아요.
if git merge-base --is-ancestor "$TARGET" "$PREV"; then
  echo "서버가 이미 더 새 버전(${PREV:0:7})이라서 ${TARGET:0:7} 배포는 건너뛰어요."; exit 0
fi
if [ "$TARGET" != "$LATEST" ] && git merge-base --is-ancestor "$TARGET" "$LATEST"; then
  echo "main에 더 새 커밋(${LATEST:0:7})이 있어서 ${TARGET:0:7} 배포는 건너뛰어요. 새 커밋 배포가 이어서 올라가요."; exit 0
fi

echo "배포: ${PREV:0:7} → ${TARGET:0:7}"

install_if_needed() { # $1 = 이전 커밋
  if ! git diff --quiet "$1" HEAD -- package.json package-lock.json || [ ! -d node_modules ]; then
    echo "패키지가 바뀌어서 npm ci 를 실행해요."; npm ci --no-audit --no-fund
  fi
}

healthy() {
  for i in $(seq 1 30); do
    sleep 3
    if curl -fsS "http://127.0.0.1:${PORT}/healthz" 2>/dev/null | grep -q '"ready":true'; then return 0; fi
  done
  return 1
}

switch_to() { # $1 = 바꿀 커밋, $2 = 지금 커밋
  git checkout --quiet --force -B main "$1"
  install_if_needed "$2"
  pm2 restart "$APP_NAME" --update-env >/dev/null
}

# 예전에는 npm으로 봇을 켜서, 하는 일 없는 npm이 램을 55MB쯤 계속 차지했어요. 그러면 봇만 바로 켜지게 한 번 바꿔요.
runs_with_npm() {
  pm2 jlist 2>/dev/null | APP_NAME="$APP_NAME" node -e '
    let s = ""; process.stdin.on("data", d => s += d).on("end", () => {
      try { const a = JSON.parse(s.slice(s.indexOf("[{"))).find(x => x.name === process.env.APP_NAME);
        process.exit(/(^|\/)(npm|npm-cli\.js)$/.test(a.pm2_env.pm_exec_path) ? 0 : 1); } catch { process.exit(1); }
    });'
}
drop_npm() {
  runs_with_npm || return 0
  echo "npm 없이 봇만 켜지게 바꿔요."
  pm2 delete "$APP_NAME" >/dev/null
  if pm2 start scripts/start.cjs --name "$APP_NAME" --interpreter node >/dev/null && healthy; then echo "바꿨어요. 램을 그만큼 덜 써요."; return 0; fi
  echo "봇만 켜기에 실패해서 예전 방식으로 켜요."
  pm2 delete "$APP_NAME" >/dev/null 2>&1 || true
  pm2 start npm --name "$APP_NAME" -- start >/dev/null
  healthy || { echo "예전 방식으로도 응답이 없어요. 서버를 직접 확인해 주세요."; exit 1; }
}

switch_to "$TARGET" "$PREV"
if healthy; then
  drop_npm
  pm2 save >/dev/null 2>&1 || true
  echo "배포 성공: ${TARGET:0:7} (봇 로그인 확인됨)"
  exit 0
fi

echo "새 버전이 정상 응답하지 않아서 ${PREV:0:7}로 되돌려요. 최근 로그:"
pm2 logs "$APP_NAME" --lines 40 --nostream 2>&1 | tail -40 || true
switch_to "$PREV" "$TARGET"
if healthy; then echo "되돌리기 완료: ${PREV:0:7}"; else echo "되돌린 버전도 응답이 없어요. 서버를 직접 확인해 주세요."; fi
exit 1
