-- 0002_core_tables.sql
-- Change 001-foundation-auth-shell / T2
-- Spec FR-08..FR-11, FR-13, FR-14. Tables from ARCHITECTURE.md 5.1.
--
-- Conventions (CLAUDE.md rule 2):
--   UUID primary keys defaulting to gen_random_uuid()
--   created_at / created_by / updated_at / updated_by on every table that has an actor
--   money   numeric(12,2)   distance  integer km   fuel  numeric(8,2) litres   (NFR-08)
--
-- Vehicles are deactivated, never deleted (BRD FR-VEH-01), so dependent rows use
-- on delete restrict. Rows owned by a trip cascade, because a trip that never
-- existed has no checks or refuels.

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
-- id is the Supabase auth user id. There is no public sign-up (ARCHITECTURE 6.1):
-- rows are created by a server action using the service role key.
create table profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text        not null check (length(btrim(full_name)) > 0),
  email       text        not null,
  phone       text,
  role        user_role   not null,
  is_active   boolean     not null default true,
  created_at  timestamptz not null default now(),
  created_by  uuid        references auth.users (id),
  updated_at  timestamptz not null default now(),
  updated_by  uuid        references auth.users (id)
);

comment on table profiles is
  'One row per person. Drivers are profiles with role = driver; a separate drivers table with licence expiry is Phase 2.';

create index profiles_role_idx      on profiles (role);
create index profiles_is_active_idx on profiles (is_active);

-- ---------------------------------------------------------------------------
-- vehicles
-- ---------------------------------------------------------------------------
create table vehicles (
  id                   uuid primary key default gen_random_uuid(),
  registration_no      text           not null unique,
  make                 text           not null,
  model                text           not null,
  year                 smallint       check (year between 1950 and 2100),
  vin                  text           unique,
  engine_no            text,
  vehicle_type         text           not null,
  fuel_type            text           not null,
  tank_capacity_l      numeric(8,2)   check (tank_capacity_l > 0),
  purchase_date        date,
  current_odometer_km  integer        not null default 0 check (current_odometer_km >= 0),
  status               vehicle_status not null default 'active',
  notes                text,
  created_at           timestamptz    not null default now(),
  created_by           uuid           references auth.users (id),
  updated_at           timestamptz    not null default now(),
  updated_by           uuid           references auth.users (id)
);

comment on column vehicles.current_odometer_km is
  'Maintained by fn_update_current_odometer on trip close. Never decreases (ARCHITECTURE 7).';

create index vehicles_status_idx on vehicles (status);
create index vehicles_type_idx   on vehicles (vehicle_type);

-- ---------------------------------------------------------------------------
-- vehicle_documents
-- ---------------------------------------------------------------------------
-- Text only. No attachments in the POC (BRD 5.2, FR-VEH-03).
create table vehicle_documents (
  id           uuid        primary key default gen_random_uuid(),
  vehicle_id   uuid        not null references vehicles (id) on delete restrict,
  doc_type     doc_type    not null,
  provider     text,
  reference_no text,
  issue_date   date,
  expiry_date  date,
  notes        text,
  created_at   timestamptz not null default now(),
  created_by   uuid        references auth.users (id),
  updated_at   timestamptz not null default now(),
  updated_by   uuid        references auth.users (id),
  constraint vehicle_documents_dates_ck
    check (issue_date is null or expiry_date is null or expiry_date >= issue_date)
);

comment on column vehicle_documents.expiry_date is
  'Null means no expiry recorded. Never alerts, and is not reported as ok (spec EC-05).';

create index vehicle_documents_vehicle_idx on vehicle_documents (vehicle_id);
create index vehicle_documents_expiry_idx  on vehicle_documents (expiry_date);

-- ---------------------------------------------------------------------------
-- parts
-- ---------------------------------------------------------------------------
-- Declared before maintenance_parts and stock_movements, which reference it.
create table parts (
  id                       uuid         primary key default gen_random_uuid(),
  name                     text         not null,
  part_no                  text         unique,
  category                 maintenance_category not null default 'other',
  unit                     text         not null default 'pcs',
  unit_cost                numeric(12,2) not null default 0 check (unit_cost >= 0),
  supplier                 text,
  qty_in_stock             numeric(12,2) not null default 0,
  min_stock                numeric(12,2) not null default 0 check (min_stock >= 0),
  compatible_vehicle_types text[]       not null default '{}',
  created_at               timestamptz  not null default now(),
  created_by               uuid         references auth.users (id),
  updated_at               timestamptz  not null default now(),
  updated_by               uuid         references auth.users (id)
);

comment on column parts.qty_in_stock is
  'May go negative: a repair that happened is recorded even when stock was not (spec EC-07). It raises a low_stock alert instead.';

create index parts_category_idx  on parts (category);
create index parts_low_stock_idx on parts (qty_in_stock) where qty_in_stock <= 0;

