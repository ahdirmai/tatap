# 10. UI/UX Screen Specifications & Handoff
**Proyek:** Smart School Gate & Academic Attendance System
**Versi:** 1.5 · **Tanggal:** 2026-12-03 · **Status:** Revised — D-02..D-06 (PO, 2026-12-03) diterapkan; 39 layar tetap
**Melengkapi:** `04_UI_UX_DESIGN_SYSTEM_GLOSSY_BENTO_SWISS.md`
**Cakupan:** 10 peran, 39 layar, 4 surface (Kiosk, Desktop, Mobile, Magic Link), 20 user story.
**Stack:** React 19 + Inertia 2 + TypeScript + Tailwind 4; kiosk entry terpisah.

> Semua nilai (SLO, QR, retensi, ambang wajah, peran) mengikuti 02 §0. Matriks akses fitur × peran ada di dokumen **11**; dokumen ini tidak boleh menyimpang dari baseline tersebut.

---

## 1. Konvensi Dokumen

- **ID layar** dipakai di tiket FE/QA: `K` kiosk, `T` TU/operator, `P` kepala sekolah, `G` piket, `B` BK, `W` wali kelas, `M` guru mobile, `S` siswa, `O` orang tua, `X` lintas-role.
- **Prioritas:** `P0` = wajib operasional harian v1.0; `P1` = wajib v1.0, boleh menyusul dalam urutan build.
- **Data** ditulis sebagai field/read model; kontrak final ada di 03. Penamaan endpoint final dipegang Tech Lead.
- **Route:** prefix global `/app/*` (04 §11), `/kiosk/*` (04 §5; 05 §3.4), `/api/v1/*` (03 §4.1; 05 §3.4), dan `/verify/*` (03 §4.2). Route layar dan endpoint lengkap F-01..F-33 ada di **12_ROUTE_AND_API_MAP.md**; route di dokumen itu adalah kontrak yang disetujui. Route di luar 12 tidak boleh dikarang.
- **Aksi vs endpoint:** nama aksi (`session.open`, `document.decide`, dst.) adalah kontrak UI. Pemetaan aksi → endpoint mengikuti **12 §2–§3** dan 03 §4.2; endpoint di luar 12 tidak boleh dikarang.
- **Prototype** (`Docs/Prototype/`) hanya referensi visual/interaksi, bukan sumber data, logika, atau otorisasi. Data contoh, PIN demo, TOTP buatan klien, angka karangan, dan pemilih peran tidak boleh masuk produksi.
- **State wajib** minimal: loading, empty, error, offline (untuk layar operasional). State tambahan ditulis per layar.
- Warna, ukuran, dan komponen mengacu ke 04. Tidak ada token baru di luar 04.
- Kiosk **wajib** HTTPS (secure context) dan **tidak** memakai session/CSRF; memakai device token + HMAC.
- Build produksi **tidak** menampilkan data demo, PIN contoh, TOTP buatan klien, statistik karangan, atau pemilih peran; peran dan data berasal dari sesi/server.

---

## 2. Peta Navigasi per Peran

| Peran | Menu utama | Layar |
| :--- | :--- | :--- |
| `super_admin` | Dukungan time-limited, lisensi, health | T1, T9, T10 |
| `operator_tu` | Dashboard, Data Master (termasuk impor Dapodik), Biometrik, Kalender, Inval, Rekap, Pengaturan | T1–T10 |
| `kepala_sekolah` | Dashboard, Persetujuan, Koreksi historis, Audit, Data Master (lihat), Inval (lihat), Monitor Gerbang (lihat), Izin (lihat), Kalender (baca), Early warning (baca) | P1–P2, G1 (baca), G3, T4 (baca), T6 (baca), T7 (baca), T9, W1 (baca), W2 (baca) |
| `wali_kelas` | Perwalian, Persetujuan Izin, Koreksi hari ini, Inval (lihat), Rekap + menu guru, Data Master (lihat), Monitor Gerbang (lihat), Kalender (baca) | W1–W2, G1 (baca), G3 (hari ini), T4 (baca), T6 (baca), T7 (baca), M1–M3 |
| `guru_mapel` | Jadwal, Sesi JP, Jurnal, Data Master (lihat), Inval (lihat), Kalender (baca) | T4 (baca), T6 (baca), T7 (baca), M1–M3 |
| `guru_piket` | Monitor Gerbang, Gate Pass, Koreksi/Konflik, Inval (kelola), Data Master (lihat), Kalender (baca) | G1–G3, T4 (baca), T6 (baca), T7 (kelola), K9 |
| `guru_bk` | Radar Kedisiplinan, Surat Peringatan, Data Master (lihat), Monitor Gerbang (lihat), Kalender (baca), Early warning (baca) | B1, G1 (baca), T4 (baca), T6 (baca), W2 (baca) |
| `satpam` | Kiosk, Monitor Gerbang (baca), validasi Gate Pass | K1–K9, G1 (baca), G2 |
| `siswa` | Kartu Digital, Izin, Riwayat, Kalender (baca) | S1, S3–S4, T6 (baca); S2 post-GA (tidak di nav v1.0) |
| `orang_tua` | Magic Link + Consent, Kalender (baca) | O1–O4, `/app/calendar` (baca) |

**UI-ADR-011 (revised):** peran bersifat **many-to-many** (`user_roles`). Wali kelas yang juga mengajar memegang `wali_kelas` + `guru_mapel`; hak akses adalah **union izin**, sedangkan menu tetap allowlist 10 §2. Tidak ada peran kesembilan/kesepuluh tambahan di luar 02 §0.1.

**UI-ADR-012 (PLAT-00):** tidak ada pemilih peran di klien; menu adalah **allowlist 10 §2**, bukan union permission mentah. Permission adalah syarat akses (server tetap menolak), bukan penambah entri nav: `report.export`, `leave.view`, `device.view`, `history.view`, `session.open`, dan `violation.view` dapat menjadi aksi/tautan langsung tanpa entri nav baru. Server mengirim daftar `nav` id yang sudah diresolusi (role + permission + scope); FE hanya memetakan id ke route/label/ikon dari katalog 12 dan tidak menyimpulkan peran/izin. Pemegang `master.view` (`kepala_sekolah`, `wali_kelas`, `guru_mapel`, `guru_piket`, `guru_bk`) membuka T4 read-only; `super_admin` tidak memegang `master.view` sehingga rail Data Master tidak dirender. Pemegang `inval.view` (`kepala_sekolah`, `wali_kelas`, `guru_mapel`) membuka T7 read-only, guru piket membuka T7 kelola (`inval.manage`), dan satpam membuka G1 read-only (`gate.monitor`). Izin lain tidak menambah entri nav di luar tabel §2. Pengecualian eksplisit: nav `calendar` (T6) dan `early-warning` (W2) sudah masuk tabel §2 sesuai D-02/D-05 — entri itu berasal dari allowlist, bukan derivasi permission.

**UI-ADR-013 (PLAT-00):** `profile.manage` dirender sebagai drawer/modal profil di app shell (`/app/profile`), bukan layar ke-40. G1 read-only ditambahkan ke nav `kepala_sekolah`/`wali_kelas`/`guru_bk`/`operator_tu`; W1 read-only untuk `kepala_sekolah`; G3 untuk `wali_kelas` hanya hari yang sama. Aksi tulis tetap ditolak server bila izin/scope tidak ada.

**UI-ADR-014 (2026-12-03, D-02..D-06):** surface yang disetujui PO menjadi entri allowlist eksplisit, bukan derivasi permission: T6 `/app/calendar` read-only untuk semua pemegang `calendar.view` (termasuk `siswa`, dan `orang_tua` via sesi anak); W2 `/app/early-warning` read-only school-wide untuk `kepala_sekolah` dan `guru_bk`; aksi “Ajukan dokumen” hanya di T4 → `/app/documents`; tidak ada surface perangkat/diagnostik untuk `satpam`; aksi “Laporkan ke Piket/BK” di M2 tidak dirender. Tidak ada layar, permission, role, atau tabel baru; jumlah layar tetap 39.

---

## 3. Spesifikasi Layar

### 3.1 Kiosk Tablet Gerbang (1280×800, landscape)

