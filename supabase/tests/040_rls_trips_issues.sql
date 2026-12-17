-- 040_rls_trips_issues.sql
-- Change 001-foundation-auth-shell / T8
-- RLS on trips, trip_checks, refuels, issues, alerts, service_status.
-- This file carries AC-D4: a driver cannot read another driver's trip.
-- NOT YET EXECUTED -- see 010_helpers.sql.

begin;
select plan(16);
select tests.seed_fixtures();

-- A second trip, belonging to driver 2, so cross-driver isolation is testable.
set local role postgres;
insert into trips (id, vehicle_id, driver_id, start_odometer_km, status)
values ('00000000-0000-0000-0000-00000000c002',
        '00000000-0000-0000-0000-00000000a002',
        '00000000-0000-0000-0000-0000000000d2',
        200000, 'open')
on conflict (id) do nothing;

-- An idle active vehicle. Since 0016 a busy vehicle is refused by RLS first
-- (42501), so FR-14 must be tested where only the unique index can object.
insert into vehicles (id, registration_no, make, model, vehicle_type, fuel_type, current_odometer_km)
values ('00000000-0000-0000-0000-00000000a040', 'TEST-040', 'Volvo', 'FH', 'tractor', 'diesel', 150000)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- AC-D4: driver isolation
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000d1');

select is(
  tests.visible_count('trips'),
  1,
  'driver 1 sees only their own trip (AC-D4)'
);

select is(
  (select count(*) from trips where driver_id = '00000000-0000-0000-0000-0000000000d2'),
  0::bigint,
  'driver 1 querying driver 2 trips directly returns zero rows (AC-D4)'
);

select throws_ok(
  $$insert into trips (vehicle_id, driver_id, start_odometer_km)
    values ('00000000-0000-0000-0000-00000000a002',
            '00000000-0000-0000-0000-0000000000d2', 200000)$$,
  '42501',
  null,
  'driver may NOT create a trip for another driver (FR-29)'
);

select lives_ok(
  $$update trips set remarks = 'in progress'
    where id = '00000000-0000-0000-0000-00000000c001'$$,
  'driver may update their own OPEN trip (FR-29)'
);

-- ---------------------------------------------------------------------------
-- Spec EC-02 / FR-14: one open trip at a time
-- ---------------------------------------------------------------------------
select throws_ok(
  $$insert into trips (vehicle_id, driver_id, start_odometer_km)
    values ('00000000-0000-0000-0000-00000000a040',
            '00000000-0000-0000-0000-0000000000d1', 150000)$$,
  '23505',
  null,
  'a driver may not open a second trip while one is open (FR-14 / BRD 11)'
);

-- ---------------------------------------------------------------------------
-- A closed trip is no longer the driver's to change (ARCHITECTURE 8, Conflicts)
-- ---------------------------------------------------------------------------
set local role postgres;
update trips
set status = 'closed', end_at = now(), end_odometer_km = 100800
where id = '00000000-0000-0000-0000-00000000c001';

select tests.authenticate_as('00000000-0000-0000-0000-0000000000d1');

select is(
  tests.rows_changed($$update trips set remarks = 'late edit'
    where id = '00000000-0000-0000-0000-00000000c001'$$),
  0,
  'driver may NOT update a CLOSED trip -- corrections go to the manager'
);

select ok(
  (select count(*) from trips where id = '00000000-0000-0000-0000-00000000c001') = 1,
  'driver may still READ their own closed trip (BRD FR-USR-04, own history)'
);

-- ---------------------------------------------------------------------------
-- FR-16: trip close raised the vehicle odometer
-- ---------------------------------------------------------------------------
set local role postgres;
select is(
  (select current_odometer_km from vehicles
    where id = '00000000-0000-0000-0000-00000000a001'),
  100800,
  'closing a trip raises vehicles.current_odometer_km (FR-16 / AC-D6)'
);

