-- 080_current_documents.sql
-- Change 002-vehicles-documents-detail / T2
-- Migration 0010: v_vehicle_documents and current-document alerting.
-- Spec FR-15, FR-16, FR-27, FR-28. Decisions D2, D3, D8.
--
-- 0010 made document alerting NARROWER, and a narrowing can fail in two
-- opposite directions. Silencing a superseded certificate is the fix; silencing
-- the certificate that actually expired would be a far worse bug than the one
-- being fixed, and it would look identical from the alerts table. So every
-- "stays quiet" assertion below is paired with a "still fires" one.
--
-- Alerts are counted as the fleet manager, who may read them (ARCHITECTURE 6.2).

begin;
select plan(20);
select tests.seed_fixtures();

select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');

-- ---------------------------------------------------------------------------
-- A single expired certificate alerts, as it always did.
-- ---------------------------------------------------------------------------
insert into vehicle_documents (id, vehicle_id, doc_type, expiry_date)
values ('00000000-0000-0000-0000-0000000d0001',
        '00000000-0000-0000-0000-00000000a001', 'insurance', current_date - 10);

select is(
  (select level from alerts
   where source_table = 'vehicle_documents'
     and source_id = '00000000-0000-0000-0000-0000000d0001'
     and cleared_at is null),
  'expired'::alert_level,
  'an expired insurance certificate raises an expired alert'
);

-- ---------------------------------------------------------------------------
-- The renewal. This is the case 0010 exists for.
-- ---------------------------------------------------------------------------
insert into vehicle_documents (id, vehicle_id, doc_type, expiry_date)
values ('00000000-0000-0000-0000-0000000d0002',
        '00000000-0000-0000-0000-00000000a001', 'insurance', current_date + 365);

select is(
  (select count(*)::integer from alerts
   where source_table = 'vehicle_documents'
     and source_id = '00000000-0000-0000-0000-0000000d0001'
     and cleared_at is null),
  0,
  'renewing clears the superseded certificate alert (FR-28 -- the defect 0010 fixes)'
);

select is(
  (select count(*)::integer from alerts
   where source_table = 'vehicle_documents'
     and source_id = '00000000-0000-0000-0000-0000000d0002'
     and cleared_at is null),
  0,
  'a valid renewal raises nothing -- ok is the absence of a problem'
);

select is(
  (select count(*)::integer from vehicle_documents
   where id = '00000000-0000-0000-0000-0000000d0001'),
  1,
  'the superseded certificate is still on file -- renewal inserts, never replaces (D2)'
);

-- ---------------------------------------------------------------------------
-- is_current and level, read through the view.
-- ---------------------------------------------------------------------------
select ok(
  (select is_current from v_vehicle_documents
   where id = '00000000-0000-0000-0000-0000000d0002'),
  'the renewal is the current insurance document'
);

select ok(
  not (select is_current from v_vehicle_documents
       where id = '00000000-0000-0000-0000-0000000d0001'),
  'the superseded certificate is not current'
);

select is(
  (select level from v_vehicle_documents
   where id = '00000000-0000-0000-0000-0000000d0001'),
  'expired'::alert_level,
  'the view still reports the superseded certificate as expired -- quiet is not the same as green'
);

select is(
  (select level from v_vehicle_documents
   where id = '00000000-0000-0000-0000-0000000d0002'),
  'ok'::alert_level,
  'the view reports the renewal as ok'
);

select is(
  (select count(*)::integer from v_vehicle_documents
   where vehicle_id = '00000000-0000-0000-0000-00000000a001'
     and doc_type = 'insurance' and is_current),
  1,
  'exactly one document per vehicle and type is current (EC-11)'
);

-- ---------------------------------------------------------------------------
-- A back-dated row must not resurrect the alert.
-- ---------------------------------------------------------------------------
-- Someone enters an old certificate they found in a folder. It is expired, but
-- it is not the one covering the truck, so it must stay silent.
insert into vehicle_documents (id, vehicle_id, doc_type, expiry_date)
values ('00000000-0000-0000-0000-0000000d0003',
        '00000000-0000-0000-0000-00000000a001', 'insurance', current_date - 900);

select is(
  (select count(*)::integer from alerts
   where source_table = 'vehicle_documents'
     and source_id = '00000000-0000-0000-0000-0000000d0003'
     and cleared_at is null),
  0,
  'a back-dated expired certificate raises nothing -- it is not the current one'
);

