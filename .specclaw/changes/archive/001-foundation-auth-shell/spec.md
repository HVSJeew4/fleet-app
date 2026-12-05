# Spec: Foundation — app shell, database schema, auth and roles

**Change:** 001-foundation-auth-shell
**Created:** 2026-12-04
**Status:** 🟡 Draft

## Overview

Step 1 of the seven-step build plan in `docs/ARCHITECTURE.md` §15: *"Foundation:
repo, Next.js, Tailwind, shadcn/ui, Supabase local, auth, roles, layouts, CI."*

This change delivers a Next.js application that compiles and runs, the complete
Postgres schema as migration SQL (tables, views, functions, triggers and RLS
policies), Supabase email/password authentication with role-based routing, an
empty-but-navigable console and driver shell, and the pure domain logic that the
Postgres functions mirror — unit-tested without a database.

No feature CRUD is in this change. The outcome is a skeleton that every later
module plugs into, with the irreversible decisions (schema shape, RLS matrix,
business-rule placement) made once and covered by tests.

**Database runtime decision (developer, 2026-12-04):** code and migrations are
written now; no database is provisioned yet. Acceptance criteria are split into
those verifiable today (AC-1 … AC-18) and those deferred until a Supabase project
exists (AC-D1 … AC-D6). The deferred set is not "skipped" — it is the entry gate
for change 002.

## Requirements

### Functional Requirements

#### Scaffold and tooling

- **FR-01:** The repository builds a Next.js App Router application with
  TypeScript in `strict` mode. `tsconfig.json` sets `"strict": true` and
  `"noUncheckedIndexedAccess": true`.
- **FR-02:** Tailwind CSS and shadcn/ui are configured, with the status colour
  tokens required by CLAUDE.md — green `ok`, amber `upcoming`/`due`, red
  `overdue`/`broken` — defined as theme tokens, not literal hex values in
  components.
- **FR-03:** The directory layout matches `docs/ARCHITECTURE.md` §10:
  `app/(auth)/login`, `app/app/*`, `app/driver/*`, `features/<module>/`,
  `components/ui/`, `lib/`, `offline/`, `supabase/{migrations,tests}`, `tests/e2e`.
- **FR-04:** `package.json` exposes the scripts named in CLAUDE.md: `dev`,
  `build`, `lint`, `typecheck`, `test`, `test:e2e`, `gen:types`.
- **FR-05:** ESLint and Prettier run clean over the whole repository.
- **FR-06:** Vitest is configured for unit tests and Playwright for end-to-end
  tests. Playwright may have zero specs in this change; its config must still
  load without error.

#### Database schema

- **FR-07:** A migration creates every enum named in `docs/ARCHITECTURE.md` §5.1:
  `user_role`, `vehicle_status`, `doc_type`, `maintenance_record_type`,
  `maintenance_category`, `performed_by`, `issue_severity`, `issue_status`,
  `trip_status`, `check_item`, `check_result`, `alert_level`, `alert_type`,
  `movement_type`.
- **FR-08:** A migration creates all 16 tables from §5.1 with the stated columns:
  `profiles`, `vehicles`, `vehicle_documents`, `maintenance_records`,
  `maintenance_parts`, `issues`, `trips`, `trip_checks`, `refuels`,
  `service_rules`, `service_status`, `alerts`, `parts`, `stock_movements`,
  `settings`, `audit_log`.
- **FR-09:** Every table except `settings` and `audit_log` uses a UUID primary
  key defaulting to `gen_random_uuid()`, and carries `created_at`, `created_by`,
  `updated_at`, `updated_by`. `profiles.id` is the Supabase auth user id.
  `settings` is keyed by `key text primary key` with a `jsonb` value.
- **FR-10:** Foreign keys enforce the relationships in §5.2. Deleting a vehicle
  is restricted while dependent rows exist; a vehicle is deactivated, not deleted.
- **FR-11:** Indexes exist on every foreign key and on the columns the list
  screens filter by: `vehicles(status)`, `maintenance_records(vehicle_id, date)`,
  `issues(status, severity)`, `trips(vehicle_id, status)`,
  `trips(driver_id, status)`, `alerts(level, cleared_at)`,
  `vehicle_documents(expiry_date)`.
- **FR-12:** The four reporting views from §5.3 exist: `v_trip_metrics`,
  `v_vehicle_costs_monthly`, `v_vehicle_summary`, `v_fleet_kpis`.
- **FR-13:** A partial unique index enforces "one open alert per source at a
  time" (§5.1, `alerts`): unique on `(alert_type, source_table, source_id)`
  where `cleared_at is null`.
