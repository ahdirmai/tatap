# Spesifikasi Sales Collateral & SLA Lead Handoff — TATAP (v2.0 · Managed Service Edition)

**Dokumen Penyelarasan:** Sales Specialist (B2B EdTech) → Head of Marketing, Social Media Specialist & Product Owner  
**Proyek:** TATAP — *Smart School Gate & Academic Attendance Service* (Single-Tenant Managed Service)  
**Status Rilis Produk:** *Belum dirilis* — target **`v1.0.0-GA`** (menunggu kelulusan gate QA P0 pada hardware acuan N100 + dataset dewasa ber-consent)  
**Referensi Kanonik:**  
- `Docs/Development Docs/01_PRODUCT_REQUIREMENTS_AND_USER_STORIES.md` (v1.1)  
- `Docs/Development Docs/04_UI_UX_DESIGN_SYSTEM_GLOSSY_BENTO_SWISS.md`  
- `Docs/Development Docs/07_BUSINESS_MODEL_CANVAS.md` (v2.0 — Managed Service Edition)  
- `Docs/Development Docs/08_RELEASE_NOTES_AND_QA_CHECKLIST.md` (v1.3)  
- `Docs/Development Docs/09_SCOPE_BOUNDARY_AND_MODULE_MATRIX.md` (v1.1)

---

## 1. Kebutuhan Sales Collateral di Brand Design Kit

Seluruh aset collateral B2B sekolah wajib menggunakan identitas visual **Glossy Bento Swiss** (`brand-tokens.css` + font lokal `Plus Jakarta Sans` + logo SVG resmi TATAP) serta **100% patuh pada BMC v2.0 (Managed Service) dan pagar klaim QA `08` v1.3 / `09` v1.1 §4.5**.

### 1.1 Daftar Aset B2B Wajib dalam Brand Design Kit

| No | Aset Collateral | Format & Ukuran | Audiens & Konteks Pemakaian | Elemen & Layout Kunci yang Harus Diakomodasi |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **Pitch Deck 15 Menit (12 Slide Modular)** | 16:9 (Editable HTML + PDF Print-Ready) | Presentasi langsung ke Kepala Sekolah, Waka Kesiswaan, Ketua Yayasan, atau forum MKKS/PGRI | Cover eksekutif, 12 slide modular mengikuti alur demo 15 menit: masalah sekolah, 4 lapis validasi kehadiran, rancangan biometrik cepat + offline *provisional* jujur (`ADR-006`), deteksi `BOLOS_JP` & BK, Zero-App WA Magic Link + kepatuhan UU PDP, Executive Bento Dashboard + QR Verifikasi Internal (bukan TTE legal), Sahabat Dapodik/e-Rapor & 10 Peran Kanonik, 3 Mode Deployment Managed Service, struktur layanan **tanpa nominal harga kaku** (arahan **AI Needs Advisor di `tatapabsen.id` → WhatsApp**), jalur pengadaan Track A vs Track B, dan ajakan Live Demo 15 Menit. |
| **2** | **Template Proposal Layanan — Track A (Swasta / SIT / Yayasan Multi-Sekolah)** | A4 Portrait (Editable HTML + PDF) | SMP/SMA/SMK Swasta, Sekolah Islam Terpadu, Yayasan Multi-Sekolah | Cover *Glossy Bento Swiss* dengan co-branding `[Logo TATAP] | [Logo Sekolah/Yayasan]` (`tatap-school-placeholder.svg`), Ringkasan Eksekutif (citra PPDB & terima beres tanpa tim IT server), Pilihan 3 Mode Deployment (rekomendasi **Dedicated White-Label `[namasekolah].tatapabsen.id`** atau **Managed On-Premise**), Scope In-Scope & Guardrails (`09` v1.1), **Slot Estimasi Terstruktur** (`[Diisi Sales]`) untuk Biaya Aktivasi/Onboarding, Langganan Layanan Semesteran/Tahunan, Opsional Hardware Pass-Through, & Opsional Enterprise Custom Add-on + paket Yayasan Multi-Sekolah, Timeline Onboarding & Training 10 Peran, serta Lembar Persetujuan Layanan. |
| **3** | **Template Proposal & Spesifikasi Teknis — Track B (Jalur Dana BOS / SIPLah / Negeri)** | A4 Portrait (Editable HTML + PDF · Warna & B&W 300 dpi) | Kepala Sekolah Negeri, Bendahara BOS, Waka Sarpras, Operator Dapodik, Mitra Rekanan SIPLah | Kop resmi siap cetak warna (`tatap-lockup-dark.svg`) & hitam-putih (`tatap-mark-mono.svg`), Surat Pengantar Penawaran formal, Pemisahan tegas **Slot Estimasi RAB Terstruktur** (Biaya Aktivasi & Onboarding, Langganan Layanan Terkelola Semesteran/Tahunan, Opsional Pengadaan Hardware Kiosk Pass-Through, Opsional Enterprise Custom Add-on), Spesifikasi Hardware Acuan (Mini PC N100 16GB RAM NVMe SSD Ubuntu 24.04 LTS, Tablet Android 10+ 4GB RAM), Pernyataan Interoperabilitas **Companion System Dapodik & e-Rapor**, Kepatuhan UU PDP & Keamanan (`08` v1.3), serta Alur Pengadaan Resmi via SIPLah / Rekanan BOS. |
| **4** | **One-Pager Perbandingan (TATAP Managed Service vs Fingerprint vs SIAKAD Berat/Manual)** | A4 Portrait (PDF ringan) + Versi Digital 4:5 | *Pre-read* WhatsApp sebelum demo atau bahan rapat komite/yayasan | Matriks perbandingan berfokus pada nilai layanan terkelola (terima beres tanpa tim IT server, 4 lapis kehadiran & anti-bolos JP, Zero-App WA Magic Link, sahabat Dapodik/e-Rapor, kepatuhan UU PDP). **Tanpa nominal harga tetap**; CTA ke `tatapabsen.id` (AI Needs Advisor) → WhatsApp. |
| **5** | **Identitas Visual Demo Kit Portabel** | Print-ready + Layar Kiosk | Presentasi *live* di sekolah / seminar MKKS | Branding Mini PC/Kiosk Stand, layar *idle* Kiosk Mode khusus demo, kartu pelajar simulasi Dynamic QR TOTP 10 detik, dan *Table Tent* A5 berisi QR menuju **AI Needs Advisor `tatapabsen.id`** / uji coba alur Magic Link. |
| **6** | **WhatsApp Sales Card & Digital Flyer** | 9:16 & 4:5 (PNG/JPG ringan) | Jembatan cepat dari DM/Komentar Sosmed ke chat WA Sales | Ringkasan 3 nilai inti + 3 mode layanan + badge `Companion Dapodik & e-Rapor` + CTA **AI Needs Advisor (`tatapabsen.id`) → Live Demo 15 Menit** (**tanpa nominal harga tetap**). |

