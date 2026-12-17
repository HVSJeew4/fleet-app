-- 0016_driver_trips.sql
-- Change 005-driver-trips-offline / T1. Decisions D1, D2; spec FR-1 … FR-5.
--
-- Adds behaviour only: no data is written and no existing row is touched.
--
--   D1  fn_driver_trip_options, fn_driver_trip_history: narrow reads a driver
--       needs but RLS hides (auth_driver_vehicle limits vehicles to an open trip)
--   D2  trips_driver_insert also requires a startable vehicle;
--       refuels_driver_insert also requires the trip's own vehicle
--
-- Reversibility:
--   drop function fn_driver_trip_options(), fn_driver_trip_history(integer);
--   drop policy trips_driver_insert on trips;
--   create policy trips_driver_insert on trips for insert with check (
--     auth_is_active() and auth_role() = 'driver' and driver_id = auth.uid());
--   drop function auth_vehicle_startable(uuid, uuid);
--   drop policy refuels_driver_insert on refuels;
--   create policy refuels_driver_insert on refuels for insert with check (
--     auth_is_active() and auth_role() = 'driver' and exists (
--       select 1 from trips where trips.id = refuels.trip_id
--         and trips.driver_id = auth.uid() and trips.status = 'open'));

-- ---------------------------------------------------------------------------
-- D2 helper. A vehicle a driver may start a trip on.
-- ---------------------------------------------------------------------------
-- The second branch exists for the offline outbox (spec FR-6, EC-4). Postgres
-- checks an INSERT policy before ON CONFLICT, so replaying an already-synced
-- start would be refused once its own trip has set the vehicle to on_trip.
-- A trip with this id, by this driver, on this vehicle is that replay.
create or replace function auth_vehicle_startable(p_vehicle_id uuid, p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1 from vehicles where id = p_vehicle_id and status = 'active'
  )
  or exists (
    select 1 from trips
    where id = p_trip_id and driver_id = auth.uid() and vehicle_id = p_vehicle_id
  );
$$;

comment on function auth_vehicle_startable(uuid, uuid) is
  'Spec FR-2 (005). Active vehicle, or a replay of this driver''s own trip insert.';

revoke all     on function auth_vehicle_startable(uuid, uuid) from public, anon;
grant  execute on function auth_vehicle_startable(uuid, uuid) to authenticated;

drop policy trips_driver_insert on trips;
create policy trips_driver_insert on trips
  for insert with check (
    auth_is_active() and auth_role() = 'driver' and driver_id = auth.uid()
    and auth_vehicle_startable(vehicle_id, id)
  );

-- ---------------------------------------------------------------------------
-- D2. A refuel belongs to its trip's vehicle (FR-3)
-- ---------------------------------------------------------------------------
drop policy refuels_driver_insert on refuels;
create policy refuels_driver_insert on refuels
  for insert with check (
    auth_is_active() and auth_role() = 'driver'
    and exists (
      select 1 from trips
      where trips.id = refuels.trip_id
        and trips.driver_id = auth.uid()
        and trips.status = 'open'
        and trips.vehicle_id = refuels.vehicle_id
    )
  );

-- ---------------------------------------------------------------------------
-- D1. Vehicles a driver can start a trip on, with their warnings (FR-1)
-- ---------------------------------------------------------------------------
-- security definer bypasses RLS, so the role self-check below is the boundary.
-- Only the columns the start screen needs leave this function.
create or replace function fn_driver_trip_options()
returns table (
  vehicle_id          uuid,
  registration_no     text,
  make                text,
  model               text,
  current_odometer_km integer,
  tank_capacity_l     numeric,
  warnings            jsonb
)
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
begin
  if not (auth_is_active() and auth_role() = 'driver') then
    raise exception 'only an active driver can list trip options'
      using errcode = '42501';
  end if;

  return query
  select
    v.id,
    v.registration_no,
    v.make,
    v.model,
    v.current_odometer_km,
    v.tank_capacity_l::numeric,
    coalesce((
      select jsonb_agg(jsonb_build_object('level', w.level, 'title', w.title)
                       order by w.rank desc, w.created_at desc)
      from (
        select a.level, a.title, a.created_at, fn_alert_level_rank(a.level) as rank
        from alerts a
        where a.vehicle_id = v.id
          and a.cleared_at is null
          and a.level in ('upcoming', 'due', 'overdue', 'expired')
        order by fn_alert_level_rank(a.level) desc, a.created_at desc
        limit 5
      ) w
    ), '[]'::jsonb)
  from vehicles v
  where v.status = 'active'
    and not exists (
      select 1 from trips t where t.vehicle_id = v.id and t.status = 'open'
    )
  order by v.registration_no;
end;
$$;

comment on function fn_driver_trip_options() is
  'Spec FR-1 (005), BRD FR-ALR-08. Active vehicles with no open trip, with up to 5 open warnings, worst first. Drivers only.';

revoke all     on function fn_driver_trip_options() from public, anon;
grant  execute on function fn_driver_trip_options() to authenticated;

-- ---------------------------------------------------------------------------
-- D1. The driver's own trip history (FR-5)
-- ---------------------------------------------------------------------------
-- Figures come from v_trip_metrics so nothing is recalculated here.
create or replace function fn_driver_trip_history(p_limit integer default 20)
returns table (
  trip_id          uuid,
  registration_no  text,
  start_at         timestamptz,
  end_at           timestamptz,
  status           trip_status,
  distance_km      integer,
  litres_refuelled numeric,
  litres_per_100km numeric
)
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
begin
  if not (auth_is_active() and auth_role() = 'driver') then
    raise exception 'only an active driver can read their trip history'
      using errcode = '42501';
  end if;

  return query
  select
    m.trip_id,
    v.registration_no,
    m.start_at,
    m.end_at,
    m.status,
    m.distance_km,
    m.litres_refuelled::numeric,
    m.litres_per_100km::numeric
  from v_trip_metrics m
  join vehicles v on v.id = m.vehicle_id
  where m.driver_id = auth.uid()
  order by m.start_at desc
  limit least(greatest(coalesce(p_limit, 20), 1), 100);
end;
$$;

comment on function fn_driver_trip_history(integer) is
  'Spec FR-5 (005), BRD FR-USR-04. The caller''s own trips, newest first, at most 100. Drivers only.';

revoke all     on function fn_driver_trip_history(integer) from public, anon;
grant  execute on function fn_driver_trip_history(integer) to authenticated;
