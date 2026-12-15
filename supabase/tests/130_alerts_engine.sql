-- 130_alerts_engine.sql
-- Change 007-service-rules-alerts / T2. Spec AC-1, AC-2, AC-4 … AC-9.
--
-- Vehicles a130 and a131 use their own vehicle_type 'test130', so the rules
-- below touch nothing else. Rule r1 is a type rule (oil130, 20,000 km);
-- rule r2 is a vehicle-level override on a130 (oil130, 50,000 km).
-- Alerts x1..x4 are raised by hand (source_table 'tests') for acknowledgement.

begin;
select plan(43);
select tests.seed_fixtures();

insert into vehicles (id, registration_no, make, model, vehicle_type, fuel_type,
                      current_odometer_km, purchase_date)
values
  ('00000000-0000-0000-0000-00000000a130', 'TEST-130', 'Volvo', 'FH', 'test130', 'diesel', 25000, current_date),
  ('00000000-0000-0000-0000-00000000a131', 'TEST-131', 'Volvo', 'FH', 'test130', 'diesel', 25000, current_date);

-- Open service_due alerts on a vehicle.
create or replace function pg_temp.open_service_alerts(p_vehicle uuid)
returns bigint language sql as $$
  select count(*) from alerts
  where vehicle_id = p_vehicle and alert_type = 'service_due' and cleared_at is null
$$;

create or replace function pg_temp.level_of(p_vehicle uuid)
returns alert_level language sql as $$
  select s.level from service_status s
  join service_rules r on r.id = s.service_rule_id
  where s.vehicle_id = p_vehicle and r.service_type = 'oil130'
$$;

-- ---------------------------------------------------------------------------
-- FR-3: inserting a rule recomputes its vehicles at once
-- ---------------------------------------------------------------------------
insert into service_rules (id, vehicle_type, service_type, interval_km)
values ('00000000-0000-0000-0000-000000013001', 'test130', 'oil130', 20000);

select is(pg_temp.level_of('00000000-0000-0000-0000-00000000a130'), 'overdue'::alert_level,
  'FR-3: a new type rule is evaluated without any other write');
select is(pg_temp.open_service_alerts('00000000-0000-0000-0000-00000000a131'), 1::bigint,
  'FR-3: and raises its alert on every vehicle of the type');

-- ---------------------------------------------------------------------------
-- AC-4: deactivating clears; reactivating restores
-- ---------------------------------------------------------------------------
update service_rules set is_active = false where id = '00000000-0000-0000-0000-000000013001';

select is(pg_temp.open_service_alerts('00000000-0000-0000-0000-00000000a130'), 0::bigint,
  'AC-4: deactivating a type rule clears its alert');
select is(
  (select count(*) from service_status where service_rule_id = '00000000-0000-0000-0000-000000013001'),
  0::bigint, 'AC-4: and removes its status rows');
select ok(
  exists (select 1 from alerts where vehicle_id = '00000000-0000-0000-0000-00000000a130'
          and alert_type = 'service_due' and cleared_at is not null),
  'AC-4: the cleared alert stays as history');

update service_rules set is_active = true where id = '00000000-0000-0000-0000-000000013001';

select is(pg_temp.open_service_alerts('00000000-0000-0000-0000-00000000a130'), 1::bigint,
  'AC-4: reactivating raises it again');

-- ---------------------------------------------------------------------------
-- AC-5: a vehicle-level override replaces the type rule on that vehicle only
-- ---------------------------------------------------------------------------
insert into service_rules (id, vehicle_id, service_type, interval_km)
values ('00000000-0000-0000-0000-000000013002', '00000000-0000-0000-0000-00000000a130', 'oil130', 50000);

select is(
  (select service_rule_id from service_status where vehicle_id = '00000000-0000-0000-0000-00000000a130'),
  '00000000-0000-0000-0000-000000013002'::uuid,
  'AC-5: a130 now has only the override''s status row');
select is(pg_temp.level_of('00000000-0000-0000-0000-00000000a130'), 'ok'::alert_level,
  'AC-5: evaluated at the override''s interval');
select is(pg_temp.open_service_alerts('00000000-0000-0000-0000-00000000a130'), 0::bigint,
  'AC-5: the overridden rule''s alert is cleared');
select is(pg_temp.open_service_alerts('00000000-0000-0000-0000-00000000a131'), 1::bigint,
  'AC-5: the other vehicle of the type keeps it');

-- ---------------------------------------------------------------------------
-- AC-6: thresholds re-level without another write; jobs.* does not
-- ---------------------------------------------------------------------------
-- 47,000 against a 50,000 due point: ok at 2,000 km, upcoming at 5,000 km.
update vehicles set current_odometer_km = 47000 where id = '00000000-0000-0000-0000-00000000a130';

insert into settings (key, value) values ('jobs.weekly_last_run', to_jsonb(now()))
on conflict (key) do update set value = excluded.value;
select is(pg_temp.level_of('00000000-0000-0000-0000-00000000a130'), 'ok'::alert_level,
  'AC-6: a jobs.* write does not run the sweep');