---

### 1.2 Poin Bukti & Fakta Produk Kanonik (Patuh `08` v1.3 & `09` v1.1 §4.5)

> **ATURAN WAJIB ANTI-KLAIM BENCHMARK PREMATUR (`08` v1.3 & `09` v1.1 §4.5):**  
> Status rilis produk saat ini adalah **`Belum dirilis` (target `v1.0.0-GA`)**. Seluruh materi pemasaran, pitch deck, dan proposal **DILARANG** menyatakan angka benchmark sebagai hasil lulus uji sebelum gate QA P0 pada hardware acuan Mini PC N100 + dataset wajah dewasa ber-consent dinyatakan `PASS`.
> - **DILARANG mengklaim sebagai hasil lulus uji:** `FAR < 0,1%`, `300–650 ms LAN teruji`, `< 150 ms/foto teruji`, `anti-spoofing teruji`, `WA < 10 detik teruji`, `v1.0 Ready`.
> - **WAJIB gunakan frasa rancangan/target:** *"dirancang untuk verifikasi gerbang cepat (target < 2 detik)"*, *"target pengiriman notifikasi real-time"*, *"mekanisme deteksi anti-spoofing"*, dan fokus pada **alur fungsional nyata**.

Fakta produk dan arsitektur kanonik yang wajib konsisten di seluruh materi:

1. **Model Layanan Terkelola (Managed Service — 3 Mode Deployment, 1 Engine Single-Tenant):**
   - TATAP **tidak menjual putus source code atau menyerahkan proyek lepas**; sekolah berlangganan layanan operasional ujung ke ujung yang dikelola penuh tim TATAP dengan **isolasi basis data per sekolah**:
     - **SaaS Siap Pakai (`app.tatapabsen.id`):** Berjalan di server terkelola TATAP tanpa white-label; aktivasi tercepat & biaya layanan paling efisien.
     - **Dedicated White-Label (`[namasekolah].tatapabsen.id`):** Subdomain, logo, warna aksen, dan kop PDF resmi sekolah di server terkelola TATAP.
     - **Managed On-Premise (Server & Domain Sekolah):** Berjalan di Mini PC/server lokal di gedung sekolah untuk kecepatan LAN penuh & penyimpanan data fisik di sekolah, tetap di bawah kontrak layanan aktif & lisensi offline **Ed25519** terkelola (*grace period* 14 hari mode *read-only*, tanpa *hard-brick*).
   - *Catatan Staging:* Selama domain produksi `tatapabsen.id` belum aktif, lingkungan demo berjalan di Daytona preview URL.
