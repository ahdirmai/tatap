# 04. UI/UX Design Specification: Glossy Bento Swiss
**Proyek:** Smart School Gate & Academic Attendance System
**Versi Dokumen:** 1.1 · **Tanggal:** 2026-12-03 · **Status:** Revised — menggantikan v1.0
**Frontend:** React 19 + Inertia 2 + TypeScript 5 + Tailwind CSS 4 + Vite 7
**Entry:** `app.tsx` (dashboard, Inertia) dan `kiosk.tsx` (kiosk mandiri, tanpa session)

> Semua angka performa mengikuti 02 §0/§3. Kiosk **wajib** berjalan di HTTPS (secure context) agar kamera tersedia.

---

## 1. Filosofi Visual: "Glossy Bento Swiss"

Gabungan grid tegas, keterbacaan tinggi, tipografi angka raksasa ala *International Typographic Style*, kartu Bento bersudut `rounded-3xl`, dan aksen permukaan mengilap pastel. Prinsip:
1. **Angka dulu, dekorasi kemudian.** Statistik utama mendominasi secara visual.
2. **Satu layar, satu keputusan.** Setiap dashboard menjawab satu pertanyaan utama per peran.
3. **Status tidak boleh hanya warna.** Selalu ada label/ikon di samping warna.
4. **Kiosk bebas distraksi.** Tanpa navigasi, tanpa scroll, kontras tinggi.

---

## 2. Design Tokens

### A. Warna

| Token | Nilai | Pemakaian |
| :--- | :--- | :--- |
| `bg-canvas` | `#F4F5F7` | Latar aplikasi + mesh pastel halus di header |
| `surface` | `#FFFFFF` | Kartu Bento, border `1px solid rgba(255,255,255,0.8)`, shadow `0 10px 30px -10px rgba(15,23,42,0.06)` |
| `accent-primary` | `#D9F99D` / `#BEF264` | Highlight positif, tombol utama, progress |
| `text-primary` | `#0F172A` | Teks utama (Swiss Ink) |
| `text-muted` | `#475569` | Label, metadata |
| `status-present` | bg `#DCFCE7`, fg `#166534` | Hadir / On-Time |
| `status-warning` | bg `#FEF08A`, fg `#854D0E` | Terlambat / Izin / Ambiguous |
| `status-danger` | bg `#FEE2E2`, fg `#991B1B` | Alpha / Bolos JP / Spoof |
| `status-info` | bg `#E0F2FE`, fg `#075985` | Offline / Provisional / Info |
| `status-neutral` | bg `#F1F5F9`, fg `#334155` | Tidak dikenal / Nonaktif |

Kontras teks target ≥ 4,5:1 (normal) dan ≥ 3:1 (≥ 24 px / bold ≥ 19 px). Diuji di 08 A11Y-01.

### B. Tipografi
- **Family:** `Plus Jakarta Sans` (utama), fallback `Inter`, `system-ui`.
- **Fitur:** `tabular-nums` aktif untuk semua angka statistik.
- **Skala KPI:** 48–64 px, weight 700, `letter-spacing: -0,04em`.
- **Label/metadata:** 12–13 px, weight 500, `text-muted`.
- **Kiosk nama siswa:** 40–56 px, weight 700; kelas 20–24 px.

### C. Spacing, Radius, Elevation
- Grid 4 px; gutter kartu 16/24 px; padding kartu 24–32 px.
- Radius: kartu `24px` (`rounded-3xl`), pill `9999px`, input `12px`.
- Elevation hanya 2 level: kartu (shadow lembut) dan overlay (shadow lebih tebal + backdrop blur).

### D. Motion
- Durasi 120–200 ms; easing `cubic-bezier(0.2, 0.8, 0.2, 1)`.
- Hormati `prefers-reduced-motion`; tidak ada animasi loop di kiosk.
- Umpan balik hijau/kuning/merah harus muncul ≤ 600 ms setelah hasil server (LAN).

---

## 3. Komponen Utama

### 3.1 Floating Pill Navigation (Top Bar)
- Kapsul `rounded-full`, latar `#FFFFFF/80`, `backdrop-blur-md`.
- Item aktif = kapsul `#0F172A` + teks putih.
- Avatar, badge peran (multi-role ditampilkan sebagai chip), indikator **Biometric Engine** (hijau/merah) + status lisensi.

### 3.2 Bento Grid Dashboard per Peran

