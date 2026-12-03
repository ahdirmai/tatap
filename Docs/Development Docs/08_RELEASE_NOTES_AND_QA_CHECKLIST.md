# 08. Release Notes & Quality Assurance (QA) Checklist
**Proyek:** Smart School Gate & Academic Attendance System
**Versi Rilis:** Belum dirilis · target `v1.0.0-GA` (On-Premise Edition)
**Versi Dokumen:** 1.3 · **Tanggal:** 2026-12-03 · **Status:** Revised — audit traceability AC/layar, fixture sintetis, & gate data biometrik dewasa; belum ada yang lulus
**Stack:** Laravel 12 + Rust Biometric Service + React 19/Inertia 2 + PostgreSQL 16/pgvector + Valkey 8

> Semua target mengikuti 02 §0. Checklist ini adalah **gate serah terima**; status `[ ]` berarti belum lulus.
>
> **Prototype bukan bukti QA.** `Docs/Prototype/*` adalah simulasi statis/visual; interaksi prototype tidak pernah menjadi bukti lulus, bukti API, atau bukti audit. Setiap ID hanya dapat dinyatakan lulus setelah dijalankan terhadap implementasi aplikasi sumber pada lingkungan uji acuan.
>
> **Aturan cakupan SPEC-06:** ID QA baru hanya ditambahkan untuk kontrak yang sudah kanonik atau keputusan pengguna yang disetujui; perilaku yang kontraknya belum selesai atau menunggu keputusan CEO/legal dicatat sebagai blocker di §3.9 tanpa menambahkan ID uji prematur. ID baru belum dijalankan dan belum ditetapkan sebagai P0; release owner meninjau daftar P0 di §4 sebelum rilis.

---

## 1. Cakupan Target `v1.0.0-GA` (belum dirilis)

### Fitur target (status implementasi belum diverifikasi)
- **[Biometric]** Verifikasi wajah in-process Rust + ONNX Runtime (YuNet + SFace, 128-d) dengan exact scan `pgvector`; SLO p95 ≤ 600 ms LAN.
- **[Security]** Dynamic QR TOTP (step 10 detik, toleransi 0), device token + HMAC untuk kiosk, lisensi offline Ed25519 (grace 14 hari, read-only).
- **[Academic]** 10 peran multi-role, roster JP, deteksi bolos jam tengah, gate pass, kalender akademik, guru pengganti (inval), jurnal mengajar.
- **[Data Master]** Workspace dengan search, saved views, data health, bulk action, review potensi duplikat, dan import wizard.
- **[Discipline]** Ledger poin pelanggaran + generator SP 1–3 dengan kode verifikasi.
- **[Integration]** Impor Dapodik (Excel/CSV), ekspor e-Rapor, gateway WhatsApp self-host (WAHA) + fallback Cloud API, Magic Link.
- **[Privacy]** Consent biometrik, retensi otomatis, audit log, backup terenkripsi.
- **[UI/UX]** Glossy Bento Swiss untuk dashboard; kiosk HTF-friendly dengan state machine eksplisit.

### Perubahan Arsitektur
- `laravel-rust` **dibatalkan**; aplikasi memakai Laravel 12 + Rust biometric service (lihat ADR-001/002).
- Klaim "single binary" dihapus; distribusi berupa **satu paket Docker Compose**.
- Embedding 512-d → **128-d** (YuNet + SFace) untuk kepatuhan lisensi komersial.

### Batasan target (v1.0.0; implementasi belum diverifikasi)
1. **Tidak ada face matching offline.** Offline = antrean + status sementara (ADR-006).
2. **Bukan TTE legal.** QR verifikasi internal; integrasi PSrE di luar lingkup.
3. Akurasi 1:N bergantung pada hasil benchmark model baseline (08 ACC-01); bila gagal, wajib lisensi model komersial.
4. Hanya single-tenant; tidak ada mode multi-sekolah.
5. Aplikasi mobile native tidak tersedia; PWA installable + kiosk browser. Push PWA tidak dijamin di iOS.
6. GPS self-attendance (`F-25`/`S2`) bersifat opsional dan **post-GA (di luar v1.0.0-GA per 09 §3)**. Tidak ada skenario uji GPS untuk v1.0.0-GA di dokumen ini.
7. Gateway WhatsApp self-host memakai protokol unofficial; risiko ban/ToS ditanggung operasional sekolah. Cloud API resmi tersedia sebagai fallback.

---

## 2. Lingkungan & Data Uji

| Item | Ketentuan |
| :--- | :--- |
| Hardware acuan | Mini PC N100, 16 GB RAM, NVMe, Ubuntu 24.04 |
| Arsitektur build | Target image `linux/amd64` (pengujian lokal `arm64` saja tidak memvalidasi kesiapan produksi; `G-STACK`) |
| Kiosk acuan | Tablet Android 10+, 4 GB RAM, kamera 1080p, Chrome ≥ 120 |
| Jaringan | LAN 100 Mbps + Wi-Fi 5; uji juga Wi-Fi lemah (RSSI −75 dBm) |
| Data | 2.500 siswa sintetis + 50 wajah dewasa dengan consent tertulis (dilarang memakai data biometrik anak tanpa otorisasi & consent terdokumentasi) |
| Foto gerbang | 50 subjek × 5 kondisi (pagi, backlight, masker, kacamata, topi) dengan label kondisi dan kontrol akses sampel mentah |
| Model & lisensi | `YuNet` (MIT) + `SFace` (`sface-2021dec`, Apache-2.0), threshold awal 0,450, margin 0,060 (placeholder sampai kalibrasi Sprint 0); model PAD wajib berlisensi komersial; dilarang bobot InsightFace non-komersial |
| Provenance & bukti | Catat provenance dataset, consent tertulis dewasa, tag/checksum image `linux/amd64`, checksum & lisensi model, serta tanggal retensi/hapus dataset; arsip bukti uji tanpa PII/rahasia di log |
| Alat | k6 (load), Playwright (E2E), `hyperfine`/skrip latency, `pg_stat_statements`, perintah uji repo (`PLAT-01`) |

**Protokol akurasi (ACC-01):**
1. Enrollment 1–3 sampel per identitas.
2. Uji 1:N pada 2.500 galeri; hitung FAR/FRR pada sapuan threshold dan margin.
3. Laporkan jumlah perbandingan genuine/impostor, kurva FAR–FRR, threshold terpilih, margin, checksum model, dan contoh kegagalan.
4. Target: **FAR ≤ 0,1% pada FRR ≤ 5%**. Jika tidak tercapai → gate G-ACC gagal; eskalasi tertulis ke CEO/PO (lihat §3.9).

### 2.1 Fixture Sintetis (tanpa data nyata)

Seluruh fixture non-biometrik dibangkitkan deterministik dari satu seed per `run_id`; dilarang memakai data siswa/orang tua nyata, nomor WA nyata, NISN/NIP nyata, atau foto anak. Nilai penanda sintetis: nama `Siswa Uji 0001`, NISN `999000000001`, NIP `999900000001`, telepon `+628000000001`, email `@contoh.invalid`.

| Fixture ID | Isi | Dipakai oleh |
| :--- | :--- | :--- |
| `FX-SISWA-2500` | 2.500 siswa sintetis di 60 rombel (X/XI/XII), 5% nonaktif, 10% tanpa rombel, 10% consent belum, 85% enrollment | `PERF-*`, `DM-*`, `ACC-01`, `PRIV-01` |
| `FX-GURU-120` | 120 staf sintetis dengan 10 peran kanonik, termasuk multi-role dan 10 guru tanpa jadwal | `RBAC-*`, `SESSION-*`, `DASH-*` |
| `FX-KELAS-JADWAL` | 60 rombel, mapel, jadwal mingguan, tahun ajaran/semester, hari libur/ujian/Ramadan | `CAL-01`, `INVAL-*`, `EXPORT-*` |
| `FX-GATE-30H` | Event gerbang 30 hari: IN/OUT, terlambat, pulang cepat, re-entry, duplikat, `PROVISIONAL` | `GATE-01`, `MON-01`, `DASH-01`, `OFFLINE-*` |
| `FX-AKADEMIK` | Izin/sakit, gate pass (aktif/kedaluwarsa/dicabut), pelanggaran/poin, sesi JP + jurnal | `LEAVE-*`, `GATEPASS-*`, `SP-01`, `BOLOS-*`, `SESSION-*` |
| `FX-WA-OUTBOX` | Template WA, outbox (`PENDING`/`SENT`/`FAILED`/duplikat), webhook event | `WA-0*`, `DASH-02`, `OPS-06` |
| `FX-DEVICE` | Kiosk sintetis + pasangan token/secret yang dibangkitkan lokal (bukan kredensial produksi), state paired/unpaired/revoked | `SEC-01`, `SEC-06`..`10`, `OPS-04` |

Aturan: fixture dapat dibangkitkan ulang dari seed + checksum; file besar tidak di-commit; fixture biometrik mengikuti §2.3; setiap laporan mencatat fixture ID, seed, dan checksum.

### 2.2 Format Bukti Uji

Satu record per eksekusi ID, disimpan di luar repo bila memuat artefak biner:

| Field | Isi wajib |
| :--- | :--- |
| `test_id` | ID dari §3 (tidak boleh ID baru di luar registry) |
| `run_id`, `tanggal` | ID unik + waktu WIB |
| `build` | commit SHA, digest image, arsitektur (`linux/amd64` atau lokal `arm64`) |
| `environment` | host/perangkat, versi DB/Valkey/model, fixture ID + seed + checksum |
| `procedure` | perintah/skrip/langkah yang dijalankan, dapat diulang |
| `expected`, `actual` | hasil yang diamati; `request_id` bila error |
| `verdict` | `PASS`/`FAIL`/`BLOCKED`; `BLOCKED` bukan lulus |
| `evidence` | path + hash tangkapan/log/kurva; tanpa PII, token, secret, atau embedding |
| `operator`, `reviewer` | dua orang berbeda untuk gate P0 |

Status di §3 tetap `[ ]` sampai record `PASS` ditautkan. Bukti `arm64` lokal tidak menggantikan bukti `linux/amd64` untuk gate rilis; keduanya dicatat terpisah.

### 2.3 Gate Eksternal: Dataset Biometrik Dewasa

`ACC-01`, `PAD-01`, `PAD-02`, dan jalur wajah `PERF-01` memerlukan subjek manusia dewasa. Dataset 50 dewasa × 5 kondisi **tidak boleh** dibangkitkan sintetis dan tidak boleh memakai wajah anak. Sebelum pengumpulan/pemakaian wajib ada: (a) consent tertulis/informed consent per subjek dengan tujuan, retensi, dan hak tarik; (b) persetujuan tertulis CEO/legal/DPO untuk penyimpanan biometrik terenkripsi di luar repo; (c) provenance + checksum + tanggal hapus; (d) lisensi model/PAD komersial yang disetujui. Tanpa (a)–(d), ID tersebut tetap `[ ]` dan dilaporkan `BLOCKED` (lihat §3.9), bukan gagal. `PERF-01` juga membutuhkan Mini PC N100 16 GB + tablet Android 10+ sebagai host/perangkat acuan; `ACC-01`/`ACC-02`/`PAD-01`/`PAD-02` membutuhkan model YuNet/SFace/PAD berlisensi yang checksum dan versinya disetujui. Bukti pada host/perangkat lain atau dataset sintetis tidak menggantikan gate ini.

---

## 3. Checklist QA

### 3.1 Performa

| ID | Skenario | Target | Metode | Status |
| :--- | :--- | :--- | :--- | :--- |
| PERF-01 | 50 scan wajah berurutan di kiosk | p95 ≤ 1.500 ms end-to-end; p95 LAN ≤ 600 ms; p50 ≤ 300 ms | Timestamp frame→render, 3× run | [ ] |
| PERF-02 | Soak 5 rps selama 60 menit | 0 error 5xx; memori stabil (< 10% drift); queue < 100 | k6 + monitoring | [ ] |
| PERF-03 | Impor 2.500 siswa | ≤ 5 menit; 0 duplikat | Job + audit row count | [ ] |
| PERF-04 | Enrollment 2.500 foto | ≤ 150 ms/foto p95; job selesai ≤ 15 menit | Benchmark job | [ ] |
| PERF-05 | Ekspor e-Rapor 2.500 baris | ≤ 30 detik | Timer | [ ] |

### 3.2 Akurasi & Anti-Spoofing

