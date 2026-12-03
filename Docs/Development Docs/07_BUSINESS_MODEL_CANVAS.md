# 07. Business Model Canvas (BMC)
**Produk:** Smart School Gate & Academic Attendance System (Single-Tenant Turnkey)
**Versi Dokumen:** 1.1 · **Tanggal:** 2026-12-03 · **Status:** Revised — menggantikan v1.0
**Target Pasar:** SD, SMP, SMA, SMK negeri/swasta, dan yayasan pendidikan

---

## 1. Ringkasan Model

Penjualan **lisensi perpetual per sekolah** (sekali bayar) + opsi **paket turnkey** (server Mini PC + kiosk + instalasi + pelatihan). Pendapatan berulang berasal dari **support/maintenance tahunan opsional** dan **add-on kustom**. Produk berjalan on-premise; data siswa tidak keluar dari sekolah.

---

## 2. Sembilan Blok BMC

### 1. Customer Segments
- **Sekolah negeri** (SMA/SMK/SMP) dengan anggaran BOS dan kebutuhan disiplin gerbang.
- **Sekolah swasta/yayasan** yang mengejar diferensiasi dan layanan orang tua.
- **Yayasan multi-sekolah** (pembelian bertahap per unit).
- **Sekolah pilot** yang ingin membuktikan ROI sebelum anggaran besar.

### 2. Value Propositions
1. **Gerbang cepat:** verifikasi wajah p95 ≤ 600 ms di LAN, jauh di bawah 2 detik; antrean pagi berkurang.
2. **Anti-bolos jam tengah:** validasi otomatis gerbang ↔ JP ↔ gate pass; bukan sekadar mesin absen.
3. **Zero-app untuk orang tua:** WhatsApp (gateway self-host default) + magic link; tidak perlu instal aplikasi.
4. **PWA tanpa app store:** guru/siswa cukup install dari browser; orang tua tetap memakai magic link tanpa aplikasi.
5. **Dapodik/e-Rapor ready:** impor dan ekspor format yang sudah dipakai sekolah; tidak input ganda.
6. **Data tetap di sekolah:** on-premise, backup terenkripsi, consent biometrik, audit.
7. **Operasional 30 menit:** paket Docker Compose + SOP + pelatihan; tanpa tim IT tetap.
8. **Kepatuhan:** model berlisensi komersial, QR internal (bukan klaim TTE legal), retensi data jelas.

### 3. Channels
- **Direct B2B:** pitching + demo langsung ke kepala sekolah, waka kesiswaan, ketua yayasan.
- **SIPLah / pengadaan resmi** untuk penyerapan dana BOS.
- **MKKS/PGRI, seminar pendidikan, komunitas operator Dapodik.**
- **Demo kit portabel** (1 Mini PC + 1 tablet kiosk) untuk presentasi di ruang kepala sekolah.
- **Konten video** uji scan < 2 detik dan simulasi bolos jam tengah.

### 4. Customer Relationships
- **Onboarding terpandu:** instalasi, impor Dapodik, enrollment, pelatihan operator (1 hari).
- **Support tahun pertama** termasuk update model/format Dapodik.
- **Kontrak maintenance opsional** (tahunan) untuk patch, backup drill, dan pendampingan.
- **Komunitas pengguna** (grup WA operator) untuk tips dan feedback.
- **SLA support:** respons 1 hari kerja; darurat gerbang 4 jam pada jam sekolah.

### 5. Revenue Streams
| Stream | Model | Rentang Harga |
| :--- | :--- | :--- |
| Lisensi software perpetual | Sekali bayar, per sekolah, kuota siswa | Rp 7.500.000 – Rp 15.000.000 |
| Paket turnkey (hardware + setup) | Sekali bayar | Rp 15.000.000 – Rp 28.000.000 |
| Maintenance/support tahunan | Opsional, 15–20% harga lisensi | Rp 1.500.000 – Rp 2.500.000/tahun |
| Add-on kustom (SPP, PSrE, integrasi) | Proyek terpisah | Sesuai penawaran |
| Pelatihan tambahan | Per sesi | Rp 1.000.000 – Rp 2.000.000 |

### 6. Key Resources
- **Aplikasi:** Laravel 12 + Rust biometric service (ONNX), React/Inertia, PostgreSQL/pgvector, Valkey.
- **Model:** YuNet (MIT) + SFace (Apache-2.0); opsi model komersial berlisensi untuk akurasi lebih tinggi.
- **Sistem lisensi offline** (Ed25519, fingerprint 2-dari-3) dan SOP instalasi.
- **Demo kit portabel** dan dataset uji performa.
- **Tim:** Lead, UI/UX, BE, FE, QA, DevOps; mitra hardware.

