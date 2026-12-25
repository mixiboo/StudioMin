#!/usr/bin/env bash
# 오라클 서버에서 실행돼요. ~/.server-settings.tmp 에 받은 값으로 대시보드 주소와 .env 설정을 바꿔요.
# 저장소가 공개라서 Actions 기록도 누구나 볼 수 있어요. 서버 ID와 비밀값은 출력하지 않고 개수와 설정 여부만 보여 줘요.
# 중간에 실패하면 .env와 Caddyfile을 원래대로 되돌려요.
set -euo pipefail
umask 077
APP_DIR="${APP_DIR:-$HOME/StudioMin}"
APP_NAME="${APP_NAME:-studiomin}"
CADDYFILE="${CADDYFILE:-/etc/caddy/Caddyfile}"
REQ="$HOME/.server-settings.tmp"
export PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:$PATH"
MARK_START='# >>> studiomin 예전 주소 (자동으로 적어요)'
MARK_END='# <<< studiomin 예전 주소'
cd "$APP_DIR"
WORK="$(mktemp -d)"
trap 'rm -rf "$REQ" "$WORK"' EXIT

fail() { echo "멈췄어요: $*"; exit 1; }
req() { sed -n "s/^$1=//p" "$REQ" | tail -1; }
env_of() { { grep -E "^$1=" .env || true; } | tail -1 | cut -d= -f2- | tr -d '\r"' | sed 's/^ *//; s/ *$//'; }
set_env() { # $1 = 이름, $2 = 값
  { grep -vE "^$1=" .env || true; } > "$WORK/env"
  [ -z "$(tail -c1 "$WORK/env")" ] || echo >> "$WORK/env"
  printf '%s=%s\n' "$1" "$2" >> "$WORK/env"
  install -m 600 "$WORK/env" .env.new && mv .env.new .env
}
count_of() { env_of "$1" | tr ', ' '\n\n' | grep -c . || true; }
status() {
  local k n
  echo "── 지금 서버 설정 ──"
  echo "대시보드 주소: $(env_of PUBLIC_DASHBOARD_URL)"
  for k in DASHBOARD_ADMIN_IDS DASHBOARD_DEVELOPER_IDS DASHBOARD_DEV_GUILD_IDS DASHBOARD_GUILD_IDS; do
    n="$(count_of "$k")"; if [ "$n" = 0 ]; then echo "$k: 비어 있음"; else echo "$k: ${n}개"; fi
  done
  for k in DISCORD_TOKEN DISCORD_CLIENT_SECRET MANAGER_DISCORD_TOKEN AZURE_SPEECH_KEY; do
    if [ -n "$(env_of "$k")" ]; then echo "$k: 설정됨"; else echo "$k: 없음"; fi
  done
  echo "AZURE_SPEECH_REGION: $(env_of AZURE_SPEECH_REGION)"
  echo "AZURE_MONTHLY_CHAR_LIMIT: $(env_of AZURE_MONTHLY_CHAR_LIMIT)"
}

[ -f .env ] || fail ".env 파일이 없어요."
[ -f "$REQ" ] || fail "바꿀 값을 받지 못했어요."
APPLY="$(req APPLY)"; DOMAIN="$(req DOMAIN)"; GUILDS="$(req DEV_GUILD_IDS)"; CLEAR="$(req CLEAR_ADMIN_IDS)"

if [ "$APPLY" != true ]; then status; echo "확인만 했어요. 바꾼 것은 없어요."; exit 0; fi

# ── 값 확인 (여기서 멈추면 아무것도 바뀌지 않아요) ──
DOMAIN="$(printf '%s' "$DOMAIN" | tr 'A-Z' 'a-z' | sed -E 's#^https?://##; s#/.*$##')"
GUILDS="$(printf '%s' "$GUILDS" | tr -s ', ' ',,' | sed 's/^,//; s/,$//')"
if [ -n "$DOMAIN" ]; then
  [[ "$DOMAIN" =~ ^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$ ]] || fail "새 주소 모양이 잘못됐어요. 예: studiomin.duckdns.org"
fi
if [ -n "$GUILDS" ]; then
  [[ "$GUILDS" =~ ^[0-9]{17,20}(,[0-9]{17,20})*$ ]] || fail "테스트 서버 ID는 17~20자리 숫자여야 해요."
fi
[ -n "$DOMAIN$GUILDS" ] || [ "$CLEAR" = true ] || fail "바꿀 값을 하나 이상 넣어 주세요."

# 배포와 겹치지 않게 같은 잠금을 써요.
exec 9>"$APP_DIR/.deploy.lock"
flock -w 600 9 || fail "다른 배포가 끝나지 않았어요."

PORT="$(env_of WEB_PORT)"; PORT="${PORT:-3000}"
OLD="$(env_of PUBLIC_DASHBOARD_URL | sed -E 's#^https?://##; s#[/:].*$##')"
[ "$DOMAIN" != "$OLD" ] || { echo "이미 $DOMAIN 주소를 쓰고 있어서 주소는 그대로 둬요."; DOMAIN=""; }

