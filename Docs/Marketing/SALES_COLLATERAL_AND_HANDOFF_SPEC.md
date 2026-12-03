# Spesifikasi Sales Collateral & SLA Lead Handoff — TATAP

**Dokumen Penyelarasan:** Sales Specialist (B2B EdTech) → Head of Marketing & Social Media Specialist  
**Proyek:** TATAP (*Smart School Gate & Academic Attendance System* — Single-Tenant On-Premise)  
**Referensi Produk:**  
- `Docs/Development Docs/01_PRODUCT_REQUIREMENTS_AND_USER_STORIES.md`  
- `Docs/Development Docs/02_SYSTEM_ARCHITECTURE_AND_ADR.md`  
- `Docs/Development Docs/04_UI_UX_DESIGN_SYSTEM_GLOSSY_BENTO_SWISS.md`  
- `Docs/Development Docs/05_DEPLOYMENT_AND_SERVER_SETUP_RUNBOOK.md`  
- `Docs/Development Docs/06_USER_MANUAL_AND_SOP_SEKOLAH.md`  
- `Docs/Development Docs/07_BUSINESS_MODEL_CANVAS.md`  
- `Docs/Development Docs/09_SCOPE_BOUNDARY_AND_MODULE_MATRIX.md`

---

## 1. Kebutuhan Sales Collateral di Brand Design Kit

Agar seluruh materi di **Brand Design Kit** langsung siap pakai untuk kunjungan lapangan B2B sekolah (Kepala Sekolah, Waka Kesiswaan, Bendahara BOS, Ketua Yayasan, hingga forum MKKS), seluruh aset collateral wajib mempertahankan identitas visual produk **Glossy Bento Swiss**:
- **Palet Inti:** Kanvas `#F4F5F7`, Kartu Bento `#FFFFFF` (`rounded-3xl`), Teks Primer Swiss Ink `#0F172A`, Aksen Primer Lime Glossy `#D9F99D` / `#BEF264`, Status Hadir Sage Pastel `#DCFCE7` (`#166534`), Terlambat/Izin Lemon Amber `#FEF08A` (`#854D0E`), dan Alpha/Bolos JP Soft Coral `#FEE2E2` (`#991B1B`).
- **Tipografi:** `Plus Jakarta Sans` atau `Inter` dengan `tabular-nums` aktif; angka statistik besar bergaya Swiss KPI (`48px–64px`, bold, tracking rapat) untuk menonjolkan bukti kecepatan & efisiensi.

### 1.1 Daftar Aset B2B Wajib dalam Brand Design Kit

