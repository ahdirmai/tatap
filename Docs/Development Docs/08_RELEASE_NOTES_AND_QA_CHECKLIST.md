# 08. Release Notes & Quality Assurance (QA) Checklist
**Proyek:** Smart School Gate & Academic Attendance System
**Versi Rilis:** Belum dirilis · target `v1.0.0-GA` (On-Premise Edition)
**Versi Dokumen:** 1.2.1 · **Tanggal:** 2026-12-03 · **Status:** Revised — PLAT-00 menambah AUTH-01/AUD-02/ROUTE-01 dan menutup blocker AUD-01/WA fallback/PRIV-05; QA v1.3 (`feat/QA-SPEC-06-Traceability`) menjadi sumber ID final saat merge
**Stack:** Laravel 12 + Rust Biometric Service + React 19/Inertia 2 + PostgreSQL 16/pgvector + Valkey 8

> Semua target mengikuti 02 §0. Checklist ini adalah **gate serah terima**; status `[ ]` berarti belum lulus.
>
> **Prototype bukan bukti QA.** `Docs/Prototype/*` adalah simulasi visual; tidak ada output prototype yang boleh dipakai sebagai bukti lulus, bukti API, atau bukti audit. Setiap ID hanya lulus setelah dijalankan pada aplikasi sumber yang sebenarnya.
>
> **ID baru SPEC-06** di bawah belum dijalankan dan belum ditetapkan sebagai P0; release owner menetapkan P0 di §4 setelah kontrak terkait diterima. ID yang diblokir tetap `[ ]` dan tidak boleh diklaim lulus. Revisi ini hanya menambah desain uji; tidak ada uji yang dijalankan karena aplikasi sumber belum tersedia.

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
6. GPS self-attendance bersifat opsional, dapat dimatikan sekolah, dan **di luar v1.0 GA** (09 §3). Tidak ada ID uji GPS di checklist ini; bila PO mengubah scope, tambahkan test ID dan gate baru sebelum implementasi.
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
| SEC-06 | Pairing kiosk: kode kedaluwarsa (>10 menit), dipakai ulang, atau ditebak | Ditolak; tidak ada device/token tercipta; kode hanya tersimpan sebagai hash; audit; hanya `device.manage` yang dapat membuat kode | [ ] |
| SEC-07 | Setelah pairing, buka ulang admin/config/log/API | Secret ditampilkan tepat sekali; tidak dapat dibaca lagi; HMAC `timestamp + "." + raw_body` valid diterima, body/timestamp diubah ditolak tanpa inference | [ ] |
| SEC-08 | Revoke/rotate kredensial device saat kiosk aktif | Token/secret lama langsung 401; tidak ada inference/tulisan; kiosk masuk state unpaired/pairing; audit tercatat | [ ] |
| QR-04 | Penerbitan TOTP QR oleh server (S1/K6) | Payload berisi step, bukan secret; 0 kemunculan secret di response, header, log, localStorage, IndexedDB, service worker, atau URL; hanya pemilik/`kiosk.operate` yang dapat meminta | [ ] |
| RBAC-01 | Read-only T4 (F-03): `master.view` tanpa `master.manage` membuka workspace dan menyaring data sesuai scope | Tidak ada tombol/aksi tambah-edit-impor-bulk-review; POST/PATCH/DELETE langsung → 403; data di luar scope tidak terender maupun terkirim | [ ] |
| RBAC-02 | Read-only T7 (F-05): `inval.view` tanpa `inval.manage`; **keputusan pengguna: `wali_kelas` mendapat akses read-only T7** (bersama `kepala_sekolah` dan `guru_mapel`, 03 §2.1) | Daftar JP/inval terbaca sesuai scope; tugaskan/cabut via UI tidak ada dan via request langsung → 403; peran tanpa `inval.view`/`inval.manage` (mis. `guru_bk`, `satpam`) → 403 pada GET maupun mutasi | [ ] |
| RBAC-03 | Read-only G1 (F-13): akses `R` per `11 §4.2` (`kepala_sekolah`, `wali_kelas`, `guru_bk`, `satpam`, `operator_tu`) dibanding eksekusi `guru_piket`; `gate.monitor` tanpa `attendance.correct.today` | Feed/hitungan/daftar terlambat terbaca sesuai scope (tanpa lintas rombel untuk `wali_kelas`, identitas minimal untuk `satpam`); "Catat alasan"/"tandai ditindak" tidak ada dan POST langsung → 403; state loading/empty/error/denied teruji | [ ] |
| RBAC-04 | Denial server-side di semua route baru: tanpa sesi, peran salah, IDOR row-scope (guru kelas lain, siswa lain, anak lain) | 401/403 konsisten; tidak membocorkan keberadaan record; UI hiding saja tidak dihitung lulus | [ ] |
| AUD-01 | Percobaan kiosk ditolak: `NO_MATCH`, `AMBIGUOUS`, `SPOOF_SUSPECT`, QR kedaluwarsa/replay/format salah/akun nonaktif | Tercatat di `gate_scan_attempts` (device, waktu, hasil, alasan) tanpa `user_id`, nama, atau crop; `attendance_days` tidak berubah; retensi 30 hari | [ ] |
| AUD-02 | Audit log visibility/retention: actor/action/entity/before-after/filter/export; unauthorized role denied | Hanya `audit.view`; urutan newest-first; tidak dapat diedit dari UI; retensi 2 tahun; tanpa secret/PII berlebih | [ ] |
| AUTH-01 | Auth/profil: login staf/siswa, logout, profil sendiri; `orang_tua` tanpa password; akun nonaktif | Sesi + CSRF; `orang_tua` tidak dapat login password; `profile.manage` hanya profil sendiri; nonaktif/expired ditolak; tidak ada role switcher klien | [ ] |
| ROUTE-01 | Peta route F-01..F-33: T3 hanya `/app/master/impor`; tidak ada wizard/route ke-40; route GPS tidak terdaftar | Semua route 12 ada dan tidak ada route karangan; T4 membuka T3 dengan konteks entitas; route GPS 404; portal/kiosk/PWA prefixes terpisah | [ ] |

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
| DASH-01 | P1 dashboard eksekutif: KPI hadir/terlambat/alpha, tren 30 hari, guru belum jurnal, filter tanggal/tingkat | Angka sesuai agregat dan scope; cache ≤ 60 detik tidak memblokir jalur kiosk; state loading/empty/hari libur/error/akses ditolak teruji | [ ] |
| DASH-02 | T10 dashboard operasional: siswa/guru/kelas, kehadiran, backup, lisensi, antrean sync, health biometric; tab Notifikasi | Cakupan enrollment hanya dengan `enrollment.*`; tab/editor/retry notifikasi hanya `notification.manage`; health tanpa secret/PII; super_admin hanya data yang diizinkan | [ ] |
| GATEPASS-01..03 | Gate Pass G2→K9: terbitkan dengan alasan + `valid_until`, cetak/unduh, validasi OUT, tandai RETURN, cabut, dan kedaluwarsa | Hanya `gatepass.issue`/`gatepass.validate`; pass kedaluwarsa/dipakai/dicabut menghasilkan status yang benar; setiap terbit/cabut/validasi ber-audit; transisi expiry mengikuti SPEC-04 | [ ] |
| MON-01 | G1 monitor gerbang: 5 event terakhir, hitungan status, daftar terlambat, catat alasan 5–120 karakter, tandai ditindak, filter kelas/waktu | Data sesuai scope gerbang; alasan tersimpan ber-audit; state loading/empty/data tertunda/offline/gagal simpan teruji; tanpa izin koreksi, aksi tidak tersedia dan ditolak server | [ ] |
| ATT-01 | M2 presensi JP: buka sesi, muat roster, isi status massal, simpan; kandidat `BOLOS_JP` konsisten dengan gate | Hanya kelas/jadwal yang diajar; simpan network-only; saat offline tombol nonaktif + banner, tanpa tulis localStorage/IndexedDB; reload membuang nilai volatil | [ ] |
| EW-01 | W2 early warning: alpha/bolos/poin dan rekap per rombel, filter rentang, ekspor bila `report.export` | Hanya rombel perwalian; ambang dan angka sesuai agregat; state empty/error/denied; tanpa `earlywarning.view` route ditolak | [ ] |
| SP-01 | B1/P2 disiplin: ledger poin, terbitkan SP 1–3 ke PDF berkode verifikasi, tindak lanjut | Perubahan poin/SP ber-audit; approver bukan pemohon; PDF menyatakan verifikasi internal (bukan TTE); siswa/orang tua tidak dapat membaca SP siswa lain | [ ] |
| HIST-01 | S4 riwayat & poin siswa: status gerbang, JP, pulang, poin, gate pass aktif | Hanya data diri; tanpa daftar/cache siswa lain; offline = butuh koneksi dan tanpa data dari cache; IDOR ke siswa lain ditolak | [ ] |
| DOC-02 | **(Blocked — keputusan PO/SPEC-01)** Alur pengajuan dokumen `document.request` dari layar yang disetujui | Tidak diuji/diklaim sebelum PO menetapkan route, permission, dan surface; setelah itu: ajukan → approve `kepala_sekolah` → PDF + QR → audit, tanpa self-approval | [ ] |

