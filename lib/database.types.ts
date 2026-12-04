/**
 * Database types.
 *
 * Change 001-foundation-auth-shell / T14.
 *
 * HAND-WRITTEN PLACEHOLDER. Normally this file is generated:
 *
 *     npm run gen:types     # supabase gen types typescript --local
 *
 * That needs a running Supabase project, which does not exist yet (the
 * database runtime is deferred -- see spec "Database runtime decision").
 * Until then this file is maintained by hand from supabase/migrations/.
 *
 * REGENERATE IT the moment a project exists, and delete this notice. A
 * hand-written copy of a generated file drifts the day someone forgets, and
 * nothing here will warn you.
 *
 * Only the enums and the tables change 001 actually touches are typed. The
 * remaining tables arrive with the modules that use them (changes 002-007).
 */

export type UserRole = 'owner' | 'fleet_manager' | 'editor' | 'driver';

export type VehicleStatus =
  | 'active'
  | 'on_trip'
  | 'in_maintenance'
  | 'broken_down'
  | 'inactive';

export type DocType = 'insurance' | 'road_tax' | 'inspection' | 'permit' | 'other';

export type MaintenanceRecordType = 'service' | 'repair';

export type MaintenanceCategory =
  | 'engine'
  | 'brakes'
  | 'tyres'
  | 'electrical'
  | 'suspension'
  | 'transmission'
  | 'body'
  | 'other';

export type PerformedBy = 'in_house' | 'driver' | 'external';

export type IssueSeverity = 'minor' | 'major' | 'vehicle_stopped';

export type IssueStatus = 'reported' | 'acknowledged' | 'in_progress' | 'resolved';

export type TripStatus = 'open' | 'closed';

export type CheckItem = 'tyres' | 'lights' | 'oil' | 'brakes' | 'warning_lights';

export type CheckResult = 'ok' | 'not_ok';

export type AlertLevelDb = 'ok' | 'upcoming' | 'due' | 'overdue' | 'expired';

export type AlertType =
  | 'service_due'
  | 'document_expiry'
  | 'low_stock'
  | 'issue_reported'
  | 'data_quality'
  | 'fuel_anomaly'
  | 'open_trip_stale';

export type MovementType = 'in' | 'out' | 'adjust';

export type ProfileRow = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  created_by: string | null;
  updated_at: string;
  updated_by: string | null;
}

export type SettingRow = {
  key: string;
  value: unknown;
  updated_at: string;
  updated_by: string | null;
}

/**
 * NOTE: these are `type` aliases, not `interface` declarations, and must stay
 * that way. postgrest-js constrains a table's Row against
 * `Record<string, unknown>`; a type alias gets an implicit index signature and
 * satisfies it, an interface does not. Declare one as an interface and every
 * row resolves to `never`, reported at each call site as
 * "Property 'x' does not exist on type 'never'" rather than here.
 *
 * The shape below mirrors what `supabase gen types typescript` emits —
 * `Relationships` on every table, and `Views` / `Functions` / `CompositeTypes`
 * present even when empty. supabase-js constrains its generics against that
 * shape, and a table missing `Relationships` resolves its Row to `never`,
 * which surfaces as "Property 'x' does not exist on type 'never'" at every
 * call site rather than as an error here.
 */
export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: Omit<ProfileRow, 'created_at' | 'updated_at'> &
          Partial<Pick<ProfileRow, 'created_at' | 'updated_at'>>;
        Update: Partial<ProfileRow>;
        Relationships: [];
      };
      settings: {
        Row: SettingRow;
        Insert: Omit<SettingRow, 'updated_at'> & Partial<Pick<SettingRow, 'updated_at'>>;
        Update: Partial<SettingRow>;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
    Enums: {
      user_role: UserRole;
      vehicle_status: VehicleStatus;
      doc_type: DocType;
      maintenance_record_type: MaintenanceRecordType;
      maintenance_category: MaintenanceCategory;
      performed_by: PerformedBy;
      issue_severity: IssueSeverity;
      issue_status: IssueStatus;
      trip_status: TripStatus;
      check_item: CheckItem;
      check_result: CheckResult;
      alert_level: AlertLevelDb;
      alert_type: AlertType;
      movement_type: MovementType;
    };
  };
}
