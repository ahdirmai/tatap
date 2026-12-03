# 01. Product Requirements & User Stories (Agile PRD)
**Proyek:** Smart School Gate & Academic Attendance System (Single-Tenant On-Premise)
**Versi Dokumen:** 1.1 · **Tanggal:** 2026-12-03 · **Status:** Revised — menggantikan v1.0
**Owner:** Product Owner · **Reviewer:** CEO, Lead Engineering

**Stack acuan (kanonik, lihat 02 §0):** Laravel 12 + Rust Biometric Service (Axum + ONNX Runtime) + React 19/Inertia 2 + PostgreSQL 16 `pgvector` + Valkey 8.
**SLO gerbang:** p95 ≤ 1.500 ms end-to-end; p95 ≤ 600 ms di LAN; p50 ≤ 300 ms.
**Matriks fitur & peran:** dokumen **11** (sinkron dengan 03 §2.1, 09, 10).

---

## 1. Visi Produk & Prinsip Agile

Produk *turnkey/perpetual license* yang dipasang di server lokal sekolah (Mini PC) atau VPS khusus. Dokumen ini fokus pada kebutuhan yang dapat diuji, bukan birokrasi.

### Nilai Utama
1. **Kecepatan Gerbang:** verifikasi wajah in-process (Rust + ONNX) dengan target p95 ≤ 600 ms di LAN, jauh di bawah batas 2 detik.
2. **Validasi Akademik Berlapis:** sinkronisasi Absen Gerbang, Absen Jam Pelajaran (JP), Gate Pass, dan Absen Pulang untuk mendeteksi bolos jam tengah.
3. **Zero-App Parent Engagement:** notifikasi WhatsApp (gateway self-host default, Cloud API resmi sebagai fallback) + Magic Link untuk bukti kehadiran dan pengajuan izin.
4. **Dapodik-Ready & Self-Contained:** impor/ekspor format Dapodik, backup otomatis terenkripsi, lisensi fingerprint offline.

### Prinsip Rilis
- **Satu kebenaran data:** event mentah (`gate_events`) + agregat harian (`attendance_days`); koreksi hanya lewat audit.
- **Legal by default:** hanya model dan layanan berlisensi komersial; TTE legal bukan bagian v1.0.
- **Offline jujur:** offline = antrean + status sementara, bukan klaim kehadiran final.
- **Aksesibilitas:** WCAG 2.1 AA untuk layar kiosk dan dashboard.

---

## 2. Peran (10) & Tanggung Jawab

| Peran | Kode | Tanggung jawab utama |
| :--- | :--- | :--- |
| Super Admin (vendor) | `super_admin` | Dukungan time-limited, aktivasi lisensi; tidak mengelola data harian |
| Operator TU | `operator_tu` | Setup sekolah, impor Dapodik, enrollment wajah, device kiosk, backup |
| Kepala Sekolah | `kepala_sekolah` | Dashboard eksekutif, approval, koreksi > 7 hari, SP tingkat lanjut |
| Wali Kelas | `wali_kelas` | Verifikasi izin, monitoring rombel, rekap e-Rapor, early warning |
| Guru Mapel | `guru_mapel` | Buka/tutup sesi JP, presensi siswa, jurnal mengajar |
| Guru Piket | `guru_piket` | Gate pass, verifikasi lapangan, review konflik offline |
| Guru BK | `guru_bk` | Poin pelanggaran, SP 1–3, tindak lanjut bolos |
| Satpam | `satpam` | Validasi QR gate pass di gerbang, bantuan kiosk |
| Siswa | `siswa` | Kartu pelajar digital (TOTP), absen GPS (opsional) |
| Orang Tua | `orang_tua` | Magic link, ajukan izin/sakit, notifikasi WA |

Satu guru dapat memegang beberapa peran sekaligus. Hak akses mengikuti **union** peran, dibatasi permission (lihat 03).

---

## 3. Non-Functional Requirements (NFR)

