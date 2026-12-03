# 12. Prototype Visual & Interaction Mapping (39 Screens + 5 Print Templates)

**Status:** Handoff-only. No UI implementation.
**Branch:** `task/PLAT-00-UIUX` (not `main`)
**Scope:** visual/interaction mapping for the 39 screen IDs and the five print prototypes.
**Authority:** 03 (schema/API), 04 (Glossy Bento Swiss), 09 (scope), 10 (screen/route/permission spec), 11 (role matrix).
**Prototype:** `Docs/Prototype/` is a visual reference and interaction sketch, **not** a data, security, or functional authority.

**Hard gate:** the application source repo does not exist yet and the PLAT-01/route contracts have not passed. Do not create routes, components, migrations, or API calls from this document. This is a mapping for the eventual FE/design handoff; §7 lists the open blockers that must be closed first.

## 1. Reading Rules

- 39 screen IDs are fixed. The five print templates are **not** screen IDs and do not increase the count.
- If the prototype and 10 disagree, **10 wins**. If a screen has no prototype implementation, preserve 10's components/states and use 04's visual language.
- “Demo-only” means prohibited in production. Demo data, demo controls, and simulated mutations must not be copied into the app.
- Route, permission, API, and test IDs are owned by 10 §3.10 and 03. This document does not add routes, permissions, tables, or features.
- Prototype fidelity means preserving geometry, hierarchy, density, card treatment, type scale, color roles, and interaction intent—not copying prototype data or demo behavior.

### 1.1 Crosswalk ke 04/10

| Concern | 04 (visual/interaction system) | 10 (screen/route contract) |
| :--- | :--- | :--- |
| Token, tipografi, radius, elevasi, motion | §2 Design Tokens | §3.10.8 alignment rules |
| Navigasi, bento, tabel, form | §3 Komponen Utama | §2 Navigation map |
| T4 workspace, table/card, drawer, import, duplicate, schedule board | §4.1–4.9 | §3.2.1 |
| Kiosk layout, state machine, ergonomics | §5.1–5.3 | §3.1 |
| UX koreksi/enrollment/konflik | §6 | §3.4, §4 |
| State, copy, permission-aware behavior | §3.4, §4.6–4.7 | §3.1–3.8, §3.10 |
| Route, permission, surface inventory | — | §3.10.1–3.10.9 |
| PWA/offline/network-only | §3.4, §4.6 | §3.9, §3.10.7 |
| Print templates | — | §6; 08 print QA |

## 2. Visual Contract

Preserve 04's Glossy Bento Swiss contract:

| Element | Production rule |
| :--- | :--- |
| Canvas | `#F4F5F7` cool grey; pastel mesh only in header areas, never behind dense tables. |
| Surface | White bento cards, `1px` gloss border, soft shadow, `rounded-3xl` equivalent; no hard black borders except focus/selection. |
| Accent | Lime glossy `#D9F99D`/`#BEF264` for primary progress/CTA; sage for on-time/present; amber for late/warning; coral for alpha/error. |
| Type | Swiss hierarchy: small kicker, large tight-tracked headline, 11–13 px supporting text, tabular numerals. No display type inside kiosk scan results beyond the defined name size. |
| Density | Desktop comfortable 56 px rows; compact 40 px only by explicit user choice. Kiosk has no scroll and ≥64 px targets. |
| Status | Status is never color-only: pair color with label, icon, or pattern. |
| Motion | Short, functional transitions; no looping decorative animation. Honor `prefers-reduced-motion`. |

Prototype anchors: `desktop.html`, `kiosk.html`, `mobile.html`, `parent.html`, `print.html`; component behavior in `assets/*.js`; visual tokens in `assets/app.css`. These are evidence, not importable code.

## 3. Responsive Contract

| Surface | Reference | Rules |
| :--- | :--- | :--- |
| Kiosk | 1280×800 scaled to 1024×768 / landscape tablet | No page scroll; camera frame and result cards must remain fully visible; QR/retry targets ≥64 px; scale container, not individual hit areas. |
| Desktop staff | 1440×900 reference, usable at 1024 | ≥1100 px: full rail/workspace/drawer; 760–1099 px: compact rail, full-screen drawer; <760 px: single column, tables become cards. |
| T4 workspace | Desktop 3-area workspace | Rail 240 px (64 px collapsed), workspace min 640 px, drawer 480 px overlay. Drawer becomes full-screen <1024 px. Schedule board may scroll horizontally; no other page-level horizontal overflow. |
| Mobile guru/siswa | 390×844 reference | Bottom nav safe-area; 44×44 px minimum targets (48 px preferred); M2 roster grid becomes 2 columns; tables become cards; no fixed content under keyboard. |
| Portal orang tua | 390 mobile-first | Single-column, browser-only; no install prompt; no token/data in URL after exchange; safe-area and large form controls. |
| Print | A4 portrait/landscape, 80 mm, CR80 | A4 margin 12 mm; CR80 85.6×54 mm with 2 mm bleed; 80 mm continuous slip; grayscale-safe; no critical information only in color. |

