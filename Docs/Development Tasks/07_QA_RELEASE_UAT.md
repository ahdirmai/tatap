# QA, Release, and UAT Implementation Plan

> **For agentic workers:** Read `00_MASTER_ROADMAP.md` and the domain task lists. A test is not passed because an implementation looks plausible; run the named scenario and attach output. Keep 08 statuses unchecked until evidence exists.

**Goal:** Provide reproducible verification for all user stories, security boundaries, performance targets, operations procedures, and the v1.0 GA release decision.

**Architecture:** QA exercises the Laravel app, Rust biometric service, React/Inertia app, separate kiosk, PostgreSQL/Valkey, WAHA, Cloud API fallback, and Docker Compose as the school will run them. Release evidence is tied to exact build/model/data versions.

**Tech Stack:** k6, Playwright, `hyperfine` or an equivalent latency script, `pg_stat_statements`, Docker Compose, and the project test commands established by PLAT-01. Use the versions and test environment in 02/05/08.

**Spec:** 02 §0/§7; 05 §1–§9; 06 §1–§4; 08 §2–§5; 09 §3–§5; 10 §6; 11 §5–§6.

## Global Constraints

- 08 currently marks the release **not released** and all QA checkboxes remain unchecked. This file is a plan, not passing evidence.
- Reference hardware: Mini PC N100, 16 GB RAM, NVMe, Ubuntu 24.04; kiosk tablet Android 10+, 4 GB RAM, 1080p camera, Chrome >=120; LAN 100 Mbps + Wi-Fi 5 and weak Wi-Fi RSSI -75 dBm.
- Reference test data: 2,500 synthetic students; 50 adult faces with written consent; 50 subjects x 5 gate conditions (morning, backlight, mask, glasses, hat). Record data provenance and consent. Never use real minors' biometric data without documented authorization and consent.
- Model baseline: `sface-2021dec`, initial threshold 0.450 and margin 0.060. They remain calibration inputs until ACC-01 selects a value.
- Build/release image target is `linux/amd64`; do not infer production readiness from a local arm64-only run.
- Use existing QA IDs from 08 exactly. QA-00 adds missing IDs to 08 before feature implementation; do not silently invent IDs in code or mark a gap waived without Lead/PO approval.
- P0 gate list is 08 §4.1. GPS self-attendance is excluded from v1.0 GA by 09 §3 and stays post-GA unless an approved scope change says otherwise.

## Review Focus

- Dataset provenance, adult consent, number of genuine/impostor comparisons, and model checksums must be recorded before accuracy results are publishable.
- Measure latency from frame capture through rendered result, not only inference time. Run three 50-scan trials and the 60-minute soak.
- Exercise denied permissions at both route/API and rendered UI layers; a hidden button does not replace server denial.
- Verify cache/queue boundaries by inspecting browser storage, IndexedDB, logs, network responses, and restored database state.
- Exercise restore and rollback on a clean host with changed fingerprint; capture actual RPO/RTO and no-data-loss evidence.

---

## QA Tasks

### QA-00: Establish test environment, test-ID registry, and evidence storage

**Owner:** QA, DevOps, Lead/PO  
**Depends on:** PLAT-01/02, DO-01/14  
**References:** 02 §7; 05 §1; 08 §2/§3; 09 §4.6

**Deliverable:** Reproducible staging environment, approved datasets, and a complete US/F/AC-to-test registry.

- [ ] Provision the reference N100 host and kiosk tablet; record CPU/RAM/NVMe/OS/browser/camera/network details.
- [ ] Create 2,500 synthetic student identities and the consented adult-face set. Record generation/provenance, consent, model checksums, and retention/deletion date.
- [ ] Create the 50-subject x 5 gate-condition dataset and label each condition. Keep raw samples access-controlled.
- [ ] Install/configure k6, Playwright, latency timing, `pg_stat_statements`, and the repository's PHP/Rust/frontend test commands from PLAT-01.
- [ ] Maintain a registry mapping every US-01..20, F-01..33, acceptance criterion, screen ID, permission, and QA test ID.
- [ ] Close test-ID gaps before implementation. At minimum add coverage for setup (US-01), executive dashboard (US-05), Gate Pass issue/return/expiry, gate monitoring, JP attendance, early warning, violation/SP, TOTP QR issuance, student history, operations dashboard, device pairing/revocation, Cloud API fallback, retention/DSR, queue cap/TTL, route-level RBAC, all required screen states, print outputs, and PWA cache inspection.
- [ ] Add explicit tests for T3/T4 route uniqueness and for parent invalid/expired links not leaking identity.
- [ ] Keep source-data fixtures deterministic and resettable. Store evidence under the repo's QA evidence convention, not in logs with PII.

**Acceptance:** Every in-scope feature maps to at least one test ID or an explicit approved post-GA/deferred scope row. Dataset use is documented and authorized.

