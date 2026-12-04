# Proposal: Vehicles, documents and the vehicle detail page

**Created:** 2026-12-05
**Status:** 🟡 Draft

## Problem

Change 001 built a database that nobody can see. There are 50 vehicles, 150
documents, 377 maintenance records and roughly 1,450 trips in the project right
now, and the only way to read any of it is a SQL client. The console has a
dashboard shell and a sidebar whose links go nowhere.

The BRD asks for two things this change has to deliver:

- **FR-VEH-01 … FR-VEH-04** — the Fleet Manager and Editor create, edit and
  deactivate vehicles, each carrying registration, make, model, year, VIN,
  engine number, type, fuel, tank capacity, purchase date and odometer, plus
  document details with expiry dates.
- **FR-VEH-05** — *"Each vehicle has a detail page showing its full history:
  services, repairs, breakdowns, trip logs, fuel, parts used, costs and
  upcoming alerts."*

BRD section 13 names the question the client actually wants answered — *"which
trucks cost us the most, and why?"* — and ARCHITECTURE section 9 makes the
vehicle detail page the hub the whole console hangs off. Until that page exists,
every later module has nowhere to attach itself.

There is a second problem, less visible and more expensive to get wrong.
`features/` does not exist yet. This is the first module, so whatever shape it
takes is the shape changes 003 through 007 will copy five more times. A
mediocre pattern here is not one mediocre module; it is six.

## Proposed Solution

Build the vehicles module end to end, and make the detail page genuinely
complete rather than a scaffold with "coming soon" panels.

That last point is the one real design decision in this change, so it is worth
stating plainly. The obvious plan is to build the detail page's history
sections later, alongside the modules that write that data — maintenance in
003, trips and refuels in 004, alerts in 005. **That is the wrong way round.**
Every one of those tables already exists, is already seeded with a year of
history, and is already governed by tested RLS policies. Reading them needs no
new schema and no new policies. Deferring the read means the detail page ships
three times (once empty, once half full, once complete) instead of once, and
the client sees a page of empty boxes at the first demo.

So: **write for vehicles and documents, read for everything else.**

1. **Vehicle list** — a dense TanStack Table over all 50 vehicles: registration,
   make and model, type, status, odometer, and a worst-of alert indicator.
   Filter by status and type, search by registration or VIN, sort on any column.
2. **Vehicle create and edit** — one `schema.ts` Zod schema used by both the
   React Hook Form client form and the server action, per CLAUDE.md rule 4.
3. **Deactivate, not delete** — BRD section 6 rules out deletion. The UI offers
   activate and deactivate only.
4. **Documents** — add, edit and remove documents against a vehicle, each with
   type, provider, reference number, issue date and expiry date, shown with the
   green / amber / red expiry state the alert engine already computes.
5. **Vehicle detail page** — the hub. Identity and status header, then history:
   maintenance records, issues and breakdowns, trips, refuels and fuel economy,
   parts used, cost totals, and open alerts. All read-only in this change; each
   later module replaces its own section's read with a full read-write one.

Vehicle status deserves a note. `fn_sync_vehicle_status` already derives
`on_trip` and `broken_down` from open trips and unresolved issues, and change
001 proved it does so correctly. The UI must therefore **not** offer status as a
free choice — doing so would duplicate a rule that lives in Postgres, against
CLAUDE.md rule 3. It exposes activate/deactivate and displays everything else.

## Scope

### In Scope

- `features/vehicles/` — `schema.ts`, `queries.ts`, `actions.ts`, `components/`
- `features/vehicle-documents/` — same four parts
- `app/app/vehicles/page.tsx` — list
- `app/app/vehicles/new/page.tsx` — create
- `app/app/vehicles/[id]/page.tsx` — detail hub
- `app/app/vehicles/[id]/edit/page.tsx` — edit
- Read-only history sections on the detail page, sourced from the existing
  `maintenance_records`, `issues`, `trips`, `refuels`, `maintenance_parts`,
  `alerts` tables and the `v_vehicle_summary` view
- The shadcn/ui components this needs and the repo does not yet have
  (table, dialog, form, select, badge, tabs, alert-dialog, …)
- Unit tests for the Zod schemas and any new display helpers
- A Playwright journey: sign in as Fleet Manager → create a vehicle → add a
  document → see both on the detail page
- Sidebar links switched from `built: false` to real `Route`s

### Out of Scope

- Writing maintenance records, trips, refuels or issues — changes 003, 004
- The alerts inbox and pg_cron scheduling — change 005
- Dashboards, reports and Excel export — change 006
- Excel import of vehicles, and attachments or document scans — change 007 and
  out of POC scope respectively (CLAUDE.md, "Out of scope for now")
- Any schema change. If this change needs a migration, something has been
  misunderstood and that is worth stopping for.

## Impact

- **Files affected:** ~32 (estimated) — roughly 10 feature files, 4 routes,
  12 shadcn components, 4 test files, plus `nav-config.ts` and `lib/strings.ts`
- **Complexity:** medium
- **Risk:** medium — low in itself, because the schema and policies are done and
  tested and this change adds no migration. The risk is precedent: this is the
  first `features/` module and five more will be written to match it.

## Open Questions

