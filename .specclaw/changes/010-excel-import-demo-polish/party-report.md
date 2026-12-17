# Party Report: 010-excel-import-demo-polish

**Reviewed:** 2026-12-16
**Tier:** deep (classifier) — Adds a file-upload import that writes to live tables in one all-or-nothing function, a Users page that sends invites and changes roles through the service role key, and CI and deploy-readiness changes, so the blast radius, trust boundaries and release path all move at once.
**Panel:** party-po(sonnet), party-architect(opus), party-ba(sonnet), party-security(opus), party-visionary(fable)
**Verdict:** CHANGES_REQUESTED

## Summary

38 findings: 7 BLOCK, 26 WARN, 5 NOTE upheld — 0 withdrawn

## Findings

### [BLOCK] party-architect — Matching and dedupe implemented twice: once in the Check step, again in the import function
**Quotes:** > 2. **Check.** Every row is validated with one Zod schema per sheet (CLAUDE.md rule 4), and cross-checked against the database and the rest of the file:
**Quotes:** > The result is a **preview**: counts per sheet (new, already present and skipped, errors)
**Quotes:** > The import's own rules (matching, dedupe and counts) also live in that function, not in the UI.
**Problem:** Two places decide whether a row is new, already present or a duplicate. The Check step does it in the server action: it cross-checks registrations and part numbers against the database, finds in-file duplicates and produces the "new / already present and skipped" counts. The import function then does matching, dedupe and counts again. That gives two writers of the same fact. The first time they disagree, the preview promises one set of counts and the import writes another. That can happen through case or whitespace in a registration, through the "identical" key in open question 3, or through a row another user adds between check and import. Rule 3, which the proposal cites, says business rules are not duplicated outside Postgres. The handoff between the steps is also unspecified. The file is "not stored", so the Import step must either re-parse a re-uploaded file or take the checked rows back from the client. The proposal does not say which, or what payload shape the function accepts. party-security's round-1 BLOCK on direct RPC calls reaches the same gap from the trust side, which confirms that the gap is real.
**Fix:** Make the preview a dry run of the same Postgres function, for example with a `p_dry_run` flag that computes counts and errors and then rolls back. One path then produces both the preview and the import, and the function re-validates every row it is given. That also closes the security seat's "checked rows is a caller claim" gap. Keep only per-cell Zod shape validation in the action. State in the artifact how rows reach the Import step and the JSON shape the function takes.
**Status:** upheld

### [WARN] party-architect — Documents have no match key, so "re-running is safe" does not hold for them
**Quotes:** > documents become the current document per type (0010).
**Quotes:** > **Re-running is safe.** Existing vehicles (by registration) and parts (by part number) are matched and **never overwritten**. A maintenance row identical to one already stored is skipped. A second upload of the same file imports nothing and says so.
**Problem:** The proposal gives match rules for vehicles, parts and maintenance, but none for documents. A second upload of the same file would insert every document row again. Each imported document "becomes the current document per type", so it would also replace whatever is current for an existing vehicle. That contradicts "imports nothing", and it contradicts the out-of-scope line "Updating ... existing records through the import". Two implementers would pick different keys: type alone, type and reference, or type and expiry date. party-ba's round-1 finding on load-bearing match terms flags the same omission independently.
**Fix:** State the document dedupe key, for example vehicle, type, reference and expiry date. Also state what happens when an existing vehicle already has a current document of that type: skip, error, or supersede.
**Status:** upheld

### [WARN] party-architect — Replaying history through fn_save_maintenance gives order-dependent schedule state, and no order is specified
**Quotes:** > maintenance rows go through `fn_save_maintenance` with no part lines, so service schedules reset and alerts recompute;
**Problem:** The proposal says each call resets the service schedule. When years of history are replayed in one transaction, the schedule ends up reflecting whichever row was processed last, not the most recent service. A sheet sorted by vehicle, by garage or not at all gives different "next due" values for the same data. The contract does not specify the order in which rows are processed. It also does not say how this interacts with the odometer guard in open question 4, which is also order-sensitive. party-security's BLOCK on schedules silently moving backwards is the consequence of this unspecified contract.
**Fix:** Specify that maintenance rows are applied in ascending (vehicle, date, odometer) order, or that schedules and alerts are recomputed once per vehicle after all rows are inserted.
**Status:** upheld