| ID | Layar & tujuan | Layout / komponen | Data & aksi | State wajib |
| :--- | :--- | :--- | :--- | :--- |
| K1 | **Idle/Ready.** Menunggu siswa, menunjukkan sistem siap. | Status bar (jam 64px, tanggal), stage kamera, bingkai wajah, tombol QR 64px, toggle arah IN/OUT, panel diagnostik tersembunyi (lokal kiosk, bukan surface `device.view`). | Data: health app + biometric, `device_id`, arah aktif, hitungan hari ini (opsional). Aksi: ganti arah (tap dua kali konfirmasi), buka QR, buka diagnostik lokal (read-only, tanpa PII). | ready, unpaired/pairing, engine-down, server-down, offline, maintenance |
| K2 | **Scan wajah.** Menangkap crop 256×256 setelah wajah stabil. | Bingkai oval 360×420, instruksi 20px, indikator proses halus (bukan spinner besar). | Data: stream kamera lokal; crop + margin; `client_event_id`; `client_timestamp`. Aksi: auto-capture saat wajah stabil ±300 ms; batal jika wajah keluar frame. | mencari wajah, terlalu jauh/dekat, multi-wajah, liveness gagal, processing |
| K3 | **Hasil tepat waktu.** Konfirmasi masuk. | Flash hijau, kartu 560×220 slide-up: foto 96, nama 40, kelas 24, jam 20; **tanpa NISN**. TTS generik tanpa identitas. | Data: `MATCH` + `ON_TIME`; `tts_message` tanpa nama/kelas/NISN. Aksi: otomatis, tanpa tombol. | sukses, TTS sedang berbicara, duplikat |
| K4 | **Hasil terlambat.** Konfirmasi masuk setelah batas. | Sama seperti K3 (tanpa NISN; TTS generik tanpa identitas), aksen amber, label "TERLAMBAT — {jam}". | Data: `MATCH` + `LATE`. Aksi: otomatis. | sukses terlambat, TTS, duplikat |
| K5 | **Tidak dikenal / ambiguous / spoof.** Pemulihan cepat tanpa membocorkan identitas. | Kartu netral/coral, pesan 24px, tombol "Coba lagi" dan "Gunakan QR" 64px. | Data: `NO_MATCH` (similarity < ambang), `AMBIGUOUS` (margin < 0,060), `SPOOF_SUSPECT`, timeout, error server. Aksi: retry, pindah QR; `AMBIGUOUS` minta petugas. | tidak dikenal, confidence rendah, ambiguous, spoof, timeout, server error |
| K6 | **QR fallback.** Untuk masker/helm/kamera gagal. | Scanner full-stage, viewfinder persegi, tombol batal. | Data: `verify-qr` payload `v1:<user_uuid>:<otp>:<step>`; TOTP step 10 detik. Aksi: scan, batal. | scanning, format salah, kedaluwarsa (>12 detik), replay, sukses (pakai K3/K4), offline (QR tidak tersedia) |
| K7 | **Mode pulang.** Mencatat OUT. | Sama seperti K2–K4; label arah OUT menonjol. | Data: `NORMAL_LEAVE` / `EARLY_LEAVE`; `EARLY_LEAVE` tanpa gate pass → review. Aksi: ganti arah, scan. | sukses pulang, pulang cepat, butuh pass, duplikat, offline |
| K8 | **Offline & sinkronisasi.** Menjaga kejujuran status saat jaringan mati. | Banner offline sticky, kartu netral "Tersimpan — menunggu verifikasi" + nomor antrean, panel diagnostik sync. | Data: antrean IndexedDB (maks. 500 event); kirim `sync-batch` maks. **100 event** dan ≤ **8 MB** per permintaan (03 §4.5), hasil per item; **tanpa pencocokan lokal**. Aksi: scan tetap jalan, retry item gagal, lihat ringkasan. | offline, antrean penuh, syncing, partial success, semua gagal, selesai |
| K9 | **Validasi Gate Pass.** Satpam memeriksa izin keluar/kembali. | Scanner QR, kartu hasil: nama, kelas, alasan, valid until, checkpoint OUT/RETURN. | Data: `gate_pass_logs` + siswa. Aksi: pilih checkpoint, validasi, tandai kembali. | valid keluar, valid kembali, kedaluwarsa, sudah dipakai, tidak ditemukan, offline |

**Aturan kiosk yang mengikat:** dwell 1200 ms, interval scan 600 ms, replace-in-place, tanpa scroll, target sentuh 64 px; hasil K3/K4 **tanpa NISN**; TTS **tidak menyebut** nama, kelas, atau NISN; offline **tidak** menampilkan identitas; antrean lokal maks. 500 event; `sync-batch` maks. **100 event** dan ≤ **8 MB** per permintaan (03 §4.5). Detail di 04 §5.

---

### 3.2 Desktop Operator TU / Super Admin

| ID | Layar & tujuan | Layout / komponen | Data & aksi | State wajib |
| :--- | :--- | :--- | :--- | :--- |
| T1 | **Login & aktivasi lisensi.** Gerbang masuk staf; status lisensi jelas. | Kartu tengah 440px, logo sekolah, field identitas + password, tombol lime. Varian aktivasi: fingerprint 2-dari-3 read-only, unggah file lisensi, tombol "Aktifkan". | Data: `users` staf, `school_settings` lisensi. Aksi: login, aktivasi, salin fingerprint. | default, loading, kredensial salah, akun nonaktif, lisensi mismatch (grace/read-only), aktivasi berhasil/gagal |
| T2 | **Setup wizard.** Konfigurasi awal sekolah. | Stepper 6 langkah: Lisensi → Identitas Sekolah → Zona waktu & jam gerbang → Impor Dapodik (boleh skip) → Rekam Wajah (boleh skip) → Selesai. | Data: `school_settings`, logo, warna aksen, `gate_open_time`, `late_after_time`, `dismissal_time`, geofence. Aksi: simpan per langkah, kembali, skip, selesai. | per langkah valid/invalid, upload logo gagal, koordinat di luar Indonesia, import gagal (boleh skip) |
| T3 | **Impor Dapodik.** Membuat siswa/guru/rombel/jadwal massal. | Dropzone `.xlsx/.csv`, unduh template, preview 10 baris, ringkasan validasi, progress, hasil per baris. | Data: baris parsed, duplikat NISN/NIP, relasi rombel. Aksi: unggah, petakan kolom, impor, unduh baris gagal, retry. **T3 adalah satu-satunya wizard impor, dibuka dari T4** dengan konteks entitas (§3.2.1 G); path `/app/master/impor` (12 §2); bukan menu tersendiri dan bukan layar ke-40. | kosong, parsing, mapping, error validasi, importing N/M, sukses sebagian, gagal total |
| T4 | **Data master.** Workspace 3 area untuk 2.500 siswa / 100+ guru / 60 rombel; detail di §3.2.1. | Rail 9 entitas; tabel virtual siswa; card grid guru/rombel/mapel; papan jadwal mingguan dengan toggle daftar; drawer detail 480 px, command palette Cmd/Ctrl+K, data health chips, saved view, bulk action bar; impor 4 langkah dan promosi di sub-route; review potensi duplikat di dalam T4. | Data: `users`, `user_roles`, `student_profiles`, `student_guardians`, `classrooms`, `subjects`, `subject_schedules`, `academic_years`, `semesters`, `academic_calendar`, `violation_types`, `consents`, `face_embeddings`, `devices`, `wa_templates`, `document_requests`, `notifications_outbox`, `audit_logs`. Aksi: tambah/edit, inline edit 3 field, nonaktifkan, bulk assign/ekspor, enrollment hanya `enrollment.manage`, review potensi duplikat, promote. | loading, empty, no-result, saving, konflik NISN/NIP, read-only (`master.view`), import validasi/gagal, review/promote preview, undo 10 dtk |
| T5 | **Batch face enrollment.** Mendaftarkan wajah massal. | Dua mode: unggah folder atau rekam webcam 3 detik. Grid hasil per foto dengan skor kualitas dan alasan gagal. | Data: file + `quality_score`; embedding 128-d; consent wajib; cek duplikat wajah. Aksi: unggah, mulai proses, tinjau review queue, rekam ulang, retry. | idle, uploading, processing N/M, sukses, blur, no-face, multi-face, duplikat, consent hilang, gagal simpan |
| T6 | **Kalender & shift jam.** Override jadwal harian. | Kalender bulanan, tipe hari (normal, upacara, Jumat, Ramadan, libur, ujian), editor jendela waktu: masuk, batas terlambat, pulang. | Data: `academic_calendar`. Aksi: tambah/edit/hapus override, terapkan ke rentang tanggal, konflik warning — hanya `calendar.manage` (`operator_tu`). Pemegang `calendar.view` (semua peran 03 §2.1, termasuk `siswa`/`orang_tua`; orang tua via sesi anak) mendapat mode **baca-saja**: kalender dan jendela waktu tampil, seluruh kontrol tulis disembunyikan dan ditolak `403`. | normal, hari libur, override aktif, konflik dengan roster, simpan gagal, read-only |
| T7 | **Penugasan Inval.** Guru pengganti. | Filter tanggal + guru mapel absen, daftar JP terdampak, pilih pengganti, cek konflik jadwal, daftar inval aktif. | Data: `subject_schedules`, `teaching_sessions`, `schedule_substitutions`. Aksi: tugaskan, cabut, notifikasi guru — hanya `inval.manage` (operator TU, guru piket); `inval.view` (kepala sekolah, wali kelas, guru mapel) hanya membaca, aksi tulis disembunyikan. | kosong, konflik jadwal pengganti, tersimpan, aktif, dicabut, read-only |
| T8 | **Rekap & ekspor e-Rapor.** | Pemilih semester, rombel, jenis rekap; preview ringkas; tombol ekspor XLSX; riwayat ekspor. | Data: agregat S/I/A per siswa, rekap JP. Aksi: preview, ekspor, unduh, ulangi. | form, generating, siap/unduh, gagal, riwayat kosong |
| T9 | **Pengaturan sekolah, lisensi, backup & audit.** | Empat kartu: profil sekolah, lisensi (fingerprint + status), backup (jadwal, terakhir, tombol backup sekarang, restore), audit (filter tanggal/aktor, ekspor); footer memuat versi aplikasi (read-only). | Data: `school_settings`, status backup terenkripsi, `audit_logs`, versi dari `GET /health`. Aksi: simpan profil, backup manual, restore (konfirmasi ketik "RESTORE"), baca/ekspor audit. Untuk `kepala_sekolah`: hanya tab audit (read-only). | tersimpan, backup berjalan, backup gagal, restore konfirmasi/berhasil/gagal, read-only, audit kosong/terfilter |
| T10 | **Dashboard operasional TU; tab Ringkasan dan Notifikasi.** Ringkasan kesiapan sistem dan pengelolaan notifikasi. | Tab Ringkasan: siswa aktif, guru, kelas, kehadiran hari ini, cakupan enrollment (hanya `enrollment.manage`/`enrollment.view`), backup, lisensi, antrean sinkron kiosk, health biometric, quick actions. Tab Notifikasi (hanya `notification.manage`): daftar `wa_templates`, editor teks template, filter status `notifications_outbox`, inspeksi error, retry. Satu screen, bukan layar baru. | Data: agregat harian, `/health/ready`, `wa_templates`, `notifications_outbox`; data enrollment hanya dengan permission terkait. Aksi: shortcut impor (`master.import`), enrollment (`enrollment.manage`), backup (`backup.manage`), rekap (`report.export`); edit/retry outbox hanya `notification.manage`. Permission mengikuti 03 §2.1; endpoint edit template, retry outbox, backup, dan agregat dashboard belum ada di 03 §4.2 — **endpoint mapping SPEC-02 pending**. | loading, data tertunda >15 detik, hari libur (empty), offline, error, outbox kosong, failed/retrying, template tersimpan/gagal |