Breakpoints: 1100 px for desktop compaction, 1024 px for T4 drawer, 760 px for mobile list/card layouts. The schedule board is the only intentional horizontal scroll at <760 px; default view there is **Daftar**.

## 4. Accessibility Contract

- WCAG 2.1 AA contrast for text and controls; verify lime-on-white primary states and amber-on-white warnings with the contrast checker, not by eye.
- Visible focus, logical tab order, keyboard activation, and `Esc` close for dialogs/drawers; focus trap and return focus to the trigger.
- Tabs expose `role=tablist`/`aria-selected`; toggle buttons expose `aria-pressed`; live results and bulk outcomes use `aria-live="polite"`.
- Every form control has a persistent label; errors are text + icon, linked with `aria-describedby`; no placeholder-only labels.
- Tables keep `<th>` semantics; mobile card transforms must not strip headings from the accessibility tree.
- Kiosk: high contrast, no reliance on tiny text, no identity disclosure on failure/offline, and a clear retry/QR path.
- Motion: no parallax/loop; respect reduced motion. TTS must never be the only feedback.
- Print: body text ≥8 pt (7 pt only for legal/footer), high contrast, readable in grayscale, QR accompanied by a human-readable verification URL/code. Do not rely on signature images alone.

## 5. Demo-Only Inventory (Hard Prohibited)

| Category | Prototype evidence | Prohibited in production | Production replacement |
| :--- | :--- | :--- | :--- |
| Data/metrics | 842 students, 793 present, 37 late, 12 alpha, 96.4%, “stabil di atas 90%”, latency 8 ms/42 ms, “Semua layanan normal”, license `TATAP-SCH-2026-0842` | Any hard-coded count, percentage, SLO, latency, license, or “all normal” claim | Real aggregates/`/health/ready`; show loading, delayed, empty, error, and permission-denied states |
| Identity/PII | Names, NISN, NIP, classes, photos, school name/NPSN/address in `data.js` and print | Demo NISN/NIP/names/photos/addresses; seeding them into a tenant; using them in tests as production fixtures | Tenant data only; synthetic test fixtures clearly isolated and never shipped; minimum necessary PII |
| Role selector | `#protoRole` on desktop, `#mRole`/role chips on mobile, parent demo status selector | Any runtime role switch or “view as” selector | Union of authenticated user's permissions; server-side authorization; screens/nav derived from permission |
| Kiosk simulation | “Kontrol simulasi”, PIN demo `240108`, simulated scans/results, static clock/latency, demo identity cards | Simulation panel, demo PIN, fake match/result, hard-coded clock/latency/identity | Real device state, real PIN provisioning, real biometric/QR results; diagnostics read-only and permission-gated |
| TOTP/QR | Static QR illustrations, `qrSeed`, demo TOTP strings in S1/K6 | Client-generated TOTP secret, static QR payload, token in HTML/JS/localStorage, screenshot as credential | Server-issued TOTP/QR per 03; rotate ≥10 s; no secret in client code; verify replay/step server-side; S1 blocked by BLK-01 |
| TTS identity | Browser `speechSynthesis` speaking demo student names; demo audio/identity | Voice cloning, cloud TTS of student identity without DPIA, hard-coded name/audio, TTS as sole feedback | Local generic TTS under school policy, or beep + visual; privacy review; no identity from demo |
| Offline web queue | Mobile banner “data disimpan di perangkat”, draft/queue toasts, offline S2/S3 behavior, `mOffline` toggle | localStorage/IndexedDB attendance/journal/leave queue or draft in `/app`; offline write queue in PWA | Network-only writes; disable save/submit offline; explicit unsaved warning; volatile memory only; kiosk IndexedDB queue is the sole exception |
| Simulated mutation | “Form … disimulasikan”, toast-only actions, fake export/print | Dead controls, fake success, client-only mutation without audit | Real validation, API call, audit, success/failure state; no control without behavior |
| Static print | Fixed dates, signatures, QR `data-qr`, NISN/names, 94%/68 poin commentary | Static QR/signature/date/identity on printed documents | Generated verification QR, real signer metadata, actual print timestamp, tenant data, “bukan TTE” copy where applicable |
| Demo shell | Prototype top bar, “Data contoh” badge, Hub/Kiosk/Mobile switches, demo screen picker | Any prototype shell or screen picker in production | App shell/login/nav only; no demo controls |
| GPS | S2 visible in mobile role picker | Claiming S2 as v1.0 GA or registering its route | Post-GA only; no nav/route in GA; see BLK-06 |
| Super admin demo | T10 “Health & Lisensi” label, full dashboard | Giving super admin operational data/notifications | Health/license/backup/audit/support only; no master, no notification tab |

