# 12. Route & API Map (SPEC-02)
**Proyek:** Smart School Gate & Academic Attendance System
**Versi Dokumen:** 1.1 · **Tanggal:** 2026-12-03 · **Status:** Approved contract — menggantikan label `proposed (SPEC-02 blocked)` di 10; D-02..D-06 (2026-12-03) diterapkan
**Pemilik:** Lead/PO · **Konsumen:** FE, BE, QA, DevOps

> Dokumen ini adalah peta route halaman dan endpoint F-01..F-33. Permission mengikuti **03 §2.1** (satu-satunya sumber kebenaran); scope data mengikuti **11 §3**; layar mengikuti **10**. Dokumen ini tidak menambah permission, tabel, atau layar. Endpoint dengan kontrak request/response terperinci tetap di **03 §4**; endpoint lain di sini memakai schema 03 dan error envelope 03 §4.1.

---

## 1. Konvensi

| Kelas route | Prefix | Auth | Catatan |
| :--- | :--- | :--- | :--- |
| Halaman staf/siswa (Inertia) | `/app/*` | Session + CSRF | PWA shell; cache hanya aset statis. Pengecualian: `/app/calendar` read-only juga untuk sesi anak `orang_tua` (browser-only, tanpa install) |
| Halaman portal orang tua | `/portal/*` | Sesi anak dari Magic Link | Browser-only; tanpa install prompt |
| Kiosk | `/kiosk/*` | Device token + HMAC untuk API; halaman tanpa session | Service worker terpisah; tidak lewat tunnel |
| API | `/api/v1/*` | Session, device, atau portal session | `Cache-Control: no-store` untuk data sensitif |
| Verifikasi publik | `/verify/{code}` | Publik | Tanpa PII; bukan TTE legal |
| Operasional | `/health`, `/health/ready` | Publik | Readiness 503 saat komponen wajib gagal |
| Aset PWA | `/manifest.webmanifest`, `/sw.js` | Publik | `no-cache`; tanpa data sensitif |

- Nama route halaman tidak boleh dipakai sebagai otorisasi; setiap request tetap dicek permission + row scope di server.
- Aksi tanpa izin tidak dirender dan tetap ditolak `403` bila dipanggil langsung.
- Semua POST non-event memakai `Idempotency-Key`; event kiosk memakai `client_event_id`.
- `/app/master/impor` adalah **satu-satunya** wizard impor (T3), dibuka dari T4. Tidak ada route impor kedua dan tidak ada layar ke-40.
- GPS/F-25 tidak memiliki route GA; seluruh route GPS ditandai post-GA dan tidak didaftarkan sampai PO mengubah 09 §3.

---

## 2. Halaman

