# 08. Release Notes & Quality Assurance (QA) Checklist
**Proyek:** Smart School Gate & Academic Attendance System
**Versi Rilis:** Belum dirilis · target `v1.0.0-GA` (On-Premise Edition)
**Versi Dokumen:** 1.1 · **Tanggal:** 2026-12-03 · **Status:** Revised — menggantikan v1.0
**Stack:** Laravel 12 + Rust Biometric Service + React 19/Inertia 2 + PostgreSQL 16/pgvector + Valkey 8

> Semua target mengikuti 02 §0. Checklist ini adalah **gate serah terima**; status `[ ]` berarti belum lulus.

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
6. GPS self-attendance bersifat opsional dan dapat dimatikan sekolah.
7. Gateway WhatsApp self-host memakai protokol unofficial; risiko ban/ToS ditanggung operasional sekolah. Cloud API resmi tersedia sebagai fallback.

---

## 2. Lingkungan & Data Uji

| Item | Ketentuan |
| :--- | :--- |
| Hardware acuan | Mini PC N100, 16 GB RAM, NVMe, Ubuntu 24.04 |
| Kiosk acuan | Tablet Android 10+, 4 GB RAM, kamera 1080p, Chrome ≥ 120 |
| Jaringan | LAN 100 Mbps + Wi-Fi 5; uji juga Wi-Fi lemah (RSSI −75 dBm) |
| Data | 2.500 siswa sintetis + 50 wajah dewasa dengan consent tertulis |
| Foto gerbang | 50 subjek × 5 kondisi (pagi, backlight, masker, kacamata, topi) |
| Model | `sface-2021dec`, threshold awal 0,450, margin 0,060 |
| Alat | k6 (load), Playwright (E2E), `hyperfine`/skrip latency, `pg_stat_statements` |

**Protokol akurasi (ACC-01):**
1. Enrollment 1–3 sampel per identitas.
2. Uji 1:N pada 2.500 galeri; hitung FAR/FRR pada sapuan threshold.
3. Laporkan kurva FAR–FRR, threshold terpilih, dan margin.
4. Target: **FAR ≤ 0,1% pada FRR ≤ 5%**. Jika tidak tercapai → gate G-ACC gagal; eskalasi ke CEO.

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
| PAD-02 | Ambiguous match | Tidak mencatat; minta konfirmasi | 20 kasus margin rendah | [ ] |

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
| LICENSE-01 | Fingerprint mismatch | Grace 14 hari → read-only; absensi tetap | [ ] |
| LICENSE-02 | Clock rollback | Terdeteksi; lisensi tidak diperpanjang | [ ] |

### 3.4 Fungsional Akademik

| ID | Skenario | Target | Status |
| :--- | :--- | :--- | :--- |
| BOLOS-01 | Scan IN pagi, absen di JP-3 tanpa pass | `BOLOS_JP` + notifikasi BK/piket | [ ] |
| BOLOS-02 | Siswa punya gate pass aktif | Tidak ditandai bolos | [ ] |
| SESSION-01 | Buka sesi ganda pada schedule+date | Ditolak; satu sesi | [ ] |
| INVAL-01 | Guru pengganti membuka sesi | Berhasil; jejak guru asli tersimpan | [ ] |
| CAL-01 | Hari libur / Jumat cepat / Ramadan | Jam dan alpha menyesuaikan; tidak retroaktif | [ ] |
| LEAVE-01 | Approve izin 2 hari | Semua JP pada rentang berubah | [ ] |
| CORR-01 | Koreksi status hari ini | Tercatat before/after + audit | [ ] |
| CORR-02 | Koreksi > 7 hari oleh piket | Ditolak; hanya kepala sekolah | [ ] |
| EXPORT-01 | Ekspor e-Rapor | Kolom sesuai template; 0 sel kosong salah | [ ] |
| DOC-01 | Approve surat tugas/dispensasi | PDF terbit + QR verifikasi; audit tercatat | [ ] |
| DM-01 | Cari/filter 2.500 siswa | Hasil ≤ 500 ms; URL state shareable; ≤ 3 interaksi | [ ] |
| DM-02 | Bulk assign 100 siswa ke rombel | Preview + audit; atomic; tidak ada partial/undo yang tidak aman | [ ] |
| DM-03 | Impor 2.500 baris dengan 50 error | Error rows terunduh; tidak ada partial import; ≤ 5 menit | [ ] |
| DM-04 | Review kandidat data ganda | Side-by-side; skip/update/nonaktifkan dengan alasan + audit; tidak memindah FK otomatis | [ ] |
| DM-05 | Keyboard/drawer data master | Fokus trap, Esc, Enter simpan, aria-live; lolos A11Y | [ ] |

### 3.5 Offline & Integrasi