| No | Aset Collateral | Format & Ukuran | Audiens & Konteks Pemakaian | Elemen & Layout Kunci yang Harus Diakomodasi |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **Pitch Deck 15 Menit (Cover & Master Slide)** | 16:9 (Editable Deck + PDF) | Presentasi langsung di ruang Kepala Sekolah, Yayasan, atau seminar MKKS/PGRI | Cover executive, 10–12 master slide modular: (a) Pain point gerbang & bolos JP, (b) Big-Number KPI Swiss (`< 2 Detik`, `0 Aplikasi Ortu`, `30 Menit Setup`), (c) Alur 4 lapis kehadiran, (d) Mockup Kiosk & Executive Bento Dashboard, (e) Arsitektur On-Premise/Offline-First, (f) Tabel Paket Harga, (g) Jalur Pengadaan Swasta vs BOS/SIPLah, (h) Slide Closing & Jadwal Implementasi. |
| **2** | **Template Proposal Penawaran — Track A (Swasta / SIT / Yayasan)** | A4 Portrait (Editable Doc + PDF) | SMP/SMA/SMK Swasta, Sekolah Islam Terpadu, Yayasan Multi-Sekolah (keputusan cepat) | Cover formal-modern (*Glossy Bento Swiss*), Ringkasan Eksekutif (citra sekolah unggulan & keamanan siswa), Ruang Lingkup Layanan (In-Scope & Companion Dapodik), Rincian Investasi (Perpetual vs Turnkey + opsi diskon bundling multi-jenjang/yayasan), Tabel AMC Tahun ke-2, Timeline Setup 30 Menit + Training 8 Role, dan Lembar Persetujuan/PO. |
| **3** | **Template Proposal & Spesifikasi Teknis — Track B (Jalur Dana BOS / SIPLah / Negeri)** | A4 Portrait (Editable Doc + PDF) | Kepala Sekolah Negeri, Bendahara BOS, Waka Sarpras, Operator Dapodik, Mitra CV Rekanan SIPLah | Format administratif siap audit: Surat Pengantar Penawaran, Pemisahan item **Lisensi Software Perpetual** vs **Perangkat Hardware Turnkey** (Mini PC Intel N100 RAM 16GB SSD 512GB, Tablet Kiosk, Stand, Webcam Wide-Angle) untuk memudahkan pencatatan aset/RAB, Kepatuhan Interoperabilitas **Dapodik & e-Rapor** (bukan pengganti sistem pemerintah), Jaminan On-Premise & Garansi/AMC, serta Alur Pemesanan via Katalog SIPLah / CV Rekanan. |
| **4** | **One-Pager Perbandingan: TATAP vs Fingerprint vs SaaS Langganan** | A4 Portrait (PDF ringan < 2 MB) + Versi Digital 4:5 | Dikirim via WhatsApp sebagai *pre-read* sebelum demo atau *leave-behind* saat rapat komite/yayasan | Matriks 3 kolom berdesain Bento bersih yang membandingkan: Kecepatan Antrean Pagi, Deteksi Bolos Jam Tengah (JP), Notifikasi WA Berfoto Tanpa Aplikasi, Ketahanan Offline/Internet Mati, Kepemilikan Data & Biaya 3 Tahun (Beli Putus vs Langganan Per-Siswa), serta Poin BK & Rekap e-Rapor. |
| **5** | **Identitas Visual Demo Kit Portabel** | Print-ready (Stiker/Acrylic/PVC) + UI Asset (16:9 / 9:16) | Presentasi *live* di sekolah dengan 1 Mini PC + 1 Tablet Kiosk | (a) Stiker/skin branding **TATAP** untuk bodi Mini PC & Kiosk Stand, (b) Tampilan *Idle/Welcome Screen* Kiosk Mode khusus demo (`"TATAP Live Demo — Scan < 2 Detik"`), (c) Desain **Kartu Pelajar Demo (PVC/Lanyard)** untuk simulasi *Dynamic QR TOTP*, dan (d) *Table Tent* A5 berisi QR simulasi **WhatsApp Magic Link Orang Tua** agar Kepsek bisa langsung scan dari HP beliau. |
| **6** | **WhatsApp Sales Card & Digital Flyer** | 9:16 & 4:5 (PNG/JPG ringan) | Jembatan cepat dari DM/Komentar Sosmed ke chat WA Sales | Ringkasan 1 layar berisi 3 nilai utama, indikasi paket harga ("Mulai Rp 7,5 Jt — Sekali Beli"), badge `Dapodik & e-Rapor Ready`, serta ruang CTA jadwal **Live Demo 15 Menit**. |

---

### 1.2 Poin Bukti Kunci (Key Proof Points) — Wajib Konsisten di Seluruh Materi

Seluruh desain Brand Kit, copywriting media sosial, dan pitch Sales wajib merujuk pada angka dan fakta produk yang terverifikasi berikut:

1. **Verifikasi Wajah Super Cepat `< 2 Detik` (Target LAN `300–650 ms`):**
   - Didukung *native binary* **Laravel for Rust + ONNX Runtime + PostgreSQL `pgvector`**.
   - 1 unit server Mini PC Intel N100 (RAM 16GB, SSD 512GB) sanggup melayani hingga **2.500 siswa** tanpa antrean gerbang pagi.
