### [BLOCK] party-architect — D1's ledger invariant has no backfill for existing rows, and gap 1 says those rows already break it
**Quotes:** > 1. **Stock in and manual adjustments are never applied.** Only `fn_deduct_stock`
> changes `qty_in_stock`. An `in` or `adjust` row inserted into
> `stock_movements` is recorded but has no effect on stock.
**Quotes:** > After this, every
> change to stock is a ledger row, and `qty_in_stock` equals the sum of the
> ledger for that part. A pgTAP test asserts that invariant.
**Quotes:** > The seed contains no
> `adjust` rows, so nothing needs migrating.
**Problem:** The proposal's own gap 1 says that any `in` row already in the database is "recorded but has no effect on stock". On the live project, `qty_in_stock` can therefore already differ from the ledger sum. Any part whose starting quantity was set directly, with no opening movement, also differs. D1 adds a trigger that only affects new inserts, then asserts that the invariant holds for all rows. No step in the proposal reconciles existing rows: no opening-balance movement and no recomputation of `qty_in_stock` from the ledger. The "nothing needs migrating" claim covers only `adjust` rows in the seed. It does not cover `in` rows, rows on the live project, or the legacy `adjust` value, which has no sign and so cannot be summed. As written, the invariant test fails at merge, or the D1 migration leaves stock wrong on the live demo project.
**Fix:** Name a reconciliation step in the D1 migration: either insert one opening-balance movement per part, or recompute `qty_in_stock` from the ledger. State how any legacy `adjust` rows on the live project are classified before the invariant is asserted.
**Status:** upheld

### [BLOCK] party-architect — D1 adds a second low-stock clearer next to `fn_clear_low_stock` and does not say what happens to it
**Quotes:** > - `fn_clear_low_stock`: restocking clears that alert.
**Quotes:** > A new
> trigger on `stock_movements` insert updates `parts.qty_in_stock` and raises or
> clears the low-stock alert.
**Problem:** The proposal names an existing mechanism that clears the low-stock alert. It then gives that same job to the new `stock_movements` trigger. D1 says `fn_deduct_stock` stops updating `parts`, but says nothing about whether `fn_clear_low_stock` is dropped, rewritten or kept. If it is kept, two triggers each decide when the alert clears, and they will diverge as soon as the threshold logic changes. If it fires on `parts` updates, the new trigger's update of `qty_in_stock` also sets it off, so the alert is cleared by two paths. The same question applies to raising the alert, which `fn_deduct_stock` does today.
**Fix:** State in D1 that the new trigger is the only place the alert is raised or cleared. List `fn_clear_low_stock` and the alert code in `fn_deduct_stock` as changes in the same migration.
**Status:** upheld

### [WARN] party-architect — D5 replaces every line on every save, so D3 writes reversal movements for unchanged lines, and D5 only works if open question 4 is answered (a)
**Quotes:** > It inserts or updates the record
> and replaces its lines in one transaction.
**Quotes:** > New triggers on
> `maintenance_parts` update and delete write the reversing movement (`in` for
> the old quantity, then `out` for the new one when it is an update).
**Quotes:** > Because D5 runs as
> `security invoker`, replacing lines needs a `DELETE` grant.
**Problem:** "Replaces its lines" means delete plus insert. Together with D3, every edit to a record writes an `in` and an `out` movement for every line, including lines that did not change. The append-only ledger fills with reversals, and the D3 update trigger is never reached through the main write path. D5 also fails for Editors unless open question 4 is answered (a). The proposal presents (b) as a valid option, but choosing (b) breaks D5's contract. D5 and the Editor delete grant are coupled and must land together.
**Fix:** Specify that `fn_save_maintenance` diffs lines: update changed lines, insert new ones, and delete only the ones removed. Alternatively, state that D5 requires answer (a) and drop (b) as an option.
**Status:** upheld

