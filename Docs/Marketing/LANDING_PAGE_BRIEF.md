# Brief Final Landing Page — `tatapabsen.id` (Service Model + AI Needs Advisor)

**Dokumen:** Brief Final Perancangan Landing Page **TATAP (`tatapabsen.id`)**  
**Status:** Disetujui Founder (2026-12-03) — Siap masuk tahap build sebagai **app terpisah (`landing/`)**  
**Sinkronisasi Visual:** 100% senada dengan Dashboard **Glossy Bento Swiss** (`Docs/Prototype/`, `04_UI_UX_DESIGN_SYSTEM_GLOSSY_BENTO_SWISS.md`, `Docs/Marketing/brand-design-kit/BRAND_DESIGN_KIT.md`)  
**Scope Guardrail:** Patuh pada `09_SCOPE_BOUNDARY_AND_MODULE_MATRIX.md` (Pendamping Dapodik & e-Rapor; bukan LMS/CBT/SPP standar)

---

## 1. Arsitektur Domain, App Terpisah & 3 Mode Layanan

### 1.1 Pemisahan Aplikasi (App Berbeda)
Ya — **`tatapabsen.id` (Landing Page)** dibuat sebagai **aplikasi terpisah** (`landing/` di repositori, build ringan Vite + React + TypeScript + Tailwind CSS) dari aplikasi inti TATAP.

**Alasan strategis & teknis pemisahan:**
1. **Keamanan & Isolasi Cookie/PWA:** Mencegah tabrakan session, CSRF, atau Service Worker antara situs marketing publik (`tatapabsen.id`) dengan portal sekolah terautentikasi (`app.tatapabsen.id` / `[namasekolah].tatapabsen.id`).
2. **Kecepatan SEO & AEO Maksimal:** Landing page marketing tetap super ringan (< 100 KB JS), skor Core Web Vitals tinggi, mudah diindeks Google & AI Search tanpa beban runtime Laravel/PostgreSQL.
3. **Fleksibilitas Deployment:** Bisa di-host di CDN/Edge atau container terpisah, sambil mengarahkan pengguna sekolah eksisting lewat tombol sekunder *"Masuk Sekolah"* ke `app.tatapabsen.id/login`.

### 1.2 Topologi Domain & 3 Mode Layanan (Jual Service, Bukan Jual Project)

Seluruh mode tetap berada di bawah **kontrak layanan terkelola (Managed Service)** — source code dan engine tetap menjadi milik penuh **TATAP**.

| Mode Layanan | Alamat / Domain | Infrastruktur Server | White-Label Sekolah | Target Sekolah Ideal |
| :--- | :--- | :--- | :--- | :--- |
| **1. SaaS Siap Pakai** | `app.tatapabsen.id` | Server terkelola TATAP | Standar TATAP (tanpa white-label) | Sekolah yang ingin langsung aktif hari ini dengan biaya layanan paling efisien dan tanpa urus teknis server. |
| **2. Dedicated White-Label** *(Paling Populer)* | `[namasekolah].tatapabsen.id` | Server terkelola TATAP (instance terisolasi) | **Ya** (Logo, nama sekolah, warna aksen, kop PDF resmi) | Sekolah swasta, SIT, & sekolah unggulan yang mengutamakan citra institusi & terima beres tanpa beli Mini PC. |
| **3. Managed On-Premise** | Domain milik sekolah (LAN / custom domain) | Server / Mini PC lokal milik sekolah | **Ya** (Penuh, 100% di gedung sekolah) | Sekolah negeri / yayasan besar (> 1.000 siswa) yang mewajibkan data biometrik fisik tetap di dalam gedung sekolah & kecepatan LAN penuh meski internet padam. |

> **Catatan Arsitektur untuk Tim Engineering:** Engine TATAP v1.0 saat ini bersifat *single-tenant* — langsung siap menjalankan Mode 2 (`[namasekolah].tatapabsen.id` per container/DB terisolasi) dan Mode 3 (`On-Premise`). Untuk Mode 1 (`app.tatapabsen.id`), dapat dijalankan via routing per sekolah (`/s/{kode}` atau container pooling) atau ekspansi kolom `school_id` pada fase SaaS v1.1.

---

## 2. Strategi Konversi: Tanpa Nominal Harga + AI Needs Advisor → WhatsApp CTA

