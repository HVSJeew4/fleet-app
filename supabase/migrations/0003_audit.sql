-- 0003_audit.sql
-- Change 001-foundation-auth-shell / T3
-- Spec FR-24, FR-25. BRD FR-USR-03: "Each record stores who created and last
-- changed it, and when".

-- ---------------------------------------------------------------------------
-- set_audit_fields
-- ---------------------------------------------------------------------------
-- Fills created_by/created_at on insert and updated_by/updated_at on update.
-- created_* are immutable once set: an update may not rewrite who created a row.
--
-- auth.uid() is null for the service role and for pg_cron, which is why
-- created_by is nullable. Seed data and nightly jobs legitimately have no actor.
create or replace function set_audit_fields()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := coalesce(new.created_at, now());
    new.created_by := coalesce(new.created_by, auth.uid());
    new.updated_at := new.created_at;
    new.updated_by := new.created_by;
  elsif tg_op = 'UPDATE' then
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_at := now();
    new.updated_by := coalesce(auth.uid(), old.updated_by);
  end if;
  return new;
end;
$$;

comment on function set_audit_fields() is
  'Spec FR-25. created_* are immutable after insert.';

-- settings has updated_* but no created_*, so it needs its own shape.
create or replace function set_settings_audit_fields()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- fn_write_audit
-- ---------------------------------------------------------------------------
-- Spec FR-24. Records insert, update and delete on the six tables that carry
-- cost or responsibility. ARCHITECTURE 5.1 calls audit_log "written by a trigger
-- on key tables" -- these are those tables.
--
-- An update that changes nothing is not recorded: it is noise, and the BRD wants
-- a history a person can read during a cost dispute.
create or replace function fn_write_audit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_row_id uuid;
begin
  if tg_op = 'DELETE' then
    v_row_id := (to_jsonb(old) ->> 'id')::uuid;
    insert into audit_log (table_name, row_id, action, changed_by, old_data, new_data)
    values (tg_table_name, v_row_id, 'delete', auth.uid(), to_jsonb(old), null);
    return old;
  end if;

  v_row_id := (to_jsonb(new) ->> 'id')::uuid;

  if tg_op = 'INSERT' then
    insert into audit_log (table_name, row_id, action, changed_by, old_data, new_data)
    values (tg_table_name, v_row_id, 'insert', auth.uid(), null, to_jsonb(new));
    return new;
  end if;

  -- UPDATE: skip no-op writes.
  if to_jsonb(old) - 'updated_at' - 'updated_by' = to_jsonb(new) - 'updated_at' - 'updated_by' then
    return new;
  end if;

  insert into audit_log (table_name, row_id, action, changed_by, old_data, new_data)
  values (tg_table_name, v_row_id, 'update', auth.uid(), to_jsonb(old), to_jsonb(new));
  return new;
end;
$$;

comment on function fn_write_audit() is
  'Spec FR-24. security definer so a user whose RLS policies deny reading audit_log still generates entries.';

-- ---------------------------------------------------------------------------
-- Attach set_audit_fields to every table that has the columns
-- ---------------------------------------------------------------------------
create trigger profiles_audit_fields
  before insert or update on profiles
  for each row execute function set_audit_fields();

create trigger vehicles_audit_fields
  before insert or update on vehicles
  for each row execute function set_audit_fields();

create trigger vehicle_documents_audit_fields
  before insert or update on vehicle_documents
  for each row execute function set_audit_fields();

create trigger parts_audit_fields
  before insert or update on parts
  for each row execute function set_audit_fields();

create trigger trips_audit_fields
  before insert or update on trips
  for each row execute function set_audit_fields();

create trigger trip_checks_audit_fields
  before insert or update on trip_checks
  for each row execute function set_audit_fields();

create trigger refuels_audit_fields
  before insert or update on refuels
  for each row execute function set_audit_fields();

create trigger issues_audit_fields
  before insert or update on issues
  for each row execute function set_audit_fields();

create trigger maintenance_records_audit_fields
  before insert or update on maintenance_records
  for each row execute function set_audit_fields();

create trigger maintenance_parts_audit_fields
  before insert or update on maintenance_parts
  for each row execute function set_audit_fields();

create trigger stock_movements_audit_fields
  before insert or update on stock_movements
  for each row execute function set_audit_fields();

create trigger service_rules_audit_fields
  before insert or update on service_rules
  for each row execute function set_audit_fields();

create trigger service_status_audit_fields
  before insert or update on service_status
  for each row execute function set_audit_fields();

create trigger alerts_audit_fields
  before insert or update on alerts
  for each row execute function set_audit_fields();

create trigger settings_audit_fields
  before insert or update on settings
  for each row execute function set_settings_audit_fields();

-- ---------------------------------------------------------------------------
-- Attach fn_write_audit to the six key tables (spec FR-24)
-- ---------------------------------------------------------------------------
create trigger profiles_audit
  after insert or update or delete on profiles
  for each row execute function fn_write_audit();

create trigger vehicles_audit
  after insert or update or delete on vehicles
  for each row execute function fn_write_audit();

create trigger maintenance_records_audit
  after insert or update or delete on maintenance_records
  for each row execute function fn_write_audit();

create trigger issues_audit
  after insert or update or delete on issues
  for each row execute function fn_write_audit();

create trigger trips_audit
  after insert or update or delete on trips
  for each row execute function fn_write_audit();

create trigger parts_audit
  after insert or update or delete on parts
  for each row execute function fn_write_audit();