- **FR-14:** A partial unique index enforces one open trip per driver and one
  open trip per vehicle: unique on `trips(driver_id)` and on `trips(vehicle_id)`
  where `status = 'open'`. This implements the BRD risk mitigation *"block
  starting a new trip until the last one is closed"* (`docs/BRD.md` §11).

#### Business logic in Postgres

Each rule from `docs/ARCHITECTURE.md` §7 is implemented as a function or trigger:

- **FR-15:** `fn_guard_odometer()` — a trip or refuel reading lower than the
  vehicle's last reading is still saved, but raises a `data_quality` alert.
  It never rejects the write.
- **FR-16:** `fn_update_current_odometer()` — on trip close,
  `vehicles.current_odometer_km` becomes the greater of the stored value and the
  trip's `end_odometer_km`. Never decreases.
- **FR-17:** `recalc_service_status(vehicle_id uuid)` — recomputes `service_status`
  rows after a trip closes or a service is logged. Next due = last done + interval,
  evaluated by kilometres and by months, whichever comes first.
- **FR-18:** `fn_alert_level()` — maps a service status to `ok`, `upcoming`,
  `due` or `overdue`, reading thresholds from `settings` rather than hard-coding
  them. Defaults: upcoming within 2,000 km or 30 days.
- **FR-19:** `fn_deduct_stock()` — an insert into `maintenance_parts` writes an
  `out` row in `stock_movements`, reduces `parts.qty_in_stock`, and raises a
  `low_stock` alert when the result is below `parts.min_stock`.
- **FR-20:** `fn_resolve_issue_on_repair()` — saving a `maintenance_records` row
  with a non-null `issue_id` sets that issue's status to `resolved`.
- **FR-21:** `fn_sync_vehicle_status()` — a `major` or `vehicle_stopped` issue
  sets the vehicle to `broken_down`; opening a trip sets `on_trip`; resolving the
  last open issue returns the vehicle to `on_trip` if a trip is open, otherwise
  `active`.
- **FR-22:** `fn_flag_fuel_anomaly()` — on trip close, if l/100km exceeds that
  vehicle's 90-day average by more than 20%, raise a `fuel_anomaly` alert.
  Suppressed when the vehicle has fewer than three closed trips in the window.
- **FR-23:** Alerts clear when their source is fixed: logging the service clears
  the service alert, updating a document's `expiry_date` clears the document
  alert, and restocking above `min_stock` clears the low-stock alert.
- **FR-24:** An `audit_log` trigger records `insert`, `update` and `delete` on
  `vehicles`, `maintenance_records`, `issues`, `trips`, `parts` and `profiles`,
  capturing `old_data`, `new_data` and `changed_by`.
- **FR-25:** A `set_audit_fields()` trigger populates `created_by`/`created_at`
  on insert and `updated_by`/`updated_at` on update from `auth.uid()`.

#### Row-level security

- **FR-26:** RLS is enabled on all 16 tables, with no permissive catch-all
  policy. Absence of a matching policy denies the operation.
- **FR-27:** `auth_role()` returns the caller's role from `profiles`, and
  `auth_is_active()` returns false for a deactivated profile. Both are
  `security definer` with a pinned `search_path`.
- **FR-28:** Policies implement the matrix in `docs/ARCHITECTURE.md` §6.2 exactly,
  one policy per table per action.
- **FR-29:** A driver may insert a `trips` row only where `driver_id = auth.uid()`,
  and may update only their own trip while `status = 'open'`.
- **FR-30:** A driver may read a vehicle only when it is the vehicle on their
  open trip, and may read only their own issues, trips, checks and refuels.
- **FR-31:** A deactivated profile (`is_active = false`) is denied every
  operation on every table.

#### Authentication and routing

- **FR-32:** Users sign in with email and password through Supabase Auth.
  There is no public sign-up route.
- **FR-33:** Sessions use secure HTTP-only cookies via `@supabase/ssr`.
- **FR-34:** Next.js middleware redirects by role: `driver` → `/driver`,
  `owner`/`fleet_manager`/`editor` → `/app`. An unauthenticated request to a
  protected route redirects to `/login`.
- **FR-35:** A driver requesting a console route, or a console user requesting a
  driver route, is redirected to their own area rather than shown a 403.
- **FR-36:** Sign-out clears the session and returns to `/login`.
- **FR-37:** A deactivated user is signed out and shown "This account is inactive"
  on the login page.

#### Shells

- **FR-38:** The console layout renders a left sidebar with the navigation from
  `docs/ARCHITECTURE.md` §9.2 — Dashboard, Vehicles, Maintenance, Issues, Trips,
  Alerts, Parts, Reports, Users, Settings, Import — a header with the user's name
  and role, an alert-bell placeholder, and a sign-out control. Items for screens
  not yet built render as disabled with a "Coming in a later change" tooltip.
