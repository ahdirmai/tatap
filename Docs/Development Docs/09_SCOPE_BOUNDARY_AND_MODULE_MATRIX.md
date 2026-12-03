# 09. Product Scope Boundary & Module Decision Matrix
**Proyek:** Smart School Gate & Academic Attendance System (Single-Tenant On-Premise)
**Versi Dokumen:** 1.1 · **Tanggal:** 2026-12-03 · **Status:** Revised — menggantikan v1.0
**Prinsip:** *Maximizing the amount of work not done* — fokus pada kehadiran, keamanan gerbang, kedisiplinan, dan kepatuhan.

---

## 1. Filosofi Batasan Lingkup

Produk diposisikan sebagai **companion system** untuk Dapodik dan e-Rapor, bukan pengganti SIAKAD/LMS. v1.0 harus selesai cepat, legal, dan dapat dioperasikan sekolah tanpa tim IT tetap.

**Urutan prioritas:**
1. Gerbang & kehadiran yang andal (jalur uang).
2. Validasi akademik (JP, bolos, izin, inval).
3. Kedisiplinan & komunikasi orang tua.
4. Kepatuhan data & operasional.

---

## 2. Matriks Modul

> Tabel ini adalah keputusan lingkup tingkat **modul**. Daftar fitur rinci, peran, dan traceability ada di dokumen **11**.

**Legenda fase (usulan):** F1 = fondasi (auth/RBAC, master data, kiosk, lisensi, privasi); F2 = akademik (JP, bolos, gate pass, kalender, inval, jurnal); F3 = engagement & disiplin (WA/magic link, BK/SP, e-Rapor, GPS opsional).

| Modul / Fitur | Status | Kategori | Alasan | Fase |
| :--- | :--- | :--- | :--- | :--- |
| Data Master Workspace (search, saved views, data health, bulk, import, duplicate review) | **IN** | Core Master | Operator nyaman mengelola 2.500+ data; kandidat ganda ditinjau manual | F1 |
| Manajemen Rombel & Tahun Ajaran | **IN** | Core Master | Prasyarat JP, perwalian, promote | F1 |
| Mata Pelajaran & Roster | **IN** | Core Academic | Validasi sesi JP & bolos | F1 |
| Kalender Akademik & Shift Jam | **IN** | Core Operational | Upacara, Jumat cepat, libur, Ramadan | F2 |
| Guru Pengganti (Inval) | **IN** | Operational Continuity | Sesi tetap berjalan saat guru absen | F2 |
| Jurnal Mengajar Ringkas | **IN** | Teacher Accountability | Bukti kinerja, syarat tunjangan | F2 |
| Poin Tata Tertib & BK + SP 1–3 | **IN** | Key Differentiator | Pembeda vs mesin fingerprint | F3 |
| Ekspor Rekap e-Rapor | **IN** | Interoperability | Menghindari input ganda | F3 |
| Kiosk Face Recognition + QR | **IN** | Core Product | Nilai utama < 2 detik | F1 |
| Gate Pass | **IN** | Core Operational | Izin keluar sementara | F2 |
| Approval Dokumen & QR Verifikasi | **IN** | Core Operational | Surat tugas/dispensasi (bukan TTE legal) | F2 |
| Notifikasi WA + Magic Link | **IN** | Parent Engagement | Gateway self-host (WAHA); fallback Cloud API | F3 |
| Koreksi Presensi Ber-audit | **IN** | Data Integrity | Salah identifikasi pasti terjadi | F1 |
| Consent & Hak Subjek Data | **IN** | Compliance | UU PDP; syarat jual ke sekolah | F1 |
| Audit Log & Retensi | **IN** | Compliance/Ops | Investigasi & kepatuhan | F1 |
| Device Registry & Pairing | **IN** | Security/Ops | Kiosk tidak boleh terbuka | F1 |
| Lisensi Offline & Backup | **IN** | Commercial/Ops | Perlindungan IP & data | F1 |
| GPS Self-Attendance | **IN (opsional)** | Differentiator | Dapat dimatikan sekolah; bukan jalur utama | F3 |
| PWA (guru/siswa) | **IN** | Delivery | Install dari browser; tanpa app store | F1 |
| Gateway WhatsApp self-host (WAHA) | **IN** | Integration | Notifikasi transaksional; risiko ToS + fallback resmi | F3 |
| TTE Legal (PSrE/BSrE) | **OUT** | Excluded | Butuh sertifikasi & biaya; v1.0 verifikasi internal | — |
| Penggabungan akun/relasi otomatis | **OUT** | Data Integrity Risk | Potensi FK/riwayat hilang; v1.0 hanya review, skip/update, nonaktifkan ber-audit | — |
| Manajemen Nilai/Ujian/Tugas (LMS) | **OUT** | Excluded | Duplikasi e-Rapor/LMS existing | — |
| Manajemen SPP/Keuangan | **OUT** | Add-on berbayar | Mengganggu fokus v1.0 | — |
| Perpustakaan & Inventaris | **OUT** | Excluded | Tidak terkait gerbang/JP | — |
| Multi-tenant / multi-sekolah | **OUT** | Excluded | Model bisnis single-tenant per lisensi | — |
| Aplikasi mobile native | **OUT** | Excluded | PWA installable + kiosk browser cukup | — |
| Face matching offline | **OUT** | Excluded | Risiko PDP + akurasi; lihat ADR-006 | — |

