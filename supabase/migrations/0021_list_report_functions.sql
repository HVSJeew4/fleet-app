-- 0021_list_report_functions.sql
-- Change 009-list-reports-export / T1. Design D1-D3; spec FR-1 … FR-3.
--
-- The six BRD 7.7 list reports, one set-returning function each:
--
--   fn_report_maintenance   maintenance history
--   fn_report_breakdowns    breakdown log (major and vehicle_stopped issues)
--   fn_report_trips         trip log (closed trips, from v_trip_metrics)
--   fn_report_fuel          fuel log
--   fn_report_parts_usage   parts used on maintenance records
--   fn_report_expiry        expiry calendar: current documents and date-based services
--
-- All are security invoker (RLS applies) and call fn_report_guard (0020) for
-- the console-role and range checks. Every row carries the totals over the
-- whole filtered set as window columns (total_*), so a paged read through
-- PostgREST .range() still shows the true totals (D2). Read-only; no table
-- changes.
--
-- Reversibility:
--   drop function fn_report_maintenance(date, date, uuid, maintenance_record_type, maintenance_category, performed_by);
--   drop function fn_report_breakdowns(date, date, uuid, issue_severity, issue_status);
--   drop function fn_report_trips(date, date, uuid, uuid);
--   drop function fn_report_fuel(date, date, uuid);
--   drop function fn_report_parts_usage(date, date, uuid, uuid, maintenance_category);
--   drop function fn_report_expiry(date, date, uuid, text);

-- ---------------------------------------------------------------------------
-- Maintenance history
-- ---------------------------------------------------------------------------
create or replace function fn_report_maintenance(
  p_from         date,
  p_to           date,
  p_vehicle_id   uuid default null,
  p_record_type  maintenance_record_type default null,
  p_category     maintenance_category default null,
  p_performed_by performed_by default null
)
returns table (
  id uuid, date date, vehicle_id uuid, registration_no text,
  record_type text, category text, service_type text, problem text, work_done text,
  performed_by text, garage_name text,
  labour_cost numeric, parts_cost numeric, total_cost numeric, downtime_days numeric,
  total_labour_cost numeric, total_parts_cost numeric, total_total_cost numeric, total_downtime_days numeric
)
language plpgsql
stable
security invoker
set search_path = public, pg_catalog
as $$
begin
  perform fn_report_guard(p_from, p_to);

  return query
  select r.id, r.date, r.vehicle_id, v.registration_no,
         r.record_type::text, r.category::text, r.service_type, r.problem, r.work_done,
         r.performed_by::text, r.garage_name,
         r.labour_cost, r.parts_cost, r.total_cost, r.downtime_days,
         sum(r.labour_cost) over (), sum(r.parts_cost) over (), sum(r.total_cost) over (),
         coalesce(sum(r.downtime_days) over (), 0)
  from (
    select m.*,
           case when m.downtime_start is not null and m.downtime_end is not null
                then round((extract(epoch from (m.downtime_end - m.downtime_start)) / 86400.0)::numeric, 2)
           end as downtime_days
    from maintenance_records m
    where m.date between p_from and p_to
      and (p_vehicle_id is null or m.vehicle_id = p_vehicle_id)
      and (p_record_type is null or m.record_type = p_record_type)
      and (p_category is null or m.category = p_category)
      and (p_performed_by is null or m.performed_by = p_performed_by)
  ) r
  join vehicles v on v.id = r.vehicle_id
  order by r.date desc, r.created_at desc, r.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Breakdown log
-- ---------------------------------------------------------------------------
create or replace function fn_report_breakdowns(
  p_from       date,
  p_to         date,
  p_vehicle_id uuid default null,
  p_severity   issue_severity default null,
  p_status     issue_status default null
)
returns table (
  id uuid, reported_at timestamptz, vehicle_id uuid, registration_no text,
  severity text, category text, status text, description text, location_text text,
  odometer_km numeric, reporter_name text, fixed_by_driver boolean, driver_cost numeric,
  total_count bigint, total_driver_cost numeric
)
language plpgsql
stable
security invoker
set search_path = public, pg_catalog
as $$
declare
  v_tz text := fn_report_guard(p_from, p_to);
