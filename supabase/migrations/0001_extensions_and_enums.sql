-- 0001_extensions_and_enums.sql
-- Change 001-foundation-auth-shell / T1
-- Spec FR-07. Enums are created before any table references them.
--
-- Never edit this file once applied. Changes go in a new migration (CLAUDE.md rule 1).

create extension if not exists pgcrypto;

-- Who the caller is. ARCHITECTURE.md 5.1 profiles.role
create type user_role as enum (
  'owner',
  'fleet_manager',
  'editor',
  'driver'
);

-- ARCHITECTURE.md 5.1 vehicles.status / BRD FR-VEH-04
create type vehicle_status as enum (
  'active',
  'on_trip',
  'in_maintenance',
  'broken_down',
  'inactive'
);

-- ARCHITECTURE.md 5.1 vehicle_documents.doc_type / BRD FR-VEH-03
create type doc_type as enum (
  'insurance',
  'road_tax',
  'inspection',
  'permit',
  'other'
);

-- ARCHITECTURE.md 5.1 maintenance_records.record_type / BRD FR-MNT-01
create type maintenance_record_type as enum (
  'service',   -- planned
  'repair'     -- unplanned
);

-- BRD FR-MNT-02
create type maintenance_category as enum (
  'engine',
  'brakes',
  'tyres',
  'electrical',
  'suspension',
  'transmission',
  'body',
  'other'
);

-- ARCHITECTURE.md 5.1 maintenance_records.performed_by / BRD FR-MNT-02
create type performed_by as enum (
  'in_house',
  'driver',
  'external'
);

-- ARCHITECTURE.md 5.1 issues.severity / BRD FR-BRK-02
create type issue_severity as enum (
  'minor',
  'major',
  'vehicle_stopped'
);

-- ARCHITECTURE.md 5.1 issues.status / BRD FR-BRK-05
create type issue_status as enum (
  'reported',
  'acknowledged',
  'in_progress',
  'resolved'
);

-- ARCHITECTURE.md 5.1 trips.status
create type trip_status as enum (
  'open',
  'closed'
);

-- ARCHITECTURE.md 5.1 trip_checks.item / BRD FR-TRP-01
create type check_item as enum (
  'tyres',
  'lights',
  'oil',
  'brakes',
  'warning_lights'
);

-- ARCHITECTURE.md 5.1 trip_checks.result
create type check_result as enum (
  'ok',
  'not_ok'
);

-- ARCHITECTURE.md 5.1 service_status.level and alerts.level / BRD FR-ALR-04
-- 'expired' covers the document case in BRD FR-ALR-05, which uses Expired
-- where a service uses Overdue.
create type alert_level as enum (
  'ok',
  'upcoming',
  'due',
  'overdue',
  'expired'
);

-- ARCHITECTURE.md 5.1 alerts.alert_type
create type alert_type as enum (
  'service_due',      -- BRD FR-ALR-04
  'document_expiry',  -- BRD FR-ALR-05
  'low_stock',        -- BRD FR-PRT-04
  'issue_reported',   -- BRD FR-BRK-04
  'data_quality',     -- ARCHITECTURE 7, odometer guard
  'fuel_anomaly',     -- ARCHITECTURE 7, fuel anomaly
  'open_trip_stale'   -- ARCHITECTURE 7.1, weekly job
);

-- ARCHITECTURE.md 5.1 stock_movements.movement_type / BRD FR-PRT-02, FR-PRT-03
create type movement_type as enum (
  'in',
  'out',
  'adjust'
);
