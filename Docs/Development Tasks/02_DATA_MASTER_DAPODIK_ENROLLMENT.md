# Data Master, Dapodik, and Enrollment Implementation Plan

> **For agentic workers:** Read `00_MASTER_ROADMAP.md` and close PLAT-00/03 contracts before editing schema or APIs. Use the existing repository's conventions recorded by PLAT-01. No account merge, hard delete, or unsupported reset action is in scope.

**Goal:** Deliver import, promotion, search, Data Health, bulk actions, duplicate review, and consent-gated face enrollment for 2,500 students, 100+ staff, and 60 rombel.

**Architecture:** Laravel owns import jobs, data validation, transactions, audit, permission checks, and face embedding persistence. T3/T4/T5 are the canonical UI surfaces. The Rust service accepts inference requests from the authorized app service; it never writes enrollment rows itself.

**Tech Stack:** Inherit `00_MASTER_ROADMAP.md` §Global Constraints. UI contracts are in 04 §4 and 10 §3.2/§3.2.1; schema and permissions are in 03 §2/§2.1.

**Spec:** 01 US-02/US-03 AC-02.1–02.8 and AC-03.1–03.4; 03 `users`, `user_roles`, `student_profiles`, `student_guardians`, `classrooms`, `subjects`, `subject_schedules`, `academic_years`, `semesters`, `consents`, `face_embeddings`; 04 §4; 08 DM-01..05, PERF-03/04, ACC-02, PRIV-01; 09 §2–§4; 10 T3/T4/T5 and §3.2.1; 11 F-02/F-03/F-09/F-15.

## Global Constraints

- All constraints in 00 apply. Permissions are from 03 §2.1, not inferred from screen role names.
- `identity_number` is unique. Exact duplicates use `skip` or `update`; potential duplicates with distinct identity numbers enter manual review.
- T4 is one workspace with three areas and nine entity groups. T3 is the single import wizard screen launched from T4, not a second copy of the wizard.
- No account merge, FK transfer, permanent delete, or reset-account action. Confirmed potential duplicates may be deactivated with reason and audit only.
- Import is all-or-nothing for accepted rows. A failed commit rolls back the batch; skipped rows are not counted as errors.
- Only `users.full_name` and `users.phone_wa` are safe inline edits with a 10-second undo. Deactivation requires `master.manage`, confirmation, reason, and audit.
- Consent fields are shown only with `consent.manage`/`consent.view`. Enrollment coverage, `face_embeddings`, and model versions are shown only with `enrollment.manage`/`enrollment.view`.
- Enrollment requires active BIOMETRIC consent. Keep `model_version = sface-2021dec` and do not mix dimensions/models.
- The schema in 03 has no explicit import-job, enrollment-review, saved-view, or class-history tables. PLAT-00 decides persistence before code; do not create them implicitly.

## Review Focus

- Partial imports and retry after a failed commit: DATA-03 proves the whole transaction rolls back and the retry does not duplicate rows.
- Exact identity duplicates vs name/guardian similarity: DATA-04 proves identity uniqueness and that manual review does not move relationships.
- Permission leakage through search, URL filters, saved views, table columns, exports, and Data Health: DATA-05/06 prove unauthorized consent/enrollment fields are absent.
- Consent revocation during an enrollment job: DATA-08 proves a stale job cannot create an active embedding after revoke.
- Promotion and attendance history: DATA-07 proves the active classroom changes without deleting prior attendance or losing the old/new assignment audit.

---

## Tasks

### DATA-01: Approve Data Master persistence and API contracts

**Owner:** Lead/PO, BE, FE, QA  
**Depends on:** PLAT-00, PLAT-03  
**References:** 01 AC-02.1–02.8, AC-03.1–03.4; 03 §2/§2.1/§4; 10 §3.2.1

**Deliverable:** Approved schema/API decisions for import jobs, saved views, enrollment review, Data Health, and promotion history.

- [ ] Define whether import job status/error rows use existing job storage or a new approved table; the UI needs job ID, progress, per-row result, retry state, and downloadable errors.
- [ ] Define saved-view storage from 10: local per-user settings, max 10, URL-shareable filters, no new `saved_views` table unless approved. Store only filter definitions, never student rows or secrets.
- [ ] Define how `review` import candidates are stored/queried without a merge table. Exact `identity_number` matches remain `skip`/`update` only.
- [ ] Define Data Health server queries and permission gates. Separate consent/enrollment chips from `master.view` access.
- [ ] Define promotion history: preserve existing attendance rows, record old/new classroom in existing audit JSON, and do not add a class-history table without PO approval.
- [ ] Publish routes/contracts for T3, T4, T5, import progress/results, promotion, duplicate review, and enrollment jobs in 03/10.