**Offline rule is absolute:** `/app` has no offline write queue. Teacher attendance/journal are network-only; offline saves are disabled with “Belum tersimpan — koneksi diperlukan”. Only the kiosk uses IndexedDB (`max 500`) for verified events, and it never performs local identity matching.

## 6. Screen Mapping (39)

Route names are the 10 §3.10 contract. Permission/API/test IDs are not re-listed unless a blocker or demo-only rule applies. “Prototype anchor” is the visual/interaction reference, not implementation code.

### 6.1 Kiosk (K1–K9)

| ID | Route | Prototype anchor | Production visual/interaction | Demo-only | Blocker |
| :--- | :--- | :--- | :--- | :--- | :--- |
| K1 | `/kiosk` | `kiosk.html` idle stage, status bar, frame, QR/IN-OUT, diagnostics | Device-ready stage; clock/date; camera frame; QR 64 px; direction toggle with double-confirm; read-only diagnostics. States: ready, unpaired, engine-down, server-down, offline, maintenance. | Demo clock/latency/sim panel/PIN. | BLK-07 for satpam device diagnostics surface. |
| K2 | `/kiosk` | Scan state | Local camera crop 256×256 after ~300 ms stability; oval 360×420; subtle progress; auto-capture; cancel when face leaves. | Simulated scan/face. | — |
| K3 | `/kiosk` | Green success card | Server `MATCH` + `ON_TIME`; slide-up 560×220 with photo/name/class/time; auto-dismiss; duplicate guarded; TTS optional. | Demo identity/photo; TTS identity. | — |
| K4 | `/kiosk` | Amber late card | Same as K3 with amber accent and `TERLAMBAT — {time}`; auto-dismiss; duplicate guarded. | Demo identity/photo; TTS identity. | — |
| K5 | `/kiosk` | Coral/neutral failure card | `NO_MATCH`/`AMBIGUOUS`/`SPOOF_SUSPECT`/timeout; no identity; retry and QR actions 64 px; ambiguous asks officer. | Fake match/failure. | — |
| K6 | `/kiosk` | QR fallback overlay | Full-stage scanner; square viewfinder; `verify-qr`; 10 s TOTP step; expiry/replay states; on success use K3/K4; QR unavailable offline. | Static QR/demo token. | QR-01/02/03 tests; BLK-01 for S1 issuance, not K6 verify. |
| K7 | `/kiosk` | OUT direction variant | Same scan/result as K2–K4 with OUT label; `NORMAL_LEAVE`/`EARLY_LEAVE`; early leave requires pass or review. | Demo direction toggle persistence. | SPEC-06 test gap. |
| K8 | `/kiosk` | Offline banner + sync overlay | Sticky offline banner; neutral “Tersimpan — menunggu verifikasi” + queue number; IndexedDB queue max 500; no local matching; sync retry/partial/all-failed states. | Simulated queue/offline toggle. | OFFLINE-01..03 already exist; no route blocker. |
| K9 | `/kiosk?mode=pass` | Pass overlay | Gate-pass scanner; checkpoint OUT/RETURN; name/class/reason/valid-until; valid/expired/used/unknown/offline; mark return. | Demo pass/identity/QR. | SPEC-06 test gap. |

### 6.2 Desktop staff (T1–T10)

