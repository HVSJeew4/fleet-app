# Proposal: Vehicles, documents and the vehicle detail page

**Created:** 2026-12-05
**Revised:** 2026-12-05, after an adversarial panel returned CHANGES_REQUESTED
**Status:** 🟡 Draft

## Problem

Change 001 built a database that nobody can see. The console has a dashboard
shell and a sidebar whose links go nowhere.

The data is real and it is live. Supabase project `hrcymuxucnikrrfcmqgj`
("Vehicle-Fleet-POC", eu-west-1) is provisioned, all eight migrations are
applied, and acceptance criteria AC-D1 … AC-D6 pass — 67 of 67 RLS assertions
and 7 end-to-end role-routing tests, recorded in
[`../001-foundation-auth-shell/verify-report.md`](../001-foundation-auth-shell/verify-report.md).
Counts below are from queries run against that project on 2026-12-05, not from
reading the seed file:

| Table | Rows |
|---|---|
| `vehicles` | 50 |
| `vehicle_documents` | 150 |
| `maintenance_records` | 377 |
| `trips` | 1,456 (2025-12-21 → 2026-12-05) |
| `refuels` | 2,906 |
| `issues` | 65 |

The BRD asks for two things this change delivers:

- **FR-VEH-01 … FR-VEH-04** — the Fleet Manager and Editor create, edit and
  deactivate vehicles, each carrying registration, make, model, year, VIN,
  engine number, type, fuel, tank capacity, purchase date and odometer, plus
  document details with expiry dates.
- **FR-VEH-05** — *"Each vehicle has a detail page showing its full history:
  services, repairs, breakdowns, trip logs, fuel, parts used, costs and
  upcoming alerts."*

ARCHITECTURE section 9 makes the vehicle detail page the hub the console hangs
off. Until it exists, every later module has nowhere to attach itself.

There is a second problem. `features/` does not exist yet. This is the first
module, so whatever shape it takes is the shape changes 003 through 007 copy
five more times. A mediocre pattern here is not one mediocre module; it is six.

## Proposed Solution

Build the vehicles module end to end, and make the detail page genuinely
complete rather than a scaffold with "coming soon" panels — because every table
it reads already exists, is seeded, and is governed by policies that now pass
their suite.

1. **Vehicle list** — a dense TanStack Table over all 50 vehicles:
   registration, make and model, type, status, odometer, **cost per km and
   total maintenance cost**, and a worst-of alert indicator. Filter by status
   and type, search registration or VIN, sort on any column including cost.
2. **Vehicle create and edit** — one `schema.ts` Zod schema used by the form
   and the server action (CLAUDE.md rule 4). Every action opens with an
   explicit role assertion, before Zod and before any query.
3. **Deactivate, not delete** — and enforced in the database, not by omitting a
   button. See "Decisions" below.
4. **Documents** — add and edit documents against a vehicle; renewal adds a new
   row rather than overwriting the old one. No delete in the UI.
5. **Vehicle detail page** — the hub. Identity and status header, then history:
   maintenance, issues and breakdowns, trips, refuels and fuel economy, parts
   used, cost totals, open alerts. Read-only here; each later module adds its
   own write path in its own folder.

### Decisions this proposal makes

The panel's central complaint was that the first draft deferred decisions that
change the file list. These are now decided, and approving this proposal
approves them.

**D1 — The delete grant is narrowed in a migration.** BRD section 6 forbids
deletion; the ARCHITECTURE 6.2 matrix grants the Fleet Manager `delete` on
vehicles; change 001 implemented and tested that policy. Leaving the button out
of the console is not a control: the browser session reaches PostgREST
directly, so anyone holding a Fleet Manager session can exercise the grant
whatever the UI renders, and change 007's Excel import could do it in bulk. The
BRD wins, and the database enforces it. Migration `0009` drops the `delete`
policy on `vehicles` and `vehicle_documents`. Deactivation becomes the only
reachable state change. **This resolves the BRD/ARCHITECTURE conflict in favour
of the BRD and is the one item here most worth your disagreement.**

**D2 — Document renewal adds a row; it does not overwrite.** A document is
compliance evidence that a truck was legal on a date. Editing in place to renew
destroys the previous provider, reference and dates, and no later change can
rebuild them. So renewal inserts; "current" is the latest `expiry_date` per
`(vehicle_id, doc_type)`; editing is for correcting a typo, not for renewing.