select ok(
  (select is_current from v_vehicle_documents
   where id = '00000000-0000-0000-0000-0000000d0002'),
  'adding an older certificate does not change which one is current'
);

-- ---------------------------------------------------------------------------
-- The other direction: the current document still alerts at every level.
-- ---------------------------------------------------------------------------
insert into vehicle_documents (id, vehicle_id, doc_type, expiry_date)
values ('00000000-0000-0000-0000-0000000d0004',
        '00000000-0000-0000-0000-00000000a001', 'road_tax', current_date);

select is(
  (select level from alerts
   where source_table = 'vehicle_documents'
     and source_id = '00000000-0000-0000-0000-0000000d0004'
     and cleared_at is null),
  'due'::alert_level,
  'a certificate expiring today is due, and still alerts'
);

insert into vehicle_documents (id, vehicle_id, doc_type, expiry_date)
values ('00000000-0000-0000-0000-0000000d0005',
        '00000000-0000-0000-0000-00000000a001', 'inspection', current_date + 10);

select is(
  (select level from alerts
   where source_table = 'vehicle_documents'
     and source_id = '00000000-0000-0000-0000-0000000d0005'
     and cleared_at is null),
  'upcoming'::alert_level,
  'a certificate inside the warning window is upcoming, and still alerts'
);

-- ---------------------------------------------------------------------------
-- No expiry recorded: never alerts, and is not ok (EC-05).
-- ---------------------------------------------------------------------------
insert into vehicle_documents (id, vehicle_id, doc_type, expiry_date)
values ('00000000-0000-0000-0000-0000000d0006',
        '00000000-0000-0000-0000-00000000a001', 'permit', null);

select is(
  (select count(*)::integer from alerts
   where source_table = 'vehicle_documents'
     and source_id = '00000000-0000-0000-0000-0000000d0006'
     and cleared_at is null),
  0,
  'a document with no expiry date raises nothing (EC-05)'
);

select is(
  (select level from v_vehicle_documents
   where id = '00000000-0000-0000-0000-0000000d0006'),
  null::alert_level,
  'a document with no expiry date has no level -- null, never ok (EC-05)'
);

-- ---------------------------------------------------------------------------
-- Renewing a due document clears it (BRD FR-ALR-07).
-- ---------------------------------------------------------------------------
insert into vehicle_documents (id, vehicle_id, doc_type, expiry_date)
values ('00000000-0000-0000-0000-0000000d0007',
        '00000000-0000-0000-0000-00000000a001', 'road_tax', current_date + 365);

select is(
  (select count(*)::integer from alerts
   where source_table = 'vehicle_documents'
     and source_id = '00000000-0000-0000-0000-0000000d0004'
     and cleared_at is null),
  0,
  'renewing a due road tax clears its alert'
);

-- ---------------------------------------------------------------------------
-- The nightly sweep agrees with the write trigger.
-- ---------------------------------------------------------------------------
-- The two paths used to share a rule and now share a function; if they ever
-- disagree about which document is current, this is where it shows.
select tests.clear_authentication();
select lives_ok(
  $$select fn_nightly_alert_sweep()$$,
  'the nightly sweep runs'
);

select tests.authenticate_as('00000000-0000-0000-0000-0000000000f1');

select is(
  (select count(*)::integer from alerts
   where source_table = 'vehicle_documents'
     and source_id in ('00000000-0000-0000-0000-0000000d0001',
                       '00000000-0000-0000-0000-0000000d0003',
                       '00000000-0000-0000-0000-0000000d0004')
     and cleared_at is null),
  0,
  'the sweep leaves superseded certificates quiet -- it does not re-raise what the trigger cleared'
);

select is(
  (select level from alerts
   where source_table = 'vehicle_documents'
     and source_id = '00000000-0000-0000-0000-0000000d0005'
     and cleared_at is null),
  'upcoming'::alert_level,
  'the sweep keeps the current inspection alert standing'
);

-- ---------------------------------------------------------------------------
-- The view is not a hole through the policy matrix.
-- ---------------------------------------------------------------------------
select tests.authenticate_as('00000000-0000-0000-0000-0000000000d1');

select is(
  (select count(*)::integer from v_vehicle_documents),
  0,
  'a driver reads no rows through v_vehicle_documents (security_invoker = on)'
);

select * from finish();
rollback;
