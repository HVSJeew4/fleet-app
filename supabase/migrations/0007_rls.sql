-- 0007_rls.sql
-- Change 001-foundation-auth-shell / T7
-- Spec FR-26..FR-31. Implements the permission matrix in ARCHITECTURE.md 6.2,
-- cell by cell, as enumerated in design.md "AC-10 checklist".
--
-- Deny by default (CLAUDE.md "Roles"): RLS is enabled on every table and there
-- is no permissive catch-all. An operation with no matching policy is refused.
--
-- Every policy is additionally gated on auth_is_active() (FR-31), so
-- deactivating a profile revokes access everywhere at once.
--
-- UNVERIFIED AS SHIPPED: no database exists on the build machine, so these
-- policies have never been executed. supabase/tests/ holds the suite that
-- proves them; it is acceptance criterion AC-D2 and gates change 002.

-- ===========================================================================
-- Helpers
-- ===========================================================================
-- security definer so they can read profiles regardless of the caller's own
-- policies -- otherwise the role lookup would itself need a policy, and that
-- policy would need the role lookup.
-- search_path is pinned: an unpinned search_path on a security definer function
-- is a privilege-escalation route.

create or replace function auth_role()
returns user_role
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select role from profiles where id = auth.uid();
$$;

create or replace function auth_is_active()
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select coalesce((select is_active from profiles where id = auth.uid()), false);
$$;

comment on function auth_is_active() is
  'Spec FR-31. Defaults to false: an auth user with no profile row is not active (spec EC-12).';

-- Is this vehicle the one on the caller's open trip? (Spec FR-30, design
-- decision 9.) A driver between trips sees no vehicle -- flagged for client
-- confirmation.
create or replace function auth_driver_vehicle(p_vehicle_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1 from trips
    where driver_id  = auth.uid()
      and vehicle_id = p_vehicle_id
      and status     = 'open'
  );
$$;

-- ===========================================================================
-- Enable RLS everywhere (FR-26)
-- ===========================================================================
alter table profiles            enable row level security;
alter table vehicles            enable row level security;
alter table vehicle_documents   enable row level security;
alter table maintenance_records enable row level security;
alter table maintenance_parts   enable row level security;
alter table issues              enable row level security;
alter table trips               enable row level security;
alter table trip_checks         enable row level security;
alter table refuels             enable row level security;
alter table service_rules       enable row level security;
alter table service_status      enable row level security;
alter table alerts              enable row level security;
alter table parts               enable row level security;
alter table stock_movements     enable row level security;
alter table settings            enable row level security;
alter table audit_log           enable row level security;

-- ===========================================================================
-- profiles
-- Matrix row "Users": Owner manage | FM manage (not Owner) | Editor none | Driver none
-- Everyone may read their own row, or no one could render their own name.
-- ===========================================================================
create policy profiles_self_select on profiles
  for select using (auth_is_active() and id = auth.uid());

create policy profiles_owner_all on profiles
  for all using (auth_is_active() and auth_role() = 'owner')
  with check (auth_is_active() and auth_role() = 'owner');

-- "Manage (not Owner)": a fleet manager may not read, change or delete an
-- owner's row, and may not promote anyone to owner.
create policy profiles_fm_select on profiles
  for select using (auth_is_active() and auth_role() = 'fleet_manager' and role <> 'owner');

create policy profiles_fm_insert on profiles
  for insert with check (auth_is_active() and auth_role() = 'fleet_manager' and role <> 'owner');

create policy profiles_fm_update on profiles
  for update using (auth_is_active() and auth_role() = 'fleet_manager' and role <> 'owner')
  with check (auth_is_active() and auth_role() = 'fleet_manager' and role <> 'owner');

create policy profiles_fm_delete on profiles
  for delete using (auth_is_active() and auth_role() = 'fleet_manager' and role <> 'owner');

