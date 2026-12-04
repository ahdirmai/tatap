# Biometric, Kiosk, QR, and Offline Implementation Plan

> **For agentic workers:** Read `00_MASTER_ROADMAP.md` and close PLAT-00/02/03/08 contracts first. Keep the Rust service separate from Laravel. No local face matching or PWA data queue is permitted.

**Goal:** Deliver on-premise face verification and dynamic QR at the gate with auditable server-side outcomes, secure device authentication, and a bounded offline kiosk queue.

**Architecture:** Kiosk captures a 256x256 crop and submits it over HTTPS with device HMAC. The Rust service decodes, detects, aligns, embeds, scores quality, and runs PAD. Laravel performs exact nearest match, state transition, database write, idempotency, and response. Offline kiosk stores a provisional event only; it never identifies a student locally.

**Tech Stack:** Rust stable, Axum 0.8, `ort` 2.0.0-rc.15, ONNX Runtime 1.31, YuNet + SFace 128-d; Laravel API; PostgreSQL 16/pgvector 0.8; Valkey 8; React kiosk bundle; IndexedDB only for kiosk events.

**Spec:** 01 US-11/US-14; 02 §0/§1, ADR-002/004/005/006/007/008/010; 03 §2/§3/§4.1–4.5/§4.8; 04 §5/§6/§10; 05 §3/§7/§8; 06 §1/§3.1/§3.3; 08 PERF/ACC/PAD/SEC/QR/OFFLINE/UX; 10 K1-K9/S1; 11 F-06/F-10/F-11/F-13/F-24.

## Global Constraints

- Inherit all constraints from 00. Exact latency, capacity, QR, model, privacy, and service-boundary values there are binding.
- The biometric service never writes the database, stores no sessions, and accepts only internal authenticated requests from Laravel.
- Face processing: client crop 256x256 JPEG <=40 KB; Rust decode -> YuNet detection + 5 landmarks -> similarity alignment 112x112 -> SFace 128-d -> quality -> PAD; Laravel exact match and state write.
- Exact scan only for v1.0. No HNSW until the gallery exceeds 50,000 vectors and an ADR approves it.
- A client-side blink/pose check is UX only. Server PAD is authoritative. Do not mark attendance for `NO_MATCH`, `AMBIGUOUS`, `SPOOF_SUSPECT`, or rejected requests.
- Dynamic QR secret never leaves server storage. QR payloads are server-issued, short-lived, and replay-protected in Valkey.
- Offline kiosk events are provisional, max 500, TTL 24 hours, deleted after successful synchronization. Offline UI shows no student name, class, photo, QR secret, or final attendance status.
- Cloudflare Tunnel never exposes `/kiosk*` or `/api/v1/kiosk*`. Kiosk camera access requires HTTPS and the internal CA.

## Review Focus

- Model missing/incorrect version, corrupted ONNX file, and ORT failure must fail readiness and fall back to QR without a partial attendance write.
- A near-tie between top matches must produce `AMBIGUOUS` and no attendance event; threshold/margin must remain configured, not compiled as magic constants.
- Duplicate requests, repeated sync batches, server restart, queue overflow, and 5-minute clock skew must remain idempotent and provisional where required.
- Tunnel path probing, HMAC body tampering, stale timestamps, device revocation, and rate limits must block inference before model execution.
- Offline kiosk must not display identity or call local match; the PWA must not read the kiosk IndexedDB queue.

---

## Tasks

### BIO-01: Verify model artifacts, licenses, and version manifest

**Owner:** BE (Rust), DevOps, QA  
**Depends on:** PLAT-00, PLAT-01  
**References:** 02 §0/ADR-004/ADR-010; 05 §3.2; 08 ACC-01/02/PAD-01

**Deliverable:** Versioned model inventory with source, license, checksum, expected input/output dimensions, and release gate.

- [x] Verify YuNet MIT and SFace Apache-2.0 notices for the exact distributed weights. Record source URLs, checksums, and required notices.
- [x] Pin `face_detection_yunet_2023mar.onnx`, `face_recognition_sface_2021dec.onnx`, and the approved PAD artifact. Do not use InsightFace non-commercial weights.
- [x] Define `model_version = sface-2021dec` and a compatible manifest for detection, recognition, and PAD. Reject mixed/incompatible embedding versions.
- [ ] Verify model load on the target linux/amd64 image and N100 reference host. Missing, invalid, or unsupported weights make `/health/ready` return 503.
- [ ] Keep source, license, and checksum in the release inventory; do not check private or unlicensed model assets into source control.