| ID | Skenario | Target | Metode | Status |
| :--- | :--- | :--- | :--- | :--- |
| ACC-01 | 1:N 2.500 identitas | FAR ≤ 0,1% pada FRR ≤ 5% | Kurva FAR/FRR | [ ] |
| ACC-02 | Kualitas enrollment | Foto blur/ganda ditolak atau masuk review | 100 sampel rusak | [ ] |
| PAD-01 | Foto layar HP, video replay, masker cetak | ≥ 95% ditolak; wajah asli ≥ 98% lolos | 50 serangan / 50 asli | [ ] |
| PAD-02 | Ambiguous, `NO_MATCH`, dan `SPOOF_SUSPECT` (`03 §4.3`) | Hanya `MATCH` yang menulis event/presensi; `AMBIGUOUS` tidak mencatat dan meminta konfirmasi petugas/QR; `NO_MATCH`/`SPOOF_SUSPECT` tidak mencatat dan respons tanpa objek `user`/identitas kandidat | 20 kasus margin rendah + kasus `NO_MATCH`/`SPOOF_SUSPECT` | [ ] |
| MODEL-01 | Manifest artefak model: provenance, lisensi, checksum, dimensi input/output, dan `model_version` untuk YuNet, SFace, dan PAD (`03 BIO-01`, `02 ADR-004/ADR-010`, `05 §3.2`) | Manifest cocok dengan artefak yang dirilis (checksum + lisensi + notice); `model_version = sface-2021dec`; startup dengan salah satu model dihapus, korup, checksum salah, atau versi embedding tidak kompatibel membuat `/health` melaporkan `model.loaded:false` + kode artefak (`missing_manifest`/`invalid_manifest`/`version_mismatch`/`missing_file`/`unreadable`/`checksum_mismatch`) dan `/health/ready` (Laravel) 503 tanpa inferensi/pencocokan; **0** bobot InsightFace non-komersial atau aset privat di repo/image | Verifikasi checksum manifest + startup container per model dihapus/korup + review inventaris lisensi | [ ] |
| PIPE-01 | Pipeline preprocessing & inferensi deterministik (`03 BIO-03`, `02 ADR-004/ADR-010`): decode JPEG 256×256, YuNet + 5 landmark, align 112×112, SFace 128-d, quality, PAD, batas thread/semaphore `05 §8` | Output deterministik untuk model/versi yang dipin; decode error, no-face, multi-face, low-quality, spoof, dan service-unavailable mengembalikan outcome bertipe dan **tidak** menghasilkan embedding; PAD wajib ada untuk setiap kandidat match (missing/invalid PAD = gagal aman, bukan bypass); alignment dihitung server, bukan dari klien; jumlah thread inferensi dan semaphore tidak melebihi nilai `05 §8` | Unit test decode/no-face/multi-face/dimensi/missing-PAD + 100 sampel rusak/blur/duplikat (`ACC-02`) + 50 serangan/50 genuine (`PAD-01`) + inspeksi konfigurasi thread | [ ] |

### 3.3 Keamanan

