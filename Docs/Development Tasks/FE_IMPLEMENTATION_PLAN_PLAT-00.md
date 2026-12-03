# TATAP Frontend Implementation Plan (Conditional, PLAT-00)

> **For agentic workers:** This is a conditional planning artifact, not an execution log. Every task is blocked until the hard gate in §1 clears. Use `superpowers:subagent-driven-development` or `superpowers:executing-plans` only after PLAT-01 records real paths/commands and Lead/PO accepts the SPEC-01..06/SPEC-02 contracts. Steps use checkbox syntax only to preserve the task shape; no box is checked by this document.

**Status:** CONDITIONAL — EXECUTION BLOCKED. This document does not close PLAT-00, does not approve a route, and does not claim that any code, screen, test, or command exists or passes.

**Goal:** Deliver the 39 documented screens as React 19 + Inertia 2 + TypeScript 5 + Tailwind CSS 4 frontends, visually and behaviorally compatible with `Docs/Prototype/` where compatible with 01/03/04/09/10/11, with T3/T4/T5 as the first feature slice.

**Architecture:** Inertia pages under the approved `/app/*` surface share one Glossy Bento Swiss component layer. The kiosk is a separate `/kiosk/*` browser entry with device token + HMAC, its own service worker, and its own bounded IndexedDB queue. Parent Magic Link pages are browser-only and outside the installable PWA shell. Laravel remains the authorization and data authority; the client hides unauthorized UI but never enforces permission.

**Tech Stack:** React 19, Inertia 2, TypeScript 5, Vite 7, Tailwind CSS 4, `lucide-react` stroke 1.75, self-hosted Plus Jakarta Sans/Inter. No additional UI framework or state library is assumed until PLAT-01 records the repository's actual conventions.

**Spec:** `Docs/Development Docs/01_PRODUCT_REQUIREMENTS_AND_USER_STORIES.md`, `02_SYSTEM_ARCHITECTURE_AND_ADR.md`, `03_DATABASE_SCHEMA_AND_API_REFERENCE.md`, `04_UI_UX_DESIGN_SYSTEM_GLOSSY_BENTO_SWISS.md`, `09_SCOPE_BOUNDARY_AND_MODULE_MATRIX.md`, `10_UI_UX_SCREEN_SPECIFICATIONS_AND_HANDOFF.md`, `11_FEATURE_ROLE_MATRIX.md`; task lists `Docs/Development Tasks/00_MASTER_ROADMAP.md` and 01–07.

## 1. Hard Execution Gate

Do not create a page, route, component, test fixture, or command in this plan until all rows are satisfied. A row is satisfied only by an explicit artifact, not by verbal assurance.

| Gate | Required evidence | Current state |
| :--- | :--- | :--- |
| PLAT-01 source repository | Repository URL/root, source paths, owner, protected branch, local setup, dependency map, and frontend build/typecheck/lint/test/E2E commands recorded in the repository developer guide. | **Open.** Workspace contains only `Docs/`; no application source tree. |
| PLAT-00 / SPEC-01 permissions | 03 §2.1 reconciled with 10 navigation and 11; every granted capability has a screen/action or an approved permission removal. | **Open.** Blocker table in 10 §7 and roadmap §Specification Contract Gate. |
| SPEC-02 route/API map | Complete accepted map for F-01..F-33, including `/app/*` pages, `/kiosk/*`, `/api/v1/*`, `/verify/*`, jobs, auth, setup, import, enrollment, TOTP, Magic Link, reports, notifications, and optional GPS. | **Open.** Only global prefixes are contract today; every per-screen route in 10 is labeled `proposed (SPEC-02 blocked)`. |
| SPEC-03/04/05/06 dependent contracts | Persistence for import/enrollment/DSR/saved views/Data Health; outbox terminal state; gate rejection; correction window; Magic Link child scope; QA IDs. | **Open.** Unresolved items are listed in §8; this plan does not decide them. |
| Prototype asset/layout inspection | `Docs/Prototype/` files inventoried; screen → prototype mapping recorded; demo-only data/credentials/metrics identified and excluded. | **Open.** Do in Task FE-00 after the repository exists. |

**Command placeholder rule:** `{{FE_INSTALL}}`, `{{FE_DEV}}`, `{{FE_TYPECHECK}}`, `{{FE_LINT}}`, `{{FE_UNIT}}`, `{{FE_E2E}}`, `{{FE_BUILD}}`, `{{FE_FORMAT}}`, `{{FE_TEST_ROOT}}`, and `{{APP_SRC}}` are unresolved tokens. PLAT-01 must replace each with the repository's real command/root in the developer guide. Never invent a substitute. A task cannot be marked executable while a token it needs is unresolved.

