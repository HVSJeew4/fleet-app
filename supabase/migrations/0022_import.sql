-- 0022_import.sql
-- Change 010-excel-import-demo-polish / T2. Spec FR-6 … FR-12. Design D3 … D5.
--
-- One-time Excel import: a run table, a stamp on every imported row, one
-- function that both previews (dry run) and imports, and an Owner-only undo.
--
-- The TypeScript side only turns cells into JSON. Everything that decides
-- whether a row is valid, new, skipped or an error is here (CLAUDE.md rule 3),
-- and is checked again on every call: nothing a caller claims is trusted.
--
-- Errors are returned as codes, not sentences ({sheet,row,column,code,detail});
-- the console maps codes to text in lib/strings.ts (CLAUDE.md: all text in one
-- place).
--
-- REVERSE (only while no run exists):
--   drop function if exists fn_undo_import(uuid);
--   drop function if exists fn_import(text, jsonb, boolean);
--   drop function if exists fn_import_check_rows(text, jsonb, jsonb);
--   drop function if exists fn_import_rownum(jsonb, bigint);
--   drop function if exists fn_import_norm_service_type(text);
--   drop trigger if exists vehicles_guard_import_run on vehicles;
--   drop trigger if exists vehicle_documents_guard_import_run on vehicle_documents;
--   drop trigger if exists maintenance_records_guard_import_run on maintenance_records;
--   drop trigger if exists parts_guard_import_run on parts;
--   drop function if exists fn_guard_import_run_id();
--   alter table vehicles            drop column import_run_id;
--   alter table vehicle_documents   drop column import_run_id;
--   alter table maintenance_records drop column import_run_id;
--   alter table parts               drop column import_run_id;
--   drop table import_runs;

-- ===========================================================================
-- 1. import_runs (FR-6, design D4)
-- ===========================================================================
create table import_runs (
  id         uuid        primary key default gen_random_uuid(),
  file_name  text        not null check (length(btrim(file_name)) between 1 and 255),
  status     text        not null default 'imported' check (status in ('imported', 'undone')),
  counts     jsonb       not null default '{}'::jsonb,
  undone_at  timestamptz,
  undone_by  uuid        references auth.users (id),
  created_at timestamptz not null default now(),
  created_by uuid        references auth.users (id),
  updated_at timestamptz not null default now(),
  updated_by uuid        references auth.users (id),
  constraint import_runs_undone_pair_ck check (
    (status = 'imported' and undone_at is null and undone_by is null)
    or (status = 'undone' and undone_at is not null)
  )
);

comment on table import_runs is
  'One row per confirmed Excel import (change 010). Written by fn_import, changed only by fn_undo_import.';

create index import_runs_created_idx on import_runs (created_at desc);

create trigger import_runs_audit
  before insert or update on import_runs
  for each row execute function set_audit_fields();

alter table import_runs enable row level security;

create policy import_runs_owner_select on import_runs
  for select using (auth_is_active() and auth_role() = 'owner');
create policy import_runs_fm_select on import_runs
  for select using (auth_is_active() and auth_role() = 'fleet_manager');
-- fn_import is security invoker, so the Fleet Manager inserts the run row.
create policy import_runs_fm_insert on import_runs
  for insert with check (auth_is_active() and auth_role() = 'fleet_manager' and status = 'imported');
-- No update or delete policy: only fn_undo_import (security definer) changes a run.

-- ===========================================================================
-- 2. The stamp on imported rows, and its guard (FR-6, design D4)
-- ===========================================================================
alter table vehicles            add column import_run_id uuid references import_runs (id);
alter table vehicle_documents   add column import_run_id uuid references import_runs (id);
alter table maintenance_records add column import_run_id uuid references import_runs (id);
alter table parts               add column import_run_id uuid references import_runs (id);

create index vehicles_import_run_idx            on vehicles (import_run_id)            where import_run_id is not null;
create index vehicle_documents_import_run_idx   on vehicle_documents (import_run_id)   where import_run_id is not null;
create index maintenance_records_import_run_idx on maintenance_records (import_run_id) where import_run_id is not null;
create index parts_import_run_idx               on parts (import_run_id)               where import_run_id is not null;

-- A row may carry a run id only when fn_import put it there, and it can never
-- change afterwards. Without this, anyone with insert rights could tag a row
-- into a run and the Owner's undo would delete it.
create or replace function fn_guard_import_run_id()
returns trigger
language plpgsql
set search_path = public, pg_catalog
as $$
begin
  if tg_op = 'INSERT' then
    if new.import_run_id is not null
       and new.import_run_id is distinct from nullif(current_setting('app.import_run_id', true), '')::uuid then
      raise exception 'import_run_id is set by the import only' using errcode = '42501';
    end if;
  elsif new.import_run_id is distinct from old.import_run_id then
    raise exception 'import_run_id cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function fn_guard_import_run_id() from public;

create trigger vehicles_guard_import_run
  before insert or update on vehicles
  for each row execute function fn_guard_import_run_id();