| Route | Layar | Permission minimum | Data utama | QA |
| :--- | :--- | :--- | :--- | :--- |
| `/login` | T1 (login) | publik (rate limit 5/menit/IP) | `users`, sesi | SEC-02, SEC-04 |
| `/setup` | T2 | `school.settings` | `school_settings` | SETUP-01..03 |
| `/app` | Shell PWA | `pwa.access` | manifest/shell | PWA-01..05 |
| `/app/profile` | F-32 (drawer/modal, bukan layar baru) | `profile.manage` | `users` milik sendiri | AUTH-01 |
| `/app/dashboard` | P1 | `dashboard.executive` | agregat `attendance_days` | DASH-01 |
| `/app/operations` | T10 Ringkasan | `dashboard.operational` | agregat, health | DASH-02 |
| `/app/operations/notifications` | T10 Notifikasi | `notification.manage` | `wa_templates`, `notifications_outbox` | WA-02, WA-04, WA-07 (pending) |
| `/app/master/{entity}` | T4 | `master.view` / `master.manage` | 9 grup entitas 10 §3.2.1 | DM-01..05, RBAC-01 |
| `/app/master/impor` | T3 (dari T4) | `master.import` | `import_batches` | DM-03, PERF-03, ROUTE-01 |
| `/app/master/promosi` | T4 sub-route | `master.import` / `master.manage` | `student_profiles`, `classrooms` | DM-02, ROUTE-01 |
| `/app/enrollment` | T5 | `enrollment.manage` / `enrollment.view` | `enrollment_reviews`, `face_embeddings` | ACC-02, PERF-04, PRIV-01 |
| `/app/calendar` | T6 | `calendar.view` (read-only, semua peran 03 §2.1) / `calendar.manage` (editor `operator_tu`) | `academic_calendar` | CAL-01 |
| `/app/inval` | T7 | `inval.view` / `inval.manage` | `schedule_substitutions` | INVAL-01, RBAC-02 |
| `/app/devices` | T10/F-06 | `device.view` / `device.manage` | `devices` | SEC-06..08 |
| `/app/settings` | T9 | `school.settings` / `license.manage` / `backup.manage` / `audit.view` | `school_settings`, `audit_logs` | LICENSE, BACKUP, AUD-02 |
| `/app/gate` | G1 | `gate.monitor` (+ `attendance.correct.today` untuk aksi) | `gate_events`, `attendance_days` | MON-01, RBAC-03 |
| `/app/gate-passes` | G2 | `gatepass.issue` / `gatepass.view` | `gate_passes` | GATEPASS-01..03, PRINT-01 |
| `/app/corrections` | G3 | `attendance.correct.today` / `attendance.correct.history` | `attendance_corrections` | CORR-01/02 |
| `/app/teaching` | M1 | `session.open` | `subject_schedules`, `teaching_sessions` | SESSION-01, INVAL-01 |
| `/app/teaching/{session}` | M2 | `session.attend` | `lesson_attendances` | ATT-01, BOLOS-01/02 |
| `/app/teaching/{session}/close` | M3 | `session.journal` + pemilik sesi | `teaching_sessions` | SESSION-01 |
| `/app/leave` | W1 | `leave.view` / `leave.approve` | `leave_requests` | LEAVE-01 |
| `/app/leave/new` | S3 | `leave.submit` | `leave_requests` | LEAVE-01 |
| `/app/early-warning` | W2 | `earlywarning.view` (wali: kelas; kepala/BK: school-wide read-only) | `attendance_days`, `violations` | EW-01 |
| `/app/discipline` | B1 | `violation.view` / `violation.manage` / `sp.issue` / `bolos.followup` | `violations`, `warning_letters` | SP-01, BOLOS-01 |
| `/app/documents` | P2/T4 | `document.decide` / `document.request` / `document.view` | `document_requests` | DOC-01, DOC-02 |
| `/app/reports` | T8 | `report.export` | agregat presensi | EXPORT-01, PERF-05 |
| `/app/card` | S1 | `student.card` | `users`, TOTP server | QR-01..04, KIOSK-02 |
| `/app/history` | S4 | `history.view` (self) | `attendance_days`, `violations` | HIST-01 |
| `/kiosk` | K1–K9 | device aktif (pairing) | config/health | KIOSK-01..03, OFFLINE |
| `/portal/masuk` | O1 exchange | token Magic Link | `magic_link_tokens` | ML-01..03 |
| `/portal` | O1 | sesi anak | `gate_events`, `attendance_days` | ML-01..03 |
| `/portal/izin` | O2 | sesi anak | `leave_requests` | LEAVE-01 |
| `/portal/consent` | O4 | sesi anak | `consents`, `data_subject_requests` | PRIV-04..06 |
| `/portal/keluar` | O3/logout | sesi anak | — | ML-01..03 |
| `/verify/{code}` | PRINT-02 | publik (rate limit) | `warning_letters`, `document_requests` | PRINT-02, DOC-01 |

`/app/dashboard` hanya untuk `dashboard.executive`; `operator_tu` memakai `/app/operations`. `super_admin` memakai `/app/operations` + `/app/settings`; tidak ada rail Data Master.

### 2.1 Nav contract

Server mengirim `nav: [{id, href, badge?}]` yang sudah diresolusi dari allowlist 10 §2 + permission + scope. FE memiliki katalog tetap `id → route/label/ikon` dan **tidak** menghitung peran/izin. ID yang disetujui:

`operations`, `dashboard`, `master`, `enrollment`, `calendar`, `inval`, `reports`, `settings`, `devices`, `gate`, `gate-passes`, `corrections`, `teaching`, `leave`, `early-warning`, `discipline`, `documents`, `card`, `history`, `leave-new`, `kiosk`, `profile`.

Aturan: permission bukan penambah nav (`report.export`/`leave.view`/`device.view`/`history.view`/`session.open`/`violation.view` hanya aksi atau tautan langsung). Pengecualian allowlist eksplisit D-02/D-05: nav `calendar` dirender untuk semua pemegang `calendar.view` (staff + `siswa`; `orang_tua` memakai tautan dari O1) dan nav `early-warning` untuk `wali_kelas`/`kepala_sekolah`/`guru_bk`. Route tetap 404/403 tanpa izin. Surface D-02..D-06 sudah disetujui 2026-12-03 (13 §4); tidak ada surface lain di luar itu.

