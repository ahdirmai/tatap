# Discipline, Documents, and Reports Implementation Plan

> **For agentic workers:** Read `00_MASTER_ROADMAP.md` and the dependent platform/academic task lists. This work consumes the canonical attendance and violation records; do not build a parallel discipline counter or claim legal TTE.

**Goal:** Deliver early warning, violation points, SP 1-3 letters, internal document verification, e-Rapor export, and the executive attendance dashboard.

**Architecture:** Laravel owns report queries, ledger rules, permissions, audit, PDF generation, and export jobs. React screens P1/P2/B1/W2/T8 show only data authorized by 03 §2.1 and 11. Documents use internal verification codes; they are not legally certified electronic signatures.

**Tech Stack:** Inherit `00_MASTER_ROADMAP.md` §Global Constraints. PDF uses the approved `dompdf` choice in 02 ADR-011. Export format and report columns follow 01/08.

**Spec:** 01 US-05/US-06/US-08/US-13/US-18; 02 ADR-011/012; 03 `violations`, `warning_letters`, `document_requests`, `attendance_days`, `lesson_attendances`, §4.2/§6; 06 §2; 08 DOC-01/EXPORT-01/PERF-05/BOLOS-01/02; 09 §2–§4; 10 P1/P2/B1/W2/T8; 11 F-20/F-21/F-22/F-23/F-28/F-29.

## Global Constraints

- Inherit all constraints from 00. `violations` is the point ledger; `student_profiles.discipline_points` is a cache, not a directly editable source of truth.
- SP thresholds/point rules must come from an approved PO rule table or a documented setting. Do not invent point values, escalation periods, or appeal behavior.
- `document_requests` and `warning_letters` remain distinct record types. Verification codes share one public namespace as decided in PLAT-00.
- Public verification reveals only authenticity/status, never student PII, parent details, attachment paths, or attendance history.
- P2 can approve documents with `document.decide`; W1 owns leave approval with `leave.approve`. A P2 leave view, if present, is read-only and requires `leave.view`.
- Export jobs are asynchronous when required by 01/03. They must be permission-checked both at creation and at download.
- Do not claim a dashboard value is real-time if the underlying state is finalized only by the 15:30 close-day job. Follow ACAD-01's approved alpha semantics and AC-05.3 cache limit.

## Review Focus

- A point change, void, or SP issuance must retain the source violation and produce an audit trail; never edit a counter directly.
- Public QR verification must not disclose names or records, including guessed, expired, or colliding verification codes.
- An export requested by a user who loses permission before download must not be served.
- Dashboard cache invalidation must reflect attendance/session changes within the approved 60-second window and must not slow kiosk writes.
- e-Rapor export must match the specified Sakit/Izin/Alpha columns and preserve semester/rombel filters for 2,500 rows.

---

## Tasks

### ENG-01: Resolve rule thresholds and reporting contracts

**Owner:** PO/Lead, BE, QA  
**Depends on:** PLAT-00, ACAD-01  
**References:** 01 US-05/08/13/18; 03 `violation_types`/`violations`/`warning_letters`; 08 §3/§4; 09 §4

**Deliverable:** Approved discipline thresholds, report column specification, public verification contract, and missing QA test IDs.

- [ ] Define how late/alpha/bolos produce `violations`, which values are points, how voiding works, and how cached `discipline_points` is recalculated.
- [ ] Define early warning as two consecutive finalized `ALPHA` days from 01 AC-08.1; define behavior before the 15:30 close-day finalization.
- [ ] Define SP1/SP2/SP3 point thresholds, approver, duplicate-prevention rule, and which actions require `sp.issue`. Do not infer values from the prototype.
- [ ] Define the e-Rapor workbook columns and template version. Include year, semester, rombel, and Sakit/Izin/Alpha mapping from 01 AC-18.1.
- [ ] Define one global verification-code namespace for document requests and warning letters as required by PLAT-00.
- [ ] Add 08 tests for early warning, violation/void/SP, executive dashboard freshness, and public verification privacy before implementation.

**Acceptance:** PO/Lead approve the rule table and export-column contract; 08 has a test ID for each in-scope feature.

**Verify:** Cross-check approved thresholds against 01/03/08 and test fixture expectations; no code uses undocumented constants.

---

### ENG-02: Implement violation ledger and point projection

**Owner:** BE, QA  
**Depends on:** PLAT-03/04/07, ACAD-02/05/07/08, ENG-01  
**References:** US-13 AC-13.1/13.3; 03 `violation_types`, `violations`; 08 BOLOS-01/02 and new discipline tests; 10 B1; 11 F-22

**Deliverable:** Append-only violation records with authorized voiding and a derived point balance.

