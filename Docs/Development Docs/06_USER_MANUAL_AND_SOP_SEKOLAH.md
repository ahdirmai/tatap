# 06. User Manual & SOP Operasional Sekolah (10 Peran)
**Proyek:** Smart School Gate & Academic Attendance System
**Versi Dokumen:** 1.1 · **Tanggal:** 2026-12-03 · **Status:** Revised — menggantikan v1.0
**Peran:** `super_admin`, `operator_tu`, `kepala_sekolah`, `wali_kelas`, `guru_mapel`, `guru_piket`, `guru_bk`, `satpam`, `siswa`, `orang_tua`

> Satu guru dapat memegang beberapa peran sekaligus; menu yang tampil adalah gabungan izin peran tersebut.

---

## 1. SOP Harian Gerbang

### 1.1 Persiapan (05:45)
1. Nyalakan tablet kiosk; aplikasi terbuka otomatis pada `/kiosk`.
2. Pastikan **ikon gembok HTTPS** muncul dan indikator **Biometric Engine** hijau.
3. Cek status lisensi: tidak ada banner merah/kuning.
4. Lakukan satu scan uji dengan kartu uji; pastikan kartu nama tampil benar dan TTS generik berbunyi tanpa menyebut nama/kelas.
5. Jika kamera tidak muncul: pastikan sertifikat CA terpasang dan jam tablet benar.

### 1.2 Kedatangan (06:00–07:00)
1. Siswa menatap kamera pada bingkai panduan (jarak 60–100 cm).
2. Hasil:
   - **Hijau** = hadir; nama, kelas, dan jam tampil (tanpa NISN); TTS menyapa secara generik tanpa menyebut nama/kelas.
   - **Kuning** = terlambat; poin dan catatan piket dibuat.
   - **Abu-abu** = wajah tidak dikenali; arahkan ke **Mode QR**.
   - **Merah** = indikasi spoof; minta siswa melepas penutup wajah dan ulangi.
   - **Biru** = offline; tercatat sementara dan disinkronkan otomatis.
3. Jika `AMBIGUOUS` muncul, petugas memverifikasi manual lewat layar petugas; **jangan** menebak.

### 1.3 Keterlambatan (> 07:00)
- Sistem otomatis mencatat **Terlambat** dan menambah poin.
- Guru piket mencatat alasan (opsional) pada menu **Keterlambatan**.
- Orang tua menerima WhatsApp.

### 1.4 Kepulangan
1. Petugas mengubah kiosk ke mode **Absen Pulang** (tombol besar).
2. Siswa scan wajah/QR sebelum meninggalkan gerbang.
3. Scan pulang sebelum jam pulang resmi memerlukan **Gate Pass**; tanpa pass, status masuk review piket.

---

## 2. Panduan per Peran

### A. Operator TU (`operator_tu`)
- **Data Master:** gunakan pencarian global (NISN/NIP/nama), saved view (mis. "Tanpa rombel", "Belum enrollment", "Potensi duplikat"), dan panel **Data Health** sebelum impor.
- **Edit massal:** pilih baris → assign rombel/nonaktifkan/ekspor/enrollment → tinjau preview + alasan → konfirmasi. Aksi massal tidak memiliki undo; inline edit field aman dapat di-undo 10 detik.
- **Impor:** wizard 4 langkah (upload → map kolom → validasi → impor); unduh baris gagal; kebijakan exact duplicate `skip`/`update`; kandidat mirip masuk review manual; jangan menutup tab saat impor.
- **Potensi duplikat:** bandingkan side-by-side, buka tiap profil, lalu skip/update atau nonaktifkan record duplikat dengan alasan dan audit. **Tidak ada penggabungan akun/relasi otomatis di v1.0.**
- **Awal semester:** impor Dapodik (Excel/CSV), verifikasi NISN/NIP, jalankan batch promote.
- **Enrollment wajah:** pastikan consent orang tua tercatat; unggah folder foto; tinjau review queue untuk foto blur/ganda.
- **Device kiosk:** buat pairing code (berlaku 10 menit), masukkan pada layar pairing kiosk, beri nama lokasi.
- **Backup:** cek status backup 23:00 setiap pagi; lakukan restore drill bulanan.
- **Lisensi:** unggah file lisensi; perpanjang sebelum masa grace berakhir.
- **Jangan** membagikan device secret atau file lisensi.