| Peran | Kartu utama | Aksi cepat |
| :--- | :--- | :--- |
| `kepala_sekolah` | 3 KPI besar (hadir/terlambat/alpha), tren 30 hari, rasio siswa vs guru, guru belum jurnal | Cetak laporan, approval |
| `operator_tu` | Status impor Dapodik, enrollment wajah, kesehatan device, backup terakhir | Impor, enrollment, pairing kiosk |
| `wali_kelas` | Kehadiran rombel hari ini, antrean izin, early warning | Approve izin, ekspor e-Rapor |
| `guru_mapel` | Sesi JP aktif/berikutnya, rekap kelas, indikasi bolos | Buka/tutup sesi, presensi |
| `guru_piket` | Live gate, gate pass aktif, konflik offline, keterlambatan | Terbitkan pass, review |
| `guru_bk` | Radar poin, siswa ambang SP, tindak lanjut bolos | Terbitkan SP, catat pelanggaran |
| `satpam` | Validasi gate pass, status kiosk | Scan pass, bantuan |
| `siswa` | Kartu digital + QR TOTP 10 detik, riwayat | Tampilkan QR |
| `orang_tua` | Kehadiran anak hari ini, tombol izin, riwayat | Ajukan izin, lihat bukti |
| `super_admin` | Status lisensi, versi, health | Akses dukungan (time-limited) |

### 3.3 Tabel Aksi
- Header sticky, pencarian instan (debounce 250 ms), filter status berbentuk pill.
- Baris ≥ 56 px; aksi utama selalu terlihat, aksi sekunder di menu.
- Status memakai `pill badge` + ikon; bukan warna saja.

### 3.4 Form & Validasi
- Label di atas field; error di bawah field; ringkasan error di atas form.
- Simpan draft untuk form panjang (izin, SP).
- Konfirmasi destruktif memakai dialog + alasan wajib.

---

## 4. Data Workspace Patterns

Pola reusable untuk layar data bervolume besar (T4) dan daftar operasional lain. Spesifikasi route, kolom, dan state per layar ada di **10 §3.2.1**; seksi ini hanya menetapkan pola visual dan interaksi. Token, tipografi, radius, dan elevation tetap mengikuti §2–§3.

### 4.1 Tabel Data

| Pola | Aturan |
| :--- | :--- |
| Density | Comfortable: baris 56 px, header 44 px (default). Compact: baris 40 px, header 36 px, khusus workspace data padat. Angka memakai `tabular-nums`. Pilihan disimpan per pengguna per entitas. |
| Sticky | Header dan kolom identitas pertama tetap terlihat. Pemisah kolom pertama memakai shadow tipis setelah scroll > 8 px. |
| Pemisah | Garis 1 px antar baris; tanpa zebra. Hover = `bg-canvas`; baris terpilih = bg `status-info` + checkbox tercentang. |
| Pilihan | Checkbox 20 px dengan area sentuh 48 px. "Pilih semua" hanya untuk halaman aktif. Baris terpilih ditandai checkbox + penanda, bukan warna saja. |
| Bulk bar | Muncul hanya saat ada pilihan; sticky di bawah workspace; berisi jumlah, "Bersihkan", maks. 5 aksi, dan aksi destruktif terpisah. Aksi nonaktif menyertakan alasan pada tooltip. |
| Kolom | Column chooser: tampil/sembunyikan + urutan drag; kolom identitas terkunci. Urutan disimpan per pengguna per entitas. |
| Pagination | Server-side 50/100 baris; nomor halaman + total. Virtualisasi hanya merender baris viewport + 10 buffer. |
| Skeleton | Tinggi baris mengikuti density aktif; 8 baris; tanpa layout shift. |

### 4.2 Filter, Saved View, Data Health

| Pola | Aturan |
| :--- | :--- |
| Filter chip | Pill 32 px berisi label + nilai + tombol hapus 24 px (area sentuh 48 px). Baris chip di bawah search; "Hapus semua" muncul bila ≥ 2 filter. |
| Saved view | Segmented pill; ikon pribadi/tautan; view aktif ditandai. Perubahan filter setelah view dipilih memunculkan indikator titik. |
| Data health | Maks. 5 chip ringkas (ikon + angka + label) dengan tone `status-*`; chip bernilai 0 disembunyikan, dan bila semua nol tampil satu chip netral "Data sehat". Klik menerapkan filter, bukan navigasi. |
| Ringkasan hasil | "1.240 siswa · 2 filter" di atas tabel; diumumkan `aria-live="polite"` setelah filter berubah. |
| Global search | Field 320 px, debounce 250 ms, hasil dikelompokkan per entitas. `/` memfokuskan; panah memilih; `Enter` membuka. |