create trigger vehicle_documents_guard_import_run
  before insert or update on vehicle_documents
  for each row execute function fn_guard_import_run_id();
create trigger maintenance_records_guard_import_run
  before insert or update on maintenance_records
  for each row execute function fn_guard_import_run_id();
create trigger parts_guard_import_run
  before insert or update on parts
  for each row execute function fn_guard_import_run_id();

-- ===========================================================================
-- 3. Helpers
-- ===========================================================================

-- The SQL twin of normaliseServiceType (features/service-rules/schema.ts):
-- trim, lowercase, runs of spaces or hyphens to one underscore.
create or replace function fn_import_norm_service_type(p text)
returns text
language sql
immutable
set search_path = public, pg_catalog
as $$
  select nullif(regexp_replace(regexp_replace(lower(btrim(p)), '[\s-]+', '_', 'g'), '_+', '_', 'g'), '');
$$;

-- The Excel row number a row reports errors against: its own _row when that is
-- a plain number, otherwise its position (1-based, after the header).
create or replace function fn_import_rownum(p_row jsonb, p_ord bigint)
returns integer
language sql
immutable
set search_path = public, pg_catalog
as $$
  select case when p_row->>'_row' ~ '^\d{1,6}$' then (p_row->>'_row')::integer else (p_ord + 1)::integer end;
$$;

-- Field-level checks for one sheet. p_spec is a list of
--   {"k": key, "t": text|int|num|date|enum:<type>, "req": bool,
--    "max": text length, "min": number min, "maxv": number max}
-- Returns a jsonb array of errors. Never raises on bad data.
create or replace function fn_import_check_rows(p_sheet text, p_rows jsonb, p_spec jsonb)
returns jsonb
language plpgsql
stable
set search_path = public, pg_catalog
as $$
declare
  c_max_rows constant integer := 2000;
  v_errors   jsonb := '[]'::jsonb;
  v_row      jsonb;
  v_ord      bigint;
  v_rownum   integer;
  v_col      jsonb;
  v_key      text;
  v_type     text;
  v_val      text;
  v_num      numeric;
  v_bad      text;
begin
  if p_rows is null then
    return v_errors;
  end if;
  if jsonb_typeof(p_rows) <> 'array' then
    return jsonb_build_array(jsonb_build_object('sheet', p_sheet, 'row', 0, 'column', null, 'code', 'not_a_list'));
  end if;
  if jsonb_array_length(p_rows) > c_max_rows then
    return jsonb_build_array(jsonb_build_object('sheet', p_sheet, 'row', 0, 'column', null,
      'code', 'too_many_rows', 'detail', c_max_rows::text));
  end if;

  for v_row, v_ord in select r, o from jsonb_array_elements(p_rows) with ordinality as t(r, o) loop
    if jsonb_typeof(v_row) <> 'object' then
      v_errors := v_errors || jsonb_build_object('sheet', p_sheet, 'row', v_ord + 1, 'column', null, 'code', 'not_a_row');
      continue;
    end if;

    v_rownum := case when v_row->>'_row' ~ '^\d{1,6}$' then (v_row->>'_row')::integer else (v_ord + 1)::integer end;

    for v_bad in
      select k from jsonb_object_keys(v_row) k
      where k <> '_row' and not exists (select 1 from jsonb_array_elements(p_spec) s where s->>'k' = k)
    loop
      v_errors := v_errors || jsonb_build_object('sheet', p_sheet, 'row', v_rownum, 'column', v_bad, 'code', 'unknown_column');
    end loop;

    for v_col in select * from jsonb_array_elements(p_spec) loop
      v_key  := v_col->>'k';
      v_type := v_col->>'t';
      v_val  := nullif(btrim(v_row->>v_key), '');

      if v_val is null then
        if coalesce((v_col->>'req')::boolean, false) then
          v_errors := v_errors || jsonb_build_object('sheet', p_sheet, 'row', v_rownum, 'column', v_key, 'code', 'required');
        end if;
        continue;
      end if;

      if v_type = 'text' then
        if v_col ? 'max' and length(v_val) > (v_col->>'max')::integer then
          v_errors := v_errors || jsonb_build_object('sheet', p_sheet, 'row', v_rownum, 'column', v_key,
            'code', 'too_long', 'detail', v_col->>'max');
        end if;

      elsif v_type in ('int', 'num') then
        if (v_type = 'int' and v_val !~ '^-?\d{1,12}$')
           or (v_type = 'num' and v_val !~ '^-?\d{1,12}(\.\d{1,6})?$') then
          v_errors := v_errors || jsonb_build_object('sheet', p_sheet, 'row', v_rownum, 'column', v_key,
            'code', case when v_type = 'int' then 'not_whole_number' else 'not_number' end);
        else
          v_num := v_val::numeric;
          if (v_col ? 'min' and v_num < (v_col->>'min')::numeric)
             or (v_col ? 'maxv' and v_num > (v_col->>'maxv')::numeric) then
            v_errors := v_errors || jsonb_build_object('sheet', p_sheet, 'row', v_rownum, 'column', v_key,
              'code', 'out_of_range',
              'detail', concat_ws('–', v_col->>'min', v_col->>'maxv'));
          end if;
        end if;

      elsif v_type = 'date' then
        begin
          if v_val !~ '^\d{4}-\d{2}-\d{2}$' or v_val::date is null then
            raise exception 'bad date';
          end if;
        exception when others then
          v_errors := v_errors || jsonb_build_object('sheet', p_sheet, 'row', v_rownum, 'column', v_key, 'code', 'not_date');
        end;

      elsif v_type like 'enum:%' then
        if not exists (
          select 1 from pg_enum e join pg_type t on t.oid = e.enumtypid
          where t.typname = substr(v_type, 6) and e.enumlabel = v_val
        ) then
          v_errors := v_errors || jsonb_build_object('sheet', p_sheet, 'row', v_rownum, 'column', v_key, 'code', 'not_allowed');
        end if;
      end if;
    end loop;
  end loop;

  return v_errors;