## 2. Global Constraints

- **Screens:** exactly 39 — K1–K9, T1–T10, P1–P2, G1–G3, B1, W1–W2, M1–M3, S1–S4, O1–O4, X1. T3 is a wizard opened from T4, not a navigation item or a 40th screen. T4 duplicate review, T4 import, T4 promotion, and the PWA shell are states/sub-routes inside the 39, not new screens.
- **Routes:** only `/app/*`, `/kiosk/*`, `/api/v1/*`, and `/verify/*` are approved prefixes. Per-screen paths and endpoint mappings remain `proposed (SPEC-02 blocked)`. Do not hard-code an endpoint absent from 03 §4.2 until SPEC-02 publishes it.
- **Permissions:** use canonical names and role assignments from 03 §2.1 exactly. Server-side checks are authoritative. Client authorization only hides controls and data; it never substitutes for a 403. Multi-role access is the union of permissions with row-level scope from 11 §3.
- **No demo residue:** production bundles must contain no demo students, seeded PINs, client-generated TOTP, fabricated statistics, role switcher, demo credentials, or placeholder metrics. Empty, loading, error, and permission-denied states are real states, not demo data.
- **Kiosk privacy:** K3/K4 never render NISN. TTS is generic and never speaks name, class, or NISN. K5 `AMBIGUOUS`/`SPOOF_SUSPECT`, K8 offline, and K9 invalid states never reveal a candidate identity. Offline kiosk shows provisional status and queue number only.
- **Offline boundary:** only the kiosk has an IndexedDB event queue (max 500 events, 24-hour TTL, `sync-batch` max 100 events and ≤ 8 MB). Staff, student, parent, and teacher PWA surfaces have **no** offline queue, no cached API/Inertia data, and no cached identities, attendance, photos, QR, or tokens. M2/M3 and all write actions are network-only.
- **GPS:** S2 and `gps.attend`/`gps.manage`/`gps.view` are post-GA and outside v1.0 GA per 09 §3. Do not register a GA route, nav entry, test fixture, or feature flag for GPS.
- **Design:** 04 Glossy Bento Swiss tokens only. No new color, type, spacing, radius, or elevation tokens. Status is always color + label/icon. Motion 120–200 ms, respects `prefers-reduced-motion`.
- **Quality:** `antislop` applies during implementation, not as a later cleanup pass. Also apply `antislop-ui`, `antislop-human`, `antislop-layoutmobile`, and `antislop-copywriting` where their scope matches. WCAG 2.1 AA is verified once the app exists: contrast 4.5:1 normal / 3:1 large, visible 2 px focus ring, logical tab order, 48 px dashboard targets, 64 px kiosk targets, no color-only status.
- **Prototype authority:** `Docs/Prototype/` is a visual/interaction reference only. It is never a source of data, authorization, endpoints, sample credentials, client TOTP, or business logic. Docs win on every conflict.

## 3. Screen Coverage and Task Map

| Surface | IDs | Count | Owning task |
| :--- | :--- | ---: | :--- |
| Kiosk | K1, K2, K3, K4, K5, K6, K7, K8, K9 | 9 | FE-07 |
| Desktop TU / super admin | T1, T2, T3, T4, T5, T6, T7, T8, T9, T10 | 10 | FE-02..FE-06 |
| Desktop principal | P1, P2 | 2 | FE-08 |
| Gate/BP/BK/homeroom | G1, G2, G3, B1, W1, W2 | 6 | FE-08 |
| Mobile teacher | M1, M2, M3 | 3 | FE-09 |
| Mobile student | S1, S2, S3, S4 | 4 | FE-10 (S2 deferred) |
| Parent Magic Link | O1, O2, O3, O4 | 4 | FE-11 |
| Cross-role | X1 | 1 | FE-12 |
| **Total** | | **39** | |

S2 counts toward the documented 39 but is not built or routed in v1.0 GA. Do not replace it with another screen.

## 4. Conditional File Structure

PLAT-01 must map these responsibilities to the repository's actual layout. Until then, no directory is created.

