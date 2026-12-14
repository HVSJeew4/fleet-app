# Party Report: 003-maintenance-parts-stock

**Reviewed:** 2026-12-14
**Tier:** deep (classifier) — It rewrites the live stock-deduction trigger and the stock ledger semantics (D1, D3), adds an enum split and a new parts_cost column to persisted maintenance data (D2, D4), and adds a new delete surface on maintenance records and lines, with an open question on whether Editors get DELETE on maintenance_parts that would change the RLS policies.
**Panel:** party-po(sonnet), party-architect(opus), party-ba(sonnet), party-security(opus), party-visionary(fable)
**Verdict:** CHANGES_REQUESTED

## Summary

37 findings: 6 BLOCK, 25 WARN, 5 NOTE upheld — 1 withdrawn

## Findings

### [BLOCK] party-architect — D1's ledger invariant has no backfill for existing rows, and gap 1 says those rows already break it
**Quotes:** > 1. **Stock in and manual adjustments are never applied.** Only `fn_deduct_stock`
> changes `qty_in_stock`. An `in` or `adjust` row inserted into
> `stock_movements` is recorded but has no effect on stock.
**Quotes:** > After this, every
> change to stock is a ledger row, and `qty_in_stock` equals the sum of the
> ledger for that part. A pgTAP test asserts that invariant.
**Quotes:** > The seed contains no
> `adjust` rows, so nothing needs migrating.
**Problem:** The proposal's own gap 1 says that any `in` row already in the database is "recorded but has no effect on stock". On the live project, `qty_in_stock` can therefore already differ from the ledger sum. Any part whose starting quantity was set directly, with no opening movement, also differs. D1 adds a trigger that only affects new inserts, then asserts that the invariant holds for all rows. No step in the proposal reconciles existing rows: there is no opening-balance movement and no recomputation of `qty_in_stock` from the ledger. The "nothing needs migrating" claim covers only `adjust` rows in the seed. It does not cover `in` rows, rows on the live project, or the legacy `adjust` value, which has no sign and so cannot be summed. As written, the invariant test fails at merge, or the D1 migration leaves stock wrong on the live demo project. In round 1, party-ba (opening balance) and party-security (live cut-over) reached the same gap from their own angles. That supports holding this finding. Security's fix (record the difference as `adjust_in`/`adjust_out` rows rather than overwriting the column) is the structurally right form of the reconciliation, because it keeps the ledger as the only writer.
**Fix:** Name a reconciliation step in the D1 migration. Prefer reconciling rows that write the difference as signed adjustment movements over recomputing `qty_in_stock` in place. State how any legacy `adjust` rows on the live project are classified before the invariant is asserted.
**Status:** upheld

### [BLOCK] party-architect — D1 adds a second low-stock clearer next to `fn_clear_low_stock` and does not say what happens to it
**Quotes:** > - `fn_clear_low_stock`: restocking clears that alert.
**Quotes:** > A new
> trigger on `stock_movements` insert updates `parts.qty_in_stock` and raises or
> clears the low-stock alert.
**Problem:** The proposal names an existing mechanism that clears the low-stock alert. It then gives that same job to the new `stock_movements` trigger. D1 says `fn_deduct_stock` stops updating `parts`, but says nothing about whether `fn_clear_low_stock` is dropped, rewritten or kept. If it is kept, two triggers each decide when the alert clears, and they will diverge as soon as the threshold logic changes. If it fires on `parts` updates, the new trigger's update of `qty_in_stock` also sets it off, so the alert is cleared by two paths. The same question applies to raising the alert, which `fn_deduct_stock` does today. No round-1 finding argued against this.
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
**Problem:** "Replaces its lines" means delete plus insert. Together with D3, every edit to a record writes an `in` and an `out` movement for every line, including lines that did not change. The append-only ledger fills with reversals, and the main write path never reaches the D3 update trigger. D5 also fails for Editors unless open question 4 is answered (a). The proposal presents (b) as a valid option, but choosing (b) breaks D5's contract. D5 and the Editor delete grant are coupled and must land together. party-visionary filed the same churn from the long-horizon side. That confirms the finding and does not replace it.
**Fix:** Specify that `fn_save_maintenance` diffs lines: update changed lines, insert new ones, and delete only the ones removed. Alternatively, state that D5 requires answer (a) and drop (b) as an option.
**Status:** upheld

