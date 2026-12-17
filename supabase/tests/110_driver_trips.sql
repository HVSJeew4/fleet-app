-- 110_driver_trips.sql
-- Change 005-driver-trips-offline / T2. Spec AC-1 … AC-7.
--
-- Actors: d2 driver with no open trip (fixture), d1 driver on trip c001 in
-- a001, f1 fleet manager, 0f owner, anon.
-- Fixture vehicles added here:
--   a110 TEST-110 broken_down  (never startable)
--   a111 TEST-111 active       (carries hand-made alerts for the warnings check)
-- Trip t1 = ...0000c110 is d2's trip on a002, started and closed below.

begin;
select plan(33);
select tests.seed_fixtures();

insert into vehicles (id, registration_no, make, model, vehicle_type, fuel_type,
                      current_odometer_km, status)
values
  ('00000000-0000-0000-0000-00000000a110', 'TEST-110', 'MAN', 'TGX', 'tractor', 'diesel', 50000, 'broken_down'),
  ('00000000-0000-0000-0000-00000000a111', 'TEST-111', 'DAF', 'XF',  'tractor', 'diesel', 60000, 'active');

insert into alerts (alert_type, vehicle_id, source_table, source_id, level, title, cleared_at)
values
  ('document_expiry', '00000000-0000-0000-0000-00000000a111', 't110', gen_random_uuid(), 'upcoming', 'W-upcoming', null),
  ('service_due',     '00000000-0000-0000-0000-00000000a111', 't110', gen_random_uuid(), 'overdue',  'W-overdue',  null),
  ('data_quality',    '00000000-0000-0000-0000-00000000a111', 't110', gen_random_uuid(), 'ok',       'W-ok',       null),
  ('fuel_anomaly',    '00000000-0000-0000-0000-00000000a111', 't110', gen_random_uuid(), 'due',      'W-cleared',  now());

-- What the options must equal, computed with full visibility.
create temp table t110_expected as
select v.id from vehicles v
where v.status = 'active'
  and not exists (select 1 from trips t where t.vehicle_id = v.id and t.status = 'open');
grant select on t110_expected to authenticated;

-- ---------------------------------------------------------------------------
-- AC-1: options for a driver
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000d2');
create temp table t110_opts as select * from fn_driver_trip_options();
select tests.clear_authentication();

select is(
  (select count(*) from t110_opts),
  (select count(*) from t110_expected),
  'AC-1: one option per active vehicle with no open trip'
);
select is(
  (select count(*) from t110_opts o where not exists (select 1 from t110_expected e where e.id = o.vehicle_id)),
  0::bigint,
  'AC-1: no option outside the expected set'
);
select ok(
  exists (select 1 from t110_opts where registration_no = 'TEST-002'),
  'AC-1: the idle active fixture vehicle is offered'
);
select ok(
  not exists (select 1 from t110_opts where registration_no = 'TEST-001'),
  'AC-1: a vehicle on an open trip is not offered'
);
select ok(
  not exists (select 1 from t110_opts where registration_no = 'TEST-110'),
  'AC-1: a broken-down vehicle is not offered'
);
select ok(
  (select bool_and(v.status = 'active') from t110_opts o join vehicles v on v.id = o.vehicle_id),
  'AC-1: every offered vehicle is active'
);

-- Warnings (FR-1, BRD FR-ALR-08): open, non-ok, worst first.
select ok(
  (select w @> '[{"title":"W-overdue"}]' and w @> '[{"title":"W-upcoming"}]'
     from (select warnings as w from t110_opts where registration_no = 'TEST-111') x),
  'FR-1: open upcoming and overdue alerts are listed'
);
select ok(
  (select not (w @> '[{"title":"W-ok"}]') and not (w @> '[{"title":"W-cleared"}]')
     from (select warnings as w from t110_opts where registration_no = 'TEST-111') x),
  'FR-1: ok-level and cleared alerts are not listed'
);
select ok(
  (select (select ord from jsonb_array_elements(warnings) with ordinality e(v, ord) where v->>'title' = 'W-overdue')
        < (select ord from jsonb_array_elements(warnings) with ordinality e(v, ord) where v->>'title' = 'W-upcoming')
     from t110_opts where registration_no = 'TEST-111'),
  'FR-1: overdue comes before upcoming'
);
select ok(
  (select bool_and(jsonb_array_length(warnings) <= 5) from t110_opts),
  'FR-1: at most five warnings per vehicle'
);

-- ---------------------------------------------------------------------------
-- AC-2: drivers only
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');
select throws_ok('select * from fn_driver_trip_options()',  '42501', null, 'AC-2: fleet manager cannot list options');
select throws_ok('select * from fn_driver_trip_history()',  '42501', null, 'AC-2: fleet manager cannot read driver history');
select tests.authenticate_as('00000000-0000-0000-0000-00000000000f');
select throws_ok('select * from fn_driver_trip_options()',  '42501', null, 'AC-2: owner cannot list options');
select throws_ok('select * from fn_driver_trip_history()',  '42501', null, 'AC-2: owner cannot read driver history');
select tests.authenticate_as_anon();
select throws_ok('select * from fn_driver_trip_options()',  '42501', null, 'AC-2: anon cannot list options');
select throws_ok('select * from fn_driver_trip_history()',  '42501', null, 'AC-2: anon cannot read driver history');