**Acceptance:** Model assets load with the expected shapes and version; provenance and licenses are packaged; service readiness fails closed if any required model is absent.

**Verify:** Model-load test, license inventory review, and container startup with each model removed/corrupted.

---

### BIO-02: Build Rust biometric service and internal API

**Owner:** BE (Rust), DevOps  
**Depends on:** PLAT-01/02, BIO-01  
**References:** 02 ADR-002/004; 03 §4.8; 05 §3.3

**Deliverable:** Internal Axum service with `/v1/embed` and `/health`.

- [ ] Start the service on the private Docker network only; require the service token on inference requests.
- [x] Accept the specified crop format, validate content type, dimensions, byte size, and decode errors before inference.
- [ ] Return a stable response containing embedding[128], quality score, spoof score, model version, and landmarks; do not return file paths or sensitive stack traces.
- [ ] Do not connect the Rust service to PostgreSQL/Valkey and do not store session or request payloads.
- [ ] Set bounded request timeout and concurrency from the reference config; expose safe model health and version only.

**Acceptance:** Laravel can call the internal API; unauthenticated, malformed, oversized, corrupt, and timed-out inputs return stable errors without process crash or database write.

**Verify:** `cargo test` and service smoke on the Compose network; stop the service and confirm PLAT-02 readiness/fallback behavior.

---

### BIO-03: Implement deterministic face preprocessing and inference

**Owner:** BE (Rust), QA  
**Depends on:** BIO-01/02  
**References:** 02 ADR-004/010; 03 §4.3/§4.8; 08 PERF-04/ACC-02/PAD-01

**Deliverable:** Decode, detection, alignment, embedding, quality, and PAD pipeline with explicit error outcomes.

- [ ] Decode JPEG 256x256 crop, run YuNet detection, and return no-face/multi-face outcomes without producing a match.
- [x] Use YuNet's 5 landmarks to align to SFace's 112x112 input. Do not trust a client-supplied alignment or embedding.
- [x] Compute a 128-d embedding and quality score for the exact `model_version`.
- [x] Run server-side PAD before Laravel may record a successful match. Missing PAD or invalid PAD output is a safe failure, not a bypass.
- [ ] Return typed outcomes for decode error, no face, multi-face, low quality, spoof suspect, and service unavailable.
- [ ] Keep inference CPU threads and semaphore within the values in 05 §8.

**Acceptance:** Pipeline output is deterministic for the pinned model/version, invalid input never produces an embedding, and PAD results are present for every match candidate.

**Verify:** ACC-02 with 100 corrupt/blur/duplicate samples; PAD-01 with 50 attacks and 50 genuine samples; unit tests for decode, no-face, multi-face, dimension, and missing-PAD errors.

---

### BIO-04: Implement exact matching, decision thresholds, and Laravel state writes

**Owner:** BE, QA  
**Depends on:** PLAT-03/04, BIO-02/03, PLAT-07  
**References:** 01 AC-11.1–11.4; 02 §0/ADR-004/005/012; 03 §3/§4.3; 08 ACC-01/PAD-02/PERF-01

**Deliverable:** Laravel-owned exact top-2 match, decision mapping, idempotency, and state transition.

- [x] Compare only active embeddings with the request's current `model_version`; group by user and retain the best embedding per user; return top two candidates only to the backend decision logic.
- [x] Use exact cosine search (`ORDER BY embedding <=> $1`) for the current 2,500-student gallery. Do not add HNSW.
- [x] Read calibrated threshold/margin from the approved settings contract. Start with 0.450/0.060 only as placeholders; do not treat them as benchmark results.
- [x] Decide `MATCH` only when top-1 meets threshold and top-1 minus top-2 meets margin. If top-1 meets threshold but margin is below 0.060, return `AMBIGUOUS`, do not write attendance, and request staff/QR confirmation.
- [x] Map below-threshold to `NO_MATCH`; PAD failure to `SPOOF_SUSPECT`; duplicate `client_event_id` to the prior event result without a second write.
- [x] In one transaction write `gate_events` and update `attendance_days` only for accepted results. Rejected/ambiguous outcomes must follow the approved gate-rejection audit schema from PLAT-00.
- [x] Return the public kiosk response only for a valid match; never expose candidate names for ambiguous/no-match/spoof.