### 3.5 Offline & Integrasi

| ID | Skenario | Target | Status |
| :--- | :--- | :--- | :--- |
| OFFLINE-01 | 10 event saat LAN putus, lalu sync | Semua tersimpan; 0 duplikat; status provisional | [ ] |
| OFFLINE-02 | Retry batch yang sama | `DUPLICATE`, data tidak berubah | [ ] |
| OFFLINE-03 | Clock skew 5 menit | Event `PROVISIONAL` + review | [ ] |
| OFFLINE-04 | Antrean kiosk mencapai batas 500 event dan event berumur >24 jam | Tepat 500 event dipertahankan; event ke-501 menampilkan state "antrean penuh" tanpa menimpa/menghapus diam-diam; event >24 jam tidak dikirim/dihitung final dan tidak diklaim hadir; crop dihapus setelah sync sukses; offline tidak menampilkan identitas | [ ] |
| OFFLINE-05 | `sync-batch` boundary: 100 event/8 MB, campuran ACCEPTED/DUPLICATE/CONFLICT, batch >100 atau >8 MB | Batch melebihi batas ditolak; hasil per event sesuai kontrak; clock skew >120 detik `PROVISIONAL`; retry tidak menggandakan; tidak ada tulisan final parsial | [ ] |
| ML-01 | Magic Link tidak dikenal, tidak valid, atau dicabut | Halaman O3 generik; tanpa nama, kelas, foto, atau keberadaan anak; langkah menghubungi sekolah tampil; respons tidak membedakan token mana yang pernah ada | [ ] |
| ML-02 | Magic Link kedaluwarsa (>24 jam) dan ditukar dua kali | Kedaluwarsa ditolak pada O3; penukaran kedua ditolak; tidak ada sesi/anak terbuka; token hanya sekali pakai | [ ] |
| ML-03 | Cross-child: ubah/tukar token atau ID anak, minta daftar anak, buka O1–O4 | Sesi terikat tepat satu anak; data anak lain dan daftar siswa tidak dapat diakses; tidak ada login permanen; sesi berakhir dan tidak dapat dipakai lintas anak | [ ] |
| WA-01 | Scan masuk → WA orang tua via WAHA | p95 < 10 detik; magic link valid 24 jam | [ ] |
| WA-02 | Gateway timeout | Retry 3× lalu `FAILED`; tidak dobel | [ ] |
| WA-03 | Magic link dipakai 2× | Percobaan kedua ditolak | [ ] |
| WA-04 | Sesi WAHA logout | Alert; outbox tertahan; pairing ulang; tidak ada pesan hilang | [ ] |
| WA-05 | Webhook WAHA signature salah / event duplikat | 401; duplikat diabaikan; event tercatat | [ ] |
| WA-07 (pending) | Fallback WAHA → Cloud API resmi | Hanya bila `CLOUD_API` dikonfigurasi, error WAHA `PROVIDER_UNAVAILABLE`/`WAHA_SESSION_DOWN`/401/503 setelah 3 percobaan, template + opt-in valid; tanpa kirim ganda; `dedupe_key`/provider tercatat; webhook tetap dedupe; 4xx template/opt-in/rate-limit tidak memicu fallback | [ ] |

