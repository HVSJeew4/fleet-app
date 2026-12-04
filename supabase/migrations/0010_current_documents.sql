-- 0010_current_documents.sql
-- Change 002-vehicles-documents-detail / T2. Decisions D2, D3, D8.
-- Spec FR-15, FR-16, FR-27, FR-28.
--
-- Two problems, one definition of "current" between them.
--
-- 1. A renewal inserts a new row rather than editing the old one (D2), because
--    a certificate is evidence the vehicle was legal on a date. But
--    fn_check_document_expiry and fn_nightly_alert_sweep raise an alert for
--    EVERY vehicle_documents row with an expiry date. Last year's insurance is
--    expired by definition, so under D2 every renewal would leave a permanent
--    red alert behind it -- and an alert list nobody can clear is an alert list
--    nobody reads.
--
-- 2. The page must show the expiry colour without a second evaluator of the
--    threshold rule (CLAUDE.md rule 3). fn_document_level already owns that
--    rule and reads its window from settings, but it takes a date rather than
--    a table row, so PostgREST cannot expose it as a computed column. A view
--    computes it once, in the database, and PostgREST reads a view like a
--    table -- no RPC per row, no copy of the comparison in TypeScript.
--
-- Both need the same answer to "which of these is the current document?", so
-- the flag is defined once, in the view, and the alerting functions read it
-- from there.

-- ---------------------------------------------------------------------------
-- v_vehicle_documents
-- ---------------------------------------------------------------------------
-- security_invoker = on: the view runs with the caller's permissions, so RLS
-- on vehicle_documents still applies. Without it the view is a hole straight
-- through the policy matrix -- the same reason the four views in 0006 set it.
--
-- Current = the latest expiry per (vehicle_id, doc_type). Expiry rather than
-- issue date, because what matters is which certificate covers the vehicle
-- now. Ties break on created_at then id, so the flag is deterministic even
-- when two rows carry the same date (spec EC-11). A row with no expiry date
-- sorts last: a dated certificate always outranks an undated one.
create view v_vehicle_documents
with (security_invoker = on) as
select
  d.id,
  d.vehicle_id,
  d.doc_type,
  d.provider,
  d.reference_no,
  d.issue_date,
  d.expiry_date,
  d.notes,
  d.created_at,
  d.created_by,
  d.updated_at,
  d.updated_by,
  fn_document_level(d.expiry_date) as level,
  d.id = first_value(d.id) over (
    partition by d.vehicle_id, d.doc_type
    order by d.expiry_date desc nulls last, d.created_at desc, d.id
  ) as is_current
from vehicle_documents d;

comment on view v_vehicle_documents is
  'Spec FR-16, FR-27. level comes from fn_document_level so the badge on screen cannot drift from the alert in the database. is_current marks the latest expiry per vehicle and document type -- the single definition of "current" that fn_sync_document_alerts also reads.';

-- ---------------------------------------------------------------------------
-- fn_current_document_id
-- ---------------------------------------------------------------------------
-- The same rule the view applies, callable from the alerting path. It reads
-- vehicle_documents directly rather than the view: it is security definer and
-- runs during a trigger, where the caller's RLS would hide rows it must see
-- to decide which document superseded which.
create or replace function fn_current_document_id(
  p_vehicle_id uuid,
  p_doc_type   doc_type
)
returns uuid
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select d.id
  from vehicle_documents d
  where d.vehicle_id = p_vehicle_id
    and d.doc_type   = p_doc_type
  order by d.expiry_date desc nulls last, d.created_at desc, d.id
  limit 1;
$$;

comment on function fn_current_document_id is
  'Spec FR-27. The ordering here and the window in v_vehicle_documents are the same rule; change both together or neither.';

-- ---------------------------------------------------------------------------
-- fn_sync_document_alerts
-- ---------------------------------------------------------------------------
-- One group of documents -- one vehicle, one type -- brought into agreement
-- with the alerts table. The current document alerts at its level; every
-- superseded one has its alert cleared.
--
-- Both the trigger and the nightly sweep call this, so "superseded documents
-- are quiet" has exactly one implementation.
create or replace function fn_sync_document_alerts(
  p_vehicle_id uuid,
  p_doc_type   doc_type
)
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_current uuid := fn_current_document_id(p_vehicle_id, p_doc_type);
  v_doc     vehicle_documents%rowtype;
  v_level   alert_level;
