# 02. System Architecture & Architecture Decision Records (ADR)
**Proyek:** Smart School Gate & Academic Attendance System (Single-Tenant On-Premise)
**Versi Dokumen:** 1.1 · **Tanggal:** 2026-12-03 · **Status:** Revised — menggantikan v1.0
**Owner:** Lead Engineering · **Reviewer:** CEO, Product Owner

> Dokumen ini adalah **single source of truth** untuk keputusan teknis. Dokumen 01, 03, 04, 05, 06, 07, 08, 09, 10, dan 11 wajib merujuk nilai pada §0 dan tidak boleh menyimpang.

---

## 0. Baseline Kanonik (SSOT)

| Konstanta | Nilai | Berlaku di |
| :--- | :--- | :--- |
| **App runtime** | Laravel 12.x, PHP 8.4, Laravel Octane 2 + FrankenPHP 1.x | 01, 03, 05, 08 |
| **Biometric runtime** | Rust stable (dipin), Axum 0.8, `ort` 2.0.0-rc.15, ONNX Runtime 1.31 | 01, 03, 05, 08 |
| **Frontend** | React 19, Inertia 2, TypeScript 5, Vite 7, Tailwind CSS 4; **PWA** (manifest + service worker) | 01, 04, 09, 10 |
| **Database** | PostgreSQL 16, pgvector 0.8, `vector(128)` | 03, 05 |
| **Cache/Queue** | Valkey 8 (kompatibel Redis, lisensi BSD-3) | 02, 03, 05 |
| **Chat gateway** | WAHA self-host (Apache-2.0) + adapter provider; Cloud API resmi sebagai fallback | 01, 03, 05, 08 |
| **PWA** | Installable untuk staf/siswa; app shell offline; **tanpa** cache data sensitif; portal Magic Link browser-only; native app out-of-scope | 01, 04, 09, 10 |
| **Ingress** | Caddy 2 (TLS internal untuk LAN), Cloudflare Tunnel (hanya portal) | 02, 05 |
| **Model biometrik** | YuNet (MIT) + SFace (Apache-2.0), embedding 128-d, `model_version = sface-2021dec` | 01, 02, 03, 05, 08 |
| **PAD / anti-spoof** | Gate Sprint 0; **wajib** sebelum klaim anti-spoof | 01, 03, 05, 08 |
| **SLO gerbang** | p95 ≤ 1.500 ms end-to-end; p95 ≤ 600 ms di LAN; p50 ≤ 300 ms | 01, 04, 05, 08 |
| **Ketersediaan** | 99,5% pada 05:30–17:00 WIB | 01, 05, 08 |
| **Dynamic QR** | TOTP step 10 detik, toleransi 0 step, replay TTL 20 detik, tolak QR > 12 detik | 01, 03, 04, 06, 08 |
| **Ambang wajah** | Cosine ≥ 0,450 **dan** margin top-1 vs top-2 ≥ 0,060 (placeholder; kalibrasi Sprint 0) | 01, 03, 08 |
| **Kapasitas acuan** | 2.500 siswa, 2 kiosk, beban puncak 5 rps | 01, 02, 05, 08 |
| **Retensi data** | Foto capture 30 hari; embedding sampai consent dicabut atau lulus + 1 tahun; audit 2 tahun; backup 90 hari | 03, 05, 08 |
| **Lisensi** | File offline Ed25519, fingerprint 2-dari-3 komponen, grace 14 hari, mode read-only (tanpa hard-brick) | 03, 05, 08 |
| **Backup** | Harian 23:00, terenkripsi `age`, diunggah `rclone`; restore drill bulanan | 05, 08 |
| **RPO / RTO** | 24 jam / 4 jam | 05, 08 |
| **Peran** | 10 peran (lihat §0.1), multi-role per pengguna | 01, 03, 04, 06, 08 |

### 0.1 Daftar Peran Kanonik

`super_admin` (vendor), `operator_tu`, `kepala_sekolah`, `wali_kelas`, `guru_mapel`, `guru_piket`, `guru_bk`, `satpam`, `siswa`, `orang_tua`.