**Acceptance:** 03/10 specify inputs, outputs, validation failures, permissions, persistence, retry/idempotency, and user-visible states. No feature task relies on an undocumented table or endpoint.

**Verify:** Lead, BE, FE, and QA sign the contract table; QA maps each contract to DM/PERF/PRIV IDs in 08.

---

### DATA-02: Build Dapodik upload, mapping, and validation

**Owner:** BE, FE, UI/UX, QA  
**Depends on:** PLAT-03/04, DATA-01  
**References:** US-02 AC-02.1/02.2/02.7; 10 T3; 04 §4.4; 08 PERF-03/DM-03

**Deliverable:** The four-step `.xlsx`/`.csv` import wizard with per-row validation and progress.

- [ ] Accept only `.xlsx` and `.csv`; validate size, encoding, content signature, and headers at the server boundary.
- [ ] Provide the approved Dapodik template and mapping UI. Auto-map known headers, show the first 10 rows, and require identity, full name, and required relationship columns before continuing.
- [ ] Validate NISN/NIP/identity number, role, classroom/year, subject schedule, required fields, and relation references before commit.
- [ ] Show blocking errors separately from warnings. Include row, column, source value, cause, and correction hint; preserve original columns in the failed-row export.
- [ ] Validate 50-row pagination in the error table and allow users to retry a corrected file without losing the original import report.
- [ ] Enforce the accepted duplicate policy from DATA-04. Do not silently overwrite a different identity.

**Acceptance:** AC-02.1 passes; invalid values are rejected before writes; import result shows created/updated/skipped/failed counts and downloadable row errors.

**Verify:** DM-03 with 2,500 rows and 50 invalid rows; malformed workbook, invalid encoding, missing required mapping, and unknown classroom cases.

---

### DATA-03: Implement atomic import jobs and idempotent retry

**Owner:** BE, QA, DevOps  
**Depends on:** DATA-01/02, PLAT-02/03  
**References:** US-02 AC-02.2/02.7; 03 jobs/indexes; 04 §4.4; 08 PERF-03/DM-03

**Deliverable:** Background import with visible progress and no partial commit.

- [ ] Stage and validate the complete batch before changing canonical data.
- [ ] Commit accepted rows in one database transaction. Any commit failure rolls back every accepted row in the batch.
- [ ] Use a stable import/job idempotency key so repeated submit or worker retry does not duplicate users, classrooms, schedules, or face enrollment requests.
- [ ] Keep progress and results readable after page navigation. T4 shows the active job banner on return.
- [ ] Count skipped rows separately from failed rows. Preserve the error report for download after completion.
- [ ] Handle worker crash/restart without leaving partial canonical data or a permanently stuck job.

**Acceptance:** 2,500 students import within 5 minutes on the reference device, with no duplicates or partial data. Repeating the same accepted job is idempotent.

**Verify:** PERF-03 and DM-03; kill/restart a worker during staging and during commit; assert database counts and job status before/after retry.

---

### DATA-04: Enforce exact-duplicate policies and manual duplicate review

**Owner:** BE, FE, UI/UX, QA  
**Depends on:** DATA-01/02, PLAT-04, PLAT-07  
**References:** 01 AC-02.1/02.7/02.8; 03 `users.identity_number` unique; 04 §4.8; 08 DM-04; 09 account merge OUT; 10 §3.2.1 H

**Deliverable:** Import duplicate policy and T4 side-by-side review without account merge.

- [ ] Let exact `identity_number` duplicate rows use only `skip` or `update`; enforce the unique constraint in the database and return a row-level result.
- [ ] Flag potential duplicates only when identity numbers differ, using the approved name/phone/guardian signals. Treat similarity as a review candidate, not proof.
- [ ] Compare exactly two records side-by-side. Gate consent and enrollment fields by their dedicated permissions; show no hidden values as masked placeholders.
- [ ] Provide only `Bukan duplikat` and `Nonaktifkan kandidat`. Deactivation requires one record selection, 10–200 character reason, typed `NONAKTIFKAN` confirmation, `master.manage`, session/token revocation, and audit `before`/`after.reason`.
- [ ] Keep source relationships/history on their original records. No master choice, relation transfer, FK migration, merge, or hard delete.
- [ ] Allow `review` import rows to enter the T4 review state; do not convert `review` into a merge action.

**Acceptance:** DM-04 passes; exact identities remain unique; manual review never transfers foreign keys; view-only roles cannot deactivate.

**Verify:** DM-04 with same identity, same name/different identity, guardian/phone similarity, false-positive review, unauthorized reviewer, and confirmed deactivation.

---

### DATA-05: Implement T4 search, entity navigation, Data Health, and URL state