| ID | Skenario | Target | Status |
| :--- | :--- | :--- | :--- |
| SEC-01 | Request kiosk tanpa token / HMAC salah / timestamp basi | 401; tidak ada inference | [ ] |
| SEC-02 | Matriks RBAC 10 peran × permission kunci | Tidak ada akses lintas peran | [ ] |
| SEC-03 | CSRF, XSS, SQLi, upload polyglot | Semua ditolak | [ ] |
| SEC-04 | Rate limit kiosk/login | 429 sesuai batas | [ ] |
| SEC-05 | Akses `/kiosk` dan `/api/v1/kiosk` via tunnel | 404/403 | [ ] |
| QR-01 | QR umur > 12 detik | `QR_EXPIRED` | [ ] |
| QR-02 | Replay QR step yang sama | `QR_REPLAY` | [ ] |
| QR-03 | TOTP secret tidak pernah dikirim ke klien | 0 kemunculan di response/log | [ ] |
| LICENSE-01 | Fingerprint mismatch (`US-04 AC-04.2`) | Grace 14 hari → read-only; pencatatan absensi/gerbang tetap berjalan; perubahan konfigurasi ditolak; tidak ada hard-brick | [ ] |
| LICENSE-02 | Clock rollback | Terdeteksi; lisensi tidak diperpanjang | [ ] |
| SEC-06 | Siklus pairing kiosk: pembuatan kode pairing (`device.manage`), kode kedaluwarsa (> 10 menit), pakai ulang kode, dan kode acak/ditebak di `POST /api/v1/kiosk/pair` | Hanya `device.manage` (`operator_tu`) yang dapat membuat kode (peran lain → 403); kode tersimpan sebagai hash di Valkey; kode valid ditukar sekali menjadi `device_id` + token + secret; kode > 10 menit, replay, atau salah ditolak tanpa membuat device/token; audit tercatat | [ ] |
| SEC-07 | Pasca-pairing: pemeriksaan ulang API admin/config/log dan validasi HMAC-SHA256 `timestamp + "." + raw_body` | Device secret ditampilkan tepat sekali saat pairing dan tidak pernah muncul lagi di endpoint admin, config, maupun log; request bertanda tangan valid dalam toleransi ±60 detik diterima, sedangkan manipulasi raw body atau timestamp > ±60 detik ditolak 401 sebelum inference | [ ] |
| SEC-08 | Pencabutan perangkat kiosk aktif (`devices.is_active = false`) | Hanya `device.manage` dapat mencabut (peran lain → 403); request kiosk memakai token/secret perangkat dicabut langsung ditolak 401/403 tanpa inference atau tulisan presensi; kiosk masuk state `unpaired/pairing`; audit pencabutan tercatat | [ ] |
| SEC-10 | Rotasi secret perangkat kiosk (`03 §4.1`) | Rotasi mengganti `devices.secret_encrypted` dan mencabut token Sanctum lama secara atomik; request dengan token/HMAC lama langsung ditolak 401 tanpa inference; secret baru tampil tepat sekali; rotasi tercatat di `audit_logs` | [ ] |
| QR-04 | Penerbitan TOTP QR sisi server pada kartu digital siswa (`S1`) tanpa paparan secret | Hanya siswa aktif pemilik (`student.card`) yang menerima payload step 10 detik `v1:<user_uuid>:<otp>:<step>` untuk dirinya sendiri (IDOR siswa lain / akun nonaktif / peran lain → 403); QR berotasi tiap 10 detik dengan peringatan ≤ 3 detik; mode offline menonaktifkan QR (tidak menghitung TOTP lokal); 0 kemunculan `totp_secret`/`totp_secret_encrypted` di response, header, Inertia props, DOM, `localStorage`, `sessionStorage`, `IndexedDB`, Service Worker cache, URL, atau log | [ ] |
| QR-05 | Verifikasi QR saat Valkey tidak tersedia (`02 §4`) | `POST /api/v1/kiosk/verify-qr` gagal tertutup (**503**) karena replay cache tidak tersedia dan tidak mencatat event/presensi | [ ] |
| RBAC-01 | Route-level RBAC read-only `T4` (`F-03`, `master.view` tanpa `master.manage`/`master.import`: `kepala_sekolah`, `wali_kelas`, `guru_mapel`, `guru_piket`, `guru_bk`) | Badge "Hanya lihat" tampil tanpa hover; aksi tambah/edit/inline-edit/impor/bulk-tulis/promosi/nonaktifkan disembunyikan sementara review potensi duplikat hanya-baca tetap dapat dilihat (`10 §3.2.1`); chip/kolom/tab `consent.*`, `enrollment.*`, `audit.view`, `notification.manage` tidak dirender tanpa izin dan parameter URL `consent=`/`enrollment=`/`view=tanpa-wajah` dibuang; request langsung `POST`/`PUT`/`PATCH`/`DELETE` → 403; peran tanpa `master.view` (`super_admin`, `satpam`, `siswa`, `orang_tua`) → 403 pada GET & API | [ ] |
| RBAC-02 | Route-level RBAC read-only `T7` (`F-05`, `inval.view` tanpa `inval.manage` — **keputusan pengguna: `wali_kelas` mendapat akses read-only `T7`**, bersama `kepala_sekolah` dan `guru_mapel`) | Daftar penugasan inval dapat dibaca pada route `T7` dengan mode hanya-baca; form/tombol tugaskan & cabut tidak dirender; request langsung `POST`/`PUT`/`PATCH`/`DELETE` penugasan atau pencabutan inval ditolak **403** oleh server; peran tanpa `inval.view`/`inval.manage` (`super_admin`, `guru_bk`, `satpam`, `siswa`, `orang_tua`) ditolak **403** pada GET maupun mutasi | [ ] |
| RBAC-03 | Route-level RBAC read-only `G1` (`F-13`, akses `R` per `11 §4.2` untuk `operator_tu`, `kepala_sekolah`, `wali_kelas`, `guru_bk`, `satpam` dibanding eksekusi `E` `guru_piket`) | Feed gerbang, hitungan status, dan daftar terlambat dapat dibaca sesuai scope peran (tanpa lintas rombel untuk `wali_kelas`, identitas minimal untuk `satpam`); kontrol mutasi ("Catat alasan"/"tandai ditindak") disembunyikan dan request langsung `POST`/`PUT`/`PATCH` ditolak **403** oleh server; peran tanpa `gate.monitor` (`super_admin`, `guru_mapel`, `siswa`, `orang_tua`) ditolak **403** pada GET maupun mutasi | [ ] |
| RBAC-04 | Denial server-side & batas row-scope lintas route (`11 §3`) | Request tanpa sesi → 401 (API)/redirect login; peran salah → 403; akun `is_active = false` → ditolak; pengguna multi-role hanya memperoleh union izin yang tetap dibatasi row-scope (rombel perwalian/jadwal diajar/diri sendiri/satu anak); pemisahan tugas `11 §6` berlaku (`operator_tu` izin/SP, `kepala_sekolah` master data, `guru_bk` enrollment, `satpam` nilai/poin/rekap); percobaan IDOR lintas kelas, siswa, atau anak mengembalikan 403/404 konsisten tanpa membocorkan keberadaan record; menyembunyikan tombol UI saja tidak dihitung lulus | [ ] |
| SEC-09 | TLS internal CA, secure context kamera, header keamanan Caddy, & header `Cache-Control` (`G-TLS`, `02 ADR-008`, `05 §3.4`) | Tablet kiosk mempercayai root CA internal pada `https://tatap.sekolah.internal`, izin kamera (`getUserMedia`) aktif, HTTP polos ditolak; 8 header keamanan Caddy (`HSTS`, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `COOP`, `COEP`, `CORP`, `Permissions-Policy`) hadir 100%; `manifest.webmanifest`/`sw.js` mengirim `Cache-Control: no-cache` dan respons API/data siswa mengirim `Cache-Control: no-store` | [ ] |
| LICENSE-03 | Fingerprint 2-dari-3 komponen (termasuk profil VPS) & ketahanan saat restore host baru (`F-07`, `US-04 AC-04.1`, `05 §1`) | Perubahan 1 dari 3 komponen (`product_uuid`, `machine-id`, serial disk) — termasuk profil VPS dengan `product_uuid` kosong/duplikat — tetap valid (2-dari-3 cocok); restore ke host baru dengan ≥ 2 komponen berubah masuk grace 14 hari tanpa memblokir pencatatan presensi *(prosedur re-issue vendor dicatat di §3.9)* | [ ] |
| AUTH-01 | Autentikasi web staf/siswa, hashing password, sesi, & profil sendiri (`03 §2.2`, `03 §4.1`, `12 §2`/`§3`, `F-32`) | Login/logout staf/siswa memakai sesi Laravel server-side (idle 120 menit, absolut 12 jam); sesi kedaluwarsa → 401 tanpa membocorkan keberadaan akun; password disimpan sebagai Argon2id (`password_hash`), bukan plaintext/hash lemah; `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, dan `GET/PATCH /api/v1/me` hanya mengubah profil sendiri (`profile.manage`), IDOR/peran lain → 401/403; drawer profil bukan layar ke-40; orang tua memakai Magic Link tanpa password dan sesi portal berakhir saat token sumber kedaluwarsa/logout | [ ] |

### 3.4 Fungsional Akademik

| ID | Skenario | Target | Status |
| :--- | :--- | :--- | :--- |
| BOLOS-01 | Scan IN pagi, absen di JP-3 tanpa pass | `BOLOS_JP` + notifikasi BK/piket | [ ] |
| BOLOS-02 | Siswa punya gate pass aktif atau izin disetujui (`US-10 AC-10.3`) | Tidak ditandai bolos | [ ] |
| SESSION-01 | Buka sesi ganda pada schedule+date | Ditolak; satu sesi | [ ] |
| INVAL-01 | Guru pengganti membuka sesi & mengisi jurnal (`US-17 AC-17.2`) | Berhasil membuka sesi dan mengisi jurnal; jejak guru asli (`schedule_substitutions`) tersimpan | [ ] |
| CAL-01 | Hari libur / Jumat cepat / Ramadan (`US-16 AC-16.1`–`16.3`) | Jam dan alpha menyesuaikan; override hanya berlaku pada tanggal target dan roster mingguan tetap utuh; slot konflik ditolak/diperingatkan sebelum simpan (`10 T6`); tidak retroaktif | [ ] |
| LEAVE-01 | Approve izin 2 hari | Semua JP pada rentang berubah | [ ] |
| CORR-01 | Koreksi status hari ini (`US-19 AC-19.2/19.3`) | Tercatat before/after, alasan wajib, aktor, dan waktu di `attendance_corrections` + `audit_logs`; notifikasi ke orang tua terkirim bila status berubah (kanal mengikuti `notifications_outbox`) | [ ] |
| CORR-02 | Koreksi > 7 hari oleh piket | Ditolak; hanya kepala sekolah | [ ] |
| EXPORT-01 | Ekspor e-Rapor | Kolom sesuai template; 0 sel kosong salah | [ ] |
| DOC-01 | Approve surat tugas/dispensasi (`US-06 AC-06.1/06.2`) | Pengajuan masuk antrean pending `P2` `kepala_sekolah` (daftar/riwayat via `GET /api/v1/documents`; aksi mulai pengajuan D-03); approve/reject ber-audit; PDF terbit + QR verifikasi | [ ] |
| DM-01 | Cari/filter 2.500 siswa | Hasil ≤ 500 ms; URL state shareable; ≤ 3 interaksi | [ ] |
| DM-02 | Bulk assign 100 siswa ke rombel | Preview + audit; atomic; tidak ada partial/undo yang tidak aman | [ ] |
| DM-03 | Impor 2.500 baris (`.xlsx` dan `.csv`) dengan 50 error (`US-02 AC-02.1/02.2/02.7`) | Kedua format diterima; laporan duplikasi NISN/NIP per baris dan baris gagal terunduh; progres job terlihat ≤ 1 detik; tidak ada partial import; ≤ 5 menit | [ ] |
| DM-04 | Review kandidat data ganda | Side-by-side; skip/update/nonaktifkan dengan alasan + audit; tidak memindah FK otomatis | [ ] |
| DM-05 | Keyboard/drawer data master | Fokus trap, Esc, Enter simpan, aria-live; lolos A11Y | [ ] |
| DM-06 | Keunikan route & handoff `T3`/`T4` (`F-02`/`F-03`, `10 §3.2.1 G`) | Aksi impor dari `T4` membuka alur kanonik tunggal `T3` (`/app/master/impor`) dengan konteks entitas tanpa wizard kedua/layar ke-40; berpindah kembali ke `T4` mempertahankan banner progres job; peran tanpa `master.import` ditolak 403 server-side | [ ] |
| ROUTE-01 | Keunikan peta route `F-01..F-33` & nav server-issued (`12 §2`–`§4`): hanya `/app/master/impor` sebagai wizard impor T3 yang dibuka dari T4, `/app/master/promosi` sub-route T4, dan `/app/profile` drawer/modal bukan layar ke-40 | Setiap fitur in-scope memetakan tepat satu route/halaman kanonik; tidak ada route impor kedua, wizard ke-40, route duplikat, atau route merge/hard-delete; nav berasal dari allowlist `10 §2` yang dikirim server, dan permission saja tidak menambah nav; route tanpa izin → 403/404; `/kiosk*` dan `/api/v1/kiosk*` tidak dipetakan Cloudflare Tunnel | [ ] |
| DM-07 | Batch promote kenaikan kelas (`F-02`, `US-02 AC-02.3`, `10 §3.2.1 I`) | Pemetaan rombel tahun ajaran asal ke tujuan berjalan atomic 1 transaksi (rollback total bila gagal); daftar konflik tampil (tanpa rombel, nonaktif, nama duplikat, rombel belum dibuat); unduh mapping pra-commit tersedia; `student_profiles.classroom_id` terbarui tanpa menghapus/mengubah riwayat `attendance_days` maupun `audit_logs`; perubahan tercatat di `audit_logs`; peran tanpa `master.import`/`master.manage` → 403 | [ ] |
| DM-08 | Data Health server-side, inline edit (Undo 10 dtk + konflik 409), & preferensi lokal vs URL (`F-03`, `US-02 AC-02.5/02.6/02.8`, `10 §3.2.1 B–E`) | Lima chip Data Health (potensi duplikat, tanpa rombel, guru tanpa jadwal, consent belum, enrollment) tampil sesuai izin dan klik chip memfilter tabel; angka dihitung server-side atas seluruh hasil filter, dihitung ulang setelah simpan/bulk/impor/promosi, dan chip 0 disembunyikan (semua 0 tampil "Data sehat"); inline edit hanya pada `full_name`/`phone_wa` dengan Undo 10 detik dan revert otomatis pada HTTP 409 (0 undo massal untuk bulk action); density, column chooser, urutan kolom, dan saved view pribadi tersimpan lokal (bukan di URL) | [ ] |
| GATE-01 | State machine gerbang lengkap IN/OUT, re-entry, pulang cepat, & job harian (`F-10`/`F-11`, `03 §3.1/§3.2`, `03 §5`) | Scan IN ≤ `late_after_time` → `HADIR` (`ON_TIME`); IN > batas → `TERLAMBAT` (`LATE`, `late_minutes > 0`); IN kedua hari sama mencatat event tanpa mengubah `first_in_at`; OUT ≥ `dismissal_time` → `departure_status = NORMAL` (`day_status` tetap); OUT < `dismissal_time` tanpa pass → `departure_status = EARLY` + review (`day_status` tetap); `attendance:late-sweep` (07:30) memberi notifikasi piket tanpa menandai `ALPHA`; `attendance:close-day` (15:30) menandai `BELUM_HADIR` → `ALPHA` hanya pada `SCHOOL_DAY` (0 pada `HOLIDAY`) | [ ] |
| GATE-02 | Idempotensi & keputusan exact match online (`03 BIO-04`, `03 §4.3`, `02 ADR-004/ADR-005/ADR-012`): top-2 per pengguna, threshold/margin dari `school_settings`, dan `client_event_id` duplikat | Hanya embedding aktif dengan `model_version` request yang dibandingkan melalui exact cosine (tanpa HNSW); tepat 2 kandidat; `MATCH` hanya jika top-1 ≥ threshold **dan** margin ≥ 0,060 (nilai settings, bukan konstanta kode); `AMBIGUOUS`/`NO_MATCH`/`SPOOF_SUSPECT` tidak menulis `gate_events`/`attendance_days`, respons tanpa identitas kandidat, dan percobaan ditolak mengikuti `AUD-01` (`gate_scan_attempts`, tanpa `user_id`/crop); `client_event_id` duplikat mengembalikan hasil event sebelumnya dan tetap 1 baris event; tulis `gate_events` + `attendance_days` atomik hanya untuk `MATCH`. Uji: threshold/margin sweep; 20 kasus margin rendah (`PAD-02`); request duplikat online; hitung baris sebelum/sesudah | [ ] |
| INVAL-02 | Penugasan/pencabutan guru pengganti & deteksi konflik jadwal (`F-05`, `US-17 AC-17.1/17.3`, `T7`) | Penugasan pada `(schedule_id, date)` menolak guru pengganti dengan konflik jadwal di slot sama, hanya berlaku pada tanggal target, mencegah sesi ganda antara guru asli dan pengganti (1 baris `teaching_sessions`), dan pencabutan mengembalikan hak buka sesi ke guru asli | [ ] |
| LEAVE-02 | Pengajuan izin (`S3`/`O2`), tolak wajib catatan, batal hari sama, & larangan self-approval (`F-19`/`F-26`, `US-07 AC-07.1/07.3`, `US-15 AC-15.4`, `11 §6 #2`) | Unggah 1 lampiran JPG/PNG/PDF ≤ 5 MB diterima (> 5 MB / tipe tidak sah ditolak); `W1` menampilkan pratinjau lampiran; penolakan tanpa `decision_note` ditolak; pembatalan approval pada hari sama mengembalikan status JP/harian dengan `attendance_corrections` + `audit_logs`; pemohon ditolak **403** saat mencoba menyetujui pengajuannya sendiri | [ ] |
| EXPORT-02 | Filter ekspor e-Rapor, job antrean async > 1 rombel, & batas scope `wali_kelas` (`F-21`, `US-18 AC-18.1/18.2`, `T8`/`W2`) | Filter tahun ajaran, semester, dan rombel akurat; ekspor > 1 rombel dijalankan via antrean async tanpa memblokir HTTP worker; `wali_kelas` ditolak **403** saat meminta ekspor rombel di luar perwaliannya | [ ] |
| DASH-01 | `P1` dashboard eksekutif (`F-29`, `dashboard.executive`): KPI hadir/terlambat/alpha per tingkat (X/XI/XII), tren 30 hari, daftar guru belum jurnal, filter tanggal/tingkat | Angka sesuai agregat `attendance_days`/`teaching_sessions`; cache ≤ 60 detik tidak memblokir jalur kiosk; peran tanpa `dashboard.executive` → 403; state loading/empty/hari libur/error/akses ditolak teruji | [ ] |
| DASH-02 | `T10` dashboard operasional TU (`F-30`/`F-31`, `dashboard.operational`): ringkasan operasional, health biometric, tab Notifikasi (`wa_templates`, `notifications_outbox`, retry) | Cakupan enrollment hanya tampil dengan `enrollment.manage`/`enrollment.view`; tab/editor/retry notifikasi hanya dengan `notification.manage` (peran lain → 403 server-side); health tanpa secret/PII; state loading/data tertunda > 15 dtk/hari libur/offline/error teruji | [ ] |
| GATEPASS-01 | Gate Pass terbit & validasi `OUT`/`RETURN` (`F-12`, `G2` → `K9`) | `guru_piket` (`gatepass.issue`) menerbitkan token acak 32 byte (disimpan sebagai hash) dengan alasan wajib, `valid_from`/`valid_until ≤ akhir hari`, dan validasi di luar jendela waktu ditolak; validasi `OUT` dan `RETURN` oleh `satpam`/`guru_piket` (`gatepass.validate`) mencatat `gate_pass_logs`, menautkan `gate_events.gate_pass_id`, memperbarui status menjadi `RETURNED`, dan menulis `audit_logs` | [ ] |
| GATEPASS-02 | Gate Pass kedaluwarsa & dicabut (`F-12`, `G2`/`K9`) | Validasi pass melewati `valid_until` menghasilkan `EXPIRED`, pass dicabut (`REVOKED`) ditolak, pass belum kembali melewati `valid_until` ditandai `EXPIRED` untuk daftar tindak lanjut (`AC-12.3`), dan peran tanpa `gatepass.issue`/`gatepass.validate` ditolak 403 server-side | [ ] |
| GATEPASS-03 | Gate Pass replay checkpoint & token tidak dikenal (`F-12`, `K9`) | Scan ulang checkpoint `OUT` atau `RETURN` yang sudah tercatat `VALID` ditolak (`USED`, ditegakkan unique index `gate_pass_logs_valid_unique`); token tidak dikenal mengembalikan `UNKNOWN`; log valid sebelumnya tidak berubah | [ ] |
| MON-01 | `G1` monitor gerbang & pencatatan alasan terlambat (`F-13`, `guru_piket`) | Menampilkan 5 event terakhir, hitungan status, daftar terlambat, filter kelas/waktu, dan badge data tertunda; pencatatan `late_reason` (5–120 karakter) tersimpan di `attendance_days.late_reason`/`late_reason_by` + audit; kandidat `AMBIGUOUS` tidak terekspos publik; state loading/empty/data tertunda/offline/gagal simpan teruji | [ ] |
| ATT-01 | `M2` presensi kelas JP (`F-17`, `session.attend`) | Hanya memuat roster kelas/jadwal yang diajar; simpan massal menyelaraskan kandidat `BOLOS_JP` terhadap gate IN, gate pass aktif, dan izin disetujui; bersifat network-only saat offline (tombol simpan/submit nonaktif + banner, 0 tulis ke `localStorage`/`IndexedDB`, reload membuang nilai volatil) | [ ] |
| SESSION-02 | `M3` tutup sesi JP & jurnal mengajar (`F-16`, `US-09 AC-09.1`, `POST /api/v1/teacher/sessions/{id}/close`) | Jurnal wajib 10–1.000 karakter (kosong/< 10/> 1.000 karakter ditolak); `opened_at`/`closed_at` diisi server sebagai `timestamptz` (bukan jam klien) dan `closed_at >= opened_at`; penutupan sesi ganda ditolak; bersifat network-only saat offline tanpa persistensi lokal | [ ] |
| EW-01 | `W2` early warning & rekap perwalian (`F-20`, `earlywarning.view`) | Siswa dengan 2 hari `ALPHA` terfinalisasi berturut-turut muncul pada peringatan dini rombel perwalian dan antrean notifikasi; siswa dengan izin disetujui, gate pass aktif, atau pada hari libur tidak memicu peringatan; ekspor hanya dengan `report.export`; peran tanpa `earlywarning.view` atau akses lintas rombel → 403 | [ ] |
| SP-01 | `B1` ledger pelanggaran & penerbitan SP 1–3 (`F-22`, `violation.manage`/`sp.issue`) | Poin siswa berasal dari ledger `violations` (bukan counter edit langsung); pembatalan pelanggaran mewajibkan alasan dan mengisi `voided_at`/`voided_by` + audit; `guru_bk` menerbitkan PDF SP 1–3 dengan `verification_code` unik + keterangan verifikasi internal (bukan TTE legal) + audit; peran tanpa izin ditolak 403 pada mutasi dan akses SP siswa lain | [ ] |
| HIST-01 | `S4` riwayat kehadiran & poin siswa (`F-28`, `history.view`) | Siswa hanya dapat membaca timeline gerbang, JP, pulang, saldo poin, dan gate pass miliknya sendiri; percobaan IDOR ke siswa lain → 403; mode offline menampilkan pesan butuh koneksi tanpa data dari cache lokal | [ ] |

### 3.5 Offline & Integrasi