2. **Validasi Akademik Berlapis & Anti-Bolos Jam Tengah:**
   - Sinkronisasi otomatis: **Absen Gerbang Masuk → Absen per Jam Pelajaran (JP) → Gate Pass Izin Keluar → Absen Pulang**.
   - Siswa yang terdata masuk gerbang tetapi absen di kelas tanpa *Gate Pass* otomatis ditandai **`BOLOS_JP`**, poin pelanggaran BK langsung bertambah, dan **PDF Surat Peringatan / Panggilan Orang Tua** tercetak dalam 1 klik.
3. **Zero-App Parent Engagement (WA + Magic Link):**
   - Orang tua tidak perlu menginstal aplikasi atau mengingat kata sandi.
   - Pesan WhatsApp otomatis terkirim saat anak *scan* gerbang disertai **Magic Link** unik untuk melihat foto *timestamp* kehadiran serta mengajukan izin/sakit dengan melampirkan foto surat dokter.
4. **Aset Milik Sekolah, Data Aman & Tetap Jalan Saat Offline:**
   - Model **Single-Tenant On-Premise** (beli putus, tanpa iuran bulanan per siswa yang membebani sekolah).
   - Data biometrik & presensi 100% tersimpan di server sekolah (bukan cloud publik multi-tenant), dilengkapi *auto-backup* malam hari ke Google Drive sekolah.
   - **Offline-First Kiosk (`IndexedDB`):** Jika internet/Wi-Fi sekolah mati, Kiosk tetap mencatat presensi dan otomatis menyinkronkan saat koneksi kembali normal.
5. **Dapodik & e-Rapor Ready — Setup `< 30 Menit`:**
   - Instalasi standar berbasis Docker (< 30 menit) + *Setup Wizard* white-label (logo, NPSN, kop PDF, QR TTE Kepala Sekolah).
   - Impor massal data siswa/guru/rombel dari **Excel Dapodik**, *Batch Face Enrollment* dari folder pas foto rapor (`< 150 ms/foto`), fitur *Batch Promote* kenaikan kelas, serta ekspor Excel rekap Sakit/Izin/Alpha semester siap salin ke **e-Rapor Kemendikbud**.
6. **Siap Realita Operasional Sekolah Indonesia (8 Role):**
   - Mendukung **Kalender & Shift Jam Dinamis** (Senin upacara, Jumat pulang cepat, libur nasional, jadwal Ramadan), **Penugasan Guru Pengganti (*Inval*)**, **Jurnal Mengajar Ringkas** (2–3 baris bukti kinerja/sertifikasi), serta **Dynamic QR Kartu Pelajar** (TOTP berubah tiap 10 detik, anti-*screenshot*) & geofencing anti-*Mock Location*.

---

### 1.3 Struktur Mode Layanan Resmi (Single Source of Truth — Service Model)

Merujuk pada `07_BUSINESS_MODEL_CANVAS.md` v2.0 & `LANDING_PAGE_BRIEF.md`, TATAP dipasarkan sebagai **layanan terkelola (Managed Service — bukan jual putus project/source code)** dalam 3 mode deployment dengan basis data terisolasi per sekolah:

| Mode Layanan | Domain & Server | White-Label & Cakupan | Segmen Ideal |
| :--- | :--- | :--- | :--- |
| **1. SaaS Siap Pakai** | `app.tatapabsen.id` (server terkelola TATAP) | Branding standar TATAP (tanpa white-label); SSL, backup harian, update Dapodik/e-Rapor, & monitoring WA Gateway otomatis. | Sekolah yang ingin langsung aktif cepat dengan efisiensi biaya maksimal tanpa beli server. |
| **2. Dedicated White-Label** *(Paling Populer)* | `[namasekolah].tatapabsen.id` (server terkelola TATAP, instance terisolasi) | **White-label penuh** (logo sekolah, nama sekolah, warna aksen, kop PDF resmi); terima beres tanpa urus server/Docker. | SMP/SMA/SMK Swasta, SIT, & sekolah unggulan yang menjaga citra institusi. |
| **3. Managed On-Premise** | Domain & Mini PC/server milik sekolah | **White-label penuh**, 100% data fisik di gedung sekolah, kecepatan LAN penuh & tahan internet mati; tetap di bawah kontrak layanan pemeliharaan & lisensi aktif. | Sekolah Negeri / Yayasan besar (> 1.000 siswa) dengan kebijakan penyimpanan data lokal. |
| **4. Enterprise Custom Add-on** *(Terpisah)* | Mengikuti mode inti sekolah/yayasan | Integrasi khusus yayasan (mis. sistem pembayaran SPP) hanya dikerjakan setelah layanan presensi inti berjalan stabil. | Yayasan Multi-Sekolah dengan kebutuhan khusus. |

