# 05. Deployment, Server Setup & Operations Runbook
**Proyek:** Smart School Gate & Academic Attendance System
**Versi Dokumen:** 1.2 · **Tanggal:** 2026-12-03 · **Status:** Revised — PLAT-00 menambah provenance amd64, maintenance/queue drain, NTP/CA, row-count restore, WAHA-down monitoring
**Model Distribusi:** Single-Tenant Engine — 3 Mode Layanan Terkelola: (1) SaaS `app.tatapabsen.id` (`TATAP_WHITE_LABEL=false`), (2) Dedicated White-Label `[namasekolah].tatapabsen.id` (`TATAP_WHITE_LABEL=true`), (3) Managed On-Premise (Server & Domain Sekolah). Staging/preview sementara menggunakan Daytona default preview URL.
**Stack:** Laravel 12 + Octane/FrankenPHP, Rust/Axum + ONNX biometric service, React 19/Inertia 2 + Kiosk standalone, PostgreSQL 16 + pgvector, Valkey 8, WAHA (+ Meta Cloud API fallback), Caddy 2. Landing page `tatapabsen.id` dideploy terpisah dari folder `landing/`.

> Nilai SLO, retensi, lisensi, dan kapasitas mengikuti 02 §0. Runbook ini adalah prosedur operasional, bukan pengganti dokumen arsitektur.

---

## 1. Spesifikasi Hardware

### Paket A: Server Lokal Sekolah (Rekomendasi)
| Komponen | Minimum | Rekomendasi |
| :--- | :--- | :--- |
| CPU | Intel N100 (4 core) | Core i5 Gen-11+ |
| RAM | 8 GB | 16 GB DDR4 |
| Disk | 256 GB SSD | 512 GB NVMe |
| OS | Ubuntu Server 24.04 LTS | Ubuntu Server 24.04 LTS |
| Jaringan | LAN/Wi-Fi 5 | LAN gigabit + Wi-Fi 6 |
| Kapasitas | 1.000 siswa, 1 kiosk | 2.500 siswa, 2 kiosk |

**Target performa:** p95 ≤ 600 ms di LAN pada 50 scan berurutan (08 PERF-01). N100 dengan 2 thread ORT mampu memproses ±7.500 vektor exact scan.

### Paket B: Server Terkelola Vendor (Managed Cloud — `app.tatapabsen.id` & `[namasekolah].tatapabsen.id`)
Semua mode tetap memakai **1 codebase single-tenant** dengan **isolasi basis data PostgreSQL per sekolah** dan flag env `TATAP_WHITE_LABEL=false|true` serta `TATAP_DEPLOYMENT_MODE=saas|dedicated_whitelabel|on_premise`:

| Skala Layanan | Spesifikasi VPS / Dedicated (Region SG / JKT) | Perkiraan Kapasitas | Catatan Arsitektur |
| :--- | :--- | :--- | :--- |
| **Starter (1–5 Sekolah)** | **4 vCPU (x86_64), 8 GB RAM, 160 GB NVMe**, 100+ Mbps, Ubuntu 24.04 LTS | Hingga ~5.000 siswa total | 1 PostgreSQL (DB terpisah per sekolah), 1 Rust ONNX Biometric Service stateless (2–4 thread), 1 Valkey, WAHA, Caddy TLS otomatis. |
| **Growth (6–20 Sekolah)** | **8 vCPU, 16–32 GB RAM, 320–500 GB NVMe**, 1 Gbps | Hingga ~20.000 siswa total | Skala horizontal Rust Biometric (`2–4` replika) untuk menahan spike gerbang pagi `06:15–07:15 WIB`; backup `age` + `rclone` harian. |
| **Staging / Demo (Daytona)** | Sandbox Linux Daytona (`daytona-v0`) | Demo & QA end-to-end | Menggunakan **Daytona default preview URL** selama domain `tatapabsen.id` belum aktif; memisahkan preview App TATAP dan Landing Page (`landing/` + proxy AI Advisor ke `router.ahdirmai.my.id` model `rvr/deepseek-1017`). |

