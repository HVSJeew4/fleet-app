# Spec: Vehicles, documents and the vehicle detail page

**Change:** 002-vehicles-documents-detail
**Created:** 2026-12-05
**Status:** 🟡 Draft

## Overview

The console's first real module. Fleet Managers and Editors manage vehicles and
their documents; everyone with console access reads a vehicle detail page that
shows the truck's whole history in one place.

The database is live and verified — Supabase project `hrcymuxucnikrrfcmqgj`
(eu-west-1), all eight migrations applied, AC-D1 … AC-D6 passing
(`../001-foundation-auth-shell/verify-report.md`). Every table this change
reads already holds twelve months of seeded history, so the detail page shows
real data from the first commit rather than empty panels.

Two migrations are in scope, both of which **remove** reach rather than add
surface: `0009` drops the vehicle delete grant so BRD section 6 is enforced by
Postgres rather than by omitting a button, and `0010` makes document expiry
alerting consider only the current document per type, which is what allows
renewal to preserve history.

Scope, decisions D1–D7 and the adversarial panel's findings are in
[`proposal.md`](proposal.md). This spec does not restate the reasoning; it
states what must be true when the change is done.

## Requirements

### Functional Requirements

**Vehicle list — BRD FR-VEH-01, FR-VEH-02, FR-VEH-04**

- **FR-01** `/app/vehicles` lists every vehicle the caller may see, in a dense
  table: registration, make and model, type, status, odometer, cost per km,
  total maintenance cost, worst open alert level.
- **FR-02** The list filters by `status` and `vehicle_type`, and searches
  `registration_no` and `vin` as a single case-insensitive text box.
- **FR-03** Every column sorts, including cost per km and total maintenance
  cost. Nulls sort last in both directions.
- **FR-04** Cost and fuel figures come from `v_vehicle_summary`. No cost or
  economy arithmetic is written in TypeScript (D3).
- **FR-05** All 50 rows are fetched once and filtered, sorted and paged in the
  client. There is no server-side pagination at this fleet size.
- **FR-06** Each row links to the vehicle detail page.

**Vehicle create, edit and deactivate — BRD FR-VEH-01, FR-VEH-02**

- **FR-07** A Fleet Manager, Editor or Owner may create a vehicle at
  `/app/vehicles/new` with: registration (required, unique), make (required),
  model (required), year, VIN (unique when given), engine number, vehicle type
  (required), fuel type (required), tank capacity, purchase date, notes.
- **FR-08** The same fields are editable at `/app/vehicles/[id]/edit`, except
  `current_odometer_km`, which is maintained by `fn_update_current_odometer`
  and is never editable from the UI (CLAUDE.md rule 3).
- **FR-09** `status` is not a free choice. The UI offers **Deactivate** and
  **Reactivate** only; `on_trip`, `in_maintenance` and `broken_down` are
  derived by `fn_sync_vehicle_status` and are displayed, never set.
- **FR-10** One Zod schema per form in `features/vehicles/schema.ts`, used by
  the React Hook Form client form **and** the server action (CLAUDE.md rule 4).
- **FR-11** Every server action in this change begins with an explicit role
  assertion against the ARCHITECTURE 6.2 matrix and returns a denial before
  touching the database. Zod validation answers whether the payload is
  well-formed; it never answers whether the caller is allowed.
- **FR-12** A duplicate registration or VIN produces a field-level error on the
  offending field, not a page-level crash.

**Documents — BRD FR-VEH-03**

- **FR-13** The detail page lists a vehicle's documents with type, provider,
  reference number, issue date, expiry date and an expiry state.
- **FR-14** A Fleet Manager, Editor or Owner may add a document and edit an
  existing one. There is **no delete** in the UI.
- **FR-15** Renewal adds a new row. "Current" is the row with the latest
  `expiry_date` for a `(vehicle_id, doc_type)` pair; superseded rows stay
  readable and are shown under a collapsed "previous documents" grouping (D2).
- **FR-16** The expiry state is computed in Postgres by `fn_document_level`,
  surfaced through the `v_vehicle_documents` view added in migration `0010`.
  No TypeScript compares an expiry date to a threshold for display (D3).
- **FR-17** A document with no `expiry_date` shows "no expiry recorded", which
  is distinct from "ok" (EC-05, already encoded in `fn_document_level`
  returning null).

**Vehicle detail page — BRD FR-VEH-05**

- **FR-18** `/app/vehicles/[id]` shows an identity and status header: the
  vehicle's fields, current status, current odometer, open alert count and
  worst alert level.
