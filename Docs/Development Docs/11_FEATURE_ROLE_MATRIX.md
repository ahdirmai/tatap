# 11. Feature & Role Matrix
**Proyek:** Smart School Gate & Academic Attendance System
**Versi Dokumen:** 1.1 · **Tanggal:** 2026-12-03 · **Status:** Baru — melengkapi 01, 03, 09, 10
**Tujuan:** Satu daftar fitur, peran yang boleh mengakses, dan traceability ke user story/layar/permission.

> Dokumen ini **tidak boleh** menyimpang dari:
> - **01** (user story & NFR) · **02 §0** (baseline) · **03 §2.1** (permission kanonik) · **09** (scope & fase) · **10** (layar).
> Jika ada konflik, 03 §2.1 menang untuk permission; 09 menang untuk scope.

---

## 1. Cara Membaca

### 1.1 Kode Akses

| Kode | Arti |
| :--- | :--- |
| **M** | Kelola: create/update/delete/konfigurasi |
| **E** | Eksekusi transaksi operasional |
| **A** | Approve / verifikasi / validasi |
| **R** | Baca / laporan (read-only) |
| **–** | Tidak ada akses |

Kombinasi (`M/E`, `A/E`, `R/E`) berarti peran memiliki lebih dari satu jenis akses. Akses **selalu** dibatasi scope data (§3).

### 1.2 Kode Peran

| Kode | Peran | Kode | Peran |
| :--- | :--- | :--- | :--- |
| **SA** | `super_admin` | **GP** | `guru_piket` |
| **OT** | `operator_tu` | **GB** | `guru_bk` |
| **KS** | `kepala_sekolah` | **SP** | `satpam` |
| **WK** | `wali_kelas` | **SW** | `siswa` |
| **GM** | `guru_mapel` | **OR** | `orang_tua` |

---

## 2. Ringkasan Peran

| Peran | Fokus utama | Layar (10) | Batasan data |
| :--- | :--- | :--- | :--- |
| `super_admin` | Dukungan vendor, lisensi, audit | T1, T9, T10 | Time-limited, tidak mengelola data harian |
| `operator_tu` | Setup, master data, enrollment, device, backup | T1–T10 | Seluruh sekolah (admin) |
| `kepala_sekolah` | Dashboard eksekutif, approval, koreksi historis, audit | P1–P2, G3, T9 | Seluruh sekolah (read/approve) |
| `wali_kelas` | Perwalian, izin, rekap, early warning | W1–W2, M1–M3 | Rombel perwalian + kelas yang diajar |
| `guru_mapel` | Sesi JP, presensi, jurnal | M1–M3 | Kelas/jadwal yang diajar |
| `guru_piket` | Gerbang, gate pass, koreksi harian, konflik | G1–G3, K9 | Seluruh sekolah (operasional gerbang) |
| `guru_bk` | Poin, SP, tindak lanjut bolos | B1 | Seluruh sekolah (disiplin) |
| `satpam` | Kiosk, validasi gate pass | K1–K9, G2 | Minimal: gerbang & pass |
| `siswa` | Kartu digital, GPS, izin, riwayat | S1–S4 | Diri sendiri |
| `orang_tua` | Magic link, izin, consent | O1–O4 | Satu anak per token |

**Aturan multi-role:** satu pengguna dapat memegang beberapa peran (`user_roles`); hak akses adalah **union** izin, tetapi scope data tetap berlaku. Contoh: wali kelas yang juga guru mapel memegang `wali_kelas` + `guru_mapel`.

---

## 3. Scope Data (Mengikat)

