# Design: Vehicles, documents and the vehicle detail page

**Change:** 002-vehicles-documents-detail
**Created:** 2026-12-05

## Technical Approach

Three layers, in the order they must be built.

**1. Database first.** Two migrations change what is reachable, and everything
above them depends on the result. `0009` removes the delete grant; `0010` adds
`v_vehicle_documents` and narrows document alerting to current documents. Types
are regenerated after `0010`, because a new view changes
`lib/database.types.ts`, and nothing in TypeScript can be written against the
view until that happens.

**2. Feature modules, placed by D6.** `features/vehicles/` owns the write path
and the list; `features/vehicles/documents/` owns documents because they have
no route of their own; six read-only modules own one bounded query and one
section component each, in the folder of the change that will later own the
table.

**3. Routes compose.** A page calls queries and renders section components. No
page contains business arithmetic, and no feature module imports another's
components.

The whole change adds no cost, fuel-economy or threshold arithmetic to
TypeScript. Every derived number already exists in Postgres —
`v_vehicle_summary` for cost and economy, `fn_document_level` for expiry — and
this change reads them. That is CLAUDE.md rule 3 applied to a read path rather
than a write path, and it is the reason `0010` adds a view instead of the page
calling an RPC per row.

## Architecture

### Why `v_vehicle_documents` is a view and not a query

`fn_document_level(expiry_date date)` takes a date, not a table row, so
PostgREST cannot expose it as a computed column on `vehicle_documents`. The
alternatives were: call it over RPC once per document (N round-trips per page),
or recompute the comparison in TypeScript (a second evaluator, which the panel
correctly objected to). A view computes it once, in the database, and PostgREST
reads it like a table.

The same view answers two other requirements at no extra cost. `is_current`
determines which document drives the badge (FR-15), and migration `0010` uses
exactly that flag to stop superseded certificates raising permanent `expired`
alerts (FR-28). One view, three requirements, one definition of "current".

```sql
create view v_vehicle_documents with (security_invoker = on) as
select d.*,
       fn_document_level(d.expiry_date) as level,
       (d.id = first_value(d.id) over (
          partition by d.vehicle_id, d.doc_type
          order by d.expiry_date desc nulls last, d.created_at desc, d.id
        )) as is_current
from vehicle_documents d;
```

`security_invoker = on` is not optional — it is what keeps RLS applying to the
caller rather than the view's owner, and all four existing views already set it.

### Query shape for the detail page

Eight reads: one header (`v_vehicle_summary` plus the `vehicles` row), one
documents read (`v_vehicle_documents`), and six history sections. Each history
query is `order by <time> desc limit 20` with a companion exact count, issued
with PostgREST's `count: 'exact'` so the total costs no extra round trip.

Each section is an independent async boundary. One failing section renders its
own error state; it does not blank the page. That is FR-23 and it is also why
the sections are separate components rather than one query returning
everything.

### Role assertion in server actions

Every action opens the same way:

```ts
const profile = await requireRole(['owner', 'fleet_manager', 'editor']);
```

`requireRole` lives in `lib/auth.ts` beside the existing session helpers. It
reads the caller's profile, checks `is_active`, checks the role against the
allowed set, and throws a denial before any Zod parsing or any query. RLS
remains the real boundary; this is the second layer that makes a denial
explicit and testable, and it exists because a server action is a public POST
endpoint that the proxy's route matching does not protect.

## File Changes Map

