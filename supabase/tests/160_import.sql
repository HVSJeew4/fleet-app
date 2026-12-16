-- 160_import.sql
-- Change 010-excel-import-demo-polish / T2. Spec AC-3 … AC-7, EC-1, EC-3, EC-6 … EC-8. 63 assertions.
--
-- Fixtures: vehicle type 'test160' with one rule, engine_oil (10,000 km / 12 months).
-- The "good" file:
--   Vehicles     TEST-161 (odo 50,000), TEST-162 (odo 30,000, VIN VIN-T162)
--   Documents    TEST-161 insurance ref INS-161 expires 2099-01-01
--                TEST-162 road_tax expired 2000-01-01           (raises an alert)
--   Maintenance  TEST-161, deliberately unsorted:
--                  2000-06-01 service "Engine Oil" 40,000 km    (latest)
--                  2000-01-01 service engine_oil   30,000 km
--                  2000-03-01 repair brakes        35,000 km, labour 100 + parts 50
--   Parts        T160-P1 opening 5, minimum 10                  (new, low stock)
--                OF-TEST (fixture part, exists)                 (skipped, warning)
-- Expected: vehicles 2, documents 2, maintenance 3, parts new 1 / skipped 1;
-- TEST-161 engine_oil last done 2000-06-01 at 40,000 km.

begin;
select plan(63);
select tests.seed_fixtures();

insert into service_rules (vehicle_type, service_type, interval_km, interval_months)
values ('test160', 'engine_oil', 10000, 12);

create temp table t160 (k text primary key, j jsonb);
create temp table t160r (k text primary key, r jsonb);
create temp table t160n (k text primary key, n bigint);
grant all on t160, t160r, t160n to authenticated, anon;

insert into t160n values ('vehicles_before', (select count(*) from vehicles)),
                         ('parts_before', (select count(*) from parts)),
                         ('movements_before', (select count(*) from stock_movements)),
                         ('runs_before', (select count(*) from import_runs));

insert into t160 values ('good', $j${
  "vehicles": [
    {"_row": 2, "registration_no": "TEST-161", "make": "Iveco", "model": "S-Way", "vehicle_type": "test160",
     "fuel_type": "diesel", "year": "2020", "current_odometer_km": "50000"},
    {"_row": 3, "registration_no": "test-162 ", "make": "Volvo", "model": "FH", "vehicle_type": "test160",
     "fuel_type": "diesel", "vin": "VIN-T162", "current_odometer_km": "30000"}],
  "documents": [
    {"_row": 2, "registration_no": "TEST-161", "doc_type": "insurance", "reference_no": "INS-161", "expiry_date": "2099-01-01"},
    {"_row": 3, "registration_no": "TEST-162", "doc_type": "road_tax", "expiry_date": "2000-01-01"}],
  "maintenance": [
    {"_row": 2, "registration_no": "TEST-161", "date": "2000-06-01", "odometer_km": "40000", "record_type": "service",
     "category": "engine", "service_type": "Engine Oil", "performed_by": "in_house"},
    {"_row": 3, "registration_no": "TEST-161", "date": "2000-01-01", "odometer_km": "30000", "record_type": "service",
     "category": "engine", "service_type": "engine_oil", "performed_by": "external", "garage_name": "Officina T"},
    {"_row": 4, "registration_no": "TEST-161", "date": "2000-03-01", "odometer_km": "35000", "record_type": "repair",
     "category": "brakes", "performed_by": "in_house", "labour_cost": "100", "parts_cost": "50"}],
  "parts": [
    {"_row": 2, "part_no": "T160-P1", "name": "T160 filter", "category": "engine", "unit": "pcs",
     "unit_cost": "12.5", "min_stock": "10", "opening_stock": "5"},
    {"_row": 3, "part_no": "of-test", "name": "Oil filter (renamed)", "category": "engine", "unit": "pcs", "unit_cost": "25"}]
}$j$);

-- ---------------------------------------------------------------------------
-- AC-3: the dry run reports and writes nothing
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');
insert into t160r values ('dry', fn_import('good.xlsx', (select j from t160 where k = 'good'), true));
select tests.clear_authentication();