> **Pedoman Komunikasi Harga (Landing Page, Sosmed & Sales):**
> - Di **landing page (`tatapabsen.id`) dan media sosial**, **jangan mencantumkan angka harga nominal kaku**. Arahkan calon prospek ke **AI Needs Advisor (Chat AI) → CTA WhatsApp** agar menerima rekomendasi mode layanan yang pas dan ringkasan kualifikasi otomatis dikirim ke tim Sales.
> - Penawaran biaya layanan (biaya aktivasi/onboarding + paket layanan semesteran/tahunan) diberikan oleh Sales Specialist setelah kualifikasi kapasitas siswa, jumlah titik gerbang, dan pilihan mode server selesai.
> - *Catatan Staging:* Sebelum domain `tatapabsen.id` aktif, demo langsung disajikan melalui **Daytona default preview URL**.

---

### 1.4 Scope Guardrails Wajib (`09_SCOPE_BOUNDARY_AND_MODULE_MATRIX.md`)

Seluruh tim Marketing (Brand Design Kit, copy konten media sosial, skrip iklan, hingga Sales Pitch) **wajib menjaga disiplin batas lingkup** berikut:

- **Positioning Wajib:** TATAP adalah **Sistem Pendamping (*Companion System*)** bagi **Dapodik** dan **e-Rapor Kemendikbud** yang berfokus tajam pada **Keamanan Gerbang, Kehadiran Berlapis, Jurnal Mengajar Ringkas, dan Kedisiplinan BK**—**bukan** aplikasi SIAKAD/LMS *all-in-one*.
- **Single Source of Truth:** Tekankan bahwa Operator TU tidak perlu input data master dari nol—cukup impor file Excel Dapodik/EMIS terbaru.

| Status | Modul / Topik | Aturan Komunikasi Marketing & Sales |
| :--- | :--- | :--- |
| **IN-SCOPE** *(Wajib Ditonjolkan)* | Rombel & Tahun Ajaran (*Batch Promote*), Mapel & Roster JP, Kalender & Shift Dinamis (Upacara/Jumat/Ramadan), Guru Pengganti (*Inval*), Jurnal Mengajar Ringkas (2–3 baris), Poin Tata Tertib & BK + Generator SP PDF, Ekspor Rekap Kehadiran Siap e-Rapor. | Boleh ditampilkan penuh di Visual Deck, Konten Sosmed, dan Live Demo sebagai pembeda utama dari mesin *fingerprint* biasa. |
| **OUT-OF-SCOPE — DITOLAK** | **Manajemen Nilai, Ujian/CBT & Tugas (LMS/Rapor).** | **DILARANG** diklaim atau dijanjikan sebagai fitur TATAP. Jelaskan secara positif: *"TATAP sengaja tidak menduplikasi e-Rapor Kemendikbud atau Google Classroom/Moodle agar guru tidak menolak karena kerja input ganda."* |
| **OUT-OF-SCOPE — CUSTOM ADD-ON** | **Manajemen SPP / Keuangan Sekolah.** | **DILARANG** dipromosikan sebagai fitur bawaan v1.0. Jika prospek/yayasan meminta saat DM, komentar, atau demo, catat sebagai **Enterprise Custom Add-on** (penawaran biaya & jadwal terpisah setelah sistem absensi inti *live*), lalu teruskan catatannya ke **Product Owner**. |
| **OUT-OF-SCOPE — DITOLAK** | **Perpustakaan & Inventaris Aset Sekolah.** | **DILARANG** dijanjikan; di luar proposisi nilai *Smart School Gate*. |

