-- 100_maintenance_save.sql
-- Change 004-maintenance-records / T2. Spec AC-1 … AC-10.
--
-- Every stock figure is worked out by hand from an opening stock of 10, never
-- only compared with the ledger sum (same reasoning as 090).
--
-- Test parts: P b101, Q b102, R b103, each inserted with 10.
-- Records are found by their notes ('t100-a', 't100-b', 't100-c') because
-- fn_save_maintenance generates the id.
-- Actors: f1 fleet manager, e1 editor, 0f owner, d1 driver.

begin;
select plan(42);
select tests.seed_fixtures();

select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');

insert into parts (id, name, part_no, qty_in_stock, min_stock, unit_cost)
values
  ('00000000-0000-0000-0000-00000000b101', 'Part P', 'T100-P', 10, 0, 10.00),
  ('00000000-0000-0000-0000-00000000b102', 'Part Q', 'T100-Q', 10, 0, 20.00),
  ('00000000-0000-0000-0000-00000000b103', 'Part R', 'T100-R', 10, 0, 30.00);

-- ---------------------------------------------------------------------------
-- AC-1: a new record with one line P x 3
-- ---------------------------------------------------------------------------
select isnt(
  fn_save_maintenance(
    '{"vehicle_id":"00000000-0000-0000-0000-00000000a001","record_type":"repair",
      "category":"engine","odometer_km":101000,"labour_cost":50,"parts_cost":30,
      "notes":"t100-a"}',
    '[{"part_id":"00000000-0000-0000-0000-00000000b101","quantity":3,"unit_cost":10}]'
  ),
  null::uuid,
  'AC-1: saving a new record returns its id'
);

select is(
  (select qty_in_stock from parts where id = '00000000-0000-0000-0000-00000000b101'),
  7::numeric(12,2),
  'AC-1: P is 10 less 3 = 7'
);

select is(
  (select count(*) from stock_movements
    where source_id = (select id from maintenance_records where notes = 't100-a')),
  1::bigint,
  'AC-1: the record caused exactly one movement'
);

select is(
  (select count(*) from stock_movements
    where source_id = (select id from maintenance_records where notes = 't100-a')
      and part_id = '00000000-0000-0000-0000-00000000b101'
      and movement_type = 'out' and source = 'maintenance' and quantity = 3),
  1::bigint,
  'AC-1: and it is out/maintenance 3 of P'
);

select is(
  (select total_cost from maintenance_records where notes = 't100-a'),
  80::numeric(12,2),
  'AC-1: total_cost is labour 50 + parts 30'
);

-- ---------------------------------------------------------------------------
-- AC-2: change the line to P x 5
-- ---------------------------------------------------------------------------
select fn_save_maintenance(
  jsonb_build_object('id', (select id from maintenance_records where notes = 't100-a')),
  jsonb_build_array(jsonb_build_object(
    'id', (select mp.id from maintenance_parts mp join maintenance_records mr
             on mr.id = mp.maintenance_record_id where mr.notes = 't100-a'),
    'part_id', '00000000-0000-0000-0000-00000000b101', 'quantity', 5, 'unit_cost', 10))
);

select is(
  (select qty_in_stock from parts where id = '00000000-0000-0000-0000-00000000b101'),
  5::numeric(12,2),
  'AC-2: P is 7 + 3 back - 5 = 5'
);

select is(
  (select count(*) from stock_movements
    where source_id = (select id from maintenance_records where notes = 't100-a')),
  3::bigint,
  'AC-2: exactly two new movements (3 in total)'
);

select is(
  (select count(*) from stock_movements
    where source_id = (select id from maintenance_records where notes = 't100-a')
      and part_id = '00000000-0000-0000-0000-00000000b101'
      and movement_type = 'in' and source = 'reversal' and quantity = 3),
  1::bigint,
  'AC-2: one in/reversal of the old 3'
);

