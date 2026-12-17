### [BLOCK] party-po — Cheaper variant never considered: five-gap ledger rewrite plus atomic RPC bundled into one "large" change
**Quotes:**
> Reading the schema closely shows **five gaps in the stock ledger**. Each one
> lets `qty_in_stock` disagree with reality without anyone noticing:
> **Complexity:** large
> D1 and D3 rewrite the trigger that already deducts stock on the live demo project.
**Problem:** The proposal is a screens-and-actions change that also carries a ledger redesign (D1, D2, D3), a computed-cost trigger (D4), a new RPC (D5) and a data-model change. It names no cheaper variant. A smaller version captures most of the value. Ship the screens on the existing triggers and add only the gaps that cause wrong stock in normal use (D1 for stock in and adjust, because without it FR-PRT-02/03 do nothing). Defer D3 by leaving record or line edits to the Fleet Manager and blocking line edits after save. The proposal gives no incidence for the gaps: how often a line is edited or deleted on a ~50-truck fleet, or how often the second insert fails. It prices none of them against the risk it admits to, which is rewriting live trigger behaviour with no `db reset` available.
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
**Problem:** D4 adds a column, a trigger and a form change. In effect it changes a typed field into a derived one plus a second typed field. The value returned is that a hand-typed number cannot disagree with lines, but the second typed field can still be wrong. No estimate is given of how many records carry catalogue lines at all, and the "often" in the quote is unsourced. A cheaper variant: leave `parts_cost` as it is and show a non-blocking "differs from lines by X" hint in the form.
**Fix:** State the value returned in numbers, or replace D4 with the hint.
**Status:** upheld

### [WARN] party-po — Optionality and decision load: four open questions, two of which are knobs and one a UX nicety
**Quotes:**
> 2. **D2 enum approach.** Splitting the enum (`adjust_in`/`adjust_out`) is
>   simpler. The alternative is a signed `delta` column.
> Should the stocktake form
>   warn when someone books usage of a part with zero stock
> (a) give Editors delete on `maintenance_parts` only
**Problem:** Open question 3 adds a warning UI that was not asked for, and it is attached to the wrong form: the stocktake form does not book usage. Question 4 widens Editor permissions to make D5's replace-lines design work, which means a design convenience is spending permission surface. Each of these needs an answer before planning, which costs approver attention. Question 2 has a stated recommendation and little to decide.
**Fix:** Cut the negative-stock warning from this change (EC-07 stays as it is). Make D5 an upsert on lines so question 4 disappears. Resolve question 2 in the proposal text.
**Status:** upheld

### [NOTE] party-po — D7 verification fixtures: 25 seed rows and a data-only script cost more than a lower page limit in a test
**Quotes:**
> a data-only SQL script, applied with `npm run db:apply`, adds 25 or
> more records to one demo vehicle.
**Problem:** The proposal pays for a remote data script, seed duplication and an e2e test just to exercise one truncation branch. A cheaper way to reach the same branch is a unit test that sets the limit below 8. AC-10 is already handled without a fixture, which shows the proposal can find cheap options when it looks.
**Fix:** Consider a unit test of the truncation branch with an injected limit. Keep the script only if an e2e is required.
**Status:** upheld
