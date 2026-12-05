# Design: Foundation — app shell, database schema, auth and roles

**Change:** 001-foundation-auth-shell
**Created:** 2026-12-04

## Technical Approach

Build bottom-up, because every later module depends on the schema being right:

1. **SQL first.** Write the migrations before any TypeScript. The schema, the
   triggers and the RLS matrix are the expensive things to change later; the app
   code is cheap by comparison. Migrations are numbered and never edited after
   commit (CLAUDE.md rule 1).
2. **Pure domain logic second.** `lib/domain/` mirrors the Postgres rules in
   TypeScript. This is the only part of the system fully testable today without
   a database, so it carries the real unit-test weight of this change.
3. **App scaffold and shells third.** Next.js, Tailwind, shadcn/ui, layouts and
   navigation — structure only, no feature screens.
4. **Auth and middleware last**, because it needs both the `profiles` table
   shape and the shells to route into.

Migrations are split by concern rather than dumped into one file, so a later
change can add a table without touching policy or trigger files:

| Migration | Contents |
|---|---|
| `0001_extensions_and_enums.sql` | `pgcrypto`, the 14 enums |
| `0002_core_tables.sql` | 16 tables, FKs, indexes, partial unique indexes |
| `0003_audit.sql` | `set_audit_fields()`, `audit_log` trigger, attachments |
| `0004_functions.sql` | the §7 business-rule functions |
| `0005_triggers.sql` | triggers binding those functions to tables |
| `0006_views.sql` | the four reporting views |
| `0007_rls.sql` | `auth_role()`, `auth_is_active()`, enable RLS, all policies |

### Why the business rules sit in Postgres

`docs/ARCHITECTURE.md` §7 states: *"Critical rules live in Postgres functions and
triggers, so they hold true whichever screen or future integration writes the
data."* `CLAUDE.md` rule 3 repeats it: *"Critical business rules live in Postgres
functions/triggers (odometer, service due, stock, alerts, vehicle status). UI
never duplicates them."*

This has a consequence worth stating plainly: `lib/domain/` is **not** a second
enforcement point. It exists so the same arithmetic can be unit-tested fast and
displayed client-side ("next service in 1,400 km"). The database is authoritative.
Where the two disagree, the database wins and the TypeScript is the bug.

### Why the deferred acceptance criteria are not "skipped"

Without Docker or a hosted project, nothing that needs a running Postgres can be
executed. Rather than claim RLS works because it was written carefully, AC-D1 …
AC-D6 are recorded as an explicit gate that must pass before change 002 begins.
`verify-report.md` will state which criteria ran and which did not.

## Architecture

```
Browser
  ├─ /login                 (auth)/login — server action, no public sign-up
  ├─ /app/*                 console shell — owner, fleet_manager, editor
  └─ /driver/*              driver shell — driver (PWA from change 004)
        │
        ▼
  middleware.ts             session refresh + role routing on every request
        │
        ▼
  Next.js server            server components read; server actions write
    lib/supabase/server.ts    cookie-bound client, caller's RLS applies
    lib/supabase/admin.ts     service-role client, server-only, user creation
    lib/domain/*              pure arithmetic, no I/O
        │
        ▼
  Supabase Postgres (EU)
    RLS policies            deny by default, one policy per table per action
    triggers + functions    odometer, service due, stock, alerts, status, audit
    views                   v_trip_metrics, v_vehicle_costs_monthly,
                            v_vehicle_summary, v_fleet_kpis
```

Reads go straight from server components through the cookie-bound client, so RLS
applies to the signed-in user. Writes go through server actions that validate
with Zod before touching the database (CLAUDE.md rule 5). The service-role client
exists only for creating users, which cannot be done as the caller.

## File Changes Map