- **FR-19** It shows these history sections, each read-only in this change:
  maintenance records; issues and breakdowns; trips; refuels with fuel economy;
  parts used; cost totals; open alerts.
- **FR-20** Every history query carries an explicit `order by` (most recent
  first) and `limit 20` applied **in the query**, never as a slice in a
  component, plus a total count so a section whose view is partial reads "20 of 377" (D7).
- **FR-21** There is no "see all" link in this change. The total count
  communicates what is not shown; a full list arrives with the module that owns
  the table.
- **FR-22** Cost totals and fuel economy on this page come from
  `v_vehicle_summary` (D3).
- **FR-23** Each history section renders three distinguishable states:
  loaded-and-empty, failed, and denied. A failed or denied query never renders
  as an empty list (D5).
- **FR-24** Cost totals refuse to display a number when any contributing query
  failed, rather than displaying a smaller one (D5).
- **FR-25** `worst_alert_level` being null means "not evaluated" and renders in
  a neutral grey, never green. The detail page states when alerts were last
  computed (D4).

**Database — enforcing what the UI must not be trusted to enforce**

- **FR-26** Migration `0009` drops the `delete` policy on `vehicles` and
  `vehicle_documents` for every role. After it, a Fleet Manager session
  attempting a delete through PostgREST changes zero rows (D1).
- **FR-27** Migration `0010` adds `v_vehicle_documents` — a
  `security_invoker = on` view over `vehicle_documents` exposing
  `fn_document_level(expiry_date) as level` and an `is_current` flag computed
  as the latest `expiry_date` per `(vehicle_id, doc_type)`.
- **FR-28** Migration `0010` narrows `fn_check_document_expiry` and
  `fn_nightly_alert_sweep` to raise `document_expiry` alerts only for current
  documents, and to clear alerts belonging to rows that have become superseded.
- **FR-29** Both migrations ship with tests in `supabase/tests/`.

**Navigation**

- **FR-30** The `vehicles` entry in `components/nav/nav-config.ts` becomes
  `built: true` with `href: '/app/vehicles' satisfies Route`. The `built` key
  stays on the discriminated union, because entries for changes 003–007 are
  still `false`, and `components/nav/sidebar.tsx` keeps branching on it.
- **FR-31** All new user-visible text goes in `lib/strings.ts`.

**Module structure — the pattern five later changes copy**

- **FR-32** D6 governs placement: a sub-entity reached only through its parent
  and owning no route of its own lives inside the parent module; anything that
  will own a route later owns its queries now. So documents live in
  `features/vehicles/documents/`, and each history read lives in
  `features/<owner>/` — `maintenance`, `issues`, `trips`, `refuels`, `parts`,
  `alerts` — holding a bounded query and a section component.
- **FR-33** A page composes section components; a feature module never imports
  another feature module's components.

### Non-Functional Requirements

- **NFR-01** TypeScript strict; no `any`, `as any` or `@ts-ignore`.
- **NFR-02** `lib/database.types.ts` stays generated. After migration `0010`
  adds a view, regenerate with `npm run gen:types:remote`. Hand-written aliases
  go in `lib/db.ts`.
- **NFR-03** shadcn/ui components and Tailwind tokens only; no colour hex in a
  component. Status colours follow the existing tokens: green ok, amber
  upcoming/due, red overdue/broken, grey not-evaluated.
- **NFR-04** The console renders at 1280, 768 and 375 px in both themes.
- **NFR-05** Writes go through server actions, validated with Zod on the server
  (ARCHITECTURE 6.4).
- **NFR-06** The service role key is never imported into a client module.
- **NFR-07** Every control has a label; errors are associated with their field.
- **NFR-08** The detail page issues a bounded number of queries — one per
  section plus the header — and no query is unbounded.

## Acceptance Criteria

Each must pass. Those marked **(live)** run against the seeded project.

- **AC-1** `npm run lint` — zero errors and warnings.
- **AC-2** `npm run typecheck` — zero errors.
- **AC-3** `npm test` — all unit tests pass, including new schema tests.
- **AC-4** `npm run build` — no errors, no warnings.
- **AC-5** `npm run db:test` — the RLS suite passes, including the new tests
  for migrations 0009 and 0010.
- **AC-6** `npm run test:e2e` — all Playwright journeys pass.
- **AC-7 (live)** The vehicle list renders 50 rows; sorting by cost per km
  orders them; filtering to `status = broken_down` returns exactly the 2 seeded
  vehicles.
- **AC-8 (live)** For the highest-cost seeded vehicle, the detail page's
  maintenance section row count and cost total match a direct SQL query of
  `v_vehicle_summary`.
- **AC-9 (live)** No history section renders more than 20 rows, and a section whose view is partial states
  its true total.