---

## 3. API Endpoint per Fitur

| Fitur | Endpoint | Permission | QA |
| :--- | :--- | :--- | :--- |
| F-01 Setup | `GET/PUT /api/v1/setup`, `POST /api/v1/setup/complete` | `school.settings` | SETUP-01..03 |
| F-02 Impor/promosi | `POST/GET /api/v1/imports`, `GET /api/v1/imports/{id}`, `GET /api/v1/imports/{id}/errors`, `POST /api/v1/promotions` | `master.import`/`master.manage` | DM-02/03, PERF-03 |
| F-03 Data Master | `GET/POST/PATCH /api/v1/master/{entity}`, `POST /api/v1/master/{entity}/bulk`, `GET /api/v1/master/health` | `master.view`/`master.manage` | DM-01..05, RBAC-01 |
| F-04 Kalender | `GET/POST/PATCH/DELETE /api/v1/calendar` | `calendar.view`/`calendar.manage` | CAL-01 |
| F-05 Inval | `GET/POST/DELETE /api/v1/substitutions` | `inval.view`/`inval.manage` | INVAL-01, RBAC-02 |
| F-06 Device | `GET/POST /api/v1/devices`, `POST /api/v1/devices/{id}/rotate`, `POST /api/v1/devices/{id}/revoke` | `device.view`/`device.manage` | SEC-06..08 |
| F-07 License/backup | `GET/POST /api/v1/license`, `POST /api/v1/license/activate`, `GET/POST /api/v1/backups`, `POST /api/v1/backups/restore` | `license.manage`/`backup.manage` | LICENSE-01/02, BACKUP-01/02 |
| F-08 Audit | `GET /api/v1/audit` | `audit.view` | AUD-02, PRIV-04 |
| F-09 Consent/DSR | `GET/POST /api/v1/consents`, `POST/GET /api/v1/dsr` | `consent.manage`/`consent.view` | PRIV-01..06 |
| F-10/F-11 Kiosk | `POST /api/v1/kiosk/pair`, `GET /api/v1/kiosk/config`, `POST /api/v1/kiosk/verify-face`, `POST /api/v1/kiosk/verify-qr`, `POST /api/v1/kiosk/sync-batch`, `POST /api/v1/kiosk/passes/validate` | device + HMAC | SEC-01/05..08, QR-01..04, OFFLINE-01..05 |
| F-12 Gate Pass | `POST /api/v1/gate-passes`, `POST /api/v1/gate-passes/{id}/return`, `GET /api/v1/gate-passes` | `gatepass.issue`/`gatepass.validate`/`gatepass.view` | GATEPASS-01..03, PRINT-01 |
| F-13 Monitor gerbang | `GET /api/v1/gate/feed`, `POST /api/v1/gate/reasons`, `PATCH /api/v1/attendance/{id}/late-followup` | `gate.monitor` (+ `attendance.correct.today` untuk alasan/tandai) | MON-01, RBAC-03 |
| F-14 Koreksi | `POST /api/v1/attendance/corrections`, `GET /api/v1/attendance/corrections` | `attendance.correct.today`/`attendance.correct.history` | CORR-01/02 |
| F-15 Enrollment | `POST/GET /api/v1/enrollment/batches` | `enrollment.manage`/`enrollment.view` | PRIV-01, ACC-02, PERF-04 |
| F-16 Sesi/jurnal | `GET /api/v1/teacher/sessions`, `POST /api/v1/teacher/check-in`, `POST /api/v1/teacher/sessions/open`, `POST /api/v1/teacher/sessions/{id}/close` | `session.open`/`session.view`/`session.journal` | SESSION-01, INVAL-01 |
| F-17 Presensi JP | `PUT /api/v1/teacher/sessions/{id}/attendance` | `session.attend` | ATT-01 |
| F-18 Bolos | `GET /api/v1/attendance?filter=bolos`, `POST /api/v1/discipline/followups` | `bolos.view`/`bolos.followup` | BOLOS-01/02 |
| F-19 Izin | `GET /api/v1/leave-requests`, `POST /api/v1/leave-requests/{id}/decide` | `leave.view`/`leave.approve` | LEAVE-01 |
| F-20 Early warning | `GET /api/v1/early-warning` | `earlywarning.view` | EW-01 |
| F-21 e-Rapor | `GET /api/v1/reports/attendance/export` | `report.export` | EXPORT-01, PERF-05 |
| F-22 Disiplin/SP | `GET/POST /api/v1/violations`, `POST /api/v1/warning-letters` | `violation.view`/`violation.manage`/`sp.issue` | SP-01, PRINT-01 |
| F-23 Dokumen | `GET/POST /api/v1/documents`, `POST /api/v1/documents/{id}/decide` | `document.view`/`document.request`/`document.decide` | DOC-01/02, PRINT-02 |
| F-24 Kartu TOTP | `GET /api/v1/me/card/qr` | `student.card` | QR-04, KIOSK-02 |
| F-25 GPS | **Tidak didaftarkan (post-GA)** | `gps.*` | — (bukan GA) |
| F-26 Izin siswa/orang tua | `POST /api/v1/leave-requests` | `leave.submit` | LEAVE-01, ML-03 |
| F-27 Portal | `POST /api/v1/portal/session`, `GET /api/v1/portal/child`, `POST /api/v1/portal/logout` | token/`portal.view` | ML-01..03 |
| F-28 Riwayat | `GET /api/v1/history` | `history.view` | HIST-01 |
| F-29 Dashboard eksekutif | `GET /api/v1/dashboard/executive` | `dashboard.executive` | DASH-01 |
| F-30 Dashboard operasional | `GET /api/v1/dashboard/operations` | `dashboard.operational` | DASH-02 |
| F-31 Notifikasi | `GET/POST /api/v1/wa-templates`, `GET /api/v1/outbox`, `POST /api/v1/outbox/{id}/retry`, `POST /api/v1/notifications/test` | `notification.manage` | WA-01..06 |
| F-32 Auth/profil | `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET/PATCH /api/v1/me` | publik/`profile.manage` | AUTH-01, SEC-02/03/04 |
| F-33 PWA | `/manifest.webmanifest`, `/sw.js`, `/app` | `pwa.access` | PWA-01..05 |

