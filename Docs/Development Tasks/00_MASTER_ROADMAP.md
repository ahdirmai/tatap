# TATAP End-to-End Development Plan

> **For agentic workers:** Read this file and the linked domain task list before implementation. Use the repository's existing conventions; do not create a second convention. Each task list uses checkbox syntax and must be checked only after its verification evidence exists.

**Goal:** Implement every in-scope v1.0 user story and feature, pass the documented release gates, and complete one school pilot without unapproved scope or claims.

**Architecture:** Laravel owns web workflows, permissions, persistence, state transitions, and integrations. A separate Rust/Axum service performs biometric preprocessing and inference over an internal Docker network. React/Inertia serves staff and student screens; the kiosk is a separate browser entry with its own device authentication and offline event queue.

**Tech Stack:** Laravel 12, PHP 8.4, Octane 2 + FrankenPHP 1.x; Rust stable, Axum 0.8, `ort` 2.0.0-rc.15, ONNX Runtime 1.31; React 19, Inertia 2, TypeScript 5, Vite 7, Tailwind CSS 4; PostgreSQL 16 + pgvector 0.8; Valkey 8; WAHA default with official WhatsApp Cloud API fallback; Docker Compose, Caddy 2.

**Spec:** `Docs/Development Docs/01_PRODUCT_REQUIREMENTS_AND_USER_STORIES.md`; canonical architecture and values in `02_SYSTEM_ARCHITECTURE_AND_ADR.md` §0; schema, permissions, and HTTP contracts in `03_DATABASE_SCHEMA_AND_API_REFERENCE.md`; UI in `04_UI_UX_DESIGN_SYSTEM_GLOSSY_BENTO_SWISS.md` and `10_UI_UX_SCREEN_SPECIFICATIONS_AND_HANDOFF.md`; deployment in `05_DEPLOYMENT_AND_SERVER_SETUP_RUNBOOK.md`; operations in `06_USER_MANUAL_AND_SOP_SEKOLAH.md`; release gates in `08_RELEASE_NOTES_AND_QA_CHECKLIST.md`; scope in `09_SCOPE_BOUNDARY_AND_MODULE_MATRIX.md`; feature-role mapping in `11_FEATURE_ROLE_MATRIX.md`.

## Global Constraints

- **Runtime:** Laravel 12.x, PHP 8.4, Octane 2 + FrankenPHP 1.x. Biometric runtime: pinned Rust stable, Axum 0.8, `ort` 2.0.0-rc.15, ONNX Runtime 1.31.
- **Frontend:** React 19, Inertia 2, TypeScript 5, Vite 7, Tailwind CSS 4. Kiosk entry remains separate from the Inertia app.
- **Data/services:** PostgreSQL 16, pgvector 0.8, `vector(128)`; Valkey 8. Laravel is the only database writer. The biometric service receives an internal request, returns inference output, and does not write to the database or store sessions.
- **Face models:** YuNet MIT + SFace Apache-2.0, embedding dimension 128, `model_version = sface-2021dec`. Keep model weights and provenance in the release inventory. PAD is a release gate; do not claim anti-spoof protection until PAD-01 passes.
- **Face matching:** Exact scan; no HNSW in v1.0. Add an ANN index only if the gallery exceeds 50,000 vectors and a reviewed ADR authorizes it. Threshold `cosine >= 0.450` and margin `>= 0.060` are placeholders until Sprint 0 calibration.
- **Latency/capacity:** p95 <= 1,500 ms end-to-end, p95 <= 600 ms on LAN, p50 <= 300 ms; 2,500 students, 2 kiosks, peak 5 rps. Report only measurements from the prescribed hardware and dataset.
- **Dynamic QR:** TOTP step 10 seconds, tolerance 0 steps, replay TTL 20 seconds, reject payloads older than 12 seconds. Never send or store a TOTP secret on kiosk or PWA clients.
- **Availability/retention:** 99.5% during 05:30-17:00 WIB. Capture photo 30 days; embeddings until consent revocation or graduation + 1 year; audit 2 years; backups 90 days.
- **Roles/permissions:** 10 roles, multiple roles per user. Use the canonical permission names and assignments in 03 §2.1; 11 is the feature-role view. Check permission on the server and hide unauthorized UI data/actions.
- **Offline:** Only kiosk events use IndexedDB. No local face matching, no local student dataset, no offline QR. Queue cap 500 events, TTL 24 hours, crop deleted after successful sync. Staff/student/parent PWA and teacher JP attendance do not persist student or attendance data locally.
- **WhatsApp:** WAHA self-host is the default, with its documented ToS/ban risk and a school-owned number. Official Cloud API is an explicit fallback. Verify provider webhooks over the raw body, deduplicate events, and keep notification retries idempotent.
- **PWA:** Staff and students may install. Parent Magic Link stays browser-only. Cache only the app shell and static assets; never cache API/Inertia data, identities, attendance, photos, captures, QR payloads, CSRF/session data, or Magic Link tokens.
- **Deployment/security:** Single-tenant on-premise or dedicated VPS. Caddy terminates HTTPS. Cloudflare Tunnel exposes only the parent portal host, never kiosk or kiosk API paths. Keep app, biometric, PostgreSQL, Valkey, and WAHA ports private to the Docker network.
- **Operations:** Daily encrypted `age` backup at 23:00, uploaded by `rclone`; RPO 24 hours, RTO 4 hours, monthly restore drill. Offline Ed25519 license, 2-of-3 fingerprint, 14-day grace, read-only on expiry or mismatch, never hard-brick attendance.
- **Scope:** No account/foreign-key merge or hard delete in Data Master, legal TTE, native iOS/Android app, multi-tenant deployment, offline face matching, SPP/LMS, library/inventory, or marketing blasts. GPS attendance is optional and excluded from v1.0 GA by 09 §3; its task is listed as post-GA. Do not add tables, permissions, routes, or features without an approved story, measurable AC, and QA ID.

