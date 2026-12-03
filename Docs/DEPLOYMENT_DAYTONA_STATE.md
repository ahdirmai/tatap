# TATAP — Daytona Preview Deployment (live state)

**Sandbox:** `b28ee67c-e1be-4d4d-8bac-3ecb5c018cc3` (`daytona-large`, us, Debian 13 trixie, 4 vCPU / 8 GB / 10 GB disk)
**Repo revision:** `main` @ `0cca0b1` (cloned to `/home/daytona/app`)
**Runtime:** PHP 8.4.28 (built-in server via supervisor), PostgreSQL 17.12 + pgvector 0.8, Redis 8.0, Rust biometric (ONNX Runtime bundled), Node 24 landing server.

## Live URLs (24-hour signed preview; regenerate with `daytona-v0 preview-url …`)

| Surface | URL |
| :--- | :--- |
| TATAP App (`/login`, `/app/*`, `/kiosk`, `/portal/*`, `/verify/*`) | https://8000-bfvt92yuy3a1rkxi.daytonaproxy01.net |
| Landing page (`tatapabsen.id` placeholder) | https://4173-dwowhpxnmmrgg9pv.daytonaproxy01.net |

Both hosts show a one-time **Daytona Preview Warning** interstitial; press “I Understand, Continue”. The acknowledgement cookie is required for XHR too (kiosk pairing uses `credentials: same-origin` for this reason).

Regenerate (max 24 h per Daytona policy):

```bash
daytona-v0 preview-url b28ee67c-e1be-4d4d-8bac-3ecb5c018cc3 -p 8000 --expires 86400
daytona-v0 preview-url b28ee67c-e1be-4d4d-8bac-3ecb5c018cc3 -p 4173 --expires 86400
# after regenerating, update APP_URL/ASSET_URL in /home/daytona/app/.env,
# VITE_APP_URL in landing/.env.production + rebuild, then
# sudo supervisorctl restart tatap-app tatap-landing
```

## Demo credentials (`DemoSchoolSeeder`, password `tatap2026!`)

`TU-001` operator, `KEPSEK-001` principal, `GURU-WALI-01` homeroom, `GURU-002` subject teacher, `PIKET-001` duty teacher, `BK-001` counselor, `SATPAM-001` guard, `VENDOR-001` super admin, `WALI-0081234501` parent, `0081234501` student.
Parent portal: `/portal/masuk?token=demo-parent-magic-link-nadia-2026` (single use).

## Services (supervisord, `/etc/supervisor/conf.d/tatap.conf`)

| Program | Command | Port |
| :--- | :--- | :--- |
| `tatap-app` | `php artisan serve --host=0.0.0.0 --port=8000` | 8000 |
| `tatap-queue` | `php artisan queue:work --queue=high,default` | — |
| `tatap-scheduler` | `php artisan schedule:work` | — |
| `tatap-landing` | `node server.mjs` (`AI_ROUTER_BASE_URL=https://router.ahdirmai.my.id/v1`, model `rvr/deepseek-1017`) | 4173 |
| `tatap-biometric` | `/tmp/tatap-biometric` (`BIOMETRIC_MODELS_DIR=/home/daytona/app/models`) | 9001 (internal) |

`sudo supervisorctl status` / `restart all`.

## Verified evidence

- `/health` → `{"status":"ok","version":"1.0.0"}`; `/health/ready` → all components `ok`, license `present`.
- Biometric `/health` → `model.loaded: true`, all three artifacts `ready` (YuNet, SFace 2021dec, MiniFASNet v2). Live `POST /v1/embed` with `services/biometric/tests/fixtures/live_face.jpg` returned a 128-dim embedding (`quality 0.9949`, `spoof 0.0002`); the same request through `App\Services\BiometricClient` from Laravel returned identical dimensions.
- Kiosk pairing via the browser (`POST /kiosk/pair` → `GET /kiosk/config` HMAC-signed) succeeds against the live host.
- Web login (`TU-001`), operations dashboard, master data, teacher session open/attendance save/journal close, student QR card, parent portal Magic Link (gate proof/time), print templates, and landing page all exercised over the public preview URL with zero console errors.
- Landing re-audit (marketing/UX/SEO): copy cut to benefit-first one-liners, FAQ 8→6, decorative tagline section removed, dashboard mock labelled as illustration. First-load payload: HTML 1.8 KB, JS 85.7 KB gzip (advisor split into a 9 KB chunk), CSS 6.4 KB, self-hosted font 27 KB, CLS 0; Lighthouse mobile: Performance 98, Accessibility 100, Best Practices 100, SEO 100 (TBT 20 ms, SI 1.5 s). `robots.txt`, `sitemap.xml`, canonical, 1200×630 OG PNG, and trimmed JSON-LD (Organization, WebSite, SoftwareApplication, 6 visible FAQs) are live.
- Local suites: PHPUnit 139 tests / 1777 assertions on PostgreSQL 16 + pgvector; Vitest 83/83; `tsc --noEmit` clean; `vite build` clean; `cargo fmt/clippy/test` clean (41 tests).

## Known gaps (honest, not demo-stubbed)

1. **WAHA gateway is not running.** No Docker in the Daytona sandbox and the gateway needs a real WhatsApp QR scan; `/api/v1/whatsapp/status` therefore reports unconfigured, and Meta Cloud API fallback has no credentials. Outbox/template CRUD and job processing are live and tested.
2. **AI advisor needs `AI_ROUTER_API_KEY`.** `https://router.ahdirmai.my.id/v1/chat/completions` currently answers with the boxd web page (404 for the OpenAI path), so `landing/server.mjs` returns `503 AI_KEY_NOT_CONFIGURED` and the client uses its deterministic advisor. Set the key/upstream when the router is available.
3. **Kiosk pairing credential uses `sessionStorage`** (survives reload, not a full kiosk reboot). Upgrade path: IndexedDB with wrapped secret when unattended reboot persistence is required.
4. **Preview TLS/host rewrite:** the proxy forwards the internal host, so `URL::forceRootUrl(APP_URL)` and `ASSET_URL` are set explicitly; keep them in sync with the preview URL.
5. **License is an unsigned demo artifact** (`storage/license/license.json`, fingerprint-bound, expires 2027-12-03) because no production Ed25519 key/pairing exists for this tenant.