---

## 2. Standar CTA & SLA Lead Handoff (Sosmed → Sales)

### 2.1 Standar CTA & Penandaan Sumber (Attribution)

Setiap konten organik maupun berbayar yang diproduksi Social Media Specialist diarahkan ke satu pintu konversi utama (**WhatsApp Business resmi TATAP** atau **Form Kualifikasi Singkat** yang otomatis meneruskan ke WA) dengan **Keyword Trigger** agar tim Sales langsung mengetahui konteks minat prospek:

| Pilar Konten Sosmed | Rekomendasi CTA | Keyword Trigger WA |
| :--- | :--- | :--- |
| **Demo Kecepatan `< 2 Detik` / Kiosk Gerbang** | *"Mau uji coba langsung di ruang Kepala Sekolah? Klik link WA ketik `DEMO TATAP`."* | `DEMO TATAP` |
| **Edukasi Anti-Bolos JP / Poin BK / WA Ortu** | *"Unduh perbandingan TATAP vs Fingerprint + jadwal demo 15 menit."* | `BROSUR TATAP` |
| **Edukasi Pengadaan BOS / SIPLah / Operator Dapodik** | *"Minta draft spesifikasi RAB & panduan pengadaan lewat SIPLah/Dana BOS."* | `SIPLAH BOS` |
| **Konten Yayasan Multi-Sekolah / Sekolah Unggulan** | *"Konsultasi paket Turnkey & bundling lintas jenjang untuk Yayasan."* | `YAYASAN TATAP` |

---

### 2.2 Data Minimum Kualifikasi Prospek (Mandatory Handoff Payload)

Sebelum Social Media Specialist menyerahkan prospek dari DM/Komentar/Form/WA Sosmed ke Sales Specialist (atau saat Sales melengkapi kualifikasi awal), **6 data minimum wajib** berikut harus terkumpul:

| No | Field Wajib | Format / Pilihan Standar | Fungsi bagi Sales |
| :--- | :--- | :--- | :--- |
| **1** | **Nama Sekolah / Yayasan** | Teks lengkap (mis. *SMPIT Al-Falah Bekasi* / *SMAN 2 Sleman*) | Validasi profil sekolah, NPSN, & cek duplikasi pipeline. |
| **2** | **Jenjang Pendidikan** | `SD` / `SMP` / `SMA` / `SMK` / `SIT` / `Yayasan Multi-Jenjang` | Menyesuaikan skenario demo (mis. urgensi anti-bolos JP tinggi di SMP/SMA/SMK). |
| **3** | **Estimasi Jumlah Siswa** | `< 300` / `300–700` / `700–1.500` / `> 1.500` | Menentukan tier harga Perpetual/Turnkey & rekomendasi jumlah Kiosk (1 vs 2+ gerbang). |
| **4** | **Kota / Kabupaten** | Nama Kota/Kabupaten & Provinsi | Menentukan skema **Live Demo On-Site (Demo Kit Portabel)** vs **Live Demo Online (Kamera Real-Time)** serta peluang klaster MKKS. |
| **5** | **Nama & Jabatan PIC** | Nama + Nomor WA + Jabatan (`Kepsek` / `Ketua Yayasan` / `Waka Kesiswaan` / `Waka Sarpras` / `Bendahara BOS` / `Operator TU` / `Guru BK` / `Lainnya`) | Penentuan tingkat otoritas keputusan (*Decision Maker* vs *Influencer*) & prioritas lead. |
| **6** | **Jalur Anggaran / Pengadaan** | `Mandiri Swasta / Yayasan` / `Dana BOS / SIPLah / Komite Negeri` / `Belum Tahu` | Menentukan template proposal (Track A vs Track B) & timeline *closing*. |