- Catatan lisensi cloud VPS: sebagian VPS mengekspos `product_uuid` kosong/duplikat. Gunakan fingerprint 2-dari-3 (`machine-id` + hostname/serial disk).

### Kiosk
- Tablet Android ≥ 10, RAM ≥ 4 GB, kamera depan ≥ 1080p, Chrome ≥ 120.
- Mode kiosk (Fully Kiosk Browser / Chrome kiosk mode), auto-start, disable sleep.
- Root CA internal terpasang (lihat §3.2).

---

## 2. Topologi Layanan

```text
Internet ──> Cloudflare Tunnel ──> Caddy (portal host saja)
LAN ──────> Caddy :443 (TLS internal CA) ──> app :8000
                                          ├─> worker (queue:work)
                                          ├─> scheduler (schedule:work)
                                          └─> biometric :9001 (network internal)
                                                db :5432, valkey :6379 (internal)
```

**Port yang dipublikasikan ke LAN:** hanya `443/tcp` (Caddy). Port lain terikat ke network internal Docker.

---

## 3. Instalasi Standar (< 30 Menit)

### 3.1 Persiapan Server
```bash
sudo apt update && sudo apt install -y docker.io docker-compose-v2 ufw
sudo systemctl enable --now docker

# Firewall
sudo ufw default deny incoming
sudo ufw allow 22/tcp
sudo ufw allow 443/tcp
sudo ufw enable

# Fingerprint lisensi
sudo cat /sys/class/dmi/id/product_uuid
sudo cat /etc/machine-id
lsblk -no SERIAL /dev/nvme0n1
```

### 3.2 Struktur Direktori
```text
/opt/tatap/
├── docker-compose.yml
├── .env
├── Caddyfile
├── models/
│   ├── face_detection_yunet_2023mar.onnx
│   ├── face_recognition_sface_2021dec.onnx
│   └── pad.onnx                 # model PAD (gate rilis)
├── storage/
│   ├── captures/
│   ├── backups/
│   └── license/
├── secrets/
│   ├── age.key               # private key backup (mode 600)
│   └── rclone.conf           # kredensial Google Drive
├── waha/
│   ├── sessions/             # kredensial sesi WhatsApp (state, bukan cache)
│   └── media/
├── caddy/
│   └── data/                    # sertifikat & root CA (volume)
└── cloudflared/
    ├── config.yml
    └── creds.json
```

