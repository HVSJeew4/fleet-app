# Tasks: Foundation — app shell, database schema, auth and roles

**Change:** 001-foundation-auth-shell
**Created:** 2026-12-04
**Total Tasks:** 18

## Summary

Eighteen tasks in five waves, ordered so each wave ends somewhere reviewable.

Wave 1 lays the SQL down first — schema, triggers, RLS — because those are the
decisions that are expensive to reverse. Wave 2 builds the pure TypeScript
domain logic, which is the only part of this change that can be fully executed
and tested on this machine today. Wave 3 scaffolds the app. Wave 4 adds auth and
the two shells. Wave 5 closes with seed data, CI and documentation.

Waves run in order; tasks inside a wave are independent unless `Depends` says
otherwise.

## Tasks

### Wave 1 — Database schema, business logic and RLS

- [ ] `T1` — Extensions and enums
  - Files: `supabase/migrations/0001_extensions_and_enums.sql`
  - Estimate: small
  - Kind: migration
  - Notes: `pgcrypto` for `gen_random_uuid()`. All 14 enums from spec FR-07,
    created before any table references them.

- [ ] `T2` — Core tables, keys, indexes
  - Files: `supabase/migrations/0002_core_tables.sql`
  - Estimate: large
  - Kind: migration
  - Depends: T1
  - Notes: 16 tables per ARCHITECTURE §5.1 (spec FR-08…FR-11). UUID PKs, audit
    columns, FKs `on delete restrict` for vehicles. Indexes per FR-11. Partial
    unique indexes per FR-13 (one open alert per source) and FR-14 (one open
    trip per driver and per vehicle). `maintenance_records.total_cost` generated.
    `numeric(12,2)` money, integer km, `numeric(8,2)` litres (NFR-08).

- [ ] `T3` — Audit fields and audit log
  - Files: `supabase/migrations/0003_audit.sql`
  - Estimate: medium
  - Kind: migration
  - Depends: T2
  - Notes: `set_audit_fields()` (FR-25) on every table with audit columns;
    `fn_write_audit()` (FR-24) on vehicles, maintenance_records, issues, trips,
    parts, profiles. `audit_log` is append-only.

- [ ] `T4` — Business-rule functions
  - Files: `supabase/migrations/0004_functions.sql`
  - Estimate: large
  - Kind: migration
  - Depends: T2
  - Notes: FR-15…FR-23 — `fn_guard_odometer`, `fn_update_current_odometer`,
    `recalc_service_status`, `fn_alert_level`, `fn_deduct_stock`,
    `fn_resolve_issue_on_repair`, `fn_sync_vehicle_status`,
    `fn_flag_fuel_anomaly`, `fn_clear_alerts_for_source`. Thresholds read from
    `settings`, never hard-coded (FR-18). Handle EC-03 (never serviced),
    EC-04 (single-dimension rules), EC-06 (vehicle rule beats type rule),
    EC-07 (stock may go negative), EC-08/EC-09 (upgrade alerts in place and
    un-acknowledge on escalation), EC-10 (zero distance skips anomaly check).

- [ ] `T5` — Triggers binding functions to tables
  - Files: `supabase/migrations/0005_triggers.sql`
  - Estimate: medium
  - Kind: migration
  - Depends: T3, T4
  - Notes: bindings exactly as listed in the design's AC-9 checklist. Trip-close
    triggers fire on `status` transitioning to `closed`, not on every update.

- [ ] `T6` — Reporting views
  - Files: `supabase/migrations/0006_views.sql`
  - Estimate: medium
  - Kind: migration
  - Depends: T2
  - Notes: `v_trip_metrics`, `v_vehicle_costs_monthly`, `v_vehicle_summary`,
    `v_fleet_kpis` (FR-12). Zero-distance trips report null l/100km, not zero
    and not a division error (EC-10).

- [ ] `T7` — RLS helpers, enablement and policies
  - Files: `supabase/migrations/0007_rls.sql`
  - Estimate: large
  - Kind: migration
  - Depends: T2
  - Notes: `auth_role()` and `auth_is_active()`, both `security definer` with a
    pinned `search_path` (FR-27). RLS enabled on all 16 tables with no
    catch-all (FR-26). One policy per cell of the design's AC-10 checklist.
    Every policy gated on `auth_is_active()` (FR-31). Driver scoping per FR-29,
    FR-30. `fleet_manager` cannot modify an `owner` profile row.