### [WARN] party-architect — The reversal movements' link to their source line is unspecified, and record deletes cascade through that link
**Quotes:** > Deleting
> a record cascades to its lines, so stock comes back through the same path.
**Quotes:** > Parts and stock movements
> cannot be deleted by anyone (the ledger is append-only).
**Quotes:** > Stock in** (FR-PRT-02: date, quantity, cost, supplier)
**Problem:** The proposal does not say whether a `stock_movements` row refers to the `maintenance_parts` line or record that produced it, or what happens to that reference when D6 cascades a delete. If the reference cascades, deleting a record also deletes ledger rows, which breaks D6's append-only rule and D1's invariant. If it restricts, the delete fails. If it is set to null, reversals cannot be traced back. Reversals also reuse the `in` movement type, which FR-PRT-02 supplier stock-in already uses. Without a reference column, the part ledger on the part detail page cannot tell a supplier delivery from a corrected entry. Two implementers would build this differently.
**Fix:** State in D1 and D3 the reference columns on `stock_movements` and their on-delete behaviour. State whether reversals use `in` or a distinct type or reason.
**Status:** upheld

### [WARN] party-architect — D6 depends on delete behaviour from existing triggers that the proposal only describes as firing on save
**Quotes:** > - `fn_recalc_after_maintenance`: saving a service resets the schedule (FR-MNT-04).
**Quotes:** > - `fn_resolve_issue_on_repair`: a record with an `issue_id` resolves the issue (FR-BRK-06).
**Quotes:** > Stock is restored through D3, and the service schedule through the
> existing `zz_maintenance_recalc_service` trigger.
**Quotes:** > - Migrations for D1–D5, each with pgTAP tests
**Problem:** The proposal describes the schedule trigger as firing when a service is saved. D6 assumes it also recalculates the schedule when a record is deleted. Nothing in the proposal supports that, and no migration for D6 is in scope. Deleting a repair that resolved an issue also leaves that issue resolved, and D6 does not mention it. If either trigger fires only on insert or update, D6 lands without the change that makes deletes correct.
**Fix:** State in the proposal whether each trigger fires on delete. If not, add the delete branch, and a pgTAP test for it, to the scope of D6.
**Status:** upheld

### [WARN] party-architect — D4's parts_cost trigger updates `maintenance_records`, which fires the existing record triggers again on every line change
**Quotes:** > A trigger keeps
> `maintenance_records.parts_cost` equal to the sum of quantity × unit_cost over
> the record's lines.
**Quotes:** > - `fn_recalc_after_maintenance`: saving a service resets the schedule (FR-MNT-04).
**Problem:** A trigger on `maintenance_parts` that writes to its parent record is a second update to `maintenance_records` within one D5 call, and it runs once per line. Any existing trigger on record update, such as the schedule recalculation and issue resolution, fires again each time. That includes edits to an old record's lines, which can then reset the schedule. The proposal also does not say whether a `parts_cost` value supplied in D5's `record jsonb` is ignored or rejected. That leaves both the database function's contract and the Zod schema's contract open.
**Fix:** Specify the trigger order and restrict the existing record triggers to fire only on the columns they depend on. State that `parts_cost` is not accepted by `fn_save_maintenance` or the Zod schema.
**Status:** upheld

### [WARN] party-architect — The stocktake function has no specified contract
**Quotes:** > The user does not choose a
> direction: the stocktake form takes the counted quantity, and a Postgres
> function works out the difference and writes the right movement.
**Problem:** The function's name, arguments, return value and behaviour are all left open. Unspecified items include:
- whether it takes a row lock on `parts` before reading `qty_in_stock`;
- what it does when the counted quantity equals the current stock (write no row, or reject);
- where the required reason is stored;
- whether it runs as `security invoker`, like D5.
It is a contract shared by the server action and the database, and two implementers would build it differently.
**Fix:** Give the signature and the behaviour for zero difference and for concurrent writes in the proposal, or in the design as a named contract.
**Status:** upheld

### [NOTE] party-architect — D7 keeps the same demo rows in two places, and the AC-10 test depends on when the sweep runs
**Quotes:** > It only inserts; nothing is reset or
> deleted. The same rows go into `supabase/seed.sql` for local resets.
**Quotes:** > A vehicle created by the e2e test is in exactly that state
> until the next sweep, so no special seed row is needed.
**Problem:** The AC-9 rows are maintained as two copies: the data script and `seed.sql`. The two will drift. The AC-10 test is only deterministic because the nightly sweep usually does not run during the test, so it depends on wall-clock time. A run near the sweep window can fail or pass for the wrong reason.
**Fix:** Generate one copy from the other, or have the seed include the script. For AC-10, have the test assert that `alerts_computed_at` is null before checking the header text.
**Status:** upheld