| Responsibility | Symbolic location | Notes |
| :--- | :--- | :--- |
| Inertia app entry and root layout | `{{APP_SRC}}/app` shell | Existing repo structure wins; do not create a parallel convention. |
| Design primitives | `{{APP_SRC}}/components/ui` | Tokens/components from 04; no duplicate design system. |
| Desktop screens | `{{APP_SRC}}/pages/app/*` | One page per screen ID; T3 and T4 sub-routes share the T4 workspace shell. |
| Kiosk entry | `{{APP_SRC}}/kiosk` | Separate bundle and service worker; no Inertia session/CSRF. |
| Parent Magic Link pages | `{{APP_SRC}}/pages/parent/*` | Browser-only; excluded from install prompt. |
| PWA shell | `{{APP_SRC}}/pwa` | Manifest, service worker, install/update/offline UI. |
| Frontend tests | `{{FE_TEST_ROOT}}` | Use PLAT-01's chosen runner(s); do not introduce a second test stack. |

## 5. Task Format

Every task below lists Files, Interfaces, Steps, and Acceptance. Test names are conditional on PLAT-01's runner but assertions are exact. A task is complete only when its named assertions pass in the actual repository and the evidence is recorded; this plan does not certify them.

---

### FE-00: Precondition, prototype inspection, and screen map

**Files:** Read `Docs/Prototype/index.html`, `desktop.html`, `kiosk.html`, `mobile.html`, `parent.html`, `print.html`, `assets/app.css`, `surfaces.css`, `ui.js`, `screens-tu.js`, `screens-ops.js`, `desktop.js`, `kiosk.js`, `mobile.js`, `parent.js`, `print.js`, `data.js`. Record findings in the implementation PR/execution log; do not edit source docs.

**Interfaces:**
- Consumes: PLAT-01 path/command table; accepted SPEC-01/02 contracts.
- Produces: a screen → prototype section → component inventory map for FE-01..FE-12; an exclusion list of demo-only behavior.

- [ ] **Step 1: Confirm the gate.** Verify every §1 row is backed by an artifact. If any is missing, stop; do not scaffold.
- [ ] **Step 2: Inventory prototype surfaces.** Record which file renders each of K1–K9, T1–T10, P1–P2, G1–G3, B1, W1–W2, M1–M3, S1–S4, O1–O4, X1. Flag prototype-only behavior that 01/03/04/09/10 forbid (client TOTP, demo PIN, role switcher, fabricated metrics, mock GPS, NISN on kiosk).
- [ ] **Step 3: Extract visual patterns.** Record the CSS classes/tokens used for bento cards, pill nav, KPI numbers, tables, drawers, badges, kiosk result cards, and print layouts, mapped to 04 tokens. Any prototype token absent from 04 is not adopted.
- [ ] **Step 4: Extract interaction patterns.** Record hover/focus/motion, drawer focus trap, keyboard shortcuts, import progress, kiosk state transitions, and reduced-motion behavior. Note every discrepancy with 04/10 rather than silently following the prototype.
- [ ] **Step 5: Record the map and stop.**

**Acceptance:** 39 IDs accounted for; zero prototype-only artifacts marked for implementation; prototype reference paths documented.

---

### FE-01: Design primitives, app shell, and authorization-aware navigation

**Files:** Conditional `{{APP_SRC}}/components/ui/*`, `{{APP_SRC}}/layouts/*`, `{{APP_SRC}}/lib/permissions.*`; tests under `{{FE_TEST_ROOT}}`.

**Interfaces:**
- Consumes: 04 §2–§3, §7–§9; 10 §2; 03 §2.1 permission union supplied by the server session.
- Produces: `BentoCard`, `KpiNumber`, `PillNav`, `StatusBadge`, `DataTable`, `SideDrawer`, `FormField`, `ConfirmDialog`, `EmptyState`, `ErrorState`, `Skeleton`, and a nav builder that filters by server permissions.

- [ ] **Step 1: Add failing tests** for: navigation renders only union-permitted entries; `master.view` opens T4 read-only and `super_admin` without `master.view` has no Data Master rail; `inval.view` opens T7 read-only; status badges include text/icon, not color alone; focus ring is visible.
- [ ] **Step 2: Run `{{FE_UNIT}}` and confirm failure.**
- [ ] **Step 3: Implement primitives** using only 04 tokens; no new tokens, no second icon set.
- [ ] **Step 4: Implement the shell** with pill nav, role chips from server data, biometric/license status, responsive behavior at 640/1024/1440, and `prefers-reduced-motion`.
- [ ] **Step 5: Run `{{FE_UNIT}}` and `{{FE_TYPECHECK}}`; expect pass.**
- [ ] **Step 6: Commit** with the repository's commit convention.

**Acceptance:** Primitives and nav tests pass; no hard-coded role switcher; unauthorized controls are absent, not merely disabled.

