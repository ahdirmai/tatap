# TATAP Developer Guide — Source Map and Toolchain

Status: **PLAT-02 runtime boundaries.** On top of the PLAT-01 bootstrap this
branch adds Caddy ingress, worker/scheduler services, `/health/ready`, the
authenticated internal biometric boundary, and the staged license readiness
rule. It does **not** implement domain routes, schema, permissions, auth, or the
biometric model pipeline; SPEC-03 schema and BIO-01 inference remain blocked.

## Repository

- Root: this repository (the `Docs/` planning workspace and the application now
  share one Git root).
- Remote/protected branches: **not configured yet** (no `git remote` exists).
  Branch naming in use: `main`, `task/PLAT-00-*`, `lead/PLAT-00-Integrate`.
  Record the remote and protected-branch policy before opening the first PR.
- Specs remain authoritative: `Docs/Development Docs/02_SYSTEM_ARCHITECTURE_AND_ADR.md`
  §0, `05_DEPLOYMENT_AND_SERVER_SETUP_RUNBOOK.md` §2–§3, and
  `Docs/Development Tasks/01_PLATFORM_SECURITY_OPERATIONS.md` PLAT-01/PLAT-02.

## Source path map

| Path | Contents | Owner |
| :--- | :--- | :--- |
| `app/` | Laravel application code; domain modules land here per PLAT/DATA/BIO/ACAD/ENG/COM tasks | BE |
| `bootstrap/app.php` | Routing, middleware, and `/health` registration | BE |
| `config/` | Laravel config; `config/octane.php` pins the Octane server | BE |
| `routes/web.php` | Web routes. Empty at bootstrap; `/health` comes from `bootstrap/app.php` | BE |
| `routes/console.php` | Console routes/jobs | BE |
| `database/migrations/` | Laravel default framework migrations only (users/cache/jobs). Canonical schema is PLAT-03 | BE |
| `public/index.php` | Web entrypoint | BE |
| `tests/Feature/HealthTest.php`, `tests/Feature/ReadinessTest.php` | Liveness and readiness contracts (03 §4.7) | BE |
| `app/Support/Health/Readiness.php`, `app/Http/Controllers/{Health,Readiness}Controller.php`, `config/health.php` | Probe implementation: DB, Valkey, biometric model, disk, license | BE |
| `services/biometric/` | Rust/Axum biometric service crate (`Cargo.toml`, `Cargo.lock`, `src/main.rs`). `/health` + authenticated `/v1/embed` boundary; inference belongs to BIO-01 | BE |
| `Dockerfile` | Application image (FrankenPHP + Octane + redis ext) | BE/DevOps |
| `services/biometric/Dockerfile` | Biometric image | BE/DevOps |
| `docker-compose.yml` | Runtime topology: caddy, app, worker, scheduler, biometric, PostgreSQL 16 + pgvector, Valkey 8. Only Caddy publishes a host port | BE/DevOps |
| `Caddyfile` | TLS-internal LAN ingress and public portal host (05 §3.4); kiosk paths rejected on the portal | BE/DevOps |
| `models/`, `storage/license/` | Model mount point (BIO-01) and license artifact location (PLAT-06) | BE |
| `.env.example` | Environment **names** only; real values never enter Git | BE |
| `resources/js/app.tsx`, `resources/js/layouts/AppShell.tsx`, `resources/js/components/ui/` | Inertia/React entry, shell layout, primitives, colocated `*.test.tsx`. Present on `feat/PLAT-01-FE-Shell`, absent on this branch | FE |
| `resources/kiosk/` | Standalone kiosk entry: state machine, 256x256 crop, IndexedDB face-event queue, QR parser, read-only diagnostics | FE |
| `resources/css/kiosk.css`, `resources/views/kiosk.blade.php` | Kiosk bundle styles and standalone root blade (no Inertia, session, or CSRF) | FE |
| `app/Http/Controllers/KioskPageController.php` | Serves `/kiosk` outside the `web` middleware group (SPEC-02, 12 §1) | FE |
| `resources/css/app.css`, `resources/fonts/plus-jakarta-sans-var.woff2`, `resources/views/app.blade.php` | Tailwind 4 entry, self-hosted font, Inertia root blade. Present on `feat/PLAT-01-FE-Shell` | FE |
| `package.json`, `package-lock.json`, `.npmrc`, `.nvmrc`, `vite.config.ts`, `vitest.config.ts`, `tsconfig.json` | Frontend toolchain. Present on `feat/PLAT-01-FE-Shell`, absent on this branch | FE |
| `.github/workflows/frontend.yml` | Frontend CI on `ubuntu-latest` (linux/amd64) | FE |
| `.github/workflows/backend.yml` | Backend CI on `ubuntu-latest` (linux/amd64): PHP tests, Rust fmt/clippy/tests, Compose config | BE |
| `Docs/` | Product, architecture, deployment, and task specifications | PO/Lead |