1. **Delete or deactivate?** BRD section 6 says no deletion, but the permission
   matrix in ARCHITECTURE 6.2 grants the Fleet Manager `delete` on vehicles, and
   change 001 implemented and tested that policy. The proposal assumes the UI
   offers deactivate only and the delete policy stays unused. Should the policy
   be dropped instead, or is a hard delete wanted somewhere?

2. **One document per type, or many?** The schema allows any number of rows per
   `doc_type`. FR-VEH-03 reads as though there is one insurance, one road tax
   and one inspection, plus "any other permit" — which implies a single current
   document for the three fixed types and many permits. Should the UI enforce
   that, or allow a history of superseded documents per type?

3. **Does the detail page need the full trip list?** A vehicle has ~29 trips in
   the seed but would accumulate hundreds a year. The proposal assumes the
   detail page shows a recent window with a "see all" link, rather than every
   trip ever. Confirm the window — last 20, or last 90 days?

4. **Is 50 vehicles small enough for client-side filtering?** The proposal
   assumes yes: fetch all 50, filter and sort in TanStack Table, no server-side
   pagination. That is simpler and faster to use, and it stops being true
   somewhere around a few thousand rows. Worth confirming the fleet is not about
   to grow by an order of magnitude.

### From the adversarial panel — verdict CHANGES_REQUESTED

Tier `deep`, 5 seats, 2 rounds. 32 findings upheld, 1 withdrawn. Full text and
reasoning in [`party-report.md`](party-report.md).

- (party-security) "The UI offers deactivate only" is not a control — the browser session reaches PostgREST directly, so the `delete` grant stays exercisable whatever the console renders — see party-report.md
- (party-security) The expiry and worst-of indicators fail open to green when the alert engine has not run — absence of data is indistinguishable from a healthy fleet — see party-report.md
- (party-security) Documents are hard-deleted with no stated recovery path, in a module whose stated rule is that nothing is deleted — see party-report.md
- (party-security) The read surface rests on RLS the proposal calls proven while citing no run — see party-report.md
- (party-security) Server actions are specified with Zod validation but no authorization step; a server action is a public POST endpoint — see party-report.md
- (party-security) The seven history reads are unbounded and the bound is deferred to an open question — see party-report.md
- (party-security) A failed or denied history query renders identically to an empty one — see party-report.md
- (party-architect) Fuel economy and cost totals are derived figures with no named computing component — see party-report.md
- (party-architect) The worst-of alert indicator is a second reducer over a severity ordering that already exists — see party-report.md
- (party-architect) Open question 2 asks the UI to enforce a data invariant while the scope rules out the only layer that can — see party-report.md
- (party-architect) The file inventory names no type source for the six tables and the view this change reads — see party-report.md
- (party-architect) The `built: false` flag has a consumer component that the impact list does not name — see party-report.md
- (party-architect) Open question 3 asks for a number when the undecided thing is which layer applies the bound — see party-report.md
- (party-architect) The read layer, which is most of this change, has no named test and no stub seam — see party-report.md
- (party-architect) Two sibling feature modules are created with no stated composition rule — see party-report.md
- (party-architect) Rebuttal of party-security's expiry fix: deriving the colour on read builds the second evaluator this proposal's own rule forbids — see party-report.md
- (party-architect) Rebuttal of party-visionary's placement fix: moving the reads into five unbuilt module folders is itself a co-change the scope does not name — see party-report.md
- (party-ba) The record counts are asserted with no source, and the same data is called "the seed" two sections later — see party-report.md
- (party-ba) ~29 trips per vehicle in the seed contradicts "would accumulate hundreds a year" — see party-report.md
- (party-ba) "Which trucks cost us the most" is a cross-fleet question, but the list has no cost column — see party-report.md
- (party-ba) The "empty boxes at the demo" justification is undercut by the same proposal's claim that the tables are seeded — see party-report.md
- (party-ba) No acceptance criteria exist, and the one journey described tests only rows it created itself — see party-report.md
- (party-ba) FR-VEH-05's "full history" conflicts with the windowed page the proposal assumes — see party-report.md
- (party-ba) "Remove" for documents is undefined against the no-deletion rule — see party-report.md
- (party-visionary) The detail page owns five other modules' reads, and nothing fails if a later change skips the handover — see party-report.md
- (party-visionary) "RLS allows delete, the UI hides it" becomes the precedent for every later module, including the change-007 Excel import — see party-report.md
- (party-visionary) Editing a document in place destroys renewal history that no later change can rebuild — see party-report.md
- (party-visionary) Rebuttal of party-po: the reads are throwaway only because of where they are placed, so deferring moves the rework rather than avoiding it — see party-report.md
- (party-visionary) Rebuttal of party-security: on-read derivation of expiry colour makes a second copy of the alert rule, against CLAUDE.md rule 3 — see party-report.md
- (party-po) Seven read sections are bundled into the first-module change with no cut line named — see party-report.md
- (party-po) Scope carries cost with no stated value: open-ended component list, a separate documents module, a separate edit route — see party-report.md
- (party-po) The cheapest default on each open question is left to the reader rather than recommended — see party-report.md

---

**To proceed:** Review this proposal and approve to begin planning.
