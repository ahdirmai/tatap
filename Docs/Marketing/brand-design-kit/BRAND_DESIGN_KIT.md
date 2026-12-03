# TATAP — Brand Design Kit & Visual Identity Guidelines

**Versi Dokumen:** `1.0` (Selaras `v1.0.0-GA` On-Premise Edition)  
**Divisi:** Marketing (Brand & Social Media)  
**Sinkronisasi Sistem:** `Docs/Development Docs/04_UI_UX_DESIGN_SYSTEM_GLOSSY_BENTO_SWISS.md`, `07_BUSINESS_MODEL_CANVAS.md`, `01_PRODUCT_REQUIREMENTS_AND_USER_STORIES.md`, `06_USER_MANUAL_AND_SOP_SEKOLAH.md`, & `09_SCOPE_BOUNDARY_AND_MODULE_MATRIX.md`  
**Token CSS Terkait:** [`brand-tokens.css`](./brand-tokens.css)  
**Pratinjau Interaktif:** [`brand-kit-preview.html`](./brand-kit-preview.html)

---

## 1. Brand Foundation

### 1.1 Brand Essence
> **Cepat di Gerbang. Akurat di Kelas. Tenang di Rumah.**

**TATAP** berasal dari bahasa Indonesia *"tatap"* — tindakan paling alami manusia saat menyapa dan hadir. Di gerbang sekolah, siswa cukup menatap layar Kiosk selama **kurang dari 2 detik** tanpa antre, tanpa sentuh, dan tanpa kartu hilang; sistem langsung memverifikasi identitas secara biometrik, mengawasi konsistensi kehadiran hingga setiap Jam Pelajaran (JP), dan mengirim ketenangan nyata ke WhatsApp orang tua.

### 1.2 Brand Positioning
* **Kategori Produk:** *Smart School Gate & Academic Attendance Service* (Layanan Terkelola — 3 Mode: SaaS `app.tatapabsen.id`, Dedicated White-Label `[namasekolah].tatapabsen.id`, & Managed On-Premise).
* **Posisi Ekosistem Sekolah:** **Sistem Pendamping (*Companion System*) Dapodik & e-Rapor Kemendikbud** yang berfokus tajam pada **Kehadiran, Keamanan Gerbang, dan Kedisiplinan Siswa** — bukan pengganti SIAKAD atau LMS.
* **Model Layanan (Service, Bukan Jual Project):** Sekolah berlangganan **layanan operasional terkelola** (per semester / per tahun) tanpa harus membeli source code atau mengurus server sendiri. Tersedia 3 pilihan deployment dengan basis data terisolasi per sekolah: (1) **SaaS `app.tatapabsen.id`** (langsung pakai, tanpa white-label), (2) **Dedicated White-Label `[namasekolah].tatapabsen.id`** (logo, nama, & kop PDF sekolah di server terkelola TATAP), dan (3) **Managed On-Premise** (berjalan di Mini PC/server lokal sekolah tetap dengan pemeliharaan & dukungan penuh). Selama domain `tatapabsen.id` belum aktif, demo berjalan di Daytona preview URL.
* **Pembeda Utama (4 Pilar Produk):**
  1. **Face Recognition < 2 Detik:** Mesin biometrik *in-process* (Rust + ONNX + `pgvector`) berkecepatan lokal 300ms–650ms, lengkap dengan *liveness anti-spoofing* dan *fallback* Dynamic QR TOTP 10 detik.
  2. **Anti-Bolos Jam Tengah:** Validasi otomatis silang antara log gerbang pagi (`gate_logs`) dan presensi per Jam Pelajaran (`lesson_attendances`) dengan status otomatis `BOLOS_JP`, Gate Pass Piket, hingga Early Warning Radar & cetak Surat Peringatan (SP) BK dalam 1 klik.
  3. **Zero-App WA Magic Link Orang Tua:** Notifikasi WhatsApp otomatis (< 10 detik) dilengkapi tautan unik tanpa login/instal aplikasi untuk melihat foto *timestamp* anak dan mengirim surat izin/sakit.
  4. **Estetika Glossy Bento Swiss:** Antarmuka eksekutif modern yang langsung menaikkan citra sekolah unggulan di mata orang tua dan calon peserta didik baru (PPDB).