begin
  return query
  select x.id, x.reported_at, x.vehicle_id, v.registration_no,
         x.severity::text, x.category::text, x.status::text, x.description, x.location_text,
         x.odometer_km::numeric, p.full_name, x.fixed_by_driver, x.driver_cost,
         count(*) over (), coalesce(sum(x.driver_cost) over (), 0)
  from issues x
  join vehicles v on v.id = x.vehicle_id
  left join profiles p on p.id = x.reported_by
  where x.severity in ('major', 'vehicle_stopped')
    and (x.reported_at at time zone v_tz)::date between p_from and p_to
    and (p_vehicle_id is null or x.vehicle_id = p_vehicle_id)
    and (p_severity is null or x.severity = p_severity)
    and (p_status is null or x.status = p_status)
  order by x.reported_at desc, x.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Trip log (spec definitions: total distance counts positive trips only;
-- total l/100 km = sum(litres) * 100 / sum(distance) over trips that have one)
-- ---------------------------------------------------------------------------
create or replace function fn_report_trips(
  p_from       date,
  p_to         date,
  p_vehicle_id uuid default null,
  p_driver_id  uuid default null
)
returns table (
  id uuid, start_at timestamptz, end_at timestamptz, vehicle_id uuid, registration_no text,
  driver_id uuid, driver_name text, start_odometer_km numeric, end_odometer_km numeric,
  distance_km numeric, litres numeric, fuel_cost numeric, litres_per_100km numeric,
  total_distance_km numeric, total_litres numeric, total_fuel_cost numeric, total_litres_per_100km numeric
)
language plpgsql
stable
security invoker
set search_path = public, pg_catalog
as $$
declare
  v_tz text := fn_report_guard(p_from, p_to);
begin
  return query
  select t.trip_id, t.start_at, t.end_at, t.vehicle_id, v.registration_no,
         t.driver_id, p.full_name, t.start_odometer_km::numeric, t.end_odometer_km::numeric,
         t.distance_km::numeric, t.litres_refuelled::numeric, t.fuel_cost::numeric, t.litres_per_100km,
         coalesce(sum(t.distance_km) filter (where t.distance_km > 0) over (), 0)::numeric,
         coalesce(sum(t.litres_refuelled) over (), 0)::numeric,
         coalesce(sum(t.fuel_cost) over (), 0)::numeric,
         round(
           (sum(t.litres_refuelled) filter (where t.litres_per_100km is not null) over ()) * 100.0
           / nullif(sum(t.distance_km) filter (where t.litres_per_100km is not null) over (), 0),
           2)
  from v_trip_metrics t
  join vehicles v on v.id = t.vehicle_id
  left join profiles p on p.id = t.driver_id
  where t.status = 'closed'
    and t.end_at is not null
    and (t.end_at at time zone v_tz)::date between p_from and p_to
    and (p_vehicle_id is null or t.vehicle_id = p_vehicle_id)
    and (p_driver_id is null or t.driver_id = p_driver_id)
  order by t.end_at desc, t.trip_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Fuel log
-- ---------------------------------------------------------------------------
create or replace function fn_report_fuel(
  p_from       date,
  p_to         date,
  p_vehicle_id uuid default null
)
returns table (
  id uuid, at timestamptz, vehicle_id uuid, registration_no text, driver_name text,
  odometer_km numeric, litres numeric, cost numeric, cost_per_litre numeric, location_text text,
  total_litres numeric, total_cost numeric
)
language plpgsql
stable
security invoker
set search_path = public, pg_catalog
as $$
declare
  v_tz text := fn_report_guard(p_from, p_to);
begin
  return query
  select f.id, f.at, f.vehicle_id, v.registration_no, p.full_name,
         f.odometer_km::numeric, f.litres::numeric, f.cost::numeric,
         case when f.litres > 0 and f.cost is not null then round(f.cost / f.litres, 3) end,
         f.location_text,
         coalesce(sum(f.litres) over (), 0)::numeric, coalesce(sum(f.cost) over (), 0)::numeric
  from refuels f
  join vehicles v on v.id = f.vehicle_id
  left join trips t on t.id = f.trip_id
  left join profiles p on p.id = t.driver_id
  where (f.at at time zone v_tz)::date between p_from and p_to
    and (p_vehicle_id is null or f.vehicle_id = p_vehicle_id)
  order by f.at desc, f.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Parts usage: the parts lines of maintenance records, by record date