**Owner:** BE, FE, UI/UX, QA  
**Depends on:** PLAT-04, DATA-01/02, SPEC-01/02  
**References:** 01 AC-02.4/02.5/02.8; 03 §2.1; 04 §4.1–4.3/4.6; 08 DM-01/05; 10 §3.2.1 A-D

**Deliverable:** T4 three-area workspace with 9 entity groups, secure filters, and responsive result lists.

- [ ] Implement the nine groups and data sources from 10 §3.2.1: School/Year, Rombel/Students, Teachers/Staff, Subjects/Rooms, Schedules, Calendar link, Violation Types, Documents/WA Templates read-only, Devices. Do not add a room table; `room` is `subject_schedules.room`.
- [ ] Use URL state for entity, query, filters, sort, page, detail, and duplicate-review selection as specified. Unknown parameters are removed with a visible message.
- [ ] Keep pagination server-side at 50/100 rows and virtualize the viewport plus 10-row buffer. Sort/filter/reset-to-page-1 behavior must be deterministic.
- [ ] Support global search over `identity_number`, `full_name`, and `phone_wa`, minimum 2 characters, 250 ms debounce, grouped results, and keyboard navigation.
- [ ] Provide local per-user density and column order; saved views max 10 and share by URL per DATA-01. Do not persist student records or sensitive biometrics in local preferences.
- [ ] Compute Data Health over the full filtered result set, not just the current page. Show potential duplicates, students without rombel, teachers without schedules, enrollment coverage, and missing consent according to 10 definitions.
- [ ] Hide consent chips/filters/columns unless `consent.manage` or `consent.view`; hide enrollment/embedding/model fields unless `enrollment.manage` or `enrollment.view`. `master.view` alone never reveals either.
- [ ] Gate document requests with `document.view`, WA templates/outbox with `notification.manage`, device fields with `device.manage`/`device.view`, audit with `audit.view`, and calendar with `calendar.manage`/`calendar.view`.
- [ ] Add empty-first-import, no-results, loading skeleton, API error with request ID, read-only, stale data, and no-permission states.

**Acceptance:** DM-01 finds a student in <=3 interactions and returns search/filter results within 500 ms on the reference dataset. 2,500 rows do not freeze scrolling, sorting, or filtering. DM-05 keyboard/drawer criteria pass.

**Verify:** DM-01/DM-05, 2,500-row test, unauthorized URL with `consent`/`enrollment` filters, role-by-role column/route checks, and screen-reader/keyboard smoke.

---

### DATA-06: Implement safe inline edit and audited bulk actions

**Owner:** BE, FE, UI/UX, QA  
**Depends on:** DATA-05, PLAT-04/07  
**References:** 01 AC-02.6; 04 §4.1/4.5/4.7; 08 DM-02/05; 10 §3.2.1 E/F

**Deliverable:** Preview-first bulk operations and reversible safe inline edits.

- [ ] Allow inline edit only for `users.full_name` and `users.phone_wa`; Enter saves, Esc cancels, blur does not save. Revert on 409 and focus the conflicting field.
- [ ] Offer an Undo button for safe inline edits for 10 seconds only. Never offer undo for bulk, promotion, or deactivation.
- [ ] Show the bulk bar only when rows are selected; page selection is limited to the active page; shift-select is keyboard accessible.
- [ ] Before bulk actions, show exact row count, preview, permission-sensitive results, and required reason. Execute one atomic transaction where the operation touches canonical data.
- [ ] Implement assign rombel, deactivate, export, and enrollment handoff. Deactivation requires `master.manage`, reason, confirmation, audit, and session/token revocation. Enrollment requires `enrollment.manage` and active consent.
- [ ] Keep rejected/unauthorized rows visible in the preview; do not partially apply a bulk operation.
- [ ] Announce start/progress/success/error using `aria-live`; keep in-flight rows from being selected again.

**Acceptance:** DM-02 assigns 100 students with preview and audit, atomic results, and no unsafe undo. No bulk operation partially changes canonical rows.

**Verify:** DM-02, bulk permission tests for operator vs `master.view`, mixed-validity selection, failure/rollback, and keyboard/aria-live smoke.

---

### DATA-07: Implement class promotion without deleting attendance history

**Owner:** BE, FE, QA, Lead/PO for history semantics  
**Depends on:** DATA-01/02/05, PLAT-03/04, SPEC-03  
**References:** 01 US-02 AC-02.3; 03 `academic_years`, `classrooms`, `student_profiles`, `attendance_days`; 08 DM-02; 10 §3.2.1 I

**Deliverable:** Preview-first promotion from one academic year to the next with preserved attendance and an auditable old/new classroom assignment.