| File | Action | Description |
|------|--------|-------------|
| `supabase/migrations/0009_drop_delete_policies.sql` | Create | Drop `delete` policies on `vehicles` and `vehicle_documents` (D1, FR-26) |
| `supabase/migrations/0010_current_documents.sql` | Create | `v_vehicle_documents` view; narrow `fn_check_document_expiry` and `fn_nightly_alert_sweep` to current documents (FR-27, FR-28) |
| `supabase/tests/070_rls_vehicle_delete.sql` | Create | No role may delete a vehicle or document; deactivate still works |
| `supabase/tests/080_current_documents.sql` | Create | `is_current` tie-breaks; superseded rows raise no alert; back-dated row is not current |
| `lib/database.types.ts` | Regenerate | After `0010`; adds `v_vehicle_documents` |
| `lib/db.ts` | Modify | Aliases: `VehicleDocumentRow`, `VehicleSummaryRow` |
| `lib/auth.ts` | Modify | Add `requireRole` |
| `lib/strings.ts` | Modify | All new user-visible text (FR-31) |
| `components/ui/*` | Create | 12 shadcn components: table, form, input, select, textarea, badge, dialog, tabs, card, dropdown-menu, alert-dialog, skeleton |
| `components/nav/nav-config.ts` | Modify | `vehicles` → `built: true`, `href: '/app/vehicles' satisfies Route` (FR-30) |
| `features/vehicles/schema.ts` | Create | One Zod schema for the vehicle form (FR-10) |
| `features/vehicles/queries.ts` | Create | List query over `v_vehicle_summary`; single-vehicle header query |
| `features/vehicles/actions.ts` | Create | `createVehicle`, `updateVehicle`, `setVehicleActive` — each role-asserted (FR-11) |
| `features/vehicles/components/vehicle-table.tsx` | Create | TanStack Table: filter, search, sort (FR-01…FR-03) |
| `features/vehicles/components/vehicle-form.tsx` | Create | RHF + Zod, create and edit |
| `features/vehicles/components/vehicle-header.tsx` | Create | Identity, status, odometer, alert summary (FR-18) |
| `features/vehicles/components/status-badge.tsx` | Create | Status and alert-level badges, including grey not-evaluated (FR-25) |
| `features/vehicles/documents/schema.ts` | Create | Document Zod schema |
| `features/vehicles/documents/queries.ts` | Create | Read `v_vehicle_documents` for a vehicle |
| `features/vehicles/documents/actions.ts` | Create | `addDocument`, `updateDocument` — no delete (FR-14) |
| `features/vehicles/documents/components/document-list.tsx` | Create | Current documents plus collapsed superseded (FR-15) |
| `features/maintenance/queries.ts` + `components/maintenance-section.tsx` | Create | Bounded read, section (D6) |
| `features/issues/queries.ts` + `components/issues-section.tsx` | Create | Bounded read, section |
| `features/trips/queries.ts` + `components/trips-section.tsx` | Create | Bounded read, section |
| `features/refuels/queries.ts` + `components/refuels-section.tsx` | Create | Bounded read, section; economy from `v_vehicle_summary` |
| `features/parts/queries.ts` + `components/parts-used-section.tsx` | Create | Bounded read, section |
| `features/alerts/queries.ts` + `components/alerts-section.tsx` | Create | Bounded read, section; last-computed timestamp (FR-25) |
| `features/shared/section.tsx` | Create | The three-state wrapper: empty, failed, denied (FR-23) |
| `app/app/vehicles/page.tsx` | Create | List route |
| `app/app/vehicles/new/page.tsx` | Create | Create route |
| `app/app/vehicles/[id]/page.tsx` | Create | Detail hub, composes sections |
| `app/app/vehicles/[id]/edit/page.tsx` | Create | Edit route |
| `features/vehicles/schema.test.ts` | Create | Zod unit tests |
| `features/vehicles/documents/schema.test.ts` | Create | Zod unit tests |
| `tests/e2e/vehicles.spec.ts` | Create | Journeys incl. negative role cases (AC-11, AC-12) |

## Data Model Changes

No table changes. No column changes. Two migrations that **remove reach** and
**add a read surface**:

- `0009` — drops `delete` policies. Reversible by re-creating them; nothing is
  destroyed.
- `0010` — adds one view; replaces two function bodies with narrower ones.
  `fn_document_level` itself is untouched, so the threshold rule has exactly
  one definition before and after.

Neither migration edits an applied migration (CLAUDE.md rule 1).

## API Changes

Three server actions on vehicles (`createVehicle`, `updateVehicle`,
`setVehicleActive`) and two on documents (`addDocument`, `updateDocument`).
No delete action anywhere in this change. All five are role-asserted before
validation.

No REST or RPC endpoints are added; reads go through the Supabase server client
under the caller's session.

## Key Decisions