---

## 3. Batas Rilis

### v1.0.0-GA (wajib)
- F1 + F2 + F3 di atas, kecuali GPS opsional.
- SLO, akurasi, anti-spoof, keamanan, privasi, backup lulus 08 §4.
- Satu sekolah pilot UAT 3 hari.

### v1.1 (setelah GA, opsional)
- Peningkatan model (lisensi komersial) bila ACC-01 gagal.
- Integrasi PSrE bila ada permintaan tertulis.
- Mode multi-kiosk > 2 dengan load balancing.
- Laporan analitik lanjutan.

---

## 4. Aturan Tata Kelola Perubahan

1. **Permintaan di luar lingkup saat demo** dicatat sebagai *Add-On Custom Development* dengan penawaran terpisah; tidak masuk backlog v1.0.
2. **Single Source of Truth:** data master berasal dari ekspor Dapodik/EMIS; aplikasi tidak menganjurkan input manual massal.
3. **Perubahan skema** wajib melalui migrasi expand → migrate → contract dan review Lead.
4. **Perubahan stack/ADR** wajib melalui ADR baru di 02; tidak boleh mengubah dokumen lain tanpa memperbarui baseline §0.
5. **Klaim pemasaran** (latensi, akurasi, TTE, offline) hanya boleh memakai angka yang lulus 08.
6. **Fitur baru** harus punya user story + AC terukur + test ID di 08; tanpa itu tidak masuk sprint.

---

> Matriks akses fitur × 10 peran: dokumen **11**. Setiap modul di bawah harus tercakup oleh minimal satu fitur di 11.

## 5. Kepemilikan Modul (RACI Ringkas)

| Modul | Owner | Kontributor |
| :--- | :--- | :--- |
| Kiosk & pipeline wajah | BE (Rust) | FE, QA, DevOps |
| Dashboard & design system | UI/UX | FE |
| Master data & Dapodik | BE | FE, QA |
| JP, bolos, inval, kalender | BE | FE, QA |
| Disiplin & SP | BE | UI/UX, QA |
| WA & magic link | BE | DevOps, QA |
| Deployment, TLS, backup, lisensi | DevOps | BE, QA |
| QA matrix & benchmark | QA | BE, DevOps |
| Privasi & consent | PO | BE, QA |

---

## 6. Non-Goals v1.0

- Menggantikan Dapodik/e-Rapor.
- Menjadi LMS atau sistem keuangan.
- Menjanjikan akurasi biometrik tanpa benchmark.
- Menjanjikan face recognition offline.
- Menjanjikan TTE legal.
- Mendukung iOS/Android native.
- Blast marketing melalui gateway WhatsApp unofficial.
- Multi-sekolah dalam satu instalasi.