| File | Action | Description |
|------|--------|-------------|
| `package.json` | Create | Deps and the seven npm scripts |
| `tsconfig.json` | Create | Strict, `noUncheckedIndexedAccess`, path aliases |
| `next.config.ts` | Create | App Router config, security headers |
| `tailwind.config.ts` | Create | Theme tokens incl. status colours |
| `postcss.config.mjs` | Create | Tailwind pipeline |
| `components.json` | Create | shadcn/ui config |
| `eslint.config.mjs` | Create | Flat config; bans `any`, `@ts-ignore` |
| `.prettierrc` | Create | Formatting |
| `vitest.config.ts` | Create | Unit tests, coverage thresholds |
| `playwright.config.ts` | Create | E2E config; no specs yet |
| `.env.example` | Create | Every env var the app reads, no values |
| `.gitignore` | Modify | Add `.specclaw/.update-check` |
| `README.md` | Create | Local setup, scripts, DB-not-yet-provisioned note |
| `CLAUDE.md` | Modify | pnpm → npm; record the DB-deferred decision |
| `app/layout.tsx` | Create | Root layout, theme provider, fonts |
| `app/globals.css` | Create | Tailwind layers, CSS vars for both themes |
| `app/page.tsx` | Create | Redirects by role, or to `/login` |
| `app/(auth)/login/page.tsx` | Create | Login form |
| `app/(auth)/login/actions.ts` | Create | Sign-in server action, Zod-validated |
| `app/app/layout.tsx` | Create | Console shell: sidebar, header, bell, sign-out |
| `app/app/dashboard/page.tsx` | Create | Placeholder landing page |
| `app/driver/layout.tsx` | Create | Driver shell: single-task, 48px targets |
| `app/driver/page.tsx` | Create | Driver home placeholder |
| `middleware.ts` | Create | Session refresh and role routing |
| `lib/supabase/server.ts` | Create | Cookie-bound server client |
| `lib/supabase/client.ts` | Create | Browser client, anon key only |
| `lib/supabase/admin.ts` | Create | Service-role client, `server-only` import |
| `lib/supabase/middleware.ts` | Create | Session refresh helper |
| `lib/auth.ts` | Create | `getSessionUser()`, `requireRole()` |
| `lib/database.types.ts` | Create | Generated types; hand-written placeholder until `gen:types` can run |
| `lib/domain/service-due.ts` | Create | Next-due and alert-level arithmetic |
| `lib/domain/fuel.ts` | Create | Distance, fuel used, l/100km |
| `lib/domain/document-expiry.ts` | Create | Expiry → level |
| `lib/domain/thresholds.ts` | Create | Threshold defaults and `settings` parsing |
| `lib/domain/*.test.ts` | Create | Vitest suites for the above |
| `lib/strings.ts` | Create | All user-visible English strings |
| `components/ui/*` | Create | shadcn primitives actually used by the shells |
| `components/nav/*` | Create | Sidebar, nav item, role filtering |
| `features/.gitkeep` | Create | Feature folders arrive with their changes |
| `offline/.gitkeep` | Create | Dexie outbox arrives in change 004 |
| `supabase/migrations/0001…0007_*.sql` | Create | See the table above |
| `supabase/seed.sql` | Create | Demo fleet |
| `supabase/tests/*.sql` | Create | pgTAP RLS suites, one per role group |
| `tests/e2e/.gitkeep` | Create | Playwright journeys arrive with their changes |
| `.github/workflows/ci.yml` | Create | lint, typecheck, test |

## Data Model Changes

The complete schema from `docs/ARCHITECTURE.md` §5.1 is created in this change.
Deviations from the document, all deliberate:

| Deviation | Reason |
|---|---|
| `trips.start_fuel_level` / `end_fuel_level` are `numeric(8,2)` litres | §5.1 does not state a unit; litres is consistent with `tank_capacity_l` and the l/100km calculation (spec Notes) |
| Partial unique index on one open trip per driver and per vehicle | Implements the BRD §11 mitigation *"block starting a new trip until the last one is closed"*; the document states the rule but not the mechanism |
| Partial unique index on open alerts | §5.1 states *"One open alert per source at a time"* as a note; this enforces it |
| `settings` keyed by `text`, no UUID or audit columns | §5.1 gives it `key, value (jsonb)`; a surrogate key would add nothing |
| `audit_log` has no `updated_*` columns | It is append-only by construction |
| `maintenance_records.total_cost` is a generated column | `parts_cost + labour_cost`; storing it independently invites drift |
| `vehicles` is soft-deleted via `status = 'inactive'` | BRD FR-VEH-01 says *deactivate*, not delete; FKs are `on delete restrict` |

### AC-9 checklist — every §7 rule maps to an implementation

| §7 rule | Implementation | Bound to |
|---|---|---|
| Odometer can't go backwards | `fn_guard_odometer()` | `trips` before ins/upd, `refuels` before ins |
| Update current odometer | `fn_update_current_odometer()` | `trips` after update when `status → closed` |
| Recalculate service due | `recalc_service_status(uuid)` | called by trip-close and maintenance-insert triggers |
| Alert levels | `fn_alert_level()` | called by `recalc_service_status` and the nightly job |
| Stock deduction | `fn_deduct_stock()` | `maintenance_parts` after insert |
| Issue to repair link | `fn_resolve_issue_on_repair()` | `maintenance_records` after insert/update |
| Vehicle status | `fn_sync_vehicle_status()` | `issues` after ins/upd, `trips` after ins/upd |
| Fuel anomaly | `fn_flag_fuel_anomaly()` | `trips` after update when `status → closed` |
| Alert clearing | `fn_clear_alerts_for_source()` | called by the service, document and stock triggers |
| *(spec FR-24)* Audit log | `fn_write_audit()` | 6 tables, after ins/upd/del |
| *(spec FR-25)* Audit fields | `set_audit_fields()` | every table with audit columns, before ins/upd |