---

### 3.2.1 Data Master Workspace (T4)

T4 adalah **satu layar dengan tiga area**, bukan kumpulan modal. Target: operator TU dapat menemukan, mengedit, mengimpor, dan membersihkan data **2.500 siswa / 100+ guru / 60 rombel** dalam ≤ 3 interaksi per tugas tanpa kehilangan konteks. Sub-route (12 §2) untuk `/app/master/impor` dan `/app/master/promosi` adalah bagian T4, bukan layar baru. Review potensi duplikat adalah **state di dalam T4**, bukan route baru. Semua entitas/field berasal dari 03 v1.1; tidak ada tabel baru.

Permission: `master.manage` + `master.import` untuk `operator_tu`; `master.view` untuk `kepala_sekolah`, `wali_kelas`, `guru_mapel`, `guru_piket`, `guru_bk` (03 §2.1). `super_admin` **tidak** memegang `master.view`; rail Data Master tidak tampil untuk peran itu. Consent mengikuti `consent.manage`/`consent.view`; enrollment dan biometrik (`face_embeddings`, `model_version`, cakupan enrollment) mengikuti `enrollment.manage`/`enrollment.view`; dokumen `document.view`; audit `audit.view`; perangkat `device.manage`/`device.view`; template/outbox T10 `notification.manage`. `master.view` saja **tidak** menampilkan status consent atau enrollment/biometrik: chip, filter, kolom, dan tab terkait disembunyikan, bukan disamarkan.

#### A. Layout Tiga Area

| Area | Ukuran | Isi | Perilaku |
| :--- | :--- | :--- | :--- |
| Rail entitas | 240 px; collapsible 64 px | 9 grup entitas + jumlah baris | Tetap terlihat saat tabel scroll; grup aktif ditandai ikon + label, bukan warna saja. |
| Workspace | fluid, min. 640 px | header entitas, data health, toolbar, tabel | Scroll internal; header halaman dan toolbar sticky di atas tabel. |
| Drawer detail | 480 px, overlay kanan | detail/edit satu baris | Satu drawer + maksimal satu dialog konfirmasi; tidak ada tumpukan modal. Full-screen < 1024 px. |

| Rail | Sumber 03 | Aksi | Akses |
| :--- | :--- | :--- | :--- |
| Sekolah & Tahun Ajaran | `academic_years`, `semesters`; identitas sekolah via T9 | tambah/aktifkan tahun & semester; tautan ke T9 | operator TU kelola; peran `master.view` lihat |
| Rombel & Siswa | `classrooms`, `student_profiles`, `users`, `student_guardians` | tambah/edit, assign rombel, wali kelas | operator TU kelola; peran `master.view` lihat |
| Guru & Staf | `users`, `user_roles` | tambah/edit, nonaktifkan, enrollment (hanya `enrollment.manage`) | operator TU kelola; peran `master.view` lihat |
| Mapel & Ruang | `subjects`; ruang = kolom `room` di `subject_schedules` | tambah/edit mapel; ruang bukan entitas terpisah | operator TU kelola; peran `master.view` lihat |
| Jadwal | `subject_schedules`, `semesters` | tambah/edit slot; cek bentrok guru/rombel sebelum simpan | operator TU kelola; peran `master.view` lihat |
| Kalender | `academic_calendar` | pintasan ke T6; tidak menduplikasi editor kalender | `calendar.manage` / `calendar.view` |
| Jenis Pelanggaran | `violation_types` | hanya lihat; perubahan oleh `guru_bk` melalui F-22 | `violation.view` (operator TU, kepala sekolah, wali kelas, guru piket); bukan editor |
| Dokumen & Template WA | `document_requests` (riwayat), `wa_templates` (read-only), status kirim di `notifications_outbox` | pratinjau daftar template WA dan riwayat dokumen; **“Ajukan dokumen”** (`document.request`) membuka `/app/documents` dalam mode pengajuan — titik mulai D-03, bukan layar/route baru; T4 tetap tidak mengedit dokumen. Edit teks template, inspeksi, dan retry outbox ada di **T10 > Notifikasi**. | `document.view` untuk riwayat dokumen; `document.request` untuk aksi “Ajukan dokumen”; pratinjau WA hanya dengan `notification.manage`; edit/retry di T10 hanya `notification.manage` |
| Perangkat | `devices` | status, aktif/nonaktif, `last_seen_at`; pairing di K1/T10 | `device.manage` (operator TU); `device.view` (kepala sekolah, guru piket) |

#### B. URL State yang Dapat Dibagikan

Contoh state (path entitas; 12 §2): `/app/master/siswa?view=tanpa-wajah&q=budi&page=2`.

| Parameter | Contoh | Aturan |
| :--- | :--- | :--- |
| path entitas | `/app/master/siswa` (12 §2) | Rail memetakan ke path; bukan query. |
| `view` | `tanpa-wajah` (Belum enrollment) | ID quick filter/saved view; menimpa filter lain. |
| `q` | `budi` | Pencarian teks; debounce 250 ms. |
| `page` | `2` | 1-based; reset ke 1 saat `q`, filter, atau sort berubah. |
| `per` | `50` / `100` | Default 50; server-side. |
| `sort`, `dir` | `nama`, `asc` | Satu kolom, server-side. |
| `rombel`, `status`, `consent`, `enrollment` | `XI-IPA-2`, `aktif` | Filter eksplisit; dapat digabung. `consent` hanya dipertahankan dengan `consent.manage`/`consent.view`; `enrollment` hanya dengan `enrollment.manage`/`enrollment.view`. Tanpa izin, parameter dihapus dari URL dan tidak dipulihkan. |
| `detail` | `<uuid>` | Opsional; membuka drawer baris tersebut. |
| `review`, `ids` | `duplikat`, `<uuid>,<uuid>` | State Duplicate Review di dalam T4; bukan route. Back/close mengembalikan halaman dan filter. |

Aturan: refresh, back, dan forward memulihkan state; menyalin URL memulihkan rail + filter + sort + halaman; state default menghasilkan URL bersih; parameter tidak dikenal diabaikan dengan toast "Filter tidak dikenal dihapus". `view` yang bergantung pada consent/enrollment (`view=tanpa-wajah` dan filter consent) hanya tersedia dengan izin terkait; tanpa izin, parameter dibuang dan chip tidak dirender. Urutan kolom dan density **tidak** di URL; disimpan lokal per pengguna per entitas.

#### C. Pencarian, Command Palette, Saved View, Quick Filter