### [WARN] party-architect — service_type becomes both a human label and a join key, and the co-changes are not all named
**Quotes:** > Fix it in `seed.sql`, and on the live project with a reviewed, one-off `update` of the demo rows. Only `DEMO-` vehicles' rules and records are changed; no rows are deleted.
**Quotes:** > Service rules and maintenance records must change together, because the schedule matches on `service_type`.
**Quotes:** > Modified: `package.json` and lock (xlsx source), `nav-config.ts`, `lib/strings.ts`, `seed.sql`, three older e2e specs.
**Problem:** The proposal says the schedule joins rules to records on `service_type` by string equality. It then changes the stored value from a key to display prose, and the import will write that column from the client's typed text. "Brake Inspection" and "Brake inspection" would silently fail to match a rule, and the schedule would not reset. The template lists "allowed values for every list column", but the proposal does not say whether service type is one of those lists. On blast radius: any pgTAP test, 009 report e2e or fixture that asserts the old key values must change in the same commit. The Modified list names only `seed.sql` and three older e2e specs, and those specs are there for timing fixes, not for this. party-visionary's finding covers the long-horizon cost of the same choice. This finding is limited to the merge-time co-changes and the unvalidated join.
**Fix:** Either keep keys in the data and render labels through `lib/strings.ts`, or keep readable values and make service type a closed list in the template that the import function validates against existing service rules. Add the affected tests to the Modified list.
**Status:** upheld

### [WARN] party-architect — Users role-change and deactivate: the enforcing layer and the co-changes are unspecified
**Quotes:** > `0023` users functions, if role changes need one;
**Quotes:** > deactivate or reactivate;
**Quotes:** > and a user cannot demote or deactivate themselves.
**Problem:** The proposal does not say which layer owns these rules. The self-guard could sit in the server action or in Postgres. Rule 3 points to Postgres, but the migration exists only "if role changes need one". Deactivation lands only half done unless the auth or RLS path reads the flag. The proposal does not name what must change in the same commit for a deactivated user to actually lose access: the role-check helper, RLS policies, a Supabase Auth ban, or middleware routing. It also does not say whether the active flag already exists or is a schema change. That matters because Scope caps the data model at "at most one small audit table". party-security's escalation and session findings depend on this layer being named first.
**Fix:** Name the layer that enforces the self-guard (and any role ceiling). Name the mechanism that makes "deactivated" deny access, and the existing helpers or policies it touches. State whether the active flag already exists or is added by a migration.
**Status:** upheld

### [WARN] party-architect — Import and invite tests lack a deterministic seam against the shared live project
**Quotes:** > upload the clean sample, import it, and see the vehicles, history and stock;
**Quotes:** > Any test that writes cleans up after itself, so runs can repeat on the shared live project.
**Quotes:** > The usual protocol applies: snapshot before and after, the developer's go-ahead for each live write, and no deletes.
**Quotes:** > The invite path is tested in pgTAP and unit tests, not by sending real email.
**Problem:** On a second run, the import e2e sees "new" vehicles, history and stock only if the first run's `SAMPLE-` vehicles, documents, maintenance, ledger entries and recomputed alerts were removed. That cleanup is a cascading delete. It conflicts with the stated "no deletes" protocol, and the proposal does not specify it. Without it, the suite passes once and then fails, or it passes falsely on leftover rows, as party-security notes. The invite also runs the Supabase Auth admin call from server code. pgTAP cannot reach that call, and a unit test needs an injectable admin-client stub that the design does not mention.
**Fix:** Test the import function's semantics in pgTAP inside a rolled-back transaction. Have the e2e assert outcomes that do not depend on database state: use a per-run unique prefix and assert the reported created counts, then assert that a re-import creates zero. Alternatively, specify a scoped cleanup and get it approved as an exception to "no deletes". Name the stub seam for the Auth admin client.
**Status:** upheld

### [WARN] party-ba — The import is built for a client sheet nobody has seen, and the proposal contradicts itself on what changes if the sheet differs
**Quotes:**
> The client's own sheet (not yet shared, BRD §10) is copied into the template once. If the client's columns turn out to differ, only the template changes, not the import pipeline.
> Validated with one Zod schema per sheet (CLAUDE.md rule 4)
**Problem:** The stated problem is that the client's history lives in the client's Excel sheet. The proposal admits it has not seen that sheet. It then claims a column mismatch would only change the template. Its own design says otherwise. There is one Zod schema per sheet, a check step keyed to named columns, and a Postgres function that takes the checked rows. A different column set changes all three. The one claim that supports the "template, not pipeline" scope is therefore false as written. The proposal also never says who copies the data into the template, or whether the data has the shape the five sheets assume. The shape is assumed, for example one current document per type, or maintenance costs split into labour and parts.
**Fix:** State that the template and sheet schemas are provisional until the client's sheet is seen. Or make the import's success depend on a real sample from the client. Drop the claim that only the template changes.
**Status:** upheld

