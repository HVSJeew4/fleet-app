-- 0004_functions.sql
-- Change 001-foundation-auth-shell / T4
-- Spec FR-15..FR-23. The rules from ARCHITECTURE.md 7.
--
-- These functions are the authority. lib/domain/*.ts mirrors the arithmetic for
-- display and for fast unit tests, but never enforces it (design decision 3).
--
-- Triggers that bind these to tables live in 0005_triggers.sql.

-- ===========================================================================
-- Settings helpers
-- ===========================================================================
-- Thresholds are rows, not constants, so the client can change them without a
-- migration (BRD FR-ALR-04: "Thresholds are configurable").

create or replace function fn_setting_int(p_key text, p_default integer)
returns integer
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
declare
  v_raw jsonb;
begin
  select value into v_raw from settings where key = p_key;
  if v_raw is null then
    return p_default;
  end if;
  -- A malformed setting falls back to the default rather than breaking every
  -- alert in the system (spec T9: "falls back safely on a malformed value").
  begin
    return (v_raw #>> '{}')::integer;
  exception when others then
    return p_default;
  end;
end;
$$;

comment on function fn_setting_int(text, integer) is
  'Reads an integer setting, falling back to the supplied default when absent or malformed.';

-- ===========================================================================
-- Alert plumbing
-- ===========================================================================
-- One open alert per source (spec FR-13, EC-08). Raising an alert that already
-- exists upgrades it in place. An escalation un-acknowledges it, so an
-- acknowledged "upcoming" cannot hide an "overdue" (spec EC-09).

create or replace function fn_alert_level_rank(p_level alert_level)
returns integer
language sql
immutable
as $$
  select case p_level
    when 'ok'       then 0
    when 'upcoming' then 1
    when 'due'      then 2
    when 'overdue'  then 3
    when 'expired'  then 3
  end;
$$;

create or replace function fn_raise_alert(
  p_alert_type   alert_type,
  p_vehicle_id   uuid,
  p_source_table text,
  p_source_id    uuid,
  p_level        alert_level,
  p_title        text,
  p_message      text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_existing alerts%rowtype;
  v_id       uuid;
begin
  -- 'ok' is the absence of a problem, not an alert.
  if p_level = 'ok' then
    perform fn_clear_alerts_for_source(p_alert_type, p_source_table, p_source_id);
    return null;
  end if;

  select * into v_existing
  from alerts
  where alert_type   = p_alert_type
    and source_table = p_source_table
    and source_id is not distinct from p_source_id
    and cleared_at is null;

  if not found then
    insert into alerts (alert_type, vehicle_id, source_table, source_id, level, title, message)
    values (p_alert_type, p_vehicle_id, p_source_table, p_source_id, p_level, p_title, p_message)
    returning id into v_id;
    return v_id;
  end if;

  -- Spec EC-08: upgrade in place, never insert a second row.
  update alerts
  set level   = p_level,
      title   = p_title,
      message = p_message,
      -- Spec EC-09: escalation re-raises an acknowledged alert.
      acknowledged_by = case
        when fn_alert_level_rank(p_level) > fn_alert_level_rank(v_existing.level)
        then null else v_existing.acknowledged_by end,
      acknowledged_at = case
        when fn_alert_level_rank(p_level) > fn_alert_level_rank(v_existing.level)
        then null else v_existing.acknowledged_at end
  where id = v_existing.id;

  return v_existing.id;
end;
$$;

comment on function fn_raise_alert is
  'Spec FR-23, EC-08, EC-09. Idempotent per source: upgrades an open alert rather than duplicating it.';

-- Spec FR-23: "Alerts clear when their source is fixed".
create or replace function fn_clear_alerts_for_source(
  p_alert_type   alert_type,
  p_source_table text,
  p_source_id    uuid
)
returns void
language sql
security definer
set search_path = public, pg_catalog
as $$
  update alerts
  set cleared_at = now()
  where alert_type   = p_alert_type
    and source_table = p_source_table
    and source_id is not distinct from p_source_id
    and cleared_at is null;
$$;

-- ===========================================================================
-- FR-18  fn_alert_level
-- ===========================================================================
-- Maps a due point to a level. Thresholds come from settings (FR-18).
-- Defaults: upcoming within 2,000 km or 30 days (ARCHITECTURE 7).
--
-- A null due point in a dimension means that dimension does not schedule
-- anything (spec EC-04); it contributes 'ok' and the other dimension decides.
-- The worse of the two levels wins, because "whichever comes first".

create or replace function fn_alert_level(
  p_next_due_km      integer,
  p_next_due_date    date,
  p_current_km       integer,
  p_today            date default current_date
)
returns alert_level
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
declare
  v_km_threshold   integer := fn_setting_int('alert.upcoming_km', 2000);
  v_days_threshold integer := fn_setting_int('alert.upcoming_days', 30);
  v_by_km          alert_level := 'ok';
  v_by_date        alert_level := 'ok';
begin
  if p_next_due_km is not null and p_current_km is not null then
    if p_current_km > p_next_due_km then
      v_by_km := 'overdue';
    elsif p_current_km = p_next_due_km then
      v_by_km := 'due';
    elsif p_current_km >= p_next_due_km - v_km_threshold then
      v_by_km := 'upcoming';
    end if;
  end if;

  if p_next_due_date is not null then
    if p_today > p_next_due_date then
      v_by_date := 'overdue';
    elsif p_today = p_next_due_date then
      v_by_date := 'due';
    elsif p_today >= p_next_due_date - v_days_threshold then
      v_by_date := 'upcoming';
    end if;
  end if;

  if fn_alert_level_rank(v_by_km) >= fn_alert_level_rank(v_by_date) then
    return v_by_km;
  end if;
  return v_by_date;
end;
$$;

comment on function fn_alert_level is
  'Spec FR-18. Thresholds read from settings. The worse of the km and date dimensions wins ("whichever comes first").';

-- Document expiry uses 'expired' where a service uses 'overdue' (BRD FR-ALR-05).
create or replace function fn_document_level(
  p_expiry_date date,
  p_today       date default current_date
)
returns alert_level
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
declare
  v_days integer := fn_setting_int('alert.document_upcoming_days', 30);
begin
  -- Spec EC-05: no expiry recorded never alerts, and is not 'ok'.
  if p_expiry_date is null then
    return null;
  end if;
  if p_today > p_expiry_date then
    return 'expired';
  elsif p_today = p_expiry_date then
    return 'due';
  elsif p_today >= p_expiry_date - v_days then
    return 'upcoming';
  end if;
  return 'ok';
end;
$$;

-- ===========================================================================
-- FR-15  fn_guard_odometer
-- ===========================================================================
-- ARCHITECTURE 7: "if a reading is lower than the vehicle's last reading, save
-- it but raise a data-quality alert". The write is never rejected -- a driver on
-- a motorway who mistypes must not lose the submission (BRD 11, design decision 4).

create or replace function fn_guard_odometer()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_vehicle_id uuid;
  v_reading    integer;
  v_current    integer;
begin
  if tg_table_name = 'trips' then
    v_vehicle_id := new.vehicle_id;
    v_reading    := coalesce(new.end_odometer_km, new.start_odometer_km);
  else -- refuels
    v_vehicle_id := new.vehicle_id;
    v_reading    := new.odometer_km;
  end if;

  select current_odometer_km into v_current from vehicles where id = v_vehicle_id;

  if v_current is not null and v_reading is not null and v_reading < v_current then
    perform fn_raise_alert(
      'data_quality',
      v_vehicle_id,
      tg_table_name,
      new.id,
      'due',
      'Odometer reading lower than last recorded',
      format(
        'Reading %s km is below the vehicle''s recorded %s km. Saved for the Fleet Manager to check.',
        v_reading, v_current
      )
    );
  end if;

  return new;
end;
$$;

comment on function fn_guard_odometer() is
  'Spec FR-15 / EC-01. Flags, never rejects: losing a trip log is worse than storing a flagged one.';

-- ===========================================================================
-- FR-16  fn_update_current_odometer
-- ===========================================================================
-- "On trip close, set vehicles.current_odometer_km to the higher of the stored
-- and new values" (ARCHITECTURE 7). Never decreases, which is what makes the
-- backwards-reading case safe to store.

create or replace function fn_update_current_odometer()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  update vehicles
  set current_odometer_km = greatest(current_odometer_km, new.end_odometer_km)
  where id = new.vehicle_id
    and new.end_odometer_km is not null;

  return new;
end;
$$;

-- ===========================================================================
-- FR-17  recalc_service_status
-- ===========================================================================
-- "Next due = last done + interval, by km and by months, whichever comes first"
-- (ARCHITECTURE 7). Runs after a trip closes or a service is logged.
--
-- Rule resolution (spec EC-06): a vehicle-level rule overrides a type-level rule
-- with the same service_type. distinct on does that selection in one pass.
--
-- Baseline when never serviced (spec EC-03): fall back to the vehicle's
-- purchase_date and odometer 0. With no purchase_date either, the rule reports
-- 'ok' with no baseline rather than inventing one.

create or replace function recalc_service_status(p_vehicle_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_vehicle   vehicles%rowtype;
  v_rule      record;
  v_last_date date;
  v_last_km   integer;
  v_due_date  date;
  v_due_km    integer;
  v_level     alert_level;
  v_status_id uuid;
begin
  select * into v_vehicle from vehicles where id = p_vehicle_id;
  if not found then
    return;
  end if;

  for v_rule in
    select distinct on (service_type) *
    from service_rules
    where is_active
      and (vehicle_id = p_vehicle_id or vehicle_type = v_vehicle.vehicle_type)
    -- Spec EC-06: vehicle-level first, so distinct on keeps it.
    order by service_type, (vehicle_id is not null) desc
  loop
    -- Last completed service of this type for this vehicle.
    select date, odometer_km into v_last_date, v_last_km
    from maintenance_records
    where vehicle_id  = p_vehicle_id
      and record_type = 'service'
      and service_type is not distinct from v_rule.service_type
    order by date desc, odometer_km desc
    limit 1;

    -- Spec EC-03: never serviced -> fall back to the purchase baseline.
    if v_last_date is null then
      v_last_date := v_vehicle.purchase_date;
      v_last_km   := 0;
    end if;

    -- Spec EC-04: evaluate only the dimensions the rule populates.
    v_due_km   := case when v_rule.interval_km is not null and v_last_km is not null
                       then v_last_km + v_rule.interval_km end;
    v_due_date := case when v_rule.interval_months is not null and v_last_date is not null
                       then v_last_date + make_interval(months => v_rule.interval_months) end;

    if v_due_km is null and v_due_date is null then
      -- No baseline at all (spec EC-03, no purchase_date).
      v_level := 'ok';
    else
      v_level := fn_alert_level(v_due_km, v_due_date, v_vehicle.current_odometer_km);
    end if;

    insert into service_status (
      vehicle_id, service_rule_id, last_done_date, last_done_km,
      next_due_date, next_due_km, level
    )
    values (
      p_vehicle_id, v_rule.id, v_last_date, v_last_km,
      v_due_date, v_due_km, v_level
    )
    on conflict (vehicle_id, service_rule_id) do update
    set last_done_date = excluded.last_done_date,
        last_done_km   = excluded.last_done_km,
        next_due_date  = excluded.next_due_date,
        next_due_km    = excluded.next_due_km,
        level          = excluded.level
    returning id into v_status_id;

    -- Spec FR-23: logging the service clears the alert, because fn_raise_alert
    -- clears on 'ok'.
    perform fn_raise_alert(
      'service_due',
      p_vehicle_id,
      'service_status',
      v_status_id,
      v_level,
      format('%s %s', v_rule.service_type, v_level),
      format('%s due at %s km or %s.',
             v_rule.service_type,
             coalesce(v_due_km::text, 'n/a'),
             coalesce(v_due_date::text, 'n/a'))
    );

    v_last_date := null;
    v_last_km   := null;
  end loop;
end;
$$;

comment on function recalc_service_status(uuid) is
  'Spec FR-17. Vehicle-level rules override type-level (EC-06); never-serviced falls back to purchase date (EC-03).';

-- Trigger wrappers: one per calling table, because a trigger function takes no
-- arguments and the vehicle id sits in a different column on each.
create or replace function fn_recalc_after_trip_close()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  perform recalc_service_status(new.vehicle_id);
  return new;
end;
$$;

create or replace function fn_recalc_after_maintenance()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  -- BRD FR-MNT-04: "Saving a service record resets the related service schedule".
  perform recalc_service_status(coalesce(new.vehicle_id, old.vehicle_id));
  return new;
end;
$$;

-- ===========================================================================
-- FR-19  fn_deduct_stock
-- ===========================================================================
-- "Trigger on maintenance_parts insert creates an out stock movement and
-- reduces qty_in_stock; low stock raises an alert" (ARCHITECTURE 7).
--
-- Stock may go negative (spec EC-07): the repair physically happened, and
-- refusing the record to protect an inventory count would lose repair history,
-- which is the system's whole purpose.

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

  -- BRD FR-PRT-04: in-app Low Stock alert below the minimum.
  if v_part.qty_in_stock < v_part.min_stock then
    perform fn_raise_alert(
      'low_stock',
      null,
      'parts',
      v_part.id,
      case when v_part.qty_in_stock <= 0 then 'overdue' else 'due' end,
      format('Low stock: %s', v_part.name),
      format('%s in stock, minimum %s.', v_part.qty_in_stock, v_part.min_stock)
    );
  end if;

  return new;
end;
$$;

comment on function fn_deduct_stock() is
  'Spec FR-19 / EC-07. Stock may go negative: the repair is the record of truth, not the inventory count.';

-- Spec FR-23: restocking above the minimum clears the alert.
create or replace function fn_clear_low_stock()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  if new.qty_in_stock >= new.min_stock then
    perform fn_clear_alerts_for_source('low_stock', 'parts', new.id);
  end if;
  return new;
end;
$$;

-- ===========================================================================
-- FR-20  fn_resolve_issue_on_repair
-- ===========================================================================
-- "Saving a maintenance record with issue_id sets that issue to resolved"
-- (ARCHITECTURE 7). BRD FR-BRK-06 is the user-facing version: the Fleet Manager
-- turns an issue into a maintenance record and the history stays linked.

create or replace function fn_resolve_issue_on_repair()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  if new.issue_id is not null then
    update issues
    set status = 'resolved'
    where id = new.issue_id
      and status <> 'resolved';
  end if;
  return new;
end;
$$;

-- ===========================================================================
-- FR-21  fn_sync_vehicle_status
-- ===========================================================================
-- "Major or vehicle-stopped issue sets status to broken_down; an open trip sets
-- on_trip; resolving returns it to on_trip or active" (ARCHITECTURE 7).
--
-- Derived from current facts rather than from the transition that fired it, so
-- the status is correct whichever order events arrive in.

create or replace function fn_sync_vehicle_status()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_vehicle_id uuid := coalesce(
    case when tg_op = 'DELETE' then old.vehicle_id else new.vehicle_id end,
    null
  );
  v_has_blocking_issue boolean;
  v_has_open_trip      boolean;
  v_current            vehicle_status;
begin
  if v_vehicle_id is null then
    return coalesce(new, old);
  end if;

  select status into v_current from vehicles where id = v_vehicle_id;

  -- An inactive vehicle stays inactive: a retired truck is not put back on the
  -- road by an issue being resolved.
  if v_current = 'inactive' then
    return coalesce(new, old);
  end if;

  select exists (
    select 1 from issues
    where vehicle_id = v_vehicle_id
      and status <> 'resolved'
      and severity in ('major', 'vehicle_stopped')
  ) into v_has_blocking_issue;

  select exists (
    select 1 from trips
    where vehicle_id = v_vehicle_id and status = 'open'
  ) into v_has_open_trip;

  update vehicles
  set status = case
    when v_has_blocking_issue then 'broken_down'::vehicle_status
    when v_has_open_trip      then 'on_trip'::vehicle_status
    -- in_maintenance is set by hand by the Fleet Manager, so it is preserved
    -- unless an issue or a trip overrides it.
    when v_current = 'in_maintenance' then 'in_maintenance'::vehicle_status
    else 'active'::vehicle_status
  end
  where id = v_vehicle_id;

  return coalesce(new, old);
end;
$$;

comment on function fn_sync_vehicle_status() is
  'Spec FR-21. Derives status from current facts, so event order does not matter. Never reactivates an inactive vehicle.';

-- BRD FR-BRK-04: major and vehicle-stopped issues alert the Fleet Manager
-- immediately.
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
      case when new.severity = 'vehicle_stopped' then 'overdue' else 'due' end,
      case when new.severity = 'vehicle_stopped'
           then 'Vehicle stopped' else 'Major issue reported' end,
      new.description
    );
  end if;

  return new;
end;
$$;

-- ===========================================================================
-- FR-22  fn_flag_fuel_anomaly
-- ===========================================================================
-- "On trip close, if litres per 100 km is more than 20% above that vehicle's
-- 90-day average, raise an alert" (ARCHITECTURE 7).
--
-- Suppressed below three closed trips in the window (spec FR-22): an average of
-- one trip is not an average, and a false alert in week one costs the manager's
-- trust in every later alert.
-- Zero distance yields no consumption figure at all, so it is skipped (EC-10).

create or replace function fn_flag_fuel_anomaly()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_distance    integer;
  v_litres      numeric(12,2);
  v_l_per_100   numeric(12,4);
  v_avg         numeric(12,4);
  v_sample      integer;
  v_pct         integer := fn_setting_int('alert.fuel_anomaly_pct', 20);
  v_window_days integer := fn_setting_int('alert.fuel_anomaly_window_days', 90);
begin
  v_distance := new.end_odometer_km - new.start_odometer_km;

  -- Spec EC-10: zero or negative distance has no consumption figure.
  if v_distance is null or v_distance <= 0 then
    return new;
  end if;

  select coalesce(sum(litres), 0) into v_litres
  from refuels where trip_id = new.id;

  if v_litres <= 0 then
    return new;
  end if;

  v_l_per_100 := (v_litres * 100.0) / v_distance;

  -- The vehicle's own recent history, excluding this trip.
  select avg(t.litres * 100.0 / t.distance), count(*)
  into v_avg, v_sample
  from (
    select tr.id,
           (tr.end_odometer_km - tr.start_odometer_km) as distance,
           (select coalesce(sum(r.litres), 0) from refuels r where r.trip_id = tr.id) as litres
    from trips tr
    where tr.vehicle_id = new.vehicle_id
      and tr.status     = 'closed'
      and tr.id        <> new.id
      and tr.end_at    >= now() - make_interval(days => v_window_days)
  ) t
  where t.distance > 0 and t.litres > 0;

  if v_sample is null or v_sample < 3 or v_avg is null or v_avg <= 0 then
    return new;
  end if;

  if v_l_per_100 > v_avg * (1 + v_pct / 100.0) then
    perform fn_raise_alert(
      'fuel_anomaly',
      new.vehicle_id,
      'trips',
      new.id,
      'due',
      'Fuel consumption above this vehicle''s average',
      format('%s l/100km on this trip against a %s-day average of %s l/100km.',
             round(v_l_per_100, 1), v_window_days, round(v_avg, 1))
    );
  end if;

  return new;
end;
$$;

comment on function fn_flag_fuel_anomaly() is
  'Spec FR-22. Needs three closed trips in the window before it fires: a false alert in week one costs trust in every later alert.';

-- ===========================================================================
-- FR-23  Document expiry alerts
-- ===========================================================================
-- BRD FR-ALR-05 / FR-ALR-07: "It clears automatically when ... the document date
-- is updated." Recomputing on write gives that for free -- a corrected expiry
-- date re-evaluates to 'ok' and fn_raise_alert clears the alert.

create or replace function fn_check_document_expiry()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_level alert_level;
begin
  v_level := fn_document_level(new.expiry_date);

  -- Spec EC-05: no expiry recorded never alerts.
  if v_level is null then
    perform fn_clear_alerts_for_source('document_expiry', 'vehicle_documents', new.id);
    return new;
  end if;

  perform fn_raise_alert(
    'document_expiry',
    new.vehicle_id,
    'vehicle_documents',
    new.id,
    v_level,
    format('%s %s', new.doc_type, v_level),
    format('Expires %s.', new.expiry_date)
  );

  return new;
end;
$$;

-- ===========================================================================
-- Scheduled work (ARCHITECTURE 7.1)
-- ===========================================================================
-- The functions exist now; pg_cron scheduling is change 005, which owns the
-- alert engine. Writing them here keeps the time-based path in one place with
-- the rules it shares.

create or replace function fn_nightly_alert_sweep()
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_vehicle_id uuid;
  v_doc        vehicle_documents%rowtype;
  v_level      alert_level;
begin
  -- Time-based service rules move without anyone touching a row.
  for v_vehicle_id in select id from vehicles where status <> 'inactive' loop
    perform recalc_service_status(v_vehicle_id);
  end loop;

  for v_doc in select * from vehicle_documents where expiry_date is not null loop
    v_level := fn_document_level(v_doc.expiry_date);
    perform fn_raise_alert(
      'document_expiry',
      v_doc.vehicle_id,
      'vehicle_documents',
      v_doc.id,
      v_level,
      format('%s %s', v_doc.doc_type, v_level),
      format('Expires %s.', v_doc.expiry_date)
    );
  end loop;
end;
$$;

comment on function fn_nightly_alert_sweep() is
  'ARCHITECTURE 7.1 nightly job. Scheduled with pg_cron in change 005.';

create or replace function fn_weekly_stale_trip_sweep()
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_trip trips%rowtype;
  v_days integer := fn_setting_int('alert.stale_trip_days', 7);
begin
  for v_trip in
    select * from trips
    where status = 'open' and start_at < now() - make_interval(days => v_days)
  loop
    perform fn_raise_alert(
      'open_trip_stale',
      v_trip.vehicle_id,
      'trips',
      v_trip.id,
      'due',
      'Trip open for more than a week',
      'This usually means a missing end-of-trip log.'
    );
  end loop;
end;
$$;