-- ---------------------------------------------------------------------------
-- trips
-- ---------------------------------------------------------------------------
-- order_id is deliberately present and unused: Phase 2 links trips to orders
-- (ARCHITECTURE 5.4). It has no foreign key because the orders table does not exist yet.
create table trips (
  id                 uuid          primary key default gen_random_uuid(),
  vehicle_id         uuid          not null references vehicles (id) on delete restrict,
  driver_id          uuid          not null references profiles (id) on delete restrict,
  start_at           timestamptz   not null default now(),
  start_odometer_km  integer       not null check (start_odometer_km >= 0),
  start_fuel_level   numeric(8,2)  check (start_fuel_level >= 0),
  end_at             timestamptz,
  end_odometer_km    integer       check (end_odometer_km >= 0),
  end_fuel_level     numeric(8,2)  check (end_fuel_level >= 0),
  remarks            text,
  status             trip_status   not null default 'open',
  order_id           uuid,
  created_at         timestamptz   not null default now(),
  created_by         uuid          references auth.users (id),
  updated_at         timestamptz   not null default now(),
  updated_by         uuid          references auth.users (id),
  -- A closed trip must be complete. An open one must not carry end readings.
  constraint trips_closed_is_complete_ck check (
    (status = 'open'   and end_at is null and end_odometer_km is null)
    or
    (status = 'closed' and end_at is not null and end_odometer_km is not null)
  ),
  constraint trips_end_after_start_ck
    check (end_at is null or end_at >= start_at)
);

comment on column trips.start_fuel_level is
  'Litres, for consistency with vehicles.tank_capacity_l (spec Notes / proposal Q4).';
comment on column trips.order_id is
  'Phase 2 extension point (ARCHITECTURE 5.4). Unused in the POC; no FK until orders exists.';

create index trips_vehicle_status_idx on trips (vehicle_id, status);
create index trips_driver_status_idx  on trips (driver_id, status);
create index trips_start_at_idx       on trips (start_at desc);

-- Spec FR-14 / BRD 11: "block starting a new trip until the last one is closed".
-- Enforced in the database so no screen or future integration can bypass it.
create unique index trips_one_open_per_driver_uidx
  on trips (driver_id) where status = 'open';
create unique index trips_one_open_per_vehicle_uidx
  on trips (vehicle_id) where status = 'open';

-- ---------------------------------------------------------------------------
-- trip_checks
-- ---------------------------------------------------------------------------
-- Pre-trip check (BRD FR-TRP-01). Cascades with its trip.
create table trip_checks (
  id         uuid         primary key default gen_random_uuid(),
  trip_id    uuid         not null references trips (id) on delete cascade,
  item       check_item   not null,
  result     check_result not null,
  comment    text,
  created_at timestamptz  not null default now(),
  created_by uuid         references auth.users (id),
  updated_at timestamptz  not null default now(),
  updated_by uuid         references auth.users (id),
  constraint trip_checks_one_per_item_uq unique (trip_id, item)
);

create index trip_checks_trip_idx on trip_checks (trip_id);

-- ---------------------------------------------------------------------------
-- refuels
-- ---------------------------------------------------------------------------
-- vehicle_id is denormalised from the trip so fuel reporting does not depend on
-- the trip row, and so a manager correction can outlive a trip edit (BRD FR-TRP-02).
create table refuels (
  id            uuid          primary key default gen_random_uuid(),
  trip_id       uuid          references trips (id) on delete set null,
  vehicle_id    uuid          not null references vehicles (id) on delete restrict,
  at            timestamptz   not null default now(),
  odometer_km   integer       not null check (odometer_km >= 0),
  litres        numeric(8,2)  not null check (litres > 0),
  cost          numeric(12,2) check (cost >= 0),
  location_text text,
  created_at    timestamptz   not null default now(),
  created_by    uuid          references auth.users (id),
  updated_at    timestamptz   not null default now(),
  updated_by    uuid          references auth.users (id)
);

create index refuels_vehicle_at_idx on refuels (vehicle_id, at desc);
create index refuels_trip_idx       on refuels (trip_id);

-- ---------------------------------------------------------------------------
-- issues
-- ---------------------------------------------------------------------------
create table issues (
  id               uuid           primary key default gen_random_uuid(),
  vehicle_id       uuid           not null references vehicles (id) on delete restrict,
  trip_id          uuid           references trips (id) on delete set null,
  reported_by      uuid           not null references profiles (id) on delete restrict,
  reported_at      timestamptz    not null default now(),
  location_text    text,
  odometer_km      integer        check (odometer_km >= 0),
  category         maintenance_category not null default 'other',
  severity         issue_severity not null,
  description      text           not null check (length(btrim(description)) > 0),
  fixed_by_driver  boolean        not null default false,
  driver_fix_notes text,
  driver_cost      numeric(12,2)  check (driver_cost >= 0),
  status           issue_status   not null default 'reported',
  created_at       timestamptz    not null default now(),
  created_by       uuid           references auth.users (id),
  updated_at       timestamptz    not null default now(),
  updated_by       uuid           references auth.users (id)
);