### 1.3 Tagline Sistem
| Tipe Tagline | Kalimat | Konteks Penggunaan |
| :--- | :--- | :--- |
| **Tagline Utama** | **Sekali Tatap, Hadir Tercatat.** | Hero landing page, bio media sosial, penutup video Reels/TikTok, cover Pitch Deck. |
| **Sub-Tagline Produk** | **Gerbang Cerdas Sekolah Modern — Tanpa Antre, Tanpa Bolos, Tanpa Ribet.** | Deskripsi produk di proposal sekolah, brosur/one-pager, dan profil LinkedIn. |
| **Alternatif (Kecepatan)** | **Absen Wajah < 2 Detik. Antrean Pagi Selesai.** | Kampanye video demo kecepatan & iklan segmen Kesiswaan/Piket. |
| **Alternatif (Orang Tua & Yayasan)** | **Bukti Hadir Langsung ke WhatsApp, Citra Sekolah Naik Kelas.** | Konten PPDB, presentasi Ketua Yayasan & Sekolah Swasta/SIT. |
| **Alternatif (Operator & BOS)** | **Sahabat Dapodik. Sekali Beli, Jadi Aset Sekolah.** | Konten komunitas Operator Dapodik, MKKS, dan pengadaan SIPLah/Dana BOS. |

### 1.4 Brand Archetype
* **Primary Archetype — *The Precision Architect* (Sage + Ruler):** Tegas, terstruktur, berbasis data akurat, rapi seperti desain Swiss, dan terpercaya untuk tata kelola institusi pendidikan.
* **Secondary Archetype — *The Modern Guardian* (Caregiver):** Melindungi keselamatan siswa sejak gerbang masuk hingga pulang dan memberi ketenangan instan kepada orang tua tanpa membuat mereka repot menginstal aplikasi baru.

### 1.5 Tone of Voice Matrix (Per Segmen Audiens)
Semua komunikasi TATAP menggunakan **Bahasa Indonesia profesional yang luwes, jernih, bebas jargon kosong, dan langsung pada bukti operasional**.

| Segmen Audiens | Karakter Suara (*Tone*) | Fokus Manfaat yang Ditekankan | Contoh Kalimat yang Tepat | Hindari |
| :--- | :--- | :--- | :--- | :--- |
| **Kepala Sekolah & Ketua Yayasan** | Eksekutif, strategis, visioner, lugas (*respectful & data-first*) | Citra sekolah modern & daya tarik PPDB, evaluasi kedisiplinan dalam 5 detik (Swiss KPI), TTE QR digital, efisiensi aset jangka panjang (*perpetual license*). | *"Pantau 94% kehadiran siswa dan jurnal guru dalam 5 detik dari satu layar eksekutif—dengan aset server milik sekolah sendiri."* | Bahasa terlalu santai/slang; istilah teknis Rust/ONNX berlebihan tanpa dampak bisnis. |
| **Waka Kesiswaan, Guru BK & Piket** | Tegas, solutif, empatik terhadap realitas lapangan | Penutupan celah bolos jam tengah (`BOLOS_JP`), kontrol Gate Pass izin keluar, poin tata tertib otomatis, cetak SP & panggilan orang tua 1 klik. | *"Siswa hadir di gerbang pagi tapi menghilang di jam ke-3? TATAP menandainya otomatis di Radar BK tanpa rekap manual."* | Menggurui cara mendidik siswa; nada menyalahkan sekolah atas kasus bolos. |
| **Operator TU / Dapodik & Guru Mapel/Wali Kelas** | Rekan kerja yang praktis, meringankan beban (*helpful peer*) | Impor Excel Dapodik, Batch Face Enrollment dari pas foto rapor (< 150ms/foto), kalender shift dinamis, guru inval, ekspor rekap format e-Rapor, anti kerja 2x. | *"Tidak perlu ketik ulang data siswa. Impor Excel Dapodik, masukkan folder pas foto rapor, dan ekspor rekap akhir semester siap salin ke e-Rapor."* | Mengklaim aplikasi akan menggantikan Dapodik/e-Rapor atau menambah tugas input nilai baru. |
| **Orang Tua / Wali Murid** | Hangat, menenangkan, transparan, sederhana (*reassuring*) | Notifikasi WhatsApp otomatis dengan foto bukti anak sampai sekolah/pulang, klik Magic Link tanpa instal aplikasi & tanpa lupa password. | *"Anak sudah sampai gerbang sekolah pukul 06.42. Cek foto buktinya langsung di WhatsApp—tanpa perlu unduh aplikasi baru."* | Bahasa birokratis yang kaku atau menakut-nakuti orang tua secara berlebihan. |

---

## 2. Messaging Guardrails (Kepatuhan Scope v1.0)

Berdasarkan **`09_SCOPE_BOUNDARY_AND_MODULE_MATRIX.md`**, seluruh konten media sosial, *copy* iklan, *script* video, dan materi penawaran wajib mematuhi pagar klaim berikut:

