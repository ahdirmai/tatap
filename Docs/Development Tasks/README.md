# TATAP Development Task Lists

Task lists for implementing the product described in `../Development Docs/`. They are planning documents, not evidence that code, tests, or release gates already exist or pass.

## Start here

1. Read `00_MASTER_ROADMAP.md` for the execution order, architecture constraints, cross-task dependencies, and release gates.
2. Implement the files in dependency order. A task is complete only when its acceptance checks pass and its references are updated.
3. Use the `US-*`, `F-*`, screen IDs, and QA IDs from the source documents as traceability keys. Do not invent IDs or change a canonical permission without updating 03 and 11.
4. Check off work only after running the named test or scenario. Keep unverified QA checklist items open.
## Task-list files

| File | Workstream | Main references |
| :--- | :--- | :--- |
| [00_MASTER_ROADMAP.md](00_MASTER_ROADMAP.md) | Global sequence, invariants, dependencies, traceability, release gates | 01, 02, 03, 08, 09, 10, 11 |
| [01_PLATFORM_SECURITY_OPERATIONS.md](01_PLATFORM_SECURITY_OPERATIONS.md) | Repository bootstrap, platform, auth/RBAC, schema foundation, licensing, audit, backup, device registry | 02, 03, 05, 09, 11 |
| [02_DATA_MASTER_DAPODIK_ENROLLMENT.md](02_DATA_MASTER_DAPODIK_ENROLLMENT.md) | Dapodik import, T4 Data Master, promotion, consent-gated enrollment | 01, 03, 04, 08, 09, 10, 11 |
| [03_BIOMETRIC_KIOSK_QR_OFFLINE.md](03_BIOMETRIC_KIOSK_QR_OFFLINE.md) | Rust inference service, face pipeline, kiosk, QR, offline queue, gate event flow | 01, 02, 03, 04, 05, 06, 08, 10, 11 |
| [04_ACADEMIC_ATTENDANCE_OPERATIONS.md](04_ACADEMIC_ATTENDANCE_OPERATIONS.md) | Gate/day attendance, JP sessions, leave, Gate Pass, calendar, inval, corrections | 01, 02, 03, 06, 08, 09, 10, 11 |
| [05_DISCIPLINE_DOCUMENTS_REPORTS.md](05_DISCIPLINE_DOCUMENTS_REPORTS.md) | Points, SP letters, early warning, document approval, e-Rapor, executive reporting | 01, 03, 06, 08, 09, 10, 11 |
| [06_WHATSAPP_MAGIC_LINK_PWA.md](06_WHATSAPP_MAGIC_LINK_PWA.md) | WAHA adapter, official fallback, outbox, webhooks, Magic Link, consent notices, PWA shell | 01, 02, 03, 04, 05, 06, 08, 09, 10, 11 |
| [07_QA_RELEASE_UAT.md](07_QA_RELEASE_UAT.md) | Test strategy, security/performance gates, restore drills, pilot UAT, GA decision | 01, 02, 05, 06, 08, 09, 10, 11 |

## Status

All tasks are unchecked. The workspace currently contains project documentation, prototypes, and marketing material, not the application source repository. The first platform task must establish or locate the code repository and record its actual source paths before feature implementation begins.