**Verify:** Generate the traceability report; check no US/F/AC is orphaned and no test ID is duplicated.

---

### QA-01: Pass Sprint 0 architecture and TLS gates

**Owner:** QA, BE, FE, DevOps  
**Depends on:** PLAT-01/02, DO-02/03/04/14  
**References:** 02 §7 G-STACK/G-TLS; 05 §3.3/§3.4; 08 §4

**Deliverable:** Go/no-go evidence for the vertical slice and tablet secure context.

- [ ] G-STACK: Laravel 12 + Octane/FrankenPHP + Inertia/Sanctum and Rust `/v1/embed` run on `linux/amd64` in the Compose topology.
- [ ] G-TLS: tablet loads `https://tatap.sekolah.internal`, trusts the internal CA, and camera permission works in secure context.
- [ ] Verify only Caddy's HTTPS port is published. App, biometric, PostgreSQL, Valkey, and WAHA remain private.
- [ ] Verify health readiness and one internal biometric request with the approved service token.

**Acceptance:** G-STACK and G-TLS pass on the target architecture. A local-only developer run does not satisfy these gates.

**Verify:** Attach Compose config, image architecture report, external port scan, TLS/camera screen recording, and health output.

---

### QA-02: Run performance and capacity tests

**Owner:** QA, BE, DevOps  
**Depends on:** QA-00/01 and feature builds  
**References:** 01 NFR-01/02; 02 §0/§7 G-LAT; 08 PERF-01..05

**Deliverable:** Signed measurements tied to exact images, models, dataset, and hardware.

- [ ] PERF-01: 50 sequential face scans, 3 runs. Measure frame-to-render; require p95 <=1,500 ms end-to-end, p95 <=600 ms LAN, p50 <=300 ms.
- [ ] PERF-02: 5 rps for 60 minutes; require 0 5xx, memory drift <10%, max queue depth <100. Record per-minute sampling and define drift as `(peak - baseline) / baseline`.
- [ ] PERF-03: import 2,500 students <=5 minutes with 0 duplicate canonical records.
- [ ] PERF-04: enrollment 2,500 photos <=150 ms/photo p95 and job <=15 minutes.
- [ ] PERF-05: export 2,500 e-Rapor rows <=30 seconds.
- [ ] Repeat after any change to inference model, service boundary, query plan, queue/concurrency, or report query.

**Acceptance:** Every threshold passes on the reference host. If a target fails, record the result and block the affected release gate; do not alter the threshold to fit the measurement.

**Verify:** Run all PERF IDs, archive raw samples/latency traces, DB query plans, and the build/model manifest.

---

### QA-03: Run accuracy and anti-spoof gates

**Owner:** QA, BE, Lead/CEO for escalation  
**Depends on:** QA-00/02, BIO-01..BIO-04  
**References:** 01 NFR-04/05; 02 §0/§7 G-ACC/G-PAD; 08 ACC-01/02, PAD-01/02

**Deliverable:** Reproducible FAR/FRR and PAD reports with a threshold decision.

- [ ] ACC-01: enroll 1-3 samples per synthetic identity; test 1:N on a 2,500-person gallery; sweep threshold and margin; report FAR/FRR curve and selected value. Target FAR <=0.1% at FRR <=5%.
- [ ] ACC-02: 100 corrupt/blur/duplicate samples must be rejected or sent to review with reason; none silently enrolled.
- [ ] PAD-01: with 50 screen/video/printed-mask attacks and 50 genuine adult captures, reject >=95% attacks and pass >=98% genuine captures.
- [ ] PAD-02: 20 low-margin cases produce `AMBIGUOUS`, write no attendance, and request staff/QR confirmation.
- [ ] Record model checksum, runtime, gallery size, test-data provenance/consent, and failure examples. Escalate ACC-01 failure to CEO/PO for lower claims or approved commercial model license.

**Acceptance:** G-ACC and G-PAD pass or the release claim/license decision is recorded and v1.0 is blocked until approved.

**Verify:** Run ACC-01/02 and PAD-01/02; independently reproduce the threshold choice from archived measurements.

---

### QA-04: Run security, permission, and QR suites

**Owner:** QA, BE, FE, DevOps  
**Depends on:** PLAT-04/08, BIO-05/06, SPEC-01/02  
**References:** 01 NFR-06; 02 ADR-007/008; 03 §2.1/§4.1; 08 SEC-01..05/QR-01..03; 11 §3/§4

**Deliverable:** Route- and API-level security results for all role/permission combinations.

