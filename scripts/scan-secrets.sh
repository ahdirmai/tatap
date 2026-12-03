#!/usr/bin/env bash
# Pinned secret scan. Default scans the working tree (works in linked git
# worktrees); pass `history` in a full clone to scan git history too.
set -euo pipefail
cd "$(dirname "$0")/.."

mode="${1:-tree}"
if [ "$mode" = "history" ]; then
  extra=""
else
  extra="--no-git"
fi

docker run --rm -v "$PWD:/repo" ghcr.io/gitleaks/gitleaks:v8.30.1 \
  detect --source=/repo --config=/repo/.gitleaks.toml --redact --verbose $extra