### B. Kepala Sekolah (`kepala_sekolah`)
- Pantau 3 KPI di dashboard; tinjau guru yang belum mengisi jurnal.
- Setujui surat tugas/dispensasi; dokumen memiliki QR verifikasi internal (**bukan TTE legal**).
- Koreksi presensi > 7 hari hanya dapat dilakukan peran ini; alasan wajib.
- Terima laporan mingguan otomatis.

### C. Wali Kelas (`wali_kelas`)
- Setiap pagi sebelum 07:30 tinjau **Antrean Izin**; pratinjau surat, approve/reject dengan catatan.
- Approve mengubah seluruh JP pada rentang tanggal; jika siswa tetap scan masuk, tinjau **konflik**.
- Unduh rekap semester (Excel) untuk e-Rapor.
- Tindak lanjuti early warning alpha 2 hari berturut-turut.

### D. Guru Mapel (`guru_mapel`)
1. Masuk kelas → **Buka Sesi Pelajaran** (scan wajah/QR atau manual sesuai kebijakan).
2. Lakukan presensi: Quick-Tap Grid atau scan kartu siswa.
3. Tinjau indikasi **Bolos Jam Tengah**: siswa yang scan gerbang tetapi tidak di kelas.
4. Isi **Jurnal Mengajar** (2–3 baris) sebelum menutup sesi.
5. Jika sesi tidak bisa dibuka, hubungi guru piket untuk penugasan **inval**.

### E. Guru Piket (`guru_piket`)
- Terbitkan **Gate Pass**: pilih siswa, alasan, masa berlaku; tampilkan QR ke satpam.
- Tinjau **Konflik Offline** dan event `PROVISIONAL`; terima/koreksi/tolak dengan alasan.
- Catat keterlambatan dan tindak lanjut awal.
- Jangan mengoreksi data hari sebelumnya kecuali darurat (eskalasi ke kepala sekolah).

### F. Guru BK (`guru_bk`)
- Pantau **Radar Poin** dan siswa yang mendekati ambang SP.
- Terbitkan SP 1–3 (PDF + kode verifikasi); catat tindak lanjut konseling.
- Void pelanggaran hanya dengan alasan; audit tercatat.

### G. Satpam (`satpam`)
- Validasi QR **Gate Pass** di gerbang keluar/masuk.
- Bantu siswa yang wajahnya tidak dikenali; arahkan ke QR.
- Laporkan kiosk error/offline ke guru piket.

### H. Siswa (`siswa`)
- Buka **Kartu Pelajar Digital**; QR berubah setiap 10 detik.
- Jangan menggunakan screenshot; QR > 12 detik ditolak.
- GPS self-attendance **tidak tersedia di v1.0**; fitur pasca-GA hanya jika sekolah mengaktifkan dan change control disetujui.

### I. Orang Tua (`orang_tua`)
- Klik **Magic Link** pada WhatsApp (berlaku 24 jam, sekali pakai). Tautan membuka sesi browser yang hanya terikat pada satu anak dan berakhir saat tab ditutup/kedaluwarsa; tidak ada login permanen dan tidak ada akses ke anak lain.
- Lihat bukti kehadiran + foto (jika tersedia) dan ajukan izin/sakit dengan lampiran.
- Berikan/mencabut consent biometrik melalui menu **Privasi**.
- Permintaan ekspor/hapus data **dicatat** petugas; tidak ada SLA dan tidak ada penghapusan data sampai keputusan legal menetapkan cakupan hapus vs retensi (presensi 5 tahun ajaran, audit log 2 tahun). Jangan menjanjikan "data sudah dihapus".

### J. Super Admin (`super_admin`)
- Hanya akses dukungan time-limited (maks. 4 jam) dengan persetujuan operator.
- Semua tindakan tercatat di audit log.
- Tidak melakukan perubahan data harian.

---

## 3. Prosedur Khusus

