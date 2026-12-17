# Spec: Maintenance records

**Change:** 004-maintenance-records
**Created:** 2026-12-14
**Status:** 🟡 Draft

## Overview

The Fleet Manager and the Editor record services and repairs against a vehicle,
with the parts used, and can link a repair to the issue it fixes. Using parts
deducts stock through 003's ledger. Editing or removing a part, or deleting a
record, gives the stock back as `reversal` movements. One database function
saves a record and its lines atomically. BRD FR-MNT-01 … 05 and FR-BRK-06.

## Requirements

### Functional Requirements

**List and detail**
- **FR-1** `/app/maintenance` lists records newest first. Each row shows the date,
  vehicle registration, type, category, the work or problem summary, who
  performed it, and the total cost. Filters: vehicle, date from/to, category,
  type, minimum and maximum total cost. All filtering happens in the query,
  which is bounded (page size 50) and states the true total when the view is
  partial (FR-MNT-05).
- **FR-2** `/app/maintenance/[id]` shows every FR-MNT-02 field, the parts lines
  (part, quantity, unit cost, line total), the linked issue if any, and the
  stock movements this record caused, each with "by <name>".
- **FR-3** The vehicle detail page has a "Log maintenance" button for writers. It
  opens the form with the vehicle preselected.

**Write**
- **FR-4** Fleet Manager and Editor can create and edit a record with these fields:
  - vehicle, date, odometer, type (service or repair), category;
  - service type, required for a service and chosen from the service rules
    active for that vehicle or its type;
  - problem, work done, fault codes, performed by, garage name and location;
  - labour hours, labour cost, parts cost;
  - downtime start and end, notes;
  - an optional open issue of the same vehicle;
  - parts lines (part, quantity > 0, unit cost ≥ 0, defaulting to the part's
    unit cost).
- **FR-5** A record and its lines are saved by `fn_save_maintenance` in one
  transaction. A failure leaves nothing saved.
- **FR-6** `parts_cost` is entered by the person and pre-filled from the lines
  total. When the two differ, the form shows "Differs from parts lines by €X",
  but does not block saving.
- **FR-7** Saving a record that has an issue sets that issue to resolved (the
  existing trigger). Saving a service with a service type resets that schedule
  (the existing trigger).
- **FR-8** Only the Fleet Manager can delete a record, after confirming. A record
  with `issue_id` set cannot be deleted. The database refuses it, and the UI
  explains that the linked repair should be edited instead.

**Stock (database)**
- **FR-9** Adding a line writes `out`/`maintenance`, which is unchanged from 003.
- **FR-10** Changing a line's quantity or part writes an `in`/`reversal` for the
  old part and quantity, then an `out`/`maintenance` for the new ones. Removing a
  line, or deleting its record, writes an `in`/`reversal` for the old part and
  quantity. All of these carry `source_id` = the record id.
- **FR-11** Re-saving a record with unchanged lines writes no movement.

**Function contract (`fn_save_maintenance`)**
- **FR-12** The function runs as security definer. Before touching anything it checks:
  - the caller is active and has the role `fleet_manager` or `editor`; otherwise
    it raises 42501;
  - the record payload has only allow-listed keys. `parts_cost` is allowed
    (FR-6). `total_cost`, `created_*`, `updated_*` and any unknown key are
    not, and raise 22023;
  - when `id` is given, it refers to an existing record;
  - each line has only `id?`, `part_id`, `quantity` and `unit_cost`, and a line
    `id` must belong to this record.

  It returns the record id. `execute` is revoked from `anon` and `public`.
- **FR-13** Editors remove lines only through this function. There is still no
  table `DELETE` grant on `maintenance_parts` for Editors.

**Names (003 FR-14 follow-up)**
- **FR-14** The view `v_user_names(id, full_name)` returns rows only to active
  console roles. The part movement history (003) and the record detail page
  show "by <name>". An unknown user shows "Unknown".

### Non-Functional Requirements

- **NFR-1** Actions follow the 002/003 order: authorizeRole, then Zod, then the
  write. Writers are `fleet_manager` and `editor`. Delete is `fleet_manager`
  only. The Owner reads everything. Drivers get nothing.
- **NFR-2** One Zod schema per form in `features/maintenance/schema.ts`. Its
  FormData coercion is unit-tested. Parts lines are posted as a JSON field.