2. **Arsitektur & Stack Teknis Kanonik (`08` v1.3):**
   - **Laravel 12 + Rust Biometric Service (Axum + ONNX Runtime: YuNet + SFace 128-d + MiniFASNet v2, exact scan `pgvector` tanpa HNSW) + React 19 / Inertia 2 + PostgreSQL 16 (`pgvector`) + Valkey 8**, didistribusikan dalam satu paket **Docker Compose**.
   - **DILARANG** menyebut istilah lama (*"Laravel for Rust"*, *"single binary"*, *"512-d"*, *"HNSW"*, *"Redis"*, *"SCRFD"*, *"MobileFaceNet"*).
3. **Verifikasi Gerbang Cepat & Offline Jujur (`ADR-006`):**
   - Dirancang untuk verifikasi wajah cepat di gerbang (**target < 2 detik**, dirancang untuk kapasitas hingga 2.500 siswa pada perangkat acuan Mini PC N100) dengan mekanisme deteksi *anti-spoofing* dan *fallback* **Dynamic QR Code TOTP** (berubah tiap 10 detik, anti-*screenshot*).
   - **Offline Kiosk Jujur (`ADR-006`):** **TIDAK ada face matching offline.** Saat jaringan putus, Kiosk menyimpan **antrean *provisional* terenkripsi di `IndexedDB` (maks. 500 event / 24 jam)** tanpa menampilkan nama/kelas di layar publik, lalu disinkronkan dan direview oleh petugas setelah koneksi pulih.
4. **Validasi 4 Lapis Kehadiran & 10 Peran Kanonik (Multi-Role):**
   - Alur: **Gerbang Masuk → Sesi Jam Pelajaran (JP) → Gate Pass Piket → Gerbang Pulang**.
   - Otomatis menandai **`BOLOS_JP`** bila siswa tercatat masuk gerbang namun tidak hadir di kelas tanpa Gate Pass/izin sah; terhubung ke *ledger* poin pelanggaran BK dan generator PDF **SP 1–3 dengan kode verifikasi internal**.
   - Mendukung **10 Peran Kanonik** (satu staf dapat memegang multi-role): `super_admin` (dukungan *time-limited* vendor), `operator_tu`, `kepala_sekolah`, `wali_kelas`, `guru_mapel`, `guru_piket`, `guru_bk`, `satpam`, `siswa`, dan `orang_tua`.
5. **QR Verifikasi Internal Dokumen (Bukan TTE Legal):**
   - Persetujuan surat tugas/dispensasi oleh Kepala Sekolah dan penerbitan SP 1–3 oleh Guru BK menghasilkan PDF dengan **QR Verifikasi Internal Dokumen** (dapat dicek di halaman verifikasi sekolah) disertai keterangan tegas **bukan TTE legal / PSrE**.
6. **Zero-App WA Magic Link, Kepatuhan UU PDP & Keamanan Data:**
   - Notifikasi WhatsApp transaksional (target pengiriman *real-time* melalui gateway self-host **WAHA** default, dengan **fallback resmi Meta Cloud API**) + **Magic Link 24 jam** sekali pakai terisolasi per anak untuk cek bukti hadir, ajukan izin/sakit, dan kelola consent tanpa instal aplikasi.
   - **Kepatuhan WA:** WAHA digunakan khusus pesan transaksional sekolah (**nol blast marketing**); risiko ToS gateway unofficial dijelaskan transparan kepada sekolah dengan opsi fallback Meta Cloud API resmi.
   - **Privasi UU PDP (`PRIV-01/02`):** Wajib **consent biometrik tertulis** sebelum enrollment; pencabutan consent langsung menghapus embedding & sampel serta menghentikan notifikasi WA; **retensi foto capture otomatis 30 hari**; **audit log append-only** untuk seluruh koreksi presensi & aksi sensitif; serta **backup harian terenkripsi (`age`)**.
