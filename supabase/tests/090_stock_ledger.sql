-- 090_stock_ledger.sql
-- Change 003-parts-stock-ledger / T2. Spec AC-1 … AC-10.
--
-- Every stock assertion compares against a number worked out by hand, never
-- only against the ledger sum: the same trigger writes both, so "stock equals
-- its movements" alone would pass when both are wrong together (party-security).
--
-- Fixture part b001 starts at 10 (min 2) via tests.seed_fixtures().
-- Actors: f1 fleet manager, e1 editor, 0f owner, d1 driver.

begin;
select plan(27);
select tests.seed_fixtures();

-- ---------------------------------------------------------------------------
-- AC-5: inserting a part with stock records an opening movement
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');

insert into parts (id, name, part_no, qty_in_stock, min_stock, unit_cost)
values ('00000000-0000-0000-0000-00000000b090', 'Ledger test part', 'LEDGER-090', 7, 3, 10.00);

select is(
  (select qty_in_stock from parts where id = '00000000-0000-0000-0000-00000000b090'),
  7::numeric(12,2),
  'AC-5: a part inserted with 7 has 7 in stock'
);

select is(
  (select count(*) from stock_movements
    where part_id = '00000000-0000-0000-0000-00000000b090'
      and source = 'opening_balance' and movement_type = 'adjust_in' and quantity = 7),
  1::bigint,
  'AC-5: exactly one opening_balance movement of 7'
);

select is(
  (select count(*) from stock_movements where part_id = '00000000-0000-0000-0000-00000000b090'),
  1::bigint,
  'AC-5: and no other movement'
);

-- ---------------------------------------------------------------------------
-- AC-1: stock in adds
-- ---------------------------------------------------------------------------
insert into stock_movements (part_id, movement_type, quantity, unit_cost, supplier, source)
values ('00000000-0000-0000-0000-00000000b001', 'in', 5, 24.00, 'Test Supplier', 'stock_in');

select is(
  (select qty_in_stock from parts where id = '00000000-0000-0000-0000-00000000b001'),
  15::numeric(12,2),
  'AC-1: 10 plus a stock-in of 5 is 15'
);

-- ---------------------------------------------------------------------------
-- AC-2, AC-3: stocktake
-- ---------------------------------------------------------------------------
select throws_ok(
  $$select fn_stocktake('00000000-0000-0000-0000-00000000b001', 12, 14, 'count')$$,
  'P0001',
  'stock changed since the count was started',
  'AC-3: a stale expected figure is refused'
);

select is(
  (select qty_in_stock from parts where id = '00000000-0000-0000-0000-00000000b001'),
  15::numeric(12,2),
  'AC-3: and stock is unchanged'
);

select is(
  fn_stocktake('00000000-0000-0000-0000-00000000b001', 12, 15, 'Quarterly count'),
  -3::numeric,
  'AC-2: counting 12 against 15 returns a delta of -3'
);

select is(
  (select qty_in_stock from parts where id = '00000000-0000-0000-0000-00000000b001'),
  12::numeric(12,2),
  'AC-2: stock is now 12'
);

select is(
  (select count(*) from stock_movements
          where part_id = '00000000-0000-0000-0000-00000000b001'
            and movement_type = 'adjust_out' and quantity = 3
            and source = 'stocktake' and reason = 'Quarterly count'),
  1::bigint,
  'AC-2: one adjust_out of 3 with the reason'
);

select tests.authenticate_as('00000000-0000-0000-0000-0000000000e1');

select is(
  fn_stocktake('00000000-0000-0000-0000-00000000b001', 20, 12, 'Found a box'),
  8::numeric,
  'AC-2: the editor counts 20 against 12, delta +8'
);

select is(
  (select qty_in_stock from parts where id = '00000000-0000-0000-0000-00000000b001'),
  20::numeric(12,2),
  'AC-2: stock is now 20'
);

select is(
  (select count(*) from stock_movements where part_id = '00000000-0000-0000-0000-00000000b001'),
  4::bigint,
  'AC-2: opening, stock-in, adjust_out, adjust_in -- four movements so far'
);

select is(
  fn_stocktake('00000000-0000-0000-0000-00000000b001', 20, 20, 'Recount'),
  0::numeric,
  'AC-2: a matching count returns 0'
);

select is(
  (select count(*) from stock_movements where part_id = '00000000-0000-0000-0000-00000000b001'),
  4::bigint,
  'AC-2: and writes nothing'
);

-- ---------------------------------------------------------------------------
-- AC-4: no direct writes to qty_in_stock, for anyone
-- ---------------------------------------------------------------------------
select throws_ok(
  $$update parts set qty_in_stock = 99 where id = '00000000-0000-0000-0000-00000000b001'$$,
  'P0001', 'qty_in_stock changes only through stock_movements',
  'AC-4: the editor cannot set stock directly'
);