Dependency boundaries: every feature task must add migrations/routes in its own
task module and cite its 03 contract. The biometric service must never write to
PostgreSQL or hold sessions (ADR-002).

## Inertia mount contract (agreed with FE, PLAT-01)

Server side: SPEC-02 is closed. The only page route mounted here is `/kiosk`,
served by `KioskPageController` outside the `web` group so it has no session,
CSRF, or Inertia payload. `/` and `/app/*` remain unregistered until their page
task lands:

| Piece | Contract |
| :--- | :--- |
| Root view | `resources/views/app.blade.php` (Blade view name `app`) |
| Blade directives | `@viteReactRefresh`, `@vite(['resources/css/app.css', 'resources/js/app.tsx'])`, `@inertiaHead`, `@inertia` |
| Vite entries | `resources/css/app.css`, `resources/js/app.tsx` (laravel-vite-plugin 2.1.0) |
| Page resolution | `import.meta.glob('./pages/**/*.tsx')`; page names are `resources/js/pages/<Name>.tsx`; an unknown name throws instead of rendering an invented page |
| Mounting | `createRoot(el).render(<App {...props} />)` |
| Status | No Inertia page component exists before its owning screen task; do not render `AppShell` as a page |
| Kiosk entry | `resources/kiosk/main.tsx` + `resources/css/kiosk.css` via `resources/views/kiosk.blade.php`; no Inertia/session/CSRF |

`GET /` therefore stays unregistered (404). Liveness is `/health`; dependency
readiness is `/health/ready` (PLAT-02). Inertia page mounting stays inactive
until a screen task lands its `resources/js/pages/<Name>.tsx` component.

## Runtime and probe contract (PLAT-02)

```text
LAN ──> caddy :443 (tls internal) ──> app :8000
                                     ├─ worker   (queue:work high,default)
                                     ├─ scheduler(schedule:work)
                                     └─ biometric :9001 (internal only)
                                        db :5432, valkey :6379 (internal only)
```

| Piece | Contract |
| :--- | :--- |
| Published ports | Only `caddy` publishes; `${CADDY_HTTPS_PORT:-443}` → `443`. Everything else is `expose`-only on the `internal: true` network |
| `GET /health` | 200 `{"status":"ok","version":"1.0.0"}`; version from `APP_VERSION` |
| `GET /health/ready` | 200 `{"status":"ok","components":{"db":"ok","valkey":"ok","biometric":"ok","disk":"ok","license":"present"},"failed":[]}`; otherwise 503 with `"failed":["biometric",…]` |
| Readiness checks | DB `select 1`; Valkey `PING`; biometric `/health` with `model.loaded=true` (2 s timeout); storage volume ≥ `HEALTH_DISK_MIN_FREE_PERCENT` (default 15% free, 05 §6); license artifact readable at `LICENSE_PATH` |
| License ceiling | Per Lead ruling, PLAT-02 reports only `present`. Ed25519 VALID/GRACE/READ_ONLY and missing/invalid handling are PLAT-06 |
| Internal biometric auth | `Authorization: Bearer $BIOMETRIC_SERVICE_TOKEN`, constant-time compare, 401 before any work. The token is required to start the service and never appears in logs |
| `POST /v1/embed` | 401 without a valid token; 503 `{"error":"model_unavailable"}` until BIO-01 loads ONNX inference. No embedding is fabricated |
| Biometric state | The service holds no DB or session state (ADR-002) and is never proxied by Caddy |

Compose runner commands (`.env` needs non-empty `DB_PASSWORD` and
`BIOMETRIC_SERVICE_TOKEN`):

```bash
docker compose config --quiet
docker compose build
docker compose up -d --wait db valkey
docker compose run --rm app php artisan migrate --seed --force
docker compose up -d --wait
docker compose exec app curl -fsS http://127.0.0.1:8000/health        # {"status":"ok","version":"1.0.0"}
docker compose exec app curl -fsS http://biometric:9001/health       # status/model payload
docker compose exec biometric sh -c 'curl -sS -o /dev/null -w "%{http_code}" -X POST -H "Authorization: Bearer $BIOMETRIC_SERVICE_TOKEN" http://127.0.0.1:9001/v1/embed'  # 503 model_unavailable
docker compose exec app curl -fsS http://127.0.0.1:8000/health/ready # 503 until models + license, with failed list
curl -kfsS --resolve tatap.sekolah.internal:443:127.0.0.1 https://tatap.sekolah.internal/health
docker compose down -v
```
Fresh installs seed the 10 canonical roles and permission matrix via `DatabaseSeeder`.
Databases that already ran the PLAT-01 framework `users` migration are refused by the
PLAT-03 guard: do not run the canonical migration until an approved identity-mapping
upgrade migration is supplied; integer user IDs cannot be guessed as UUID identities.