### 3.3 `docker-compose.yml`
```yaml
services:
  caddy:
    image: caddy:2-alpine
    restart: unless-stopped
    ports: ["443:443"]
    volumes:
      - ./Caddyfile:/etc/caddy/Caddyfile:ro
      - ./caddy/data:/data
      - ./caddy/config:/config
    depends_on:
      app:
        condition: service_healthy

  app:
    image: registry.vendor.id/tatap-app:1.0.0
    restart: unless-stopped
    env_file: .env
    volumes:
      - ./storage:/app/storage
      - ./secrets:/app/secrets:ro
    expose: ["8000"]
    healthcheck:
      test: ["CMD", "curl", "-fsS", "http://127.0.0.1:8000/health"]
      interval: 15s
      timeout: 3s
      retries: 5
    depends_on:
      db:
        condition: service_healthy
      valkey:
        condition: service_healthy

  worker:
    image: registry.vendor.id/tatap-app:1.0.0
    restart: unless-stopped
    command: ["php", "artisan", "queue:work", "--queue=high,default", "--tries=3", "--timeout=90"]
    env_file: .env
    volumes: ["./storage:/app/storage", "./secrets:/app/secrets:ro"]
    depends_on:
      app:
        condition: service_healthy

  scheduler:
    image: registry.vendor.id/tatap-app:1.0.0
    restart: unless-stopped
    command: ["php", "artisan", "schedule:work"]
    env_file: .env
    volumes: ["./storage:/app/storage", "./secrets:/app/secrets:ro"]
    depends_on:
      app:
        condition: service_healthy

  biometric:
    image: registry.vendor.id/tatap-biometric:1.0.0
    restart: unless-stopped
    env_file: .env
    volumes:
      - ./models:/app/models:ro
    expose: ["9001"]
    healthcheck:
      test: ["CMD", "curl", "-fsS", "http://127.0.0.1:9001/health"]
      interval: 15s
      timeout: 3s
      retries: 5

  db:
    image: pgvector/pgvector:pg16
    restart: unless-stopped
    environment:
      POSTGRES_DB: tatap
      POSTGRES_USER: tatap
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U tatap -d tatap"]
      interval: 10s
      timeout: 5s
      retries: 10

  valkey:
    image: valkey/valkey:8-alpine
    restart: unless-stopped
    command: ["valkey-server", "--appendonly", "yes", "--maxmemory", "256mb", "--maxmemory-policy", "allkeys-lru"]
    volumes:
      - valkeydata:/data
    healthcheck:
      test: ["CMD", "valkey-cli", "ping"]
      interval: 10s
      timeout: 3s
      retries: 5

  waha:
    image: devlikeapro/waha:latest
    restart: unless-stopped
    env_file: .env
    environment:
      WHATSAPP_HOOK_HMAC_KEY: ${WA_WEBHOOK_SECRET}
    expose: ["3000"]
    volumes:
      - ./waha/sessions:/app/.sessions
      - ./waha/media:/app/.media
    healthcheck:
      test: ["CMD-SHELL", "node -e \"fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))\""]
      interval: 20s
      timeout: 5s
      retries: 5

  tunnel:
    image: cloudflare/cloudflared:latest
    restart: unless-stopped
    command: ["tunnel", "--no-autoupdate", "--config", "/etc/cloudflared/config.yml", "run"]
    volumes:
      - ./cloudflared:/etc/cloudflared:ro
    depends_on:
      caddy:
        condition: service_started

volumes:
  pgdata:
  valkeydata:
```

> Image `tatap-app` wajib memuat `curl`, `pg_dump`, `age`, dan `rclone`; image `tatap-biometric` wajib memuat `curl` untuk healthcheck.

### 3.4 `Caddyfile`
```caddyfile
https://tatap.sekolah.internal {
    tls internal
    encode zstd gzip

    header {
        Strict-Transport-Security "max-age=31536000; includeSubDomains"
        X-Content-Type-Options "nosniff"
        X-Frame-Options "DENY"
        Referrer-Policy "same-origin"
        Cross-Origin-Opener-Policy "same-origin"
        Cross-Origin-Embedder-Policy "require-corp"
        Cross-Origin-Resource-Policy "same-origin"
        Permissions-Policy "camera=(self), microphone=(), geolocation=(self)"
    }

    reverse_proxy app:8000
}

https://portal.sekolah.domain.id {
    tls internal
    encode zstd gzip
    @kiosk path /kiosk* /api/v1/kiosk*
    respond @kiosk 404
    header {
        Strict-Transport-Security "max-age=31536000; includeSubDomains"
        X-Content-Type-Options "nosniff"
        X-Frame-Options "DENY"
        Referrer-Policy "same-origin"
    }
    reverse_proxy app:8000
}
```
Root CA tersedia di `./caddy/data/caddy/pki/authorities/local/root.crt`. Pasang di tablet kiosk:
- **Manual:** Settings → Security → Install certificate → CA certificate.
- **MDM:** distribusikan profil CA + hostname.

> **PWA:** sajikan `manifest.webmanifest` dan `sw.js` dengan `Cache-Control: no-cache`; respons API dan halaman berisi data siswa dengan `Cache-Control: no-store`. Service worker hanya meng-cache app shell/aset statis, bukan data sensitif.

> **DNS lokal:** hostname `tatap.sekolah.internal` harus diarahkan ke IP server (DNS router atau entri `hosts` di perangkat admin/kiosk). Untuk portal, hostname publik diarahkan ke Cloudflare Tunnel.

