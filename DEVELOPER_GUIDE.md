# TATAP Developer Guide — Source Map and Toolchain

Status: **PLAT-01 backend bootstrap only.** This branch establishes the source
layout, pinned backend toolchain, internal-only Compose topology, and a health
smoke test. It does **not** implement domain routes, schema, permissions, auth,
or the biometric model pipeline.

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
| `tests/Feature/HealthTest.php` | Backend health smoke test | BE |
| `services/biometric/` | Rust/Axum biometric service crate (`Cargo.toml`, `Cargo.lock`, `src/main.rs`). `/health` only; inference routes belong to BIO tasks | BE |
| `Dockerfile` | Application image skeleton (FrankenPHP + Octane) | BE/DevOps |
| `services/biometric/Dockerfile` | Biometric image skeleton | BE/DevOps |
| `docker-compose.yml` | Local internal-only topology: app, biometric, PostgreSQL 16 + pgvector, Valkey 8. No host ports | BE/DevOps |
| `.env.example` | Environment **names** only; real values never enter Git | BE |
| `resources/js/app.tsx`, `resources/js/layouts/AppShell.tsx`, `resources/js/components/ui/` | Inertia/React entry, shell layout, primitives, colocated `*.test.tsx`. Present on `feat/PLAT-01-FE-Shell`, absent on this branch | FE |
| `resources/css/app.css`, `resources/fonts/plus-jakarta-sans-var.woff2`, `resources/views/app.blade.php` | Tailwind 4 entry, self-hosted font, Inertia root blade. Present on `feat/PLAT-01-FE-Shell` | FE |
| `package.json`, `package-lock.json`, `.npmrc`, `.nvmrc`, `vite.config.ts`, `vitest.config.ts`, `tsconfig.json` | Frontend toolchain. Present on `feat/PLAT-01-FE-Shell`, absent on this branch | FE |
| `.github/workflows/frontend.yml` | Frontend CI on `ubuntu-latest` (linux/amd64) | FE |
| `.github/workflows/backend.yml` | Backend CI on `ubuntu-latest` (linux/amd64): PHP tests, Rust fmt/clippy/tests, Compose config | BE |
| `Docs/` | Product, architecture, deployment, and task specifications | PO/Lead |

Dependency boundaries: every feature task must add migrations/routes in its own
task module and cite its 03 contract. The biometric service must never write to
PostgreSQL or hold sessions (ADR-002).

## Inertia mount contract (agreed with FE, PLAT-01)

Server side is **not mounted yet**: SPEC-02 owns the page/route map, so this
branch registers `/health` only and no `/` or `/app/*` route. The FE contract
becomes active when a page route is approved:

| Piece | Contract |
| :--- | :--- |
| Root view | `resources/views/app.blade.php` (Blade view name `app`) |
| Blade directives | `@viteReactRefresh`, `@vite(['resources/css/app.css', 'resources/js/app.tsx'])`, `@inertiaHead`, `@inertia` |
| Vite entries | `resources/css/app.css`, `resources/js/app.tsx` (laravel-vite-plugin 2.1.0) |
| Page resolution | `import.meta.glob('./pages/**/*.tsx')`; page names are `resources/js/pages/<Name>.tsx`; an unknown name throws instead of rendering an invented page |
| Mounting | `createRoot(el).render(<App {...props} />)` |
| Status | No Inertia page component exists before SPEC-02; do not render `AppShell` as a page |

`GET /` therefore stays unregistered (404) and service liveness is `/health`.
PLAT-02 replaces it with the documented `/health` + `/health/ready` contract and
Caddy ingress.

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

Compose topology and health smoke (always use a unique project name; this branch
verified with `tatap-plat01-be`):

```bash
export COMPOSE_PROJECT_NAME=tatap-plat01-be   # or -p tatap-plat01-be per command
docker compose config --quiet
docker compose up -d --build --wait
docker compose exec app curl -fsS http://127.0.0.1:8000/health          # {"status":"ok"}
docker compose exec app curl -fsS http://127.0.0.1:8000/health/ready    # 200, components ok
docker compose exec app curl -fsS http://biometric:9001/health          # {"status":"ok","service":"biometric"}
docker compose stop biometric
docker compose exec app curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8000/health/ready  # 503
docker compose down -v
```

