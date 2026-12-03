# 13. Contract Decision Register (PLAT-00 / SPEC-01..08)
**Proyek:** Smart School Gate & Academic Attendance System
**Versi Dokumen:** 1.1 · **Tanggal:** 2026-12-03
**Status:** Contract closure record — closed items are binding; blocked items stay blocked
**Revisi 1.1 (2026-12-03):** D-02..D-06 diputuskan PO; status turunannya ditutup di register ini, 10, dan 12. Tidak ada layar, permission, role, atau tabel baru.
**Pemilik:** Lead/PO · **Reviewer:** BE, FE, QA, DevOps

> Dokumen ini mencatat setiap item SPEC-01..SPEC-08: pemilik, file/bagian kanonik, status, QA ID, dan bukti. Item berstatus **BLOCKED** tidak boleh diimplementasikan. Brief keputusan di §4 adalah satu paket untuk PO/CEO/legal/provider; jangan menebak jawabannya.

---

## 1. Status

| Status | Arti |
| :--- | :--- |
| **CLOSED** | Kontrak eksplisit sudah ada di dokumen kanonik; implementasi boleh dimulai. |
| **CLOSED-CONDITIONAL** | Kontrak ada, tetapi implementasi bergantung pada gate eksternal yang tidak mengubah kontrak (contoh: akun Cloud API, dataset benchmark). |
| **BLOCKED-PO** | Membutuhkan keputusan produk/permukaan; dependent behavior tetap diblokir. |
| **BLOCKED-LEGAL** | Membutuhkan keputusan legal tertulis; dependent behavior tetap diblokir. |
| **BLOCKED-EXTERNAL** | Membutuhkan provider/CEO/ops approval; dependent behavior tetap diblokir. |
| **OWNED-DEVOPS** | Kontrak ditutup di 05 oleh DevOps; item implementasi dilacak di PLAT-02..10. |

---

## 2. Contract Matrix

### SPEC-01 — Permission & surface

| Item | Owner | Canonical | State | QA ID | Evidence / note |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Canonical permission table | Lead/PO | 03 §2.1 | CLOSED | SEC-02 | 03 remains SSOT; 11 is feature-role view |
| T10 super-admin visibility | Lead/FE | 10 §2, 12 §2 | CLOSED | DASH-02, RBAC-04 | super_admin: `/app/operations`, `/app/settings`, `/app/devices` read-only; no Data Master rail |
| P2 document vs W1 leave actions | PO | 10 §3.3, §3.4; 03 §4.2 | CLOSED | DOC-01, LEAVE-01 | P2 `document.decide`; W1 `leave.approve`; no cross-action |
| Teacher/warden correction | Lead/PO | 10 §2, `/app/corrections`; 03 §2.1 | CLOSED | CORR-01/02 | G3 shared: wali/piket today; kepala history; server enforces date window |
| `session.journal` vs M3 ownership | Lead/FE | 10 M3, 12 §2 | CLOSED | SESSION-01 | M3 requires session owner/substitute + `session.journal`; wali without owned session gets no action |
| `gate.monitor` surfaces | Lead/FE | 10 §2, 12 §2 | CLOSED | MON-01, RBAC-03 | G1 read-only added to nav for kepala/wali/BK/operator; piket executes; satpam minimal |
| `inval.manage` vs `inval.view` | Lead/PO | 03 §2.1 note; 10 T7 | CLOSED | RBAC-02 | wali/mapel/kepala read-only; operator/piket manage |
| `master.view` read-only T4 | Lead/FE | 10 §3.2.1 J; 12 | CLOSED | RBAC-01 | write actions hidden + 403 |
| `document.request` start surface | PO | 10 §3.2.1; 12 §2/§4.8; 03 §4.6b | CLOSED | DOC-02 | D-03 (2026-12-03): T4 rail “Dokumen & Template WA” → “Ajukan dokumen” membuka `/app/documents`; request payload `POST /api/v1/documents` ditutup di 03 §4.6b (CEO approved) |
| `calendar.view` surface (staff/student/parent) | PO | 10 §3.2 T6; 12 §2 | CLOSED | CAL-01 | D-02: `/app/calendar` read-only untuk semua peran 03 §2.1, termasuk `siswa` dan `orang_tua` |
| `device.view` for satpam / kiosk diagnostic auth | PO/Lead | 10 §2; 12 §4.6 | CLOSED (restricted) | SEC-06..08 | D-04: tanpa surface satpam/diagnostik; T10 tetap read-only super/kepala/piket |
| `earlywarning.view` surface for kepala/BK | PO | 10 §3.4 W2; 12 §2 | CLOSED | EW-01 | D-05: W2 school-wide read-only untuk kepala/BK |
| M2 “Laporkan ke Piket/BK” vs `bolos.followup` | PO | 10 §3.5 M2; 12 §4.9 | CLOSED (no action) | BOLOS-01/02 | D-06: aksi disembunyikan; `bolos.followup` tetap piket/BK di B1 |
| `profile.manage` surface | Lead/FE | 10 §2, `/app/profile` | CLOSED | AUTH-01 | app-shell profile drawer/modal, not a 40th screen |
| `support.access` | Lead | 10 §2, 12 §5 | CLOSED | DASH-02, AUD-02 | time-limited 4 h + audit; super_admin only |
| `pwa.access` / install | Lead/FE | 10 §3.9 | CLOSED | PWA-01..05 | staff/student only; portal browser-only |
| Nav derivation (permission vs menu) | Lead/FE | 10 UI-ADR-012; 12 §2.1 | CLOSED | RBAC-04, ROUTE-01 | 10 §2 allowlist wins; server sends nav ids; FE catalog only; permission alone never adds nav |
| GPS permissions | PO | 09 §3; 03 §2.1 | CLOSED (post-GA) | — | No GA surface; change control required |

