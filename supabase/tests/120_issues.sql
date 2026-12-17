-- 120_issues.sql
-- Change 006-issue-reporting / T2. Spec AC-1 … AC-7.
--
-- Actors: d2 driver (on trip c120 in a002, set up here), d1 driver (fixture
-- trip c001 in a001), f1 fleet manager.
-- Issues: i1 ...1201 minor, i2 ...1202 minor fixed by driver,
--         i3 ...1203 minor inserted as 'acknowledged', i4 ...1204 vehicle_stopped.

begin;
select plan(23);
select tests.seed_fixtures();

insert into trips (id, vehicle_id, driver_id, start_odometer_km, status)
values ('00000000-0000-0000-0000-00000000c120', '00000000-0000-0000-0000-00000000a002',
        '00000000-0000-0000-0000-0000000000d2', 200000, 'open');

-- ---------------------------------------------------------------------------
-- AC-1: a driver reports on their own open trip
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000d2');

select lives_ok(
  $$insert into issues (id, vehicle_id, trip_id, reported_by, severity, description)
    values ('00000000-0000-0000-0000-000000001201', '00000000-0000-0000-0000-00000000a002',
            '00000000-0000-0000-0000-00000000c120', '00000000-0000-0000-0000-0000000000d2',
            'minor', 'Mirror loose')$$,
  'AC-1: a driver reports on their own open trip'
);
select is(
  (select status from issues where id = '00000000-0000-0000-0000-000000001201'),
  'reported'::issue_status,
  'AC-1: it starts at reported'
);

-- ---------------------------------------------------------------------------
-- AC-2: refused outside their own trip
-- ---------------------------------------------------------------------------
select throws_ok(
  $$insert into issues (vehicle_id, trip_id, reported_by, severity, description)
    values ('00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-00000000c120',
            '00000000-0000-0000-0000-0000000000d2', 'minor', 'Wrong truck')$$,
  '42501', null, 'AC-2: a vehicle that is not the trip''s is refused'
);
select throws_ok(
  $$insert into issues (vehicle_id, trip_id, reported_by, severity, description)
    values ('00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-00000000c001',
            '00000000-0000-0000-0000-0000000000d2', 'minor', 'Someone else''s trip')$$,
  '42501', null, 'AC-2: another driver''s trip is refused'
);
select throws_ok(
  $$insert into issues (vehicle_id, trip_id, reported_by, severity, description)
    values ('00000000-0000-0000-0000-00000000a002', null,
            '00000000-0000-0000-0000-0000000000d2', 'minor', 'No trip')$$,
  '42501', null, 'AC-2: a report with no trip is refused'
);

-- ---------------------------------------------------------------------------
-- AC-4: the insert guard
-- ---------------------------------------------------------------------------
select lives_ok(
  $$insert into issues (id, vehicle_id, trip_id, reported_by, severity, category, description,
                        fixed_by_driver, driver_fix_notes, driver_cost)
    values ('00000000-0000-0000-0000-000000001202', '00000000-0000-0000-0000-00000000a002',
            '00000000-0000-0000-0000-00000000c120', '00000000-0000-0000-0000-0000000000d2',
            'minor', 'tyres', 'Flat tyre', true, 'Changed the wheel', 25)$$,
  'AC-4: a minor driver fix is accepted'
);
select is(
  (select status from issues where id = '00000000-0000-0000-0000-000000001202'),
  'resolved'::issue_status,
  'AC-4: a minor driver fix is saved resolved'
);
select throws_ok(
  $$insert into issues (vehicle_id, trip_id, reported_by, severity, description, fixed_by_driver)
    values ('00000000-0000-0000-0000-00000000a002', '00000000-0000-0000-0000-00000000c120',
            '00000000-0000-0000-0000-0000000000d2', 'major', 'Brakes, fixed myself', true)$$,
  '22023', null, 'AC-4: a major issue cannot be fixed by the driver'
);
select lives_ok(
  $$insert into issues (id, vehicle_id, trip_id, reported_by, severity, description, status)
    values ('00000000-0000-0000-0000-000000001203', '00000000-0000-0000-0000-00000000a002',
            '00000000-0000-0000-0000-00000000c120', '00000000-0000-0000-0000-0000000000d2',
            'minor', 'Wiper squeaks', 'acknowledged')$$,
  'AC-4: a driver insert naming another status is accepted'
);
select is(
  (select status from issues where id = '00000000-0000-0000-0000-000000001203'),
  'reported'::issue_status,
  'AC-4: but a driver''s report always starts at reported'
);

