-- 0014_stock_ledger.sql
-- Change 003-parts-stock-ledger / T1. Decisions D1-D4, spec FR-5 … FR-14.
--
-- After this migration, parts.qty_in_stock changes only through an insert into
-- stock_movements, so stock always equals the sum of its movements.
--
-- Order matters, and is the reason no live stock figure moves:
--   1. columns, enum, sign function
--   2. backfill the source of existing rows (abort on legacy `adjust`, EC-7)
--   3. reconcile: one opening movement per part whose stock differs from its
--      movement sum -- inserted BEFORE the apply trigger exists, so it records
--      the existing figure instead of changing it
--   4. the apply trigger, the guard, the single low-stock evaluator
--   5. fn_stocktake, v_part_usage
--
-- Reversibility: everything here can be dropped, and the old functions from
-- 0004/0008 recreated. The opening-balance rows stay, and are true. The enum
-- values added by 0013 cannot be dropped (one-way, stated there).

-- ---------------------------------------------------------------------------
-- 1. Source of a movement, and the one place a type's sign is defined
-- ---------------------------------------------------------------------------
create type movement_source as enum (
  'opening_balance',
  'stock_in',
  'stocktake',
  'maintenance',
  'reversal',   -- written by change 004 (maintenance line edit/delete)
  'import'      -- written by change 007
);

alter table stock_movements
  add column source    movement_source,
  add column source_id uuid,
  add column supplier  text;

comment on column stock_movements.source_id is
  'The row that caused the movement (e.g. a maintenance record). Deliberately no foreign key: deleting the cause must never remove a ledger entry.';

create or replace function movement_sign(p_type movement_type)
returns integer
language sql
immutable
set search_path = public, pg_catalog
as $$
  select case p_type
    when 'in'         then  1
    when 'adjust_in'  then  1
    when 'out'        then -1
    when 'adjust_out' then -1
  end;  -- legacy 'adjust' has no direction: null, and new rows may not use it
$$;

comment on function movement_sign(movement_type) is
  'Spec FR-11. The only definition of a movement type''s direction. Triggers, views and tests all call this.';

-- ---------------------------------------------------------------------------
-- 2. Backfill sources
-- ---------------------------------------------------------------------------
do $$
declare
  v_legacy integer;
begin
  select count(*) into v_legacy from stock_movements where movement_type = 'adjust';
  if v_legacy > 0 then
    raise exception
      '0014: % legacy adjust movement(s) have no direction. Classify them by hand before applying (spec EC-7).',
      v_legacy;
  end if;
end;
$$;

update stock_movements
set source = 'maintenance', source_id = maintenance_record_id
where movement_type = 'out';

update stock_movements
set source = 'stock_in'
where movement_type = 'in';

alter table stock_movements
  alter column source set not null,
  add constraint stock_movements_no_legacy_adjust check (movement_type <> 'adjust');

create index stock_movements_source_idx on stock_movements (source, source_id);

-- ---------------------------------------------------------------------------
-- 3. Reconcile (design D3) -- before the apply trigger, so no figure moves
-- ---------------------------------------------------------------------------
insert into stock_movements (part_id, movement_type, quantity, source, reason)
select
  t.id,
  case when t.diff > 0 then 'adjust_in' else 'adjust_out' end::movement_type,
  abs(t.diff),
  'opening_balance',
  'Opening balance recorded by migration 0014'
from (
  select p.id,
         p.qty_in_stock - coalesce(sum(movement_sign(m.movement_type) * m.quantity), 0) as diff
  from parts p
  left join stock_movements m on m.part_id = p.id
  group by p.id
) t
where t.diff <> 0;