### 4.3 Side Drawer

- Desktop 480 px, menempel kanan, radius kiri 24 px, elevation overlay + backdrop blur.
- < 1024 px menjadi layar penuh dengan tombol kembali di header.
- Header sticky (foto, identitas, status, chip peran), tab underline, body padding 24 px, footer aksi sticky.
- Dirty guard: tutup/`Esc`/navigasi saat ada perubahan memunculkan dialog "Buang perubahan?" (satu dialog konfirmasi, bukan tumpukan modal).
- Fokus masuk ke heading drawer, terperangkap di dalam, dan kembali ke baris pemicu saat ditutup.
- Motion 160 ms slide; `prefers-reduced-motion` → fade 120 ms.

### 4.4 Import Wizard

- Route penuh (bukan modal), konten maks. 960 px.
- Stepper 4 langkah horizontal: selesai (check), aktif (ink), belum (muted). Langkah mundur mempertahankan unggahan dan mapping.
- Progress job memakai bar determinate + "N/M baris"; spinner saja tidak cukup.
- Tabel error: Baris / Kolom / Nilai / Masalah / Saran; header sticky, 50 baris per halaman, nilai monospace dan truncate.
- Error dikelompokkan per jenis; unduh CSV baris gagal mempertahankan kolom asli + kolom `error`.
- Ringkasan hasil berupa 4 tile: dibuat, diperbarui, dilewati, gagal. Tile gagal menautkan kembali ke langkah validasi.
- Commit satu transaksi: tidak ada baris valid yang tersimpan sebagian. Baris yang dilewati kebijakan dihitung terpisah dari gagal.

### 4.5 Inline Edit, Optimistic, Undo

- Hanya field aman yang dapat diedit langsung; sel lain menampilkan ikon kunci saat hover.
- Klik sel atau `Enter` mengaktifkan input seukuran teks; `Enter` simpan, `Esc` batal; blur tidak menyimpan.
- Simpan optimistis: nilai tampil segera, sel diberi state "menyimpan" halus; gagal → revert + error di bawah sel.
- Toast sukses di kiri bawah, `aria-live="polite"`, tombol "Urungkan" + bar 10 detik. Undo hanya untuk edit inline, bukan aksi bulk.
- Konflik 409 (mis. NISN/NIP sudah dipakai) → revert, fokus ke field, pesan spesifik.

### 4.6 State Khusus Data Master

| Kondisi | Pola |
| :--- | :--- |
| Empty pertama | Header tabel tetap; ilustrasi garis + CTA "Impor Dapodik" (utama) dan "Tambah manual" (sekunder). |
| No-result | Sebut query + filter aktif; tombol "Hapus filter"; tanpa CTA impor. |
| Loading | Skeleton baris; toolbar dan filter tetap interaktif. |
| Error | Kartu inline di area tabel + kode request; filter tidak hilang. |
| Read-only | Badge "Hanya lihat" di header; aksi tulis disembunyikan, bukan sekadar disabled; tooltip alasan pada kontrol yang tersisa. |
| Lisensi read-only | Banner merah §7; workspace tetap dapat dibaca dan diekspor. |
| Data tertunda | Badge "Data tertunda > 15 dtk" + tombol muat ulang; angka lama tidak dianggap final. |
| Saving/bulk | Bulk bar menampilkan progres "12/50"; baris yang sedang diproses tidak dapat dipilih ulang. |

### 4.7 Aksesibilitas Workspace

- Urutan fokus: rail → search → filter → tabel → drawer. Drawer tidak pernah berada di belakang overlay lain.
- Simpan, undo, dan hasil bulk diumumkan `aria-live="polite"`; error memakai `assertive`.
- Target sentuh kontrol tabel ≥ 48 px; compact hanya mengecilkan tinggi visual, bukan area klik.
- Status selalu ikon + teks; baris terpilih memakai checkbox + penanda, bukan warna saja.
- Focus ring 2 px `text-primary` dengan offset 2 px; tidak dihapus pada density compact.
- Pintasan dapat ditemukan lewat `?`; peta lengkap ada di 10 §3.2.1.

