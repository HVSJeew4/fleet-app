-- 0005_triggers.sql
-- Change 001-foundation-auth-shell / T5
-- Bindings exactly as listed in design.md, "AC-9 checklist".
--
-- Trip-close triggers fire only on the transition into 'closed', not on every
-- update: a manager correcting a remark on a closed trip must not re-run the
-- odometer, service and fuel machinery.

-- ---------------------------------------------------------------------------
-- Odometer guard (FR-15)
-- ---------------------------------------------------------------------------
create trigger trips_guard_odometer
  after insert or update of end_odometer_km, start_odometer_km on trips
  for each row execute function fn_guard_odometer();

create trigger refuels_guard_odometer
  after insert on refuels
  for each row execute function fn_guard_odometer();

-- ---------------------------------------------------------------------------
-- Trip close: current odometer (FR-16), service recalc (FR-17), fuel (FR-22)
-- ---------------------------------------------------------------------------
create trigger trips_update_current_odometer
  after update on trips
  for each row
  when (old.status is distinct from new.status and new.status = 'closed')
  execute function fn_update_current_odometer();

create trigger trips_flag_fuel_anomaly
  after update on trips
  for each row
  when (old.status is distinct from new.status and new.status = 'closed')
  execute function fn_flag_fuel_anomaly();

-- Ordered after the two above by name (t > r, f): the service recalculation
-- must see the updated current_odometer_km. Postgres fires same-event triggers
-- in name order, so the 'z' prefix is load-bearing, not decoration.
create trigger zz_trips_recalc_service
  after update on trips
  for each row
  when (old.status is distinct from new.status and new.status = 'closed')
  execute function fn_recalc_after_trip_close();

-- ---------------------------------------------------------------------------
-- Vehicle status (FR-21)
-- ---------------------------------------------------------------------------
create trigger trips_sync_vehicle_status
  after insert or update or delete on trips
  for each row execute function fn_sync_vehicle_status();

create trigger issues_sync_vehicle_status
  after insert or update or delete on issues
  for each row execute function fn_sync_vehicle_status();

-- ---------------------------------------------------------------------------
-- Issue alerts (BRD FR-BRK-04)
-- ---------------------------------------------------------------------------
create trigger issues_alert
  after insert or update on issues
  for each row execute function fn_alert_on_issue();

-- ---------------------------------------------------------------------------
-- Maintenance: resolve the issue (FR-20), reset the schedule (FR-17)
-- ---------------------------------------------------------------------------
create trigger maintenance_resolve_issue
  after insert or update on maintenance_records
  for each row execute function fn_resolve_issue_on_repair();

-- Name-ordered after the above, so the schedule reset sees the resolved issue.
create trigger zz_maintenance_recalc_service
  after insert or update or delete on maintenance_records
  for each row execute function fn_recalc_after_maintenance();

-- ---------------------------------------------------------------------------
-- Stock (FR-19, FR-23)
-- ---------------------------------------------------------------------------
create trigger maintenance_parts_deduct_stock
  after insert on maintenance_parts
  for each row execute function fn_deduct_stock();

create trigger parts_clear_low_stock
  after update of qty_in_stock, min_stock on parts
  for each row execute function fn_clear_low_stock();

-- ---------------------------------------------------------------------------
-- Document expiry (FR-23, BRD FR-ALR-05 / FR-ALR-07)
-- ---------------------------------------------------------------------------
create trigger vehicle_documents_check_expiry
  after insert or update of expiry_date on vehicle_documents
  for each row execute function fn_check_document_expiry();