**Field Tambahan (Opsional tapi Dianjurkan):**
- **Sumber Kanal & Konten Pemicu:** (mis. *Reels Demo < 2 Detik*, *TikTok Operator Dapodik*, *Grup FB/WA MKKS*).
- **Catatan Kebutuhan Khusus / Scope Flag:** (mis. *"Tanya apakah bisa sekalian tagihan SPP"* → beri tag `[FLAG: CUSTOM-ADDON-SPP]` agar Sales langsung memakai guardrail & melaporkan ke Product Owner).

#### Format Standar Tiket Handoff (Sosmed → Sales)
```text
[LEAD HANDOFF — TATAP]
Prioritas  : HOT / WARM / NURTURE
Sumber     : [Instagram DM / TikTok / Form / WA Keyword]
Sekolah    : [Nama Sekolah / Yayasan] ([Jenjang])
Lokasi     : [Kota/Kabupaten]
Jml Siswa  : [Estimasi]
PIC        : [Nama] — [Jabatan] ([No. WA])
Anggaran   : [Swasta/Yayasan | BOS/SIPLah | Belum Tahu]
Catatan    : [Pain point utama / Scope Flag jika ada]
```

---

### 2.3 Klasifikasi Prioritas Lead & SLA Respons Tim

Jam operasional standar SLA: **Senin–Jumat, 08:00–17:00 WIB** & **Sabtu, 08:00–13:00 WIB**. Lead yang masuk di luar jam operasional dihitung mulai pukul **08:00 WIB** hari kerja berikutnya.

| Tier Lead | Kriteria Kualifikasi | SLA Handoff (Sosmed → Sales) | SLA Respons Pertama Sales | Target Aksi & Cadence Follow-Up |
| :--- | :--- | :--- | :--- | :--- |
| **HOT (P1)** | • **Decision Maker langsung** (Kepsek, Ketua Yayasan, Waka Kesiswaan/Sarpras, Bendahara BOS) **DAN** meminta jadwal demo / proposal harga / jalur SIPLah.<br>• Yayasan Multi-Sekolah atau sekolah dengan **≥ 300 siswa** yang siap implementasi dalam ≤ 60 hari. | **≤ 15 menit** (langsung push ke WA/kanal Sales) | **≤ 30 menit** (jam kerja) | Kunci jadwal **Live Demo 15 Menit** dalam ≤ 48 jam; kirim *One-Pager* sebagai pengantar. Follow-up: **H+1, H+3, H+7**. |
| **WARM (P2)** | • **Influencer internal** (Operator TU, Guru BK, Guru Mapel, Tim IT) yang aktif bertanya teknis/harga/brosur untuk diajukan ke pimpinan.<br>• Decision Maker yang masih membandingkan dengan fingerprint/SaaS lain atau berencana beli 2–4 bulan lagi. | **≤ 1 jam** (jam kerja) | **≤ 2 jam** (jam kerja) | Kirim *One-Pager Perbandingan* + Video Demo < 2 detik; bantu PIC menjadwalkan **Live Demo 15 Menit** bersama Kepala Sekolah/Waka. Follow-up: **H+2, H+5, H+10**. |
| **NURTURE (P3)** | • Pertanyaan generik tanpa identitas sekolah/PIC lengkap (*"berapa harganya?"*, *"keren"*).<br>• Sekolah Negeri yang baru masuk siklus anggaran ARKAS/RKAS semester depan.<br>• Bukan pengambil keputusan/bukan staf sekolah (orang tua/siswa/umum). | Rekap *batch* harian pukul **16:30 WIB** *(Sosmed lakukan balasan kualifikasi awal terlebih dahulu)* | **≤ 1 hari kerja (24 jam)** *(khusus yang telah memiliki kontak PIC sekolah valid)* | Masukkan ke daftar *Nurture* (undangan demo grup MKKS/Operator, studi kasus sekolah, & *re-engagement* **30–45 hari** sebelum jendela pencairan Dana BOS/tahun ajaran baru). |

