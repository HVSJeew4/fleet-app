# Spec: Spare parts and the stock ledger

**Change:** 003-parts-stock-ledger
**Created:** 2026-12-14
**Status:** 🟡 Draft

## Overview

The Fleet Manager and Editor need to maintain the parts catalogue, book stock
in, and do stocktakes. The Owner needs to read all of it. Every change to
stock becomes a movement in `stock_movements`, which makes it traceable, and
`parts.qty_in_stock` can change only through those movements. This covers BRD
FR-PRT-01 … FR-PRT-05. Maintenance records are change 004.

## Requirements

### Functional Requirements

**Catalogue**
- **FR-1** `/app/parts` lists every part: name, part no., category, stock with
  unit, min stock, unit cost, supplier, and a stock status badge. Search covers
  name and part no., there is a category filter, and a "low stock only" filter
  shows parts whose stock is below the minimum. The list is bounded and ordered
  in the query.
- **FR-2** Fleet Manager and Editor can create a part with the FR-PRT-01 fields
  and an optional **opening stock** (≥ 0). The opening stock is recorded as an
  `opening_balance` movement.
- **FR-3** Fleet Manager and Editor can edit a part's catalogue fields. The edit
  form has **no stock field**. Changing `min_stock` re-evaluates the low-stock
  alert at once.
- **FR-4** Nobody can delete a part (no RLS delete policy exists, and no action
  is offered).

**Movements**
- **FR-5** Stock in: date, quantity (> 0), unit cost (≥ 0) and supplier. It
  writes an `in` movement with `source = 'stock_in'` (FR-PRT-02).
- **FR-6** Stocktake: counted quantity (≥ 0) and reason (required). It goes
  through `fn_stocktake`, which writes `adjust_in` or `adjust_out` with
  `source = 'stocktake'`, or writes nothing when the count matches (FR-PRT-03).
- **FR-7** If stock changed between opening the stocktake form and submitting
  it, the stocktake is refused and the form says so. Nothing is written.
- **FR-8** Using parts in a maintenance record still writes an `out` movement
  automatically with `source = 'maintenance'`. Nothing about that path changes
  for its callers.

**Ledger rules (database)**
- **FR-9** `qty_in_stock` changes only through an insert into `stock_movements`.
  A direct `UPDATE` of `qty_in_stock` is refused for every role. A part inserted
  with a non-zero `qty_in_stock` is stored with 0 plus an `opening_balance`
  movement for that quantity.
- **FR-10** Every movement has a `source` and an optional `source_id`. The
  `source_id` has no foreign key. Movements are never updated or deleted.
- **FR-11** The sign of each movement type is defined once, in
  `movement_sign()`: `in` and `adjust_in` are +1, `out` and `adjust_out` are −1.
  New rows may not use the legacy `adjust`.
- **FR-12** The low-stock alert is raised when stock is below the minimum
  (`overdue` when stock ≤ 0, `due` otherwise) and cleared when stock is at or
  above it. One function, `fn_sync_low_stock_alert(part_id)`, decides this. It
  is called after every movement and after every change to `min_stock`.
- **FR-13** Reconciliation: the migration gives every existing part an opening
  movement equal to its current stock minus its movement sum. No stock figure
  changes.

**Part detail**
- **FR-14** `/app/parts/[id]` shows the part's fields, current stock with its
  status, the movement history (newest first, bounded, with type, source,
  quantity, cost, supplier or reason, and who and when), and usage history
  (vehicle registration, date, quantity, unit cost, line total, newest first,
  bounded) from a view.

**002 carry-over**
- **FR-15** A history section that is truncated reports "N of TOTAL" using the
  true total from the query. A section that is not truncated reports no total.
  The decision to compute this in a pure function was taken on 2026-12-07.
- **FR-16** A vehicle header whose `alerts_computed_at` is null reads "Alerts not
  computed yet", not nothing.

### Non-Functional Requirements

- **NFR-1** Every write runs authorizeRole first, then Zod on the server, then
  the write under the caller's session (the 002 pattern). Writers are
  `fleet_manager` and `editor`. Readers are those two plus `owner`. A driver
  gets nothing.
- **NFR-2** Each form has one Zod schema in `features/parts/schema.ts`, used
  by both the form and the action. The FormData coercion path is unit-tested
  (learning L6).
- **NFR-3** All strings live in `lib/strings.ts`. The UI uses only shadcn and
  Tailwind tokens: green for ok, amber for low stock, red for stock ≤ 0.