### 2.1 Yang WAJIB & BOLEH Diklaim (In-Scope v1.0)
* **Biometrik & Gerbang:** Face Recognition **< 2 detik** (*target internal 300ms–650ms di jaringan lokal LAN*), *anti-spoofing / liveness check* (FAR < 0,1%), suara sapaan otomatis, *fallback* **Dynamic QR Code TOTP** (berubah tiap 10 detik, anti-screenshot), serta **Offline-First** (tetap menyimpan presensi di Kiosk saat internet putus).
* **Akademik & Kedisiplinan:** Dukungan **8 Role** ekosistem sekolah, manajemen rombel & kenaikan kelas massal (*batch promote*), roster jadwal JP, kalender akademik & shift jam dinamis (upacara Senin, Jumat pulang cepat, jadwal Ramadan), penugasan **Guru Pengganti (*Inval*)**, **Jurnal Mengajar Digital ringkas** (2–3 baris topik ajar), deteksi otomatis **Bolos Jam Tengah (`BOLOS_JP`)**, **Gate Pass** izin keluar sementara, **Poin Tata Tertib & Generator PDF SP 1–3 / Surat Panggilan Orang Tua**, serta persetujuan surat tugas/dispensasi dengan **QR TTE Kepala Sekolah**.
* **Interoperabilitas & Kepemilikan:** **Impor Excel Dapodik**, **Batch Face Enrollment** dari folder pas foto (< 150ms/foto) atau rekam kamera 3 detik, **Ekspor Rekap Sakit/Izin/Alpha format e-Rapor Kemendikbud**, **Notifikasi WA otomatis (< 10 detik) + Magic Link Orang Tua**, **Setup < 30 menit** (Docker turnkey), kapasitas hingga **2.500 siswa** pada 1 Mini PC N100/Core i5, *auto-backup* malam hari, dan proteksi lisensi *Hardware UUID*.
* **Struktur Komunikasi Paket Layanan (Tanpa Nominal Kaku di Publik):**
  * **SaaS Siap Pakai (`app.tatapabsen.id`):** Langsung aktif di server TATAP tanpa white-label; biaya layanan paling efisien.
  * **Dedicated White-Label (`[namasekolah].tatapabsen.id`):** Subdomain, logo, dan kop PDF resmi sekolah di atas server terkelola TATAP.
  * **Managed On-Premise:** Berjalan di Mini PC / server & domain milik sekolah, tetap dikelola & diperbarui penuh oleh tim TATAP.
  * **Aturan CTA:** Landing page (`tatapabsen.id`) dan media sosial tidak memajang tabel harga nominal kaku — prospek diarahkan melalui **AI Needs Advisor → Chat WhatsApp** untuk mendapatkan rekomendasi paket & estimasi sesuai jumlah siswa dan jumlah gerbang.

### 2.2 Yang DILARANG Diklaim sebagai Fitur Bawaan (Out-of-Scope v1.0)
| Topik Terlarang di Klaim v1.0 | Aturan Komunikasi Marketing & Sosmed |
| :--- | :--- |
| **Manajemen Nilai, Ujian (CBT), Tugas & LMS / Pengganti e-Rapor** | **DILARANG KERAS** menyebut TATAP sebagai LMS, aplikasi ujian, atau pengganti e-Rapor. Jika ditanya di kolom komentar/DM, jawab: *"TATAP fokus 100% pada gerbang, presensi, dan kedisiplinan agar guru tidak kerja dua kali; rekap kehadiran akhir semester langsung siap diekspor ke e-Rapor Kemendikbud."* |
| **Pembayaran SPP & Keuangan Sekolah** | **DILARANG** menampilkan fitur SPP sebagai fitur standar dalam paket dasar v1.0. Jika Yayasan Swasta menanyakan integrasi SPP, arahkan dengan tepat: *"Untuk kebutuhan yayasan, integrasi sistem pembayaran SPP tersedia sebagai **Enterprise Custom Add-on** terpisah setelah sistem absensi inti berjalan."* |
| **Perpustakaan & Inventaris Aset Sekolah** | **DILARANG** menjanjikan modul perpustakaan, peminjaman buku, atau inventaris barang. |
| **Input Master Data Manual dari Nol** | Hindari narasi "isi data siswa satu per satu". Selalu tekankan prinsip *Single Source of Truth*: impor dari Excel Dapodik/EMIS. |

---

## 3. Logo System

### 3.1 Konsep Visual Logo TATAP
Logo **TATAP** menggabungkan tiga unsur fungsional produk dalam satu simbol geometris bergaya **Glossy Bento Swiss**:
1. **Squircle Bento Container (`rx="16"` pada grid `64×64`):** Merepresentasikan kartu Bento yang modern, ramah disentuh di layar Kiosk, dan berbingkai kokoh seperti gerbang sekolah.
2. **4 Sudut Viewfinder Biometrik:** Empat siku presisi yang secara instan dikenali sebagai bingkai deteksi wajah (*Face Recognition*) di kamera Kiosk.
3. **Monogram "T" Gerbang + Scan Beam Lime Glossy:** Palang atas huruf **"T"** berwarna **Lime Glossy** (`#D9F99D → #BEF264`) melambangkan sekaligus *garis pindai biometrik < 2 detik* dan *ambang gerbang sekolah modern*, dipisahkan oleh celah presisi Swiss (`3.5px`) di atas pilar vertikal kokoh — menghasilkan siluet monogram **T** sekaligus abstraksi tatapan wajah yang bersih.
4. **Wordmark Geometris Custom (`TATAP`):** Dibangun dari kurva vektor presisi (tanpa ketergantungan font sistem) dengan *optical kerning* ketat ala International Typographic Style.