7. **Sahabat Operator TU & Guru (Companion System Dapodik & e-Rapor):**
   - Impor Excel/CSV Dapodik (*Single Source of Truth*), Data Master Workspace (pencarian, *saved views*, *data health*, review kandidat duplikat manual), *Batch Promote* kenaikan kelas, Kalender Akademik & Shift Dinamis (Upacara/Jumat/Ramadan), **Guru Pengganti (*Inval*)**, **Jurnal Mengajar Ringkas**, dan ekspor rekap Sakit/Izin/Alpha format **e-Rapor Kemendikbud**.
   - Mendukung **PWA installable** untuk staf & siswa (tanpa perlu app store / aplikasi mobile native).

---

### 1.3 Struktur Layanan & Kebijakan Komunikasi Harga (BMC v2.0)

Merujuk pada `07_BUSINESS_MODEL_CANVAS.md` (v2.0), TATAP menerapkan struktur layanan terkelola berikut **tanpa memajang tabel harga nominal kaku di kanal publik**:

| Komponen Layanan | Deskripsi Cakupan | Aturan Penyampaian (Publik vs Proposal) |
| :--- | :--- | :--- |
| **1. Biaya Aktivasi & Onboarding Layanan** *(One-Time Setup)* | Provisioning instance SaaS / subdomain White-Label atau instalasi Docker Managed On-Premise, Setup Wizard 6 langkah, pendampingan impor Excel Dapodik, bantuan enrollment wajah awal (pasca consent UU PDP), & pelatihan **10 Peran**. | **Publik/Deck:** Dijelaskan secara struktur tanpa angka nominal.<br>**Proposal:** Diisi Sales pada slot estimasi terstruktur sesuai mode deployment & kesiapan data sekolah. |
| **2. Langganan Layanan Terkelola** *(Recurring — Semesteran / Tahunan)* | Berjenjang sesuai kapasitas siswa dan pilihan mode (**SaaS `app.tatapabsen.id`** · **Dedicated White-Label `[namasekolah].tatapabsen.id`** · **Managed On-Premise**). Mencakup pemeliharaan engine, pembaruan format Dapodik/e-Rapor, backup harian terenkripsi, monitoring SLA, Dedicated WA Support Group, & operasional WA Gateway. | **Publik/Deck:** Arahkan prospek ke **AI Needs Advisor di `tatapabsen.id` → WhatsApp**.<br>**Proposal:** Diisi Sales pada slot estimasi terstruktur (opsi periode Semesteran / Tahunan & paket Yayasan Multi-Sekolah). |
| **3. Opsional Pengadaan Hardware Kiosk** *(Pass-Through)* | Opsional hanya jika sekolah membutuhkan bantuan pengadaan perangkat (Mini PC acuan Intel N100 16GB RAM NVMe SSD 512GB Ubuntu 24.04 LTS, Tablet Kiosk Android 10+ 4GB RAM, Stand, Webcam, aksesoris LAN). | **Publik/Deck:** Disebutkan sebagai opsi fleksibel (*pass-through*).<br>**Proposal Track B (BOS/SIPLah):** Dipisahkan tegas dari pos Layanan Software untuk tertib administrasi RAB/ARKAS. |
| **4. Opsional Enterprise Custom Add-on** *(Project Terpisah)* | Integrasi khusus tingkat yayasan (mis. integrasi pembayaran SPP atau sistem rapor internal yayasan) yang dikerjakan terpisah setelah layanan presensi inti berjalan stabil. | **Publik/Deck & Proposal:** Dicatat sebagai proyek terpisah dengan estimasi & jadwal tersendiri (eskalasi ke Product Owner). |

> **Larangan Keras Kebijakan Harga:**  
> - **DILARANG** mencantumkan nominal harga tetap di One-Pager, WA Sales Card, Pitch Deck publik, media sosial, maupun landing page.  
> - **DILARANG** menggunakan istilah lama *"Beli Putus"*, *"Perpetual License"*, *"AMC"*, atau *"tanpa biaya langganan"*.

---

### 1.4 Scope Guardrails Wajib (`09_SCOPE_BOUNDARY_AND_MODULE_MATRIX.md` v1.1)

