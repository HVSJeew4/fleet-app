-- 0015_maintenance_save.sql
-- Change 004-maintenance-records / T1. Decisions D1-D5, spec FR-5 … FR-14.
--
-- Adds behaviour only: no data is written and no existing row is touched, so
-- no live stock figure can move when this is applied (spec AC-11).
--
--   D1  line update/delete give stock back as `reversal` movements
--   D2  fn_save_maintenance: one atomic save of a record and its lines
--   D3  a record linked to an issue cannot be deleted
--   D5  v_user_names: display names for console roles
--
-- Reversibility: drop the triggers maintenance_parts_reverse_update,
-- maintenance_parts_reverse_delete, maintenance_records_guard_linked_delete,
-- the functions fn_reverse_line_stock, fn_guard_linked_record_delete,
-- fn_save_maintenance, and the view v_user_names. Reversal movements already
-- written stay, and are true.

-- ---------------------------------------------------------------------------
-- D1. Reversal movements on line change or removal (FR-10, FR-11)
-- ---------------------------------------------------------------------------
-- Reversal rows leave maintenance_record_id null: on a record delete the lines
-- go by cascade after the parent row is gone, and a non-null FK would fail.
-- source_id (no FK, 0014) carries the record id for every row instead.
create or replace function fn_reverse_line_stock()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  insert into stock_movements (
    part_id, movement_type, quantity, unit_cost, reason,
    maintenance_record_id, source, source_id
  )
  values (
    old.part_id, 'in', old.quantity, old.unit_cost,
    case when tg_op = 'DELETE' then 'Maintenance line removed'
         else 'Maintenance line changed' end,
    null, 'reversal', old.maintenance_record_id
  );

  if tg_op = 'UPDATE' then
    insert into stock_movements (
      part_id, movement_type, quantity, unit_cost, reason,
      maintenance_record_id, source, source_id
    )
    values (
      new.part_id, 'out', new.quantity, new.unit_cost, 'Used in maintenance record',
      new.maintenance_record_id, 'maintenance', new.maintenance_record_id
    );
    return new;
  end if;

  return old;
end;
$$;

comment on function fn_reverse_line_stock() is
  'Spec FR-10 (004). Gives back the old line as in/reversal; on update re-deducts the new line as out/maintenance.';

-- A unit_cost-only change moves no stock (FR-11).
create trigger maintenance_parts_reverse_update
  after update of part_id, quantity on maintenance_parts
  for each row
  when (old.part_id is distinct from new.part_id or old.quantity <> new.quantity)
  execute function fn_reverse_line_stock();

create trigger maintenance_parts_reverse_delete
  after delete on maintenance_parts
  for each row execute function fn_reverse_line_stock();

revoke execute on function fn_reverse_line_stock() from public;

-- ---------------------------------------------------------------------------
-- D3. A record linked to an issue cannot be deleted (FR-8)
-- ---------------------------------------------------------------------------
-- The issue-resolve trigger fires on insert and update only; deleting the
-- repair would leave the issue resolved with nothing behind it.
create or replace function fn_guard_linked_record_delete()
returns trigger
language plpgsql
set search_path = public, pg_catalog
as $$
begin
  if old.issue_id is not null then
    raise exception 'a maintenance record linked to an issue cannot be deleted'
      using errcode = 'P0001', hint = 'linked_issue';
  end if;
  return old;
end;
$$;

create trigger maintenance_records_guard_linked_delete
  before delete on maintenance_records
  for each row execute function fn_guard_linked_record_delete();

revoke execute on function fn_guard_linked_record_delete() from public;