### 3.2 Daftar Aset Vektor Resmi (`assets/`)
| File SVG | Varian | Permukaan Penggunaan | Catatan Teknis |
| :--- | :--- | :--- | :--- |
| [`assets/tatap-icon-dark.svg`](./assets/tatap-icon-dark.svg) | Icon Dark (Swiss Ink `#0F172A` + Lime Beam) | Kanvas terang (`#F4F5F7`, `#FFFFFF`), avatar media sosial, watermark sudut konten. | Varian ikon primer. Kontras internal 14,7:1. |
| [`assets/tatap-icon-light.svg`](./assets/tatap-icon-light.svg) | Icon Light (Lime Glossy `#BEF264` + Swiss Ink) | Latar gelap (`#0F172A`), overlay video Reels/TikTok gelap, slide gelap. | Menjaga visibilitas tinggi di atas foto/video teras sekolah. |
| [`assets/tatap-lockup-dark.svg`](./assets/tatap-lockup-dark.svg) | Horizontal Lockup Dark (`198×64`) | Website, header dokumen presentasi terang, carousel cover terang, email. | Varian lockup primer untuk mayoritas aset marketing. |
| [`assets/tatap-lockup-light.svg`](./assets/tatap-lockup-light.svg) | Horizontal Lockup Light (`198×64`) | Cover Pitch Deck gelap, Reels cover gelap, *end-card* video demo. | Wordmark putih murni `#FFFFFF` + ikon Lime Glossy. |
| [`assets/tatap-mark-mono.svg`](./assets/tatap-mark-mono.svg) | Monochrome Outline Mark (`64×64`) | Kop proposal cetak hitam-putih, dokumen pengadaan SIPLah/BOS, faktur/PDF cetak TU. | 100% solid `#0F172A`, nol gradien — tajam pada printer laser 300 dpi. |
| [`assets/favicon.svg`](./assets/favicon.svg) | Favicon Optical Bold (`64×64`) | Tab browser aplikasi web sekolah, link preview, shortcut Kiosk. | Stroke viewfinder & monogram dipertebal secara optik agar tetap tajam di `16×16px`. |

### 3.3 Clear Space & Ukuran Minimum
* **Zona Bebas (*Clear Space*):** Sisakan ruang kosong minimal **`0.25×` tinggi ikon (`16px` pada skala dasar `64px`)** di keempat sisi logo (setara tinggi palang huruf `T` pada wordmark). Tidak boleh ada teks, tepi kartu, atau badge yang masuk ke zona ini.
* **Ukuran Minimum Digital:**
  * Icon Only: minimal **`24×24px`** (untuk `16×16px` wajib gunakan `favicon.svg`).
  * Horizontal Lockup: minimal lebar **`104px`** (tinggi `~34px`).
* **Ukuran Minimum Cetak (Proposal/Brosur/Kartu Nama):**
  * Icon Only: minimal **`8 mm × 8 mm`**.
  * Horizontal Lockup: minimal lebar **`28 mm`**.

### 3.4 Do & Don't Penggunaan Logo
* **DO (Lakukan):**
  * Gunakan `tatap-lockup-dark.svg` pada kanvas `#F4F5F7` atau kartu `#FFFFFF`.
  * Gunakan `tatap-lockup-light.svg` di atas latar `#0F172A` atau foto gerbang yang sudah diberi *scrim* gelap minimal `rgba(15, 23, 42, 0.65)`.
  * Gunakan `tatap-mark-mono.svg` untuk semua dokumen cetak hitam-putih sekolah/BOS.
* **DON'T (Hindari):**
  * Jangan meregangkan (*stretch*), memiringkan, atau mengubah rasio aspek logo.
  * Jangan mengganti warna *Lime Beam* dengan warna di luar token resmi (misalnya biru neon atau merah) kecuali mode *monochrome*.
  * Jangan meletakkan `tatap-icon-light.svg` (Lime) langsung di atas latar putih polos tanpa konteks kontras.
  * Jangan menambahkan *drop shadow* pekat, *glow* berlebihan, atau *stroke* luar tambahan pada wordmark.