**Permission → surface resolution (03 §2.1, no new permission):**

| Permission | Surface/action | State |
| :--- | :--- | :--- |
| `school.settings` | T2 `/setup`; T9 `/app/settings` | CLOSED |
| `master.import` | T4 + T3 `/app/master/impor` | CLOSED |
| `master.manage` | T4 CRUD/bulk/import/promote | CLOSED |
| `master.view` | T4 read-only + drawer | CLOSED |
| `calendar.manage` | T6 `/app/calendar` | CLOSED |
| `calendar.view` | T6 `/app/calendar` read-only untuk semua pemegangnya (termasuk siswa/orang_tua) | CLOSED D-02 |
| `inval.manage` | T7 manage | CLOSED |
| `inval.view` | T7 read-only | CLOSED |
| `device.manage` | T10 `/app/devices` + pairing | CLOSED |
| `device.view` | T10 read-only (super/kepala/piket); satpam tanpa surface | CLOSED D-04 (restricted) |
| `license.manage` | T9 license card | CLOSED |
| `backup.manage` | T9 backup card | CLOSED |
| `audit.view` | T9 audit tab; G3 audit drawer | CLOSED |
| `consent.manage` | O4; T4/T5 consent tab | CLOSED |
| `consent.view` | T4/T5 consent tab read-only | CLOSED |
| `kiosk.configure` | T10 device pairing/config | CLOSED |
| `kiosk.operate` | K1–K9 operational actions; G2/K9 validation | CLOSED |
| `gatepass.issue` | G2 | CLOSED |
| `gatepass.validate` | G2/K9 | CLOSED |
| `gatepass.view` | G2 read-only; S4 own active pass | CLOSED |
| `gate.monitor` | G1 | CLOSED |
| `attendance.correct.today` | G3 same day; G1 reason/handled | CLOSED |
| `attendance.correct.history` | G3 >7 days (kepala) | CLOSED |
| `attendance.view` | G1/G3/W2/M2/T4 drawer | CLOSED |
| `enrollment.manage` | T5; T4/T10 shortcuts | CLOSED |
| `enrollment.view` | T5/T4/T10 read-only | CLOSED |
| `session.open` | M1 | CLOSED |
| `session.journal` | M3 owner/substitute | CLOSED |
| `session.view` | M1/T4 drawer/P1 journal status | CLOSED |
| `session.attend` | M2 | CLOSED |
| `bolos.followup` | B1; aksi lapor M2 disembunyikan | CLOSED D-06 (no action) |
| `bolos.view` | B1/M2/W2 | CLOSED |
| `leave.approve` | W1 | CLOSED |
| `leave.view` | W1 read-only for kepala/piket/BK/operator | CLOSED |
| `earlywarning.view` | W2 wali; W2 school-wide read-only kepala/BK | CLOSED D-05 |
| `report.export` | T8/W2/P1 | CLOSED |
| `violation.manage` | B1 | CLOSED |
| `violation.view` | B1; T4 read-only | CLOSED |
| `sp.issue` | B1 | CLOSED |
| `document.request` | T4 “Ajukan dokumen” → `/app/documents` | CLOSED D-03 |
| `document.decide` | P2 | CLOSED |
| `document.view` | P2/T4 | CLOSED |
| `student.card` | S1 | CLOSED |
| `gps.attend`/`gps.manage`/`gps.view` | none in v1.0 GA | CLOSED (post-GA) |
| `leave.submit` | S3/O2 | CLOSED |
| `portal.view` | O1–O4 | CLOSED |
| `history.view` | S4; W2/B1 drill-down | CLOSED |
| `dashboard.executive` | P1 | CLOSED |
| `dashboard.operational` | T10 | CLOSED |
| `notification.manage` | T10 Notifications | CLOSED |
| `profile.manage` | `/app/profile` drawer | CLOSED |
| `pwa.access` | app shell `/app` | CLOSED |
| `support.access` | T9/T10 time-limited + audit | CLOSED |