- **FR-39:** Navigation items hidden from a role by §6.2 are not rendered: a
  driver never sees console navigation, and an `editor` sees no Users item.
- **FR-40:** The driver layout renders a single-task shell: current vehicle
  placeholder, a warnings area and large action buttons, with touch targets of
  at least 48px.
- **FR-41:** Both shells render correctly in light and dark mode and at the
  console (≥1280px), tablet (768px) and phone (375px) widths.

#### Domain logic (TypeScript)

- **FR-42:** `lib/domain/service-due.ts` computes the next due point and alert
  level from a last-done date, last-done odometer, current odometer, interval in
  km, interval in months and the configured thresholds — the same rule as
  FR-17/FR-18, in pure TypeScript with no I/O.
- **FR-43:** `lib/domain/fuel.ts` computes distance, fuel used and litres per
  100 km for a trip from its start/end odometer and its refuels.
- **FR-44:** `lib/domain/document-expiry.ts` maps a document expiry date and
  today's date to `ok`, `upcoming`, `due` or `expired`.
- **FR-45:** Every function in `lib/domain/` has Vitest unit tests covering the
  edge cases in this spec.

#### Seed and CI

- **FR-46:** `supabase/seed.sql` inserts a demo fleet: 4 users (one per role),
  8 vehicles across statuses, documents with a mix of valid, upcoming and
  expired dates, a parts catalogue with one item below `min_stock`, default
  `service_rules` from `docs/BRD.md` FR-ALR-02, and default `settings` rows.
- **FR-47:** A GitHub Actions workflow runs `lint`, `typecheck` and `test` on
  push and pull request, and fails the build on any error.
- **FR-48:** `.env.example` lists every environment variable the app reads, with
  no real values. `.env*.local` is git-ignored.

### Non-Functional Requirements

- **NFR-01:** TypeScript strict, no `any`, no `@ts-ignore` (CLAUDE.md rule 9).
- **NFR-02:** The service role key is referenced only in server-side modules.
  No module under `app/**/client*` or marked `"use client"` imports it
  (CLAUDE.md rule 6).
- **NFR-03:** Business rules live in Postgres functions; the TypeScript in
  `lib/domain/` exists for unit-testability and client-side display, and is
  never the sole enforcement point (CLAUDE.md rule 3).
- **NFR-04:** All schema changes are new migration files. No migration already
  committed is edited (CLAUDE.md rule 1).
- **NFR-05:** User-visible strings live in one module so a future locale can be
  added; English only for the POC.
- **NFR-06:** Console pages reach interactive in under 3 seconds on a warm cache
  (BRD §8, Performance).
- **NFR-07:** WCAG AA contrast for text and status colours in both themes;
  every form control has an associated label.
- **NFR-08:** Money is `numeric(12,2)`; distances are integer kilometres; fuel is
  `numeric(8,2)` litres. No floating-point money.

## Acceptance Criteria

Each criterion must pass for the change to be considered complete.

### Verifiable in this change

- **AC-1:** `npm run build` completes with no errors and no warnings.
- **AC-2:** `npm run typecheck` reports zero errors.
- **AC-3:** `npm run lint` reports zero errors and zero warnings.
- **AC-4:** `npm test` passes, with every `lib/domain/` function covered.
- **AC-5:** `npx playwright test --list` loads the config and exits 0.
- **AC-6:** Every migration file parses as valid PostgreSQL — verified by
  `pg_query`-style parse or, failing that, by a reviewed SQL lint pass.
- **AC-7:** Each of the 16 tables appears in a migration with a UUID PK (or the
  documented `settings` key), audit columns, and `enable row level security`.
- **AC-8:** Each of the 14 enums is created before first use.
- **AC-9:** Every rule in `docs/ARCHITECTURE.md` §7 maps to a named function or
  trigger in the migrations — a checklist in `design.md` with no unmapped row.
- **AC-10:** Every cell of the §6.2 permission matrix maps to a policy — a
  checklist in `design.md` with no unmapped cell.
- **AC-11:** Repository-wide grep finds no `SUPABASE_SERVICE_ROLE_KEY` in any
  file that is, or is imported by, a `"use client"` module.
- **AC-12:** Repository-wide grep finds no literal colour hex in `app/**`,
  `features/**` or `components/**` outside the theme definition.
- **AC-13:** Repository-wide grep finds no `: any`, `as any` or `@ts-ignore`.
- **AC-14:** `service-due` unit tests cover: km interval reached first; month
  interval reached first; both on the same day; never serviced (falls back to
  `purchase_date`); odometer unchanged since last service; interval of zero or
  null treated as "not scheduled by that dimension".
- **AC-15:** `fuel` unit tests cover: no refuels; one refuel; several refuels;
  zero distance; end odometer lower than start.
