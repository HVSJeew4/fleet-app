-- 020_rls_vehicles.sql
-- Change 001-foundation-auth-shell / T8
-- RLS on vehicles and vehicle_documents. ARCHITECTURE.md 6.2, first matrix row.
-- NOT YET EXECUTED -- see 010_helpers.sql.

begin;
select plan(14);
select tests.seed_fixtures();

-- ---------------------------------------------------------------------------
-- Owner: read, write. No delete.
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-00000000000f');

select ok(tests.visible_count('vehicles') >= 2, 'owner reads all vehicles');

select lives_ok(
  $$insert into vehicles (registration_no, make, model, vehicle_type, fuel_type)
    values ('TEST-OWNER-INS', 'Volvo', 'FH', 'tractor', 'diesel')$$,
  'owner may insert a vehicle'
);

select throws_ok(
  $$delete from vehicles where registration_no = 'TEST-001'$$,
  '42501',
  null,
  'owner may NOT delete a vehicle (matrix gives delete to the fleet manager only)'
);

-- ---------------------------------------------------------------------------
-- Fleet Manager: read, write, delete.
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');

select ok(tests.visible_count('vehicles') >= 2, 'fleet manager reads all vehicles');

select lives_ok(
  $$update vehicles set notes = 'checked' where registration_no = 'TEST-001'$$,
  'fleet manager may update a vehicle'
);

select lives_ok(
  $$insert into vehicle_documents (vehicle_id, doc_type, expiry_date)
    values ('00000000-0000-0000-0000-00000000a001', 'insurance', current_date + 90)$$,
  'fleet manager may add a vehicle document'
);

-- ---------------------------------------------------------------------------
-- Editor: read, write. No delete.
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000e1');

select ok(tests.visible_count('vehicles') >= 2, 'editor reads all vehicles');

select lives_ok(
  $$update vehicles set notes = 'editor note' where registration_no = 'TEST-002'$$,
  'editor may update a vehicle'
);

select throws_ok(
  $$delete from vehicles where registration_no = 'TEST-002'$$,
  '42501',
  null,
  'editor may NOT delete a vehicle (BRD 6: "no user management or deletion")'
);

-- ---------------------------------------------------------------------------
-- Driver: reads only the vehicle on their own open trip (FR-30, decision 9).
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000d1');

select is(
  tests.visible_count('vehicles'),
  1,
  'driver on an open trip sees exactly that one vehicle'
);

select throws_ok(
  $$update vehicles set notes = 'driver note'
    where id = '00000000-0000-0000-0000-00000000a001'$$,
  '42501',
  null,
  'driver may NOT write to a vehicle'
);

select is(
  tests.visible_count('vehicle_documents'),
  0,
  'driver sees no vehicle documents -- insurance details are not theirs to read'
);

-- Driver 2 has no open trip.
select tests.authenticate_as('00000000-0000-0000-0000-0000000000d2');

select is(
  tests.visible_count('vehicles'),
  0,
  'driver with no open trip sees no vehicle (design decision 9 -- flagged for client confirmation)'
);

-- ---------------------------------------------------------------------------
-- Deactivated profile: denied everywhere (FR-31 / AC-D5).
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000dx');

select is(
  tests.visible_count('vehicles'),
  0,
  'deactivated fleet manager reads no vehicles despite the role'
);

select * from finish();
rollback;