| ID | Skenario | Target | Status |
| :--- | :--- | :--- | :--- |
| OFFLINE-01 | 10 event saat LAN putus, lalu sync | Semua tersimpan; 0 duplikat; status provisional | [ ] |
| OFFLINE-02 | Retry batch yang sama | `DUPLICATE`, data tidak berubah | [ ] |
| OFFLINE-03 | Clock skew 5 menit | Event `PROVISIONAL` + review | [ ] |
| OFFLINE-04 | Antrean kiosk mencapai batas 500 event dan event berumur > 24 jam (`02 ADR-006`, `10 K8`) | Tepat 500 event dipertahankan di IndexedDB; event ke-501 menampilkan state "antrean penuh" tanpa menimpa/menghapus event lama diam-diam; event berumur > 24 jam ditandai kedaluwarsa dan tidak disinkronkan sebagai kehadiran final; crop dihapus dari IndexedDB setelah sync ACK sukses; layar offline tidak menampilkan nama/kelas/identitas | [ ] |
| OFFLINE-05 | Batas payload `POST /api/v1/kiosk/sync-batch` (`03 §4.5`): ≤ 100 event / ≤ 8 MB, campuran `ACCEPTED`/`DUPLICATE`/`CONFLICT`, dan batch melewati batas | Batch > 100 event atau > 8 MB ditolak dengan error envelope; hasil per event sesuai kontrak; clock skew > 120 detik menghasilkan `PROVISIONAL`; retry tidak menggandakan dan tidak ada tulisan final parsial | [ ] |
| OFFLINE-06 | Penyimpanan kiosk at-rest & kehilangan perangkat (`03 BIO-09`, `02 ADR-006`): full-disk encryption + PIN tablet, isi antrean, dan recovery operator | Tablet wajib full-disk encryption + PIN sebelum dipasangkan; IndexedDB hanya berisi crop + `direction` + `client_event_id` + `client_timestamp` (**0** nama/kelas/NISN/embedding/QR secret/status final); perangkat hilang dapat dicabut dan antrean lokal tidak dapat dibaca tanpa PIN/kunci OS; prosedur recovery operator terdokumentasi. Uji: inspeksi IndexedDB/storage; perangkat terkunci/revoked | [ ] |
| CORR-03 | Review `PROVISIONAL`/`CONFLICT` di `G3` (`03 BIO-10`, `03 §4.5`, `02 ADR-012`, `10 G3`) | Event `PROVISIONAL`/`CONFLICT` tampil dengan crop, waktu klien/server, dan alasan; hanya peran berizin dapat accept/correct/reject; setiap aksi menulis `attendance_corrections` + `audit_logs` dengan aktor/alasan/before-after; event sumber tidak dihapus; tidak ada event provisional menjadi final tanpa aksi berizin; state `K8`/`K9` tidak membocorkan identitas. Uji: buat clock-skew & duplikat; review sebagai tiap peran | [ ] |
| ML-01 | Privasi Magic Link tidak dikenal, rusak format, tidak valid, atau dicabut (`O3`, `F-27`) | Halaman `O3` dan respons API menampilkan status generik + langkah menghubungi TU sekolah; **0** PII anak/wali (nama, kelas, NISN, foto, riwayat, nama wali) di HTML, JSON, header, cache, maupun log; respons tidak membedakan token yang pernah ada | [ ] |
| ML-02 | Privasi Magic Link kedaluwarsa (> 24 jam) & pemakaian ulang (`O3`, `F-27`) | Token melewati 24 jam ditolak pada `O3` tanpa PII; penukaran ulang token yang sudah `used_at` ditolak tanpa membuka sesi maupun menampilkan data anak | [ ] |
| ML-03 | Isolasi lintas-anak Magic Link (`O1`–`O4`, `F-27`) | Token/sesi yang terikat pada Anak A menolak baca bukti (`O1`), pengajuan izin (`O2`), dan lihat/ubah consent (`O4`) untuk Anak B — termasuk bila wali yang sama terhubung ke > 1 anak di `student_guardians` dan parameter URL/body `student_id` dimanipulasi; tidak ada daftar siswa dan tidak ada login password permanen; request lintas-anak mengembalikan 403/404 generik tanpa membocorkan identitas/eksistensi anak lain | [ ] |
| WA-01 | Scan masuk → WA orang tua via WAHA | p95 < 10 detik; magic link valid 24 jam | [ ] |
| WA-02 | Gateway timeout | Retry 3× lalu `FAILED`; tidak dobel | [ ] |
| WA-03 | Magic link dipakai 2× | Percobaan kedua ditolak | [ ] |
| WA-04 | Sesi WAHA logout | Alert; outbox tertahan; pairing ulang; tidak ada pesan hilang | [ ] |
| WA-05 | Webhook WAHA signature salah / event duplikat | 401; duplikat diabaikan; event tercatat | [ ] |
| WA-06 | Pesan uji notifikasi (`POST /api/v1/notifications/test`) & larangan blast marketing (`F-31`, `US-15 AC-15.5`, `03 §4.2`, `T10`) | Hanya `notification.manage` (`operator_tu`) yang dapat mengirim pesan uji (peran lain → 403); pesan uji terkirim < 10 detik ke nomor operator; 0 fitur/endpoint blast marketing massal via WAHA | [ ] |

### 3.6 Data, Privasi, Operasional

| ID | Skenario | Target | Status |
| :--- | :--- | :--- | :--- |
| PRIV-01 | Enrollment tanpa consent | Ditolak | [ ] |
| PRIV-02 | Cabut consent | Embedding & sampel terhapus; WA berhenti | [ ] |
| PRIV-03 | Purge capture > 30 hari | File hilang; `capture_path = NULL` | [ ] |
| PRIV-04 | Batas retensi kanonik `03 §6` (yang memiliki timestamp skema): capture 30 hari, magic link 24 jam, payload mentah `webhook_events` 30 hari, payload sensitif `notifications_outbox` terkirim 90 hari, rotasi backup 90 hari, preservasi `audit_logs` < 2 tahun & presensi < 5 tahun ajaran | Job berjalan dengan jam deterministik tepat sebelum, pada, dan sesudah batas; 0 penghapusan prematur; payload sensitif outbox/webhook dibersihkan sambil mempertahankan status; `audit_logs` < 2 tahun dan presensi < 5 tahun ajaran tidak terhapus *(pemicu "lulus + 1 tahun" & DSR diblokir di §3.9)* | [ ] |
| AUD-02 | Kelengkapan & sifat append-only `audit_logs` + antarmuka Audit `T9` (`F-08`, `10 T9`, `11 §6 #10`) | 100% aksi wajib audit (koreksi presensi, approval/tolak dokumen & izin, perubahan/void poin & SP, grant/revoke consent, lisensi, bulk/deaktivasi master, revoke device) menulis `audit_logs` lengkap (`actor_id`, `action`, `entity_type`, `entity_id`, `before`, `after`, `ip`, `created_at`) yang append-only (0 endpoint ubah/hapus); tab Audit `T9` mendukung filter tanggal/aktor & ekspor; `kepala_sekolah` hanya melihat tab Audit (read-only) di `T9` | [ ] |
| AUD-01 | Audit percobaan scan ditolak (`03 §2` `gate_scan_attempts`, `03 §4.3`–`4.5`, `SPEC-03`) | `NO_MATCH`, `AMBIGUOUS`, `SPOOF_SUSPECT`, `QR_EXPIRED`, `QR_REPLAY`, `INVALID_PAYLOAD`, dan `ACCOUNT_INACTIVE` ditulis ke `gate_scan_attempts` tanpa `user_id`, nama, crop, atau embedding; tidak mengubah `gate_events`/`attendance_days`; `client_event_id` unik dan idempoten; retensi 30 hari; query/UI tidak membocorkan identitas | [ ] |
| BACKUP-01 | Restore ke host bersih | Row count kunci cocok; app sehat | [ ] |
| BACKUP-02 | File backup di storage | Terenkripsi; tidak dapat dibaca tanpa key | [ ] |
| BACKUP-03 | Kepatuhan RPO/RTO, salinan lokal 7 hari, & kebijakan retensi backup (`NFR-09`, `02 §0`, `05 §4.1/§4.2`) | Restore drill di host bersih selesai ≤ 4 jam (RTO) dari backup ≤ 24 jam (RPO); backup 23:00 menyimpan salinan lokal 7 hari di `storage/backups/`, rotasi remote 90 hari, tidak menyertakan folder capture 30 hari tanpa enkripsi, dan memicu alert bila umur backup > 26 jam | [ ] |
| OPS-01 | `/health/ready` saat biometric mati | 503 + komponen gagal | [ ] |
| OPS-02 | Uptime 7 hari jam sekolah (`05:30–17:00 WIB`) | ≥ 99,5% dengan interval probe & denominator menit operasional tercatat (gate terpisah dari pilot `UAT-01`) | [ ] |
| OPS-03 | Disk 90% | Alert + purge otomatis | [ ] |
| OPS-04 | Topologi Compose `linux/amd64`, isolasi port internal, hardening container, & token biometric (`G-STACK`, `02 §1`, `05 §2/§3.3/§7`, `QA-01`) | Image `tatap-app` & `tatap-biometric` berarsitektur `linux/amd64` berjalan sehat di Compose; scan port eksternal hanya menemukan `443/tcp` (`app`, `biometric`, `db`, `valkey`, `waha` 0 port publik); container non-root + `no-new-privileges`, `.env` mode `600`; `/v1/embed` menolak panggilan tanpa `BIOMETRIC_SERVICE_TOKEN` sah | [ ] |
| SVC-01 | Kontrak internal Rust `POST /v1/embed` & `GET /health` (`03 BIO-02`, `03 §4.8`, `02 ADR-002`): service token, validasi content-type/dimensi/ukuran/decode sebelum inferensi, respons `embedding[128]`+quality+spoof+`model_version`+landmarks, timeout/concurrency, stateless | Tanpa token → 401; tipe/dimensi/ukuran/decode salah → error stabil tanpa inferensi; respons sukses memuat 128 dimensi + quality + spoof + versi + landmark tanpa path/stack trace; service tidak membuka koneksi PostgreSQL/Valkey dan tidak menyimpan sesi/payload; timeout dan konkurensi terbatas tidak mematikan proses; `/health` hanya mengekspos status/versi model. Uji: `cargo test` + smoke Compose; request tanpa token/malformed/oversized/corrupt/timeout; inspeksi koneksi & log | [ ] |
| OPS-05 | Mode degradasi terkendali saat komponen gagal (`02 §4`) | (a) Biometric down / model gagal muat → `/health/ready` 503 & kiosk tampil "Mode QR" tanpa tulisan parsial; (b) PostgreSQL down → app tampil halaman maintenance (`X1`), kiosk antre IndexedDB provisional, 0 partial write; (c) Valkey down → QR fail-closed 503 (`QR-05`) & face verify tetap jalan best-effort; (d) Internet/tunnel down → kiosk LAN tetap normal & WA tertahan di outbox | [ ] |
| OPS-06 | Ambang monitoring/alert (`05 §6`), redaksi log JSON 14 hari, & isolasi dashboard WAHA (`05 §6`, `QA-11`) | 10 sinyal alert `05 §6` (health 3×, p95 > 800 ms/15 mnt, queue > 500/5 mnt, disk > 85%, backup > 26 jam, lisensi < 30 hari, kiosk heartbeat > 5 mnt, WAHA `WORKING` false > 2 mnt, outbox > 5 mnt, 5xx > 1%/5 mnt) terpicu & pulih pada ambang; log JSON (rotasi 14 hari) berisi 0 embedding, token, `totp_secret`, atau API key WAHA; dashboard WAHA tidak dipublikasikan *(kanal alert non-WA saat WAHA mati diblokir di §3.9)* | [ ] |
| ROLLBACK-01 | Rollback image setelah migrasi | App versi lama jalan; data tidak korup | [ ] |

### 3.7 UX & Kompatibilitas

| ID | Skenario | Target | Status |
| :--- | :--- | :--- | :--- |
| A11Y-01 | Kontras, keyboard, & target sentuh kiosk/dashboard (`NFR-11`) | WCAG 2.1 AA; target sentuh kiosk ≥ 64 px dan dashboard/mobile ≥ 48 px; fokus terlihat | [ ] |
| COMPAT-01 | Chrome Android 10/12/14, Edge desktop | Semua fungsi kritis jalan | [ ] |
| UX-01 | Pengguna baru mengoperasikan kiosk | ≤ 1 menit pelatihan; 0 kesalahan kritis | [ ] |
| UX-02 | State `AMBIGUOUS`/`SPOOF` | Tidak menampilkan nama kandidat di layar publik | [ ] |
| UX-03 | Offline banner | Jelas, tidak menutupi wajah | [ ] |
| UX-04 | Halaman error/status `X1` & state layar wajib (`10 §1`, `10 §3.8`, `04 §7`) | Seluruh varian `X1` (403, 404, 500, offline, maintenance, lisensi read-only) tampil jelas tanpa stack trace, secret, atau path internal; layar v1.0 in-scope menyediakan state loading, empty, no-result, error (dengan `request_id`), offline, dan permission-denied | [ ] |
| PWA-01 | Pasang PWA staf/siswa di Chrome Android | Prompt instalasi; ikon; mode standalone | [ ] |
| PWA-02 | Offline shell | App shell tampil; data sensitif tidak di-cache; pesan jelas | [ ] |
| PWA-03 | Update deploy | Prompt versi baru; reload; tidak ada state korup | [ ] |
| PWA-04 | iOS Safari | Add to Home Screen; keterbatasan push terdokumentasi | [ ] |
| PWA-05 | Inspeksi cache & penyimpanan klien PWA (`CacheStorage`, service worker precache & scope, `localStorage`, `sessionStorage`, `IndexedDB`) setelah login & navigasi staf/siswa (`S1`, `M2`/`M3`), akses Magic Link (`O1`–`O4`), cetak/PDF, offline, logout, dan ganti pengguna | Hanya aset statis berversi & halaman offline generik yang di-cache; **0** entri `/api/v1/*`, Inertia JSON, HTML terautentikasi, data siswa/presensi, foto/capture/lampiran, payload QR/TOTP, cookie/`Set-Cookie`, CSRF, cetak/PDF, atau token Magic Link; `IndexedDB` kosong untuk staf/siswa/orang tua; scope SW `/app` terpisah dari `/kiosk` dan tidak dapat membaca IndexedDB kiosk; logout menghapus runtime cache sehingga pengguna berikutnya melihat 0 data sebelumnya | [ ] |
| PWA-06 | Batas offline & install affordance PWA (`04 §11`, `10 §3.9`) | Affordance instalasi tidak tampil di `T1` login, `/kiosk`, portal Magic Link (`O1`–`O4`), maupun mode standalone; penolakan disimpan 30 hari; `M2` presensi JP, `M3` jurnal, dan `S3`/`O2` izin menonaktifkan aksi tulis saat offline tanpa antrean lokal | [ ] |
| UAT-01 | Sekolah pilot 3 hari operasional | Tanpa workaround manual; operator menyelesaikan SOP | [ ] |

