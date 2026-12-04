# TATAP

Presensi sekolah: wajah di gerbang, kehadiran per jam pelajaran, kedisiplinan, dan kabar WhatsApp ke orang tua — satu sistem terkelola.

## Stack

| Layer | Teknologi |
| :--- | :--- |
| App/API | Laravel 12, PHP 8.4, PostgreSQL 16 + pgvector, Redis/Valkey |
| UI | Inertia 2 + React 19 + TypeScript, Vite, Tailwind v4 |
| Biometrik | Rust + ONNX Runtime (YuNet, SFace, MiniFASNet PAD) |
| WhatsApp | WAHA-compatible gateway (`services/waha-lite`, Baileys) + Cloud API fallback |
| Landing | Vite + React (`landing/`), server proxy `landing/server.mjs` |
| Deploy | Docker Compose (FrankenPHP) atau Daytona preview |

## Quick start (lokal)

Prasyarat: PHP 8.4 + ekstensi `pdo_pgsql intl bcmath zip`, Composer, Node 22+, Docker.

```bash
# 1. Database & cache
docker start tatap-local-pg tatap-local-valkey   # PG 127.0.0.1:55445, Valkey :56385

# 2. Backend
cd /path/to/TATAP
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate --force
php artisan db:seed --class=CanonicalAuthorizationSeeder --force
php artisan db:seed --class=DemoSchoolSeeder --force

# 3. Frontend
npm ci
npm run build

# 4. Jalankan (contoh env lokal; sesuaikan dengan .env)
DB_CONNECTION=pgsql DB_HOST=127.0.0.1 DB_PORT=55445 \
DB_DATABASE=tatap_qa DB_USERNAME=tatap DB_PASSWORD=tatap_dev_pass \
php artisan serve --host=127.0.0.1 --port=8123

# 5. Worker & scheduler (terminal lain)
php artisan queue:work --queue=high,default
php artisan schedule:work
```

Buka **http://127.0.0.1:8123/login**. Akun demo (sandi `tatap2026!`):
`TU-001`, `KEPSEK-001`, `GURU-WALI-01`, `PIKET-001`, `BK-001`, `SATPAM-001`, `VENDOR-001`, siswa `0081234501`.

> Data seed bersifat fiktif. Jangan pakai data siswa asli di lingkungan demo.

## Layanan opsional

| Layanan | Perintah | Port |
| :--- | :--- | :--- |
| Biometrik | `docker run -d --name tatap-local-biometric -p 9011:9001 -v $PWD/models:/app/models:ro -e BIOMETRIC_SERVICE_TOKEN=local-test-token tatap-biometric:native` | 9011 |
| WA gateway | `cd services/waha-lite && npm install && PORT=3101 node server.mjs` (QR: `/qr`) | 3101 |
| Landing | `cd landing && npm ci && npm run build && PORT=4180 node server.mjs` | 4180 |

Env terkait: `BIOMETRIC_URL`, `BIOMETRIC_SERVICE_TOKEN`, `WAHA_BASE_URL`, `WAHA_API_KEY`, `WAHA_WEBHOOK_SECRET`, `AI_ROUTER_*`.

## Paket WhatsApp

- **FREE** — memakai nomor resmi TATAP (`TATAP_SHARED_WAHA_*`) dengan kuota mingguan `WA_FREE_WEEKLY_LIMIT` (default 100). Pesan melewati kuota ditandai `FAILED` (`WEEKLY_LIMIT_REACHED`).
- **PAID** — memakai nomor/gateway sekolah sendiri (`WAHA_BASE_URL`, `WAHA_SESSION`).

Super admin menghubungkan nomor TATAP di **`/app/platform/whatsapp`**; operator TU menghubungkan nomor sekolah di **Operasional → Notifikasi WhatsApp**.

## Testing

```bash
# Backend (PostgreSQL test DB)
TATAP_PG_TEST=1 PG_TEST_HOST=127.0.0.1 PG_TEST_PORT=55445 \
PG_TEST_DATABASE=tatap_test PG_TEST_USERNAME=tatap PG_TEST_PASSWORD=tatap_dev_pass \
php artisan test

# Frontend
npm run typecheck
npm test
npm run build

# Biometrik
cd services/biometric && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test
```

## Struktur

```
app/                 Controller, service, middleware, job
resources/js/pages   Halaman Inertia (app, kiosk, portal, print)
resources/kiosk      State machine & transport kiosk
services/biometric   Layanan ONNX Rust
services/waha-lite   Gateway WhatsApp staging
landing/             Landing page tatapabsen.id
tests/               PHPUnit feature tests
Docs/                Spesifikasi produk, kontrak API, SOP, status deploy
```

## Dokumentasi

- `Docs/Development Docs/` — PRD, arsitektur, skema/API, desain, deployment, matriks peran.
- `Docs/Development Tasks/` — roadmap dan checklist implementasi.
- `Docs/DEPLOYMENT_DAYTONA_STATE.md` — status deployment preview + bukti verifikasi.

## Lisensi & privasi

Perangkat lunak proprietary. Data biometrik disimpan sebagai vektor terenkripsi di database sekolah, akses dibatasi per peran, dan enrollment mensyaratkan consent aktif orang tua.