Satu guru dapat memegang lebih dari satu peran (mis. `wali_kelas` + `guru_mapel` + `guru_bk`). Peran **bukan** kolom enum tunggal; lihat tabel `roles` + `user_roles` di dokumen 03.

---

## 1. Diagram Arsitektur (Single-Tenant On-Premise)

```text
+--------------------------------------------------------------------------------------+
|                          PERANGKAT KLIEN (JARINGAN LOKAL / WAN)                       |
|  [Tablet Kiosk Gerbang]        [HP/Laptop Guru & TU]          [HP Siswa & Orang Tua]  |
|  - Kamera + liveness           - Glossy Bento Dashboard        - TOTP Dynamic QR       |
|  - Crop 256x256 + IndexedDB    - Inertia/React                 - WA Magic Link          |
+----------------+---------------------------+---------------------------+--------------+
                 | HTTPS (LAN)               | HTTPS (LAN)               | HTTPS (WAN)
                 v                           v                           v
        +------------------+        +------------------+        +---------------------+
        | Caddy :443       |        | Caddy :443       |        | Cloudflare Tunnel   |
        | TLS internal CA  |        | TLS internal CA  |        | (hanya host portal) |
        +--------+---------+        +--------+---------+        +----------+----------+
                 |                           |                             |
                 +---------------------------+--------------+--------------+
                                                            v
+--------------------------------------------------------------------------------------+
|                         SERVER SEKOLAH (MINI PC / VPS)                               |
|                                                                                      |
|  +-------------------------------------------------------------------------------+   |
|  |                    LARAVEL 12 APP (Octane + FrankenPHP)                       |   |
|  |  Inertia/React  |  REST /api/v1 (Sanctum)  |  RBAC 10 peran  |  State Machine  |   |
|  +------------+-------------------------+----------------------+-----------------+   |
|               | internal HTTP           |                      |                     |
|               v                         v                      v                     |
|  +-------------------------+   +-------------------+   +----------------------+      |
|  | RUST BIOMETRIC SERVICE  |   | PostgreSQL 16     |   | Valkey 8             |      |
|  | Axum + ORT 1.31         |   | + pgvector 0.8    |   | session, queue,      |      |
|  | YuNet + SFace (128-d)   |   | vector(128)       |   | rate limit, QR replay|      |
|  | biometric:9001          |   | exact scan        |   |                      |      |
|  +-------------------------+   +-------------------+   +----------------------+      |
|                                                                                      |
|  [worker: queue:work]   [scheduler: schedule:work]   [backup: pg_dump+age+rclone]    |
|  [WA GATEWAY: WAHA :3000] <-- internal --> APP <-- HTTPS --> WhatsApp Web           |
+--------------------------------------------------------------------------------------+
```

**Batas kepercayaan:**
- Kiosk dan portal guru **hanya** lewat Caddy (TLS). Tidak ada HTTP polos.
- Port `app`, `biometric`, `db`, `valkey` **tidak** dipublikasikan ke LAN.
- Cloudflare Tunnel hanya memetakan host portal (`portal.sekolah.domain.id`), **tidak** memetakan `/kiosk/*` maupun `/api/v1/kiosk/*`.
- Biometric service hanya menerima koneksi dari app melalui network internal Docker + service token; port tidak dipublikasikan.
- WAHA hanya diakses app melalui network internal + API key; dashboard/port tidak dipublikasikan (akses operator via SSH tunnel).

---

## 2. Architecture Decision Records