### [WARN] party-architect — The reversal movements' link to their source line is unspecified, and record deletes cascade through that link
**Quotes:** > Deleting
> a record cascades to its lines, so stock comes back through the same path.
**Quotes:** > Parts and stock movements
> cannot be deleted by anyone (the ledger is append-only).
**Quotes:** > Stock in** (FR-PRT-02: date, quantity, cost, supplier)
**Problem:** The proposal does not say whether a `stock_movements` row refers to the `maintenance_parts` line or record that produced it, or what happens to that reference when D6 cascades a delete. If the reference cascades, deleting a record also deletes ledger rows, which breaks D6's append-only rule and D1's invariant. If it restricts, the delete fails. If it is set to null, reversals cannot be traced back. Reversals also reuse the `in` movement type, which FR-PRT-02 supplier stock-in already uses. Without a reference column, the part ledger on the part detail page cannot tell a supplier delivery from a corrected entry. Two implementers would build this differently. party-ba, party-security and party-visionary each raised part of this from their own lens, so the ambiguity is real.
**Fix:** State in D1 and D3 the reference columns on `stock_movements` and their on-delete behaviour. State whether reversals use `in` or a distinct type or reason.
**Status:** upheld

### [WARN] party-architect — D6 depends on delete behaviour from existing triggers that the proposal only describes as firing on save
**Quotes:** > - `fn_recalc_after_maintenance`: saving a service resets the schedule (FR-MNT-04).
**Quotes:** > - `fn_resolve_issue_on_repair`: a record with an `issue_id` resolves the issue (FR-BRK-06).
**Quotes:** > Stock is restored through D3, and the service schedule through the
> existing `zz_maintenance_recalc_service` trigger.
**Quotes:** > - Migrations for D1–D5, each with pgTAP tests
**Problem:** The proposal describes the schedule trigger as firing when a service is saved. D6 assumes it also recalculates the schedule when a record is deleted. Nothing in the proposal supports that, and no migration for D6 is in scope. Deleting a repair that resolved an issue also leaves that issue resolved, and D6 does not mention it. If either trigger fires only on insert or update, D6 lands without the change that makes deletes correct. party-security's BLOCK covers the resolved-issue consequence as a permissive state. This finding covers the co-change: a D6 migration that the scope list ("D1–D5") leaves out.
**Fix:** State in the proposal whether each trigger fires on delete. If not, add the delete branch and a pgTAP test for it to the scope of D6.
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
It is a contract shared by the server action and the database, and two implementers would build it differently. party-security's concurrency finding fills in what one branch of this contract should say. It does not remove the need to specify the contract.
**Fix:** Give the signature and the behaviour for zero difference and for concurrent writes in the proposal, or in the design as a named contract.
**Status:** upheld

### [NOTE] party-architect — D7 keeps the same demo rows in two places, and the AC-10 test depends on when the sweep runs
**Quotes:** > It only inserts; nothing is reset or
> deleted. The same rows go into `supabase/seed.sql` for local resets.
**Quotes:** > A vehicle created by the e2e test is in exactly that state
> until the next sweep, so no special seed row is needed.
**Problem:** The AC-9 rows are maintained as two copies: the data script and `seed.sql`. The two will drift. The AC-10 test is only deterministic because the nightly sweep usually does not run during the test, so it depends on wall-clock time. A run near the sweep window can fail or pass for the wrong reason.
**Fix:** Generate one copy from the other, or have the seed include the script. For AC-10, have the test assert that `alerts_computed_at` is null before it checks the header text.
**Status:** upheld