### SPEC-02 — Routes & APIs

| Item | Owner | Canonical | State | QA ID |
| :--- | :--- | :--- | :--- | :--- |
| Full F-01..F-33 route map | Lead/BE/FE | 12 §2–§3 | CLOSED | ROUTE-01, RBAC-04 |
| Prefixes `/app`, `/kiosk`, `/api/v1`, `/verify` | Lead | 12 §1 | CLOSED | SEC-05 |
| T3 single import wizard from T4 | Lead/FE | 12 §4 | CLOSED | ROUTE-01, DM-03 |
| Server-issued TOTP QR | BE/FE | 03 §4.5a | CLOSED | QR-04 |
| Teacher face/QR check-in | BE/FE | 03 §4.6a | CLOSED | SESSION-01 |
| Child-scoped Magic Link session | BE/FE | 03 §2.2, §4.2; 10 §3.7 | CLOSED | ML-01..03 | `POST /api/v1/portal/session`; lifetime = source Magic Link expiry or logout |
| Public verification path | Lead | 03 §4.2; 12 | CLOSED | PRINT-02 |

### SPEC-03 — Schema & secrets

| Item | Owner | Canonical | State | QA ID | Note |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Device HMAC key at rest | Lead/BE | 03 §2.2, `devices.secret_encrypted` | CLOSED | SEC-06..08 | Ciphertext APP_KEY; one-time display; rotate/revoke |
| Parent identity/login | Lead/BE | 03 §2.2 | CLOSED | AUTH-01, ML-01..03 | Phone identity, no password; Magic Link only; portal session ends at source token expiry or logout |
| Staff/student web session + password hashing | Lead/BE | 03 §2.2, §4.1 | CLOSED | AUTH-01, SEC-02 | Laravel `sessions`: idle 120 min + absolute 12 h server-enforced; Argon2id password (`password_hash`); expiry → 401, non-leak 401/403 |
| Rejected face/QR attempts | Lead/BE | 03 §2, `gate_scan_attempts` | CLOSED | AUD-01, PRIV-04 | No user_id/crop/PII |
| Document verification namespace | Lead/BE | 03 §2.2 | CLOSED | PRINT-02, DOC-01 | Prefix `SP-` / `DOC-`; no new table |
| License grace/monotonic state | Lead/BE | 03 §2.2, school_settings | CLOSED | LICENSE-01/02 | `license_grace_started_at` + monotonic last-seen |
| Import/enrollment job persistence | Lead/BE | 03 §2, `import_batches`, `enrollment_reviews` | CLOSED | DM-03, PERF-03/04, ACC-02 | Progress/error/review survive navigation |
| Saved-view/Data Health persistence | Lead/BE | 03 §2 migration notes | CLOSED | DM-01, RBAC-01 | Local preferences; URL sharing; no table |
| Promotion history | Lead/BE | 03 §2.2 | CLOSED | DM-02 | Current placement + attendance snapshot + audit |
| DSR persistence | Lead/BE | 03 §2, `data_subject_requests`; §6 | CLOSED | PRIV-05/06 | Export recorded; deletion still legal-blocked |
| Child-session required fields | Lead/BE | 03 §2.2 | CLOSED | ML-03 | parent, student, purpose, token_id, expiry |
| DSR deletion scope | Legal | 03 §6; 01 AC-20.3 | BLOCKED-LEGAL | PRIV-06 | D-01 |

