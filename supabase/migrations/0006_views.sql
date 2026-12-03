-- 0006_views.sql
-- Change 001-foundation-auth-shell / T6
-- Spec FR-12. The four views from ARCHITECTURE.md 5.3.
--
-- "Dashboards read from these views, so chart code stays simple and the logic
-- lives in one place." (ARCHITECTURE 5.3). They exist now, before any dashboard,
-- so change 006 writes chart code and not SQL.
--
-- security_invoker = on: a view runs with the caller's permissions, so RLS on
-- the underlying tables still applies. Without it a view is a hole straight
-- through the policy matrix.

-- ---------------------------------------------------------------------------
-- v_trip_metrics -- distance, fuel used and litres per 100 km per trip
-- ---------------------------------------------------------------------------
-- BRD FR-TRP-04. Zero distance reports null l/100km, never zero and never a
-- division error (spec EC-10): "we drove nowhere" is not "we used no fuel".
create view v_trip_metrics
with (security_invoker = on) as
select
  t.id                as trip_id,
  t.vehicle_id,
  t.driver_id,
  t.start_at,
  t.end_at,
  t.status,
  t.start_odometer_km,
  t.end_odometer_km,
  case
    when t.end_odometer_km is null then null
    else t.end_odometer_km - t.start_odometer_km
  end                 as distance_km,
  coalesce(r.litres, 0)   as litres_refuelled,
  coalesce(r.fuel_cost, 0) as fuel_cost,
  case
    when t.end_odometer_km is null then null
    when t.end_odometer_km - t.start_odometer_km <= 0 then null
    when coalesce(r.litres, 0) <= 0 then null
    else round((r.litres * 100.0) / (t.end_odometer_km - t.start_odometer_km), 2)
  end                 as litres_per_100km
from trips t
left join lateral (
  select sum(litres) as litres, sum(cost) as fuel_cost
  from refuels
  where trip_id = t.id
) r on true;

comment on view v_trip_metrics is
  'BRD FR-TRP-04. litres_per_100km is null, not zero, when distance or fuel is unknown (spec EC-10).';

-- ---------------------------------------------------------------------------
-- v_vehicle_costs_monthly -- maintenance cost per vehicle per month, by category
-- ---------------------------------------------------------------------------
-- Feeds BRD FR-RPT: "Total maintenance cost per month", "Maintenance cost per
-- vehicle", "Cost by category", "Planned vs unplanned maintenance ratio".
create view v_vehicle_costs_monthly
with (security_invoker = on) as
select
  m.vehicle_id,
  date_trunc('month', m.date)::date as month,
  m.category,
  m.record_type,
  m.performed_by,
  count(*)                as record_count,
  sum(m.labour_cost)      as labour_cost,
  sum(m.parts_cost)       as parts_cost,
  sum(m.total_cost)       as total_cost
from maintenance_records m
group by m.vehicle_id, date_trunc('month', m.date), m.category, m.record_type, m.performed_by;

-- ---------------------------------------------------------------------------
-- v_vehicle_summary -- one row per vehicle for the vehicle list and detail page
-- ---------------------------------------------------------------------------
-- BRD FR-RPT: cost per vehicle, cost per kilometre, breakdown count, downtime
-- days, open alerts. Each subquery is independent, so a vehicle with no trips
-- reports zeros rather than disappearing from the list.
create view v_vehicle_summary
with (security_invoker = on) as
select
  v.id                as vehicle_id,
  v.registration_no,
  v.make,
  v.model,
  v.vehicle_type,
  v.status,
  v.current_odometer_km,
  coalesce(m.total_cost, 0)        as total_maintenance_cost,
  coalesce(m.record_count, 0)      as maintenance_count,
  coalesce(m.downtime_days, 0)     as downtime_days,
  coalesce(i.breakdown_count, 0)   as breakdown_count,
  coalesce(i.open_issue_count, 0)  as open_issue_count,
  coalesce(t.distance_km, 0)       as distance_km,
  coalesce(f.litres, 0)            as litres_refuelled,
  coalesce(f.fuel_cost, 0)         as fuel_cost,
  case
    when coalesce(t.distance_km, 0) > 0
    then round(coalesce(m.total_cost, 0) / t.distance_km, 4)
  end                              as cost_per_km,
  case
    when coalesce(t.distance_km, 0) > 0 and coalesce(f.litres, 0) > 0
    then round((f.litres * 100.0) / t.distance_km, 2)
  end                              as litres_per_100km,
  coalesce(a.open_alert_count, 0)  as open_alert_count,
  a.worst_alert_level