- [ ] `T8` — RLS policy tests
  - Files: `supabase/tests/010_helpers.sql`, `supabase/tests/020_rls_vehicles.sql`,
    `supabase/tests/030_rls_maintenance.sql`, `supabase/tests/040_rls_trips_issues.sql`,
    `supabase/tests/050_rls_parts_settings.sql`, `supabase/tests/060_rls_profiles.sql`
  - Estimate: large
  - Kind: test
  - Depends: T7
  - Notes: pgTAP. At minimum one allow and one deny case per role per table
    (ARCHITECTURE §6.3). Must include AC-D4 (driver cannot read another
    driver's trip) and AC-D5 (inactive profile denied everywhere). These cannot
    run on this machine — they are written now and gated as AC-D2.

### Wave 2 — Pure domain logic and unit tests

- [ ] `T9` — Threshold defaults and settings parsing
  - Files: `lib/domain/thresholds.ts`, `lib/domain/thresholds.test.ts`
  - Estimate: small
  - Kind: impl
  - Notes: typed defaults (upcoming within 2,000 km or 30 days) and a parser for
    `settings` rows that falls back safely on a missing or malformed value.

- [ ] `T10` — Service-due arithmetic
  - Files: `lib/domain/service-due.ts`, `lib/domain/service-due.test.ts`
  - Estimate: medium
  - Kind: impl
  - Depends: T9
  - Notes: FR-42. Mirrors `recalc_service_status` + `fn_alert_level`. Tests must
    cover every case in AC-14: km first, months first, both same day, never
    serviced, odometer unchanged, zero/null interval. Pure — no I/O, no `Date.now()`
    (today is a parameter).

- [ ] `T11` — Fuel and distance arithmetic
  - Files: `lib/domain/fuel.ts`, `lib/domain/fuel.test.ts`
  - Estimate: medium
  - Kind: impl
  - Notes: FR-43. Tests cover AC-15: no refuels, one refuel, several refuels,
    zero distance, end odometer below start. Zero distance yields null l/100km,
    never a division by zero (EC-10).

- [ ] `T12` — Document expiry levels
  - Files: `lib/domain/document-expiry.ts`, `lib/domain/document-expiry.test.ts`
  - Estimate: small
  - Kind: impl
  - Depends: T9
  - Notes: FR-44. Tests cover AC-16, including a null expiry, which is
    "no expiry recorded" and never alerts (EC-05).

### Wave 3 — Application scaffold

- [ ] `T13` — Next.js, TypeScript, Tailwind, shadcn/ui, lint, test configs
  - Files: `package.json`, `tsconfig.json`, `next.config.ts`,
    `tailwind.config.ts`, `postcss.config.mjs`, `components.json`,
    `eslint.config.mjs`, `.prettierrc`, `vitest.config.ts`,
    `playwright.config.ts`, `app/globals.css`, `app/layout.tsx`,
    `features/.gitkeep`, `offline/.gitkeep`, `tests/e2e/.gitkeep`
  - Estimate: large
  - Kind: config
  - Notes: FR-01…FR-06. Strict TS with `noUncheckedIndexedAccess`. ESLint bans
    `any` and `@ts-ignore` (AC-13). Status colours as theme tokens, both themes
    (FR-02, AC-12). npm, not pnpm — design decision 1. Directory layout per
    ARCHITECTURE §10 (FR-03).

- [ ] `T14` — Supabase clients and auth helpers
  - Files: `lib/supabase/server.ts`, `lib/supabase/client.ts`,
    `lib/supabase/admin.ts`, `lib/supabase/middleware.ts`, `lib/auth.ts`,
    `lib/database.types.ts`, `lib/strings.ts`
  - Estimate: medium
  - Kind: impl
  - Depends: T13
  - Notes: `admin.ts` imports `server-only` and is the only module touching the
    service-role key (NFR-02, AC-11). `database.types.ts` is hand-written from
    the migrations until `gen:types` can run against a real project — mark it so.
    `lib/strings.ts` holds every user-visible string (NFR-05).

### Wave 4 — Auth, routing and shells

- [ ] `T15` — Login, sign-out and role routing
  - Files: `app/(auth)/login/page.tsx`, `app/(auth)/login/actions.ts`,
    `middleware.ts`, `app/page.tsx`
  - Estimate: medium
  - Kind: impl
  - Depends: T14
  - Notes: FR-32…FR-37. No public sign-up route. Zod on the server (CLAUDE.md
    rule 5). Inactive user → signed out with "This account is inactive" (FR-37).
    Cross-area request redirects rather than 403s (FR-35). Missing profile row
    is unauthorised, not a crash (EC-12). Middleware re-checks role per request
    (EC-14).

- [ ] `T16` — Console shell
  - Files: `app/app/layout.tsx`, `app/app/dashboard/page.tsx`,
    `components/nav/sidebar.tsx`, `components/nav/nav-item.tsx`,
    `components/nav/user-menu.tsx`, `components/ui/*`
  - Estimate: large
  - Kind: impl
  - Depends: T15
  - Notes: FR-38, FR-39, FR-41. Navigation from ARCHITECTURE §9.2. Unbuilt
    screens render disabled with a "Coming in a later change" tooltip. Items
    hidden by role are not rendered at all — an editor sees no Users item.
    Light and dark, 1280/768/375 without overflow (AC-17). WCAG AA (NFR-07).

- [ ] `T17` — Driver shell
  - Files: `app/driver/layout.tsx`, `app/driver/page.tsx`
  - Estimate: medium
  - Kind: impl
  - Depends: T15
  - Notes: FR-40, FR-41. One task per screen, ≥48px targets, high contrast for
    sunlight (ARCHITECTURE §9.1). Placeholders only — the PWA manifest, service
    worker and offline outbox are change 004.

### Wave 5 — Seed, CI and documentation

- [ ] `T18` — Seed data, CI workflow, env example, README and CLAUDE.md update
  - Files: `supabase/seed.sql`, `.github/workflows/ci.yml`, `.env.example`,
    `README.md`, `CLAUDE.md`, `.gitignore`
  - Estimate: medium
  - Kind: config
  - Depends: T7, T13
  - Notes: FR-46…FR-48. Seed: 4 users one per role, 8 vehicles across statuses,
    documents valid/upcoming/expired, parts with one below `min_stock`, the
    seven default service rules from BRD FR-ALR-02, default `settings`.
    Obviously fictional registrations plus a demo-data header comment (design
    risk). CI runs lint, typecheck, test. `CLAUDE.md`: pnpm → npm, and record
    the deferred-database decision. `.gitignore`: add `.specclaw/.update-check`.

---

## Legend

- `[ ]` Pending
- `[~]` In Progress
- `[x]` Complete
- `[!]` Failed