---

### FE-02: T1 login/license activation and T2 setup wizard

**Files:** Conditional pages for T1/T2; shared auth/setup components; tests.

**Interfaces:**
- Consumes: PLAT-04 login/session contract; PLAT-05 settings contract; SPEC-02 auth/setup routes.
- Produces: T1 and T2 pages; license mismatch/grace/read-only banner shared with X1.

- [ ] **Step 1: Add failing tests** for T1 default/loading/wrong-credentials/inactive-account/license-mismatch/activation-success/failure; T2 six steps, per-step validation, skip import, skip enrollment, logo upload failure, out-of-Indonesia coordinates.
- [ ] **Step 2: Implement T1** with the 440 px card, no role picker, no demo credentials, server-returned license state.
- [ ] **Step 3: Implement T2** as a six-step stepper that persists each step, preserves data on back, and never invents a Dapodik import route (launch T3 only when SPEC-02 approves the handoff).
- [ ] **Step 4: Run `{{FE_UNIT}}` and `{{FE_E2E}}` for T1/T2; expect pass.**
- [ ] **Step 5: Commit.**

**Acceptance:** Named states pass; no client-side license bypass; no secret or credential rendered.

---

### FE-03: T3 Dapodik import wizard (single import wizard)

**Files:** Conditional T3 page reached only from T4 with entity context; shared import components; tests.

**Interfaces:**
- Consumes: DATA-02/03/04 APIs per SPEC-02; DATA-01 persistence contract; 04 §4.4; 10 T3.
- Produces: four-step wizard (upload → mapping → validation → result), failed-row CSV, retry entry.

- [ ] **Step 1: Add failing tests** for: only `.xlsx`/`.csv`; header auto-map; first 10 preview rows; identity/full-name/relationship mapping required before continue; row/column/value/cause/hint errors; 50-row error pagination; created/updated/skipped/failed tiles; exact `identity_number` duplicate allows only skip/update; retry preserves the original report; T3 is not a nav item.
- [ ] **Step 2: Implement the wizard** at max 960 px with determinate progress "N/M baris" and sticky table headers. Do not silently overwrite a different identity.
- [ ] **Step 3: Verify the T4 handoff** passes entity context and returns to T4 without a duplicate route or 40th screen.
- [ ] **Step 4: Run `{{FE_E2E}}` for T3; expect pass.**
- [ ] **Step 5: Commit.**

**Acceptance:** All T3 states pass; failed CSV preserves original columns plus `error`; no partial commit UI; route remains `proposed (SPEC-02 blocked)` until accepted.

---

### FE-04: T4 Data Master workspace

**Files:** Conditional T4 page + drawer/command palette/import entry/promotion sub-route/duplicate review; tests. These are states inside T4, not new screens.

**Interfaces:**
- Consumes: DATA-04/05/06/07 APIs and URL-state contract; 03 §2.1; 04 §4.1–§4.9; 10 §3.2.1.
- Produces: three-area workspace (240 px rail / fluid workspace / 480 px drawer), nine entity groups, server pagination, virtualized rows, permission-gated fields and actions.

- [ ] **Step 1: Add failing tests** for: nine groups; URL state for entity/query/filter/sort/page/detail/review; unknown params removed with a visible message; server-side 50/100 pagination; viewport + 10-row virtualization; global search min 2 chars / 250 ms debounce / `/` focus / arrow+Enter; saved views max 10 local vs share-by-URL; density/column order local only; Data Health computed over the full filtered set; consent/enrollment hidden without their permissions; `master.view` read-only; command palette Cmd/Ctrl+K; drawer focus trap/return/Esc/dirty guard; inline edit only approved fields with 409 revert and 10-second undo; bulk action confirmation/reason/audit; promotion preview and unmapped-student reporting; duplicate review exactly two records, `NONAKTIFKAN` typed confirmation, no merge/FK transfer/hard delete.
- [ ] **Step 2: Implement the rail and workspace** following 04 §4.1–§4.3/§4.6. Read-only roles hide write controls; no masked hidden values.
- [ ] **Step 3: Implement drawer, command palette, inline edit, bulk bar, and state handling.** Keep one drawer + one confirmation dialog; no modal stack.
- [ ] **Step 4: Implement T3 launch and promotion entry** as approved T4 sub-routes. If SPEC-02 has not accepted them, render a blocked placeholder only — do not invent a URL.
- [ ] **Step 5: Run `{{FE_E2E}}` for T4 with 2,500 fixture rows; expect the documented interactions and no UI freeze.**
- [ ] **Step 6: Commit.**