### 4.8 Potensi Duplikat (Review, bukan Merge)

- `users.identity_number` UNIQUE mencegah NISN/NIP persis ganda. Kandidat dari kemiripan nama atau `phone_wa`/wali hanya untuk review manual; kemiripan bukan bukti duplikat.
- Review membandingkan dua record side-by-side dan membuka drawer masing-masing. Tidak ada master choice, merge, relation transfer, FK migration, atau hard delete.
- Satu-satunya mutasi adalah menonaktifkan satu record kandidat: alasan wajib, konfirmasi `NONAKTIFKAN`, `users.is_active=false`, sesi dicabut, dan `audit_logs`.
- Relasi dan riwayat tetap pada record asal; tidak ada data yang dipindahkan. Record nonaktif tetap dapat difilter. Tidak ada undo otomatis.
- `skip` dan `update` adalah kebijakan impor, bukan aksi merge. `review` pada impor menandai kandidat tanpa menggabungkan record.
- Tidak ada tabel dismissal baru; menutup review tanpa mutasi tidak menyimpan status "bukan duplikat".

### 4.9 Papan Jadwal & Kartu Entitas

- Guru, rombel, dan mapel memakai **entity card**, bukan tabel: identitas di atas, meta ringkas, indikator beban/kapasitas, dan aksi di footer. Tiga sampai empat stat tile di atas workspace merangkum total, cakupan, dan anomali.
- Jadwal memakai **papan mingguan 5 kolom**; setiap kartu berisi waktu, mapel (dot warna), kelas/JP, guru, dan ruang. Slot bentrok guru/rombel ditandai amber, bukan disembunyikan.
- Toggle **Papan / Daftar** mempertahankan filter; panel samping menampilkan detail slot dan aksi edit. Di <760 px, default Daftar; papan tetap dapat digeser horizontal.
- Filter kelas/guru, pencarian, dan chip bentrok selalu terlihat di atas papan. Tidak ada tabel jadwal sebagai tampilan default.

---

## 5. Kiosk Mode (Layar Gerbang)

**Entry terpisah** (`/kiosk`), tanpa Inertia/session, device token + HMAC. Layar penuh, tanpa scroll, target sentuh ≥ 64 px.

### 5.1 Tata Letak
- Kamera tengah dengan bingkai panduan wajah dinamis (rasio 3:4).
- Nama sekolah + jam besar di atas; status engine + koneksi di sudut.
- Panel hasil *slide-up* 2 detik: foto, nama, kelas, jam, status.
- Tombol besar "Mode QR" di sudut bawah.
- Banner offline/provisional tidak boleh menutupi wajah.

### 5.2 State Machine UI

| State | Visual | Audio | Timeout |
| :--- | :--- | :--- | :--- |
| `IDLE` | Bingkai netral, teks "Silakan menatap kamera" | — | — |
| `DETECTING` | Bingkai putih, progres halus | — | 3 s → `IDLE` |
| `LIVENESS` | Bingkai biru, "Kedipkan mata / hadap lurus" | Chime pendek | 5 s → `IDLE` |
| `PROCESSING` | Bingkai netral, spinner minimal | — | 2 s → `ERROR` |
| `MATCH` | Bingkai **hijau glossy**, kartu profil | TTS generik (tanpa nama/kelas/NISN) | 2 s → `IDLE` |
| `LATE` | Bingkai **kuning amber**, badge "Terlambat" | TTS generik + nada peringatan | 2,5 s → `IDLE` |
| `NO_MATCH` | Bingkai netral, "Wajah belum dikenali" + tombol QR | Nada lembut | 2 s → `IDLE` |
| `AMBIGUOUS` | Bingkai kuning, "Perlu konfirmasi petugas" (tanpa nama) | Nada perhatian | Menunggu petugas |
| `SPOOF_SUSPECT` | Bingkai merah, "Gunakan wajah asli" | Nada peringatan | 2 s → `IDLE` |
| `OFFLINE_QUEUED` | Banner biru, "Tercatat sementara (offline)" | Chime | 2 s → `IDLE` |
| `ERROR` | Banner netral, kode error + "Hubungi petugas" | — | 5 s → `IDLE` |