end;
$$;

-- fn_import runs as the caller, so the caller must be able to run these. They
-- read nothing but their arguments and pg_enum, and write nothing.
revoke execute on function fn_import_check_rows(text, jsonb, jsonb) from public, anon;
grant execute on function fn_import_check_rows(text, jsonb, jsonb) to authenticated;
revoke execute on function fn_import_rownum(jsonb, bigint) from public, anon;
grant execute on function fn_import_rownum(jsonb, bigint) to authenticated;
revoke execute on function fn_import_norm_service_type(text) from public, anon;
grant execute on function fn_import_norm_service_type(text) to authenticated;

-- ===========================================================================
-- 4. fn_import (FR-7 … FR-10, design D3)
-- ===========================================================================
-- p_sheets: {"vehicles":[{_row, …}], "documents":[…], "maintenance":[…], "parts":[…]}
-- Returns {ok, dry_run, run_id, errors[], warnings[], counts{sheet:{new,skipped}}}.
create or replace function fn_import(p_file_name text, p_sheets jsonb, p_dry_run boolean)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_catalog
as $$
declare
  c_vehicles constant jsonb := '[
    {"k":"registration_no","t":"text","req":true,"max":32},
    {"k":"make","t":"text","req":true,"max":64},
    {"k":"model","t":"text","req":true,"max":64},
    {"k":"vehicle_type","t":"text","req":true,"max":32},
    {"k":"fuel_type","t":"text","req":true,"max":32},
    {"k":"year","t":"int","min":1950,"maxv":2100},
    {"k":"vin","t":"text","max":32},
    {"k":"engine_no","t":"text","max":64},
    {"k":"tank_capacity_l","t":"num","min":0.01,"maxv":10000},
    {"k":"purchase_date","t":"date"},
    {"k":"current_odometer_km","t":"int","req":true,"min":0,"maxv":10000000},
    {"k":"notes","t":"text","max":2000}]';
  c_documents constant jsonb := '[
    {"k":"registration_no","t":"text","req":true,"max":32},
    {"k":"doc_type","t":"enum:doc_type","req":true},
    {"k":"provider","t":"text","max":200},
    {"k":"reference_no","t":"text","max":200},
    {"k":"issue_date","t":"date"},
    {"k":"expiry_date","t":"date"},
    {"k":"notes","t":"text","max":2000}]';
  c_maintenance constant jsonb := '[
    {"k":"registration_no","t":"text","req":true,"max":32},
    {"k":"date","t":"date","req":true},
    {"k":"odometer_km","t":"int","req":true,"min":0,"maxv":10000000},
    {"k":"record_type","t":"enum:maintenance_record_type","req":true},
    {"k":"category","t":"enum:maintenance_category","req":true},
    {"k":"service_type","t":"text","max":120},
    {"k":"problem","t":"text","max":2000},
    {"k":"work_done","t":"text","max":2000},
    {"k":"fault_codes","t":"text","max":500},
    {"k":"performed_by","t":"enum:performed_by","req":true},
    {"k":"garage_name","t":"text","max":200},
    {"k":"garage_location","t":"text","max":200},
    {"k":"labour_hours","t":"num","min":0,"maxv":10000},
    {"k":"labour_cost","t":"num","min":0,"maxv":10000000},
    {"k":"parts_cost","t":"num","min":0,"maxv":10000000},
    {"k":"downtime_start","t":"date"},
    {"k":"downtime_end","t":"date"},
    {"k":"notes","t":"text","max":2000}]';
  c_parts constant jsonb := '[
    {"k":"part_no","t":"text","max":64},
    {"k":"name","t":"text","req":true,"max":120},
    {"k":"category","t":"enum:maintenance_category","req":true},
    {"k":"unit","t":"text","req":true,"max":16},
    {"k":"unit_cost","t":"num","req":true,"min":0,"maxv":1000000},
    {"k":"supplier","t":"text","max":200},
    {"k":"min_stock","t":"num","min":0,"maxv":1000000},
    {"k":"opening_stock","t":"num","min":0,"maxv":1000000}]';

  v_veh      jsonb := coalesce(p_sheets->'vehicles', '[]'::jsonb);
  v_doc      jsonb := coalesce(p_sheets->'documents', '[]'::jsonb);
  v_mnt      jsonb := coalesce(p_sheets->'maintenance', '[]'::jsonb);
  v_prt      jsonb := coalesce(p_sheets->'parts', '[]'::jsonb);
  v_errors   jsonb := '[]'::jsonb;
  v_warnings jsonb := '[]'::jsonb;
  v_counts   jsonb;
  v_field_ok boolean;
  v_run_id   uuid;
  v_bad      text;
  r          record;
  v_new_id   uuid;