-- ---------------------------------------------------------------------------
-- EC-01 / FR-15: a backwards reading is stored and flagged, never rejected
-- ---------------------------------------------------------------------------
insert into trips (id, vehicle_id, driver_id, start_odometer_km, status, end_at, end_odometer_km)
values ('00000000-0000-0000-0000-00000000c003',
        '00000000-0000-0000-0000-00000000a001',
        '00000000-0000-0000-0000-0000000000d1',
        90000, 'closed', now(), 90500);

select is(
  (select current_odometer_km from vehicles
    where id = '00000000-0000-0000-0000-00000000a001'),
  100800,
  'a lower reading does not lower the vehicle odometer (FR-16 / AC-D6)'
);

select ok(
  exists (
    select 1 from alerts
    where alert_type = 'data_quality'
      and source_id = '00000000-0000-0000-0000-00000000c003'
      and cleared_at is null
  ),
  'a backwards reading raises a data_quality alert instead of failing (EC-01)'
);

-- ---------------------------------------------------------------------------
-- Issues: a driver creates their own and reads only their own
-- ---------------------------------------------------------------------------
-- Since 0017 a driver reports against their own open trip on that vehicle,
-- and c001 was closed above, so d1 is put on a fresh trip first.
set local role postgres;
insert into trips (id, vehicle_id, driver_id, start_odometer_km, status)
values ('00000000-0000-0000-0000-00000000c041', '00000000-0000-0000-0000-00000000a001',
        '00000000-0000-0000-0000-0000000000d1', 100800, 'open');

select tests.authenticate_as('00000000-0000-0000-0000-0000000000d1');

select lives_ok(
  $$insert into issues
      (id, vehicle_id, trip_id, reported_by, severity, description, category)
    values ('00000000-0000-0000-0000-00000000f001',
            '00000000-0000-0000-0000-00000000a001',
            '00000000-0000-0000-0000-00000000c041',
            '00000000-0000-0000-0000-0000000000d1',
            'major', 'Engine warning light and loss of power', 'engine')$$,
  'driver may report an issue (BRD FR-BRK-01)'
);

select throws_ok(
  $$insert into issues (vehicle_id, reported_by, severity, description)
    values ('00000000-0000-0000-0000-00000000a001',
            '00000000-0000-0000-0000-0000000000d2', 'minor', 'Not mine to file')$$,
  '42501',
  null,
  'driver may NOT report an issue as another driver'
);

-- ---------------------------------------------------------------------------
-- FR-21 and BRD FR-BRK-04: a major issue breaks the vehicle down and alerts
-- ---------------------------------------------------------------------------
set local role postgres;

select is(
  (select status from vehicles where id = '00000000-0000-0000-0000-00000000a001'),
  'broken_down'::vehicle_status,
  'a major issue sets the vehicle to broken_down (FR-21)'
);

select ok(
  exists (
    select 1 from alerts
    where alert_type = 'issue_reported'
      and source_id = '00000000-0000-0000-0000-00000000f001'
      and cleared_at is null
  ),
  'a major issue raises an immediate alert for the Fleet Manager (BRD FR-BRK-04)'
);

-- ---------------------------------------------------------------------------
-- FR-20: logging the repair resolves the issue
-- ---------------------------------------------------------------------------
insert into maintenance_records
  (vehicle_id, issue_id, record_type, category, odometer_km, work_done, labour_cost)
values
  ('00000000-0000-0000-0000-00000000a001',
   '00000000-0000-0000-0000-00000000f001',
   'repair', 'engine', 100900, 'Replaced injector', 300.00);

select is(
  (select status from issues where id = '00000000-0000-0000-0000-00000000f001'),
  'resolved'::issue_status,
  'saving a maintenance record against an issue resolves it (FR-20 / BRD FR-BRK-06)'
);

-- ---------------------------------------------------------------------------
-- Alerts: a driver sees only their own vehicle's
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000d2');

select is(
  (select count(*) from alerts
    where vehicle_id = '00000000-0000-0000-0000-00000000a001'),
  0::bigint,
  'driver 2 sees no alerts for a vehicle they are not driving'
);

select * from finish();
rollback;
