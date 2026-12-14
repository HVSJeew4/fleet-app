# Design: Maintenance records

**Change:** 004-maintenance-records
**Created:** 2026-12-14

## Technical Approach

One migration (`0015_maintenance_save.sql`) adds the four database pieces. A
`features/maintenance` module adds the console UI, built the same way as
003's parts module. Stock stays entirely in Postgres. The UI never computes stock.
It shows the lines total only as a hint beside `parts_cost`.

## Migration 0015 — decisions

**D1. Reversal triggers on `maintenance_parts`.**
`fn_reverse_line_stock()` is `security definer` with a pinned `search_path`. It is
attached twice:
- `after update of part_id, quantity` … `when (old.part_id is distinct from new.part_id or old.quantity <> new.quantity)`:
  it inserts `in`/`reversal` (OLD.part_id, OLD.quantity), then
  `out`/`maintenance` (NEW.part_id, NEW.quantity, NEW.unit_cost).
- `after delete`: it inserts `in`/`reversal` (OLD.part_id, OLD.quantity).

All of these set `source_id = maintenance_record_id`. Reversal rows set
`maintenance_record_id = null`. During a cascade from a record delete, the
parent row is already gone, and a non-null FK value would fail. The record
history therefore reads movements by `source_id`, not by the FK. The FK is
`on delete set null` anyway, so after a delete only `source_id` survives on
any row.

`fn_apply_stock_movement` (003) applies every movement. This change adds no
new path that writes `qty_in_stock`. A change to `unit_cost` alone writes no
movement, because the `when` clause excludes it (FR-11).

**D2. `fn_save_maintenance(p_record jsonb, p_lines jsonb) returns uuid`.**
- **Mode.** It is `security definer` with `search_path = public, pg_catalog`.
  RLS does not protect it, so the checks below are the boundary. Execute is
  revoked from public and anon and granted to authenticated.
- **Caller check.** `auth_is_active() and auth_role() in ('fleet_manager','editor')`,
  else 42501.
- **Record keys.** These are allowed: `id`, `vehicle_id`, `issue_id`,
  `record_type`, `category`, `service_type`, `date`, `odometer_km`, `problem`,
  `work_done`, `fault_codes`, `performed_by`, `garage_name`, `garage_location`,
  `labour_hours`, `labour_cost`, `parts_cost`, `downtime_start`,
  `downtime_end`, `notes`. `select jsonb_object_keys(p_record) except select unnest(allow)`.
  If that returns anything, it raises 22023 naming the key.
- **Line keys.** `id`, `part_id`, `quantity` and `unit_cost` are allowed. Any
  other key raises 22023.
- **Issue check.** When `issue_id` is set, the issue's `vehicle_id` must equal
  the record's, else 22023 (EC-4).
- **Insert or update.** With no `id`, it inserts the record. With an `id`, it
  updates the record and raises P0002 if the row is missing. Typed columns
  come from `jsonb_populate_record(null::maintenance_records, p_record)`
  restricted to the allow-list. The generated `total_cost` is never written.
- **Line diff.** Every line `id` must belong to this record, else 22023.
  1. It deletes this record's lines whose id is not in the payload.
  2. It updates lines whose part, quantity or unit cost changed. Rows that are
     unchanged are not touched, so no trigger fires (FR-11).
  3. It inserts the lines that have no id. The existing `fn_deduct_stock`
     writes the `out` movement.

  The function always sets `maintenance_record_id` itself and never reads it
  from the payload.
- **Audit.** `created_by` and `updated_by` come from the existing audit-fields
  trigger through `auth.uid()`, which still resolves inside security definer.

The existing triggers keep their own jobs:
- issue resolve (`maintenance_resolve_issue`);
- schedule recalculation (`zz_maintenance_recalc_service`);
- audit.

The function only orchestrates them.

**D3. `fn_guard_linked_record_delete()` BEFORE DELETE on `maintenance_records`.**
When `old.issue_id is not null`, it raises P0001 with hint `linked_issue`. The
action maps that to a strings message. Fleet Manager delete otherwise uses the
existing `maintenance_records_fm_all` policy. Editor and Owner deletes are
filtered by RLS and change 0 rows.

**D4. No schema change for `parts_cost`.** It stays a typed value. The form
pre-fills it from the lines total and shows "Differs from parts lines by €X".

**D5. View `v_user_names(id, full_name)`.**
- **Why not security_invoker.** It is a plain view owned by postgres, so it
  bypasses profiles RLS. An Editor's `profiles_self_select` would otherwise hide
  everyone else.
- **Filter.** `where auth_is_active() and auth_role() in ('owner','fleet_manager','editor')`.
  Drivers and inactive users get 0 rows.
- **Grants.** Select is granted to authenticated and revoked from anon.
- **Columns.** Only `id` and `full_name`. No role, email or status, which
  keeps the leak surface to display names.

## File Changes Map

