# Tasks: Driver trips with offline outbox

**Change:** 005-driver-trips-offline
**Created:** 2026-12-15
**Total Tasks:** 8

## Summary

This change follows the same wave shape as 003 and 004:

- **Wave 1:** the SQL and its tests, dry-run in rolled-back transactions.
- **Wave 2:** the live apply, between reconciliation snapshots.
- **Wave 3:** the server and offline core (schemas, actions, outbox), plus the
  PWA plumbing.
- **Wave 4:** the driver screens, the console check summary and the e2e tests.

## Tasks

### Wave 1 — SQL

- [x] `T1` — Migration 0016: the driver read functions and tightened insert policies
  - Files: supabase/migrations/0016_driver_trips.sql
  - Estimate: medium
  - Kind: migration
  - Notes:
    - Follow design D1 and D2.
    - Recreate each policy with every 0007 condition plus the new one.
    - Revoke execute from public and anon.
    - The header gives the reverse SQL. Write no data.
- [x] `T2` — pgTAP 110_driver_trips.sql
  - Files: supabase/tests/110_driver_trips.sql
  - Depends: T1
  - Estimate: medium
  - Kind: test
  - Notes:
    - Cover AC-1 … AC-7.
    - Close driver1's seeded open trip inside the test transaction before
      AC-1.
    - Dry-run every suite with 0016 inlined (the scratchpad technique from
      004). The full suite must pass before Wave 2.

### Wave 2 — Live apply

- [x] `T3` — Apply 0016 live and regenerate the types
  - Files: lib/database.types.ts, lib/db.ts
  - Depends: T2
  - Estimate: small
  - Kind: config
  - Notes:
    - **The user must give an explicit go-ahead first.**
    - Take before and after snapshots of the trips, refuels and trip_checks
      counts and the policies.
    - Then `npm run db:test`, then `npm run gen:types:remote`.
    - Add the aliases TripOptionRow and DriverHistoryRow.

### Wave 3 — Core

- [ ] `T4` — Schemas and idempotent actions for start, refuel and end
  - Files:
    - features/trips/schema.ts, features/trips/schema.test.ts
    - features/trips/actions.ts, features/trips/actions.test.ts
    - features/refuels/schema.ts, features/refuels/schema.test.ts
    - features/refuels/actions.ts, features/refuels/actions.test.ts
    - features/trips/driver-queries.ts
    - lib/auth.ts, lib/strings.ts
  - Depends: T3
  - Estimate: large
  - Kind: impl
  - Notes:
    - Follow FR-6 … FR-8 and FR-18, and design D5, D6 and D8.
    - The actions return an ActionResult and never redirect.
    - Covers AC-10 and AC-11.
- [ ] `T5` — Offline outbox core and Dexie adapter
  - Files:
    - offline/outbox-core.ts, offline/outbox-core.test.ts
    - offline/db.ts, offline/use-outbox.ts
    - vitest.config.ts, package.json
  - Depends: T4 (the ActionResult type)
  - Estimate: medium
  - Kind: impl
  - Notes:
    - Follow FR-9 … FR-11 and design D4. Add `dexie`.
    - Covers AC-8 and AC-9.
- [x] `T6` — PWA: manifest, icons and the Serwist worker
  - Files:
    - app/manifest.ts, app/sw.ts, next.config.ts
    - public/icons/icon-192.png, public/icons/icon-512.png
    - package.json
  - Estimate: medium
  - Kind: config
  - Notes:
    - Follow FR-19 and design D7.
    - `npm run build` must succeed and emit the worker.
    - If `@serwist/turbopack` fails, use the hand-written fallback and note it
      in status.md.

### Wave 4 — Screens and journeys

- [ ] `T7` — Driver app screens and the console check summary
  - Files:
    - features/trips/components/driver/*.tsx
    - app/driver/page.tsx, app/driver/layout.tsx
    - features/trips/queries.ts, features/trips/components/trips-section.tsx
    - lib/strings.ts
  - Depends: T4, T5, T6
  - Estimate: large
  - Kind: impl
  - Notes:
    - Follow FR-12 … FR-17 and FR-20, and design D3 and D9.
    - Targets are at least 48 px and readings use numeric keypads.
    - Add `data-testid` hooks for the e2e tests.
- [ ] `T8` — E2E driver journeys and the full gate
  - Files: tests/e2e/driver.spec.ts
  - Depends: T7
  - Estimate: medium
  - Kind: test
  - Notes:
    - Covers AC-12 … AC-16, then the AC-17 gate: lint, typecheck, vitest,
      db:test, e2e and build.