- [ ] SEC-01: missing token, bad HMAC, stale timestamp, inactive device all return 401/403 before inference or writes.
- [ ] SEC-02: execute the full 10-role x canonical permission matrix and row-scope tests. Zero cross-role or cross-class access.
- [ ] SEC-03: test CSRF, XSS, SQL injection, polyglot/malicious upload, and public verification PII leakage.
- [ ] SEC-04: test 429 limits and `Retry-After` for kiosk, verify, login, and webhook paths.
- [ ] SEC-05: public Tunnel paths `/kiosk*` and `/api/v1/kiosk*` return 403/404. Only the approved portal host is exposed.
- [ ] QR-01: payload older than 12 seconds returns `QR_EXPIRED`; QR-02 same step replay returns `QR_REPLAY`; QR-03 TOTP secret appears zero times in responses/logs.
- [ ] Add device pairing tests for 10-minute expiry, one-time code, revocation, and rotation to 08 before release.

**Acceptance:** All security and QR scenarios pass on the release candidate; no security test relies only on hidden UI controls.

**Verify:** Run SEC/QR suites and produce role-by-route results, tunnel scan, API logs with sensitive-pattern scan, and rate-limit output.

---

### QA-05: Run offline license tests

**Owner:** QA, BE, DevOps  
**Depends on:** PLAT-06, DO-06, QA-00  
**References:** 01 NFR-10/US-04; 02 ADR-009; 08 LICENSE-01/02

**Deliverable:** Evidence for fingerprint, grace, read-only, and clock rollback.

- [ ] LICENSE-01: mismatch enters 14-day grace then read-only; attendance continues; configuration writes are denied.
- [ ] LICENSE-02: clock rollback beyond tolerance is detected and does not extend validity.
- [ ] Test absent/duplicated hardware identity components and 2-of-3 fingerprint behavior on the target mini PC and VPS profile.
- [ ] Test a clean-host restore that changes fingerprint and the approved vendor re-issue procedure.

**Acceptance:** License state follows the documented timeline and never hard-bricks attendance or loses license/audit evidence.

**Verify:** Execute day-boundary and clock-rollback tests with a deterministic test clock, then restore to a new fingerprint.

---

### QA-06: Run academic functional suite

**Owner:** QA, BE, FE  
**Depends on:** ACAD-01..ACAD-11, ENG-03/05/06  
**References:** 01 US-06/07/09/10/12/16/17/18/19; 08 BOLOS/SESSION/INVAL/CAL/LEAVE/CORR/EXPORT/DOC

**Deliverable:** End-to-end evidence for schedule, leave, Gate Pass, bolos, corrections, reports, and documents.

- [ ] BOLOS-01: gate IN + absent JP + no active exception -> `BOLOS_JP` and BK/piket notification.
- [ ] BOLOS-02: active Gate Pass or approved leave prevents bolos.
- [ ] SESSION-01: duplicate `(schedule_id, session_date)` session open is rejected.
- [ ] INVAL-01: substitute opens session and fills journal; original teacher remains traceable.
- [ ] CAL-01: holiday, Friday-short, and Ramadan overrides affect only the intended date.
- [ ] LEAVE-01: approve 2-day leave and update all JP attendance in range atomically.
- [ ] CORR-01/02: before/after + reason + actor audit; unauthorized >7-day correction denied per resolved policy.
- [ ] EXPORT-01/PERF-05: e-Rapor columns match approved template and 2,500-row export meets target.
- [ ] DOC-01: PDF + internal QR verify + audit. Confirm not represented as legal TTE.
- [ ] Run the scripted school day: IN, late, JP attendance, leave, Gate Pass OUT/RETURN, correction, daily close.

**Acceptance:** All existing IDs pass and every new feature test added in QA-00 passes. No status transition produces duplicate or contradictory records.

**Verify:** Attach test output and reconciliation of `gate_events`, `attendance_days`, `lesson_attendances`, `leave_requests`, `gate_passes`, `violations`, and `audit_logs`.

---

### QA-07: Run Data Master import, bulk, and accessibility suite

**Owner:** QA, BE, FE, UI/UX  
**Depends on:** DATA-01..DATA-09, PLAT-04  
**References:** 01 AC-02.1–02.8/NFR-15; 08 DM-01..05/PERF-03/04; 10 T3/T4/T5; 11 F-02/F-03/F-15

**Deliverable:** Evidence for T3/T4/T5 flows, permissions, responsiveness, and data integrity.

- [ ] DM-01: search/filter 2,500 students <=500 ms, shareable URL, <=3 interactions.
- [ ] DM-02: bulk assign 100 students has preview + audit, atomic results, no unsafe undo.
- [ ] DM-03: 2,500 rows/50 errors, downloadable failed rows, no partial import, <=5 minutes.
- [ ] DM-04: side-by-side potential-duplicate review, skip/update/deactivate with reason + audit, no FK movement.
- [ ] DM-05: keyboard/drawer focus trap, Esc/Enter, focus restore, aria-live.
- [ ] PERF-03/04: import and enrollment performance on the reference host.
- [ ] Test permission-gated consent/enrollment fields, route-level roles, URL-state filtering, local saved-view preferences, and cross-class row scope.
- [ ] Test empty, no result, loading, stale data, error, read-only, validation, and partial warning states.