| ID | Kategori | Target | Verifikasi |
| :--- | :--- | :--- | :--- |
| NFR-01 | Latensi gerbang | p95 ≤ 1.500 ms end-to-end; p95 ≤ 600 ms LAN; p50 ≤ 300 ms | 08 PERF-01 |
| NFR-02 | Kapasitas | 2.500 siswa, 2 kiosk, 5 rps puncak | 08 PERF-02 |
| NFR-03 | Ketersediaan | 99,5% pada 05:30–17:00 WIB | 08 OPS-02 |
| NFR-04 | Akurasi | FAR ≤ 0,1% pada FRR ≤ 5% (set uji 2.500 identitas) — **gate rilis** | 08 ACC-01 |
| NFR-05 | Anti-spoof | ≥ 95% foto layar/video replay ditolak | 08 PAD-01 |
| NFR-06 | Keamanan | TLS wajib; kiosk terautentikasi; RBAC diuji matriks | 08 SEC-01/02 |
| NFR-07 | Privasi | Consent biometrik sebelum enrollment; retensi 30 hari (foto), lulus+1 tahun (embedding) | 08 PRIV-01 |
| NFR-08 | Offline | 10 event tersinkron idempoten tanpa duplikat | 08 OFFLINE-01 |
| NFR-09 | Backup | Harian terenkripsi; RPO 24 jam; RTO 4 jam; restore drill bulanan | 08 BACKUP-01 |
| NFR-10 | Lisensi | Offline Ed25519; grace 14 hari; read-only, tanpa hard-brick | 08 LICENSE-01 |
| NFR-11 | Usability | Kiosk dapat dioperasikan satpam dalam 1 menit pelatihan; target sentuh ≥ 48 px | 08 A11Y-01 |
| NFR-12 | Kompatibilitas | Chrome/Edge ≥ 120, Android ≥ 10, tablet RAM ≥ 4 GB | 08 COMPAT-01 |
| NFR-13 | PWA | Dapat dipasang untuk staf dan siswa; portal Magic Link orang tua tetap di browser; app shell offline tanpa cache data sensitif | 08 PWA-01..04 |
| NFR-14 | Gateway WA | Self-host (WAHA) default; webhook HMAC; p95 < 10 detik; fallback Cloud API resmi | 08 WA-01..04 |
| NFR-15 | Data Master UX | Cari/filter 2.500 baris ≤ 500 ms; aksi massal ber-audit; impor 2.500 baris ≤ 5 menit | 08 DM-01..05 |

---

## 4. Epic & User Stories

### Epic 1: Manajemen Sistem & Lisensi (Super Admin / Operator TU)

**US-01 (Setup Wizard & White-Label)**
Sebagai Operator TU, saya ingin mengatur logo, NPSN, nama kepala sekolah, warna aksen, zona waktu, dan jam gerbang saat instalasi agar aplikasi sesuai identitas sekolah.
- **AC-01.1** Form setup tersedia sebelum data master diimpor; validasi NPSN unik.
- **AC-01.2** Kop PDF, header login, dan warna aksen berubah tanpa edit kode.
- **AC-01.3** Jam `gate_open_time`, `late_after_time`, dan `dismissal_time` tersimpan dan dipakai state machine.
- **AC-01.4** Zona waktu default `Asia/Jakarta`; seluruh timestamp disimpan `timestamptz`.

**US-02 (Impor Dapodik & Kenaikan Kelas)**
Sebagai Operator TU, saya ingin mengunggah Excel/CSV Dapodik untuk membuat akun siswa, guru, rombel, dan jadwal agar tidak input manual.
- **AC-02.1** Mendukung `.xlsx` dan `.csv`; validasi duplikasi NISN/NIP dengan laporan baris gagal.
- **AC-02.2** Impor 2.500 siswa selesai ≤ 5 menit di perangkat acuan; berjalan sebagai job dengan progres.
- **AC-02.3** Batch promote menaikkan rombel per tahun ajaran tanpa menghapus riwayat.
- **AC-02.4** Pencarian global (NISN/NIP/nama), filter, dan saved views tersimpan di URL; menemukan satu siswa ≤ 3 interaksi.
- **AC-02.5** Tabel 2.500 baris tetap responsif (server-side paging + virtualisasi), dengan density, column chooser, dan urutan kolom tersimpan.
- **AC-02.6** Aksi massal (assign rombel, nonaktifkan, ekspor, enrollment) menampilkan preview, konfirmasi, dan audit; **tidak** ada undo massal. Undo 10 detik hanya untuk inline edit field aman.
- **AC-02.7** Impor 4 langkah (upload → map → validasi → impor); baris gagal dapat diunduh; kebijakan exact duplicate `skip`/`update`; kandidat data mirip masuk review manual; tidak ada partial import atau penggabungan akun otomatis.
- **AC-02.8** Panel data health menampilkan potensi data ganda, siswa tanpa rombel, guru tanpa jadwal, consent belum, dan enrollment coverage; klik untuk filter. Penggabungan akun lintas relasi di luar v1.0.

