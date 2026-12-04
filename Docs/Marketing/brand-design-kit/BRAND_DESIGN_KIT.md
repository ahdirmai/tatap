# TATAP — Brand Design Kit & Visual Identity Guidelines

**Versi Dokumen:** `2.0` *(Diselaraskan ke BMC v2.0 Managed Service Edition + QA Gate `08` v1.3 + Scope Matrix `09` v1.1)*  
**Status Produk:** Pra-Rilis · Target **`v1.0.0-GA`**  
**Divisi:** Marketing (Brand & Social Media)  
**Sinkronisasi Sistem:** `Docs/Development Docs/04_UI_UX_DESIGN_SYSTEM_GLOSSY_BENTO_SWISS.md`, `07_BUSINESS_MODEL_CANVAS.md` (v2.0), `08_RELEASE_NOTES_AND_QA_CHECKLIST.md` (v1.3), & `09_SCOPE_BOUNDARY_AND_MODULE_MATRIX.md` (v1.1)  
**Token CSS Terkait:** [`brand-tokens.css`](./brand-tokens.css)  
**Pratinjau Interaktif:** [`brand-kit-preview.html`](./brand-kit-preview.html)

---

## 1. Brand Foundation

### 1.1 Brand Essence
> **Cepat di Gerbang. Akurat di Kelas. Tenang di Rumah.**

**TATAP** berasal dari bahasa Indonesia *"tatap"* — tindakan paling alami manusia saat menyapa dan hadir. Di gerbang sekolah, siswa cukup menatap layar Kiosk untuk verifikasi wajah yang dirancang cepat (**target < 2 detik**) tanpa antre dan tanpa sentuh; sistem memvalidasi konsistensi kehadiran hingga setiap Jam Pelajaran (JP), serta mengirim ketenangan ke WhatsApp orang tua tanpa perlu menginstal aplikasi baru.

### 1.2 Brand Positioning (BMC v2.0 — Managed Service Edition)
* **Kategori Produk:** *Smart School Gate & Academic Attendance Service* (**Managed Service / Layanan Terkelola**, *Jual Service, Bukan Jual Project*).
* **Posisi Ekosistem Sekolah:** **Sistem Pendamping (*Companion System*) Dapodik & e-Rapor Kemendikbud** yang berfokus tajam pada **Kehadiran, Keamanan Gerbang, Kedisiplinan Siswa, dan Kepatuhan Privasi (UU PDP)** — bukan pengganti SIAKAD atau LMS.
* **Model Layanan (1 Engine Single-Tenant, Isolasi Database per Sekolah, 3 Mode Deployment):**
  1. **SaaS Siap Pakai (`app.tatapabsen.id`):** Berjalan di server terkelola TATAP tanpa white-label — aktivasi tercepat dan biaya layanan paling efisien.
  2. **Dedicated White-Label (`[namasekolah].tatapabsen.id`):** Berjalan di server terkelola TATAP dengan subdomain, logo, warna aksen, dan kop PDF resmi sekolah.
  3. **Managed On-Premise (Server & Domain Sekolah):** Berjalan di Mini PC/server lokal di gedung sekolah untuk kecepatan LAN penuh & penyimpanan data fisik di sekolah, tetap di bawah kontrak layanan aktif & lisensi offline **Ed25519** terkelola.