create index issues_vehicle_idx          on issues (vehicle_id);
create index issues_status_severity_idx  on issues (status, severity);
create index issues_reported_at_idx      on issues (reported_at desc);
create index issues_open_idx             on issues (vehicle_id) where status <> 'resolved';

-- ---------------------------------------------------------------------------
-- maintenance_records
-- ---------------------------------------------------------------------------
-- total_cost is generated: two independently stored sources for a number the
-- Owner makes decisions on would drift (design decision 7).
create table maintenance_records (
  id              uuid          primary key default gen_random_uuid(),
  vehicle_id      uuid          not null references vehicles (id) on delete restrict,
  issue_id        uuid          references issues (id) on delete set null,
  record_type     maintenance_record_type not null,
  category        maintenance_category    not null default 'other',
  service_type    text,
  date            date          not null default current_date,
  odometer_km     integer       not null check (odometer_km >= 0),
  problem         text,
  work_done       text,
  fault_codes     text,
  performed_by    performed_by  not null default 'in_house',
  garage_name     text,
  garage_location text,
  labour_hours    numeric(8,2)  check (labour_hours >= 0),
  labour_cost     numeric(12,2) not null default 0 check (labour_cost >= 0),
  parts_cost      numeric(12,2) not null default 0 check (parts_cost >= 0),
  total_cost      numeric(12,2) generated always as (labour_cost + parts_cost) stored,
  downtime_start  timestamptz,
  downtime_end    timestamptz,
  notes           text,
  created_at      timestamptz   not null default now(),
  created_by      uuid          references auth.users (id),
  updated_at      timestamptz   not null default now(),
  updated_by      uuid          references auth.users (id),
  constraint maintenance_downtime_ck
    check (downtime_start is null or downtime_end is null or downtime_end >= downtime_start)
);

comment on column maintenance_records.service_type is
  'Matches service_rules.service_type when this record is a planned service. Drives the schedule reset (BRD FR-MNT-04).';

create index maintenance_vehicle_date_idx on maintenance_records (vehicle_id, date desc);
create index maintenance_category_idx     on maintenance_records (category);
create index maintenance_type_idx         on maintenance_records (record_type);
create index maintenance_issue_idx        on maintenance_records (issue_id);

-- ---------------------------------------------------------------------------
-- maintenance_parts
-- ---------------------------------------------------------------------------
-- Inserting a row deducts stock via fn_deduct_stock (ARCHITECTURE 5.1, 7).
create table maintenance_parts (
  id                    uuid          primary key default gen_random_uuid(),
  maintenance_record_id uuid          not null references maintenance_records (id) on delete cascade,
  part_id               uuid          not null references parts (id) on delete restrict,
  quantity              numeric(12,2) not null check (quantity > 0),
  unit_cost             numeric(12,2) not null default 0 check (unit_cost >= 0),
  created_at            timestamptz   not null default now(),
  created_by            uuid          references auth.users (id),
  updated_at            timestamptz   not null default now(),
  updated_by            uuid          references auth.users (id)
);

create index maintenance_parts_record_idx on maintenance_parts (maintenance_record_id);
create index maintenance_parts_part_idx   on maintenance_parts (part_id);

-- ---------------------------------------------------------------------------
-- stock_movements
-- ---------------------------------------------------------------------------
create table stock_movements (
  id                    uuid          primary key default gen_random_uuid(),
  part_id               uuid          not null references parts (id) on delete restrict,
  movement_type         movement_type not null,
  quantity              numeric(12,2) not null check (quantity > 0),
  unit_cost             numeric(12,2) check (unit_cost >= 0),
  reason                text,
  maintenance_record_id uuid          references maintenance_records (id) on delete set null,
  at                    timestamptz   not null default now(),
  created_at            timestamptz   not null default now(),
  created_by            uuid          references auth.users (id),
  updated_at            timestamptz   not null default now(),
  updated_by            uuid          references auth.users (id)
);

comment on column stock_movements.quantity is
  'Always positive. Direction is carried by movement_type, so a sign error cannot silently invert a movement.';

create index stock_movements_part_at_idx on stock_movements (part_id, at desc);
create index stock_movements_record_idx  on stock_movements (maintenance_record_id);