**Aturan penting:**
- `AMBIGUOUS` **tidak** menampilkan nama kandidat di layar publik; detail hanya di layar petugas.
- TTS **generik**: tidak menyebut nama, kelas, atau NISN. Kartu visual boleh menampilkan nama/kelas (10 K3), tetapi NISN tidak pernah dirender di kiosk.
- `NO_MATCH`/`SPOOF_SUSPECT` tidak mencatat kehadiran.
- TTS berjalan asinkron; keterlambatan TTS tidak menunda perubahan visual.
- Saat offline: tidak ada pencocokan lokal; hasil selalu `OFFLINE_QUEUED`.
- QR tampil sebagai fallback; QR > 12 detik ditolak dengan pesan "QR Kedaluwarsa".

### 5.3 Kiosk Ergonomics
- Tinggi kamera 140–150 cm; jarak optimal 60–100 cm.
- Pencahayaan minimum 200 lux; hindari backlight jendela.
- Masker/helm → arahkan ke QR.
- Layar anti-glare; brightness ≥ 70%.
- Jika voice `id-ID` tidak tersedia di tablet, fallback ke chime + teks visual; JANGAN memblokir hasil.

---

## 6. Alur UX Penting

### 6.1 Koreksi Presensi (US-19)
1. Petugas membuka event/status → "Koreksi".
2. Pilih status baru + alasan wajib + lampiran opsional.
3. Preview dampak (JP terkait, notifikasi WA).
4. Konfirmasi → audit + notifikasi orang tua.
5. Koreksi > 7 hari hanya muncul untuk `kepala_sekolah`.

### 6.2 Izin/Sakit (US-07, US-15)
- Orang tua: unggah foto surat (maks. 5 MB), pilih tanggal, kirim.
- Wali kelas: pratinjau, approve/reject dengan catatan; status seluruh JP diperbarui.
- Jika siswa tetap scan masuk pada hari izin → badge konflik untuk ditinjau.

### 6.3 Enrollment Wajah (US-03)
- Operator memilih sumber (folder/rapor/webcam).
- Sistem menampilkan kualitas per foto; foto gagal masuk review queue.
- Consent wajib dicentang per siswa (diwakili orang tua).
- Sebelum simpan: peringatan duplikat wajah antar-siswa.

### 6.4 Review Konflik Offline
- Daftar event `PROVISIONAL`/`CONFLICT` dengan crop, waktu klien, waktu server.
- Aksi: terima, koreksi, atau tolak — semuanya ber-audit.

---

## 7. State Kosong, Error, dan Loading

| Kondisi | Tampilan |
| :--- | :--- |
| Data kosong | Ilustrasi garis + penjelasan + CTA utama |
| Gagal muat | Kartu error dengan tombol "Coba lagi" + kode request |
| Offline (dashboard) | Banner biru "Koneksi terputus"; aksi tulis dinonaktifkan |
| Lisensi grace | Banner kuning "Lisensi berakhir dalam X hari" |
| Read-only | Banner merah "Mode baca"; tombol tulis disembunyikan dengan tooltip |
| Skeleton | Hanya untuk konten > 300 ms; tidak berkedip |

---

## 8. Aksesibilitas

- WCAG 2.1 AA: kontras, fokus terlihat (`outline` 2 px `#0F172A`), urutan tab logis.
- Semua ikon status punya `aria-label`; error form dihubungkan `aria-describedby`.
- Target sentuh ≥ 48 px (dashboard), ≥ 64 px (kiosk).
- `prefers-reduced-motion` menonaktifkan slide/scale.
- Tidak ada informasi yang disampaikan hanya lewat warna.
- Kiosk dapat dioperasikan tanpa mouse.

---

## 9. Responsif

| Breakpoint | Perilaku |
| :--- | :--- |
| < 640 px | Satu kolom; KPI 2×2; navigasi bawah |
| 640–1024 px | Dua kolom; sidebar ringkas |
| 1024–1440 px | Bento 12 kolom; hero + 3 KPI |
| > 1440 px | Lebar konten maks. 1280 px; margin otomatis |
| Kiosk | 1024×768 s.d. 1920×1080, orientasi landscape |

---

## 10. Aset & Implementasi

- Ikon: `lucide-react` (stroke 1,75).
- Font di-*self-host* (tidak ada request ke CDN) agar sekolah tanpa internet tetap konsisten.
- Semua gambar capture disajikan lewat route terautentikasi; tidak ada URL publik permanen.
- Kiosk memakai service worker untuk cache shell; data siswa **tidak** di-cache untuk tampilan. Antrean offline menyimpan crop sementara dan dihapus setelah sinkronisasi berhasil.
- Dua bundel: `app` (Inertia) dan `kiosk` (standalone); target ukuran kiosk ≤ 250 KB gzip sebelum model WASM.