### [WARN] party-architect — Rebuttal of party-po: an upsert on lines does not make open question 4 disappear
**Quotes:** > Because D5 runs as
> `security invoker`, replacing lines needs a `DELETE` grant.
**Quotes:** > That
> means an Editor who adds the wrong part cannot remove it, only set its
> quantity, which must be more than zero.
**Problem:** party-po's fix says "Make D5 an upsert on lines so question 4 disappears." A diffing upsert, which my own D5 finding also recommends, does remove the churn. But when an Editor removes a line, the line still has to be deleted, and under `security invoker` that delete still needs RLS delete on `maintenance_parts`. The proposal's own text says an Editor cannot remove a wrong part today. So question 4 remains whichever way D5 handles lines. The only ways around it are a `security definer` path (party-security's suggestion) or accepting that Editors cannot remove lines. Treating the question as gone would let the coupling between D5 and the Editor grant land unaddressed.
**Fix:** Keep open question 4 open after D5 becomes a diff. Answer it as (a) with a scoped policy, or as a narrowly scoped definer function, or as (b) with the stated limitation.
**Status:** upheld

### [NOTE] party-architect — Coupling fact for party-po's cut lines: D3 cannot be deferred while Fleet Manager deletes (D6) or line edits ship
**Quotes:** > Editors may update `maintenance_parts`, and
> the Fleet Manager may delete it (`for all`), and also delete whole records,
> which cascades to their parts.
**Quotes:** > Stock is restored through D3, and the service schedule through the
> existing `zz_maintenance_recalc_service` trigger.
**Problem:** party-po proposes deferring D3 "by leaving record or line edits to the Fleet Manager and blocking line edits after save". The proposal says the Fleet Manager's existing `for all` grant and record-delete cascade are themselves gap 3. Restricting edits to the Fleet Manager does not close that path. D6 also restores stock only through D3. So any slice that ships the maintenance edit and delete screens has to ship D3 in the same merge, or remove update and delete on lines and records for every role in that slice. This is a statement about coupling, not a release order.
**Fix:** If the change is cut, put D3 in the same slice as D6 and as any line-edit UI, or state the RLS restriction that replaces it in the interim.
**Status:** upheld

### [WARN] party-ba — "qty_in_stock equals the sum of the ledger" is the key invariant, but the proposal never says where the opening balance comes from
**Quotes:**
> After this, every
> change to stock is a ledger row, and `qty_in_stock` equals the sum of the
> ledger for that part. A pgTAP test asserts that invariant.
> create and edit with the FR-PRT-01 fields.
**Problem:** The invariant holds only if every part's starting quantity is itself a ledger row. The proposal does not say whether seeded or newly created parts have an opening `in` movement. It also does not say whether the part create/edit form can set `qty_in_stock` directly (FR-PRT-01 is cited but not spelled out). If the form can, the form writes stock outside the ledger and breaks D1's claim. If the seed has stock but no ledger rows, the pgTAP test fails on day one, or it gets weakened to pass. The criterion is only falsifiable once the baseline is defined. Round 2: party-architect and party-security independently reached the same gap for existing live rows, which supports this finding.
**Fix:** State how initial stock enters the ledger (an opening movement at part creation and in the seed). State that `qty_in_stock` is not editable on the part form. Say what the invariant test is run against.
**Status:** upheld

### [WARN] party-ba — The `in` movement type carries two meanings, and the proposal builds on both
**Quotes:**
> **Stock in** (FR-PRT-02: date, quantity, cost, supplier)
> write the reversing movement (`in` for
> the old quantity, then `out` for the new one when it is an update)
> `fn_clear_low_stock`: restocking clears that alert.
**Problem:** `in` is used for a supplier receipt, which carries cost and supplier. It is also used for reversing a usage line that was edited or deleted. A reversal has no supplier or cost. The proposal does not say whether the two are distinguishable. Two readings give two builds. If reversals are plain `in` rows, the part ledger and usage history from FR-PRT-05 mix receipts with corrections. Any cost-of-stock-in reporting is wrong. A reversal also counts as "restocking" and may clear a low-stock alert. If reversals are a separate type, that is another enum change the proposal does not list. Round 2: party-architect and party-visionary both filed this from their own angles, so the ambiguity is real. My lens is that it changes what gets built.
**Fix:** Define whether a reversal is a distinct movement type or reference. Say what it means for the ledger view and for clearing the low-stock alert.
**Status:** upheld

### [WARN] party-ba — The justification for adding `other_parts_cost` is an unsourced claim about garage behaviour
**Quotes:**
> External garages often bill parts that are not in the
> catalogue, so a new nullable column `other_parts_cost` holds that amount
> `maintenance_records.parts_cost` is
> stored separately from the sum of its `maintenance_parts` lines.
**Problem:** Gap 4 names the problem as drift between the typed value and the lines. D4 then adds a new data-model column on the strength of "often", with no count or source. The proposal also never considers that the hand-typed `parts_cost` may exist for non-catalogue parts. If so, the "drift" is the field working as designed. The fix would then be a sibling field, not computing the total. The frequency of this case decides whether D4 is needed at all. Round 2: party-po reached the same unsourced-"often" point from the cost side.
**Fix:** Cite where the non-catalogue-parts case comes from (BRD clause or a real invoice). Otherwise drop `other_parts_cost` from D4 and treat it as an open question.
**Status:** upheld

### [WARN] party-ba — The AC-10 closure depends on an asserted system state, and the proposal states no acceptance criteria for its main claims
**Quotes:**
> A vehicle created by the e2e test is in exactly that state
> until the next sweep, so no special seed row is needed.
> Each one
> lets `qty_in_stock` disagree with reality without anyone noticing:
**Problem:** "Exactly that state" is asserted. The proposal does not say that vehicle creation leaves `alerts_computed_at` null, or that nothing else computes it before the test reads the header. A sweep or trigger firing between create and assert makes the test pass vacuously or flake. 002's AC-10 was left open because no such vehicle existed. The same unverified assumption is carried forward as the closure. Separately, the proposal names five gaps and a "without anyone noticing" harm. It gives no observable criterion for any of them except the one pgTAP invariant. Gaps 3, 4 and 5 have no stated failure observation, such as "editing a line then deleting the record returns stock to X". Round 2: party-security's finding that the invariant test is self-graded reinforces the missing-criteria half. The expected-number tests it proposes are the kind of falsifiable criteria this finding asks for.
**Fix:** State that creation leaves `alerts_computed_at` null, and make the test assert the null in the database before it checks the header. List one falsifiable observation per gap.
**Status:** upheld

### [NOTE] party-ba — Open question 3 mixes two forms, and the harm of the five gaps is inferred from schema reading, not observed
**Quotes:**
> Should the stocktake form
> warn when someone books usage of a part with zero stock
> Reading the schema closely shows **five gaps in the stock ledger**.
**Problem:** A stocktake form records counted quantities. Booking usage happens in the maintenance form. The question asks about a warning on the wrong form, so it is unclear which screen gets built. Separately, all five gaps come from reading the schema. The proposal reports no instance of actual stock drift on the demo project. The gaps are plausible by construction, but the premise is "could drift", not "has drifted". Round 2: party-po also noticed the wrong-form issue, and nobody disputes it.
**Fix:** Say which form carries the zero-stock warning. Label the gaps as latent defects found by inspection.
**Status:** upheld

### [BLOCK] party-po — Cheaper variant never considered: five-gap ledger rewrite plus atomic RPC bundled into one "large" change
**Quotes:**
> Reading the schema closely shows **five gaps in the stock ledger**. Each one
> lets `qty_in_stock` disagree with reality without anyone noticing:
> **Complexity:** large
> D1 and D3 rewrite the trigger that already deducts stock on the live demo project.
**Problem:** The proposal is a screens-and-actions change that also carries a ledger redesign (D1, D2, D3), a computed-cost trigger (D4), a new RPC (D5) and a data-model change. It names no cheaper variant. A smaller version captures most of the value. Ship the screens on the existing triggers and add only the gaps that cause wrong stock in normal use (D1 for stock in and adjust, because without it FR-PRT-02/03 do nothing). Defer D3 by leaving record or line edits to the Fleet Manager and blocking line edits after save. The proposal gives no incidence for the gaps: how often a line is edited or deleted on a ~50-truck fleet, or how often the second insert fails. It prices none of them against the risk it admits to, which is rewriting live trigger behaviour with no `db reset` available. The round-1 findings from the other seats strengthen this. D1 and D3 each need an unwritten reconciliation step, a reference column, a reversal type, delete branches on existing triggers and a locking contract. That is the real price of the "full" variant, and the proposal has not budgeted it.
**Fix:** Add a "smallest variant" section that compares minimal screens plus D1/D2 only with the full set. Justify each of D3, D4 and D5 by an expected frequency, or defer it.
**Status:** upheld

### [WARN] party-po — No cut line named; the change bundles separable deliverables
**Quotes:**
> ### In Scope
> - Maintenance list, filters, create, edit, and delete (Fleet Manager only)
> - Parts catalogue, part detail with ledger and usage history, stock in, stocktake adjustment
> - 002 carry-over AC-9 and AC-10, plus the 002 spec wording fix
> **Files affected:** ~40 (estimated)
**Problem:** Parts catalogue with stock in and stocktake, maintenance records, ledger hardening, and 002 carry-over are four independently valuable slices. About 40 files in one PR contradicts CLAUDE.md's "keep pull requests small". The proposal never says which slice ships first. The parts and stock slice (D1, D2, screens) has no dependency on D3 to D5. The AC-9 and AC-10 carry-over is unrelated to maintenance and could ship in under a day.
**Fix:** Name the cut lines, for example 003a ledger and parts, 003b maintenance, and 003c carry-over. Ship the cheapest slice first.
**Status:** upheld

### [WARN] party-po — D4 `other_parts_cost` and the read-only cost field add scope for a drift never quantified
**Quotes:**
> External garages often bill parts that are not in the
> catalogue, so a new nullable column `other_parts_cost` holds that amount
> The alternative
>   is to keep `parts_cost` typed by hand and accept that it can drift from
>   the lines.
**Problem:** D4 adds a column, a trigger and a form change. In effect it changes a typed field into a derived one plus a second typed field. The value returned is that a hand-typed number cannot disagree with lines, but the second typed field can still be wrong. No estimate is given of how many records carry catalogue lines at all, and the "often" in the quote is unsourced. The architect's finding that the D4 trigger re-fires the existing record triggers on every line adds more cost. A cheaper variant: leave `parts_cost` as it is and show a non-blocking "differs from lines by X" hint in the form.
**Fix:** State the value returned in numbers, or replace D4 with the hint.
**Status:** upheld

### [WARN] party-po — Optionality and decision load: four open questions, two of which are knobs and one a UX nicety
**Quotes:**
> 2. **D2 enum approach.** Splitting the enum (`adjust_in`/`adjust_out`) is
>   simpler. The alternative is a signed `delta` column.
> Should the stocktake form
>   warn when someone books usage of a part with zero stock
> (a) give Editors delete on `maintenance_parts` only
**Problem:** Open question 3 adds a warning UI that was not asked for, and it is attached to the wrong form: the stocktake form does not book usage. Question 4 widens Editor permissions to make D5's replace-lines design work, which means a design convenience is spending permission surface. Security and architect both independently flag that (a) is table-wide and that D5 and (a) are coupled. Each of these needs an answer before planning, which costs approver attention. Question 2 has a stated recommendation and little to decide.
**Fix:** Cut the negative-stock warning from this change (EC-07 stays as it is). Make D5 an upsert on lines (diff, not replace) so question 4 disappears. Resolve question 2 in the proposal text.
**Status:** upheld

### [NOTE] party-po — D7 verification fixtures: 25 seed rows and a data-only script cost more than a lower page limit in a test
**Quotes:**
> a data-only SQL script, applied with `npm run db:apply`, adds 25 or
> more records to one demo vehicle.
**Problem:** The proposal pays for a remote data script, seed duplication and an e2e test just to exercise one truncation branch. A cheaper way to reach the same branch is a unit test that sets the limit below 8. AC-10 is already handled without a fixture, which shows the proposal can find cheap options when it looks. The guards that security (transaction with before/after schedule check) and visionary (single-source the data) ask for are all costs that disappear if the script is dropped.
**Fix:** Consider a unit test of the truncation branch with an injected limit. Keep the script only if an e2e is required.
**Status:** upheld

### [WARN] party-po — Rebuttal on cost: D6's recovery path should be a block, not a soft-delete or audit table
**Quotes:**
> **D6. Maintenance records can be deleted by the Fleet Manager only.** This
> follows BRD §6 ("full create, edit and delete on all maintenance data") and
> the ARCHITECTURE §6.2 matrix.
**Problem:** party-security's fix for D6 offers a soft delete (`deleted_at`) or an audit snapshot. Either one adds a column or table, filters on every read path (002's vehicle-detail sections, the list, the cost totals) and a restore action, and nobody has asked for any of those. The issue-stays-resolved hazard is real, but it can be closed far more cheaply. Block the delete while `issue_id` is set, or reopen the issue in the same delete branch that the architect already says must be added. That captures most of the safety for one condition and one test. The proposal does not state how often a Fleet Manager deletes records, so the cost of a restore mechanism has no demonstrated return. I am not judging whether the delete is safe enough. That is security's call. I am pricing the fix.
**Fix:** Pick the issue-linked block or reopen as the D6 safeguard. Add soft delete only if the BRD requires recoverability.
**Status:** upheld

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