### [WARN] party-ba — Volume figures and "years of repairs" are asserted with no source
**Quotes:**
> That means about 50 vehicles, around 150 documents and years of repairs, each entered by hand.
> Limits: `.xlsx` only, at most 5 MB, at most 5,000 rows per sheet.
**Problem:** The 150 documents and "years of repairs" figures appear nowhere in the BRD citations, and the proposal gives no source for them. They justify building a bulk import instead of manual entry. They also set the 5,000-row and 5 MB caps. The proposal does not say whether the caps are chosen from real data or invented.
**Fix:** Cite where the counts come from, such as the BRD or the client. Otherwise mark them as guesses and don't derive limits from them.
**Status:** upheld

### [WARN] party-ba — The proposal states no acceptance criteria, and its main goal has no check
**Quotes:**
> "Import existing Excel data so the system is useful from day one"
> "All 50+ vehicles and the existing Excel history are loaded."
> Small fixes found while doing the above, each listed in `tasks.md`. Nothing speculative.
**Problem:** The proposal cites BRD §12 and §14 as the reason for the work. No criterion checks that the client's real history is loaded or that the Fleet Manager finds it useful. The e2e plan only proves the pipeline works on the invented `SAMPLE-` file. A green suite can ship while the client's actual sheet fails to import. "Nothing speculative" cannot fail. "The full suite is green" says nothing about the import.
**Fix:** Add a criterion tied to the BRD §14 outcome. Example: a copy of the client's real sheet, after mapping into the template, imports with zero errors on staging. Give each polish item a testable done condition.
**Status:** upheld

### [WARN] party-ba — "Polish" and "demo needs finishing" bundle unrelated pains, and the Users and Trips work has no stated problem
**Quotes:**
> The nav still shows three "soon" items: Trips and fuel, Users and Import.
> **Users** (`/app/users`), Owner and Fleet Manager:
> **Trips and fuel** (`/app/trips`): a fleet-wide trip list and refuel list, filtered by range, vehicle and driver.
**Problem:** The only pain offered for Trips and Users is that the nav says "soon". That is a symptom. No user is named who is blocked because these pages are missing. The proposal never says which BRD §13 demo journey needs a trips list or user management. The real pain might be an unfinished-looking demo, but then the fix is hiding the nav items or labelling them. Building two modules answers a different problem. The Users page also adds invite-by-email, which open question 1 admits may be out of scope.
**Fix:** For each module, name the journey or user that fails without it. Otherwise remove it from the problem statement and handle it as nav cleanup.
**Status:** upheld

### [WARN] party-ba — "Identical" maintenance row and "already present and skipped" are load-bearing terms with competing readings
**Quotes:**
> A maintenance row identical to one already stored is skipped. A second upload of the same file imports nothing and says so.
> counts per sheet (new, already present and skipped, errors)
> "Identical" means same vehicle, date, type, odometer and work done.
**Problem:** "Identical" is defined only in an open question. The main text uses it for the claim "re-running is safe" without that definition. The definition omits cost, garage and downtime. A re-upload with a corrected cost would be skipped silently and the correction lost. This contradicts "imports nothing and says so". "Skipped" is also used both for harmless duplicates and for cases where data differs. Documents and parts matching rules are never stated. A document is "current" per type, but there is no rule for a file row against an existing document of the same type with different dates.
**Fix:** Define the match key and the behaviour for each sheet in the proposal. Say whether a matched row with different field values is reported as a warning or as skipped.
**Status:** upheld

### [NOTE] party-ba — "Live" and "staging" name the same Supabase project, so the staging-demo premise is unclear
**Quotes:**
> There is no staging deployment for the client demo that ARCHITECTURE §11 plans
> The Supabase project `hrcymuxucnikrrfcmqgj` (eu-west-1) already serves that role.
> the import is *meant* to write to the live project, and the demo-data fix updates live rows.
**Problem:** The Problem section says there is no staging. The solution says the existing project already is staging. The Risk section calls the same project "live". It is also where the e2e suite writes. The proposal assumes the client demo environment and the e2e target can be the same database. It does not say what state the client should see. A client-facing run could start from tests that wrote data, or from `SAMPLE-` rows left behind.
**Fix:** Pick one term. State whether the client demo database is separate from the e2e target, and what its starting state is.
**Status:** upheld