Run Compose under a unique `COMPOSE_PROJECT_NAME` per worktree so parallel
checkouts do not share containers. Exposure and missing-model checks:

```bash
php scripts/check-exposure.php --self-test                 # checker fixture proof
php scripts/check-exposure.php                             # ports/network/Caddyfile; add --tunnel=FILE when a map exists
BIOMETRIC_IMAGE=tatap-biometric:local ./scripts/check-biometric-readiness.sh  # 401/503 with an empty /app/models
```

The internal CA is generated by Caddy; install it on kiosk tablets from
`docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt ./root.crt`
(full kiosk procedure: 05 §3.4).

Known ceilings on this branch (no completion claim):

- Readiness stays 503 with `biometric` failed until BIO-01 sets `model.loaded`,
  and with `license` failed until a license artifact is uploaded (PLAT-06).
  `/health` remains the Compose healthcheck per 05 §3.3 so `--wait` is not
  deadlocked by not-yet-implemented dependencies.
- `/v1/embed` returns `model_unavailable`; request parsing, inference, and the
  QR fallback path belong to BIO-01/BIO-09. No attendance write exists yet.
- Images build for the host architecture only; linux/amd64 proof requires CI.
- Caddy's `portal.sekolah.domain.id` block is the documented example hostname;
  Cloudflare Tunnel is deployment-specific (SPEC-07) and not part of this stack.


## Pinned toolchain

| Component | Pin | Where |
| :--- | :--- | :--- |
| PHP | 8.4.27 (`composer.json` requires `^8.4`; `config.platform.php` 8.4.27) | `composer.json` |
| Laravel | 12.75.0 | `composer.lock` |
| Octane | 2.26.0, server `frankenphp` | `composer.lock`, `config/octane.php` |
| Composer | 2.9.5 | app `Dockerfile` |
| App base image | `dunglas/frankenphp:1.14.1-php8.4.28-bookworm` | `Dockerfile` |
| Rust | 1.99.0 | `services/biometric/Dockerfile` |
| Axum | 0.8.9 (0.8 line) | `services/biometric/Cargo.lock` |
| Tokio | 1.54.1 | `services/biometric/Cargo.lock` |
| Biometric base image | `rust:1.99.0-alpine3.22` / `alpine:3.22` | `services/biometric/Dockerfile` |
| PostgreSQL | `pgvector/pgvector:pg16` | `docker-compose.yml` |
| Valkey | `valkey/valkey:8-alpine` | `docker-compose.yml` |
| Caddy | `caddy:2-alpine`, TLS internal, publishes `${CADDY_HTTPS_PORT:-443}` | `docker-compose.yml` |
| App/biometric image tags | `tatap-app:${TATAP_APP_VERSION:-local}`, `tatap-biometric:${TATAP_APP_VERSION:-local}`; release sets the immutable tag | `docker-compose.yml` |
| Node | 22.22.2 (`.nvmrc`, `package.json` `engines.node >=22.22.2`; strict-engine floor) | FE slice |
| Vite / laravel-vite-plugin | 7.3.8 / 2.1.0 | FE `package-lock.json` |
| React / Inertia | 19.3.1 / `@inertiajs/react` 2.3.29 | FE `package-lock.json` |
| Tailwind CSS / TypeScript | 4.3.5 / 5.9.3 | FE `package-lock.json` |
| Vitest / jsdom | 5.1.2 / 31.0.1 | FE `package-lock.json` |

Deferred pins: `ort 2.0.0-rc.15` + ONNX Runtime 1.31 are required by BIO-01, not
by this health-only skeleton.

## Local setup and commands

```bash
# Backend dependencies
composer install
cp .env.example .env
php artisan key:generate
# Compose requires a non-empty DB_PASSWORD in .env
# PLAT-02 compose additionally requires BIOMETRIC_SERVICE_TOKEN (non-empty)
```

Backend tests and checks (run from the repository root):

