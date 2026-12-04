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
-- Applied by: supabase db reset
--
-- NOT YET EXECUTED -- no database on the build machine. See spec, AC-D1.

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
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Users, one per role (BRD 6).
-- ---------------------------------------------------------------------------
-- auth.users rows are created by `supabase auth` or the user-management screen
-- (change 007). These fixed UUIDs let the profiles below exist for a local
-- demo; create matching auth users with the same ids to sign in as them.
--
-- No passwords here. A password in a seed file ends up in the repository, and
-- then in production.
insert into auth.users (id, email) values
  ('10000000-0000-4000-8000-000000000001', 'owner@demo.invalid'),
  ('10000000-0000-4000-8000-000000000002', 'manager@demo.invalid'),
  ('10000000-0000-4000-8000-000000000003', 'editor@demo.invalid'),
  ('10000000-0000-4000-8000-000000000004', 'driver1@demo.invalid'),
  ('10000000-0000-4000-8000-000000000005', 'driver2@demo.invalid')
on conflict (id) do nothing;

insert into profiles (id, full_name, email, phone, role, is_active) values
  ('10000000-0000-4000-8000-000000000001', 'Demo Owner',    'owner@demo.invalid',   null, 'owner',         true),
  ('10000000-0000-4000-8000-000000000002', 'Demo Manager',  'manager@demo.invalid', null, 'fleet_manager', true),
  ('10000000-0000-4000-8000-000000000003', 'Demo Editor',   'editor@demo.invalid',  null, 'editor',        true),
  ('10000000-0000-4000-8000-000000000004', 'Demo Driver A', 'driver1@demo.invalid', null, 'driver',        true),
  ('10000000-0000-4000-8000-000000000005', 'Demo Driver B', 'driver2@demo.invalid', null, 'driver',        true)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Vehicles, spread across every status so the shell is not uniform.
-- ---------------------------------------------------------------------------
insert into vehicles (
  id, registration_no, make, model, year, vin, vehicle_type, fuel_type,
  tank_capacity_l, purchase_date, current_odometer_km, status
) values
  ('20000000-0000-4000-8000-000000000001', 'DEMO-001', 'Iveco',    'S-Way 480',  2021, 'DEMOVIN0000000001', 'tractor', 'diesel', 1100, '2021-03-15', 412000, 'active'),
  ('20000000-0000-4000-8000-000000000002', 'DEMO-002', 'Scania',   'R450',       2020, 'DEMOVIN0000000002', 'tractor', 'diesel', 1200, '2020-06-01', 586000, 'on_trip'),
  ('20000000-0000-4000-8000-000000000003', 'DEMO-003', 'Volvo',    'FH 460',     2022, 'DEMOVIN0000000003', 'tractor', 'diesel', 1000, '2022-01-20', 268000, 'active'),
  ('20000000-0000-4000-8000-000000000004', 'DEMO-004', 'MAN',      'TGX 18.510', 2019, 'DEMOVIN0000000004', 'tractor', 'diesel', 1100, '2019-09-10', 731000, 'in_maintenance'),
  ('20000000-0000-4000-8000-000000000005', 'DEMO-005', 'Mercedes', 'Actros 1851',2021, 'DEMOVIN0000000005', 'tractor', 'diesel', 1150, '2021-11-05', 355000, 'broken_down'),
  ('20000000-0000-4000-8000-000000000006', 'DEMO-006', 'DAF',      'XF 480',     2018, 'DEMOVIN0000000006', 'tractor', 'diesel', 1000, '2018-04-22', 902000, 'inactive'),
  ('20000000-0000-4000-8000-000000000007', 'DEMO-007', 'Renault',  'T High 520', 2023, 'DEMOVIN0000000007', 'tractor', 'diesel', 1100, '2023-02-14', 134000, 'active'),
  ('20000000-0000-4000-8000-000000000008', 'DEMO-008', 'Iveco',    'S-Way 510',  2022, 'DEMOVIN0000000008', 'tractor', 'diesel', 1100, '2022-08-30', 201000, 'active')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Documents: valid, upcoming and expired, so every alert level is visible.