| ID | Route | Prototype anchor | Production visual/interaction | Demo-only | Blocker |
| :--- | :--- | :--- | :--- | :--- | :--- |
| T1 | `/login` | `desktop.html` login card + activation | 440 px card; school logo; identity/password; license fingerprint/status; activation upload; grace/read-only messaging; loading/error/inactive states. | Demo license 0842; hard-coded school. | License activation contract SPEC-02; no new route. |
| T2 | `/app/setup` | T2 setup stepper | Six steps: license → school identity → timezone/gate windows → optional T3 import → optional T5 enrollment → finish. Save per step; skip allowed; no duplicate import/enrollment UI. | Demo identity/coords. | SPEC-06 test gap. |
| T3 | `/app/master/impor?entity=` | T3 upload card in `screens-tu.js` | Four steps: Upload → Map columns → Validate → Import; one transaction; partial failures downloadable; entry from T4/T10 with valid `entity`; no separate “Dapodik” nav. | Demo rows/validation. | Import job contract SPEC-02. |
| T4 | `/app/master/{entitas}` | Desktop T4 workspace; `desktop.js` route | 9-group rail; student table; guru/rombel/mapel cards; weekly schedule board/list; 480 px drawer; data health; saved views; duplicate review; promotion sub-route. Hide consent/enrollment fields without permission; strip URL params. | Demo rows/metrics; simulated edits. | SPEC-02 CRUD/import/promote; no UI code until PLAT-01. |
| T5 | `/app/enrollment` | T5 batch enrollment | Folder/webcam modes; result grid with quality/reason; consent gate; compare embedding; retry/review; no mutation without active consent. | Demo face/quality. | Consent/enrollment API SPEC-02. |
| T6 | `/app/kalender` | T6 calendar | Monthly calendar; day types; time-window editor; range apply; roster-conflict warning; normal/holiday/override states. | Demo dates. | Calendar API SPEC-02. |
| T7 | `/app/inval` | T7 inval | Date + absent teacher filters; affected JP; substitute picker; schedule-conflict check; active substitution list; revoke. | Demo assignments. | Inval API SPEC-02. |
| T8 | `/app/rekap` | T8 export | Semester/rombel/report selector; preview; XLSX export; export history; generating/ready/failed/empty. | Demo counts. | Export API exists; SPEC-06 for print format. |
| T9 | `/app/pengaturan?tab=profil,lisensi,backup,audit` | T9 four-card layout | Four cards; license fingerprint/status; backup now/restore typed confirmation; audit filters/export; version; kepsek audit-only. | Demo license/backup. | Backup/license API SPEC-02. |
| T10 | `/app/dashboard?tab=ringkasan,notifikasi` | T10 dashboard | Ringkasan bento + Notifikasi tab; WA templates/outbox only with `notification.manage`; quick actions per permission; super admin gets health/license/backup/audit only. | Demo metrics/license/health. | OPS/WA tests; no new screen. |

### 6.3 Desktop operations (P1–P2, G1–G3, B1, W1–W2)

| ID | Route | Prototype anchor | Production visual/interaction | Demo-only | Blocker |
| :--- | :--- | :--- | :--- | :--- | :--- |
| P1 | `/app/eksekutif` | P1 executive dashboard | Greeting + three 64 px KPIs; 30-day dot matrix; siswa/guru segment; live gate; journal follow-up; date/grade filters; print CTA to PR-05. | Static 94%, 793/842, commentary. | SPEC-06 test gap. |
| P2 | `/app/persetujuan` | P2 mobile approval | Pending inbox; PDF preview; approve/reject with required note; issued QR 22×22; history; not legal TTE. | Demo document/identity; role selector. | BLK-03, BLK-04, BLK-11. |
| G1 | `/app/gerbang` | G1 monitor | Last five events; status counts; late list; reason 5–120 chars; mark followed up; delayed/offline states. | Demo events/counts. | SPEC-06 test gap. |
| G2 | `/app/gate-pass` | G2 gate pass | Student search; reason; valid-until default end of school; 80 mm slip preview; issue/print/revoke/mark return; active list. | Demo pass/QR/identity. | SPEC-06 test gap; PR-03. |
| G3 | `/app/koreksi` | G3 correction | Date/status table; correction drawer with new status, mandatory reason, attachment, impact preview; provisional/conflict queue; >7 days kepsek. | Demo events; toast-only correction. | CORR tests exist; no route blocker. |
| B1 | `/app/disiplin` | B1 radar | Point/alpha thresholds; risk list; evidence timeline; ledger; SP1–3 preview; case notes; PDF issue; empty/generating/issued/failed. | Demo 68 points/students. | SPEC-06 test gap; PR-02. |
| W1 | `/app/izin` | W1 approval | Pending list; attachment preview; date/type/detail; approve/reject with note; bulk only identical items; date-conflict warning. | Demo requests. | LEAVE-01 exists; no route blocker. |
| W2 | `/app/perwalian` | W2 homeroom | Class roster; two-day alpha alert; semester summary; export; student detail; follow-up to BK. | Demo roster/metrics. | BLK-09 for wali journal review; SPEC-06 test gap. |

