# WhatsApp, Magic Link, and PWA Implementation Plan

> **For agentic workers:** Read `00_MASTER_ROADMAP.md` and close PLAT-00/07 and parent-session decisions before implementing. WAHA is unofficial; use only for transactional school messages and keep its ports private.

**Goal:** Deliver parent attendance notifications and scoped Magic Link access, a provider-safe WhatsApp outbox, and installable staff/student PWA without caching sensitive data.

**Architecture:** Laravel owns provider selection, templates, outbox, HMAC webhook verification, deduplication, link tokens, and parent-scoped sessions. WAHA runs inside the Docker network by default; official Cloud API is an explicit fallback. The PWA caches static app shell only. Kiosk has an independent service worker and queue.

**Tech Stack:** Inherit `00_MASTER_ROADMAP.md` §Global Constraints. Provider/schema contracts in 02 ADR-011/013/014 and 03 `wa_templates`, `notifications_outbox`, `webhook_events`, `magic_link_tokens`, `consents`; UI in 04 §11/10 §3.7/§3.9; deployment in 05.

**Spec:** 01 US-15 AC-15.1–15.5, US-20 AC-20.1–20.3, NFR-13/14; 02 ADR-011/013/014; 03 §2.1/§4.1/§4.2/§6; 04 §11; 05 §3.2–3.7/§6/§7; 06 §3.6–3.7; 08 WA-01..05/PWA-01..04/PRIV-01..03; 09 §2–§4; 10 O1-O4/T10/§3.9; 11 F-26/F-27/F-31/F-33.

## Global Constraints

- WAHA is the default provider. Official WhatsApp Cloud API is the documented fallback. Do not send marketing blasts.
- WAHA is internal-only, uses `X-Api-Key`, a dedicated school number, and an operator pairing/re-pair procedure. Never expose its dashboard to LAN or Internet; use the documented SSH tunnel.
- Verify webhook HMAC-SHA512 over the exact raw body before JSON parsing. Persist/dedupe `(provider,event_id)` and make delivery retries idempotent.
- Parent Magic Link expires after 24 hours, is one-use, and scopes to exactly one child. O1-O4 must not disclose other children or leak names on invalid/expired links.
- A consumed Magic Link may establish only a child-bound, expiring server session as approved by PLAT-00. No permanent parent password login is added.
- PWA installation is for staff and students only. Parent portal is browser-only. PWA caches static assets/app shell, never identity, attendance, photos, captures, QR, session/CSRF, or Magic Link data.
- Teacher attendance, journals, parent forms, and other PWA writes are network-only. Offline disables save/submit. IndexedDB belongs only to the kiosk queue.
- Keep WA templates/outbox view and mutation behind `notification.manage` in T10. Parent O1 is a recipient surface, not a notification-admin screen.

## Review Focus

- WAHA sends the same event twice, provider times out, or webhook is replayed: one outbox record and one state transition only.
- WAHA session expires while the outbox contains messages: keep them pending, alert operator, and re-pair without loss; do not silently switch provider unless fallback rule allows it.
- Cloud API fallback must honor provider template/opt-in requirements and preserve the original dedupe key.
- A used, expired, malformed, or cross-child Magic Link reveals no name/class/photo and cannot create a session.
- PWA route/scope, update, logout, and offline behavior must not cache API responses or any user/student data.

---

## Tasks

### COM-01: Resolve provider, retry, and template contracts

**Owner:** Lead/PO, BE, DevOps, QA  
**Depends on:** PLAT-00, PLAT-01  
**References:** 01 AC-15.1/15.3/15.5; 02 ADR-011/013; 03 `wa_templates`/`notifications_outbox`; 05 §3.6; 08 WA-01..05

**Deliverable:** Approved provider adapter contract, retry state machine, template behavior, and fallback decision.

- [ ] Define `wa_provider` selection, default WAHA, official Cloud API fallback, and the precise trigger for switching providers. Keep manual fallback configuration explicit.
- [x] Resolve `FAILED` vs `DEAD` terminal status in 03: `FAILED` is the only terminal state after exactly 3 retries; no `DEAD` (03 §4.1). Keep no-duplicate delivery per 01 AC-15.3.
- [x] Define the fallback trigger: only configured Cloud API + WAHA `PROVIDER_UNAVAILABLE`/`WAHA_SESSION_DOWN`/401/503 after 3 attempts + approved template/opt-in; 4xx template/opt-in/rate-limit never triggers it (03 §4.1).
- [ ] Define template handling per provider: WAHA text template vs Cloud API approved template, language, category, opt-in, variables, and provider template ID.
- [x] Define one idempotency key from attendance event + recipient + template so retries and provider changes cannot duplicate a parent notice.
- [ ] Add a Cloud API fallback test to 08 because WA-01..05 currently exercise WAHA only. No fallback is considered complete until provider rejection, opt-in, retry, and dedupe are tested.
- [ ] Record the unofficial WAHA ToS/ban risk and operational owner. Restrict messages to attendance, leave, and approved discipline/document events.