- **Global search:** `users.identity_number` (NISN/NIP), `users.full_name`, `users.phone_wa`; minimum 2 karakter; debounce 250 ms; hasil dikelompokkan per entitas maks. 5 baris; `Enter` membuka drawer, panah memilih; di dalam entitas, pencarian memfilter tabel.
- **Command palette `Cmd/Ctrl+K`:** pindah entitas, buka saved view, tambah, impor, tinjau potensi duplikat, promosi, ekspor. Maks. 12 hasil, pencocokan fuzzy, `Esc` menutup.
- **Saved view:** pribadi disimpan lokal per pengguna (maks. 10); **dibagikan = tautan URL** yang dapat disalin (tidak ada tabel view baru di 03); default per entitas; view aktif yang diubah menampilkan penanda titik.
- **Quick filter:** `Aktif`, `Belum enrollment` (hanya `enrollment.manage`/`enrollment.view`), `Tanpa rombel`, `Consent belum` (hanya `consent.manage`/`consent.view`), `Potensi duplikat`; masing-masing memetakan ke `view=`.

#### D. Data Health Bar

| Chip | Definisi | Klik |
| :--- | :--- | :--- |
| Potensi duplikat | Kandidat dari kemiripan nama atau `phone_wa`/wali (`student_guardians`) dengan `identity_number` berbeda. NISN/NIP persis ganda tidak dapat disimpan karena `users.identity_number` UNIQUE dan dilaporkan di langkah Validasi impor. Kemiripan bukan bukti duplikat. | filter kandidat potensi duplikat |
| Tanpa rombel | siswa aktif dengan `student_profiles.classroom_id` NULL | filter siswa tanpa rombel |
| Guru tanpa jadwal | guru berperan `guru_mapel` aktif tanpa `subject_schedules` di semester aktif | filter guru tanpa jadwal |
| Enrollment | persentase siswa aktif dengan `face_embeddings.is_active`; klik memfilter yang belum punya embedding. Hanya dirender dengan `enrollment.manage`/`enrollment.view`. | filter belum enrollment |
| Consent belum | siswa aktif tanpa `consents` bertipe `BIOMETRIC` yang masih aktif. Hanya dirender dengan `consent.manage`/`consent.view`. | filter consent belum |

Angka dihitung server-side atas seluruh hasil filter, bukan halaman aktif; di-refresh setelah simpan, bulk, impor, deaktivasi duplikat, atau promosi. Chip bernilai 0 disembunyikan; bila semua 0, tampil chip netral "Data sehat". Peran `master.view` dapat memakai chip untuk memfilter dan melihat review, tetapi tidak melihat aksi nonaktifkan/import. Tanpa izin consent/enrollment, chip, angka, dan filter terkait tidak dirender; jangan menampilkan nilai tersamar atau teks "tidak tersedia".

#### E. Tabel Utama dan Bulk Action

Kolom per entitas: **Siswa** (NISN, nama, rombel, status, wali/phone; consent + enrollment hanya dengan izin masing-masing); **Guru** (NIP, nama, peran, jadwal aktif; enrollment hanya dengan `enrollment.manage`/`enrollment.view`); **Rombel** (nama, tingkat, wali, jumlah siswa); **Mapel** (kode, nama, guru pengampu); **Jadwal** (tampilan daftar: hari, JP, jam, kelas, mapel, guru, ruang). Kolom sensitif yang tidak diizinkan tidak dirender, bukan disamarkan; column chooser juga tidak menawarkannya.

Guru, rombel, dan mapel memakai card grid, bukan tabel. Jadwal default adalah papan mingguan 5 hari dengan filter kelas/guru dan toggle Papan/Daftar; kolom Jadwal di atas hanya untuk tampilan daftar. Slot bentrok guru atau rombel pada hari/JP yang sama ditandai amber dan tidak dapat disimpan.

- Sticky header + kolom identitas; density comfortable 56 px / compact 40 px (04 §4.1); column chooser + urutan kolom persisten per pengguna per entitas.
- Sort server-side; pagination server-side 50/100; virtualisasi hanya merender baris viewport + 10 buffer sehingga 2.500 baris tidak membekukan UI.
- Seleksi baris: checkbox + `Shift` untuk rentang; "pilih semua" hanya halaman aktif; bulk bar sticky muncul dengan jumlah + "Bersihkan".
- Inline edit hanya `users.full_name` dan `users.phone_wa`; `Enter` simpan, `Esc` batal, blur tidak menyimpan; optimistic + toast + **Undo 10 detik**; konflik 409 me-revert nilai dan memfokuskan field. Perubahan status aktif memakai aksi nonaktifkan yang berkonfirmasi dan beralasan.
- Hasil bulk diumumkan `aria-live="polite"`; bulk tidak punya undo otomatis (lihat konfirmasi).

| Bulk action | Aturan |
| :--- | :--- |
| Nonaktifkan | Hanya `master.manage`; `is_active=false` (bukan hapus); konfirmasi + alasan wajib; audit menyimpan perubahan dan alasan pada `audit_logs.before`/`audit_logs.after.reason`. |
| Tinjau potensi duplikat | Pilih tepat 2 baris; membuka state review di T4; tidak ada mutasi sampai kandidat dinonaktifkan. |
| Assign rombel | pilih `classrooms` tahun ajaran aktif; hanya baris siswa; konflik rombel ditolak sebelum commit. |
| Ekspor | XLSX sesuai kolom view; job async + unduh saat siap. |
| Enrollment | hanya `enrollment.manage`; membuka T5 dengan daftar id; baris tanpa consent aktif diblokir dan dihitung di ringkasan. |

Bulk action hanya boleh muncul bila permission-nya ada; `enrollment` tanpa `enrollment.manage` tidak dirender.

#### F. Drawer Detail

Header: foto (`users.photo_path`), nama, NISN/NIP, status aktif, chip peran. Tab dan sumber data:

| Tab | Isi | Sumber 03 | Terlihat untuk |
| :--- | :--- | :--- | :--- |
| Profil | identitas, kontak, status, peran, foto | `users`, `user_roles`, `student_profiles` | semua `master.view` |
| Relasi | rombel, wali, jadwal (guru) | `classrooms`, `student_guardians`, `subject_schedules` | semua `master.view` |
| Kehadiran | ringkas 30 hari; siswa `attendance_days`, guru `teaching_sessions` | `attendance_days`, `teaching_sessions` | semua `master.view` |
| Consent | status per tipe dan riwayat consent | `consents` | `consent.manage` / `consent.view` |
| Biometrik & enrollment | embedding aktif, `model_version`, enrollment terakhir | `face_embeddings` | `enrollment.manage` / `enrollment.view` |
| Audit | 20 log terakhir entitas + tautan T9 | `audit_logs` | `audit.view` |

Tab Consent dan Biometrik & enrollment dirender terpisah dan hanya jika izinnya ada. `master.view` tanpa `consent.*` tidak melihat status consent; tanpa `enrollment.*` tidak melihat enrollment, embedding, atau `model_version`. Aksi cabut consent hanya `consent.manage`; aksi enrollment hanya `enrollment.manage`.

Mode edit memakai **dirty guard**: menutup drawer, `Esc`, atau navigasi saat ada perubahan memunculkan dialog "Buang perubahan?". Aksi destruktif (nonaktifkan, cabut consent) memerlukan konfirmasi + alasan dan tercatat di `audit_logs`. Fokus masuk ke heading drawer, terperangkap di dalam, dan kembali ke baris pemicu saat ditutup.

#### G. Import Wizard 4 Langkah

Route `/app/master/impor` (12 §2) menjalankan alur kanonik **T3** dengan konteks entitas dari T4; bukan modal dan bukan layar baru. Aksi impor memakai permission `master.import` (03 §2.1) dan endpoint `POST /api/v1/imports` (12 §3).

| Langkah | Isi | Gate |
| :--- | :--- | :--- |
| 1 Upload | dropzone `.xlsx/.csv`, unduh template, pilih entitas | file terbaca |
| 2 Map kolom | auto-map header, kolom wajib (identitas, nama, peran/rombel), preview 10 baris | semua kolom wajib terpetakan |
| 3 Validasi | error/warning per baris, kebijakan duplikat `skip`/`update`/`review`, unduh baris gagal, ringkasan | 0 error |
| 4 Impor | job progres N/M + ringkasan hasil per status | selesai |

Aturan mengikat:
- Target **2.500 baris ≤ 5 menit** (AC-02.2); progres terlihat ≤ 1 detik setelah mulai.
- **Tidak ada partial import:** baris valid di-commit dalam satu transaksi; kegagalan commit → rollback seluruh batch. Baris yang dilewati kebijakan dihitung "dilewati", bukan "gagal".
- Job tetap berjalan saat pengguna berpindah halaman; banner progres muncul di T4 saat kembali.
- `review` hanya untuk potensi duplikat non-identitas: baris tetap diimpor dan muncul sebagai kandidat di review T4; tidak ada merge. Duplikat `identity_number` persis wajib `skip` atau `update`.
- `update` menimpa field baris yang cocok `identity_number`; `skip` membiarkan data lama.

#### H. Duplicate Review (Potensi Duplikat)

