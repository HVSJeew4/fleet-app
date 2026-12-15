# Tasks: Issue reporting and the issue workflow

**Change:** 006-issue-reporting
**Created:** 2026-12-15
**Total Tasks:** 7

## Summary

This change follows the same wave shape as 003 to 005:

- **Wave 1:** the SQL, its tests and a dry run.
- **Wave 2:** the live apply. It includes the data fix, so it needs explicit
  approval.
- **Wave 3:** the actions and the outbox kind, then the driver and console
  UI in parallel.
- **Wave 4:** the e2e tests and the full gate.

## Tasks

### Wave 1 — SQL

- [x] `T1` — Migration 0017: issue trip policy, insert and status guards, data fix; seed edit
  - Files: supabase/migrations/0017_issue_workflow.sql, supabase/seed.sql
  - Estimate: medium
  - Kind: migration
  - Notes:
    - Follow design D1–D4.
    - The header gives the reverse SQL.
    - The data fix is the last statement.
- [x] `T2` — pgTAP 120_issues.sql, then a dry run of every suite
  - Files: supabase/tests/120_issues.sql
  - Depends: T1
  - Estimate: medium
  - Kind: test
  - Notes:
    - Covers AC-1 … AC-7.
    - The dry run inlines 0017 in each suite.
    - Confirm afterwards that nothing persisted, and that the live count of
      minor driver fixes still at `reported` is unchanged.

### Wave 2 — Live apply

- [x] `T3` — Apply 0017 live with snapshots, run db:test, regenerate types
  - Files: lib/database.types.ts, lib/db.ts
  - Depends: T2
  - Estimate: small
  - Kind: config
  - Notes:
    - **The user must give an explicit go-ahead first, because this changes
      data.**
    - AC-8: take issue counts per status, severity and fixed_by_driver before
      and after.

### Wave 3 — Application

- [ ] `T4` — Issue schemas and actions, outbox kind `issue`, snapshot issues
  - Files:
    - features/issues/schema.ts, features/issues/schema.test.ts
    - features/issues/actions.ts, features/issues/actions.test.ts
    - offline/outbox-core.ts, offline/outbox-core.test.ts, offline/use-outbox.ts
    - features/trips/types.ts, features/trips/driver-queries.ts
    - lib/auth.ts, lib/strings.ts
  - Depends: T3
  - Estimate: medium
  - Kind: impl
  - Notes: covers FR-5, FR-6, FR-8 (data), FR-11, FR-12 (action), D5 and D6,
    and AC-9 … AC-11.
- [ ] `T5` — Driver Report issue screen and My issues
  - Files:
    - features/trips/components/driver/report-issue-screen.tsx
    - features/trips/components/driver/home-screen.tsx
    - features/trips/components/driver/history-screen.tsx
    - features/trips/components/driver/driver-app.tsx
    - lib/strings.ts
  - Depends: T4
  - Estimate: medium
  - Kind: impl
  - Notes: FR-7 and FR-8.
- [ ] `T6` — Console board, detail, status actions, New issue, Log repair prefill, nav and links
  - Files:
    - features/issues/queries.ts, features/issues/components/*
    - app/app/issues/**
    - app/app/maintenance/new/page.tsx
    - features/maintenance/components/maintenance-form.tsx
    - components/nav/nav-config.ts
    - lib/strings.ts
  - Depends: T4
  - Estimate: large
  - Kind: impl
  - Notes: FR-9 … FR-14 and design D7–D10.

### Wave 4 — Journeys

- [ ] `T7` — E2E issues.spec.ts and the full gate
  - Files: tests/e2e/issues.spec.ts
  - Depends: T5, T6
  - Estimate: medium
  - Kind: test
  - Notes:
    - Covers AC-12 … AC-16.
    - Uses driver3. Run serially.