-- ---------------------------------------------------------------------------
-- AC-3: start only on an active vehicle
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000d2');
select throws_ok(
  $$insert into trips (id, vehicle_id, driver_id, start_odometer_km)
    values (gen_random_uuid(), '00000000-0000-0000-0000-00000000a110',
            '00000000-0000-0000-0000-0000000000d2', 50000)$$,
  '42501', null,
  'AC-3: a driver cannot start a trip on a broken-down vehicle'
);
select lives_ok(
  $$insert into trips (id, vehicle_id, driver_id, start_odometer_km, start_fuel_level)
    values ('00000000-0000-0000-0000-00000000c110', '00000000-0000-0000-0000-00000000a002',
            '00000000-0000-0000-0000-0000000000d2', 200000, 500)$$,
  'AC-3: a driver can start a trip on an active vehicle'
);
select tests.clear_authentication();
select is(
  (select status from vehicles where id = '00000000-0000-0000-0000-00000000a002'),
  'on_trip'::vehicle_status,
  'AC-3: the vehicle is now on_trip'
);

-- ---------------------------------------------------------------------------
-- AC-6: replaying the start is a no-op, even though the vehicle is now on_trip
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000d2');
select lives_ok(
  $$insert into trips (id, vehicle_id, driver_id, start_odometer_km)
    values ('00000000-0000-0000-0000-00000000c110', '00000000-0000-0000-0000-00000000a002',
            '00000000-0000-0000-0000-0000000000d2', 999999)
    on conflict (id) do nothing$$,
  'AC-6: replaying the same trip id is accepted'
);
select is(
  (select start_odometer_km from trips where id = '00000000-0000-0000-0000-00000000c110'),
  200000,
  'AC-6: the replay changed nothing'
);
select throws_ok(
  $$insert into trips (id, vehicle_id, driver_id, start_odometer_km)
    values (gen_random_uuid(), '00000000-0000-0000-0000-00000000a002',
            '00000000-0000-0000-0000-0000000000d2', 200000)$$,
  '42501', null,
  'AC-6: a new trip id on the on_trip vehicle is still refused'
);

-- ---------------------------------------------------------------------------
-- AC-4 / AC-5: refuels and checks follow the open trip
-- ---------------------------------------------------------------------------
select throws_ok(
  $$insert into refuels (id, trip_id, vehicle_id, odometer_km, litres)
    values (gen_random_uuid(), '00000000-0000-0000-0000-00000000c110',
            '00000000-0000-0000-0000-00000000a001', 200100, 100)$$,
  '42501', null,
  'AC-4: a refuel on another vehicle than the trip''s is refused'
);
select is(
  tests.rows_changed(
    $$insert into refuels (id, trip_id, vehicle_id, odometer_km, litres)
      values (gen_random_uuid(), '00000000-0000-0000-0000-00000000c110',
              '00000000-0000-0000-0000-00000000a002', 200100, 100)$$),
  1,
  'AC-4: a matching refuel on the open trip is one row'
);
select lives_ok(
  $$insert into trip_checks (trip_id, item, result)
    values ('00000000-0000-0000-0000-00000000c110', 'brakes', 'not_ok')$$,
  'AC-5: a check on the open trip is accepted'
);

select is(
  tests.rows_changed(
    $$update trips set end_at = now(), end_odometer_km = 200450, status = 'closed'
      where id = '00000000-0000-0000-0000-00000000c110' and status = 'open'$$),
  1,
  'AC-4: the driver closes the trip'
);
select throws_ok(
  $$insert into refuels (id, trip_id, vehicle_id, odometer_km, litres)
    values (gen_random_uuid(), '00000000-0000-0000-0000-00000000c110',
            '00000000-0000-0000-0000-00000000a002', 200200, 50)$$,
  '42501', null,
  'AC-4: a refuel on a closed trip is refused'
);
select throws_ok(
  $$insert into trip_checks (trip_id, item, result)
    values ('00000000-0000-0000-0000-00000000c110', 'tyres', 'ok')$$,
  '42501', null,
  'AC-5: a check on a closed trip is refused'
);

-- ---------------------------------------------------------------------------
-- AC-7: own history, newest first, limited
-- ---------------------------------------------------------------------------
select tests.clear_authentication();
insert into trips (vehicle_id, driver_id, start_at, start_odometer_km, end_at, end_odometer_km, status)
select '00000000-0000-0000-0000-00000000a002', '00000000-0000-0000-0000-0000000000d2',
       now() - make_interval(days => 10 + g), 190000 + g * 100,
       now() - make_interval(days => 10 + g) + interval '5 hours', 190000 + g * 100 + 50, 'closed'
from generate_series(1, 6) g;

select tests.authenticate_as('00000000-0000-0000-0000-0000000000d2');
create temp table t110_hist as
select row_number() over () as n, h.* from fn_driver_trip_history(5) h;
select tests.clear_authentication();

select is((select count(*) from t110_hist), 5::bigint, 'AC-7: the limit is applied');
select is(
  (select count(*) from t110_hist h join trips t on t.id = h.trip_id
    where t.driver_id <> '00000000-0000-0000-0000-0000000000d2'),
  0::bigint,
  'AC-7: only the caller''s own trips'
);
select is(
  (select trip_id from t110_hist where n = 1),
  '00000000-0000-0000-0000-00000000c110'::uuid,
  'AC-7: newest first'
);
select ok(
  (select bool_and(registration_no is not null) from t110_hist),
  'AC-7: every row carries a registration'
);

select tests.authenticate_as('00000000-0000-0000-0000-0000000000d1');
select is(
  (select count(*) from fn_driver_trip_history(100) where trip_id = '00000000-0000-0000-0000-00000000c110'),
  0::bigint,
  'AC-7: another driver does not see d2''s trip'
);

select * from finish();
rollback;