**Acceptance:** DM-01/DM-05 target interactions, all T4 states, and permission checks pass; 2,500 rows do not freeze scroll/sort/filter; no route outside the accepted map.

---

### FE-05: T5 consent-gated batch face enrollment

**Files:** Conditional T5 page, upload/webcam review grid, review queue; tests.

**Interfaces:**
- Consumes: DATA-08 API per SPEC-02; `enrollment.manage`/`enrollment.view`; active BIOMETRIC consent; 10 T5.
- Produces: folder and 3-second webcam modes; per-file quality/result grid; retry/re-enroll.

- [ ] **Step 1: Add failing tests** for: folder/webcam mode; file type/size validation; consent required before enqueue; per-file idle/uploading/processing N/M; blur/no-face/multi-face/duplicate/low-quality/model-mismatch/missing-consent reasons; retry; coverage and embedding details hidden from `master.view`.
- [ ] **Step 2: Implement the two modes and result grid.** Never expose embedding vectors or model secrets to the client.
- [ ] **Step 3: Implement the review queue** with reasons and re-record/retry actions; no biometric status leakage to unauthorized roles.
- [ ] **Step 4: Run `{{FE_E2E}}` for T5; expect pass.**
- [ ] **Step 5: Commit.**

**Acceptance:** T5 states pass; no active embedding is presented as created when consent is missing or revoked.

---

### FE-06: T6–T10 desktop operator surfaces

**Files:** Conditional pages for T6 calendar, T7 inval, T8 recap/export, T9 settings/license/backup/audit, T10 dashboard/notifications; tests.

**Interfaces:**
- Consumes: ACAD-03/04 (T6/T7), ENG-06 (T8), PLAT-05/06/09 (T9), COM-06/PLAT-09 (T10); 03 §2.1; 10 §3.2.
- Produces: role-scoped T6–T10 pages with all documented states.

- [ ] **Step 1: Add failing tests** for T6 override types/windows/range preview/conflict warning/read-only `calendar.view`; T7 assign/revoke/conflict/read-only `inval.view`; T8 period/class/type/export/history/empty; T9 four cards, typed `RESTORE`, `kepala_sekolah` audit-only, app version from health; T10 summary tab and `notification.manage`-only Notifikasi tab with template editor/filters/error/retry.
- [ ] **Step 2: Implement T6.** Do not build a dashboard calendar widget for non-operator roles; the `calendar.view` surface is blocked (§8).
- [ ] **Step 3: Implement T7** with write actions only for `inval.manage`; hide write controls for `inval.view`.
- [ ] **Step 4: Implement T8** with async job state and download history; no fabricated export counts.
- [ ] **Step 5: Implement T9/T10** with server-provided license/health/backup/audit data; hide enrollment data without enrollment permission and the Notifikasi tab without `notification.manage`.
- [ ] **Step 6: Run `{{FE_E2E}}` for T6–T10; expect pass.**
- [ ] **Step 7: Commit.**

**Acceptance:** All named states pass; T10 remains one screen with two tabs; no new route or screen.

---

### FE-07: Kiosk K1–K9

**Files:** Conditional separate kiosk entry/bundle/service worker; camera, QR, offline queue, pass validation, diagnostics components; tests.

**Interfaces:**
- Consumes: BIO-05/06/07/09/10; approved `/kiosk/*` and `/api/v1/kiosk/*` contracts; 04 §5/§6.1/§10; 10 §3.1.
- Produces: full-screen landscape state machine, device-authenticated requests, bounded queue, and read-only diagnostics.

- [ ] **Step 1: Add failing tests** for K1 ready/unpaired/engine-down/server-down/offline/maintenance; K2 face search/distance/multi-face/liveness/processing; K3 on-time; K4 late; K5 no-match/ambiguous/spoof/timeout/server-error with no candidate identity; K6 QR scanning/format/expiry/replay/offline-disabled; K7 OUT/normal/early/pass-required/duplicate/offline; K8 offline queue/full/syncing/partial/failure/complete; K9 pass valid/return/expired/used/unknown/offline.
- [ ] **Step 2: Implement the kiosk shell** with no scroll, 64 px targets, obvious IN/OUT, and local TTS that is generic and never blocks visual results.
- [ ] **Step 3: Implement capture and QR fallback.** Crop 256×256 JPEG ≤ 40 KB; `client_event_id`; client timestamp; HTTPS secure context; no local matching.
- [ ] **Step 4: Implement the queue.** IndexedDB max 500 events / 24 h TTL; `sync-batch` ≤ 100 events and ≤ 8 MB; delete crop only after final ACK; offline shows provisional + queue number and no identity.
- [ ] **Step 5: Implement K9 and diagnostics.** Diagnostics are read-only; authorization remains blocked (§8) — do not grant a permission or expose diagnostics until SPEC-01 decides.
- [ ] **Step 6: Run `{{FE_E2E}}` kiosk suite at 1024×768 and 1920×1080; expect pass.**
- [ ] **Step 7: Commit.**