-- ---------------------------------------------------------------------------
create or replace function fn_report_parts_usage(
  p_from       date,
  p_to         date,
  p_vehicle_id uuid default null,
  p_part_id    uuid default null,
  p_category   maintenance_category default null
)
returns table (
  id uuid, date date, vehicle_id uuid, registration_no text, maintenance_record_id uuid,
  part_id uuid, part_no text, part_name text, part_category text, quantity numeric, unit text,
  unit_cost numeric, line_cost numeric,
  total_line_cost numeric
)
language plpgsql
stable
security invoker
set search_path = public, pg_catalog
as $$
begin
  perform fn_report_guard(p_from, p_to);

  return query
  select mp.id, m.date, m.vehicle_id, v.registration_no, m.id,
         pt.id, pt.part_no, pt.name, pt.category::text, mp.quantity::numeric, pt.unit,
         mp.unit_cost::numeric, round(mp.quantity * mp.unit_cost, 2),
         coalesce(sum(round(mp.quantity * mp.unit_cost, 2)) over (), 0)
  from maintenance_parts mp
  join maintenance_records m on m.id = mp.maintenance_record_id
  join parts pt on pt.id = mp.part_id
  join vehicles v on v.id = m.vehicle_id
  where m.date between p_from and p_to
    and (p_vehicle_id is null or m.vehicle_id = p_vehicle_id)
    and (p_part_id is null or mp.part_id = p_part_id)
    and (p_category is null or pt.category = p_category)
  order by m.date desc, pt.name, mp.id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Expiry calendar (design D3; spec FR-3): current documents with an expiry
-- date and date-based services. Anything already past due is always shown,
-- whatever p_from is; nothing after p_to is.
-- ---------------------------------------------------------------------------
create or replace function fn_report_expiry(
  p_from       date,
  p_to         date,
  p_vehicle_id uuid default null,
  p_kind       text default null
)
returns table (
  kind text, item text, vehicle_id uuid, registration_no text, due_date date,
  days_left integer, level text, reference text, ref_id uuid,
  total_count bigint
)
language plpgsql
stable
security invoker
set search_path = public, pg_catalog
as $$
declare
  v_tz    text := fn_report_guard(p_from, p_to);
  v_today date := (now() at time zone v_tz)::date;
begin
  if p_kind is not null and p_kind not in ('document', 'service') then
    raise exception 'unknown expiry kind' using errcode = '22023';
  end if;

  return query
  select e.kind, e.item, e.vehicle_id, v.registration_no, e.due,
         (e.due - v_today)::integer, e.level, e.reference, e.ref_id,
         count(*) over ()
  from (
    select 'document'::text as kind, d.doc_type::text as item, d.vehicle_id,
           d.expiry_date as due, d.level::text as level,
           nullif(concat_ws(' ', d.provider, d.reference_no), '') as reference, d.id as ref_id
    from v_vehicle_documents d
    where d.is_current and d.expiry_date is not null
    union all
    select 'service', r.service_type, s.vehicle_id, s.next_due_date, s.level::text, null, s.id
    from service_status s
    join service_rules r on r.id = s.service_rule_id
    where s.next_due_date is not null
  ) e
  join vehicles v on v.id = e.vehicle_id
  where e.due <= p_to
    and (e.due >= p_from or e.due < v_today)
    and (p_vehicle_id is null or e.vehicle_id = p_vehicle_id)
    and (p_kind is null or e.kind = p_kind)
  order by e.due, v.registration_no, e.item, e.ref_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants: console roles reach these through authenticated; fn_report_guard
-- refuses drivers inside (0020 D3).
-- ---------------------------------------------------------------------------
revoke all on function fn_report_maintenance(date, date, uuid, maintenance_record_type, maintenance_category, performed_by) from public, anon;
revoke all on function fn_report_breakdowns(date, date, uuid, issue_severity, issue_status) from public, anon;
revoke all on function fn_report_trips(date, date, uuid, uuid) from public, anon;
revoke all on function fn_report_fuel(date, date, uuid) from public, anon;
revoke all on function fn_report_parts_usage(date, date, uuid, uuid, maintenance_category) from public, anon;
revoke all on function fn_report_expiry(date, date, uuid, text) from public, anon;

grant execute on function fn_report_maintenance(date, date, uuid, maintenance_record_type, maintenance_category, performed_by) to authenticated;
grant execute on function fn_report_breakdowns(date, date, uuid, issue_severity, issue_status) to authenticated;
grant execute on function fn_report_trips(date, date, uuid, uuid) to authenticated;
grant execute on function fn_report_fuel(date, date, uuid) to authenticated;
grant execute on function fn_report_parts_usage(date, date, uuid, uuid, maintenance_category) to authenticated;
grant execute on function fn_report_expiry(date, date, uuid, text) to authenticated;
