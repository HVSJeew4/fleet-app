# Party Report: 002-vehicles-documents-detail

**Reviewed:** 2026-12-04
**Tier:** deep (classifier) — Adds the first write paths for vehicles and documents through server actions gated by role, and open question 1 (drop the unused delete policy or keep a hard delete) and question 2 (enforce one current document per fixed type) would each add a migration or database constraint if answered yes, which changes the file list and contradicts the proposal's no-schema premise.
**Panel:** party-po(sonnet), party-architect(opus), party-ba(sonnet), party-security(opus), party-visionary(fable)
**Verdict:** CHANGES_REQUESTED

## Summary

33 findings: 10 BLOCK, 17 WARN, 5 NOTE upheld — 1 withdrawn

## Findings

### [BLOCK] party-architect — Fuel economy and cost totals are arithmetic placed in the read layer without naming the component that computes them
**Quotes:** > maintenance records, issues and breakdowns, trips, refuels and fuel economy,
**Quotes:** >    parts used, cost totals, and open alerts. All read-only in this change; each
**Quotes:** > - Read-only history sections on the detail page, sourced from the existing
**Quotes:** >   `maintenance_records`, `issues`, `trips`, `refuels`, `maintenance_parts`,
**Quotes:** >   `alerts` tables and the `v_vehicle_summary` view
**Problem:** "Fuel economy" and "cost totals" are derived figures, not columns. The artifact lists seven raw sources and one view, and never says which of the two derivations come out of `v_vehicle_summary` and which are computed in TypeScript. The proposal itself sets the rule for this class of decision three paragraphs earlier — it refuses to let the UI own vehicle status because that "would duplicate a rule that lives in Postgres" — then leaves the same question open for litres-per-100km and EUR totals. `party-visionary` reached the same unanswered question from the opposite horizon, which is corroboration rather than duplication: the layer must be named in this commit because "Any schema change" being out of scope forecloses the view option silently, and the divergence they describe in 006 is the downstream cost of that silent foreclosure.
**Fix:** State in the artifact which derived figures `v_vehicle_summary` already exposes and name each one. For any figure the view does not expose, say explicitly where it is computed, and if the answer is TypeScript, say why — given "Any schema change" is out of scope, "add it to the view" is foreclosed, and that foreclosure needs to be a deliberate decision rather than a side effect.
**Status:** upheld

### [BLOCK] party-architect — The list's "worst-of alert indicator" is a second reducer over a severity ranking the artifact says already exists
**Quotes:** > 1. **Vehicle list** — a dense TanStack Table over all 50 vehicles: registration,
**Quotes:** >    make and model, type, status, odometer, and a worst-of alert indicator.
**Quotes:** > 4. **Documents** — add, edit and remove documents against a vehicle, each with
**Quotes:** >    type, provider, reference number, issue date and expiry date, shown with the
**Quotes:** >    green / amber / red expiry state the alert engine already computes.
**Problem:** The artifact states that the alert engine already computes the green/amber/red state, and reuses it for documents. The list column does something strictly more: it ranks several alerts against one vehicle and picks the worst. That ranking — which severity beats which, whether an overdue service outranks an expired insurance, what a vehicle with zero alerts shows — is an ordering over the engine's own output, and the proposal introduces it in a table component without saying the engine or the view supplies it. `party-security`'s round-1 finding on the same two lines concerns what the indicator shows when the data is stale; this one concerns where the ordering is defined, and both have to be answered before an implementer can write the column.
**Fix:** Say whether `v_vehicle_summary` already carries a per-vehicle worst severity. If it does, the column reads it. If it does not, define the ordering once in a named place in this change and state that the alerts inbox will consume the same definition.
**Status:** upheld

### [BLOCK] party-architect — Open question 2 proposes enforcing a data invariant in the UI while ruling out the layer that can enforce it
**Quotes:** > 2. **One document per type, or many?** The schema allows any number of rows per
**Quotes:** >    `doc_type`. FR-VEH-03 reads as though there is one insurance, one road tax
**Quotes:** >    and one inspection, plus "any other permit" — which implies a single current
**Quotes:** >    document for the three fixed types and many permits. Should the UI enforce
**Quotes:** >    that, or allow a history of superseded documents per type?
**Quotes:** > - Any schema change. If this change needs a migration, something has been
**Quotes:** >   misunderstood and that is worth stopping for.
**Problem:** "Should the UI enforce that" names the wrong layer for a uniqueness invariant, and the Out of Scope line removes the right one from the table in the same document. A one-current-document-per-type rule enforced in a Zod schema or a server action is advisory: anything that writes documents by another path — a later Excel import in change 007, a seed, a direct insert — violates it silently, and the rule has to be re-implemented in every writer. `party-po`'s recommendation to default to "many rows, no enforcement" would dissolve this finding if the artifact adopted it, but it has not; as written both options are still open and only one is reachable under the stated scope, so the implementer is the one who discovers the migration.
**Fix:** Resolve open question 2 before planning, and if the answer is "single current document per fixed type", either admit the migration into scope or state explicitly that the invariant is advisory-only for now and name the later change that makes it real. Do not leave it as a UI-level choice the implementer makes.
**Status:** upheld