update settings set value = '5000' where key = 'alert.upcoming_km';
select is(pg_temp.level_of('00000000-0000-0000-0000-00000000a130'), 'upcoming'::alert_level,
  'AC-6: changing alert.upcoming_km re-levels at once');

update settings set value = '2000' where key = 'alert.upcoming_km';

-- EC-2: removing the override brings the type rule back.
update service_rules set is_active = false where id = '00000000-0000-0000-0000-000000013002';
select is(
  (select service_rule_id from service_status where vehicle_id = '00000000-0000-0000-0000-00000000a130'),
  '00000000-0000-0000-0000-000000013001'::uuid,
  'EC-2: deactivating the override restores the type rule');

-- FR-3: deleting a rule clears its alerts before the cascade removes the rows.
delete from service_rules where id = '00000000-0000-0000-0000-000000013001';
select is(pg_temp.open_service_alerts('00000000-0000-0000-0000-00000000a131'), 0::bigint,
  'FR-3: deleting a rule leaves no open alert behind');

-- ---------------------------------------------------------------------------
-- AC-7: closing a trip clears its stale-trip alert
-- ---------------------------------------------------------------------------
insert into trips (id, vehicle_id, driver_id, start_at, start_odometer_km, status)
values ('00000000-0000-0000-0000-00000000c130', '00000000-0000-0000-0000-00000000a131',
        '00000000-0000-0000-0000-0000000000d2', now() - interval '10 days', 25000, 'open');

select fn_weekly_stale_trip_sweep();
select ok(
  exists (select 1 from alerts where source_id = '00000000-0000-0000-0000-00000000c130'
          and alert_type = 'open_trip_stale' and cleared_at is null),
  'AC-7: the weekly sweep flags a trip open for ten days');

update trips set status = 'closed', end_at = now(), end_odometer_km = 25500
where id = '00000000-0000-0000-0000-00000000c130';
select ok(
  not exists (select 1 from alerts where source_id = '00000000-0000-0000-0000-00000000c130'
              and alert_type = 'open_trip_stale' and cleared_at is null),
  'AC-7: closing the trip clears it');

-- ---------------------------------------------------------------------------
-- AC-8 / AC-9: acknowledging
-- ---------------------------------------------------------------------------
select fn_raise_alert('data_quality', '00000000-0000-0000-0000-00000000a130', 'tests',
                      '00000000-0000-0000-0000-0000000013e1', 'due', 'x1');
select fn_raise_alert('data_quality', '00000000-0000-0000-0000-00000000a130', 'tests',
                      '00000000-0000-0000-0000-0000000013e2', 'due', 'x2');
select fn_raise_alert('data_quality', '00000000-0000-0000-0000-00000000a130', 'tests',
                      '00000000-0000-0000-0000-0000000013e3', 'due', 'x3');
select fn_raise_alert('data_quality', '00000000-0000-0000-0000-00000000a130', 'tests',
                      '00000000-0000-0000-0000-0000000013e4', 'due', 'x4');
select fn_clear_alerts_for_source('data_quality', 'tests', '00000000-0000-0000-0000-0000000013e4');

create or replace function pg_temp.alert_id(p_title text)
returns uuid language sql as $$ select id from alerts where source_table = 'tests' and title = $1 $$;

select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');
select is(fn_acknowledge_alerts(array[pg_temp.alert_id('x1')]), 1,
  'AC-8: the fleet manager acknowledges');
select tests.authenticate_as('00000000-0000-0000-0000-00000000000f');
select is(fn_acknowledge_alerts(array[pg_temp.alert_id('x2')]), 1,
  'AC-8: the owner acknowledges');
select tests.authenticate_as('00000000-0000-0000-0000-0000000000e1');
select is(fn_acknowledge_alerts(array[pg_temp.alert_id('x3')]), 1,
  'AC-8: the editor acknowledges');
select is(
  (select acknowledged_by from alerts where id = pg_temp.alert_id('x3')),
  '00000000-0000-0000-0000-0000000000e1'::uuid,
  'AC-8: acknowledged_by is the caller');

select is(
  tests.rows_changed($$update alerts set level = 'ok' where source_table = 'tests'$$), 0,
  'AC-8: an editor can no longer update alerts directly');
select is(
  tests.rows_changed($$update alerts set acknowledged_by = auth.uid(), acknowledged_at = now()
                       where source_table = 'tests'$$), 0,
  'AC-8: not even the acknowledgement columns');

select is(fn_acknowledge_alerts(array[pg_temp.alert_id('x1')]), 0,
  'AC-9: acknowledging twice changes nothing');
select is(fn_acknowledge_alerts(array[pg_temp.alert_id('x4')]), 0,
  'AC-9: a cleared alert is not acknowledged');
select is(fn_acknowledge_alerts('{}'), 0, 'EC-6: an empty list returns 0');