```bash
php artisan test
php artisan route:list --path=health
cargo test --manifest-path services/biometric/Cargo.toml
cargo fmt --manifest-path services/biometric/Cargo.toml --check
cargo clippy --manifest-path services/biometric/Cargo.toml -- -D warnings
```

Frontend commands (run from the root of `feat/PLAT-01-FE-Shell`; the toolchain is
not on this branch):

```bash
nvm use                       # 22.22.2
npm ci --engine-strict
npm run typecheck             # tsc --noEmit
npm test                      # vitest run (2 files, 7/7 at 699f47e)
npm run build                 # vite build
npm run dev                   # vite
```

CI: `.github/workflows/frontend.yml` runs the same four checks on
`ubuntu-latest` (linux/amd64). FE fresh-verified all four commands at
`feat/PLAT-01-FE-Shell` `699f47e` (exit 0; 7/7 tests), but that is not a
substitute for the first green CI pipeline; no remote/runner exists yet.

Compose and runtime smoke (use an isolated project name to avoid cross-branch volumes/images):

```bash
./scripts/verify-local.sh
DB_PASSWORD=<local-only> CADDY_HTTPS_PORT=8443 ./scripts/compose-smoke.sh
```

The Compose topology has Caddy on `internal` + `edge`; only Caddy publishes `${CADDY_HTTPS_PORT:-443}`. App, worker, scheduler, biometric, PostgreSQL, and Valkey remain private. Caddy uses internal TLS. The smoke script builds images, waits for DB/Valkey, migrates framework tables, waits for all services, probes Caddy `/health`, and checks that only Caddy publishes and images match the host architecture.

Readiness checks DB, Valkey PING, biometric `/health` with `model.loaded=true`, storage free space >=15%, and readable license-artifact presence. It returns 200 only when every component is healthy, otherwise 503 plus failed component names. License cryptographic verification is PLAT-06. `/v1/embed` requires the internal bearer token and returns `model_unavailable` until BIO-01 supplies a licensed model.

DevOps reproducibility tools: `.gitleaks.toml`, `scripts/scan-secrets.sh`, `scripts/verify-local.sh`, `scripts/compose-smoke.sh`, and backend CI workflow. CI asserts `Linux/x86_64`, builds linux/amd64, scans secrets, runs Compose smoke, and verifies runtime image architecture. The workflow is defined but has not run because no remote/runner exists.

Observed local evidence from feat/PLAT-02-devops-repro on macOS arm64: verify-local exited 0; PHP 8 tests/22 assertions, Rust 4 tests, fmt/clippy and gitleaks passed. Compose smoke on feat/PLAT-02-runtime-boundaries @ 5a99502 exited 0 on linux/arm64: seven services healthy, Caddy TLS liveness passed, only Caddy published a port, readiness returned expected 503 for unloaded biometric model, low disk, and missing license, `/v1/embed` returned 401 without auth and 503 model_unavailable with auth, and portal `/kiosk/*` returned 404. These results are local arm64 evidence only, not linux/amd64 release evidence.

Host :443 is owned by Laravel Herd on this Mac, so local smoke used `CADDY_HTTPS_PORT=8443`; CI uses 443. Isolate each worktree with its own `COMPOSE_PROJECT_NAME` and image tag to prevent volume/image collisions.

## PLAT-01 status

Done in the PLAT-01 slices:

- [x] Source path map, developer guide, and Laravel/Inertia mount contract (this file).
- [x] Laravel 12 / PHP 8.4 / Octane skeleton with `/health` and a feature test.
- [x] Rust/Axum biometric skeleton with `/health` and a unit test.
- [x] Internal-only Compose topology (app, biometric, PostgreSQL+pgvector, Valkey); no host ports.
- [x] Pinned Composer and Cargo lockfiles, base images, and test commands.
- [x] `.env.example` names only; `.env` ignored.
- [x] Backend CI workflow `.github/workflows/backend.yml` (PHP tests, Rust fmt/clippy/tests, Compose config) on `ubuntu-latest`.
- [x] Dependency readiness `/health/ready` integrated from `feat/PLAT-02-readiness` `41e9077` (cherry-picked as `7df8078`) and fixed: deterministic Valkey check via the `readiness` cache store, `config/tatap.php` maps `BIOMETRIC_URL`, phpredis in the app image, Guzzle declared. Returns 503 + failed components.
- [x] Frontend toolchain on `feat/PLAT-01-FE-Shell` @ `699f47e` (Node 22.22.2, `npm ci --engine-strict`, typecheck, Vitest 7/7, Vite build, frontend CI; all exit 0 on that commit); not merged here.
- [x] `php artisan test` fixed by removing the empty `tests/Unit` suite from `phpunit.xml`.

