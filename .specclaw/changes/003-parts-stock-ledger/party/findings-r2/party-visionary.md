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

### [WARN] party-visionary — Demo data added with `db:apply` and also copied into the seed becomes an untracked second history
**Quotes:**
> a data-only SQL script, applied with `npm run db:apply`, adds 25 or
>   more records to one demo vehicle. It only inserts; nothing is reset or
>   deleted. The same rows go into `supabase/seed.sql` for local resets.
**Problem:** In round 1 I argued that a one-off data script, hand-copied into `seed.sql`, sets a precedent that will drift across future changes.
**Fix:** None. See status.
**Status:** withdrawn — party-architect's round-1 NOTE on D7 already files the same duplicated fact with the same fix. party-po shows that a unit test with an injected limit reaches the AC-9 branch without the script, which would remove the precedent entirely. The only part of my finding that was mine was the claim that `db:apply` keeps no run record, and that was an assumption the proposal does not support.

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