**Acceptance:** ACC-01 meets FAR <=0.1% at FRR <=5% on the 2,500-identity gallery, or the CEO/PO records the approved claim/license decision. PERF-01 latency targets pass on N100.

**Verify:** ACC-01 threshold sweep and report; PAD-02 20 ambiguous-margin cases; PERF-01 50 sequential scans x 3 runs; duplicate request returns same result and leaves one event.

---

### BIO-05: Implement kiosk device-authenticated endpoints

**Owner:** BE, DevOps, QA  
**Depends on:** PLAT-08, PLAT-02, BIO-04  
**References:** 02 ADR-007/008; 03 §4.1–4.5; 05 §3.4/§3.5; 08 SEC-01/05

**Deliverable:** `/kiosk/config`, `/kiosk/verify-face`, `/kiosk/verify-qr`, `/kiosk/sync-batch`, and `/kiosk/passes/validate` behind device token + HMAC.

- [ ] Validate device active state, token, device ID, timestamp window, HMAC-SHA256 over raw body, and rate limits before parsing sensitive input or calling the model.
- [x] Keep kiosk endpoints independent of Laravel session/CSRF. Keep non-kiosk web routes on session + CSRF.
- [ ] Enforce 10 rps/device, verify-face 5 rps/device, 429 with `Retry-After`, and stable error envelope/request ID.
- [ ] `sync-batch` accepts FACE events only, max 100 items and 8 MB total; returns per-item ACCEPTED/DUPLICATE/CONFLICT with reason.
- [x] Verify pass tokens by hash and checkpoint; reject expired/used/out-of-order requests according to AC-12.1–12.3.
- [ ] Add request IDs and audit correlation without logging face crop, embedding, TOTP secret, or HMAC secret.

**Acceptance:** SEC-01 rejects missing token, bad signature, stale timestamp, inactive device, and wrong device ID before inference. SEC-05 proves kiosk API is not reachable through the public tunnel.

**Verify:** SEC-01/SEC-05, payload tamper test, stale timestamp boundary, replay, rate-limit boundary, and tunnel path scan.

---

### BIO-06: Implement server-issued Dynamic QR and replay protection

**Owner:** BE, FE, QA  
**Depends on:** PLAT-04, PLAT-08, PLAT-09, SPEC-02  
**References:** 01 US-14 AC-14.1/14.2; 02 §0; 03 §4.4; 08 QR-01..03; 10 S1/K6

**Deliverable:** Student card receives only a short-lived current QR payload. TOTP secret remains server-side.

- [x] Implement the approved authenticated QR issuance route; return the current `user_uuid`, OTP, step, server time, and payload expiry without returning TOTP secret.
- [x] Use 10-second TOTP steps, zero-step tolerance, reject older than 12 seconds, and atomically reserve replay key in Valkey for 20 seconds.
- [ ] Return `QR_EXPIRED` for stale payload and `QR_REPLAY` for reused step. Deny when replay cache is unavailable.
- [ ] Keep kiosk offline QR verification disabled. Online QR path uses the same server rules as the student card.
- [ ] Document clock behavior and UI countdown source using server time.

**Acceptance:** QR-01/02/03 pass. Client and logs contain zero occurrences of TOTP secrets.

**Verify:** Generate successive payloads around a step boundary, test 12-second and >12-second age, replay same step, stop Valkey, scan logs/responses for secret fields.

---

### BIO-07: Build kiosk camera capture and state-machine UI

**Owner:** FE, UI/UX, QA  
**Depends on:** PLAT-01/02, BIO-05/06  
**References:** 04 §5/§6.1; 10 K1-K7; 08 UX-01/02/03/A11Y-01; 02 ADR-008

**Deliverable:** Separate `/kiosk` entry and bundle with camera, face capture, QR fallback, and honest result states.

