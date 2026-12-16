# Tasks: List reports with Excel and CSV export (step 6, part 2)

**Change:** 009-list-reports-export
**Created:** 2026-12-16
**Total Tasks:** 7

## Summary

The waves follow the same pattern as 005 to 008:

- **Wave 1:** the SQL and its tests, with a dry run.
- **Wave 2:** the live apply. It adds functions only, but still needs approval.
- **Wave 3:** the shared code: presets, the writers, and the report definitions.
- **Wave 4:** the pages and the export route.
- **Wave 5:** e2e and the full gate.

## Tasks

### Wave 1 — SQL

- [x] `T1` — Migration 0021: the six report functions; pgTAP 150 with hand-computed fixtures; a dry run of every suite
  - Files: supabase/migrations/0021_list_report_functions.sql, supabase/tests/150_list_reports.sql
  - Estimate: large
  - Kind: migration
  - Notes:
    - Follow design D1–D3.
    - Covers AC-1 … AC-5 and AC-13.
    - The header gives the reverse SQL.

### Wave 2 — Live

- [x] `T2` — Snapshot, apply 0021 live, verify the grants, regenerate types
  - Files: lib/database.types.ts
  - Depends: T1
  - Estimate: small
  - Kind: migration

### Wave 3 — Shared code

- [x] `T3` — Future presets and the RangeFilter `presets`/`keep` props; CSV and XLSX writers and cells, with tests
  - Files: features/reports/schema.ts, features/reports/schema.test.ts, features/reports/components/range-filter.tsx, features/reports/export/cells.ts, features/reports/export/csv.ts, features/reports/export/csv.test.ts, features/reports/export/xlsx.ts, features/reports/export/xlsx.test.ts
  - Depends: T2
  - Estimate: medium
  - Kind: impl
  - Notes:
    - Covers AC-6 (presets), AC-7 and AC-8.
- [ ] `T4` — The six report definitions, registry, params, list queries and strings
  - Files: features/reports/definitions/*.ts, features/reports/definitions/params.test.ts, features/reports/list-queries.ts, lib/strings.ts
  - Depends: T3
  - Estimate: medium
  - Kind: impl
  - Notes:
    - Covers AC-6.

### Wave 4 — Pages and export

- [ ] `T5` — Report page, table, filters, pager, export buttons; reports home
  - Files: app/app/reports/[slug]/page.tsx, app/app/reports/page.tsx, features/reports/components/report-table.tsx, features/reports/components/report-filters.tsx, features/reports/components/export-buttons.tsx, features/reports/components/pager.tsx
  - Depends: T4
  - Estimate: medium
  - Kind: impl
- [ ] `T6` — Export route handler
  - Files: app/app/reports/[slug]/export/route.ts
  - Depends: T4
  - Estimate: small
  - Kind: impl

### Wave 5 — E2E and gate

- [ ] `T7` — Playwright reports.spec.ts; full gate
  - Files: tests/e2e/reports.spec.ts
  - Depends: T5, T6
  - Estimate: medium
  - Kind: test
  - Notes:
    - Covers AC-9 … AC-12.