---

### 2.4 Draf Skrip Pesan Pembuka WhatsApp Business (Konversi → Live Demo 15 Menit)

#### Skrip A — Hot Lead Swasta / Sekolah Islam Terpadu / Yayasan
*(Gunakan untuk Kepala Sekolah, Waka Kesiswaan, atau Ketua Yayasan)*

> Assalamu'alaikum / Selamat pagi/siang Bapak/Ibu **[Nama PIC]**, terima kasih telah menghubungi **TATAP** melalui **[Kanal Sosmed]**. Saya **[Nama Sales]** dari tim solusi sekolah TATAP.
>
> Untuk **[Nama Sekolah/Yayasan]** (estimasi **[Jumlah Siswa]** siswa), TATAP dirancang khusus agar gerbang pagi bebas antrean dengan **scan wajah < 2 detik**, otomatis mendeteksi siswa **bolos jam tengah (antar-JP)** lengkap dengan poin BK, serta langsung mengirim **foto bukti kehadiran ke WhatsApp orang tua tanpa instal aplikasi**. Karena sistem dipasang di server lokal sekolah (**beli putus / aset sekolah**), data 100% milik sekolah dan tetap berjalan meski internet mati.
>
> Agar Bapak/Ibu bisa melihat kecepatannya secara nyata, bolehkah kami jadwalkan **Live Demo singkat 15 menit** langsung di ruang Bapak/Ibu menggunakan **Demo Kit Portabel** kami *(atau via Zoom Live Camera jika luar kota)*?
>
> Kira-kira di **[Hari/Opsi 1, mis. Rabu pukul 09.30]** atau **[Hari/Opsi 2, mis. Kamis pukul 13.00]** mana yang paling nyaman untuk Bapak/Ibu?

---

#### Skrip B — Lead Jalur Sekolah Negeri (Dana BOS / SIPLah / Operator / MKKS)
*(Gunakan untuk Kepsek Negeri, Bendahara BOS, Waka Sarpras, atau Operator Dapodik)*

> Selamat pagi/siang Bapak/Ibu **[Nama PIC]** dari **[Nama Sekolah]**. Terima kasih atas ketertarikannya pada **TATAP**. Saya **[Nama Sales]** dari tim TATAP.
>
> Sebagai informasi awal, TATAP diposisikan sebagai **sistem pendamping resmi bagi Dapodik dan e-Rapor Kemendikbud**—jadi Operator TU cukup impor Excel Dapodik tanpa input ulang, dan rekap Sakit/Izin/Alpha akhir semester langsung siap salin ke e-Rapor. Sistemnya **beli putus (Perpetual License)** sehingga tidak membebani sekolah dengan iuran bulanan per siswa, dan pengadaannya dapat difasilitasi melalui jalur **Dana BOS / SIPLah** maupun paket *Turnkey* terima beres (Mini PC + Kiosk Gerbang).
>
> Supaya Bapak/Ibu beserta tim (Kepala Sekolah / Waka Kesiswaan / Bendahara BOS) dapat langsung menguji akurasi scan `< 2 detik` dan fitur anti-bolos jam pelajaran, kami siap menyelenggarakan **Live Demo 15 menit** sekaligus menyiapkan draf **spesifikasi teknis RAB** sesuai jumlah siswa **[Nama Sekolah]**.
>
> Apakah berkenan kami jadwalkan pada **[Opsi Hari 1]** atau **[Opsi Hari 2]**?

---

#### Skrip C — Warm Lead dari Komentar/DM "Minta Harga / Brosur" (Data Belum Lengkap)
*(Gunakan untuk melengkapi 6 field kualifikasi sekaligus mendorong ke jadwal Demo)*

