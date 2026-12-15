-- 0018_alert_engine_schedule.sql
-- Change 007-service-rules-alerts / T1. Design D1-D8; spec FR-1 … FR-7.
--
--   D3  recalc_service_status clears alerts for, and removes, status rows whose
--       rule no longer applies (deactivated, overridden, type mismatch)
--   D4  service_rules writes recompute the vehicles they covered / now cover
--   D5  alert.* settings writes re-run the nightly sweep
--   D6  closing a trip clears its open_trip_stale alert
--   D7  fn_acknowledge_alerts replaces the three direct alerts_*_ack policies
--   D1  fn_run_scheduled_jobs holds the timing; pg_cron calls it hourly
--   D2  last-run stamps in settings (jobs.nightly_last_run, jobs.weekly_last_run)
--   D8  pg_cron installed; the schedule is the last statement
--
-- Reversibility:
--   select cron.unschedule('fleet-hourly');
--   drop extension pg_cron;  -- only if nothing else uses it
--   drop trigger trips_clear_stale_alert on trips;
--   drop trigger settings_alert_resweep on settings;
--   drop trigger service_rules_recalc on service_rules;
--   drop trigger service_rules_clear_before_delete on service_rules;
--   drop function fn_run_scheduled_jobs(timestamptz), fn_acknowledge_alerts(uuid[]),
--     fn_clear_stale_trip_alert(), fn_settings_changed(), fn_service_rule_changed(),
--     fn_service_rule_deleting(), fn_recalc_rule_scope(uuid, text);
--   re-create recalc_service_status from 0004_functions.sql;
--   re-create alerts_owner_ack / alerts_fm_ack / alerts_editor_ack from 0007_rls.sql;
--   delete from settings where key in ('jobs.nightly_last_run', 'jobs.weekly_last_run');