### ADR-001: Pembatalan "Laravel for Rust" sebagai Single Native Binary
**Status:** Superseded (menggantikan ADR-001 v1.0)
**Konteks:** ADR v1.0 menetapkan `laravel-rust` sebagai fondasi. Per 2026-12-03, `laravel-rust` baru berumur 4 hari (0.1.0, 26 crate di atas Axum/Tokio/SQLx), adapter Inertia masih **alpha**, minimum Rust 1.99, migration bersifat *forward-only* dan dikompilasi ke biner. Ekosistem auth, RBAC, Excel, PDF, notifikasi, dan queue belum terbukti untuk produk on-prem dengan dukungan 5 tahun.
**Keputusan:** Batalkan penggunaan `laravel-rust`. Gunakan **Laravel 12** untuk aplikasi web/API dan **Rust service terpisah** untuk inferensi biometrik.
**Konsekuensi:**
- (+) Ekosistem matang: auth, policy, queue, Excel, PDF, notifikasi, testing. Kecepatan rilis v1.0 naik signifikan.
- (+) Inferensi tetap in-process di sisi Rust (tanpa Python), latensi tambahan IPC hanya ~1–3 ms.
- (−) Klaim "single binary" dihapus; produk menjadi **satu paket deploy Docker Compose** dengan dua runtime.
- (−) Proteksi source PHP lebih lemah; mitigasi: logika lisensi + model + matching tetap di biner Rust, dan source PHP dapat di-encode (ionCube/SourceGuardian) bila diperlukan komersial.
- **Revisit trigger:** bila proteksi source menjadi blocker penjualan, evaluasi Loco 1.x (Rust, Axum + SeaORM) sebagai alternatif single-binary.

### ADR-002: Laravel 12 + Rust Biometric Service (Internal HTTP)
**Status:** Accepted
**Konteks:** Hanya jalur inferensi yang sensitif terhadap latensi; sisanya CRUD/workflow. Anggaran latensi LAN 600 ms menyisakan ruang besar.
**Keputusan:** App Laravel memanggil `POST http://biometric:9001/v1/embed` melalui network internal Docker (keep-alive, JSON/multipart). Biometric service **tidak** menulis database dan tidak menyimpan sesi; ia hanya decode → deteksi → alignment → embedding → kualitas → PAD.
**Konsekuensi:**
- Estimasi overhead IPC 1–3 ms (≈0,5% anggaran); dikonfirmasi di gate G-STACK/G-LAT.
- Matching, threshold, state machine, dan audit tetap di Laravel → satu sumber kebenaran data.
- Biometric service dapat di-restart/di-upgrade tanpa mematikan app; app fallback ke QR bila service down.

### ADR-003: Inertia untuk Aplikasi, Entry Terpisah untuk Kiosk
**Status:** Accepted
**Konteks:** Inertia cocok untuk dashboard admin/guru yang server-driven. Kiosk tidak boleh bergantung pada session/CSRF dan harus tetap hidup saat offline.
**Keputusan:** Dashboard memakai Inertia 2 + React 19. Kiosk adalah **entry Vite terpisah** (`kiosk.tsx`) yang dilayani di `/kiosk`, memakai device token + HMAC, dan menyimpan antrean di IndexedDB.
**Konsekuensi:** Dua bundel frontend; kiosk dapat di-cache agresif oleh service worker; tidak ada coupling ke session web.

### ADR-004: Pipeline Wajah Hybrid (Klien Ringan, Server Otoritatif)
**Status:** Accepted
**Konteks:** ADR v1.0 ambigu soal siapa yang melakukan deteksi dan alignment; klien mengirim crop 112×112 tanpa alignment, sementara server diminta menjalankan SCRFD.
**Keputusan:**
1. **Klien:** capture, deteksi bounding box ringan, liveness (kedip/pose), crop **256×256** dengan margin, encode JPEG (≤ 40 KB).
2. **Server (Rust):** decode → **YuNet** (deteksi + 5 landmark) → similarity transform ke 112×112 → **SFace** (embedding 128-d) → skor kualitas → PAD.
3. **Laravel:** exact cosine match ke `face_embeddings` aktif, threshold + margin, state machine, tulis `gate_events`/`attendance_days`.
**Konsekuensi:**
- Alignment otoritatif di server; akurasi tidak bergantung pada implementasi kamera tiap tablet.
- Liveness klien hanya untuk UX; keputusan anti-spoof memakai PAD server-side (gate rilis).
- Model default berlisensi komersial (YuNet MIT, SFace Apache-2.0). **Dilarang** mengirim bobot InsightFace non-komersial.
- Penggantian model wajib menaikkan `model_version` dan re-enroll; embedding antar-model tidak kompatibel. Model 512-d memerlukan kolom/tabel baru, bukan `ALTER` pada data lama.