## Repository and Planning Assumption

The current workspace contains `Docs/`, `Docs/Prototype/`, and `Docs/Marketing/`, but no application source repository. `PLAT-01` must locate or establish the source repository and write its actual source-path map before implementation tasks start. The task files name module boundaries and contracts, not unverified existing paths. If a source repository is supplied, use its existing conventions and update the path map before coding.

## Execution Order and Dependencies

```mermaid
flowchart TD
  A[PLAT-00: close contract gates] --> B[PLAT-01: repo, toolchain, CI, source map]
  B --> C[PLAT-02..PLAT-10: platform, schema, auth, permissions, audit, license, backup]
  C --> D[DATA-01..DATA-09: master data, import, promotion, consent, enrollment]
  C --> E[BIO-01..BIO-11: Rust inference, device, kiosk, QR, offline queue]
  D --> F[ACAD-01..ACAD-11: gate/day attendance, JP, leave, pass, calendar, inval, corrections]
  E --> F
  D --> G[ENG-01..ENG-08: discipline, documents, reports]
  F --> G
  C --> H[COM-01..COM-09: WA, Magic Link, PWA]
  F --> H
  G --> H
  C --> I[QA-00..QA-16: test harness, security, performance, restore, UAT, release]
  D --> I
  E --> I
  F --> I
  G --> I
  H --> I
```

`PLAT-00` closes the specification contracts below. `DATA` and `BIO` can run in parallel after the platform schema, identity, permission, and health contracts are accepted. `ACAD` depends on roster/data and gate event contracts. `ENG` depends on the relevant attendance state, violations, and document contracts. `COM` depends on consent, notifications/outbox, user/guardian relationships, and the attendance events. QA may prepare tests in parallel but can mark a gate passed only after exercising the integrated implementation.

## Specification Contract Gate

The source documents contain requirements without enough contract detail to implement or test them safely. Close the following gates before the affected feature code starts. Lead/PO records decisions in the authoritative documents. Do not silently add permissions, tables, screens, or product scope.