**Acceptance:** 01/02/03/05/08 agree on provider transitions, retry statuses, and template behavior. QA can test both providers without changing domain logic.

**Verify:** Lead/PO approves the decision table; QA maps each transition to WA-01..05 plus the approved fallback test.

---

### COM-02: Implement transactional outbox and provider adapters

**Owner:** BE, DevOps, QA  
**Depends on:** PLAT-02/03/04/07/09, COM-01  
**References:** 01 AC-15.1/15.3/15.5; 02 ADR-011/013; 03 `notifications_outbox`/`wa_templates`; 05 §3.3/§3.6/§6; 08 WA-01/02/04

**Deliverable:** Provider-neutral outbox dispatcher with WAHA default and official Cloud API adapter.

- [ ] Enqueue notifications only after the parent/recipient mapping and `WA_NOTIFICATION` consent rules pass.
- [ ] Persist recipient, template ID/code, payload, provider, attempts, scheduled time, and dedupe key in the approved schema. Minimize and redact payload after retention expiry.
- [x] Implement WAHA delivery over private `WA_GATEWAY_URL` with `X-Api-Key`; never put API key in response, frontend bundle, or logs.
- [x] Implement the official Cloud API adapter using configured API URL, phone number ID, access token, and approved template. Keep secrets server-side.
- [ ] Apply exactly three retries, backoff and terminal state from COM-01; record error class without storing sensitive message contents in logs.
- [ ] Keep provider status and message ID for support diagnostics. Enforce p95 delivery <10 seconds for the WA-01 measurement window.

**Acceptance:** WA-01/02/04 pass; retry after timeout does not duplicate; messages remain queued if WAHA is logged out and resume after re-pair.

**Verify:** Mock/provider test for success, timeout, 401, rate limit, invalid template, logout, retry exhaustion, and fallback activation.

---

### COM-03: Implement signed, idempotent WhatsApp webhooks

**Owner:** BE, DevOps, QA  
**Depends on:** PLAT-02/03/08, COM-01/02  
**References:** 02 ADR-013; 03 §4.1/§4.2 and `webhook_events`; 05 §3.6/§3.7; 08 WA-05

**Deliverable:** `/api/v1/webhooks/wa` handler for WAHA and Cloud API events.

- [x] Read raw request bytes, verify `X-Webhook-Hmac-Algorithm: sha512` and `X-Webhook-Hmac` using the provider-specific secret, then parse JSON.
- [x] Reject invalid/missing signatures with 401 before persistence or processing.
- [x] Store `(provider,event_id)` under unique constraint; return a safe duplicate response for at-least-once delivery.
- [ ] Process message acknowledgements/session status idempotently; keep webhook event status and errors for retention window.
- [ ] Rate-limit and size-limit webhook bodies; never log raw payloads containing numbers, tokens, or message content.
- [x] Add provider-specific signature tests. If Cloud API uses a different signature contract, document and test it separately instead of reusing WAHA headers.

**Acceptance:** WA-05 passes for invalid signature and duplicate event; a valid event processes once.

**Verify:** Exact raw-body signature, altered whitespace/body, missing header, duplicate ID, same ID across two providers, malformed JSON, oversized request.

---

### COM-04: Implement one-use Magic Link exchange and scoped parent session

**Owner:** BE, FE, QA  
**Depends on:** PLAT-03/04/07, COM-01/02, SPEC-05  
**References:** 01 AC-15.2/15.4/20.3; 03 `magic_link_tokens`/`student_guardians`/`users`; 08 WA-01/03/PRIV; 10 O1-O4; 11 F-27

**Deliverable:** One-use 24-hour token exchange into an expiring server session scoped to one child.