select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');

select throws_ok(
  $$update parts set qty_in_stock = 99 where id = '00000000-0000-0000-0000-00000000b001'$$,
  'P0001', 'qty_in_stock changes only through stock_movements',
  'AC-4: the fleet manager cannot set stock directly'
);

select tests.clear_authentication();

select throws_ok(
  $$update parts set qty_in_stock = 99 where id = '00000000-0000-0000-0000-00000000b001'$$,
  'P0001', 'qty_in_stock changes only through stock_movements',
  'AC-4: nor can the table owner, outside the ledger'
);

-- ---------------------------------------------------------------------------
-- AC-6: maintenance usage still deducts, through a movement
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');

insert into maintenance_records
  (id, vehicle_id, record_type, category, odometer_km, labour_cost, parts_cost)
values
  ('00000000-0000-0000-0000-00000000e090',
   '00000000-0000-0000-0000-00000000a001', 'repair', 'engine', 101000, 50.00, 40.00);

insert into maintenance_parts (maintenance_record_id, part_id, quantity, unit_cost)
values ('00000000-0000-0000-0000-00000000e090',
        '00000000-0000-0000-0000-00000000b090', 4, 10.00);

select is(
  (select qty_in_stock from parts where id = '00000000-0000-0000-0000-00000000b090'),
  3::numeric(12,2),
  'AC-6: 7 less 4 used is 3'
);

select is(
  (select count(*) from stock_movements
          where part_id = '00000000-0000-0000-0000-00000000b090'
            and movement_type = 'out' and quantity = 4
            and source = 'maintenance'
            and source_id = '00000000-0000-0000-0000-00000000e090'),
  1::bigint,
  'AC-6: one out/maintenance movement pointing at the record'
);

-- ---------------------------------------------------------------------------
-- AC-7: the one evaluator raises and clears
-- ---------------------------------------------------------------------------
update parts set min_stock = 5 where id = '00000000-0000-0000-0000-00000000b090';

select is(
  (select level::text from alerts
    where alert_type = 'low_stock'
      and source_id = '00000000-0000-0000-0000-00000000b090'
      and cleared_at is null),
  'due',
  'AC-7: raising min_stock above stock (3 < 5) raises a due alert'
);

insert into stock_movements (part_id, movement_type, quantity, source)
values ('00000000-0000-0000-0000-00000000b090', 'in', 2, 'stock_in');

select is(
  (select count(*) from alerts
    where alert_type = 'low_stock'
      and source_id = '00000000-0000-0000-0000-00000000b090'
      and cleared_at is null),
  0::bigint,
  'AC-7: a stock-in to 5, at the minimum, clears it'
);

-- ---------------------------------------------------------------------------
-- AC-8: every part's stock equals the signed sum of its movements
-- ---------------------------------------------------------------------------
select is(
  (select count(*) from parts p
    where p.qty_in_stock <> coalesce((select sum(movement_sign(m.movement_type) * m.quantity)
                                      from stock_movements m where m.part_id = p.id), 0)),
  0::bigint,
  'AC-8: no part disagrees with its ledger'
);

-- ---------------------------------------------------------------------------
-- AC-9: driver and owner cannot move stock
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000d1');

select throws_ok(
  $$select fn_stocktake('00000000-0000-0000-0000-00000000b090', 1, 5, 'x')$$,
  '42501', null,
  'AC-9: a driver cannot stocktake'
);

select throws_ok(
  $$insert into stock_movements (part_id, movement_type, quantity, source)
    values ('00000000-0000-0000-0000-00000000b090', 'in', 1, 'stock_in')$$,
  '42501', null,
  'AC-9: a driver cannot book stock in'
);

select tests.authenticate_as('00000000-0000-0000-0000-00000000000f');

select throws_ok(
  $$select fn_stocktake('00000000-0000-0000-0000-00000000b090', 1, 5, 'x')$$,
  '42501', null,
  'AC-9: the owner cannot stocktake'
);

select throws_ok(
  $$insert into stock_movements (part_id, movement_type, quantity, source)
    values ('00000000-0000-0000-0000-00000000b090', 'in', 1, 'stock_in')$$,
  '42501', null,
  'AC-9: the owner cannot book stock in'
);

-- ---------------------------------------------------------------------------
-- AC-10: the legacy direction-less type is refused
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');

select throws_ok(
  $$insert into stock_movements (part_id, movement_type, quantity, source)
    values ('00000000-0000-0000-0000-00000000b090', 'adjust', 1, 'stocktake')$$,
  '23514', null,
  'AC-10: a new adjust movement is refused'
);

select * from finish();
rollback;