### [WARN] party-visionary — Reversals reuse the `in` type, so the ledger cannot tell a purchase from an undo
**Quotes:**
> New triggers on
> `maintenance_parts` update and delete write the reversing movement (`in` for
> the old quantity, then `out` for the new one when it is an update).
> It inserts or updates the record
> and replaces its lines in one transaction.
**Problem:** After this change, an `in` row can mean two things: goods booked in from a supplier (FR-PRT-02, with cost and supplier), or usage given back by an edit or a delete. D5 replaces lines on every save, so each edit to a record writes an `in` and an `out` for every line on it, even lines nobody changed. D6 makes the ledger append-only, so those rows are permanent. The next change that reads the ledger will either count reversals as purchases or need heuristics to undo the churn. That change could be the POC's reports or dashboards ("parts purchased this month", "consumption per part"), 007's import, or the FR-PRT-05 usage history on the part detail page that this change builds. Every month of demo use before that change adds rows that can no longer be told apart. In round 1, party-architect and party-ba each reached the same ambiguity independently, from the merge-day and requirements angles.
**Fix:** Give reversals their own type or source now. Options are a `reversal` movement type, or a `source`/`reason` column that points back to the line being reversed. Also make D5 change only the lines that differ rather than replacing them all, so an unchanged line writes no movements.
**Status:** upheld

