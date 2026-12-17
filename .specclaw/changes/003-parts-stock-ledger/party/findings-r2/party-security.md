### [BLOCK] party-security — Deleting a record is a hard delete with no recovery path, and it leaves an issue marked resolved
**Quotes:**
> **D6. Maintenance records can be deleted by the Fleet Manager only.**
> Stock is restored through D3, and the service schedule through the
> existing `zz_maintenance_recalc_service` trigger. Parts and stock movements
> cannot be deleted by anyone (the ledger is append-only).
**Problem:** The proposal lists two side effects of a delete that get reversed: stock and schedule. It leaves out a third. `fn_resolve_issue_on_repair` resolves the linked issue, and nothing reopens it when the record is deleted. So deleting a mistaken repair leaves an issue marked resolved with no repair behind it. That is a permissive state that looks like normal success. The record and its cascaded lines are also hard-deleted, with no soft delete, no audit row and no stated way for an operator to restore a delete made by mistake. The proposal also never says how the "append-only" ledger rows behave when the line they came from is cascade-deleted. If the movement references the line, that cascade either removes ledger rows, which breaks D1's invariant, or makes the delete fail. Round 1 supports this: party-architect independently flagged both the unreopened issue and the unspecified FK behaviour (findings 4 and 5). Neither seat answered the missing recovery path.
**Fix:** Before allowing deletes, state the recovery path: a soft delete (`deleted_at`) or an audit snapshot of the record and its lines. Reopen a linked issue when the record that resolved it is deleted, or block the delete while `issue_id` is set. State the foreign-key behaviour from `stock_movements` to `maintenance_parts` (set null or no reference, never cascade), and add a pgTAP test showing a record delete leaves every earlier movement in place.
**Status:** upheld

### [BLOCK] party-security — The ledger-sum invariant test cannot catch a reversal booked against the wrong part
**Quotes:**
> After this, every
> change to stock is a ledger row, and `qty_in_stock` equals the sum of the
> ledger for that part. A pgTAP test asserts that invariant.
> New triggers on
> `maintenance_parts` update and delete write the reversing movement (`in` for
> the old quantity, then `out` for the new one when it is an update).
**Problem:** The check is self-graded. The same trigger writes both the ledger row and the stock change, so the invariant holds even when both are wrong together. The D3 update rule talks only about the old and new quantity. It says nothing about a line whose `part_id` changes. Picture an update that swaps part A for part B, where the reversal and the new deduction both use `NEW.part_id`. Part A is never given back, part B nets to zero, and the invariant test still passes. That makes the one test meant to prove the ledger correct a green result for drifted stock. party-visionary's finding that "only a test keeps it honest" reinforces the point. No seat argued the test can detect this case.
**Fix:** In D3, state that the reversal uses `OLD.part_id`/`OLD.quantity` and the new deduction uses `NEW.part_id`/`NEW.quantity`. Add pgTAP tests that check stock levels against known expected numbers after a part swap, a quantity change, a line delete and a record delete, not only against the ledger sum.
**Status:** upheld

### [BLOCK] party-security — Migrations are called reversible, but D2 cannot be undone and D1's cut-over on live data is unstated
**Quotes:**
> They are applied over the Management API with no `db reset` available, so each one must be reversible and tested before it is applied.
> The legacy value `adjust` stays (Postgres cannot drop an enum
> value)
> An `in` or `adjust` row inserted into
> `stock_movements` is recorded but has no effect on stock.
**Problem:** The proposal itself says Postgres cannot drop an enum value, so the D2 migration cannot be fully rolled back. The reversibility promise is false for at least one migration on a live database that cannot be reset. Gap 1 also says `in` rows may already sit in the live ledger without having changed stock. That means the D1 invariant may already be false on the live project before D1 is applied. party-architect (BLOCK 1) and party-ba (WARN 1) reach the same gap from the structural side, and their fix is "recompute `qty_in_stock` from the ledger". That is the case this finding is about: recomputing silently rewrites every live stock figure, and the earlier values are not recoverable unless they are captured first. party-visionary confirms that the enum split is one-way.
**Fix:** List D2 as one-way and say how it is rolled back: leave the enum values, drop the check. Before D1, run a read-only reconciliation query on the live project. Record its output, including the pre-migration `qty_in_stock` for each part, and get the delta approved before any recompute. If they disagree, record the difference as explicit `adjust_in`/`adjust_out` (or opening-balance) rows rather than overwriting the column.
**Status:** upheld

### [WARN] party-security — The server action is the only Zod and role gate, but nothing stops a caller using the RPC directly
**Quotes:**
> `fn_save_maintenance(record jsonb, lines jsonb)` runs with
> `security invoker`, so RLS still applies. It inserts or updates the record
> and replaces its lines in one transaction. The server action checks the
> caller's role, validates with Zod, and calls this one RPC.
**Problem:** Any function in an exposed schema can be called through PostgREST by any user holding the anon key and a session. A caller who goes straight to the RPC skips the role check and the Zod validation. All that remains is RLS on each table, plus whatever the function itself checks in the raw `jsonb`. The proposal also does not say the function ties every element of `lines` to the record being saved. It does not say the function ignores fields the caller should not set, such as `parts_cost`, `created_by` or another record's `id`. party-architect's D4 finding also notes that it is undefined whether a supplied `parts_cost` is ignored or rejected. party-visionary's suggested `jsonb_populate_record` makes this worse unless audit and computed columns are stripped explicitly, because every column, including `created_by` and `parts_cost`, would then flow through from the caller.
**Fix:** Either revoke `execute` on the function from `anon` and `authenticated` and call it only from server code, or have the function check its own input. That means rejecting unknown keys, forcing each line's record id to the saved record, and ignoring computed or audit columns (this also applies if `jsonb_populate_record` is adopted). Add a pgTAP test that calls the RPC as a driver and as an editor with a bad payload.
**Status:** upheld

