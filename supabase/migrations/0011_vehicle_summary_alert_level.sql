-- 0011_vehicle_summary_alert_level.sql
-- Change 002-vehicles-documents-detail / T9. Decision D3, spec FR-05, FR-25.
--
-- v_vehicle_summary reports the worst open alert on a vehicle as
--
--   max(fn_alert_level_rank(level)) as worst_alert_level
--
-- which is a number, for sorting the list by urgency. The vehicle list and the
-- detail header have to render that as a badge with a word on it, and the rank
-- cannot be turned back into a level: fn_alert_level_rank maps BOTH 'overdue'
-- and 'expired' to 3. The encoding is lossy by design, so no amount of mapping
-- in TypeScript recovers "a certificate ran out" from "3" -- and writing that
-- mapping would put a second definition of the severity order in the UI, which
-- is the thing CLAUDE.md rule 3 exists to prevent.
--
-- So the view carries both: the rank it always had, under a name that says
-- what it is, and the level itself for display. Renaming rather than appending
-- costs a drop and recreate, and is worth it -- a column called
-- worst_alert_level holding the integer 3 is a trap for whoever reads this
-- next.
--
-- Nothing depends on the view yet: change 001 left the dashboard a placeholder
-- and the only mention of v_vehicle_summary in the application is a comment.

drop view if exists v_vehicle_summary;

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
  a.worst_alert_rank,
  a.worst_alert_level,
  -- Decision D4: the page must distinguish "nothing is wrong" from "nothing
  -- has looked". pg_cron is change 005, so an unswept vehicle is the normal
  -- case today, and a null level rendered green would be the permissive
  -- reading of missing data on the screen where that is most expensive.
  a.alerts_computed_at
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
    count(*)                        as open_alert_count,
    max(fn_alert_level_rank(level)) as worst_alert_rank,
    -- The level that carries the highest rank. Ties go to the one raised most
    -- recently, so a vehicle that is both overdue for a service and holding an
    -- expired certificate reports whichever happened last rather than whichever
    -- sorts first alphabetically.
    (
      select al.level
      from alerts al
      where al.vehicle_id = v.id and al.cleared_at is null
      order by fn_alert_level_rank(al.level) desc, al.created_at desc, al.id
      limit 1
    )                               as worst_alert_level,
    max(created_at)                 as alerts_computed_at
  from alerts where vehicle_id = v.id and cleared_at is null
) a on true;

comment on view v_vehicle_summary is
  'BRD FR-RPT and FR-VEH-05. worst_alert_rank is the numeric rank from fn_alert_level_rank, for sorting by urgency; worst_alert_level is the level itself, for display. The rank is lossy -- overdue and expired share it -- so both are needed.';