- [x] Generate a cryptographically random token; store only its hash, parent `user_id`, one `student_id`, purpose, expiry, and used time.
- [x] Consume a valid token atomically once. Establish a server-side session bound to that parent, child, purpose, and original expiry; do not create a durable password login.
- [x] Enforce authorization from the token/session on every O1-O4 request. Never accept a client-supplied child ID as authority.
- [x] Expired, used, malformed, revoked, or cross-child requests return a generic invalid state without name, class, photo, or guardian data.
- [ ] Provide a safe re-issue path through the school's existing notification flow; do not re-enable a consumed URL.
- [ ] Rate-limit token exchange and avoid storing token values in referrer, analytics, logs, service-worker cache, or pre-cache manifest.

**Acceptance:** WA-03 second use is rejected; WA-01 token lifetime is 24 hours; one token can access only its child and only allowed actions.

**Verify:** Valid exchange, replay, expiry, wrong child, wrong purpose, revoked session, CSRF/session fixation, and invalid-page PII scan.

---

### COM-05: Implement parent portal and consent/DSR actions

**Owner:** BE, FE, UI/UX, QA, PO  
**Depends on:** COM-04, PLAT-07, ACAD-06, SPEC-05  
**References:** US-15 AC-15.2/15.4; US-20 AC-20.1–20.3; 03 `consents`/`leave_requests`; 08 PRIV-01..03/WA-03; 10 O1-O4; 11 F-09/F-26/F-27

**Deliverable:** Browser-only O1-O4 portal for one child per scoped session.

- [ ] O1 shows only attendance proof, timestamps, and photo allowed by retention/consent; no sibling/other-child navigation.
- [ ] O2 submits leave through the same validated request path as student S3. Parent session derives `student_id`; client cannot change it.
- [ ] O3 handles invalid/expired/revoked links with generic copy and school re-issue instructions, without child details.
- [ ] O4 shows and updates only consent types permitted by the active parent-scoped session; enforce audit and PLAT-07 cascade behavior.
- [ ] Add DSR export/delete request recording per 03 §2/§6 and 13 D-01: `EXPORT` audited, child-scoped, no SLA; `DELETE` recorded only, no deletion until legal sign-off.
- [ ] Keep portal in the browser without an install prompt. Do not cache portal HTML, API data, attachments, photos, token, or child identity.

**Acceptance:** PRIV-01/02/03 and WA-03 pass; parent can submit a request and manage consent only for the linked child.

**Verify:** O1-O4 valid/invalid/expired session, consent grant/revoke, leave submit, DSR submission, token re-use, and cross-child access attempt.

---

### COM-06: Implement T10 notification management and audit views

**Owner:** BE, FE, UI/UX, QA  
**Depends on:** COM-01/02/03, PLAT-04/09, SPEC-01  
**References:** 03 §2.1/`wa_templates`/`notifications_outbox`; 08 WA-02/04/05; 10 T10; 11 F-30/F-31

**Deliverable:** Operator-only T10 Notifikasi tab for template configuration and outbox recovery.

- [ ] Show the Notifikasi tab only to `notification.manage` (`operator_tu`). Other T10 roles see only the authorized operational summary.
- [x] Provide template list/editor, `is_active`, provider-specific template metadata, outbox status filters, error inspection, and retry action.
- [ ] Validate template variables before save; do not expose secrets or raw webhook payloads.
- [x] Retry only eligible `FAILED` states according to COM-01; keep dedupe key stable.
- [ ] Record template changes, retry actor/time, and result in audit. Add a test proving an unprivileged user cannot access read or write operations.

**Acceptance:** WA-02/04/05 and SEC-02 pass; no T10 tab or endpoint bypasses `notification.manage`.

**Verify:** operator save/retry, view-only role, super-admin, invalid variables, failed retry, dedupe after retry, and audit inspection.

---

### COM-07: Implement installable PWA shell and update lifecycle

**Owner:** FE, UI/UX, DevOps, QA  
**Depends on:** PLAT-01/02, SPEC-02, PLAT-04  
**References:** 01 NFR-13; 02 ADR-014; 04 §11; 05 §3.4; 08 PWA-01..04; 10 §3.9; 11 F-33

**Deliverable:** Installable staff/student shell with secure caching and user-controlled updates.