### SPEC-04 — Workflow semantics

| Item | Owner | Canonical | State | QA ID | Note |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Outbox terminal status | Lead/BE | 03 §4.1; `FAILED` only | CLOSED | WA-02, WA-07 (pending) | no DEAD |
| Cloud API fallback trigger | Lead/BE/PO | 03 §4.1 | CLOSED-CONDITIONAL | WA-07 (pending) | provider account/template/opt-in external (D-07) |
| Gate Pass expiry | Lead/BE | 03 §3.3 | CLOSED | GATEPASS-01..03 | |
| Alpha/cache freshness | Lead/BE | 03 §3.2 | CLOSED | DASH-01/02 | |
| Teacher face check-in | Lead/BE | 03 §4.6a | CLOSED | SESSION-01 | |
| Server-issued TOTP | Lead/BE | 03 §4.5a | CLOSED | QR-04 | |
| Import exact vs potential duplicate | Lead/BE | 01 AC-02.7; 10 §3.2.1 G/H | CLOSED | DM-03/04 | |
| T3/T4 handoff | Lead/FE | 12 §4 | CLOSED | ROUTE-01 | |
| Saved-view URL vs local | Lead/FE | 03 §2 notes; 10 §3.2.1 B/C | CLOSED | DM-01 | |
| Calendar `EVENT`/`EXAM` mapping | Lead/BE | 03 §3.4 | CLOSED | CAL-01 | |
| PWA install timing | Lead/FE | 10 §3.9 | CLOSED | PWA-01 | |
| Canonical attendance transition | Lead/BE | 03 §3.1–3.4 | CLOSED | BOLOS/LEAVE/CORR/OFFLINE | |

### SPEC-05 — Parent privacy & rights

| Item | Owner | Canonical | State | QA ID | Note |
| :--- | :--- | :--- | :--- | :--- | :--- |
| One-time 24 h Magic Link + child session | Lead/BE/FE | 03 §2.2; 10 §3.7 | CLOSED | ML-01..03 | |
| Consent revocation | Lead/BE | 03 §6; 01 AC-20.2 | CLOSED | PRIV-01/02 | |
| DSR export | Lead/BE | 03 §4.2, §6; 12 | CLOSED | PRIV-05 | no SLA |
| DSR delete | Legal | 03 §6 | BLOCKED-LEGAL | PRIV-06 | D-01 |
| Notification opt-in | Lead/BE | 03 `consents`; 02 ADR-013 | CLOSED | WA-01..05, WA-07 (pending), PRIV-02 | |
| Auditable processing | Lead/BE | 03 `audit_logs` | CLOSED | PRIV-04/05, AUD-02 | |

### SPEC-06 — QA traceability

| Item | Owner | Canonical | State | QA ID | Note |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Test-ID registry for in-scope F/US/AC | QA/PO | 08 §3, §5 | CLOSED | 08 IDs | |
| Setup/dashboard/Gate Pass/monitor/class/EW/SP/TOTP/history | QA | 08 §3.4, §3.8 | CLOSED | SETUP/DASH/GATEPASS/MON/ATT/EW/SP/QR-04/HIST | |
| Device pairing/revocation, Cloud API, retention/DSR, queue, RBAC, screens, print, Magic Link privacy, PWA cache | QA | 08 §3.3–§3.9 | CLOSED | SEC-06..08, WA-07 (pending), PRIV-04..06, OFFLINE-04/05, RBAC-01..04, PRINT-01/02, ML-01..03, PWA-05 | |
| Audit visibility test | QA | 08 §3.3 | CLOSED | AUD-02 | |
| Auth/profile test | QA | 08 §3.3 | CLOSED | AUTH-01 | |
| T3/T4 uniqueness test | QA | 08 §3.4 | CLOSED | ROUTE-01 | |
| Print 5-template matrix | Lead/FE | 10 §3.10 | CLOSED | PRINT-01 | |
| G1 “tandai ditindak” persistence | Lead/BE | 03 `late_handled_at/by`; 12 §3 | CLOSED | MON-01 | |
| T1 license activation endpoint/surface | Lead/BE | 03 §4.2; 12 §2 | CLOSED | LICENSE-01/02 | |
| Device rotate/revoke endpoint | Lead/BE | 03 §4.2; 12 §3 | CLOSED | SEC-06..08 | |
| Pending document list endpoint | Lead/BE | 12 §3 `GET /api/v1/documents`; 03 §4.6b | CLOSED | DOC-01, DOC-02 | start surface D-03 CLOSED (T4 action); `POST /api/v1/documents` payload CLOSED di 03 §4.6b (CEO approved) |
| Adult-consented dataset gate | Legal/OPS | 08 §2 | BLOCKED-EXTERNAL | ACC-01, PAD-01 | D-09 |
| GPS test IDs | QA | 09 §3; 08 §3.9 | CLOSED (post-GA) | — | |
| No test marked pass before execution | QA | 08 header; §4 | CLOSED | — | |
| QA v1.3 merge interface | QA | `feat/QA-SPEC-06-Traceability` @928639e | CLOSED | SEC-10, KIOSK-03 added by QA; AUTH-01/AUD-02/ROUTE-01 appended | Lead must merge |

