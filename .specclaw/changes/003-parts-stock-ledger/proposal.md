# Proposal: Spare parts and the stock ledger

**Created:** 2026-12-14
**Revised:** 2026-12-14, after the deep party panel returned CHANGES_REQUESTED (see `party-report.md`)
**Status:** 🟡 Draft

## Problem

Build plan step 3 (ARCHITECTURE §15) covers maintenance records, parts and
stock. The panel found the original proposal too large, with unresolved stock
semantics. So this change is cut to **parts and stock** (FR-PRT-01 … 05).
**Maintenance records** (FR-MNT-01 … 05) move to change **004**, which builds on
the stock movement history defined here. The later build-plan steps each move
up by one number.

The parts tables, RLS and pgTAP tests already exist (from change 001). There
are no parts screens yet. Reading the schema turned up **latent defects**, not
drift seen on the live project:

1. Only `fn_deduct_stock` changes `qty_in_stock`. A stock-in (`in`) or
   adjustment row is recorded, but stock does not change, so FR-PRT-02 and
   FR-PRT-03 cannot work as things stand.
2. `adjust` does not say whether stock went up or down (quantity is always positive).
3. Starting stock has no movement behind it. The seed sets `qty_in_stock`
   directly, and one demo update overwrites it. So stock does not equal the
   sum of its movements, and today there is no way to make it.
4. Two triggers raise or clear the low-stock alert: `fn_deduct_stock` raises it
   and `fn_clear_low_stock` clears it.

## Proposed Solution

### Screens (`features/parts`, `app/app/parts`)
- **Parts list:** a dense table with search, a category filter and a low-stock filter.
- **Create and edit a part:** the FR-PRT-01 fields. The **stock quantity is not
  editable**. A new part's opening stock is entered once, at creation, and
  saved as an opening-balance movement.
- **Part detail page:** stock level, the movement history (each movement
  labelled by its source), and usage history (vehicle, date, quantity, cost)
  for FR-PRT-05.
- **Stock in:** date, quantity, unit cost, supplier (FR-PRT-02).
- **Stocktake:** counted quantity plus a reason (FR-PRT-03).

Writes go through server actions, each checking the role and validating with
Zod. Each form has one schema in `schema.ts`. Owners get read-only access.
Drivers get nothing.

### Decisions (approving this proposal approves these)

**D1. Every stock change goes through a movement.** A new trigger on
`stock_movements` insert applies `qty_in_stock = qty_in_stock + delta`, and is
the **only** place the low-stock alert is raised or cleared. `fn_deduct_stock`
now only inserts its `out` movement. `fn_clear_low_stock` and its trigger are
dropped. A trigger on `parts` **rejects any direct change to `qty_in_stock`**
unless the movement trigger made it. Change 007's import must therefore
also write opening balances as movements.

**D2. Each movement records its direction and source.**
- Add enum values `adjust_in` and `adjust_out`. A check constraint forbids the
  legacy `adjust` on new rows. This is **one-way**: rolling it back means
  dropping the check, and the values stay.
- The sign of each type is written once, in an immutable function
  `movement_sign(movement_type)`, which the trigger, the views and the tests
  all use.
- Add `source` (`opening_balance`, `stock_in`, `stocktake`, `maintenance`,
  `reversal`, `import`) and a nullable `source_id` with **no foreign key and no
  cascade**. Deleting a record can therefore never remove a movement.
- `supplier` lives on the movement.
- Movements are never updated or deleted (RLS already blocks both).

**D3. Live stock is reconciled first, and no figure changes.** The migration
runs in this order:
1. Add the columns and the enum values.
2. Insert one `opening_balance` movement per part, equal to its current
   `qty_in_stock` minus the sum of its existing movements (`adjust_in` or
   `adjust_out` by sign, skipped when the difference is zero).
3. Create the D1 trigger.

The opening movements are inserted before the trigger exists, so no stock
figure changes. Before applying, a read-only query records every part's
current `qty_in_stock` and its difference to
`.specclaw/changes/003-parts-stock-ledger/reconciliation-before.md`. After applying, the same
query must show every difference at 0 and every stock figure unchanged.

**D4. The stocktake is one function with a defined contract.**
`fn_stocktake(part_id uuid, counted numeric, expected numeric, reason text)`:
- runs as `security invoker`, so RLS applies;
- locks the part row with `select … for update`;
- raises `stock_changed` if `qty_in_stock <> expected`, which the form shows
  as "Stock changed since you opened this; reload";
- writes `adjust_in` or `adjust_out` with `source = 'stocktake'` and the reason
  attached;
- writes **nothing** when the difference is 0, and returns `{ delta: 0 }`, so
  the UI can say "Count matches, nothing recorded".

Stock in uses an ordinary insert with `source = 'stock_in'`. The function
checks the role itself, so calling it directly through PostgREST gives no
extra access.

**D5. 002's leftovers.**
- **AC-9:** the history section takes its limit as a parameter. A component
  test renders it with limit 3 against 8 rows and asserts "3 of 8". No live
  data changes. 002's spec AC-9 and FR-20 get the tightened wording agreed on
  2026-12-07.
- **AC-10:** when `alerts_computed_at` is null the header says "Alerts not
  computed yet". This is tested with a component test on a null fixture, not by
  creating vehicles on the live project.

## Scope

### In Scope
- One migration for D1 to D4, with pgTAP tests that check stock against **known
  expected numbers**:
  - stock in adds;
  - a stocktake up, a stocktake down, and a zero difference;
  - an expected-stock mismatch raises an error;
  - a direct `qty_in_stock` update is refused;
  - a maintenance-part insert still deducts and raises the alert;
  - a stock-in above the minimum clears the alert;
  - after migrating, every stock figure equals the sum of its movements.
- Parts screens and actions, with Zod schemas, unit tests, a test that a
  driver is refused by every action, and Playwright e2e for list, create,
  stock in and stocktake.
- The D5 carry-over and regenerated types.

### Out of Scope (change 004, maintenance records)
- The maintenance list and form, and `fn_save_maintenance`.
- Changing only the lines that differ, and the reversal movements on line
  edit or delete (`source = 'reversal'`).
- Fleet Manager delete of records, with the linked-issue guard.
- The question of `parts_cost` drift.

Until 004 ships, nothing in the UI edits or deletes parts lines, so the
stock-reversal gap cannot be reached from the app.

## Impact

- **Files affected:** ~20 (1 migration, 1 to 2 pgTAP files, `features/parts/*`, 4 routes, tests, types)
- **Complexity:** medium
- **Risk:** medium. D1 and D3 change live trigger behaviour. This is offset by the
  before-and-after reconciliation record, migration steps that keep every
  stock figure unchanged, and pgTAP tests against known expected numbers.

## Open Questions

None blocking. Every panel finding that applies to this scope is answered by
D1 to D5. Findings about maintenance records (D3, D5, D6 of the earlier draft)
carry over to change 004's proposal. The full list is in `party-report.md`.

---

**To proceed:** Review this proposal and approve to begin planning.