select is(
  (select count(*) from stock_movements
    where source_id = (select id from maintenance_records where notes = 't100-a')
      and part_id = '00000000-0000-0000-0000-00000000b101'
      and movement_type = 'out' and source = 'maintenance' and quantity = 5),
  1::bigint,
  'AC-2: one out/maintenance of the new 5'
);

select is(
  (select labour_cost from maintenance_records where notes = 't100-a'),
  50::numeric(12,2),
  'AC-2: a payload with only the id keeps the other fields'
);

-- ---------------------------------------------------------------------------
-- AC-3: swap the line to Q x 2
-- ---------------------------------------------------------------------------
select fn_save_maintenance(
  jsonb_build_object('id', (select id from maintenance_records where notes = 't100-a')),
  jsonb_build_array(jsonb_build_object(
    'id', (select mp.id from maintenance_parts mp join maintenance_records mr
             on mr.id = mp.maintenance_record_id where mr.notes = 't100-a'),
    'part_id', '00000000-0000-0000-0000-00000000b102', 'quantity', 2, 'unit_cost', 20))
);

select is(
  (select qty_in_stock from parts where id = '00000000-0000-0000-0000-00000000b101'),
  10::numeric(12,2),
  'AC-3: P is back to 10'
);

select is(
  (select qty_in_stock from parts where id = '00000000-0000-0000-0000-00000000b102'),
  8::numeric(12,2),
  'AC-3: Q is 10 less 2 = 8'
);

-- ---------------------------------------------------------------------------
-- AC-4 / FR-11: unchanged re-saves write nothing; removing the line gives back
-- ---------------------------------------------------------------------------
select fn_save_maintenance(
  jsonb_build_object('id', (select id from maintenance_records where notes = 't100-a')),
  jsonb_build_array(jsonb_build_object(
    'id', (select mp.id from maintenance_parts mp join maintenance_records mr
             on mr.id = mp.maintenance_record_id where mr.notes = 't100-a'),
    'part_id', '00000000-0000-0000-0000-00000000b102', 'quantity', 2, 'unit_cost', 20))
)
from generate_series(1, 2);

select is(
  (select count(*) from stock_movements
    where source_id = (select id from maintenance_records where notes = 't100-a')),
  5::bigint,
  'AC-4: two unchanged re-saves add no movement (still 5)'
);

select fn_save_maintenance(
  jsonb_build_object('id', (select id from maintenance_records where notes = 't100-a')),
  jsonb_build_array(jsonb_build_object(
    'id', (select mp.id from maintenance_parts mp join maintenance_records mr
             on mr.id = mp.maintenance_record_id where mr.notes = 't100-a'),
    'part_id', '00000000-0000-0000-0000-00000000b102', 'quantity', 2, 'unit_cost', 22))
);

select is(
  (select count(*) from stock_movements
    where source_id = (select id from maintenance_records where notes = 't100-a')),
  5::bigint,
  'FR-11: a unit-cost-only change adds no movement'
);

select is(
  (select unit_cost from maintenance_parts mp join maintenance_records mr
     on mr.id = mp.maintenance_record_id where mr.notes = 't100-a'),
  22::numeric(12,2),
  'FR-11: but the unit cost is saved'
);

select fn_save_maintenance(
  jsonb_build_object('id', (select id from maintenance_records where notes = 't100-a')),
  '[]'
);

select is(
  (select qty_in_stock from parts where id = '00000000-0000-0000-0000-00000000b102'),
  10::numeric(12,2),
  'AC-4: removing the line returns Q to 10'
);

select is(
  (select count(*) from maintenance_parts mp join maintenance_records mr
     on mr.id = mp.maintenance_record_id where mr.notes = 't100-a'),
  0::bigint,
  'AC-4: and the record has no lines (EC-1: still a valid record)'
);

-- ---------------------------------------------------------------------------
-- AC-5: deleting a record gives its lines back; history stays
-- ---------------------------------------------------------------------------
select fn_save_maintenance(
  '{"vehicle_id":"00000000-0000-0000-0000-00000000a001","record_type":"repair",
    "odometer_km":101100,"notes":"t100-b"}',
  '[{"part_id":"00000000-0000-0000-0000-00000000b103","quantity":4,"unit_cost":30}]'
);