**Acceptance:** No NISN in K3/K4; no identity in K5/K8; TTS generic; queue boundaries tested; kiosk never depends on Inertia session/CSRF.

---

### FE-08: P1–P2, G1–G3, B1, W1–W2 role surfaces

**Files:** Conditional pages/components for principal, gate, BK, and homeroom surfaces; tests.

**Interfaces:**
- Consumes: ENG-03/04/05/07; ACAD-06/07/08/09; 03 §2.1; 10 §3.3–§3.4.
- Produces: P1, P2, G1, G2, G3, B1, W1, W2 with role-scoped actions and documented states.

- [ ] **Step 1: Add failing tests** for P1 KPI/dot-matrix/filters/stale/denied; P2 approve/reject-with-note/PDF/verification QR/expired, separate from W1 leave approval; G1 live feed/late reason/read-only `gate.monitor`; G2 issue/validate/expire/revoke/return/print; G3 correction drawer/reason/impact/conflict queue/7-day principal-only; B1 risk filter/evidence/ledger/SP preview/case notes; W1 pending/approve/reject/bulk-identical; W2 roster/alpha alert/export/detail.
- [ ] **Step 2: Implement the surfaces** with permission-gated actions and no client-side role inference beyond server permission union.
- [ ] **Step 3: Implement print outputs** only for approved templates: A4 report, 80 mm gate-pass slip, CR80 card. No unlisted template.
- [ ] **Step 4: Run `{{FE_E2E}}` for the group; expect pass.**
- [ ] **Step 5: Commit.**

**Acceptance:** Every action maps to a canonical permission from 03; P2 and W1 remain separate; no fabricated approval state.

---

### FE-09: M1–M3 mobile teacher

**Files:** Conditional mobile pages; tests.

**Interfaces:**
- Consumes: ACAD-04/05; `session.open`/`session.journal`/`session.attend` contracts; 10 §3.5.
- Produces: today's schedule, class attendance, close-session/journal; network-only writes.

- [ ] **Step 1: Add failing tests** for M1 empty/not-yet/openable/open/finished/inval/offline; M2 loading/unsaved/saving/saved/closed-session-conflict/offline-disabled/error; M3 journal validation 10–1000/saving/closed/failed/already-closed.
- [ ] **Step 2: Implement M1–M3** with face/QR self check-in only under the approved SPEC-02 contract. Do not invent a teacher face verification endpoint.
- [ ] **Step 3: Disable save/submit offline** and discard volatile edits after reload; no localStorage/IndexedDB persistence.
- [ ] **Step 4: Run `{{FE_E2E}}` mobile suite; expect pass.**
- [ ] **Step 5: Commit.**

**Acceptance:** Network-only behavior proven; duplicate session open is server-rejected and surfaced; inval substitute flow preserves original teacher.

---

### FE-10: S1, S3, S4 student (S2 deferred)

**Files:** Conditional student pages; tests.

**Interfaces:**
- Consumes: BIO-06 server-issued QR; ACAD-06 leave submission; history read model; 10 §3.6.
- Produces: digital card with server time countdown, leave form, history/points. S2 is not built.

- [ ] **Step 1: Add failing tests** for S1 inactive/active/≤3 s amber/expired/rotation/offline/disabled-account; S3 type/date/file limits/submitting/sent/error/overlap; S4 loading/empty/error/offline-no-cache.
- [ ] **Step 2: Implement S1** with a server-issued payload only; never derive TOTP in the client, never render a secret.
- [ ] **Step 3: Implement S3/S4** with no local persistence and no sibling/cross-student data.
- [ ] **Step 4: Run `{{FE_E2E}}` for S1/S3/S4; expect pass.**
- [ ] **Step 5: Commit.**

**Acceptance:** S2 has no route/nav/test; QR countdown uses server time; offline QR is unavailable rather than cached.

---

### FE-11: O1–O4 parent Magic Link

**Files:** Conditional browser-only parent pages; tests.