### [BLOCK] party-po — Four separable deliverables bundled in one "high" complexity change, with no named cut line
**Quotes:**
> **Complexity:** high. This is the largest change so far, made of four separable parts.
> Choosing between the three PRs or splitting this one: the developer chose one change for all of step 7.
**Problem:** The proposal admits the parts are separable and names the cost (largest change so far). It still ships them together and prices none of them. The Import path (SheetJS upgrade, import function, preview UI) is the only part tied to a BRD acceptance item. Trips list, Users admin, demo-data cleanup and the staging runbook do not depend on it. Bundling means a delay or defect in Users or invite handling holds back the import the client demo depends on. The developer's choice to keep one change is recorded, but the bundle's cost is not weighed against a cut line. At minimum the proposal should say which parts are demo-critical and which can slip.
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

### [BLOCK] party-security — The import gate lives in the server action, but the function it guards can be called directly
**Quotes:**
> 3. **Import.**
>    - Allowed only when there are no errors.
>    - One Postgres function takes the checked rows and writes them **in one transaction**: all or nothing.
>    - It runs as the Fleet Manager (`security invoker`), so RLS applies and no service role key is used (rule 6).
**Problem:** The file is not stored, and the Zod check runs in the upload action. So the rows the function receives at the import step have to come back from somewhere, most likely the client. A `security invoker` function in an exposed schema can also be called through PostgREST RPC by any authenticated Fleet Manager session. Nothing in the proposal says the function checks the rows again itself: Zod types, allowed list values, the 5,000-row cap, or the "no errors" rule. As written, "checked rows" is a claim the caller makes, not something the function verifies. Anyone who can call the RPC or edit the preview payload can skip every check in step 2. RLS only limits which tables get written, not whether the values are valid. party-architect's round-1 finding found the same gap ("does not say which", meaning re-upload or client-returned rows) from a different angle. Its dry-run fix would close this exposure only if the function also enforces the shape checks and the "no errors" gate itself. The proposal does not say that yet.
**Fix:** Either re-parse and re-check on the server inside the import action and never accept rows from the client (send the file again, or keep the checked payload server-side under an ID tied to the session), or have the function re-check every constraint itself and reject on any failure. Revoke `execute` on the function from `authenticated`/`anon` if only the server action should call it. Add a pgTAP test that calls the function directly with invalid rows.
**Status:** upheld

### [BLOCK] party-security — A committed import cannot be undone, and imported rows cannot be identified
**Quotes:**
> **Live data.** Unlike earlier changes, the import is *meant* to write to the live project, and the demo-data fix updates live rows. The usual protocol applies: snapshot before and after, the developer's go-ahead for each live write, and no deletes.
> Without it, `audit_log` and `created_by` record who did it, but not which file.
> - Updating or deleting existing records through the import.
**Problem:** "All or nothing" protects against a partial write. It does not protect against a wrong file being imported in full, such as the wrong sheet, shifted columns that still pass Zod, or a test file. Once the import commits, the run has created vehicles, current documents (which replace earlier ones, per 0010), maintenance records that reset service schedules, and stock-ledger entries. The proposal has a "no deletes" rule, allows no update or delete through the import, and leaves `import_runs` optional. Together these mean there is no stated way to find or reverse one run's rows. "Snapshot before" names an artifact but no restore procedure. On a shared live project, restoring a snapshot also rolls back every unrelated write made since. party-visionary reached the same conclusion independently: provenance cannot be added after the first import. Their staging-becomes-production finding adds that the first import is likely to be the client's real data.
**Fix:** Make `import_runs` mandatory instead of an open question, and stamp every inserted row (or a linking table) with the `import_run_id`. Specify how to reverse one run: an owner-only function that removes or voids exactly that run's rows, writes reversing ledger entries, and restores the documents it replaced. Alternatively, state plainly that recovery is a point-in-time restore, and say who runs it.
**Status:** upheld

### [BLOCK] party-security — Matching on registration alone attaches imported history to an existing vehicle and silently resets its service schedule
**Quotes:**
> - **Re-running is safe.** Existing vehicles (by registration) and parts (by part number) are matched and **never overwritten**.
> - maintenance rows go through `fn_save_maintenance` with no part lines, so service schedules reset and alerts recompute;
**Problem:** A file row whose registration matches an existing vehicle is counted as "already present and skipped". Its other columns (VIN, make, model) are ignored, so a conflicting VIN or make is never reported. Maintenance rows for that registration are then written against the existing vehicle through `fn_save_maintenance`, which resets its service schedule and recomputes its alerts. A typo'd registration, or a stale history row dated after the real last service, can clear a real overdue alert. The dashboard then shows green, so a safety alert disappears and the result looks the same as a healthy import. party-architect's finding that the replay depends on row order makes this worse: an unsorted sheet can move "next due" forward even when every row is correct. The preview shows only counts, so the operator cannot see which existing vehicles' schedules will move.
**Fix:** When an existing vehicle matches but its other identifying columns differ, report an error (or at least a blocking warning) instead of skipping silently. In the preview, list each existing vehicle that will receive history, and show any service-due or alert change the import would cause. Do not let an imported history row move a schedule backwards or clear an alert unless its date is later than the last recorded service.
**Status:** upheld

