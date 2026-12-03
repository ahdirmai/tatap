# CEO → OMP FULL HANDOFF BRIEF — PROYEK TATAP

**Pengirim:** CEO (Antigravity CLI — kuota AGY menyentuh HTTP 429)  
**Penerima:** OMP CEO / Tech Lead (`session: 01a23c94-5fee-72a4-9ba3-3ee5e545e465`, `terminal: term_fb1a95c9-d2c5-447a-8ca7-ca18696ed588`)  
**Workspace Root:** `/Users/ahdirmai/TATAP` (single clean `main` branch, remote `origin = https://github.com/ahdirmai/tatap.git`, semua 29 worktree lama sudah dibersihkan)  
**Mandat Penuh Founder:**
1. Selesaikan proyek **TATAP** 100% sesuai `Docs/Development Docs/` (01–14) & `Docs/Development Tasks/` (00–07), pastikan seluruh fitur benar-benar jalan (termasuk **Face Recognition Service Rust+ONNX** & **WA Gateway WAHA + Cloud API fallback**).
2. Pastikan desain tampilan **100% sama dengan `Docs/Prototype/`** (**Glossy Bento Swiss**) tanpa data/aksi demo palsu.
3. Selesaikan & verifikasi **Landing Page `tatapabsen.id`** di folder terpisah `landing/` (senada dashboard, tanpa angka harga nominal, pakai **AI Needs Advisor Chat → `https://router.ahdirmai.my.id/v1/chat/completions` model `rvr/deepseek-1017`** via server proxy `landing/server.mjs` + CTA WhatsApp otomatis).
4. **Deploy live ke Daytona** (`daytona-v0`, sudah login & aktif di Mac ini) menggunakan **default preview URL Daytona** (karena domain `tatapabsen.id` belum didaftarkan). Semua keputusan teknis/desain diserahkan penuh kepada CEO/OMP.

---

## 1. Keputusan Bisnis & Arsitektur yang Sudah Dikunci Founder

- **Model Bisnis = Managed Service (Jual Service, Bukan Jual Project):**
  - 1 codebase single-tenant (`TATAP_WHITE_LABEL=true|false`, `TATAP_DEPLOYMENT_MODE=saas|dedicated_whitelabel|on_premise` di `config/tatap.php`), database PostgreSQL terisolasi per sekolah (**0% perubahan logic app**).
  - 3 Mode Layanan:
    1. **SaaS Siap Pakai (`app.tatapabsen.id`)** — Server TATAP, `TATAP_WHITE_LABEL=false`.
    2. **Dedicated White-Label (`[namasekolah].tatapabsen.id`)** — Server TATAP, `TATAP_WHITE_LABEL=true`.
    3. **Managed On-Premise** — Server & domain milik sekolah, tetap di bawah kontrak layanan.
  - **Landing Page (`tatapabsen.id`)** = app terpisah di `/Users/ahdirmai/TATAP/landing/`. Link "Masuk Sekolah" memakai `VITE_APP_URL` (diisi preview URL Daytona App saat deploy).
- **Semua Dokumentasi Sudah Diperbarui:**
  - `Docs/Development Docs/03_DATABASE_SCHEMA_AND_API_REFERENCE.md` (`D-03` `POST /api/v1/documents` ditutup)
  - `Docs/Development Docs/05_DEPLOYMENT_AND_SERVER_SETUP_RUNBOOK.md` (spec server Starter/Growth/On-Premise + Daytona staging)
  - `Docs/Development Docs/07_BUSINESS_MODEL_CANVAS.md` (v2.0 Managed Service Edition)
  - `Docs/Development Docs/13_CONTRACT_DECISION_REGISTER.md` (`D-02..D-06` & `D-03` payload CLOSED)
  - `Docs/Development Docs/14_PROTOTYPE_VISUAL_INTERACTION_MAPPING.md` (39 screens + 5 print templates)
  - `Docs/Marketing/LANDING_PAGE_BRIEF.md`, `Docs/Marketing/brand-design-kit/BRAND_DESIGN_KIT.md`, `Docs/Marketing/SALES_COLLATERAL_AND_HANDOFF_SPEC.md`

---

## 2. Kondisi Disk Saat Ini (Semua Belum di-Commit di `main` — Siap Integrasi & Lanjut)