-- ---------------------------------------------------------------------------
-- service_rules
-- ---------------------------------------------------------------------------
-- A rule applies to one vehicle or to a vehicle type, never both and never
-- neither. A vehicle-level rule overrides a type-level one (ARCHITECTURE 5.1,
-- resolved in recalc_service_status; spec EC-06).
create table service_rules (
  id              uuid        primary key default gen_random_uuid(),
  vehicle_id      uuid        references vehicles (id) on delete cascade,
  vehicle_type    text,
  service_type    text        not null,
  interval_km     integer     check (interval_km > 0),
  interval_months integer     check (interval_months > 0),
  is_active       boolean     not null default true,
  created_at      timestamptz not null default now(),
  created_by      uuid        references auth.users (id),
  updated_at      timestamptz not null default now(),
  updated_by      uuid        references auth.users (id),
  constraint service_rules_scope_ck check (
    (vehicle_id is not null and vehicle_type is null)
    or
    (vehicle_id is null and vehicle_type is not null)
  ),
  -- Spec EC-04: both intervals null means the rule schedules nothing.
  constraint service_rules_has_interval_ck
    check (interval_km is not null or interval_months is not null)
);

create unique index service_rules_vehicle_type_uidx
  on service_rules (vehicle_id, service_type) where vehicle_id is not null;
create unique index service_rules_type_type_uidx
  on service_rules (vehicle_type, service_type) where vehicle_type is not null;

-- ---------------------------------------------------------------------------
-- service_status
-- ---------------------------------------------------------------------------
-- Maintained by recalc_service_status. One row per vehicle per rule.
create table service_status (
  id              uuid        primary key default gen_random_uuid(),
  vehicle_id      uuid        not null references vehicles (id) on delete cascade,
  service_rule_id uuid        not null references service_rules (id) on delete cascade,
  last_done_date  date,
  last_done_km    integer     check (last_done_km >= 0),
  next_due_date   date,
  next_due_km     integer     check (next_due_km >= 0),
  level           alert_level not null default 'ok',
  created_at      timestamptz not null default now(),
  created_by      uuid        references auth.users (id),
  updated_at      timestamptz not null default now(),
  updated_by      uuid        references auth.users (id),
  constraint service_status_vehicle_rule_uq unique (vehicle_id, service_rule_id)
);

comment on column service_status.last_done_date is
  'Null means never serviced. recalc_service_status falls back to the vehicle purchase date (spec EC-03).';

create index service_status_vehicle_idx on service_status (vehicle_id);
create index service_status_level_idx   on service_status (level) where level <> 'ok';

-- ---------------------------------------------------------------------------
-- alerts
-- ---------------------------------------------------------------------------
create table alerts (
  id              uuid        primary key default gen_random_uuid(),
  alert_type      alert_type  not null,
  vehicle_id      uuid        references vehicles (id) on delete cascade,
  source_table    text        not null,
  source_id       uuid,
  level           alert_level not null,
  title           text        not null,
  message         text,
  created_at      timestamptz not null default now(),
  created_by      uuid        references auth.users (id),
  updated_at      timestamptz not null default now(),
  updated_by      uuid        references auth.users (id),
  acknowledged_by uuid        references profiles (id) on delete set null,
  acknowledged_at timestamptz,
  cleared_at      timestamptz,
  constraint alerts_ack_pair_ck check (
    (acknowledged_by is null and acknowledged_at is null)
    or
    (acknowledged_by is not null and acknowledged_at is not null)
  )
);

comment on table alerts is
  'In-app only. No email or SMS in the POC (BRD FR-ALR-06).';

-- Spec FR-13 / ARCHITECTURE 5.1: "One open alert per source at a time".
-- The trigger upgrades the existing row rather than inserting a second (spec EC-08).
create unique index alerts_one_open_per_source_uidx
  on alerts (alert_type, source_table, source_id) where cleared_at is null;

create index alerts_open_idx    on alerts (level, created_at desc) where cleared_at is null;
create index alerts_vehicle_idx on alerts (vehicle_id) where cleared_at is null;

-- ---------------------------------------------------------------------------
-- settings
-- ---------------------------------------------------------------------------
-- Keyed by text, no surrogate id (design, Data Model Changes). Thresholds live
-- here so the client can change them without a migration (BRD FR-ALR-04).
create table settings (
  key        text        primary key,
  value      jsonb       not null,
  updated_at timestamptz not null default now(),
  updated_by uuid        references auth.users (id)
);

-- ---------------------------------------------------------------------------
-- audit_log
-- ---------------------------------------------------------------------------
-- Append-only, so it carries no updated_* columns (design, Data Model Changes).
create table audit_log (
  id         bigint      generated always as identity primary key,
  table_name text        not null,
  row_id     uuid,
  action     text        not null check (action in ('insert', 'update', 'delete')),
  changed_by uuid        references auth.users (id),
  changed_at timestamptz not null default now(),
  old_data   jsonb,
  new_data   jsonb
);

create index audit_log_table_row_idx on audit_log (table_name, row_id);
create index audit_log_changed_at_idx on audit_log (changed_at desc);
