# Academic Attendance and Operations Implementation Plan

> **For agentic workers:** Read `00_MASTER_ROADMAP.md`; do not start dependent tasks until PLAT-00, PLAT-03/04, and BIO event contracts are accepted. Preserve the canonical status machine and keep every correction auditable.

**Goal:** Implement gate/day attendance, JP sessions and attendance, bolos detection, leave approvals, Gate Pass, academic calendar, inval, and attendance correction workflows.

**Architecture:** Laravel owns the attendance state machine and writes `gate_events`, `attendance_days`, `teaching_sessions`, `lesson_attendances`, `leave_requests`, and `gate_passes`. React screens invoke authorized endpoints; the kiosk provides events but does not decide academic status offline.

**Tech Stack:** Inherit `00_MASTER_ROADMAP.md` §Global Constraints. Domain schema and endpoints are in 03 §2–§4; screen IDs are in 10; canonical permissions are 03 §2.1.

**Spec:** 01 US-07/US-09/US-10/US-12/US-16/US-17/US-19; 02 §0/§3/ADR-006/012; 03 §2/§3/§4.2/§4.5–4.6; 06 §1/§2/§3.2/§3.5; 08 BOLOS/SESSION/INVAL/CAL/LEAVE/CORR; 09 §2–§4; 10 K9/G1-G3/W1/M1-M3/T6-T7; 11 F-04/F-05/F-12/F-13/F-14/F-16-F-19/F-25/F-26.

## Global Constraints

- Inherit all constraints from 00. Store event times as `timestamptz`; derive attendance date in school timezone `Asia/Jakarta`.
- `gate_events` is the raw event record. `attendance_days` is the daily projection. `lesson_attendances` is the per-session record. Corrections never delete the original event.
- Gate entry/out re-entry is idempotent by `client_event_id`; one daily row per user/date. Departure status does not overwrite the entry/day status.
- Teacher JP attendance is network-only. Offline disables save/submit; do not write attendance to localStorage, IndexedDB, or another client store.
- Bolos requires gate IN plus no JP attendance plus no approved leave/active Gate Pass for the relevant interval. Never mark a student bolos when an exception is active.
- Gate Pass tokens are random 32-byte values stored as hashes; validate time window, direction/checkpoint, use count, return status, and expiry on the server.
- Corrections require reason, actor, before/after, timestamp, and audit. Use canonical permissions from 03 §2.1 and row scope from 11 §3.
- GPS self-attendance F-25 is optional and excluded from v1.0 GA by 09 §3. Keep it in the post-GA list unless the PO changes scope.

## Review Focus

- Duplicate/replayed scans and re-entry must not create duplicate day rows or overwrite the first event.
- Leave approval across multiple days must update all corresponding JP records atomically or leave no partial state.
- Concurrent session opening, teacher substitution, and roster changes must preserve one session per schedule/date and retain the original teacher.
- Active/expired/returned Gate Pass states must suppress or enable bolos exactly at the defined time boundary.
- Correction permissions for same day, days 1-7, and >7 days are a blocking contract until PLAT-00 resolves the gap.

---

## Tasks

### ACAD-01: Resolve attendance transition and correction-window semantics

**Owner:** Lead/PO, BE, QA  
**Depends on:** PLAT-00  
**References:** 01 §5/US-07/09/10/19; 02 §3/ADR-012; 03 §3; 08 CORR-01/02/BOLOS-01/02

**Deliverable:** Approved transition table for day, departure, JP, leave, Gate Pass, correction, and offline provisional states.

- [ ] Define entry, re-entry, late, leave, early departure, provisional, rejected, and bolos transitions using 02/03 states. Keep `departure_status` separate from `day_status`.
- [ ] Resolve correction rights for same-day, days 1-7, and >7 days. 01 AC-19.1 gives same-day and >7-day rules but does not define days 1-7; no correction code starts until PO approves.
- [ ] Define US-07 AC-07.3 undo as a new audited correction, never deletion of the original decision.
- [ ] Define when `ALPHA` becomes visible. 03 schedules a 15:30 close-day job, while US-05 calls alpha real-time. Dashboard must not claim final alpha before the close rule unless PO changes the state machine.
- [ ] Define transaction ordering for a scan concurrent with leave approval, Gate Pass issue/return, session attendance, or correction.

**Acceptance:** 02, 03, 08, and 10 describe the same transitions and permission windows. QA has boundary tests for every transition and rejection.

**Verify:** Lead/PO sign-off plus state-transition table review; no dependent attendance task starts with a conflict open.

---

### ACAD-02: Implement gate events and daily attendance projections