### [BLOCK] party-architect — The file inventory names no type source for the six tables and the view this change reads
**Quotes:** > - **Files affected:** ~32 (estimated) — roughly 10 feature files, 4 routes,
**Quotes:** >   12 shadcn components, 4 test files, plus `nav-config.ts` and `lib/strings.ts`
**Quotes:** > - Read-only history sections on the detail page, sourced from the existing
**Quotes:** >   `maintenance_records`, `issues`, `trips`, `refuels`, `maintenance_parts`,
**Quotes:** >   `alerts` tables and the `v_vehicle_summary` view
**Quotes:** > - Any schema change. If this change needs a migration, something has been
**Quotes:** >   misunderstood and that is worth stopping for.
**Problem:** The change reads six tables and a view it did not create, under a strict-TypeScript, no-`any` regime, and the enumerated impact accounts for feature files, routes, shadcn components, tests, nav config and strings — and nothing that declares row types for those seven sources. "No migration" is not the same as "no type co-change": a view in particular is a separate declaration from the tables it draws on, and `v_vehicle_summary` is named here for the first time in this change's inventory. If the type declarations for any of the seven are absent or incomplete, that file must change in the same commit or the merge does not typecheck, and it is currently in neither the file count nor the task surface.
**Fix:** Add the type-declaration file to the impact list, state which of the seven sources it already covers, and say whether `v_vehicle_summary` is among them. If it is not, the co-change is part of this commit and should be budgeted as such.
**Status:** upheld

### [WARN] party-architect — The `built: false` sidebar flag changes meaning and the artifact names only the file that holds it, not the one that reads it
**Quotes:** > - Sidebar links switched from `built: false` to real `Route`s
**Quotes:** > The console has a dashboard shell and a sidebar whose links go nowhere.
**Problem:** `built: false` is a config key with a consumer: something renders a nav entry differently, or inertly, when it is false. The impact list names `nav-config.ts` and no component. Switching an entry to "a real `Route`" leaves two things unspecified that two implementers would resolve differently — whether `built` is removed from the entry type (which changes the shape for every remaining unbuilt entry and the renderer that branches on it) or merely set true, and whether the vehicles entry keeps the same identity so that active-route highlighting still matches. This is the first of six modules to flip the flag, so the handling chosen here is the handling 003 through 007 repeat. No seat contested it.
**Fix:** Name the sidebar component alongside `nav-config.ts` in the impact list, and state whether `built` survives this change as a key or is removed from the entry type.
**Status:** upheld

### [WARN] party-architect — Open question 3 is asked as a number when the undecided thing is which layer limits the rows
**Quotes:** > 3. **Does the detail page need the full trip list?** A vehicle has ~29 trips in
**Quotes:** >    the seed but would accumulate hundreds a year. The proposal assumes the
**Quotes:** >    detail page shows a recent window with a "see all" link, rather than every
**Quotes:** >    trip ever. Confirm the window — last 20, or last 90 days?
**Quotes:** > 4. **Is 50 vehicles small enough for client-side filtering?** The proposal
**Quotes:** >    assumes yes: fetch all 50, filter and sort in TanStack Table, no server-side
**Quotes:** >    pagination.
**Problem:** Question 4 settles its seam explicitly — fetch everything, filter in the client — and question 3 does not. "Last 20" and "last 90 days" are answerable either as a `limit`/`where` in `queries.ts` or as a slice in the component after fetching every trip for the vehicle, and the artifact gives the implementer no steer. Three seats have now flagged the missing "see all" destination, so that half is well covered; the half that remains only this seat's is the seam — `party-security` asks for a bound to exist, `party-ba` and `party-po` ask where the link goes, and none of the three says which layer applies the bound, which is the part that makes the two builds indistinguishable today and divergent at scale.
**Fix:** State that history sections are limited in the query, not in the component, and apply the same rule to every section on the page. Either add the "see all" destination to the route list or say the link is deferred and name the change that adds it.
**Status:** upheld

### [WARN] party-architect — The read layer that is most of this change has no named test, and the only end-to-end test needs a live database
**Quotes:** > - Unit tests for the Zod schemas and any new display helpers
**Quotes:** > - A Playwright journey: sign in as Fleet Manager → create a vehicle → add a
**Quotes:** >   document → see both on the detail page
**Quotes:** > 5. **Vehicle detail page** — the hub. Identity and status header, then history:
**Problem:** The test surface covers the Zod schemas and display helpers — the write path and formatting — and the Playwright journey exercises create-vehicle and add-document. Neither touches the history sections, which the proposal argues are the central deliverable of this change. The journey as written ends at "see both on the detail page", i.e. the two rows the test itself just wrote; it never asserts on seeded maintenance, trips, refuels, parts, costs or alerts. `party-ba` makes the adjacent point that no criterion defines "genuinely complete"; the point this seat holds is that even a well-written criterion has no stub seam here, so the history tests are the ones that get skipped whenever the database is not up — and `party-ba`'s round-1 finding on the provisioning claim means "the database is not up" is the live case, not the hypothetical one.
**Fix:** Name a test for the history reads — either queries exercised against the seeded database with fixed assertions on known seed rows, or component tests against fixtures with the query functions stubbed at a named boundary. Extend the Playwright journey to assert on at least one seeded history section, not only on the rows the test created.
**Status:** upheld