select is(
  (select qty_in_stock from parts where id = '00000000-0000-0000-0000-00000000b103'),
  6::numeric(12,2),
  'AC-5: R is 10 less 4 = 6'
);

create temp table t100_b on commit drop as
  select id from maintenance_records where notes = 't100-b';

select is(
  tests.rows_changed($$delete from maintenance_records where notes = 't100-b'$$),
  1,
  'AC-5: the fleet manager deletes the record'
);

select is(
  (select qty_in_stock from parts where id = '00000000-0000-0000-0000-00000000b103'),
  10::numeric(12,2),
  'AC-5: R is back to 10'
);

select is(
  (select count(*) from stock_movements where source_id = (select id from t100_b)),
  2::bigint,
  'AC-5: the out 4 is still there, with the in/reversal 4 (2 movements)'
);

select is(
  (select count(*) from stock_movements
    where source_id = (select id from t100_b)
      and movement_type = 'in' and source = 'reversal' and quantity = 4),
  1::bigint,
  'AC-5: one in/reversal of 4'
);

-- ---------------------------------------------------------------------------
-- AC-6, FR-7, EC-4: a record linked to an issue
-- ---------------------------------------------------------------------------
insert into issues (id, vehicle_id, reported_by, severity, description)
values ('00000000-0000-0000-0000-0000000010a1', '00000000-0000-0000-0000-00000000a001',
        '00000000-0000-0000-0000-0000000000f1', 'major', 'Oil leak');

select throws_ok(
  $$select fn_save_maintenance(
      '{"vehicle_id":"00000000-0000-0000-0000-00000000a002","record_type":"repair",
        "odometer_km":200100,"issue_id":"00000000-0000-0000-0000-0000000010a1"}', '[]')$$,
  '22023', 'the issue belongs to another vehicle',
  'EC-4: an issue of another vehicle cannot be linked'
);

select fn_save_maintenance(
  '{"vehicle_id":"00000000-0000-0000-0000-00000000a001","record_type":"repair",
    "odometer_km":101200,"issue_id":"00000000-0000-0000-0000-0000000010a1","notes":"t100-c"}',
  '[{"part_id":"00000000-0000-0000-0000-00000000b103","quantity":1,"unit_cost":30}]'
);

select is(
  (select status::text from issues where id = '00000000-0000-0000-0000-0000000010a1'),
  'resolved',
  'FR-7: saving the linked repair resolves the issue'
);

select throws_ok(
  $$delete from maintenance_records where notes = 't100-c'$$,
  'P0001', 'a maintenance record linked to an issue cannot be deleted',
  'AC-6: a record linked to an issue cannot be deleted'
);

select is(
  (select count(*) from maintenance_records where notes = 't100-c'),
  1::bigint,
  'AC-6: the record is still there'
);

select is(
  (select status::text from issues where id = '00000000-0000-0000-0000-0000000010a1'),
  'resolved',
  'AC-6: and the issue is unchanged'
);

select is(
  (select qty_in_stock from parts where id = '00000000-0000-0000-0000-00000000b103'),
  9::numeric(12,2),
  'AC-6: R is 10 less 1 = 9, and the refused delete gave nothing back'
);

-- ---------------------------------------------------------------------------
-- AC-7: refusals
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000d1');

select throws_ok(
  $$select fn_save_maintenance(
      '{"vehicle_id":"00000000-0000-0000-0000-00000000a001","record_type":"repair","odometer_km":1}',
      '[]')$$,
  '42501', null,
  'AC-7: a driver cannot save'
);

select tests.authenticate_as('00000000-0000-0000-0000-00000000000f');

select throws_ok(
  $$select fn_save_maintenance(
      '{"vehicle_id":"00000000-0000-0000-0000-00000000a001","record_type":"repair","odometer_km":1}',
      '[]')$$,
  '42501', null,
  'AC-7: the owner cannot save'
);

select tests.authenticate_as('00000000-0000-0000-0000-0000000000e1');

