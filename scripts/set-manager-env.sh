#!/usr/bin/env bash
# 오라클 서버에서 실행돼요. ~/.manager-env.tmp 에 받은 만준봇 토큰·ID를 .env에 넣고 재시작해요.
# 토큰 값은 화면에 출력하지 않아요.
set -euo pipefail
APP_DIR="${APP_DIR:-$HOME/StudioMin}"
APP_NAME="${APP_NAME:-studiomin}"
TMP="$HOME/.manager-env.tmp"
export PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:$PATH"
cd "$APP_DIR"
trap 'rm -f "$TMP"' EXIT

grep -qE '^MANAGER_DISCORD_TOKEN=.{20,}$' "$TMP" || { echo "MANAGER_DISCORD_TOKEN 값이 비었거나 너무 짧아요."; exit 1; }
grep -qE '^MANAGER_CLIENT_ID=[0-9]{15,25}$' "$TMP" || { echo "MANAGER_CLIENT_ID는 숫자로 된 애플리케이션 ID여야 해요."; exit 1; }

# 배포와 겹치지 않게 같은 잠금을 써요.
exec 9>"$APP_DIR/.deploy.lock"
flock -w 600 9 || { echo "다른 배포가 끝나지 않아서 멈췄어요."; exit 1; }

mkdir -p data
cp .env "data/.env.bak-manager-$(date +%Y%m%d%H%M%S)"
grep -vE '^(MANAGER_DISCORD_TOKEN|MANAGER_CLIENT_ID)=' .env > .env.new || true
cat "$TMP" >> .env.new
chmod 600 .env.new && mv .env.new .env
echo ".env에 만준봇 값을 넣었어요(백업: data/.env.bak-manager-*)."

PORT="$(grep -E '^WEB_PORT=' .env | tail -1 | cut -d= -f2 | tr -d '\r" ' || true)"; PORT="${PORT:-3000}"
pm2 restart "$APP_NAME" --update-env >/dev/null
for i in $(seq 1 40); do
  sleep 3
  H="$(curl -fsS "http://127.0.0.1:${PORT}/healthz" 2>/dev/null || true)"
  if echo "$H" | grep -q '"manager":true'; then echo "성공: 만준봇이 디스코드에 로그인했어요. $H"; pm2 save >/dev/null 2>&1 || true; exit 0; fi
done
echo "만준봇 로그인을 확인하지 못했어요. healthz: ${H:-응답 없음}"
echo "관련 로그:"; pm2 logs "$APP_NAME" --lines 80 --nostream 2>&1 | grep -E '만준봇|MANAGER|로그인|disallowed|intent' | tail -15 || true
exit 1
