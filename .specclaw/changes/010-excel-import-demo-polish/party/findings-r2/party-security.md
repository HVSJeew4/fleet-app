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