### 3.6 Data, Privasi, Operasional

| ID | Skenario | Target | Status |
| :--- | :--- | :--- | :--- |
| PRIV-01 | Enrollment tanpa consent | Ditolak | [ ] |
| PRIV-02 | Cabut consent | Embedding & sampel terhapus; WA berhenti | [ ] |
| PRIV-03 | Purge capture > 30 hari | File hilang; `capture_path = NULL` | [ ] |
| PRIV-04 | Batas retensi 03 §6: capture 30 hari, embedding (consent dicabut / lulus+1 tahun), audit 2 tahun, outbox 90 hari, webhook 30 hari, backup 90 hari, presensi 5 tahun ajaran | Job berjalan tepat sebelum/pada/sesudah batas; tidak ada penghapusan lebih awal; presensi diarsipkan bukan dihapus; payload sensitif outbox/webhook dibersihkan, status tetap; audit tidak ikut terhapus sebelum 2 tahun | [ ] |
| PRIV-05 | DSR export: subjek/wali berwenang meminta ekspor data anak | Dicatat di `data_subject_requests`, diverifikasi via sesi anak, audit, scope satu anak, unduhan terlindungi, tanpa data anak lain; **tidak ada SLA pemrosesan yang dijanjikan** | [ ] |
| PRIV-06 | **(Blocked — legal review)** DSR delete: permintaan hapus vs retensi presensi/audit | Permintaan hanya boleh dicatat/diakui; **tidak ada penghapusan data dan tidak ada klaim "data dihapus"** sampai keputusan legal menetapkan scope, pengecualian retensi, dan bukti audit | [ ] |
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
| PWA-05 | Inspeksi cache/penyimpanan klien setelah login, navigasi, offline, dan logout: Cache Storage, service worker precache, localStorage, sessionStorage, IndexedDB | Hanya app shell/aset statis yang tersimpan; 0 respons API/Inertia, identitas, presensi, foto/capture, QR, token, CSRF, atau data Magic Link; IndexedDB kosong untuk staf/siswa/orang tua; logout membersihkan cache; portal Magic Link tidak menawarkan instalasi | [ ] |
| UAT-01 | Sekolah pilot 3 hari operasional | Tanpa workaround manual; operator menyelesaikan SOP | [ ] |

