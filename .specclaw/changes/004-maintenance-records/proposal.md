# Proposal: Maintenance records

**Created:** 2026-12-14
**Status:** 🟡 Draft
**Builds on:** 003-parts-stock-ledger (branch stacked on it until 003 merges)

## Problem

The Fleet Manager still cannot record a service or a repair (BRD FR-MNT-01 … 05),
and cannot link a repair to the issue it fixes (FR-BRK-06). Change 002 shows
maintenance history read-only on the vehicle page. Nothing writes it yet.

The database already has `maintenance_records`, `maintenance_parts`, RLS, the
schedule reset (`zz_maintenance_recalc_service`, which fires on insert, update
**and delete**), the issue resolve trigger (insert and update only), and
`fn_deduct_stock`. Since change 003, using a part writes an `out` movement to
the stock ledger.

003's party review found these gaps on the maintenance side. 003 deferred them
here, by inspection, not because they were seen in live data:

1. Editing or deleting a parts line never gives the stock back. The deduction
   trigger fires on insert only.
2. Saving a record and its lines as separate PostgREST calls is not atomic.
3. Deleting a record that resolved an issue leaves the issue resolved with no
   repair behind it.
4. An Editor cannot remove a wrong parts line. RLS gives Editors insert and
   update on lines, but not delete.
5. `parts_cost` is typed by hand and can drift from the lines.
6. 003's FR-14 follow-up: the movement history cannot show who made a
   movement, because profiles RLS hides other users' names from Editors.

## Proposed Solution

### Screens (`features/maintenance`, `app/app/maintenance`)
- **Maintenance list** at `/app/maintenance`. Dense table, filtered in the query
  by vehicle, date range, category, type (service or repair), and minimum and
  maximum cost (FR-MNT-05).
- **Record form** for create and edit. It has every FR-MNT-02 field and parts
  lines picked from the catalogue (part, quantity, unit cost defaulting from
  the part). For a service, a service type is picked from the vehicle's service
  rules, which drives the schedule reset (FR-MNT-04). There is an optional link
  to one of the vehicle's open issues (FR-BRK-06).
- **Record detail** at `/app/maintenance/[id]`, plus a **"Log maintenance"**
  button on the vehicle page.
- **Delete** is Fleet Manager only, with a confirmation dialog.

### Decisions (approving this proposal approves these)

**D1. Line edits and deletes write reversal movements.** New triggers on
`maintenance_parts` handle update and delete. A delete writes an `in`
movement with `source = 'reversal'`. An update writes an `in` for
`OLD.part_id`/`OLD.quantity`, then an `out` for `NEW.part_id`/`NEW.quantity`.
Both carry `source_id = the record id`. A record delete cascades to its lines,
so its stock comes back the same way. Ledger rows are never touched: 003 gave
`source_id` no foreign key.

**D2. One function saves a record and its lines.**
`fn_save_maintenance(p_record jsonb, p_lines jsonb) returns uuid`:
- It runs as **security definer** and checks its own input first:
  - `auth_is_active()`, and a role of `fleet_manager` or `editor`;
  - an **explicit allow-list** of record fields. Unknown keys are refused.
    `parts_cost` and `total_cost` are never taken from the payload, and
    neither are the `id` of another record or any audit column.
  - Every line is forced onto the record being saved.
- It **diffs the lines**:
  - it updates lines that changed;
  - it inserts new lines;
  - it deletes only the lines that were removed;
  - an unchanged line writes no movement.
- `execute` is revoked from `anon`.

The server action still checks the role and runs Zod first. The function's own
checks mean a direct PostgREST call gets the same answer. Line removal for
Editors goes **only** through this function. No table-wide `DELETE` grant is
added for Editors (answers 003 party-security).

**D3. A record linked to an issue cannot be deleted.** A `BEFORE DELETE`
trigger refuses when `issue_id` is set, and the UI says why. To correct a
linked repair, edit it. This is cheaper than soft delete, and party-po
recommended it. Other deletes stay recoverable: `maintenance_records_audit`
already stores the full deleted row in `audit_log.old_data`, and the reversal
movements record the lines.

**D4. `parts_cost` stays typed by hand, with a visible check.** The form
pre-fills it with the lines total and shows "differs from lines by €X" when the
two disagree. This is not blocking, because an external garage bill can
include parts that are not in the catalogue. There is no schema change and no
new column (party-po and party-ba: the drift was unquantified and the
`other_parts_cost` case was unsourced).

**D5. Who made each movement (003 FR-14).** A view `v_user_names (id,
full_name)` returns names only to console roles (`where auth_role() in
('owner','fleet_manager','editor')`). It runs with the owner's rights, so
Editors can see names without seeing profiles. The part movement history and
the maintenance record show "by <name>".

## Scope

### In Scope
- Migration `0015`: the D1 triggers, the D2 function, the D3 guard and the D5 view.
  pgTAP tests check stock against **known expected numbers** after:
  - a line quantity change;
  - a part swap (A is given back, B is deducted);
  - a line removal;
  - a record delete;
  - an unchanged re-save (zero new movements).

  They also cover:
  - a delete refused when `issue_id` is set;
  - the RPC called as a driver, as the Owner, and as an Editor with an unknown key or a `parts_cost` key;
  - an Editor removing a line through the function, while a raw `DELETE` is still refused;
  - `v_user_names` visible to console roles and empty for a driver.
- Maintenance list with filters, form, detail page, delete, and "Log maintenance" on the vehicle page
- Zod schema with FormData coercion tests, action tests (driver and Owner refused), Playwright for:
  - create with parts, where stock drops;
  - edit a line, where stock adjusts;
  - delete, where stock comes back;
  - a linked issue is resolved, and its delete is refused;
  - the filters.
- "By <name>" on the 003 part movement history.
- Tighten the weaker 090 assertions flagged in 003's verify report (exact movement counts, message checks).

### Out of Scope
- An issues board, and creating issues (driver PWA, change 005)
- Service rules editing, the alerts inbox (change 006)
- Attachments and invoices (BRD Phase 3)

## Impact

- **Files affected:** ~25 (1 migration, 1 pgTAP file and edits to 090, `features/maintenance/*`, 4 routes, a vehicle-page button, part detail "by", e2e, types)
- **Complexity:** medium-large
- **Risk:** medium. 0015 adds triggers on `maintenance_parts` and a definer function on live data. The same safety net as 003 applies: dry-run the migration together with the full pgTAP suite inside rolled-back transactions, and record a stock reconciliation before and after. 0015 changes no existing stock figure and no existing row.

## Open Questions

None. Both were resolved by the developer on 2026-12-14:
1. **Linked delete:** refuse (D3 as written).
2. **parts_cost:** a hint only (D4 as written).

The party panel was **skipped by the developer's choice**. 004's main risks
were already reviewed by 003's deep panel, and this proposal answers them
(see `../003-parts-stock-ledger/party-report.md`).

---

**To proceed:** Review this proposal and approve to begin planning.
