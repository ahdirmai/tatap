#!/usr/bin/env bash
# Missing-model contract for the biometric service (BIO-01/02, 03 §2/§4.7).
# Runs the image with an empty read-only /app/models volume and asserts:
#   - /health stays 200 but reports model.loaded=false;
#   - POST /v1/embed without Bearer token is 401 and never leaks identity;
#   - POST /v1/embed with the service token is 503 model_unavailable, no embedding.
# Local arm64 runs are developer feedback only; release evidence needs linux/amd64.
set -euo pipefail
cd "$(dirname "$0")/.."

IMAGE="${BIOMETRIC_IMAGE:-tatap-biometric:biodepops}"
TOKEN="$(openssl rand -hex 24)"
NAME="tatap-bio-readiness-$$"
MODELS_DIR="$(mktemp -d /tmp/tatap-bio-models.XXXXXX)"

cleanup() {
  docker rm -f "$NAME" >/dev/null 2>&1 || true
  rm -rf "$MODELS_DIR"
}
trap cleanup EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

echo "host: $(uname -s)/$(uname -m)"
if [ "$(uname -s)/$(uname -m)" != "Linux/x86_64" ]; then
  echo "WARNING: not linux/amd64; do not use this run as release-architecture evidence"
fi

if ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
  echo "building $IMAGE"
  docker build -t "$IMAGE" services/biometric
fi

docker run -d --rm --name "$NAME" \
  --security-opt no-new-privileges:true \
  -e BIOMETRIC_SERVICE_TOKEN="$TOKEN" \
  -e FACE_MODEL_VERSION=missing-model-test \
  -p 127.0.0.1::9001 \
  -v "$MODELS_DIR:/app/models:ro" \
  "$IMAGE" >/dev/null

port=""
for _ in $(seq 1 60); do
  port="$(docker port "$NAME" 9001/tcp 2>/dev/null | sed -n 's/.*:\([0-9][0-9]*\)$/\1/p' | head -1)"
  if [ -n "$port" ] && curl -fsS --max-time 1 "http://127.0.0.1:${port}/health" >/dev/null 2>&1; then
    break
  fi
  sleep 0.5
done
[ -n "$port" ] || fail "biometric container did not publish 9001"
curl -fsS --max-time 2 "http://127.0.0.1:${port}/health" >/dev/null || fail "biometric /health not ready"

mounts="$(docker inspect --format '{{range .Mounts}}{{.Destination}}={{.RW}} {{end}}' "$NAME")"
case "$mounts" in
  *"/app/models=false"*) echo "OK: /app/models is mounted read-only" ;;
  *) fail "expected read-only /app/models mount, got: $mounts" ;;
esac

health="$(curl -fsS "http://127.0.0.1:${port}/health")"
grep -Eq '"loaded"[[:space:]]*:[[:space:]]*false' <<<"$health" \
  || fail "health must report model.loaded=false for an empty model volume: $health"
echo "OK: /health reports model.loaded=false"

resp="$(curl -sS -w $'\n%{http_code}' -X POST "http://127.0.0.1:${port}/v1/embed")"
code="${resp##*$'\n'}"
body="${resp%$'\n'*}"
[ "$code" = "401" ] || fail "embed without token: expected 401, got $code ($body)"
grep -q '"error":"unauthorized"' <<<"$body" || fail "embed without token: unexpected body $body"
echo "OK: /v1/embed without token is 401"

CROP="scripts/fixtures/crop-256.jpg"
[ -s "$CROP" ] || fail "missing synthetic crop fixture $CROP"

resp="$(curl -sS -w $'\n%{http_code}' -X POST \
  -H "Authorization: Bearer ${TOKEN}" \
  -F "face_crop=@${CROP};type=image/jpeg" \
  "http://127.0.0.1:${port}/v1/embed")"
code="${resp##*$'\n'}"
body="${resp%$'\n'*}"
[ "$code" = "503" ] || fail "embed with token and no model: expected 503, got $code ($body)"
grep -q '"error":"model_unavailable"' <<<"$body" || fail "embed with token: unexpected body $body"
if grep -q '"embedding"' <<<"$body"; then
  fail "embed must not return a fabricated embedding"
fi
echo "OK: /v1/embed fails closed with 503 model_unavailable"

echo "PASS: biometric missing-model readiness contract"