| Status | Modul / Topik | Aturan Komunikasi Marketing & Sales |
| :--- | :--- | :--- |
| **IN-SCOPE v1.0.0-GA** | Data Master Workspace, Rombel & Tahun Ajaran (*Batch Promote*), Mapel & Roster, Kalender & Shift Dinamis, Guru Inval, Jurnal Mengajar Ringkas, Poin BK + SP 1–3 (kode verifikasi internal), Ekspor e-Rapor, Kiosk Face + Dynamic QR 10 dtk, Gate Pass, Approval Dokumen (QR verifikasi internal, bukan TTE legal), WA (WAHA + fallback Cloud API) + Magic Link, Koreksi Ber-audit, Consent UU PDP & Retensi 30 hari, Audit Log, Device Pairing, Lisensi Ed25519 & Backup terenkripsi, PWA staf/siswa. | Boleh ditampilkan penuh di Pitch Deck, Proposal, Konten Sosmed, dan Demo sebagai nilai inti layanan. |
| **POST-GA (DIKELUARKAN DARI v1.0)** | **GPS Self-Attendance (`F-25`/`S2`).** | **DILARANG** dipromosikan atau dijanjikan sebagai fitur paket v1.0.0-GA. |
| **OUT-OF-SCOPE — DITOLAK** | **Manajemen Nilai/Ujian (CBT)/LMS**, **Perpustakaan & Inventaris**, **TTE Legal (PSrE/BSrE)**, **Face Matching Offline**, **Penggabungan Akun Otomatis**, **Aplikasi Mobile Native (App Store/Play Store)**, **Blast Marketing WAHA**, & **Multi-Sekolah dalam 1 Instalasi/DB**. | **DILARANG KERAS** diklaim atau dijanjikan. Tekankan alasan positif: menjaga fokus, legalitas UU PDP, dan mencegah penolakan guru akibat input ganda. |
| **OUT-OF-SCOPE — CUSTOM ADD-ON** | **Manajemen SPP / Keuangan Sekolah.** | **DILARANG** diklaim sebagai fitur bawaan v1.0. Jika Yayasan meminta saat DM/demo, catat dengan tag `[FLAG: CUSTOM-ADDON-SPP]` sebagai **Enterprise Custom Add-on** terpisah pasca Go-Live dan teruskan ke **Product Owner**. |

---

## 2. Standar CTA & SLA Lead Handoff (Sosmed → Sales)

### 2.1 Standar CTA & Funnel Konversi (AI Needs Advisor → WhatsApp)

Seluruh konten media sosial mengarahkan prospek ke **AI Needs Advisor di `tatapabsen.id`** (untuk mendapat rekomendasi mode layanan SaaS / Dedicated White-Label / Managed On-Premise secara otomatis) yang langsung tersambung ke **WhatsApp Business resmi TATAP** dengan *Keyword Trigger*:

| Pilar Konten Sosmed | Rekomendasi CTA | Keyword Trigger WA |
| :--- | :--- | :--- |
| **Demo Alur Gerbang Cepat & Kiosk** | *"Cek mode layanan yang pas di `tatapabsen.id` (AI Needs Advisor) atau klik WA ketik `DEMO TATAP`."* | `DEMO TATAP` |
| **Edukasi Anti-Bolos JP / Poin BK / WA Ortu** | *"Dapatkan One-Pager TATAP & jadwalkan Live Demo 15 menit via `tatapabsen.id` / WA."* | `BROSUR TATAP` |
| **Edukasi Pengadaan BOS / SIPLah / Operator Dapodik** | *"Minta draf spesifikasi teknis & panduan layanan jalur BOS/SIPLah via WA."* | `SIPLAH BOS` |
| **Konten Yayasan Multi-Sekolah / White-Label** | *"Konsultasi Dedicated White-Label (`[namasekolah].tatapabsen.id`) & Enterprise SLA Yayasan."* | `YAYASAN TATAP` |

---

### 2.2 Data Minimum Kualifikasi Prospek (Mandatory Handoff Payload)

Sebelum Social Media Specialist menyerahkan prospek dari DM/Komentar/Form/AI Needs Advisor ke Sales Specialist, **6 data minimum wajib** (+ preferensi mode layanan) berikut harus terkumpul:

| No | Field Wajib | Format / Pilihan Standar | Fungsi bagi Sales |
| :--- | :--- | :--- | :--- |
| **1** | **Nama Sekolah / Yayasan** | Teks lengkap (mis. *SMPIT Al-Falah Bekasi* / *SMAN 2 Sleman*) | Validasi profil sekolah, NPSN, & cek duplikasi pipeline. |
| **2** | **Jenjang Pendidikan** | `SD` / `SMP` / `SMA` / `SMK` / `SIT` / `Yayasan Multi-Jenjang` | Menyesuaikan skenario demo (urgensi anti-bolos JP di SMP/SMA/SMK). |
| **3** | **Estimasi Jumlah Siswa** | `< 300` / `300–700` / `700–1.500` / `> 1.500` | Menentukan tier kapasitas layanan, mode deployment optimal, & jumlah titik Kiosk. |
| **4** | **Kota / Kabupaten** | Nama Kota/Kabupaten & Provinsi | Menentukan skema **Live Demo On-Site** vs **Live Demo Online** & pemetaan MKKS. |
| **5** | **Nama & Jabatan PIC** | Nama + No. WA + Jabatan (`Kepsek` / `Ketua Yayasan` / `Waka Kesiswaan` / `Waka Sarpras` / `Bendahara BOS` / `Operator TU` / `Guru BK`) | Menentukan otoritas keputusan (*Decision Maker* vs *Influencer*) & tier prioritas. |
| **6** | **Jalur Anggaran & Mode Layanan** | Anggaran: `Swasta/Yayasan` vs `BOS/SIPLah/Komite Negeri` · Mode: `SaaS` / `Dedicated White-Label` / `Managed On-Premise` / `Belum Tahu` | Menentukan template proposal (Track A vs Track B) & komposisi estimasi layanan. |