### 3.8 Setup, Cetak, dan Kiosk

| ID | Skenario | Target | Status |
| :--- | :--- | :--- | :--- |
| SETUP-01 | T2 setup 6 langkah: lisensi → identitas → zona waktu/jam gerbang → impor (skip) → rekam wajah (skip) → selesai; refresh di tengah langkah | Setiap langkah tersimpan dan dapat dilanjutkan tanpa kehilangan input sebelumnya; skip impor/enrollment tetap dapat menyelesaikan setup; tidak ada data master yang diwajibkan | [ ] |
| SETUP-02 | T2 invalid: NPSN kosong/duplikat, koordinat di luar Indonesia, logo gagal diunggah, jam gerbang tidak valid | Error field yang jelas; tidak ada record sekolah parsial; NPSN unik ditegakkan; unggah gagal tidak menghapus input lain; default `Asia/Jakarta` dan seluruh timestamp `timestamptz` | [ ] |
| SETUP-03 | T2 → konsumsi setelan: kop PDF/login, warna aksen, dan `gate_open_time`/`late_after_time`/`dismissal_time` | Branding berubah tanpa edit kode; jam dan zona waktu yang tersimpan dipakai kiosk config dan state machine; mengubah satu langkah tidak diam-diam mengubah zona waktu/cutoff lain | [ ] |
| PRINT-01 | Lima template cetak A4/80mm/CR80: Gate Pass, surat tugas/dispensasi, SP 1–3, laporan/rekap, kartu pelajar (matriks 10 §3.10) | Ukuran kertas benar, tidak terpotong, header/sekolah dan warna aksen konsisten, QR dapat dipindai, hanya field yang diizinkan yang tercetak; hasil sama pada cetak ulang | [ ] |
| PRINT-02 | QR pada dokumen cetak dibuka di `/verify/{code}` publik | Kode valid hanya menampilkan jenis/keaslian dokumen tanpa PII; kode salah/kedaluwarsa ditolak generik; cetak ulang memakai kode yang sama; bukan klaim TTE legal | [ ] |
| KIOSK-01 | TTS K3/K4/duplikat: dengarkan dan periksa teks TTS | Ucapan tidak memuat nama siswa, NISN, kelas, atau identitas lain; hanya status/arah/waktu yang netral | [ ] |
| KIOSK-02 | Kartu hasil kiosk: periksa teks tampil, ARIA, TTS, dan payload yang dirender | NISN tidak muncul di mana pun pada hasil kiosk; hanya identitas minimum yang diperlukan tampil | [ ] |