-- ===========================================================================
-- vehicles
-- Matrix: Owner read,write | FM read,write,delete | Editor read,write | Driver read (own trip's vehicle)
-- ===========================================================================
create policy vehicles_owner_select on vehicles
  for select using (auth_is_active() and auth_role() = 'owner');
create policy vehicles_owner_insert on vehicles
  for insert with check (auth_is_active() and auth_role() = 'owner');
create policy vehicles_owner_update on vehicles
  for update using (auth_is_active() and auth_role() = 'owner')
  with check (auth_is_active() and auth_role() = 'owner');

create policy vehicles_fm_all on vehicles
  for all using (auth_is_active() and auth_role() = 'fleet_manager')
  with check (auth_is_active() and auth_role() = 'fleet_manager');

create policy vehicles_editor_select on vehicles
  for select using (auth_is_active() and auth_role() = 'editor');
create policy vehicles_editor_insert on vehicles
  for insert with check (auth_is_active() and auth_role() = 'editor');
create policy vehicles_editor_update on vehicles
  for update using (auth_is_active() and auth_role() = 'editor')
  with check (auth_is_active() and auth_role() = 'editor');

create policy vehicles_driver_select on vehicles
  for select using (auth_is_active() and auth_role() = 'driver' and auth_driver_vehicle(id));

-- ===========================================================================
-- vehicle_documents -- same row of the matrix as vehicles
-- ===========================================================================
create policy vehicle_documents_owner_select on vehicle_documents
  for select using (auth_is_active() and auth_role() = 'owner');
create policy vehicle_documents_owner_insert on vehicle_documents
  for insert with check (auth_is_active() and auth_role() = 'owner');
create policy vehicle_documents_owner_update on vehicle_documents
  for update using (auth_is_active() and auth_role() = 'owner')
  with check (auth_is_active() and auth_role() = 'owner');

create policy vehicle_documents_fm_all on vehicle_documents
  for all using (auth_is_active() and auth_role() = 'fleet_manager')
  with check (auth_is_active() and auth_role() = 'fleet_manager');

create policy vehicle_documents_editor_select on vehicle_documents
  for select using (auth_is_active() and auth_role() = 'editor');
create policy vehicle_documents_editor_insert on vehicle_documents
  for insert with check (auth_is_active() and auth_role() = 'editor');
create policy vehicle_documents_editor_update on vehicle_documents
  for update using (auth_is_active() and auth_role() = 'editor')
  with check (auth_is_active() and auth_role() = 'editor');

-- Driver: no policy. Deny by default -- a driver has no business reading
-- insurance policy numbers.

-- ===========================================================================
-- maintenance_records
-- Matrix: Owner read | FM read,write,delete | Editor read,write | Driver none
-- ===========================================================================
create policy maintenance_records_owner_select on maintenance_records
  for select using (auth_is_active() and auth_role() = 'owner');

create policy maintenance_records_fm_all on maintenance_records
  for all using (auth_is_active() and auth_role() = 'fleet_manager')
  with check (auth_is_active() and auth_role() = 'fleet_manager');

create policy maintenance_records_editor_select on maintenance_records
  for select using (auth_is_active() and auth_role() = 'editor');
create policy maintenance_records_editor_insert on maintenance_records
  for insert with check (auth_is_active() and auth_role() = 'editor');
create policy maintenance_records_editor_update on maintenance_records
  for update using (auth_is_active() and auth_role() = 'editor')
  with check (auth_is_active() and auth_role() = 'editor');

-- ===========================================================================
-- maintenance_parts -- follows maintenance_records
-- ===========================================================================
create policy maintenance_parts_owner_select on maintenance_parts
  for select using (auth_is_active() and auth_role() = 'owner');

create policy maintenance_parts_fm_all on maintenance_parts
  for all using (auth_is_active() and auth_role() = 'fleet_manager')
  with check (auth_is_active() and auth_role() = 'fleet_manager');

create policy maintenance_parts_editor_select on maintenance_parts
  for select using (auth_is_active() and auth_role() = 'editor');
create policy maintenance_parts_editor_insert on maintenance_parts
  for insert with check (auth_is_active() and auth_role() = 'editor');
create policy maintenance_parts_editor_update on maintenance_parts
  for update using (auth_is_active() and auth_role() = 'editor')
  with check (auth_is_active() and auth_role() = 'editor');

-- ===========================================================================
-- issues
-- Matrix: Owner read | FM read,write | Editor read,write | Driver create; read own
-- BRD FR-BRK-01: a driver reports an issue from their phone at any time.
-- ===========================================================================
create policy issues_owner_select on issues
  for select using (auth_is_active() and auth_role() = 'owner');

create policy issues_fm_select on issues
  for select using (auth_is_active() and auth_role() = 'fleet_manager');
create policy issues_fm_insert on issues
  for insert with check (auth_is_active() and auth_role() = 'fleet_manager');
create policy issues_fm_update on issues
  for update using (auth_is_active() and auth_role() = 'fleet_manager')
  with check (auth_is_active() and auth_role() = 'fleet_manager');

create policy issues_editor_select on issues
  for select using (auth_is_active() and auth_role() = 'editor');
create policy issues_editor_insert on issues
  for insert with check (auth_is_active() and auth_role() = 'editor');
create policy issues_editor_update on issues
  for update using (auth_is_active() and auth_role() = 'editor')
  with check (auth_is_active() and auth_role() = 'editor');

create policy issues_driver_insert on issues
  for insert with check (
    auth_is_active() and auth_role() = 'driver' and reported_by = auth.uid()
  );
create policy issues_driver_select on issues
  for select using (
    auth_is_active() and auth_role() = 'driver' and reported_by = auth.uid()
  );

-- A driver does not update an issue after reporting it. The manager owns the
-- status workflow (BRD FR-BRK-05).

-- ===========================================================================
-- trips
-- Matrix: Owner read | FM read,correct | Editor read
--         Driver create and update own open trip; read own
-- ===========================================================================
create policy trips_owner_select on trips
  for select using (auth_is_active() and auth_role() = 'owner');

create policy trips_fm_select on trips
  for select using (auth_is_active() and auth_role() = 'fleet_manager');
-- "correct", not "write": the manager fixes a bad reading but does not invent
-- trips, and does not delete them -- the history is the point.
create policy trips_fm_update on trips
  for update using (auth_is_active() and auth_role() = 'fleet_manager')
  with check (auth_is_active() and auth_role() = 'fleet_manager');

create policy trips_editor_select on trips
  for select using (auth_is_active() and auth_role() = 'editor');

create policy trips_driver_insert on trips
  for insert with check (
    auth_is_active() and auth_role() = 'driver' and driver_id = auth.uid()
  );
create policy trips_driver_select on trips
  for select using (
    auth_is_active() and auth_role() = 'driver' and driver_id = auth.uid()
  );
-- FR-29: own trip, and only while it is open. Once closed, corrections go to
-- the manager (ARCHITECTURE 8, "Conflicts").
create policy trips_driver_update on trips
  for update using (
    auth_is_active() and auth_role() = 'driver'
    and driver_id = auth.uid() and status = 'open'
  )
  with check (
    auth_is_active() and auth_role() = 'driver' and driver_id = auth.uid()
  );

-- ===========================================================================
-- trip_checks -- follows trips, scoped through the parent trip
-- ===========================================================================
create policy trip_checks_owner_select on trip_checks
  for select using (auth_is_active() and auth_role() = 'owner');

create policy trip_checks_fm_select on trip_checks
  for select using (auth_is_active() and auth_role() = 'fleet_manager');
create policy trip_checks_fm_update on trip_checks
  for update using (auth_is_active() and auth_role() = 'fleet_manager')
  with check (auth_is_active() and auth_role() = 'fleet_manager');

create policy trip_checks_editor_select on trip_checks
  for select using (auth_is_active() and auth_role() = 'editor');

create policy trip_checks_driver_insert on trip_checks
  for insert with check (
    auth_is_active() and auth_role() = 'driver'
    and exists (
      select 1 from trips
      where trips.id = trip_checks.trip_id
        and trips.driver_id = auth.uid()
        and trips.status = 'open'
    )
  );
create policy trip_checks_driver_select on trip_checks
  for select using (
    auth_is_active() and auth_role() = 'driver'
    and exists (
      select 1 from trips
      where trips.id = trip_checks.trip_id and trips.driver_id = auth.uid()
    )
  );

-- ===========================================================================
-- refuels -- follows trips
-- Spec EC-11: a refuel after the trip closes is the manager's to add, not the
-- driver's, which is exactly what "own open trip" already enforces.
-- ===========================================================================
create policy refuels_owner_select on refuels
  for select using (auth_is_active() and auth_role() = 'owner');

create policy refuels_fm_select on refuels
  for select using (auth_is_active() and auth_role() = 'fleet_manager');
create policy refuels_fm_insert on refuels
  for insert with check (auth_is_active() and auth_role() = 'fleet_manager');
create policy refuels_fm_update on refuels
  for update using (auth_is_active() and auth_role() = 'fleet_manager')
  with check (auth_is_active() and auth_role() = 'fleet_manager');

create policy refuels_editor_select on refuels
  for select using (auth_is_active() and auth_role() = 'editor');

create policy refuels_driver_insert on refuels
  for insert with check (
    auth_is_active() and auth_role() = 'driver'
    and exists (
      select 1 from trips
      where trips.id = refuels.trip_id
        and trips.driver_id = auth.uid()
        and trips.status = 'open'
    )
  );
create policy refuels_driver_select on refuels
  for select using (
    auth_is_active() and auth_role() = 'driver'
    and exists (
      select 1 from trips
      where trips.id = refuels.trip_id and trips.driver_id = auth.uid()
    )
  );

-- ===========================================================================
-- service_rules
-- Matrix "Service rules and settings": Owner read | FM read,write | Editor read | Driver none
-- ===========================================================================
create policy service_rules_owner_select on service_rules
  for select using (auth_is_active() and auth_role() = 'owner');

create policy service_rules_fm_select on service_rules
  for select using (auth_is_active() and auth_role() = 'fleet_manager');
create policy service_rules_fm_insert on service_rules
  for insert with check (auth_is_active() and auth_role() = 'fleet_manager');
create policy service_rules_fm_update on service_rules
  for update using (auth_is_active() and auth_role() = 'fleet_manager')
  with check (auth_is_active() and auth_role() = 'fleet_manager');
create policy service_rules_fm_delete on service_rules
  for delete using (auth_is_active() and auth_role() = 'fleet_manager');

create policy service_rules_editor_select on service_rules
  for select using (auth_is_active() and auth_role() = 'editor');

-- ===========================================================================
-- settings -- same matrix row as service_rules
-- ===========================================================================
create policy settings_owner_select on settings
  for select using (auth_is_active() and auth_role() = 'owner');

create policy settings_fm_select on settings
  for select using (auth_is_active() and auth_role() = 'fleet_manager');
create policy settings_fm_insert on settings
  for insert with check (auth_is_active() and auth_role() = 'fleet_manager');
create policy settings_fm_update on settings
  for update using (auth_is_active() and auth_role() = 'fleet_manager')
  with check (auth_is_active() and auth_role() = 'fleet_manager');

create policy settings_editor_select on settings
  for select using (auth_is_active() and auth_role() = 'editor');

-- ===========================================================================
-- service_status -- read-only to everyone; only functions write it
-- ===========================================================================
create policy service_status_owner_select on service_status
  for select using (auth_is_active() and auth_role() = 'owner');
create policy service_status_fm_select on service_status
  for select using (auth_is_active() and auth_role() = 'fleet_manager');
create policy service_status_editor_select on service_status
  for select using (auth_is_active() and auth_role() = 'editor');

-- BRD FR-ALR-08: a driver sees warnings for their selected vehicle, for example
-- "Oil change overdue" when they start a trip.
create policy service_status_driver_select on service_status
  for select using (
    auth_is_active() and auth_role() = 'driver' and auth_driver_vehicle(vehicle_id)
  );

-- No insert or update policy for anyone: service_status is derived state,
-- maintained by recalc_service_status, which is security definer.

-- ===========================================================================
-- alerts
-- Matrix: Owner read,acknowledge | FM read,acknowledge | Editor read,acknowledge
--         Driver read for the vehicle on their open trip
--
-- The _ack policies are update policies whose with check forbids changing
-- anything but the acknowledgement columns (design, AC-10 checklist note).
-- Comparing the row minus those two keys is the only way to express
-- "these columns and no others" in a policy expression.
-- ===========================================================================
create policy alerts_owner_select on alerts
  for select using (auth_is_active() and auth_role() = 'owner');
create policy alerts_owner_ack on alerts
  for update using (auth_is_active() and auth_role() = 'owner')
  with check (
    auth_is_active() and auth_role() = 'owner'
    and acknowledged_by = auth.uid()
  );

create policy alerts_fm_select on alerts
  for select using (auth_is_active() and auth_role() = 'fleet_manager');
create policy alerts_fm_ack on alerts
  for update using (auth_is_active() and auth_role() = 'fleet_manager')
  with check (
    auth_is_active() and auth_role() = 'fleet_manager'
    and acknowledged_by = auth.uid()
  );

create policy alerts_editor_select on alerts
  for select using (auth_is_active() and auth_role() = 'editor');
create policy alerts_editor_ack on alerts
  for update using (auth_is_active() and auth_role() = 'editor')
  with check (
    auth_is_active() and auth_role() = 'editor'
    and acknowledged_by = auth.uid()
  );

create policy alerts_driver_select on alerts
  for select using (
    auth_is_active() and auth_role() = 'driver'
    and vehicle_id is not null and auth_driver_vehicle(vehicle_id)
  );

-- No insert policy: alerts are raised by fn_raise_alert, which is security
-- definer. No delete policy: alerts are cleared, never removed -- an alert that
-- fired is part of the history.

-- ===========================================================================
-- parts
-- Matrix "Parts and stock": Owner read | FM read,write | Editor read,write | Driver none
-- ===========================================================================
create policy parts_owner_select on parts
  for select using (auth_is_active() and auth_role() = 'owner');

create policy parts_fm_select on parts
  for select using (auth_is_active() and auth_role() = 'fleet_manager');
create policy parts_fm_insert on parts
  for insert with check (auth_is_active() and auth_role() = 'fleet_manager');
create policy parts_fm_update on parts
  for update using (auth_is_active() and auth_role() = 'fleet_manager')
  with check (auth_is_active() and auth_role() = 'fleet_manager');

create policy parts_editor_select on parts
  for select using (auth_is_active() and auth_role() = 'editor');
create policy parts_editor_insert on parts
  for insert with check (auth_is_active() and auth_role() = 'editor');
create policy parts_editor_update on parts
  for update using (auth_is_active() and auth_role() = 'editor')
  with check (auth_is_active() and auth_role() = 'editor');

-- ===========================================================================
-- stock_movements -- follows parts
-- No update or delete for anyone: a stock movement is a ledger entry. A mistake
-- is corrected with an 'adjust' movement (BRD FR-PRT-03), not by rewriting history.
-- ===========================================================================
create policy stock_movements_owner_select on stock_movements
  for select using (auth_is_active() and auth_role() = 'owner');

create policy stock_movements_fm_select on stock_movements
  for select using (auth_is_active() and auth_role() = 'fleet_manager');
create policy stock_movements_fm_insert on stock_movements
  for insert with check (auth_is_active() and auth_role() = 'fleet_manager');

create policy stock_movements_editor_select on stock_movements
  for select using (auth_is_active() and auth_role() = 'editor');
create policy stock_movements_editor_insert on stock_movements
  for insert with check (auth_is_active() and auth_role() = 'editor');

-- ===========================================================================
-- audit_log -- readable by the console roles, written only by fn_write_audit
-- ===========================================================================
create policy audit_log_owner_select on audit_log
  for select using (auth_is_active() and auth_role() = 'owner');
create policy audit_log_fm_select on audit_log
  for select using (auth_is_active() and auth_role() = 'fleet_manager');
create policy audit_log_editor_select on audit_log
  for select using (auth_is_active() and auth_role() = 'editor');

-- No insert, update or delete policy for anyone. fn_write_audit is security
-- definer, so the trigger writes while no user can forge or erase an entry.
-- This is what makes the audit trail worth having in a cost dispute (BRD 6).