select throws_ok(
  $$select fn_save_maintenance(
      '{"vehicle_id":"00000000-0000-0000-0000-00000000a001","record_type":"repair",
        "odometer_km":1,"total_cost":1}', '[]')$$,
  '22023', 'field not allowed: total_cost',
  'AC-7: total_cost is refused'
);

select throws_ok(
  $$select fn_save_maintenance(
      '{"vehicle_id":"00000000-0000-0000-0000-00000000a001","record_type":"repair",
        "odometer_km":1,"created_by":"00000000-0000-0000-0000-0000000000f1"}', '[]')$$,
  '22023', 'field not allowed: created_by',
  'AC-7: audit columns are refused'
);

select throws_ok(
  format(
    $$select fn_save_maintenance(%L::jsonb, %L::jsonb)$$,
    jsonb_build_object('id', (select id from maintenance_records where notes = 't100-a')),
    jsonb_build_array(jsonb_build_object(
      'id', (select mp.id from maintenance_parts mp join maintenance_records mr
               on mr.id = mp.maintenance_record_id where mr.notes = 't100-c'),
      'part_id', '00000000-0000-0000-0000-00000000b103', 'quantity', 1))
  ),
  '22023', 'line does not belong to this record',
  'AC-7: a line id from another record is refused'
);

select is(
  (select qty_in_stock from parts where id = '00000000-0000-0000-0000-00000000b103'),
  9::numeric(12,2),
  'AC-7: the refused calls moved no stock (R still 9)'
);

-- ---------------------------------------------------------------------------
-- AC-8: the editor removes a line only through the function
-- ---------------------------------------------------------------------------
select fn_save_maintenance(
  jsonb_build_object('id', (select id from maintenance_records where notes = 't100-a')),
  '[{"part_id":"00000000-0000-0000-0000-00000000b102","quantity":3,"unit_cost":20}]'
);

select is(
  (select qty_in_stock from parts where id = '00000000-0000-0000-0000-00000000b102'),
  7::numeric(12,2),
  'AC-8: the editor adds Q x 3 (10 less 3 = 7)'
);

select is(
  tests.rows_changed($$delete from maintenance_parts
    where maintenance_record_id = (select id from maintenance_records where notes = 't100-a')$$),
  0,
  'AC-8: a raw delete of the line by the editor changes 0 rows'
);

select fn_save_maintenance(
  jsonb_build_object('id', (select id from maintenance_records where notes = 't100-a')),
  '[]'
);

select is(
  (select qty_in_stock from parts where id = '00000000-0000-0000-0000-00000000b102'),
  10::numeric(12,2),
  'AC-8: removing it through the function returns Q to 10'
);

select is(
  tests.rows_changed($$delete from maintenance_records where notes = 't100-a'$$),
  0,
  'FR-8: the editor cannot delete a record'
);

-- ---------------------------------------------------------------------------
-- AC-9: names
-- ---------------------------------------------------------------------------
select is(
  (select full_name from v_user_names where id = '00000000-0000-0000-0000-0000000000f1'),
  'Test Manager',
  'AC-9: the editor sees the fleet manager''s name'
);

select tests.authenticate_as('00000000-0000-0000-0000-0000000000d1');

select is(
  (select count(*) from v_user_names),
  0::bigint,
  'AC-9: a driver sees no names'
);

select tests.authenticate_as('00000000-0000-0000-0000-0000000000da');

select is(
  (select count(*) from v_user_names),
  0::bigint,
  'AC-9: an inactive user sees no names'
);

-- ---------------------------------------------------------------------------
-- AC-10: every part's stock still equals its signed ledger sum
-- ---------------------------------------------------------------------------
select tests.clear_authentication();

select is(
  (select count(*) from parts p
    where p.qty_in_stock <> coalesce((select sum(movement_sign(m.movement_type) * m.quantity)
                                      from stock_movements m where m.part_id = p.id), 0)),
  0::bigint,
  'AC-10: no part disagrees with its ledger'
);

select * from finish();
rollback;