| Gate | Owner | Required resolution and evidence |
| :--- | :--- | :--- |
| SPEC-01 Permissions and surfaces | Lead/PO, BE, FE | Reconcile 03 §2.1, 10 navigation, and 11. Define a route/action and permission for every granted capability. Run the permission-without-surface matrix: T10 super-admin visibility, P2 document vs leave actions, teacher/warden correction and journal access, gate monitoring, device views, `document.request`, `leave.view`, student/parent calendar/GPS views, `earlywarning.view`, `session.journal`, `inval.manage`, `master.view`, `support.access`, and `pwa.access`. Add a permitted action to an existing screen or remove the permission only with PO approval. Keep 03 §2.1 canonical. |
| SPEC-02 Routes and APIs | Lead, BE, FE | Publish a complete route map for F-01..F-33. Include auth/session, setup, CRUD/import, enrollment, server-issued TOTP QR, teacher session face/QR verification, child-scoped Magic Link session, document verification, reports, notifications, and optional GPS. Define `/app/*` PWA routes, `/kiosk/*`, `/api/v1/*`, and public verification paths. Make T3 the single import wizard screen launched from T4, not a second wizard or 40th screen. |
| SPEC-03 Schema and secrets | BE, Lead | Resolve device HMAC key-at-rest (`devices.secret_encrypted`; a one-way hash cannot be the HMAC key), parent login/identity, rejected face decisions vs `gate_events.user_id NOT NULL`, global document verification-code namespace, license grace/monotonic state, import/enrollment job and review persistence, saved-view/Data Health persistence, promotion history vs existing attendance/audit, DSR persistence, and required fields for child-scoped sessions. Update 03 before migrations. |
| SPEC-04 Workflow semantics | PO, BE, FE | Define outbox terminal status (`FAILED` vs `DEAD`) and Cloud API fallback trigger; Gate Pass expiry; alpha/cache freshness; teacher face check-in; server-issued TOTP QR; import exact-duplicate vs potential-duplicate behavior; T3/T4 route handoff; T4 saved-view URL vs local preference semantics; calendar `EVENT`/`EXAM` mapping to Friday/Ramadan/upacara UI; PWA install prompt timing; and one canonical attendance transition per scenario. |
| SPEC-05 Parent privacy and rights | PO, BE, FE | Define a one-time 24-hour Magic Link that creates a child-bound expiring server session for O1-O4, without permanent login or cross-child access. Specify consent revocation, DSR export/delete, notification opt-in, and auditable processing. Update 01/03/10/06. |
| SPEC-06 QA traceability | QA, PO | Extend 08 before implementation for every feature without a test ID. Cover setup, dashboards, Gate Pass, gate monitoring, class attendance, early warning, discipline/SP, TOTP issuance, history, device pairing/revocation, Cloud API fallback, retention/DSR, queue cap/TTL, route-level RBAC, all required screen states, print outputs, parent invalid-link privacy, and PWA cache inspection. Keep existing test IDs unchanged; GPS tests are post-GA unless scope changes. |
| SPEC-07 Deployment and recovery | DevOps, QA | Define linux/amd64 build/test pipeline, trusted-image provenance at the policy already approved by Lead, NTP/timezone, internal CA renewal, maintenance-window migration and queue drain, restore on a new hardware fingerprint, backup row-count assertions, and monitor behavior while WAHA is down. |
| SPEC-08 Scope and release gates | Lead/PO, QA | Keep GPS self-attendance optional and outside v1.0 GA per 09 §3; list it as post-GA unless PO changes scope. Treat OPS-02 seven-day uptime and UAT-01 three-day pilot as separate gates. Record threshold calibration, model/data provenance, and CEO decision if ACC-01 fails. |

Completion evidence for each gate: the relevant source document has an explicit contract, affected tasks link to it, and QA has a named verification scenario. Until then, dependent feature tasks stay blocked.

**Contract closure status is recorded in `../Development Docs/13_CONTRACT_DECISION_REGISTER.md`.** Rows marked `CLOSED` may proceed; rows marked `BLOCKED-PO`, `BLOCKED-LEGAL`, or `BLOCKED-EXTERNAL` stay blocked. Route/API inventory and approved prefixes are in `../Development Docs/12_ROUTE_AND_API_MAP.md`.

## Workstream Index

| Workstream | Task ID range | Owner | Completion evidence |
| :--- | :--- | :--- | :--- |
| Platform, security, application operations | PLAT-00..PLAT-10 | Lead, BE, DevOps, QA | App and Rust service run from Compose; schema/auth/license/backup gates pass |
| Data Master, Dapodik, enrollment | DATA-01..DATA-09 | BE, FE, UI/UX, QA | T3/T4/T5 pass 01 AC-02/03, 08 DM/PRIV and PERF gates |
| Biometrics, kiosk, QR, offline | BIO-01..BIO-11 | BE, FE, DevOps, QA | K1-K9 pass 08 PERF, ACC, PAD, QR, SEC, OFFLINE gates |
| Academic attendance operations | ACAD-01..ACAD-11 | BE, FE, QA | M1-M3, W1-W2, G1-G3, T6-T7, G2 pass functional tests |
| Discipline, documents, reports | ENG-01..ENG-08 | BE, FE, QA | P1-P2, B1, T8 pass functional, export, and audit tests |
| WhatsApp, Magic Link, PWA | COM-01..COM-09 | BE, FE, DevOps, QA | O1-O4 and PWA shell pass WA and PWA gates |
| Cross-cutting QA, release, UAT | QA-00..QA-16 | QA, Lead, all owners | All P0 tests pass, no Critical/High defects, pilot and restore/rollback drills pass |

Each domain file contains task-level dependencies, owners, reference IDs, acceptance criteria, verification scenarios, and checkboxes. QA test design may start during platform work, but release sign-off is last.

## Requirement Traceability