---

## 11. PWA & App Shell

PWA adalah cara distribusi web yang dapat dipasang, bukan aplikasi native. Pola ini tidak menambah layar, peran, user story, atau token. Kiosk tetap entry `/kiosk` terpisah, HTTPS, device token + HMAC, dan service worker sendiri. Spesifikasi state shell lintas layar ada di **10 §3.9**.

### 11.1 Cakupan

| Surface | Install | Service worker | Cache data |
| :--- | :--- | :--- | :--- |
| Aplikasi staf dan siswa | Ya, setelah login; affordance tidak memblokir | App shell dan aset statis | Tidak; tidak ada data siswa, presensi, foto, atau API |
| Portal Magic Link | Tidak menampilkan install prompt; dapat dibuka di browser | Shell statis dan halaman offline generik | Tidak; token dan data anak tidak disimpan |
| Kiosk | Tidak | Service worker kiosk terpisah | Antrean IndexedDB kiosk; bukan cache PWA |
| Cetak/PDF | Tidak | Tidak | Tidak |

PWA tidak menggantikan mekanisme notifikasi WhatsApp dan tidak menjanjikan web push.

### 11.2 Manifest

| Field | Nilai |
| :--- | :--- |
| `id`, `start_url`, `scope` | `/app` |
| `name`, `short_name` | `TATAP Smart School` / `TATAP` |
| `display` | `standalone` |
| `background_color` | `#F4F5F7` |
| `theme_color` | `#0F172A` |
| `lang`, `orientation` | `id`, `any` |
| `icons` | 192 px, 512 px, dan satu 512 px `maskable` |

Ikon memakai aset sekolah yang sudah ada. Manifest tidak memuat token, URL bertanda tangan, atau data pengguna.

### 11.3 Install Affordance

- Dua titik masuk: item "Pasang aplikasi" di menu profil dan satu kartu ringan di dashboard setelah dua sesi selesai. Tidak ada popup saat login.
- Kartu maksimal satu per sesi, dapat ditutup. Penolakan disimpan 30 hari; jangan menagih ulang sampai versi mayor berikutnya.
- `beforeinstallprompt` disimpan dan baru dipanggil dari aksi pengguna. Bila tidak tersedia, tampilkan bantuan peramban, bukan tombol mati.
- Safari iOS: petunjuk "Bagikan, lalu Tambahkan ke Layar Utama"; tidak ada `beforeinstallprompt`.
- Mode `display-mode: standalone` menyembunyikan affordance. Kiosk dan portal Magic Link tidak menampilkan affordance.
- Tombol dan kartu menggunakan target sentuh ≥ 48 px, focus ring, dan label yang jelas.

### 11.4 Update Lifecycle

- Service worker baru menunggu (`waiting`), tidak langsung mengambil alih. Banner non-blocking "Versi baru tersedia" dengan aksi "Muat ulang".
- Jangan memuat ulang otomatis saat drawer, form, inline edit, atau impor sedang kotor. Tunda sampai simpan, tutup drawer, atau konfirmasi pengguna.
- `skipWaiting` hanya dipanggil dari aksi pengguna; setelah reload, cache versi lama dihapus.
- Saat offline, update ditunda dan banner menjelaskan bahwa koneksi diperlukan.
- Versi aplikasi dari `GET /health` terlihat di T9. Tidak ada auto-update yang memutus sesi kiosk.

### 11.5 Cache dan Offline App Shell

| Jenis request | Strategi | Alasan |
| :--- | :--- | :--- |
| Navigasi dokumen aplikasi | Network-first, fallback halaman offline generik | HTML terautentikasi dapat memuat props pengguna dan CSRF; jangan di-cache |
| Aset statis berversi (JS, CSS, font, ikon, manifest) | Cache-first, hapus cache versi lama saat aktivasi | Aman dan cepat; tidak berisi data |
| API, Inertia JSON, dan mutasi | Network-only | Tidak boleh ada data presensi atau siswa yang basi |
| Foto siswa, capture, lampiran, QR, token, CSRF | Tidak pernah masuk cache | Privasi dan anti-replay |
| Halaman offline | Precached statis | Menjelaskan status tanpa membocorkan data |

