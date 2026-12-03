# Platform, Security, and Operations Implementation Plan

> **For agentic workers:** Read `00_MASTER_ROADMAP.md` first. Use the actual source map produced by PLAT-01; the current workspace has no application source tree. Do not invent existing paths or mark a task done without its listed verification evidence.

**Goal:** Establish the project runtime, canonical schema, authenticated role/permission model, school setup, device security, audit/privacy controls, licensing, health checks, and recovery foundation required by every feature.

**Architecture:** Laravel owns identity, authorization, persistence, audit, state changes, and integrations. The Rust/Axum service performs inference only through an internal authenticated HTTP contract. Docker Compose keeps application, biometric, PostgreSQL, Valkey, and WAHA services private behind Caddy.

**Tech Stack:** Canonical runtime and versions are in `00_MASTER_ROADMAP.md` §Global Constraints and `02_SYSTEM_ARCHITECTURE_AND_ADR.md` §0.

**Spec:** 02 §0, ADR-001/002/007/008/009/012; 03 §1–§6; 05 §2–§8; 09 §2–§5; 11 §2/§4.

## Global Constraints

All tasks inherit `00_MASTER_ROADMAP.md` §Global Constraints. Platform-specific invariants:

- Use 10 canonical roles and permission names from 03 §2.1. Reject unauthorized requests server-side; UI hiding is not authorization.
- Keep role scope from 11 §3. Multiple roles grant the union of permissions, still bounded by row-level scope.
- Use PostgreSQL 16 + pgvector 0.8, Valkey 8, UTC `timestamptz` storage, and school timezone `Asia/Jakarta` for attendance dates.
- Do not add a table, column, permission, route, or environment contract until PLAT-00 records the decision in the owning reference.
- Keep all internal service ports private. TLS is mandatory for browser camera/GPS; kiosk auth uses device token and HMAC, not the web session.
- Never store a device HMAC key in recoverable plaintext or try to use a one-way hash as the HMAC key. PLAT-00 has resolved 03 to `devices.secret_encrypted` (APP_KEY ciphertext) per ADR-007.
- License mismatch/expiry is grace for 14 days, then read-only. Attendance must continue; no hard-brick.
- No account merge or hard delete in Data Master. Retention and deletion follow 02 §0 and 03 §6.

## Review Focus

- Missing source repository and test commands: PLAT-01 must record real paths and runnable commands before feature tasks start.
- Permission drift across 03, 10, and 11: PLAT-00 closes the role/surface matrix before route middleware is built.
- Recoverable device HMAC key: PLAT-00 chose `devices.secret_encrypted`; PLAT-07 proves correct signing and rotation.
- License fingerprint change on restore: PLAT-06 and PLAT-10 test reactivation without losing attendance data.
- Database/Valkey/model service outages: PLAT-02/09 exercise readiness and fail-closed behavior without partial writes.

---

## Tasks

### PLAT-00: Resolve specification contracts before feature code

**Owner:** Lead/PO, BE, FE, QA, DevOps for their contracts  
**Depends on:** None  
**References:** 02 §0/§7; 03 §2.1/§3/§4/§5/§6; 08 §3/§4; 09 §2–§4; 10 §3/§4; 11 §3–§6

**Deliverable:** Approved decisions and updated source references for every ambiguity that can change a route, permission, table, screen, or acceptance result.