- **AC-16:** `document-expiry` unit tests cover: expiry in the past, today,
  inside the threshold, outside the threshold, and null.
- **AC-17:** The console shell renders at 1280px, 768px and 375px in both
  themes without horizontal overflow — confirmed by Playwright screenshots or
  manual check recorded in `verify-report.md`.
- **AC-18:** `.env.example` exists and `git check-ignore .env.local` succeeds.

### Deferred until a Supabase project exists (entry gate for change 002)

- **AC-D1:** `supabase db reset` applies every migration and the seed with no
  error.
- **AC-D2:** `supabase test db` passes the RLS suite — at minimum one allow case
  and one deny case per role per table.
- **AC-D3:** Signing in as each of the four seeded roles lands on the correct
  shell.
- **AC-D4:** A driver's direct query for another driver's trip returns zero rows.
- **AC-D5:** Deactivating a profile denies that user every operation.
- **AC-D6:** Closing a trip with a higher end odometer raises the vehicle's
  `current_odometer_km`; closing one with a lower reading leaves it unchanged
  and creates a `data_quality` alert.

## Edge Cases

- **EC-01: Odometer goes backwards.** Save the reading, do not reject it, raise a
  `data_quality` alert. Drivers mistype; losing the submission is worse than
  storing a flagged one (BRD §11).
- **EC-02: Driver starts a trip without closing the last one.** The partial
  unique index (FR-14) rejects it; the UI must surface "Close your previous
  trip first", not a database error.
- **EC-03: Vehicle has never been serviced.** `service_status.last_done_date`
  and `last_done_km` are null. Fall back to `vehicles.purchase_date` and
  odometer `0`. If `purchase_date` is also null, the rule is `ok` and reported
  as "no baseline".
- **EC-04: Service rule has only a km interval, or only a month interval.**
  Evaluate only the populated dimension. Both null means the rule is inactive.
- **EC-05: Document with no expiry date.** Never alerts; shown as "no expiry
  recorded", not as "ok".
- **EC-06: Vehicle-level rule and type-level rule both match.** The vehicle-level
  rule wins (ARCHITECTURE §5.1).
- **EC-07: Part used when stock is already zero.** Allow the maintenance record —
  the repair happened — and let stock go negative, raising a `low_stock` alert.
  Blocking the record would lose repair history.
- **EC-08: Duplicate alert for the same source.** The partial unique index
  (FR-13) collapses it; the trigger upgrades the existing alert's level instead
  of inserting a second row.
- **EC-09: Acknowledged alert whose source worsens.** Re-raise it: clear
  `acknowledged_at` when the level increases, so an acknowledged "upcoming"
  does not hide an "overdue".
- **EC-10: Trip closed with end odometer equal to start.** Distance zero;
  l/100km is undefined, not zero. Fuel anomaly check is skipped.
- **EC-11: Refuel recorded after the trip is closed.** Permitted for the Fleet
  Manager (the "Read, correct" cell in §6.2), denied for the driver.
- **EC-12: User's profile row is missing after auth.** Treat as unauthorised,
  sign out, and log it — an auth user with no profile must not reach either shell.
- **EC-13: Clock and timezone.** Alert thresholds are evaluated in
  `Europe/Rome`; timestamps are stored as `timestamptz`.
- **EC-14: Two tabs, two roles.** Session is cookie-based, so the last sign-in
  wins; middleware re-checks the role on every request rather than trusting a
  cached client value.

## Dependencies

- `docs/BRD.md` — functional source of truth.
- `docs/ARCHITECTURE.md` — §5 data model, §6 security, §7 business logic, §9 UI,
  §10 structure, §15 build plan.
- `CLAUDE.md` — the ten always-rules and the UI rules.
- Node 26 and npm 11 (present). No Docker, Supabase CLI, pnpm or `gh` on this
  machine — see Notes.
- A Supabase project (EU region) is required before AC-D1 … AC-D6 can run.
  Not a blocker for this change.

## Notes

- **Package manager:** CLAUDE.md and the architecture name pnpm. Only npm is
  installed, and corepack is unavailable. Proposal open question 2 recommended
  npm; approved as written. CLAUDE.md is updated as part of this change.
- **Fuel level unit:** `start_fuel_level` / `end_fuel_level` are litres, for
  consistency with `tank_capacity_l` (proposal open question 4).
- **Drivers are `profiles` rows** with `role = 'driver'`; a separate `drivers`
  table with licence expiry is Phase 2 (proposal open question 3).
- **Still open with the client** (BRD §14): real service intervals, alert
  thresholds, trailer handling, and the existing Excel sheet. None blocks this
  change — intervals live in `service_rules` rows and thresholds in `settings`
  rows, both changeable without a migration.