- **NFR-4** Migrations are applied over the Management API (`npm run db:apply`)
  and nothing is reset. Before applying, a read-only query records each part's
  current stock in `reconciliation-before.md`.
- **NFR-5** No new npm dependency.

## Acceptance Criteria

- **AC-1** pgTAP: a part starting at 10 with stock in of 5 ends at 15, with one `in`/`stock_in` movement.
- **AC-2** pgTAP: `fn_stocktake(counted 12, expected 15)` leaves stock at 12 with an `adjust_out` of 3. Counted 20 against expected 12 leaves 20 with an `adjust_in` of 8. Counted equal to current writes no row and returns delta 0.
- **AC-3** pgTAP: `fn_stocktake` with the wrong `expected` raises `stock_changed` and writes nothing.
- **AC-4** pgTAP: `update parts set qty_in_stock = …` is refused for the Fleet Manager, the Editor, and the table owner without the ledger flag.
- **AC-5** pgTAP: inserting a part with `qty_in_stock = 7` gives stock 7 and exactly one `opening_balance` movement of 7.
- **AC-6** pgTAP: inserting a `maintenance_parts` line of 4 against stock 10 leaves stock 6 with one `out`/`maintenance` movement. The existing low-stock assertions in `050` still pass.
- **AC-7** pgTAP: stock in that takes stock to or above the minimum clears the open low-stock alert. Raising `min_stock` above current stock raises it.
- **AC-8** pgTAP: for every part, `qty_in_stock = sum(movement_sign(type) * quantity)`.
- **AC-9** pgTAP: as a driver, `fn_stocktake` and an insert into `stock_movements` are refused. As the Owner, both are refused.
- **AC-10** pgTAP: inserting a movement with `movement_type = 'adjust'` is refused.
- **AC-11** Live: after the migration is applied, the reconciliation query shows every part's stock unchanged from `reconciliation-before.md`, and AC-8 holds on the live project.
- **AC-12** Unit: each parts schema coerces FormData correctly. Blank numbers are errors, not 0. A negative quantity, a zero stock-in quantity, and a missing stocktake reason are all rejected.
- **AC-13** Unit: every parts action called as a driver throws NotPermitted and touches no table except `profiles`, matching 002's AC-11 pattern.
- **AC-14** e2e: the Fleet Manager creates a part with opening stock 5, books stock in of 3, and sees 8 on the detail page with two movements listed.
- **AC-15** e2e: the Fleet Manager does a stocktake to 6 with a reason. Stock reads 6 and the history shows an `adjust_out` of 2 with the reason.
- **AC-16** e2e: the "low stock only" filter shows only parts with stock below the minimum, and the count on the page equals the number of rows.
- **AC-17** e2e: the Owner sees the parts list and detail page with no create, stock-in or stocktake controls.
- **AC-18** Unit: `partialTotal(total 8, shown 3)` gives "3 of 8", and `partialTotal(8, 8)` gives null (closes 002 AC-9).
- **AC-19** Unit: `lastComputedLabel(null)` gives "Alerts not computed yet" (closes 002 AC-10).
- **AC-20** lint, typecheck, vitest, `npm run db:test` and the e2e suite all pass.

## Edge Cases

- **EC-1** Stock may go negative through maintenance usage (from change 001, EC-07). That path is never blocked. A stocktake can then bring it back.
- **EC-2** A stocktake counted at 0 on a part with negative stock writes an `adjust_in`.
- **EC-3** Two people stocktake the same part at the same moment. The row lock serialises them, and the second one fails `expected` and is told to reload.
- **EC-4** A part is created with opening stock 0, so no movement is written.
- **EC-5** A duplicate part number is a field-level error on part no. (23505).
- **EC-6** Fractional quantities are allowed (numeric(12,2)), so a part counted in litres works.
- **EC-7** Legacy `adjust` rows on the live project: the before-migration query counts them. If any exist, the migration stops with an error, and we decide how to treat them before going further. The seed has none.

## Dependencies

- Migrations 0001 to 0012 must be applied. They are, on `hrcymuxucnikrrfcmqgj`.
- `SUPABASE_ACCESS_TOKEN` and `SUPABASE_PROJECT_REF` are needed for `db:apply` and `db:test`.

## Notes

- `docs/BRD.md` FR-PRT-01 to 05 are quoted in the proposal. `docs/ARCHITECTURE.md` §6.2 says: "Parts and stock | Read | Read, write | Read, write | None".
- Maintenance-line reversals (`source = 'reversal'`) are defined in the enum of sources now, but only written by change 004.