-- ---------------------------------------------------------------------------
-- 4a. The single low-stock evaluator (FR-12, design K2)
-- ---------------------------------------------------------------------------
create or replace function fn_sync_low_stock_alert(p_part_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_part parts%rowtype;
begin
  select * into v_part from parts where id = p_part_id;
  if not found then
    return;
  end if;

  if v_part.qty_in_stock < v_part.min_stock then
    perform fn_raise_alert(
      'low_stock',
      null,
      'parts',
      v_part.id,
      (case when v_part.qty_in_stock <= 0 then 'overdue' else 'due' end)::alert_level,
      format('Low stock: %s', v_part.name),
      format('%s in stock, minimum %s.', v_part.qty_in_stock, v_part.min_stock)
    );
  else
    perform fn_clear_alerts_for_source('low_stock', 'parts', v_part.id);
  end if;
end;
$$;

comment on function fn_sync_low_stock_alert(uuid) is
  'Spec FR-12. The only code that raises or clears a low_stock alert. Called after every movement and after every min_stock change.';

revoke execute on function fn_sync_low_stock_alert(uuid) from public, anon, authenticated;

-- The old clearer is replaced by the evaluator above.
drop trigger if exists parts_clear_low_stock on parts;
drop function if exists fn_clear_low_stock();

create or replace function fn_after_min_stock_change()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  perform fn_sync_low_stock_alert(new.id);
  return new;
end;
$$;

create trigger parts_min_stock_alert
  after update of min_stock on parts
  for each row
  when (new.min_stock is distinct from old.min_stock)
  execute function fn_after_min_stock_change();

-- ---------------------------------------------------------------------------
-- 4b. Apply a movement to stock (FR-9, design D1)
-- ---------------------------------------------------------------------------
-- `app.ledger_write` is a transaction-local flag set only here and in
-- fn_parts_opening_balance. PostgREST exposes only `public`, so a client cannot
-- call set_config; the flag is an internal handshake with the guard below, not
-- a security boundary. RLS on stock_movements is the boundary.
create or replace function fn_apply_stock_movement()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  perform set_config('app.ledger_write', 'on', true);

  update parts
  set qty_in_stock = qty_in_stock + movement_sign(new.movement_type) * new.quantity
  where id = new.part_id;

  perform set_config('app.ledger_write', 'off', true);

  perform fn_sync_low_stock_alert(new.part_id);
  return new;
end;
$$;

create trigger stock_movements_apply
  after insert on stock_movements
  for each row execute function fn_apply_stock_movement();

-- ---------------------------------------------------------------------------
-- 4c. Guard: no direct writes to qty_in_stock (FR-9)
-- ---------------------------------------------------------------------------
create or replace function fn_guard_qty_in_stock()
returns trigger
language plpgsql
set search_path = public, pg_catalog
as $$
begin
  if new.qty_in_stock is distinct from old.qty_in_stock
     and coalesce(current_setting('app.ledger_write', true), 'off') <> 'on' then
    raise exception 'qty_in_stock changes only through stock_movements'
      using errcode = 'P0001', hint = 'ledger_only';
  end if;
  return new;
end;
$$;

create trigger parts_guard_qty_in_stock
  before update of qty_in_stock on parts
  for each row execute function fn_guard_qty_in_stock();

-- ---------------------------------------------------------------------------
-- 4d. A part inserted with stock gets an opening movement (FR-2, FR-9, K1)
-- ---------------------------------------------------------------------------
-- Zero the figure under the ledger flag, then record the opening movement,
-- which puts it back through the normal path. The seed, the test helpers and
-- change 007's import can keep inserting parts with a quantity.
create or replace function fn_parts_opening_balance()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  if new.qty_in_stock <> 0 then
    perform set_config('app.ledger_write', 'on', true);
    update parts set qty_in_stock = 0 where id = new.id;
    perform set_config('app.ledger_write', 'off', true);

    insert into stock_movements (part_id, movement_type, quantity, source, reason)
    values (
      new.id,
      (case when new.qty_in_stock > 0 then 'adjust_in' else 'adjust_out' end)::movement_type,
      abs(new.qty_in_stock),
      'opening_balance',
      'Opening stock'
    );
  else
    perform fn_sync_low_stock_alert(new.id);
  end if;
  return new;
end;
$$;

create trigger parts_opening_balance
  after insert on parts
  for each row execute function fn_parts_opening_balance();

-- ---------------------------------------------------------------------------
-- 4e. Maintenance usage: insert the movement only (FR-8)
-- ---------------------------------------------------------------------------
-- Same trigger (maintenance_parts_deduct_stock), same callers. Stock and the
-- alert now follow from the movement, through fn_apply_stock_movement.
create or replace function fn_deduct_stock()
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
    new.part_id, 'out', new.quantity, new.unit_cost, 'Used in maintenance record',
    new.maintenance_record_id, 'maintenance', new.maintenance_record_id
  );
  return new;
