/**
 * Convenience aliases over the generated database types.
 *
 * `lib/database.types.ts` is generated — `npm run gen:types:remote` overwrites
 * it wholesale — so nothing hand-written may live there. Named aliases go
 * here instead, and application code imports from this module.
 *
 * Add an alias when a type is used in more than one place. Everything else can
 * use `Tables<'...'>` or `Enums<'...'>` inline.
 */

import type { Database } from './database.types';

export type { Database, Json } from './database.types';

/** Row type of a public table, e.g. `Tables<'vehicles'>`. */
export type Tables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Row'];

/** Insert type of a public table, e.g. `TablesInsert<'trips'>`. */
export type TablesInsert<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Insert'];

/** Update type of a public table, e.g. `TablesUpdate<'trips'>`. */
export type TablesUpdate<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Update'];

/** A database enum as a string union, e.g. `Enums<'alert_level'>`. */
export type Enums<T extends keyof Database['public']['Enums']> =
  Database['public']['Enums'][T];

/** Row type of a reporting view, e.g. `Views<'v_fleet_kpis'>`. */
export type Views<T extends keyof Database['public']['Views']> =
  Database['public']['Views'][T]['Row'];

// ---------------------------------------------------------------------------
// The aliases used across modules
// ---------------------------------------------------------------------------

export type UserRole = Enums<'user_role'>;
export type VehicleStatus = Enums<'vehicle_status'>;
export type AlertLevel = Enums<'alert_level'>;
export type AlertType = Enums<'alert_type'>;
export type IssueSeverity = Enums<'issue_severity'>;
export type IssueStatus = Enums<'issue_status'>;
export type TripStatus = Enums<'trip_status'>;
export type DocType = Enums<'doc_type'>;

export type ProfileRow = Tables<'profiles'>;
export type VehicleRow = Tables<'vehicles'>;
export type SettingRow = Tables<'settings'>;
export type AlertRow = Tables<'alerts'>;
// Change 007.
export type ServiceRuleRow = Tables<'service_rules'>;
export type ServiceStatusRow = Tables<'service_status'>;

// Change 002. The detail page reads derived figures from the database rather
// than recomputing them (CLAUDE.md rule 3), so the view rows are the types the
// feature modules actually hold.
export type VehicleSummaryRow = Views<'v_vehicle_summary'>;
export type VehicleDocumentRow = Views<'v_vehicle_documents'>;
export type VehicleDocumentInsert = TablesInsert<'vehicle_documents'>;
export type VehicleInsert = TablesInsert<'vehicles'>;
export type VehicleUpdate = TablesUpdate<'vehicles'>;

// Change 003. Stock changes only through a movement (migration 0014).
export type MovementType = Enums<'movement_type'>;
export type MovementSource = Enums<'movement_source'>;
export type PartCategory = Enums<'maintenance_category'>;
export type PartRow = Tables<'parts'>;
export type PartInsert = TablesInsert<'parts'>;
export type PartUpdate = TablesUpdate<'parts'>;
export type StockMovementRow = Tables<'stock_movements'>;
export type StockMovementInsert = TablesInsert<'stock_movements'>;
export type PartUsageRow = Views<'v_part_usage'>;

// Change 004. Records and lines are written only through fn_save_maintenance
// (migration 0015); the table Insert/Update types are not used for writes.
export type MaintenanceRow = Tables<'maintenance_records'>;
export type MaintenancePartRow = Tables<'maintenance_parts'>;
export type MaintenanceRecordType = Enums<'maintenance_record_type'>;
export type PerformedBy = Enums<'performed_by'>;
export type UserNameRow = Views<'v_user_names'>;

// Change 005-driver-trips-offline (migration 0016).
export type TripOptionRow = Database['public']['Functions']['fn_driver_trip_options']['Returns'][number];
export type DriverHistoryRow = Database['public']['Functions']['fn_driver_trip_history']['Returns'][number];
export type TripRow = Tables<'trips'>;
export type RefuelRow = Tables<'refuels'>;
export type CheckItem = Enums<'check_item'>;
export type CheckResult = Enums<'check_result'>;

// Change 006-issue-reporting.
export type IssueRow = Tables<'issues'>;