State `review=duplikat&ids=<uuid>,<uuid>` di dalam T4, bukan route baru. Dibuka dari chip "Potensi duplikat" atau pilihan tepat 2 baris lalu aksi "Tinjau potensi duplikat". Back/close mengembalikan filter dan halaman.

- `users.identity_number` UNIQUE menolak NISN/NIP persis ganda. Review ini hanya untuk kandidat dari kemiripan nama atau `phone_wa`/wali (`student_guardians`) dengan `identity_number` berbeda. Kemiripan bukan bukti duplikat.
- Dua kartu side-by-side: foto, nama, NISN/NIP, peran, status, rombel/wali, dan jumlah relasi. Consent hanya tampil dengan `consent.manage`/`consent.view`; enrollment hanya dengan `enrollment.manage`/`enrollment.view`; tanpa izin, field dihilangkan dari kedua kartu. Field yang berbeda ditandai. "Buka record" membuka drawer masing-masing.
- Tidak ada merge, master choice, relation transfer, FK migration, atau hard delete. Relasi dan riwayat tetap pada record asal; tidak ada baris, consent, embedding, presensi, atau wali yang dipindahkan.
- Aksi "Nonaktifkan kandidat" hanya untuk satu record: alasan wajib 10–200 karakter, konfirmasi mengetik `NONAKTIFKAN`, `users.is_active=false`, sesi/token dicabut, perubahan + alasan disimpan di `audit_logs.before`/`audit_logs.after.reason`.
- `skip` dan `update` adalah kebijakan impor; review T4 tidak memindahkan relasi atau menggabungkan record. Review hanya membandingkan kandidat dan, bila dikonfirmasi, menonaktifkan satu record dengan alasan dan audit.
- Record nonaktif tetap ada dan dapat difilter sebagai nonaktif; tidak ada undo otomatis.
- "Bukan duplikat" hanya menutup review tanpa mutasi. Tidak ada tabel dismissal baru; kandidat dapat muncul lagi pada perhitungan berikutnya.
- Setelah deaktivasi, hitung ulang chip, tutup review, dan kembalikan fokus ke baris. `master.view` dapat melihat review, tetapi aksi nonaktifkan disembunyikan.
- Jangan menawarkan tombol Merge, gabung, pindahkan relasi, atau hapus permanen di state ini.

#### I. Bulk Promote (Kenaikan Kelas)

Route `/app/master/promosi` (12 §2, AC-02.3), hanya untuk `master.import`/`master.manage`; endpoint `POST /api/v1/promotions` (12 §3):
1. Pilih tahun ajaran asal dan tujuan (tahun tujuan harus ada di `academic_years`).
2. Petakan setiap `classrooms` asal ke rombel tujuan (buat baru atau pilih yang ada); preview jumlah siswa per rombel.
3. Daftar konflik: siswa tanpa rombel, siswa nonaktif, nama rombel tujuan duplikat, rombel tujuan belum dibuat.
4. Commit dalam satu transaksi: buat `classrooms` tujuan, perbarui `student_profiles.classroom_id`; riwayat lama tetap menunjuk classroom lama.

Tidak ada undo otomatis karena perubahan menyentuh ribuan baris dan tidak ada snapshot mapping; unduh mapping sebelum commit untuk pemulihan manual. Semua perubahan tercatat di `audit_logs`.

#### J. State, Permission, dan Read-Only

| State | Tampilan | Aksi |
| :--- | :--- | :--- |
| Loading | skeleton 8 baris; toolbar/filter tetap aktif | filter tetap bisa diubah |
| Empty (pertama) | header tabel + CTA "Impor Dapodik" (utama) dan "Tambah manual" | impor/tambah sesuai permission |
| No-result | sebut query + filter aktif + "Hapus filter" | tanpa CTA impor |
| Saving | state simpan halus di sel/baris; baris tidak dapat dipilih ulang | batal tidak tersedia setelah commit |
| Konflik NISN/NIP | error field + tautan "Buka data yang sudah ada" | perbaiki nilai |
| Read-only (`master.view`) | badge "Hanya lihat" di header dan drawer; aksi tulis disembunyikan | filter dan buka detail; ekspor hanya dengan `report.export` |
| Lisensi read-only | banner merah mode baca (02 §0); workspace tetap dapat dibaca/diekspor | tanpa tulis |
| Error/offline | kartu inline + kode request + "Coba lagi"; filter tidak hilang | muat ulang |
| Data tertunda | badge "Data tertunda > 15 dtk" + muat ulang; angka lama bukan final | muat ulang |

Permission-aware: sembunyikan aksi yang tidak diizinkan (bukan sekadar disabled); disabled hanya untuk aksi yang bisa diperbaiki pengguna (mis. enrollment tanpa consent) dengan tooltip alasan. Badge read-only wajib terlihat tanpa hover.

#### K. Keyboard

| Tombol | Aksi |
| :--- | :--- |
| `/` | fokus pencarian |
| `Cmd/Ctrl+K` | command palette |
| `N` | tambah entitas aktif |
| `E` | edit baris fokus / masuk mode edit drawer |
| `↑` `↓` | pindah fokus antar baris |
| `Space` | pilih/batal pilih baris fokus |
| `Cmd/Ctrl+Enter` | simpan perubahan drawer |
| `Enter` (sel) | simpan inline edit |
| `Esc` | prioritas: batal inline edit → tutup drawer → bersihkan pencarian |
| `?` | daftar pintasan |

Pintasan huruf tidak aktif saat fokus berada di input, textarea, atau editor sel.

#### L. Mobile < 1024 px

- Rail menjadi dropdown entitas di header (label + jumlah); tetap menyimpan konteks filter di URL.
- Tabel menjadi **card list**: nama, NISN/NIP, rombel, pill status; badge consent/enrollment hanya muncul dengan izin masing-masing; tap membuka drawer full-screen.
- Jadwal default **Daftar** di <760 px; papan mingguan tetap tersedia lewat toggle dan dapat digeser horizontal.
- Filter menjadi bottom sheet dengan "Terapkan" + "Reset"; chip filter horizontal-scroll.
- FAB "Tambah" 56 px; bulk bar menjadi "N dipilih" yang membuka sheet aksi.
- Drawer full-screen dengan tombol kembali; posisi scroll daftar dipertahankan; tanpa scroll horizontal.

#### M. Microcopy dan Aksesibilitas

| Konteks | Teks |
| :--- | :--- |
| Empty | "Belum ada data siswa. Impor dari Dapodik atau tambah satu siswa." |
| No-result | "Tidak ada siswa yang cocok dengan “budi” dan filter Tanpa rombel." + "Hapus filter" |
| Simpan sukses | "Nama disimpan." + "Urungkan (10 dtk)" |
| Simpan gagal | "NISN sudah dipakai Ana Putri. Buka datanya?" |
| Bulk | "12 siswa dinonaktifkan." |
| Impor siap | "2.480 baris siap diimpor. 20 baris perlu diperbaiki." |
| Impor berjalan | "Impor berjalan: 1.240/2.500 baris." |
| Potensi duplikat | "Kandidat ini belum tentu duplikat. Bandingkan identitas, wali, dan riwayat sebelum menonaktifkan." |
| Nonaktifkan duplikat | "Ketik NONAKTIFKAN untuk menonaktifkan kandidat. Riwayat tetap pada record asli." |
| Bukan duplikat | "Review ditutup tanpa perubahan. Kandidat dapat muncul lagi pada pemeriksaan berikutnya." |
| Promote | "60 rombel dipetakan. 12 siswa tanpa rombel akan dilewati." |
| Read-only | "Anda hanya dapat melihat data ini." |

- Simpan, undo, hasil bulk, dan progres impor diumumkan `aria-live="polite"`; error memakai `assertive`.
- Drawer: `role="dialog"`, `aria-modal="true"`, label dari nama baris, focus trap, `Esc`, dan pengembalian fokus.
- Status selalu ikon + teks; baris terpilih memakai checkbox + penanda, bukan warna saja.
- Focus ring 2 px; target sentuh ≥ 48 px desktop dan mobile; density compact tidak mengecilkan area klik.
- `prefers-reduced-motion` menonaktifkan slide drawer; hasil tetap terlihat.

---

### 3.3 Desktop Kepala Sekolah

| ID | Layar & tujuan | Layout / komponen | Data & aksi | State wajib |
| :--- | :--- | :--- | :--- | :--- |
| P1 | **Executive dashboard.** Evaluasi kedisiplinan dalam 5 detik. | Hero sapaan + 3 KPI 64px (Hadir, Terlambat, Alpha), dot-matrix 30 hari, segmented siswa vs guru, live gate, daftar guru belum mengisi jurnal, filter tanggal/tingkat. | Data: `attendance_days`, tren, status jurnal. Aksi: filter, drill-down, cetak laporan. | loading skeleton, data tertunda, hari libur, error, akses ditolak |
| P2 | **Persetujuan & QR verifikasi.** Menyetujui surat/dispensasi dari HP. | Inbox pending, detail dengan preview PDF, catatan, tombol Setujui/Tolak, hasil terbit dengan QR verifikasi 22×22 mm. Mobile-first. | Data: `document_requests`, lampiran, riwayat. Aksi: setujui, tolak (catatan wajib), unduh PDF mengikuti `document.decide`/`document.view` (03 §2.1); keputusan memakai `POST /api/v1/documents/{id}/decide` (03 §4.2), sedangkan daftar/riwayat dokumen memakai `GET /api/v1/documents` (12 §3). Persetujuan izin ada di W1 (`leave.approve`). **Bukan TTE legal.** | pending, memuat lampiran, lampiran rusak, approving, disetujui, ditolak, kedaluwarsa |