end;
$$;

comment on function fn_deduct_stock() is
  'Spec FR-8 (003). Inserts the out movement; fn_apply_stock_movement applies it. Stock may still go negative (001 EC-07).';

-- ---------------------------------------------------------------------------
-- 5a. Stocktake (FR-6, FR-7, design D4)
-- ---------------------------------------------------------------------------
create or replace function fn_stocktake(
  p_part_id  uuid,
  p_counted  numeric,
  p_expected numeric,
  p_reason   text
)
returns numeric
language plpgsql
security invoker
set search_path = public, pg_catalog
as $$
declare
  v_current numeric;
  v_delta   numeric;
begin
  -- Checked here as well as in the action, so a direct PostgREST call gets
  -- exactly what the action would give (design K5).
  if not (auth_is_active() and auth_role() in ('fleet_manager', 'editor')) then
    raise exception 'not permitted' using errcode = '42501';
  end if;

  if p_counted is null or p_counted < 0 then
    raise exception 'counted quantity must be zero or more' using errcode = '22023';
  end if;

  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'a reason is required' using errcode = '22023';
  end if;

  select qty_in_stock into v_current
  from parts
  where id = p_part_id
  for update;

  if not found then
    raise exception 'part not found' using errcode = 'P0002';
  end if;

  if v_current is distinct from p_expected then
    raise exception 'stock changed since the count was started'
      using errcode = 'P0001', hint = 'stock_changed';
  end if;

  v_delta := p_counted - v_current;

  if v_delta = 0 then
    return 0;  -- count matches: nothing recorded (FR-6)
  end if;

  insert into stock_movements (part_id, movement_type, quantity, source, reason)
  values (
    p_part_id,
    (case when v_delta > 0 then 'adjust_in' else 'adjust_out' end)::movement_type,
    abs(v_delta),
    'stocktake',
    btrim(p_reason)
  );

  return v_delta;
end;
$$;

comment on function fn_stocktake(uuid, numeric, numeric, text) is
  'Spec FR-6, FR-7. Locks the part, refuses if stock moved since the count began (hint stock_changed), writes nothing when the count matches.';

revoke execute on function fn_stocktake(uuid, numeric, numeric, text) from public, anon;
grant  execute on function fn_stocktake(uuid, numeric, numeric, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5b. Usage history per part (FR-14, BRD FR-PRT-05)
-- ---------------------------------------------------------------------------
create view v_part_usage
with (security_invoker = on) as
select
  mp.id,
  mp.part_id,
  mr.vehicle_id,
  v.registration_no,
  mr.id                                 as maintenance_record_id,
  mr.date,
  mp.quantity,
  mp.unit_cost,
  round(mp.quantity * mp.unit_cost, 2)  as line_total,
  mp.created_at
from maintenance_parts mp
join maintenance_records mr on mr.id = mp.maintenance_record_id
join vehicles v             on v.id  = mr.vehicle_id;

comment on view v_part_usage is
  'Spec FR-14 / BRD FR-PRT-05. Which vehicles used a part, when and at what cost. line_total computed here, not in a component.';