| File | Action | Purpose |
|------|--------|---------|
| supabase/migrations/0015_maintenance_save.sql | create | D1–D5 |
| supabase/tests/100_maintenance_save.sql | create | AC-1 … AC-10 |
| supabase/tests/090_stock_ledger.sql | modify | tighten weak assertions (003 follow-up) to exact figures |
| scripts/reconcile-stock.sql | reuse | before/after live snapshot (AC-11) |
| lib/database.types.ts | regenerate | `npm run gen:types:remote` |
| lib/db.ts | modify | MaintenanceRow, MaintenancePartRow, SaveMaintenancePayload, UserNameRow aliases |
| lib/auth.ts | modify | `MAINTENANCE_WRITE_ROLES`, `MAINTENANCE_DELETE_ROLES` |
| lib/strings.ts | modify | `maintenance` block (columns, filters, form, detail, delete, errors) and `common.by`/`common.unknownUser` |
| features/maintenance/schema.ts (+ .test.ts) | create | maintenanceSchema, lineSchema, maintenanceFromFormData |
| features/maintenance/actions.ts (+ .test.ts) | create | saveMaintenance (rpc), deleteMaintenance |
| features/maintenance/queries.ts | modify | listMaintenance(filters), getMaintenance, recordMovements, serviceTypesFor(vehicle), openIssuesFor(vehicle), userNames(ids) |
| features/maintenance/components/maintenance-table.tsx | create | TanStack Table v9, filters in the URL |
| features/maintenance/components/maintenance-form.tsx | create | RHF + Zod, parts lines field array, cost hint |
| features/maintenance/components/delete-maintenance-dialog.tsx | create | confirm dialog, FM only |
| app/app/maintenance/page.tsx, new/page.tsx, [id]/page.tsx, [id]/edit/page.tsx | create | routes |
| features/vehicles/components/… (vehicle detail header) | modify | "Log maintenance" link → `/app/maintenance/new?vehicle=<id>` |
| features/parts/components/movement-list.tsx, features/parts/queries.ts | modify | "by <name>" (FR-14) |
| tests/e2e/maintenance.spec.ts | create | AC-14 … AC-17 |

Navigation: if the console nav does not already link `/app/maintenance`, add it.

## Key Decisions

1. **Lines are posted as one JSON hidden field** (`lines`), parsed in
   `maintenanceFromFormData`. A field array in FormData keys is brittle. The
   form and the server share the same Zod `lineSchema` (CLAUDE.md rule 4).
2. **One RPC instead of separate table writes.** Saving a record and its lines
   needs atomicity, and Editors need line removal without a table DELETE grant.
   Only a function gives both (proposal D2).
3. **The list filters run in the query** (`.eq`, `.gte`, `.lte` on
   `total_cost`). Page size is 50, with `count: 'exact'`, and the "showing N of
   M" text uses `features/shared/partial-total.ts` (FR-MNT-05).
4. **Service types** come from `service_rules` where `is_active` and
   (`vehicle_id` = vehicle or `vehicle_type` = the vehicle's type), distinct.
   A free-text service type is not offered. The schedule reset keys off an
   exact match.
5. **The movement author** is looked up in one `v_user_names` query per page
   (`in (ids)`), not with a join. The view has no FK for PostgREST embedding.

## Risks

| Risk | Impact | Mitigation |
|------|--------|-----------|
| A security definer RPC is a second write path that bypasses RLS | High | The role and active check comes first. Keys are allow-listed. Line ids are checked against the record. AC-7 covers driver, Owner, a bad key and a foreign line id. |
| The reversal trigger fires during the cascade and breaks the FK | Medium | Reversal rows set `maintenance_record_id = null` (D1). AC-5 tests a real delete. |
| The live apply changes existing stock | High | The migration writes no movements and touches no existing rows. A reconciliation snapshot before and after must match (AC-11). It is first dry-run inside a rolled-back transaction with the full suite, as in 003. |
| The plain view leaks profiles | Medium | Only two columns. The role filter is inside the view. AC-9 covers the driver. |
| 004 is stacked on unmerged 003 | Low | 004 rebases onto main after 003 merges. No 003 file is rewritten except where listed. |

## Grounding sources

- `docs/BRD.md` line 78: "Fleet Manager | … | Full create, edit and delete on all maintenance data". Line 79: "Editor | … | Create and edit vehicle and maintenance data; no user management or deletion". These support FM-only delete and the Editor's line removal only through the save function.
- `docs/ARCHITECTURE.md` §6.2: "Maintenance records | Read | Read, write, delete | Read, write | None". These set the Owner as read-only and the driver as having no access.
- `CLAUDE.md`: "Critical business rules live in Postgres functions/triggers (odometer, service due, stock, alerts, vehicle status). UI never duplicates them." These are why D1 and D2 live in SQL and the UI only gives a hint.
- `CLAUDE.md`: "One Zod schema per form in `schema.ts`, used by the form AND the server action." This is key decision 1.
- `supabase/migrations/0002_core_tables.sql`: `maintenance_record_id uuid references maintenance_records (id) on delete set null`. This is why D1 nulls the FK on reversals.
- `supabase/migrations/0007_rls.sql`: `profiles_self_select … id = auth.uid()`. This is why D5 is not security_invoker.