-- ---------------------------------------------------------------------------
-- AC-7: a vehicle-stopped report breaks the vehicle down and alerts
-- ---------------------------------------------------------------------------
select lives_ok(
  $$insert into issues (id, vehicle_id, trip_id, reported_by, severity, category, description)
    values ('00000000-0000-0000-0000-000000001204', '00000000-0000-0000-0000-00000000a002',
            '00000000-0000-0000-0000-00000000c120', '00000000-0000-0000-0000-0000000000d2',
            'vehicle_stopped', 'engine', 'Engine stopped on the A1')$$,
  'AC-7: the driver reports a vehicle-stopped issue'
);
select tests.clear_authentication();
select is(
  (select status from vehicles where id = '00000000-0000-0000-0000-00000000a002'),
  'broken_down'::vehicle_status,
  'AC-7: the vehicle is broken_down'
);
select is(
  (select count(*) from alerts
    where alert_type = 'issue_reported' and source_id = '00000000-0000-0000-0000-000000001204'
      and cleared_at is null),
  1::bigint,
  'AC-7: one open issue_reported alert'
);

-- ---------------------------------------------------------------------------
-- AC-5: forward-only status, as the fleet manager
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');
select is(
  tests.rows_changed($$update issues set status = 'in_progress'
                       where id = '00000000-0000-0000-0000-000000001201'$$),
  1,
  'AC-5: reported to in_progress (a skip) is accepted'
);
select throws_ok(
  $$update issues set status = 'acknowledged' where id = '00000000-0000-0000-0000-000000001201'$$,
  '22023', null, 'AC-5: in_progress back to acknowledged is refused'
);
select throws_ok(
  $$update issues set status = 'reported' where id = '00000000-0000-0000-0000-000000001202'$$,
  '22023', null, 'AC-5: resolved back to reported is refused'
);

-- AC-7, continued: resolving returns the vehicle and clears the alert.
select is(
  tests.rows_changed($$update issues set status = 'resolved'
                       where id = '00000000-0000-0000-0000-000000001204'$$),
  1,
  'AC-7: the fleet manager resolves the stopped vehicle''s issue'
);
select tests.clear_authentication();
select is(
  (select status from vehicles where id = '00000000-0000-0000-0000-00000000a002'),
  'on_trip'::vehicle_status,
  'AC-7: the vehicle is back on_trip'
);
select is(
  (select count(*) from alerts
    where alert_type = 'issue_reported' and source_id = '00000000-0000-0000-0000-000000001204'
      and cleared_at is null),
  0::bigint,
  'AC-7: the alert is cleared'
);

-- ---------------------------------------------------------------------------
-- AC-6: a repair still resolves an acknowledged issue through the guard
-- ---------------------------------------------------------------------------
update issues set status = 'acknowledged' where id = '00000000-0000-0000-0000-000000001203';
insert into maintenance_records (vehicle_id, issue_id, record_type, category, odometer_km, work_done)
values ('00000000-0000-0000-0000-00000000a002', '00000000-0000-0000-0000-000000001203',
        'repair', 'body', 200050, 'New wiper blade');
select is(
  (select status from issues where id = '00000000-0000-0000-0000-000000001203'),
  'resolved'::issue_status,
  'AC-6: saving a linked repair resolves an acknowledged issue'
);

-- ---------------------------------------------------------------------------
-- AC-3 / AC-2: after the trip closes, a replay passes and a new report does not
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000d2');
update trips set end_at = now(), end_odometer_km = 200300, status = 'closed'
where id = '00000000-0000-0000-0000-00000000c120';

select lives_ok(
  $$insert into issues (id, vehicle_id, trip_id, reported_by, severity, description)
    values ('00000000-0000-0000-0000-000000001201', '00000000-0000-0000-0000-00000000a002',
            '00000000-0000-0000-0000-00000000c120', '00000000-0000-0000-0000-0000000000d2',
            'minor', 'Mirror loose')
    on conflict (id) do nothing$$,
  'AC-3: replaying a synced report after the trip closed is accepted'
);
select is(
  (select count(*) from issues where id = '00000000-0000-0000-0000-000000001201'),
  1::bigint,
  'AC-3: the replay added nothing'
);
select throws_ok(
  $$insert into issues (vehicle_id, trip_id, reported_by, severity, description)
    values ('00000000-0000-0000-0000-00000000a002', '00000000-0000-0000-0000-00000000c120',
            '00000000-0000-0000-0000-0000000000d2', 'minor', 'After the trip')$$,
  '42501', null, 'AC-2: a new report on a closed trip is refused'
);

select * from finish();
rollback;
