# Tasks: Maintenance records

**Change:** 004-maintenance-records
**Created:** 2026-12-14
**Total Tasks:** 8

## Summary

The same four-wave shape as 003:
- Wave 1 is the SQL and its tests, dry-run in rolled-back transactions.
- Wave 2 is the live apply, inside before and after reconciliation snapshots.
- Wave 3 is the maintenance module: schema, actions and queries, plus the
  "by <name>" change on parts.
- Wave 4 is the routes, the UI and the e2e tests.

## Tasks

### Wave 1 — SQL

- [x] `T1` — Migration 0015 (reversal triggers, save function, linked-delete guard, v_user_names)
  - Files: supabase/migrations/0015_maintenance_save.sql
  - Estimate: large
  - Kind: migration
  - Notes:
    - Follow design.md D1–D5 exactly.
    - Write no data and touch no existing rows.
    - Header comment: it is reversible by dropping the two triggers, the guard, the function and the view.
    - Revoke execute on fn_save_maintenance from public and anon. Revoke execute on the trigger functions from public.
- [x] `T2` — pgTAP 100_maintenance_save.sql, and tighten 090
  - Files: supabase/tests/100_maintenance_save.sql, supabase/tests/090_stock_ledger.sql
  - Estimate: medium
  - Kind: test
  - Depends: T1
  - Notes:
    - Cover AC-1 … AC-10 with the exact figures from spec.md. Use the test's own parts, inserted with opening stock 10, and its own issue (AC-6).
    - Prove the migration with a dry run: copy every suite to the scratchpad with 0015 inlined after `begin;`, then run it through run-rls-tests. It must be all green before T3.
    - 090: replace the weak `>=` and `isnt` assertions with exact expected numbers.

### Wave 2 — Apply to the live project

- [x] `T3` — Snapshot, apply, verify, regenerate types
  - Files: .specclaw/changes/004-maintenance-records/reconciliation-before.md, .specclaw/changes/004-maintenance-records/reconciliation-after.md, lib/database.types.ts, lib/db.ts
  - Estimate: small
  - Kind: migration
  - Depends: T1, T2
  - Notes:
    1. Save the scripts/reconcile-stock.sql output.
    2. Run `db:apply` on 0015.
    3. Re-run the query; every stock figure must be unchanged and every diff 0 (AC-11).
    4. `npm run db:test` must be all green.
    5. Run `gen:types:remote`, then add aliases to lib/db.ts.

    Stop and report on any mismatch.

### Wave 3 — Module

- [x] `T4` — Schema, actions, queries, strings, roles
  - Files: features/maintenance/schema.ts, features/maintenance/schema.test.ts, features/maintenance/actions.ts, features/maintenance/actions.test.ts, features/maintenance/queries.ts, lib/strings.ts, lib/auth.ts
  - Estimate: large
  - Kind: impl
  - Depends: T3
  - Notes:
    - Match the features/parts pattern: authorizeRole, then Zod, then rpc under the user session; FormState with fieldErrors.
    - `saveMaintenance` calls `fn_save_maintenance`. Map 22023 to a form error and 42501 to forbidden.
    - `deleteMaintenance` is FM only. Map hint `linked_issue` to a strings message. Zero rows deleted means not found.
    - Queries: listMaintenance(filters) with page size 50 and count exact; getMaintenance; recordMovements (by source_id); serviceTypesFor; openIssuesFor; userNames(ids).
    - Tests: AC-12 and AC-13.
- [x] `T5` — "by <name>" on part movements (003 FR-14 follow-up)
  - Files: features/parts/queries.ts, features/parts/components/movement-list.tsx, lib/strings.ts
  - Estimate: small
  - Kind: impl
  - Depends: T3
  - Notes: One `v_user_names` lookup for the created_by ids on the page. An unknown user shows strings.common.unknownUser. Keep it in the movement-row testid.

### Wave 4 — Routes, UI, e2e

- [x] `T6` — Maintenance list, form, detail and delete UI
  - Files: features/maintenance/components/maintenance-table.tsx, features/maintenance/components/maintenance-form.tsx, features/maintenance/components/delete-maintenance-dialog.tsx, app/app/maintenance/page.tsx, app/app/maintenance/new/page.tsx, app/app/maintenance/[id]/page.tsx, app/app/maintenance/[id]/edit/page.tsx, features/vehicles/components/vehicle-header.tsx, app/app/layout.tsx
  - Estimate: large
  - Kind: impl
  - Depends: T4
  - Notes:
    - Follow app/app/parts as the reference.
    - Filters live in the URL search params.
    - The form uses a field array for lines, posted as hidden JSON `lines`.
    - The service type select appears only for record_type service.
    - The open-issue select appears only for repair.
    - Show the parts_cost hint.
    - Only writers see create and edit controls; only FM sees delete.
    - Add "Log maintenance" to the vehicle header, and a nav link if missing.
    - Test IDs: maintenance-new, maintenance-row, maintenance-count, maintenance-filter-type, maintenance-line-add, maintenance-save, maintenance-edit, maintenance-delete, maintenance-delete-confirm, vehicle-log-maintenance.
    - Run `next typegen` if typed routes complain.
- [x] `T7` — Playwright maintenance.spec.ts
  - Files: tests/e2e/maintenance.spec.ts
  - Estimate: medium
  - Kind: test
  - Depends: T5, T6
  - Notes:
    - Cover AC-14 … AC-17.
    - Create a dedicated E2E- part with opening stock 10, so the stock figures are exact.
    - Delete the record at the end of AC-14, so the run leaves no maintenance row.
- [x] `T8` — Full gate
  - Files: (none)
  - Estimate: small
  - Kind: test
  - Depends: T7
  - Notes: lint, typecheck, vitest, `db:test` and e2e with --workers=1 (AC-18).