### 3.8 Setup, Cetak, dan Kiosk

| ID | Skenario | Target | Status |
| :--- | :--- | :--- | :--- |
| SETUP-01 | `T2` setup wizard 6 langkah (`F-01`, `US-01`): lisensi → identitas → zona waktu & jam gerbang → impor Dapodik (skip) → rekam wajah (skip) → selesai, termasuk refresh di tengah langkah | Setiap langkah tersimpan dan dapat dilanjutkan setelah refresh tanpa kehilangan input sebelumnya; melewati langkah opsional impor & enrollment tetap menyelesaikan setup tanpa mewajibkan data master | [ ] |
| SETUP-02 | `T2` validasi gagal & otorisasi setup (`F-01`, `school.settings`): NPSN kosong/duplikat, upload logo gagal/format salah, jendela jam gerbang tidak valid, koordinat geofence tidak valid (bila diisi), dan akses peran non-`operator_tu` | Error field jelas tanpa membuat record sekolah parsial atau menghapus input lain; NPSN unik ditegakkan; default `Asia/Jakarta` & seluruh timestamp `timestamptz`; peran non-`operator_tu` ditolak **403** server-side | [ ] |
| SETUP-03 | Propagasi setelan `T2` (`US-01 AC-01.2..01.4`): nama, logo, NPSN, kepala sekolah, warna aksen, zona waktu, dan `gate_open_time`/`late_after_time`/`dismissal_time` | Kop PDF, header login, dan warna aksen berubah tanpa edit kode; zona waktu & jam gerbang tersimpan dipakai oleh `/api/v1/kiosk/config` dan state machine presensi; mengubah satu langkah tidak diam-diam mengubah zona waktu/cutoff lain | [ ] |
| PRINT-01 | Lima template cetak (`10 §6`): Rekap Kehadiran Semester (A4 portrait), Surat Peringatan SP 1–3 & dokumen disetujui (A4 portrait), Gate Pass slip (80 mm), Kartu Pelajar (CR80 85,6 × 54 mm), Laporan Eksekutif (A4 landscape) | Ukuran/orientasi kertas tepat tanpa terpotong; kop/logo/NPSN dinamis dari `school_settings`; QR verifikasi dapat dipindai (22×22 mm pada dokumen A4); keterangan tegas "verifikasi internal, bukan TTE legal" tampil pada SP/dokumen; **0** secret TOTP atau QR bypass presensi statis pada kartu CR80; hasil konsisten saat cetak ulang; tidak di-cache Service Worker PWA | [ ] |
| PRINT-02 | Verifikasi publik QR cetak di `GET /verify/{code}` (`03 §4.2`, `01 AC-06.2/06.3`) | Kode valid hanya menampilkan jenis/keaslian/status dokumen tanpa PII sensitif; kode salah/tidak dikenal ditolak generik tanpa oracle; cetak ulang memakai kode yang sama; halaman menyatakan verifikasi internal, bukan TTE legal/tersertifikasi | [ ] |
| KIOSK-01 | **Keputusan pengguna — TTS publik kiosk tanpa identitas:** periksa audio `SpeechSynthesis` & teks `tts_message` pada `K3`, `K4`, `K7`, `DUPLICATE`, `K6`, `K5`, `K8`, dan `K9` | Ucapan maupun teks `tts_message` memuat **0** nama siswa, NISN/NIP, kelas, atau identitas personal lain — hanya status/arah/waktu netral atau instruksi umum; TTS berjalan asinkron tanpa menunda feedback visual dan fallback ke chime + teks bila voice `id-ID` tidak tersedia | [ ] |
| KIOSK-02 | **Keputusan pengguna — kartu hasil kiosk tanpa NISN:** periksa teks tampil, atribut DOM, `aria-label`, ticker, TTS, dan payload tampilan pada `K3`, `K4`, `K6`, `K7`, `DUPLICATE`, `K5`, `K8`, dan `K9` | `NISN` / `identity_number` muncul **0 kali** di seluruh hasil kiosk; hanya identitas minimum yang diizinkan yang tampil pada state `MATCH`/`LATE`/`OUT`/`DUPLICATE`; state `K8` offline dan `K5` `AMBIGUOUS`/`SPOOF_SUSPECT` tidak menampilkan identitas siswa sama sekali | [ ] |
| KIOSK-03 | Gate capture `K2` sebelum verifikasi (`04 §5.2`, `10 K2`): wajah tidak stabil/keluar frame, multi-wajah, terlalu jauh/dekat, dan liveness gagal | Tidak ada event/presensi sebelum capture valid; auto-capture hanya setelah wajah stabil ±300 ms; multi-wajah/terlalu jauh/dekat menampilkan state dan tidak memilih kandidat; liveness gagal → `SPOOF_SUSPECT` tanpa tulisan; timeout `DETECTING` 3 dtk / `LIVENESS` 5 dtk kembali `IDLE` | [ ] |
| KIOSK-04 | State machine & capture kiosk `K1`–`K9` (`03 BIO-07`, `10 K1`–`K9`, `04 §5.2`): K1 ready, K2 capture, K3/K4 hasil, K5 no-match/ambiguous/spoof, K6 QR, K7 OUT, K8 offline, K9 gate pass; crop 256×256 JPEG ≤ 40 KB + UUID + timestamp; kamera ditolak/tidak ada; reduced motion/audio | Setiap state `K1`–`K9` dapat dicapai dan menampilkan state loading/error/duplikat yang benar; auto-capture hanya setelah wajah stabil ±300 ms; crop 256×256 JPEG ≤ 40 KB dengan `client_event_id` UUID dan `client_timestamp`; kamera ditolak/tidak ada/unsupported browser menampilkan instruksi dan **tidak** menulis event; tanpa scroll, target sentuh ≥ 64 px, arah IN/OUT jelas, reduced-motion & fallback audio non-blocking; `K5`/`K8` tidak menampilkan identitas. Panel diagnostik `K1`/`K8` tidak diuji sampai permission-nya ditetapkan (`BLK-FE-04`/D-04) | [ ] |
| KIOSK-05 | Kontrak endpoint kiosk non-session (`03 BIO-05`, `03 §4.1`–`4.5`, `02 ADR-007`): `/api/v1/kiosk/config`, `/api/v1/kiosk/verify-face`, `/api/v1/kiosk/verify-qr`, `/api/v1/kiosk/sync-batch`, `/api/v1/kiosk/passes/validate` | Semua endpoint kiosk bekerja tanpa session/CSRF web; `/api/v1/kiosk/sync-batch` hanya menerima event `FACE_REC` dan mengembalikan `ACCEPTED`/`DUPLICATE`/`CONFLICT` per item; error memakai envelope + `request_id`; log tidak memuat crop, embedding, TOTP/device secret, pairing code, atau token; respons gagal tidak memuat identitas | [ ] |

### 3.9 Blocker Kontrak Terbuka & Catatan Scope

Perilaku yang kontrak kanoniknya belum ditetapkan **tidak** ditambahkan sebagai ID uji di §3.1–§3.8. Penambahan ID uji baru dilakukan setelah dokumen sumber terkait diperbarui dan disetujui:

| Area / Gate | Blocker | Syarat sebelum ID uji ditambahkan / dijalankan |
| :--- | :--- | :--- |
| DSR Export & Delete (`SPEC-03`, `SPEC-05`, `US-20`) | Ekspor & penyimpanan DSR (`data_subject_requests`, `03 §2/§6`) sudah ditutup di `13`; **penghapusan data tetap `BLOCKED-LEGAL` (D-01)** karena benturan hak hapus vs retensi presensi 5 tahun ajaran dan audit 2 tahun. SLA 14 hari `01 AC-20.3` tetap di luar cakupan uji | Keputusan tertulis CEO/legal (D-01) soal scope hapus & pengecualian retensi; sampai itu tidak ada ID uji hapus DSR |
| Audit percobaan kiosk ditolak (`SPEC-03`) | Kontrak ditutup: `03` kanonik memuat `gate_scan_attempts` (tanpa `user_id`/crop) dan `13` menutup `AUD-01`; implementasi migrasi/kode & eksekusi uji belum dijalankan, sehingga `AUD-01` tetap `[ ]` | Jalankan migrasi + kode lalu uji `AUD-01`; tidak ada blocker kontrak |
| Fallback WAHA → Cloud API & status outbox (`SPEC-04`, `COM-01`, `COM-03`) | Kontrak transisi outbox (`FAILED`, tanpa `DEAD`), pemicu fallback, dan verifikasi webhook Cloud API ditutup di `03 §4.1` (`CLOSED-CONDITIONAL`); eksekusi fallback menunggu akun provider, template, dan bukti opt-in (D-07, eksternal) | Provider/PO menyediakan akun, template, dan bukti opt-in; sampai itu fallback Cloud API tidak dijalankan |
| Surface permission D-02..D-06 (`SPEC-01`) | Masih terbuka: (1) `calendar.view` surface (D-02); (2) `document.request` start surface (D-03); (3) `device.view` satpam & auth panel diagnostik (D-04); (4) `earlywarning.view` kepala/BK (D-05); (5) aksi lapor M2 vs `bolos.followup` (D-06). `support.access`, `pwa.access`, `session.journal` M3, visibilitas `T10`, dan koreksi hari ke-1..7 sudah ditutup di `13` | PO menjawab D-02..D-06; `03`/`10`/`11` diselaraskan sebelum surface dikirim |
| Retensi "lulus + 1 tahun" & ambang SP (`SPEC-03`, `SPEC-04`, `ENG-01`) | (1) `users`/`student_profiles` belum punya `graduated_at` untuk purge embedding/foto lulus + 1 tahun; (2) ambang poin SP 1–3 & konflik peran approval SP tingkat lanjut (`01 §2` `kepala_sekolah` vs `03 §2.1`/`11 §4` hanya `guru_bk`); (3) definisi "alpha 2 hari berturut-turut" melintasi libur & transisi konflik scan gerbang di hari izin disetujui (`04 §6.2`); (4) ambang duplikat wajah antar-siswa (`AC-03.4`) | `03`/`04` menutup kontrak retensi & ambang tersebut |
| Deployment, pemulihan, & alerting non-WA (`SPEC-07`) | (1) Pipeline build/uji `linux/amd64`, kebijakan provenance/signing image yang disetujui Lead, & NTP/timezone; (2) prosedur & alert renewal CA internal Caddy + re-trust tablet; (3) daftar final tabel inti untuk asersi row count `BACKUP-01`/`BACKUP-03`, keputusan backup terenkripsi vs re-pair `waha/sessions`, dan prosedur vendor re-issue lisensi pasca-restore pada fingerprint baru (`LICENSE-03`); (4) prosedur drain antrean & maintenance window migrasi (`ROLLBACK-01`); (5) kanal alert operasional resmi ketika WAHA mati (karena `05 §6` menyebut alert WA) | DevOps/Lead menetapkan kontrak `SPEC-07` pada `05` dan prosedur `DO-02..11` |
| Kalibrasi biometrik, model PAD, & keputusan ACC-01 (`SPEC-08`) | Ambang cosine `0,450`, margin `0,060`, dan threshold skor PAD masih placeholder sampai kalibrasi Sprint 0; pemilihan bobot model PAD komersial & provenance/consent tertulis dataset wajib ditetapkan; bila `ACC-01` gagal, klaim rilis terblokir sampai keputusan tertulis CEO/PO (turunkan klaim akurasi vs lisensi model komersial) | QA/BE/CEO mencatat hasil kalibrasi Sprint 0, inventaris model/consent, dan keputusan `ACC-01` |
| **Gate eksternal** dataset, model, & host biometrik (`SPEC-06`, `SPEC-08`, §2.3) | `ACC-01`, `PAD-01`, `PAD-02`, dan jalur wajah `PERF-01` membutuhkan 50 subjek dewasa × 5 kondisi dengan consent tertulis, persetujuan CEO/legal/DPO untuk penyimpanan terenkripsi di luar repo, provenance/checksum/tanggal hapus, dan lisensi model/PAD komersial. `PERF-01` juga membutuhkan Mini PC N100 16 GB + tablet Android 10+ acuan; `MODEL-01`/`PIPE-01` membutuhkan artefak YuNet/SFace/PAD final beserta checksum, notice, dan `model_version`. Dilarang memakai data biometrik anak atau data siswa nyata; dataset sintetis tidak menggantikan validasi FAR/FRR | Persetujuan tertulis (a)–(d) pada §2.3, inventaris artefak model/PAD final, dan host N100/tablet acuan tersedia serta dicatat QA; sampai itu ID terkait dilaporkan `BLOCKED`, bukan `PASS`/`FAIL` |
| Matriks 5 template cetak (`SPEC-01`, `10`) | `PRINT-01` menyebut lima template dan ukuran (A4 portrait, 80 mm, CR80 85,6 × 54 mm, A4 landscape), tetapi `10` hanya memuat satu baris DoD "Cetak 5 template lulus uji A4/80mm/CR80" dan tidak mengenumerasi template, orientasi, margin, atau QR per template | UIUX/PO menerbitkan matriks cetak kanonik di `10`; sampai itu `PRINT-01` tidak boleh dieksekusi/diklaim lulus |