### 6.4 Mobile guru & siswa (M1–M3, S1–S4)

| ID | Route | Prototype anchor | Production visual/interaction | Demo-only | Blocker |
| :--- | :--- | :--- | :--- | :--- | :--- |
| M1 | `/app/guru/jadwal` | `mobile.html` M1 cards | Today's JP cards; time/class/subject/status; open session; self check-in; inval badge; empty/not-yet/open/closed/offline states. | Demo role picker/schedule. | — |
| M2 | `/app/guru/sesi/{id}/presensi` | M2 roster grid | Header; search; 2-column photo grid; status per student; all-present; QR scan; bolos banner; submit. **Network-only**: offline submit disabled, unsaved warning, no local draft. | Offline queue/banner, auto-saved draft, fake submit. | BLK-10 for “Laporkan ke Piket/BK” permission; PWA-02. |
| M3 | `/app/guru/sesi/{id}/jurnal` | M3 journal | Attendance summary; required journal 10–1000 chars; close confirmation; close/download; network-only; no local draft. | Offline journal draft. | BLK-09 for wali journal review; SPEC-06. |
| S1 | `/app/siswa/kartu` | S1 QR card | Identity card; 240 px QR; 10 s countdown; rotate; “jangan screenshot”; zoom; inactive/expired/offline states. | Static/demo TOTP, QR seed, token. | BLK-01 server-issued TOTP/QR. |
| S2 | `/app/siswa/absen-gps` | S2 GPS demo | **Post-GA only.** Permission, accuracy, distance, mock-location warning, submit; no GA route/nav. | Role picker exposes S2; offline queue. | BLK-06, 09 §3; do not register GA route. |
| S3 | `/app/siswa/izin` | S3 leave form | Type, dates, note, one JPG/PNG/PDF ≤5 MB; validate overlap; submit; status. Network-only. | Offline queue/draft. | SPEC-06 test gap. |
| S4 | `/app/siswa/riwayat` | S4 history | Daily timeline (gate/JP/leave); point balance; active gate pass; detail; loading/empty/error; no local cache. | Demo history/metrics. | BLK-05 for `calendar.view` surface; SPEC-06. |

### 6.5 Portal orang tua & cross-role (O1–O4, X1)

| ID | Route | Prototype anchor | Production visual/interaction | Demo-only | Blocker |
| :--- | :--- | :--- | :--- | :--- | :--- |
| O1 | `/portal` | `parent.html` O1 | School header; one-child card; timestamped gate photo; time/status; 7-day history; leave CTA. Token exchanged to server session; no token in HTML/URL after exchange. | Demo child/photo/token selector. | BLK-02 exchange endpoint. |
| O2 | `/portal/izin` | O2 form | Same form as S3 with locked child context; submit/confirmation; duplicate-date validation; network-only. | Demo token/identity. | BLK-02; SPEC-06. |
| O3 | `/portal/tautan-tidak-valid` | O3 invalid state | Generic expired/invalid/revoked copy; no child name/class/photo; contact school; close. | Demo token status switch. | BLK-02; no data. |
| O4 | `/portal/consent` | O4 consent | Active consent summary (biometric/WA/photo); grant/revoke; retention explanation; policy link; export/delete request; read-only/pending states. | Demo consent status/identity. | BLK-02; PRIV-01/02 tests. |
| X1 | `/app/error/{403,404,500,maintenance,lisensi}` | X1 error variants | Full-page code/explanation/single action; 403/404/500/offline/maintenance/license read-only; no stack trace or sensitive data. | None; keep copy generic. | SEC-02/PWA-02 tests. |

## 7. Print Template Mapping (5, Non-Screen)