**Field Tambahan (Opsional tapi Dianjurkan):**
- **Sumber Kanal & Konten Pemicu:** (mis. *AI Needs Advisor `tatapabsen.id`*, *Reels Gerbang*, *Grup Operator Dapodik*).
- **Catatan Kebutuhan Khusus / Scope Flag:** (mis. `[FLAG: CUSTOM-ADDON-SPP]` atau `[FLAG: PERLU-HARDWARE-KIOSK]`).

#### Format Standar Tiket Handoff (Sosmed → Sales)
```text
[LEAD HANDOFF — TATAP]
Prioritas  : HOT / WARM / NURTURE
Sumber     : [AI Needs Advisor / IG DM / TikTok / Form / WA Keyword]
Sekolah    : [Nama Sekolah / Yayasan] ([Jenjang])
Lokasi     : [Kota/Kabupaten]
Jml Siswa  : [Estimasi]
PIC        : [Nama] — [Jabatan] ([No. WA])
Anggaran   : [Swasta/Yayasan | BOS/SIPLah | Belum Tahu]
Mode Minat : [SaaS | Dedicated White-Label | Managed On-Premise | Konsultasi]
Catatan    : [Pain point utama / Scope Flag jika ada]
```

---

### 2.3 Klasifikasi Prioritas Lead & SLA Respons Tim

Jam operasional standar SLA: **Senin–Jumat, 08:00–17:00 WIB** & **Sabtu, 08:00–13:00 WIB**. Lead di luar jam operasional dihitung mulai pukul **08:00 WIB** hari kerja berikutnya.

| Tier Lead | Kriteria Kualifikasi | SLA Handoff (Sosmed → Sales) | SLA Respons Pertama Sales | Target Aksi & Cadence Follow-Up |
| :--- | :--- | :--- | :--- | :--- |
| **HOT (P1)** | • **Decision Maker langsung** (Kepsek, Ketua Yayasan, Waka Kesiswaan/Sarpras, Bendahara BOS) **DAN** meminta jadwal demo / estimasi layanan / jalur SIPLah.<br>• Yayasan Multi-Sekolah atau sekolah ≥ 300 siswa yang siap evaluasi implementasi ≤ 60 hari. | **≤ 15 menit** (langsung push ke WA/kanal Sales) | **≤ 30 menit** (jam kerja) | Kunci jadwal **Live Demo 15 Menit** dalam ≤ 48 jam; kirim *One-Pager* sebagai pengantar. Follow-up: **H+1, H+3, H+7**. |
| **WARM (P2)** | • **Influencer internal** (Operator TU, Guru BK, Guru Mapel, Tim IT) yang aktif bertanya alur/estimasi/spek untuk diajukan ke pimpinan.<br>• Decision Maker yang masih membandingkan mode layanan atau merencanakan adopsi 2–4 bulan lagi. | **≤ 1 jam** (jam kerja) | **≤ 2 jam** (jam kerja) | Kirim *One-Pager Perbandingan* + arahkan simulasi rekomendasi mode layanan; bantu PIC menjadwalkan **Live Demo 15 Menit** bersama Kepala Sekolah/Waka. Follow-up: **H+2, H+5, H+10**. |
| **NURTURE (P3)** | • Pertanyaan generik tanpa identitas sekolah/PIC lengkap (*"berapa harganya?"*, *"info dong"*).<br>• Sekolah Negeri menunggu siklus RKAS/ARKAS semester depan.<br>• Bukan staf/pengambil keputusan sekolah. | Rekap *batch* harian pukul **16:30 WIB** *(Sosmed arahkan ke AI Needs Advisor `tatapabsen.id` / kualifikasi awal dulu)* | **≤ 1 hari kerja (24 jam)** *(jika kontak PIC sekolah valid)* | Masuk daftar *Nurture* (undangan demo kolektif MKKS/Operator & *re-engagement* **30–45 hari** sebelum jendela anggaran semester/tahun ajaran baru). |