**Kontrak tertutup, implementasi belum dijalankan:** TOTP QR server-side (`QR-04`), check-in wajah sesi guru (`SESSION-01`), peta route penuh `F-01..F-33` (`ROUTE-01`), revoke/rotate device (`SEC-08`/`SEC-10`), aktivasi lisensi `T1` (`LICENSE-01`/`02`), dan aksi G1 "tandai ditindak" (`MON-01`) sudah ditutup di `03`/`12`/`13`. Item-item ini bukan blocker kontrak lagi, tetapi implementasi/uji belum dijalankan sehingga seluruh ID tetap `[ ]` dan belum P0.

**Catatan scope:** GPS self-attendance (`F-25`/`S2`) adalah **post-GA** (`09 §3`) dan tidak memiliki skenario uji v1.0.0-GA. `Docs/Prototype/*` bersifat simulasi dan **tidak pernah** menjadi bukti QA (catatan: prototype `mobile.js` menampilkan teks draft offline yang bertentangan dengan kontrak network-only `04 §11.5`/`10 §3.9`, dan prototype `parent.js` menampilkan teks SLA 14 hari yang diabaikan).

---

## 4. Kriteria Lulus GA

### 4.1 Daftar Gate P0 (Wajib Lulus)
Rilis `v1.0.0-GA` hanya boleh dikirim bila **semua item P0 berikut lulus dengan bukti terverifikasi**:
- `PERF-01`, `PERF-02`, `ACC-01`, `PAD-01`, `SEC-01`, `SEC-02`, `SEC-05`, `QR-01`, `QR-02`, `LICENSE-01`, `BOLOS-01`, `OFFLINE-01`, `WA-01`, `WA-04`, `WA-05`, `PWA-01`, `PWA-02`, `DM-01`, `DM-02`, `DM-03`, `DM-04`, `PRIV-01`, `PRIV-02`, `BACKUP-01`, `OPS-01`.

> ID di §3 yang belum P0 (termasuk `SPEC-06`, `SEC-10`, `KIOSK-03`, `AUD-01`, `AUTH-01`, `AUD-02`, `ROUTE-01`, serta `MODEL-01`, `PIPE-01`, `SVC-01`, `GATE-02`, `KIOSK-04`/`05`, `OFFLINE-06`, `CORR-03`) tetap `[ ]` dan belum ditetapkan sebagai P0; release owner meninjau dan menetapkan perubahan daftar P0 pada §4.1 setelah kontrak `PLAT-00` diterima.

### 4.2 Syarat Rilis & Pemisahan Gate
1. Tidak ada defect terbuka severity **Critical/High**.
2. **Pemisahan gate (`SPEC-08`):** `UAT-01` (satu sekolah pilot menyelesaikan 3 hari operasional berturut-turut tanpa workaround manual) dan `OPS-02` (observasi uptime 7 hari jam sekolah 05:30–17:00 WIB ≥ 99,5% dengan interval probe & denominator menit operasional tercatat) keduanya lulus secara terpisah.
3. Seluruh gate Sprint 0 (`02 §7`: `G-STACK`..`G-DM`) dan skenario v1.0 pada §3.1–§3.8 telah dijalankan pada aplikasi sumber berarsitektur `linux/amd64` (bukan prototype), serta blocker §3.9 yang memengaruhi cakupan GA telah ditutup.
4. Backup restore drill (`BACKUP-01`/`BACKUP-03`) dan rollback drill pasca-migrasi (`ROLLBACK-01`) terdokumentasi.
5. Inventaris rilis lengkap: checksum image `linux/amd64`, lisensi & checksum model (0 bobot non-komersial terlarang), kalibrasi threshold/margin, serta provenance & consent tertulis dataset uji.
6. Dokumen 05/06 diserahkan; operator dilatih untuk seluruh SOP kritis.
7. Jika `ACC-01` gagal: klaim akurasi diturunkan **atau** lisensi model komersial disetujui tertulis oleh CEO/PO; rilis tidak boleh mengklaim FAR ≤ 0,1% maupun menerbitkan klaim pemasaran di luar metrik yang lulus uji.
8. Fitur `F-25` (Absen GPS, `AC-14.3`, `S2`) tetap di luar gate `v1.0.0-GA` (`09 §3`) kecuali PO mengubah lingkup secara resmi.
9. Status rilis pada dokumen ini tetap **`Belum dirilis`** sampai seluruh kriteria di atas lulus dan disetujui tertulis oleh release owner (`QA-16`).

---

## 5. Matriks Traceability

### 5.1 NFR (`01 §3`) → Test ID

| Requirement | Test |
| :--- | :--- |
| NFR-01 latensi | `PERF-01` |
| NFR-02 kapasitas | `PERF-02` |
| NFR-03 availability | `OPS-01`, `OPS-02`, `OPS-05` |
| NFR-04 akurasi | `ACC-01`, `ACC-02` *(duplikat antar-siswa diblokir §3.9)* |
| NFR-05 anti-spoof | `PAD-01`, `PAD-02`, `KIOSK-03` |
| NFR-06 keamanan | `SEC-01`..`10`, `RBAC-01`..`04`, `QR-01`..`05`, `AUTH-01` |
| NFR-07 privasi | `PRIV-01`..`04`, `AUD-02`, `ML-01`..`03`, `KIOSK-01`..`02` *(DSR & lulus+1 thn diblokir §3.9)* |
| NFR-08 offline | `OFFLINE-01`..`05` |
| NFR-09 backup | `BACKUP-01`..`03`, `ROLLBACK-01` |
| NFR-10 lisensi | `LICENSE-01`..`03` |
| NFR-11 usability | `A11Y-01`, `UX-01`..`04`, `PRINT-01` |
| NFR-12 kompatibilitas | `COMPAT-01` |
| NFR-13 PWA | `PWA-01`..`06` |
| NFR-14 gateway WA | `WA-01`..`06` *(fallback Cloud API diblokir §3.9)* |
| NFR-15 Data Master UX | `DM-01`..`08`, `PERF-03`, `ROUTE-01` |

### 5.2 User Story (`01 §4`, `US-01`..`US-20`) → Test ID

| User Story | Ringkasan & AC | Test ID |
| :--- | :--- | :--- |
| US-01 | Setup Wizard & White-Label (`AC-01.1`–`01.4`) | `SETUP-01`..`03`, `PRINT-01`, `UX-04` |
| US-02 | Impor Dapodik, Workspace Data Master, & Kenaikan Kelas (`AC-02.1`–`02.8`) | `PERF-03`, `DM-01`..`08`, `ROUTE-01`, `RBAC-01`, `UX-04` |
| US-03 | Batch Face Enrollment (`AC-03.1`–`03.4`) | `PERF-04`, `ACC-02`, `PRIV-01`, `UX-04` *(AC-03.4 ambang duplikat diblokir §3.9)* |
| US-04 | Lisensi Fingerprint & Backup (`AC-04.1`–`04.4`) | `LICENSE-01`..`03`, `BACKUP-01`..`03` *(prosedur re-issue §3.9)* |
| US-05 | Executive Bento Dashboard (`AC-05.1`–`05.3`) | `DASH-01`, `PRINT-01`, `UX-04` |
| US-06 | Approval & Verifikasi Dokumen (`AC-06.1`–`06.3`) | `DOC-01`, `PRINT-01`..`02`, `AUD-02` *(`document.request` diblokir §3.9)* |
| US-07 | Monitoring Rombel & Verifikasi Izin (`AC-07.1`–`07.3`) | `LEAVE-01`, `LEAVE-02`, `AUD-02`, `UX-04` |
| US-08 | Rekap Rapor & Early Warning (`AC-08.1`–`08.2`) | `EW-01`, `EXPORT-01`, `EXPORT-02`, `PRINT-01`, `UX-04` |
| US-09 | Presensi Diri & Buka Sesi JP (`AC-09.1`–`09.2`) | `SESSION-01`, `SESSION-02`, `ATT-01` |
| US-10 | Deteksi Bolos Jam Tengah (`AC-10.1`–`10.3`) | `BOLOS-01`, `BOLOS-02`, `ATT-01`, `SP-01` |
| US-11 | Kiosk Face Recognition (`AC-11.1`–`11.4`) | `PERF-01`..`02`, `ACC-01`, `PAD-01`..`02`, `SEC-01`, `SEC-09`, `GATE-01`, `MON-01`, `OFFLINE-01`..`05`, `KIOSK-01`..`03`, `UX-01`..`04` |
| US-12 | Gate Pass Izin Keluar (`AC-12.1`–`12.3`) | `GATEPASS-01`..`03`, `BOLOS-02`, `PRINT-01`, `UX-04` |
| US-13 | Poin Pelanggaran & Generator SP (`AC-13.1`–`13.3`) | `SP-01`, `HIST-01`, `PRINT-01`..`02`, `AUD-02` *(ambang SP diblokir §3.9)* |
| US-14 | Dynamic QR (`AC-14.1`–`14.2`) & GPS opsional (`AC-14.3`) | `QR-01`..`05`, `HIST-01`, `PRINT-01`; `AC-14.3` → **Post-GA (di luar v1.0 GA per `09 §3`)** |
| US-15 | Notifikasi WA & Magic Link (`AC-15.1`–`15.5`) | `WA-01`..`06`, `ML-01`..`03`, `LEAVE-02` *(Cloud API fallback diblokir §3.9)* |
| US-16 | Kalender Akademik & Shift Jam (`AC-16.1`–`16.3`) | `CAL-01`, `UX-04` *(surface baca D-02 di §3.9)* |
| US-17 | Penugasan Guru Pengganti / Inval (`AC-17.1`–`17.3`) | `INVAL-01`, `INVAL-02`, `RBAC-02`, `UX-04` |
| US-18 | Ekspor Rekap Siap e-Rapor (`AC-18.1`–`18.2`) | `EXPORT-01`, `EXPORT-02`, `PERF-05`, `UX-04` |
| US-19 | Koreksi Presensi Ber-audit (`AC-19.1`–`19.3`) | `CORR-01`, `CORR-02`, `OFFLINE-03`, `AUD-02` |
| US-20 | Consent & Hak Subjek Data (`AC-20.1`–`20.3`) | `PRIV-01`..`04`, `AUD-02` *(AC-20.3 DSR & lulus+1 thn diblokir §3.9)* |

### 5.3 Fitur (`11 §5`, `F-01`..`F-33`) → Layar (`10`) → Permission (`03 §2.1`) → Test ID