Sesuai keputusan Founder:
- **Tanpa angka harga nominal kaku di halaman** (menghindari *price shock* sebelum sekolah memahami nilai & menyesuaikan skala siswa/gerbang).
- **Konversi Utama (Interactive AI Needs Advisor):** Alih-alih formulir statis membosankan, di landing page tersedia komponen **Asisten Konsultasi AI TATAP** bergaya **Glossy Bento Swiss Chat** yang memandu calon sekolah melalui 5–6 pertanyaan terstruktur secara percakapan:
  1. **Nama Sekolah & Jenjang** (SD / SMP / SMA / SMK / Yayasan Multi-Jenjang)
  2. **Estimasi Jumlah Siswa & Jumlah Titik Gerbang** (< 300 / 300–700 / 700–1.500 / > 1.500 siswa; 1–3 gerbang)
  3. **Kebutuhan Identitas / White-Label** (Cukup pakai `app.tatapabsen.id`, atau butuh subdomain & kop sekolah `[namasekolah].tatapabsen.id`?)
  4. **Preferensi Lokasi Server & Kondisi Internet Gerbang** (Ingin terima beres di server TATAP, atau wajib di server lokal gedung sekolah / internet gerbang kurang stabil?)
  5. **Prioritas Masalah Utama** (Antrean gerbang pagi, bolos jam pelajaran, laporan WhatsApp orang tua, atau rekap e-Rapor/Dapodik)
  6. **Jalur Anggaran / Pengadaan** (Mandiri Yayasan/Swasta atau Dana BOS/Komite/SIPLah)
- **Output AI Needs Advisor:**
  - Memberikan **Kartu Rekomendasi Paket** yang jelas (misal: *"Rekomendasi Terbaik untuk SMA Muhammadiyah 2: Paket Dedicated White-Label `smam2.tatapabsen.id`"*), lengkap dengan **alasan teknis yang spesifik** (estimasi kebutuhan Kiosk, ketahanan offline, estimasi waktu aktivasi).
  - Menampilkan **1 Tombol CTA Utama Lime Glossy (`#BEF264` teks `#0F172A`):** **`Lanjut Konsultasi & Demo via WhatsApp`** — otomatis membuka `https://wa.me/<NOMOR_WA>?text=...` dengan ringkasan percakapan & rekomendasi paket sudah terisi rapi sehingga tim Sales langsung menerima *Hot Lead* terstruktur!
- **Engine AI Chat (Produksi):** Terhubung ke endpoint OpenAI-compatible **`https://router.ahdirmai.my.id/v1/chat/completions`** menggunakan model **`rvr/deepseek-1017`** melalui server proxy (`POST /api/advisor/chat` pada server `landing/server.mjs` agar API key tetap aman di sisi server, bukan di browser), dengan *graceful fallback* otomatis ke advisor deterministik bila koneksi router sementara tidak tersedia. Selama domain `tatapabsen.id` belum aktif, landing page dan app utama berjalan di **Daytona default preview URL** (`VITE_APP_URL`).

---

## 3. Sistem Visual (100% Senada Dashboard Glossy Bento Swiss)

| Elemen | Spesifikasi Wajib |
| :--- | :--- |
| **Palet Warna** | Kanvas flat `#F4F5F7`, Kartu Bento `#FFFFFF` (`rounded-3xl`, border penuh 4 sisi `1px solid #E2E8F0`), Swiss Ink `#0F172A`, Slate `#475569` / `#64748B`, Lime Glossy `#BEF264` / `#D9F99D` (teks wajib `#0F172A`), Badge Semantik Sage `#DCFCE7`/`#166534`, Amber `#FEF08A`/`#854D0E`, Coral `#FEE2E2`/`#991B1B`. **Tanpa background gradient.** |
| **Tipografi** | Satu font: **`Plus Jakarta Sans`** (`tabular-nums` aktif, tanpa italic, bobot maksimal Bold `700`, skala ketat Tailwind `text-xs`..`text-6xl`, sentence case, tanpa tanda hubung di tengah kalimat, `text-wrap: balance` pada judul & `pretty` pada paragraf). |
| **Navigasi** | **Floating Translucent Pill Bar** di atas tengah (identik `.navpill` dashboard): Lockup `TATAP`, tautan `Manfaat`, `Mode Layanan`, `Tanya AI`, `Demo` (hanya saat `VITE_SHOW_DEMO_ACCESS=true`), `FAQ`, plus tombol `Masuk Sekolah` dan `Cek Rekomendasi`. |
| **Hero Visual** | Cuplikan UI nyata bergaya Dashboard Eksekutif `P1`, Kiosk Gerbang `K1`, dan Notifikasi WA Magic Link `O1`. |
| **Motion** | Kurva `cubic-bezier(0.22, 1, 0.36, 1)`, durasi `500ms` (`transform` & `opacity` saja), scroll reveal 1x via `IntersectionObserver`, patuh `prefers-reduced-motion`. |
| **Tagline** | Dihapus pada audit 2026-12-04: section scroll-reveal panjang tidak menambah informasi dan memperberat halaman. Nilai utama sudah dibawa H1 dan hero subheadline. |

