-- 060_rls_profiles.sql
-- Change 001-foundation-auth-shell / T8
-- RLS on profiles. ARCHITECTURE.md 6.2 "Users" row:
--   Owner manage | Fleet Manager manage (not Owner) | Editor none | Driver none
-- Carries AC-D5: a deactivated profile is denied everywhere.
-- NOT YET EXECUTED -- see 010_helpers.sql.

begin;
select plan(11);
select tests.seed_fixtures();

-- ---------------------------------------------------------------------------
-- Everyone reads their own row, or no screen could render their own name
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000d1');

select is(
  tests.visible_count('profiles'),
  1,
  'driver sees exactly their own profile'
);

select tests.authenticate_as('00000000-0000-0000-0000-0000000000e1');

select is(
  tests.visible_count('profiles'),
  1,
  'editor sees exactly their own profile (no user management, BRD 6)'
);

select throws_ok(
  $$insert into profiles (id, full_name, email, role)
    values (gen_random_uuid(), 'Smuggled In', 'x@test.local', 'editor')$$,
  '42501',
  null,
  'editor may NOT create a user'
);

-- ---------------------------------------------------------------------------
-- Owner manages everyone
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-00000000000f');

select ok(
  tests.visible_count('profiles') >= 6,
  'owner reads every profile'
);

select lives_ok(
  $$update profiles set is_active = false
    where id = '00000000-0000-0000-0000-0000000000d2'$$,
  'owner may deactivate a user (BRD FR-USR-02)'
);

-- Put it back; later assertions assume driver 2 is active.
set local role postgres;
update profiles set is_active = true
where id = '00000000-0000-0000-0000-0000000000d2';

-- ---------------------------------------------------------------------------
-- Fleet Manager manages everyone EXCEPT the Owner
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');

select ok(
  not exists (select 1 from profiles where role = 'owner'),
  'fleet manager cannot even see the owner row ("Manage (not Owner)")'
);

select lives_ok(
  $$update profiles set phone = '+39 000 0000'
    where id = '00000000-0000-0000-0000-0000000000d1'$$,
  'fleet manager may update a driver'
);

select is(
  (select count(*) from profiles where id = '00000000-0000-0000-0000-00000000000f'),
  0::bigint,
  'fleet manager updating the owner matches no row -- RLS filters it out'
);

select throws_ok(
  $$insert into profiles (id, full_name, email, role)
    values (gen_random_uuid(), 'New Owner', 'newowner@test.local', 'owner')$$,
  '42501',
  null,
  'fleet manager may NOT create an owner -- no self-promotion route'
);

-- ---------------------------------------------------------------------------
-- AC-D5: a deactivated profile is denied everywhere
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000da');

select is(
  tests.visible_count('profiles'),
  0,
  'deactivated user cannot read even their own profile (FR-31 / AC-D5)'
);

select throws_ok(
  $$insert into vehicles (registration_no, make, model, vehicle_type, fuel_type)
    values ('TEST-GHOST', 'Ghost', 'G1', 'tractor', 'diesel')$$,
  '42501',
  null,
  'deactivated fleet manager cannot write despite holding the role (FR-31)'
);

select * from finish();
rollback;