Verified locally on this branch (2026-12-03, macOS arm64):

```text
composer install                         OK (115 packages, lockfile verified)
php artisan test                         PASS 4 tests, 13 assertions
php artisan test (REDIS_PORT=1)          PASS 4 tests (no host-Redis dependency)
php artisan route:list --path=health     GET|HEAD health, GET|HEAD health/ready
cargo test --manifest-path ...           PASS 1 test
cargo fmt --check / clippy -D warnings   PASS
vendor/bin/pint --test                   PASS
DB_PASSWORD=… docker compose config -q   OK
compose -p tatap-plat01-be up --wait     app/db/valkey/biometric healthy
ready (all up)                           200 {"database":"ok","valkey":"ok","biometric":"ok"}
ready (biometric stopped)                503 {"biometric":"failed"}
docker port on every container           empty
```

Not done / owned elsewhere (no completion claim):

- [ ] First green CI pipeline and linux/amd64 proof: the workflows are defined but no remote or runner exists yet.
- [ ] Playwright E2E harness (QA-00; frontend unit tests exist on the FE slice).
- [ ] `/v1/embed` inference and the QR fallback/no-partial-write path (BIO-01/BIO-09).
- [ ] Canonical schema, roles, permissions, and domain routes (PLAT-03/04 and
  domain tasks). The default Laravel migrations are framework scaffolding, not
  the TATAP schema.
- [ ] Branch integration: FE source stays on `feat/PLAT-01-FE-Shell`; nothing is merged to `main`.

## PLAT-02 status

Implemented on `feat/PLAT-02-runtime-boundaries` (2026-12-03):

- [x] Caddy ingress (TLS internal) publishing only `${CADDY_HTTPS_PORT:-443}`; app/worker/scheduler/biometric/db/valkey are `expose`-only. Caddy joins `internal` (app) and `edge` (published port); the other services stay on `internal: true`.
- [x] `worker` (`queue:work high,default --tries=3 --timeout=90`) and `scheduler` (`schedule:work`) from the app image, sharing the `./storage` bind mount.
- [x] `/health` liveness with release version and `/health/ready` dependency readiness (DB, Valkey, biometric model, disk, license) returning 503 with component names.
- [x] Internal biometric boundary: `Authorization: Bearer $BIOMETRIC_SERVICE_TOKEN` (required at startup, constant-time compare, 401 before any work); `/v1/embed` fails closed with 503 `model_unavailable` until BIO-01.
- [x] Migrations verified against pgvector PostgreSQL 16 (`php artisan migrate --force`); migrations stay an explicit release step (05 §3.7), not an entrypoint side effect.
- [x] Storage runtime dirs tracked/created so the bind mount, worker, scheduler, Blade, logs, and `bootstrap/cache` work; app image installs the `redis` extension.
- [x] Routes are controller-based, so `php artisan route:cache` works (verified).

Verified on this branch (2026-12-03, macOS arm64 — **not** linux/amd64):

```text
php artisan test                         PASS 8 tests, 22 assertions
php artisan route:list --path=health     GET|HEAD health, health/ready
php artisan route:cache                  PASS
cargo test --manifest-path ...           PASS 4 tests
cargo fmt --check / clippy -D warnings   PASS
docker compose config --quiet            OK (only caddy publishes 443)
docker compose build                     tatap-app:beplat02, tatap-biometric:beplat02 (linux/arm64)
docker compose up -d --wait              7 services running/healthy
GET /health via Caddy TLS                {"status":"ok","version":"1.0.0"}
GET /health/ready                        HTTP 503, failed ["biometric","disk","license"]
POST /v1/embed without token             HTTP 401 {"error":"unauthorized"}
POST /v1/embed with token                HTTP 503 {"error":"model_unavailable"}
portal host /kiosk/*                     HTTP 404
```

Readiness is intentionally 503 in this environment: the biometric model is not
loaded (BIO-01), no license artifact is uploaded (PLAT-06), and the Docker
volume has <15% free space. The 200 path is covered by
`tests/Feature/ReadinessTest.php` with faked dependencies; the biometric outage
case (connection failure, only `biometric` failed) is covered there too.

Local note: if a host service already owns `:443` (e.g. Laravel Herd on macOS),
run the smoke with `CADDY_HTTPS_PORT=8443` and
`curl -k --resolve tatap.sekolah.internal:8443:127.0.0.1`. When several
worktrees share one Docker daemon, set `COMPOSE_PROJECT_NAME` and
`TATAP_APP_VERSION` per branch to avoid volume/image collisions.
