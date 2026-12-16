-- 140_dashboard.sql
-- Change 008-dashboards-reports / T2. Spec AC-1 … AC-8.
--
-- Fixtures live in 2000 (range 2000-01-01 … 2000-03-31) on their own vehicles,
-- so live data cannot touch the asserted figures. Every expected number is
-- computed by hand below.
--
--   A a141  maint 2000-01-01 service/engine/in_house 150 (downtime 2 days)
--           maint 2000-02-15 repair/brakes/external 300
--           trip  ends 2000-01-10, 500 km, refuel 150 l / 200 EUR  (30.00 l/100km)
--           trip  ends 2000-02-20, 400 km, no fuel                  (no l/100km)
--           major 2000-02-01, vehicle_stopped 2000-02-02
--           document expiring 2000-03-01
--   B a142  maint 2000-03-31 repair/tyres/driver 80                 (end boundary)
--           trip  ends 2000-03-05, 600 km, refuel 210 l / 280 EUR  (35.00 l/100km)
--           trip  ends 2000-03-31 22:30 UTC = 2000-04-01 Rome       (excluded)
--             with a refuel at 2000-03-31 21:00 UTC = 23:00 Rome   (included: 20 l / 30 EUR)
--           major 2000-01-05, minor 2000-03-10 (not a breakdown)
--   C a143  maint 1999-12-31 and 2000-04-01 (both excluded)
--           major at 1999-12-31 23:30 UTC = 2000-01-01 Rome          (included)
--   D a144  nothing in range
--
-- Totals: maintenance 530, fuel 510, litres 380, distance 1500,
--         l/100km (150+210)*100/(500+600) = 32.73, cost/km 530/1500 = 0.3533,
--         breakdowns 4, downtime 2.

begin;
select plan(41);
select tests.seed_fixtures();

insert into vehicles (id, registration_no, make, model, vehicle_type, fuel_type, current_odometer_km)
values
  ('00000000-0000-0000-0000-00000000a141', 'TEST-141', 'Iveco', 'S-Way', 'test140', 'diesel', 0),
  ('00000000-0000-0000-0000-00000000a142', 'TEST-142', 'Iveco', 'S-Way', 'test140', 'diesel', 0),
  ('00000000-0000-0000-0000-00000000a143', 'TEST-143', 'Iveco', 'S-Way', 'test140', 'diesel', 0),
  ('00000000-0000-0000-0000-00000000a144', 'TEST-144', 'Iveco', 'S-Way', 'test140', 'diesel', 0);

insert into maintenance_records (vehicle_id, record_type, category, date, odometer_km, performed_by,
                                 labour_cost, parts_cost, downtime_start, downtime_end)
values
  ('00000000-0000-0000-0000-00000000a141', 'service', 'engine', '2000-01-01', 1000, 'in_house', 100, 50,
   '2000-01-01 00:00+01', '2000-01-03 00:00+01'),
  ('00000000-0000-0000-0000-00000000a141', 'repair', 'brakes', '2000-02-15', 1600, 'external', 300, 0, null, null),
  ('00000000-0000-0000-0000-00000000a142', 'repair', 'tyres', '2000-03-31', 5600, 'driver', 0, 80, null, null),
  ('00000000-0000-0000-0000-00000000a143', 'repair', 'engine', '1999-12-31', 100, 'external', 1000, 0, null, null),
  ('00000000-0000-0000-0000-00000000a143', 'repair', 'engine', '2000-04-01', 100, 'external', 1000, 0, null, null);

insert into trips (id, vehicle_id, driver_id, start_at, end_at, start_odometer_km, end_odometer_km, status)
values
  ('00000000-0000-0000-0000-0000000c1401', '00000000-0000-0000-0000-00000000a141', '00000000-0000-0000-0000-0000000000d1',
   '2000-01-10 08:00+01', '2000-01-10 18:00+01', 1000, 1500, 'closed'),
  ('00000000-0000-0000-0000-0000000c1402', '00000000-0000-0000-0000-00000000a141', '00000000-0000-0000-0000-0000000000d1',
   '2000-02-20 08:00+01', '2000-02-20 18:00+01', 1500, 1900, 'closed'),
  ('00000000-0000-0000-0000-0000000c1403', '00000000-0000-0000-0000-00000000a142', '00000000-0000-0000-0000-0000000000d2',
   '2000-03-05 08:00+01', '2000-03-05 18:00+01', 5000, 5600, 'closed'),
  ('00000000-0000-0000-0000-0000000c1404', '00000000-0000-0000-0000-00000000a142', '00000000-0000-0000-0000-0000000000d2',
   '2000-03-31 20:00+00', '2000-03-31 22:30+00', 5600, 5700, 'closed');