Aturan:
- Offline hanya berarti "shell tersedia", bukan "data tersedia". Banner: "Koneksi terputus. Data kehadiran memerlukan koneksi." Daftar dan angka tidak ditampilkan dari cache.
- Aksi tulis dinonaktifkan saat offline dengan alasan yang terlihat. PWA tidak memiliki queue offline; antrean offline hanya milik kiosk.
- Portal Magic Link offline menampilkan "Tautan memerlukan koneksi" tanpa nama, kelas, atau foto.
- Logout menghapus runtime cache dan cache data sensitif. Service worker boleh tetap terdaftar untuk shell.
- Tidak ada background sync, web push, atau cache API di MVP. Notifikasi tetap lewat WhatsApp.
- Token Magic Link tidak boleh disimpan di cache, log, atau URL yang di-precache.

### 11.6 Standalone dan iOS

- Deteksi `display-mode: standalone`; sembunyikan install, hormati `safe-area-inset`, sediakan tombol kembali in-app karena tidak ada chrome peramban.
- iOS hanya mendukung Add to Home Screen manual; web push dan background sync tidak dijamin. Tampilkan catatan itu di bantuan install, bukan sebagai janji fitur.
- Aplikasi dapat dimuat ulang saat kembali dari background di iOS; jangan mengandalkan state di memori untuk transaksi yang belum disimpan.

### 11.7 Keamanan dan Privasi

- PWA wajib HTTPS. Scope service worker hanya aplikasi non-kiosk; route kiosk dikecualikan.
- Tidak ada cache untuk cookie, `Set-Cookie`, CSRF, token sesi, token Magic Link, TOTP, QR payload, foto, embedding, atau respons API.
- Cache dibersihkan saat logout dan saat pergantian versi. Tidak ada data siswa yang tersisa di perangkat setelah logout.
- Pesan install, update, dan offline tidak boleh menampilkan nama siswa atau detail kehadiran.
- Kiosk tetap memakai kontrak device token + HMAC dan antrean provisional sendiri; PWA tidak boleh membaca antrean kiosk. Kiosk tidak melakukan pencocokan wajah lokal; antrean hanya menyimpan event sementara untuk diverifikasi server.

### 11.8 Aksesibilitas

- Kartu install, banner update, dan banner offline memakai `role="status"` atau `role="alert"` yang sesuai dan `aria-live`.
- Tombol "Pasang", "Nanti", "Muat ulang", dan "Tutup" dapat dijangkau keyboard; urutan fokus tidak melompat ke konten di belakang.
- Jangan memindahkan fokus otomatis saat banner muncul; fokus hanya pindah setelah aksi pengguna.
- Animasi banner mengikuti `prefers-reduced-motion`; tanpa slide atau bounce.
- Teks bantuan iOS memakai bahasa Indonesia dan dapat dibaca pembaca layar.

### 11.9 State Matrix

| State | Tampilan | Aksi |
| :--- | :--- | :--- |
| `UNSUPPORTED` | Tidak ada tombol install; tautan bantuan peramban | Baca bantuan |
| `INSTALLABLE` | Kartu atau item menu "Pasang aplikasi" | Pasang, nanti |
| `INSTALLED` / `STANDALONE` | Affordance disembunyikan; shell standalone | Lanjut bekerja |
| `UPDATE_READY` | Banner "Versi baru tersedia" | Muat ulang, tunda |
| `OFFLINE_SHELL` | Banner offline; data tidak tersedia | Coba lagi saat online |
| `INSTALL_DISMISSED` | Tidak ada penagihan selama 30 hari | Buka menu bila ingin |
| `INSTALL_FAILED` | Pesan singkat + bantuan | Coba lagi atau buka browser |

### 11.10 QA Acceptance

- Install muncul sekali, dapat ditutup, tidak menagih ulang dalam 30 hari, dan tidak muncul di login, kiosk, atau portal Magic Link.
- Mode standalone menyembunyikan affordance dan menghormati safe area.
- Offline hanya memuat shell; tidak ada nama siswa, presensi, foto, atau angka dari cache.
- Cache inspection membuktikan tidak ada API, HTML terautentikasi, token, atau capture yang tersimpan.
- Update menunggu selama form kotor, lalu berhasil setelah aksi pengguna.
- Logout menghapus cache data; kiosk dan antreannya tidak terpengaruh.
- Petunjuk iOS tampil di Safari dan tidak menjanjikan push/background.