This is **not free**, and the first draft was wrong to imply it was.
`fn_check_document_expiry` and `fn_nightly_alert_sweep` raise an alert for
*every* document row with an expiry date. Under D2 each superseded certificate
would raise a permanent `expired` alert that never clears. Migration `0010`
therefore narrows both to the current document per `(vehicle_id, doc_type)` and
clears alerts for superseded rows.

**D3 — Derived figures come from Postgres, never from a display helper.**
`v_vehicle_summary` already computes `total_maintenance_cost`, `cost_per_km`,
`litres_per_100km`, `fuel_cost`, `distance_km`, `open_alert_count` and
`worst_alert_level`. The UI reads them. Document expiry colour comes from the
existing `fn_document_level(expiry_date)`, called over RPC — a `stable`
function that reads its threshold from `settings`. There is no TypeScript copy
of any threshold or severity ordering, and the alerts inbox in change 005 will
consume the same two definitions.

**D4 — Nothing renders green because data is missing.** `worst_alert_level`
being null means "not evaluated", and renders grey, never green — pg_cron
scheduling arrives in 005, so an unswept `alerts` table is the expected state,
not an exceptional one. The detail page shows when alerts were last computed.
Document colour does not depend on an alert row existing at all, because
`fn_document_level` evaluates the date directly.

**D5 — Every history section distinguishes empty, failed and denied.** A query
that errors or is denied renders an explicit error state, not an empty list.
Cost totals refuse to show a number when a contributing query failed rather
than showing a smaller one.

**D6 — Module composition rule, which changes 003–007 will follow.**
*A sub-entity that is only ever reached through its parent and has no route of
its own lives inside the parent module. Anything that will own a route later
owns its queries now.*

So documents live in `features/vehicles/documents/` — they have no route of
their own — and each history read lives in the folder of the module that will
own that table, holding only a query and a section component for now. Change
003 then extends `features/maintenance/` and never edits `features/vehicles/`.
This costs more folders in this commit and is listed as such in Scope.

**D7 — History queries are bounded in the query, not in the component.** Every
history query carries an explicit `order by` and `limit 20` in `queries.ts`,
plus a total count, so a section reads "20 of 377". There is no "see all" link
in this change; the full list arrives with the module that owns the table. The
seed holds 29.1 trips per vehicle over twelve months; what a real Italian
long-haul truck logs per year is **not** established by anything in this
repository, which is itself the reason to bound the query rather than size a
window to a guess.

## Scope

### In Scope

- `features/vehicles/` — `schema.ts`, `queries.ts`, `actions.ts`, `components/`
- `features/vehicles/documents/` — same parts, per D6
- `features/maintenance/`, `features/issues/`, `features/trips/`,
  `features/refuels/`, `features/parts/`, `features/alerts/` — each holding one
  bounded read and one section component, per D6
- `app/app/vehicles/page.tsx`, `new/page.tsx`, `[id]/page.tsx`, `[id]/edit/page.tsx`
- **Migration `0009`** — drop the `delete` policy on `vehicles` and
  `vehicle_documents` (D1), with its test in `supabase/tests`
- **Migration `0010`** — current-document-only expiry alerts (D2), with its test
- shadcn/ui components: `table`, `form`, `input`, `select`, `textarea`,
  `badge`, `dialog`, `tabs`, `card`, `dropdown-menu`, `alert-dialog`,
  `skeleton` — twelve, enumerated, not open-ended
- `components/nav/nav-config.ts` and `components/nav/sidebar.tsx`: the vehicles
  entry flips to `built: true` with `href: '/app/vehicles' satisfies Route`.
  The `built` key stays on the union — entries for 003–007 are still false.
- `lib/strings.ts` additions
- Unit tests for the Zod schemas and any display helper
- Playwright journeys, including **negative cases**: a driver session invoking
  the create and deactivate server actions directly and being refused

### Out of Scope

- Writing maintenance records, trips, refuels or issues — changes 003, 004
- The alerts inbox and pg_cron scheduling — change 005
- Dashboards, reports and Excel export — change 006
- Excel import, attachments or document scans — change 007 and out of POC scope
- Any schema change beyond migrations 0009 and 0010, both of which exist to
  make a rule the database enforces rather than the UI