### [WARN] party-architect — Two sibling modules are created for one aggregate with no stated rule for what goes where
**Quotes:** > - `features/vehicles/` — `schema.ts`, `queries.ts`, `actions.ts`, `components/`
**Quotes:** > - `features/vehicle-documents/` — same four parts
**Quotes:** > `features/` does not exist yet. This is the first module, so whatever shape it
**Quotes:** > takes is the shape changes 003 through 007 will copy five more times.
**Problem:** The artifact identifies the module shape as a deliverable in its own right and then specifies it as four filenames. Within this very change that is already under-determined: documents are only ever reached through a vehicle, they render inside `app/app/vehicles/[id]/page.tsx`, and the detail page needs both modules' queries at once — so the implementer must decide, with no guidance, whether the vehicle detail query fans out into `vehicle-documents/queries.ts`, whether a page composes two modules' queries directly, and whether `vehicle-documents/components/` may import from `vehicles/components/`. Two other seats arrived at the same gap from their own arrows — `party-po` prices the extra folder and explicitly hands the structure question here, `party-visionary` proposes a specific placement for the history reads — and neither can be acted on until the composition rule itself is written down.
**Fix:** State the composition rule explicitly — who calls whose queries, whether modules may import across the boundary, and what makes a sub-entity its own `features/` folder rather than a subdirectory of its parent. One paragraph settles it for all six modules.
**Status:** upheld

### [WARN] party-architect — Rebuttal of party-security's expiry-colour fix: deriving the colour in the read path builds the second evaluator the proposal's own rule forbids
**Quotes:** > 4. **Documents** — add, edit and remove documents against a vehicle, each with
**Quotes:** >    type, provider, reference number, issue date and expiry date, shown with the
**Quotes:** >    green / amber / red expiry state the alert engine already computes.
**Quotes:** > The UI must therefore **not** offer status as a
**Quotes:** > free choice — doing so would duplicate a rule that lives in Postgres, against
**Problem:** `party-security`'s diagnosis is right — an absent alert row rendering as green is a failure that looks like success — but its remedy, deriving the expiry colour on read from `expiry_date` and the settings thresholds, is a second evaluator of a threshold rule the artifact says already exists in the alert engine. That is the same duplication the proposal refuses two paragraphs later for vehicle status, and it diverges the moment the engine's amber window and the read-path's amber window are tuned at different times — at which point the document badge and the alerts inbox disagree about the same document, which is worse than a stale green because it is not detectable by looking at one screen. The structural objection is to the layer, not the goal: freshness is a property the source of the figure should expose, not a reason to recompute the figure somewhere else.
**Fix:** Keep the single evaluator and make staleness visible from it — have the engine's output carry a computed-at timestamp, so a missing or stale row renders as an explicit unknown state rather than green, and no second threshold comparison is written in TypeScript. Only `party-security` can withdraw their finding; this rebuts the remedy, not the hazard.
**Status:** upheld

### [NOTE] party-architect — Rebuttal of party-visionary's placement fix: relocating the history reads into five unbuilt module folders is itself a co-change the Scope list does not name
**Quotes:** > - `features/vehicles/` — `schema.ts`, `queries.ts`, `actions.ts`, `components/`
**Quotes:** > - `features/vehicle-documents/` — same four parts
**Quotes:** > - Read-only history sections on the detail page, sourced from the existing
**Quotes:** >   `maintenance_records`, `issues`, `trips`, `refuels`, `maintenance_parts`,
**Quotes:** >   `alerts` tables and the `v_vehicle_summary` view
**Problem:** `party-visionary` is right that a read of `maintenance_records` living in `features/vehicles/queries.ts` sets up a second query over that table in 003. But the fix — create `features/maintenance/`, `features/issues/`, `features/trips/`, `features/refuels/`, `features/parts/` and `features/alerts/` now, each holding one read — changes this commit's file inventory from the two folders the In Scope list names to as many as eight, and fixes the module boundary for five modules whose own shape has not been designed. That is a merge-radius consequence of their remedy, not an argument against their diagnosis: both readings are defensible and the artifact chooses neither. This is the same gap as this seat's composition-rule finding, and settling that rule settles this too.
**Fix:** Whichever placement is chosen, say it in the Scope list, so the folders created in this commit are the folders the artifact names. If the reads stay in `features/vehicles/`, state the handover rule 003 follows; if they move, list the folders as in scope.
**Status:** upheld