**Acceptance:** All DM/PERF IDs pass; import has zero partial commits; sensitive fields/actions are absent for unauthorized roles.

**Verify:** Run the full role matrix and T3/T4/T5 Playwright flows; record DB row counts before/after failures.

---

### QA-08: Run offline and kiosk queue suite

**Owner:** QA, FE, BE  
**Depends on:** BIO-09/10, PLAT-08  
**References:** 01 NFR-08; 02 ADR-006; 08 OFFLINE-01..03; 10 K8/M2/§3.9

**Deliverable:** Provisional event, retry, conflict, queue boundary, and no-local-data evidence.

- [ ] OFFLINE-01: queue 10 events while LAN is down, reconnect, sync, 0 duplicates, provisional until server decision.
- [ ] OFFLINE-02: replay same batch returns `DUPLICATE` and changes no state.
- [ ] OFFLINE-03: 5-minute clock skew yields `PROVISIONAL` and enters review.
- [ ] Add and run queue-full/500-item cap and 24-hour TTL tests; no name/class on offline screen.
- [ ] Confirm kiosk IndexedDB is separate from PWA; teacher attendance and journal writes are disabled offline and never locally persisted.

**Acceptance:** Kiosk-only queue behavior matches ADR-006; no PWA/teacher local attendance records exist.

**Verify:** Inspect IndexedDB before/after ACK, retry, TTL expiry, browser restart, tablet restart, and full queue.

---

### QA-09: Run WhatsApp and Magic Link suites

**Owner:** QA, BE, DevOps  
**Depends on:** COM-01..COM-09, PLAT-07/08, DO-05/06  
**References:** 01 US-15/NFR-14; 02 ADR-013; 08 WA-01..05; 03 webhook/outbox schema

**Deliverable:** Delivery/retry/webhook/session/security evidence for both provider paths.

- [ ] WA-01: scan IN to parent notification p95 <10 seconds; one-use Magic Link valid 24 hours.
- [ ] WA-02: timeout retries three times then terminal state per approved status contract; no duplicate send.
- [ ] WA-03: second Magic Link use is rejected; invalid/expired link exposes no child identity.
- [ ] WA-04: WAHA logout raises alert, holds outbox, supports re-pair, and loses no message.
- [ ] WA-05: bad HMAC returns 401; duplicate webhook event is ignored after first processing.
- [ ] Add and run official Cloud API fallback test from QA-00, including template/opt-in rejection and dedupe preservation.
- [ ] Test consent revoke stops future WA notifications and suppresses eligible pending outbox work.

**Acceptance:** All WAHA IDs and approved fallback tests pass. No parent/child leakage or duplicate delivery.

**Verify:** Run with WAHA paired in the staging deployment and a separately configured Cloud API test account; archive delivery/outbox/webhook IDs without phone numbers or message contents.

---

### QA-10: Run privacy, retention, and data-subject tests

**Owner:** QA, BE, PO  
**Depends on:** PLAT-07, DATA-08, COM-04/05/08  
**References:** 01 NFR-07/US-20; 02 §0; 03 §6; 08 PRIV-01..03

**Deliverable:** Consent, deletion, retention, and scoped access evidence.

- [ ] PRIV-01: enrollment without active consent is rejected.
- [ ] PRIV-02: revoke consent removes active embedding/sample and stops WA notifications.
- [ ] PRIV-03: capture older than 30 days is deleted and `capture_path` set NULL.
- [ ] Add QA coverage for graduation + 1-year embedding deletion, 2-year audit retention, 90-day backup/outbox/webhook payload retention, and DSR export/delete request recording with no SLA (delete stays legally blocked).
- [ ] Verify each deletion is auditable without preserving the deleted biometric payload.
- [ ] Verify data export/delete requires a valid child-scoped requester and cannot reach siblings or other classes.

**Acceptance:** Every retention period in 02/03 has a boundary test or approved legal retention exception. No payload remains past its configured expiry.

**Verify:** Use a deterministic clock; test immediately before, at, and after each retention boundary and inspect storage/logs.

---

### QA-11: Run backup, restore, monitoring, and availability tests

**Owner:** QA, DevOps, BE  
**Depends on:** PLAT-09/10, DO-08/09/11  
**References:** 01 NFR-03/09; 02 §0; 05 §4/§6/§8; 08 BACKUP-01/02/OPS-01..03

**Deliverable:** Restore/availability evidence and alert verification.

- [ ] BACKUP-01: restore encrypted backup to a clean host; verify agreed core table row counts and application health.
- [ ] BACKUP-02: encrypted artifact is unreadable without the age key.
- [ ] OPS-01: biometric service down makes `/health/ready` return 503 with failed component.
- [ ] OPS-02: observe 7 days during 05:30-17:00 WIB; target >=99.5%. Record probe interval and operational-minute denominator.
- [ ] OPS-03: disk at 90% raises alert and runs the approved automatic purge safely.
- [ ] Test alerts for backup >26 h, license <30 days, kiosk heartbeat >5 min, WAHA not WORKING >2 min, outbox >5 min, and 5xx >1%/5 min.
- [ ] Test behavior while WAHA is down; do not assume WhatsApp is an independent alert channel.