if [ -n "$DOMAIN" ]; then
  sudo -n true 2>/dev/null || fail "Caddy 설정을 바꿀 권한이 없어요."
  MY_IP="$(curl -4fsS --max-time 15 https://checkip.amazonaws.com | tr -d '[:space:]' || true)"
  [ -n "$MY_IP" ] || fail "이 서버의 공인 IP를 확인하지 못했어요."
  getent ahostsv4 "$DOMAIN" | awk '{print $1}' | grep -qxF "$MY_IP" || fail "$DOMAIN 이 이 서버를 가리키지 않아요. DuckDNS의 current ip를 확인하고 몇 분 뒤 다시 해 주세요."
  # 봇이 쓰던 사이트의 주소만 바꾸고, 다른 사이트 설정은 건드리지 않아요.
  sudo -n cat "$CADDYFILE" > "$WORK/caddy.old"
  OLD_HOSTS="$(awk -v s="$MARK_START" -v e="$MARK_END" '$0==s{b=1;next} $0==e{b=0} b&&/\{$/&&!/redir/{sub(/ *\{$/,"");gsub(/, */,"\n");print}' "$WORK/caddy.old")"
  awk -v s="$MARK_START" -v e="$MARK_END" '$0==s{b=1} !b{print} $0==e{b=0}' "$WORK/caddy.old" > "$WORK/caddy.base"
  FOUND="$(awk -v o="$OLD" '$1==o && $2=="{" && NF==2' "$WORK/caddy.base" | wc -l)"
  [ "$FOUND" = 1 ] || fail "Caddyfile에서 지금 주소($OLD) 설정을 찾지 못했어요. 직접 확인이 필요해요."
  awk -v o="$OLD" -v n="$DOMAIN" '$1==o && $2=="{" && NF==2{print n " {";next} {print}' "$WORK/caddy.base" > "$WORK/caddy.new"
  HOSTS="$(printf '%s\n%s\n' "$OLD_HOSTS" "$OLD" | grep . | grep -vxF "$DOMAIN" | sort -u | paste -sd, | sed 's/,/, /g')"
  # 디스코드에 이미 올라간 예전 주소 버튼도 새 주소로 이어 줘요.
  printf '%s\n%s {\n\tredir https://%s{uri}\n}\n%s\n' "$MARK_START" "$HOSTS" "$DOMAIN" "$MARK_END" >> "$WORK/caddy.new"
  caddy validate --adapter caddyfile --config "$WORK/caddy.new" >/dev/null 2>&1 || fail "새 Caddy 설정이 올바르지 않아요."
fi

# ── 바꾸기 ──
mkdir -p data
BAK="data/.env.bak-settings-$(date +%Y%m%d%H%M%S)"
install -m 600 .env "$BAK"
CADDY_CHANGED=""; ENV_CHANGED=""
healthy() {
  local i
  for i in $(seq 1 30); do
    sleep 3
    if curl -fsS "http://127.0.0.1:${PORT}/healthz" 2>/dev/null | grep -q '"ready":true'; then return 0; fi
  done
  return 1
}
rollback() {
  trap - ERR
  echo "문제가 생겨서 원래 설정으로 되돌려요."
  if [ -n "$CADDY_CHANGED" ]; then
    { sudo -n install -m 644 "$WORK/caddy.old" "$CADDYFILE" && sudo -n systemctl reload caddy; } || echo "Caddy를 되돌리지 못했어요. 서버를 직접 확인해 주세요."
  fi
  if [ -n "$ENV_CHANGED" ]; then
    install -m 600 "$BAK" .env
    pm2 restart "$APP_NAME" --update-env >/dev/null || true
    if healthy; then echo "되돌리기 완료"; else echo "되돌린 뒤에도 봇이 응답하지 않아요. 서버를 직접 확인해 주세요."; fi
  fi
  exit 1
}
trap rollback ERR

if [ -n "$DOMAIN" ]; then
  CADDY_CHANGED=1
  sudo -n install -m 644 "$WORK/caddy.new" "$CADDYFILE"
  sudo -n systemctl reload caddy
  echo "HTTPS 인증서를 기다리고 있어요."
  OK=""
  for i in $(seq 1 40); do
    sleep 3
    if curl -fsS --max-time 10 --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN/healthz" >/dev/null 2>&1; then OK=1; break; fi
  done
  [ -n "$OK" ] || { echo "$DOMAIN 의 HTTPS가 열리지 않았어요."; rollback; }
fi

ENV_CHANGED=1
[ -z "$DOMAIN" ] || set_env PUBLIC_DASHBOARD_URL "https://$DOMAIN"
[ -z "$GUILDS" ] || set_env DASHBOARD_DEV_GUILD_IDS "$GUILDS"
[ "$CLEAR" != true ] || set_env DASHBOARD_ADMIN_IDS ""
pm2 restart "$APP_NAME" --update-env >/dev/null
healthy || { echo "봇이 정상 응답하지 않아요."; rollback; }
trap - ERR
pm2 save >/dev/null 2>&1 || true
status
echo "바꾸기 완료: 봇이 다시 로그인한 것까지 확인했어요. (백업: $BAK)"