### [BLOCK] party-ba — The "data in the project right now" counts are asserted with no source, and the proposal later calls the same data seed data
**Quotes:**
> There are 50 vehicles, 150
> documents, 377 maintenance records and roughly 1,450 trips in the project right
> now, and the only way to read any of it is a SQL client.
> A vehicle has ~29 trips in
> the seed
**Problem:** The proposal says this data is in the project now, and open question 3 calls it "the seed". Those are different claims. The proposal never says whether a database was provisioned and loaded. Project CLAUDE.md states that no Supabase project exists and that migrations and RLS tests have never been run. The proposal also says "tested RLS policies" and "change 001 proved it does so correctly", and cites no run or report for either. The whole premise, "a database that nobody can see", and the claim that reads "need no new schema and no new policies" depend on a live, verified database. The text on the page does not establish one.
**Fix:** State where the counts came from (a query, a seed file, or a count asserted in the seed) and whether any database is running. If none is, restate the problem as "no UI exists over the schema and seed". Drop "tested" and "proved" unless a verification report is cited.
**Status:** upheld

### [BLOCK] party-ba — The proposal's own numbers contradict its scale argument for the trip list
**Quotes:**
> There are 50 vehicles, 150
> documents, 377 maintenance records and roughly 1,450 trips
> Every one of those tables already exists, is already seeded with a year of
> history
> A vehicle has ~29 trips in
> the seed but would accumulate hundreds a year.
**Problem:** The seed is said to hold "a year of history" and about 29 trips per vehicle (1,450 / 50). The same paragraph says a vehicle would accumulate "hundreds a year". Both cannot be true. Either the seed is not realistic, or the "hundreds" figure is unsourced. Open question 3 (window size) and the "see all" scope depend on this number. The figure also feeds the decision to read every history table now.
**Fix:** Reconcile the two figures, and cite the source of the real expected trips per vehicle per year.
**Status:** upheld

### [WARN] party-ba — The question the client wants answered is cross-fleet, but the deliverable answers it one truck at a time
**Quotes:**
> BRD section 13 names the question the client actually wants answered — *"which
> trucks cost us the most, and why?"*
> a dense TanStack Table over all 50 vehicles: registration,
> make and model, type, status, odometer, and a worst-of alert indicator.
**Problem:** "Which trucks cost the most" needs a comparison across vehicles. The list has no cost column and cannot be sorted by cost. Cost appears only as per-vehicle "cost totals" on the detail page. Someone would have to open 50 pages to answer the question. The stated pain is therefore not addressed by what ships, and dashboards are deferred to 006. The proposal uses this question as justification without saying that this change only enables it indirectly.
**Fix:** Either add a cost-per-vehicle column to the list, or say plainly that this question is not answered until 006 and stop citing it as the reason for this change.
**Status:** upheld

### [WARN] party-ba — The justification for building all read sections now rests on a claim its own text undercuts
**Quotes:**
> Deferring the read means the detail page ships
> three times (once empty, once half full, once complete) instead of once, and
> the client sees a page of empty boxes at the first demo.
> Every one of those tables already exists, is already seeded with a year of
> history
**Problem:** If the tables are seeded, a deferred section would show seeded data and not be "empty". Empty boxes appear only if the sections are not built at all. That is a scaffold, not the deferral the proposal is arguing against. The "ships three times" claim is also unsupported: no one has said sections must ship separately. The stated harm is partly a strawman, and it is the premise of the "one real design decision".
**Fix:** Name the real cost of deferral (rework, or a demo gap) and evidence that the client demo requires full history.
**Status:** upheld

### [WARN] party-ba — No acceptance criteria exist, and the one verification described does not test the main claim
**Quotes:**
> make the detail page genuinely
> complete rather than a scaffold with "coming soon" panels.
> A Playwright journey: sign in as Fleet Manager → create a vehicle → add a
> document → see both on the detail page
**Problem:** "Genuinely complete" is the central goal, but no criterion defines it, so it cannot fail. The only journey covers newly created records, which have no history. It never shows that maintenance, trips, refuels, parts, costs or alerts render for a seeded vehicle. FR-VEH-05's "full history" would pass while all of those sections are broken or empty. Nothing falsifies "list, filter, sort, search all 50" either.
**Fix:** Add criteria, each observable: for a named seeded vehicle, each history section shows N rows and the cost total equals a stated value. Add that filter and search return the expected set.
**Status:** upheld

### [WARN] party-ba — "Full history" in the requirement conflicts with the windowed detail page the proposal assumes
**Quotes:**
> Each vehicle has a detail page showing its full history:
> The proposal assumes the
> detail page shows a recent window with a "see all" link, rather than every
> trip ever.
**Problem:** "Full history" carries two readings, everything or a recent window. They produce different builds, and the proposal defers the choice to an open question. The "see all" link has no destination in scope, because no trip-list route is listed. The same ambiguity applies to the other history tables, and the proposal addresses only trips.
**Fix:** Define "full history" per section. If a window is used, say where "see all" goes, or drop the link from scope.
**Status:** upheld

### [NOTE] party-ba — "Remove" documents versus "no deletion" leaves the term undefined
**Quotes:**
> BRD section 6 rules out deletion. The UI offers
> activate and deactivate only.
> add, edit and remove documents against a vehicle
**Problem:** Rule 3 says the UI offers no deletion. Item 4 offers "remove" for documents. "Remove" could mean hard delete or deactivate/archive, and the build differs. Open question 2 ("history of superseded documents") depends on which it is.
**Fix:** Define "remove" for documents, and state whether BRD section 6 applies to them.
**Status:** upheld

