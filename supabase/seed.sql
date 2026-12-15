-- seed.sql
-- Change 001-foundation-auth-shell / T18. Spec FR-46.
--
-- ============================================================================
-- DEMO DATA. NOT CLIENT DATA.
-- ============================================================================
-- Every registration, name, policy number and cost below is invented. The
-- client's real fleet and their existing Excel history are imported in change
-- 007, through the import module -- never by editing this file.
--
-- Registrations use the obviously-fake DEMO prefix rather than plausible
-- Italian plates, so a screenshot taken at a demo cannot be mistaken for the
-- client's own records.
--
-- ARCHITECTURE 12: "a demo fleet of 50 Italian trucks with 12 months of trips,
-- repairs and fuel, so dashboards look real in the demo."
--
-- WHY THERE IS SO MUCH GENERATED HISTORY
-- The first version of this file seeded 8 vehicles with high odometers and no
-- service records. That is logically consistent -- spec EC-03 falls back to
-- odometer 0 when a vehicle has never been serviced -- but it made 48 of 49
-- service statuses "overdue" at once, and left every cost chart empty. A demo
-- where everything is red tells the client nothing, and BRD 13 asks the Owner
-- to answer "which trucks cost us the most, and why?" from this data.
--
-- So history is generated: each vehicle gets a service record positioned to
-- land it in a chosen alert band, plus 12 months of trips, refuels, repairs
-- and issues.
--
-- Deterministic: odometers, costs and dates derive from the vehicle index, so
-- re-seeding reproduces the same fleet and a demo can be rehearsed.
--
-- Applied by: supabase db reset
--             or scripts/apply-sql.mjs where Postgres is unreachable.

-- ---------------------------------------------------------------------------
-- Clear previous demo data (idempotent re-seed)
-- ---------------------------------------------------------------------------
-- Order matters: children before parents, because vehicles are on delete
-- restrict (BRD FR-VEH-01 deactivates vehicles, never deletes them).
truncate table
  audit_log, alerts, service_status, stock_movements, maintenance_parts,
  maintenance_records, trip_checks, refuels, issues, trips,
  vehicle_documents, service_rules, parts, vehicles
restart identity cascade;

-- ---------------------------------------------------------------------------
-- Settings. BRD FR-ALR-04: thresholds are configurable.
-- ---------------------------------------------------------------------------
insert into settings (key, value) values
  ('alert.upcoming_km',               '2000'),
  ('alert.upcoming_days',             '30'),
  ('alert.document_upcoming_days',    '30'),
  ('alert.fuel_anomaly_pct',          '20'),
  ('alert.fuel_anomaly_window_days',  '90'),
  ('alert.stale_trip_days',           '7'),
  ('units.distance',                  '"km"'),
  ('units.volume',                    '"l"'),
  ('units.currency',                  '"EUR"'),
  ('locale.timezone',                 '"Europe/Rome"')
on conflict (key) do update set value = excluded.value;