- **AC-10 (live)** A vehicle whose `worst_alert_level` is null renders grey,
  and the page states when alerts were last computed.
- **AC-11 (live)** A driver session invoking the vehicle create, edit and
  deactivate server actions directly is refused each time; a driver navigating
  to `/app/vehicles` is redirected to `/driver`.
- **AC-12 (live)** After `0009`, a Fleet Manager session issuing a `DELETE` on
  `vehicles` through PostgREST changes zero rows, and the row remains.
- **AC-13 (live)** Adding a renewal document leaves the superseded row readable
  and raises no `expired` alert for it; the current document drives the badge.
- **AC-14** A document with no expiry renders "no expiry recorded", not "ok".
- **AC-15** Creating a vehicle with an existing registration shows a
  field-level error on registration and creates nothing.
- **AC-16** No cost, fuel-economy or expiry-threshold arithmetic exists in
  `features/` or `components/` — grep for the formulas finds nothing.
- **AC-17** `features/<module>/` folders contain no cross-module component
  imports.
- **AC-18** The console renders at 1280, 768 and 375 px in both themes without
  horizontal overflow.

## Edge Cases

- **EC-01** A vehicle with no trips, no maintenance and no documents: every
  section renders its empty state, and cost totals show "no data", not €0.00.
  Unknown is not zero.
- **EC-02** A vehicle whose `v_vehicle_summary` row is missing entirely —
  possible if it has no activity at all. The header renders without costs
  rather than failing.
- **EC-03** `worst_alert_level` null — not evaluated, grey (FR-25).
- **EC-04** A document with `expiry_date` null — "no expiry recorded"
  (FR-17); `fn_document_level` already returns null for this.
- **EC-05** Two documents of the same type with the **same** `expiry_date`.
  "Latest" is then ambiguous; `v_vehicle_documents` breaks the tie on
  `created_at desc`, then `id`, so exactly one row is `is_current`.
- **EC-06** A document whose expiry is earlier than an already-superseded one —
  a back-dated correction. `is_current` follows `expiry_date`, so entering a
  back-dated row does not make it current.
- **EC-07** A driver reaching `/app/vehicles/[id]` for a vehicle they are not
  driving: the proxy redirects them to `/driver` before RLS is consulted, and
  RLS would return nothing anyway.
- **EC-08** An Editor attempting to delete a vehicle through PostgREST: no
  policy matches, zero rows change, no error — this is what denial looks like
  under RLS, as change 001's suite established.
- **EC-09** A vehicle with more than 20 open alerts: the section shows 20 and
  states the total.
- **EC-10** Deactivating a vehicle that is `on_trip`: allowed, because the
  status column is derived and will be recomputed; the UI warns that a trip is
  open rather than blocking.
- **EC-11** A registration differing only by case or surrounding whitespace.
  Registrations are trimmed before validation; the database unique index is the
  final arbiter and its violation maps to FR-12's field error.
- **EC-12** The seeded `alerts` table has never been swept because pg_cron
  arrives in change 005. This is the *expected* state, not an error, and FR-25
  is what makes it visible rather than silently green.

## Dependencies

- Change 001, complete and verified — schema, RLS, auth, shells, 97 policies,
  the four reporting views, `fn_document_level`, `fn_sync_vehicle_status`.
- The live Supabase project, reachable here only through the Management API
  (`npm run db:apply`, `npm run db:test`); `supabase db push` and
  `supabase test db` cannot run on this machine.
- shadcn/ui components, none of which are installed yet — `components/ui/` is
  empty.
- No new npm dependency is expected. If one is needed, CLAUDE.md requires
  asking first.

## Notes

- **The one decision most worth revisiting is D1.** It resolves a conflict
  between two signed documents — BRD section 6 forbids deletion, ARCHITECTURE
  6.2 grants the Fleet Manager `delete` — in favour of the BRD, and drops a
  policy change 001 implemented and tested. If the client wants a hard delete,
  this becomes an `owner`-only policy with a stated recovery path instead, and
  FR-26 and AC-12 change accordingly.
- Two open questions from the proposal remain non-blocking: the real number of
  trips a truck logs per year (nothing in the repository establishes it; FR-20
  bounds the query regardless), and whether list costs should be all-time or
  current-month (all-time assumed; `v_vehicle_costs_monthly` exists for the
  other reading).
- `lib/domain/document-expiry.ts` already mirrors the expiry rule in TypeScript
  and is unit-tested. It stays for unit tests and formatting helpers, but
  FR-16 means the **displayed** level comes from the database view, so the two
  cannot drift apart on screen.