- [ ] Serve kiosk at HTTPS in secure context with its own bundle and service worker. It must not depend on the Inertia session.
- [x] Implement camera capture with a stable face bounding box, client liveness cue for UX, 256x256 crop with margin, JPEG <=40 KB, UUID `client_event_id`, and client timestamp.
- [x] Follow the screen state machine K1-K7: ready, searching, too far/near, multi-face, liveness warning, processing, match, no-match, ambiguous, spoof, duplicate, error, QR fallback, direction IN/OUT.
- [ ] Keep kiosk full screen/landscape, no page scroll, 64px touch targets, obvious IN/OUT direction, operator fallback, visible error codes, reduced motion support, and local TTS with non-blocking audio fallback.
- [x] Never show a candidate identity for ambiguous, spoof, or no-match. On offline, show only provisional status and queue number, not name/class/photo.
- [ ] Provide hardware/HTTPS/engine diagnostic panel read-only to authorized operators.

**Acceptance:** UX-01 kiosk training <=1 minute with 0 critical errors; UX-02 hides identity for AMBIGUOUS/SPOOF; A11Y-01 passes; camera works only on HTTPS.

**Verify:** Playwright/browser smoke for each K1-K7 state, tablet camera permission denied, no camera, no audio, reduced-motion, landscape 1024x768 through 1920x1080.

---

### BIO-08: Run biometric latency, capacity, accuracy, and PAD gates

**Owner:** QA, BE, DevOps; CEO/PO for ACC escalation  
**Depends on:** BIO-01..BIO-07, QA-00 test environment  
**References:** 02 §0/§7; 08 PERF-01/02, ACC-01/02, PAD-01/02

**Deliverable:** Reproducible benchmark reports on target hardware and approved dataset.

- [ ] PERF-01: 50 sequential scans, 3 runs, p95 <=1,500 ms end-to-end, p95 <=600 ms LAN, p50 <=300 ms on N100.
- [ ] PERF-02: 5 rps for 60 minutes; 0 HTTP 5xx, memory drift <10%, max queue depth <100. Define and record sampling/denominator before execution.
- [ ] ACC-01: 2,500-identity gallery, threshold sweep, FAR <=0.1% at FRR <=5%; report comparison counts, FAR/FRR curve, margin distribution, data provenance, and confidence limits.
- [ ] PAD-01: reject >=95% of the 50 screen/video attacks while genuine-pass rate is >=98% on 50 consenting real captures.
- [ ] PAD-02: 20 low-margin cases produce no record and require staff/QR confirmation.
- [ ] ACC-02: 100 corrupt/blur/duplicate samples are rejected or queued with reason; none silently enrolled.
- [ ] If ACC-01 fails, stop accuracy claims. Lead/CEO choose lower claim or commercial model license; update release scope and data license inventory.

**Acceptance:** Reports are reproducible, signed by QA, tied to the exact model/version, dataset checksum, hardware, and build tag. No threshold is called achieved until the report passes.

**Verify:** Run PERF-01/02, ACC-01/02, PAD-01/02 from the QA harness and archive output.

---

### BIO-09: Implement kiosk-only offline queue and reconciliation

**Owner:** FE, BE, QA  
**Depends on:** BIO-05/07, PLAT-08, SPEC-03/04  
**References:** 02 ADR-006; 03 §4.5; 04 §5.2/§10/§11; 06 §3.1; 08 OFFLINE-01..03

**Deliverable:** Bounded IndexedDB queue for kiosk FACE events only, with server-authoritative matching after reconnection.

- [x] Queue only crop bytes, direction, `client_event_id`, and client timestamp; do not cache student list, embeddings, QR secrets, names, classes, or final status.
- [ ] Enforce maximum 500 items and 24-hour TTL; show queue-full behavior and expired-event handling. Add OFFLINE-04 to 08 for cap/TTL before release.
- [ ] When offline, accept capture and show `OFFLINE_QUEUED`/provisional with queue number. Disable QR. Do not perform local matching or announce a student name.
- [x] When online, send ordered batches <=100 events and <=8 MB; handle ACCEPTED, DUPLICATE, CONFLICT, timeout, partial success, and retry without changing event IDs.
- [ ] Delete crop after successful sync; on rejected/expired event, follow the approved retention and review behavior. Prevent deletion before the server acknowledges final result.
- [ ] Encrypt kiosk device storage at OS level and require tablet PIN/full-disk encryption per ADR-006; document operator recovery if a device is lost.
- [ ] Prove the PWA service worker cannot read kiosk IndexedDB and does not create its own offline attendance queue.