begin
  -- 1. Caller (ARCHITECTURE 4: "Data Import | One-time Excel import | Manager").
  if not (auth_is_active() and auth_role() = 'fleet_manager') then
    raise exception 'not permitted' using errcode = '42501';
  end if;

  -- 2. Envelope.
  if p_sheets is null or jsonb_typeof(p_sheets) <> 'object' then
    raise exception 'sheets must be an object' using errcode = '22023';
  end if;
  select k into v_bad from jsonb_object_keys(p_sheets) k
  where k not in ('vehicles', 'documents', 'maintenance', 'parts') limit 1;
  if v_bad is not null then
    raise exception 'sheet not allowed: %', v_bad using errcode = '22023';
  end if;
  if p_file_name is null or length(btrim(p_file_name)) not between 1 and 255 then
    raise exception 'file name is required' using errcode = '22023';
  end if;

  -- 3. Field checks, every sheet, every row.
  v_errors := v_errors
    || fn_import_check_rows('vehicles', v_veh, c_vehicles)
    || fn_import_check_rows('documents', v_doc, c_documents)
    || fn_import_check_rows('maintenance', v_mnt, c_maintenance)
    || fn_import_check_rows('parts', v_prt, c_parts);
  v_field_ok := jsonb_array_length(v_errors) = 0;

  -- Every array is known to be a list of objects past this point only if the
  -- field checks passed; the cross-row checks read text keys, which is safe
  -- either way, but skip them entirely if the shape itself was wrong.
  if exists (select 1 from jsonb_array_elements(v_errors) e where e->>'code' in ('not_a_list', 'not_a_row', 'too_many_rows')) then
    return jsonb_build_object('ok', false, 'dry_run', p_dry_run, 'run_id', null,
      'errors', v_errors, 'warnings', v_warnings, 'counts', '{}'::jsonb);
  end if;

  -- 4. Cross-row rules (FR-8, FR-9). Rows are read as text here.
  create temp table if not exists _imp_v (rownum int, reg text, vin text, vehicle_type text, odo text) on commit drop;
  create temp table if not exists _imp_d (rownum int, reg text, doc_type text, ref text, issue text, expiry text) on commit drop;
  create temp table if not exists _imp_m (rownum int, reg text, record_type text, service_type text, odo text, d_start text, d_end text) on commit drop;
  create temp table if not exists _imp_p (rownum int, part_no text) on commit drop;
  truncate _imp_v, _imp_d, _imp_m, _imp_p;

  insert into _imp_v
  select fn_import_rownum(x, o), lower(btrim(x->>'registration_no')), nullif(upper(btrim(x->>'vin')), ''),
         btrim(x->>'vehicle_type'), nullif(btrim(x->>'current_odometer_km'), '')
  from jsonb_array_elements(v_veh) with ordinality t(x, o);

  insert into _imp_d
  select fn_import_rownum(x, o), lower(btrim(x->>'registration_no')), btrim(x->>'doc_type'),
         coalesce(btrim(x->>'reference_no'), ''), nullif(btrim(x->>'issue_date'), ''), nullif(btrim(x->>'expiry_date'), '')
  from jsonb_array_elements(v_doc) with ordinality t(x, o);

  insert into _imp_m
  select fn_import_rownum(x, o), lower(btrim(x->>'registration_no')), btrim(x->>'record_type'),
         fn_import_norm_service_type(x->>'service_type'), nullif(btrim(x->>'odometer_km'), ''),
         nullif(btrim(x->>'downtime_start'), ''), nullif(btrim(x->>'downtime_end'), '')
  from jsonb_array_elements(v_mnt) with ordinality t(x, o);

  insert into _imp_p
  select fn_import_rownum(x, o), nullif(lower(btrim(x->>'part_no')), '')
  from jsonb_array_elements(v_prt) with ordinality t(x, o);

  -- Vehicles: duplicate registration or VIN in the file, or already stored.
  v_errors := v_errors || coalesce((
    select jsonb_agg(jsonb_build_object('sheet', 'vehicles', 'row', a.rownum, 'column', 'registration_no', 'code', 'duplicate_in_file'))
    from _imp_v a where a.reg <> '' and exists (select 1 from _imp_v b where b.reg = a.reg and b.rownum < a.rownum)
  ), '[]'::jsonb) || coalesce((
    select jsonb_agg(jsonb_build_object('sheet', 'vehicles', 'row', a.rownum, 'column', 'registration_no', 'code', 'vehicle_exists'))
    from _imp_v a where exists (select 1 from vehicles v where lower(btrim(v.registration_no)) = a.reg)
  ), '[]'::jsonb) || coalesce((
    select jsonb_agg(jsonb_build_object('sheet', 'vehicles', 'row', a.rownum, 'column', 'vin', 'code', 'duplicate_in_file'))
    from _imp_v a where a.vin is not null and exists (select 1 from _imp_v b where b.vin = a.vin and b.rownum < a.rownum)
  ), '[]'::jsonb) || coalesce((
    select jsonb_agg(jsonb_build_object('sheet', 'vehicles', 'row', a.rownum, 'column', 'vin', 'code', 'vin_exists'))
    from _imp_v a where a.vin is not null and exists (select 1 from vehicles v where upper(btrim(v.vin)) = a.vin)
  ), '[]'::jsonb);

  -- Documents and maintenance belong to a vehicle new in this file (decision 3).
  v_errors := v_errors || coalesce((
    select jsonb_agg(jsonb_build_object('sheet', 'documents', 'row', d.rownum, 'column', 'registration_no',
      'code', case when exists (select 1 from vehicles v where lower(btrim(v.registration_no)) = d.reg)
                   then 'vehicle_not_new' else 'vehicle_not_in_file' end))
    from _imp_d d where d.reg <> ''
      and (not exists (select 1 from _imp_v a where a.reg = d.reg)
           or exists (select 1 from vehicles v where lower(btrim(v.registration_no)) = d.reg))
  ), '[]'::jsonb) || coalesce((
    select jsonb_agg(jsonb_build_object('sheet', 'documents', 'row', a.rownum, 'column', 'doc_type', 'code', 'duplicate_in_file'))
    from _imp_d a where exists (
      select 1 from _imp_d b
      where b.reg = a.reg and b.doc_type = a.doc_type and b.ref = a.ref
        and b.expiry is not distinct from a.expiry and b.rownum < a.rownum)
  ), '[]'::jsonb) || coalesce((
    select jsonb_agg(jsonb_build_object('sheet', 'documents', 'row', d.rownum, 'column', 'expiry_date', 'code', 'expiry_before_issue'))
    from _imp_d d where d.issue is not null and d.expiry is not null and d.expiry < d.issue
  ), '[]'::jsonb);

  v_errors := v_errors || coalesce((
    select jsonb_agg(jsonb_build_object('sheet', 'maintenance', 'row', m.rownum, 'column', 'registration_no',
      'code', case when exists (select 1 from vehicles v where lower(btrim(v.registration_no)) = m.reg)
                   then 'vehicle_not_new' else 'vehicle_not_in_file' end))
    from _imp_m m where m.reg <> ''
      and (not exists (select 1 from _imp_v a where a.reg = m.reg)
           or exists (select 1 from vehicles v where lower(btrim(v.registration_no)) = m.reg))
  ), '[]'::jsonb) || coalesce((
    select jsonb_agg(jsonb_build_object('sheet', 'maintenance', 'row', m.rownum, 'column', 'service_type', 'code', 'required'))
    from _imp_m m where m.record_type = 'service' and m.service_type is null
  ), '[]'::jsonb) || coalesce((
    -- A new vehicle has no vehicle-level rule yet, so only type rules apply.
    select jsonb_agg(jsonb_build_object('sheet', 'maintenance', 'row', m.rownum, 'column', 'service_type',
      'code', 'service_type_unknown',
      'detail', coalesce((select string_agg(sr.service_type, ', ' order by sr.service_type)
                          from service_rules sr
                          where sr.vehicle_id is null and sr.is_active and sr.vehicle_type = a.vehicle_type), '')))
    from _imp_m m
    join _imp_v a on a.reg = m.reg
    where m.service_type is not null
      and not exists (select 1 from service_rules sr
                      where sr.vehicle_id is null and sr.is_active
                        and sr.vehicle_type = a.vehicle_type and sr.service_type = m.service_type)
  ), '[]'::jsonb) || coalesce((
    select jsonb_agg(jsonb_build_object('sheet', 'maintenance', 'row', m.rownum, 'column', 'downtime_end', 'code', 'downtime_end_before_start'))
    from _imp_m m where m.d_start is not null and m.d_end is not null and m.d_end < m.d_start
  ), '[]'::jsonb);

  -- Odometer (FR-9): needs numbers, so only once every field is well formed.
  if v_field_ok then
    v_errors := v_errors || coalesce((
      select jsonb_agg(jsonb_build_object('sheet', 'maintenance', 'row', m.rownum, 'column', 'odometer_km',
        'code', 'odometer_above_vehicle', 'detail', a.odo))
      from _imp_m m join _imp_v a on a.reg = m.reg
      where m.odo::integer > a.odo::integer
    ), '[]'::jsonb);
  end if;

  -- Parts: duplicate number in the file is an error; an existing number is skipped.
  v_errors := v_errors || coalesce((
    select jsonb_agg(jsonb_build_object('sheet', 'parts', 'row', a.rownum, 'column', 'part_no', 'code', 'duplicate_in_file'))
    from _imp_p a where a.part_no is not null and exists (select 1 from _imp_p b where b.part_no = a.part_no and b.rownum < a.rownum)
  ), '[]'::jsonb);

  v_warnings := coalesce((
    select jsonb_agg(jsonb_build_object('sheet', 'parts', 'row', fn_import_rownum(x, o), 'column', 'part_no',
      'code', 'part_exists_skipped',
      'detail', concat_ws(', ',
        case when btrim(x->>'name') is distinct from p.name then 'name' end,
        case when btrim(x->>'category') is distinct from p.category::text then 'category' end,
        case when btrim(x->>'unit') is distinct from p.unit then 'unit' end,
        case when v_field_ok and (x->>'unit_cost')::numeric is distinct from p.unit_cost then 'unit_cost' end,
        case when nullif(btrim(x->>'supplier'), '') is distinct from p.supplier then 'supplier' end,
        case when v_field_ok and coalesce(nullif(btrim(x->>'min_stock'), '')::numeric, 0) is distinct from p.min_stock then 'min_stock' end)))
    from jsonb_array_elements(v_prt) with ordinality t(x, o)
    join parts p on lower(btrim(p.part_no)) = nullif(lower(btrim(x->>'part_no')), '')
  ), '[]'::jsonb);

  v_counts := jsonb_build_object(
    'vehicles',    jsonb_build_object('new', (select count(*) from _imp_v), 'skipped', 0),
    'documents',   jsonb_build_object('new', (select count(*) from _imp_d), 'skipped', 0),
    'maintenance', jsonb_build_object('new', (select count(*) from _imp_m), 'skipped', 0),
    'parts',       jsonb_build_object(
      'new',     (select count(*) from _imp_p a where a.part_no is null
                    or not exists (select 1 from parts p where lower(btrim(p.part_no)) = a.part_no)),
      'skipped', jsonb_array_length(v_warnings)));

  if (select count(*) from _imp_v) + (select count(*) from _imp_d)
     + (select count(*) from _imp_m) + (select count(*) from _imp_p) = 0 then
    v_errors := v_errors || jsonb_build_object('sheet', null, 'row', 0, 'column', null, 'code', 'nothing_to_import');
  end if;

  if jsonb_array_length(v_errors) > 0 then
    return jsonb_build_object('ok', false, 'dry_run', p_dry_run, 'run_id', null,
      'errors', v_errors, 'warnings', v_warnings, 'counts', v_counts);
  end if;

  -- 5. Write (FR-7, FR-10). In a sub-block so a dry run, or any row that a
  -- constraint or trigger refuses, rolls the whole write back.
  begin
    insert into import_runs (file_name, counts) values (btrim(p_file_name), v_counts)
    returning id into v_run_id;
    perform set_config('app.import_run_id', v_run_id::text, true);

    for r in
      select fn_import_rownum(x, o) as rownum, x
      from jsonb_array_elements(v_veh) with ordinality t(x, o)
    loop
      begin
        insert into vehicles (registration_no, make, model, vehicle_type, fuel_type, year, vin, engine_no,
                              tank_capacity_l, purchase_date, current_odometer_km, notes, import_run_id)
        values (
          upper(btrim(r.x->>'registration_no')), btrim(r.x->>'make'), btrim(r.x->>'model'),
          btrim(r.x->>'vehicle_type'), btrim(r.x->>'fuel_type'),
          nullif(btrim(r.x->>'year'), '')::smallint, nullif(upper(btrim(r.x->>'vin')), ''),
          nullif(btrim(r.x->>'engine_no'), ''), nullif(btrim(r.x->>'tank_capacity_l'), '')::numeric,
          nullif(btrim(r.x->>'purchase_date'), '')::date, (r.x->>'current_odometer_km')::integer,
          nullif(btrim(r.x->>'notes'), ''), v_run_id);
      exception when others then
        v_errors := v_errors || jsonb_build_object('sheet', 'vehicles', 'row', r.rownum, 'column', null,
          'code', 'refused_by_database', 'detail', sqlerrm);
      end;
    end loop;

    for r in
      select fn_import_rownum(x, o) as rownum, x
      from jsonb_array_elements(v_prt) with ordinality t(x, o)
      where nullif(btrim(x->>'part_no'), '') is null
         or not exists (select 1 from parts p where lower(btrim(p.part_no)) = lower(btrim(x->>'part_no')))
    loop
      begin
        -- qty_in_stock on insert is the opening balance: fn_parts_opening_balance
        -- turns it into a ledger movement (0014).
        insert into parts (part_no, name, category, unit, unit_cost, supplier, min_stock, qty_in_stock, import_run_id)
        values (
          nullif(btrim(r.x->>'part_no'), ''), btrim(r.x->>'name'), (r.x->>'category')::maintenance_category,
          btrim(r.x->>'unit'), (r.x->>'unit_cost')::numeric, nullif(btrim(r.x->>'supplier'), ''),
          coalesce(nullif(btrim(r.x->>'min_stock'), '')::numeric, 0),
          coalesce(nullif(btrim(r.x->>'opening_stock'), '')::numeric, 0), v_run_id);
      exception when others then
        v_errors := v_errors || jsonb_build_object('sheet', 'parts', 'row', r.rownum, 'column', null,
          'code', 'refused_by_database', 'detail', sqlerrm);
      end;
    end loop;

    for r in
      select fn_import_rownum(x, o) as rownum, x, v.id as vehicle_id
      from jsonb_array_elements(v_doc) with ordinality t(x, o)
      join vehicles v on v.import_run_id = v_run_id and lower(btrim(v.registration_no)) = lower(btrim(x->>'registration_no'))
    loop
      begin
        insert into vehicle_documents (vehicle_id, doc_type, provider, reference_no, issue_date, expiry_date, notes, import_run_id)
        values (
          r.vehicle_id, (r.x->>'doc_type')::doc_type, nullif(btrim(r.x->>'provider'), ''),
          nullif(btrim(r.x->>'reference_no'), ''), nullif(btrim(r.x->>'issue_date'), '')::date,
          nullif(btrim(r.x->>'expiry_date'), '')::date, nullif(btrim(r.x->>'notes'), ''), v_run_id);
      exception when others then
        v_errors := v_errors || jsonb_build_object('sheet', 'documents', 'row', r.rownum, 'column', null,
          'code', 'refused_by_database', 'detail', sqlerrm);
      end;
    end loop;

    -- Oldest first per vehicle (FR-10). recalc_service_status reads the latest
    -- record by date, so the final schedule does not depend on this order
    -- either; the order just keeps intermediate states sensible.
    for r in
      select fn_import_rownum(x, o) as rownum, x, v.id as vehicle_id
      from jsonb_array_elements(v_mnt) with ordinality t(x, o)
      join vehicles v on v.import_run_id = v_run_id and lower(btrim(v.registration_no)) = lower(btrim(x->>'registration_no'))
      order by v.id, (x->>'date')::date, (x->>'odometer_km')::integer
    loop
      begin
        insert into maintenance_records (
          vehicle_id, record_type, category, service_type, date, odometer_km, problem, work_done, fault_codes,
          performed_by, garage_name, garage_location, labour_hours, labour_cost, parts_cost,
          downtime_start, downtime_end, notes, import_run_id)
        values (
          r.vehicle_id, (r.x->>'record_type')::maintenance_record_type, (r.x->>'category')::maintenance_category,
          fn_import_norm_service_type(r.x->>'service_type'), (r.x->>'date')::date, (r.x->>'odometer_km')::integer,
          nullif(btrim(r.x->>'problem'), ''), nullif(btrim(r.x->>'work_done'), ''), nullif(btrim(r.x->>'fault_codes'), ''),
          (r.x->>'performed_by')::performed_by, nullif(btrim(r.x->>'garage_name'), ''),
          nullif(btrim(r.x->>'garage_location'), ''), nullif(btrim(r.x->>'labour_hours'), '')::numeric,
          coalesce(nullif(btrim(r.x->>'labour_cost'), '')::numeric, 0),
          coalesce(nullif(btrim(r.x->>'parts_cost'), '')::numeric, 0),
          (nullif(btrim(r.x->>'downtime_start'), '')::date)::timestamp at time zone 'Europe/Rome',
          (nullif(btrim(r.x->>'downtime_end'), '')::date)::timestamp at time zone 'Europe/Rome',
          nullif(btrim(r.x->>'notes'), ''), v_run_id);
      exception when others then
        v_errors := v_errors || jsonb_build_object('sheet', 'maintenance', 'row', r.rownum, 'column', null,
          'code', 'refused_by_database', 'detail', sqlerrm);
      end;
    end loop;

    if p_dry_run or jsonb_array_length(v_errors) > 0 then
      raise exception using errcode = 'P0D01', message = 'import rolled back';
    end if;
  exception when sqlstate 'P0D01' then
    v_run_id := null;
  end;

  -- The setting is transaction-local, so it would outlive this call for the
  -- rest of the caller's transaction. Clear it so nothing after the import
  -- can stamp a row into the run.
  perform set_config('app.import_run_id', '', true);

  return jsonb_build_object(
    'ok', jsonb_array_length(v_errors) = 0,
    'dry_run', p_dry_run,
    'run_id', v_run_id,
    'errors', v_errors,
    'warnings', v_warnings,
    'counts', v_counts);