| Peran | Scope |
| :--- | :--- |
| `super_admin` | Hanya health, lisensi, backup, audit; akses dukungan maks. 4 jam + audit |
| `operator_tu` | Seluruh sekolah; tidak boleh approve izin/SP (pemisahan tugas) |
| `kepala_sekolah` | Seluruh sekolah; read/approve; koreksi > 7 hari |
| `wali_kelas` | Rombel perwalian + kelas yang diajar; tidak lintas rombel |
| `guru_mapel` | Kelas/jadwal yang diajar; tidak melihat poin/disiplin penuh |
| `guru_piket` | Gerbang, keterlambatan, gate pass, konflik offline; seluruh sekolah untuk operasional |
| `guru_bk` | Seluruh sekolah untuk disiplin/poin/SP; tidak mengelola master data |
| `satpam` | Hanya kiosk, gate pass, dan identitas yang diperlukan |
| `siswa` | Diri sendiri; tidak melihat data siswa lain |
| `orang_tua` | Satu anak per magic link; tidak melihat daftar siswa |

**Prinsip:** UI boleh menyembunyikan tombol, tetapi **server wajib menolak** akses di luar scope (policy + permission), bukan hanya menyembunyikan menu.

---

## 4. Matriks Fitur × Peran

### 4.1 Sistem & Fondasi

| ID | Fitur | SA | OT | KS | WK | GM | GP | GB | SP | SW | OR |
| :--- | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| F-01 | Setup wizard & white-label | – | M | – | – | – | – | – | – | – | – |
| F-02 | Impor Dapodik & batch promote | – | M | – | – | – | – | – | – | – | – |
| F-03 | Data Master workspace (siswa/guru/rombel/mapel/jadwal) | – | M | R | R | R | R | R | – | – | – |
| F-04 | Kalender akademik & shift jam | – | M | R | R | R | R | R | – | R | R |
| F-05 | Guru pengganti (inval) | – | M | R | R | R | M | – | – | – | – |
| F-06 | Device registry & pairing kiosk | R | M | R | – | – | R | – | R | – | – |
| F-07 | Lisensi, backup & restore | M | M | – | – | – | – | – | – | – | – |
| F-08 | Audit log & retensi | R | R | R | – | – | – | – | – | – | – |
| F-09 | Consent & hak subjek data | – | M | R | R | – | – | – | – | – | M |

### 4.2 Gerbang & Biometrik

| ID | Fitur | SA | OT | KS | WK | GM | GP | GB | SP | SW | OR |
| :--- | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| F-10 | Kiosk face recognition | – | M | – | – | – | E | – | E | – | – |
| F-11 | Dynamic QR gerbang | – | M | – | – | – | E | – | E | – | – |
| F-12 | Gate pass | – | R | R | R | – | M/A | R | A/E | R | – |
| F-13 | Monitor gerbang & keterlambatan | – | R | R | R | – | E | R | R | – | – |
| F-14 | Koreksi presensi & review konflik | – | R | M/A | M/E | – | M/E | R | – | – | – |
| F-15 | Batch face enrollment | – | M | R | R | – | – | – | – | – | – |

### 4.3 Akademik

| ID | Fitur | SA | OT | KS | WK | GM | GP | GB | SP | SW | OR |
| :--- | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| F-16 | Sesi JP & jurnal mengajar | – | R | R | E | M/E | E | – | – | – | – |
| F-17 | Presensi kelas (JP) | – | R | R | E | E | R | R | – | – | – |
| F-18 | Deteksi bolos jam tengah | – | R | R | R | R | E | E | – | – | – |
| F-19 | Perwalian & verifikasi izin | – | R | R | A | – | R | R | – | – | – |
| F-20 | Early warning & rekap | – | R | R | R/E | – | – | R | – | – | – |
| F-21 | Ekspor e-Rapor | – | E | E | E | – | – | – | – | – | – |

### 4.4 Disiplin, Dokumen, Siswa, Orang Tua, Dashboard

