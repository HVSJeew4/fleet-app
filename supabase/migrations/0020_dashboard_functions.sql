-- 0020_dashboard_functions.sql
-- Change 008-dashboards-reports / T1. Design D1-D5; spec FR-1 … FR-3.
--
--   fn_fleet_dashboard(from, to, vehicle?)  one jsonb document with every
--                                           dashboard figure for a date range
--   fn_vehicle_timeline(vehicle, from, to)  one vehicle's events, newest first
--
-- Both are security invoker, so RLS still applies, and both refuse anyone who
-- is not an active console role: matrix 6.2 gives the driver no reports, and
-- RLS alone would hand a driver a dashboard of their own trips (D3).
-- Read-only; no table changes.
--
-- Reversibility:
--   drop function fn_fleet_dashboard(date, date, uuid);
--   drop function fn_vehicle_timeline(uuid, date, date);

-- ---------------------------------------------------------------------------
-- Shared guard: role and range (spec FR-1, AC-7)
-- ---------------------------------------------------------------------------
create or replace function fn_report_guard(p_from date, p_to date)
returns text
language plpgsql
stable
security invoker
set search_path = public, pg_catalog
as $$
declare
  v_tz text;
begin
  if not coalesce(auth_is_active() and auth_role() in ('owner', 'fleet_manager', 'editor'), false) then
    raise exception 'reports are for console roles' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_from > p_to or p_to - p_from > 1830 then
    raise exception 'invalid report range' using errcode = '22023';
  end if;

  -- D4: dates are Rome dates. A malformed setting falls back (007 EC-7 pattern).
  select value #>> '{}' into v_tz from settings where key = 'locale.timezone';
  begin
    perform now() at time zone coalesce(v_tz, 'Europe/Rome');
  exception when others then
    v_tz := null;
  end;
  return coalesce(v_tz, 'Europe/Rome');
end;
$$;

revoke all on function fn_report_guard(date, date) from public, anon;
grant execute on function fn_report_guard(date, date) to authenticated;

