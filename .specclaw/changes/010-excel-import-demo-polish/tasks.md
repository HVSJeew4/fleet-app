# Tasks: Excel import, demo data, polish and staging demo (step 7)

**Change:** 010-excel-import-demo-polish
**Created:** 2026-12-16
**Total Tasks:** 12

## Summary

**Waves 1–4 are the core:** the parser, the import and service type labels. **Waves 5–6 can slip** without holding back the import (proposal Decisions, cut line).

- **Wave 1:** the SheetJS swap and the import SQL with its tests (a dry run, no live write).
- **Wave 2:** the live apply of 0022, which needs the developer's go-ahead.
- **Wave 3:** the import code (registry, parsing, page) and the service type labels.
- **Wave 4:** the import e2e. It writes to the live project and undoes its own run.
- **Wave 5:** Users (SQL, live apply, page) and nav.
- **Wave 6:** stability, staging docs and the full gate.

## Tasks

### Wave 1 — Parser and import SQL

- [x] `T1` — Swap `xlsx` to the SheetJS 0.20.x CDN tarball; verify the checksum; the 009 writer tests and build still pass
  - Files: package.json, package-lock.json
  - Estimate: small
  - Kind: config
  - Notes:
    - Design D10, spec FR-1, AC-1.
    - Record the tarball URL, the lockfile integrity and the CDN-published sha in status.md, for the PR.
- [x] `T2` — Migration 0022: `import_runs`, the `import_run_id` columns, the stamp guard, `fn_import` (validate, write, dry run), `fn_undo_import`; pgTAP 160; dry run of every suite
  - Files: supabase/migrations/0022_import.sql, supabase/tests/160_import.sql
  - Estimate: large
  - Kind: migration
  - Notes:
    - Design D3–D5, spec FR-6 … FR-12.
    - Covers AC-3 … AC-7 and EC-6.
    - Fixtures use year-2000 dates and `TEST-16x` registrations.
    - The header gives the reverse SQL.

### Wave 2 — Live

- [x] `T3` — Snapshot, apply 0022 live, verify grants and policies, regenerate types
  - Files: lib/database.types.ts
  - Depends: T2
  - Estimate: small
  - Kind: migration
  - Notes:
    - Needs the developer's go-ahead.
    - The before and after snapshots must show no data change: 0 runs, unchanged vehicle and part counts.

### Wave 3 — Import code and labels

- [x] `T4` — Sheet registry, Zod row schemas, zip guard, parser, template builder, sample fixture and generator, with Vitest tests (enum drift, round trip, zip-bomb refusal, header mismatch, date and number cells, EC-1 … EC-5)
  - Files: features/import/sheets/*.ts, features/import/registry.ts, features/import/schema.ts, features/import/parse.ts, features/import/zip-guard.ts, features/import/template.ts, features/import/sample.ts, features/import/*.test.ts, features/import/sample.gen.test.ts, docs/samples/import-sample.json, docs/samples/import-sample.xlsx, package.json, lib/strings.ts
  - Depends: T1, T3
  - Estimate: large
  - Kind: impl
  - Notes:
    - Design D1, D2, D9, spec FR-2 … FR-5, FR-15, AC-2.
- [x] `T5` — Import page: server actions (check, run, undo), template route, upload, preview, runs table and undo button; body size limit; nav entry built for the Owner and Fleet Manager
  - Files: features/import/actions.ts, features/import/queries.ts, features/import/actions.test.ts, features/import/components/*.tsx, app/app/import/page.tsx, app/app/import/template/route.ts, next.config.ts, components/nav/nav-config.ts, lib/strings.ts
  - Depends: T4
  - Estimate: large
  - Kind: impl
  - Notes:
    - Design D2, D8, spec FR-13, FR-14.
    - Probe it on a production build with the sample file: dry run only, no real import until T7.
- [x] `T6` — `serviceTypeLabel` and its use on every service type display, including a 009 report column kind and export cells
  - Files: lib/domain/service-type.ts, lib/domain/service-type.test.ts, features/service-rules/components/*.tsx, features/maintenance/components/*.tsx, app/app/maintenance/[id]/page.tsx, features/reports/definitions/types.ts, features/reports/definitions/maintenance.ts, features/reports/definitions/expiry.ts, features/reports/components/report-table.tsx, features/reports/export/to-cells.ts, app/app/reports/vehicles/[id]/page.tsx
  - Estimate: medium
  - Kind: impl
  - Notes:
    - Design D7, spec FR-16, AC-11.
    - No data change.

### Wave 4 — Import e2e

- [x] `T7` — `import.spec.ts`: template, errors, check, import, re-check, Owner undo, Editor kept out; `afterAll` undo; a label assertion in `reports.spec.ts`
  - Files: tests/e2e/import.spec.ts, tests/e2e/reports.spec.ts
  - Depends: T5, T6
  - Estimate: medium
  - Kind: test
  - Notes:
    - Spec FR-20, AC-9, AC-11.
    - Writes to the live project, so it needs the developer's go-ahead before the first run.
    - Take snapshot counts before and after each run.

### Wave 5 — Users and nav

- [x] `T8` — Migration 0023: profile guard trigger and `fn_add_profile`; pgTAP 170; dry run
  - Files: supabase/migrations/0023_user_admin.sql, supabase/tests/170_users.sql
  - Estimate: medium
  - Kind: migration
  - Notes:
    - Design D6, spec FR-17 (function), FR-18, AC-8.
- [ ] `T9` — Snapshot, apply 0023 live (go-ahead), regenerate types; Users page (list, role, active, add person) and its actions; nav: Users built, Trips and fuel goes to the Trips report, `/app/trips` redirects; `users.spec.ts`; the 008 nav assertion
  - Files: lib/database.types.ts, features/users/*.ts, features/users/components/*.tsx, app/app/users/page.tsx, app/app/trips/page.tsx, components/nav/nav-config.ts, lib/strings.ts, tests/e2e/users.spec.ts, tests/e2e/dashboard.spec.ts
  - Depends: T8
  - Estimate: large
  - Kind: impl
  - Notes:
    - Design D6, D8, spec FR-17, FR-19, FR-21, AC-10, AC-12.

### Wave 6 — Stability, docs, gate

- [ ] `T10` — State-based waits in the alerts and maintenance specs; the NFR-1 service-role grep test
  - Files: tests/e2e/alerts.spec.ts, tests/e2e/maintenance.spec.ts, tests/unit/no-service-role.test.ts
  - Estimate: small
  - Kind: test
  - Notes:
    - Design D11, spec FR-22, NFR-1.
- [ ] `T11` — README staging section and `docs/DEMO.md`
  - Files: README.md, docs/DEMO.md
  - Estimate: small
  - Kind: docs
  - Notes:
    - Design D12, spec FR-23 … FR-25, AC-14.
- [ ] `T12` — Full gate: lint, typecheck, Vitest, `db:test`, build, full e2e (serial, production build); confirm the counts are back to baseline after the e2e
  - Files: .specclaw/changes/010-excel-import-demo-polish/status.md
  - Depends: T7, T9, T10, T11
  - Estimate: medium
  - Kind: test
  - Notes:
    - Spec AC-13.