---

### 3.4 Guru Piket, BK, Wali Kelas

| ID | Layar & tujuan | Layout / komponen | Data & aksi | State wajib |
| :--- | :--- | :--- | :--- | :--- |
| G1 | **Monitor gerbang & keterlambatan.** | Live feed 5 event terakhir, hitungan per status, daftar terlambat dengan tombol "Catat alasan", filter kelas/waktu, badge data tertunda. | Data: `gate_events`, `attendance_days`, siswa/kelas, `late_reason`. Aksi: catat alasan (5–120 karakter) dan tandai ditindak (`late_handled_at`/`late_handled_by`) mengikuti izin koreksi hari ini (`attendance.correct.today`, 03 §2.1); `gate.monitor` saja bersifat read-only, termasuk `satpam`. Endpoint feed/alasan/tindak lanjut: `GET /api/v1/gate/feed`, `POST /api/v1/gate/reasons`, `PATCH /api/v1/attendance/{id}/late-followup` (12 §3). | loading, empty, data tertunda, offline, alasan tersimpan, gagal simpan, read-only |
| G2 | **Terbitkan Gate Pass.** | Pencarian siswa, alasan, valid until (default akhir jam sekolah), preview slip 80mm, daftar pass aktif. | Data: siswa, `gate_passes`, `gate_pass_logs`. Aksi: terbitkan, cetak/unduh, cabut, tandai kembali. | form, validasi waktu, tercetak, aktif, kedaluwarsa, dicabut, gagal |
| G3 | **Koreksi presensi & review konflik.** | Tabel event/status dengan filter tanggal; drawer koreksi: status baru, alasan wajib, lampiran, preview dampak (JP + notifikasi); antrean `PROVISIONAL`/`CONFLICT`. | Data: `attendance_days`, `gate_events`, `leave_requests`, `attendance_corrections`, audit. Aksi: terima/koreksi/tolak, kirim notifikasi; >7 hari hanya `kepala_sekolah`. | kosong, konflik clock skew, correcting, tersimpan, ditolak (peran), audit terlihat |
| B1 | **Radar kedisiplinan & SP.** | Filter ambang poin/alpha, daftar siswa berisiko, timeline bukti (gerbang, JP, gate pass), ledger poin, preview SP1–3, catatan kasus. | Data: `violations`, `attendance_days`, `lesson_attendances`, `gate_passes`, `leave_requests`. Aksi: buka kasus, tambah catatan, pilih level SP, terbitkan PDF, tandai selesai. | loading, empty, ambang tercapai, bukti tidak lengkap, generating PDF, terbit, gagal |
| W1 | **Persetujuan izin.** | Daftar pending, preview lampiran, detail tanggal/jenis, tombol Setujui/Tolak, peringatan dampak "mengubah seluruh JP pada tanggal terkait". | Data: `leave_requests` + lampiran + siswa. Aksi: setujui/tolak (catatan wajib saat tolak), bulk hanya item identik. | pending, preview gagal, approving, disetujui, ditolak, konflik tanggal |
| W2 | **Perwalian & rekap.** | Roster kelas, alert alpha 2 hari berturut, ringkasan semester, tombol ekspor, detail siswa. | Data: roster, presensi, poin, rekap. Aksi: buka detail, ekspor, tindak lanjut ke BK. Mode **school-wide read-only** untuk `kepala_sekolah` dan `guru_bk` (D-05): data seluruh rombel, tanpa aksi tulis/tindak lanjut; scope baris ditegakkan server. Ekspor hanya muncul dengan `report.export` (`kepala_sekolah`). | loading, empty kelas, alert aktif, ekspor berjalan, gagal, read-only school-wide |

---

### 3.5 Mobile Guru

| ID | Layar & tujuan | Layout / komponen | Data & aksi | State wajib |
| :--- | :--- | :--- | :--- | :--- |
| M1 | **Jadwal hari ini & buka sesi.** | Kartu JP: jam, kelas, mapel, status sesi; tombol "Buka Sesi"; check-in diri via wajah/QR; badge Inval. | Data: `subject_schedules`, `teaching_sessions`, `schedule_substitutions`. Aksi: buka sesi, lihat detail. | kosong (tidak ada JP), belum waktunya, siap dibuka, sudah dibuka, selesai, inval, offline |
| M2 | **Presensi kelas.** | Header kelas/JP, pencarian, grid foto siswa, status per siswa, "Semua Hadir", scan QR, banner `BOLOS_JP`, simpan. | Data: roster + status gerbang + gate pass aktif. Aksi: ubah status (Hadir, Sakit, Izin, Alpha, Dispensasi), submit. Aksi “Laporkan ke Piket/BK” **tidak dirender** sampai kontrak follow-up ditetapkan (D-06); `bolos.followup` tetap di B1. | loading, belum disimpan, saving, tersimpan, konflik sesi ditutup, offline (simpan/submit dinonaktifkan; peringatan belum tersimpan), error |
| M3 | **Tutup sesi & jurnal.** | Ringkasan hadir/sakit/izin/alpha, textarea jurnal (wajib), tombol tutup, konfirmasi. | Data: rekap sesi. Aksi: isi jurnal (10–1000 karakter), tutup sesi, unduh rekap. | validasi jurnal kosong, saving, tertutup, gagal, sesi sudah tertutup |

---

### 3.6 Mobile Siswa

| ID | Layar & tujuan | Layout / komponen | Data & aksi | State wajib |
| :--- | :--- | :--- | :--- | :--- |
| S1 | **Kartu pelajar digital.** | Kartu identitas: foto, nama, NISN, kelas; QR 240px; countdown ring 10 detik; peringatan "jangan screenshot"; tombol perbesar. | Data: TOTP aktif (step 10 detik) yang **diterbitkan server**; klien tidak menerima secret. Aksi: tampilkan QR, rotasi otomatis, perbesar. | belum diaktifkan, aktif, ≤3 detik (amber), kedaluwarsa/rotasi, offline (QR tidak dapat diverifikasi), akun nonaktif |
| S2 | **Absen GPS (post-GA; opsional, di luar v1.0 GA).** | Status izin lokasi, akurasi, jarak ke titik sekolah, tombol "Absen Sekarang", peringatan mock location. | Data: geofence sekolah, posisi perangkat. Aksi: minta izin, absen, coba lagi. Tidak ada antrean lokal: saat offline aksi dinonaktifkan. | izin ditolak, mencari lokasi, di luar radius, akurasi rendah, mock terdeteksi, sukses, offline (tanpa antrean/cache) |
| S3 | **Ajukan izin/sakit.** | Jenis (Sakit/Izin/Dispensasi), rentang tanggal, keterangan, unggah 1 file (JPG/PNG/PDF ≤ 5 MB), kirim. | Data: pengajuan + lampiran. Aksi: kirim, lihat status. | form, file terlalu besar/tipe salah, submitting, terkirim, gagal, overlap |
| S4 | **Riwayat & poin.** | Timeline harian (status gerbang, JP, pulang), saldo poin, gate pass aktif. | Data: presensi, poin, gate pass. Aksi: buka detail hari, lihat pass. | loading, empty, error, offline (butuh koneksi; tidak ada cache lokal) |

**GPS di luar v1.0 GA:** S2 dan fitur GPS (`gps.attend`, `gps.manage`, `gps.view`) bersifat opsional dan **tidak** termasuk v1.0 GA (09 §3; 00 SPEC-08). S2 tidak memiliki antrean offline dan tidak menyimpan lokasi atau presensi di cache; jangan mendaftarkan route GA untuk GPS sampai PO mengubah scope.

---

### 3.7 Portal Magic Link Orang Tua (tanpa login)