- **NFR-3** All text lives in `lib/strings.ts`. Only shadcn and Tailwind tokens are used.
- **NFR-4** The migration follows the same safety net as 003:
  - dry-run inside rolled-back transactions with the full pgTAP suite;
  - a stock reconciliation before and after, which must show no stock figure changed;
  - apply over the Management API.
- **NFR-5** No new npm dependency.

## Acceptance Criteria

- **AC-1** pgTAP, all as the Fleet Manager, part P at 10:
  - `fn_save_maintenance` with one line of P × 3 leaves P at 7, with one `out`/`maintenance` movement whose `source_id` is the record.
- **AC-2** pgTAP: re-saving the AC-1 record with P × 5 leaves P at 5. Exactly two new movements are written: `in`/`reversal` 3 and `out`/`maintenance` 5.
- **AC-3** pgTAP: re-saving with the line swapped to part Q × 2, Q starting at 10, leaves P at 10 and Q at 8.
- **AC-4** pgTAP: re-saving with no lines leaves Q at 10. Re-saving the same lines twice writes 0 new movements.
- **AC-5** pgTAP: deleting a record with a line R × 4, R starting at 10 and at 6 after the save, returns R to 10 with an `in`/`reversal` 4. The record's earlier movements are all still present.
- **AC-6** pgTAP: deleting a record whose `issue_id` is set raises an error. The record and the issue's status are unchanged.
- **AC-7** pgTAP: `fn_save_maintenance` is refused as follows:
  - as a driver: 42501;
  - as the Owner: 42501;
  - as an Editor with a payload containing `total_cost`: 22023;
  - with a line `id` from another record: 22023.
- **AC-8** pgTAP: an Editor removes a line through `fn_save_maintenance`, which succeeds and returns the stock. A raw `DELETE` on `maintenance_parts` by an Editor changes 0 rows.
- **AC-9** pgTAP: `v_user_names` returns the Fleet Manager's name to an Editor, and 0 rows to a driver.
- **AC-10** pgTAP: after the whole file runs, every part's stock equals its signed ledger sum (003 AC-8 still holds).
- **AC-11** Live: before and after reconciliation shows no stock figure changed, and every diff is 0.
- **AC-12** Unit: the maintenance schema handles FormData correctly:
  - a blank odometer, labour cost or parts cost is an error, not 0;
  - a service needs a service type;
  - downtime end may not be before downtime start;
  - lines JSON is parsed and validated, so a quantity of 0 is rejected.
- **AC-13** Unit: create, update and delete called as a driver, and create, update and delete called as the Owner, are refused and touch only `profiles`. Delete called as an Editor is refused.
- **AC-14** e2e (Fleet Manager):
  - log a repair on a vehicle using 2 of a part, and the part's stock drops by 2;
  - edit the line to 1, and stock rises by 1;
  - delete the record, and stock returns to where it started.
- **AC-15** e2e: filtering the maintenance list by type "service" shows only services. The count text matches the rows shown.
- **AC-16** e2e: the Owner sees the list and the detail page with no create, edit or delete controls.
- **AC-17** e2e: the part detail movement history shows "by <name>" for a movement made in the test.
- **AC-18** lint, typecheck, vitest, `db:test` and the e2e suite all pass.

## Edge Cases

- **EC-1** A record with no lines is valid, because labour-only repairs exist.
- **EC-2** The same part on two lines is allowed. Each line is its own movement.
- **EC-3** Changing a record's vehicle: the stock is unaffected. The schedule is recalculated for both vehicles by the existing trigger, on update.
- **EC-4** An issue's vehicle differs from the record's vehicle: refused (22023).
- **EC-5** A part's stock goes negative when it is used. This is allowed, as in 001 EC-07.
- **EC-6** An issue that is already resolved is not offered for linking.

## Dependencies

- Change 003 (the `movement_source` enum, `fn_apply_stock_movement`, `fn_deduct_stock` with source) is applied live and is on this branch.
- `SUPABASE_ACCESS_TOKEN` is valid.

## Notes

- `docs/BRD.md` FR-MNT-02: "Proposed fields (to be confirmed or trimmed by the client)". All of them are included. Trimming waits for the client.
- `docs/ARCHITECTURE.md` §6.2: "Maintenance records | Read | Read, write, delete | Read, write | None".
- The fixture for AC-6 needs an issue row. `tests.seed_fixtures` has a driver on an open trip for vehicle a001, so the test inserts its own issue.