-- BRD FR-VEH-03, FR-ALR-05. Dates are relative to the day of seeding, so the
-- demo does not go stale.
-- ---------------------------------------------------------------------------
insert into vehicle_documents (vehicle_id, doc_type, provider, reference_no, issue_date, expiry_date) values
  -- Comfortably valid.
  ('20000000-0000-4000-8000-000000000001', 'insurance',  'Demo Assicurazioni', 'POL-DEMO-0001', current_date - 300, current_date + 65),
  ('20000000-0000-4000-8000-000000000001', 'road_tax',   null,                 'TAX-DEMO-0001', current_date - 200, current_date + 160),
  ('20000000-0000-4000-8000-000000000003', 'insurance',  'Demo Assicurazioni', 'POL-DEMO-0003', current_date - 100, current_date + 260),
  -- Upcoming: inside the 30-day threshold.
  ('20000000-0000-4000-8000-000000000002', 'insurance',  'Demo Assicurazioni', 'POL-DEMO-0002', current_date - 340, current_date + 18),
  ('20000000-0000-4000-8000-000000000007', 'inspection', 'Demo Revisioni',     'INS-DEMO-0007', current_date - 350, current_date + 9),
  -- Due today.
  ('20000000-0000-4000-8000-000000000008', 'road_tax',   null,                 'TAX-DEMO-0008', current_date - 365, current_date),
  -- Expired.
  ('20000000-0000-4000-8000-000000000004', 'inspection', 'Demo Revisioni',     'INS-DEMO-0004', current_date - 400, current_date - 35),
  ('20000000-0000-4000-8000-000000000005', 'insurance',  'Demo Assicurazioni', 'POL-DEMO-0005', current_date - 420, current_date - 12),
  -- Spec EC-05: no expiry recorded. Must show as "no expiry recorded", not ok.
  ('20000000-0000-4000-8000-000000000006', 'permit',     'Demo Comune',        'PRM-DEMO-0006', current_date - 500, null);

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
  ('tractor', 'annual_service',      null,  12)    -- time only (spec EC-04)
on conflict do nothing;

-- A vehicle-level override, so EC-06 is visible in the demo: DEMO-004 is the
-- oldest truck and gets its oil changed more often than the fleet default.
insert into service_rules (vehicle_id, service_type, interval_km, interval_months) values
  ('20000000-0000-4000-8000-000000000004', 'engine_oil', 40000, 9)
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Parts catalogue, with one item deliberately below its minimum (FR-PRT-04).
-- ---------------------------------------------------------------------------
insert into parts (id, name, part_no, category, unit, unit_cost, supplier, qty_in_stock, min_stock, compatible_vehicle_types) values
  ('30000000-0000-4000-8000-000000000001', 'Engine oil 15W-40 (20 l)', 'DEMO-OIL-1540', 'engine',     'drum', 92.00,  'Demo Ricambi', 14, 4, '{tractor}'),
  ('30000000-0000-4000-8000-000000000002', 'Oil filter',               'DEMO-FLT-OIL',  'engine',     'pcs',  28.50,  'Demo Ricambi', 22, 6, '{tractor}'),
  ('30000000-0000-4000-8000-000000000003', 'Air filter',               'DEMO-FLT-AIR',  'engine',     'pcs',  46.00,  'Demo Ricambi', 11, 4, '{tractor}'),
  ('30000000-0000-4000-8000-000000000004', 'Fuel filter',              'DEMO-FLT-FUEL', 'engine',     'pcs',  34.00,  'Demo Ricambi',  9, 4, '{tractor}'),
  ('30000000-0000-4000-8000-000000000005', 'Brake pad set (axle)',     'DEMO-BRK-PAD',  'brakes',     'set', 185.00, 'Demo Freni',    6, 2, '{tractor}'),
  ('30000000-0000-4000-8000-000000000006', 'Brake disc',               'DEMO-BRK-DISC', 'brakes',     'pcs', 240.00, 'Demo Freni',    4, 2, '{tractor}'),
  -- Below minimum on purpose: raises a Low Stock alert on first sweep.
  ('30000000-0000-4000-8000-000000000007', 'Drive tyre 315/80 R22.5',  'DEMO-TYR-315',  'tyres',      'pcs', 410.00, 'Demo Gomme',    1, 4, '{tractor}'),
  ('30000000-0000-4000-8000-000000000008', 'Headlight bulb H7',        'DEMO-ELE-H7',   'electrical', 'pcs',   9.50, 'Demo Ricambi', 40, 10, '{tractor}'),
  ('30000000-0000-4000-8000-000000000009', 'Coolant (10 l)',           'DEMO-CLT-10',   'engine',     'can',  38.00, 'Demo Ricambi',  7, 3, '{tractor}'),
  ('30000000-0000-4000-8000-00000000000a', 'Shock absorber',           'DEMO-SUS-SHK',  'suspension', 'pcs', 165.00, 'Demo Ricambi',  5, 2, '{tractor}')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Derive the alert state from what was just inserted.
-- ---------------------------------------------------------------------------
-- The document and service rows above were inserted before any trip, so the
-- triggers have had nothing to react to. Running the nightly sweep by hand
-- leaves the demo in the state it would reach after one night, rather than
-- with an empty alerts list.
select fn_nightly_alert_sweep();

-- The low-stock part needs a nudge: fn_deduct_stock fires on use, and this one
-- was seeded low rather than used down.
select fn_raise_alert(
  'low_stock', null, 'parts', '30000000-0000-4000-8000-000000000007',
  'due', 'Low stock: Drive tyre 315/80 R22.5', '1 in stock, minimum 4.'
);