- [x] Create violation rows only from approved rules and retain `student_id`, source event/session, point value, occurrence, recorded actor, and note.
- [x] Never let UI directly edit the point total. Recalculate or safely maintain `student_profiles.discipline_points` from the ledger in the same transaction/job contract.
- [ ] Allow `guru_bk` to manage violations and issue points; expose read-only views only to roles with `violation.view`.
- [ ] Void a violation only with reason, actor, timestamp, before/after audit, and idempotent retry behavior.
- [ ] Ensure late/bolos source events cannot create duplicate point entries on replays or schedule retries.

**Acceptance:** US-13 AC-13.1/13.3 pass; balance equals the sum of non-voided ledger rows after creation, retry, and void.

**Verify:** Duplicate source event, threshold boundary, void with/without reason, unauthorized void, rebuild/reconcile cached point totals.

---

### ENG-03: Implement early warning and evidence timeline

**Owner:** BE, FE, QA  
**Depends on:** ACAD-05/09, ENG-01/02, PLAT-09  
**References:** US-08 AC-08.1; US-10 AC-10.2; 03 `attendance_days`/`violations`; 08 BOLOS-01/02 plus new early-warning test; 10 W2/B1; 11 F-18/F-20/F-28

**Deliverable:** Early-warning query, notification enqueue, and role-scoped student evidence timeline.

- [ ] Identify two consecutive finalized `ALPHA` dates per student; ignore holidays and approved leave according to ACAD-01.
- [ ] Queue one warning per student/rule/date range using an idempotency key. A repeat job must not create duplicate warning rows or notifications.
- [ ] Show the evidence timeline from gate, JP, Gate Pass, leave, and violations. Distinguish pending/provisional from final.
- [ ] Gate W2 with `earlywarning.view`; gate B1 follow-up with `bolos.followup`/`violation.view`; apply class/student row scope.
- [ ] Keep notification failure visible to the authorized operator without changing the finalized attendance state.

**Acceptance:** US-08 AC-08.1 and BOLOS tests pass. Students with approved leave, an active pass, or non-final provisional attendance are not falsely flagged.

**Verify:** Two consecutive alpha, one alpha only, holiday between days, approved leave, provisional event, duplicate scheduler run, outbox retry, and role scope.

---

### ENG-04: Generate and verify SP 1-3 warning letters

**Owner:** BE, FE, UI/UX, QA  
**Depends on:** ENG-01/02, PLAT-03/04/07  
**References:** US-13 AC-13.2; 02 ADR-011; 03 `warning_letters`; 08 DOC-01 plus new SP test; 10 B1; 11 F-22/F-23

**Deliverable:** SP recommendation and PDF generation with internal verification code.

- [ ] Calculate the recommended SP level from the approved threshold contract. Require explicit `sp.issue` action to issue a letter.
- [ ] Generate PDF with school identity, level, issue time, evidence references, issuer, and code. Do not call it TTE or certified signature.
- [ ] Store the PDF path and unique verification code; enforce the global code namespace from ENG-01/PLAT-00.
- [ ] Make issue retry idempotent and prevent duplicate letters for the same confirmed escalation unless policy explicitly allows a reissue.
- [ ] Public verification returns valid/invalid/revoked status only, with no student name, class, violation detail, or private file URL.
- [ ] Voiding/reissuing a letter records reason and audit; retain old artifacts per approved retention policy.

**Acceptance:** US-13 AC-13.2 passes; code resolves to the correct document without exposing PII; no legal TTE language appears.

**Verify:** Generate each SP level; verify valid, unknown, expired/revoked, and code-collision cases; run PDF visual check and privacy scan.

---

### ENG-05: Implement document request and approval workflow

**Owner:** BE, FE, UI/UX, QA  
**Depends on:** PLAT-03/04/07, ENG-01  
**References:** US-06 AC-06.1–06.3; 02 ADR-011; 03 `document_requests`, `/documents`, `/verify/{code}`; 08 DOC-01; 10 P2/T4; 11 F-23

**Deliverable:** Request, approve/reject, PDF issuance, and public internal-verification page.

- [ ] Allow `document.request` roles to create a request with type, title, payload, and subject user. Validate the role and scope.
- [ ] Show pending requests to the authorized approver. P2 document actions use `document.decide`; leave approval remains in W1 under `leave.approve`.
- [ ] Notify the approver on request creation; record decision actor/time/note and audit.
- [ ] Generate a PDF with unique verification code after approval. Display “verified internally”; never claim legal TTE.
- [ ] Make `/verify/{code}` return only authenticity/status and necessary document class, with rate limiting and no PII.
- [ ] Gate T4 document-request history by `document.view`; do not invent a `document_templates` table. Built-in document templates remain application assets unless PLAT-00 approves another contract.

