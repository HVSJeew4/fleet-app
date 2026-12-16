-- 150_list_reports.sql
-- Change 009-list-reports-export / T1. Spec AC-1 … AC-5.
--
-- Range 2000-01-01 … 2000-03-31 on the test vehicles TEST-151 (A), TEST-152 (B)
-- and TEST-153 (C), so live data cannot reach the asserted figures. The expiry
-- calendar is relative to today, so its fixtures are dated from today and its
-- assertions filter to vehicle A. Every expected number is computed by hand:
--
-- Maintenance  A 2000-01-01 service/engine/in_house 100+50=150, downtime 1.5 d
--              A 2000-02-15 repair/brakes/external 300+0
--              B 2000-03-31 repair/tyres/driver 0+80          (end boundary)
--              B 2000-04-01, A 1999-12-31                       (out)
--              → 3 rows; labour 400, parts 130, total 530, downtime 1.5
-- Parts lines  m1: P1 (engine) 2 × 25 = 50; m3: P2 (tyres) 1 × 80; m4: out
--              → 2 rows, line cost 130
-- Breakdowns   A major 2000-02-01; A vehicle_stopped 2000-02-02 resolved, driver cost 40
--              B major 1999-12-31 23:30 UTC = 2000-01-01 Rome    (in)
--              A major 2000-03-31 23:30 UTC = 2000-04-01 Rome    (out)
--              B minor 2000-03-10                                (never a breakdown)
--              → 3 rows, driver cost 40
-- Trips        t1 A d1 2000-01-10, 500 km, 150 l / 200
--              t2 A d1 2000-02-20, 400 km, no fuel
--              t3 B d2 2000-03-05, 600 km, 210 l / 280
--              t4 B d2 ends 2000-03-31 22:30 UTC = 1 April Rome   (out)
--              t5 C d1 2000-02-10, 0 km                          (shown, not in distance total)
--              t6 C d2 open                                      (never shown)
--              → 4 rows; distance 1500; litres 360; fuel cost 480;
--                l/100 km 360 × 100 / 1100 = 32.73
-- Fuel         r1 150/200 (A), r3 210/280 (B), r4 at 2000-03-31 21:00 UTC = 23:00 Rome, 20/30 (B)
--              → 3 rows; litres 380; cost 510
-- Expiry (A)   road_tax today-3 (expired, current); insurance today+10 (current)
--              and today+5 (superseded); inspection today+200 (after the range);
--              permit with no expiry; service t150_oil due today+20 (upcoming);
--              service t150_tyres km-only (no date)
--              → range [today, today+90]: road_tax, insurance, t150_oil

begin;
select plan(51);
select tests.seed_fixtures();

insert into vehicles (id, registration_no, make, model, vehicle_type, fuel_type, current_odometer_km)
values
  ('00000000-0000-0000-0000-00000000a151', 'TEST-151', 'Iveco', 'S-Way', 'test150', 'diesel', 0),
  ('00000000-0000-0000-0000-00000000a152', 'TEST-152', 'Iveco', 'S-Way', 'test150', 'diesel', 0),
  ('00000000-0000-0000-0000-00000000a153', 'TEST-153', 'Iveco', 'S-Way', 'test150', 'diesel', 0);

insert into maintenance_records (id, vehicle_id, record_type, category, date, odometer_km, performed_by,
                                 labour_cost, parts_cost, downtime_start, downtime_end)
values
  ('00000000-0000-0000-0000-0000000f1501', '00000000-0000-0000-0000-00000000a151', 'service', 'engine', '2000-01-01', 1000, 'in_house', 100, 50,
   '2000-01-01 00:00+01', '2000-01-02 12:00+01'),
  ('00000000-0000-0000-0000-0000000f1502', '00000000-0000-0000-0000-00000000a151', 'repair', 'brakes', '2000-02-15', 1600, 'external', 300, 0, null, null),
  ('00000000-0000-0000-0000-0000000f1503', '00000000-0000-0000-0000-00000000a152', 'repair', 'tyres', '2000-03-31', 5600, 'driver', 0, 80, null, null),
  ('00000000-0000-0000-0000-0000000f1504', '00000000-0000-0000-0000-00000000a152', 'repair', 'tyres', '2000-04-01', 5700, 'driver', 0, 80, null, null),
  ('00000000-0000-0000-0000-0000000f1505', '00000000-0000-0000-0000-00000000a151', 'repair', 'engine', '1999-12-31', 900, 'external', 1000, 0, null, null);