### [BLOCK] party-security — Role change has no stated ceiling, so a Fleet Manager can escalate privileges or lock out the Owner
**Quotes:**
> - **Users** (`/app/users`), Owner and Fleet Manager:
>   - change a role;
>   - deactivate or reactivate;
>   - invite by email through Supabase Auth's invite.
>   - Invites run in server code with the service role, which is never sent to the client (rule 6), and a user cannot demote or deactivate themselves.
> - `0023` users functions, if role changes need one;
**Problem:** The only stated restriction is that users cannot demote or deactivate themselves. Nothing stops a Fleet Manager from promoting themselves or another user to `owner`, inviting a new user directly as `owner`, or demoting or deactivating the existing Owner. The invite runs with the service role, which bypasses RLS, so its authorization rests entirely on application code the proposal does not specify. The role-change function is only "if needed". The party being governed (a Fleet Manager) controls the verdict on its own privilege level. party-architect's finding that the enforcing layer is unspecified is the structural side of this; this finding is the exploit. party-po's suggestion to drop invite would remove the service-role path but leaves the role-change ceiling unaddressed.
**Fix:** State the rule: no one can grant a role above their own; only an Owner can grant, change or deactivate `owner`; and at least one active Owner must always remain. Enforce it in a Postgres function or trigger, not in the UI. Before the service-role invite call, check the caller's role on the server and reject any requested role above it. Add pgTAP tests for each escalation path.
**Status:** upheld

### [WARN] party-security — Deactivation does not say whether a deactivated user's live session is cut off
**Quotes:**
> - deactivate or reactivate;
**Problem:** Deactivation is usually done in a hurry, for example for a driver who has left or a lost phone. If it only sets a profile flag, the user's existing JWT and refresh token, and the driver PWA's offline outbox, can keep reading or writing until the token expires, unless RLS checks the active flag on every request. The proposal does not say which. A deactivated user who still has access looks exactly like one who has been cut off.
**Fix:** Specify that RLS helper functions reject inactive profiles, and that deactivation also bans or signs out the auth user (Supabase admin `ban_duration` or sign-out). Add a test that a deactivated user's existing session is denied.
**Status:** upheld

### [WARN] party-security — The size and row caps do not bound decompressed size or parse cost
**Quotes:**
> - A server action receives the file. Limits: `.xlsx` only, at most 5 MB, at most 5,000 rows per sheet.
**Problem:** An `.xlsx` file is a zip archive. A 5 MB upload can expand to gigabytes of XML (a zip bomb). If the 5,000-row cap is checked after the whole workbook is parsed, it does not bound memory or CPU. The number of sheets and columns is not capped either. The Fleet Manager is a trusted user, but they upload whatever file arrived by email. party-po's point about cost (lower the caps to match the real volume) is a separate argument and does not remove the need to bound parsing.
**Fix:** Cap the number of sheets and columns as well. Pass `sheetRows` to the SheetJS read call, and restrict `sheets` to the five template names, so parsing stops at the cap. Reject the upload if its decompressed size exceeds a set limit, and put a time limit on parsing.
**Status:** upheld

### [WARN] party-security — Imported formula text is stored as data and will reach the 009 CSV/XLSX exports
**Quotes:**
> **A crafted file.** Mitigated by the patched parser, size and row caps, server-only parsing, Zod on every cell, and formula-text treated as text.
**Problem:** Treating formula text as text keeps the import itself safe, but it stores strings such as `=HYPERLINK(...)` or `=cmd|...` in free-text columns (problem, work done, garage, supplier). The 009 reports then export these columns to CSV and XLSX, where they become live formulas when someone opens the export in Excel. That person may not be the one who uploaded the file.
**Fix:** Either reject or neutralise a leading `= + - @` (and tab or CR) in free-text cells at the Zod layer, or confirm that the 009 export escapes them. Add a test for either approach.
**Status:** upheld