### A. SELESAI 100% & TERUJI DI POSTGRESQL 16 + PGVECTOR
Docker lokal sudah jalan untuk test:
- PostgreSQL 16 + pgvector: `tatap-local-pg` di `127.0.0.1:55445` (`db=tatap_test`, `user=tatap`, `pass=tatap_dev_pass`)
- Valkey 8: `tatap-local-valkey` di `127.0.0.1:56385`
- Jalankan full backend test:
  `TATAP_PG_TEST=1 PG_TEST_HOST=127.0.0.1 PG_TEST_PORT=55445 PG_TEST_DATABASE=tatap_test PG_TEST_USERNAME=tatap PG_TEST_PASSWORD=tatap_dev_pass TATAP_PG_HOST=127.0.0.1 TATAP_PG_PORT=55445 TATAP_PG_DATABASE=tatap_test TATAP_PG_USERNAME=tatap TATAP_PG_PASSWORD=tatap_dev_pass php artisan test`

Yang sudah selesai dan **138 test / 1.763 assertion LULUS (104 route `/api/v1/*`, 0 bentrok)**:
1. **Baseline & Shared Foundation:**
   - `composer.json` sudah terpasang `inertiajs/inertia-laravel:^2.0` (`v2.0.28`)
   - `app/Services/AuditLogger.php`, `app/Services/NavigationResolver.php` (server-resolved 22 nav IDs allowlist), `app/Http/Middleware/HandleInertiaRequests.php` (wired di `bootstrap/app.php`), `app/Http/Controllers/InertiaPageController.php`, `routes/tatap_pages.php` (wired di `routes/web.php`), `database/seeders/DemoSchoolSeeder.php` (akun 10 role password `tatap2026!`, SMA Negeri 1 Nusantara, siswa, jadwal, konsen, demo Magic Link `demo-parent-magic-link-nadia-2026`, demo device `KIOSK-GERBANG-01`), `config/tatap.php`.
   - Design System & PWA Foundation: `resources/css/prototype-system.css` (port penuh dari `Docs/Prototype/assets/app.css` & `surfaces.css`, di-import di `resources/css/app.css`), `resources/views/app.blade.php`, `resources/js/layouts/TatapLayout.tsx`, `resources/js/lib/api.ts`, `resources/js/types/tatap.ts`, `resources/js/components/ui/QrMatrix.tsx`, `public/manifest.webmanifest`, `public/icons/tatap-icon.svg`, `public/sw.js`.
2. **Platform Core, Kiosk Security, TOTP QR & WA Gateway (`routes/tatap_platform_bio_wa.php` — 24 file, 13 test / 348 assertion PASS):**
   - `SetupController`, `LicenseService` (Ed25519 offline + 2-of-3 fingerprint + 14-day grace + monotonic clock rollback + `EnforceLicenseWriteAccess`), `LicenseController`, `BackupController`, `AuditController`, `DeviceController` (D-04 satpam guard), `AuthenticateKioskDevice` (Bearer + HMAC-SHA256 ±60s), `BiometricClient`, `TotpService` (10s step, 0 tolerance, 12s max-age, 20s replay guard, ZERO client secret), `GateAttendanceService` (idempotent + auto WA Magic Link), `KioskApiController` (`/pair`, `/config`, `/verify-face` real `pgvector` cosine, `/verify-qr`, `/sync-batch`, `/passes/validate`), `StudentCardController` (`/me/card/qr`).
   - **WA Gateway:** `WhatsAppGatewayService` (WAHA primary + Meta Cloud API explicit fallback), `NotificationOutboxService` (dedupe + 3-attempt terminal `FAILED`), `NotificationController`, `WhatsAppWebhookController` (raw-body HMAC + `webhook_events` dedupe), `SendOutboxNotificationJob`, `DispatchOutboxCommand`, `DefaultWaTemplatesSeeder`.
3. **Data Master, Dapodik Import, Promotion, Consent-Gated Enrollment & DSR (`routes/tatap_data_master.php` — 14 test / 324 assertion PASS):**
   - `DataMasterController` (9 entity groups + `/master/health` + bulk non-destructive; merge/hard-delete ditolak 422), `DapodikImportService`, `PromotionService`, `ImportPromotionController`, `EnrollmentController` (hard `BIOMETRIC` consent gate 403 + calls Rust `/v1/embed` + `enrollment_reviews` queue + `pgvector` duplicate check), `ConsentDsrController` (staff + child-scoped parent portal; revoke `BIOMETRIC` langsung menonaktifkan `face_embeddings`; DSR export & D-01 legal-paused delete).