insert into parts (id, name, part_no, category, qty_in_stock, min_stock, unit_cost)
values
  ('00000000-0000-0000-0000-0000000b1501', 'T150 filter', 'T150-P1', 'engine', 10, 0, 25),
  ('00000000-0000-0000-0000-0000000b1502', 'T150 tyre',   'T150-P2', 'tyres',  10, 0, 80);

insert into maintenance_parts (maintenance_record_id, part_id, quantity, unit_cost)
values
  ('00000000-0000-0000-0000-0000000f1501', '00000000-0000-0000-0000-0000000b1501', 2, 25),
  ('00000000-0000-0000-0000-0000000f1503', '00000000-0000-0000-0000-0000000b1502', 1, 80),
  ('00000000-0000-0000-0000-0000000f1504', '00000000-0000-0000-0000-0000000b1502', 1, 80);

insert into issues (vehicle_id, reported_by, reported_at, severity, description, status, driver_cost)
values
  ('00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-0000000000f1', '2000-02-01 10:00+01', 'major', 'b1', 'reported', null),
  ('00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-0000000000f1', '2000-02-02 10:00+01', 'vehicle_stopped', 'b2', 'resolved', 40),
  ('00000000-0000-0000-0000-00000000a152', '00000000-0000-0000-0000-0000000000f1', '1999-12-31 23:30+00', 'major', 'b3', 'reported', null),
  ('00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-0000000000f1', '2000-03-31 23:30+00', 'major', 'b4', 'reported', null),
  ('00000000-0000-0000-0000-00000000a152', '00000000-0000-0000-0000-0000000000f1', '2000-03-10 10:00+01', 'minor', 'b5', 'reported', null);

insert into trips (id, vehicle_id, driver_id, start_at, end_at, start_odometer_km, end_odometer_km, status)
values
  ('00000000-0000-0000-0000-0000000c1501', '00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-0000000000d1',
   '2000-01-10 08:00+01', '2000-01-10 18:00+01', 1000, 1500, 'closed'),
  ('00000000-0000-0000-0000-0000000c1502', '00000000-0000-0000-0000-00000000a151', '00000000-0000-0000-0000-0000000000d1',
   '2000-02-20 08:00+01', '2000-02-20 18:00+01', 1500, 1900, 'closed'),
  ('00000000-0000-0000-0000-0000000c1503', '00000000-0000-0000-0000-00000000a152', '00000000-0000-0000-0000-0000000000d2',
   '2000-03-05 08:00+01', '2000-03-05 18:00+01', 5000, 5600, 'closed'),
  ('00000000-0000-0000-0000-0000000c1504', '00000000-0000-0000-0000-00000000a152', '00000000-0000-0000-0000-0000000000d2',
   '2000-03-31 20:00+00', '2000-03-31 22:30+00', 5600, 5700, 'closed'),
  ('00000000-0000-0000-0000-0000000c1505', '00000000-0000-0000-0000-00000000a153', '00000000-0000-0000-0000-0000000000d1',
   '2000-02-10 08:00+01', '2000-02-10 09:00+01', 100, 100, 'closed');
insert into trips (id, vehicle_id, driver_id, start_at, start_odometer_km, status)
values ('00000000-0000-0000-0000-0000000c1506', '00000000-0000-0000-0000-00000000a153', '00000000-0000-0000-0000-0000000000d2',
        '2000-02-11 08:00+01', 100, 'open');