### [WARN] party-security — The demo-data update script has no stated atomicity, so a partial run silently breaks schedule matching
**Quotes:**
> - Fix it in `seed.sql`, and on the live project with a reviewed, one-off `update` of the demo rows. Only `DEMO-` vehicles' rules and records are changed; no rows are deleted.
> - Service rules and maintenance records must change together, because the schedule matches on `service_type`.
**Problem:** The proposal states that the two sets must change together but gives no guarantee that they will. If the script updates rules and records in separate statements and stops partway, the two sets of `service_type` values stop matching. Service-due calculations and alerts for those vehicles then quietly stop working, and no error is raised. The scope also depends only on a registration-prefix string. party-architect and party-visionary argue that `service_type` should not become a label at all. If that is adopted, this script disappears and so does this finding. Until the proposal changes, it stands.
**Fix:** Run both updates in one transaction. Before committing, check that the counts match. Afterwards, check that every rule still finds its records. Print the IDs of the affected rows, and keep a reverse script next to the forward one as the recovery path.
**Status:** upheld

### [WARN] party-security — E2E cleanup on the live project needs deletes, and a failed cleanup turns the import test into a false pass
**Quotes:**
> - Any test that writes cleans up after itself, so runs can repeat on the shared live project.
> - upload the clean sample, import it, and see the vehicles, history and stock;
> - re-upload it and get nothing new;
**Problem:** The import e2e writes `SAMPLE-` vehicles, documents, ledger entries and history to the live project. Cleaning them up means deleting from the shared live database, which conflicts with "no deletes", and the only scope guard is a prefix. If cleanup fails or is skipped, the next run's "import the clean sample" step imports nothing. The "see the vehicles" assertion still passes because the vehicles are left over from the previous run. The test goes green without exercising the import. party-architect predicts the opposite outcome (the suite fails on the second run). Which one happens depends on how the assertion is written. As the proposal words it ("see the vehicles"), the false pass is the likelier outcome, so this finding stands alongside theirs.
**Fix:** Give each run a unique suffix in the sample registrations, and assert that the import counts show new rows created, not only that rows are visible. Limit cleanup to a function that deletes only that run's `import_run_id` rows and nothing else.
**Status:** upheld

### [WARN] party-security — Raising the odometer to the highest imported reading makes a typo permanent under the odometer guard
**Quotes:**
> 4. **Historical odometer readings.** A history row's odometer may be above the vehicle's current odometer if the sheet is out of date. Should the import raise the vehicle odometer to the highest reading it sees, or reject the row? The odometer guard (0004) decides what writes are allowed today; the design will follow it.
**Problem:** If the import raises the odometer, a single typo (1,500,000 instead of 150,000) moves the vehicle's odometer forward. The guard blocks decreases, so after that every real driver reading is rejected as too low, and service-due calculations jump ahead. The proposal names no way to undo this. party-po asks for the rule to be decided before approval because of operator workload. This finding concerns which answer can be recovered from, not when the decision is made.
**Fix:** Treat any reading above the current odometer as a preview error, or at least a blocking warning that shows the difference, instead of applying it silently. If raising is allowed, document an owner-only correction path that bypasses the guard and is audited.
**Status:** upheld

### [NOTE] party-security — The CDN tarball's integrity hash is trust-on-first-use
**Quotes:**
> **SheetJS upgrade (developer decision).** Replace `xlsx@0.18.5` (npm) with the patched 0.20.x tarball from `cdn.sheetjs.com`, pinned by exact version and integrity hash in `package-lock.json`.
**Problem:** npm writes the integrity hash from whatever it downloads the first time. Pinning protects later installs but does not prove the first download was authentic. party-visionary's finding about the advisory feed going quiet is a separate gap on the same dependency. Both should be addressed.
**Fix:** Before committing, compare the lockfile hash against the checksum SheetJS publishes for that version, and record where that checksum came from in the PR.
**Status:** upheld

### [WARN] party-security — Rebuttal of party-po's "drop import_runs": without it, a bulk write to the live project has no recovery path
**Quotes:**
> - The data model gains at most one small audit table, `import_runs` (who, when, file name, counts). See open question 2.
> Without it, `audit_log` and `created_by` record who did it, but not which file.
**Problem:** party-po argues that `import_runs` is cheap to drop because the import is one-time. When judged by failure mode, the one-time import is exactly the write that needs an undo. It is the largest single write to the live project, it replaces current documents, resets schedules and posts ledger entries, and it happens under a "no deletes" rule. `created_by` cannot isolate the rows, because the same Fleet Manager also creates rows through the forms (party-visionary makes the same point). Dropping the table removes the only planned way to identify a bad run's rows. The table's value is as a recovery key, not as a "Last imported" panel. This does not dispute party-po's cost reasoning on the panel itself.
**Fix:** Keep `import_runs`, and make an `import_run_id` stamp on the imported rows the reason for it. The UI panel can be dropped if the cost argument wins.
**Status:** upheld