- [ ] Reconcile all canonical permissions with their screens/actions. Resolve the specific list in `00_MASTER_ROADMAP.md` §Specification Contract Gate, including T10 super-admin visibility, P2 vs W1 leave actions, teacher journal/session access, daily correction days 1–7, Data Master navigation, device views, and parent access.
- [x] Publish a route inventory for every F-01..F-33. Label each route as Inertia page, API endpoint, kiosk endpoint, public verification endpoint, or job. Link each route to its permission and tests. (12 §2–§3; 13 SPEC-02.)
- [x] Reconcile the device HMAC contract: the server must possess a recoverable secret to compute HMAC, while storing only ciphertext at rest. Specify one-time display, rotation, revocation, and token invalidation. (03 §2.2.)
- [x] Specify login identities for all roles, including parent `identity_number`, password/session rules, password reset if in scope, and how multi-role union is applied. Do not create a parent login requirement beyond the Magic Link session flow in COM tasks. (03 §2.2.)
- [x] Reconcile missing persistence and API contracts: import-job/error state, enrollment review queue, saved-view storage, Data Health queries, gate rejection audit, license grace state, verification-code namespace, and DSR requests. For each, cite an existing schema/API contract or update 03 before implementation. (03 §2/§2.2; 13 SPEC-03.)
- [x] Define T4/T3 route behavior: T3 is the single import wizard screen; T4 opens T3 with entity context. No duplicate route, navigation item, or 40th screen. (12 §4.)
- [x] Define route namespaces consistent with PWA: staff/student application under `/app/*`; kiosk under `/kiosk/*` with a separate service worker; API under `/api/v1/*`; public document verification outside cached app responses. (12 §1; 10 §3.9.)
- [x] Define TOTP QR issuance: server creates a short-lived current-step payload; client receives no secret. Define teacher M1 check-in separately from kiosk device authentication. (03 §4.5a/§4.6a.)
- [x] Define parent Magic Link exchange: consume one 24-hour token once, create a child-bound expiring server session, and use that scoped session for O1-O4 without permanent login or cross-child access. (03 §2.2; 12 §4.)
- [x] Define outbox terminal status (`FAILED` vs `DEAD`) and the exact condition for switching from WAHA to official Cloud API. Keep retry count at three unless PO approves a change. (03 §4.1: `FAILED` only; fallback trigger defined.)
- [x] Define Gate Pass expiry transition, dashboard alpha/cache semantics, correction window, parent leave approval and data-subject request flows. (03 §3.2–§3.4; §2.2; 13 SPEC-04/05.)
- [x] Confirm GPS is optional and outside v1.0 GA under 09 §3. Keep its task in the post-GA section of 04 unless the PO changes scope. (09 §3; 11 F-25; 12 §4.)
- [x] Resolve all QA gaps from 08 and 00 §Specification Contract Gate. Add test IDs before implementation; do not rename existing QA IDs. (08 §3.3–§3.9; new AUTH-01/AUD-02/ROUTE-01; 13 SPEC-06.)

**Acceptance:** 03, 08, 10, and 11 describe the same routes, permissions, persistence, state transitions, and error behavior. No dependent feature starts while its contract remains open.

**Verify:** Lead/PO walks each SPEC-01..SPEC-08 row in 00 and records the updated section or explicit out-of-scope decision. QA confirms every in-scope F-ID has at least one test ID in 08.

---

### PLAT-01: Establish source repository, layout, toolchain, and test commands

**Owner:** Lead, BE, FE, DevOps, QA  
**Depends on:** PLAT-00 scope/architecture decisions  
**References:** 02 §0; 05 §2–§3; 08 §2

**Deliverable:** A runnable greenfield repository or a path map for the existing repository. The workspace presently has no application source tree.

**Source boundaries:** If no source repo exists, use Laravel conventional locations for the app, routes, migrations, and tests; `resources/js/` for the Inertia app; a separate `services/biometric/` Rust crate; and root-level Compose/deployment files consistent with 05. If an existing repository is supplied, document and use its actual layout instead of creating parallel folders.

- [ ] Record the repository URL/root, source paths, owners, protected branches, local setup, and test commands in the repository's developer guide.
- [ ] Pin PHP/Laravel, Rust, Node-compatible frontend toolchain, Composer/npm lockfiles, Rust dependencies, and container base images. Derive Node version from the selected Vite 7 package constraints; do not guess.
- [ ] Establish commands for Laravel tests, Rust tests, frontend build/typecheck, and Playwright E2E. Add them to CI and document exact invocation.
- [ ] Configure CI for the required `linux/amd64` runtime even when developers use arm64. Run formatting/lint/type checks and unit tests without requiring production credentials.
- [ ] Add `.env.example` with names only, secret scanning, and a rule that secrets never enter source control or built images.
- [ ] Create a dependency map so feature work can be assigned without overlapping migrations or API contracts.

