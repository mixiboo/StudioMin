#!/usr/bin/env bash
# 오라클 서버에서 실행돼요. ~/.koreanbots-env.tmp 에 받은 추천 사이트 토큰을 .env에 넣고 재시작해요.
# 토큰 값은 화면에 출력하지 않아요. 받지 않은 봇의 값은 그대로 둬요.
set -euo pipefail
APP_DIR="${APP_DIR:-$HOME/StudioMin}"
APP_NAME="${APP_NAME:-studiomin}"
TMP="$HOME/.koreanbots-env.tmp"
export PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:$PATH"
cd "$APP_DIR"
trap 'rm -f "$TMP"' EXIT

[ -s "$TMP" ] || { echo "받은 토큰이 없어요."; exit 1; }
if grep -qvE '^KOREANBOTS_TOKEN_(MEMBER|MANAGER)=[A-Za-z0-9._-]{20,}$' "$TMP"; then echo "토큰 모양이 맞지 않아요. 비밀값을 다시 복사해 넣어 주세요."; exit 1; fi

# 배포와 겹치지 않게 같은 잠금을 써요.
exec 9>"$APP_DIR/.deploy.lock"
flock -w 600 9 || { echo "다른 배포가 끝나지 않아서 멈췄어요."; exit 1; }

mkdir -p data
cp .env "data/.env.bak-koreanbots-$(date +%Y%m%d%H%M%S)"
KEYS="$(cut -d= -f1 "$TMP" | paste -sd'|')"
grep -vE "^($KEYS)=" .env > .env.new || true
[ -z "$(tail -c1 .env.new)" ] || echo >> .env.new
cat "$TMP" >> .env.new
chmod 600 .env.new && mv .env.new .env
echo ".env에 넣었어요: $KEYS (백업: data/.env.bak-koreanbots-*)."

PORT="$(grep -E '^WEB_PORT=' .env | tail -1 | cut -d= -f2 | tr -d '\r" ' || true)"; PORT="${PORT:-3000}"
pm2 restart "$APP_NAME" --update-env >/dev/null
for i in $(seq 1 40); do
  sleep 3
  if curl -fsS "http://127.0.0.1:${PORT}/healthz" 2>/dev/null | grep -q '"ready":true'; then echo "성공: 봇이 다시 켜졌어요. 민쭌봇 추천은 처음 한 번 저절로 켜져요. 만준봇은 대시보드 개발자 설정의 '추천하면 열기'에서 켜 주세요."; pm2 save >/dev/null 2>&1 || true; exit 0; fi
done
echo "봇이 다시 켜졌는지 확인하지 못했어요."
exit 1