- [ ] Require an active source year and target year. Map every source rombel to exactly one target rombel or explicitly mark it unmapped.
- [ ] Preview the number of rombel mappings, affected students, students without a target, and conflicts. The operator confirms the exact preview before commit.
- [ ] Update `student_profiles.classroom_id` transactionally; preserve `gate_events`, `attendance_days`, `lesson_attendances`, and historical reports.
- [ ] Record old and new classroom IDs plus actor/reason in `audit_logs.before`/`after`; do not add a history table unless PLAT-00 approves one.
- [ ] Make retry idempotent and reject promotion to the same/older academic year. Do not silently promote unmapped students.
- [ ] Run as a job for large cohorts and show progress and final skipped/updated counts.

**Acceptance:** AC-02.3 passes; the 60-rombel example maps and reports 12 unmapped students without deleting prior attendance. Promotion is atomic and auditable.

**Verify:** Promotion dry run, successful commit, unmapped students, duplicate submit, failed transaction rollback, and reports for a prior academic year.

---

### DATA-08: Implement consent-gated batch face enrollment

**Owner:** BE, FE, UI/UX, QA  
**Depends on:** PLAT-03/04/07, BIO-01..BIO-05, DATA-01  
**References:** 01 US-03 AC-03.1–03.4; 03 `consents`/`face_embeddings`; 08 PERF-04/ACC-02/PRIV-01; 10 T5; 11 F-15

**Deliverable:** T5 folder/webcam enrollment job with per-file quality results and a review queue.

- [ ] Offer folder upload and 3-second webcam capture. Validate file type/size and explicit active BIOMETRIC consent before enqueue.
- [ ] Send each image to the internal biometric service; persist 128-d embedding, `model_version`, quality score, sample path, actor, and active state only after validation.
- [ ] Reject/queue blur, no face, multi-face, duplicate-face, low quality, missing consent, and model mismatch with a per-file reason.
- [ ] Ensure a consent revoke that races a job prevents the job from creating an active embedding after revoke.
- [ ] Support retry and re-enrollment without mixing model versions. Do not delete prior history except the retention policy requires it.
- [ ] Gate coverage and embedding details by `enrollment.manage`/`enrollment.view`; do not expose biometric status to `master.view` alone.

**Acceptance:** PERF-04 p95 <=150 ms/photo and the batch completes within the 08 target. ACC-02 rejects or queues all corrupt/duplicate samples. PRIV-01 rejects every row without active consent.

**Verify:** PERF-04, ACC-02, PRIV-01; revoke consent mid-job, wrong model version, duplicate face, multi-face, unreadable file, retry after worker restart.

---

### DATA-09: Complete role-specific review, accessibility, and data-health coverage

**Owner:** FE, UI/UX, QA, BE  
**Depends on:** DATA-04..DATA-08, PLAT-04/07, SPEC-01  
**References:** 03 §2.1; 04 §4.6/4.7/4.8; 08 DM-01..05/A11Y-01; 10 T4; 11 F-03/F-09/F-15

**Deliverable:** T4/T5 permission and interaction behavior verified across the roles that can reach them.

- [ ] Map every T4 entity, field, chip, filter, drawer tab, command, and bulk action to its canonical permission.
- [ ] Provide read-only T4 navigation to all roles granted `master.view`; operator write/import controls use `master.manage`/`master.import` only.
- [ ] Check T4 consent/enrollment/document/device/audit subtabs independently, not only the parent workspace permission.
- [ ] Check no authorized role gains cross-class/student access beyond 11 §3.
- [ ] Complete keyboard order rail → search → filters → table → drawer; trap and restore focus; keep touch target >=48 px; status always includes text/icon, not color alone.
- [ ] Verify all T4 states and that Data Health chips update after import, bulk actions, promotion, consent changes, and deactivation.
- [ ] Update 08 with route-level RBAC and UI-state test IDs from SPEC-06 before release.

**Acceptance:** DM-05, A11Y-01, and the route-level RBAC suite pass. Unauthorized users never see protected fields or actions in data, URLs, exports, command palette, or screen-reader output.

**Verify:** 10-role screen/permission matrix; keyboard-only T4/T5 flow; responsive 1440/1024/760 widths; Data Health recalculation after each mutation.

---

## Data Master Completion Gate

- [ ] DATA-01 contracts approved before schema/API work.
- [ ] Import uses Dapodik `.xlsx`/`.csv`, per-row validation, atomic commit, stable retry, and downloadable errors.
- [ ] T4 has 9 entity groups, three areas, shareable URL state, server pagination, virtualization, and permission-gated data.
- [ ] No merge, hard delete, reset-account, or unauthorized consent/enrollment disclosure exists.
- [ ] Promotion preserves all attendance rows and records old/new assignment.
- [ ] Enrollment cannot bypass active consent and cannot persist an embedding after revoke.
- [ ] PERF-03/04, ACC-02, PRIV-01, DM-01..05, A11Y-01, and route-level RBAC evidence is linked in the release log.