-- ---------------------------------------------------------------------------
-- Users, one per role (BRD 6).
-- ---------------------------------------------------------------------------
-- profiles.id references auth.users(id), so the auth rows must exist first.
-- These are shells: an id and an email, and NO PASSWORD. Nobody can sign in as
-- them until a password is set.
--
-- That is deliberate. A password committed to a seed file ends up in the
-- repository, and then in production. To make these accounts usable for a
-- demo, run:
--
--     node scripts/set-demo-passwords.mjs
--
-- which takes the password from an environment variable and never writes it
-- to disk.
-- aud and role are not decoration: GoTrue looks an account up by email AND
-- aud = 'authenticated'. A row with a null aud is invisible to the login
-- endpoint, which answers "Invalid login credentials" as though the password
-- were wrong. The token columns are '' rather than null for the same family of
-- reason -- GoTrue scans them into Go strings.
insert into auth.users (
  instance_id, id, aud, role, email,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000',
  u.id, 'authenticated', 'authenticated', u.email,
  now(), now(), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{}'::jsonb,
  '', '', '', ''
from (values
  ('10000000-0000-4000-8000-000000000001'::uuid, 'owner@demo.invalid'),
  ('10000000-0000-4000-8000-000000000002'::uuid, 'manager@demo.invalid'),
  ('10000000-0000-4000-8000-000000000003'::uuid, 'editor@demo.invalid'),
  ('10000000-0000-4000-8000-000000000004'::uuid, 'driver1@demo.invalid'),
  ('10000000-0000-4000-8000-000000000005'::uuid, 'driver2@demo.invalid'),
  ('10000000-0000-4000-8000-000000000006'::uuid, 'driver3@demo.invalid'),
  ('10000000-0000-4000-8000-000000000007'::uuid, 'driver4@demo.invalid')
) as u(id, email)
-- Not "do nothing": this seed has to be able to repair rows left behind by an
-- earlier run. auth.users survives the truncate above, so a row written by a
-- previous version of this file would otherwise keep its old, broken columns
-- for ever. encrypted_password is deliberately absent -- scripts/set-demo-
-- passwords.mjs owns it, and re-seeding must not silently revoke sign-in.
on conflict (id) do update set
  instance_id            = excluded.instance_id,
  aud                    = excluded.aud,
  role                   = excluded.role,
  email                  = excluded.email,
  email_confirmed_at     = coalesce(auth.users.email_confirmed_at, excluded.email_confirmed_at),
  -- created_at is scanned into a non-nullable timestamp by GoTrue. A null here
  -- is the difference between a working login and a 500 that says only
  -- "Database error querying schema".
  created_at             = coalesce(auth.users.created_at, excluded.created_at),
  updated_at             = now(),
  raw_app_meta_data      = excluded.raw_app_meta_data,
  raw_user_meta_data     = coalesce(auth.users.raw_user_meta_data, excluded.raw_user_meta_data),
  confirmation_token     = coalesce(auth.users.confirmation_token, ''),
  recovery_token         = coalesce(auth.users.recovery_token, ''),
  email_change_token_new = coalesce(auth.users.email_change_token_new, ''),
  email_change           = coalesce(auth.users.email_change, '');

-- An auth.users row alone cannot sign in. GoTrue resolves an email/password
-- grant through auth.identities, and a user with no identity row fails the
-- lookup with "Database error querying schema" -- a 500 that reads like a
-- server fault rather than the missing row it is. One identity per user,
-- provider 'email', provider_id equal to the user id.
insert into auth.identities (
  provider_id, user_id, identity_data, provider,
  last_sign_in_at, created_at, updated_at
)
select
  u.id::text, u.id,
  jsonb_build_object(
    'sub', u.id::text,
    'email', u.email,
    'email_verified', true,
    'phone_verified', false
  ),
  'email', now(), now(), now()
from auth.users u
where u.email like '%@demo.invalid'
on conflict (provider_id, provider) do update set
  identity_data = excluded.identity_data,
  updated_at    = now();

insert into profiles (id, full_name, email, phone, role, is_active) values
  ('10000000-0000-4000-8000-000000000001', 'Demo Owner',    'owner@demo.invalid',   null, 'owner',         true),
  ('10000000-0000-4000-8000-000000000002', 'Demo Manager',  'manager@demo.invalid', null, 'fleet_manager', true),
  ('10000000-0000-4000-8000-000000000003', 'Demo Editor',   'editor@demo.invalid',  null, 'editor',        true),
  ('10000000-0000-4000-8000-000000000004', 'Demo Driver A', 'driver1@demo.invalid', null, 'driver',        true),
  ('10000000-0000-4000-8000-000000000005', 'Demo Driver B', 'driver2@demo.invalid', null, 'driver',        true),
  ('10000000-0000-4000-8000-000000000006', 'Demo Driver C', 'driver3@demo.invalid', null, 'driver',        true),
  ('10000000-0000-4000-8000-000000000007', 'Demo Driver D', 'driver4@demo.invalid', null, 'driver',        true)
on conflict (id) do update
  set full_name = excluded.full_name,
      role      = excluded.role,
      is_active = excluded.is_active;

-- ---------------------------------------------------------------------------
-- Service rules, from BRD FR-ALR-02.
-- ---------------------------------------------------------------------------
-- "Default rule examples, to be confirmed by the client". These are plausible
-- heavy-truck intervals, NOT the client's. BRD 14 asks them to confirm the
-- real ones; they are rows, so changing them needs no migration.
insert into service_rules (vehicle_type, service_type, interval_km, interval_months) values
  ('tractor', 'engine_oil',        60000,  12),
  ('tractor', 'air_fuel_filters',  90000,  24),
  ('tractor', 'brake_inspection',  40000,   6),
  ('tractor', 'tyre_rotation',     50000,  null),  -- distance only (spec EC-04)
  ('tractor', 'gearbox_oil',      240000,  48),
  ('tractor', 'coolant',          180000,  36),
  ('tractor', 'annual_service',      null,  12);   -- time only (spec EC-04)

-- ---------------------------------------------------------------------------
-- Parts catalogue, with two items below their minimum (BRD FR-PRT-04).
-- ---------------------------------------------------------------------------
insert into parts (id, name, part_no, category, unit, unit_cost, supplier, qty_in_stock, min_stock, compatible_vehicle_types) values
  ('30000000-0000-4000-8000-000000000001', 'Engine oil 15W-40 (20 l)', 'DEMO-OIL-1540', 'engine',       'drum',  92.00, 'Demo Ricambi', 48, 10, '{tractor}'),
  ('30000000-0000-4000-8000-000000000002', 'Oil filter',               'DEMO-FLT-OIL',  'engine',       'pcs',   28.50, 'Demo Ricambi', 60, 15, '{tractor}'),
  ('30000000-0000-4000-8000-000000000003', 'Air filter',               'DEMO-FLT-AIR',  'engine',       'pcs',   46.00, 'Demo Ricambi', 34, 10, '{tractor}'),
  ('30000000-0000-4000-8000-000000000004', 'Fuel filter',              'DEMO-FLT-FUEL', 'engine',       'pcs',   34.00, 'Demo Ricambi', 29, 10, '{tractor}'),
  ('30000000-0000-4000-8000-000000000005', 'Brake pad set (axle)',     'DEMO-BRK-PAD',  'brakes',       'set',  185.00, 'Demo Freni',   18,  6, '{tractor}'),
  ('30000000-0000-4000-8000-000000000006', 'Brake disc',               'DEMO-BRK-DISC', 'brakes',       'pcs',  240.00, 'Demo Freni',   12,  4, '{tractor}'),
  ('30000000-0000-4000-8000-000000000007', 'Drive tyre 315/80 R22.5',  'DEMO-TYR-315',  'tyres',        'pcs',  410.00, 'Demo Gomme',   24,  8, '{tractor}'),
  ('30000000-0000-4000-8000-000000000008', 'Headlight bulb H7',        'DEMO-ELE-H7',   'electrical',   'pcs',    9.50, 'Demo Ricambi', 80, 20, '{tractor}'),
  ('30000000-0000-4000-8000-000000000009', 'Coolant (10 l)',           'DEMO-CLT-10',   'engine',       'can',   38.00, 'Demo Ricambi', 22,  8, '{tractor}'),
  ('30000000-0000-4000-8000-00000000000a', 'Shock absorber',           'DEMO-SUS-SHK',  'suspension',   'pcs',  165.00, 'Demo Ricambi', 14,  6, '{tractor}'),
  ('30000000-0000-4000-8000-00000000000b', 'Clutch kit',               'DEMO-TRN-CLT',  'transmission', 'set', 890.00, 'Demo Ricambi',  4,  2, '{tractor}'),
  ('30000000-0000-4000-8000-00000000000c', 'Gearbox oil (20 l)',       'DEMO-TRN-OIL',  'transmission', 'drum', 148.00, 'Demo Ricambi',  9,  4, '{tractor}');

-- ===========================================================================
-- The fleet, and twelve months of history
-- ===========================================================================
do $seed$
declare
  v_makes       text[]  := array['Iveco','Scania','Volvo','MAN','Mercedes','DAF','Renault'];
  v_models      text[]  := array['S-Way 480','R450','FH 460','TGX 18.510','Actros 1851','XF 480','T High 520'];
  v_cities      text[]  := array['Milano','Bologna','Firenze','Roma','Napoli','Torino','Verona','Bari','Genova','Padova'];
  v_drivers     uuid[]  := array[
                             '10000000-0000-4000-8000-000000000004'::uuid,
                             '10000000-0000-4000-8000-000000000005'::uuid,
                             '10000000-0000-4000-8000-000000000006'::uuid,
                             '10000000-0000-4000-8000-000000000007'::uuid];
  v_part_ids    uuid[]  := array[
                             '30000000-0000-4000-8000-000000000001'::uuid,
                             '30000000-0000-4000-8000-000000000002'::uuid,
                             '30000000-0000-4000-8000-000000000003'::uuid,
                             '30000000-0000-4000-8000-000000000005'::uuid,
                             '30000000-0000-4000-8000-000000000007'::uuid,
                             '30000000-0000-4000-8000-000000000008'::uuid];

  v_fleet_size  integer := 50;          -- BRD 1: "approximately 50 heavy trucks"
  i             integer;
  v_id          uuid;
  v_status      vehicle_status;
  v_purchase    date;
  v_odo         integer;                -- running odometer as history is built
  v_final_odo   integer;
  v_tank        numeric(8,2);

  -- Per-trip working values
  t             integer;
  v_trip_id     uuid;
  v_trip_start  timestamptz;
  v_trip_km     integer;
  v_litres      numeric(8,2);
  v_driver      uuid;
  v_trips_per_vehicle integer;

  -- Service positioning
  v_rule        record;
  v_band        integer;
  v_last_km     integer;
  v_last_date   date;

  v_maint_id    uuid;
  v_issue_id    uuid;
begin
  for i in 1 .. v_fleet_size loop
    v_id := ('20000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid;

    -- Status mix. Most trucks are working; a few are not. Kept proportionate
    -- so the dashboard's status counts look like a real Tuesday.
    v_status := case
      when i % 25 = 0 then 'inactive'
      when i % 17 = 0 then 'broken_down'
      when i % 11 = 0 then 'in_maintenance'
      when i % 4  = 0 then 'on_trip'
      else 'active'
    end;

    v_purchase := date '2018-01-01' + ((i * 53) % 2200);
    v_tank     := 900 + ((i * 37) % 400);

    -- Start each vehicle at zero and let the generated history raise it. The
    -- odometer guard (fn_guard_odometer) compares every reading against
    -- vehicles.current_odometer_km, so backfilling history onto a vehicle that
    -- already shows 400,000 km would raise a data-quality alert per trip.
    -- Building upward from zero is both realistic and quiet.
    insert into vehicles (
      id, registration_no, make, model, year, vin, engine_no, vehicle_type,
      fuel_type, tank_capacity_l, purchase_date, current_odometer_km, status, notes
    ) values (
      v_id,
      'DEMO-' || lpad(i::text, 3, '0'),
      v_makes[1 + (i % array_length(v_makes, 1))],
      v_models[1 + (i % array_length(v_models, 1))],
      2018 + (i % 7),
      'DEMOVIN' || lpad(i::text, 10, '0'),
      'DEMOENG' || lpad(i::text, 8, '0'),
      'tractor',
      'diesel',
      v_tank,
      v_purchase,
      0,
      v_status,
      null
    );

    -- Odometer at the start of the demo window: older trucks have more on them.
    v_odo := 60000 + ((i * 7919) % 540000);

    -- -----------------------------------------------------------------------
    -- Twelve months of trips and refuels
    -- -----------------------------------------------------------------------
    -- BRD 2: long routes of 2,000-3,000 km. Three trips a month is about right
    -- for that distance, and keeps the generated volume sensible.
    v_trips_per_vehicle := case when v_status = 'inactive' then 6 else 30 end;

    for t in 1 .. v_trips_per_vehicle loop
      v_trip_id    := gen_random_uuid();
      v_trip_start := now()
                      - make_interval(days => (v_trips_per_vehicle - t) * 12)
                      + make_interval(hours => (i + t) % 10);
      v_trip_km    := 1400 + ((i * 131 + t * 977) % 1700);
      v_driver     := v_drivers[1 + ((i + t) % array_length(v_drivers, 1))];

      -- ~31 l/100km, varied per trip. One trip in twenty is deliberately
      -- thirsty, so the fuel-anomaly rule (FR-22) has something to find.
      v_litres := round(
        (v_trip_km * (0.285 + ((i * 7 + t * 13) % 60) / 1000.0))::numeric
        * case when (i + t) % 20 = 0 then 1.42 else 1.0 end,
        2
      );

      insert into trips (
        id, vehicle_id, driver_id, start_at, start_odometer_km, start_fuel_level,
        end_at, end_odometer_km, end_fuel_level, status, remarks
      ) values (
        v_trip_id, v_id, v_driver,
        v_trip_start, v_odo, round((v_tank * 0.9)::numeric, 2),
        v_trip_start + make_interval(hours => 26 + ((i + t) % 20)),
        v_odo + v_trip_km,
        round((v_tank * 0.25)::numeric, 2),
        'closed',
        null
      );

      -- Pre-trip check (BRD FR-TRP-01). Occasionally something is not OK.
      insert into trip_checks (trip_id, item, result, comment)
      select v_trip_id, item,
             case when (i + t + ord) % 37 = 0 then 'not_ok'::check_result else 'ok'::check_result end,
             case when (i + t + ord) % 37 = 0 then 'Flagged at pre-trip check' end
      from unnest(enum_range(null::check_item)) with ordinality as e(item, ord);

      -- One or two refuels per trip, splitting the litres between them.
      insert into refuels (trip_id, vehicle_id, at, odometer_km, litres, cost, location_text)
      values (
        v_trip_id, v_id,
        v_trip_start + make_interval(hours => 6),
        v_odo + (v_trip_km / 3),
        round(v_litres * 0.6, 2),
        round(v_litres * 0.6 * 1.72, 2),
        v_cities[1 + ((i + t) % array_length(v_cities, 1))]
      );

      insert into refuels (trip_id, vehicle_id, at, odometer_km, litres, cost, location_text)
      values (
        v_trip_id, v_id,
        v_trip_start + make_interval(hours => 18),
        v_odo + ((v_trip_km * 2) / 3),
        round(v_litres * 0.4, 2),
        round(v_litres * 0.4 * 1.74, 2),
        v_cities[1 + ((i + t + 3) % array_length(v_cities, 1))]
      );

      v_odo := v_odo + v_trip_km;

      -- ---------------------------------------------------------------------
      -- Breakdowns and repairs along the way
      -- ---------------------------------------------------------------------
      -- BRD 9, journey 1: a driver reports a major issue, the manager fixes it
      -- and logs a maintenance record, and the issue closes.
      if (i * 3 + t * 7) % 23 = 0 then
        v_issue_id := gen_random_uuid();

        insert into issues (
          id, vehicle_id, trip_id, reported_by, reported_at, location_text,
          odometer_km, category, severity, description, fixed_by_driver,
          driver_fix_notes, driver_cost, status
        ) values (
          v_issue_id, v_id, v_trip_id, v_driver,
          v_trip_start + make_interval(hours => 12),
          'A1 near ' || v_cities[1 + ((i + t) % array_length(v_cities, 1))],
          v_odo - (v_trip_km / 2),
          (array['engine','brakes','tyres','electrical','suspension'])[1 + ((i + t) % 5)]::maintenance_category,
          case (i + t) % 5
            when 0 then 'vehicle_stopped'::issue_severity
            when 1 then 'major'::issue_severity
            else 'minor'::issue_severity
          end,
          (array[
            'Warning light on the dashboard and loss of power',
            'Air leak from the brake line',
            'Flat tyre on the drive axle',
            'Headlight not working',
            'Knocking noise from the suspension'
          ])[1 + ((i + t) % 5)],
          -- BRD 9, journey 2: a minor issue the driver fixes themselves.
          ((i + t) % 5) >= 2,
          case when ((i + t) % 5) >= 2 then 'Replaced at a service area' end,
          case when ((i + t) % 5) >= 2 then 40 + ((i * 11 + t) % 180) end,
          -- Change 006 decision 1: a minor driver fix is saved resolved.
          case when ((i + t) % 5) >= 2 then 'resolved'::issue_status else 'reported'::issue_status end
        );

        -- Majors and stopped vehicles get a repair logged against the issue,
        -- which resolves it (FR-20) and returns the vehicle to service (FR-21).
        if ((i + t) % 5) < 2 then
          v_maint_id := gen_random_uuid();

          insert into maintenance_records (
            id, vehicle_id, issue_id, record_type, category, date, odometer_km,
            problem, work_done, fault_codes, performed_by, garage_name,
            garage_location, labour_hours, labour_cost, parts_cost,
            downtime_start, downtime_end
          ) values (
            v_maint_id, v_id, v_issue_id, 'repair',
            (array['engine','brakes','tyres','electrical','suspension'])[1 + ((i + t) % 5)]::maintenance_category,
            (v_trip_start + make_interval(hours => 20))::date,
            v_odo - (v_trip_km / 4),
            'Reported by driver during trip',
            'Diagnosed with the scanner and repaired on site',
            'P' || lpad(((i * 37 + t * 11) % 3000)::text, 4, '0'),
            case when (i + t) % 3 = 0 then 'external'::performed_by else 'in_house'::performed_by end,
            case when (i + t) % 3 = 0 then 'Demo Officina ' || v_cities[1 + ((i + t) % array_length(v_cities, 1))] end,
            case when (i + t) % 3 = 0 then v_cities[1 + ((i + t) % array_length(v_cities, 1))] end,
            3 + ((i + t) % 6),
            180 + ((i * 29 + t * 41) % 520),
            0,
            v_trip_start + make_interval(hours => 13),
            v_trip_start + make_interval(hours => 13 + 4 + ((i + t) % 30))
          );

          -- Parts used. The trigger deducts stock and writes the movement
          -- (FR-19), and updates parts_cost is left to the record above --
          -- so the demo also exercises the stock path.
          insert into maintenance_parts (maintenance_record_id, part_id, quantity, unit_cost)
          values (
            v_maint_id,
            v_part_ids[1 + ((i + t) % array_length(v_part_ids, 1))],
            1 + ((i + t) % 3),
            round((40 + ((i * 13 + t * 7) % 300))::numeric, 2)
          );
        end if;
      end if;
    end loop;

    -- -----------------------------------------------------------------------
    -- Service history, positioned so the fleet shows a realistic spread
    -- -----------------------------------------------------------------------
    -- Runs AFTER the trips, against the final odometer. Positioning it
    -- beforehand was wrong: the vehicle then drove another ~67,000 km, which
    -- pushed every km-based rule far past its due point and made 246 of 351
    -- statuses overdue.
    --
    -- Band decides where this vehicle sits against each rule. Roughly: half
    -- comfortably serviced, a quarter approaching, the rest due or overdue.
    -- Without this every vehicle reads "overdue", which is what the first
    -- version of this seed produced and why it was replaced.
    for v_rule in
      select * from service_rules where vehicle_type = 'tractor' order by service_type
    loop
      v_band := (i * 13 + length(v_rule.service_type)) % 10;

      if v_rule.interval_km is not null then
        v_last_km := greatest(
          0,
          v_odo - case
            when v_band < 5 then (v_rule.interval_km * 3) / 10   -- ok
            when v_band < 7 then v_rule.interval_km - 1200       -- upcoming
            when v_band < 9 then v_rule.interval_km              -- due
            else v_rule.interval_km + 4000                       -- overdue
          end
        );
      else
        v_last_km := greatest(0, v_odo - 30000);
      end if;

      if v_rule.interval_months is not null then
        v_last_date := current_date - case
          when v_band < 5 then (v_rule.interval_months * 30) / 3
          when v_band < 7 then (v_rule.interval_months * 30) - 20
          else (v_rule.interval_months * 30) + 15
        end;
      else
        v_last_date := current_date - 120;
      end if;

      -- A planned service. service_type matches the rule, which is what makes
      -- recalc_service_status reset the schedule (BRD FR-MNT-04).
      insert into maintenance_records (
        vehicle_id, record_type, category, service_type, date, odometer_km,
        work_done, performed_by, labour_hours, labour_cost, parts_cost,
        downtime_start, downtime_end
      ) values (
        v_id, 'service',
        case v_rule.service_type
          when 'brake_inspection' then 'brakes'::maintenance_category
          when 'tyre_rotation'    then 'tyres'::maintenance_category
          when 'gearbox_oil'      then 'transmission'::maintenance_category
          else 'engine'::maintenance_category
        end,
        v_rule.service_type,
        v_last_date,
        v_last_km,
        'Scheduled ' || replace(v_rule.service_type, '_', ' '),
        case when (i + v_band) % 3 = 0 then 'external'::performed_by else 'in_house'::performed_by end,
        2 + ((i + v_band) % 5),
        90 + ((i * 17 + v_band * 31) % 220),
        45 + ((i * 23 + v_band * 19) % 380),
        (v_last_date + time '08:00') at time zone 'Europe/Rome',
        (v_last_date + time '08:00') at time zone 'Europe/Rome'
          + make_interval(hours => 3 + ((i + v_band) % 20))
      );
    end loop;

    v_final_odo := v_odo;

    -- The trip-close trigger only fires on UPDATE, so inserting trips already
    -- closed leaves the vehicle odometer untouched. Set it explicitly from the
    -- history just generated.
    update vehicles set current_odometer_km = v_final_odo where id = v_id;
  end loop;
end
$seed$;

-- ---------------------------------------------------------------------------
-- Documents: valid, upcoming, expired and unrecorded, so every level shows.
-- BRD FR-VEH-03, FR-ALR-05. Dates are relative to the seeding day, so the demo
-- does not go stale on the shelf.
-- ---------------------------------------------------------------------------
insert into vehicle_documents (vehicle_id, doc_type, provider, reference_no, issue_date, expiry_date)
select
  v.id,
  d.doc_type,
  case d.doc_type when 'insurance' then 'Demo Assicurazioni'
                  when 'inspection' then 'Demo Revisioni' end,
  upper(left(d.doc_type::text, 3)) || '-DEMO-' || right(v.registration_no, 3),
  current_date - 365,
  case ((abs(hashtext(v.registration_no || d.doc_type::text)) % 12))
    when 0 then current_date - 40            -- expired
    when 1 then current_date - 8             -- expired
    when 2 then current_date                 -- due today
    when 3 then current_date + 11            -- upcoming
    when 4 then current_date + 25            -- upcoming
    when 5 then null                         -- EC-05: no expiry recorded
    else current_date + 60 + (abs(hashtext(v.registration_no)) % 300)
  end
from vehicles v
cross join (values ('insurance'::doc_type), ('road_tax'::doc_type), ('inspection'::doc_type)) as d(doc_type);

-- A vehicle-level service override, so EC-06 is visible in the demo: DEMO-004
-- gets its oil changed more often than the fleet default.
insert into service_rules (vehicle_id, service_type, interval_km, interval_months)
select id, 'engine_oil', 40000, 9 from vehicles where registration_no = 'DEMO-004';

-- ---------------------------------------------------------------------------
-- Settle derived state
-- ---------------------------------------------------------------------------
-- Recomputes every service status against the generated history and the final
-- odometers, and evaluates document expiry. This is the same function pg_cron
-- runs nightly (ARCHITECTURE 7.1), so the demo opens in the state it would
-- reach after one night rather than with an empty alerts list.
select fn_nightly_alert_sweep();

-- ---------------------------------------------------------------------------
-- Live state: trucks on the road, and trucks off it
-- ---------------------------------------------------------------------------
-- Everything above is history: every trip closed, every major issue repaired.
-- fn_sync_vehicle_status then correctly derives "active" for the whole fleet
-- (FR-21 reads current facts, not the status column the seed first wrote), so
-- the dashboard showed 0 on-trip and 0 broken-down.
--
-- That is the trigger being right and the demo being wrong. A Tuesday morning
-- has trucks mid-route and at least one off the road, so give it some.
--
-- Four open trips, not more: a partial unique index allows one open trip per
-- driver (FR-14 / BRD 11) and the demo has four drivers.
do $live$
declare
  v_drivers uuid[] := array[
    '10000000-0000-4000-8000-000000000004'::uuid,
    '10000000-0000-4000-8000-000000000005'::uuid,
    '10000000-0000-4000-8000-000000000006'::uuid,
    '10000000-0000-4000-8000-000000000007'::uuid];
  v_cities  text[] := array['Milano','Bologna','Firenze','Roma','Napoli'];
  v_vehicle record;
  n         integer := 0;
  v_trip_id uuid;
begin
  -- Trucks currently out on a route.
  for v_vehicle in
    select * from vehicles
    where status = 'active'
    order by registration_no
    limit 4
  loop
    n := n + 1;
    v_trip_id := gen_random_uuid();

    insert into trips (
      id, vehicle_id, driver_id, start_at, start_odometer_km,
      start_fuel_level, status
    ) values (
      v_trip_id, v_vehicle.id, v_drivers[n],
      now() - make_interval(hours => 4 + n * 3),
      v_vehicle.current_odometer_km,
      round((v_vehicle.tank_capacity_l * 0.85)::numeric, 2),
      'open'
    );

    -- Pre-trip check, all clear (BRD FR-TRP-01).
    insert into trip_checks (trip_id, item, result)
    select v_trip_id, item, 'ok'::check_result
    from unnest(enum_range(null::check_item)) as t(item);

    -- One refuel already logged on the way (BRD FR-TRP-02).
    if n % 2 = 0 then
      insert into refuels (trip_id, vehicle_id, at, odometer_km, litres, cost, location_text)
      values (
        v_trip_id, v_vehicle.id, now() - make_interval(hours => 1),
        v_vehicle.current_odometer_km + 380,
        240.00, 412.80, v_cities[1 + (n % array_length(v_cities, 1))]
      );
    end if;
  end loop;

  -- Trucks off the road with an unresolved breakdown. BRD 9, journey 1 at the
  -- point where the Fleet Manager has seen the alert but not yet fixed it.
  n := 0;
  for v_vehicle in
    select * from vehicles
    where status = 'active'
    order by registration_no desc
    limit 2
  loop
    n := n + 1;

    insert into issues (
      vehicle_id, reported_by, reported_at, location_text, odometer_km,
      category, severity, description, fixed_by_driver, status
    ) values (
      v_vehicle.id, v_drivers[n],
      now() - make_interval(hours => n * 5),
      'A1 near ' || v_cities[1 + (n % array_length(v_cities, 1))],
      v_vehicle.current_odometer_km,
      case n when 1 then 'engine'::maintenance_category else 'brakes'::maintenance_category end,
      case n when 1 then 'vehicle_stopped'::issue_severity else 'major'::issue_severity end,
      case n
        when 1 then 'Engine cut out and will not restart. Truck is on the hard shoulder.'
        else 'Air pressure warning and the brakes are binding.'
      end,
      false,
      case n when 1 then 'acknowledged'::issue_status else 'reported'::issue_status end
    );
  end loop;

  -- A part genuinely below its minimum, so the Low Stock alert (BRD FR-PRT-04)
  -- has something to report on the parts screen.
  --
  -- Change 003: stock changes only through a movement (migration 0014), so
  -- this is a stocktake down to 2. The movement trigger raises the alert.
  insert into stock_movements (part_id, movement_type, quantity, source, reason)
  select id, 'adjust_out', qty_in_stock - 2, 'stocktake', 'Demo: stocktake found 2'
  from parts
  where part_no = 'DEMO-TYR-315' and qty_in_stock > 2;
end
$live$;