insert into refuels (trip_id, vehicle_id, at, odometer_km, litres, cost)
values
  ('00000000-0000-0000-0000-0000000c1401', '00000000-0000-0000-0000-00000000a141', '2000-01-10 12:00+01', 1200, 150, 200),
  ('00000000-0000-0000-0000-0000000c1403', '00000000-0000-0000-0000-00000000a142', '2000-03-05 12:00+01', 5300, 210, 280),
  ('00000000-0000-0000-0000-0000000c1404', '00000000-0000-0000-0000-00000000a142', '2000-03-31 21:00+00', 5650, 20, 30);

insert into issues (vehicle_id, reported_by, reported_at, severity, description)
values
  ('00000000-0000-0000-0000-00000000a141', '00000000-0000-0000-0000-0000000000f1', '2000-02-01 10:00+01', 'major', 'f1'),
  ('00000000-0000-0000-0000-00000000a141', '00000000-0000-0000-0000-0000000000f1', '2000-02-02 10:00+01', 'vehicle_stopped', 'f2'),
  ('00000000-0000-0000-0000-00000000a142', '00000000-0000-0000-0000-0000000000f1', '2000-01-05 10:00+01', 'major', 'f3'),
  ('00000000-0000-0000-0000-00000000a142', '00000000-0000-0000-0000-0000000000f1', '2000-03-10 10:00+01', 'minor', 'f4'),
  ('00000000-0000-0000-0000-00000000a143', '00000000-0000-0000-0000-0000000000f1', '1999-12-31 23:30+00', 'major', 'f5');

insert into vehicle_documents (vehicle_id, doc_type, expiry_date)
values ('00000000-0000-0000-0000-00000000a141', 'insurance', '2000-03-01');

-- Verify WARN-1 (008): an alert raised in range on A (timeline kind 'alert'),
-- EC-3 in 2001 on D (downtime with no end: cost counts, downtime does not),
-- and a part below its minimum with negative stock, so it ranks first in low_items.
insert into alerts (vehicle_id, alert_type, level, title, source_table, source_id, created_at)
values ('00000000-0000-0000-0000-00000000a141', 'data_quality', 'due', 'T140 alert', 'test140',
        '00000000-0000-0000-0000-0000000e1401', '2000-01-20 10:00+01');

insert into maintenance_records (vehicle_id, record_type, category, date, odometer_km, performed_by,
                                 labour_cost, parts_cost, downtime_start, downtime_end)
values ('00000000-0000-0000-0000-00000000a144', 'repair', 'engine', '2001-01-15', 100, 'external', 10, 0,
        '2001-01-15 08:00+01', null);

insert into parts (id, name, part_no, qty_in_stock, min_stock, unit_cost)
values ('00000000-0000-0000-0000-0000000b1401', 'AAA T140 part', 'T140-LOW', -1, 5, 12.00);

-- ---------------------------------------------------------------------------
-- Run as the fleet manager and keep the document.
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');
create temp table doc as select fn_fleet_dashboard('2000-01-01', '2000-03-31') as d;
create temp table doc_a as
  select fn_fleet_dashboard('2000-01-01', '2000-03-31', '00000000-0000-0000-0000-00000000a141') as d;