| ID | Prototype | Trigger / route | Production content | Format | Demo-only | Blocker |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| PR-01 | Rekap Kehadiran (`print.html` report) | T8 `/app/rekap`; print/PDF action | Real semester/rombel/S-I-A per student; signer metadata; generated verification QR. | A4 portrait, 12 mm margin | Demo names/NISN/counts, static date/QR/signature | Export contract; print QA. |
| PR-02 | Surat Peringatan (`sp`) | B1 `/app/disiplin`; SP PDF | Real student, points, violation chronology, level, signer; QR verifies authenticity, not legal TTE. | A4 portrait | Demo 68 points/chronology, static QR/signature | SP PDF contract; print QA. |
| PR-03 | Gate Pass (`gatepass`) | G2 `/app/gate-pass` | Real pass identity, reason, valid-until, OUT/RETURN checkpoints; dynamic QR; expiry copy. | 80 mm continuous slip | Demo name/class/QR/dates | Gate-pass print/QR contract. |
| PR-04 | Kartu Pelajar (`card`) | T4 student / S1 flow | Real photo, name, NISN, class, school; card verification token/QR; front/back; no TOTP secret printed. | CR80 85.6×54 mm + 2 mm bleed | Demo photo/NISN/school/static QR | BLK-01 if QR is TOTP-derived; define card token. |
| PR-05 | Laporan Eksekutif (`exec`) | P1 `/app/eksekutif`; print CTA | Real aggregate KPIs, per-grade table, narrative from data, signer, QR. | A4 landscape, 12 mm margin | Demo 94%/793/37/12, static commentary | Aggregate/export contract; print QA. |

Print templates are generated outputs, not new screens. Do not add a sixth nav item or a print route. All values come from the authoritative report/query; never from `print.html` literals.

## 8. Open Route / Contract Blockers

Global gate: **no app source repo, no PLAT-01/route-contract pass**. The rows below are copied from 10 §3.10.9; a screen marked with one cannot be implemented as final until the owner records a decision.

| ID | Issue | Owner | Impact | Required decision |
| :--- | :--- | :--- | :--- | :--- |
| BLK-01 | No server-issued TOTP endpoint for S1 in 03 §4.2 | BE/Lead | S1 cannot obtain QR payload/secret | Add payload + expiry contract to 03/SPEC-02; QR-03 required |
| BLK-02 | No Magic Link exchange endpoint in 03 §4.2 | BE/Lead | `/portal/masuk/{token}` lacks transport | Add exchange/session contract to 03/SPEC-02/05 |
| BLK-03 | `document.request` has no operator/guru screen/route | PO/Lead | Permission without surface; P2 only kepsek approval | Choose existing surface or add request tab to P2; update 10/11 |
| BLK-04 | `leave.view` for kepsek/piket/BK/operator has no list | PO/Lead | P2 read-only only for kepsek; other roles lack surface | Define read surface or remove permission |
| BLK-05 | `calendar.view` for siswa/orang tua has no calendar screen | PO/Lead | Permission without surface | Add to S4/O1 or remove |
| BLK-06 | `gps.view` has no screen; F-25 post-GA | PO/Lead | Must not enter GA | Keep post-GA; do not register route |
| BLK-07 | `device.view` for satpam has no route | PO/Lead | Permission without surface | Use K1 diagnostics or add read-only device surface |
| BLK-08 | `profile.manage` has no screen | PO/Lead | Self-profile cannot be edited | Approve app-shell profile dialog (not screen 40) or remove |
| BLK-09 | `session.journal` for wali who does not teach | PO/Lead | M3 owner-only; wali cannot review | Define W2 journal review or separate wali journal |
| BLK-10 | M2 “Laporkan ke Piket/BK” lacks `bolos.followup` for `guru_mapel` | PO/BE | Action has no permission | Add permission or make it non-mutating note inside `session.attend` |
| BLK-11 | P2 shows `leave_requests`; `leave.approve` is wali-only | PO/Lead | Kepsek cannot approve leave per 03 | Confirm read-only P2 or change 03 |

Additional non-route implementation gates: SPEC-02 endpoints (license, import, enrollment, calendar, inval, settings, reports) and SPEC-06 test IDs still need completion before FE implementation. S2 is post-GA and is not a v1.0 route.

## 9. Handoff Checklist

- [ ] 39 screen IDs and 5 print templates mapped; no screen 40, no print screen ID.
- [ ] Route/permission from 10 §3.10 preserved; no new route/permission/schema.
- [ ] Demo-only inventory removed: data/metrics, NISN/NIP/PII, role selector, PIN/simulation, TOTP/QR secret, TTS identity, offline web queue/draft, static print QR, demo shell.
- [ ] Responsive rules and A11y contract applied; kiosk no-scroll and 64 px targets; T4 full-screen drawer <1024 px.
- [ ] Open blockers BLK-01..BLK-11 resolved/recorded before implementation.
- [ ] Prototype remains frozen and is used only as visual evidence; no code copied from `Docs/Prototype/`.