**Acceptance:** BACKUP/OPS IDs pass; restore duration <=4 h RTO and backup age <=24 h RPO. Pilot UAT-01 remains a separate three-day gate.

**Verify:** Monthly restore drill, alert fire/recovery logs, and 7-day availability report.

---

### QA-12: Run accessibility, compatibility, and kiosk UX suite

**Owner:** QA, UI/UX, FE  
**Depends on:** all UI workstreams  
**References:** 01 NFR-11/12; 04 §4/§5/§9; 08 A11Y-01/COMPAT-01/UX-01..03; 10 §6

**Deliverable:** Device/browser and accessible interaction evidence for all 39 screens.

- [ ] A11Y-01: WCAG 2.1 AA contrast, keyboard focus, focus trap/restore, aria-live, labels, and status not indicated by color alone.
- [ ] COMPAT-01: Chrome Android 10/12/14 and Edge desktop support all critical flows.
- [ ] UX-01: new operator uses kiosk after <=1 minute training with zero critical errors.
- [ ] UX-02: `AMBIGUOUS`/`SPOOF_SUSPECT` never shows candidate name publicly.
- [ ] UX-03: offline banner is visible and does not cover the face/camera target.
- [ ] Check all 39 screen IDs for loading, empty, error, permission denied, and applicable offline states.
- [ ] Test print outputs A4, 80 mm, and CR80 as required by 10 §6; add a test ID to 08.

**Acceptance:** No Critical/High accessibility or compatibility issue remains; all screens have the documented states.

**Verify:** Keyboard-only pass, screen-reader smoke, contrast report, browser/device matrix, kiosk training observation, print measurements.

---

### QA-13: Run PWA offline/cache/update suite

**Owner:** QA, FE, DevOps  
**Depends on:** COM-07, PLAT-02  
**References:** 01 NFR-13; 02 ADR-014/G-PWA; 04 §11; 08 PWA-01..04; 10 §3.9

**Deliverable:** Install, offline shell, update, and cache-negative evidence.

- [ ] PWA-01: install for staff/student in Chrome Android; verify icon and standalone mode.
- [ ] PWA-02: app shell and generic offline page load; no student/attendance/biometric data is served from cache.
- [ ] PWA-03: new service worker waits; user can reload; dirty forms are not discarded automatically.
- [ ] PWA-04: iOS Safari Add to Home Screen guidance and push limitation are visible.
- [ ] Inspect browser cache/service-worker storage and network logs after login, parent Magic Link, logout, offline, and user switch. No API, Inertia props, token, QR, CSRF, image, or student data is cached.
- [ ] Verify PWA cannot read kiosk IndexedDB and that no offline write path exists for M2/session attendance or O2 leave.

**Acceptance:** PWA-01..04 pass and cache inspection proves no sensitive cache entries.

**Verify:** Playwright plus DevTools/service-worker cache inspection; archive a sanitized manifest of cache keys.

---

### QA-14: Run upgrade and rollback drill

**Owner:** QA, DevOps, BE  
**Depends on:** DO-10, PLAT-03/10  
**References:** 05 §5; 08 ROLLBACK-01; 09 §4.3

**Deliverable:** Evidence that the previous release can run after a migration without data corruption.

- [ ] Create pre-migration encrypted backup and record schema/image versions.
- [ ] Drain queues, enable maintenance window, migrate, run health checks and test scans.
- [ ] Simulate a failed deploy; apply the approved rollback image/data strategy without dropping columns used by the prior version.
- [ ] Compare core row counts and referential invariants; verify attendance and audit history.

**Acceptance:** ROLLBACK-01 passes. No migration requires unapproved destructive rollback.

**Verify:** Run on staging from a prior release image and archive migration, backup, rollback, health, and row-count outputs.

---

### QA-15: Run three-day pilot UAT

**Owner:** Lead/PO, QA, UI/UX, DevOps, school operator  
**Depends on:** QA-01..QA-14 P0 gates, SOP-01..SOP-07  
**References:** 06, 08 UAT-01, 09 §3

**Deliverable:** Signed operational pilot record for one school.

- [ ] Run three consecutive operational days using the delivered server, kiosk, WAHA pairing, data import, staff training, and parent workflow.
- [ ] Have operators execute the relevant SOPs without developer intervention or manual workarounds.
- [ ] Log incidents, sync conflicts, parental consent issues, latency, alerts, and backup results; classify and resolve Critical/High issues before release review.
- [ ] Confirm school can recover after a kiosk network outage and one WAHA session logout.

