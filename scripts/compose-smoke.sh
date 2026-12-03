#!/usr/bin/env bash
# Compose smoke test for the PLAT-02 topology: build, migrate, start, verify
# liveness through Caddy, and assert Caddy is the only host-published service.
# Runs on the host architecture; release evidence must come from linux/amd64 CI.
set -euo pipefail
cd "$(dirname "$0")/.."

# Isolate from other worktrees on the same Docker daemon; keep `name: tatap` in
# the file for deployment. Override per run if needed.
export COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-tatap-devops}"
export TATAP_APP_VERSION="${TATAP_APP_VERSION:-devops}"

echo "host: $(uname -s)/$(uname -m)"

set_env() {
  if grep -q "^$1=" .env; then
    awk -v k="$1" -v v="$2" 'BEGIN { FS = OFS = "=" } $1 == k { print k "=" v; next } { print }' .env > .env.tmp
    mv .env.tmp .env
  else
    printf '\n%s=%s\n' "$1" "$2" >> .env
  fi
}

[ -f .env ] || cp .env.example .env
chmod 600 .env
grep -Eq '^APP_KEY=base64:.+' .env || set_env APP_KEY "base64:$(openssl rand -base64 32)"
grep -Eq '^DB_PASSWORD=.+' .env || set_env DB_PASSWORD "$(openssl rand -hex 24)"
grep -Eq '^BIOMETRIC_SERVICE_TOKEN=.+' .env || set_env BIOMETRIC_SERVICE_TOKEN "$(openssl rand -hex 32)"
grep -Eq '^APP_VERSION=.+' .env || set_env APP_VERSION local

docker compose config --quiet
docker compose build
docker compose up -d --wait db valkey
docker compose run --rm app php artisan migrate --seed --force
docker compose up -d --wait
docker compose ps

expected="$(docker version --format '{{.Server.Os}}/{{.Server.Arch}}')"
for image in $(docker compose config --images | sort -u); do
  actual="$(docker image inspect --format '{{.Os}}/{{.Architecture}}' "$image")"
  if [ "$actual" != "$expected" ]; then
    echo "FAIL: $image is $actual, host is $expected" >&2
    exit 1
  fi
done
echo "OK: runtime images match host architecture ($expected)"

https_port="${CADDY_HTTPS_PORT:-443}"
curl -kfsS --resolve "tatap.sekolah.internal:${https_port}:127.0.0.1" \
  "https://tatap.sekolah.internal:${https_port}/health"
echo

# SEC-05: the public portal host must never serve kiosk routes, even though the
# tunnel (when configured) terminates at Caddy.
for path in /kiosk /api/v1/kiosk/health; do
  code="$(curl -ks -o /dev/null -w '%{http_code}' \
    --resolve "portal.sekolah.domain.id:${https_port}:127.0.0.1" \
    "https://portal.sekolah.domain.id:${https_port}${path}")"
  if [ "$code" != "404" ]; then
    echo "FAIL: portal host ${path} returned ${code}, expected 404" >&2
    exit 1
  fi
done
echo "OK: public portal host denies /kiosk and /api/v1/kiosk paths (404)"

published="$(docker compose config --format json \
  | jq -r '[.services | to_entries[] | select((.value.ports // []) | length > 0) | .key] | join(",")')"
if [ "$published" != "caddy" ]; then
  echo "FAIL: expected only caddy to publish host ports, got: ${published:-none}" >&2
  exit 1
fi
echo "OK: only caddy publishes a host port"