**Interfaces:**
- Consumes: COM-04/05 child-scoped session; consent/leave contracts; 10 §3.7.
- Produces: O1 proof, O2 leave, O3 invalid/expired, O4 consent/DSR placeholder.

- [ ] **Step 1: Add failing tests** for O1 loading/valid/expired/invalid/no-data/photo-failure; O2 locked child/submitting/sent/failed/duplicate-date; O3 expired/invalid/revoked with no child data; O4 active/revoked/pending/read-only and DSR action disabled until persistence/legal scope is accepted.
- [ ] **Step 2: Implement O1–O3.** Derive child from the scoped session; never accept a client-supplied child ID. No sibling navigation.
- [ ] **Step 3: Implement O4 consent** using the approved types; leave the DSR action disabled/blocked until §8 clears.
- [ ] **Step 4: Ensure no install prompt, no service-worker cache, no token in referrer/logs.**
- [ ] **Step 5: Run `{{FE_E2E}}` for O1–O4; expect pass.**
- [ ] **Step 6: Commit.**

**Acceptance:** One token, one child, 24 hours, one use; invalid pages leak no name/class/photo; no PWA install affordance on parent pages.

---

### FE-12: X1 error/status states and PWA shell

**Files:** Conditional X1 page; manifest/service worker/install/update/offline components; tests.

**Interfaces:**
- Consumes: 04 §11; 10 §3.8–§3.9; PLAT-09 health/version; SPEC-02 route scope.
- Produces: 403/404/500/offline/maintenance/license-read-only variants; installable shell with cache/update lifecycle.

- [ ] **Step 1: Add failing tests** for X1 variants (no stack trace); install shown once/dismissed 30 days/not on login/kiosk/parent; standalone hides affordance; update banner waits during dirty forms; offline shell shows no data; cache contains no API/Inertia/identity/attendance/photo/QR/token; logout clears data caches; kiosk IndexedDB unreadable by app SW.
- [ ] **Step 2: Implement X1** with one action per variant and a request code where documented.
- [ ] **Step 3: Implement the PWA shell** per 04 §11. No background sync, no web push, no offline queue.
- [ ] **Step 4: Run `{{FE_E2E}}` X1/PWA suite; expect pass.**
- [ ] **Step 5: Commit.**

**Acceptance:** PWA cache inspection is clean; updates never interrupt dirty forms; kiosk and parent surfaces are excluded from install scope.

---

### FE-13: Cross-screen conditional verification (only after the app exists)

**Files:** Existing test suites; no new source screens.

- [ ] **Step 1: Run `{{FE_TYPECHECK}}`, `{{FE_LINT}}`, `{{FE_UNIT}}`, `{{FE_BUILD}}`, `{{FE_E2E}}`** using PLAT-01's recorded commands. If any token is unresolved, stop and report.
- [ ] **Step 2: Verify the 39-screen map** has no missing ID, no duplicate, and no 40th screen/route.
- [ ] **Step 3: Verify role matrix** across all 10 roles: nav entries, hidden controls, 403 behaviors, row scope. Include T10 super-admin, P2 vs W1, T7 read-only, G1 read-only for `satpam`, and T4 `master.view`.
- [ ] **Step 4: Verify WCAG 2.1 AA** with keyboard-only and screen-reader smoke: focus trap/return, `aria-live`, `aria-describedby`, contrast, 48/64 px targets, no color-only status.
- [ ] **Step 5: Verify responsive breakpoints** at <640, 640–1024, 1024–1440, >1440, plus kiosk 1024×768–1920×1080 landscape.
- [ ] **Step 6: Verify print** A4, 80 mm, CR80 only.
- [ ] **Step 7: Scan production output** for demo names, PINs, client TOTP, fabricated numbers, role switcher, NISN on kiosk, identity in offline/kiosk-error states.
- [ ] **Step 8: Record evidence; do not mark PLAT-00 complete.**

**Acceptance:** Only executed commands count. A missing prerequisite or unresolved blocker is reported as blocked, never as passing.

## 6. Review Focus

These are the failure modes most likely to survive per-screen happy-path work. Each is pinned to the task that owns it.