| ID | Layar & tujuan | Layout / komponen | Data & aksi | State wajib |
| :--- | :--- | :--- | :--- | :--- |
| O1 | **Bukti kehadiran anak.** | Header sekolah, kartu anak (nama, kelas), foto timestamp, jam, status, tombol "Ajukan Izin/Sakit", tautan "Kalender sekolah" ke `/app/calendar` (baca-saja, sesi anak), riwayat 7 hari. | Data: token → satu siswa + `gate_events` + foto. Aksi: lihat bukti, buka form izin, buka kalender baca-saja. | memuat, valid, token kedaluwarsa, token tidak valid, data belum ada, foto gagal dimuat |
| O2 | **Ajukan izin/sakit.** | Form sama dengan S3, konteks anak terkunci, konfirmasi pengiriman. | Data: `leave_requests` via token. Aksi: kirim, lihat status. | form, submitting, terkirim, gagal, duplikat tanggal |
| O3 | **Token kedaluwarsa/tidak valid.** | Pesan jelas, langkah minta tautan baru ke sekolah, nomor kontak TU. Tanpa data anak. | Data: status token. Aksi: hubungi sekolah, tutup. | expired, invalid, revoked |
| O4 | **Consent & privasi.** | Ringkasan consent aktif (biometrik, WA, foto), tombol beri/cabut, penjelasan retensi, tautan kebijakan, permintaan ekspor/hapus data. | Data: `consents`, status enrollment, kebijakan retensi. Aksi: beri/cabut consent, ajukan ekspor (dicatat + diproses) / hapus (hanya dicatat; tanpa penghapusan sampai keputusan legal). | aktif, dicabut, menunggu verifikasi, permintaan terkirim, gagal, read-only |

**Aturan privasi:** token membuka data **satu anak**; tidak ada daftar anak lain; tanpa login; tautan berlaku **24 jam** sekali pakai dan sesi hasil pertukaran terikat satu anak (03 §2.2); halaman invalid tidak membocorkan nama/kelas. Route `/portal/masuk` + `/portal/*` dan endpoint `POST /api/v1/portal/session` disetujui di 12 §2–§3.

---

### 3.8 Lintas Role

| ID | Layar & tujuan | Layout / komponen | Data & aksi | State wajib |
| :--- | :--- | :--- | :--- | :--- |
| X1 | **Error & status sistem.** | Halaman penuh: kode, penjelasan, satu aksi. Varian 403, 404, 500, offline, maintenance, lisensi read-only. | Data: status sesi/sistem. Aksi: kembali, muat ulang, hubungi TU. | masing-masing varian; tidak menampilkan stack trace |

---

### 3.9 PWA Shell (lintas layar, bukan layar ke-40)

PWA adalah perilaku shell global, bukan layar baru. Tidak ada ID layar tambahan; 39 layar, 20 user story, dan 10 peran tetap. Pola lengkap ada di **04 §11**.

| State | Tampilan | Aksi |
| :--- | :--- | :--- |
| Installable | Kartu "Pasang aplikasi" satu kali atau item menu profil, setelah login | Pasang, nanti |
| Installed / standalone | Affordance install disembunyikan; safe-area dihormati | Bekerja seperti biasa |
| Update ready | Banner non-blocking "Versi baru tersedia"; tidak auto-reload saat form kotor | Muat ulang, tunda |
| Offline shell | Banner "Koneksi terputus. Data kehadiran memerlukan koneksi."; tanpa data dari cache | Coba lagi saat online |
| Unsupported | Bantuan peramban atau petunjuk iOS | Buka bantuan |
| Install dismissed | Tidak muncul lagi selama 30 hari | Buka menu profil bila ingin |

- Affordance hanya di app shell setelah login; tidak di T1 login, kiosk, atau portal Magic Link.
- Cache hanya aset statis dan halaman offline generik. Tidak ada API, Inertia JSON, HTML terautentikasi, siswa, presensi, foto, capture, QR, atau token. Daftar/angka tidak ditampilkan dari cache.
- PWA tidak memiliki queue offline; aksi tulis dinonaktifkan dan draft formulir tidak di-queue/disimpan. Antrean offline hanya milik kiosk.
- Presensi guru (M2, `session.attend`) dan jurnal **network-only**. Saat offline, tombol simpan/submit dinonaktifkan dan banner "Belum tersimpan. Koneksi diperlukan." tampil; tidak ada tulisan ke `localStorage`, IndexedDB, atau store lokal lain. Nilai volatil boleh tetap di memori selama halaman yang sama terbuka; reload atau pindah halaman membuangnya tanpa peringatan pemulihan.
- IndexedDB hanya untuk antrean event kiosk (02/04/10); tidak dipakai oleh PWA guru, TU, siswa, atau orang tua.
- iOS memakai Add to Home Screen manual; web push/background tidak dijanjikan. Notifikasi tetap WhatsApp.
- Logout menghapus cache PWA; versi aplikasi dari `GET /health` terlihat di T9.

### 3.10 Template Cetak Kanonik (PRINT-01)

Lima template, bukan layar baru. Semua memakai identitas sekolah dari `school_settings`, warna aksen, dan footer versi aplikasi. Tidak ada PII di QR.

| # | Template | Ukuran | Sumber data | Field wajib | Permission | Aturan |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Gate Pass | 80 mm | `gate_passes`, `users` | nama, kelas, alasan, `valid_from`, `valid_until`, checkpoint, token QR | `gatepass.issue`/`gatepass.validate` | QR hanya berisi token pass; sekali pakai per checkpoint; cetak ulang sama |
| 2 | Surat tugas/dispensasi | A4 | `document_requests` | nomor, jenis, pemohon, subjek, isi, tanggal, pejabat, kode `DOC-...`, QR | `document.view` (unduh); terbit setelah `document.decide` | menyatakan “diverifikasi internal”, bukan TTE legal |
| 3 | SP 1–3 | A4 | `warning_letters`, `violations` | nama, kelas, level, poin, ringkasan bukti, penerbit, tanggal, kode `SP-...`, QR | `sp.issue`/`document.view` | tidak memuat data siswa lain; cetak ulang kode sama |
| 4 | Laporan/rekap | A4 | `attendance_days`/`lesson_attendances` | periode, rombel/tingkat, kolom S/I/A, total, kepala sekolah | `report.export` | hanya kolom yang diizinkan; filter tercetak |
| 5 | Kartu pelajar | CR80 | `users`, `student_profiles` | foto, nama, NISN, kelas, QR kartu (bukan secret) | `student.card`/`master.view` | QR kartu bukan TOTP; TOTP tetap S1 server-issued |

Aturan cetak: margin aman, tidak terpotong; A4/80mm/CR80 diuji; cetak ulang identik; `/verify/{code}` hanya status/keaslian + kelas dokumen; warna aksen konsisten; hasil cetak tidak menyimpan token mentah di URL.

---

## 4. Kontrak Data UI

Penamaan final endpoint dipegang Tech Lead; bentuk data di bawah adalah kebutuhan desain. Kontrak HTTP lengkap ada di 03 §4 dan 12 §3. Nama event/aksi di tabel adalah kontrak UI; pemetaan URL mengikuti 12 §3.

### 4.1 Kiosk

| Event | Payload minimum | Respons yang dipakai UI |
| :--- | :--- | :--- |
| `verify-face` | `face_crop` (JPEG 256×256, ≤ 40 KB), `direction` IN/OUT, `client_event_id`, `client_timestamp`, `gate_pass_token?` | `decision` MATCH/NO_MATCH/AMBIGUOUS/SPOOF_SUSPECT/DUPLICATE, `processing_ms`, `user{id,name,classroom,photo}`, `attendance{status,recorded_at}`, `match{similarity,margin,threshold}`, `tts_message` |
| `verify-qr` | `qr_payload` (`v1:<user_uuid>:<otp>:<step>`), `direction`, `client_event_id` | Sama + `error_code` (EXPIRED, REPLAY, INVALID) |
| `sync-batch` | `events[]` (FACE saja): `client_event_id`, `direction`, `client_timestamp`, `face_crop_base64`, `gate_pass_token?` | Per item: `client_event_id`, `result` ACCEPTED/DUPLICATE/CONFLICT, `reason`, `attendance_status` |
| `gatepass-validate` | `token`, `checkpoint` OUT/RETURN | `student`, `pass{reason,valid_until}`, `result` VALID/EXPIRED/USED/UNKNOWN |

**Header kiosk:** `Authorization: Bearer <device_token>`, `X-Device-Id`, `X-Timestamp`, `X-Signature` (HMAC-SHA256).

### 4.2 Form & Aksi

| Event | Payload minimum | Catatan UI |
| :--- | :--- | :--- |
| `leave.submit` | `leave_type`, `start_date`, `end_date`, `note`, `attachment`, `student_id` (dari token) | 1 lampiran; validasi tipe/ukuran di klien |
| `leave.decide` | `id`, `decision` APPROVE/REJECT, `note` | Catatan wajib saat REJECT |
| `session.open` | `schedule_id`, `session_date`, `method` FACE/QR | Server memvalidasi roster/inval |
| `session.attend` | `session_id`, `entries[{student_id,status}]`, `final` | Network-only; saat offline simpan/submit dinonaktifkan, nilai in-memory hilang saat reload |
| `session.close` | `session_id`, `journal` | Jurnal wajib, 10–1000 karakter |
| `gatepass.issue` | `student_id`, `reason`, `valid_until` | Valid until ≤ akhir hari |
| `enrollment.batch` | `mode` FOLDER/CAMERA, `files[]` | Hasil per file + `quality_score`; consent wajib |
| `calendar.override` | `dates[]`, `type`, `windows{gate_open,late_after,dismissal}`, `note` | Konflik dengan roster ditampilkan sebelum simpan |
| `inval.assign` | `date`, `schedule_id`, `substitute_id` | Cek konflik jadwal pengganti |
| `report.export` | `period`, `classroom_id` (opsional), `format` XLSX | Job async + unduhan |
| `attendance.correct` | `target_type`, `target_id`, `new_value`, `reason`, `attachment?` | >7 hari hanya `kepala_sekolah`; audit wajib |
| `consent.set` | `type` BIOMETRIC/WA_NOTIFICATION/PHOTO_CAPTURE, `action` GRANT/REVOKE | Cabut biometrik menghapus embedding |
| `document.decide` | `id`, `decision`, `note` | Menghasilkan QR verifikasi internal |