### [WARN] party-po — Read-only history for six data domains is bundled into the first-module change with no cut line
**Quotes:**
> So: **write for vehicles and documents, read for everything else.**
> Read-only history sections on the detail page, sourced from the existing
> `maintenance_records`, `issues`, `trips`, `refuels`, `maintenance_parts`,
> `alerts` tables and the `v_vehicle_summary` view
**Problem:** The proposal argues for one big change instead of three staged ones. But the read sections are throwaway by its own account: "each later module replaces its own section's read with a full read-write one". Seven read sections (maintenance, issues, trips, refuels with fuel economy, parts, cost totals, alerts) are built here and partly rebuilt in 003 to 005. The cheaper variant is to ship list, create/edit, documents and a header with `v_vehicle_summary` and cost totals, then add the history tabs in a second PR within this change. The cost totals and open alerts answer "which trucks cost us the most", so they carry the value. Raw trip and refuel lists carry little. The proposal never names a cut line and never considers this variant.
**Fix:** Name the cut line explicitly. Rank the history sections by value. Ship the cost-totals, alerts and maintenance sections first. Defer the trip, refuel and parts lists unless the client demo needs them.
**Status:** upheld

### [WARN] party-po — Scope with no stated value: 12 shadcn components, a separate vehicle-documents feature, and a broad Playwright journey
**Quotes:**
> The shadcn/ui components this needs and the repo does not yet have
> (table, dialog, form, select, badge, tabs, alert-dialog, …)
> **Files affected:** ~32 (estimated) — roughly 10 feature files, 4 routes,
> 12 shadcn components, 4 test files
**Problem:** The trailing "…" makes the component list open-ended. Each component is code to maintain, though shadcn components are cheap to add. A second `features/vehicle-documents/` module with its own four-part skeleton adds files where documents could live inside `features/vehicles/`. A dialog or sheet could also replace the separate `/edit` page, since the detail page already shows identity. The estimate of ~32 files is the cost, and no value is attached to the split.
**Fix:** Enumerate the components actually required. State the value of the separate documents module and the separate edit route, or fold them in.
**Status:** upheld

### [NOTE] party-po — Cheapest defaults for the open questions are left to the reader
**Quotes:**
> Should the UI enforce
> that, or allow a history of superseded documents per type?
> Confirm the window — last 20, or last 90 days?
**Problem:** The cheapest defaults should be stated as the recommendation, not left open. Allow many documents per type with no enforcement, since the schema already does. Show the last 20 trips with no "see all" route, since a "see all" link implies another page that is not in the In Scope list. Enforcing one-current-document-per-type adds rules and UI with no stated value.
**Fix:** Recommend the cheap default on each open question. Drop the "see all" link or add its page to scope.
**Status:** upheld

### [BLOCK] party-security — The expiry and alert indicators fail open to green when the alert engine has not run
**Quotes:**
> registration, make and model, type, status, odometer, and a worst-of alert indicator.
> green / amber / red expiry state the alert engine already computes.
> - The alerts inbox and pg_cron scheduling — change 005

**Problem:** The list's worst-of indicator and the document expiry colour are both reads of state another process writes, and the process that keeps that state fresh (pg_cron scheduling) is explicitly deferred to change 005. An empty or stale `alerts` table therefore renders exactly as a healthy fleet: green, no banner, no "last computed at". A truck with expired insurance and a truck with no alert row computed are visually identical, and green is the permissive reading. This is the failure mode that looks identical to success, on the one indicator in the change whose whole purpose is to warn. Round 2: party-architect's finding on the worst-of indicator ("the artifact introduces it in a table component without saying the engine or the view supplies it") independently establishes that no seat can point to a source that is guaranteed populated — which is the precondition for this fail-open, not a refutation of it. The two findings are complementary: theirs owns where the ordering is defined, mine owns what the column renders when the ordered input is absent.
**Fix:** Derive the expiry colour for documents on read from `expiry_date` and the `settings` thresholds rather than from the presence of an alert row, so absence of data cannot read as "ok". For the worst-of column, render an explicit unknown state (grey, not green) when no alert computation timestamp is available, and surface the computation's age on the detail page so a stale engine is visible without opening the database.
**Status:** upheld

### [BLOCK] party-security — Documents are hard-deleted with no stated recovery path, in a module whose stated rule is that nothing is deleted
**Quotes:**
> 3. **Deactivate, not delete** — BRD section 6 rules out deletion. The UI offers
>    activate and deactivate only.
> 4. **Documents** — add, edit and remove documents against a vehicle, each with
>    type, provider, reference number, issue date and expiry date, shown with the

**Problem:** The proposal reasons carefully about vehicle destruction and then grants unconditional `remove` on documents one line later without applying the same reasoning. A vehicle document record (insurance, road tax, inspection) is the compliance evidence that the vehicle was legal on a date; removing the row destroys that history with no soft-delete, no audit trail and no undo, and the proposal names no recovery path. The destructive action is also the one reachable by a mis-click in a dialog. Note that no Supabase project is provisioned yet, so there is no backup to restore from either. Round 2: party-ba's NOTE that "remove" is undefined and party-visionary's finding that edit-in-place and removal both destroy renewal history both strengthen rather than weaken this — an undefined destructive verb with no stated recovery path defaults, at implementation time, to the irreversible reading.
**Fix:** Make document removal a soft delete (`deleted_at`/`deleted_by`, filtered out of the default view) so an operator can restore it, or state explicitly in the proposal why a document is safe to destroy and what the operator does to recover one removed in error. If hard delete stays, require a typed confirmation and record the removal in an audit row.
**Status:** upheld