**Owner:** BE, QA  
**Depends on:** PLAT-03/04/08/09, BIO-04/05, ACAD-01  
**References:** 01 US-11/US-19; 02 ADR-004/006/012; 03 `gate_events`, `attendance_days`, §3/§4.3/4.5; 08 OFFLINE-01..03/CORR-01

**Deliverable:** Laravel state transitions for accepted gate events and daily attendance.

- [x] Validate accepted event direction, school-local date, time window, device identity, idempotency key, and current user status.
- [x] Write `gate_events` as the immutable event source; update `attendance_days` in a transaction using the approved transition table.
- [x] Keep re-entry, retry, IN/OUT direction, late time, and early departure semantics consistent with 02/03.
- [x] Do not create a final attendance row for `NO_MATCH`, `AMBIGUOUS`, `SPOOF_SUSPECT`, invalid device, or unresolved provisional event.
- [x] Ensure repeated `client_event_id` returns the original result and makes no second attendance mutation.
- [x] Define and test how rejected face outcomes are audited given the current `gate_events.user_id NOT NULL` schema. Follow PLAT-00, do not insert a fake student ID.

**Acceptance:** OFFLINE-01..03 and CORR-01 pass; retries and re-entry preserve one daily projection and all raw events.

**Verify:** Duplicate scan, OUT before IN, IN re-entry, late boundary, school-local midnight boundary, stale timestamp, and transaction rollback.

---

### ACAD-03: Implement calendar and daily schedule overrides

**Owner:** BE, FE, UI/UX, QA  
**Depends on:** PLAT-03/04, ACAD-01  
**References:** US-16 AC-16.1–16.3; 03 `academic_calendar`; 08 CAL-01; 10 T6; 11 F-04

**Deliverable:** T6 calendar editor and server date resolver.

- [x] Create/edit date overrides for `SCHOOL_DAY`, `HOLIDAY`, `EVENT`, and `EXAM`; use gate open, late-after, dismissal, and note fields from 03.
- [x] Preserve the weekly `subject_schedules` roster; do not rewrite roster rows for a single-date override.
- [x] Holiday disables automatic late/alpha evaluation. Upsert changes affect that date only and are not retroactive to already finalized days.
- [x] Show conflicts with active roster and a preview before applying date ranges.
- [x] Gate editing on `calendar.manage`; use `calendar.view` for read-only access. Reconcile visibility for student/parent roles in PLAT-00.

**Acceptance:** CAL-01 covers holiday, short Friday, Ramadan, and non-retroactive updates.

**Verify:** Save one date and a range, view before/after, update a date with existing attendance, and test read-only/denied roles.

---

### ACAD-04: Implement JP session open/close and teacher journal

**Owner:** BE, FE, UI/UX, QA  
**Depends on:** PLAT-03/04, DATA-05/07, BIO-06, ACAD-01  
**References:** US-09 AC-09.1/09.2; US-17 AC-17.2; 03 `subject_schedules`, `teaching_sessions`; 08 SESSION-01/INVAL-01; 10 M1/M3/T7; 11 F-05/F-16

**Deliverable:** M1/M3 session flow that validates roster and inval, preserves the original teacher, and records the journal.

- [ ] Implement `POST /teacher/sessions/open` with schedule, session date, authenticated teacher, and approved verification contract. PLAT-00 must resolve face check-in because the current endpoint does not carry a face crop and kiosk auth is device-only.
- [x] Validate teacher assignment, active semester, calendar day, inval assignment, and one session per `(schedule_id, session_date)`.
- [x] If an inval is active, permit the substitute to open the session while retaining the original teacher and substitute identity in audit/session data.
- [x] Implement close with required 10-1000-character journal and server-side authorization.
- [x] Use a transaction/unique constraint so concurrent open requests create exactly one session.
- [ ] Make session attendance and journal network-only; disable save/submit offline and do not persist a local draft.

**Acceptance:** SESSION-01 rejects duplicate open; INVAL-01 allows the substitute and preserves the original teacher; session close rejects blank/short/long journal.

**Verify:** Original teacher, substitute, unauthorized teacher, same-time double click, inactive roster, holiday, and offline submission tests.

---

### ACAD-05: Implement JP attendance and bolos evaluation

**Owner:** BE, FE, QA  
**Depends on:** ACAD-02/04, BIO-04/05, PLAT-07  
**References:** US-10 AC-10.1–10.3; 02 ADR-004/012; 03 `lesson_attendances`; 08 BOLOS-01/02; 10 M2/B1; 11 F-17/F-18

**Deliverable:** M2 attendance entry and server cross-check for `BOLOS_JP`.