-- ---------------------------------------------------------------------------
-- fn_fleet_dashboard (spec FR-1, FR-2; design D2, D5)
-- ---------------------------------------------------------------------------
create or replace function fn_fleet_dashboard(
  p_from       date,
  p_to         date,
  p_vehicle_id uuid default null
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public, pg_catalog
as $$
declare
  v_tz  text := fn_report_guard(p_from, p_to);
  v_doc jsonb;
begin
  with
  -- Maintenance dated in the range.
  m as (
    select vehicle_id, date as d, category, record_type, performed_by, total_cost,
           case when downtime_start is not null and downtime_end is not null
                then extract(epoch from (downtime_end - downtime_start)) / 86400.0 end as downtime
    from maintenance_records
    where date between p_from and p_to
      and (p_vehicle_id is null or vehicle_id = p_vehicle_id)
  ),
  -- Breakdowns reported in the range.
  i as (
    select vehicle_id, (reported_at at time zone v_tz)::date as d
    from issues
    where severity in ('major', 'vehicle_stopped')
      and (reported_at at time zone v_tz)::date between p_from and p_to
      and (p_vehicle_id is null or vehicle_id = p_vehicle_id)
  ),
  -- Closed trips ending in the range, positive distance only (fleet-wide).
  t_all as (
    select vehicle_id, (end_at at time zone v_tz)::date as d,
           distance_km, litres_refuelled, litres_per_100km
    from v_trip_metrics
    where status = 'closed'
      and distance_km > 0
      and (end_at at time zone v_tz)::date between p_from and p_to
  ),
  t as (
    select * from t_all where p_vehicle_id is null or vehicle_id = p_vehicle_id
  ),
  -- Refuels in the range (fuel cost is booked when it was spent, D5).
  r as (
    select vehicle_id, (at at time zone v_tz)::date as d, litres, cost
    from refuels
    where (at at time zone v_tz)::date between p_from and p_to
      and (p_vehicle_id is null or vehicle_id = p_vehicle_id)
  ),
  cal as (
    select to_char(g, 'YYYY-MM') as mon
    from generate_series(date_trunc('month', p_from), date_trunc('month', p_to), interval '1 month') g
  ),
  per_v as (
    select
      v.id as vehicle_id,
      v.registration_no,
      coalesce((select sum(total_cost) from m where m.vehicle_id = v.id), 0) as maintenance_cost,
      coalesce((select sum(total_cost) from m where m.vehicle_id = v.id and record_type = 'repair'), 0) as repair_cost,
      coalesce((select sum(distance_km) from t where t.vehicle_id = v.id), 0) as distance_km,
      (select round(sum(litres_refuelled) * 100.0 / sum(distance_km), 2)
         from t where t.vehicle_id = v.id and litres_per_100km is not null
         having sum(distance_km) > 0) as litres_per_100km,
      (select count(*) from i where i.vehicle_id = v.id) as breakdowns,
      coalesce((select round(sum(downtime)::numeric, 2) from m where m.vehicle_id = v.id), 0) as downtime_days,
      exists (select 1 from m where m.vehicle_id = v.id)
        or exists (select 1 from i where i.vehicle_id = v.id)
        or exists (select 1 from t where t.vehicle_id = v.id)
        or exists (select 1 from r where r.vehicle_id = v.id) as active
    from vehicles v
    where p_vehicle_id is null or v.id = p_vehicle_id
  ),
  vrows as (
    select *,
           case when distance_km > 0 then round(maintenance_cost / distance_km, 4) end as cost_per_km
    from per_v
    where active or p_vehicle_id is not null
  )
  select jsonb_build_object(
    'range', jsonb_build_object('from', p_from, 'to', p_to),

    -- Current, fleet-wide.
    'status', (
      select jsonb_build_object(
        'active',         count(*) filter (where status = 'active'),
        'on_trip',        count(*) filter (where status = 'on_trip'),
        'in_maintenance', count(*) filter (where status = 'in_maintenance'),
        'broken_down',    count(*) filter (where status = 'broken_down'),
        'inactive',       count(*) filter (where status = 'inactive'))
      from vehicles),

    'alerts', (
      select jsonb_build_object(
        'service', jsonb_build_object(
          'upcoming', count(*) filter (where alert_type = 'service_due' and level = 'upcoming'),
          'due',      count(*) filter (where alert_type = 'service_due' and level = 'due'),
          'overdue',  count(*) filter (where alert_type = 'service_due' and level = 'overdue')),
        'document', jsonb_build_object(
          'upcoming', count(*) filter (where alert_type = 'document_expiry' and level = 'upcoming'),
          'due',      count(*) filter (where alert_type = 'document_expiry' and level = 'due'),
          'expired',  count(*) filter (where alert_type = 'document_expiry' and level = 'expired')),
        'other', count(*) filter (where alert_type not in ('service_due', 'document_expiry')))
      from alerts where cleared_at is null),

    'stock', jsonb_build_object(
      'value', (select coalesce(sum(qty_in_stock * unit_cost), 0) from parts where qty_in_stock > 0),
      'low_count', (select count(*) from parts where qty_in_stock < min_stock),
      'low_items', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'part_id', id, 'name', name, 'part_no', part_no,
                 'qty', qty_in_stock, 'min', min_stock) order by ratio, name)
        from (
          select id, name, part_no, qty_in_stock, min_stock,
                 qty_in_stock::numeric / nullif(min_stock, 0) as ratio
          from parts where qty_in_stock < min_stock
          order by qty_in_stock::numeric / nullif(min_stock, 0), name
          limit 10
        ) low), '[]'::jsonb)),

    -- Range figures.
    'totals', jsonb_build_object(
      'maintenance_cost', (select coalesce(sum(total_cost), 0) from m),
      'fuel_cost',        (select coalesce(sum(cost), 0) from r),
      'litres',           (select coalesce(sum(litres), 0) from r),
      'distance_km',      (select coalesce(sum(distance_km), 0) from t),
      'litres_per_100km', (select round(sum(litres_refuelled) * 100.0 / sum(distance_km), 2)
                             from t where litres_per_100km is not null having sum(distance_km) > 0),
      'cost_per_km',      (select case when coalesce(sum(distance_km), 0) > 0
                                       then round((select coalesce(sum(total_cost), 0) from m) / sum(distance_km), 4) end
                             from t),
      'breakdowns',       (select count(*) from i),
      'downtime_days',    (select coalesce(round(sum(downtime)::numeric, 2), 0) from m)),

    'fleet_litres_per_100km', (
      select round(sum(litres_refuelled) * 100.0 / sum(distance_km), 2)
      from t_all where litres_per_100km is not null having sum(distance_km) > 0),

    'months', (
      select jsonb_agg(jsonb_build_object(
        'month',            cal.mon,
        'maintenance_cost', coalesce((select sum(total_cost) from m where to_char(m.d, 'YYYY-MM') = cal.mon), 0),
        'fuel_cost',        coalesce((select sum(cost) from r where to_char(r.d, 'YYYY-MM') = cal.mon), 0),
        'distance_km',      coalesce((select sum(distance_km) from t where to_char(t.d, 'YYYY-MM') = cal.mon), 0),
        'breakdowns',       (select count(*) from i where to_char(i.d, 'YYYY-MM') = cal.mon),
        'litres_per_100km', (select round(sum(litres_refuelled) * 100.0 / sum(distance_km), 2)
                               from t where to_char(t.d, 'YYYY-MM') = cal.mon
                                 and litres_per_100km is not null having sum(distance_km) > 0)
      ) order by cal.mon)
      from cal),

    'vehicles', coalesce((
      select jsonb_agg(jsonb_build_object(
        'vehicle_id', vehicle_id, 'registration_no', registration_no,
        'maintenance_cost', maintenance_cost, 'repair_cost', repair_cost,
        'distance_km', distance_km, 'litres_per_100km', litres_per_100km,
        'cost_per_km', cost_per_km, 'breakdowns', breakdowns,
        'downtime_days', downtime_days) order by registration_no)
      from vrows), '[]'::jsonb),

    'by_category', coalesce((
      select jsonb_agg(jsonb_build_object('category', category, 'cost', cost, 'count', n) order by cost desc, category)
      from (select category, sum(total_cost) as cost, count(*) as n from m group by category) c), '[]'::jsonb),

    'by_type', jsonb_build_object(
      'planned',   (select jsonb_build_object('cost', coalesce(sum(total_cost), 0), 'count', count(*)) from m where record_type = 'service'),
      'unplanned', (select jsonb_build_object('cost', coalesce(sum(total_cost), 0), 'count', count(*)) from m where record_type = 'repair')),

    'by_performer', jsonb_build_object(
      'in_house', (select jsonb_build_object('cost', coalesce(sum(total_cost), 0), 'count', count(*)) from m where performed_by = 'in_house'),
      'driver',   (select jsonb_build_object('cost', coalesce(sum(total_cost), 0), 'count', count(*)) from m where performed_by = 'driver'),
      'external', (select jsonb_build_object('cost', coalesce(sum(total_cost), 0), 'count', count(*)) from m where performed_by = 'external')),

    -- Spec "Problem score": breakdowns, then repair cost, then registration.
    'top_problems', coalesce((
      select jsonb_agg(jsonb_build_object(
        'vehicle_id', vehicle_id, 'registration_no', registration_no,
        'breakdowns', breakdowns, 'repair_cost', repair_cost,
        'downtime_days', downtime_days,
        'open_issues', (select count(*) from issues x
                        where x.vehicle_id = p.vehicle_id and x.status <> 'resolved'))
        order by breakdowns desc, repair_cost desc, registration_no)
      from (
        select * from vrows
        where breakdowns > 0 or repair_cost > 0
        order by breakdowns desc, repair_cost desc, registration_no
        limit 10
      ) p), '[]'::jsonb)
  )
  into v_doc;

  return v_doc;