select is((select r->>'ok' from t160r where k = 'dry'), 'true', 'AC-3: dry run of a valid file is ok');
select is((select r->'errors' from t160r where k = 'dry'), '[]'::jsonb, 'AC-3: dry run has no errors');
select is((select r#>>'{counts,vehicles,new}' from t160r where k = 'dry'), '2', 'AC-3: 2 new vehicles');
select is((select r#>>'{counts,maintenance,new}' from t160r where k = 'dry'), '3', 'AC-3: 3 maintenance rows');
select is((select r#>>'{counts,parts,new}' || '/' || (r#>>'{counts,parts,skipped}') from t160r where k = 'dry'), '1/1',
  'AC-3: parts 1 new, 1 skipped');
select ok((select r->'warnings' @> '[{"code":"part_exists_skipped","row":3}]' from t160r where k = 'dry'),
  'AC-3: the existing part is a warning, naming its row');
select ok((select (r->'warnings'->0->>'detail') like '%name%' from t160r where k = 'dry'),
  'AC-3: the warning names the differing field');
select is((select r->>'run_id' from t160r where k = 'dry'), null, 'AC-3: a dry run has no run id');
select is((select count(*) from vehicles where registration_no in ('TEST-161', 'TEST-162')), 0::bigint,
  'AC-3: a dry run writes no vehicles');
select is((select count(*) from import_runs), (select n from t160n where k = 'runs_before'),
  'AC-3: a dry run writes no run');
select is((select count(*) from stock_movements), (select n from t160n where k = 'movements_before'),
  'AC-3: a dry run writes no ledger entry');

-- ---------------------------------------------------------------------------
-- AC-4: the real run
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');
insert into t160r values ('run', fn_import('good.xlsx', (select j from t160 where k = 'good'), false));
select tests.clear_authentication();

select is((select r->>'ok' from t160r where k = 'run'), 'true', 'AC-4: the import succeeds');
select isnt((select r->>'run_id' from t160r where k = 'run'), null, 'AC-4: it returns a run id');
select is((select count(*) from vehicles where import_run_id = (select (r->>'run_id')::uuid from t160r where k = 'run')),
  2::bigint, 'AC-4: both vehicles are stamped with the run');
select is((select registration_no from vehicles where vin = 'VIN-T162'), 'TEST-162',
  'AC-4: registrations are trimmed and upper-cased');
select is((select count(*) from vehicle_documents where import_run_id = (select (r->>'run_id')::uuid from t160r where k = 'run')),
  2::bigint, 'AC-4: both documents are stamped');
select is((select count(*) from maintenance_records where import_run_id = (select (r->>'run_id')::uuid from t160r where k = 'run')),
  3::bigint, 'AC-4: all three maintenance rows are stamped');
select is((select count(*) from maintenance_records m join vehicles v on v.id = m.vehicle_id
           where v.registration_no = 'TEST-161' and m.record_type = 'service' and m.service_type = 'engine_oil'),
  2::bigint, 'AC-4: the label "Engine Oil" is stored as the key engine_oil');
select is((select total_cost from maintenance_records m join vehicles v on v.id = m.vehicle_id
           where v.registration_no = 'TEST-161' and m.record_type = 'repair'), 150.00::numeric,
  'AC-4: costs are stored');
select is((select qty_in_stock from parts where part_no = 'T160-P1'), 5.00::numeric,
  'AC-4: the new part holds its opening stock');
select is((select count(*) from stock_movements s join parts p on p.id = s.part_id
           where p.part_no = 'T160-P1' and s.source = 'opening_balance' and s.quantity = 5),
  1::bigint, 'AC-4: the opening stock is a ledger movement');
select is((select count(*) from alerts where alert_type = 'low_stock' and cleared_at is null
           and source_id = (select id from parts where part_no = 'T160-P1')),
  1::bigint, 'AC-4: below its minimum, the new part raises a low-stock alert');
select is((select name from parts where part_no = 'OF-TEST'), 'Oil filter', 'AC-4: an existing part is never updated');
select is((select ss.last_done_date::text || ' ' || ss.last_done_km
           from service_status ss join vehicles v on v.id = ss.vehicle_id where v.registration_no = 'TEST-161'),
  '2000-06-01 40000', 'AC-4: unsorted history still leaves the latest service as last done');
select is((select count(*) from alerts a join vehicles v on v.id = a.vehicle_id
           where v.registration_no = 'TEST-162' and a.alert_type = 'document_expiry' and a.cleared_at is null),
  1::bigint, 'AC-4: an expired imported document raises its alert');
select is((select created_by from import_runs where id = (select (r->>'run_id')::uuid from t160r where k = 'run')),
  '00000000-0000-0000-0000-0000000000f1'::uuid, 'AC-4: the run records who imported it');

-- ---------------------------------------------------------------------------
-- AC-5: each rule refuses, and nothing is written
-- ---------------------------------------------------------------------------
insert into t160 values ('bad', $j${
  "vehicles": [
    {"_row": 2, "registration_no": "TEST-001", "make": "X", "model": "Y", "vehicle_type": "test160", "fuel_type": "diesel", "current_odometer_km": "1"},
    {"_row": 3, "registration_no": "TEST-171", "make": "X", "model": "Y", "vehicle_type": "test160", "fuel_type": "diesel", "current_odometer_km": "1000"},
    {"_row": 4, "registration_no": "test-171", "make": "X", "model": "Y", "vehicle_type": "test160", "fuel_type": "diesel", "current_odometer_km": "1000"},
    {"_row": 5, "registration_no": "TEST-172", "model": "Y", "vehicle_type": "test160", "fuel_type": "diesel", "current_odometer_km": "1000", "colour": "red"}],
  "documents": [
    {"_row": 2, "registration_no": "TEST-171", "doc_type": "passport"},
    {"_row": 3, "registration_no": "TEST-171", "doc_type": "insurance", "issue_date": "2001-01-01", "expiry_date": "2000-01-01"},
    {"_row": 4, "registration_no": "TEST-171", "doc_type": "permit", "expiry_date": "01/02/2000"}],
  "maintenance": [
    {"_row": 2, "registration_no": "TEST-001", "date": "2000-01-01", "odometer_km": "10", "record_type": "repair", "category": "engine", "performed_by": "in_house"},
    {"_row": 3, "registration_no": "TEST-999", "date": "2000-01-01", "odometer_km": "10", "record_type": "repair", "category": "engine", "performed_by": "in_house"},
    {"_row": 4, "registration_no": "TEST-171", "date": "2000-01-01", "odometer_km": "10", "record_type": "service", "category": "engine", "service_type": "gearbox oil", "performed_by": "in_house"},
    {"_row": 5, "registration_no": "TEST-171", "date": "2000-01-01", "odometer_km": "10", "record_type": "service", "category": "engine", "performed_by": "in_house"},
    {"_row": 6, "registration_no": "TEST-171", "date": "2000-01-01", "odometer_km": "999999", "record_type": "repair", "category": "engine", "performed_by": "in_house"}],
  "parts": [
    {"_row": 2, "part_no": "T170-P", "name": "A", "category": "engine", "unit": "pcs", "unit_cost": "1"},
    {"_row": 3, "part_no": "t170-p", "name": "B", "category": "engine", "unit": "pcs", "unit_cost": "-1"}]
}$j$);

select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');
insert into t160r values ('bad', fn_import('bad.xlsx', (select j from t160 where k = 'bad'), false));
select tests.clear_authentication();

create function pg_temp.has_err(p_sheet text, p_row int, p_code text) returns boolean language sql as $$
  select (select r from t160r where k = 'bad')->'errors'
         @> jsonb_build_array(jsonb_build_object('sheet', p_sheet, 'row', p_row, 'code', p_code));
$$;

select is((select r->>'ok' from t160r where k = 'bad'), 'false', 'AC-5: a file with errors is refused');
select ok(pg_temp.has_err('vehicles', 2, 'vehicle_exists'), 'AC-5: an existing registration is an error');
select ok(pg_temp.has_err('vehicles', 4, 'duplicate_in_file'), 'AC-5: a repeated registration (any case) is an error');
select ok(pg_temp.has_err('vehicles', 5, 'required'), 'AC-5: a missing required field is an error');
select ok(pg_temp.has_err('vehicles', 5, 'unknown_column'), 'AC-5: an unknown column is an error');
select ok(pg_temp.has_err('documents', 2, 'not_allowed'), 'AC-5: a value outside the list is an error');
select ok(pg_temp.has_err('documents', 3, 'expiry_before_issue'), 'AC-5: expiry before issue is an error');
select ok(pg_temp.has_err('documents', 4, 'not_date'), 'AC-5: a dd/mm/yyyy date is an error, never guessed (EC-3)');
select ok(pg_temp.has_err('maintenance', 2, 'vehicle_not_new'), 'AC-5: history for an existing vehicle is an error (decision 3)');
select ok(pg_temp.has_err('maintenance', 3, 'vehicle_not_in_file'), 'AC-5: history for an unknown vehicle is an error');
select ok(pg_temp.has_err('maintenance', 4, 'service_type_unknown')
          and (select r from t160r where k = 'bad')->'errors' @> '[{"row":4,"code":"service_type_unknown","detail":"engine_oil"}]',
  'AC-5: an unknown service type is an error that lists the valid ones (EC-8)');
select ok(pg_temp.has_err('maintenance', 5, 'required'), 'AC-5: a service needs a service type');
select ok(pg_temp.has_err('parts', 3, 'duplicate_in_file') and pg_temp.has_err('parts', 3, 'out_of_range'),
  'AC-5: a repeated part number and a negative cost are errors');
select is((select count(*) from vehicles where registration_no in ('TEST-171', 'TEST-172')), 0::bigint,
  'AC-5: nothing from a refused file is written');

-- The odometer rule needs well-formed numbers, so it runs once fields pass.
insert into t160 values ('odo', $j${
  "vehicles": [{"_row": 2, "registration_no": "TEST-173", "make": "X", "model": "Y", "vehicle_type": "test160", "fuel_type": "diesel", "current_odometer_km": "1000"}],
  "maintenance": [{"_row": 2, "registration_no": "TEST-173", "date": "2000-01-01", "odometer_km": "1001", "record_type": "repair", "category": "engine", "performed_by": "in_house"}]
}$j$);
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');
insert into t160r values ('odo', fn_import('odo.xlsx', (select j from t160 where k = 'odo'), false));
insert into t160r values ('many', fn_import('many.xlsx',
  jsonb_build_object('parts', (select jsonb_agg(jsonb_build_object('name', 'x', 'category', 'engine', 'unit', 'pcs', 'unit_cost', '1'))
                               from generate_series(1, 2001))), true));
insert into t160r values ('empty', fn_import('empty.xlsx', '{"vehicles": []}'::jsonb, true));
select tests.clear_authentication();

select ok((select r->'errors' @> '[{"row":2,"code":"odometer_above_vehicle","detail":"1000"}]' from t160r where k = 'odo'),
  'AC-5: history above the vehicle odometer is an error (FR-9)');
select ok((select r->'errors' @> '[{"code":"too_many_rows"}]' from t160r where k = 'many'), 'AC-5: 2,001 rows are refused');
select ok((select r->'errors' @> '[{"code":"nothing_to_import"}]' from t160r where k = 'empty'), 'EC-1: an empty file has nothing to import');

select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');
select throws_ok($$select fn_import('x.xlsx', '{"trips": []}'::jsonb, true)$$, '22023', null, 'AC-5: an unknown sheet is refused');

-- ---------------------------------------------------------------------------
-- Stamp guard and import_runs RLS (FR-6)
-- ---------------------------------------------------------------------------
select throws_ok(
  format($$insert into vehicles (registration_no, make, model, vehicle_type, fuel_type, import_run_id)
           values ('TEST-174', 'X', 'Y', 't', 'd', %L)$$, (select r->>'run_id' from t160r where k = 'run')),
  '42501', null, 'FR-6: a row cannot be tagged into a run by a direct insert');
select throws_ok(
  $$update maintenance_records set import_run_id = null where import_run_id is not null$$,
  '42501', null, 'FR-6: a stamp cannot be removed by an update');
select throws_ok($$insert into import_runs (file_name, status, undone_at) values ('x', 'undone', now())$$,
  '42501', null, 'FR-6: a run cannot be written as undone');

-- ---------------------------------------------------------------------------
-- AC-6: callers
-- ---------------------------------------------------------------------------
select throws_ok($$select fn_undo_import(gen_random_uuid())$$, '42501', null, 'AC-6: the Fleet Manager cannot undo');
select tests.authenticate_as('00000000-0000-0000-0000-0000000000e1');
select throws_ok($$select fn_import('x.xlsx', '{}'::jsonb, true)$$, '42501', null, 'AC-6: the Editor cannot import');
select is((select count(*) from import_runs), 0::bigint, 'AC-6: the Editor sees no runs');
select tests.authenticate_as('00000000-0000-0000-0000-00000000000f');
select throws_ok($$select fn_import('x.xlsx', '{}'::jsonb, true)$$, '42501', null, 'AC-6: the Owner cannot import');
select tests.authenticate_as('00000000-0000-0000-0000-0000000000d1');
select throws_ok($$select fn_import('x.xlsx', '{}'::jsonb, true)$$, '42501', null, 'AC-6: a driver cannot import');
select tests.authenticate_as_anon();
select throws_ok($$select fn_undo_import(gen_random_uuid())$$, '42501', null, 'AC-6: anon cannot execute the undo');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- EC-6: the real run re-checks, whatever the dry run said
-- ---------------------------------------------------------------------------
insert into t160 values ('race', $j${
  "vehicles": [{"_row": 2, "registration_no": "TEST-175", "make": "X", "model": "Y", "vehicle_type": "test160", "fuel_type": "diesel", "current_odometer_km": "1"}]
}$j$);
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');
insert into t160r values ('race_dry', fn_import('race.xlsx', (select j from t160 where k = 'race'), true));
select tests.clear_authentication();
insert into vehicles (registration_no, make, model, vehicle_type, fuel_type) values ('TEST-175', 'X', 'Y', 'test160', 'diesel');
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');
insert into t160r values ('race_run', fn_import('race.xlsx', (select j from t160 where k = 'race'), false));
select tests.clear_authentication();
select ok((select r->>'ok' from t160r where k = 'race_dry') = 'true'
          and (select r->'errors' @> '[{"code":"vehicle_exists"}]' from t160r where k = 'race_run'),
  'EC-6: a registration created after the preview is caught by the real run');

-- ---------------------------------------------------------------------------
-- AC-7: undo
-- ---------------------------------------------------------------------------
insert into trips (vehicle_id, driver_id, start_odometer_km, status)
select id, '00000000-0000-0000-0000-0000000000d2', 30000, 'open' from vehicles where registration_no = 'TEST-162';

select tests.authenticate_as('00000000-0000-0000-0000-00000000000f');
select throws_ok(format($$select fn_undo_import(%L)$$, (select r->>'run_id' from t160r where k = 'run')),
  'P0001', null, 'AC-7: undo is refused while a vehicle from the run has a trip (EC-7)');
select tests.clear_authentication();

delete from trips where vehicle_id = (select id from vehicles where registration_no = 'TEST-162');

select tests.authenticate_as('00000000-0000-0000-0000-00000000000f');
insert into t160r values ('undo', fn_undo_import((select (r->>'run_id')::uuid from t160r where k = 'run')));
select tests.clear_authentication();

select is((select (r->>'vehicles') || '/' || (r->>'documents') || '/' || (r->>'maintenance') || '/' || (r->>'parts')
           from t160r where k = 'undo'), '2/2/3/1', 'AC-7: undo reports what it removed');
select is((select count(*) from vehicles), (select n from t160n where k = 'vehicles_before') + 1,
  'AC-7: vehicle count is back to before (plus the EC-6 fixture)');
select is((select count(*) from parts), (select n from t160n where k = 'parts_before'),
  'AC-7: part count is back to before');
select is((select count(*) from stock_movements), (select n from t160n where k = 'movements_before'),
  'AC-7: the ledger is back to before');
select is((select qty_in_stock from parts where part_no = 'OF-TEST'), 10.00::numeric,
  'AC-7: the skipped existing part is untouched');
select is((select count(*) from alerts where source_table = 'parts'
           and source_id not in (select id from parts)), 0::bigint, 'AC-7: no alert is left pointing at a removed part');
select is((select status || ' ' || (undone_by = '00000000-0000-0000-0000-00000000000f')::text from import_runs
           where id = (select (r->>'run_id')::uuid from t160r where k = 'run')),
  'undone true', 'AC-7: the run is marked undone, by the Owner');

select tests.authenticate_as('00000000-0000-0000-0000-00000000000f');
select throws_ok(format($$select fn_undo_import(%L)$$, (select r->>'run_id' from t160r where k = 'run')),
  'P0001', null, 'AC-7: a second undo is refused');
select tests.clear_authentication();

select * from finish();
rollback;