* **Kebijakan Komunikasi Harga Publik:** Di landing page (`tatapabsen.id`), media sosial, One-Pager, dan WA Sales Card, **harga tidak ditampilkan dalam angka nominal tetap**. Seluruh calon sekolah diarahkan melalui **AI Needs Advisor di `tatapabsen.id` → WhatsApp** untuk mendapatkan estimasi layanan terstruktur (Biaya Aktivasi & Onboarding + Langganan Layanan Terkelola Semesteran/Tahunan + opsional hardware pass-through + opsional *Enterprise Custom Add-on*).
* **Pembeda Utama (4 Pilar Produk):**
  1. **Verifikasi Gerbang Cepat & Fleksibel:** Dirancang untuk verifikasi wajah cepat (**target < 2 detik**) melalui **Laravel 12 + Rust Biometric Service** (`YuNet` + `SFace 128-d` + `MiniFASNet v2`, *exact scan* `pgvector` tanpa HNSW), mekanisme deteksi *anti-spoofing* (PAD), *fallback* **Dynamic QR TOTP 10 detik** (diterbitkan sisi server), serta antrean *provisional* terenkripsi (`IndexedDB`, maks. 500 event / 24 jam) saat koneksi terputus.
  2. **Anti-Bolos Jam Tengah (`BOLOS_JP`):** Validasi otomatis silang antara log gerbang pagi (`gate_events`) dan presensi per Jam Pelajaran (`teaching_sessions`), *Gate Pass* piket, hingga *Early Warning Radar* & generator PDF Surat Peringatan (SP 1–3) dengan **QR Verifikasi Internal**.
  3. **Zero-App WA Magic Link Orang Tua:** Dirancang dengan target pengiriman notifikasi WhatsApp *real-time* via **WAHA** (khusus transaksional sekolah, nol blast marketing; *fallback* resmi Meta Cloud API) disertai *Magic Link* (valid 24 jam, sekali tukar sesi, isolasi lintas-anak) untuk cek foto kehadiran dan ajukan izin/sakit tanpa instal aplikasi.
  4. **Estetika Glossy Bento Swiss & Kepatuhan UU PDP:** Antarmuka eksekutif modern untuk **10 Peran Kanonik (multi-role)**, dilengkapi **consent tertulis UU PDP**, retensi otomatis foto *capture* 30 hari, *audit log append-only*, serta backup terenkripsi harian.

### 1.3 Tagline Sistem
| Tipe Tagline | Kalimat | Konteks Penggunaan |
| :--- | :--- | :--- |
| **Tagline Utama** | **Sekali Tatap, Hadir Tercatat.** | Hero `tatapabsen.id`, bio media sosial, penutup Reels/TikTok, cover Pitch Deck. |
| **Sub-Tagline Produk** | **Layanan Gerbang Cerdas & Presensi Akademik — Terima Beres Tanpa Tim IT Server.** | Deskripsi produk di proposal, One-Pager, dan profil LinkedIn. |
| **Alternatif (Kecepatan)** | **Dirancang untuk Verifikasi Gerbang < 2 Detik. Antrean Pagi Terkendali.** | Kampanye video demo alur Kiosk & segmen Kesiswaan/Piket. |
| **Alternatif (Orang Tua & Yayasan)** | **Bukti Hadir Langsung ke WhatsApp, Citra Sekolah Naik Kelas.** | Konten PPDB, presentasi Ketua Yayasan & Sekolah Swasta/SIT (mode White-Label). |
| **Alternatif (Operator & Pengadaan)** | **Sahabat Dapodik & e-Rapor. Layanan Terkelola 3 Mode Server.** | Konten komunitas Operator Dapodik, MKKS, & pengadaan kontrak layanan sekolah/SIPLah. |

### 1.4 Brand Archetype
* **Primary Archetype — *The Precision Architect* (Sage + Ruler):** Tegas, terstruktur, patuh pada tata kelola data & UU PDP, rapi seperti desain Swiss, dan terpercaya bagi institusi pendidikan.
* **Secondary Archetype — *The Modern Guardian* (Caregiver):** Mengawal keselamatan siswa sejak gerbang masuk hingga pulang dan memberi ketenangan instan kepada orang tua tanpa membuat mereka repot menginstal aplikasi baru.

### 1.5 Tone of Voice Matrix (Per Segmen Audiens)
Semua komunikasi TATAP menggunakan **Bahasa Indonesia profesional yang luwes, jujur terhadap status QA/scope, bebas jargon kosong, dan fokus pada alur operasional nyata**.

