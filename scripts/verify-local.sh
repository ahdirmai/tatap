#!/usr/bin/env bash
# Local developer verification. arm64 results are developer feedback only:
# release gates (G-STACK, QA-01, DO-02) require the linux/amd64 CI runner.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "host: $(uname -s)/$(uname -m)"
if [ "$(uname -s)/$(uname -m)" != "Linux/x86_64" ]; then
  echo "WARNING: not linux/amd64; do not use this run as release-architecture evidence"
fi

php artisan test

(
  cd services/biometric
  cargo fmt --check
  cargo clippy --all-targets -- -D warnings
  cargo test --locked
)

[ -f .env ] || cp .env.example .env
chmod 600 .env
DB_PASSWORD="${DB_PASSWORD:-ci-only}" BIOMETRIC_SERVICE_TOKEN="${BIOMETRIC_SERVICE_TOKEN:-ci-only}" \
  docker compose config --quiet

./scripts/scan-secrets.sh