---

### 2.4 Draf Skrip Pesan Pembuka WhatsApp Business (Konversi → Live Demo 15 Menit)

> **Aturan Skrip:** Jangan sebut nominal harga kaku atau klaim benchmark lulus uji (`FAR`, `ms` teruji) di pesan pembuka. Fokus pada **3 Mode Layanan Terkelola**, **alur fungsional nyata**, dan **undangan Live Demo 15 Menit**.

#### Skrip A — Hot Lead Swasta / Sekolah Islam Terpadu / Yayasan
*(Untuk Kepala Sekolah, Waka Kesiswaan, atau Ketua Yayasan)*

> Assalamu'alaikum / Selamat pagi/siang Bapak/Ibu **[Nama PIC]**, terima kasih telah menghubungi **TATAP** melalui **[Kanal Sosmed / AI Needs Advisor `tatapabsen.id`]**. Saya **[Nama Sales]** dari tim layanan sekolah TATAP.
>
> Untuk **[Nama Sekolah/Yayasan]** (estimasi **[Jumlah Siswa]** siswa), TATAP hadir sebagai **layanan presensi terkelola ujung ke ujung** — jadi sekolah tinggal terima beres tanpa perlu repot mengurus tim IT server sendiri. Tersedia mode **Dedicated White-Label (`[namasekolah].tatapabsen.id`)** lengkap dengan logo & kop resmi sekolah, **SaaS siap pakai**, hingga **Managed On-Premise** di server lokal sekolah.
>
> Sistem dirancang untuk verifikasi wajah cepat di gerbang (target `< 2 detik`), mendeteksi otomatis siswa **bolos jam tengah (`BOLOS_JP`)** lengkap dengan poin BK, serta mengirim notifikasi WhatsApp & **Magic Link** ke orang tua tanpa perlu instal aplikasi — semuanya dirancang patuh **consent tertulis UU PDP**.
>
> Agar Bapak/Ibu dapat melihat langsung alur gerbang, dashboard eksekutif, hingga notifikasi WA-nya, bolehkah kami jadwalkan **Live Demo singkat 15 menit** *(on-site dengan Demo Kit atau via Zoom)*?
>
> Kira-kira di **[Opsi Hari 1, mis. Rabu pukul 09.30]** atau **[Opsi Hari 2, mis. Kamis pukul 13.00]** mana yang paling nyaman untuk Bapak/Ibu?

---

#### Skrip B — Lead Jalur Sekolah Negeri (Dana BOS / SIPLah / Operator / MKKS)
*(Untuk Kepsek Negeri, Bendahara BOS, Waka Sarpras, atau Operator Dapodik)*

> Selamat pagi/siang Bapak/Ibu **[Nama PIC]** dari **[Nama Sekolah]**. Terima kasih telah menghubungi **TATAP**. Saya **[Nama Sales]** dari tim solusi sekolah TATAP.
>
> Sebagai informasi awal, TATAP diposisikan tegas sebagai **sistem pendamping (*companion system*) bagi Dapodik dan e-Rapor Kemendikbud** — jadi Operator TU cukup impor Excel Dapodik tanpa input ulang dari nol, dan rekap Sakit/Izin/Alpha akhir semester langsung siap diekspor ke format e-Rapor.
>
> Layanan TATAP dikelola penuh secara profesional (pemeliharaan sistem, pembaruan format Dapodik/e-Rapor, backup harian terenkripsi, & dukungan grup WA) dengan skema **kontrak layanan semesteran/tahunan** — tersedia opsi **SaaS**, **Dedicated White-Label**, maupun **Managed On-Premise** di server lokal sekolah. Pengadaannya dapat disesuaikan melalui jalur **SIPLah / Rekanan BOS** dengan pemisahan rapi antara pos layanan software dan opsional pengadaan perangkat Kiosk.
>
> Apakah berkenan kami jadwalkan **Live Demo 15 menit** bersama Bapak/Ibu dan tim (Kepsek / Waka Kesiswaan / Bendahara BOS) sekaligus menyiapkan draf estimasi & spesifikasi teknis RAB untuk **[Nama Sekolah]**? Di **[Opsi Hari 1]** atau **[Opsi Hari 2]** mana yang paling memungkinkan?

---

