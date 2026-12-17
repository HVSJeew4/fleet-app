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