**Acceptance:** UAT-01 passes with no manual workaround and documented operator sign-off.

**Verify:** QA observes the pilot, reviews system evidence, and obtains signed PO/operator acceptance.

---

### QA-16: Conduct GA go/no-go and release evidence review

**Owner:** Lead/PO, QA, DevOps, CEO for ACC escalation  
**Depends on:** QA-01..QA-15, all task lists  
**References:** 08 §4; 09 §3–§4; 02 §7

**Deliverable:** Approved release decision or a block list with owners and failing test IDs.

- [ ] Verify every P0 item in 08 §4.1: PERF-01/02, ACC-01, PAD-01, SEC-01/02/05, QR-01/02, LICENSE-01, BOLOS-01, OFFLINE-01, WA-01/04/05, PWA-01/02, DM-01/02/03/04, PRIV-01/02, BACKUP-01, OPS-01.
- [ ] Confirm no Critical/High defect remains; backup restore and rollback drills are documented.
- [ ] Confirm UAT-01 three-day pilot passed and OPS-02 seven-day uptime evidence passed separately.
- [ ] Verify model/provider licenses, data consent/provenance, no forbidden model weights, and release image/deployment configuration.
- [ ] Re-read 08 release status; change `Belum dirilis` only after every gate passes and the release owner approves.
- [ ] Review all marketing claims against passed metrics only. If ACC-01 fails, CEO/PO records a lower claim or commercial-license decision before any release claim.

**Acceptance:** Signed GO or explicit NO-GO with failing IDs and owners. Never mark the release complete from a plan or agent report alone.

**Verify:** QA and Lead perform a line-by-line 08 §4 checklist review with evidence links.

---

## DevOps and School Operations Tasks

### DO-01: Provision reference hardware and kiosk profile

**Owner:** DevOps  
**Depends on:** PLAT-01  
**References:** 02 §0; 05 §1; 08 §2

- [ ] Provision N100 minimum/recommended hardware, Ubuntu 24.04, tablet Android >=10, 4 GB RAM, 1080p camera, Chrome >=120, and LAN/Wi-Fi test profiles.
- [ ] Configure kiosk auto-start, no sleep, internal CA, full-disk encryption, PIN, and operator ownership.
- [ ] Record asset IDs and benchmark environment. No claim exceeds the tested reference hardware.

**Acceptance:** Hardware inventory matches the QA environment and is ready for QA-00.

### DO-02: Build and publish release images

**Owner:** DevOps, BE  
**Depends on:** PLAT-01/02  
**References:** 05 §3.3/§5.1; 02 G-STACK

- [ ] Build `tatap-app` and `tatap-biometric` images for `linux/amd64`; pin image tags and base images.
- [ ] Include only runtime dependencies; keep secrets and model licensing assets outside public layers where specified.
- [ ] Publish checksum and dependency/model license inventory. Add image signing only if approved by the release policy; do not add a new signing requirement silently.

**Acceptance:** Images are reproducible, architecture-correct, and match the release inventory.

### DO-03: Harden Docker Compose and host ports

**Owner:** DevOps  
**Depends on:** DO-01/02, PLAT-02  
**References:** 02 §1; 05 §2/§3.2/§3.3/§7

- [ ] Use `/opt/tatap` layout and documented volumes for app storage, models, secrets, WAHA session/media, Caddy, and tunnel.
- [ ] Publish only HTTPS 443 to host. Keep app, DB, Valkey, biometric, and WAHA private.
- [ ] Run containers non-root with `no-new-privileges`; use read-only root filesystem where service permits.
- [ ] Verify Compose config and port scan.

**Acceptance:** 443 is the only public host port and required services become healthy.

### DO-04: Configure internal TLS and CA lifecycle

**Owner:** DevOps, FE  
**Depends on:** DO-03  
**References:** 02 ADR-008/G-TLS; 05 §3.4/§7; 08 SEC-05

- [ ] Configure Caddy internal CA and required security headers from 05.
- [ ] Install root CA on kiosk/tablets using the approved operator/MDM procedure.
- [ ] Add CA expiry/renewal alert and device re-trust runbook.
- [ ] Verify camera and geolocation APIs operate only over HTTPS.

**Acceptance:** G-TLS passes and CA renewal is documented/tested before certificate expiry.

### DO-05: Restrict Cloudflare Tunnel

**Owner:** DevOps, QA  
**Depends on:** DO-03/04  
**References:** 02 §1; 05 §3.5; 08 SEC-05

- [ ] Map only the parent portal host. Exclude `/kiosk*` and `/api/v1/kiosk*`.
- [ ] Use a separate public hostname from local kiosk/dashboard routes.
- [ ] Run SEC-05 path probe after each tunnel configuration change.

**Acceptance:** Public probe returns 403/404 for kiosk and kiosk API paths; parent portal remains available.

### DO-06: Maintain environment and secret inventory