| Segmen Audiens | Karakter Suara (*Tone*) | Fokus Manfaat yang Ditekankan | Contoh Kalimat yang Tepat | Hindari |
| :--- | :--- | :--- | :--- | :--- |
| **Kepala Sekolah & Ketua Yayasan** | Eksekutif, strategis, transparan, lugas | Terima beres tanpa tim IT server, pilihan 3 mode layanan (SaaS / Subdomain White-Label / Managed On-Premise), citra PPDB *Glossy Bento Swiss*, evaluasi cepat 10 peran, QR verifikasi internal dokumen, & estimasi terukur lewat AI Needs Advisor. | *"Kelola kedisiplinan siswa dan jurnal guru dari satu dashboard modern—dengan layanan terkelola penuh, baik di subdomain sekolah Anda maupun server lokal."* | Menyebut harga tetap publik, menyebut "beli putus", atau menyebut QR sebagai TTE legal/PSrE. |
| **Waka Kesiswaan, Guru BK & Piket** | Tegas, solutif, empatik pada dinamika lapangan | Penutupan celah bolos jam tengah (`BOLOS_JP`), *Gate Pass* izin keluar, *ledger* poin tata tertib ber-audit, generator PDF SP 1–3 dengan kode verifikasi internal. | *"Siswa scan di gerbang pagi tapi tidak ada di kelas jam ke-3? Sistem menandainya otomatis sebagai BOLOS_JP untuk tindak lanjut piket dan BK."* | Menggurui cara mendidik siswa atau mengklaim metrik akurasi sebelum lulus QA gate. |
| **Operator TU / Dapodik & Guru (Mapel/Wali Kelas)** | Rekan kerja praktis yang meringankan kerja admin | Impor Excel/CSV Dapodik + review kandidat duplikat, *Data Master Workspace*, *batch promote*, kalender shift dinamis, guru *inval*, jurnal mengajar ringkas, ekspor rekap format e-Rapor, & dukungan WA Group selama kontrak aktif. | *"Cukup impor Excel Dapodik tanpa ketik ulang massal, kelola shift Ramadan/upacara, dan ekspor rekap akhir semester siap salin ke e-Rapor."* | Mengklaim aplikasi menggantikan Dapodik/e-Rapor atau menjanjikan input nilai/LMS. |
| **Orang Tua / Wali Murid** | Hangat, menenangkan, menjaga privasi | Notifikasi WA transaksional otomatis saat anak masuk/pulang, buka *Magic Link* tanpa instal aplikasi & tanpa password, consent tertulis UU PDP, dan isolasi privasi per anak. | *"Terima kabar kehadiran anak langsung di WhatsApp lengkap dengan tautan aman untuk cek bukti foto dan kirim surat sakit—tanpa instal aplikasi baru."* | Bahasa birokratis kaku atau narasi *blast* promosi melalui WA gateway sekolah. |

---

## 2. Messaging Guardrails (Kepatuhan BMC v2.0, `08` v1.3 & `09` v1.1)

Seluruh konten media sosial, *copy* iklan, *script* video, collateral Sales, dan halaman `tatapabsen.id` **wajib mematuhi pagar klaim kanonik** berikut:

### 2.1 Larangan Klaim Benchmark Prematur & Model Bisnis Lama
| Kategori Larangan | Yang DILARANG Ditulis / Diklaim | Pengganti Kanonik yang WAJIB Dipakai |
| :--- | :--- | :--- |
| **Model Bisnis Lama** | *"Beli Putus"*, *"Perpetual License"*, *"Sekali Beli"*, *"Mulai Rp 7,5–15 jt"*, *"Turnkey Rp 15–28 jt"*, *"AMC Rp 2,5–4,5 jt"*, *"Tanpa biaya langganan"*. | **Managed Service / Layanan Terkelola** dengan 3 mode deployment (**SaaS `app.tatapabsen.id`**, **Dedicated White-Label `[namasekolah].tatapabsen.id`**, **Managed On-Premise**). Tanpa harga nominal publik; arahkan ke **AI Needs Advisor di `tatapabsen.id` → WhatsApp**. |
| **Benchmark Prematur (`08` v1.3 & `09` §4.5)** | Mengklaim angka uji seolah sudah lulus QA (`FAR < 0,1%`, `300–650 ms LAN`, `< 150 ms/foto`, `anti-spoofing teruji`, `WA < 10 detik teruji`, `v1.0 Ready`). | Status rilis: **Belum dirilis (target `v1.0.0-GA`)**. Gunakan frasa **"dirancang untuk / target rancangan"** (mis. *"dirancang untuk verifikasi gerbang cepat (target < 2 detik)"*, *"target pengiriman notifikasi real-time"*, *"dilengkapi mekanisme deteksi anti-spoofing"*) dan fokus pada alur fungsional nyata. |
| **Fakta Teknis Usang** | *"8 Role"*, *"QR TTE Kepala Sekolah"*, *"Laravel for Rust"*, *"Single Binary"*, *"512-d HNSW"*, *"Face recognition offline"*, *"GPS self-attendance v1.0"*. | **10 Peran Kanonik (multi-role)**; **QR Verifikasi Internal Dokumen (bukan TTE legal / PSrE)**; **Laravel 12 + Rust Biometric Service (YuNet + SFace 128-d + MiniFASNet v2, exact scan `pgvector` tanpa HNSW) + React 19/Inertia 2 + Valkey 8 dalam Docker Compose**; **Offline Kiosk = antrean *provisional* terenkripsi `IndexedDB` (maks. 500 event / 24 jam) tanpa face matching offline & tanpa nama di layar publik (`ADR-006`)**; **GPS Self-Attendance di luar v1.0.0-GA (post-GA)**. |

