-- 030_rls_maintenance.sql
-- Change 001-foundation-auth-shell / T8
-- RLS on maintenance_records, maintenance_parts, audit_log.
-- ARCHITECTURE.md 6.2 "Maintenance records" row.
-- NOT YET EXECUTED -- see 010_helpers.sql.

begin;
select plan(10);
select tests.seed_fixtures();

-- ---------------------------------------------------------------------------
-- Owner: read only. The Owner reviews cost, they do not log repairs.
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-00000000000f');

select lives_ok(
  $$select count(*) from maintenance_records$$,
  'owner may read maintenance records'
);

select throws_ok(
  $$insert into maintenance_records (vehicle_id, record_type, odometer_km)
    values ('00000000-0000-0000-0000-00000000a001', 'repair', 100500)$$,
  '42501',
  null,
  'owner may NOT create a maintenance record'
);

-- ---------------------------------------------------------------------------
-- Fleet Manager: full control.
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');

select lives_ok(
  $$insert into maintenance_records
      (id, vehicle_id, record_type, category, service_type, odometer_km, labour_cost, parts_cost)
    values ('00000000-0000-0000-0000-00000000e001',
            '00000000-0000-0000-0000-00000000a001',
            'service', 'engine', 'engine_oil', 100500, 120.00, 80.00)$$,
  'fleet manager may create a maintenance record'
);

select is(
  (select total_cost from maintenance_records
    where id = '00000000-0000-0000-0000-00000000e001'),
  200.00::numeric(12,2),
  'total_cost is generated from labour_cost + parts_cost (design decision 7)'
);

select lives_ok(
  $$delete from maintenance_records where id = '00000000-0000-0000-0000-00000000e001'$$,
  'fleet manager may delete a maintenance record'
);

-- ---------------------------------------------------------------------------
-- Editor: read and write, no delete.
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000e1');

select lives_ok(
  $$insert into maintenance_records
      (id, vehicle_id, record_type, odometer_km, labour_cost)
    values ('00000000-0000-0000-0000-00000000e002',
            '00000000-0000-0000-0000-00000000a001', 'repair', 100600, 50.00)$$,
  'editor may create a maintenance record'
);

select throws_ok(
  $$delete from maintenance_records where id = '00000000-0000-0000-0000-00000000e002'$$,
  '42501',
  null,
  'editor may NOT delete a maintenance record'
);

-- ---------------------------------------------------------------------------
-- Driver: nothing. Deny by default -- no policy exists for this role.
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000d1');

select is(
  tests.visible_count('maintenance_records'),
  0,
  'driver sees no maintenance records'
);

select throws_ok(
  $$insert into maintenance_records (vehicle_id, record_type, odometer_km)
    values ('00000000-0000-0000-0000-00000000a001', 'repair', 100700)$$,
  '42501',
  null,
  'driver may NOT create a maintenance record (they report an issue instead)'
);

-- ---------------------------------------------------------------------------
-- audit_log: readable by the console roles, forgeable by nobody.
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');

select throws_ok(
  $$insert into audit_log (table_name, action) values ('vehicles', 'delete')$$,
  '42501',
  null,
  'nobody may forge an audit entry -- this is what makes the trail worth having'
);

select * from finish();
rollback;