| Fitur | Nama Fitur | US | Layar | Permission (`03 §2.1`) | Lingkup GA (`09`) | Test ID & Catatan Blocker (§3.9) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| F-01 | Setup wizard & white-label | US-01 | T2 | `school.settings` | IN (v1.0 GA) | `SETUP-01`..`03`, `PRINT-01`, `RBAC-04`, `UX-04` |
| F-02 | Impor Dapodik & batch promote | US-02 | T3, T4 | `master.import` | IN (v1.0 GA) | `PERF-03`, `DM-03`, `DM-06`, `DM-07`, `ROUTE-01`, `RBAC-04`, `UX-04` |
| F-03 | Data Master workspace | US-02 | T4 | `master.manage`, `master.view` | IN (v1.0 GA) | `DM-01`, `DM-02`, `DM-04`, `DM-05`, `DM-08`, `RBAC-01`, `RBAC-04`, `UX-04` |
| F-04 | Kalender akademik & shift jam | US-16 | T6 | `calendar.manage`, `calendar.view` | IN (v1.0 GA) | `CAL-01`, `RBAC-04`, `UX-04` *(surface `calendar.view` D-02 di §3.9)* |
| F-05 | Guru pengganti (inval) | US-17 | T7 | `inval.manage`, `inval.view` | IN (v1.0 GA) | `INVAL-01`, `INVAL-02`, `RBAC-02`, `RBAC-04`, `UX-04` |
| F-06 | Device registry & pairing kiosk | Ops | T10, K1 | `device.manage`, `device.view` | IN (v1.0 GA) | `SEC-01`, `SEC-06`..`08`, `SEC-10`, `RBAC-04`, `UX-04` *(panel diagnostik di §3.9)* |
| F-07 | Lisensi, backup & restore | US-04 | T1, T9 | `license.manage`, `backup.manage`, `support.access` | IN (v1.0 GA) | `LICENSE-01`..`03`, `BACKUP-01`..`03`, `ROLLBACK-01`, `UX-04` *(SPEC-07 di §3.9)* |
| F-08 | Audit log & retensi | US-19/20 | G3, T9 | `audit.view` | IN (v1.0 GA) | `AUD-02`, `PRIV-04`, `RBAC-04`, `UX-04` *(audit percobaan ditolak di §3.9)* |
| F-09 | Consent & hak subjek data | US-20 | O4, T4, T5 | `consent.manage`, `consent.view` | IN (v1.0 GA) | `PRIV-01`..`04`, `RBAC-04`, `UX-04` *(hapus DSR D-01 di §3.9)* |
| F-10 | Kiosk face recognition | US-11 | K1–K8 | `kiosk.configure`, `kiosk.operate` | IN (v1.0 GA) | `PERF-01`..`02`, `ACC-01`, `PAD-01`..`02`, `SEC-01`, `SEC-04`..`05`, `SEC-09`, `GATE-01`, `OFFLINE-01`..`05`, `KIOSK-01`..`03`, `OPS-05`, `UX-01`..`04` |
| F-11 | Dynamic QR gerbang | US-11/14 | K6 | `kiosk.operate` | IN (v1.0 GA) | `QR-01`..`05`, `GATE-01`, `OPS-05`, `UX-04` |
| F-12 | Gate pass | US-12 | G2, K9 | `gatepass.issue`, `gatepass.validate`, `gatepass.view` | IN (v1.0 GA) | `GATEPASS-01`..`03`, `BOLOS-02`, `PRINT-01`, `RBAC-04`, `UX-04` |
| F-13 | Monitor gerbang & keterlambatan | US-11/12 | G1 | `gate.monitor` (baca) + `attendance.correct.today` (aksi G1) | IN (v1.0 GA) | `MON-01`, `RBAC-03`, `RBAC-04`, `UX-04` |
| F-14 | Koreksi presensi & review konflik | US-19 | G3 | `attendance.correct.today`, `attendance.correct.history` | IN (v1.0 GA) | `CORR-01`, `CORR-02`, `OFFLINE-03`, `AUD-02`, `RBAC-04`, `UX-04` |
| F-15 | Batch face enrollment | US-03 | T5 | `enrollment.manage`, `enrollment.view` | IN (v1.0 GA) | `PERF-04`, `ACC-02`, `PRIV-01`, `RBAC-04`, `UX-04` *(ambang duplikat & review queue di §3.9)* |
| F-16 | Sesi JP & jurnal mengajar | US-09 | M1, M3 | `session.open`, `session.journal`, `session.view` | IN (v1.0 GA) | `SESSION-01`, `SESSION-02`, `INVAL-01`, `RBAC-04`, `UX-04` |
| F-17 | Presensi kelas (JP) | US-09/10 | M2 | `session.attend`, `attendance.view` | IN (v1.0 GA) | `ATT-01`, `BOLOS-01`, `BOLOS-02`, `PWA-06`, `RBAC-04`, `UX-04` |
| F-18 | Deteksi bolos jam tengah | US-10 | M2, B1 | `bolos.followup`, `bolos.view` | IN (v1.0 GA) | `BOLOS-01`, `BOLOS-02`, `ATT-01`, `SP-01`, `RBAC-04`, `UX-04` |
| F-19 | Perwalian & verifikasi izin | US-07 | W1 | `leave.approve`, `leave.view` | IN (v1.0 GA) | `LEAVE-01`, `LEAVE-02`, `AUD-02`, `RBAC-04`, `UX-04` *(konflik scan di §3.9)* |
| F-20 | Early warning & rekap | US-08 | W2 | `earlywarning.view`, `report.export` | IN (v1.0 GA) | `EW-01`, `EXPORT-01`, `EXPORT-02`, `PRINT-01`, `RBAC-04`, `UX-04` |
| F-21 | Ekspor e-Rapor | US-18 | T8, W2 | `report.export` | IN (v1.0 GA) | `EXPORT-01`, `EXPORT-02`, `PERF-05`, `RBAC-04`, `UX-04` |
| F-22 | Poin pelanggaran & SP 1–3 | US-13 | B1 | `violation.manage`, `violation.view`, `sp.issue` | IN (v1.0 GA) | `SP-01`, `PRINT-01`..`02`, `AUD-02`, `RBAC-04`, `UX-04` *(ambang SP & eskalasi di §3.9)* |
| F-23 | Approval dokumen & QR verifikasi | US-06 | P2 | `document.request`, `document.decide`, `document.view` | IN (v1.0 GA) | `DOC-01`, `PRINT-01`..`02`, `SEC-03`, `AUD-02`, `RBAC-04`, `UX-04` *(`document.request` di §3.9)* |
| F-24 | Kartu pelajar digital (TOTP) | US-14 | S1 | `student.card`, `kiosk.operate` | IN (v1.0 GA) | `QR-04`, `QR-01`..`05`, `KIOSK-01`..`02`, `PRINT-01`, `RBAC-04`, `UX-04` |
| F-25 | Absen GPS | US-14 | S2 | `gps.attend`, `gps.manage`, `gps.view` | **Post-GA (`09 §3`)** | *(Di luar v1.0.0-GA; tidak ada ID uji GA)* |
| F-26 | Pengajuan izin/sakit | US-07/15 | S3, O2 | `leave.submit` | IN (v1.0 GA) | `LEAVE-02`, `ML-03`, `PWA-06`, `SEC-03`, `RBAC-04`, `UX-04` |
| F-27 | Portal magic link & bukti kehadiran | US-15 | O1–O3 | `portal.view` | IN (v1.0 GA) | `WA-01`, `WA-03`, `ML-01`..`03`, `PWA-05`..`06`, `UX-04` |
| F-28 | Riwayat & poin siswa | US-13/14 | S4 | `history.view` | IN (v1.0 GA) | `HIST-01`, `RBAC-04`, `UX-04` |
| F-29 | Dashboard eksekutif | US-05 | P1 | `dashboard.executive` | IN (v1.0 GA) | `DASH-01`, `PRINT-01`, `RBAC-04`, `UX-04` |
| F-30 | Dashboard operasional TU | Ops | T10 | `dashboard.operational` | IN (v1.0 GA) | `DASH-02`, `OPS-01`..`06`, `RBAC-04`, `UX-04` |
| F-31 | Pengaturan & antrean notifikasi WA | US-15 | T10, O1 | `notification.manage` | IN (v1.0 GA) | `DASH-02`, `WA-01`..`06`, `RBAC-04`, `UX-04` *(fallback Cloud API di §3.9)* |
| F-32 | Autentikasi & profil sendiri | Ops | T1, X1 | `profile.manage` | IN (v1.0 GA) | `AUTH-01`, `SEC-02`..`04`, `RBAC-04`, `UX-04` |
| F-33 | Shell PWA & status offline | Ops | semua surface | `pwa.access` | IN (v1.0 GA) | `PWA-01`..`06`, `UX-04` |

### 5.4 Gate Sprint 0 (`02 §7`)

| Gate Sprint 0 | Test ID Terkait | Catatan |
| :--- | :--- | :--- |
| `G-STACK` | `OPS-04`, `OPS-01` | Target wajib `linux/amd64` dalam Docker Compose |
| `G-ACC` | `ACC-01` | Gagal → eskalasi tertulis CEO/PO (`SPEC-08`) |
| `G-PAD` | `PAD-01` | Wajib lulus sebelum klaim anti-spoof |
| `G-TLS` | `SEC-09` | CA internal di tablet + secure context kamera |
| `G-LAT` | `PERF-01` | 50 scan berurutan × 3 run di N100 |
| `G-OFFLINE` | `OFFLINE-01`, `OFFLINE-02`, `OFFLINE-04`, `OFFLINE-05` | Antrean provisional kiosk-only; tanpa face matching lokal |
| `G-LICENSE` | `LICENSE-01`, `LICENSE-02`, `LICENSE-03` | Ed25519 offline, 2-dari-3 fingerprint, grace 14 hari → read-only |
| `G-WA` | `WA-01`, `WA-04`, `WA-05` | WAHA self-host + HMAC webhook + re-pair |
| `G-PWA` | `PWA-01`..`06` | App shell offline, 0 cache data sensitif, update prompt |
| `G-DM` | `DM-01`..`08`, `PERF-03`, `ROUTE-01` | 2.500 baris responsif, impor atomic ≤ 5 mnt, bulk ber-audit, keunikan `T3`/`T4` |

### 5.5 Cakupan 39 Layar (`10 §3`)

38 layar in-scope + `S2` post-GA. Setiap layar memetakan ke minimal satu ID §3; `UX-04` berlaku untuk state lintas layar:

| Layar | Fitur | Test ID | Catatan |
| :--- | :--- | :--- | :--- |
| K1 | F-06/F-10 | `SEC-06`, `SEC-08`, `SEC-10`, `OPS-01`, `OPS-05` | Panel diagnostik diblokir §3.9 |
| K2 | F-10 | `KIOSK-03`, `PAD-01` | Gate capture/liveness |
| K3 | F-10 | `PERF-01`, `KIOSK-01`, `KIOSK-02` | |
| K4 | F-10 | `GATE-01`, `KIOSK-01`, `KIOSK-02` | |
| K5 | F-10 | `PAD-02`, `UX-02`, `KIOSK-01`, `KIOSK-02` | |
| K6 | F-11 | `QR-01`..`05`, `KIOSK-01` | |
| K7 | F-10/F-12 | `GATE-01`, `GATEPASS-01`..`03`, `KIOSK-01`, `KIOSK-02` | |
| K8 | F-10 | `OFFLINE-01`..`05`, `KIOSK-01`, `KIOSK-02`, `OPS-05` | |
| K9 | F-12 | `GATEPASS-01`..`03`, `KIOSK-01`, `KIOSK-02` | |
| T1 | F-07/F-32 | `LICENSE-01`..`03`, `AUTH-01`, `SEC-02`..`04` | |
| T2 | F-01 | `SETUP-01`..`03` | |
| T3 | F-02 | `DM-03`, `DM-06`, `ROUTE-01` | |
| T4 | F-03 | `DM-01`..`08`, `ROUTE-01`, `RBAC-01` | |
| T5 | F-15 | `PERF-04`, `ACC-02`, `PRIV-01` | Review queue/duplikat diblokir §3.9 |
| T6 | F-04 | `CAL-01`, `RBAC-04` | Surface `calendar.view` D-02 §3.9 |
| T7 | F-05 | `INVAL-01`, `INVAL-02`, `RBAC-02` | |
| T8 | F-21 | `EXPORT-01`, `EXPORT-02`, `PERF-05` | |
| T9 | F-07/F-08 | `LICENSE-01`..`03`, `BACKUP-01`..`03`, `ROLLBACK-01`, `AUD-02` | |
| T10 | F-06/F-30/F-31 | `DASH-02`, `SEC-06`..`08`, `SEC-10`, `OPS-01`..`06`, `WA-06` | |
| P1 | F-29 | `DASH-01`, `PRINT-01` | |
| P2 | F-23 | `DOC-01`, `PRINT-01`, `PRINT-02`, `AUD-02`, `SEC-03` | `document.request` diblokir §3.9 |
| G1 | F-13 | `MON-01`, `RBAC-03` | |
| G2 | F-12 | `GATEPASS-01`..`03`, `PRINT-01` | |
| G3 | F-14 | `CORR-01`, `CORR-02`, `OFFLINE-03`, `AUD-02` | |
| B1 | F-18/F-22 | `BOLOS-01`, `SP-01`, `PRINT-01`, `PRINT-02` | Ambang SP diblokir §3.9 |
| W1 | F-19 | `LEAVE-01`, `LEAVE-02` | |
| W2 | F-20 | `EW-01`, `EXPORT-01`, `EXPORT-02` | |
| M1 | F-16 | `SESSION-01`, `SESSION-02`, `INVAL-01` | |
| M2 | F-17 | `ATT-01`, `BOLOS-01`, `BOLOS-02`, `PWA-06` | |
| M3 | F-16 | `SESSION-02`, `PWA-06` | |
| S1 | F-24 | `QR-04`, `QR-01`..`05`, `PWA-05` | |
| S2 | F-25 | — | **Post-GA** (`09 §3`) |
| S3 | F-26 | `LEAVE-02`, `SEC-03`, `PWA-06` | |
| S4 | F-28 | `HIST-01` | |
| O1 | F-27/F-31 | `WA-01`, `WA-03`, `ML-01`..`03`, `PWA-05`, `PWA-06` | |
| O2 | F-26/F-27 | `LEAVE-02`, `ML-03`, `PWA-06` | |
| O3 | F-27 | `ML-01`, `ML-02` | |
| O4 | F-09/F-27 | `PRIV-01`, `PRIV-02`, `ML-03` | Hapus DSR D-01 §3.9 |
| X1 | F-32/F-33 | `UX-04` | |