## Impact

- **Files affected:** ~45 (estimated) — 8 feature folders, 4 routes, 2
  migrations and 2 SQL tests, 12 shadcn components, 5 test files, nav config,
  sidebar, strings
- **Complexity:** medium-to-large — larger than the first draft admitted, mostly
  because D6 creates the module skeletons honestly rather than hiding six reads
  inside `features/vehicles/`
- **Risk:** medium. The schema and policies are verified and the two migrations
  only *remove* reach. The risk is precedent: D6 and D1 are the patterns five
  later changes copy.

## Acceptance Criteria

Observable, against the seeded project, answering the panel's point that
"genuinely complete" could not fail as written:

- **AC-1** The vehicle list renders 50 rows, sorts by `cost_per_km`, and
  filtering to `status = broken_down` returns exactly the 2 seeded vehicles.
- **AC-2** For the seeded vehicle with the highest cost, the detail page's
  maintenance section shows a non-zero row count matching a direct SQL count,
  and the cost total equals `v_vehicle_summary.total_maintenance_cost`.
- **AC-3** Every history section shows at most 20 rows and states the true
  total.
- **AC-4** A vehicle with no computed alert row renders grey, not green.
- **AC-5** A driver session invoking the vehicle create and deactivate actions
  is refused, and a driver reaching `/app/vehicles` is redirected to `/driver`.
- **AC-6** After 0009, a Fleet Manager session attempting a vehicle delete
  through PostgREST changes zero rows.
- **AC-7** Adding a renewal document leaves the superseded row readable and
  raises no `expired` alert for it.
- **AC-8** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`,
  `npm run db:test` and `npm run test:e2e` all pass.

## Open Questions

Three remain. The rest were decided above.

1. **Is D1 right?** It resolves a conflict between two signed documents in
   favour of the BRD, and drops a policy that ARCHITECTURE 6.2 specifies and
   change 001 tested. If the client does want a hard delete, say so and it
   becomes an `owner`-only policy with a stated recovery path instead.
2. **How many trips does one of these trucks actually log in a year?** Nothing
   in the repository establishes this. D7 makes the answer non-blocking, but it
   determines whether "20 most recent" is a reasonable default or absurd.
3. **Should the vehicle list show cost for the current month or all time?**
   `v_vehicle_summary` is all-time; `v_vehicle_costs_monthly` exists for the
   other reading. All-time is assumed.

### Panel findings, and where they went

The first draft was reviewed by a five-seat adversarial panel at tier `deep`
over two rounds, which returned **CHANGES_REQUESTED** with 32 findings upheld.
Full text in [`party-report.md`](party-report.md).

- **Resolved by this revision:** D1 (party-security, party-visionary), D2
  (party-security, party-visionary, party-ba), D3 (party-architect,
  party-visionary), D4 (party-security, refined by party-architect and
  party-visionary into a single evaluator), D5 (party-security), D6
  (party-architect, party-visionary, party-po), D7 (party-security,
  party-architect, party-ba), the cost column (party-ba), acceptance criteria
  (party-ba, party-architect), the enumerated component list and the folded
  documents module (party-po), the sidebar consumer (party-architect), and the
  evidence citations (party-ba).
- **Answered by verification rather than revision:** party-architect's finding
  that no type source was named — `lib/database.types.ts` is generated and
  already covers all four views. party-security's concern that
  `v_vehicle_summary` might not be `security_invoker` — all four views are
  `security_invoker = on`, confirmed against the live database.
- **Rested on a stale premise:** party-ba and party-security both quoted the
  pre-update `CLAUDE.md` stating that no Supabase project exists and the
  policies have never been executed. That was true when the panel's context was
  assembled and is false now. Their underlying point stood and is fixed: the
  draft asserted "tested" and "proved" without citing the report that proves it.
- **Accepted but not adopted:** party-po's cut line. With D6 the history reads
  are no longer throwaway, so the rework argument for deferring them does not
  hold — as party-visionary argued in round 2. If the schedule slips, the order
  to cut is: parts used, then refuels, then trips. Cost totals, alerts and
  maintenance stay, because they are what answers BRD section 13.

---

**To proceed:** Review this proposal and approve to begin planning.