### 3.5 `cloudflared/config.yml` (hanya portal)
```yaml
tunnel: <TUNNEL_ID>   # ganti dengan ID tunnel dari dashboard Cloudflare
credentials-file: /etc/cloudflared/creds.json
ingress:
  - hostname: portal.sekolah.domain.id
    service: https://caddy:443
    originRequest:
      noTLSVerify: true
  - service: http_status:404
```
**Jangan** memetakan `/kiosk/*` atau `/api/v1/kiosk/*` ke tunnel.

### 3.6 Environment (contoh kunci)
```dotenv
APP_ENV=production
APP_URL=https://portal.sekolah.domain.id   # URL publik untuk magic link
KIOSK_URL=https://tatap.sekolah.internal
APP_KEY=base64:...
DB_HOST=db
DB_DATABASE=tatap
DB_USERNAME=tatap
DB_PASSWORD=...
REDIS_HOST=valkey
BIOMETRIC_URL=http://biometric:9001
BIOMETRIC_SERVICE_TOKEN=...
FACE_MODEL_VERSION=sface-2021dec
# Nilai awal seeding; runtime membaca school_settings
FACE_MATCH_THRESHOLD=0.450
FACE_MATCH_MARGIN=0.060
LICENSE_PATH=/app/storage/license/license.json
BACKUP_AGE_IDENTITY=/app/secrets/age.key
BACKUP_AGE_RECIPIENT=age1...
RCLONE_CONFIG=/app/secrets/rclone.conf
RCLONE_REMOTE=gdrive:tatap-backup
# Gateway WhatsApp self-host (default)
WA_PROVIDER=WAHA
WA_GATEWAY_URL=http://waha:3000
WA_GATEWAY_API_KEY=...       # kunci polos yang dipakai app di header X-Api-Key
WA_WEBHOOK_SECRET=...        # secret bersama untuk HMAC webhook
WAHA_API_KEY=sha512:...      # hash SHA-512 dari WA_GATEWAY_API_KEY
WHATSAPP_HOOK_URL=http://app:8000/api/v1/webhooks/wa
WHATSAPP_HOOK_EVENTS=message,message.ack,session.status
WAHA_DASHBOARD_USERNAME=operator
WAHA_DASHBOARD_PASSWORD=...

# Fallback Cloud API resmi (opsional)
WA_API_URL=https://graph.facebook.com/v21.0
WA_PHONE_NUMBER_ID=...
WA_ACCESS_TOKEN=...
WA_TEMPLATE_ATTENDANCE=attendance_v1
```

### 3.7 Urutan Aktivasi
1. `docker compose up -d db valkey` → tunggu sehat.
2. `docker compose run --rm app php artisan migrate --seed --force` (fresh install only; upgrade needs the approved identity-mapping migration).
3. `docker compose up -d biometric app caddy worker scheduler waha tunnel`.
4. Buka `https://tatap.sekolah.internal/setup`.
5. Unggah file lisensi; sistem menampilkan fingerprint untuk verifikasi vendor.
6. Isi profil sekolah + jam gerbang + threshold awal.
7. Impor Dapodik; jalankan enrollment (consent wajib).
8. Pairing kiosk: buat kode di menu Device → masukkan pada layar pairing kiosk.
9. Uji 10 scan; cek `/health/ready` dan latensi.
10. Pairing WhatsApp: buka dashboard WAHA via SSH tunnel (`ssh -L 3000:127.0.0.1:3000 operator@server`), scan QR, lalu kirim pesan uji dari menu **Notifikasi**.
11. Pastikan webhook WAHA mengarah ke `http://app:8000/api/v1/webhooks/wa` dan signature diverifikasi.

---

## 4. Backup & Restore