| ID | Fitur | SA | OT | KS | WK | GM | GP | GB | SP | SW | OR |
| :--- | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| F-22 | Poin pelanggaran & SP 1–3 | – | R | R | R | – | R | M/E | – | – | – |
| F-23 | Approval dokumen & QR verifikasi | – | E | A | E | E | E | E | – | – | – |
| F-24 | Kartu pelajar digital (TOTP) | – | – | – | – | – | E | – | E | E | – |
| F-25 | Absen GPS (opsional) | – | M | R | R | – | – | – | – | E | R |
| F-26 | Pengajuan izin/sakit | – | R | R | A | – | – | – | – | E | E |
| F-27 | Portal magic link & bukti kehadiran | – | – | – | – | – | – | – | – | – | R/E |
| F-28 | Riwayat & poin siswa | – | – | R | R | – | – | R | – | R | R |
| F-29 | Dashboard eksekutif | – | – | R | – | – | – | – | – | – | – |
| F-30 | Dashboard operasional TU | R | R | – | – | – | – | – | – | – | – |
| F-31 | Pengaturan & antrean notifikasi WA | – | M | – | – | – | – | – | – | – | – |
| F-32 | Autentikasi & profil sendiri | E | E | E | E | E | E | E | E | E | E |
| F-33 | Shell PWA & status offline; pemasangan untuk staf/siswa | E | E | E | E | E | E | E | E | E | E |

---

## 5. Detail Fitur (Traceability)

| ID | Fitur | US | Layar | Permission utama | Fase | Scope |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| F-01 | Setup wizard & white-label | US-01 | T2 | `school.settings` | F1 | IN |
| F-02 | Impor Dapodik & batch promote | US-02 | T3, T4 | `master.import` | F1 | IN |
| F-03 | Data Master workspace (search, saved views, data health, bulk, import, duplicate review; no merge) | US-02 | T4 | `master.manage`, `master.view` | F1 | IN |
| F-04 | Kalender akademik & shift jam | US-16 | T6 | `calendar.manage`, `calendar.view` | F2 | IN |
| F-05 | Guru pengganti (inval) | US-17 | T7 | `inval.manage`, `inval.view` | F2 | IN |
| F-06 | Device registry & pairing | Ops | T10, K1 | `device.manage`, `device.view` | F1 | IN |
| F-07 | Lisensi, backup & restore | US-04 | T1, T9 | `license.manage`, `backup.manage`, `support.access` | F1 | IN |
| F-08 | Audit log & retensi | US-19/20 | G3, T9 | `audit.view` | F1 | IN |
| F-09 | Consent & hak subjek data | US-20 | O4, T4, T5 | `consent.manage`, `consent.view` | F1 | IN |
| F-10 | Kiosk face recognition | US-11 | K1–K8 | `kiosk.configure`, `kiosk.operate` | F1 | IN |
| F-11 | Dynamic QR gerbang | US-11, US-14 | K6 | `kiosk.operate` | F1 | IN |
| F-12 | Gate pass | US-12 | G2, K9 | `gatepass.issue`, `gatepass.validate`, `gatepass.view` | F2 | IN |
| F-13 | Monitor gerbang & keterlambatan | US-11/12 | G1 | `gate.monitor` | F1 | IN |
| F-14 | Koreksi presensi & review konflik | US-19 | G3 | `attendance.correct.today`, `attendance.correct.history` | F1 | IN |
| F-15 | Batch face enrollment | US-03 | T5 | `enrollment.manage`, `enrollment.view` | F1 | IN |
| F-16 | Sesi JP & jurnal mengajar | US-09 | M1, M3 | `session.open`, `session.journal`, `session.view` | F2 | IN |
| F-17 | Presensi kelas (JP) | US-09/10 | M2 | `session.attend`, `attendance.view` | F2 | IN |
| F-18 | Deteksi bolos jam tengah | US-10 | M2, B1 | `bolos.followup`, `bolos.view` | F2 | IN |
| F-19 | Perwalian & verifikasi izin | US-07 | W1 | `leave.approve`, `leave.view` | F2 | IN |
| F-20 | Early warning & rekap | US-08 | W2 | `earlywarning.view`, `report.export` | F3 | IN |
| F-21 | Ekspor e-Rapor | US-18 | T8, W2 | `report.export` | F3 | IN |
| F-22 | Poin pelanggaran & SP 1–3 | US-13 | B1 | `violation.manage`, `violation.view`, `sp.issue` | F3 | IN |
| F-23 | Approval dokumen & QR verifikasi | US-06 | P2 | `document.request`, `document.decide`, `document.view` | F2 | IN |
| F-24 | Kartu pelajar digital (TOTP) | US-14 | S1 | `student.card`, `kiosk.operate` | F1 | IN |
| F-25 | Absen GPS | US-14 | S2 | `gps.attend`, `gps.manage`, `gps.view` | Post-GA | Post-GA (opsional; 09 §3) |
| F-26 | Pengajuan izin/sakit | US-07, US-15 | S3, O2 | `leave.submit` | F2 | IN |
| F-27 | Portal magic link & bukti kehadiran | US-15 | O1–O3 | `portal.view` | F3 | IN |
| F-28 | Riwayat & poin siswa | US-13/14 | S4 | `history.view` | F2 | IN |
| F-29 | Dashboard eksekutif | US-05 | P1 | `dashboard.executive` | F2 | IN |
| F-30 | Dashboard operasional TU | Ops | T10 | `dashboard.operational` | F1 | IN |
| F-31 | Pengaturan & antrean notifikasi WA (WAHA) | US-15 | T10, O1 | `notification.manage` | F3 | IN |
| F-32 | Autentikasi & profil sendiri | Ops | T1, X1 | `profile.manage` | F1 | IN |
| F-33 | Shell PWA & status offline; pemasangan staf/siswa | Ops | semua surface | `pwa.access` | F1 | IN |

