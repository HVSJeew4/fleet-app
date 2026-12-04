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