### ADR-005: Exact Scan pgvector, Tanpa HNSW di v1.0
**Status:** Accepted
**Konteks:** 2.500 siswa × ±3 sampel = ±7.500 vektor 128-d. HNSW menambah biaya build, tuning `ef_search`, dan menurunkan recall pada filter.
**Keputusan:** Simpan `embedding vector(128)`; lakukan exact scan (`ORDER BY embedding <=> $1 LIMIT 2`). Tambahkan index HNSW **hanya** bila galeri > 50.000 vektor.
**Konsekuensi:** Estimasi latensi match 3–8 ms pada N100; tidak ada parameter ANN yang perlu dituning; hasil deterministik. Angka final diukur di gate G-LAT.

### ADR-006: Offline-First = Antrean + Status Sementara
**Status:** Accepted
**Konteks:** Klaim v1.0 "face recognition offline" tidak dapat dipenuhi tanpa menyimpan embedding di tablet (risiko PDP) atau `totp_secret` di klien (kebocoran).
**Keputusan:**
- Saat offline, kiosk **tidak** melakukan pencocokan. Kiosk menyimpan event (crop + `client_event_id` + timestamp) di IndexedDB dan menampilkan **"Tercatat sementara (offline)"**.
- Saat online, `POST /api/v1/kiosk/sync-batch` mengirim event; server melakukan match dan menetapkan status final.
- QR dinamis offline **dinonaktifkan**. Tidak ada secret TOTP di perangkat.
**Konsekuensi:** Umpan balik offline bersifat provisional; rekonsiliasi dan konflik masuk antrean review piket. Tidak ada klaim palsu "hadir". Antrean dibatasi 500 event, TTL 24 jam, dihapus setelah sync; tablet wajib full-disk encryption + PIN, dan tidak menampilkan nama/kelas saat offline.

### ADR-007: Autentikasi Kiosk (Device Identity)
**Status:** Accepted
**Konteks:** Endpoint kiosk v1.0 tanpa autentikasi dan dapat diakses publik lewat tunnel.
**Keputusan:**
- Operator TU membuat **pairing code** (TTL 10 menit, sekali pakai); kiosk menukarnya menjadi device token (Sanctum) + device secret (ditampilkan sekali).
- Setiap request kiosk: `Authorization: Bearer <token>`, `X-Device-Id`, `X-Timestamp`, `X-Signature = HMAC-SHA256(secret, timestamp + "." + raw_body)`; toleransi ±60 detik.
- Rate limit 10 rps/device; endpoint kiosk tidak dipetakan ke tunnel.
**Konsekuensi:** Device dapat dicabut (`devices.is_active=false`) tanpa mengubah kode.

### ADR-008: TLS Wajib untuk Kiosk (Secure Context)
**Status:** Accepted
**Konteks:** `navigator.mediaDevices` hanya tersedia pada secure context. Kiosk di `http://IP-LAN` tidak dapat mengakses kamera.
**Keputusan:** Caddy menerbitkan sertifikat dari **internal CA** untuk hostname LAN (mis. `tatap.sekolah.internal`); root CA dipasang di tablet kiosk (MDM atau manual). Header `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: require-corp` untuk WASM threads.
**Konsekuensi:** Instalasi menambah langkah trust CA (≤ 5 menit/tablet); didokumentasikan di 05 dan 06.

### ADR-009: Lisensi Fingerprint Offline (Ed25519, Grace, Read-Only)
**Status:** Accepted
**Konteks:** Sekolah on-prem bisa tanpa internet; hard-brick saat UUID berubah (BIOS update/restore) berisiko menghentikan operasional.
**Keputusan:** File lisensi ditandatangani Ed25519, diverifikasi offline. Fingerprint = 2-dari-3 (`product_uuid`, `machine-id`, serial disk). Mismatch → grace 14 hari → mode read-only (absensi tetap jalan, konfigurasi terkunci), **bukan** blokir total. Clock rollback dideteksi via `school_settings.license_last_seen_at` monotonic (toleransi 24 jam).
**Konsekuensi:** Tidak butuh license server pusat; dukungan remote memakai tunnel time-limited + audit.

