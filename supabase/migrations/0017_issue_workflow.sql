-- 0017_issue_workflow.sql
-- Change 006-issue-reporting / T1. Decisions D1-D4; spec FR-1 … FR-4.
--
--   D1  issues_driver_insert also requires the driver's own open trip on that
--       vehicle (or a replay of the driver's own issue id)
--   D2  fn_guard_issue_insert: only a minor issue can be fixed by the driver,
--       and it is saved resolved; a driver's other inserts start at reported
--   D3  fn_guard_issue_status: status never moves backwards
--   D4  one-time fix: minor driver-fixed issues still at reported -> resolved
--
-- Reversibility (D4's data fix is not reversed: resolved is the intended state):
--   drop trigger issues_guard_status on issues;
--   drop trigger issues_guard_insert on issues;
--   drop function fn_guard_issue_status(), fn_guard_issue_insert(),
--                 issue_status_rank(issue_status);
--   drop policy issues_driver_insert on issues;
--   create policy issues_driver_insert on issues for insert with check (
--     auth_is_active() and auth_role() = 'driver' and reported_by = auth.uid());
--   drop function auth_issue_trip_ok(uuid, uuid, uuid);

-- ---------------------------------------------------------------------------
-- D1. A driver reports against their own open trip (FR-1)
-- ---------------------------------------------------------------------------
-- The second branch is the offline replay: Postgres checks an INSERT policy
-- before ON CONFLICT, so a lost-response replay after the trip closed would
-- otherwise be refused (spec EC-3). Same pattern as auth_vehicle_startable.
create or replace function auth_issue_trip_ok(p_trip_id uuid, p_vehicle_id uuid, p_issue_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1 from trips
    where id = p_trip_id
      and driver_id = auth.uid()
      and vehicle_id = p_vehicle_id
      and status = 'open'
  )
  or exists (
    select 1 from issues
    where id = p_issue_id and reported_by = auth.uid()
  );
$$;

comment on function auth_issue_trip_ok(uuid, uuid, uuid) is
  'Spec FR-1 (006). Own open trip on that vehicle, or a replay of the driver''s own issue insert.';

revoke all     on function auth_issue_trip_ok(uuid, uuid, uuid) from public, anon;
grant  execute on function auth_issue_trip_ok(uuid, uuid, uuid) to authenticated;

drop policy issues_driver_insert on issues;
create policy issues_driver_insert on issues
  for insert with check (
    auth_is_active() and auth_role() = 'driver' and reported_by = auth.uid()
    and auth_issue_trip_ok(trip_id, vehicle_id, id)
  );

-- ---------------------------------------------------------------------------
-- D2. Insert guard (FR-2)
-- ---------------------------------------------------------------------------
-- Security invoker: it only reads NEW and the caller's role. auth_role() is
-- null without a JWT (seed, scripts), so those keep their explicit statuses.
create or replace function fn_guard_issue_insert()
returns trigger
language plpgsql
set search_path = public, pg_catalog
as $$
begin
  if new.fixed_by_driver and new.severity <> 'minor' then
    raise exception 'only a minor issue can be fixed by the driver'
      using errcode = '22023';
  end if;

  if new.fixed_by_driver then
    -- BRD 9, journey 2: saved to the history with no action needed.
    new.status := 'resolved';
  elsif auth_role() = 'driver' then
    -- A driver reports; the manager owns every later status (FR-BRK-05).
    new.status := 'reported';
  end if;

  return new;
end;
$$;

comment on function fn_guard_issue_insert() is
  'Spec FR-2 (006), BRD FR-BRK-03. Driver fixes are minor and resolved; other driver inserts start at reported.';

create trigger issues_guard_insert
  before insert on issues
  for each row execute function fn_guard_issue_insert();

-- ---------------------------------------------------------------------------
-- D3. Forward-only status (FR-3)
-- ---------------------------------------------------------------------------
create or replace function issue_status_rank(p_status issue_status)
returns integer
language sql
immutable
set search_path = public, pg_catalog
as $$
  select case p_status
    when 'reported'     then 1
    when 'acknowledged' then 2
    when 'in_progress'  then 3
    when 'resolved'     then 4
  end;
$$;

create or replace function fn_guard_issue_status()
returns trigger
language plpgsql
set search_path = public, pg_catalog
as $$
begin
  if issue_status_rank(new.status) < issue_status_rank(old.status) then
    raise exception 'issue status cannot move backwards (% to %)', old.status, new.status
      using errcode = '22023';
  end if;
  return new;
end;
$$;

comment on function fn_guard_issue_status() is
  'Spec FR-3 (006), BRD FR-BRK-05. Reported, acknowledged, in progress, resolved: forward only, skips allowed.';

create trigger issues_guard_status
  before update of status on issues
  for each row execute function fn_guard_issue_status();

-- ---------------------------------------------------------------------------
-- D4. One-time data fix (FR-4)
-- ---------------------------------------------------------------------------
-- Minor issues the driver fixed were seeded at reported; under decision 1 they
-- are resolved. Forward-only, so the guard above allows it. Minor issues never
-- block a vehicle and never raise an alert, so no status or alert changes.
update issues
set status = 'resolved'
where fixed_by_driver
  and severity = 'minor'
  and status = 'reported';