from vehicles v
left join lateral (
  select
    sum(total_cost) as total_cost,
    count(*)        as record_count,
    -- Downtime in whole days off the road (BRD FR-RPT "Vehicle downtime").
    coalesce(sum(
      extract(epoch from (downtime_end - downtime_start)) / 86400.0
    ) filter (where downtime_start is not null and downtime_end is not null), 0) as downtime_days
  from maintenance_records where vehicle_id = v.id
) m on true
left join lateral (
  select
    count(*) filter (where severity in ('major', 'vehicle_stopped')) as breakdown_count,
    count(*) filter (where status <> 'resolved')                     as open_issue_count
  from issues where vehicle_id = v.id
) i on true
left join lateral (
  select sum(end_odometer_km - start_odometer_km) as distance_km
  from trips
  where vehicle_id = v.id and status = 'closed' and end_odometer_km is not null
) t on true
left join lateral (
  select sum(litres) as litres, sum(cost) as fuel_cost
  from refuels where vehicle_id = v.id
) f on true
left join lateral (
  select
    count(*) as open_alert_count,
    max(fn_alert_level_rank(level)) as worst_alert_level
  from alerts where vehicle_id = v.id and cleared_at is null
) a on true;

comment on view v_vehicle_summary is
  'BRD FR-RPT and FR-VEH-05. worst_alert_level is the numeric rank from fn_alert_level_rank, for sorting the list by urgency.';

-- ---------------------------------------------------------------------------
-- v_fleet_kpis -- the dashboard header, one row
-- ---------------------------------------------------------------------------
-- ARCHITECTURE 9.3 top row: fleet status counts, open alerts, cost this month,
-- cost per km.
create view v_fleet_kpis
with (security_invoker = on) as
select
  (select count(*) from vehicles where status = 'active')         as vehicles_active,
  (select count(*) from vehicles where status = 'on_trip')        as vehicles_on_trip,
  (select count(*) from vehicles where status = 'in_maintenance') as vehicles_in_maintenance,
  (select count(*) from vehicles where status = 'broken_down')    as vehicles_broken_down,
  (select count(*) from vehicles where status = 'inactive')       as vehicles_inactive,
  (select count(*) from alerts where cleared_at is null)                        as alerts_open,
  (select count(*) from alerts where cleared_at is null and level = 'upcoming') as alerts_upcoming,
  (select count(*) from alerts where cleared_at is null and level = 'due')      as alerts_due,
  (select count(*) from alerts where cleared_at is null and level in ('overdue', 'expired'))
                                                                                as alerts_overdue,
  (select coalesce(sum(total_cost), 0) from maintenance_records
    where date >= date_trunc('month', current_date))             as maintenance_cost_this_month,
  (select coalesce(sum(cost), 0) from refuels
    where at >= date_trunc('month', current_date))               as fuel_cost_this_month,
  (select coalesce(sum(end_odometer_km - start_odometer_km), 0) from trips
    where status = 'closed'
      and end_at >= date_trunc('month', current_date))           as distance_km_this_month,
  (select count(*) from parts where qty_in_stock < min_stock)    as parts_below_minimum,
  (select coalesce(sum(qty_in_stock * unit_cost), 0) from parts
    where qty_in_stock > 0)                                      as parts_stock_value;

comment on view v_fleet_kpis is
  'ARCHITECTURE 9.3 dashboard header. One row, always.';