**US-03 (Batch Face Enrollment)**
Sebagai Operator TU, saya ingin mendaftarkan wajah massal dari folder pas foto atau rekam 3 detik agar siap dipakai.
- **AC-03.1** Ekstraksi embedding 128-d ≤ 150 ms/foto (p95) di N100, berjalan sebagai job.
- **AC-03.2** Foto blur/tidak terdeteksi/ganda ditandai dan masuk **review queue**; tidak ada enrollment otomatis tanpa kualitas minimum.
- **AC-03.3** Enrollment memerlukan consent biometrik aktif; tanpa consent, job menolak baris tersebut.
- **AC-03.4** Deteksi wajah duplikat antar-siswa menghasilkan peringatan untuk verifikasi manual.

**US-04 (Lisensi Fingerprint & Backup)**
Sebagai Vendor/Super Admin, saya ingin mengunci lisensi ke fingerprint server dan mengaktifkan backup harian agar produk aman dan data tidak hilang.
- **AC-04.1** Lisensi Ed25519 diverifikasi offline; fingerprint 2-dari-3 (`product_uuid`, `machine-id`, serial disk).
- **AC-04.2** Mismatch → grace 14 hari → mode read-only; absensi tetap berjalan, konfigurasi terkunci.
- **AC-04.3** Backup 23:00 dienkripsi `age` sebelum diunggah; restore drill terdokumentasi.
- **AC-04.4** Clock rollback tidak memperpanjang masa lisensi (monotonic last-seen, toleransi 24 jam).

### Epic 2: Eksekutif & Pengawasan (Kepala Sekolah / Yayasan)

**US-05 (Executive Bento Dashboard)**
Sebagai Kepala Sekolah, saya ingin melihat persentase kehadiran siswa dan guru hari ini dalam angka besar agar dapat mengevaluasi kedisiplinan dalam 5 detik.
- **AC-05.1** Menampilkan hadir/terlambat/alpha real-time per tingkat (X, XI, XII).
- **AC-05.2** Daftar guru yang belum membuka sesi/jurnal hari ini.
- **AC-05.3** Data agregat di-*cache* ≤ 60 detik; tidak memblokir jalur kiosk.

**US-06 (Approval & Verifikasi Dokumen)**
Sebagai Kepala Sekolah, saya ingin menyetujui surat tugas/dispensasi lewat HP dan menerbitkan dokumen dengan QR verifikasi keaslian.
- **AC-06.1** Notifikasi masuk saat ada pengajuan; approval tercatat di audit log.
- **AC-06.2** PDF terbit dengan kode verifikasi unik yang dapat dicek di halaman publik.
- **AC-06.3** **Bukan TTE legal:** dokumen menyatakan "diverifikasi secara internal", bukan tanda tangan elektronik tersertifikasi. TTE legal (PSrE) di luar lingkup v1.0.

### Epic 3: Pengelolaan Perwalian (Wali Kelas)

**US-07 (Monitoring Rombel & Verifikasi Izin)**
Sebagai Wali Kelas, saya ingin memverifikasi surat izin/sakit dengan satu klik agar status kehadiran seluruh JP hari itu diperbarui.
- **AC-07.1** Lampiran dapat dipratinjau sebelum approve/reject.
- **AC-07.2** Approve mengubah `attendance_days` dan seluruh `lesson_attendances` pada rentang tanggal menjadi `IZIN`/`SAKIT`.
- **AC-07.3** Perubahan tercatat di `attendance_corrections`/audit; dapat dibatalkan sebelum akhir hari.

**US-08 (Rekap Rapor & Early Warning)**
Sebagai Wali Kelas, saya ingin peringatan dini siswa alpha 2 hari berturut-turut dan rekap semester siap e-Rapor.
- **AC-08.1** Peringatan muncul di dashboard dan antrean notifikasi.
- **AC-08.2** Ekspor Excel sesuai template e-Rapor (Sakit/Izin/Alpha per semester).

### Epic 4: Presensi Kelas & Validasi Mengajar (Guru Mapel)

**US-09 (Presensi Diri & Buka Sesi JP)**
Sebagai Guru Mapel, saya ingin memindai QR/wajah saat masuk kelas untuk membuka sesi JP sebagai bukti kinerja.
- **AC-09.1** Sesi hanya dapat dibuka sesuai roster atau penugasan inval; waktu buka/tutup presisi.
- **AC-09.2** Satu sesi per `(schedule_id, session_date)`; pembukaan ganda ditolak.