> Halo Bapak/Ibu **[Nama PIC]**, terima kasih sudah menghubungi **TATAP**! Saya **[Nama Sales]** siap membantu.
>
> Sebagai gambaran singkat, TATAP menggunakan skema **sekali beli (Perpetual License)** mulai **Rp 7,5 jt – Rp 15 jt** (software) atau **Paket Turnkey Terima Beres** (termasuk Mini PC Server + Kiosk Stand siap pakai) di kisaran **Rp 15 jt – Rp 28 jt**, menyesuaikan jumlah siswa dan jumlah titik gerbang—jadi tanpa biaya langganan per-siswa setiap bulan. *(Terlampir 1-halaman perbandingan TATAP vs mesin fingerprint biasa).*
>
> Agar saya bisa mengirimkan estimasi paket yang paling pas untuk sekolah Bapak/Ibu, boleh dibantu info singkat berikut?
> 1. **Nama Sekolah & Kota/Kabupaten:**
> 2. **Estimasi Jumlah Siswa:**
> 3. **Rencana Jalur Pengadaan:** (Dana Yayasan/Swasta atau BOS/SIPLah)
>
> Jika cocok, kami juga dengan senang hati mengadakan **Live Demo 15 menit** agar tim sekolah bisa langsung mencoba fitur scan wajah `< 2 detik` dan notifikasi WA ke orang tua.

---

#### Skrip D — Guardrail Response (Jika Prospek Menanyakan Fitur SPP atau LMS/Ujian)
*(Wajib dipakai baik oleh Admin Sosmed maupun Sales untuk menjaga Scope Boundary)*

> Terima kasih pertanyaannya, Bapak/Ibu **[Nama PIC]**.
>
> Untuk versi utama TATAP saat ini, kami memang memfokuskan sistem secara tajam pada **Gerbang Pintar (`< 2 detik`), Validasi Kehadiran per Jam Pelajaran (Anti-Bolos), Jurnal Mengajar Ringkas, Poin BK, dan Notifikasi WA Orang Tua**—sebagai *pendamping* **Dapodik & e-Rapor** agar guru tidak terbebani input nilai ganda dan sekolah bisa langsung *go-live* dalam 30 menit.
>
> Khusus kebutuhan **[integrasi pembayaran SPP / modul khusus yayasan]**, kami tetap bisa mencatatnya sebagai **Enterprise Custom Add-on** dengan penawaran biaya dan jadwal pengembangan terpisah setelah sistem gerbang & presensi utama berjalan stabil di sekolah Bapak/Ibu.
>
> Boleh kita jadwalkan **Live Demo 15 menit** terlebih dahulu untuk sistem kehadiran intinya, sambil kami catat kebutuhan kustomisasi **[SPP/Yayasan]** tersebut untuk tim produk kami?

---

## 3. Koordinasi & Feedback Loop Lintas Tim

1. **Sinkronisasi Mingguan (Sales ↔ Social Media Specialist ↔ Head of Marketing):**
   - Sales Specialist menyetor ringkasan **3 keberatan (*objection*) prospek terbanyak** dan **rasio konversi per Keyword Trigger** setiap Jumat pukul 15:00 WIB sebagai bahan optimasi konten *Reels/TikTok/Carousel* minggu berikutnya.
2. **Eskalasi Scope & Custom Add-on (Sales → Product Owner):**
   - Setiap permintaan di luar lingkup v1.0 yang memiliki nilai komersial (khususnya tagihan SPP atau integrasi sistem internal yayasan multi-sekolah) dicatat dengan tag `[FLAG: CUSTOM-ADDON]` dan dilaporkan ke **Product Owner** untuk estimasi kelayakan tanpa menjanjikan komitmen jadwal sepihak ke klien.
3. **Konten Testimoni & Bukti Lapangan:**
   - Setiap kegiatan *Live Demo* di sekolah atau forum MKKS (dengan izin sekolah) didokumentasikan video singkat 15–30 detik (fokus momen *scan hijau < 2 detik* & reaksi Kepala Sekolah melihat WA *Magic Link* masuk ke HP) untuk diserahkan ke Social Media Specialist sebagai aset *social proof*.