begin
  for v_doc in
    select * from vehicle_documents
    where vehicle_id = p_vehicle_id and doc_type = p_doc_type
  loop
    -- Superseded: it was true once, it is history now.
    if v_doc.id is distinct from v_current then
      perform fn_clear_alerts_for_source('document_expiry', 'vehicle_documents', v_doc.id);
      continue;
    end if;

    v_level := fn_document_level(v_doc.expiry_date);

    -- Spec EC-05: no expiry recorded never alerts, and is not 'ok'.
    if v_level is null then
      perform fn_clear_alerts_for_source('document_expiry', 'vehicle_documents', v_doc.id);
      continue;
    end if;

    -- fn_raise_alert clears on 'ok', so a renewed certificate puts the alert
    -- away without a second code path (BRD FR-ALR-07).
    perform fn_raise_alert(
      'document_expiry',
      v_doc.vehicle_id,
      'vehicle_documents',
      v_doc.id,
      v_level,
      format('%s %s', v_doc.doc_type, v_level),
      format('Expires %s.', v_doc.expiry_date)
    );
  end loop;
end;
$$;

comment on function fn_sync_document_alerts is
  'Spec FR-28. Only the current document of a (vehicle, type) pair alerts; superseded rows are cleared. Shared by the write trigger and the nightly sweep.';

-- ---------------------------------------------------------------------------
-- fn_check_document_expiry -- now a group sync, not a row check
-- ---------------------------------------------------------------------------
-- Inserting a renewal changes the answer for the row that came before it, so
-- the trigger can no longer look only at its own row.
create or replace function fn_check_document_expiry()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  -- Moving a document to another vehicle or type leaves the group it came
  -- from with a new current row. Sync that one too, or the certificate it
  -- promoted stays silent.
  if tg_op = 'UPDATE'
     and (old.vehicle_id is distinct from new.vehicle_id
          or old.doc_type is distinct from new.doc_type) then
    perform fn_sync_document_alerts(old.vehicle_id, old.doc_type);
  end if;

  perform fn_sync_document_alerts(new.vehicle_id, new.doc_type);
  return new;
end;
$$;

-- The trigger fired on `update of expiry_date` only, which was right when a
-- row answered for itself. Now that vehicle_id and doc_type decide which row
-- is current, a change to either must re-sync as well.
create or replace trigger vehicle_documents_check_expiry
  after insert or update on vehicle_documents
  for each row execute function fn_check_document_expiry();

-- ---------------------------------------------------------------------------
-- fn_nightly_alert_sweep -- same narrowing, time-based path
-- ---------------------------------------------------------------------------
-- The write path and the nightly path must not disagree about which document
-- is current, so the sweep now walks groups rather than rows and calls the
-- same function.
create or replace function fn_nightly_alert_sweep()
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_vehicle_id uuid;
  v_group      record;
begin
  -- Time-based service rules move without anyone touching a row.
  for v_vehicle_id in select id from vehicles where status <> 'inactive' loop
    perform recalc_service_status(v_vehicle_id);
  end loop;

  for v_group in
    select distinct vehicle_id, doc_type from vehicle_documents
  loop
    perform fn_sync_document_alerts(v_group.vehicle_id, v_group.doc_type);
  end loop;
end;
$$;

comment on function fn_nightly_alert_sweep() is
  'ARCHITECTURE 7.1 nightly job. Scheduled with pg_cron in change 005. Document alerts follow the current document only (change 002, FR-28).';

-- ---------------------------------------------------------------------------
-- One pass over the existing data
-- ---------------------------------------------------------------------------
-- Rows that were seeded before this migration carry alerts raised under the
-- old every-row rule. Syncing every group now clears the ones that should
-- never have existed, so the fix applies to history and not only to the next
-- write.
do $$
declare
  v_group record;
begin
  for v_group in select distinct vehicle_id, doc_type from vehicle_documents loop
    perform fn_sync_document_alerts(v_group.vehicle_id, v_group.doc_type);
  end loop;
end;
$$;

-- The view and the sweep both filter on (vehicle_id, doc_type).
create index if not exists vehicle_documents_vehicle_type_idx
  on vehicle_documents (vehicle_id, doc_type, expiry_date desc);