insert into refuels (id, trip_id, vehicle_id, at, odometer_km, litres, cost)
values
  ('00000000-0000-0000-0000-0000000d1501', '00000000-0000-0000-0000-0000000c1501', '00000000-0000-0000-0000-00000000a151', '2000-01-10 12:00+01', 1200, 150, 200),
  ('00000000-0000-0000-0000-0000000d1503', '00000000-0000-0000-0000-0000000c1503', '00000000-0000-0000-0000-00000000a152', '2000-03-05 12:00+01', 5300, 210, 280),
  ('00000000-0000-0000-0000-0000000d1504', '00000000-0000-0000-0000-0000000c1504', '00000000-0000-0000-0000-00000000a152', '2000-03-31 21:00+00', 5650, 20, 30);

-- Expiry fixtures, relative to today in Rome.
create temp table td as select (now() at time zone 'Europe/Rome')::date as today;
grant select on td to authenticated;

insert into vehicle_documents (vehicle_id, doc_type, expiry_date)
select '00000000-0000-0000-0000-00000000a151'::uuid, x.doc_type::doc_type, x.expiry
from td, (values ('road_tax', -3), ('insurance', 10), ('insurance', 5), ('inspection', 200)) as v(doc_type, days),
     lateral (select v.doc_type, td.today + v.days as expiry) x;
insert into vehicle_documents (vehicle_id, doc_type, expiry_date)
values ('00000000-0000-0000-0000-00000000a151', 'permit', null);

insert into service_rules (id, vehicle_id, service_type, interval_km, interval_months)
values
  ('00000000-0000-0000-0000-0000000a1501', '00000000-0000-0000-0000-00000000a151', 't150_oil', null, 12),
  ('00000000-0000-0000-0000-0000000a1502', '00000000-0000-0000-0000-00000000a151', 't150_tyres', 50000, null);
-- The rule trigger computes its own status rows; replace them with known ones.
delete from service_status where vehicle_id = '00000000-0000-0000-0000-00000000a151';
insert into service_status (vehicle_id, service_rule_id, next_due_date, next_due_km, level)
select '00000000-0000-0000-0000-00000000a151'::uuid, '00000000-0000-0000-0000-0000000a1501'::uuid, today + 20, null::integer, 'upcoming'::alert_level from td
union all
select '00000000-0000-0000-0000-00000000a151'::uuid, '00000000-0000-0000-0000-0000000a1502'::uuid, null::date, 50000, 'ok'::alert_level;

-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');

-- Maintenance history ------------------------------------------------------
select is((select count(*) from fn_report_maintenance('2000-01-01', '2000-03-31') where registration_no like 'TEST-15%'),
  3::bigint, 'AC-1 maintenance: both range ends in, 1999-12-31 and 2000-04-01 out');
select is((select array_agg(distinct total_total_cost) from fn_report_maintenance('2000-01-01', '2000-03-31')),
  array[530::numeric], 'AC-3 maintenance: total cost, the same on every row');
select is((select max(total_labour_cost) from fn_report_maintenance('2000-01-01', '2000-03-31')), 400::numeric,
  'AC-3 maintenance: labour total');
select is((select max(total_parts_cost) from fn_report_maintenance('2000-01-01', '2000-03-31')), 130::numeric,
  'AC-3 maintenance: parts total');
select is((select max(total_downtime_days) from fn_report_maintenance('2000-01-01', '2000-03-31')), 1.5::numeric,
  'AC-3 maintenance: downtime days total');
select is((select count(*) from fn_report_maintenance('2000-01-01', '2000-03-31', null, 'repair')), 2::bigint,
  'AC-2 maintenance: type filter');
select is((select max(total_total_cost) from fn_report_maintenance('2000-01-01', '2000-03-31', null, 'repair')), 380::numeric,
  'AC-3 maintenance: totals follow the filter');
select is((select count(*) from fn_report_maintenance('2000-01-01', '2000-03-31', null, null, null, 'driver')), 1::bigint,
  'AC-2 maintenance: performed-by filter');
select is((select count(*) from fn_report_maintenance('2000-01-01', '2000-03-31', '00000000-0000-0000-0000-00000000a152')), 1::bigint,
  'AC-1 maintenance: vehicle filter');