| User story | Primary task list | Screen IDs from 10 |
| :--- | :--- | :--- |
| US-01, US-04 | 01 Platform | T1, T2, T9 |
| US-02, US-03 | 02 Data Master | T3, T4, T5 |
| US-05, US-06, US-08, US-13, US-18 | 05 Discipline/Reports | P1, P2, W2, T8, B1 |
| US-07, US-09, US-10, US-12, US-16, US-17, US-19 | 04 Academic | W1, M1-M3, G2-G3, T6-T7, K9 |
| US-11, US-14 | 03 Biometrics/Kiosk | K1-K8, S1-S2 |
| US-15 | 06 Engagement/PWA | O1-O3, T10 |
| US-20 | 01 Privacy, 02 Enrollment, 06 Parent consent/DSR | O4, T4, T5 |

Primary feature assignment: F-01/F-07/F-08/F-30/F-32 in 01; F-02/F-03/F-09/F-15 in 02 (F-15 also depends on 03); F-06/F-10/F-11/F-24 in 03 (F-06 also depends on 01); F-04/F-05/F-12/F-13/F-14/F-16..F-19/F-25/F-26 in 04; F-20/F-21/F-22/F-23/F-28/F-29 in 05; F-09/F-26/F-27/F-31/F-33 in 06. Every feature remains mapped to its canonical permission in 03 §2.1 and feature/story/screen entry in 11. QA-00 checks all F-01..F-33 against 11 before release; F-25 GPS is post-GA unless PO changes 09 §3 scope.

## Review Focus

- **Latency, FAR/FRR, PAD, and model licensing:** test on the N100 reference host with the required 2,500-identity dataset; BIO-08 plus QA-02/03 must produce measured evidence for PERF-01..02, ACC-01, and PAD-01.
- **Retries and offline conflicts:** duplicate `client_event_id`, duplicate batch, clock skew >120 seconds, queue cap, TTL expiry, failed sync, and database recovery must not create false final attendance; BIO-09 and QA-08 cover OFFLINE-01..03 plus queue boundary cases added at SPEC-06.
- **Permission and privacy boundaries:** multi-role union, denied permissions, consent revocation, unauthorized URL filters, PWA cache inspection, logs, and Magic Link scope must fail closed; PLAT-04, DATA-07, COM-04, and QA-04/10/13 cover SEC/PRIV tests.
- **Concurrent/state transitions:** duplicate session open, simultaneous gate scans, late/early transitions, approved leave, active Gate Pass, correction windows, and invalid state transitions must preserve one canonical record; ACAD-03..11 and QA-06 cover functional tests.
- **Deployment and recovery:** missing model/PAD, PostgreSQL/Valkey/WAHA outage, license mismatch/clock rollback, disk pressure, backup restore, and rollback after migrations must produce the documented safe state; PLAT-06..10 and QA-05/11/14 cover OPS, LICENSE, BACKUP, and ROLLBACK gates.

## Global Definition of Done

- Every in-scope US-01..US-20 and F-01..F-33 maps to an implemented task, a permission in 03/11, a screen or API contract in 10/03, and a QA scenario in 08.
- Every migration is reviewed, reversible where the architecture allows, and exercised against an empty database plus a representative upgrade path. No unapproved tables, fields, roles, permissions, or routes.
- Each user-visible flow has loading, empty, error, permission-denied, and relevant offline states. Interactive controls have real behavior and keyboard support.
- Unit/integration/E2E checks follow the repository's test commands; the specific 08 scenarios are run and recorded. A source change without verification evidence is not complete.
- Security review, permission matrix test, privacy/retention tests, backup restore drill, rollback drill, N100 performance/accuracy benchmark, and 3-day pilot UAT pass before GA.
- `08_RELEASE_NOTES_AND_QA_CHECKLIST.md` remains marked `Belum dirilis` until the release owner approves every P0 gate. No target metric is described as achieved before its test passes.

---

## Task Lists

- [01_PLATFORM_SECURITY_OPERATIONS.md](01_PLATFORM_SECURITY_OPERATIONS.md)
- [02_DATA_MASTER_DAPODIK_ENROLLMENT.md](02_DATA_MASTER_DAPODIK_ENROLLMENT.md)
- [03_BIOMETRIC_KIOSK_QR_OFFLINE.md](03_BIOMETRIC_KIOSK_QR_OFFLINE.md)
- [04_ACADEMIC_ATTENDANCE_OPERATIONS.md](04_ACADEMIC_ATTENDANCE_OPERATIONS.md)
- [05_DISCIPLINE_DOCUMENTS_REPORTS.md](05_DISCIPLINE_DOCUMENTS_REPORTS.md)
- [06_WHATSAPP_MAGIC_LINK_PWA.md](06_WHATSAPP_MAGIC_LINK_PWA.md)
- [07_QA_RELEASE_UAT.md](07_QA_RELEASE_UAT.md)