| ID | Skenario | Target | Status |
| :--- | :--- | :--- | :--- |
| OFFLINE-01 | 10 event saat LAN putus, lalu sync | Semua tersimpan; 0 duplikat; status provisional | [ ] |
| OFFLINE-02 | Retry batch yang sama | `DUPLICATE`, data tidak berubah | [ ] |
| OFFLINE-03 | Clock skew 5 menit | Event `PROVISIONAL` + review | [ ] |
| WA-01 | Scan masuk → WA orang tua via WAHA | p95 < 10 detik; magic link valid 24 jam | [ ] |
| WA-02 | Gateway timeout | Retry 3× lalu `FAILED`; tidak dobel | [ ] |
| WA-03 | Magic link dipakai 2× | Percobaan kedua ditolak | [ ] |
| WA-04 | Sesi WAHA logout | Alert; outbox tertahan; pairing ulang; tidak ada pesan hilang | [ ] |
| WA-05 | Webhook WAHA signature salah / event duplikat | 401; duplikat diabaikan; event tercatat | [ ] |

### 3.6 Data, Privasi, Operasional

| ID | Skenario | Target | Status |
| :--- | :--- | :--- | :--- |
| PRIV-01 | Enrollment tanpa consent | Ditolak | [ ] |
| PRIV-02 | Cabut consent | Embedding & sampel terhapus; WA berhenti | [ ] |
| PRIV-03 | Purge capture > 30 hari | File hilang; `capture_path = NULL` | [ ] |
| BACKUP-01 | Restore ke host bersih | Row count kunci cocok; app sehat | [ ] |
| BACKUP-02 | File backup di storage | Terenkripsi; tidak dapat dibaca tanpa key | [ ] |
| OPS-01 | `/health/ready` saat biometric mati | 503 + komponen gagal | [ ] |
| OPS-02 | Uptime 7 hari jam sekolah | ≥ 99,5% | [ ] |
| OPS-03 | Disk 90% | Alert + purge otomatis | [ ] |
| ROLLBACK-01 | Rollback image setelah migrasi | App versi lama jalan; data tidak korup | [ ] |

### 3.7 UX & Kompatibilitas

| ID | Skenario | Target | Status |
| :--- | :--- | :--- | :--- |
| A11Y-01 | Kontras & keyboard kiosk/dashboard | WCAG 2.1 AA | [ ] |
| COMPAT-01 | Chrome Android 10/12/14, Edge desktop | Semua fungsi kritis jalan | [ ] |
| UX-01 | Pengguna baru mengoperasikan kiosk | ≤ 1 menit pelatihan; 0 kesalahan kritis | [ ] |
| UX-02 | State `AMBIGUOUS`/`SPOOF` | Tidak menampilkan nama kandidat di layar publik | [ ] |
| UX-03 | Offline banner | Jelas, tidak menutupi wajah | [ ] |
| PWA-01 | Pasang PWA staf/siswa di Chrome Android | Prompt instalasi; ikon; mode standalone | [ ] |
| PWA-02 | Offline shell | App shell tampil; data sensitif tidak di-cache; pesan jelas | [ ] |
| PWA-03 | Update deploy | Prompt versi baru; reload; tidak ada state korup | [ ] |
| PWA-04 | iOS Safari | Add to Home Screen; keterbatasan push terdokumentasi | [ ] |
| UAT-01 | Sekolah pilot 3 hari operasional | Tanpa workaround manual; operator menyelesaikan SOP | [ ] |

---

## 4. Kriteria Lulus GA

Rilis `v1.0.0-GA` hanya boleh dikirim bila:
1. **Semua item P0 lulus:** PERF-01, PERF-02, ACC-01, PAD-01, SEC-01/02/05, QR-01/02, LICENSE-01, BOLOS-01, OFFLINE-01, WA-01/04/05, PWA-01/02, DM-01/02/03/04, PRIV-01/02, BACKUP-01, OPS-01.
2. Tidak ada defect terbuka severity **Critical/High**.
3. UAT-01: satu sekolah pilot menyelesaikan 3 hari operasional tanpa workaround manual.
4. Backup restore drill dan rollback drill terdokumentasi.
5. Dokumen 05/06 diserahkan; operator dilatih.
6. Jika ACC-01 gagal: klaim akurasi diturunkan **atau** lisensi model komersial disetujui CEO; rilis tidak boleh mengklaim FAR < 0,1%.

---

## 5. Matriks Traceability (Ringkas)

| Requirement | Test |
| :--- | :--- |
| NFR-01 latensi | PERF-01 |
| NFR-02 kapasitas | PERF-02 |
| NFR-03 availability | OPS-02 |
| NFR-04 akurasi | ACC-01 |
| NFR-05 anti-spoof | PAD-01 |
| NFR-06 keamanan | SEC-01..05 |
| NFR-07 privasi | PRIV-01..03 |
| NFR-08 offline | OFFLINE-01..03 |
| NFR-09 backup | BACKUP-01/02 |
| NFR-10 lisensi | LICENSE-01/02 |
| NFR-11 usability | A11Y-01, UX-01..03 |
| NFR-12 kompatibilitas | COMPAT-01 |
| US-01..20 | Fungsional terkait di §3.4/§3.5 |
| Fitur × peran | Matriks 11; uji RBAC SEC-02 |
| NFR-13 PWA | PWA-01..04 |
| NFR-14 gateway WA | WA-01..05 |
| NFR-15 Data Master UX | DM-01..05 |