**Owner:** DevOps, BE  
**Depends on:** PLAT-01/02, COM-01  
**References:** 05 §3.6/§7

- [ ] Document `APP_ENV`, DB, Valkey, biometric service URL/token, model version, license path, age/rclone, WA provider/API key/webhook secret, WAHA dashboard credentials, Cloud API credentials, hostnames, timezone, and backup recipient.
- [ ] Store `.env` mode 600 and secrets volume read-only to containers that only need reads.
- [ ] Rotate biometric/device/WA secrets on offboarding; never log or publish values.
- [ ] Keep public portal URL distinct from local kiosk/dashboard URLs.

**Acceptance:** Every required env var is documented with owner, scope, rotation, and no committed secret value.

### DO-07: Run timed installation and onboarding

**Owner:** DevOps, BE, FE, QA  
**Depends on:** DO-01..06, PLAT-05/06/08/10  
**References:** 05 §3.1–§3.7; 06 SOP

- [ ] Run host preparation, Compose startup, migrations, setup, license activation, school settings, Dapodik import, consent-gated enrollment, kiosk pairing, 10 scan smoke, health, WAHA pairing, and webhook verification.
- [ ] Measure install duration against 05's <30-minute target; record every manual step.
- [ ] Train operator and verify backup/license/device recovery procedures.

**Acceptance:** Clean install completes in target time and the operator can complete SOP without developer intervention.

### DO-08: Schedule encrypted backup and retention

**Owner:** DevOps, BE  
**Depends on:** PLAT-03/07/10  
**References:** 02 §0; 03 §6; 05 §4.1; 08 BACKUP-02

- [ ] Run daily 23:00 `pg_dump` encrypted with `age` before `rclone` upload; retain 90 days.
- [ ] Do not include capture images unless an explicitly approved encrypted file backup is designed; apply capture purge separately.
- [ ] Either encrypt WAHA session volume backup or document re-pair as the supported recovery path.
- [ ] Alert if latest complete backup is older than 26 hours.

**Acceptance:** BACKUP-02 cannot be decrypted without the key; backup freshness alert works.

### DO-09: Run clean-host restore and license recovery

**Owner:** DevOps, BE, QA  
**Depends on:** DO-08, PLAT-06/10  
**References:** 02 §0; 05 §4.2; 08 BACKUP-01

- [ ] Restore to a clean host; verify defined core row counts, app health, model readiness, and data relationships.
- [ ] Reissue/restore license for the new hardware fingerprint through the approved vendor process.
- [ ] Record restore time against RTO <=4 hours and backup age against RPO <=24 hours.
- [ ] Repeat monthly and after backup format changes.

**Acceptance:** BACKUP-01 passes and license recovery does not strand a restored school in an undocumented state.

### DO-10: Implement safe upgrade and rollback procedure

**Owner:** DevOps, BE, QA  
**Depends on:** DO-08/09, PLAT-03/10  
**References:** 05 §5; 08 ROLLBACK-01; 09 §4.3

- [ ] Pull approved image, verify checksum, create pre-migration backup, announce maintenance window, drain worker queue, pause scheduler, and enable maintenance mode.
- [ ] Run expand/migrate/contract sequence, health check, and 3 test scans; restore service and monitor errors.
- [ ] If failing, use the approved image/data rollback strategy. Do not run destructive migrations with no recovery path.
- [ ] Test rollback on a staging copy after each schema release.

**Acceptance:** ROLLBACK-01 passes with old image and data intact.

### DO-11: Configure monitoring and alert thresholds

**Owner:** DevOps, QA  
**Depends on:** PLAT-09, DO-06  
**References:** 05 §6; 08 OPS-01..03

- [ ] Alert on `/health/ready` 3 consecutive failures, verify-face p95 >800 ms LAN for 15 minutes, queue >500/oldest >5 minutes, disk >85%, backup >26 hours, license <30 days, kiosk heartbeat >5 minutes, WAHA WORKING false >2 minutes, outbox oldest >5 minutes, and 5xx >1% for 5 minutes.
- [ ] Use structured JSON logs with 14-day rotation; redact embedding, token, `totp_secret`, and WAHA API key.
- [ ] Route alerting through available channels; when WAHA is down, use the approved local/operator-visible alert path rather than relying on WA alone.
- [ ] Test each alert threshold and recovery.

**Acceptance:** Every documented signal fires and clears at the stated boundary; logs contain no forbidden data.

### DO-12: Apply reference capacity and tuning values

**Owner:** DevOps, BE  
**Depends on:** DO-01/02, QA-02  
**References:** 02 §0; 05 §8; 08 PERF-02

- [ ] Apply Octane workers 4 (N100)/8 (i5), ORT intra-op threads 2, biometric concurrency 2, queue workers 2, PG `shared_buffers` 2 GB/`work_mem` 32 MB, Valkey maxmemory 256 MB `allkeys-lru`, capture retention 30 days.
- [ ] Run soak after changing worker/concurrency values; do not optimize by changing documented targets.