### [WARN] party-visionary — The meaning of each movement type is restated in every consumer, and the enum split cannot be undone
**Quotes:**
> Add enum values `adjust_in` and
> `adjust_out`. The legacy value `adjust` stays (Postgres cannot drop an enum
> value) but a check constraint forbids it on new rows.
> Splitting the enum (`adjust_in`/`adjust_out`) is
> simpler. The alternative is a signed `delta` column. Recommendation:
> split the enum.
**Problem:** When direction is carried by the type, every reader needs its own map from type to sign. Those readers are the D1 stock trigger, the invariant pgTAP sum, the D3 reversal logic, the ledger display on the part detail page, and any later report. The next change to add a movement type must find and edit every one of those maps, and nothing fails if one is missed: the invariant test only checks the maps it was written with. Likely next types are `return` to supplier, or `transfer` for the multiple warehouses this change puts out of scope. The proposal knows Postgres cannot drop enum values, because it says so for `adjust`. Yet it calls the split "simpler" without saying that `adjust_in`/`adjust_out` are just as permanent. If a later change moves to a signed delta, the enum is left with three dead values and three check constraints. party-security's round-1 BLOCK on reversibility covers the rollback side of this. This finding covers the sign maps that future types must keep in sync, which is a separate cost.
**Fix:** Write the sign mapping once, for example as an immutable SQL function `movement_sign(type)` that the trigger, the test and the views all call. State in open question 2 that the enum route is one-way.
**Status:** upheld