**Acceptance:** OFFLINE-01: 10 events queue/sync with zero duplicates; OFFLINE-02 repeat batch returns DUPLICATE; OFFLINE-03 clock skew 5 minutes returns PROVISIONAL + review; OFFLINE-04 covers queue cap/TTL.

**Verify:** Disconnect LAN, create 10 events, exceed queue cap, wait across TTL in test clock, restart browser, reconnect, replay batch, and inspect IndexedDB after ACK.

---

### BIO-10: Integrate kiosk review and gate event diagnostics

**Owner:** BE, FE, QA  
**Depends on:** BIO-05/07/09, ACAD gate event contract  
**References:** 01 US-11/US-12; 03 `gate_events`, `attendance_days`; 04 §6.4; 10 K8/K9/G1/G3; 08 OFFLINE-03/CORR-01/02

**Deliverable:** Operator review surface for provisional/conflicting events, with audited accept/correct/reject actions.

- [ ] Provide G3 review queue for PROVISIONAL/CONFLICT events with crop, client time, server time, and reason; protect each action by canonical permission.
- [ ] Accept, correct, or reject with reason and `attendance_corrections`/`audit_logs` as specified. Do not convert a provisional event to final without an authorized action.
- [ ] Retain the source event and audit trail; corrections update the derived day state without deleting the original scan.
- [ ] Keep G1 live gate feed separate from public kiosk results; apply `gate.monitor` and class/student scope.
- [ ] Add route-level tests for correction permissions and no identity leaks in K8/K9 offline/invalid states.

**Acceptance:** OFFLINE-03 and CORR-01/02 pass; no provisional/conflict event becomes final without a recorded actor and decision.

**Verify:** Create clock-skew and duplicate-event conflicts, review as each authorized role, reject unauthorized roles, and inspect before/after audit rows.

---

### BIO-11: Complete security, failure, and browser compatibility hardening

**Owner:** BE, FE, DevOps, QA  
**Depends on:** BIO-01..BIO-10, PLAT-08/09, QA-04/08/12  
**References:** 02 ADR-007/008; 04 §5/§9; 05 §3.4/§3.5/§7; 08 SEC-01/05, UX-02/03, COMPAT-01

**Deliverable:** Kiosk routes, camera, offline storage, and fallback remain safe under expected failures.

- [ ] Verify public tunnel returns 403/404 for `/kiosk*` and `/api/v1/kiosk*`; only the parent portal host is exposed.
- [ ] Fail closed on bad HMAC, inactive device, stale clock, unavailable replay cache, missing model, missing PAD, and invalid license where the release contract requires it.
- [ ] Keep kiosk queue out of PWA service worker scope; verify no API, Inertia props, identities, attendance, photos, capture, QR, tokens, or CSRF data enter static cache.
- [ ] Test camera denied, camera missing, unsupported browser, tablet time drift, WAHA down, PostgreSQL down, Valkey down, and biometric service restart.
- [ ] Run Chrome Android 10/12/14 and Edge desktop compatibility tests for staff/student PWA surfaces; kiosk and PWA remain separate entries.

**Acceptance:** SEC-01/05, UX-02/03, COMPAT-01, PWA-02 pass. No failure path records attendance or exposes a candidate identity.

**Verify:** Security and browser suites against the release-candidate images; attach tunnel route scan, cache inspection, failure matrix, and test outputs.

---

## Biometric/Kiosk Completion Gate

- [ ] BIO-01 model provenance/licenses and checksums are approved.
- [ ] BIO-02/03 service contract works and fails safely without weights/PAD.
- [ ] BIO-04 exact match and state writes pass accuracy/performance gates.
- [x] BIO-05 device auth is verified before inference.
- [x] BIO-06 QR issuance never exposes TOTP secret and replay is rejected.
- [ ] BIO-07 K1-K7 work with camera/QR/error/accessibility states.
- [ ] BIO-08 PERF/ACC/PAD reports are measured on the reference host.
- [ ] BIO-09 offline queue cap, TTL, and reconciliation pass; no offline local match.
- [ ] BIO-10 provisional/conflict review is audited and permission-gated.
- [ ] BIO-11 SEC/UX/COMPAT/PWA cache tests pass.