- [ ] Load roster, gate status, active Gate Pass, and approved leave for the selected session.
- [x] Accept only allowed per-student status values and authorized teacher/session scope.
- [x] On final submit, calculate bolos from gate IN + no present JP attendance + no active Gate Pass + no approved leave, using the ACAD-01 state rules.
- [x] Notify piket/BK through the approved outbox; dedupe by student/session/decision so retries do not duplicate alerts.
- [x] Do not mark students with an active pass or approved leave as bolos.
- [ ] Keep unsaved work only in memory while the current page is open; offline disables submission and reload discards it.

**Acceptance:** BOLOS-01 creates `BOLOS_JP` and notification; BOLOS-02 verifies active pass/leave suppresses bolos. No offline attendance persistence.

**Verify:** Present, absent, sick, approved leave, active/expired pass, duplicate submit, session closed, permission denied, and network-loss cases.

---

### ACAD-06: Implement student/parent leave request and homeroom approval

**Owner:** BE, FE, UI/UX, QA  
**Depends on:** PLAT-03/04/07, COM scoped parent session, ACAD-01/02/05  
**References:** US-07 AC-07.1–07.3; US-15 AC-15.4; 03 `leave_requests`; 08 LEAVE-01; 10 S3/O2/W1; 11 F-19/F-26

**Deliverable:** Request, attachment preview, approve/reject, JP cascade, and audited result.

- [x] Allow `siswa` and token-scoped `orang_tua` to submit Sakit/Izin/Dispensasi with date range and one validated attachment.
- [ ] Allow only `leave.approve` to approve/reject. `leave.view` is read-only; document decisions do not grant leave approval.
- [ ] Show attachment preview before decision; rejection requires a note.
- [x] In one transaction update `attendance_days` and all affected `lesson_attendances` for the approved date range, including dates with open/closed sessions per ACAD-01.
- [x] Record submitter, student, decision, time, note, and audit. Send parent/status notifications only when permitted by consent.
- [ ] Resolve how undo before end-of-day is recorded as a new audited decision rather than deleting the original.

**Acceptance:** LEAVE-01 approves a two-day request and updates all JP attendance in range; rejected/overlapping/unauthorized requests do not change attendance.

**Verify:** Attachment corrupt/oversize, two-day range, overlap, simultaneous approve, reject without note, parent link expiry, and retry.

---

### ACAD-07: Implement Gate Pass issue, validation, expiry, and follow-up

**Owner:** BE, FE, UI/UX, QA  
**Depends on:** PLAT-03/04/08, BIO-05, ACAD-01/02  
**References:** US-12 AC-12.1–12.3; 03 `gate_passes`, `gate_pass_logs`; 08 BOLOS-02; 10 G2/K9; 11 F-12

**Deliverable:** Gate Pass issue/scan/return flow with secure token and expiry handling.

- [x] Generate a random 32-byte token, store only its hash, set `valid_from`/`valid_until`, student, reason, and issuing actor.
- [x] Validate OUT/RETURN checkpoint, token hash, time bounds, usage state, student state, and device authentication. Record each scan in `gate_pass_logs`.
- [x] Returning a student closes the active pass; a second return or expired pass is rejected with a stable result.
- [ ] Schedule an expiry job that marks unreturned passes past `valid_until` as `EXPIRED` and adds them to piket follow-up.
- [x] Gate issue/return/list screens by `gatepass.issue`, `gatepass.validate`, and `gatepass.view` as assigned in 03/11.
- [ ] Add dedicated `GATEPASS-01..03` scenarios to 08: issue/valid, expired, used/return/replay. Do not rely on BOLOS-02 as the only proof.

**Acceptance:** AC-12.1–12.3 pass; only valid checkpoints change pass state; bolos evaluation honors active pass.

**Verify:** Token tamper, before-valid, at-valid, after-valid, duplicate OUT, duplicate RETURN, missing return past expiry, and unauthorized issuer.

---

### ACAD-08: Implement attendance correction and offline conflict review

**Owner:** BE, FE, QA  
**Depends on:** PLAT-04/07, BIO-09/10, ACAD-01/02/05/06  
**References:** US-19 AC-19.1–19.3; 02 ADR-006/012; 03 `attendance_corrections`; 08 CORR-01/02/OFFLINE-03; 10 G3; 11 F-14

**Deliverable:** G3 correction drawer and conflict queue with before/after audit and parent notification.

- [x] Require new status, reason, actor, timestamp, optional attachment, and impact preview for JP and notification changes.
- [ ] Apply the permission window approved in ACAD-01. At minimum, enforce same-day role restrictions and principal-only correction beyond 7 days.
- [x] Preserve original `gate_events` and prior decisions; write a correction record plus audit instead of overwriting history.
- [ ] Route offline `PROVISIONAL`/`CONFLICT` events from BIO-10 through the same review and permission contract.
- [ ] Send a correction notification to the parent when status changes and the appropriate consent is active; dedupe notification retries.