-- ---------------------------------------------------------------------------
-- D3. recalc_service_status: only the rules that apply keep a status row
-- ---------------------------------------------------------------------------
-- Same body as 0004 plus the clean-up after the loop. service_status is a cache
-- this function owns (the FK from service_rules already cascades it away); the
-- alert it raised is cleared, never deleted, so the history stays.
create or replace function recalc_service_status(p_vehicle_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_vehicle   vehicles%rowtype;
  v_rule      record;
  v_last_date date;
  v_last_km   integer;
  v_due_date  date;
  v_due_km    integer;
  v_level     alert_level;
  v_status_id uuid;
  v_applied   uuid[] := '{}';
  v_stale     uuid;
begin
  select * into v_vehicle from vehicles where id = p_vehicle_id;
  if not found then
    return;
  end if;

  for v_rule in
    select distinct on (service_type) *
    from service_rules
    where is_active
      and (vehicle_id = p_vehicle_id or vehicle_type = v_vehicle.vehicle_type)
    -- 0004 EC-06: vehicle-level first, so distinct on keeps it.
    order by service_type, (vehicle_id is not null) desc
  loop
    v_applied := v_applied || v_rule.id;

    select date, odometer_km into v_last_date, v_last_km
    from maintenance_records
    where vehicle_id  = p_vehicle_id
      and record_type = 'service'
      and service_type is not distinct from v_rule.service_type
    order by date desc, odometer_km desc
    limit 1;

    if v_last_date is null then
      v_last_date := v_vehicle.purchase_date;
      v_last_km   := 0;
    end if;

    v_due_km   := case when v_rule.interval_km is not null and v_last_km is not null
                       then v_last_km + v_rule.interval_km end;
    v_due_date := case when v_rule.interval_months is not null and v_last_date is not null
                       then v_last_date + make_interval(months => v_rule.interval_months) end;

    if v_due_km is null and v_due_date is null then
      v_level := 'ok';
    else
      v_level := fn_alert_level(v_due_km, v_due_date, v_vehicle.current_odometer_km);
    end if;

    insert into service_status (
      vehicle_id, service_rule_id, last_done_date, last_done_km,
      next_due_date, next_due_km, level
    )
    values (
      p_vehicle_id, v_rule.id, v_last_date, v_last_km,
      v_due_date, v_due_km, v_level
    )
    on conflict (vehicle_id, service_rule_id) do update
    set last_done_date = excluded.last_done_date,
        last_done_km   = excluded.last_done_km,
        next_due_date  = excluded.next_due_date,
        next_due_km    = excluded.next_due_km,
        level          = excluded.level
    returning id into v_status_id;

    perform fn_raise_alert(
      'service_due',
      p_vehicle_id,
      'service_status',
      v_status_id,
      v_level,
      format('%s %s', v_rule.service_type, v_level),
      format('%s due at %s km or %s.',
             v_rule.service_type,
             coalesce(v_due_km::text, 'n/a'),
             coalesce(v_due_date::text, 'n/a'))
    );

    v_last_date := null;
    v_last_km   := null;
  end loop;

  -- Spec FR-2: a rule that stopped applying stops alerting.
  for v_stale in
    select id from service_status
    where vehicle_id = p_vehicle_id
      and not (service_rule_id = any (v_applied))
  loop
    perform fn_clear_alerts_for_source('service_due', 'service_status', v_stale);
    delete from service_status where id = v_stale;
  end loop;
end;
$$;

comment on function recalc_service_status(uuid) is
  'Spec FR-17 (001) and FR-2 (007). Vehicle-level rules override type-level; never-serviced falls back to purchase date; status rows of rules that no longer apply are cleared and removed.';

-- ---------------------------------------------------------------------------
-- D4. Rule writes recompute the vehicles they touch
-- ---------------------------------------------------------------------------
create or replace function fn_recalc_rule_scope(p_vehicle_id uuid, p_vehicle_type text)
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_id uuid;
begin
  for v_id in
    select id from vehicles
    where status <> 'inactive'
      and case when p_vehicle_id is not null
               then id = p_vehicle_id
               else vehicle_type = p_vehicle_type end
  loop
    perform recalc_service_status(v_id);
  end loop;
end;
$$;

revoke all on function fn_recalc_rule_scope(uuid, text) from public, anon, authenticated;

create or replace function fn_service_rule_changed()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform fn_recalc_rule_scope(old.vehicle_id, old.vehicle_type);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform fn_recalc_rule_scope(new.vehicle_id, new.vehicle_type);
  end if;
  return null;
end;
$$;

-- The FK cascade removes the status rows of a deleted rule; their alerts must
-- be cleared while the rows still exist to be found.
create or replace function fn_service_rule_deleting()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_status uuid;
begin
  for v_status in select id from service_status where service_rule_id = old.id loop
    perform fn_clear_alerts_for_source('service_due', 'service_status', v_status);
  end loop;
  return old;
end;
$$;

create trigger service_rules_clear_before_delete
  before delete on service_rules
  for each row execute function fn_service_rule_deleting();

create trigger service_rules_recalc
  after insert or update or delete on service_rules
  for each row execute function fn_service_rule_changed();

-- ---------------------------------------------------------------------------
-- D5. Threshold writes re-run the sweep (spec FR-4)
-- ---------------------------------------------------------------------------
create or replace function fn_settings_changed()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  perform fn_nightly_alert_sweep();
  return null;
end;
$$;

create trigger settings_alert_resweep
  after insert or update on settings
  for each row
  when (new.key like 'alert.%')
  execute function fn_settings_changed();

-- ---------------------------------------------------------------------------
-- D6. Closing a trip clears its stale-trip alert (spec FR-5)
-- ---------------------------------------------------------------------------
create or replace function fn_clear_stale_trip_alert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  perform fn_clear_alerts_for_source('open_trip_stale', 'trips', new.id);
  return new;
end;
$$;

create trigger trips_clear_stale_alert
  after update on trips
  for each row
  when (old.status is distinct from new.status and new.status = 'closed')
  execute function fn_clear_stale_trip_alert();

-- ---------------------------------------------------------------------------
-- D7. Acknowledge through one function (spec FR-6)
-- ---------------------------------------------------------------------------
-- The 0007 ack policies checked only acknowledged_by = auth.uid(), so a console
-- user could rewrite level, title or cleared_at directly. With them gone no
-- client update reaches alerts; this function changes the two ack columns only.
create or replace function fn_acknowledge_alerts(p_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_count integer;
begin
  if not (auth_is_active() and auth_role() in ('owner', 'fleet_manager', 'editor')) then
    raise exception 'not permitted to acknowledge alerts' using errcode = '42501';
  end if;

  update alerts
  set acknowledged_by = auth.uid(),
      acknowledged_at = now()
  where id = any (coalesce(p_ids, '{}'))
    and cleared_at is null
    and acknowledged_at is null;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function fn_acknowledge_alerts(uuid[]) from public, anon;
grant execute on function fn_acknowledge_alerts(uuid[]) to authenticated;

drop policy if exists alerts_owner_ack  on alerts;
drop policy if exists alerts_fm_ack     on alerts;
drop policy if exists alerts_editor_ack on alerts;

-- ---------------------------------------------------------------------------
-- D1/D2. The timing rules, testable with a fixed clock (spec FR-1)
-- ---------------------------------------------------------------------------
create or replace function fn_run_scheduled_jobs(p_now timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_tz      text;
  v_local   timestamp;
  v_nightly timestamptz;
  v_weekly  timestamptz;
  v_ran_n   boolean := false;
  v_ran_w   boolean := false;
begin
  select value #>> '{}' into v_tz from settings where key = 'locale.timezone';
  begin
    v_local := p_now at time zone coalesce(v_tz, 'Europe/Rome');
  exception when others then
    -- Spec EC-7: a malformed timezone falls back rather than stopping the job.
    v_local := p_now at time zone 'Europe/Rome';
  end;

  begin
    select (value #>> '{}')::timestamptz into v_nightly from settings where key = 'jobs.nightly_last_run';
  exception when others then v_nightly := null;
  end;
  begin
    select (value #>> '{}')::timestamptz into v_weekly from settings where key = 'jobs.weekly_last_run';
  exception when others then v_weekly := null;
  end;

  if extract(hour from v_local) = 2
     or v_nightly is null
     or v_nightly < p_now - interval '25 hours' then
    perform fn_nightly_alert_sweep();
    insert into settings (key, value) values ('jobs.nightly_last_run', to_jsonb(p_now))
    on conflict (key) do update set value = excluded.value;
    v_ran_n := true;
  end if;

  if (extract(isodow from v_local) = 1 and extract(hour from v_local) = 2)
     or v_weekly is null
     or v_weekly < p_now - interval '8 days' then
    perform fn_weekly_stale_trip_sweep();
    insert into settings (key, value) values ('jobs.weekly_last_run', to_jsonb(p_now))
    on conflict (key) do update set value = excluded.value;
    v_ran_w := true;
  end if;

  return jsonb_build_object('nightly', v_ran_n, 'weekly', v_ran_w);
end;
$$;

comment on function fn_run_scheduled_jobs(timestamptz) is
  'ARCHITECTURE 7.1. Called hourly by pg_cron job fleet-hourly. Nightly sweep at 02 local (locale.timezone), weekly on Monday 02; both catch up when their stamp is stale.';

-- Only the scheduler (postgres) runs it.
revoke all on function fn_run_scheduled_jobs(timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- D8. pg_cron and the schedule
-- ---------------------------------------------------------------------------
create extension if not exists pg_cron with schema pg_catalog;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'fleet-hourly') then
    perform cron.unschedule('fleet-hourly');
  end if;
end;
$$;

select cron.schedule('fleet-hourly', '0 * * * *', 'select public.fn_run_scheduled_jobs()');

-- First run now: the stamps are absent, so both sweeps run and levels reflect
-- today rather than the day the seed ran.
select fn_run_scheduled_jobs();