### 2.2 Disiplin Lingkup Modul (`09_SCOPE_BOUNDARY_AND_MODULE_MATRIX.md` v1.1)
* **IN-SCOPE Target `v1.0.0-GA`:**
  * Data Master Workspace (search, saved views, data health, bulk action, review potensi duplikat, import Dapodik Excel/CSV, batch promote).
  * **10 Peran Kanonik (multi-role):** `Super Admin`, `Operator TU`, `Kepala Sekolah`, `Wali Kelas`, `Guru Mapel`, `Guru Piket`, `Guru BK`, `Satpam`, `Siswa`, `Orang Tua`.
  * Kiosk Face Recognition + Dynamic QR TOTP (10 detik, diterbitkan sisi server; kartu cetak PVC tidak memuat secret TOTP / QR bypass statis).
  * Roster JP, Deteksi Otomatis Bolos Jam Tengah (`BOLOS_JP`), Gate Pass, Kalender Akademik & Shift Dinamis (upacara, Jumat cepat, libur, Ramadan), Guru Pengganti (*Inval*), Jurnal Mengajar Ringkas.
  * *Ledger* Poin Pelanggaran & Generator SP 1–3 dengan QR Verifikasi Internal, Approval Dokumen (bukan TTE legal), Koreksi Presensi Ber-audit, Ekspor Rekap e-Rapor.
  * Notifikasi WA transaksional (WAHA self-host + fallback resmi Meta Cloud API; **nol blast marketing**) + Magic Link (valid 24 jam, sekali tukar, isolasi lintas-anak), PWA guru/siswa.
  * Kepatuhan & Operasional: **Consent tertulis UU PDP (`PRIV-01/02`)**, retensi foto *capture* 30 hari, *audit log append-only*, Device Registry & Pairing, lisensi offline **Ed25519**, dan backup terenkripsi harian.
* **OUT-OF-SCOPE v1.0 (Dilarang Dijanjikan sebagai Fitur Bawaan):**
  * Manajemen Nilai, Ujian/CBT & Tugas (LMS / Pengganti e-Rapor) — *Ditolak*.
  * Manajemen SPP / Keuangan Sekolah — *Hanya ditawarkan sebagai **Enterprise Custom Add-on** terpisah setelah layanan presensi inti berjalan stabil*.
  * Perpustakaan & Inventaris Aset — *Ditolak*.
  * TTE Legal tersertifikasi PSrE/BSrE, Face Matching Offline, Aplikasi Mobile Native, GPS Self-Attendance (post-GA), & Multi-sekolah dalam satu database instalasi — *Di luar v1.0.0-GA*.

---

## 3. Logo System

### 3.1 Konsep Visual Logo TATAP
Logo **TATAP** menggabungkan tiga unsur fungsional produk dalam satu simbol geometris bergaya **Glossy Bento Swiss**:
1. **Squircle Bento Container (`rx="16"` pada grid `64×64`):** Merepresentasikan kartu Bento yang modern, ramah disentuh di layar Kiosk, dan berbingkai kokoh seperti gerbang sekolah.
2. **4 Sudut Viewfinder Biometrik:** Empat siku presisi yang dikenali instan sebagai bingkai deteksi wajah pada Kiosk.
3. **Monogram "T" Gerbang + Scan Beam Lime Glossy:** Palang atas huruf **"T"** berwarna **Lime Glossy** (`#D9F99D → #BEF264`) melambangkan *garis pindai biometrik* dan *ambang gerbang sekolah modern*, dipisahkan oleh celah presisi Swiss (`3.5px`) di atas pilar vertikal kokoh.
4. **Wordmark Geometris Custom (`TATAP`):** Kurva vektor presisi tanpa ketergantungan font sistem dengan *optical kerning* ala International Typographic Style.