### SPEC-07 — Deployment & recovery

| Item | Owner | Canonical | State | QA ID | Note |
| :--- | :--- | :--- | :--- | :--- | :--- |
| linux/amd64 build/test pipeline | DevOps | 05 §5.3; PLAT-01 CI | CLOSED-CONDITIONAL | QA-01 | Contract in 05; pipeline evidence DevOps |
| Trusted image provenance | DevOps | 05 §5.3 | CLOSED-CONDITIONAL | QA-01 | digest pin + SBOM + cosign when available |
| NTP/timezone | DevOps | 05 §5.4 | CLOSED-CONDITIONAL | LICENSE-02, CAL-01 | drift alert 5 s; HMAC ±60 s |
| Internal CA renewal | DevOps | 05 §3.2/§3.4/§5.4 | CLOSED-CONDITIONAL | G-TLS | root CA rotation procedure |
| Maintenance migration + queue drain | DevOps | 05 §5.2 | CLOSED-CONDITIONAL | ROLLBACK-01 | window + drain + restore path |
| Restore on new fingerprint | DevOps/QA | 05 §4.2; PLAT-10 | CLOSED-CONDITIONAL | BACKUP-01, LICENSE-01 | reactivation via PLAT-06 |
| Backup row-count assertions | DevOps/QA | 05 §4.2; PLAT-10 | CLOSED-CONDITIONAL | BACKUP-01 | exact row counts + FK check |
| Monitor while WAHA down | DevOps/QA | 05 §6 | CLOSED-CONDITIONAL | WA-04, OPS-01 | not WhatsApp-only alert |

> SPEC-07 contract text is now in 05 §3.2/§4.2/§5.2–§5.4/§6. DevOps owns implementation and evidence; this register records only contract state.

### SPEC-08 — Scope & release gates

| Item | Owner | Canonical | State | QA ID | Note |
| :--- | :--- | :--- | :--- | :--- | :--- |
| GPS optional/outside v1.0 GA | PO | 09 §3; 11 F-25 | CLOSED | — | |
| OPS-02 7-day uptime and UAT-01 3-day pilot separate | QA/PO | 08 §4; 07 QA-11/16 | CLOSED | OPS-02, UAT-01 | |
| Threshold calibration record | QA/BE | 08 §2 ACC-01 | CLOSED-CONDITIONAL | ACC-01 | D-08 if fails |
| Model/data provenance | QA/BE | 08 §2; 07 QA-00 | CLOSED-CONDITIONAL | ACC-01, PAD-01 | Dataset consent external (D-09) |
| CEO decision if ACC-01 fails | CEO | 08 §4.6 | CLOSED (gate) | ACC-01 | D-08 |
| `v1.0.0-GA` not claimed until P0 pass | Lead/QA | 08 header, §4 | CLOSED | QA-16 | |

---

## 3. Closure Claim Boundary

- **Closed** means the document contract exists and is internally consistent. It does **not** mean any implementation or QA test passed.
- `08` stays `Belum dirilis`; every QA checkbox stays `[ ]` until executed.
- Blocked rows above do not block independent platform work (SPEC-02/03/04/07/08 platform items) or tests that do not exercise the blocked behavior.
- No route/permission/table beyond 03 and 12 may be added without updating this register.