### [BLOCK] party-security — "The UI offers deactivate only" is not a control; the delete grant stays reachable and the deletion is irreversible
**Quotes:**
> 1. **Delete or deactivate?** BRD section 6 says no deletion, but the permission
>    matrix in ARCHITECTURE 6.2 grants the Fleet Manager `delete` on vehicles, and
>    change 001 implemented and tested that policy. The proposal assumes the UI
>    offers deactivate only and the delete policy stays unused.

**Problem:** The proposal's safety argument for vehicle data is that the UI does not offer the button. With Supabase, the browser session holds a key that reaches PostgREST directly; a policy that grants `delete` is exercisable by anyone holding a Fleet Manager session regardless of what the console renders. Declining to build the button is a UX decision, not an authorization boundary. The effect is irreversible and likely cascading (documents, maintenance records, trips attached to the vehicle), and no recovery path is stated for a vehicle deleted this way. The proposal leaves this as an open question, which means the default outcome of shipping is the over-broad grant surviving into production unexercised and untested. Round 2: party-visionary reaches the same line from the precedent side and names a concrete second caller — the change-007 Excel import performing a "replace fleet" delete-and-reinsert that "will pass every policy". That is an independent confirmation that the grant has reachable callers beyond the console, which is exactly the claim this finding rests on.
**Fix:** Resolve this open question before planning rather than after, in the direction of the narrowest grant that still works: drop or restrict the `delete` policy on vehicles (and their child tables) in a migration, leaving deactivate as the only reachable state change. If a hard delete is genuinely wanted, scope the policy to `owner` and state the recovery path (backup/restore or soft-delete tombstone) in the spec.
**Status:** upheld

### [BLOCK] party-security — The entire read surface rests on RLS the proposal asserts is proven, against a project record that says it has never been executed
**Quotes:**
> history, and is already governed by tested RLS policies. Reading them needs no
> new schema and no new policies.
> 001 proved it does so correctly. The UI must therefore **not** offer status as a

**Problem:** This change is the first thing to read `maintenance_records`, `issues`, `trips`, `refuels`, `maintenance_parts`, `alerts` and `v_vehicle_summary` from a browser session, and it adds no authorization layer of its own — RLS is the sole gate on all seven. The proposal states that gate is tested and proven, while the project's own standing instruction is that no Supabase project exists, the policies "have never been executed", and the correct description is "written and unverified". A row-visibility policy that is written-but-unexecuted fails open in the specific way that matters here: a view (`v_vehicle_summary`) created without `security_invoker` executes as its owner and returns every vehicle's cost history to any authenticated session, including a driver. There is no second check anywhere in this design to catch that, and the symptom (data renders fine) is indistinguishable from correct behaviour. Round 2: party-ba's BLOCK reaches the same two sentences from the evidence side and confirms independently that neither "tested" nor "proved" is anchored to any cited run. Two seats reading different lenses landing on the same unsupported predicate is the strongest signal on this panel.
**Fix:** Make execution of the change-001 RLS suite against a provisioned project (AC-D1…AC-D6) a hard precondition of this change, as change 001's spec already intends, and add a Playwright or pgTAP case that signs in as `driver` and as `editor` and asserts the detail page's history sections return nothing for a vehicle they are not entitled to. Explicitly confirm `v_vehicle_summary` is `security_invoker` before reading it from a user session. Until then, the proposal should describe these policies as written and unverified rather than tested and proven.
**Status:** upheld

### [WARN] party-security — Server actions are specified with validation but no authorization step
**Quotes:**
> 2. **Vehicle create and edit** — one `schema.ts` Zod schema used by both the
>    React Hook Form client form and the server action, per CLAUDE.md rule 4.
> - `app/app/vehicles/new/page.tsx` — create
> - `app/app/vehicles/[id]/edit/page.tsx` — edit

**Problem:** Zod on the server answers "is this payload well-formed", never "may this caller do this". The proposal names the validation step for every write and names no role check for any of them, and a server action is a public POST endpoint whose page-level route guard does not protect it — a `driver` session can invoke the create, edit or deactivate action directly without ever loading the console. The project standard is deny by default, but the only denial described here is an implicit one inherited from policies that are themselves unverified (see previous finding), which makes this the second layer of a single-layer defence. Round 2: no seat contested the entry point, and party-architect's test finding confirms the Playwright journey exercises only the happy path as a Fleet Manager, so nothing in the stated verification surface would detect the missing check.
**Fix:** State in the spec that every vehicle and document server action begins with an explicit role assertion against the permission matrix (ARCHITECTURE 6.2) and returns a denial before touching the database, and that the Playwright journey includes a negative case: a `driver` or read-only session invoking the create and deactivate actions and being refused.
**Status:** upheld