**Acceptance:** A clean clone builds the Laravel app, Rust service, and frontend; CI runs the same commands; the documented tree matches the actual repository. No production service is publicly exposed by the local Compose stack.

**Verify:** Run the exact commands recorded in the developer guide from a clean checkout. Attach CI output for the first green pipeline.

---

### PLAT-02: Build runtime and internal service boundaries

**Owner:** BE, DevOps  
**Depends on:** PLAT-01  
**References:** 02 §1, ADR-001/002; 03 §4.8; 05 §3.3

**Deliverable:** Laravel app and Rust biometric service start in the documented Docker Compose topology and can reach only their required internal services.

- [ ] Build the Laravel 12 + Octane/FrankenPHP app image and the separate Rust/Axum service image for `linux/amd64`.
- [ ] Add PostgreSQL 16 + pgvector 0.8 and Valkey 8 with persistent volumes and health checks.
- [ ] Add application worker and scheduler services using the application image; pin all image tags for release builds.
- [ ] Add the internal service token for Laravel-to-biometric requests. Biometric exposes only `/v1/embed` and `/health` internally; it does not write to PostgreSQL or keep session state.
- [ ] Keep PostgreSQL, Valkey, app, biometric, and WAHA ports unbound to host/LAN. Caddy is the only browser ingress.
- [ ] Implement `/health` liveness and `/health/ready` dependency checks. Return 503 plus failed component identifiers when DB, Valkey, biometric model, disk, or license is unhealthy.
- [ ] Add timeout/error handling so a biometric outage produces the documented QR fallback and never a partial attendance write.

**Acceptance:** Compose starts from clean volumes, migrations can run, internal health checks pass, and a deliberately stopped biometric service makes readiness return 503 while attendance writes fail safely.

**Verify:** `docker compose config`; `docker compose up --wait`; authenticated internal `/v1/embed` smoke; stop biometric and assert `/health/ready` 503 plus kiosk fallback. Run OPS-01.

---

### PLAT-03: Implement canonical schema, migrations, and seed data

**Owner:** BE  
**Depends on:** PLAT-00, PLAT-01  
**References:** 03 §1–§3/§6/§7; 02 §0; 09 §4.3

**Deliverable:** Versioned PostgreSQL migrations matching approved 03 schema, including `vector(128)`, foreign keys, uniqueness, indexes, and retention-required fields.

- [ ] Translate 03 §2 table order into migrations; preserve the required `gate_passes` before `gate_events` order.
- [ ] Create the pgvector column with raw SQL and test the installed extension/version on the target PostgreSQL image.
- [ ] Seed the 10 canonical roles and role permissions exactly from 03 §2.1. Keep permission assignments in one source of truth.
- [ ] Add database constraints for `identity_number`, session `(schedule_id, session_date)`, active consent, device pairing, outbox dedupe, and provider webhook idempotency.
- [ ] Add only schema changes approved by PLAT-00. For every new import/review/license/DSR table or field, update 03 and its migration in the same task.
- [ ] Add expand/migrate/contract instructions for future schema changes; do not drop data in the same release that stops writing it.
- [ ] Test fresh install and upgrade from the previous release schema. Test migration rollback where safe and document irreversible migrations.

**Acceptance:** Fresh database has all approved tables, keys, constraints, and canonical role/permission rows. Upgrade preserves existing IDs and attendance history. No undocumented columns or tables.

**Verify:** Run migration tests on a blank PG16+pgvector database and a representative prior-version dump; compare schema and seed rows to 03.

---

### PLAT-04: Implement login, session security, RBAC, and row-level scope

**Owner:** BE; QA reviews the permission matrix; FE consumes the authorization contract  
**Depends on:** PLAT-00, PLAT-03  
**References:** 01 §2/AC-01; 02 §0.1/ADR-007; 03 §2.1/§4.1; 11 §3–§6

**Deliverable:** Session-based app authentication and permission policies for all 10 roles, including safe multi-role union and record-level scope.