### [WARN] party-visionary — `qty_in_stock` is now a stored copy of the ledger sum, and only a test keeps it honest
**Quotes:**
> After this, every
> change to stock is a ledger row, and `qty_in_stock` equals the sum of the
> ledger for that part. A pgTAP test asserts that invariant.
> **Parts catalogue** at `/app/parts`: list with a low-stock filter, and
> create and edit with the FR-PRT-01 fields.
**Problem:** D1 makes the ledger the source of truth, but `qty_in_stock` stays a writable column. The proposal does not say that direct writes are revoked or blocked by a trigger. The first change likely to break the invariant is 007's Excel import of parts, which needs opening balances. The obvious route for it is to set `qty_in_stock` on insert, the same way the catalogue's create form might. A pgTAP test that runs against fixture data does not catch drift in live data, so the gap only shows when a stocktake gives an odd difference. In round 1, party-ba and party-architect raised the merge-day half of this: no opening balance, no backfill. Fixing only that half still leaves the column writable for the next importer. This rests on an assumption I flagged in round 1: that the FR-PRT-01 fields include a stock quantity. The proposal does not list those fields.
**Fix:** Enforce the rule rather than only testing it. Block direct updates to `qty_in_stock` outside the ledger trigger. State that opening stock is an `in` movement (or comes from the stocktake function), so 007 has one documented path to follow.
**Status:** upheld