end;
$$;

comment on function fn_import(text, jsonb, boolean) is
  'Change 010 FR-7. The preview (p_dry_run = true) and the import are the same code path. Fleet Manager only; runs as the caller, so RLS applies.';

revoke execute on function fn_import(text, jsonb, boolean) from public, anon;
grant execute on function fn_import(text, jsonb, boolean) to authenticated;

-- ===========================================================================
-- 5. fn_undo_import (FR-11, design D5)
-- ===========================================================================
-- security definer: 0009 dropped the delete policies, and the ledger is
-- append-only under RLS. This is the one deliberate exception, and it can only
-- reach rows that fn_import stamped (the guard above) plus their own opening
-- balances and derived alerts and statuses.
create or replace function fn_undo_import(p_run_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_run      import_runs%rowtype;
  v_n        integer;
  v_counts   jsonb := '{}'::jsonb;
begin
  if not (auth_is_active() and auth_role() = 'owner') then
    raise exception 'not permitted' using errcode = '42501';
  end if;

  select * into v_run from import_runs where id = p_run_id for update;
  if not found then
    raise exception 'import run not found' using errcode = 'P0002';
  end if;
  if v_run.status <> 'imported' then
    raise exception 'this import has already been undone' using errcode = 'P0001', hint = 'already_undone';
  end if;

  -- Anything outside the run that depends on its rows blocks the undo.
  select count(*) into v_n from trips t join vehicles v on v.id = t.vehicle_id where v.import_run_id = p_run_id;
  if v_n > 0 then
    raise exception 'vehicles from this import have % trip(s)', v_n using errcode = 'P0001', hint = 'has_trips';
  end if;
  select count(*) into v_n from refuels f join vehicles v on v.id = f.vehicle_id where v.import_run_id = p_run_id;
  if v_n > 0 then
    raise exception 'vehicles from this import have % refuel(s)', v_n using errcode = 'P0001', hint = 'has_refuels';
  end if;
  select count(*) into v_n from issues i join vehicles v on v.id = i.vehicle_id where v.import_run_id = p_run_id;
  if v_n > 0 then
    raise exception 'vehicles from this import have % issue(s)', v_n using errcode = 'P0001', hint = 'has_issues';
  end if;
  select count(*) into v_n from maintenance_records m join vehicles v on v.id = m.vehicle_id
  where v.import_run_id = p_run_id and m.import_run_id is distinct from p_run_id;
  if v_n > 0 then
    raise exception 'vehicles from this import have % maintenance record(s) added later', v_n
      using errcode = 'P0001', hint = 'has_later_maintenance';
  end if;
  select count(*) into v_n from maintenance_parts mp join parts p on p.id = mp.part_id where p.import_run_id = p_run_id;
  if v_n > 0 then
    raise exception 'parts from this import were used on % maintenance line(s)', v_n
      using errcode = 'P0001', hint = 'parts_used';
  end if;
  select count(*) into v_n from stock_movements s join parts p on p.id = s.part_id
  where p.import_run_id = p_run_id and s.source <> 'opening_balance';
  if v_n > 0 then
    raise exception 'parts from this import have % later stock movement(s)', v_n
      using errcode = 'P0001', hint = 'parts_moved';
  end if;

  delete from alerts a
  where a.vehicle_id in (select id from vehicles where import_run_id = p_run_id)
     or (a.source_table = 'parts' and a.source_id in (select id from parts where import_run_id = p_run_id));
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('alerts', v_n);

  delete from service_status where vehicle_id in (select id from vehicles where import_run_id = p_run_id);
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('service_status', v_n);

  delete from maintenance_records where import_run_id = p_run_id;
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('maintenance', v_n);

  delete from vehicle_documents where import_run_id = p_run_id;
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('documents', v_n);

  -- Recomputing status for the deleted records re-created rows for these
  -- vehicles; clear them again before the vehicles go.
  delete from service_status where vehicle_id in (select id from vehicles where import_run_id = p_run_id);
  delete from alerts where vehicle_id in (select id from vehicles where import_run_id = p_run_id);

  delete from stock_movements s using parts p
  where p.id = s.part_id and p.import_run_id = p_run_id and s.source = 'opening_balance';
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('stock_movements', v_n);

  delete from alerts a
  where a.source_table = 'parts' and a.source_id in (select id from parts where import_run_id = p_run_id);

  delete from parts where import_run_id = p_run_id;
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('parts', v_n);

  delete from vehicles where import_run_id = p_run_id;
  get diagnostics v_n = row_count;
  v_counts := v_counts || jsonb_build_object('vehicles', v_n);

  update import_runs
  set status = 'undone', undone_at = now(), undone_by = auth.uid()
  where id = p_run_id;

  return v_counts;
end;
$$;

comment on function fn_undo_import(uuid) is
  'Change 010 FR-11. Owner only. Removes exactly one run''s rows and what was derived from them, or refuses if anything outside the run depends on them.';

revoke execute on function fn_undo_import(uuid) from public, anon;
grant execute on function fn_undo_import(uuid) to authenticated;