- [ ] Implement login/logout and session lifecycle using the approved identity contract from PLAT-00. Keep session cookie, CSRF, password hashing, rate limits, and inactive-account rejection server-side.
- [ ] Resolve parent user identity and Magic Link-only access without creating an undocumented password login.
- [ ] Resolve `master.view` vs `master.manage` and role/screen gaps from PLAT-00. Enforce decisions in server policy and navigation data.
- [ ] Implement permission checks by canonical name from 03 §2.1. Do not infer permission from role labels in frontend code.
- [ ] Apply row-level filters from 11 §3: teacher schedules/classes, homeroom roster, student self, guardian token-scoped child, and vendor support window.
- [ ] Enforce CSRF on web/Inertia mutations, output escaping, validation at API boundaries, upload MIME/signature checks, and rate limits from 03 §4.1.
- [ ] Return a stable 401/403 contract without leaking whether a protected record exists.

**Acceptance:** All role-permission combinations match 03 §2.1 and 11. Multi-role union grants only the union of approved permissions, while row scope still excludes other classes/students. Inactive users and expired support sessions are denied.

**Verify:** SEC-02 runs the complete 10-role × permission matrix with zero cross-role/row-scope access. SEC-03 covers CSRF/XSS/SQLi/polyglot uploads; SEC-04 covers configured rate limits.

---

### PLAT-05: Implement school setup and settings

**Owner:** BE, FE, UI/UX, QA  
**Depends on:** PLAT-03, PLAT-04  
**References:** US-01 AC-01.1–01.4; 03 `school_settings`; 10 T2; 08 has no dedicated setup test ID

**Deliverable:** Six-step setup wizard and persistent school settings used by the attendance state machine.

- [ ] Store one school record per installation; enforce unique NPSN and validate required fields.
- [ ] Implement setup steps for license, school identity, timezone/gate hours, optional import, optional face enrollment, and completion. Save each step without losing prior inputs.
- [ ] Validate `Asia/Jakarta` default and store event timestamps as `timestamptz`; use school-local date only for attendance calculations.
- [ ] Validate gate-open, late-after, dismissal, geofence coordinates, school name, logo, and accent color using 01/03 constraints.
- [ ] Feed saved gate hours and school timezone to kiosk config and daily state jobs.
- [ ] Add an explicit setup QA test to 08 during PLAT-00 follow-up, then test invalid/duplicate NPSN, upload failure, skip-import/enrollment, and successful completion.

**Acceptance:** AC-01.1–01.4 pass; setup can be resumed after a refresh; no setup option silently changes school timezone or attendance cutoffs.

**Verify:** Run the new setup test ID from 08 and complete the wizard in a clean deployment.

---

### PLAT-06: Implement offline license verification and read-only mode

**Owner:** BE, DevOps, QA  
**Depends on:** PLAT-01, PLAT-03, PLAT-05  
**References:** US-04 AC-04.1–04.4; 02 §0/ADR-009; 03 `school_settings`; 05 §3.1/§3.7; 08 LICENSE-01/02

**Deliverable:** Offline Ed25519 verification, 2-of-3 hardware fingerprint, 14-day grace, monotonic rollback protection, and read-only fallback.

- [ ] Define the signed license payload and canonical Ed25519 verification behavior. The private signing key never ships in the school image.
- [ ] Build fingerprint from the approved 2-of-3 components (`product_uuid`, `machine-id`, disk serial); document missing/duplicated component behavior on VPS.
- [ ] Persist last-seen and grace state according to the schema decision in PLAT-00. Reject clock rollback beyond the 24-hour tolerance without extending validity.
- [ ] On mismatch/expiry, show the 14-day grace state and then read-only mode. Keep kiosk attendance reads/writes available only as explicitly allowed by 01 AC-04.2; lock configuration and other write actions.
- [ ] Add operator/vendor activation, copy fingerprint, replacement-host reissue, and restore-after-hardware-change SOP.
- [ ] Record license events in audit logs without storing private key or full sensitive token payloads.

**Acceptance:** LICENSE-01 and LICENSE-02 pass, attendance remains operational in the documented read-only state, and clock rollback cannot extend a license.

**Verify:** Test valid license, invalid signature, fingerprint mismatch, day 13/day 14/day 15 states, rollback >24 hours, and restore to a host with changed fingerprint.