### [WARN] party-visionary — The field list of `fn_save_maintenance` is a third copy of the record shape that the type checker cannot see
**Quotes:**
> `fn_save_maintenance(record jsonb, lines jsonb)` runs with
> `security invoker`, so RLS still applies.
> One Zod
> schema in `features/maintenance/schema.ts` is used by both the form and the
> action.
**Problem:** The function unpacks its jsonb arguments into named columns. The shape of a maintenance record then lives in three places: the table, the Zod schema, and the body of this function. Generated types show both arguments as `Json`, so `npm run typecheck` cannot catch drift between them. Any later change that adds a column to `maintenance_records` or `maintenance_parts` needs a migration that also redefines the function. If that step is missed, the new field passes Zod validation and is then silently dropped. D4's `other_parts_cost` is the first such column, inside this change. The next module with a parent record and child lines will copy the pattern. Round 1 strengthens this. party-security asks the function to reject unknown keys and ignore audit or computed columns, and party-architect asks it to refuse `parts_cost`. Both are right, and both turn the function body into a hand-kept allow-list that every future column change must edit.
**Fix:** I am withdrawing the `jsonb_populate_record` route I suggested in round 1. It would let callers set `created_by`, `parts_cost` or another record's `id`, which conflicts with party-security's finding. Instead, keep the explicit allow-list and record in the design that every column change to these two tables must also update `fn_save_maintenance`. Add a pgTAP or action test that saves every field in the Zod schema and reads it back, so a missed column fails a test instead of disappearing silently.
**Status:** upheld

### [NOTE] party-visionary — The ledger is one column short of making 007's import, purchase orders and supplier history cheap
**Quotes:**
> **D1. `stock_movements` becomes the only thing that writes stock.**
> - Purchase orders, suppliers as their own entity, multiple warehouses
**Problem:** Making the ledger the only writer is the right seam: imports, purchase orders and warehouses can all become "write a movement". But the proposal does not say that a movement records where it came from (stock-in, stocktake, maintenance line, reversal or import). Supplier is captured as stock-in data with no reference. Each later change the proposal names would have to add that link and backfill it over rows that never had it. For example, a supplier entity would have to match free-text supplier names after the fact. Round 1 adds a constraint. party-architect and party-security both show that a foreign key from a movement to a `maintenance_parts` line breaks either D6's append-only rule (on cascade) or the delete itself (on restrict).
**Fix:** In the D1 migration, add a nullable source reference to `stock_movements` as a source kind plus an id. Make it a polymorphic reference with no cascading foreign key, so deleting a record never touches ledger rows. This also solves the reversal problem in my first finding.
**Status:** upheld

### [WARN] party-visionary — Rebuttal to party-po: deferring D3 is not free, because the interim drift goes into an append-only ledger that a later D3 cannot repair
**Quotes:**
> Parts and stock movements
> cannot be deleted by anyone (the ledger is append-only).
> D1 and D3 rewrite the trigger that already deducts stock on the live demo project.
**Problem:** party-po's smallest variant ships D1/D2 now and defers D3, leaving record and line edits to the Fleet Manager. Once D1 makes the ledger the only writer and D6 makes it append-only, every Fleet Manager edit or delete before D3 lands leaves an `out` row with no reversal. The later change that adds D3 only reverses edits made after it ships. It cannot reconstruct the earlier ones, because the line's old quantity is gone after an update and the line itself is gone after a delete. So the deferred version is cheaper today, but it commits the ledger to permanent drift that is invisible from the ledger, since the ledger sum still matches `qty_in_stock`. This applies only if deferral still allows any edits. Blocking every line edit and every record delete until D3 lands, as party-po's text partly suggests, would avoid it.
**Fix:** If the panel adopts party-po's cut, the deferred slice must also block line updates, line deletes and record deletes until D3 ships, and the proposal should say so. Otherwise D3 belongs in the same slice as D1.
**Status:** upheld

## Dissent

_Withdrawn findings. The severity token is prefixed WITHDRAWN so these do not count as live findings._

### [WITHDRAWN WARN] party-visionary — Demo data added with `db:apply` and also copied into the seed becomes an untracked second history
**Quotes:**
> a data-only SQL script, applied with `npm run db:apply`, adds 25 or
>   more records to one demo vehicle. It only inserts; nothing is reset or
>   deleted. The same rows go into `supabase/seed.sql` for local resets.
**Problem:** In round 1 I argued that a one-off data script, hand-copied into `seed.sql`, sets a precedent that will drift across future changes.
**Fix:** None. See status.
**Status:** withdrawn — party-architect's round-1 NOTE on D7 already files the same duplicated fact with the same fix. party-po shows that a unit test with an injected limit reaches the AC-9 branch without the script, which would remove the precedent entirely. The only part of my finding that was mine was the claim that `db:apply` keeps no run record, and that was an assumption the proposal does not support.