### 3.1 Kiosk Offline
1. Banner biru **"Tercatat sementara (offline)"** muncul.
2. Kiosk tetap menerima scan wajah (antrean IndexedDB), **tanpa** pencocokan; QR offline tidak tersedia.
3. Saat jaringan pulih, event disinkronkan otomatis; petugas meninjau konflik.
4. Jangan mematikan tablet sebelum antrean kosong; jika terpaksa, jangan hapus data browser.

### 3.2 Koreksi Presensi
1. Buka event/status → **Koreksi**.
2. Pilih status baru, isi alasan, lampirkan bukti bila ada.
3. Tinjau dampak (JP, notifikasi) → konfirmasi.
4. Koreksi > 7 hari: hubungi kepala sekolah.

### 3.3 Wajah Tidak Dikenali Berulang
1. Cek pencahayaan, masker, helm, atau posisi kamera.
2. Gunakan QR sebagai fallback.
3. Laporkan ke operator untuk enrollment ulang (dengan consent).
4. Jangan mendaftarkan wajah siswa lain sebagai solusi.

### 3.4 Ganti/Reset Device
1. Operator menonaktifkan device lama (`devices.is_active=false`).
2. Buat pairing code baru; daftarkan tablet pengganti.
3. Secret lama otomatis tidak berlaku.

### 3.5 Insiden Salah Identifikasi
1. Petugas segera koreksi status (US-19) dan catat alasan.
2. Notifikasi koreksi dikirim ke orang tua.
3. Laporkan ke operator; tinjau kualitas foto/threshold.
4. Jika berulang pada siswa yang sama, pertimbangkan enrollment ulang.

### 3.6 WhatsApp Gateway (WAHA)
1. Buka dashboard WAHA via SSH tunnel/localhost; jangan membuka port ke LAN/internet.
2. Jika sesi `WORKING` false: scan QR ulang dari HP nomor sekolah.
3. Kirim pesan uji dari menu **Notifikasi**; cek outbox `SENT`.
4. Jangan mengirim blast marketing; hanya notifikasi transaksional.
5. Jangan membagikan API key/QR/session volume.

### 3.7 PWA (Staf/Siswa)
1. Staf atau siswa membuka `https://tatap.sekolah.internal` di Chrome/Edge atau Safari, lalu masuk dengan akunnya.
2. Pilih **Install app / Tambahkan ke layar utama**. Portal Magic Link orang tua tetap dibuka di browser dan tidak menampilkan install prompt.
3. PWA hanya menyimpan app shell; data tetap online. Jangan mengandalkan PWA saat offline untuk data terbaru.
4. Jika versi baru tersedia, muat ulang saat diminta; jangan menutup paksa saat sinkronisasi.
5. Di iOS, staf/siswa memasang lewat Safari > Share > Add to Home Screen; push tidak dijamin.

### 3.8 Lisensi
- **Grace:** banner kuning, semua fungsi jalan.
- **Read-only:** banner merah, absensi tetap jalan, konfigurasi terkunci.
- Hubungi vendor dengan fingerprint yang tampil di halaman lisensi.

---

## 4. Jadwal Operasional

| Waktu | Aktivitas | Penanggung jawab |
| :--- | :--- | :--- |
| 05:45 | Cek kiosk, lisensi, engine | Satpam/Guru piket |
| 06:00–07:00 | Kedatangan | Kiosk + piket |
| 07:30 | Tutup antrean izin pagi | Wali kelas |
| 15:00–16:00 | Kepulangan | Kiosk + piket |
| 16:00 | Cek sesi/jurnal belum ditutup | Kepala sekolah |
| 23:00 | Backup otomatis | Sistem |
| Senin | Review poin & SP | Guru BK |
| Bulanan | Restore drill + audit akses | Operator TU |

---

## 5. Larangan

- Membagikan akun, device token, atau file lisensi.
- Mengedit langsung database atau menghapus audit log.
- Menyimpan screenshot QR siswa.
- Mengunggah wajah tanpa consent.
- Mengekspos kiosk/API ke internet.
- Mengklaim dokumen internal sebagai TTE legal.
- Membagikan API key/QR/session volume WhatsApp.
- Menggunakan gateway WhatsApp untuk blast marketing.