### 5.6 Hasil Audit Traceability AC (`01 §4`)

Audit 2026-12-03 membandingkan 08 dengan `01` (68 AC), `11` (`F-01`..`33`), `10` (39 layar), dan `03`/`04`/`05`/`09`. Tidak ada status `[ ]` yang diubah menjadi lulus. Ringkasan: **61 AC traceable penuh**, **6 blocked/parsial** (`AC-03.4`, `AC-06.1` antrean dokumen, `AC-13.2` ambang SP, `AC-15.1` fallback Cloud API, `AC-19.1` hari 1–7, `AC-20.3`), **1 post-GA** (`AC-14.3`). Dua belas ID lama diperkuat targetnya agar AC yang sebelumnya hanya tersirat kini terukur (`DM-03`, `DM-08`, `LICENSE-01`, `DOC-01`, `BOLOS-02`, `PAD-02`, `CAL-01`, `CORR-01`, `A11Y-01`, `SESSION-02`, `GATEPASS-01`, `INVAL-01`), dan dua ID baru ditambahkan untuk kontrak kanonik yang belum punya uji (`SEC-10` rotasi secret, `KIOSK-03` gate capture). Selaras dengan kontrak `12`/`13`, ID audit umum lama diganti nama menjadi `AUD-02`, dan `AUTH-01`/`ROUTE-01` ditambahkan; ketiganya tetap `[ ]` dan belum P0.

| US | AC → Test ID | Status |
| :--- | :--- | :--- |
| US-01 | `01.1` `SETUP-01`/`SETUP-02`; `01.2` `SETUP-03`; `01.3` `SETUP-03`/`GATE-01`; `01.4` `SETUP-02` | Traceable |
| US-02 | `02.1` `DM-03`; `02.2` `PERF-03`/`DM-03`; `02.3` `DM-07`; `02.4` `DM-01`; `02.5` `DM-01`/`DM-08`; `02.6` `DM-02`/`DM-08`; `02.7` `DM-03`/`DM-06`/`DM-04`; `02.8` `DM-08` | Traceable |
| US-03 | `03.1` `PERF-04`; `03.2` `ACC-02`; `03.3` `PRIV-01`; `03.4` — | `03.4` blocked §3.9 |
| US-04 | `04.1` `LICENSE-03`; `04.2` `LICENSE-01`; `04.3` `BACKUP-02`/`BACKUP-03`; `04.4` `LICENSE-02` | Traceable |
| US-05 | `05.1`–`05.3` `DASH-01` | Traceable |
| US-06 | `06.1` `DOC-01`; `06.2` `DOC-01`/`PRINT-02`; `06.3` `PRINT-01`/`PRINT-02` | Parsial: antrean dokumen & `document.request` §3.9 |
| US-07 | `07.1` `LEAVE-02`; `07.2` `LEAVE-01`; `07.3` `LEAVE-02`/`AUD-02` | Traceable |
| US-08 | `08.1` `EW-01`; `08.2` `EXPORT-01` | Traceable |
| US-09 | `09.1` `SESSION-01`/`SESSION-02`; `09.2` `SESSION-01` | Traceable |
| US-10 | `10.1` `BOLOS-01`/`ATT-01`; `10.2` `BOLOS-01`; `10.3` `BOLOS-02` | Traceable |
| US-11 | `11.1` `PERF-01`; `11.2` `PAD-02`/`GATE-01`; `11.3` `PAD-02`; `11.4` `SEC-09`/`OFFLINE-*` | Traceable |
| US-12 | `12.1` `GATEPASS-01`; `12.2` `GATEPASS-01`..`03`; `12.3` `GATEPASS-02` | Traceable |
| US-13 | `13.1`/`13.3` `SP-01`; `13.2` `SP-01` | Parsial: ambang SP §3.9 |
| US-14 | `14.1` `QR-01`; `14.2` `QR-02`; `14.3` — | `14.3` post-GA |
| US-15 | `15.1` `WA-01`; `15.2` `WA-03`/`ML-03`; `15.3` `WA-02`; `15.4` `LEAVE-02`; `15.5` `WA-06`/`WA-04` | Parsial: fallback Cloud API §3.9 |
| US-16 | `16.1`–`16.3` `CAL-01` | Traceable |
| US-17 | `17.1`/`17.3` `INVAL-02`; `17.2` `INVAL-01` | Traceable |
| US-18 | `18.1` `EXPORT-01`/`EXPORT-02`; `18.2` `PERF-05`/`EXPORT-02` | Traceable |
| US-19 | `19.1` `CORR-01`/`CORR-02`; `19.2`/`19.3` `CORR-01` | Traceable |
| US-20 | `20.1` `PRIV-01`; `20.2` `PRIV-02`; `20.3` — | `20.3` blocked §3.9 |

### 5.7 Biometrik/Kiosk (`03` BIO-01..BIO-11) → Test ID

Matriks ini memetakan setiap task `03_BIOMETRIC_KIOSK_QR_OFFLINE.md` ke ID §3. ID baru di bawah (`MODEL-01`, `PIPE-01`, `SVC-01`, `GATE-02`, `KIOSK-04`/`05`, `OFFLINE-06`, `CORR-03`) dan `AUD-01` tetap `[ ]` dan **belum** ditetapkan sebagai P0; ID lama tidak diubah/dinomori ulang. Prasyarat bersifat per-ID, bukan blanket: `SVC-01` auth/input boundary (`401`/`415`/`400`/`422`/`413`, `503 model_unavailable`) dapat dijalankan tanpa bobot model; `MODEL-01` subset manifest hilang/invalid/version mismatch/file hilang/korup dan readiness fail-closed dapat dijalankan tanpa bobot, sedangkan provenance/checksum/lisensi PAD artefak final tetap `BLOCKED`; `AUD-01` tetap `[ ]` sampai migrasi + kode `gate_scan_attempts` dijalankan, bukan karena dataset; `PIPE-01` memerlukan model + PAD berlisensi; `ACC-01`, `ACC-02`, `PAD-01`, `PAD-02`, dan jalur wajah `PERF-01` memerlukan dataset dewasa ber-consent, artefak model/PAD berlisensi, dan N100/tablet acuan (§2.3).

| Task | Cakupan yang dipetakan | Test ID | Prasyarat / catatan blokir |
| :--- | :--- | :--- | :--- |
| BIO-01 | Inventaris model, source/lisensi/checksum/notice, manifest `model_version`, bentuk input/output, load pada `linux/amd64`, readiness fail-closed bila model hilang/korup/tidak didukung, larangan bobot non-komersial | `MODEL-01`; `OPS-01`, `OPS-05` | Subset loader/readiness (manifest hilang/invalid/version mismatch/file hilang/korup) dapat diuji tanpa bobot; provenance/checksum/PAD-license acceptance `BLOCKED` sampai artefak final disetujui |
| BIO-02 | Service Rust internal, token service, validasi content-type/dimensi/ukuran/decode sebelum inferensi, respons `embedding[128]`+quality+spoof+versi+landmark, timeout/konkurensi, stateless tanpa PostgreSQL/Valkey | `SVC-01`; `OPS-04`, `OPS-01` | Auth/input-boundary (401/415/400/422/413) dan `503 model_unavailable` dapat diuji tanpa bobot; respons embedding penuh menunggu model |
| BIO-03 | Decode JPEG 256×256, YuNet + 5 landmark, align 112×112, SFace 128-d, quality, PAD, outcome bertipe, PAD wajib, alignment server-side, batas thread/semaphore | `PIPE-01`; `ACC-02`, `PAD-01`, `KIOSK-03`, `PERF-02` | Menunggu model + PAD berlisensi; `PAD-01` juga menunggu 50 serangan/50 genuine dewasa ber-consent |
| BIO-04 | Top-2 per pengguna aktif, exact cosine tanpa HNSW, threshold/margin dari settings, `MATCH`/`AMBIGUOUS`/`NO_MATCH`/`SPOOF_SUSPECT`/`DUPLICATE`, tulis `gate_events`+`attendance_days` atomik, audit percobaan ditolak, larangan identitas pada hasil gagal | `GATE-02`, `AUD-01`; `GATE-01`, `ACC-01`, `PAD-02`, `PERF-01` | Idempotensi/decision matrix menunggu route + model + gallery; `AUD-01` menunggu migrasi + kode `gate_scan_attempts`; `ACC-01`/`PERF-01` `BLOCKED` tanpa dataset/model/N100 |
| BIO-05 | `/api/v1/kiosk/config`, `/api/v1/kiosk/verify-face`, `/api/v1/kiosk/verify-qr`, `/api/v1/kiosk/sync-batch`, `/api/v1/kiosk/passes/validate`; device token+HMAC, timestamp ±60 dtk, rate limit, sync FACE-only ≤100/≤8 MB, pass checkpoint, request ID/audit tanpa payload sensitif | `KIOSK-05`; `SEC-01`, `SEC-04`, `SEC-06`..`08`, `SEC-10`, `OFFLINE-05`, `GATEPASS-01`..`03` | Endpoint/skema device + route kiosk harus tersedia; auth/limit/batch dapat diuji tanpa model |
| BIO-06 | Penerbitan QR server-side, TOTP 10 dtk/toleransi 0, tolak >12 dtk, replay Valkey 20 dtk, `QR_EXPIRED`/`QR_REPLAY`, fail-closed tanpa Valkey, QR offline nonaktif, tanpa secret | `QR-01`..`05`; `KIOSK-01`..`02` | Tidak ada ID baru; route TOTP + Valkey diperlukan; tidak bergantung model |
| BIO-07 | Entry `/kiosk` terpisah, secure context, capture 256×256 ≤40 KB + UUID/timestamp, state `K1`–`K9`, QR fallback, arah IN/OUT, 64 px, tanpa scroll, reduced motion, TTS non-identitas, larangan identitas `AMBIGUOUS`/`SPOOF`/`NO_MATCH`/offline | `KIOSK-04`; `KIOSK-01`..`03`, `UX-01`..`03`, `A11Y-01`, `SEC-09`, `COMPAT-01`, `OFFLINE-01`/`04`, `PWA-05`/`06` | Mount `/kiosk` menunggu SPEC-02 disetujui; panel diagnostik `K1`/`K8` `BLOCKED` oleh `BLK-FE-04`/D-04 dan tidak diuji |
| BIO-08 | PERF-01/02, ACC-01/02, PAD-01/02 pada host acuan dan dataset disetujui | `PERF-01`..`02`, `ACC-01`..`02`, `PAD-01`..`02`; `MODEL-01`, `PIPE-01` | **BLOCKED**: wajib dataset 50 dewasa × 5 kondisi ber-consent + persetujuan CEO/legal/DPO + provenance/checksum, model YuNet/SFace/PAD berlisensi, dan N100 16 GB + tablet Android 10+; data sintetis/host lain tidak menggantikan |
| BIO-09 | Antrean IndexedDB kiosk-only (crop/direction/`client_event_id`/timestamp), cap 500, TTL 24 jam, queue-full/expired, `OFFLINE_QUEUED` provisional tanpa identitas, sync batch/retry/ACK/delete, tanpa local matching, PWA tidak dapat membaca queue | `OFFLINE-01`..`06`; `PWA-05`/`06`, `KIOSK-01`..`02`, `OPS-05` | `OFFLINE-06` menunggu tablet/OS terkonfigurasi; tidak ada ID baru untuk cap/TTL karena `OFFLINE-04` sudah mencakup |
| BIO-10 | Review `PROVISIONAL`/`CONFLICT` `G3`, crop/waktu/reason, accept/correct/reject berizin, `attendance_corrections`+`audit_logs`, source event dipertahankan, G1 terpisah dari hasil publik, tanpa kebocoran identitas `K8`/`K9` | `CORR-03`, `AUD-01`; `CORR-01`..`02`, `OFFLINE-03`/`05`, `MON-01`, `RBAC-03`, `AUD-02` | Menunggu route/skema review `G3` + permission koreksi; `AUD-01` menunggu migrasi + kode `gate_scan_attempts`; audit append-only |
| BIO-11 | Tunnel menolak `/kiosk*` & `/api/v1/kiosk*`, fail-closed HMAC/device/stale/replay cache/model/PAD/license, isolasi cache PWA vs IndexedDB kiosk, matriks kegagalan kamera/WAHA/PostgreSQL/Valkey/restart biometric, Chrome Android 10/12/14 + Edge | `SEC-01`/`05`, `QR-05`, `OPS-01`/`05`, `PWA-05`/`06`, `COMPAT-01`, `KIOSK-04`; `LICENSE-01` | Matriks kegagalan kamera/browser ada di `KIOSK-04`; tunnel scan & failure matrix menunggu release-candidate image; tidak ada ID baru khusus BIO-11 |

**Aturan status:** Tidak ada baris di atas yang boleh dinyatakan `PASS` dari kode/scaffold, prototype, atau laporan agen. `BLOCKED` berarti prasyarat eksternal belum ada; bukan lulus dan bukan gagal. `ACC-01`, `PAD-01`, `PAD-02`, dan `PERF-01` tetap `BLOCKED` sampai dataset dewasa ber-consent, model/PAD berlisensi, dan N100/tablet acuan tersedia serta dicatat `run_id`, checksum, dan host.