---

## 4. Bundled Decision Brief

> One brief, five decisions. Each names options, recommendation, and risk. Recommendation is advice, not a decision.

### D-01 — DSR deletion scope (LEGAL)
**Question:** When a parent requests deletion, what may be deleted versus retained under Indonesian PDP law and school record obligations?
**Options:**
1. Record request only; delete nothing until legal policy exists. (Current 01 AC-20.3/03 §6.)
2. Delete biometrics/photos/consents immediately; retain attendance 5 academic years and audit 2 years.
3. Delete all child data after a legal retention review, with a documented exception log.
**Recommendation:** Option 2 for biometric/photo data (already required by consent revocation) + Option 1 for attendance/audit until written legal opinion. **Risk:** over-retention challenges; under-deletion privacy harm. **Blocks:** PRIV-06, O4 delete action, any “data deleted” claim.

### D-02 — `calendar.view` surface for non-operators (PO)
**Question:** Where may `kepala_sekolah`, `wali_kelas`, `guru_mapel`, `guru_piket`, `guru_bk`, `siswa`, and `orang_tua` read the calendar?
**Options:**
1. T6 read-only for staff; S4/O1 read-only calendar card for student/parent.
2. Only staff via T6 read-only; revoke `calendar.view` from siswa/orang_tua.
3. A shared read-only calendar component in existing screens (no new screen).
**Recommendation:** Option 1 without a new screen: T6 read-only for staff; S4/O1 card is a component of existing screens. **Risk:** adding a card changes S4/O1 scope; revoking permission changes 03. **Blocks:** BLK-FE-02, CAL-01 route coverage.
**Decision (PO, 2026-12-03):** `/app/calendar` (T6) is read-only for **every** role holding `calendar.view` in 03 §2.1 — `kepala_sekolah`, `wali_kelas`, `guru_mapel`, `guru_piket`, `guru_bk`, `siswa`, `orang_tua`. `calendar.manage` (`operator_tu`) remains the only editor. No S4/O1 card and no new screen; `siswa` reaches it in the app shell and `orang_tua` through the existing child-scoped portal session (browser-only, no install, this is the only `/app` page for that session). BLK-FE-02 CLOSED.

### D-03 — `document.request` start surface (PO)
**Question:** Which existing screen starts a document request for `operator_tu`, `wali_kelas`, `guru_mapel`, `guru_piket`, `guru_bk`?
**Options:**
1. “Ajukan dokumen” action in `/app/documents` (P2/T4 shared page), visible only with `document.request`.
2. Action in T4 Documents rail for `master.view` holders; P2 stays approver-only.
3. Action in W1 for wali; other roles use T4.
**Recommendation:** Option 1, one shared page, no new screen. **Risk:** P2 is kepala’s approval surface; mixing request/approve needs clear separation and server checks. **Blocks:** DOC-02, FE document form.
**Decision (PO, 2026-12-03; Payload CEO Approved):** Start control lives in the existing T4 workspace, not a new screen: rail “Dokumen & Template WA” → action “Ajukan dokumen” (visible only with `document.request`) opens the existing `/app/documents` page in request mode. No new route, permission, or screen. `POST /api/v1/documents` request payload (`type`: `SURAT_TUGAS|DISPENSASI|LAINNYA`, `title`, `subject_user_id?`, `payload`: `{ description, effective_date?, end_date?, destination?, reference_number? }`) is now specified and CLOSED in `03 §4.6b`. BLK-FE-03 FULLY CLOSED.

### D-04 — Device view for satpam and kiosk diagnostic panel (PO/Lead)
**Question:** How does `satpam` exercise `device.view`, and who may open K1/K8 diagnostic?
**Options:**
1. `device.view` read-only devices section in G1 for satpam; diagnostic panel local-only, no PII, no auth.
2. Revoke `device.view` from satpam; diagnostic requires `kiosk.operate` via staff unlock.
3. Add a read-only device card to K1 gated by a staff PIN.
**Recommendation:** Option 1 (no new screen/permission; diagnostic is operational, read-only, PII-free). **Risk:** satpam sees device metadata; keep it to code/status/last-seen. **Blocks:** BLK-FE-04.
**Decision (PO/Lead, 2026-12-03):** No satpam device diagnostics. `satpam` keeps `device.view` in 03 §2.1 but gets **no surface**: `/app/devices` remains T10 read-only for `super_admin`/`kepala_sekolah`/`guru_piket`, and K1/K8 diagnostics stay local kiosk tooling, not a satpam feature. No auth change, no new screen/permission. BLK-FE-04 CLOSED as won’t-build (restricted).

