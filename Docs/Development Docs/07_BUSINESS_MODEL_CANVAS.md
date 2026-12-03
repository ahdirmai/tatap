# 07. Business Model Canvas (BMC) — Managed Service Edition
**Produk:** TATAP — Smart School Gate & Academic Attendance Service  
**Revisi:** 2.0 (2026-12-03 — Diselaraskan ke Model Layanan Terkelola / Productized Service: SaaS `app.tatapabsen.id`, Dedicated White-Label `[namasekolah].tatapabsen.id`, & Managed On-Premise)  
**Target Pasar:** Sekolah Negeri & Swasta (SD, SMP, SMA, SMK) serta Yayasan Pendidikan Multi-Sekolah  

---

## 1. Filosofi Model Bisnis (Jual Service, Bukan Jual Project)
TATAP **tidak menjual putus source code atau menyerahkan proyek lepas**. Sekolah berlangganan **layanan operasional presensi ujung ke ujung yang dikelola penuh oleh tim TATAP** (pemeliharaan sistem, pembaruan format Dapodik/e-Rapor, pemantauan biometrik & WhatsApp Gateway, backup harian, dan dukungan operasional).

Satu engine **single-tenant** melayani 3 mode deployment dengan isolasi basis data per sekolah (`TATAP_WHITE_LABEL=false|true`, 0% perubahan logic bisnis):
1. **SaaS Siap Pakai (`app.tatapabsen.id`):** Berjalan di server TATAP tanpa white-label; aktivasi tercepat dan biaya layanan paling efisien.
2. **Dedicated White-Label (`[namasekolah].tatapabsen.id`):** Berjalan di server terkelola TATAP dengan subdomain, logo, warna aksen, dan kop PDF resmi sekolah.
3. **Managed On-Premise (Server & Domain Sekolah):** Berjalan di Mini PC/server lokal di gedung sekolah untuk kecepatan LAN penuh & penyimpanan data fisik di sekolah, tetap di bawah kontrak layanan aktif & lisensi terkelola.

*Tahap Staging / Preview:* Selama domain produksi `tatapabsen.id` belum aktif, layanan demo & staging dideploy menggunakan **Daytona default preview URL**.

---

## 2. Visual Matrix Business Model Canvas

| 8. Key Partners (Mitra Utama) | 7. Key Activities (Aktivitas Utama) | 2. Value Propositions (Proposisi Nilai) | 4. Customer Relationships (Hubungan Pelanggan) | 1. Customer Segments (Segmen Pelanggan) |
| :--- | :--- | :--- | :--- | :--- |
| • **Penyedia Infrastruktur Cloud & Sandbox** (VPS Dedicated / Daytona staging).<br>• **Distributor Hardware Kiosk** (Mini PC N100, Tablet Kiosk, Stand, Webcam — opsional untuk mode On-Premise).<br>• **Penyedia WhatsApp Gateway** (WAHA self-hosted & Official Meta Cloud API fallback).<br>• **Mitra Pengadaan Sekolah / Rekanan BOS & SIPLah**.<br>• **Komunitas Operator Dapodik & MKKS**. | • Pengembangan & pemeliharaan engine tunggal **Laravel 12 + Rust ONNX Biometric + React Inertia + PostgreSQL `pgvector`**.<br>• Provisioning & pemeliharaan instance per sekolah (SaaS / Subdomain White-Label / On-Premise).<br>• Onboarding impor Dapodik, perekaman wajah awal, & pelatihan 10 peran sekolah.<br>• Monitoring SLA, backup terenkripsi harian, & pembaruan format Dapodik/e-Rapor. | • **Terima Beres Tanpa Tim IT Server:** Bisa langsung aktif di `app.tatapabsen.id` atau `[namasekolah].tatapabsen.id`, atau dipasang lokal On-Premise.<br>• **Absensi Wajah Cepat (< 2 Detik) & Dynamic QR 10 Detik:** Bebas antrean gerbang pagi.<br>• **Anti-Bolos Jam Tengah (`BOLOS_JP`):** Validasi otomatis Gerbang ↔ Jam Pelajaran ↔ Gate Pass ↔ Radar BK & cetak SP.<br>• **Zero-App WA Magic Link Orang Tua:** Foto kehadiran & pengajuan izin langsung di browser HP tanpa instal aplikasi.<br>• **Sahabat Dapodik & e-Rapor:** Impor Excel Dapodik, ekspor rekap e-Rapor, tampilan **Glossy Bento Swiss**. | • **AI Needs Advisor (`tatapabsen.id`):** Konsultasi kebutuhan otomatis yang langsung merekomendasikan mode layanan terbaik dan menyambungkan ke WhatsApp tim.<br>• **Live Demo 15 Menit & Pendampingan Onboarding.**<br>• **Dedicated WhatsApp Support Group** khusus Operator TU, Piket, dan BK selama kontrak layanan aktif.<br>• **Program Referensi Kepala Sekolah / Yayasan.** | • **SMP/SMA/SMK Swasta & Sekolah Islam Terpadu** (Prioritas tinggi untuk mode Dedicated White-Label `[namasekolah].tatapabsen.id`).<br>• **Sekolah Kecil/Menengah Hemat Anggaran** (Prioritas untuk mode SaaS `app.tatapabsen.id`).<br>• **Sekolah Negeri & Yayasan Besar (> 1.000 siswa)** (Prioritas untuk Managed On-Premise atau Dedicated White-Label lewat anggaran tahunan/semesteran). |
| | **6. Key Resources (Sumber Daya Utama)** | | **3. Channels (Saluran Distribusi)** | |
| | • **Proprietary Single-Tenant Engine & IP** (tidak diserahkan sebagai source code proyek).<br>• **Sistem Lisensi Offline Ed25519 & Flag White-Label**.<br>• **Landing Page `tatapabsen.id` + AI Needs Advisor**.<br>• **SOP Onboarding & Docker Compose / Daytona Provisioning**. | | • **Landing Page `tatapabsen.id`** (app marketing terpisah) dengan **AI Needs Advisor → WhatsApp CTA** (tanpa daftar harga kaku).<br>• **Direct B2B Pitching & Live Demo 15 Menit** ke Kepala Sekolah, Waka Kesiswaan, dan Ketua Yayasan.<br>• **Konten Demo Kecepatan & Anti-Bolos** di media sosial & grup Operator Dapodik/MKKS.<br>• **Jalur Pengadaan Resmi Sekolah / SIPLah** untuk kontrak layanan tahunan. | |