select is((select date from fn_report_maintenance('2000-01-01', '2000-03-31') limit 1), '2000-03-31'::date,
  'maintenance: newest first');
select is((select downtime_days from fn_report_maintenance('2000-01-01', '2000-03-31') where id = '00000000-0000-0000-0000-0000000f1502'),
  null::numeric, 'maintenance: no downtime without both ends');

-- Breakdown log -------------------------------------------------------------
select is((select count(*) from fn_report_breakdowns('2000-01-01', '2000-03-31')), 3::bigint,
  'AC-1/AC-2 breakdowns: Rome-day boundaries, minor never a breakdown');
select is((select max(total_driver_cost) from fn_report_breakdowns('2000-01-01', '2000-03-31')), 40::numeric,
  'AC-3 breakdowns: driver cost total');
select is((select count(*) from fn_report_breakdowns('2000-01-01', '2000-03-31', null, 'vehicle_stopped')), 1::bigint,
  'AC-2 breakdowns: severity filter');
select is((select count(*) from fn_report_breakdowns('2000-01-01', '2000-03-31', null, null, 'resolved')), 1::bigint,
  'AC-2 breakdowns: status filter');
select is((select distinct reporter_name from fn_report_breakdowns('2000-01-01', '2000-03-31')), 'Test Manager',
  'breakdowns: reporter name');

-- Trip log -------------------------------------------------------------------
select is((select count(*) from fn_report_trips('2000-01-01', '2000-03-31')), 4::bigint,
  'AC-1 trips: closed trips in range, the one ending after Rome midnight out');
select is((select max(total_distance_km) from fn_report_trips('2000-01-01', '2000-03-31')), 1500::numeric,
  'AC-3 trips: total distance counts positive trips only');
select is((select max(total_litres) from fn_report_trips('2000-01-01', '2000-03-31')), 360::numeric,
  'AC-3 trips: litres total');
select is((select max(total_fuel_cost) from fn_report_trips('2000-01-01', '2000-03-31')), 480::numeric,
  'AC-3 trips: fuel cost total');
select is((select max(total_litres_per_100km) from fn_report_trips('2000-01-01', '2000-03-31')), 32.73::numeric,
  'AC-3 trips: l/100 km over trips that have fuel');
select is((select count(*) from fn_report_trips('2000-01-01', '2000-03-31', null, '00000000-0000-0000-0000-0000000000d2')), 1::bigint,
  'AC-2 trips: driver filter');
select ok(not exists (select 1 from fn_report_trips('2000-01-01', '2000-03-31') where id = '00000000-0000-0000-0000-0000000c1506'),
  'AC-2 trips: an open trip never appears');
select is((select distance_km from fn_report_trips('2000-01-01', '2000-03-31') where id = '00000000-0000-0000-0000-0000000c1505'),
  0::numeric, 'trips: a zero-distance trip is shown as recorded');
select is((select driver_name from fn_report_trips('2000-01-01', '2000-03-31') where id = '00000000-0000-0000-0000-0000000c1501'),
  'Test Driver 1', 'trips: driver name');

-- Fuel log -------------------------------------------------------------------
select is((select count(*) from fn_report_fuel('2000-01-01', '2000-03-31')), 3::bigint,
  'AC-1 fuel: a refuel at 23:00 Rome on 31 March is in');
select is((select max(total_litres) from fn_report_fuel('2000-01-01', '2000-03-31')), 380::numeric,
  'AC-3 fuel: litres total');
select is((select max(total_cost) from fn_report_fuel('2000-01-01', '2000-03-31')), 510::numeric,
  'AC-3 fuel: cost total');
select is((select count(*) from fn_report_fuel('2000-01-01', '2000-03-31', '00000000-0000-0000-0000-00000000a152')), 2::bigint,
  'AC-1 fuel: vehicle filter');
select is((select cost_per_litre from fn_report_fuel('2000-01-01', '2000-03-31') where id = '00000000-0000-0000-0000-0000000d1501'),
  1.333::numeric, 'fuel: cost per litre');
