### [WARN] party-visionary — Reversals reuse the `in` type, so the ledger cannot tell a purchase from an undo
**Quotes:**
> New triggers on
> `maintenance_parts` update and delete write the reversing movement (`in` for
> the old quantity, then `out` for the new one when it is an update).
> It inserts or updates the record
> and replaces its lines in one transaction.
**Problem:** After this change, an `in` row can mean two different things: goods booked in from a supplier (FR-PRT-02, with cost and supplier) or usage given back by an edit or delete. D5 replaces lines on every save, so each edit of a record writes an `in` and an `out` for every line on it, even lines nobody changed. That data is permanent, because D6 makes the ledger append-only. The next change that reads the ledger will either count reversals as purchases or have to undo the churn with heuristics. That could be the POC's reports or dashboards ("parts purchased this month", "consumption per part"), 007's import, or the FR-PRT-05 usage history on the part detail page this change builds. Every month of demo use before then adds rows that cannot be told apart afterwards.
**Fix:** Give reversals a type or a source of their own now, for example a `reversal` movement type, or a `source`/`reason` column that points back to the line it reverses. Also make D5 change only the lines that differ rather than replacing them all, so an unchanged line writes no movements.
**Status:** upheld

### [WARN] party-visionary — The meaning of each movement type is restated in every consumer, and the enum split cannot be undone
**Quotes:**
> Add enum values `adjust_in` and
> `adjust_out`. The legacy value `adjust` stays (Postgres cannot drop an enum
> value) but a check constraint forbids it on new rows.
> Splitting the enum (`adjust_in`/`adjust_out`) is
> simpler. The alternative is a signed `delta` column. Recommendation:
> split the enum.
**Problem:** With direction carried by the type, every reader needs its own map from type to sign. That means the D1 stock trigger, the invariant pgTAP sum, the D3 reversal logic, the part detail ledger display and any later report. The next change that adds a movement type has to find and edit all of those maps, and nothing fails if one is missed: the invariant test only checks the maps it was written with. Likely candidates are `return` to supplier, or `transfer` for the multiple warehouses this change puts out of scope. The proposal knows Postgres cannot drop enum values, because it says so for `adjust`. But it presents the split as "simpler" without saying that `adjust_in`/`adjust_out` are equally permanent. If a later change moves to a signed delta, the enum is left with three dead values and three check constraints.
**Fix:** Write the sign mapping once, for example as an immutable SQL function `movement_sign(type)` that the trigger, the test and the views all call. Also state in open question 2 that the enum route is one-way.
**Status:** upheld

### [WARN] party-visionary — `qty_in_stock` is now a stored copy of the ledger sum, and only a test keeps it honest
**Quotes:**
> After this, every
> change to stock is a ledger row, and `qty_in_stock` equals the sum of the
> ledger for that part. A pgTAP test asserts that invariant.
> **Parts catalogue** at `/app/parts`: list with a low-stock filter, and
> create and edit with the FR-PRT-01 fields.
**Problem:** D1 makes the ledger the source of truth but keeps `qty_in_stock` as a writable column. The proposal does not say direct writes are revoked or blocked by a trigger. The first change to break the invariant will be 007's Excel import of parts, which needs opening balances. The obvious route is to set `qty_in_stock` on insert, the same way the catalogue's create form might. A pgTAP test that runs against fixture data does not catch drift in live data, so the gap shows up only when a stocktake gives an odd difference. My reasoning assumes the FR-PRT-01 fields include a stock quantity. The proposal does not list those fields.
**Fix:** Make the rule enforced, not just tested. Block direct updates to `qty_in_stock` outside the ledger trigger, and state that opening stock is an `in` movement (or comes from the stocktake function), so 007 has one documented path to follow.
**Status:** upheld

### [WARN] party-visionary — The field list of `fn_save_maintenance` is a third copy of the record shape that the type checker cannot see
**Quotes:**
> `fn_save_maintenance(record jsonb, lines jsonb)` runs with
> `security invoker`, so RLS still applies.
> One Zod
> schema in `features/maintenance/schema.ts` is used by both the form and the
> action.
**Problem:** The function unpacks its jsonb arguments into named columns. The shape of a maintenance record now lives in three places: the table, the Zod schema and the body of this function. Generated types show both arguments as `Json`, so `npm run typecheck` cannot catch drift. Any later change that adds a column to `maintenance_records` or `maintenance_parts` needs a new migration that redefines the function as well. If someone misses it, the new field passes Zod validation and is then silently dropped. D4's `other_parts_cost` is the first such column, inside this change. The pattern will also be copied by the next module with a parent and child lines.
**Fix:** Build the function on `jsonb_populate_record(null::maintenance_records, record)` so new columns flow through without editing it. Alternatively, record in the design that every column change must also update this function, and add a test that saves every Zod field and reads it back.
**Status:** upheld

### [WARN] party-visionary — Demo data added with `db:apply` and also copied into the seed becomes an untracked second history
**Quotes:**
> a data-only SQL script, applied with `npm run db:apply`, adds 25 or
>   more records to one demo vehicle. It only inserts; nothing is reset or
>   deleted. The same rows go into `supabase/seed.sql` for local resets.
**Problem:** This sets a template: remote demo data goes in through a one-off script, and the same rows are hand-copied into `seed.sql`. Unlike migrations, these scripts sit in no ordered, recorded sequence. The next change that needs demo data will repeat the pattern. Remote and local will then drift whenever a script is edited after it has run, or when one of the two copies is updated and the other is not. Nobody notices until a test passes locally and fails against the remote project, or the reverse. I am assuming `db:apply` keeps no record of which data scripts it has run. The proposal does not say.
**Fix:** Keep one copy of the data (have `seed.sql` include the script, or generate one from the other), and name the convention so the next change follows a documented path rather than this one-off.
**Status:** upheld

### [NOTE] party-visionary — The ledger is one column short of making 007's import, purchase orders and supplier history cheap
**Quotes:**
> **D1. `stock_movements` becomes the only thing that writes stock.**
> - Purchase orders, suppliers as their own entity, multiple warehouses
**Problem:** Making the ledger the only writer is the right seam: imports, purchase orders and warehouses can all become "write a movement". But the proposal does not say a movement records where it came from (stock-in, stocktake, maintenance line, reversal, import), and supplier is captured as stock-in data with no reference. Each of the later changes it names would have to add that link and backfill it over rows that never had it. For example, a supplier entity would have to match free-text supplier names after the fact.
**Fix:** Add a nullable source reference to `stock_movements` in the D1 migration, with a source kind plus an id. This is also how the reversal problem in the first finding would be solved.
**Status:** upheld