4. **Academic Ops, Anti-Bolos JP, Discipline/SP, Documents, Public Verify & Reports (`routes/tatap_academic_eng.php` — 13 test / 321 assertion PASS):**
   - `CalendarController` (F-04 + D-02 portal read-only), `SubstitutionController` (F-05 inval + conflict check), `GateMonitorController` (F-13 + minimal satpam view), `GatePassController` (F-12 + auto-expiry + `PR-03`), `AttendanceCorrectionController` (F-14 today vs history window), `TeachingSessionController` (F-16/17/18 + **auto `BOLOS_JP`** + owner-only journal close), `LeaveRequestController` (F-19/26 + portal child-scoped), `DisciplineController` (F-18/20/22 D-05 early warning + violation void + SP 1–3 `PR-02`), `DocumentRequestController` (F-23), `VerifyDocumentController` (public PII-free `/verify/{code}`), `ReportDashboardController` (F-21 e-Rapor CSV/JSON + F-28/29/30).

### B. 95% SELESAI DI DISK — PERLU VERIFIKASI FINAL (Subagent AGY berhenti karena 429 saat finishing)
1. **Rust Face Recognition Service (`services/biometric/` + `models/`):**
   - Model ONNX asli SUDAH diunduh di `/Users/ahdirmai/TATAP/models/`:
     - `face_detection_yunet_2023mar.onnx` (YuNet MIT)
     - `face_recognition_sface_2021dec.onnx` (SFace Apache-2.0)
     - `minifasnet_v2.onnx` (MiniFASNet v2 PAD!)
     - `manifest.json` & `manifest.example.json`
   - Kode Rust lengkap SUDAH ditulis di `services/biometric/src/{main.rs, models.rs, crop.rs, align.rs, quality.rs, pad.rs, pipeline.rs}`.
   - **Tindakan OMP:** Jalankan `cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo test` di `services/biometric/`, dan pastikan `services/biometric/Dockerfile` build bersih untuk `linux/amd64`. Perbaiki jika ada sisa warning/error.
2. **Landing Page `tatapabsen.id` (`landing/`):**
   - Seluruh file SUDAH ditulis di `/Users/ahdirmai/TATAP/landing/` (Navbar, Hero, HeroShowcase, ProblemSolution, PillarsSection, TaglineReveal, ServiceModes, NeedsAdvisor, HowItWorks, FaqSection, FinalCta, Footer, LegalModal, NotFound, `advisorApi.ts` → `router.ahdirmai.my.id` model `rvr/deepseek-1017`, `advisorEngine.ts` fallback, `server.mjs` proxy, SVG brand assets, font Plus Jakarta Sans).
   - **Tindakan OMP:** Cek/finishing audit copy & jalankan `cd landing && npm run build && npx tsc --noEmit && node --check server.mjs`, smoke-test `server.mjs` (pastikan `/api/advisor/chat` & fallback bekerja mulus, dan `VITE_APP_URL` siap diisi Daytona App preview URL).

### C. BELUM DIBUAT — PRIORITAS UTAMA OMP (Wave B + QA + Daytona Deploy)
Subagent FE AGY kena HTTP 429 sebelum menulis `resources/js/pages/`. Seluruh halaman Inertia yang dipetakan di `app/Http/Controllers/InertiaPageController.php` & `routes/tatap_pages.php` HARUS dibangun identik visual dengan `Docs/Prototype/` (pakai class CSS dari `resources/css/prototype-system.css`, `<TatapLayout>`, `apiRequest` dari `resources/js/lib/api.ts`, `<QrMatrix>`):

#### Rekomendasi Pembagian Subagent OMP (Paralel, 100% Disjoint Ownership!)