### 4.3 Pemenuhan Data terhadap Skema 03 v1.1

Semua kebutuhan **data** desain sudah tercakup. Tidak ada tabel/field baru di luar 03; route/endpoint ada di 12:

| Kebutuhan | Layar | Sumber di 03 |
| :--- | :--- | :--- |
| Foto siswa (kartu, grid, kiosk) | K3, K4, M2, S1 | `users.photo_path` |
| Alasan keterlambatan | G1 | `attendance_days.late_reason`, `late_reason_by` |
| Kalender & override | T6 | `academic_calendar` |
| Guru pengganti (inval) | T7, M1 | `schedule_substitutions` |
| Ledger poin | B1 | `violations`, `violation_types` |
| Riwayat keputusan izin | W1 | `leave_requests.decided_at`, `decision_note` |
| Surat tugas/dispensasi | P2 | `document_requests` |
| Riwayat validasi gate pass | K9, G2 | `gate_pass_logs` |
| Registry & status kiosk | K1, K8, T10 | `devices` |
| Status pengiriman WhatsApp | O1, T10 | `notifications_outbox` |
| Magic link per anak | O1 | `magic_link_tokens.student_id` |
| Consent & retensi | O4, T5 | `consents`, kebijakan retensi 02 §0 |
| Audit koreksi | G3 | `attendance_corrections`, `audit_logs` |
| Progres/error impor | T3/T4 | `import_batches` |
| Review enrollment | T5 | `enrollment_reviews`, `face_embeddings` |
| Permintaan ekspor/hapus | O4 | `data_subject_requests`, `consents` |
| Tindak lanjut keterlambatan | G1 | `attendance_days.late_handled_at/by` |
| Percobaan scan ditolak | K5 | `gate_scan_attempts` |

---

## 5. Traceability User Story → Layar

| US | Fitur | Layar |
| :--- | :--- | :--- |
| US-01 | Setup wizard & white-label | T2 |
| US-02 | Impor Dapodik & kenaikan kelas | T3, T4 |
| US-03 | Batch face enrollment | T5 |
| US-04 | Lisensi fingerprint & backup | T1, T9 |
| US-05 | Executive dashboard | P1 |
| US-06 | Approval & verifikasi dokumen | P2 |
| US-07 | Verifikasi izin wali kelas | W1 |
| US-08 | Early warning & rekap | W2, T8 |
| US-09 | Buka sesi JP | M1 |
| US-10 | Deteksi bolos jam tengah | M2, B1 |
| US-11 | Kiosk face recognition | K1–K8 |
| US-12 | Gate Pass | G2, K9 |
| US-13 | Poin & SP | B1 |
| US-14 | Dynamic QR & GPS | S1; S2 (GPS post-GA, opsional) |
| US-15 | WA Magic Link | O1–O3 |
| US-16 | Kalender & shift jam | T6 |
| US-17 | Guru pengganti (Inval) | T7 |
| US-18 | Ekspor rekap e-Rapor | T8, W2 |
| US-19 | Koreksi presensi ber-audit | G3 |
| US-20 | Consent & hak subjek data | O4, T4, T5 |

Semua 20 user story memiliki layar. Tidak ada layar di luar 09.

---

## 6. Definisi Selesai Handoff

- [ ] 39 layar punya state lengkap; tidak ada "happy path only".
- [ ] Kiosk K1–K9 lulus uji antrean 40 siswa/menit, offline 10 transaksi, dan SLO 08 PERF-01.
- [ ] Kiosk K3/K4 tidak menampilkan NISN dan TTS tidak menyebut nama/kelas/NISN; antrean lokal maks. 500 event, `sync-batch` maks. 100 event dan ≤ 8 MB (03 §4.5).
- [ ] Semua form punya validasi klien + ringkasan error; aksi destruktif punya konfirmasi.
- [ ] Semua daftar punya empty, loading, error, dan no-result.
- [ ] Semua layar operasional punya perilaku offline; kiosk **tidak** melakukan pencocokan lokal.
- [ ] Dynamic QR menunjukkan countdown 10 detik; QR >12 detik ditolak.
- [ ] Magic Link 24 jam; halaman invalid tidak membocorkan data.
- [ ] `AMBIGUOUS`/`SPOOF_SUSPECT` tidak menampilkan nama kandidat di layar publik.
- [ ] Cetak 5 template lulus uji A4/80mm/CR80.
- [ ] Data Master (T4) menampilkan 2.500 siswa dengan tabel tervirtualisasi; scroll, sort, dan filter tidak membekukan UI di perangkat acuan.
- [ ] Impor 2.500 baris selesai ≤ 5 menit (AC-02.2); 50 baris error dapat diunduh dan diimpor ulang tanpa partial import.
- [ ] Bulk action (nonaktifkan, assign rombel) berkonfirmasi + beralasan dan tercatat di audit; inline edit punya undo 10 detik.
- [ ] Drawer dan keyboard lulus uji aksesibilitas: focus trap, pengembalian fokus, `aria-live`, `Esc`, navigasi baris panah, target sentuh.
- [ ] PWA shell lulus uji: install muncul sekali dan dapat ditutup, standalone, update menunggu saat form kotor, serta petunjuk Add to Home Screen iOS.
- [ ] Service worker PWA hanya menyimpan aset statis dan halaman offline; tidak ada API, data siswa, presensi, foto, token, atau QR di cache. Kiosk tetap memakai queue dan service worker terpisah.
- [ ] Kontras, fokus keyboard, dan target sentuh lulus 08 A11Y-01.
- [ ] Semua route layar terdaftar di 12 dan diimplementasikan sesuai permission 03; tidak ada route/endpoint karangan. Perilaku Magic Link (24 jam, sekali pakai, terikat satu anak) tetap mengikat.
- [ ] GPS/S2 tetap post-GA dan tidak diklaim dirilis; route-nya tidak didaftarkan sampai PO mengubah 09 §3.
- [ ] Tidak ada field/tabel di luar 03 v1.1; perubahan skema harus lewat ADR 02.

---

## 7. Status Blocker Kontrak FE (PLAT-00)

Route SPEC-02 sudah diterbitkan di **12**; keputusan D-02..D-06 ditutup PO pada 2026-12-03 (13 §4). Jumlah layar tetap 39.

| ID | Item | Status | Rujukan |
| :--- | :--- | :--- | :--- |
| BLK-FE-01 | Peta route/endpoint F-01..F-33 | **CLOSED** — 12 §2–§3 | 12; 13 SPEC-02 |
| BLK-FE-02 | Surface baca `calendar.view` | **CLOSED** — T6 `/app/calendar` read-only untuk semua pemegang izin | 13 D-02; 10 §3.2 |
| BLK-FE-03 | Titik mulai `document.request` | **CLOSED** untuk surface — T4 “Ajukan dokumen” → `/app/documents`; payload `POST` belum ditetapkan | 13 D-03; 12 §4.8 |
| BLK-FE-04 | `device.view` satpam / panel diagnostik | **CLOSED** — tanpa surface satpam (restricted) | 13 D-04; 12 §4.6 |
| BLK-FE-05 | DSR: skema/route/status | **CLOSED** untuk export + pencatatan; **BLOCKED-LEGAL** untuk hapus | 03 §2/§4.2; 13 D-01 |
| BLK-FE-06a | `profile.manage` | **CLOSED** — `/app/profile` drawer, bukan layar baru | 12 §2 |
| BLK-FE-06b | `session.journal` vs M3 owner | **CLOSED** — M3 = owner/substitute + permission | 12 §2 |
| BLK-FE-06c | M2 “Laporkan ke Piket/BK” | **CLOSED** — aksi disembunyikan; kontrak follow-up belum ada | 13 D-06; 10 §3.5 |
| BLK-FE-06d | `gate.monitor` nav G1 | **CLOSED** — G1 read-only untuk kepala/wali/BK/operator | 10 §2; 12 §2 |
| BLK-FE-06e | `earlywarning.view` kepala/BK | **CLOSED** — W2 school-wide read-only | 13 D-05; 10 §3.4 |