- [ ] Align route prefix and service-worker scope with SPEC-02. Staff/student app and parent portal are under approved app routing; kiosk uses a separate entry/service worker; API and public verification are excluded.
- [ ] Create manifest (`/app` scope/start per 04 after route reconciliation), self-host icons/fonts/assets, and install affordance: profile menu after login; dashboard card after two sessions; no login popup; dismissal 30 days.
- [ ] Cache only versioned static assets and the generic offline page. Navigation is network-first; API, Inertia JSON, HTML with props/CSRF, photos, QR, tokens, and attachments are never cached.
- [ ] Disable write actions when offline; never queue teacher attendance or parent requests locally. Keep only volatile in-memory edits while the page remains open, then discard on reload.
- [ ] Implement service-worker `waiting` update banner, user-triggered reload, dirty-form guard, cache-version cleanup, and rollback-safe behavior.
- [ ] On logout, clear runtime data caches and prevent a previous user from seeing stale content. Keep kiosk IndexedDB separate and inaccessible to the app SW.
- [ ] Provide iOS Add-to-Home-Screen help; do not promise web push/background sync.

**Acceptance:** PWA-01..04 pass; cache inspection finds no API/user/attendance/biometric payloads; updates do not interrupt dirty forms.

**Verify:** Chrome Android install/dismiss/reinstall, standalone, offline generic shell, stale version update, dirty form, logout/user switch, iOS Safari help, service-worker cache inspection.

---

### COM-08: Implement transactional parent notification triggers

**Owner:** BE, QA, PO  
**Depends on:** ACAD-02/06/08, ENG-02/05, PLAT-07, COM-02/04/05  
**References:** 01 AC-15.1–15.5/AC-19.3/AC-20.2; 03 outbox/consents; 08 WA-01..05/PRIV-02; 11 F-26/F-27/F-31

**Deliverable:** Exactly-once domain notification intent for attendance, leave, corrections, and approved discipline/document events.

- [ ] Trigger the approved template after committed IN attendance, leave decision, status correction, or approved SP/document action. Never send before transaction commit.
- [ ] Check active `WA_NOTIFICATION` consent and recipient mapping at enqueue time; suppress/cancel pending work after revoke per PLAT-07.
- [x] Use a stable dedupe key per event, child, recipient, and template. Retries must not create duplicates.
- [ ] Enqueue Magic Link only when the parent/guardian relationship authorizes the child; token/session must follow COM-04.
- [ ] Keep p95 delivery target <10 seconds for the WA-01 measurement and report provider latency separately from queue delay.

**Acceptance:** WA-01/02/03/04/05 pass; no notification after WA consent revoke; corrections notify only when status changes.

**Verify:** Gate IN, duplicate event, leave approve/reject, correction, consent revoke with queued message, and provider retry/fallback tests.

---

### COM-09: Complete provider, PWA, and parent-portal regression

**Owner:** QA, FE, BE, DevOps, UI/UX  
**Depends on:** COM-01..COM-08  
**References:** 08 §3/§4; 09 §2–§4; 10 O1-O4/T10/§3.9; 11 F-27/F-31/F-33

**Deliverable:** Release evidence for WAHA, official fallback, Magic Link, consent, PWA, and T10 permissions.

- [ ] Run WA-01..05 and the new approved official Cloud API fallback test from SPEC-06.
- [ ] Run PWA-01..04 and cache inspection; verify staff/student install scope and parent browser-only behavior.
- [ ] Run PRIV-01..03 plus DSR, consent revocation, and token/session expiry tests.
- [ ] Run SEC-02 route-level checks for T10 and O1-O4, and verify invalid screens reveal no child data.
- [ ] Update 06 SOP and 05 deployment procedures for WAHA pairing/re-pair, template approval for Cloud API only, provider health, and PWA installation.
- [ ] Keep all 08 status boxes open until the release build produces passing evidence.

**Acceptance:** No open Critical/High privacy or delivery defect; all applicable WA/PWA/PRIV/security IDs pass on the release candidate.

**Verify:** Run the full suites and archive message delivery, webhook, cache inspection, role matrix, and parent-session evidence.

---

## Engagement/PWA Completion Gate

- [ ] WAHA remains private and default; Cloud API fallback has its own approved test and opt-in/template behavior.
- [ ] Outbox retry, terminal status, dedupe, webhook signature, and audit contracts match 03/08.
- [ ] Magic Link is one-use/24-hour and establishes only an expiring child-scoped session.
- [ ] Consent, DSR, leave submission, and notifications follow the approved privacy model.
- [ ] PWA installs only for staff/students, caches shell only, and has no offline write/data queue.
- [ ] T10 Notifikasi is gated by `notification.manage`; T10 summary hides enrollment data without its permission.