### 3.5 Aturan Co-Branding & White-Label Bersama Logo Sekolah
Sesuai **US-01 (Setup Wizard & White-Label)**, aplikasi TATAP dirancang untuk mengutamakan kebanggaan identitas masing-masing sekolah:
1. **Di Dalam Aplikasi & Kop Laporan PDF Sekolah:**
   * **Logo Sekolah + Nama Sekolah + NPSN** selalu menempati posisi **primer** (kiri atas header & tengah kop PDF resmi).
   * Tanda TATAP hanya hadir secara elegan di footer/halaman login sebagai *endorsement* kecil: `[tatap-icon-dark 16px] Didukung oleh TATAP` (opasitas 70%, teks `11px` `#64748B`).
2. **Pada Materi Co-Marketing / Studi Kasus / Demo Kit Sekolah:**
   * Gunakan pemisah garis vertikal Swiss (`1px solid rgba(15, 23, 42, 0.16)`, tinggi `32px`) di antara kedua logo: **`[Logo TATAP] | [Logo Sekolah / Yayasan]`**.
   * Tinggi optik kedua logo wajib disetarakan (jangan membuat logo TATAP lebih besar daripada lambang sekolah/yayasan).
   * Pada dokumen cetak hitam-putih sekolah, gunakan `tatap-mark-mono.svg`.

---

## 4. Color & Typography System (100% Sinkron Glossy Bento Swiss)

Seluruh nilai warna dan tipografi di bawah ini diturunkan langsung dari `04_UI_UX_DESIGN_SYSTEM_GLOSSY_BENTO_SWISS.md` dan tersedia sebagai variabel CSS di [`brand-tokens.css`](./brand-tokens.css).

### 4.1 Palet Warna Resmi
| Nama Token Visual | CSS Variable | Kode HEX / Nilai | Fungsi Utama & Aturan Kontras |
| :--- | :--- | :--- | :--- |
| **Cool Light Grey (Kanvas Utama)** | `--tatap-canvas` | `#F4F5F7` | Latar belakang utama aplikasi, carousel, pitch deck, dan halaman web (dapat dipadukan *mesh pastel* halus di area header). |
| **Bento White (Permukaan Kartu)** | `--tatap-surface` | `#FFFFFF` | Permukaan modul kartu Bento (`rounded-3xl`), batas `1px solid rgba(255,255,255,0.8)`, bayangan `0 10px 30px -10px rgba(15,23,42,0.06)`. |
| **Swiss Ink (Teks Primer & Dark Surface)** | `--tatap-ink` / `--tatap-surface-dark` | `#0F172A` | Judul, angka Swiss KPI, kapsul navigasi aktif, dan permukaan kartu gelap berwibawa. |
| **Slate Metadata** | `--tatap-ink-muted` | `#64748B` | Label kartu, keterangan waktu, metadata tabel, dan teks pendukung `12px–13px`. |
| **Lime Glossy (Aksen Primer)** | `--tatap-lime-soft` / `--tatap-lime` | `#D9F99D` / `#BEF264` | Highlight KPI positif, CTA utama, indikator *progress*, dan *scan beam* Kiosk. **Wajib dipasangkan teks `#0F172A`** (kontras ~14,7:1; **jangan** pakai teks putih di atas Lime). |
| **Sage Pastel (Hadir / On-Time)** | `--tatap-sage-bg` / `--tatap-sage-text` | `#DCFCE7` / `#166534` | Status *Hadir / On-Time*, indikator *Rust Biometric Engine Online*, dan konfirmasi sukses gerbang. |
| **Lemon Amber (Terlambat / Izin)** | `--tatap-amber-bg` / `--tatap-amber-text` | `#FEF08A` / `#854D0E` | Status *Terlambat*, pengajuan *Izin/Sakit*, dan badge *Gate Pass* aktif. |
| **Soft Coral (Alpha / Bolos JP)** | `--tatap-coral-bg` / `--tatap-coral-text` | `#FEE2E2` / `#991B1B` | Peringatan *Alpha*, status merah **`BOLOS_JP`** (bolos jam tengah), dan Early Warning Radar BK. |

#### Proporsi Komposisi Warna (Aturan 65 / 20 / 10 / 5)
* **65% Netral Terang:** `#F4F5F7` + `#FFFFFF` — menjaga ruang napas luas, bersih, dan tidak melelahkan mata di layar tablet maupun feed Instagram.
* **20% Swiss Ink (`#0F172A` + `#64748B`):** Ketegasan tipografi, hierarki data, dan tombol/kapsul aktif.
* **10% Lime Glossy (`#D9F99D` / `#BEF264`):** Titik fokus mata (*focal point*) pada angka kecepatan, tombol aksi, dan sorotan keunggulan.
* **5% Semantic Pastels (Sage / Amber / Coral):** Hanya untuk status kehadiran, radar peringatan, dan bukti perbandingan agar makna warna tidak tercemar oleh dekorasi sembarangan.

