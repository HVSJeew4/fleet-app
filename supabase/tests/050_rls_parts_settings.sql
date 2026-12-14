-- 050_rls_parts_settings.sql
-- Change 001-foundation-auth-shell / T8
-- RLS on parts, stock_movements, service_rules, settings, plus the stock
-- deduction rule (FR-19) and its low-stock alert (BRD FR-PRT-04).
-- NOT YET EXECUTED -- see 010_helpers.sql.

begin;
select plan(12);
select tests.seed_fixtures();

-- ---------------------------------------------------------------------------
-- Parts: manager and editor write, owner reads, driver sees nothing
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');

select lives_ok(
  $$insert into parts (name, part_no, qty_in_stock, min_stock, unit_cost)
    values ('Brake pad set', 'BP-TEST', 20, 4, 90.00)$$,
  'fleet manager may add a part'
);

select tests.authenticate_as('00000000-0000-0000-0000-0000000000e1');

select lives_ok(
  $$update parts set supplier = 'Test Supplier' where part_no = 'OF-TEST'$$,
  'editor may update a part'
);

select tests.authenticate_as('00000000-0000-0000-0000-00000000000f');

select is(
  tests.rows_changed($$update parts set unit_cost = 1 where part_no = 'OF-TEST'$$),
  0,
  'owner may NOT write to parts (matrix gives them read only)'
);

select tests.authenticate_as('00000000-0000-0000-0000-0000000000d1');

select is(
  tests.visible_count('parts'),
  0,
  'driver sees no parts catalogue'
);

-- ---------------------------------------------------------------------------
-- FR-19: using a part in a repair deducts stock and writes a movement
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');

insert into maintenance_records
  (id, vehicle_id, record_type, category, odometer_km, labour_cost, parts_cost)
values
  ('00000000-0000-0000-0000-00000000e010',
   '00000000-0000-0000-0000-00000000a001', 'service', 'engine', 101000, 60.00, 75.00);

insert into maintenance_parts (maintenance_record_id, part_id, quantity, unit_cost)
values ('00000000-0000-0000-0000-00000000e010',
        '00000000-0000-0000-0000-00000000b001', 3, 25.00);

select is(
  (select qty_in_stock from parts where id = '00000000-0000-0000-0000-00000000b001'),
  7::numeric(12,2),
  'using 3 of 10 leaves 7 in stock (FR-19)'
);

select ok(
  exists (
    select 1 from stock_movements
    where part_id = '00000000-0000-0000-0000-00000000b001'
      and movement_type = 'out'
      and quantity = 3
  ),
  'an out movement is written for the parts used (BRD FR-PRT-03)'
);

-- ---------------------------------------------------------------------------
-- EC-07: stock may go negative; the repair is still recorded
-- ---------------------------------------------------------------------------
insert into maintenance_parts (maintenance_record_id, part_id, quantity, unit_cost)
values ('00000000-0000-0000-0000-00000000e010',
        '00000000-0000-0000-0000-00000000b001', 9, 25.00);

select ok(
  (select qty_in_stock from parts where id = '00000000-0000-0000-0000-00000000b001') < 0,
  'stock goes negative rather than refusing a repair that happened (EC-07)'
);

select ok(
  exists (
    select 1 from alerts
    where alert_type = 'low_stock'
      and source_id = '00000000-0000-0000-0000-00000000b001'
      and cleared_at is null
  ),
  'falling below the minimum raises one low-stock alert (BRD FR-PRT-04)'
);

select is(
  (select count(*) from alerts
    where alert_type = 'low_stock'
      and source_id = '00000000-0000-0000-0000-00000000b001'
      and cleared_at is null),
  1::bigint,
  'two deductions produce ONE open alert, not two (FR-13 / EC-08)'
);

-- ---------------------------------------------------------------------------
-- FR-23: restocking above the minimum clears the alert
-- ---------------------------------------------------------------------------
-- Change 003: stock changes only through a movement (migration 0014), so the
-- restock is a stock-in of 52, taking -2 back up to 50. Same behaviour under test.
insert into stock_movements (part_id, movement_type, quantity, source)
values ('00000000-0000-0000-0000-00000000b001', 'in', 52, 'stock_in');

select is(
  (select count(*) from alerts
    where alert_type = 'low_stock'
      and source_id = '00000000-0000-0000-0000-00000000b001'
      and cleared_at is null),
  0::bigint,
  'restocking clears the low-stock alert (FR-23)'
);

-- ---------------------------------------------------------------------------
-- Settings and service rules
-- ---------------------------------------------------------------------------
select lives_ok(
  $$insert into settings (key, value) values ('alert.upcoming_km', '1500'::jsonb)
    on conflict (key) do update set value = excluded.value$$,
  'fleet manager may change a threshold without a migration (BRD FR-ALR-04)'
);

select tests.authenticate_as('00000000-0000-0000-0000-0000000000e1');

select throws_ok(
  $$insert into settings (key, value) values ('alert.upcoming_days', '7'::jsonb)$$,
  '42501',
  null,
  'editor may read settings but NOT change them'
);

select * from finish();
rollback;