---

### PLAT-07: Implement audit, consent persistence, and privacy lifecycle

**Owner:** BE, PO, QA; FE implements consent surfaces in DATA/COM task lists  
**Depends on:** PLAT-03, PLAT-04  
**References:** US-19 AC-19.2; US-20 AC-20.1–20.3; 02 §0; 03 `consents`, `audit_logs`, §6; 08 PRIV-01..03/CORR-01/02

**Deliverable:** Auditable consent and data lifecycle services used by enrollment, WA notifications, corrections, and parent data requests.

- [ ] Implement a single audit writer with actor, action, entity, before/after JSON, IP/user-agent where available, and timestamp. Store non-field reasons such as duplicate deactivation in the existing JSON contract approved in PLAT-00.
- [ ] Model consent subject and grantor: student is subject; guardian or authorized operator is grantor. Record grant/revoke time and type.
- [ ] On BIOMETRIC revoke, transactionally deactivate/delete active face embeddings and samples according to 03 §6; block future enrollment.
- [ ] On WA_NOTIFICATION revoke, suppress new notifications and cancel/mark pending outbox work according to the resolved outbox contract.
- [ ] Implement retention jobs for capture photos (30 days), embedding lifecycle, audit (2 years), outbox (90 days), webhook payloads (30 days), attendance archive (5 academic years), and backups (90 days). Document the mechanism for graduation/consent events.
- [ ] Implement the US-20 data-subject request path: `EXPORT` recorded in `data_subject_requests`, verified against the child session, audited, no processing SLA; `DELETE` recorded/acknowledged only, with no deletion of attendance/audit until legal sign-off (03 §2/§6, 13 D-01).
- [ ] Never log face crops, embeddings, Magic Link tokens, TOTP secrets, device keys, or WA access keys.

**Acceptance:** PRIV-01..03 and CORR-01/02 pass. Consent revocation affects embeddings and WA as specified; retention jobs preserve auditability while removing expired sensitive payloads.

**Verify:** Exercise grant, revoke, duplicate revoke, enrollment blocked after revoke, pending WA suppression, retention boundaries immediately before/at/after expiry, and export/delete authorization.

---

### PLAT-08: Implement device registry, pairing, HMAC, and revocation

**Owner:** BE, FE kiosk, DevOps, QA  
**Depends on:** PLAT-03, PLAT-04; HMAC secret contract from PLAT-00  
**References:** 02 ADR-007/008; 03 `devices`, §4.1/§4.2; 05 §3.2/§3.7/§7; 08 SEC-01/05

**Deliverable:** One-time pairing and private device credentials that authenticate kiosk API calls without a browser session.

- [ ] Generate a random one-time pairing code, store only its hash, enforce 10-minute TTL and single use in Valkey, and atomically exchange it for device ID/token/secret.
- [ ] Store a recoverable HMAC key only encrypted at rest using the PLAT-00-approved method. Display it once to the paired kiosk; never return it again from admin APIs.
- [ ] Verify `Authorization: Bearer`, device ID, timestamp, HMAC-SHA256 over `timestamp + "." + raw_body`, and ±60-second tolerance before parsing or running inference.
- [ ] Rate-limit each device to 10 rps and face verify to 5 rps/device; return 429 with `Retry-After`.
- [ ] Revoke and rotate device credentials; reject the old token immediately and keep an audit record. Add SEC-06 pairing-expiry/reuse/revocation coverage to 08 before release.
- [ ] Keep biometric and pairing endpoints inaccessible through Cloudflare Tunnel; expose only internal network services and Caddy browser ingress.

**Acceptance:** SEC-01 and SEC-05 pass; invalid auth produces no inference or writes; replayed pairing codes fail; rotation invalidates old credentials.

**Verify:** Missing token, wrong device, stale timestamp, wrong signature, invalid raw-body signature, repeated pairing code, revoked token, rate-limit boundary, LAN/Tunnel route scan.

---

### PLAT-09: Implement readiness, audit visibility, and operational signals

**Owner:** BE, DevOps, FE, QA  
**Depends on:** PLAT-02, PLAT-04, PLAT-06..PLAT-08  
**References:** 03 §4.7; 05 §6; 08 OPS-01..03; 10 T9/T10; 11 F-08/F-30

