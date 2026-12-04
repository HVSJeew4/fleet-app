-- 0009_drop_delete_policies.sql
-- Change 002-vehicles-documents-detail / T1. Decision D1, spec FR-26.
--
-- BRD section 6 says there is no deletion in this system. ARCHITECTURE 6.2
-- gives the fleet manager a delete column on vehicles and documents. The
-- proposal resolved that conflict in the BRD's favour: a truck that leaves the
-- fleet is deactivated, because its maintenance history is the record the
-- client is paying to keep, and a delete cascades into every cost figure the
-- dashboards report.
--
-- Hiding the button was never the fix. The browser session holds a real JWT
-- and reaches PostgREST directly, so a missing control is a missing control,
-- not an authorization boundary.
--
-- There is no policy named *_delete to drop. The grant arrives through
-- vehicles_fm_all and vehicle_documents_fm_all -- `for all` covers delete
-- alongside select, insert and update. Removing one verb therefore means
-- replacing each `for all` with the three the matrix actually needs. Nothing
-- else about the fleet manager's reach changes.
--
-- Reversible: drop the six policies below and recreate the two `for all`
-- policies exactly as 0007 wrote them.
--
-- A denied delete does not raise. RLS filters the rows out of the statement,
-- so the caller sees "0 rows" -- which is what supabase/tests/070 asserts and
-- what spec AC-12 describes.

-- ---------------------------------------------------------------------------
-- vehicles
-- ---------------------------------------------------------------------------
drop policy vehicles_fm_all on vehicles;

create policy vehicles_fm_select on vehicles
  for select using (auth_is_active() and auth_role() = 'fleet_manager');

create policy vehicles_fm_insert on vehicles
  for insert with check (auth_is_active() and auth_role() = 'fleet_manager');

create policy vehicles_fm_update on vehicles
  for update using (auth_is_active() and auth_role() = 'fleet_manager')
  with check (auth_is_active() and auth_role() = 'fleet_manager');

-- ---------------------------------------------------------------------------
-- vehicle_documents -- same row of the matrix, same treatment
-- ---------------------------------------------------------------------------
drop policy vehicle_documents_fm_all on vehicle_documents;

create policy vehicle_documents_fm_select on vehicle_documents
  for select using (auth_is_active() and auth_role() = 'fleet_manager');

create policy vehicle_documents_fm_insert on vehicle_documents
  for insert with check (auth_is_active() and auth_role() = 'fleet_manager');

create policy vehicle_documents_fm_update on vehicle_documents
  for update using (auth_is_active() and auth_role() = 'fleet_manager')
  with check (auth_is_active() and auth_role() = 'fleet_manager');

comment on table vehicles is
  'A vehicle is never deleted (BRD 6). Retirement is status = inactive, which keeps the maintenance history and the cost figures derived from it.';

comment on table vehicle_documents is
  'A document is never deleted and never edited in place on renewal (change 002, D2). A renewal inserts a new row; the superseded row stays as evidence the vehicle was legal on that date.';