### [BLOCK] party-visionary — The staging project becomes production the day the client's real history is imported, and the proposal never says so
**Quotes:**
> - The Supabase project `hrcymuxucnikrrfcmqgj` (eu-west-1) already serves that role.
> - **Live data.** Unlike earlier changes, the import is *meant* to write to the live project, and the demo-data fix updates live rows.
> - Any test that writes cleans up after itself, so runs can repeat on the shared live project.
**Problem:** The proposal calls one project the staging and demo project. In the same change it makes that project the home of the client's real fleet history, which is the BRD §14 "existing Excel history" import. After that, one database holds the client's real records, the `DEMO-` and `SAMPLE-` rows, and repeated e2e write-and-cleanup runs. The next likely change is the production environment, which is out of scope here. That change would have to pull real rows out from among demo and test rows, and nothing in the data marks which is which. If the client keeps using the demo URL instead, every later e2e run, seed fix and `scripts/` one-off writes to production by default. Once the Fleet Manager has entered data on top of the import, no later change can split the two cleanly. Round 2 adds support for this. party-ba's NOTE shows the artifact uses "staging" and "live" for the same project. party-security and party-architect both show that the e2e cleanup needs deletes on this project, against the "no deletes" rule. Both are merge-day symptoms of the same undecided status.
**Fix:** Decide in the proposal where the client's real Excel history goes. One option: import only the `SAMPLE-` file on this project and leave the real import to a production change. The other: declare this project production from now on, and say what that means for shared-project e2e runs and demo-data scripts.
**Status:** upheld

### [WARN] party-visionary — Making service_type human-readable turns a display label into a join key that later changes must rename in several places at once
**Quotes:**
> - The seed and the live demo rows use keys such as `brake_inspection` where a person would write "Brake inspection".
> - Service rules and maintenance records must change together, because the schedule matches on `service_type`.
**Problem:** After this change, one value does three jobs: schedules join on it, people read it, and the client types it into the Maintenance sheet. Two future changes will trip on this. First, any label fix (for example "Brake inspection" to "Brakes - inspection") becomes a data migration across rules, records and imported history. Second, the translation layer that CLAUDE.md keeps open cannot translate service types, because the English string is the key. Once real history is imported in this format, going back to keys means rewriting client data. party-architect filed the merge-day side of this (case mismatches, tests that change in the same commit). Their second fix option, keeping readable values but validating against a closed list, solves the merge-day problem. It leaves this one open, because the label is still the key.
**Fix:** Keep `service_type` as a stable key and display it through a label, either a label column or `lib/strings.ts`. The template's allowed-values list shows labels, and the check step maps them to keys.
**Status:** upheld

### [WARN] party-visionary — "Only the template changes" is false: every column lives in five places, one of them a hand-made binary
**Quotes:**
> The client's own sheet (not yet shared, BRD §10) is copied into the template once. If the client's columns turn out to differ, only the template changes, not the import pipeline.
> - **A sample import file**, `docs/samples/import-sample.xlsx`. It holds invented `SAMPLE-` vehicles, documents, history and parts, and is used by the e2e and the client demo.
> | Instructions | — | how to fill it, allowed values for every list column, date format |
**Problem:** Each template column is defined in five places:
- the template itself;
- a field in a per-sheet Zod schema;
- a key in the import function's row shape;
- possibly an entry in the Instructions sheet's allowed-values list;
- a column in the committed `import-sample.xlsx`.

The next migration that adds a vehicle or document field, or a new list value, must update all five, and nothing fails if one is missed. The committed binary sample will fall behind first, because it cannot be reviewed in a diff. The Instructions sheet's allowed values repeat lists that already exist in the database. party-ba showed that the artifact's claim is false on merge day. This finding is the ongoing cost that remains after that claim is corrected.
**Fix:** Name one source for the column and allowed-value definitions, and generate the template, the Zod schemas and the Instructions sheet from it. Generate the sample file with a script from a text fixture instead of committing a hand-edited binary.
**Status:** upheld

### [WARN] party-visionary — Imported rows carry no provenance, so a corrected re-import or an undo is impossible later
**Quotes:**
> - The data model gains at most one small audit table, `import_runs` (who, when, file name, counts). See open question 2.
> It would give a "Last imported: date, by whom, counts" panel and a way to tell imported rows apart.
> - **Re-running is safe.** Existing vehicles (by registration) and parts (by part number) are matched and **never overwritten**.
**Problem:** As described, `import_runs` holds only summary fields. No imported row points back to a run, so the table cannot "tell imported rows apart" as the proposal claims. The next likely change follows the client's real import: re-import a corrected sheet, or roll back a bad one. Both need to know which rows each run created. `created_by` cannot tell them, because the Fleet Manager also creates rows through the forms. Provenance cannot be added after the fact: rows imported before an `import_run_id` column exists can never be linked to their run. party-security's BLOCK covers the runtime side of this (an operator cannot undo a bad run). This finding covers the decision side: open question 2 cannot be postponed to a later change, because the answer is fixed by the first real import.
**Fix:** If `import_runs` is adopted, add a nullable `import_run_id` to the imported tables in the same migration. Otherwise, state plainly that imported rows cannot be told apart and the first import cannot be undone, so the developer accepts that knowingly.
**Status:** upheld