### 3.2 Daftar Aset Vektor Resmi (`assets/` & `web-pwa/`)
| File SVG | Varian | Permukaan Penggunaan | Catatan Teknis |
| :--- | :--- | :--- | :--- |
| [`assets/tatap-icon-dark.svg`](./assets/tatap-icon-dark.svg) | Icon Dark (`#0F172A` + Lime Beam) | Kanvas terang (`#F4F5F7`, `#FFFFFF`), avatar medsos, watermark sudut. | Varian ikon primer (kontras 14,7:1). |
| [`assets/tatap-icon-light.svg`](./assets/tatap-icon-light.svg) | Icon Light (`#BEF264` + Swiss Ink) | Latar gelap (`#0F172A`), overlay video gelap, slide eksekutif gelap. | Visibilitas tinggi di atas foto/video. |
| [`assets/tatap-lockup-dark.svg`](./assets/tatap-lockup-dark.svg) | Horizontal Lockup Dark (`198×64`) | `tatapabsen.id`, header dokumen terang, carousel, One-Pager. | Varian lockup primer. |
| [`assets/tatap-lockup-light.svg`](./assets/tatap-lockup-light.svg) | Horizontal Lockup Light (`198×64`) | Cover Pitch Deck gelap, Reels cover gelap, stiker Mini PC Dark. | Wordmark `#FFFFFF` + ikon Lime Glossy. |
| [`assets/tatap-mark-mono.svg`](./assets/tatap-mark-mono.svg) | Monochrome Outline Mark (`64×64`) | Kop proposal cetak B&W, dokumen pengadaan SIPLah/BOS, PDF cetak TU. | 100% solid `#0F172A`, nol gradien. |
| [`assets/favicon.svg`](./assets/favicon.svg) | Favicon Optical Bold (`64×64`) | Tab browser aplikasi & `tatapabsen.id`, PWA shortcut. | Stroke dipertebal secara optik untuk `16×16px`. |
| [`web-pwa/svg/tatap-school-placeholder.svg`](./web-pwa/svg/tatap-school-placeholder.svg) | School Crest Placeholder (`128×128`) | Default sebelum Setup Wizard White-Label & Kartu Demo Kit. | Selaras bahasa bentuk Glossy Bento Swiss. |

### 3.3 Clear Space, Ukuran Minimum & Do/Don't
* **Clear Space:** Minimal **`0.25×` tinggi ikon** (`16px` pada skala dasar `64px`) di keempat sisi logo.
* **Ukuran Minimum:** Digital min. `24×24px` (icon; gunakan `favicon.svg` untuk `16px`) / lebar `104px` (lockup). Cetak min. `8×8 mm` (icon) / lebar `28 mm` (lockup).
* **Do:** Pilih varian sesuai kontras latar (`dark` untuk terang, `light` untuk gelap, `mono` untuk cetak B&W).
* **Don't:** Jangan meregangkan proporsi, mengganti warna *Lime Beam* di luar token resmi, menaruh teks putih di atas Lime, atau menambahkan efek *glow/stroke* tambahan.

### 3.4 Aturan Co-Branding & White-Label (`TATAP_WHITE_LABEL=false|true`)
1. **Mode SaaS (`app.tatapabsen.id`, `TATAP_WHITE_LABEL=false`):** Identitas TATAP tampil konsisten di header aplikasi, sementara nama & NPSN sekolah tampil jelas pada kop laporan sekolah.
2. **Mode Dedicated White-Label (`[namasekolah].tatapabsen.id`) & Managed On-Premise (`TATAP_WHITE_LABEL=true`):** **Logo Sekolah + Nama Sekolah + NPSN** selalu menempati posisi **primer** (header login, aplikasi, kartu pelajar, & kop PDF). Tanda TATAP tampil ringkas di footer sebagai `[tatap-icon-dark 16px] Didukung oleh TATAP` (`11px`, `#64748B`, opasitas 70%).
3. **Co-Marketing / Proposal / Demo Kit:** Gunakan pemisah vertikal Swiss `1px solid rgba(15,23,42,0.16)` dengan tinggi optik setara: **`[Logo TATAP] | [Logo Sekolah / Yayasan]`**.

---

## 4. Color & Typography System (100% Sinkron Glossy Bento Swiss)

Seluruh token diturunkan langsung dari `04_UI_UX_DESIGN_SYSTEM_GLOSSY_BENTO_SWISS.md` dan tersedia di [`brand-tokens.css`](./brand-tokens.css).