#### Skrip C — Warm Lead dari Komentar/DM "Minta Harga / Brosur" (Data Belum Lengkap)
*(Tanpa nominal harga kaku; kualifikasi 3 data inti + arahkan ke Demo 15 Menit)*

> Halo Bapak/Ibu **[Nama PIC]**, terima kasih sudah menghubungi **TATAP**! Saya **[Nama Sales]** siap membantu.
>
> TATAP menggunakan model **Layanan Terkelola (*Managed Service*)** semesteran/tahunan dengan 3 pilihan mode (**SaaS `app.tatapabsen.id`**, **Dedicated White-Label `[namasekolah].tatapabsen.id`**, atau **Managed On-Premise** di server sekolah), sehingga estimasi biayanya menyesuaikan kapasitas siswa, mode server yang dipilih, dan jumlah titik gerbang (ditambah opsional pengadaan hardware bila sekolah belum memiliki perangkat Kiosk). *(Terlampir One-Pager ringkasan alur TATAP).*
>
> Agar saya bisa menyiapkan estimasi layanan yang paling efisien untuk sekolah Bapak/Ibu *(atau Bapak/Ibu juga bisa mencoba simulasi cepat di AI Needs Advisor `tatapabsen.id`)*, boleh dibantu 3 info singkat ini?
> 1. **Nama Sekolah & Kota/Kabupaten:**
> 2. **Estimasi Jumlah Siswa & Jumlah Gerbang:**
> 3. **Preferensi Jalur Pengadaan:** (Swasta/Yayasan atau BOS/SIPLah)
>
> Setelah itu, kami siap mengadakan **Live Demo 15 menit** agar tim sekolah bisa menguji langsung alurnya!

---

#### Skrip D — Guardrail Response (Jika Prospek Menanyakan Fitur SPP, LMS/Ujian, TTE Legal, atau GPS)
*(Menjaga disiplin Scope Boundary `09` v1.1 & kepatuhan QA `08` v1.3)*

> Terima kasih pertanyaannya, Bapak/Ibu **[Nama PIC]**.
>
> Untuk versi utama TATAP (`v1.0`), kami memfokuskan layanan secara tajam pada **Keamanan Gerbang, Validasi Kehadiran per Jam Pelajaran (Anti-Bolos `BOLOS_JP`), Jurnal Mengajar Ringkas, Poin BK, dan Notifikasi WA Orang Tua** — sebagai *pendamping* **Dapodik & e-Rapor** agar guru tidak terbebani input ganda dan tim sekolah cepat beradaptasi.
>
> Terkait pertanyaan Bapak/Ibu:
> - **Integrasi SPP / Keuangan Yayasan:** Dicatat sebagai **Enterprise Custom Add-on** dengan penawaran & jadwal pengembangan terpisah setelah layanan presensi inti berjalan stabil.
> - **LMS / Input Nilai / Perpustakaan / TTE Legal (PSrE):** Tidak masuk lingkup v1.0 agar tidak menduplikasi e-Rapor Kemendikbud atau LMS yang sudah dipakai sekolah *(dokumen TATAP menggunakan QR Verifikasi Internal, bukan TTE legal PSrE)*.
> - **Absen GPS Mandiri:** Dijadwalkan untuk fase pasca-GA (di luar cakupan inti v1.0).
>
> Boleh kita jadwalkan **Live Demo 15 menit** untuk layanan inti gerbang & presensi terlebih dahulu, sambil kami catat kebutuhan khusus sekolah Bapak/Ibu untuk tim produk kami?

---

## 3. Koordinasi & Feedback Loop Lintas Tim

1. **Sinkronisasi Mingguan (Sales ↔ Social Media Specialist ↔ Head of Marketing):**
   - Sales Specialist melaporkan **3 keberatan prospek terbanyak**, distribusi minat **3 mode deployment** (SaaS vs Dedicated White-Label vs Managed On-Premise), serta konversi dari **AI Needs Advisor `tatapabsen.id`** setiap Jumat pukul 15:00 WIB.
2. **Eskalasi Scope, Custom Add-on & Kepatuhan Klaim (Sales → Product Owner):**
   - Permintaan di luar lingkup v1.0 (khususnya integrasi SPP yayasan) dicatat dengan tag `[FLAG: CUSTOM-ADDON]` ke Product Owner tanpa menjanjikan jadwal sepihak.
   - Pembaruan klaim performa/akurasi pada materi Sales hanya boleh dilakukan **setelah** Product Owner & QA mengonfirmasi kelulusan gate QA P0 di `08_RELEASE_NOTES_AND_QA_CHECKLIST.md`.