- **Permission drift between hidden UI and server:** a control is hidden but its endpoint still accepts the action; or a server permission has no surface. FE-01/FE-04/FE-08/FE-13 cover this.
- **Underage identity leakage at the kiosk:** NISN renders in K3/K4, TTS speaks a name, or K5/K8 reveals a candidate. FE-07/FE-13 cover this.
- **Offline dishonesty:** kiosk announces a verified identity while offline, or app/PWA caches attendance/data and writes later. FE-07/FE-12/FE-13 cover this.
- **Import/enrollment half-commit:** a partial import appears successful, a retry duplicates rows, or an enrollment writes an embedding without active consent. FE-03/FE-05/FE-04 cover this.
- **Data Master state loss:** URL filters/page disappear after drawer close, bulk action, or duplicate review; 2,500 rows freeze the UI. FE-04/FE-13 cover this.
- **Magic Link scope break:** a token can reach a sibling, survives beyond 24 hours, or an invalid page shows child data. FE-11 covers this.

## 7. Definition of Done for This Plan

- The plan exists and is committed in the isolated integration worktree.
- Tasks remain unchecked; no source code, UI, route, endpoint, test, or command was created by this planning artifact.
- Execution is still blocked by §1 and §8.
- This artifact does not close PLAT-00, does not certify tests, and does not approve any route or permission.

## 8. Open Blockers (recorded, not decided here)

Do not implement around these. Do not invent a route, permission, table, screen, or client behavior to resolve them.

| ID | Blocker | Needed before FE work |
| :--- | :--- | :--- |
| BLK-FE-01 | Full route/API map for F-01..F-33 (SPEC-02) is unpublished. 03 §4.2 covers only kiosk, teacher sessions, gate pass, leave, document decide, corrections, export, verify, health, webhook; no page map and no endpoints for import/promotion, enrollment, calendar overrides, inval, settings/backup/audit, dashboard aggregates, template edit/outbox retry, Magic Link exchange, or TOTP issuance. | Tech Lead publishes page + API map; all per-screen paths become accepted contracts. |
| BLK-FE-02 | `calendar.view` has no non-operator surface. | PO/Lead defines a read-only surface inside the 39 screens (e.g. T6 read-only, W2/S4/O1 component) or removes the permission. |
| BLK-FE-03 | `document.request` has no UI entry point; P2 is decide/view, T4 is history. | Define the request surface (P2 action, T4 drawer, or W1) with its permission, or remove it. |
| BLK-FE-04 | Kiosk diagnostics authorization is unspecified. `kiosk.operate`/`device.view` do not explicitly grant the panel; BIO-09 says “authorized operators” without naming a permission. | SPEC-01 decides the permission and surfaces; no diagnostics access until then. |
| BLK-FE-05 | DSR persistence and legal delete scope are undefined; 03 has no table/endpoint/status/permission. | SPEC-03/SPEC-05 define schema, route, permission, and legal delete boundary; O4 DSR action stays disabled. |
| BLK-FE-06 | Remaining permission→action gaps: `profile.manage` has no profile surface; `session.journal` for `wali_kelas` vs M3 owner-only; M2 “Laporkan ke Piket/BK” for `guru_mapel`/`wali_kelas` vs `bolos.followup`; `gate.monitor` roles without G1 nav. | SPEC-01 resolves each inside the 39 screens; do not add a screen/permission. |
| BLK-FE-07 | Unresolved data contracts: import/enrollment job persistence, saved-view/Data-Health storage semantics, gate rejection audit, outbox terminal status, correction window, license grace state, verification-code namespace. | SPEC-03/SPEC-04 publish persistence and state contracts; update 03 before migrations/UI. |

## 9. Conditional Verification Commands

All commands are placeholders until PLAT-01 records them. Do not run, guess, or substitute a similar command.

| Purpose | Placeholder | Source of truth |
| :--- | :--- | :--- |
| Install frontend dependencies | `{{FE_INSTALL}}` | PLAT-01 developer guide |
| Dev server | `{{FE_DEV}}` | PLAT-01 developer guide |
| Typecheck | `{{FE_TYPECHECK}}` | PLAT-01 developer guide |
| Lint | `{{FE_LINT}}` | PLAT-01 developer guide |
| Unit/component tests | `{{FE_UNIT}}` | PLAT-01 developer guide |
| E2E/browser tests | `{{FE_E2E}}` | PLAT-01 developer guide |
| Production build | `{{FE_BUILD}}` | PLAT-01 developer guide |
| Format | `{{FE_FORMAT}}` | PLAT-01 developer guide |
| Test root / app source | `{{FE_TEST_ROOT}}`, `{{APP_SRC}}` | PLAT-01 source-path map |

**Reporting rule:** a verification result is reportable only with the exact command, revision, and output. “Should pass”, “looks correct”, or a screenshot without the executed command is not evidence. No verification is executed by this plan.