**US-10 (Deteksi Bolos Jam Tengah)**
Sebagai Guru Mapel, saya ingin sistem menandai siswa yang masuk gerbang tetapi tidak hadir di kelas saya.
- **AC-10.1** Cross-check `gate_events` IN + `lesson_attendances` + gate pass aktif.
- **AC-10.2** Status `BOLOS_JP` muncul di radar BK dan notifikasi piket.
- **AC-10.3** Siswa dengan gate pass aktif atau izin disetujui tidak ditandai bolos.

### Epic 5: Kontrol Gerbang & Kiosk (Guru Piket / Satpam)

**US-11 (Kiosk Face Recognition)**
Sebagai Petugas Gerbang, saya ingin siswa menatap kamera dan langsung teridentifikasi dengan suara sapaan.
- **AC-11.1** p95 end-to-end ≤ 1.500 ms; p95 LAN ≤ 600 ms; p50 ≤ 300 ms (lihat 02 §3).
- **AC-11.2** Hasil: `MATCH`, `NO_MATCH`, `AMBIGUOUS`, atau `SPOOF_SUSPECT`; hanya `MATCH` yang otomatis mencatat.
- **AC-11.3** `AMBIGUOUS` (margin < 0,060) tidak mencatat; meminta konfirmasi petugas atau QR.
- **AC-11.4** Kiosk berjalan pada HTTPS (secure context) dan menampilkan status offline/provisional dengan jelas.

**US-12 (Gate Pass Izin Keluar)**
Sebagai Guru Piket, saya ingin menerbitkan QR izin keluar sementara agar satpam dapat memvalidasi di gerbang.
- **AC-12.1** Token acak 32 byte, disimpan sebagai hash, berlaku `valid_from`–`valid_until`.
- **AC-12.2** Scan keluar/masuk menautkan `gate_events.gate_pass_id`; pass kedaluwarsa ditolak.
- **AC-12.3** Pass yang belum kembali melewati `valid_until` ditandai `EXPIRED` dan masuk daftar tindak lanjut.

### Epic 6: Kedisiplinan & Konseling (Guru BK / Waka Kesiswaan)

**US-13 (Poin Pelanggaran & Generator SP)**
Sebagai Guru BK, saya ingin keterlambatan dan bolos terkonversi menjadi poin serta mencetak PDF SP 1–3 dengan log bukti.
- **AC-13.1** Poin berasal dari `violations` (bukan kolom counter yang dapat diedit langsung).
- **AC-13.2** Ambang poin → rekomendasi SP; penerbitan PDF mencatat `verification_code`.
- **AC-13.3** Pembatalan pelanggaran memerlukan alasan dan tercatat di audit.

### Epic 7: Presensi & Identitas Digital (Siswa)

**US-14 (Dynamic QR & Self-Attendance)**
Sebagai Siswa, saya ingin menampilkan QR dinamis (berubah tiap 10 detik) atau absen wajah GPS di area sekolah.
- **AC-14.1** TOTP step 10 detik, toleransi **0 step**; QR > 12 detik ditolak dengan pesan "QR Kedaluwarsa".
- **AC-14.2** Replay ditolak via Valkey (`qr:{user}:{step}`, TTL 20 detik).
- **AC-14.3** GPS menolak koordinat di luar radius dan mendeteksi mock location; GPS opsional dan dapat dimatikan sekolah.

### Epic 8: Pemantauan & Perizinan Anak (Orang Tua)

**US-15 (Notifikasi WA & Magic Link)**
Sebagai Orang Tua, saya ingin menerima WhatsApp saat anak scan gerbang dan membuka tautan unik tanpa login.
- **AC-15.1** Gateway WA self-host (**WAHA**) sebagai default; Cloud API resmi sebagai fallback enterprise dengan template/opt-in yang sesuai; p95 terkirim < 10 detik setelah event.
- **AC-15.2** Magic link sekali pakai, kedaluwarsa 24 jam, hanya menampilkan data anak terkait. Penukaran membuat sesi server yang terikat satu anak dan kedaluwarsa; tidak ada login permanen atau akses lintas anak.
- **AC-15.3** Kegagalan kirim masuk retry (maks. 3) lalu `FAILED`; tidak ada duplikat (dedupe key).
- **AC-15.4** Orang tua dapat mengajukan izin/sakit dengan lampiran; masuk antrean wali kelas.
- **AC-15.5** Tidak ada blast marketing lewat gateway unofficial; nomor khusus sekolah, warm-up, health check sesi, dan prosedur re-pair terdokumentasi.

### Epic 9: Kalender, Guru Pengganti, dan Lingkup