---

## 3. Struktur Biaya & Aliran Pendapatan (Cost & Revenue)

| 9. Cost Structure (Struktur Biaya) | 5. Revenue Streams (Aliran Pendapatan) |
| :--- | :--- |
| • **Infrastruktur Server Terkelola:** VPS/Cloud server untuk host instance `app.tatapabsen.id` & `[namasekolah].tatapabsen.id`, storage backup, serta environment staging Daytona.<br>• **Biaya Operasional Engineering & SLA:** Pengembangan fitur, pembaruan model biometrik ONNX, pemeliharaan WA Gateway, dan dukungan pelanggan.<br>• **Biaya Pemasaran & Demo:** Kampanye konten, demo jarak jauh/lapangan.<br>• **COGS Hardware (Opsional, Pass-Through):** Hanya jika sekolah memilih bundling pengadaan Tablet Kiosk / Mini PC. | 1. **Biaya Aktivasi & Onboarding Layanan (One-Time Setup):** Provisioning instance/subdomain atau instalasi On-Premise, impor Excel Dapodik, bantuan enrollment wajah awal, dan pelatihan staf.<br>2. **Langganan Layanan Terkelola (Recurring — Semesteran / Tahunan):** Berjenjang sesuai kapasitas siswa dan mode layanan (**SaaS `app.tatapabsen.id`** · **Dedicated White-Label `[namasekolah].tatapabsen.id`** · **Managed On-Premise**), mencakup pemeliharaan, update, backup, SLA support, dan operasional WA Gateway.<br>3. **Paket Yayasan Multi-Sekolah (Enterprise SLA):** Kontrak terpusat untuk beberapa sekolah/subdomain dalam satu yayasan.<br>4. **Enterprise Custom Add-On (Terpisah):** Integrasi khusus yayasan (mis. tagihan SPP) dikerjakan terpisah setelah layanan presensi inti berjalan stabil. |

> **Kebijakan Komunikasi Harga:** Di landing page publik (`tatapabsen.id`), harga tidak ditampilkan dalam angka nominal tetap; seluruh calon sekolah diarahkan melalui **AI Needs Advisor → WhatsApp CTA** untuk mendapatkan estimasi layanan sesuai kapasitas siswa, jumlah gerbang, dan pilihan mode server.
