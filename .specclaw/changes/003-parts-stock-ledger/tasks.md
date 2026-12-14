# Tasks: Spare parts and the stock ledger

**Change:** 003-parts-stock-ledger
**Created:** 2026-12-14
**Total Tasks:** 10

## Summary

Wave 1 is the database layer. Its tests must pass before anything is applied
to the live project. Wave 2 applies the migrations to the live project, after
the before-snapshot is recorded. Wave 3 builds the module. Wave 4 adds the
routes and e2e tests. The 002 carry-over is independent and sits in wave 1.

## Tasks

### Wave 1 — Ledger in SQL, and the independent carry-over

- [x] `T1` — Migrations 0013 + 0014 (stock ledger)
  - Files: supabase/migrations/0013_movement_type_values.sql, supabase/migrations/0014_stock_ledger.sql, scripts/reconcile-stock.sql
  - Estimate: large
  - Kind: migration
  - Notes: Follow design.md "Data Model Changes" and the architecture diagram. Include the EC-7 abort. Drop fn_clear_low_stock and its trigger. Redefine fn_deduct_stock to insert the movement only (source maintenance, source_id = record id). Put a reversibility note at the top: the enum values are one-way, and everything else can be dropped.
- [x] `T2` — pgTAP 090_stock_ledger.sql, and the 050 and seed fixes
  - Files: supabase/tests/090_stock_ledger.sql, supabase/tests/050_rls_parts_settings.sql, supabase/seed.sql
  - Estimate: medium
  - Kind: test
  - Depends: T1
  - Notes: AC-1 … AC-10 against known expected numbers. The 050 direct update becomes an `in` movement. The seed's low-stock demo becomes an adjust_out movement. Write the tests first, then confirm they fail against the old schema where practical.
- [x] `T3` — 002 carry-over: partialTotal and lastComputedLabel
  - Files: features/shared/partial-total.ts(+test), features/shared/section.tsx, features/vehicles/components/last-computed.ts(+test), features/vehicles/components/vehicle-header.tsx, lib/strings.ts, .specclaw/changes/archive/002-vehicles-documents-detail/spec.md
  - Estimate: small
  - Kind: refactor
  - Notes: AC-18 and AC-19. Tighten 002 AC-9/FR-20 to "a section whose view is partial states its true total".

### Wave 2 — Apply to the live project

- [x] `T4` — Snapshot, apply, verify, regenerate types
  - Files: .specclaw/changes/003-parts-stock-ledger/reconciliation-before.md, reconciliation-after.md, lib/database.types.ts, lib/db.ts
  - Estimate: small
  - Kind: migration
  - Depends: T1, T2
  - Notes: 1) Run scripts/reconcile-stock.sql read-only and save the output. 2) `npm run db:apply` on 0013, then 0014. 3) Re-run the query and confirm every stock figure is unchanged and every diff is 0 (AC-11). 4) Run `npm run db:test`, which must be all green. 5) Run `npm run gen:types:remote` and add aliases. Stop and report if EC-7 aborts.

### Wave 3 — Parts module

- [x] `T5` — Schemas, with coercion tests
  - Files: features/parts/schema.ts, features/parts/schema.test.ts, lib/strings.ts
  - Estimate: medium
  - Kind: impl
  - Depends: T4
  - Notes: AC-12. Blank numbers are errors, not 0 (learning L6).
- [ ] `T6` — Actions and queries, with the driver-refusal test
  - Files: features/parts/actions.ts, features/parts/actions.test.ts, features/parts/queries.ts, lib/auth.ts
  - Estimate: medium
  - Kind: impl
  - Depends: T5
  - Notes: AC-13. PARTS_WRITE_ROLES. Map 23505 to a part_no field error and the stock_changed hint to the stocktake message. Queries are bounded and ordered, and use loadSection with roles.
- [ ] `T7` — Components: table, form, dialogs, movement and usage lists
  - Files: features/parts/components/*
  - Estimate: large
  - Kind: impl
  - Depends: T6
  - Notes: Copy the TanStack v9 usage from vehicle-table.tsx. Status colours: green, amber below the minimum, red at ≤ 0. The stocktake dialog sends `expected` = the stock displayed. Show "Count matches, nothing recorded" when delta is 0.

### Wave 4 — Routes and end-to-end

- [ ] `T8` — Routes /app/parts, new, [id], [id]/edit
  - Files: app/app/parts/**
  - Estimate: medium
  - Kind: impl
  - Depends: T7
  - Notes: Hide write controls for the Owner (the action still refuses). The nav link already exists.
- [ ] `T9` — e2e parts.spec.ts
  - Files: tests/e2e/parts.spec.ts
  - Estimate: medium
  - Kind: test
  - Depends: T8
  - Notes: AC-14 … AC-17. Parts created by e2e use the part_no prefix `E2E-` so they can be recognised (parts cannot be deleted; this is accepted demo noise).
- [ ] `T10` — Full gate
  - Files: —
  - Estimate: small
  - Kind: test
  - Depends: T3, T9
  - Notes: lint, typecheck, vitest, db:test, test:e2e (AC-20). Report the real output.

---

## Legend

- `[ ]` Pending
- `[~]` In Progress
- `[x]` Complete
- `[!]` Failed
