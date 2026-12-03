# Proposal: Foundation — app shell, database schema, auth and roles

**Created:** 2026-12-04
**Status:** 🟡 Draft

## Problem

The Fleet Maintenance System POC has an approved BRD (`docs/BRD.md`) and solution
architecture (`docs/ARCHITECTURE.md`), but no code. Every later module — vehicles,
maintenance, driver PWA, alerts, dashboards — depends on the same foundation:
a Next.js app that compiles, a Postgres schema with row-level security, working
logins, and a role-aware shell that routes a driver to the phone experience and
everyone else to the console.

Building that foundation badly is expensive to undo. The architecture puts the
critical business rules (odometer monotonicity, service-due recalculation, stock
deduction, alert levels) in Postgres functions and triggers, and protects every
table with RLS. Those decisions have to be laid down in migration 0001, not
retrofitted after five modules are written against a loose schema.

This is step 1 of the seven-step build plan in ARCHITECTURE.md §15.

## Proposed Solution

Deliver a running, demo-able skeleton with the whole data model in place:

1. **App scaffold** — Next.js (App Router) + TypeScript strict, Tailwind,
   shadcn/ui, the feature-folder layout from ARCHITECTURE.md §10, ESLint,
   Vitest and Playwright wired to `npm` scripts.
2. **Database migrations** — the full 16-table schema from ARCHITECTURE.md §5.1
   with UUID PKs, audit columns, enums, foreign keys and the four reporting
   views (§5.3), as SQL under `supabase/migrations/`.
3. **RLS policies** — `auth_role()` helper plus per-role, per-action policies for
   every table, written from the permission matrix in §6.2, deny by default.
4. **Core Postgres logic** — the triggers and functions from §7 that the later
   modules rely on: odometer guard, current-odometer update, `recalc_service_status`,
   stock deduction, issue-to-repair link, vehicle status, alert clearing.
5. **Auth and role routing** — Supabase Auth email/password, `@supabase/ssr`
   cookie sessions, middleware that sends `driver` to `/driver` and
   `owner`/`fleet_manager`/`editor` to `/app`, login page, sign-out, no public sign-up.
6. **Shells** — console layout (sidebar, header, alert bell placeholder) and the
   driver PWA layout (single-task screens, 48px targets), both empty of real
   features but navigable.
7. **Pure domain logic + unit tests** — service-due maths, alert-level thresholds
   and fuel consumption as plain TypeScript in `lib/domain/`, fully unit-tested
   with Vitest. These are the rules the Postgres functions implement, so the
   same cases are testable without a database.
8. **Seed data** — a small demo fleet so the shell is not empty.
9. **CI** — GitHub Actions running lint, typecheck and unit tests.

## Scope

### In Scope

- Next.js + TypeScript + Tailwind + shadcn/ui scaffold, feature-folder structure
- Complete SQL migrations: tables, enums, indexes, views, functions, triggers, RLS
- RLS policy tests under `supabase/tests/`
- Supabase Auth integration, middleware role routing, login and logout
- Console shell and driver PWA shell (layouts and navigation only)
- `lib/domain/` pure logic with Vitest unit tests
- `supabase/seed.sql` demo data
- GitHub Actions CI (lint, typecheck, unit tests)
- `.env.example` and a short `README.md` covering local setup

### Out of Scope

- Any feature CRUD screen: vehicles, maintenance, issues, trips, parts, alerts,
  dashboards, reports, users, settings, Excel import — these are changes 002–007
- The Serwist service worker and Dexie offline outbox (change 004, driver PWA)
- pg_cron scheduled jobs (change 005, alert engine)
- Deployment to Vercel or a hosted Supabase project
- Everything the BRD puts out of POC scope: orders, allocation, GPS, email/SMS,
  attachments, multi-language

## Impact

- **Files affected:** ~70 (estimated) — all new; no existing code to change
- **Complexity:** large
- **Risk:** medium — the schema and RLS matrix are hard to change later, which is
  exactly why they are front-loaded here and covered by policy tests

## Open Questions

1. **Database runtime.** The architecture specifies the Supabase CLI local stack,
   which needs Docker. This machine has Node 26 and npm, but no Docker, no
   Supabase CLI, no pnpm and no `gh`. How should the POC run?
   - (a) Install Docker Desktop + Supabase CLI and follow the architecture exactly.
   - (b) Point at a free hosted Supabase project in an EU region (needs the
     project URL and keys); migrations applied with the Supabase CLI over the network.
   - (c) Build the code and migrations now, defer any database runtime, and
     verify only what runs without a database (typecheck, lint, unit tests,
     component tests). Database tests stay red until (a) or (b) is in place.

   Recommendation: **(c) now, (b) before the client demo.** It keeps the build
   moving today and defers an install decision that is not reversible on a work laptop.

2. **Package manager.** CLAUDE.md and the architecture say pnpm; only npm is
   installed. Install pnpm via corepack, or switch the project to npm?
   Recommendation: **npm** — one less moving part for a single-developer POC, and
   nothing in the stack depends on pnpm. CLAUDE.md to be updated if agreed.

3. **Separate `drivers` table?** The architecture models drivers as `profiles`
   rows with `role = driver`, and defers driver records and licence expiry to
   Phase 2. Confirmed as-is for the POC?

4. **Unit for `start_fuel_level` / `end_fuel_level`.** The schema does not state
   whether these are litres or a tank fraction. The BRD asks drivers for a "fuel
   level" and separately computes fuel used from refuels. Proposing **litres**,
   consistent with `tank_capacity_l` and the l/100km calculation.

5. **BRD open questions 14.1–14.9** are still open with the client (service
   intervals, alert thresholds, trailers, Excel sheet). The foundation does not
   block on them: intervals and thresholds are rows in `service_rules` and
   `settings`, changeable without a migration.

---

**To proceed:** Review this proposal and approve to begin planning.