### 4.1 Palet Warna Resmi (Proporsi 65 / 20 / 10 / 5)
| Nama Token Visual | CSS Variable | Kode HEX | Fungsi Utama |
| :--- | :--- | :--- | :--- |
| **Cool Light Grey (Kanvas)** | `--tatap-canvas` | `#F4F5F7` | Kanvas utama aplikasi, carousel, One-Pager, & deck (dengan *mesh pastel* halus). |
| **Bento Surface White** | `--tatap-surface` | `#FFFFFF` | Permukaan kartu `rounded-3xl` (`24px`), batas `rgba(255,255,255,0.8)`, shadow `0 10px 30px -10px rgba(15,23,42,0.06)`. |
| **Swiss Ink (Primer & Dark)** | `--tatap-ink` / `--tatap-surface-dark` | `#0F172A` | Teks utama, angka Swiss KPI, kapsul aktif, & kartu eksekutif gelap. |
| **Slate Metadata** | `--tatap-ink-muted` | `#64748B` | Label kartu, metadata `12px–13px`, dan catatan footer. |
| **Lime Glossy (Aksen Primer)** | `--tatap-lime-soft` / `--tatap-lime` | `#D9F99D` / `#BEF264` | Sorotan utama, CTA, indikator progress, & viewfinder Kiosk. **Wajib teks `#0F172A`** (kontras 14,7:1). |
| **Sage Pastel (Hadir)** | `--tatap-sage-bg` / `--tatap-sage-text` | `#DCFCE7` / `#166534` | Status *Hadir / On-Time* & indikator layanan aktif. |
| **Lemon Amber (Terlambat/Izin)** | `--tatap-amber-bg` / `--tatap-amber-text` | `#FEF08A` / `#854D0E` | Status *Terlambat*, *Izin/Sakit*, *Gate Pass*, & antrean *provisional* offline. |
| **Soft Coral (Alpha/Bolos JP)** | `--tatap-coral-bg` / `--tatap-coral-text` | `#FEE2E2` / `#991B1B` | Status *Alpha*, deteksi **`BOLOS_JP`**, & *Early Warning Radar BK*. |

### 4.2 Tipografi & Bentuk Khas
* **Font Utama:** `Plus Jakarta Sans` (asset lokal `landing/public/fonts/plus-jakarta-sans-var.woff2`) dengan alternatif `Inter`, dan `JetBrains Mono` untuk label teknis (`BOLOS_JP`, `GATE_PASS`, `PROVISIONAL`).
* **Swiss KPI Display:** `48px – 64px`, `font-weight: 700/800`, `letter-spacing: -0.04em`, wajib **`font-variant-numeric: tabular-nums`**.
* **Komponen Khas:** Kartu Bento `rounded-3xl` (`24px`), *Floating Pill Navigation* (`rounded-full`, `#FFFFFF/80`, `backdrop-blur-md`), dan *Dot-Matrix Attendance Chart*.

---

## 5. Visual Application & Template Specifications

### 5.1 Spesifikasi Template Sosial Media (`Template A` – `Template E`)
* **Template A — Reels / TikTok / Shorts Cover (`9:16` · `1080×1920`):** Safe zone atas `220px`, bawah `420px`, kanan `160px`; judul 5–7 kata dengan sorotan Lime Glossy di area tengah `1080×1080`; badge fungsional (tanpa klaim benchmark prematur).
* **Template B — Carousel Bento Swiss (`4:5` · `1080×1350` & `1:1` · `1080×1080`):** Kanvas `#F4F5F7`, padding `64px`, gutter `20px`; maks. 1 ide + 2 kartu Bento per slide; slide penutup Lime Glossy mengarah ke **AI Needs Advisor di `tatapabsen.id` → WhatsApp (`DEMO TATAP`)**.
* **Template C — Comparison Card (`4:5` & `1:1`):** Bandingkan **kategori metode** (*Fingerprint Konvensional* vs *SIAKAD Berat/Manual* vs *TATAP Managed Service 3 Mode*), dilarang menyebut merek kompetitor atau nominal harga kaku.
* **Template D — Swiss KPI / Feature Spotlight (`1:1` & `4:5`):** Fokus pada target rancangan/kapasitas & fitur kanonik (`Target < 2 dtk`, `10 Peran`, `3 Mode Server`, `0 App Ortu`).
* **Template E — WA Magic Link & Kiosk Showcase Frame:** Gunakan identitas fiktif (*Raka Pratama*, *Nadya Putri*) demi kepatuhan privasi UU PDP; layar offline Kiosk **tidak pernah menampilkan nama/kelas siswa** (hanya status *provisional* terenkripsi).