### 4.1 Backup Harian (23:00)
Dijalankan `scheduler` (`php artisan backup:run`):
```bash
PGPASSWORD="$DB_PASSWORD" pg_dump -h "$DB_HOST" -U "$DB_USERNAME" -d "$DB_DATABASE" \
  --format=custom --no-owner \
  | age -r "$BACKUP_AGE_RECIPIENT" \
  | rclone rcat "$RCLONE_REMOTE/$(date +%F).dump.age"
```
- Retensi 90 hari; hapus otomatis. Backup mencakup database; file capture bersifat sementara (30 hari) dan tidak dibackup.
- Volume `waha/sessions` berisi kredensial sesi. Jika tidak dibackup terenkripsi, siapkan prosedur pairing ulang via QR (bukan insiden data).
- Backup **wajib** terenkripsi sebelum keluar server (berisi biometrik + data anak).
- Simpan juga salinan lokal 7 hari terakhir di `storage/backups/`.

### 4.2 Restore Drill (bulanan)
```bash
rclone copy "$RCLONE_REMOTE/2026-12-01.dump.age" /tmp/
age -d -i "$BACKUP_AGE_IDENTITY" /tmp/2026-12-01.dump.age > /tmp/restore.dump
PGPASSWORD="$DB_PASSWORD" pg_restore -h "$DB_HOST" -U "$DB_USERNAME" -d "$DB_DATABASE" \
  --clean --if-exists --no-owner /tmp/restore.dump
php artisan migrate:status
curl -fsS https://tatap.sekolah.internal/health/ready
```
Catat hasil (durasi, jumlah baris kunci) di log operasional. Target RTO 4 jam.
**Assertion wajib:** row count `users`, `user_roles`, `classrooms`, `subject_schedules`, `gate_events`, `attendance_days`, `lesson_attendances`, `face_embeddings`, `audit_logs` sama dengan sumber (toleransi 0); FK/orphan check 0; `/health/ready` 200; satu event scan uji tercatat. Restore ke host dengan fingerprint berubah mengikuti PLAT-06 (grace/reaktivasi), bukan hard-brick.

---

## 5. Update & Rollback

### 5.1 Prosedur Update
1. Unduh image tag baru + SBOM; verifikasi signature (cosign) bila tersedia.
2. Backup manual sebelum migrasi.
3. `docker compose pull`.
4. `docker compose run --rm app php artisan migrate --force`.
5. `docker compose up -d`.
6. Cek `/health/ready`, 3 scan uji, dan log error 10 menit.
7. Jika gagal: rollback ke tag sebelumnya + restore dump pra-migrasi.
**PLAT-03 upgrade gate:** databases that already applied the PLAT-01 framework `users` migration cannot run the canonical UUID-user migration automatically. Stop before step 4, retain the pre-migration backup, and wait for an approved identity-mapping/data-migration procedure. Do not drop or remap user IDs manually; current records lack a canonical `identity_number` mapping guarantee.

### 5.2 Aturan Migrasi
- Migrasi harus **backward-compatible satu versi** (expand → migrate → contract).
- Tidak ada `DROP COLUMN` pada rilis yang sama dengan penambahan fitur.
- Migrasi berjalan otomatis hanya di window maintenance yang dijadwalkan operator.
- Window: maintenance mode, hentikan `worker`/`scheduler`, tunggu queue kosong atau `queue:restart`, backup manual, migrasi, health check, 3 scan uji, keluar maintenance. Jika gagal: restore dump pra-migrasi + image lama; jangan jalankan `migrate:rollback` destruktif di produksi.

### 5.3 Provenance & Pipeline
- Build dan test wajib `linux/amd64` (CI), bukan arm64 lokal. Image produksi dipin dengan **digest** (`@sha256:`), bukan tag mutable.
- Setiap rilis membawa SBOM + checksum model (YuNet/SFace/PAD). Verifikasi signature `cosign` bila tersedia; jika tidak, digest allowlist + SBOM yang direview Lead.
- Tidak ada image `latest` untuk app/biometric/WAHA di produksi; versi dipin dan dicatat di release inventory.