### D-05 — `earlywarning.view` surface for kepala/BK (PO)
**Question:** Where do `kepala_sekolah` and `guru_bk` see early-warning data outside homeroom W2?
**Options:**
1. W2 school-wide read-only mode for kepala/BK.
2. P1 drill-down (kepala) and B1 radar (BK), reusing the same API.
3. Remove `earlywarning.view` from kepala/BK.
**Recommendation:** Option 2; no new screen. **Risk:** scope differences must be server-enforced. **Blocks:** EW-01 role coverage.
**Decision (PO, 2026-12-03):** W2 `/app/early-warning` gets a **school-wide read-only mode** for `kepala_sekolah` and `guru_bk`. Wali keeps homeroom scope; row scope is server-enforced. No P1 drill-down, no B1 radar, no new screen. Export stays `report.export` (kepala only). BLK-FE-06e CLOSED.

### D-06 — M2 “Laporkan ke Piket/BK” (PO)
**Question:** Does the M2 report action require `bolos.followup`, or is it a notification only?
**Options:**
1. Notification only; no new permission; any `session.attend` holder may report.
2. Require `bolos.followup`; hide action from guru_mapel/wali.
3. Grant `bolos.followup` to guru_mapel/wali.
**Recommendation:** Option 1 with an audited notification; follow-up mutation stays with piket/BK. **Risk:** notification spam; rate-limit and dedupe. **Blocks:** BLK-FE-06 item.
**Decision (PO, 2026-12-03):** No action for now. M2 “Laporkan ke Piket/BK” is **hidden**; `bolos.followup` stays with `guru_piket`/`guru_bk` at B1, and no `session.attend` holder gets a report action. Re-enable only after a follow-up contract defines the permission, destination, and payload. BLK-FE-06c CLOSED as no action.

### D-07 — Cloud API provider enablement (EXTERNAL/PROVIDER)
**Question:** Which school/provider account, phone number ID, approved templates, and opt-in evidence authorize the fallback?
**Options:**
1. Cloud API configured per school with Meta-approved templates; fallback only per 03 §4.1.
2. No Cloud API in v1.0; WAHA only, re-pair on failure.
3. Central vendor Cloud API account (multi-tenant-like) — conflicts with single-tenant.
**Recommendation:** Option 1; keep WAHA default. **Risk:** per-message cost, template rejection, opt-in gaps; no silent fallback. **Blocks:** WA-07 (pending) execution (not contract).

### D-08 — ACC-01 failure decision (CEO)
**Question:** If FAR ≤ 0.1% at FRR ≤ 5% fails on the 2,500 gallery, what ships?
**Options:**
1. Lower the published accuracy claim and ship baseline YuNet+SFace.
2. Buy a commercial model license and re-benchmark.
3. Block v1.0 GA.
**Recommendation:** Option 1 or 2 based on measured gap; never claim the failed number. **Risk:** commercial license cost/time; marketing claim change. **Blocks:** GA accuracy claim only.

### D-09 — Benchmark dataset consent/provenance (LEGAL/OPS)
**Question:** Who signs off the 2,500 synthetic identities + 50 adult faces + 5 conditions, and where is consent stored?
**Options:**
1. Internal QA-owned synthetic set + written adult consent, retained per 08 §2.
2. Third-party licensed dataset.
3. Real school data — **rejected** by project constraints.
**Recommendation:** Option 1; no real minors. **Risk:** consent/provenance gap invalidates ACC/PAD evidence. **Blocks:** ACC-01, PAD-01 publication.

---

## 5. Next Actions

1. D-02..D-06 answered by PO on 2026-12-03 and closed above; legal answers D-01/D-09; provider/CEO answers D-07/D-08.
2. `POST /api/v1/documents` request payload contract is now CLOSED in `03 §4.6b` (CEO approved); D-03 surface and payload are both ready for implementation.
3. QA executes only unblocked IDs; blocked IDs stay `[ ]`.
4. DevOps closes SPEC-07 implementation items in 05/PLAT tasks; this register does not mark them passed.