**Acceptance:** AC-06.1–06.3 and DOC-01 pass; unauthorized roles cannot request/approve outside their permission; public verification leaks no student data.

**Verify:** Request, approve, reject with/without note, duplicate decision, PDF generation failure/retry, unknown code, and public PII scan.

---

### ENG-06: Implement e-Rapor export job and download history

**Owner:** BE, FE, QA  
**Depends on:** PLAT-03/04, ACAD-05/06, ENG-01  
**References:** US-08 AC-08.2; US-18 AC-18.1/18.2; 03 `/reports/attendance/export`; 08 PERF-05/EXPORT-01; 10 T8/W2; 11 F-20/F-21

**Deliverable:** Semester/class filters, preview, export job, validated workbook, and permission-checked download.

- [x] Filter by academic year, semester, and optional rombel. Map status values to the approved e-Rapor template columns for Sakit/Izin/Alpha.
- [ ] Validate workbook headers, date/semester boundaries, student identity, and empty-cell behavior against the approved template.
- [ ] Export 2,500 rows within 30 seconds; enqueue work when more than one rombel is requested as 01 AC-18.2 specifies.
- [ ] Keep job progress/result and download authorization from PLAT-00 route/schema decisions; do not store public download URLs.
- [ ] Preserve the filter/period used for each export; recheck `report.export` when downloading.

**Acceptance:** PERF-05 and EXPORT-01 pass with zero unexpected empty columns and 2,500-row output within target.

**Verify:** Single rombel, multiple rombel async, no data, large data, permission revoked before download, and template column comparison.

---

### ENG-07: Implement executive attendance dashboard

**Owner:** BE, FE, UI/UX, QA  
**Depends on:** ACAD-02/04/05/09, PLAT-09, ENG-01  
**References:** US-05 AC-05.1–05.3; 03 attendance aggregates; 08 missing dashboard test; 10 P1; 11 F-29

**Deliverable:** P1 executive dashboard with bounded cache and role-scoped drill-down.

- [ ] Show present/late/alpha by grade, attendance rates, gate activity, and teachers with unopened sessions/journals, following the approved final/provisional semantics.
- [ ] Cache aggregates no longer than 60 seconds and invalidate/update after attendance, leave, session, correction, and close-day changes.
- [x] Keep dashboard computation off the kiosk verification path; enforce `dashboard.executive`.
- [ ] Do not display Alpha as final before the close-day rule unless ACAD-01 changes the contract.
- [ ] Add dashboard freshness/accuracy test ID to 08; validate each aggregate against source rows.

**Acceptance:** AC-05.1–05.3 pass, all aggregates reconcile, stale data stays within 60 seconds, and kiosk latency does not regress.

**Verify:** Compare dashboard values to SQL source queries before/after each state transition and test cache expiry/invalidation.

---

### ENG-08: Complete screen, permission, and output regression

**Owner:** FE, UI/UX, QA, BE  
**Depends on:** ENG-02..ENG-07, SPEC-01/06  
**References:** 03 §2.1/§4; 04 §4/§6; 08 §3/§4; 10 P1/P2/B1/W2/T8; 11 F-20..F-23/F-28/F-29

**Deliverable:** Verified discipline/report/document surfaces with no missing role route or output test.

- [ ] Verify P1, P2, B1, W2, and T8 screen states: loading, empty, error, permission denied, stale data, and retry.
- [ ] Verify `violation.view`, `violation.manage`, `sp.issue`, `earlywarning.view`, `report.export`, `document.request`, `document.decide`, and `document.view` on both API and screen routes.
- [ ] Verify UI uses ledger data, not an editable counter; P2 document actions and W1 leave approval remain separate.
- [ ] Add test IDs for F-20, F-22, F-28, and F-29 where 08 lacks direct coverage.
- [ ] Verify A4 PDF, 80 mm gate-pass slip, CR80 card, and export printing only in the relevant task's test fixture; do not create an unlisted template.

**Acceptance:** Every screen action has a canonical permission and one runnable QA scenario; no Critical/High defect remains in the surfaces.

**Verify:** Full route-permission matrix, Playwright flows, PDF/export snapshot comparison, and 08 test registry check.

---

## Discipline/Reports Completion Gate

- [ ] ENG-01 thresholds, column templates, and missing tests are approved.
- [x] Violations remain an append-only ledger; point cache reconciles to active ledger rows.
- [ ] Early warning, SP letters, documents, and public verification pass their privacy and audit checks.
- [ ] e-Rapor output passes PERF-05 and EXPORT-01.
- [ ] P1 values reconcile within the 60-second cache limit without delaying kiosk.
- [ ] All surface and permission tests are in 08 and pass before GA.