### 4.2 Sistem Tipografi
* **Font Utama:** **`Plus Jakarta Sans`** (prioritas utama untuk karakter lokal Indonesia modern & geometris) dengan alternatif setara **`Inter`**.
* **Font Teknis / Data Log (Opsional):** `JetBrains Mono` untuk kode status (`BOLOS_JP`, `GATE_PASS`, `product_uuid`, latency `420ms`).
* **Aturan Wajib Angka:** Selalu aktifkan **`font-variant-numeric: tabular-nums`** pada seluruh angka KPI, persentase, jam masuk, dan tabel agar digit sejajar vertikal presisi.

| Level Tipografi | Ukuran | Weight | Tracking | Line-Height | Contoh Penggunaan |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Swiss KPI Display** | `48px – 64px` | `700 (Bold)` | `-0.04em` | `1.0` | `< 2 dtk`, `94%`, `2.500`, `0 Antrean` |
| **Headline (H1)** | `32px – 36px` | `700 (Bold)` | `-0.03em` | `1.12` | Judul cover carousel, slide utama Pitch Deck |
| **Section Title (H2)** | `22px – 24px` | `700 (Bold)` | `-0.02em` | `1.2` | Judul kartu Bento, sub-bab proposal |
| **Card Title (H3)** | `16px – 18px` | `600 (SemiBold)` | `-0.01em` | `1.3` | Judul fitur, nama siswa pada kartu Kiosk |
| **Body Copy** | `14px – 15px` | `400 / 500` | `0em` | `1.55` | Penjelasan fitur, copy caption kartu |
| **Label & Metadata** | `12px – 13px` | `500 / 600` | `+0.02em` | `1.35` | Badge status pastel, timestamp, sub-label `#64748B` |

### 4.3 Bentuk, Elevasi & Aksen Khas
* **Sudut Kartu Bento:** `24px` (`rounded-3xl` / `--tatap-radius-card`); kartu bersarang di dalam bento memakai `16px` (`--tatap-radius-inner`).
* **Floating Pill Navigation & Tag:** Kapsul penuh (`rounded-full` / `9999px`), permukaan `#FFFFFF/80` dengan `backdrop-blur-md` (`12px`), item aktif kapsul hitam `#0F172A` teks putih.
* **Dot-Matrix Chart & Live Status Pulse:** Elemen dekoratif fungsional khas TATAP adalah **grid titik kehadiran (Dot-Matrix)** dan **titik hijau aktif (Sage `#16A34A`)** yang melambangkan *Rust Biometric Engine Online* — hindari ilustrasi kartun vektor generik!

---

## 5. Visual Application & Template Specifications

Seluruh desain konten media sosial dan kolateral penjualan menggunakan struktur **Bento Grid** yang modular agar produksi cepat dan konsisten lintas tim.

### 5.1 Spesifikasi Template Sosial Media

#### Template A — Reels / TikTok / Shorts Cover (`9:16` · `1080 × 1920 px`)
* **Safe Zone Wajib:**
  * Margin atas bebas UI: `220px`; Margin bawah bebas caption/tombol: `420px`; Margin kanan bebas tombol like/share: `160px`; Margin kiri: `80px`.
  * Area tengah **`1080 × 1080px` (`y: 420–1500px`)** harus memuat judul utama dan objek visual agar tetap utuh saat terpotong menjadi *grid thumbnail 3:4 / 1:1* di profil Instagram!
* **Struktur Layout:**
  1. Latar gelap `#0F172A` atau foto/frame video asli Kiosk gerbang dengan *gradient scrim* gelap di atas & bawah.
  2. **Floating Pill Tag** di atas area aman: misal `● FACE REC < 2 DETIK` (Lime Glossy `#BEF264`, teks `#0F172A`).
  3. **Swiss Headline (maks. 5–7 kata, 2 baris):** huruf tebal putih dengan 1 frasa kunci di-highlight kotak/teks **Lime Glossy**.
  4. **Kiosk Viewfinder Overlay** di sekitar wajah/tablet atau kartu mini **Bento Proof Badge** (`420ms · OFFLINE-READY`) di bagian bawah area aman.
  5. Lockup `tatap-lockup-light.svg` kecil di pojok atas kiri (`y: 230px`).

#### Template B — Carousel Bento Swiss (`4:5` · `1080 × 1350 px` & `1:1` · `1080 × 1080 px`)
* **Kanvas:** `#F4F5F7` dengan *subtle pastel mesh* di sudut atas. Padding luar tetap **`64px`**, jarak antar kartu Bento (**gutter**) **`20px`**.
* **Slide 1 (Cover):**
  * Top Bar miniatur **Floating Pill** menampilkan logo `tatap-lockup-dark.svg` + pill kategori (`ANTI-BOLOS JP` / `SAHABAT DAPODIK`) + indikator slide `01/06`.
  * Headline utama 2–3 baris di kiri atas (`Plus Jakarta Sans Bold`, `#0F172A`).
  * 2–3 modul Bento asimetris di bawahnya: 1 kartu **KPI raksasa** (misal `0` Antrean atau `< 2 dtk`), 1 kartu **Status Pill / Mini Mockup UI**, dan 1 kapsul ajakan geser (`Geser →`).