-- ---------------------------------------------------------------------------
-- D2. Save a record and its lines in one transaction (FR-5, FR-12, FR-13)
-- ---------------------------------------------------------------------------
-- security definer: RLS does not stand in front of this function, so the
-- checks below are the boundary. They run before anything is written.
create or replace function fn_save_maintenance(p_record jsonb, p_lines jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  c_record_keys constant text[] := array[
    'id', 'vehicle_id', 'issue_id', 'record_type', 'category', 'service_type',
    'date', 'odometer_km', 'problem', 'work_done', 'fault_codes',
    'performed_by', 'garage_name', 'garage_location', 'labour_hours',
    'labour_cost', 'parts_cost', 'downtime_start', 'downtime_end', 'notes'
  ];
  c_line_keys constant text[] := array['id', 'part_id', 'quantity', 'unit_cost'];
  v_lines     jsonb := coalesce(p_lines, '[]'::jsonb);
  v_bad       text;
  v_id        uuid;
  v_old       maintenance_records%rowtype;
  r           maintenance_records%rowtype;
  v_issue_veh uuid;
begin
  -- 1. Caller.
  if not (auth_is_active() and auth_role() in ('fleet_manager', 'editor')) then
    raise exception 'not permitted' using errcode = '42501';
  end if;

  -- 2. Shape and keys.
  if p_record is null or jsonb_typeof(p_record) <> 'object' then
    raise exception 'record must be an object' using errcode = '22023';
  end if;
  if jsonb_typeof(v_lines) <> 'array' then
    raise exception 'lines must be an array' using errcode = '22023';
  end if;

  select k into v_bad
  from jsonb_object_keys(p_record) k
  where k <> all (c_record_keys)
  limit 1;
  if v_bad is not null then
    raise exception 'field not allowed: %', v_bad using errcode = '22023';
  end if;

  if exists (select 1 from jsonb_array_elements(v_lines) l where jsonb_typeof(l) <> 'object') then
    raise exception 'each line must be an object' using errcode = '22023';
  end if;

  select k into v_bad
  from jsonb_array_elements(v_lines) l, jsonb_object_keys(l) k
  where k <> all (c_line_keys)
  limit 1;
  if v_bad is not null then
    raise exception 'line field not allowed: %', v_bad using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_array_elements(v_lines) l
    where l ? 'id' group by l->>'id' having count(*) > 1
  ) then
    raise exception 'a line appears twice' using errcode = '22023';
  end if;

  -- 3. Record row: existing values overlaid with the payload, or defaults.
  v_id := nullif(p_record->>'id', '')::uuid;

  if v_id is not null then
    select * into v_old from maintenance_records where id = v_id for update;
    if not found then
      raise exception 'maintenance record not found' using errcode = 'P0002';
    end if;
    r := jsonb_populate_record(v_old, p_record);
  else
    r := jsonb_populate_record(null::maintenance_records, p_record);
    r.category     := coalesce(r.category, 'other');
    r.performed_by := coalesce(r.performed_by, 'in_house');
    r.date         := coalesce(r.date, current_date);
    r.labour_cost  := coalesce(r.labour_cost, 0);
    r.parts_cost   := coalesce(r.parts_cost, 0);
  end if;

  -- 4. Linked issue must be the same vehicle's (EC-4).
  if r.issue_id is not null then
    select vehicle_id into v_issue_veh from issues where id = r.issue_id;
    if v_issue_veh is null or v_issue_veh <> r.vehicle_id then
      raise exception 'the issue belongs to another vehicle' using errcode = '22023';
    end if;
  end if;

  -- 5. Every line id must belong to this record (a new record has none).
  if exists (
    select 1 from jsonb_array_elements(v_lines) l
    where l ? 'id'
      and not exists (
        select 1 from maintenance_parts mp
        where mp.id = (l->>'id')::uuid and mp.maintenance_record_id = v_id
      )
  ) then
    raise exception 'line does not belong to this record' using errcode = '22023';
  end if;

  -- 6. Write the record. total_cost is generated and never written.
  if v_id is null then
    insert into maintenance_records (
      vehicle_id, issue_id, record_type, category, service_type, date,
      odometer_km, problem, work_done, fault_codes, performed_by, garage_name,
      garage_location, labour_hours, labour_cost, parts_cost, downtime_start,
      downtime_end, notes
    )
    values (
      r.vehicle_id, r.issue_id, r.record_type, r.category, r.service_type, r.date,
      r.odometer_km, r.problem, r.work_done, r.fault_codes, r.performed_by, r.garage_name,
      r.garage_location, r.labour_hours, r.labour_cost, r.parts_cost, r.downtime_start,
      r.downtime_end, r.notes
    )
    returning id into v_id;
  else
    update maintenance_records set
      vehicle_id      = r.vehicle_id,
      issue_id        = r.issue_id,
      record_type     = r.record_type,
      category        = r.category,
      service_type    = r.service_type,
      date            = r.date,
      odometer_km     = r.odometer_km,
      problem         = r.problem,
      work_done       = r.work_done,
      fault_codes     = r.fault_codes,
      performed_by    = r.performed_by,
      garage_name     = r.garage_name,
      garage_location = r.garage_location,
      labour_hours    = r.labour_hours,
      labour_cost     = r.labour_cost,
      parts_cost      = r.parts_cost,
      downtime_start  = r.downtime_start,
      downtime_end    = r.downtime_end,
      notes           = r.notes
    where id = v_id;
  end if;

  -- 7. Lines: remove, change, add. Unchanged lines are not touched (FR-11).
  delete from maintenance_parts mp
  where mp.maintenance_record_id = v_id
    and not exists (
      select 1 from jsonb_array_elements(v_lines) l
      where l ? 'id' and (l->>'id')::uuid = mp.id
    );

  update maintenance_parts mp set
    part_id   = (l->>'part_id')::uuid,
    quantity  = (l->>'quantity')::numeric,
    unit_cost = coalesce((l->>'unit_cost')::numeric, 0)
  from jsonb_array_elements(v_lines) l
  where l ? 'id'
    and mp.id = (l->>'id')::uuid
    and (mp.part_id, mp.quantity, mp.unit_cost) is distinct from
        ((l->>'part_id')::uuid, (l->>'quantity')::numeric, coalesce((l->>'unit_cost')::numeric, 0));

  insert into maintenance_parts (maintenance_record_id, part_id, quantity, unit_cost)
  select v_id, (l->>'part_id')::uuid, (l->>'quantity')::numeric,
         coalesce((l->>'unit_cost')::numeric, 0)
  from jsonb_array_elements(v_lines) with ordinality as e(l, n)
  where not (l ? 'id')
  order by n;

  return v_id;
end;
$$;

comment on function fn_save_maintenance(jsonb, jsonb) is
  'Spec FR-5, FR-12 (004). Saves a record and diffs its lines atomically. Allow-listed keys only; FM and Editor only. Editors remove lines only through here.';

revoke execute on function fn_save_maintenance(jsonb, jsonb) from public, anon;
grant  execute on function fn_save_maintenance(jsonb, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- D5. Display names for console roles (FR-14)
-- ---------------------------------------------------------------------------
-- Not security_invoker: profiles_self_select would hide everyone but the
-- caller from an Editor. The role filter is in the view instead, and only the
-- name leaves it.
create view v_user_names as
select p.id, p.full_name
from profiles p
where auth_is_active()
  and auth_role() in ('owner', 'fleet_manager', 'editor');

comment on view v_user_names is
  'Spec FR-14 (004). id and full_name only, for active console roles; drivers and inactive users get no rows.';

revoke all    on v_user_names from public, anon;
grant  select on v_user_names to authenticated;