### 7. Key Activities
- Pengembangan & tuning pipeline wajah, state machine presensi, dan dashboard.
- Hardening keamanan (TLS, device auth, RBAC, audit) dan kepatuhan PDP.
- Pre-install, stress-test, dan quality check paket Mini PC sebelum dikirim.
- Pelatihan operator/guru dan pendampingan minggu pertama.
- Pemeliharaan format Dapodik/e-Rapor dan pembaruan model.

### 8. Key Partners
- **Distributor hardware IT:** Mini PC N100, tablet kiosk, kamera wide-angle, stand.
- **Gateway WhatsApp self-host** (WAHA/OpenWA) + opsi Cloud API resmi sebagai fallback.
- **Mitra pengadaan sekolah / CV rekanan** (SIPLah, BOS).
- **Komunitas operator Dapodik & MKKS.**
- **Konsultan hukum/PDP** untuk review consent & DPA (opsional, sekali proyek).

### 9. Cost Structure
| Komponen | Sifat | Catatan |
| :--- | :--- | :--- |
| COGS hardware bundling | Variabel | Mini PC, tablet, kamera, stand, kabel |
| Pengembangan & QA | Tetap | Tim 5 spesialis + benchmark |
| Lisensi model komersial (opsional) | Tetap/sekali | Hanya bila ACC-01 tidak terpenuhi |
| WhatsApp self-host | Variabel | Server/RAM; tanpa biaya per pesan (unofficial) |
| WhatsApp Cloud API fallback | Variabel | Biaya per pesan bila sekolah butuh jalur resmi |
| Dukungan & pelatihan | Variabel | Transport, waktu trainer |
| Infrastruktur demo & CI | Tetap | Runner build, domain, tunnel |
| Pemasaran & demo lapangan | Variabel | Transport, materi, demo kit |

---

## 3. Unit Economics Ringkas (Indikatif)

| Item | Nilai |
| :--- | :--- |
| Harga lisensi rata-rata | Rp 11.000.000 |
| Harga turnkey rata-rata | Rp 21.000.000 |
| COGS hardware per sekolah | Rp 9.000.000 – Rp 14.000.000 |
| Biaya WA per siswa/bulan | Rp 300 – Rp 800 (tergantung template & volume) |
| Gross margin lisensi (tanpa hardware) | ≥ 85% |
| Gross margin turnkey | 25–40% |
| Target sekolah tahun 1 | 10–20 |

---

## 4. Risiko Bisnis & Mitigasi

| Risiko | Dampak | Mitigasi |
| :--- | :--- | :--- |
| Akurasi 1:N tidak memenuhi FAR target | Kepercayaan sekolah turun | Benchmark Sprint 0; opsi lisensi model komersial; fallback QR |
| Sekolah tanpa internet stabil | WA tertunda | Outbox + retry; portal tetap LAN |
| Kekhawatiran privasi orang tua | Penolakan adopsi | Consent transparan, retensi 30 hari, data on-prem |
| Model lisensi non-komersial | Risiko hukum | Hanya YuNet/SFace; audit lisensi sebelum rilis |
| Ketergantungan satu vendor hardware | Pasokan | Dua mitra hardware, spesifikasi minimum |
| Nomor WhatsApp diblokir (ToS) | Notifikasi berhenti | Nomor khusus, warm-up, no blast, fallback Cloud API |
| Sesi WAHA hilang | Perlu pairing ulang | SOP re-pair default; backup sesi opsional dan wajib terenkripsi |
| Dukungan tersebar | Biaya operasional | SOP, remote tunnel time-limited, kontrak maintenance |

---

## 5. Perubahan dari v1.0

- Klaim "single native binary" dihapus; diganti "satu paket deploy on-premise".
- Stack diperbarui: Laravel 12 + Rust biometric service.
- Ditambahkan biaya lisensi model dan opsi gateway WhatsApp self-host/Cloud API.
- Ditambahkan PWA dan Data Master workspace sebagai nilai adopsi.
- Ditambahkan gateway WhatsApp self-host (WAHA) dengan risiko ToS dan fallback Cloud API.
- Ditambahkan kepatuhan PDP sebagai bagian proposisi nilai.
- Target akurasi tidak lagi diklaim tanpa benchmark (lihat 08 ACC-01).