| # | Decision | Why |
|---|---|---|
| D1 | Drop the vehicle delete grant in `0009` | A missing button is not an authorization boundary — the browser session reaches PostgREST directly. Resolves BRD §6 vs ARCHITECTURE §6.2 in favour of the BRD. |
| D2 | Renewal inserts; `0010` makes alerting current-only | A certificate is evidence a truck was legal on a date; edit-in-place is a one-way door. Checking the schema showed the sweep alerts on every row, so history is not free. |
| D3 | All derived figures from Postgres | `v_vehicle_summary` and `fn_document_level` already exist. CLAUDE.md rule 3. |
| D4 | Null alert level renders grey | pg_cron is change 005, so an unswept table is expected, and green would be the permissive reading of missing data. |
| D5 | Sections distinguish empty / failed / denied | An empty list is a safety claim for issues and alerts; a failed query must not be able to make it. |
| D6 | Placement: route-owner owns the query | Change 003 extends `features/maintenance/` instead of editing `features/vehicles/`. Costs six folders now, saves a handover five times. |
| D7 | Bound in the query, not the component | The two produce identical screens today and diverge entirely at scale. |
| D8 | `v_vehicle_documents` as a view, not an RPC | `fn_document_level` takes a date, so PostgREST cannot compute it per row; a view avoids both N round-trips and a TypeScript copy. |
| D9 | `requireRole` in `lib/auth.ts`, not per-module | One definition of the matrix check, used by all five actions and by changes 003–007. |

## Grounding sources

Conventions applied, with the lines they rest on:

- **`CLAUDE.md`** — *"Critical business rules live in Postgres functions/triggers (odometer, service due, stock, alerts, vehicle status). UI never duplicates them."* → D3, D8, FR-04, FR-16, FR-22, AC-16. Also *"Every schema change goes in a new migration. Never edit applied migrations."* → `0009`/`0010` rather than editing `0004`/`0007`. Also *"One Zod schema per form in `schema.ts`, used by the form AND the server action."* → FR-10. Also *"Ask before adding a new dependency or changing the data model."* → Dependencies note in the spec.
- **`docs/BRD.md`** — *"FR-VEH-05: Each vehicle has a detail page showing its full history: services, repairs, breakdowns, trip logs, fuel, parts used, costs and upcoming alerts."* → FR-18…FR-25. Section 6's prohibition on deletion → D1.
- **`docs/ARCHITECTURE.md`** — §6.2 row *"Vehicles and documents | Read, write | Read, write, delete | Read, write | Read (basic info, active vehicles)"* → FR-11's allowed sets, and the conflict D1 resolves. §6.3 *"Every policy gets an automated test: one SQL test per role per table, run in CI."* → FR-29. §6.4 *"All input validated with Zod on the server, even when it was validated in the browser."* → NFR-05.
- **`README.md`** — *"`lib/domain/` mirrors that arithmetic in TypeScript for display and for fast unit tests. It is **not** a second enforcement point."* → the spec's closing note on `lib/domain/document-expiry.ts`: it stays, but the displayed level comes from the view so the two cannot disagree on screen.
- **`.specclaw/changes/001-foundation-auth-shell/verify-report.md`** — the AC-D1…AC-D6 results this change's premise cites, and the finding that *"RLS denies UPDATE and DELETE by filtering the rows out of the statement, NOT by raising an error"* → EC-08 and AC-12's "changes zero rows" wording.

## Risks & Mitigations

| Risk | Mitigation |
|---|---|
| **D1 is wrong** and the client does want a hard delete. | `0009` only drops policies; re-creating them is a three-line migration. Flagged as the item most worth disagreement in both the proposal and the spec. |
| `0010` narrows alerting and could **silence an alert that should fire** — the opposite failure from the one it fixes. | `supabase/tests/080` asserts that the *current* document still raises its alert at each level, not only that superseded ones stay quiet. |
| Regenerating types after `0010` **breaks unrelated call sites**, as it did in change 001. | Types are regenerated in its own task with `npm run typecheck` as the gate, before any feature code is written against the view. |
| Six new feature folders holding one file each look like **over-decomposition**. | They are the modules changes 003–007 will fill; D6 states the rule so the next change extends rather than duplicates. The alternative costs a handover five times. |
| The detail page issues eight queries and could be **slow**. | All bounded at 20 rows with indexed `vehicle_id` filters; `v_vehicle_summary` is one row. NFR-08 caps the count. |
| `components/ui/` is empty, so **12 components land at once** and could swamp review. | They are generated by the shadcn CLI, unmodified, in a single task with no hand edits — reviewable as a batch. |
| Playwright journeys need `DEMO_PASSWORD` and a live project, so they **skip silently** where the secret is absent. | Already the established pattern from change 001; the CI job is green when skipped and the live ACs are marked **(live)** in the spec so a skipped run is not mistaken for a pass. |