end;
$$;

comment on function fn_fleet_dashboard(date, date, uuid) is
  'BRD 7.7. Every dashboard figure for [from, to] (Rome dates, inclusive), optionally for one vehicle. Console roles only.';

revoke all on function fn_fleet_dashboard(date, date, uuid) from public, anon;
grant execute on function fn_fleet_dashboard(date, date, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- fn_vehicle_timeline (spec FR-3)
-- ---------------------------------------------------------------------------
-- Raw values, not sentences: the UI composes labels from lib/strings.ts.
create or replace function fn_vehicle_timeline(p_vehicle_id uuid, p_from date, p_to date)
returns table (at timestamptz, kind text, title text, detail text, amount numeric, ref_id uuid)
language plpgsql
stable
security invoker
set search_path = public, pg_catalog
as $$
declare
  v_tz text := fn_report_guard(p_from, p_to);
begin
  return query
  select e.at, e.kind, e.title, e.detail, e.amount, e.ref_id
  from (
    select (m.date::timestamp at time zone v_tz) as at, 'maintenance'::text as kind,
           m.record_type::text as title, m.category::text as detail,
           m.total_cost as amount, m.id as ref_id
    from maintenance_records m
    where m.vehicle_id = p_vehicle_id and m.date between p_from and p_to
    union all
    select x.reported_at, 'issue', x.severity::text, x.status::text, null::numeric, x.id
    from issues x
    where x.vehicle_id = p_vehicle_id and (x.reported_at at time zone v_tz)::date between p_from and p_to
    union all
    select tr.end_at, 'trip', null, null, (tr.end_odometer_km - tr.start_odometer_km)::numeric, tr.id
    from trips tr
    where tr.vehicle_id = p_vehicle_id and tr.status = 'closed'
      and (tr.end_at at time zone v_tz)::date between p_from and p_to
    union all
    select f.at, 'refuel', null, f.litres::text, f.cost, f.id
    from refuels f
    where f.vehicle_id = p_vehicle_id and (f.at at time zone v_tz)::date between p_from and p_to
    union all
    select (d.expiry_date::timestamp at time zone v_tz), 'document', d.doc_type::text, null, null::numeric, d.id
    from vehicle_documents d
    where d.vehicle_id = p_vehicle_id and d.expiry_date between p_from and p_to
    union all
    select a.created_at, 'alert', a.title, a.level::text, null::numeric, a.id
    from alerts a
    where a.vehicle_id = p_vehicle_id and (a.created_at at time zone v_tz)::date between p_from and p_to
  ) e
  order by e.at desc, e.kind
  limit 500;
end;
$$;

comment on function fn_vehicle_timeline(uuid, date, date) is
  'BRD 7.7 vehicle detail report: every event for one vehicle in [from, to], newest first, capped at 500. Console roles only.';

revoke all on function fn_vehicle_timeline(uuid, date, date) from public, anon;
grant execute on function fn_vehicle_timeline(uuid, date, date) to authenticated;
