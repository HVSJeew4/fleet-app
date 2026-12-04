-- 0008_fix_alert_level_casts.sql
-- Change 001-foundation-auth-shell, defect found during verification.
--
-- BUG: fn_alert_on_issue and fn_deduct_stock both choose an alert level with a
-- CASE expression:
--
--     case when new.severity = 'vehicle_stopped' then 'overdue' else 'due' end
--
-- A CASE over bare string literals is typed `text`, not `alert_level`. The call
-- then resolves as
--
--     fn_raise_alert(unknown, uuid, unknown, uuid, text, text, text)
--
-- which matches no function, and Postgres raises 42883 "function does not
-- exist". A bare literal passed straight to a parameter is `unknown` and gets
-- coerced; wrap it in a CASE and it is `text`, which does not.
--
-- The functions were created without error because PL/pgSQL does not resolve
-- the bodies of called functions at CREATE time. It fails at RUN time, which
-- is why the migrations applied cleanly and the first issue insert blew up.
--
-- FIX: cast the CASE result explicitly.
--
-- Not an edit to 0004_functions.sql: that migration is applied, and
-- CLAUDE.md rule 1 is "Never edit applied migrations."

-- ---------------------------------------------------------------------------
-- FR-21 / BRD FR-BRK-04 -- major and vehicle-stopped issues alert immediately
-- ---------------------------------------------------------------------------
create or replace function fn_alert_on_issue()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  if new.status = 'resolved' then
    perform fn_clear_alerts_for_source('issue_reported', 'issues', new.id);
    return new;
  end if;

  if new.severity in ('major', 'vehicle_stopped') then
    perform fn_raise_alert(
      'issue_reported',
      new.vehicle_id,
      'issues',
      new.id,
      -- Explicit cast: a CASE over literals is text, and text does not coerce
      -- to an enum during function resolution.
      (case when new.severity = 'vehicle_stopped' then 'overdue' else 'due' end)::alert_level,
      case when new.severity = 'vehicle_stopped'
           then 'Vehicle stopped' else 'Major issue reported' end,
      new.description
    );
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- FR-19 / BRD FR-PRT-04 -- stock deduction and the low-stock alert
-- ---------------------------------------------------------------------------
create or replace function fn_deduct_stock()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_part parts%rowtype;
begin
  insert into stock_movements (
    part_id, movement_type, quantity, unit_cost, reason, maintenance_record_id
  )
  values (
    new.part_id, 'out', new.quantity, new.unit_cost,
    'Used in maintenance record', new.maintenance_record_id
  );

  update parts
  set qty_in_stock = qty_in_stock - new.quantity
  where id = new.part_id
  returning * into v_part;

  if v_part.qty_in_stock < v_part.min_stock then
    perform fn_raise_alert(
      'low_stock',
      null,
      'parts',
      v_part.id,
      -- Same cast as above.
      (case when v_part.qty_in_stock <= 0 then 'overdue' else 'due' end)::alert_level,
      format('Low stock: %s', v_part.name),
      format('%s in stock, minimum %s.', v_part.qty_in_stock, v_part.min_stock)
    );
  end if;

  return new;
end;
$$;

comment on function fn_deduct_stock() is
  'Spec FR-19 / EC-07. Stock may go negative: the repair is the record of truth, not the inventory count.';