### 5.2 Arahan Visual untuk 6 Aset Sales Collateral (`Docs/Marketing/sales-collateral/`)
1. **Pitch Deck 15 Menit (`16:9`):** 3 mode layanan (*SaaS `app.tatapabsen.id`*, *Dedicated White-Label `[namasekolah].tatapabsen.id`*, *Managed On-Premise*), 10 peran kanonik, alur 4 lapis, privasi UU PDP, dan jalur **AI Needs Advisor → WhatsApp** (tanpa angka harga publik).
2. **Proposal Penawaran Track A (Swasta / SIT / Yayasan · `A4`):** Co-branding sekolah/yayasan + **slot estimasi terstruktur `[Diisi Sales sesuai jumlah siswa, mode layanan, & titik gerbang]`** untuk Aktivasi/Onboarding, Langganan Semesteran/Tahunan, Opsional Hardware Pass-Through, & Opsional Enterprise Custom Add-on.
3. **Proposal & Spek Teknis Track B (BOS / SIPLah / Negeri · `A4`, siap cetak B&W via `tatap-mark-mono.svg`):** Pemisahan item kontrak layanan terkelola vs opsional pengadaan perangkat Kiosk pass-through, kepatuhan *companion system* Dapodik/e-Rapor & UU PDP, serta slot estimasi terstruktur.
4. **One-Pager Perbandingan 3 Kolom (`one-pager-perbandingan.html`, PDF `< 2 MB` + PNG `4:5`):** Matriks Bento **Fingerprint Konvensional vs Sistem SIAKAD Berat/Manual vs TATAP Managed Service** + 3 mode deployment + CTA **AI Needs Advisor `tatapabsen.id` → WA (`DEMO TATAP`)**.
5. **Identitas Visual Demo Kit Portabel (`demo-kit-print-pack.html`, 4 lembar A4 cetak):** *(a)* Stiker Mini PC & Tiang Kiosk (Dark & Lime), *(b)* Kiosk Live Demo Welcome Screen `16:9` & `9:16`, *(c)* Kartu Pelajar Demo PVC CR80 `85.6×54mm` depan-belakang (**nol secret TOTP / nol QR bypass statis** sesuai `PRINT-01`), *(d)* Table Tent A5 QR simulasi WA Magic Link (`tatapabsen.id`).
6. **WhatsApp Sales Cards (`wa-sales-cards/`, PNG `9:16` & `4:5`):** 3 keunggulan inti, 3 mode layanan, badge `Dapodik & e-Rapor Ready`, tanpa angka nominal harga, & CTA **AI Needs Advisor `tatapabsen.id` / Live Demo 15 Menit (`DEMO TATAP`)**.

---

## 6. Checklist Quality Control Sebelum Publikasi
1. [ ] **Token Warna & Tipografi Akurat:** Glossy Bento Swiss (`#F4F5F7`, `#FFFFFF`, `#BEF264`, `#0F172A`, `tabular-nums`, nol teks putih di atas Lime).
2. [ ] **Patuh BMC v2.0:** Nol istilah *"beli putus / perpetual / Rp 7,5 jt / AMC"*; 3 mode layanan terkelola jelas; tanpa nominal harga publik (arahkan ke AI Needs Advisor `tatapabsen.id` → WA).
3. [ ] **Patuh `08` v1.3 & `09` v1.1:** Nol klaim benchmark lulus uji prematur (`300–650ms`, `FAR < 0,1%`, `< 150ms/foto`, `v1.0 Ready`); pakai frasa *target rancangan / dirancang untuk*.
4. [ ] **Fakta Teknis Kanonik:** 10 peran (multi-role), QR Verifikasi Internal (bukan TTE legal), Laravel 12 + Rust Biometric (YuNet + SFace 128-d + MiniFASNet v2, exact scan `pgvector`) + Docker Compose, Offline = antrean *provisional* `IndexedDB` maks. 500/24j tanpa face matching offline, tanpa klaim GPS v1.0, & tegaskan consent UU PDP + retensi 30 hari.
5. [ ] **Privasi & Keamanan Cetak:** Data siswa fiktif & nol secret TOTP / QR bypass statis pada kartu PVC CR80 (`PRINT-01`).