1. **OMP Subagent 1 — FE Core, Executive, Operations & Print (`resources/js/pages/`):**
   - `Login.tsx` (T1 split `.login-shell`, real `POST /api/v1/auth/login`)
   - `Setup.tsx` (T2 6-step `.steps` wizard, `GET/PUT /api/v1/setup`, `POST /api/v1/setup/complete`)
   - `ExecutiveDashboard.tsx` (P1 Bento KPI + 30-day `.dotmatrix` + breakdown kelas, `GET /api/v1/dashboard/executive`)
   - `OperationsDashboard.tsx` (T10 Ringkasan operasional, `GET /api/v1/dashboard/operations`)
   - `NotificationsWorkspace.tsx` (T10 Notifikasi — WAHA/Cloud API status, `wa_templates` CRUD, `outbox` filter/retry, test WA send)
   - `DevicesWorkspace.tsx` (T10 Perangkat Kiosk — list, create + 1-time `pairing_code`, rotate, revoke)
   - `SettingsWorkspace.tsx` (T9 4 tabs: Sekolah, Lisensi Ed25519, Backup/Restore, Audit Log + Support Access)
   - `ProfilePage.tsx` (F-32 `GET/PATCH /api/v1/me`)
   - `PrintPreview.tsx` (PR-01 Rekap, PR-02 SP, PR-03 Gate Pass, PR-04 Kartu, PR-05 Eksekutif — exact `.paper`/`.paper-slip`/`.paper-card` + `window.print()`)
   - `StatusError.tsx` (X1)

2. **OMP Subagent 2 — FE Data Master, Import, Enrollment, Calendar, Inval, Reports & Documents (`resources/js/pages/`):**
   - `DataMaster.tsx` (T4 9 grup entitas + Data Health + slide-over drawer + modal CRUD + bulk non-destructive + D-03 "Ajukan dokumen" di rail `documents_templates` → `/app/documents?mode=request`)
   - `DapodikImport.tsx` (T3 single import wizard dari T4, `.dropzone` CSV + dry-run + policy `SKIP`/`UPDATE`/`REVIEW` + download error CSV)
   - `ClassPromotion.tsx` (T4 `/app/master/promosi` batch promotion dry-run & commit)
   - `BiometricEnrollment.tsx` (T5 consent-gated enrollment — webcam capture / JPEG upload → Rust `/v1/embed` + `enrollment_reviews` queue Approve/Reject)
   - `AcademicCalendar.tsx` (T6 `.cal-grid` bulanan + override editor jika `canManage`; D-02 read-only untuk staff/siswa/orang_tua tanpa kontrol tulis)
   - `InvalSubstitution.tsx` (T7 list & assign/revoke guru pengganti)
   - `ReportsExport.tsx` (T8 tabel rekap e-Rapor + unduh CSV + link `/app/print/rekap`)
   - `DocumentsApproval.tsx` (P2/T4 request form `POST /api/v1/documents` + approval `kepala_sekolah` + kode verifikasi & `/verify/{code}`)

3. **OMP Subagent 3 — FE Gate Ops, BK, Mobile Teacher/Student, Parent Portal & Live Kiosk Wiring:**
   - `GateMonitor.tsx` (G1 live feed + alasan/tindak lanjut terlambat + tampilan minimal untuk `satpam`)
   - `GatePasses.tsx` (G2 terbitkan Gate Pass + QR sekali tampil + validasi kembali + `/app/print/gate-pass`)
   - `AttendanceCorrections.tsx` (G3 form koreksi ber-audit today vs history + riwayat)
   - `DisciplineRadar.tsx` (B1 radar `BOLOS_JP` + tindak lanjut + log/void pelanggaran + terbit SP 1–3 + `/verify/{code}` + `/app/print/sp`)
   - `LeaveApproval.tsx` (W1 daftar & approve/reject izin)
   - `EarlyWarning.tsx` (W2 D-05 homeroom & school-wide read-only)
   - `TeacherSessions.tsx` (M1 mobile check-in + jadwal/inval + buka sesi JP)
   - `LessonAttendance.tsx` (M2 mobile `.st-btn` 48px + highlight `BOLOS_JP`; D-06 JANGAN render tombol "Laporkan ke Piket/BK")
   - `TeachingJournalClose.tsx` (M3 mobile jurnal mengajar & tutup sesi)
   - `StudentCard.tsx` (S1 mobile `.qr-card` + countdown 10 detik polling `GET /api/v1/me/card/qr`; JANGAN buat S2 GPS)
   - `StudentLeaveSubmit.tsx` (S3 mobile pengajuan izin siswa)
   - `StudentHistory.tsx` (S4 mobile riwayat kehadiran, Gate Pass aktif, poin)
   - `PortalMagicLink.tsx` (O1/O2/O3/O4 standalone browser-only tanpa `TatapLayout` — exchange `/portal/masuk`, proof `.proof-card` + link `/app/calendar`, izin `/portal/izin`, consent/DSR `/portal/consent`, expired `/portal/keluar` nol PII)
   - **Live Kiosk Wiring:** `resources/kiosk/apiClient.ts` (WebCrypto HMAC-SHA256 `X-Timestamp` + `X-Signature`, pairing `/api/v1/kiosk/pair`, live `/config`, `/verify-face`, `/verify-qr`, `/sync-batch`, `/passes/validate`) + hubungkan di `resources/kiosk/KioskApp.tsx` sambil menjaga 100% test Vitest kiosk tetap hijau!