select is((select driver_name from fn_report_fuel('2000-01-01', '2000-03-31') where id = '00000000-0000-0000-0000-0000000d1501'),
  'Test Driver 1', 'fuel: driver from the trip');

-- Parts usage ----------------------------------------------------------------
select is((select count(*) from fn_report_parts_usage('2000-01-01', '2000-03-31')), 2::bigint,
  'AC-1 parts usage: lines of in-range records only');
select is((select max(total_line_cost) from fn_report_parts_usage('2000-01-01', '2000-03-31')), 130::numeric,
  'AC-3 parts usage: line cost total');
select is((select count(*) from fn_report_parts_usage('2000-01-01', '2000-03-31', null, '00000000-0000-0000-0000-0000000b1502')), 1::bigint,
  'AC-2 parts usage: part filter');
select is((select line_cost from fn_report_parts_usage('2000-01-01', '2000-03-31', null, null, 'engine')), 50::numeric,
  'AC-2 parts usage: category filter, quantity × unit cost');

-- Expiry calendar (vehicle A) ------------------------------------------------
create temp table ex as
  select * from fn_report_expiry((select today from td), (select today + 90 from td), '00000000-0000-0000-0000-00000000a151');
select is((select count(*) from ex), 3::bigint,
  'AC-4 expiry: current documents and the dated service; superseded, km-only, undated and later items out');
select is((select item from ex order by due_date limit 1), 'road_tax',
  'AC-4 expiry: an expired item before the range start is shown, first');
select is((select days_left from ex where item = 'road_tax'), -3,
  'AC-4 expiry: days left is negative when past due');
select is((select due_date - (select today from td) from ex where item = 'insurance'), 10,
  'AC-4 expiry: the current insurance, not the superseded one');
select is((select level from ex where kind = 'service'), 'upcoming',
  'AC-4 expiry: a service carries its service_status level');
select is((select count(*) from fn_report_expiry((select today from td), (select today + 90 from td),
             '00000000-0000-0000-0000-00000000a151', 'service')), 1::bigint,
  'AC-4 expiry: kind filter; a km-only service has no date and is not on the calendar');
select is((select count(*) from fn_report_expiry((select today + 15 from td), (select today + 90 from td),
             '00000000-0000-0000-0000-00000000a151')), 2::bigint,
  'AC-4 expiry: a later start drops the insurance but keeps the overdue road tax');

-- Refusals -------------------------------------------------------------------
select throws_ok($$select * from fn_report_trips('2000-03-31', '2000-01-01')$$, '22023', null,
  'AC-5: a reversed range is refused');
select throws_ok($$select * from fn_report_expiry('2000-01-01', '2000-03-31', null, 'calendar')$$, '22023', null,
  'AC-5: an unknown expiry kind is refused');

select tests.authenticate_as('00000000-0000-0000-0000-0000000000d1');
select throws_ok($$select * from fn_report_maintenance('2000-01-01', '2000-03-31')$$, '42501', null, 'AC-5: driver, maintenance');
select throws_ok($$select * from fn_report_breakdowns('2000-01-01', '2000-03-31')$$, '42501', null, 'AC-5: driver, breakdowns');
select throws_ok($$select * from fn_report_trips('2000-01-01', '2000-03-31')$$, '42501', null, 'AC-5: driver, trips');
select throws_ok($$select * from fn_report_fuel('2000-01-01', '2000-03-31')$$, '42501', null, 'AC-5: driver, fuel');
select throws_ok($$select * from fn_report_parts_usage('2000-01-01', '2000-03-31')$$, '42501', null, 'AC-5: driver, parts usage');
select throws_ok($$select * from fn_report_expiry('2000-01-01', '2000-03-31')$$, '42501', null, 'AC-5: driver, expiry');

select tests.authenticate_as_anon();
select throws_ok($$select * from fn_report_maintenance('2000-01-01', '2000-03-31')$$, '42501', null, 'AC-5: anon is refused');
select tests.clear_authentication();

select * from finish();
rollback;