No row in §7 is unmapped.

### AC-10 checklist — every §6.2 matrix cell maps to a policy

Policy naming: `<table>_<role>_<action>`. `all` denotes select+insert+update+delete.

| Resource | Owner | Fleet Manager | Editor | Driver |
|---|---|---|---|---|
| `vehicles`, `vehicle_documents` | `_owner_select`, `_owner_insert`, `_owner_update` | `_fm_all` | `_editor_select`, `_editor_insert`, `_editor_update` | `_driver_select` (own open trip's vehicle, FR-30) |
| `maintenance_records`, `maintenance_parts` | `_owner_select` | `_fm_all` | `_editor_select`, `_editor_insert`, `_editor_update` | *(none — deny by default)* |
| `issues` | `_owner_select` | `_fm_select`, `_fm_insert`, `_fm_update` | `_editor_select`, `_editor_insert`, `_editor_update` | `_driver_insert` (own), `_driver_select` (own) |
| `trips`, `trip_checks`, `refuels` | `_owner_select` | `_fm_select`, `_fm_update` | `_editor_select` | `_driver_insert` (own), `_driver_select` (own), `_driver_update` (own + `status='open'`) |
| `service_rules`, `settings` | `_owner_select` | `_fm_select`, `_fm_insert`, `_fm_update` | `_editor_select` | *(none)* |
| `alerts` | `_owner_select`, `_owner_ack` | `_fm_select`, `_fm_ack` | `_editor_select`, `_editor_ack` | `_driver_select` (own open trip's vehicle) |
| `parts`, `stock_movements` | `_owner_select` | `_fm_select`, `_fm_insert`, `_fm_update` | `_editor_select`, `_editor_insert`, `_editor_update` | *(none)* |
| `profiles` | `_owner_all` | `_fm_all` (cannot touch an `owner` row) | `_editor_select_self` | `_driver_select_self` |
| `service_status`, `audit_log` | `_owner_select` | `_fm_select` | `_editor_select` | *(none)* |

Three cross-cutting rules sit above the matrix:

- `_ack` policies are `update` policies restricted to the acknowledgement columns
  via a `with check` that forbids changing anything else.
- Every policy is additionally gated on `auth_is_active()` (FR-31).
- `fleet_manager` may not modify an `owner` profile row (§6.2, "Manage (not Owner)").

No cell of the matrix is unmapped.

## API Changes

No public HTTP API in this change. The surfaces introduced are:

| Surface | Kind | Auth | Notes |
|---|---|---|---|
| `signIn(formData)` | Server action | Public | Zod-validated; rejects inactive profiles (FR-37) |
| `signOut()` | Server action | Session | Clears cookies, redirects to `/login` |
| `getSessionUser()` | Server helper | Session | Returns user + profile, or null |
| `requireRole(roles)` | Server helper | Session | Redirects rather than throwing |

`app/api/` (export endpoints, §10) arrives with change 006.

## Key Decisions

1. **npm, not pnpm.** Only npm is installed and corepack is unavailable.
   Nothing in the stack needs pnpm. `CLAUDE.md` is updated in this change so the
   document and the repository agree. *(Proposal Q2, approved as written.)*

2. **Seven migration files, not one.** Separating enums, tables, audit,
   functions, triggers, views and RLS means a later change can add a table
   without reopening the policy file — and a reviewer can read the RLS matrix in
   one place.

3. **`lib/domain/` duplicates the arithmetic, deliberately — but not the
   authority.** CLAUDE.md rule 3 forbids the UI duplicating business rules. The
   resolution: Postgres enforces, TypeScript computes for display and for fast
   unit tests. No write path depends on the TypeScript result. This is the one
   place where the rule is bent, and it is bent knowingly; see "Risks".

4. **Odometer violations are stored, not rejected.** Architecture §7 says
   *"save it but raise a data-quality alert"*. A driver on a motorway who
   mistypes must not lose the submission — losing the trip log is a worse
   failure than storing a flagged one (BRD §11).

5. **Negative stock is permitted.** The repair physically happened; refusing the
   maintenance record to protect an inventory count would lose repair history,
   which is the system's whole purpose (EC-07).

6. **Alerts are upgraded in place, never duplicated.** A partial unique index
   plus an upgrade-on-conflict trigger. An acknowledged alert whose level rises
   is un-acknowledged, so an acknowledged "upcoming" cannot mask an "overdue"
   (EC-08, EC-09).

7. **`total_cost` is a generated column.** Two sources of truth for a number the
   Owner makes decisions on is a defect waiting to happen.

8. **Middleware re-checks the role on every request.** Cheap, and it removes a
   whole class of stale-session bugs (EC-14).

9. **Driver vehicle visibility is scoped to the open trip.** §6.2 says a driver
   reads "basic info, active vehicles". Scoping to the vehicle on their open trip
   is tighter and matches the BRD, which gives drivers no fleet-wide view.
   *Flagged for client confirmation — a driver between trips currently sees no
   vehicle at all.*

10. **The schema is built in full now, ahead of the screens that use it.**
    Front-loading the irreversible decisions is the entire reason change 001 is
    large. Splitting it would mean writing modules against a schema still in flux.

## Grounding sources

| Source | Applied as |
|---|---|
| `docs/ARCHITECTURE.md` §5.1 | The 16 tables and their columns, verbatim |
| `docs/ARCHITECTURE.md` §5.3 | *"Dashboards read from these views, so chart code stays simple and the logic lives in one place."* → the four views exist in change 001 even though no dashboard does |
| `docs/ARCHITECTURE.md` §6.2 | The permission matrix → the AC-10 policy checklist |
| `docs/ARCHITECTURE.md` §6.3 | *"Every policy gets an automated test: one SQL test per role per table, run in CI."* → `supabase/tests/`, gated by AC-D2 |
| `docs/ARCHITECTURE.md` §7 | *"Critical rules live in Postgres functions and triggers, so they hold true whichever screen or future integration writes the data."* → decision 3 and the AC-9 checklist |
| `docs/ARCHITECTURE.md` §9.1 | *"big touch targets (at least 48 px)"* → FR-40 |
| `docs/ARCHITECTURE.md` §10 | The directory layout, verbatim |
| `docs/ARCHITECTURE.md` §15 | *"Foundation: repo, Next.js, Tailwind, shadcn/ui, Supabase local, auth, roles, layouts, CI."* → this change's scope |
| `docs/BRD.md` §11 | *"block starting a new trip until the last one is closed"* → FR-14 partial unique index |
| `docs/BRD.md` FR-ALR-02 | The seven default service rules seeded in `seed.sql` |
| `docs/BRD.md` FR-VEH-01 | *"create, edit and deactivate vehicles"* → soft delete, `on delete restrict` |
| `CLAUDE.md` rule 1 | *"Every schema change goes in a new migration. Never edit applied migrations."* → NFR-04 |
| `CLAUDE.md` rule 3 | *"Critical business rules live in Postgres functions/triggers … UI never duplicates them."* → decision 3 |
| `CLAUDE.md` rule 6 | *"Never expose the service role key to the client."* → `lib/supabase/admin.ts` imports `server-only`; AC-11 |
| `CLAUDE.md` UI rules | *"no custom colour hex in components"* → AC-12 |

## Risks & Mitigations

| Risk | Mitigation |
|---|---|
| **RLS is written but never executed.** The highest risk in this change: policies that look right and are wrong, with nothing to catch it. | Policy tests are written now and recorded as AC-D2. `verify-report.md` states plainly that RLS is unverified. Change 002 does not start until AC-D1…AC-D6 pass. |
| **`lib/domain/` and the Postgres functions drift apart.** | Both are written in this change from the same spec clauses (FR-17/FR-18 ↔ FR-42). The TypeScript has no write authority, so drift degrades a display, not data. A later change can run both over the same fixtures. |
| **The schema is wrong in a way only screens reveal.** | Accepted. It is why change 001 ends in a demo-able shell and change 002 is the first module — early feedback on the model before five modules depend on it. |
| **Change 001 is large and the verification gate is partly deferred.** | Tasks are waved so each wave is independently reviewable, and the deferred criteria are enumerated rather than hand-waved. |
| **Seeded demo data gets mistaken for client data.** | `seed.sql` uses obviously fictional registrations and a header comment stating it is demo data. The client's real Excel import is change 007. |
| **Client answers to BRD §14 change the defaults.** | Service intervals are `service_rules` rows and thresholds are `settings` rows. Both change without a migration. |
| **Driver-between-trips sees no vehicle** (decision 9). | Flagged for client confirmation; widening the policy later is one migration and does not touch application code. |