create or replace function pg_temp.num(p jsonb) returns numeric language sql as $$ select (p #>> '{}')::numeric $$;
create or replace function pg_temp.veh(p_reg text) returns jsonb language sql as $$
  select v from doc, jsonb_array_elements(d -> 'vehicles') v where v ->> 'registration_no' = p_reg
$$;

-- AC-1: totals
select is(pg_temp.num((select d #> '{totals,maintenance_cost}' from doc)), 530::numeric, 'AC-1: maintenance cost');
select is(pg_temp.num((select d #> '{totals,fuel_cost}' from doc)), 510::numeric, 'AC-1: fuel cost by refuel date');
select is(pg_temp.num((select d #> '{totals,litres}' from doc)), 380::numeric, 'AC-1: litres');
select is(pg_temp.num((select d #> '{totals,distance_km}' from doc)), 1500::numeric, 'AC-1: distance');
select is(pg_temp.num((select d #> '{totals,litres_per_100km}' from doc)), 32.73, 'AC-1: l/100km from trips with fuel');
select is(pg_temp.num((select d #> '{totals,cost_per_km}' from doc)), 0.3533, 'AC-1: cost per km');
select is(pg_temp.num((select d #> '{totals,breakdowns}' from doc)), 4::numeric, 'AC-1: breakdowns (minor excluded)');
select is(pg_temp.num((select d #> '{totals,downtime_days}' from doc)), 2::numeric, 'AC-1: downtime days');

-- AC-2: months
select is((select jsonb_array_length(d -> 'months') from doc), 3, 'AC-2: one entry per month');
select is(
  (select jsonb_agg(m ->> 'month' order by m ->> 'month') from doc, jsonb_array_elements(d -> 'months') m),
  '["2000-01", "2000-02", "2000-03"]'::jsonb, 'AC-2: the months of the range');
select is(
  (select jsonb_agg(jsonb_build_array(pg_temp.num(m -> 'maintenance_cost'), pg_temp.num(m -> 'fuel_cost'),
                                      pg_temp.num(m -> 'distance_km'), pg_temp.num(m -> 'breakdowns'))
                    order by m ->> 'month')
     from doc, jsonb_array_elements(d -> 'months') m),
  '[[150, 200, 500, 2], [300, 0, 400, 2], [80, 310, 600, 0]]'::jsonb,
  'AC-2: month figures, with zeros filled in');
select is(
  (select jsonb_agg(m -> 'litres_per_100km' order by m ->> 'month') from doc, jsonb_array_elements(d -> 'months') m),
  '[30.00, null, 35.00]'::jsonb, 'AC-2: a month with no fuel has null l/100km, not 0');

-- AC-3: per vehicle and splits
select is(
  jsonb_build_array(pg_temp.num(pg_temp.veh('TEST-141') -> 'maintenance_cost'),
                    pg_temp.num(pg_temp.veh('TEST-141') -> 'repair_cost'),
                    pg_temp.num(pg_temp.veh('TEST-141') -> 'distance_km'),
                    pg_temp.num(pg_temp.veh('TEST-141') -> 'litres_per_100km'),
                    pg_temp.num(pg_temp.veh('TEST-141') -> 'cost_per_km'),
                    pg_temp.num(pg_temp.veh('TEST-141') -> 'breakdowns'),
                    pg_temp.num(pg_temp.veh('TEST-141') -> 'downtime_days')),
  '[450, 300, 900, 30.00, 0.5000, 2, 2.00]'::jsonb, 'AC-3: vehicle A figures');
select is(pg_temp.num(pg_temp.veh('TEST-142') -> 'litres_per_100km'), 35.00, 'AC-3: vehicle B l/100km');
select ok(pg_temp.veh('TEST-143') -> 'cost_per_km' = 'null'::jsonb
          and pg_temp.veh('TEST-143') -> 'litres_per_100km' = 'null'::jsonb,
  'AC-3: no distance means null cost/km and l/100km, not 0');
select ok(pg_temp.veh('TEST-144') is null, 'AC-3: a vehicle with nothing in range is not listed');
select is(
  (select jsonb_agg(jsonb_build_array(c ->> 'category', pg_temp.num(c -> 'cost')) order by ord)
     from doc, jsonb_array_elements(d -> 'by_category') with ordinality as x(c, ord)),
  '[["brakes", 300], ["engine", 150], ["tyres", 80]]'::jsonb, 'AC-3: cost by category, largest first');
select is(
  (select jsonb_build_array(pg_temp.num(d #> '{by_type,planned,cost}'), pg_temp.num(d #> '{by_type,planned,count}'),
                            pg_temp.num(d #> '{by_type,unplanned,cost}'), pg_temp.num(d #> '{by_type,unplanned,count}'))
     from doc),
  '[150, 1, 380, 2]'::jsonb, 'AC-3: planned vs unplanned');
select is(
  (select jsonb_build_array(pg_temp.num(d #> '{by_performer,in_house,cost}'),
                            pg_temp.num(d #> '{by_performer,driver,cost}'),
                            pg_temp.num(d #> '{by_performer,external,cost}'))
     from doc),
  '[150, 80, 300]'::jsonb, 'AC-3: in-house vs driver vs external');

-- AC-4: top problems
select is(
  (select jsonb_agg(p ->> 'registration_no' order by ord)
     from doc, jsonb_array_elements(d -> 'top_problems') with ordinality as x(p, ord)),
  '["TEST-141", "TEST-142", "TEST-143"]'::jsonb,
  'AC-4: ranked by breakdowns, then repair cost');
select is(
  (select pg_temp.num(p -> 'open_issues') from doc, jsonb_array_elements(d -> 'top_problems') p
    where p ->> 'registration_no' = 'TEST-142'),
  2::numeric, 'AC-4: open issues are counted now, minor included');

-- AC-5: vehicle filter
select is(pg_temp.num((select d #> '{totals,maintenance_cost}' from doc_a)), 450::numeric, 'AC-5: filtered totals');
select is((select jsonb_array_length(d -> 'vehicles') from doc_a), 1, 'AC-5: one vehicle listed');
select is(pg_temp.num((select d -> 'fleet_litres_per_100km' from doc_a)), 32.73,
  'AC-5: the fleet average stays fleet-wide');

-- AC-6 is carried by the boundaries above: 2000-01-01 and 2000-03-31 in,
-- 1999-12-31, 2000-04-01 and the Rome-midnight trip out, the Rome-midnight
-- breakdown and refuel in. One explicit check on the excluded trip:
select is(pg_temp.num(pg_temp.veh('TEST-142') -> 'distance_km'), 600::numeric,
  'AC-6: a trip ending after midnight Rome on 31 March is out of range');

-- AC-8: timeline
select is((select count(*) from fn_vehicle_timeline('00000000-0000-0000-0000-00000000a141', '2000-01-01', '2000-03-31')),
  9::bigint, 'AC-8: every event of vehicle A in range (2 maint, 2 issues, 2 trips, 1 refuel, 1 document, 1 alert)');
select is((select title from fn_vehicle_timeline('00000000-0000-0000-0000-00000000a141', '2000-01-01', '2000-03-31')
           where kind = 'alert'), 'T140 alert', 'AC-8: an alert raised in range is a timeline event');

-- EC-3: downtime with no end is not downtime; its cost still counts.
create temp table doc_ec3 as select fn_fleet_dashboard('2001-01-01', '2001-01-31') as d;
select is(pg_temp.num((select d #> '{totals,downtime_days}' from doc_ec3)), 0::numeric,
  'EC-3: downtime with no end adds no downtime');
select is(pg_temp.num((select d #> '{totals,maintenance_cost}' from doc_ec3)), 10::numeric,
  'EC-3: the record''s cost still counts');

-- Current-state blocks (not range-based): checked against an independent read
-- of the same rows, since live data is in them too.
select is(pg_temp.num((select d #> '{stock,value}' from doc)),
  (select coalesce(sum(greatest(qty_in_stock, 0) * unit_cost), 0) from parts),
  'FR-2: stock value is on-hand quantity times unit cost, negative stock ignored');
select is(pg_temp.num((select d #> '{stock,low_count}' from doc)),
  (select count(*)::numeric from parts where qty_in_stock < min_stock), 'FR-2: low-stock count');
select is((select d #>> '{stock,low_items,0,part_no}' from doc), 'T140-LOW',
  'FR-2: low items are worst ratio first');
select is(pg_temp.num((select d #> '{alerts,service,due}' from doc)),
  (select count(*)::numeric from alerts where cleared_at is null and alert_type = 'service_due' and level = 'due'),
  'FR-2: open service alerts by level');
select is(pg_temp.num((select d #> '{alerts,other}' from doc)),
  (select count(*)::numeric from alerts where cleared_at is null
     and alert_type not in ('service_due', 'document_expiry')),
  'FR-2: other open alerts, including the fixture alert');
select is((select kind from fn_vehicle_timeline('00000000-0000-0000-0000-00000000a141', '2000-01-01', '2000-03-31') limit 1),
  'document', 'AC-8: newest first');
select ok(not exists (
    select 1 from fn_vehicle_timeline('00000000-0000-0000-0000-00000000a141', '2000-01-01', '2000-03-31') e
    where e.ref_id in (select id from refuels where vehicle_id = '00000000-0000-0000-0000-00000000a142')),
  'AC-8: nothing from another vehicle');

-- AC-7: refusals
select throws_ok($$select fn_fleet_dashboard('2000-03-31', '2000-01-01')$$, '22023', null,
  'AC-7: a reversed range is refused');
select throws_ok($$select fn_fleet_dashboard('2000-01-01', '2010-01-01')$$, '22023', null,
  'AC-7: a range over five years is refused');

select tests.authenticate_as('00000000-0000-0000-0000-0000000000d1');
select throws_ok($$select fn_fleet_dashboard('2000-01-01', '2000-03-31')$$, '42501', null,
  'AC-7: a driver gets no dashboard');
select throws_ok($$select * from fn_vehicle_timeline('00000000-0000-0000-0000-00000000a141', '2000-01-01', '2000-03-31')$$,
  '42501', null, 'AC-8: a driver gets no timeline');
select tests.authenticate_as_anon();
select throws_ok($$select fn_fleet_dashboard('2000-01-01', '2000-03-31')$$, '42501', null,
  'AC-7: anon gets no dashboard');
select tests.clear_authentication();

select * from finish();
rollback;