### 5.4 NTP, Zona Waktu, dan CA
- OS memakai NTP aktif (`chrony`/`systemd-timesyncd`), clock UTC; aplikasi menyimpan `timestamptz` dan menghitung tanggal di `Asia/Jakarta`. Drift > 5 detik menjadi alert; drift > 60 detik memblokir kiosk HMAC (toleransi ±60 detik).
- Caddy internal CA menerbitkan ulang sertifikat otomatis; root CA dipasang di tablet. Sebelum root CA kedaluwarsa/diganti: distribusikan root baru via MDM/manual, verifikasi HTTPS + kamera, lalu hapus root lama. Jangan mematikan verifikasi TLS.

---

## 6. Monitoring & Alert

| Sinyal | Ambang | Aksi |
| :--- | :--- | :--- |
| `/health/ready` | gagal 3× berturut | Alert WA ke operator + vendor |
| Latensi verify-face p95 | > 800 ms (LAN) 15 menit | Cek CPU ORT, queue, disk |
| Queue depth | > 500 atau oldest > 5 menit | Tambah worker / cek WA gateway |
| Disk | > 85% | Purge capture kedaluwarsa, arsipkan log |
| Backup terakhir | > 26 jam | Alert; jalankan manual |
| Lisensi | < 30 hari | Notifikasi operator |
| Kiosk heartbeat | > 5 menit | Alert piket; cek jaringan/tablet |
| WAHA session | `WORKING` false > 2 menit | Alert operator; pairing ulang |
| Outbox tertua | > 5 menit | Cek WAHA/Cloud API; retry |
| Error rate 5xx | > 1% selama 5 menit | Rollback/insiden |

- Log terstruktur JSON, rotasi 14 hari.
- Laravel Horizon untuk queue; Laravel Pulse untuk metrik aplikasi.
- Saat WAHA down, jangan mengandalkan WhatsApp sebagai kanal alert: gunakan `/health/ready`, dashboard T10, dan log/alert lokal (email/SSH opsional). Outbox menahan pesan; fallback Cloud API hanya bila 03 §4.1 terpenuhi.
- Jangan pernah mengirim log berisi embedding, token, `totp_secret`, atau API key WAHA.
- Dashboard WAHA tidak dipublikasikan; akses hanya via SSH tunnel/localhost.

---

## 7. Keamanan Operasional

- SSH: key-only, `PermitRootLogin no`, `ufw` aktif.
- Container: non-root user, `no-new-privileges`, read-only root fs bila memungkinkan.
- Rahasia di `.env` (mode 600), bukan di image.
- Rotasi `BIOMETRIC_SERVICE_TOKEN` dan device secret saat offboarding.
- Akses dukungan vendor: tunnel time-limited (maks. 4 jam), approval operator, semua aksi diaudit.
- Larangan: mengekspos `db`, `valkey`, `biometric`, atau `app` langsung ke LAN/Internet.
- Pembaruan keamanan OS: `unattended-upgrades` untuk patch keamanan.

---

## 8. Kapasitas & Tuning

| Parameter | Nilai |
| :--- | :--- |
| Octane worker | 4 (N100) / 8 (i5) |
| ORT intra-op threads | 2 |
| Biometric concurrency | 2 (semaphore) |
| Queue worker | 2 |
| PostgreSQL `shared_buffers` | 2 GB |
| PostgreSQL `work_mem` | 32 MB |
| Valkey `maxmemory` | 256 MB, `allkeys-lru` |
| Capture retention | 30 hari |

Beban puncak desain 5 rps; uji soak 1 jam di 08 PERF-02.

---

## 9. Checklist Serah Terima

- [ ] `/health/ready` hijau; lisensi aktif; fingerprint tercatat.
- [ ] 10 scan uji (wajah + QR) < SLO; hasil benar.
- [ ] Kiosk HTTPS + kamera + TTS berfungsi; CA terpasang.
- [ ] Backup malam berjalan; restore drill lulus.
- [ ] WA template disetujui; 1 pesan uji terkirim < 10 detik.
- [ ] Matriks RBAC diuji untuk 10 peran.
- [ ] Operator dilatih: enrollment, pairing, koreksi, backup.
- [ ] Dokumen 06 (SOP) diserahkan; kontak eskalasi jelas.
