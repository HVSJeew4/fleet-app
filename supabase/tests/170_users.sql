-- 170_users.sql
-- Change 010-excel-import-demo-polish / T8. Spec FR-17, FR-18, AC-8. Design D6.
--
-- Fixtures: the usual actors, plus a second Owner (o2) and two logins with no
-- profile yet (newbie, newowner).
--
-- The live project has a real active Owner, so "last active Owner" is set up
-- inside this transaction by deactivating every other Owner on the system
-- path (no signed-in user), then rolled back with everything else.

begin;
select plan(27);
select tests.seed_fixtures();

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000f2', 'owner2@test.local'),
  ('00000000-0000-0000-0000-0000000000a7', 'newbie@test.local'),
  ('00000000-0000-0000-0000-0000000000a8', 'newowner@test.local');
insert into profiles (id, full_name, email, role, is_active)
values ('00000000-0000-0000-0000-0000000000f2', 'Second Owner', 'owner2@test.local', 'owner', true);

-- ---------------------------------------------------------------------------
-- Fleet Manager: no owner role, no own changes
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');

select throws_ok(
  $$update profiles set role = 'owner' where id = '00000000-0000-0000-0000-0000000000e1'$$,
  '42501', null,
  'a fleet manager cannot make anyone owner');

select is(
  tests.rows_changed($$update profiles set full_name = 'Renamed'
                       where id = '00000000-0000-0000-0000-00000000000f'$$),
  0,
  'a fleet manager cannot touch an owner row');

select throws_ok(
  $$update profiles set role = 'editor' where id = '00000000-0000-0000-0000-0000000000f1'$$,
  '42501', null,
  'a fleet manager cannot change their own role');

select throws_ok(
  $$update profiles set is_active = false where id = '00000000-0000-0000-0000-0000000000f1'$$,
  '42501', null,
  'a fleet manager cannot deactivate themselves');

select lives_ok(
  $$update profiles set role = 'editor' where id = '00000000-0000-0000-0000-0000000000d2'$$,
  'a fleet manager may change a driver''s role');

-- ---------------------------------------------------------------------------
-- Owner: manages others, never their own role or active flag
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-00000000000f');

select throws_ok(
  $$update profiles set role = 'fleet_manager' where id = '00000000-0000-0000-0000-00000000000f'$$,
  '42501', null,
  'an owner cannot demote themselves');

select throws_ok(
  $$update profiles set is_active = false where id = '00000000-0000-0000-0000-00000000000f'$$,
  '42501', null,
  'an owner cannot deactivate themselves');

select lives_ok(
  $$update profiles set phone = '+39 111' where id = '00000000-0000-0000-0000-00000000000f'$$,
  'an owner may edit their own details');

select lives_ok(
  $$update profiles set role = 'fleet_manager' where id = '00000000-0000-0000-0000-0000000000e1'$$,
  'an owner may change another person''s role');

select is(
  (select role from profiles where id = '00000000-0000-0000-0000-0000000000e1'),
  'fleet_manager'::user_role,
  'the role changed');

select lives_ok(
  $$update profiles set is_active = false where id = '00000000-0000-0000-0000-0000000000f2'$$,
  'an owner may deactivate another owner while an active owner remains');

select lives_ok(
  $$update profiles set is_active = true where id = '00000000-0000-0000-0000-0000000000f2'$$,
  'an owner may reactivate another owner');

-- ---------------------------------------------------------------------------
-- The last active Owner stays, on every path
-- ---------------------------------------------------------------------------
select tests.clear_authentication();

select lives_ok(
  $$update profiles set is_active = false
    where role = 'owner' and is_active and id <> '00000000-0000-0000-0000-00000000000f'$$,
  'system path: other owners can be deactivated while one active owner remains');

select is(
  (select count(*) from profiles where role = 'owner' and is_active),
  1::bigint,
  'one active owner left');

select throws_ok(
  $$update profiles set is_active = false where id = '00000000-0000-0000-0000-00000000000f'$$,
  'P0001', null,
  'the last active owner cannot be deactivated');

select throws_ok(
  $$update profiles set role = 'fleet_manager' where id = '00000000-0000-0000-0000-00000000000f'$$,
  'P0001', null,
  'the last active owner cannot be demoted');

select throws_ok(
  $$delete from profiles where id = '00000000-0000-0000-0000-00000000000f'$$,
  'P0001', null,
  'the last active owner cannot be deleted');

-- ---------------------------------------------------------------------------
-- fn_add_profile
-- ---------------------------------------------------------------------------
-- e1 is a fleet manager now (above), so the non-manager case is driver 1.
select tests.authenticate_as('00000000-0000-0000-0000-0000000000d1');
select throws_ok(
  $$select fn_add_profile('newbie@test.local', 'New Person', 'driver')$$,
  '42501', null,
  'a driver cannot add a person');

select tests.authenticate_as('00000000-0000-0000-0000-0000000000da');
select throws_ok(
  $$select fn_add_profile('newbie@test.local', 'New Person', 'driver')$$,
  '42501', null,
  'a deactivated fleet manager cannot add a person');

select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');

select throws_ok(
  $$select fn_add_profile('newowner@test.local', 'New Owner', 'owner')$$,
  '42501', null,
  'a fleet manager cannot add an owner');

select throws_ok(
  $$select fn_add_profile('nobody@test.local', 'Nobody', 'driver')$$,
  'P0001', null,
  'an email with no login is refused');

select throws_ok(
  $$select fn_add_profile('driver1@test.local', 'Again', 'driver')$$,
  'P0001', null,
  'a person who already has a profile is refused');

select throws_ok(
  $$select fn_add_profile('newbie@test.local', '   ', 'driver')$$,
  '22023', null,
  'a blank name is refused');

select is(
  fn_add_profile(' NEWBIE@test.local ', ' New Person ', 'driver', '+39 222'),
  '00000000-0000-0000-0000-0000000000a7'::uuid,
  'a fleet manager adds a driver for an existing login, matching the email in any case');

select tests.clear_authentication();
select is(
  (select row(full_name, email, phone, role, is_active, created_by)::text
   from profiles where id = '00000000-0000-0000-0000-0000000000a7'),
  row('New Person', 'newbie@test.local', '+39 222', 'driver'::user_role, true,
      '00000000-0000-0000-0000-0000000000f1'::uuid)::text,
  'the new profile is active, with the login''s email and the adder as creator');

select tests.authenticate_as('00000000-0000-0000-0000-00000000000f');
select lives_ok(
  $$select fn_add_profile('newowner@test.local', 'New Owner', 'owner')$$,
  'an owner may add an owner');

select tests.authenticate_as_anon();
select throws_ok(
  $$select fn_add_profile('x@test.local', 'X', 'driver')$$,
  '42501', null,
  'anon cannot execute fn_add_profile');

select * from finish();
rollback;