`/health/ready` reports `database`, `valkey`, and `biometric`; it returns 503
with `"status":"degraded"` and the failed component when a dependency is down.
Biometric is checked only when `BIOMETRIC_URL` is set. Disk and license
components are not implemented yet (PLAT-06/PLAT-09).

No service publishes a host port; the App HTTP port is reachable only inside the
`internal` Docker network. There is no Caddy/TLS ingress in this local topology;
PLAT-02 adds Caddy, worker, scheduler, and release images.

Docker networking constraint (verified locally 2026-12-03): a container that
publishes a host port while attached only to an `internal: true` network is
unreachable from the host (curl gets no connection). Caddy must therefore join
`internal` (to reach `app:8000`) plus a non-internal `edge` bridge that carries
the published 443. App, biometric, PostgreSQL, and Valkey stay internal-only.

Reproducibility scripts:

```bash
./scripts/verify-local.sh     # PHP tests, Rust fmt/clippy/test, Compose config, gitleaks
./scripts/scan-secrets.sh     # pinned gitleaks v8.30.1 via Docker
./scripts/compose-smoke.sh    # PLAT-02 topology: build, migrate, Caddy liveness, port/arch checks
```

`compose-smoke.sh` expects the PLAT-02 compose/Caddyfile and is not runnable on
this PLAT-01-derived branch until that lands. Secrets never enter Git: `.env` is
ignored and mode 600; CI runs gitleaks on every push/PR.

Architecture evidence boundary: release gates (G-STACK, QA-01, DO-02) require
`linux/amd64`. The developer host here is macOS arm64, so a local Compose run is
developer feedback only. `.github/workflows/backend.yml` asserts
`Linux/x86_64`, builds both images on `ubuntu-latest`, and verifies each runtime
image's `Os/Architecture` matches the amd64 host. A workflow definition is not a
green pipeline; no remote/runner exists yet.

## DevOps reproducibility status (`feat/PLAT-02-devops-repro`)

- [x] Secret scanning policy (`.gitleaks.toml`, pinned gitleaks v8.30.1) and `scripts/scan-secrets.sh`.
- [x] `scripts/verify-local.sh` for PHP/Rust/Compose/secret checks with a host-arch warning.
- [x] `scripts/compose-smoke.sh`: build, migrate, Caddy liveness, only-Caddy-published-port assertion, host-arch image assertion.
- [x] Backend CI asserts `Linux/x86_64`, adds secret scan, and adds a compose-smoke job for linux/amd64 evidence.
- [ ] Caddy/worker/scheduler Compose hardening and `/health/ready`: owned by `feat/PLAT-02-runtime-boundaries` (BackendPlatform), not duplicated here.
- [ ] First green CI pipeline and real linux/amd64 image/compose evidence: no remote runner exists.

Verified locally 2026-12-03 (macOS arm64, Docker 29.5.3 `linux/arm64`) against
`feat/PLAT-02-runtime-boundaries` @ `5a99502` in a temporary worktree:

```text
scripts/verify-local.sh                  exit 0; PHP 8 tests/22 assertions, Rust 4 tests, fmt/clippy, gitleaks 0 leaks
scripts/compose-smoke.sh (port 8443)     exit 0; 7 services healthy, images linux/arm64, Caddy liveness ok,
                                         only caddy publishes, readiness 503 [biometric,disk,license], embed 401/503
gitleaks history (normal clone)          44 commits scanned, 0 leaks
```

Host :443 is owned by Laravel Herd on this Mac, so local smoke used
`CADDY_HTTPS_PORT=8443`; CI uses 443. These are arm64/local results only, not
G-STACK/G-TLS/DO-02/DO-03 release evidence.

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
- [ ] Release app/biometric images, Caddy ingress, worker/scheduler, migrations
  on startup, internal service token, and readiness components for disk/license
  (PLAT-02/06/09).
- [ ] Canonical schema, roles, permissions, and domain routes (PLAT-03/04 and
  domain tasks). The default Laravel migrations are framework scaffolding, not
  the TATAP schema.
- [ ] Branch integration: FE source stays on `feat/PLAT-01-FE-Shell`; nothing is merged to `main`.