### [WARN] party-security — The detail page's history reads are unbounded, and the bound is left to an unresolved open question
**Quotes:**
> 3. **Does the detail page need the full trip list?** A vehicle has ~29 trips in
>    the seed but would accumulate hundreds a year. The proposal assumes the
>    detail page shows a recent window with a "see all" link, rather than every
>    trip ever. Confirm the window — last 20, or last 90 days?
> assumes yes: fetch all 50, filter and sort in TanStack Table, no server-side

**Problem:** Seven history sections render on one page, and the only one whose row count is discussed is trips — and even that is deferred to an open question, so the default outcome of planning is "no limit specified, so select everything". Unbounded reads on a page that is the hub of the whole console give any authenticated session a cheap way to make the database do arbitrary work by reloading one URL, and the growth is in the data, not the request, so it degrades silently over a year rather than failing visibly on day one. Round 2: party-architect's WARN on the same open question settles a different half of it — which layer applies the bound — and explicitly notes that a component-side slice "produces identical screens today and diverges entirely" at scale. Their layer answer is the mechanism for my fix; neither finding subsumes the other, and party-ba's BLOCK on the contradictory trip counts means the volume figure the bound would be sized against is itself unsourced, which argues for a hard default limit rather than a tuned one.
**Fix:** Specify an explicit `limit` and ordering on every history query in the design, not only trips, with the "see all" link as the escape hatch, so the unbounded case cannot be reached by default. Resolve open question 3 before planning rather than deferring it into implementation.
**Status:** upheld

### [WARN] party-security — A failed history query is indistinguishable from an empty one
**Quotes:**
> 5. **Vehicle detail page** — the hub. Identity and status header, then history:
>    maintenance records, issues and breakdowns, trips, refuels and fuel economy,
>    parts used, cost totals, and open alerts. All read-only in this change; each

**Problem:** Seven independent reads compose one page and the proposal names no behaviour for any of them failing. The natural implementation renders a failed, denied or timed-out query as an empty section, so "this truck has no open issues" and "the issues query errored or was denied by a policy" produce the same screen. That matters most for the sections whose emptiness is a safety claim — open issues, open alerts, breakdowns — and for the cost totals, where one failed sub-query silently understates the answer to the question the client actually asked ("which trucks cost us the most, and why?"). Round 2: party-architect's test finding ("a query that silently returns the wrong vehicle's trips or drops a join passes every check") and party-ba's acceptance-criteria finding ("FR-VEH-05's 'full history' would pass while all of those sections are broken or empty") both confirm that nothing in the proposed verification distinguishes the degraded render from the healthy one. Their fixes add detection in CI; mine adds detection at runtime, where the operator sees it.
**Fix:** Require each history section to distinguish three states — loaded-and-empty, failed, and denied — rendering an explicit error state rather than an empty one, and require cost totals to refuse to display a number when any contributing query failed rather than displaying a smaller one.
**Status:** upheld

### [WARN] party-visionary — The detail page owns five other modules' reads, and every later change has to take its section back by hand
**Quotes:**
> 5. **Vehicle detail page** — the hub. Identity and status header, then history:
>    maintenance records, issues and breakdowns, trips, refuels and fuel economy,
>    parts used, cost totals, and open alerts. All read-only in this change; each
>    later module replaces its own section's read with a full read-write one.
> - `features/vehicles/` — `schema.ts`, `queries.ts`, `actions.ts`, `components/`
**Problem:** The artifact does not say where the reads of `maintenance_records`, `issues`, `trips`, `refuels`, `maintenance_parts` and `alerts` will live. Based on the folders it lists, they land in `features/vehicles/queries.ts` and `features/vehicles/components/`. Change 003 will then write `features/maintenance/queries.ts` over the same table and has two options. One is the "replace" handover: edit the vehicles module, remove a query and rewire the detail page. The other is to skip that step and leave two queries over `maintenance_records`. Those two queries drift apart as soon as 003 changes what counts as a visible record. The same choice comes up again in 004 and 005. Nothing fails when a later change skips the handover, so both copies will most likely stay. The artifact calls itself the template for 003–007, so it also teaches that a module may query another module's tables from its own `queries.ts`. The round-1 findings from party-architect (no composition rule) and party-po (the reads are "throwaway") both come from this unstated placement.
**Fix:** Put each history read in the folder of the module that will own the table, for example `features/maintenance/queries.ts`, even if that folder holds only a read at first. The detail page should compose one section component per module, passing it a vehicle id. Change 003 then extends its own folder and does not touch `features/vehicles/`. The artifact should name this as the seam and stop calling it a later "replacement".
**Status:** upheld