---

## 4. Aturan Route yang Mengikat

1. **T3/T4:** hanya `/app/master/impor`; dibuka dari T4 dengan konteks entitas. `/app/master/promosi` adalah sub-route T4, bukan layar baru.
2. **Portal:** `/portal/masuk` menukar token sekali; setelah itu semua route `/portal/*` memakai sesi anak. Tidak ada `student_id` dari klien.
3. **Kiosk:** `/kiosk*` dan `/api/v1/kiosk*` tidak dipetakan Cloudflare Tunnel; halaman kiosk tidak memakai session/CSRF.
4. **PWA:** cache hanya `/app` shell + aset statis; `/portal/*`, `/api/v1/*`, `/verify/*`, dan HTML terautentikasi tidak di-cache.
5. **Super admin:** hanya `/app/operations`, `/app/settings`, `/app/devices` (read-only `device.view`), dan `support.access` time-limited; tidak ada route Data Master harian.
6. **Satpam:** `/kiosk`, `/app/gate` (read-only), `/app/gate-passes` (validasi). Tidak ada nilai/poin/rekap.
7. **GPS:** route S2 dan `gps.*` tidak didaftarkan sampai change control 09 §4 disetujui.
8. **Dokumen:** `/app/documents` adalah satu-satunya halaman pengajuan + approval/riwayat. Titik mulai D-03 ada di T4 rail “Dokumen & Template WA” → aksi “Ajukan dokumen” (`document.request`) yang membuka `/app/documents` mode pengajuan; bukan route/layar baru. Approval `document.decide` tetap P2. Endpoint `POST /api/v1/documents` sudah dipetakan, tetapi request payload/validasinya **belum didefinisikan** di 03 §4.2 — wajib ditutup sebelum implementasi form.
9. **Surface PO (D-02..D-06, 2026-12-03):** `/app/calendar` read-only untuk semua pemegang `calendar.view` (termasuk `siswa`/`orang_tua`); `/app/early-warning` read-only school-wide untuk `kepala_sekolah`/`guru_bk`; `/app/devices` T10 read-only hanya `super_admin`/`kepala_sekolah`/`guru_piket` dan **tanpa** surface `satpam`/diagnostik; aksi “Laporkan ke Piket/BK” di M2 tidak dirender. Read-only tidak boleh merender kontrol tulis.

---

## 5. Route yang Dilarang

- Route impor kedua, wizard ke-40, atau route merge/hard-delete Data Master.
- `/api/v1/kiosk*` lewat tunnel atau port publik selain Caddy 443.
- Cache API/HTML terautentikasi di service worker PWA.
- Route GPS/F-25 sebagai bagian v1.0.0-GA.
- Endpoint baru tanpa permission 03 §2.1 dan QA ID 08.