**Acceptance:** Configuration inventory matches 05 and PERF-02 passes.

### DO-13: Complete host and vendor-access hardening

**Owner:** DevOps, QA  
**Depends on:** DO-03/04/06  
**References:** 05 §7

- [ ] SSH key-only, root login disabled, UFW enabled, security updates configured.
- [ ] Vendor tunnel is approved, time-limited to <=4 hours, and audited.
- [ ] Rotate service/device credentials on offboarding; revoke lost kiosk device.
- [ ] Run host/container hardening checklist.

**Acceptance:** Hardening evidence is attached to deployment handoff.

### DO-14: Provision staging equivalent to reference environment

**Owner:** DevOps, QA  
**Depends on:** DO-01..05  
**References:** 02 §0/§7; 08 §2

- [ ] Provision staging with same CPU/OS/image architecture, PostgreSQL/Valkey versions, Caddy/TLS, kiosk browser, model version, and network shape as the reference deployment.
- [ ] Record deviations and block a gate if a deviation affects the result.

**Acceptance:** QA-00 test environment is reproducible and tagged to build/model/data versions.

### DO-15: Prepare release artifact inventory and handoff bundle

**Owner:** DevOps, Lead, QA  
**Depends on:** QA-16 and all domain completion gates  
**References:** 02 §6; 05 §5/§9; 08 §4

- [ ] List image tags/checksums, model versions/licenses, third-party notices, migrations, environment variables, backup/restore steps, and known limitations.
- [ ] Include signatures only if approved by release policy; do not add a new supply-chain requirement without Lead approval.
- [ ] Verify the bundle contains no secret, test PII, unauthorized model weights, or incorrect release claims.

**Acceptance:** Lead/QA approve the bundle and it matches the tested release candidate.

### DO-16: Deliver operator training and handover

**Owner:** DevOps, UI/UX, QA, Lead/PO  
**Depends on:** SOP-01..SOP-07, QA-15  
**References:** 05 §9; 06; 08 §4

- [ ] Deliver 06 manual, role training, escalation contacts, WAHA pairing/re-pair, backup/restore, license, kiosk offline, Data Master, and correction procedures.
- [ ] Record operator acceptance and unanswered issues.

**Acceptance:** All 10 roles receive the relevant guide and operator completes the critical SOP without manual developer intervention.

## School SOP Tasks

| ID | Owner | Deliverable | Acceptance | References | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| SOP-01 | UI/UX, QA | Training card for 10 canonical roles | Each role can complete its daily flow | 06 §2 | [ ] |
| SOP-02 | DevOps, QA | Daily gate check, 06:00-07:00 arrival, late, departure | Operator executes checklist and records status | 06 §1 | [ ] |
| SOP-03 | FE, BE, QA | Data Master import, bulk, duplicate review, promote, enrollment | DM-01..05 flows can be followed from 06 | 06 §2A, 01 AC-02/03 | [ ] |
| SOP-04 | DevOps, QA | Kiosk offline, misidentification, device replacement, WAHA logout, license grace | Drill produces documented safe recovery | 06 §3, 05 §7 | [ ] |
| SOP-05 | DevOps, QA | Daily backup status and monthly restore drill | Evidence log exists per 05 §4 | 05 §4, 06 §2 | [ ] |
| SOP-06 | Lead/PO | Escalation contacts and vendor support window | Handover names roles and approval flow | 05 §9, 08 §4 | [ ] |
| SOP-07 | FE, UI/UX | PWA staff/student install guide and parent browser-only Magic Link guide | No offline-data promise; iOS push caveat documented | 04 §11, 06 §3.7 | [ ] |

## Release Sequence

1. DO-01..DO-06 and DO-14 establish the target stack and staging.
2. QA-00/01 and G-STACK/G-TLS pass before feature benchmark claims.
3. QA-02/03/04/05/08/09/13 run as soon as their vertical slices exist; failures block dependent release claims.
4. QA-06/07/10/11/12/14 run on the frozen release candidate.
5. DO-07, DO-09, DO-10, DO-16 and SOP-01..07 prove install/recovery/handover.
6. QA-15 runs the 3-day pilot. OPS-02 remains a separate 7-day uptime test.
7. QA-16 and DO-15 sign the release only after every P0 gate in 08 §4.1 passes.

## QA/Release Completion Gate

- [ ] All QA-00..QA-16 tasks have evidence, not just code or a subagent report.
- [ ] All `DO-01..DO-16` deployment deliverables and `SOP-01..SOP-07` are handed over.
- [ ] P0 list from 08 §4.1 passes; no Critical/High defects remain.
- [ ] BACKUP-01/02, OPS-01..03, ROLLBACK-01, UAT-01 pass.
- [ ] 08 remains `Belum dirilis` until QA-16 GO and release-owner approval.