select tests.authenticate_as('00000000-0000-0000-0000-0000000000d1');
select throws_ok($$select fn_acknowledge_alerts('{}')$$, '42501', null,
  'AC-8: a driver is refused');
select tests.authenticate_as('00000000-0000-0000-0000-0000000000da');
select throws_ok($$select fn_acknowledge_alerts('{}')$$, '42501', null,
  'AC-8: an inactive manager is refused');
select tests.authenticate_as_anon();
select throws_ok($$select fn_acknowledge_alerts('{}')$$, '42501', null,
  'AC-8: anon is refused');
select tests.clear_authentication();

-- AC-9 / FR-7: escalation un-acknowledges.
select fn_raise_alert('data_quality', '00000000-0000-0000-0000-00000000a130', 'tests',
                      '00000000-0000-0000-0000-0000000013e1', 'overdue', 'x1');
select is((select acknowledged_at from alerts where id = pg_temp.alert_id('x1')), null,
  'AC-9: an acknowledged alert that escalates is raised again');

-- ---------------------------------------------------------------------------
-- AC-1 / AC-2: the timing rules (Rome is UTC+1 in December, UTC+2 in July)
-- ---------------------------------------------------------------------------
create or replace function pg_temp.stamp(p_key text, p_at timestamptz)
returns void language sql as $$
  insert into settings (key, value) values (p_key, to_jsonb(p_at))
  on conflict (key) do update set value = excluded.value
$$;

-- Wednesday 16 Dec, 02:30 in Rome.
select pg_temp.stamp('jobs.nightly_last_run', '2026-12-16 00:30+00');
select pg_temp.stamp('jobs.weekly_last_run',  '2026-12-15 01:30+00');
select is(fn_run_scheduled_jobs('2026-12-16 01:30+00'),
  '{"nightly": true, "weekly": false}'::jsonb,
  'AC-1: at 02:xx Rome the nightly sweep runs; not Monday, so no weekly');
select is(
  (select (value #>> '{}')::timestamptz from settings where key = 'jobs.nightly_last_run'),
  '2026-12-16 01:30+00'::timestamptz,
  'AC-1: and stamps jobs.nightly_last_run');

select is(fn_run_scheduled_jobs('2026-12-16 13:00+00'),
  '{"nightly": false, "weekly": false}'::jsonb,
  'AC-1: at 14:00 Rome with a fresh stamp nothing runs');

select pg_temp.stamp('jobs.nightly_last_run', '2026-12-15 07:00+00');
select is(fn_run_scheduled_jobs('2026-12-16 13:00+00') -> 'nightly', 'true'::jsonb,
  'AC-1: a stamp 30 hours old catches up');

select is(fn_run_scheduled_jobs('2026-07-15 00:30+00') -> 'nightly', 'true'::jsonb,
  'AC-1: 00:30 UTC in July is 02:30 in Rome (summer time)');

-- Monday 21 Dec, 02:15 in Rome.
select pg_temp.stamp('jobs.weekly_last_run', '2026-12-20 01:15+00');
select is(fn_run_scheduled_jobs('2026-12-21 01:15+00') -> 'weekly', 'true'::jsonb,
  'AC-2: Monday 02:xx Rome runs the weekly sweep');
select is(fn_run_scheduled_jobs('2026-12-22 13:00+00') -> 'weekly', 'false'::jsonb,
  'AC-2: Tuesday afternoon with a fresh stamp does not');

select pg_temp.stamp('jobs.weekly_last_run', '2026-12-13 13:00+00');
select is(fn_run_scheduled_jobs('2026-12-22 13:00+00') -> 'weekly', 'true'::jsonb,
  'AC-2: a stamp nine days old catches up');

-- ---------------------------------------------------------------------------
-- 0019 / FR-6: no client can reach the alert-writing functions
-- ---------------------------------------------------------------------------
create or replace function pg_temp.client_can_run(p_sig text)
returns boolean language sql as $$
  select has_function_privilege('anon', p_sig, 'execute')
      or has_function_privilege('authenticated', p_sig, 'execute')
$$;

select ok(not pg_temp.client_can_run('fn_raise_alert(alert_type, uuid, text, uuid, alert_level, text, text)'),
  'FR-6: clients cannot call fn_raise_alert');
select ok(not pg_temp.client_can_run('fn_clear_alerts_for_source(alert_type, text, uuid)'),
  'FR-6: clients cannot call fn_clear_alerts_for_source');
select ok(not pg_temp.client_can_run('fn_sync_document_alerts(uuid, doc_type)'),
  'FR-6: clients cannot call fn_sync_document_alerts');
select ok(not pg_temp.client_can_run('recalc_service_status(uuid)'),
  'FR-6: clients cannot call recalc_service_status');
select ok(not pg_temp.client_can_run('fn_nightly_alert_sweep()'),
  'FR-6: clients cannot call fn_nightly_alert_sweep');
select ok(not pg_temp.client_can_run('fn_weekly_stale_trip_sweep()'),
  'FR-6: clients cannot call fn_weekly_stale_trip_sweep');

select * from finish();
rollback;