4. **OMP Subagent 4 — Rust Biometric + Landing Page Verification & DevOps Daytona Deployment:**
   - Verifikasi `services/biometric/` (`cargo fmt --check`, `cargo clippy -- -D warnings`, `cargo test`, test real inference pada gambar wajah + fail-closed test) dan `landing/` (`npm run build`, `tsc --noEmit`, smoke-test `server.mjs`).
   - Setelah Subagent 1–3 selesai: jalankan FULL verification:
     - `php artisan test` (terhadap PG16+pgvector `127.0.0.1:55445`)
     - `npm run typecheck && npm test && npm run build`
     - Visual QA via Orca embedded browser (`orca tab create` / `orca screenshot`) bandingkan halaman live (`/login`, `/app/dashboard`, `/app/operations`, `/app/master/students`, `/kiosk`, `/portal`, landing page) dengan `Docs/Prototype/`!
   - Update checkbox di `Docs/Development Tasks/*.md`, commit rapi di `main`, dan push ke `origin/main` (`https://github.com/ahdirmai/tatap.git`).
   - **Deploy Live ke Daytona (`daytona-v0`):**
     - `daytona-v0` sudah terinstal (`/opt/homebrew/bin/daytona-v0` v0.234.3) & sudah login. (JANGAN sentuh sandbox eksisting `61ad7cb6-89bc-47e4-832b-062874d13e7d` milik proyek lain!)
     - Buat sandbox baru khusus TATAP (mis. `daytona-v0 create --name tatap-prod ...`), deploy seluruh stack berjalan live:
       1. PostgreSQL 16 + `pgvector` + migrasi + `DemoSchoolSeeder`
       2. Valkey 8
       3. Rust Face Recognition Service (`services/biometric/` + `models/` YuNet, SFace, MiniFASNet v2 — pastikan `/health` menunjukkan `model.loaded: true`!)
       4. WAHA WhatsApp Gateway (port internal 3000, wired ke Laravel `WAHA_BASE_URL`, siap scan QR WA + fallback Cloud API terkonfigurasi)
       5. Laravel 12 + Octane/FrankenPHP (port 8000, built Vite assets, Queue Worker + Scheduler aktif)
       6. Landing Page `landing/server.mjs` (port 4173, `AI_ROUTER_BASE_URL=https://router.ahdirmai.my.id/v1`, `AI_ROUTER_MODEL=rvr/deepseek-1017`, `VITE_APP_URL=<Daytona preview URL port 8000>`)
     - Ambil signed/public preview URL via `daytona-v0 preview-url` untuk App TATAP (port 8000) dan Landing Page (port 4173), verifikasi live endpoint (`/health`, `/health/ready`, `/login`, `/kiosk`, `/verify/...`, landing page & AI Advisor), dan laporkan URL live + kredensial demo 10 role ke Founder!

---

## 3. Cara Melanjutkan Langsung (Checklist Eksekusi OMP)
1. Baca file ini (`Docs/CEO_OMP_HANDOFF_STATE.md`) dan cek `git status` di `/Users/ahdirmai/TATAP`.
2. Fan out **4 subagent paralel** (FE1, FE2, FE3, Rust+Landing Verify) dengan kepemilikan file disjoint di atas.
3. Jalankan full test suite (PHPUnit PG16 + Cargo + Vitest + Vite build + Landing build) & visual QA browser vs `Docs/Prototype/`.
4. Commit & push `main` ke `origin/main`.
5. Deploy penuh ke Daytona (`daytona-v0`), verifikasi semua service live (termasuk Face Recognition & WAHA Gateway), dan serahkan laporan final + preview URL Daytona ke user.
