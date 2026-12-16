# Tasks: Fleet dashboard and vehicle report (step 6, part 1)

**Change:** 008-dashboards-reports
**Created:** 2026-12-16
**Total Tasks:** 7

## Summary

The waves are the same as in 005 to 007:

- **Wave 1:** the SQL and its tests, with a dry run.
- **Wave 2:** the live apply. It adds functions only, but still needs approval.
- **Wave 3:** shared range and format code, then the dashboard and the vehicle report.
- **Wave 4:** e2e and the full gate.

## Tasks

### Wave 1 — SQL

- [x] `T1` — Migration 0020: fn_fleet_dashboard, fn_vehicle_timeline
  - Files: supabase/migrations/0020_dashboard_functions.sql
  - Estimate: medium
  - Kind: migration
  - Notes:
    - Follow design D1–D5.
    - The header gives the reverse SQL.
- [x] `T2` — pgTAP 140_dashboard.sql with hand-computed fixtures, then a dry run of every suite
  - Files: supabase/tests/140_dashboard.sql
  - Depends: T1
  - Estimate: medium
  - Kind: test
  - Notes:
    - Covers AC-1 … AC-8.
    - The fixtures use a 2000-01 … 2000-03 range and their own vehicles.

### Wave 2 — Live apply (needs go-ahead)

- [x] `T3` — Snapshot, apply 0020 live, verify the functions exist and are not executable by anon, regenerate types
  - Files: lib/database.types.ts
  - Depends: T2
  - Estimate: small
  - Kind: migration

### Wave 3 — Code

- [ ] `T4` — Shared range schema, formatters, strings, dashboard schema and queries, nav fix
  - Files: features/reports/schema.ts, features/reports/schema.test.ts, features/reports/format.ts, features/reports/format.test.ts, features/reports/queries.ts, features/dashboard/schema.ts, features/dashboard/queries.ts, lib/strings.ts, components/nav/nav-config.ts
  - Depends: T3
  - Estimate: medium
  - Kind: impl
  - Notes:
    - Covers AC-10.
- [ ] `T5` — Dashboard page: range filter, KPI cards, charts, problem and low-stock tables
  - Files: app/app/dashboard/page.tsx, features/reports/components/range-filter.tsx, features/dashboard/components/charts.tsx, features/dashboard/components/kpi-cards.tsx, features/dashboard/components/problem-table.tsx, features/dashboard/components/low-stock-table.tsx
  - Depends: T4
  - Estimate: large
  - Kind: impl
  - Notes:
    - Read the dataviz skill first.
- [ ] `T6` — Reports home and vehicle report with timeline and print
  - Files: app/app/reports/page.tsx, app/app/reports/vehicles/[id]/page.tsx, features/reports/components/timeline.tsx, features/reports/components/print-button.tsx, app/app/layout.tsx
  - Depends: T4, T5
  - Estimate: medium
  - Kind: impl

### Wave 4 — E2E and gate

- [ ] `T7` — Playwright dashboard.spec.ts; full gate
  - Files: tests/e2e/dashboard.spec.ts
  - Depends: T5, T6
  - Estimate: medium
  - Kind: test
  - Notes:
    - Covers AC-11 … AC-14.