### [WARN] party-visionary — The maintenance dedupe key uses editable fields, so a later edit quietly breaks the "imports nothing" promise
**Quotes:**
> - **Re-running is safe.** ... A maintenance row identical to one already stored is skipped. A second upload of the same file imports nothing and says so.
> 3. **Maintenance dedupe key.** "Identical" means same vehicle, date, type, odometer and work done.
**Problem:** Safe re-runs depend on stored maintenance rows matching the sheet exactly. After the import, the Fleet Manager can correct the "work done" text or an odometer typo on the maintenance form. A service-type rename would also change `type` values in bulk. After either, re-uploading the same sheet duplicates every edited row, and the preview reports them as new. Nothing records what the original sheet row was, so the system cannot tell an edit from a new row. party-ba and party-architect show the key is undefined and implemented twice today. This finding is about what happens after a correct implementation ships: each later change that makes maintenance records editable weakens the promise without anyone noticing.
**Fix:** Store a source-row fingerprint (for example a hash of the original sheet row) on imported records and dedupe on that rather than on editable fields. Or narrow the promise to "a re-upload before any edits imports nothing".
**Status:** upheld

### [WARN] party-visionary — A CDN tarball dependency drops out of npm audit and Dependabot, so the next SheetJS CVE will not be flagged
**Quotes:**
> **SheetJS upgrade (developer decision).** Replace `xlsx@0.18.5` (npm) with the patched 0.20.x tarball from `cdn.sheetjs.com`, pinned by exact version and integrity hash in `package-lock.json`.
**Problem:** This change exists because npm advisories caught a parser CVE in the tree. After the move, the parser for untrusted uploads is a URL dependency. Registry advisories and update bots do not match it to a version, so the next SheetJS advisory raises no alert. Every later upgrade becomes a manual job with nothing to prompt it. party-security's NOTE is about the authenticity of the first download. This finding is about how current the version stays afterwards. Pinning protects against tampering, not against staying on an old version.
**Fix:** Name who watches for new versions. Either give it an owner plus a CI check that compares the pinned version with the vendor's latest, or put a note in the README runbook.
**Status:** upheld

### [NOTE] party-visionary — The upload-check-preview-transact pipeline is built as single-use when it is one step from reusable
**Quotes:**
> ARCHITECTURE §4 assigns "Data Import | One-time Excel import" to the Manager.
> - Importing trips, refuels, issues, alerts or maintenance part lines. History arrives as costs only, and the stock ledger is not back-filled.
**Problem:** The proposal builds a general mechanism, frames it as one-time, and hard-wires it to four sheets. The next import requests, such as refuel history or part lines, would copy the whole pipeline instead of adding a sheet. party-architect's dry-run fix (one Postgres path for preview and import) strengthens this case. If each sheet's definition holds its schema, columns, checks and writer, that one function can serve every sheet without forking.
**Fix:** Structure `features/import/` as a registry of sheet definitions, following the 009 report-definition pattern, even if only four are registered now.
**Status:** upheld

### [WARN] party-visionary — Rebuttal to party-po's NOTE: dropping import_runs is cheap today and cannot be reversed after the first real import
**Quotes:**
> The data model gains at most one small audit table, `import_runs` (who, when, file name, counts).
> Without it, `audit_log` and `created_by` record who did it, but not which file.
**Problem:** party-po says the table returns little because the import is "one-time", and suggests adding it "only if the client asks". That is a reversible-default argument applied to a decision that is not reversible. If the client asks after the real history is in, the table can be created, but the rows already imported can never be linked to it. The rows that matter most for a corrected re-import or an undo are exactly those first ones. party-security's BLOCK shows a wrong file can be fully imported. Once that has happened, the one-time framing is the reason provenance is needed, not a reason to skip it. The cost of the table is small and paid once. Leaving it out is paid in full the first time an import needs to be found or reversed.
**Fix:** Decide open question 2 before the client's real import, not on demand afterwards. If the table is dropped, record that imported rows are permanently indistinguishable from form-entered ones.
**Status:** upheld

## Dissent

No withdrawals.