### [WARN] party-security — Option (a) gives Editors table-wide delete when only line replacement needs it
**Quotes:**
> (a) give Editors delete on `maintenance_parts` only (removing a line on a
> record they are editing is still "edit", and D3 restores the stock)
**Problem:** A `DELETE` policy on `maintenance_parts` is not limited to "a record they are editing". It lets an Editor delete any line on any record, at any time, outside the save function. Each delete puts stock back and lowers `parts_cost` (D4). The proposal states no rule for which records an Editor may touch. Neither party-architect's "diff the lines" nor party-po's "make D5 an upsert" removes this. A user who removes a line from the form still produces a delete, and under `security invoker` that delete still needs a table grant. So question 4 does not go away. It shrinks to how narrowly the grant is scoped.
**Fix:** Keep table `DELETE` away from Editors. Allow line replacement only inside `fn_save_maintenance`, for example as a narrowly scoped `security definer` function that checks the role and the record. Or, if the policy is kept, limit its `using` clause in a way the proposal spells out, and test that an Editor's direct `DELETE` is refused.
**Status:** upheld

### [WARN] party-security — The stocktake takes its difference from a stock figure that can change before the write
**Quotes:**
> the stocktake form takes the counted quantity, and a Postgres
> function works out the difference and writes the right movement.
**Problem:** The function reads `qty_in_stock` and writes the difference. Usage can be booked between the physical count and the submit, or between that read and the insert. In either case the adjustment wipes that usage out with no warning. The proposal also does not say what happens when the counted quantity equals current stock. `quantity > 0` forbids a zero movement, so that case either raises an error or writes nothing and the stated reason is lost. party-architect's contract finding lists the same lock and zero-difference gaps as unspecified. This finding is about the consequence: lost usage with no visible signal.
**Fix:** Lock the part row (`select ... for update`) while working out the difference. Have D1's trigger update stock with `qty = qty + delta`, not by reading and writing back. Let the form send the stock level the user saw, and refuse with a visible message if it has changed. State the zero-difference behaviour, for example recording the stocktake with no movement, and say so in the UI.
**Status:** upheld

### [WARN] party-security — The "insert-only" data script still changes stock, schedules and issues on the live project
**Quotes:**
> AC-9: a data-only SQL script, applied with `npm run db:apply`, adds 25 or
>   more records to one demo vehicle. It only inserts; nothing is reset or
>   deleted.
**Problem:** Inserting a maintenance record fires triggers. `fn_recalc_after_maintenance` resets the service schedule, any parts lines deduct live stock and raise `low_stock`, and an `issue_id` resolves an issue. So "only inserts" understates what the script does to the shared demo data. The project rule is never to delete data, so these 25+ rows cannot be cleaned up once applied. party-po's alternative, a unit test with an injected page limit, would remove this exposure entirely. If the script is kept, the finding stands.
**Fix:** Prefer party-po's injected-limit test. If the script stays, state in the proposal that its rows are dated earlier than the vehicle's latest real service and carry no parts lines and no `issue_id`. Run it in a transaction that first checks the vehicle's current schedule values and checks them again afterwards, failing if they changed.
**Status:** upheld

### [WARN] party-security — The AC-10 e2e test adds vehicles to the live project that can never be deleted
**Quotes:**
> A vehicle created by the e2e test is in exactly that state
>   until the next sweep, so no special seed row is needed.
**Problem:** Change 002 made vehicles undeletable. Every e2e run against the live project therefore leaves another permanent vehicle in the demo fleet, with no cleanup path. The test also gives a false result when the nightly sweep runs between creating the vehicle and checking the page: it fails, or it gets weakened to pass. party-ba and party-architect independently flagged the timing half. No seat addressed the accumulation of vehicles that cannot be deleted.
**Fix:** Give e2e vehicles a recognisable marker and a stated retention or cleanup route, or seed one fixed vehicle that the sweep is told to skip. Make the test assert `alerts_computed_at is null` before it checks the header text.
**Status:** upheld

### [WARN] party-security — Rebuttal to party-po: the "smallest variant" that defers D3 keeps a silent stock-drift path open
**Quotes:**
> Reading the schema closely shows **five gaps in the stock ledger**. Each one
> lets `qty_in_stock` disagree with reality without anyone noticing:
> Editors may update `maintenance_parts`, and
>   the Fleet Manager may delete it (`for all`), and also delete whole records,
>   which cascades to their parts. All of these remove usage without giving the
>   stock back.
**Problem:** party-po's BLOCK proposes deferring D3 by "leaving record or line edits to the Fleet Manager and blocking line edits after save". That does not close the failure path. The Fleet Manager's `for all` grant, and the record-delete cascade this same change ships in D6, still remove usage without returning stock, and nothing warns that it happened. Under the failure-mode lens, a variant that ships D6 deletes without D3 turns a latent gap into one that users can reach. Whether to slim the change is party-po's call. Whatever cut is chosen, it must not ship record or line deletes without the stock reversal.
**Fix:** If D3 is deferred, also defer D6 and revoke delete and update on `maintenance_parts` for every role until D3 lands. That way the remaining gap fails closed (the edit is refused) rather than drifting stock silently.
**Status:** upheld