### [WARN] party-visionary — "RLS allows delete, the UI hides it" becomes the pattern for enforcing business rules, and later modules will copy it
**Quotes:**
> 3. **Deactivate, not delete** — BRD section 6 rules out deletion. The UI offers
>    activate and deactivate only.
> The proposal assumes the UI
>    offers deactivate only and the delete policy stays unused.
**Problem:** party-security's BLOCK covers the runtime exposure today. This finding is about the precedent, which is a separate harm. This is the first time the codebase answers "the BRD forbids X but the permission matrix grants X", and the answer it ships is to leave out the button. Spare parts, users and service rules each carry their own BRD restrictions on deletion or writes. The changes that build them will copy this answer, and each copy leaves a tested, valid database path that any later server action, script or import can use. Change 007's Excel import of vehicles is the concrete case: a "replace fleet" import that deletes and re-inserts would pass every policy. The proposal treats open question 1 as a decision about vehicles only. It does not say it is choosing the rule for every later module.
**Fix:** Settle open question 1 so the database enforces the rule: drop or narrow the delete policy in a migration, or record why it stays. Also state the general rule the next modules should follow when the BRD and the permission matrix disagree.
**Status:** upheld

### [WARN] party-visionary — Editing documents in place destroys renewal history that no later change can rebuild
**Quotes:**
> 4. **Documents** — add, edit and remove documents against a vehicle, each with
>    type, provider, reference number, issue date and expiry date
> Should the UI enforce
>    that, or allow a history of superseded documents per type?
**Problem:** party-security's BLOCK covers "remove". party-architect's BLOCK shows that open question 2 is really a choice between two data models. This finding is about the one-way door neither of them names: editing in place. If renewal works by "edit the current document", every insurance or inspection renewal overwrites the previous provider, reference and dates. A later compliance report in 006, or an audit feature, that asks "who insured this truck last year, and did it ever lapse?" will find those rows gone. Moving to a supersede model later cannot bring back data entered before the switch. The artifact does not mark the edit-in-place option as the one that cannot be reversed.
**Fix:** Make the reversible option the default: a renewal adds a new row, and "current" means the latest row. If a single-document UI is wanted, build it as a view over that history. The artifact should note that the opposite choice cannot be undone for any data entered after it ships.
**Status:** upheld

### [NOTE] party-visionary — Rebuttal to party-po: the history reads are throwaway only because of where they are placed, so deferring them moves the rework rather than avoiding it
**Quotes:**
> All read-only in this change; each
>    later module replaces its own section's read with a full read-write one.
> So: **write for vehicles and documents, read for everything else.**
**Problem:** party-po's first finding treats the trip, refuel and parts sections as rework because 003–005 "partly rebuild" them, and recommends deferring them. That cost comes from putting the reads inside `features/vehicles/`. It is not a cost of building them now. If each read goes in the folder of the module that will own its table, then 003 and 004 extend code that already exists, and the reads become the first piece of those modules. Deferring the sections leaves the placement question open and hands it to 003 without guidance, so the first module's precedent is still unsettled. The cut line party-po asks for is reasonable on demo value. The rework argument for it only holds under the placement this panel should be asking the author to change.
**Fix:** Settle placement first (see this seat's first finding). After that, decide the cut line on demo value alone and drop rework as a reason.
**Status:** upheld

### [NOTE] party-visionary — Rebuttal to party-security's fix: deriving expiry colour in the read path makes a second copy of the alert engine's rule
**Quotes:**
> green / amber / red expiry state the alert engine already computes.
> - The alerts inbox and pg_cron scheduling — change 005
**Problem:** party-security's problem is sound: an alerts table that is empty or stale shows as green. The first part of its fix says to "derive the expiry colour for documents on read from `expiry_date` and the `settings` thresholds". If that derivation is written in a display helper, the codebase has two definitions of when a document is amber or red: the engine's and the UI's. Change 005 will rework the engine, for example with per-document-type lead times or grace periods. The detail page will then disagree with the alerts inbox about the same document, and nothing will fail. The fix closes a fail-open today by opening a drift that lasts. It also runs against CLAUDE.md rule 3, which puts alerts in Postgres.
**Fix:** Keep the fail-closed goal, but do the on-read derivation once in SQL: a view or function that the engine and the page both read, or that the engine calls. For the worst-of column, the grey "unknown" state party-security proposes needs no second rule and should stay as proposed.
**Status:** upheld

## Dissent

_Withdrawn findings. The severity token is prefixed WITHDRAWN so these do not count as live findings._

### [WITHDRAWN WARN] party-visionary — Cost totals and fuel economy get their first definition in UI code, and change 006 will define them a second time
**Quotes:**
> parts used, cost totals, and open alerts.
> - Dashboards, reports and Excel export — change 006
> BRD section 13 names the question the client actually wants answered — *"which
> trucks cost us the most, and why?"*
**Problem:** "Cost totals" and "fuel economy" are derived figures, and the artifact does not say where they are computed. If this change computes them in TypeScript, change 006 has to produce the same numbers again for reports and export, and the two definitions will drift apart.
**Fix:** Say that per-vehicle cost and fuel-economy figures come from a database view that change 006 will reuse.
**Status:** withdrawn — party-architect's round-1 BLOCK ("Fuel economy and cost totals are arithmetic placed in the read layer without naming the component that computes them") quotes the same lines. It names the same later copies in 003, 004 and 006, and asks for the same fix: say which figures `v_vehicle_summary` supplies, and treat the no-schema-change foreclosure as a decision. It also carries a higher severity than mine. Keeping both would file one finding twice. Mine is kept here only as agreement that the divergence will reach the client-facing report.
