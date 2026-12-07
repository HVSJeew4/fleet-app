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

### [WARN] party-visionary — Cost totals and fuel economy get their first definition in UI code, and change 006 will define them a second time
**Quotes:**
> parts used, cost totals, and open alerts.
> - Dashboards, reports and Excel export — change 006
> BRD section 13 names the question the client actually wants answered — *"which
> trucks cost us the most, and why?"*
**Problem:** "Cost totals" and "fuel economy" are derived figures, and the artifact does not say where they are computed. If this change computes them in TypeScript, change 006 has to produce the same numbers again for reports and export, and the two definitions will drift apart.
**Fix:** Say that per-vehicle cost and fuel-economy figures come from a database view that change 006 will reuse.
**Status:** withdrawn — party-architect's round-1 BLOCK ("Fuel economy and cost totals are arithmetic placed in the read layer without naming the component that computes them") quotes the same lines. It names the same later copies in 003, 004 and 006, and asks for the same fix: say which figures `v_vehicle_summary` supplies, and treat the no-schema-change foreclosure as a decision. It also carries a higher severity than mine. Keeping both would file one finding twice. Mine is kept here only as agreement that the divergence will reach the client-facing report.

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