**Deliverable:** Accurate readiness/health contracts, role-gated operations surfaces, and alert signals for the on-prem installation.

- [ ] Implement `/health` liveness and `/health/ready` dependency status, including DB, Valkey, biometric model, disk, and license.
- [ ] Make readiness return 503 with failed component names when a mandatory component is down. Do not disclose secrets or PII in health payloads.
- [ ] Implement application JSON logs with 14-day rotation, correlation/request IDs, redaction of sensitive data, and queue status metrics.
- [ ] Implement T9 audit filters/export using `audit.view`; T10 summary using `dashboard.operational`; gate enrollment coverage behind `enrollment.manage`/`enrollment.view`; gate WA templates/outbox behind `notification.manage`.
- [ ] Configure alerts for health failure, verification latency, queue depth, disk, backup age, license expiry, kiosk heartbeat, WAHA session, outbox age, and 5xx thresholds from 05 §6.
- [ ] Add tests for alert firing and recovery, including WAHA unavailable. Do not require a new alert channel unless PLAT-00/Lead approves it.

**Acceptance:** OPS-01 and OPS-03 pass; T9/T10 show only authorized data; logs contain no banned secrets or biometric payloads.

**Verify:** Stop each dependency in turn and check readiness/alerts; test role-gated T10/T9 and scan generated logs for secret patterns.

---

### PLAT-10: Implement encrypted backup, restore, and rollback primitives

**Owner:** DevOps, BE, QA  
**Depends on:** PLAT-02, PLAT-03, PLAT-06, PLAT-09  
**References:** US-04 AC-04.3; 02 §0; 03 §6; 05 §4/§5/§8; 08 BACKUP-01/02/ROLLBACK-01

**Deliverable:** Scheduled encrypted backups and tested recovery that preserve data and license state.

- [ ] Schedule daily 23:00 PostgreSQL backup, encrypt with `age` before upload via `rclone`, retain 90 days, and keep the documented local rotation.
- [ ] Define whether WAHA session volume is encrypted in backup or recovered by re-pair. Do not silently include unencrypted session credentials.
- [ ] Keep capture images out of the database dump; apply the documented capture retention behavior.
- [ ] Create a restore checklist for a clean host, database restore, file storage, license fingerprint reissue, service health, and kiosk/WA pairing state.
- [ ] Add migration update/rollback procedure: pre-migration backup, maintenance mode, worker drain, migration, health check, test scans, rollback image and restore decision. Follow expand/migrate/contract.
- [ ] Define deterministic restore assertions for core table counts and relationships: users, user_roles, classrooms, schedules, gate_events, attendance_days, lesson_attendances, face_embeddings, and audit_logs.
- [ ] Measure restore duration against RTO 4 hours and data age against RPO 24 hours; run monthly restore drill.

**Acceptance:** BACKUP-01/02 and ROLLBACK-01 pass on a clean host. Backup bytes are unreadable without the key; restored application health and key relationships match the source.

**Verify:** Restore latest encrypted backup to a clean target, compare the defined table counts/constraints, complete reactivation for new hardware fingerprint, and run a test attendance event.

---

## Platform Completion Gate

- [ ] PLAT-00 contract decisions are approved and source documents updated.
- [ ] PLAT-01 establishes a clean reproducible repository and exact test commands.
- [ ] PLAT-02 compose health and service-boundary checks pass.
- [ ] PLAT-03 fresh install and upgrade migrations pass.
- [ ] PLAT-04 SEC-02/03/04 pass for all roles and row scopes.
- [ ] PLAT-05 setup acceptance passes; missing QA ID added to 08.
- [ ] PLAT-06 LICENSE-01/02 pass.
- [ ] PLAT-07 privacy/correction tests pass; retention/DSR gaps have approved QA coverage.
- [ ] PLAT-08 SEC-01/05 and added device lifecycle test pass.
- [ ] PLAT-09 OPS-01/03 pass and permissions are exercised.
- [ ] PLAT-10 backup/restore/rollback drills pass.