**Acceptance:** CORR-01 records before/after and audit. CORR-02 denies piket correction beyond 7 days. OFFLINE-03 remains provisional until authorized review.

**Verify:** Same-day, 7-day boundary, >7 days, missing reason, wrong role, conflict acceptance/rejection, and notification failure/retry.

---

### ACAD-09: Implement gate monitoring and operational role surfaces

**Owner:** BE, FE, UI/UX, QA  
**Depends on:** PLAT-04/09, BIO-04/10, ACAD-02/07/08, SPEC-01  
**References:** 01 US-11/12; 03 `gate.monitor`; 06 §2; 08 UX-03/SEC-02; 10 G1/G2/G3; 11 F-12/F-13/F-14

**Deliverable:** G1 live feed and G2 pass queue, with route/menu/access rules from the approved permission matrix.

- [x] G1 shows last five gate events, status counts, late list, class/time filters, and delayed-data indicator. It never exposes ambiguous candidate names publicly.
- [x] Allow late reason entry only for authorized roles; enforce the 5-120 character range in API and UI.
- [ ] Make G2 provide pass issue, active pass list, slip print, revoke, and return according to permissions.
- [ ] Make G3 correction/review route discoverable to every permission holder approved in SPEC-01, including required Data Master/teacher menus where applicable.
- [ ] Gate every screen and field server-side; nav visibility follows permission, not hardcoded role-name tables.

**Acceptance:** Route-level RBAC suite proves each permitted role can reach its action and denied roles cannot. Delayed/offline feed states remain explicit.

**Verify:** 10-role route matrix, gate event flow, late reason validation, pass issue/return, empty feed, stale data, and no-name ambiguous cases.

---

### ACAD-10: Implement optional GPS self-attendance after GA

**Owner:** Lead/PO, BE, FE, QA  
**Depends on:** GA release; explicit school opt-in; PLAT-00 permission/API contract  
**References:** 01 AC-14.3; 03 geofence fields; 09 §2/§3; 10 S2; 11 F-25

**Deliverable:** Optional GPS check-in that can be disabled per school and cannot substitute for kiosk attendance.

- [ ] Keep disabled for v1.0 GA. Start only after the release owner approves the post-GA task.
- [ ] Validate HTTPS location permission, accuracy, server-side distance to geofence, mock-location signal, and `gps.attend`/`gps.manage`/`gps.view` permissions.
- [ ] Persist only approved event data; do not retain raw coordinates beyond the documented policy.
- [ ] Add QA IDs for inside/outside radius, low accuracy, permission denial, mock location, school toggle off, and duplicate submission before coding.

**Acceptance:** GPS remains optional and disabled by default; tests pass before enabling it for a school.

**Verify:** Run the approved GPS test suite on supported Chrome Android devices and confirm no GPS event is accepted while disabled.

---

### ACAD-11: Complete academic integration and functional regression

**Owner:** BE, FE, QA, Lead  
**Depends on:** ACAD-01..ACAD-09; BIO-10; DATA tasks  
**References:** 08 §3.4/§3.5/§4; 10 §5; 11 F-04/F-05/F-12/F-14/F-16-F-19

**Deliverable:** Integrated academic attendance release candidate with complete traceability.

- [ ] Update 08 with dedicated Gate Pass, gate monitoring, session-attendance, dashboard/alpha, and permission-screen tests identified by SPEC-06.
- [ ] Run BOLOS-01/02, SESSION-01, INVAL-01, CAL-01, LEAVE-01, CORR-01/02, OFFLINE-03, EXPORT-01, and DOC-01 on one seeded school fixture.
- [ ] Verify all role surfaces in 10 and 11 agree with canonical permissions from 03.
- [ ] Confirm every status change generates the right audit and outbox event without duplicate notifications.
- [ ] Update user manual 06 for any approved operational flow change; do not alter prototype/UI copy without matching 04/10.

**Acceptance:** All listed tests pass on the integrated build; no Critical/High defect remains in the academic state machine.

**Verify:** Run the full feature suite, then a scripted school day covering IN, late, JP, leave, Gate Pass OUT/RETURN, correction, and close-day alpha.

---

## Academic Completion Gate

- [ ] PLAT-00 transition and permission decisions are closed.
- [x] Gate events/day state, JP sessions, leave, Gate Pass, calendar, inval, and corrections pass their functional tests.
- [ ] Offline events remain provisional until server match/review; teacher attendance never persists locally.
- [ ] GPS is kept post-GA unless an approved scope change says otherwise.
- [ ] Route/menu permissions, audit logs, parent notifications, and 08 test IDs are verified.
