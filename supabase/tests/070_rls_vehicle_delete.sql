-- 070_rls_vehicle_delete.sql
-- Change 002-vehicles-documents-detail / T1
-- Migration 0009 removed the fleet manager's delete grant on vehicles and
-- vehicle_documents (decision D1, spec FR-26, AC-12).
--
-- Two things are being asserted, and the second matters as much as the first:
--   1. No role can delete a vehicle or a document.
--   2. The fleet manager kept everything else. 0009 replaced a `for all`
--      policy with three verb-specific ones, and a typo there would silently
--      cost the fleet manager their write access rather than their delete.
--
-- A denial here is zero rows changed, not an exception -- see the note on
-- tests.rows_changed in 010_helpers.sql.

begin;
select plan(14);
select tests.seed_fixtures();

-- ---------------------------------------------------------------------------
-- Fleet manager: the role that used to hold delete.
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');

select is(
  tests.rows_changed($$delete from vehicles where registration_no = 'TEST-001'$$),
  0,
  'fleet manager may NOT delete a vehicle (0009 / BRD 6)'
);

select is(
  tests.rows_changed($$delete from vehicle_documents
    where vehicle_id = '00000000-0000-0000-0000-00000000a001'$$),
  0,
  'fleet manager may NOT delete a vehicle document'
);

-- The vehicle is still there to be deactivated.
select is(
  (select count(*)::integer from vehicles where registration_no = 'TEST-001'),
  1,
  'the vehicle survived the delete attempt'
);

-- What replaced deletion.
select is(
  tests.rows_changed($$update vehicles set status = 'inactive'
    where registration_no = 'TEST-001'$$),
  1,
  'retirement is status = inactive, and the fleet manager may still do it'
);

-- The rest of the `for all` policy must still be there.
select ok(
  tests.visible_count('vehicles') >= 2,
  'fleet manager still reads all vehicles after the policy split'
);

select lives_ok(
  $$insert into vehicles (registration_no, make, model, vehicle_type, fuel_type)
    values ('TEST-FM-INS', 'Volvo', 'FH16', 'tractor', 'diesel')$$,
  'fleet manager still inserts a vehicle after the policy split'
);

select lives_ok(
  $$update vehicles set notes = 'fm note' where registration_no = 'TEST-002'$$,
  'fleet manager still updates a vehicle after the policy split'
);

select lives_ok(
  $$insert into vehicle_documents (vehicle_id, doc_type, expiry_date)
    values ('00000000-0000-0000-0000-00000000a002', 'road_tax', current_date + 200)$$,
  'fleet manager still inserts a document after the policy split'
);

select lives_ok(
  $$update vehicle_documents set provider = 'Generali'
    where vehicle_id = '00000000-0000-0000-0000-00000000a002'$$,
  'fleet manager still updates a document after the policy split'
);

select ok(
  tests.visible_count('vehicle_documents') >= 1,
  'fleet manager still reads documents after the policy split'
);

-- ---------------------------------------------------------------------------
-- Owner and editor: never had delete, still do not.
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-00000000000f');

select is(
  tests.rows_changed($$delete from vehicle_documents
    where vehicle_id = '00000000-0000-0000-0000-00000000a002'$$),
  0,
  'owner may NOT delete a vehicle document'
);

select tests.authenticate_as('00000000-0000-0000-0000-0000000000e1');

select is(
  tests.rows_changed($$delete from vehicle_documents
    where vehicle_id = '00000000-0000-0000-0000-00000000a002'$$),
  0,
  'editor may NOT delete a vehicle document'
);

-- ---------------------------------------------------------------------------
-- Driver: no reach into either table at all.
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000d1');

select is(
  tests.rows_changed($$delete from vehicles
    where id = '00000000-0000-0000-0000-00000000a001'$$),
  0,
  'driver may NOT delete the vehicle they are driving'
);

-- ---------------------------------------------------------------------------
-- Deactivated profile keeps being denied (FR-31).
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000da');

select is(
  tests.rows_changed($$delete from vehicles where registration_no = 'TEST-002'$$),
  0,
  'deactivated fleet manager may NOT delete a vehicle'
);

select * from finish();
rollback;
