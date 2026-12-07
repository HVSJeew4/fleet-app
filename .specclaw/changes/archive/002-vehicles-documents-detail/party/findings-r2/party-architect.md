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
