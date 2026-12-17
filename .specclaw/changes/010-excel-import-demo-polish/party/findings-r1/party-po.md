### [BLOCK] party-po — Four separable deliverables bundled in one "high" complexity change, with no named cut line
**Quotes:**
> **Complexity:** high. This is the largest change so far, made of four separable parts.
> Choosing between the three PRs or splitting this one: the developer chose one change for all of step 7.
**Problem:** The proposal admits the parts are separable and names the cost (largest change so far). It still ships them together and prices none of them. The Import path (SheetJS upgrade, import function, preview UI) is the only part tied to a BRD acceptance item. Trips list, Users admin, demo-data cleanup and the staging runbook are independent of it. Bundling means a delay or defect in Users or invite handling holds back the import the client demo depends on. The developer's choice to keep one change is recorded, but the bundle's cost is not weighed against a cut line. At minimum the proposal should say which parts are demo-critical and which can slip.
**Fix:** Name the cut line. Import plus SheetJS upgrade plus sample file plus readable service types is the core. Trips, Users and the staging runbook follow as separate tasks that can slip without blocking the demo. If the bundle stays, put the core first in `tasks.md` and make it independently mergeable.
**Status:** upheld

### [WARN] party-po — Users page (role change, deactivate, invite with service-role key) has no stated value and a cheaper variant exists
**Quotes:**
> - invite by email through Supabase Auth's invite.
> - Invites run in server code with the service role, which is never sent to the client (rule 6), and a user cannot demote or deactivate themselves.
> This is the "users" item in the POC scope (CLAUDE.md).
> 1. **Users page scope.** Is invite-by-email in scope for the POC, given email is out of scope (CLAUDE.md)?
**Problem:** The only stated value is "it is in the POC scope list", which is a tidiness argument. The proposal does not say how many users the client will add during the demo, or why the Supabase dashboard cannot create about 50 users once. Invite adds the one piece that needs the service role key in app code, a new migration (0023), pgTAP tests and a grep guard. The proposal itself questions whether invite belongs. The do-nothing cost is small: roles are set in the dashboard or seed.
**Fix:** Ship the read-only list plus role change and active flag, and leave invite to the dashboard. Or state the value invite returns that justifies the service-role code path.
**Status:** upheld

### [WARN] party-po — Trips and fuel page is polish with no stated value
**Quotes:**
> - **Trips and fuel** (`/app/trips`): a fleet-wide trip list and refuel list, filtered by range, vehicle and driver.
> The nav still shows three "soon" items: Trips and fuel, Users and Import.
**Problem:** The only stated reason is that the nav says "soon". The cheaper variant is to hide the nav item (`built: false`) or leave the 009 reports as the way to see trips. No user, BRD journey or acceptance item is named as needing a fleet-wide trip list. It also adds an e2e spec (`trips.spec.ts`) that must stay green in the serial run.
**Fix:** Name the BRD journey that needs it. If none does, remove the nav entry or defer the page.
**Status:** upheld

### [WARN] party-po — Import dedupe and odometer rules are left open although they decide whether the import is usable, and check-step cost is unstated
**Quotes:**
> A maintenance row identical to one already stored is skipped.
> Should the import raise the vehicle odometer to the highest reading it sees, or reject the row?
> at most 5,000 rows per sheet.
**Problem:** The all-or-nothing rule means one rejected historical row, such as an odometer above the current reading or a typo-duplicate skipped silently, blocks the whole import or loses data. The operator then loops through upload, fix and re-upload. The proposal gives no estimate of how many such loops to expect, and no cost for the 5,000-row cap. That is up to 20,000 rows across four sheets, run through `fn_save_maintenance` one by one inside one transaction. It does not say whether that fits a request timeout. Operator attention and runtime are unpriced.
**Fix:** State the expected real row count, about 50 vehicles and a few hundred history rows. Set the caps near that, not at 5,000. Decide the odometer and dedupe rules before approval, because each one changes the operator's workload.
**Status:** upheld

### [NOTE] party-po — `import_runs` audit table is cheap to drop for a one-time import
**Quotes:**
> The data model gains at most one small audit table, `import_runs` (who, when, file name, counts).
> Without it, `audit_log` and `created_by` record who did it, but not which file.
**Problem:** The import is described as one-time. A new table with RLS, policies, a pgTAP test and a "Last imported" panel returns little when `audit_log` already records who and when. The panel is a nice-to-have that comes with a data-model change.
**Fix:** Default to no `import_runs`. Add it only if the client asks to see import history.
**Status:** upheld

### [NOTE] party-po — Template-only import is the right cheap variant, and the sample file doubles as the demo asset
**Quotes:**
> Mapping arbitrary column layouts. The client's sheet is copied into our template.
**Problem:** This is the cheap choice and I have no objection to it. The remaining cost is manual copying of the client sheet, which should be stated as a demo-prep task with an owner. It is not unpriced code, but it is unscheduled work on the critical path to the "existing Excel history are loaded" acceptance item.
**Fix:** Add a task for copying the client's sheet into the template once it is shared, so the dependency is visible.
**Status:** upheld