* **Slide 2–5 (Isi Edukasi / Alur SOP):**
  * Maksimal **1 ide inti + 2 kartu Bento** per slide agar tidak padat teks.
  * Gunakan kartu putih `#FFFFFF` untuk informasi normal, kartu `#0F172A` untuk fakta/kontras tajam, dan badge warna pastel (Sage/Amber/Coral) untuk menunjukkan transisi status (`HADIR_GERBANG → BOLOS_JP → RADAR BK`).
* **Slide Terakhir (CTA Conversion):**
  * Kartu **Lime Glossy (`--tatap-lime-gradient`)** dominan berisi ajakan jelas (*"Jadwalkan Live Demo Gratis di Sekolah Anda"*), tombol pill hitam `#0F172A` (*"DM / Klik Link di Bio"*), dan *trust strip* di bawah (`Sekali Beli · Server Lokal · Siap Dapodik & e-Rapor`).

#### Template C — Comparison Card (`4:5` & `1:1` — *TATAP vs Fingerprint / SaaS Berlangganan*)
* **Layout 2 Kolom Bento Berdampingan:**
  * **Kolom Kiri (Cara Lama — Kartu `#FFFFFF` sedikit diredam + Badge Soft Coral `#FEE2E2`):** Fokus pain-point faktual (antre jari 10–15 menit, jari basah/kotor gagal scan, bisa bolos setelah jam ke-1, atau biaya SaaS per siswa tiap bulan).
  * **Kolom Kanan (Dengan TATAP — Kartu `#0F172A` + Header/Accent Lime Glossy `#BEF264` & Badge Sage `#DCFCE7`):** Kontras bukti nyata (`< 2 detik`, *touchless*, deteksi `BOLOS_JP` otomatis, WA Magic Link tanpa aplikasi, *perpetual license* aset sekolah).
* **Aturan Etika Perbandingan:** Bandingkan **metode/kategori** (*fingerprint konvensional* / *absensi manual* / *model langganan per siswa*), jangan pernah menyebut atau menjelekkan merek kompetitor secara spesifik.

#### Template D — Swiss KPI Spotlight (`1:1` & `4:5`)
* Dirancang khusus untuk *shareable stat* di LinkedIn, grup MKKS, dan Instagram Feed:
  * Satu angka Swiss raksasa **`120px–160px`** (`-0.04em`, `tabular-nums`) di dalam kartu Lime Glossy atau Swiss Ink (contoh: **`< 2 dtk`**, **`2.500`**, **`10 dtk`**, **`< 30 mnt`**).
  * 1 kalimat konteks pendek (maks. 12 kata) + mini *Dot-Matrix* atau badge status di bawahnya.

#### Template E — WA Magic Link & Kiosk Showcase Frame
* Mockup bingkai HP (tampilan pesan WhatsApp orang tua + kartu Magic Link bersih dengan foto *timestamp* & tombol `Ajukan Izin/Sakit`) atau bingkai Tablet Kiosk (frame kamera menyala hijau `#BEF264` + slide-up profil siswa `Nama · Kelas · 06:42 WIB`).
* Wajib menyamarkan/menggunakan foto & nama siswa fiktif untuk perlindungan privasi anak (*child privacy compliance*).

---

### 5.2 Arahan Visual untuk Sales Collateral (Selaras `SALES_COLLATERAL_AND_HANDOFF_SPEC.md`)
Agar pengalaman calon klien konsisten dari media sosial hingga ruang rapat Kepala Sekolah, tim Sales & Desain mengacu pada standar 6 aset kolateral B2B berikut:

1. **Cover & Master Pitch Deck 15 Menit (`16:9` · `1920 × 1080 px`):**
   * **Cover Utama:** Latar `#0F172A` (varian eksekutif Yayasan/Kepsek) atau `#F4F5F7` (varian siang/cetak), lockup TATAP di kiri atas, judul Swiss bold di kiri tengah, dan komposisi 3 kartu Bento di sisi kanan (`< 2 Detik`, `0 Aplikasi Ortu`, `30 Menit Setup`).
   * **10–12 Master Slide Modular:** Maksimal 3 kartu Bento per slide di atas kanvas `#F4F5F7`, mencakup pain point gerbang & bolos JP, alur 4 lapis kehadiran, mockup Kiosk & Executive Dashboard, arsitektur On-Premise/Offline-First, perbandingan jalur Swasta vs BOS/SIPLah, serta slide harga.
   * **Slide Harga & Paket:** Sorot **Paket Turnkey Bundling (Rp 15–28 jt)** dengan kartu `#0F172A` + badge `REKOMENDASI TERIMA BERES` (Lime Glossy), berdampingan dengan **Lisensi Software Perpetual (Rp 7,5–15 jt)** dan catatan transparan **AMC Tahun ke-2 (Rp 2,5–4,5 jt/thn)**.
