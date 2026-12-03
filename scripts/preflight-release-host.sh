#!/usr/bin/env bash
# Read-only deployment preflight for SPEC-07 host conditions (05 §5.4):
# env permissions, OS timezone/NTP drift, internal CA expiry, and free disk.
# It never changes the host; run it on the target Linux host before update/restore.
set -uo pipefail
cd "$(dirname "$0")/.."

failed=0
ok()   { printf 'OK   %s\n' "$*"; }
warn() { printf 'WARN %s\n' "$*"; }
fail() { printf 'FAIL %s\n' "$*"; failed=1; }

if [ -f .env ]; then
  mode="$(stat -c '%a' .env 2>/dev/null || stat -f '%Lp' .env 2>/dev/null || echo unknown)"
  if [ "$mode" = "600" ]; then ok ".env mode 600"; else fail ".env mode $mode (expected 600)"; fi
else
  fail ".env missing"
fi

if command -v timedatectl >/dev/null 2>&1; then
  tz="$(timedatectl show -p Timezone --value 2>/dev/null || echo unknown)"
  if [ "$tz" = "UTC" ]; then ok "OS timezone UTC"; else warn "OS timezone $tz (contract expects UTC storage; app dates use Asia/Jakarta)"; fi

  ntp="$(timedatectl show -p NTPSynchronized --value 2>/dev/null || echo unknown)"
  if [ "$ntp" = "yes" ]; then ok "NTP synchronized"; else fail "NTP not synchronized ($ntp)"; fi

  if command -v chronyc >/dev/null 2>&1; then
    offset="$(chronyc tracking 2>/dev/null | awk '/System time/{print $3}')"
    if [ -n "$offset" ]; then
      abs_offset="$(awk -v o="$offset" 'BEGIN { if (o < 0) o = -o; print o }')"
      if awk -v o="$abs_offset" 'BEGIN { exit !(o <= 5) }'; then
        ok "NTP offset ${abs_offset}s (alert threshold 5s)"
      else
        fail "NTP offset ${abs_offset}s > 5s"
      fi
    else
      warn "chronyc present but offset unavailable"
    fi
  fi
else
  warn "timedatectl unavailable; verify NTP 5s alert / 60s HMAC gate on the Linux host"
fi

if docker compose ps --status running --services 2>/dev/null | grep -qx caddy; then
  cert="$(docker compose exec -T caddy cat /data/caddy/pki/authorities/local/root.crt 2>/dev/null)"
  if [ -n "$cert" ]; then
    printf '%s\n' "$cert" | openssl x509 -noout -enddate 2>/dev/null | sed 's/^/INFO /'
    if printf '%s\n' "$cert" | openssl x509 -checkend 2592000 -noout >/dev/null 2>&1; then
      ok "internal root CA valid for >30 days"
    else
      warn "internal root CA expires within 30 days; rotate/distribute before expiry"
    fi
  else
    warn "caddy running but root CA not readable"
  fi
else
  warn "caddy not running; internal CA expiry not checked"
fi

free_pct="$(df -Pk . 2>/dev/null | awk 'NR==2 { total=$3+$4; if (total > 0) print int($4*100/total) }')"
if [ -n "$free_pct" ]; then
  if [ "$free_pct" -ge 15 ]; then ok "disk free ${free_pct}% (readiness floor 15%)"; else fail "disk free ${free_pct}% < 15%"; fi
else
  warn "disk free percentage unavailable"
fi

exit "$failed"