### ADR-010: Kebijakan Lisensi Model Biometrik
**Status:** Accepted
**Konteks:** Model InsightFace (SCRFD/MobileFaceNet/ArcFace) berlisensi **non-komersial**. Produk ini dijual komersial.
**Keputusan:**
- Baseline v1.0: **YuNet (MIT) + SFace (Apache-2.0)**.
- Upgrade ke model akurasi lebih tinggi hanya dengan lisensi komersial tertulis; bobot disimpan di `models/` dan dicatat `model_version`.
- Model PAD juga wajib berlisensi komersial; tidak boleh memakai bobot riset tanpa izin.
- Gate Sprint 0: benchmark FAR/FRR; bila target QA tidak tercapai, eskalasi ke CEO untuk lisensi komersial.
**Konsekuensi:** Rilis v1.0 legal; akurasi 1:N 2.500 wajah **belum dijamin** sampai benchmark selesai (lihat 08, ACC-01).

### ADR-011: Antrean, PDF, dan WhatsApp
**Status:** Accepted
- **Keputusan:** Valkey 8 + Laravel Horizon untuk antrean; `dompdf` untuk surat/SP v1.0; `notifications_outbox` provider-agnostic, dengan retry + dedupe. Provider default WAHA dan fallback Cloud API mengikuti ADR-013.
- **Konsekuensi:** Biaya Cloud API hanya saat fallback; WAHA self-host tetap punya risiko ToS/ban. PDF berat (>500 dokumen) dijadwalkan di luar jam sibuk.

### ADR-012: State Machine Presensi + Koreksi Ber-audit
**Status:** Accepted
**Konteks:** Salah identifikasi wajah harus dapat dikoreksi tanpa menghapus jejak.
**Keputusan:** Status harian di `attendance_days`; event mentah di `gate_events`; koreksi hanya lewat `attendance_corrections` (before/after JSON + alasan + aktor). Koreksi > 7 hari hanya `kepala_sekolah`.
**Konsekuensi:** Laporan dan audit konsisten; tidak ada `UPDATE` langsung ke status dari UI.

