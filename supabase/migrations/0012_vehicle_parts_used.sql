-- 0012_vehicle_parts_used.sql
-- Change 002-vehicles-documents-detail, verification remediation.
-- Spec AC-16, decision D3, CLAUDE.md rule 3.
--
-- The parts section computed its line total in TypeScript:
--
--     {(p.quantity * p.unit_cost).toLocaleString(...)}
--
-- which is cost arithmetic in features/, and AC-16 says there is none. The
-- amount is small and the principle is not: maintenance_records.total_cost is
-- already `generated always as (labour_cost + parts_cost) stored`, so a line
-- total worked out in a component is the one cost figure in the system that
-- Postgres does not own. The next change to copy this file would put the
-- second one there.
--
-- A view rather than a generated column, because this needs to solve a second
-- problem anyway. maintenance_parts has no vehicle_id -- a part is fitted
-- during a maintenance record, and the record belongs to the vehicle -- so the
-- query had to filter through an embedded `maintenance_records!inner` join,
-- which is both fragile and easy to get wrong in a way that returns every
-- part line in the fleet. The view carries vehicle_id, so the filter is an
-- ordinary equality on an indexed column.
--
-- security_invoker = on: RLS on maintenance_parts, maintenance_records and
-- parts all still apply to the caller, exactly as they do to the tables.

create view v_vehicle_parts_used
with (security_invoker = on) as
select
  mp.id,
  mr.vehicle_id,
  mr.id                           as maintenance_record_id,
  mr.date,
  mr.record_type,
  p.name                          as part_name,
  p.part_no,
  p.unit,
  mp.quantity,
  mp.unit_cost,
  round(mp.quantity * mp.unit_cost, 2) as line_total,
  mp.created_at
from maintenance_parts mp
join maintenance_records mr on mr.id = mp.maintenance_record_id
join parts p               on p.id  = mp.part_id;

comment on view v_vehicle_parts_used is
  'Spec AC-16. Parts fitted to a vehicle, with line_total computed here rather than in a component, and vehicle_id carried so the detail page filters on a column instead of through an embedded join.';