---

## 4. Struktur Bagian Halaman (`tatapabsen.id`)

1. **Floating Pill Navbar** (`tatapabsen.id`)
2. **Hero Section (Above the Fold):** Headline `Sekali tatap. Hadir sampai kelas.` + satu kalimat subheadline + **1 Primary CTA** (`Cek kebutuhan sekolah` → scroll ke AI Needs Advisor) + Proof Strip + Live Glossy Bento Showcase (Dashboard `P1` + Kiosk `K1` + WA Magic Link `O1`)
3. **Problem to Solution (2 Kolom Bento):** Gerbang antre & bolos jam tengah vs Alur 4 lapis TATAP
4. **4 Pilar Manfaat (Bento Grid Asimetris):** Kepsek (`P1`), Piket & BK (`G1`/`B1`), Operator TU (`T3`/`T4`/`T8`), Orang Tua (`O1`–`O4`)
6. **3 Mode Layanan Terkelola (`app.tatapabsen.id` · `[namasekolah].tatapabsen.id` · `On-Premise`):** Perbandingan kartu Bento 3 kolom tanpa nominal harga kaku, masing-masing tombol CTA membuka AI Advisor dengan konteks paket terpilih
6. **AI Needs Advisor Section (Interactive Chat Box):** Percakapan interaktif 5–6 pertanyaan → kartu rekomendasi otomatis → tombol CTA langsung ke **Chat WhatsApp** dengan pesan ringkasan lengkap
8. **Cara Kerja (3 Langkah):** Konsultasi & demo 15 menit → Aktivasi layanan & impor Dapodik → Operasional penuh dengan pendampingan
7. **Demo Access (opsional, flag env):** Kartu kredensial `TU-001`, `KEPSEK-001`, `0081234501` dengan sandi demo; hanya dirender bila `VITE_SHOW_DEMO_ACCESS=true` (staging/Daytona), tidak untuk domain produksi.
8. **FAQ (6 Pertanyaan Kunci):** Perbedaan 3 mode, kiosk tanpa internet, Dapodik/e-Rapor, privasi biometrik, tanpa aplikasi orang tua, dan lama penerapan
10. **Final CTA + Footer Lengkap:** Tautan kebijakan privasi biometrik, syarat layanan, portal masuk sekolah (`app.tatapabsen.id`), dan hak cipta `tatapabsen.id`

---

## 5. SEO, AEO & Ship Checklist
- **Index:** `index, follow`
- **Title:** `TATAP | Layanan Presensi Wajah & Gerbang Sekolah Modern`
- **Description:** `Layanan presensi gerbang wajah cepat, deteksi bolos jam pelajaran, dan notifikasi WhatsApp orang tua. Tersedia mode app.tatapabsen.id, subdomain sekolah, dan On Premise.`
- **Schema JSON-LD:** `Organization` + `WebSite` + `SoftwareApplication` + `FAQPage` (6 pertanyaan, sama dengan yang tampil)
- **SEO tambahan:** canonical `https://tatapabsen.id/`, OG PNG 1200×630, `robots.txt`, `sitemap.xml`, `<noscript>` berisi H1 dan ringkasan.
- **Aksesibilitas & Kualitas:** Skip link, focus ring 2px, 0 dead links, validasi input, custom 404, favicon resmi TATAP, dan responsif penuh di desktop/tablet/ponsel.