### ADR-013: Gateway WhatsApp Self-Host dengan Adapter Provider
**Status:** Accepted
**Konteks:** Pengiriman notifikasi ke orang tua membutuhkan gateway yang dapat berjalan on-premise tanpa biaya per pesan. Opsi self-host memakai protokol WhatsApp Web (unofficial) dan berisiko ban; opsi resmi (Cloud API) berbiaya per pesan dan tidak dapat di-self-host. Gateway unofficial tidak berafiliasi dengan Meta dan dapat melanggar [Ketentuan WhatsApp](https://www.whatsapp.com/legal/terms-of-service).
**Keputusan:**
- **Default v1.0: WAHA** (Apache-2.0), satu container, API REST, webhook HMAC, dashboard internal.
- Aplikasi memakai **adapter provider** (`wa_provider`), sehingga WAHA dapat diganti Cloud API resmi tanpa mengubah domain.
- WAHA hanya di network internal; app memakai `X-Api-Key`; webhook diverifikasi dengan HMAC-SHA512 atas raw body; dashboard/port tidak dipublikasikan (akses operator via SSH tunnel).
- Dilarang blast marketing; hanya notifikasi transaksional (kehadiran, izin, SP).
**Evaluasi 5 opsi:**

| Opsi | Lisensi | Footprint indikatif | Kekuatan | Catatan |
| :--- | :--- | :--- | :--- | :--- |
| **[WAHA](https://github.com/devlikeapro/waha)** | Apache-2.0 | 1 container; tergantung engine | WEBJS/NOWEB/GOWS/WPP, dashboard, API-key scoping | **Dipilih**; README terbaru menyatakan fitur Plus digabung ke Core |
| **[OpenWA](https://docs.open-wa.org/)** | MIT | 1 container; Postgres/SQLite opsional | Multi-session, Baileys + whatsapp-web.js, HMAC webhook, dashboard | Alternatif kuat; docs v0.34.1 |
| **[Evolution API](https://github.com/evolution-foundation/evolution-api)** | README menyatakan Apache-2.0; GitHub metadata `Other` | Multi-container | Multi-instance, Manager, Baileys + Cloud API resmi | Repositori punya beda metadata lisensi; review LICENSE/NOTICE sebelum adopsi |
| **[WPPConnect Server](https://github.com/wppconnect-team/wppconnect-server)** | Apache-2.0 | 1 container; browser engine lebih berat | REST, Manager, session token, webhook retry | Pilihan sederhana; ekosistem lebih kecil |
| **[Wuzapi](https://github.com/asternic/wuzapi)** | MIT | 1 Go service; ringan (belum dibenchmark TATAP) | whatsmeow, multi-device, HMAC webhook | Fitur operasional/dashboard lebih minimal |
Sumber primer: [WAHA](https://github.com/devlikeapro/waha), [OpenWA](https://docs.open-wa.org/), [Evolution API](https://github.com/evolution-foundation/evolution-api), [WPPConnect Server](https://github.com/wppconnect-team/wppconnect-server), [Wuzapi](https://github.com/asternic/wuzapi). Lisensi Evolution perlu dicek pada `LICENSE`/`NOTICE` saat memilih versi yang akan dipin.

**Konsekuensi:**
- Risiko ban/ToS adalah risiko produk; wajib ada peringatan tertulis, nomor khusus sekolah, warm-up, dan fallback Cloud API.
- Volume `waha/sessions` adalah state, bukan cache; kehilangan volume = pairing ulang. Backup terenkripsi atau prosedur re-pair wajib.
- Webhook at-least-once; aplikasi wajib idempoten (`webhook_events` + `dedupe_key`).

### ADR-014: PWA untuk Staf/Siswa, Portal Orang Tua via Browser
**Status:** Accepted
**Konteks:** Sekolah tidak ingin memasang banyak aplikasi native; sebagian besar layar adalah web responsif. Kamera kiosk dan GPS membutuhkan secure context yang sudah tersedia via HTTPS.
**Keputusan:**
- Dashboard guru/TU dan kartu pelajar siswa dikemas sebagai **PWA installable** (manifest + service worker). Portal Magic Link orang tua tetap dibuka di browser tanpa install prompt (04 §11).
- Service worker hanya meng-cache **app shell** dan aset statis; **tidak** meng-cache respons API berisi data siswa/biometrik.
- Push notification tidak menjadi kanal utama; WhatsApp tetap kanal notifikasi. PWA push opsional di fase berikut.
- Aplikasi native iOS/Android tetap **out-of-scope**; kiosk tetap entry browser terpisah.
**Konsekuensi:**
- Instalasi tanpa app store; update mengikuti versi deploy (prompt "versi baru tersedia").
- iOS memerlukan PWA yang dipasang ke Home Screen untuk push web pada versi yang mendukungnya; izin pengguna tetap wajib. Push bukan jaminan v1.0 dan WhatsApp tetap kanal utama.
- Butuh HTTPS, manifest valid, dan strategi cache yang tidak membocorkan data.

---

## 3. Anggaran Latensi (p95, N100 + LAN)

| Tahap | Budget | Catatan |
| :--- | ---: | :--- |
| Capture + deteksi + liveness (klien) | 120 ms | MediaPipe/WASM, tablet 4 GB |
| Crop 256×256 + encode JPEG | 25 ms | ≤ 40 KB |
| Upload LAN | 50 ms | Wi-Fi sekolah |
| Caddy + TLS | 5 ms | keep-alive |
| Laravel middleware + controller | 12 ms | Octane, worker hangat |
| IPC ke biometric (network internal) | 3 ms | HTTP keep-alive |
| YuNet detect + 5 landmark | 12 ms | ORT CPU, 2 thread |
| Alignment + SFace embed | 15 ms | 112×112 |
| PAD | 15 ms | model PAD (gate) |
| Exact match pgvector | 8 ms | ±7.500 vektor |
| State machine + 2 writes | 15 ms | WAL |
| Render + TTS mulai | 220 ms | TTS async, tidak memblokir hijau |
| **Total ke feedback hijau** | **≤ 500 ms p50 / ≤ 600 ms p95 LAN / ≤ 1.500 ms p95 (Wi-Fi lemah)** | Diukur di staging, lihat 08 |

---

## 4. Mode Degradasi & Kegagalan

| Komponen gagal | Perilaku |
| :--- | :--- |
| Biometric service down | Kiosk menampilkan "Mode QR"; verifikasi wajah ditolak dengan pesan jelas; health check merah |
| PostgreSQL down | Kiosk menyimpan event ke IndexedDB (provisional); app menampilkan halaman maintenance; tidak ada penulisan parsial |
| Valkey down | Session web gagal → login ulang; antrean WA/PDF tertunda; verifikasi QR **fail-closed** (503) karena replay cache tidak tersedia; verifikasi wajah tetap jalan dengan rate limit best-effort |
| Internet/tunnel down | Portal eksternal tidak tersedia; kiosk LAN tetap berfungsi; WA tertunda di outbox |
| Model gagal dimuat | `/health/ready` gagal; kiosk fallback QR; alert ke operator |
| Lisensi mismatch | Grace 14 hari → read-only; absensi tetap tercatat |
| Disk > 90% | Alert; pembersihan capture kedaluwarsa otomatis; backup ditunda dengan peringatan |
| WAHA session logout | Outbox retry; alert operator; pairing ulang via QR; tidak ada pesan hilang |
| WAHA down | Outbox menahan pesan; fallback Cloud API bila dikonfigurasi; notifikasi tertunda, bukan hilang |

---

## 5. Kapasitas & Sizing

| Item | Nilai |
| :--- | :--- |
| Siswa | ≤ 2.500 |
| Kiosk | 2 (dapat ditambah) |
| Beban puncak | 5 rps (desain), 0,93 rps (realistis 2.500 siswa / 45 menit) |
| App worker | 4–6 proses Octane (N100 4 core) |
| ORT thread | 2 (menyisakan CPU untuk PHP/PostgreSQL) |
| Queue worker | 2 |
| PostgreSQL | `shared_buffers` 2 GB, `work_mem` 32 MB |
| RAM total | 16 GB (app 1 GB, biometric 1 GB, WAHA hingga 1 GB, PG 4 GB, Valkey 256 MB, OS 2 GB, headroom) |
| Disk | 512 GB NVMe; capture 30 hari ≈ 6–10 GB |

---

## 6. Matriks Stack, Versi, dan Lisensi

| Layer | Pilihan | Versi | Lisensi | Alasan |
| :--- | :--- | :--- | :--- | :--- |
| Web/API | Laravel | 12.x | MIT | Ekosistem, kecepatan rilis, talent pool |
| App server | Octane + FrankenPHP | 2.x / 1.x | MIT | Worker mode, tanpa PHP-FPM |
| Frontend | React + Inertia + TypeScript | 19 / 2 / 5 | MIT | Dashboard server-driven; satu bahasa UI |
| Build | Vite | 7.x | MIT | Cepat, dua entry (app + kiosk) |
| CSS | Tailwind CSS | 4.x | MIT | Token desain, konsisten |
| Biometric | Rust + Axum | stable / 0.8 | MIT/Apache-2.0 | Latensi, keamanan memori, biner |
| Inference | `ort` + ONNX Runtime | 2.0.0-rc.15 / 1.31 | MIT | In-process, CPU |
| Detector | YuNet | 2023mar | MIT | 5 landmark, cepat, legal komersial |
| Embedder | SFace | 2021dec | Apache-2.0 | 128-d, legal komersial |
| Database | PostgreSQL + pgvector | 16 / 0.8 | PostgreSQL / PostgreSQL | Exact scan, ACID |
| Cache/Queue | Valkey | 8.x | BSD-3 | Redis-compatible, lisensi aman |
| TLS/Proxy | Caddy | 2.x | Apache-2.0 | TLS internal CA otomatis |
| Tunnel | cloudflared | latest | Apache-2.0 | Tanpa IP publik |
| Chat gateway | WAHA | latest (pin) | Apache-2.0 | Self-host, webhook HMAC, satu container |
| PWA | Workbox/service worker | — | MIT | Installable, shell offline |
| PDF | dompdf | 3.x | LGPL-2.1 | Cukup untuk surat/SP |
| Excel | PhpSpreadsheet | 4.x | MIT | Impor Dapodik, ekspor e-Rapor |

**Alternatif yang dievaluasi:** Loco 1.3.x (Rust, Axum + SeaORM) — layak bila single-binary menjadi syarat mutlak; belum dipilih karena ekosistem dan kecepatan rilis kalah dari Laravel untuk 20 user story v1.0.

---

## 7. Gate Sprint 0 (Go/No-Go)

| Gate | Kriteria | Pemilik |
| :--- | :--- | :--- |
| G-STACK | Vertical slice Laravel+Octane+Inertia+Sanctum berjalan di linux/amd64; biometric Rust melayani `/v1/embed` | BE + DevOps |
| G-ACC | Benchmark 2.500 identitas: FAR ≤ 0,1% pada FRR ≤ 5% **atau** keputusan lisensi model komersial | QA + BE + CEO |
| G-PAD | Model PAD menolak ≥ 95% foto layar/video replay pada set uji | BE + QA |
| G-TLS | Kiosk tablet mengakses kamera di `https://tatap.sekolah.internal` dengan CA internal | DevOps + FE |
| G-LAT | p95 ≤ 600 ms LAN pada 50 scan berurutan di N100 | QA + BE |
| G-OFFLINE | 10 event offline tersinkron idempoten tanpa duplikat | FE + QA |
| G-LICENSE | Lisensi offline Ed25519 + grace + read-only teruji | BE |
| G-WA | Kirim/terima via WAHA, webhook HMAC idempoten, re-pair setelah sesi logout | BE + DevOps |
| G-PWA | Install prompt, shell offline, tidak ada cache data sensitif, update prompt | FE + QA |
| G-DM | Data Master 2.500 baris: cari ≤500 ms, import 2.500 baris ≤5 menit, bulk ber-audit | FE + BE + QA |

Bila G-ACC gagal, rilis v1.0 **tidak boleh** mengklaim FAR < 0,1%; PO harus menurunkan klaim atau menyetujui lisensi model komersial.

---

## 8. Log Perubahan v1.1 (Dokumentasi)

| Perubahan | Keputusan | Dokumen |
| :--- | :--- | :--- |
| Batal `laravel-rust` single binary | Laravel 12 + Rust biometric service | ADR-001/002, 01, 05, 08 |
| 10 peran multi-role | `roles` + `user_roles` | ADR, 01, 03, 11 |
| SLO tunggal & QR 10 detik | p95 1.500/600/300 ms; toleransi 0 | 01, 02 §0, 03, 04, 08 |
| Embedding 128-d & lisensi model | YuNet MIT + SFace Apache-2.0 | ADR-004/010, 01, 03, 08 |
| Skema v1.1 | `gate_events`, `attendance_days`, consent, device, pass log, dokumen | 03 |
| Data Master workspace | Search, saved views, data health, bulk, duplicate review, import wizard; no account merge in v1.0 | 01 AC-02.4..8, 10 T4, 04 patterns, 08 DM-* |
| Gateway WA self-host | WAHA default; Cloud API fallback; adapter provider | ADR-013, 01 US-15, 03, 05, 06, 07, 08, 11 |
| PWA | Staf/siswa installable; portal orang tua browser-only; shell offline tanpa cache sensitif; native app out | ADR-014, 01 NFR-13, 05, 08, 09, 11 |
