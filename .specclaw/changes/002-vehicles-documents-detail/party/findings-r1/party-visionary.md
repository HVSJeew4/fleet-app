### [WARN] party-visionary — The detail page owns five other modules' reads, and every later change has to take its section back by hand
**Quotes:**
> 5. **Vehicle detail page** — the hub. Identity and status header, then history:
>    maintenance records, issues and breakdowns, trips, refuels and fuel economy,
>    parts used, cost totals, and open alerts. All read-only in this change; each
>    later module replaces its own section's read with a full read-write one.
> - `features/vehicles/` — `schema.ts`, `queries.ts`, `actions.ts`, `components/`
**Problem:** The artifact does not say where the reads of `maintenance_records`, `issues`, `trips`, `refuels`, `maintenance_parts` and `alerts` will live. The listed folders mean they land in `features/vehicles/queries.ts` and `features/vehicles/components/`. Change 003 will then write `features/maintenance/queries.ts` for the same table and has two choices. It can do the "replace" handover, which means editing the vehicles module, removing a query, and rewiring the detail page. Or it can skip that, and leave two queries over `maintenance_records` that drift apart, with different column sets and different filters such as voided or soft-deleted rows, as soon as 003 changes what counts as a visible record. This happens again in 004 and 005. Nothing fails if a later change skips the handover, so the most likely result is that both copies stay. The artifact presents itself as the template for 003–007 ("five more will be written to match it"), so it is also teaching that a module may query another module's tables from its own `queries.ts`.
**Fix:** Put each history read in the folder of the module that will own the table, for example `features/maintenance/queries.ts`, even though that folder only holds a read at first. Have the detail page compose one section component per module, passing a vehicle id. Change 003 then extends its own folder and does not edit `features/vehicles/` at all. The artifact should state this as the seam and stop calling it a later "replacement".
**Status:** upheld

### [WARN] party-visionary — Cost totals and fuel economy get their first definition in UI code, and change 006 will define them a second time
**Quotes:**
> parts used, cost totals, and open alerts.
> - Dashboards, reports and Excel export — change 006
> BRD section 13 names the question the client actually wants answered — *"which
> trucks cost us the most, and why?"*
**Problem:** "Cost totals" and "fuel economy" are derived figures. Their rules are decisions: whether parts cost is included, whether labour is included, whether costs on voided records count, whether economy uses full-tank refuels only. The artifact does not say where these figures are computed. It names `v_vehicle_summary` as a source but does not say the view supplies them. If this change computes them in TypeScript for the detail page, change 006 has to produce the same numbers for the cost-per-truck report and the Excel export. It will either reimplement them in SQL or import a UI helper into a report pipeline. The detail page and the report will then show different totals for the same truck, and this is the exact question BRD section 13 says the client cares about. The client will see the mismatch before anyone on the team does. This also runs against CLAUDE.md rule 3, which puts critical rules in Postgres so the UI never duplicates them.
**Fix:** State in the artifact that per-vehicle cost and fuel-economy figures come from a database view, whether `v_vehicle_summary` or one that change 006 will reuse. If that view does not exist, say so. That contradicts "no schema change" and should be decided now, because the alternative is two definitions later.
**Status:** upheld

### [WARN] party-visionary — "RLS allows delete, the UI hides it" becomes the pattern for enforcing business rules, and later modules will copy it
**Quotes:**
> 3. **Deactivate, not delete** — BRD section 6 rules out deletion. The UI offers
>    activate and deactivate only.
> The proposal assumes the UI
>    offers deactivate only and the delete policy stays unused.
**Problem:** The default the proposal sets is that a BRD prohibition is enforced by leaving a button out, while the database still grants the permission. That is the first precedent for how this codebase handles "the BRD forbids X but the policy permits X". Spare parts, users and service rules each have their own no-delete or restricted-write rules in the BRD, and their changes will copy it. Each copy leaves a tested, valid path in the database that any later server action, script or import can use. The vehicles case is the one to look at: change 007 builds Excel import of vehicles, and a "replace fleet" import that deletes and re-inserts will pass every policy. The proposal raises this as open question 1 but treats it as a vehicles-only decision. It does not say it is choosing the pattern for every later module.
**Fix:** Settle open question 1 in favour of making the database the enforcer: drop or narrow the delete policy in a later migration, or record why it stays. Also state the general rule the next modules should follow when the BRD and the permission matrix disagree.
**Status:** upheld

### [WARN] party-visionary — Editing documents in place destroys renewal history that no later change can rebuild
**Quotes:**
> 4. **Documents** — add, edit and remove documents against a vehicle, each with
>    type, provider, reference number, issue date and expiry date
> Should the UI enforce
>    that, or allow a history of superseded documents per type?
**Problem:** Open question 2 is presented as a UI choice, but it is a one-way door for data. If the UI ships with "one current document per type, edit to renew", every insurance or inspection renewal made through it overwrites the earlier provider, reference and dates. Change 005 (alerts on expiry history), change 006 (cost and compliance reporting) or a later audit feature may want to answer "who insured this truck last year, and was it ever lapsed?". The rows they would need are gone, and switching to a supersede model later cannot recover them. Choosing "remove" on documents has the same effect. The artifact does not say that the edit-in-place option is the irreversible one.
**Fix:** Make the reversible option the default. Renewal adds a new row, and "current" means the latest row by expiry or issue date. If a single-document UI is wanted, build it as a view over that history. Note in the artifact that the opposite choice cannot be undone for any data entered after it ships.
**Status:** upheld