**Fase:** F1 = fondasi, F2 = akademik/operasional, F3 = engagement & disiplin (lihat 09). **Scope:** seluruh fitur IN untuk v1.0 GA kecuali F-25 yang **post-GA** dan dapat dimatikan sekolah; route/permission GPS tidak didaftarkan sampai PO mengubah 09 §3.

> Satu fitur dapat memakai lebih dari satu permission. Matriks §4 menunjukkan **perilaku peran**; detail §5 mencantumkan permission utama. Jika sel matrix tidak dapat dipetakan ke permission di 03, permission harus ditambahkan ke 03 sebelum implementasi.

---

## 6. Aturan Akses Khusus

1. **Pemisahan tugas:** `operator_tu` tidak approve izin/SP; `kepala_sekolah` tidak mengelola master data; `guru_bk` tidak mengelola enrollment.
2. **Self-approval dilarang:** pemberi izin tidak boleh menjadi pemohon; approver tidak boleh menyetujui dokumennya sendiri.
3. **Approval dokumen:** hanya `kepala_sekolah`; `operator_tu`/guru hanya mengajukan.
4. **Koreksi:** hari yang sama oleh `wali_kelas`/`guru_piket`; > 7 hari hanya `kepala_sekolah`; semua koreksi ber-audit.
5. **Super admin:** akses dukungan time-limited (maks. 4 jam), disetujui operator, semua aksi diaudit; tidak boleh mengubah data harian.
6. **Satpam:** hanya kiosk, gate pass, dan identitas minimum; tidak boleh melihat nilai/poin/rekap.
7. **Orang tua:** satu token = satu anak; tidak ada daftar siswa; token 24 jam sekali pakai.
8. **Siswa:** hanya data diri; QR TOTP tidak boleh difoto/dibagikan.
9. **Guru:** hanya kelas/jadwal yang diajar; wali hanya rombel perwalian, kecuali multi-role menambah akses.
10. **Audit wajib** untuk: koreksi presensi, approval dokumen/izin, perubahan poin/SP, consent, lisensi, dan akses support.

---

## 7. Aturan Perubahan

- Fitur baru **wajib** menambah baris di §4/§5 + permission di 03 §2.1 + layar di 10 + test di 08.
- Perubahan peran/permission **wajib** memperbarui dokumen ini dan 03 secara bersamaan.
- Fitur di luar 09 **tidak boleh** masuk matriks ini tanpa persetujuan PO (change control 09 §4).
- Konflik antara UI dan server diselesaikan dengan **menolak akses** (fail-closed), bukan menampilkan tombol.