2. **Template Proposal Penawaran — Track A (Swasta / SIT / Yayasan · `A4` Portrait):**
   * Cover formal-modern *Glossy Bento Swiss* dengan slot co-branding `[Logo TATAP] | [Logo Yayasan/Sekolah]`.
   * Menekankan citra sekolah unggulan/PPDB, keamanan siswa, transparansi WA Magic Link, opsi bundling multi-jenjang yayasan, timeline setup 30 menit + training 8 role, dan lembar persetujuan/PO.
3. **Kop & Template Proposal Teknis — Track B (Pengadaan SIPLah / Dana BOS / Negeri · `A4` `210 × 297 mm`):**
   * **Margin:** Atas/Bawah `20 mm`, Kiri/Kanan `20 mm`; siap cetak warna & hitam-putih.
   * **Header Kop:** Lockup `tatap-lockup-dark.svg` (PDF warna) atau `tatap-mark-mono.svg` + judul `TATAP` (cetak B&W TU/SPJ BOS) di kiri; nomor surat, tanggal, & jalur pengadaan di kanan, dipisahkan hairline `1pt solid #0F172A` + strip Lime `#BEF264` (`3pt`).
   * **Struktur Siap Audit RAB:** Pisahkan secara visual item **Lisensi Software Perpetual** vs **Hardware Turnkey** (Mini PC Intel N100 RAM 16GB SSD 512GB, Tablet Kiosk, Stand, Webcam Wide-Angle), tegaskan kepatuhan *companion system* Dapodik & e-Rapor, serta angka biaya wajib `tabular-nums` rata kanan.
4. **One-Pager Perbandingan 3 Kolom (`A4` PDF `< 2 MB` + Digital `4:5`):**
   * Matriks Bento 3 kolom (**TATAP** vs **Fingerprint Konvensional** vs **SaaS Berlangganan Per-Siswa**) membandingkan kecepatan antrean, deteksi `BOLOS_JP`, WA berfoto tanpa aplikasi, ketahanan *offline*, kepemilikan data & biaya 3 tahun, serta Poin BK & ekspor e-Rapor.
5. **Identitas Visual Demo Kit Portabel (Print-Ready + UI Asset):**
   * **Stiker/Skin Branding** (`tatap-lockup-light.svg` / `tatap-icon-dark.svg`) untuk bodi Mini PC & Kiosk Stand.
   * **Kiosk Idle/Welcome Screen (`16:9` / `9:16`):** Latar `#0F172A` + bingkai viewfinder Lime Glossy bertuliskan `"TATAP Live Demo — Scan < 2 Detik"`.
   * **Kartu Pelajar Demo (PVC/Lanyard):** Tata letak Swiss bersih untuk uji simulasi *Dynamic QR TOTP* 10 detik.
   * **Table Tent A5 (Cetak):** Berisi QR simulasi **WA Magic Link Orang Tua** agar Kepala Sekolah dapat langsung memindai dari HP beliau saat sesi demo.
6. **WhatsApp Sales Card & Digital Flyer (`9:16` & `4:5` · PNG/JPG Ringan):**
   * Jembatan visual 1 layar dari DM/Komentar Sosmed ke chat WA Sales: 3 keunggulan utama, penjangkaran nilai *"Mulai Rp 7,5 Jt — Sekali Beli"*, badge `Dapodik & e-Rapor Ready`, dan tombol visual CTA **Live Demo 15 Menit**.

---

## 6. Checklist Quality Control Aset Sebelum Publikasi
Sebelum mempublikasikan desain apa pun (sosmed maupun kolateral), pastikan 6 poin berikut lolos:
1. [ ] **Token Warna 100% Akurat:** Kanvas `#F4F5F7`, kartu `#FFFFFF`, aksen `#D9F99D`/`#BEF264`, teks `#0F172A` (nol teks putih di atas Lime).
2. [ ] **Angka Presisi (`tabular-nums`):** Semua statistik KPI memakai tracking `-0.04em` dan rata rapi.
3. [ ] **Patuh Scope v1.0:** Tidak ada janji modul LMS/Nilai/Perpustakaan/SPP bawaan.
4. [ ] **Clear Space Logo Terjaga:** Varian logo sesuai kontras latar (`dark` untuk terang, `light` untuk gelap, `mono` untuk cetak B&W).
5. [ ] **Safe Zone Platform Aman:** Khusus Reels/TikTok, teks inti tidak tertutup tombol kanan atau caption bawah.
6. [ ] **Privasi Siswa Terjaga:** Foto wajah/nama siswa/nomor WA orang tua pada mockup memakai data fiktif atau sudah mendapat izin resmi.