**US-16 (Kalender Akademik & Shift Jam)**
Sebagai Operator TU, saya ingin mengatur jadwal khusus (upacara, Jumat cepat, libur, Ramadan) agar batas terlambat dan jam pulang menyesuaikan.
- **AC-16.1** Override per tanggal tanpa merusak roster mingguan.
- **AC-16.2** Hari libur menonaktifkan penilaian alpha/terlambat otomatis.
- **AC-16.3** Perubahan kalender memengaruhi state machine pada tanggal tersebut, bukan retroaktif.

**US-17 (Penugasan Guru Pengganti / Inval)**
Sebagai Guru Piket/Kurikulum, saya ingin menugaskan guru pengganti agar sesi JP tetap dapat dibuka.
- **AC-17.1** Inval tercatat per `(schedule_id, date)` dan hanya berlaku pada tanggal tersebut.
- **AC-17.2** Guru pengganti dapat membuka sesi dan mengisi jurnal; jejak guru asli tetap tersimpan.
- **AC-17.3** Tidak ada duplikasi sesi antara guru asli dan pengganti.

**US-18 (Ekspor Rekap Siap e-Rapor)**
Sebagai Wali Kelas/Operator TU, saya ingin mengekspor Sakit/Izin/Alpha per semester sesuai template e-Rapor.
- **AC-18.1** Filter tahun ajaran, semester, rombel; hasil Excel tervalidasi kolom.
- **AC-18.2** Ekspor 2.500 baris ≤ 30 detik; berjalan di antrean bila > 1 rombel.

### Epic 10: Operasional & Kepatuhan (Tambahan v1.1)

**US-19 (Koreksi Presensi Ber-audit)**
Sebagai Guru Piket/Kepala Sekolah, saya ingin mengoreksi presensi yang salah tanpa menghapus riwayat.
- **AC-19.1** Koreksi harian oleh `guru_piket`/`wali_kelas` pada hari yang sama; > 7 hari hanya `kepala_sekolah`.
- **AC-19.2** Perubahan menyimpan before/after, alasan wajib, aktor, dan waktu.
- **AC-19.3** Notifikasi koreksi dikirim ke orang tua bila status berubah.

**US-20 (Consent & Hak Subjek Data)**
Sebagai Orang Tua, saya ingin memberi/mencabut consent biometrik dan notifikasi.
- **AC-20.1** Enrollment wajah ditolak tanpa consent aktif.
- **AC-20.2** Pencabutan consent menghapus embedding aktif dan menghentikan notifikasi WA.
- **AC-20.3** Permintaan ekspor/hapus data dicatat dan diaudit. Tidak ada SLA pemrosesan, dan **tidak ada penghapusan data** (termasuk presensi 5 tahun ajaran atau audit log 2 tahun) sampai keputusan legal menetapkan cakupan penghapusan vs retensi.

---

## 5. Alur Status Harian (Ringkas)

`BELUM_HADIR` → `HADIR`/`TERLAMBAT` (scan IN) → `IZIN`/`SAKIT`/`DISPENSASI` (approve) → `BOLOS_JP` (absen JP tanpa pass). Scan OUT mengisi `departure_status` (`NORMAL`/`EARLY`), bukan mengubah `day_status`.
Detail transisi dan constraint ada di 03 §3.

---

## 6. Perubahan dari v1.0

| Area | v1.0 | v1.1 |
| :--- | :--- | :--- |
| Stack | Laravel for Rust single binary | Laravel 12 + Rust biometric service (Docker Compose) |
| Peran | 8 role, enum tunggal | 10 peran, multi-role |
| SLO | bercampur (<2s/<500ms/<0.6s) | satu definisi p95 (1.500/600/300 ms) |
| QR | rotasi 10s, toleransi ±10s | step 10s, toleransi 0, tolak >12s |
| Embedding | 512-d | 128-d (YuNet + SFace, lisensi komersial) |
| Anti-spoof | implisit di klien | gate PAD server-side wajib |
| Offline | face match offline | antrean + status provisional |
| TTE | "QR TTE sah" | verifikasi internal, bukan TTE legal |
| Koreksi presensi | tidak ada | US-19 + audit |
| Privasi | tidak eksplisit | US-20 + consent/retensi |
| Model lisensi | InsightFace non-komersial | YuNet MIT + SFace Apache-2.0; upgrade butuh lisensi |
| Data Master | CRUD dasar | Workspace: search, saved views, data health, bulk, duplicate review, import wizard; no account merge in v1.0 |
| Aplikasi | Web + kiosk | PWA staf/siswa installable; portal Magic Link orang tua tetap browser-only; native app out-of-scope |
| WhatsApp | Cloud API resmi | WAHA self-host default; Cloud API resmi sebagai fallback |
