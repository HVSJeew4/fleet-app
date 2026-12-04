-- 010_helpers.sql
-- Change 001-foundation-auth-shell / T8
-- Shared fixtures and impersonation helpers for the RLS suite.
--
-- ARCHITECTURE.md 6.3: "Every policy gets an automated test: one SQL test per
-- role per table, run in CI."
--
-- Run with: supabase test db   (or npm run db:test where Postgres is
-- unreachable -- see scripts/run-rls-tests.mjs).
--
-- The helper definitions below sit OUTSIDE the begin/rollback on purpose.
-- Every suite file calls tests.seed_fixtures() and tests.authenticate_as(),
-- but a function created inside this file's transaction disappears when it
-- rolls back -- so 020 onwards would fail at their first line. Defining them
-- in autocommit is what makes them outlive this file.

create extension if not exists pgtap with schema extensions;
create schema if not exists tests;

-- visible_count and rows_changed must run AS the impersonated role, so they
-- are security INVOKER and the role needs its own reach into this schema.
grant usage on schema tests to authenticated, anon;


-- ---------------------------------------------------------------------------
-- Impersonation
-- ---------------------------------------------------------------------------
-- Supabase derives auth.uid() from request.jwt.claims. Setting that claim is
-- how a test becomes a particular user.
create or replace function tests.authenticate_as(p_user_id uuid)
returns void
language plpgsql
as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', p_user_id::text, 'role', 'authenticated')::text,
    true
  );
end;
$$;

create or replace function tests.authenticate_as_anon()
returns void
language plpgsql
as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', null, true);
end;
$$;

create or replace function tests.clear_authentication()
returns void
language plpgsql
as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', null, true);
end;
$$;

-- How many rows did a statement actually change for the current user?
--
-- Read this before writing another denial test. RLS denies UPDATE and DELETE
-- by filtering the rows out of the statement, NOT by raising an error: the
-- rows are simply not there to change. 42501 is raised only when the role
-- lacks the table grant outright, or when an INSERT (or an UPDATE's new row)
-- fails a WITH CHECK clause.
--
-- So `throws_ok(..., '42501')` is the right assertion for a denied INSERT and
-- the WRONG one for a denied UPDATE or DELETE — it reports "caught: no
-- exception" whether the policy protected the row or cheerfully deleted it.
-- Six tests in this suite were written that way and all six were failing
-- against correct policies. "Zero rows changed" is what a denial looks like.
create or replace function tests.rows_changed(p_statement text)
returns integer
language plpgsql
as $$
declare
  v_count integer;
begin
  execute p_statement;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- How many rows of a table does the current user actually see?
create or replace function tests.visible_count(p_table text)
returns integer
language plpgsql
as $$
declare
  v_count integer;
begin
  execute format('select count(*) from %I', p_table) into v_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Fixtures
-- ---------------------------------------------------------------------------
-- Fixed UUIDs so every suite file can reference the same actors without
-- re-creating them.
create or replace function tests.seed_fixtures()
returns void
language plpgsql
security definer
as $$
begin
  -- auth.users first; profiles.id references it.
  insert into auth.users (id, email)
  values
    ('00000000-0000-0000-0000-00000000000f', 'owner@test.local'),
    ('00000000-0000-0000-0000-0000000000f1', 'manager@test.local'),
    ('00000000-0000-0000-0000-0000000000e1', 'editor@test.local'),
    ('00000000-0000-0000-0000-0000000000d1', 'driver1@test.local'),
    ('00000000-0000-0000-0000-0000000000d2', 'driver2@test.local'),
    ('00000000-0000-0000-0000-0000000000da', 'inactive@test.local')
  on conflict (id) do nothing;

  insert into profiles (id, full_name, email, role, is_active)
  values
    ('00000000-0000-0000-0000-00000000000f', 'Test Owner',    'owner@test.local',    'owner',         true),
    ('00000000-0000-0000-0000-0000000000f1', 'Test Manager',  'manager@test.local',  'fleet_manager', true),
    ('00000000-0000-0000-0000-0000000000e1', 'Test Editor',   'editor@test.local',   'editor',        true),
    ('00000000-0000-0000-0000-0000000000d1', 'Test Driver 1', 'driver1@test.local',  'driver',        true),
    ('00000000-0000-0000-0000-0000000000d2', 'Test Driver 2', 'driver2@test.local',  'driver',        true),
    -- Spec FR-31 / AC-D5: a deactivated profile is denied everywhere.
    ('00000000-0000-0000-0000-0000000000da', 'Test Inactive', 'inactive@test.local', 'fleet_manager', false)
  on conflict (id) do nothing;

  insert into vehicles (id, registration_no, make, model, vehicle_type, fuel_type, current_odometer_km)
  values
    ('00000000-0000-0000-0000-00000000a001', 'TEST-001', 'Iveco', 'S-Way', 'tractor', 'diesel', 100000),
    ('00000000-0000-0000-0000-00000000a002', 'TEST-002', 'Scania', 'R450', 'tractor', 'diesel', 200000)
  on conflict (id) do nothing;

  -- Driver 1 is on an open trip in vehicle a001. Driver 2 has none, which is
  -- what makes the "driver between trips sees nothing" case testable
  -- (design decision 9).
  insert into trips (id, vehicle_id, driver_id, start_odometer_km, status)
  values
    ('00000000-0000-0000-0000-00000000c001',
     '00000000-0000-0000-0000-00000000a001',
     '00000000-0000-0000-0000-0000000000d1',
     100000, 'open')
  on conflict (id) do nothing;

  insert into parts (id, name, part_no, qty_in_stock, min_stock, unit_cost)
  values ('00000000-0000-0000-0000-00000000b001', 'Oil filter', 'OF-TEST', 10, 2, 25.00)
  on conflict (id) do nothing;
end;
$$;

grant execute on all functions in schema tests to authenticated, anon;

-- ---------------------------------------------------------------------------
-- The helpers themselves work
-- ---------------------------------------------------------------------------
begin;
select plan(4);

select tests.seed_fixtures();

-- ---------------------------------------------------------------------------
-- The helpers themselves work
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');

select is(
  auth.uid(),
  '00000000-0000-0000-0000-0000000000f1'::uuid,
  'authenticate_as sets auth.uid()'
);

select is(
  auth_role(),
  'fleet_manager'::user_role,
  'auth_role() reads the role from profiles'
);

select ok(auth_is_active(), 'auth_is_active() is true for an active profile');

select tests.authenticate_as('00000000-0000-0000-0000-0000000000da');
select ok(
  not auth_is_active(),
  'auth_is_active() is false for a deactivated profile (FR-31)'
);

select * from finish();
rollback;