### 3.9 Kontrak Terbuka yang Memblokir Uji

ID berikut tetap `[ ]` dan **tidak boleh** dijalankan sebagai lulus, diklaim, atau dipakai sebagai bukti rilis sampai kontraknya diterima. Tabel ini hanya rujukan blocker; definisi uji ada di §3.3–§3.8.

| ID | Blocker | Syarat buka |
| :--- | :--- | :--- |
| DOC-02 | SPEC-01/PO: route, permission, dan surface `document.request` belum konsisten di 03/10/11 | PO menetapkan satu layar dan permission; 03/10/11 selaras (D-03) |
| WA-07 (pending) | QA 08 v1.3 belum memberi ID untuk fallback Cloud API | QA menambahkan `WA-07` (unchecked) atau memperluas WA-01/WA-02; kontrak sudah di 03 §4.1 |
| PRIV-06 | Keputusan legal: hapus data vs retensi presensi 5 tahun ajaran/audit 2 tahun | Keputusan legal tertulis; sampai itu, hanya pencatatan permintaan, tanpa klaim penghapusan (D-01) |

Catatan scope: GPS/F-25/S2 adalah post-GA (09 §3) dan tidak memiliki ID uji GA di dokumen ini. Prototype adalah simulasi dan bukan bukti QA.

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
| NFR-06 keamanan | SEC-01..08, RBAC-01..04, QR-01..04 |
| NFR-07 privasi | PRIV-01..06, ML-01..03 |
| NFR-08 offline | OFFLINE-01..05 |
| NFR-09 backup | BACKUP-01/02 |
| NFR-10 lisensi | LICENSE-01/02 |
| NFR-11 usability | A11Y-01, UX-01..03 |
| NFR-12 kompatibilitas | COMPAT-01 |
| US-01..20 | Fungsional terkait di §3.4/§3.5 |
| Fitur × peran | Matriks 11; uji RBAC SEC-02, RBAC-01..04 |
| NFR-13 PWA | PWA-01..05 |
| NFR-14 gateway WA | WA-01..05, WA-07 (pending) |
| NFR-15 Data Master UX | DM-01..05 |
| F-01 setup | SETUP-01..03 |
| F-02/F-03 route uniqueness | ROUTE-01 |
| F-08 audit | AUD-02 |
| F-32 auth/profil | AUTH-01 |
| F-03/F-05/F-13 route RBAC | RBAC-01..03 |
| F-06 device registry | SEC-06..08 |
| F-12 Gate Pass | GATEPASS-01..03, PRINT-01 |
| F-13 monitor gerbang | MON-01 |
| F-17 presensi JP | ATT-01 |
| F-20 early warning | EW-01 |
| F-22 disiplin/SP | SP-01, PRINT-01 |
| F-23 dokumen | DOC-01/02, PRINT-02 |
| F-24 TOTP | QR-04, KIOSK-01/02 |
| F-27 Magic Link | ML-01..03 |
| F-28 riwayat | HIST-01 |
| F-29/F-30 dashboard | DASH-01/02 |
| F-31 notifikasi WA | WA-01..05, WA-07 (pending) |
| F-33 PWA shell | PWA-05 |
