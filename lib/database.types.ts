export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      alerts: {
        Row: {
          acknowledged_at: string | null
          acknowledged_by: string | null
          alert_type: Database["public"]["Enums"]["alert_type"]
          cleared_at: string | null
          created_at: string
          created_by: string | null
          id: string
          level: Database["public"]["Enums"]["alert_level"]
          message: string | null
          source_id: string | null
          source_table: string
          title: string
          updated_at: string
          updated_by: string | null
          vehicle_id: string | null
        }
        ComputedFields: never
        Insert: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          alert_type: Database["public"]["Enums"]["alert_type"]
          cleared_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          level: Database["public"]["Enums"]["alert_level"]
          message?: string | null
          source_id?: string | null
          source_table: string
          title: string
          updated_at?: string
          updated_by?: string | null
          vehicle_id?: string | null
        }
        Update: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          alert_type?: Database["public"]["Enums"]["alert_type"]
          cleared_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          level?: Database["public"]["Enums"]["alert_level"]
          message?: string | null
          source_id?: string | null
          source_table?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "alerts_acknowledged_by_fkey"
            columns: ["acknowledged_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alerts_acknowledged_by_fkey"
            columns: ["acknowledged_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alerts_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "v_vehicle_summary"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "alerts_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          changed_at: string
          changed_by: string | null
          id: number
          new_data: Json | null
          old_data: Json | null
          row_id: string | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          changed_at?: string
          changed_by?: string | null
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          row_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          changed_at?: string
          changed_by?: string | null
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          row_id?: string | null
          table_name?: string
        }
        Relationships: []
      }
      import_runs: {
        Row: {
          counts: NonNullable<Json>
          created_at: string
          created_by: string | null
          file_name: string
          id: string
          status: string
          undone_at: string | null
          undone_by: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          counts?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          file_name: string
          id?: string
          status?: string
          undone_at?: string | null
          undone_by?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          counts?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          file_name?: string
          id?: string
          status?: string
          undone_at?: string | null
          undone_by?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      issues: {
        Row: {
          category: Database["public"]["Enums"]["maintenance_category"]
          created_at: string
          created_by: string | null
          description: string
          driver_cost: number | null
          driver_fix_notes: string | null
          fixed_by_driver: boolean
          id: string
          location_text: string | null
          odometer_km: number | null
          reported_at: string
          reported_by: string
          severity: Database["public"]["Enums"]["issue_severity"]
          status: Database["public"]["Enums"]["issue_status"]
          trip_id: string | null
          updated_at: string
          updated_by: string | null
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          category?: Database["public"]["Enums"]["maintenance_category"]
          created_at?: string
          created_by?: string | null
          description: string
          driver_cost?: number | null
          driver_fix_notes?: string | null
          fixed_by_driver?: boolean
          id?: string
          location_text?: string | null
          odometer_km?: number | null
          reported_at?: string
          reported_by: string
          severity: Database["public"]["Enums"]["issue_severity"]
          status?: Database["public"]["Enums"]["issue_status"]
          trip_id?: string | null
          updated_at?: string
          updated_by?: string | null
          vehicle_id: string
        }
        Update: {
          category?: Database["public"]["Enums"]["maintenance_category"]
          created_at?: string
          created_by?: string | null
          description?: string
          driver_cost?: number | null
          driver_fix_notes?: string | null
          fixed_by_driver?: boolean
          id?: string
          location_text?: string | null
          odometer_km?: number | null
          reported_at?: string
          reported_by?: string
          severity?: Database["public"]["Enums"]["issue_severity"]
          status?: Database["public"]["Enums"]["issue_status"]
          trip_id?: string | null
          updated_at?: string
          updated_by?: string | null
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "issues_reported_by_fkey"
            columns: ["reported_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "issues_reported_by_fkey"
            columns: ["reported_by"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "issues_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "issues_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "v_trip_metrics"
            referencedColumns: ["trip_id"]
          },
          {
            foreignKeyName: "issues_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "v_vehicle_summary"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "issues_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_parts: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          maintenance_record_id: string
          part_id: string
          quantity: number
          unit_cost: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          maintenance_record_id: string
          part_id: string
          quantity: number
          unit_cost?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          maintenance_record_id?: string
          part_id?: string
          quantity?: number
          unit_cost?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_parts_maintenance_record_id_fkey"
            columns: ["maintenance_record_id"]
            isOneToOne: false
            referencedRelation: "maintenance_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_parts_maintenance_record_id_fkey"
            columns: ["maintenance_record_id"]
            isOneToOne: false
            referencedRelation: "v_part_usage"
            referencedColumns: ["maintenance_record_id"]
          },
          {
            foreignKeyName: "maintenance_parts_maintenance_record_id_fkey"
            columns: ["maintenance_record_id"]
            isOneToOne: false
            referencedRelation: "v_vehicle_parts_used"
            referencedColumns: ["maintenance_record_id"]
          },
          {
            foreignKeyName: "maintenance_parts_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
        ]
      }
      maintenance_records: {
        Row: {
          category: Database["public"]["Enums"]["maintenance_category"]
          created_at: string
          created_by: string | null
          date: string
          downtime_end: string | null
          downtime_start: string | null
          fault_codes: string | null
          garage_location: string | null
          garage_name: string | null
          id: string
          import_run_id: string | null
          issue_id: string | null
          labour_cost: number
          labour_hours: number | null
          notes: string | null
          odometer_km: number
          parts_cost: number
          performed_by: Database["public"]["Enums"]["performed_by"]
          problem: string | null
          record_type: Database["public"]["Enums"]["maintenance_record_type"]
          service_type: string | null
          total_cost: number | null
          updated_at: string
          updated_by: string | null
          vehicle_id: string
          work_done: string | null
        }
        ComputedFields: never
        Insert: {
          category?: Database["public"]["Enums"]["maintenance_category"]
          created_at?: string
          created_by?: string | null
          date?: string
          downtime_end?: string | null
          downtime_start?: string | null
          fault_codes?: string | null
          garage_location?: string | null
          garage_name?: string | null
          id?: string
          import_run_id?: string | null
          issue_id?: string | null
          labour_cost?: number
          labour_hours?: number | null
          notes?: string | null
          odometer_km: number
          parts_cost?: number
          performed_by?: Database["public"]["Enums"]["performed_by"]
          problem?: string | null
          record_type: Database["public"]["Enums"]["maintenance_record_type"]
          service_type?: string | null
          total_cost?: never
          updated_at?: string
          updated_by?: string | null
          vehicle_id: string
          work_done?: string | null
        }
        Update: {
          category?: Database["public"]["Enums"]["maintenance_category"]
          created_at?: string
          created_by?: string | null
          date?: string
          downtime_end?: string | null
          downtime_start?: string | null
          fault_codes?: string | null
          garage_location?: string | null
          garage_name?: string | null
          id?: string
          import_run_id?: string | null
          issue_id?: string | null
          labour_cost?: number
          labour_hours?: number | null
          notes?: string | null
          odometer_km?: number
          parts_cost?: number
          performed_by?: Database["public"]["Enums"]["performed_by"]
          problem?: string | null
          record_type?: Database["public"]["Enums"]["maintenance_record_type"]
          service_type?: string | null
          total_cost?: never
          updated_at?: string
          updated_by?: string | null
          vehicle_id?: string
          work_done?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "maintenance_records_import_run_id_fkey"
            columns: ["import_run_id"]
            isOneToOne: false
            referencedRelation: "import_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_records_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "issues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_records_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "v_vehicle_summary"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "maintenance_records_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      parts: {
        Row: {
          category: Database["public"]["Enums"]["maintenance_category"]
          compatible_vehicle_types: string[]
          created_at: string
          created_by: string | null
          id: string
          import_run_id: string | null
          min_stock: number
          name: string
          part_no: string | null
          qty_in_stock: number
          supplier: string | null
          unit: string
          unit_cost: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          category?: Database["public"]["Enums"]["maintenance_category"]
          compatible_vehicle_types?: string[]
          created_at?: string
          created_by?: string | null
          id?: string
          import_run_id?: string | null
          min_stock?: number
          name: string
          part_no?: string | null
          qty_in_stock?: number
          supplier?: string | null
          unit?: string
          unit_cost?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          category?: Database["public"]["Enums"]["maintenance_category"]
          compatible_vehicle_types?: string[]
          created_at?: string
          created_by?: string | null
          id?: string
          import_run_id?: string | null
          min_stock?: number
          name?: string
          part_no?: string | null
          qty_in_stock?: number
          supplier?: string | null
          unit?: string
          unit_cost?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "parts_import_run_id_fkey"
            columns: ["import_run_id"]
            isOneToOne: false
            referencedRelation: "import_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          created_by: string | null
          email: string
          full_name: string
          id: string
          is_active: boolean
          phone: string | null
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          email: string
          full_name: string
          id: string
          is_active?: boolean
          phone?: string | null
          role: Database["public"]["Enums"]["user_role"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          email?: string
          full_name?: string
          id?: string
          is_active?: boolean
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      refuels: {
        Row: {
          at: string
          cost: number | null
          created_at: string
          created_by: string | null
          id: string
          litres: number
          location_text: string | null
          odometer_km: number
          trip_id: string | null
          updated_at: string
          updated_by: string | null
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          at?: string
          cost?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          litres: number
          location_text?: string | null
          odometer_km: number
          trip_id?: string | null
          updated_at?: string
          updated_by?: string | null
          vehicle_id: string
        }
        Update: {
          at?: string
          cost?: number | null
          created_at?: string
          created_by?: string | null
          id?: string
          litres?: number
          location_text?: string | null
          odometer_km?: number
          trip_id?: string | null
          updated_at?: string
          updated_by?: string | null
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "refuels_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "refuels_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "v_trip_metrics"
            referencedColumns: ["trip_id"]
          },
          {
            foreignKeyName: "refuels_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "v_vehicle_summary"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "refuels_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      service_rules: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          interval_km: number | null
          interval_months: number | null
          is_active: boolean
          service_type: string
          updated_at: string
          updated_by: string | null
          vehicle_id: string | null
          vehicle_type: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          interval_km?: number | null
          interval_months?: number | null
          is_active?: boolean
          service_type: string
          updated_at?: string
          updated_by?: string | null
          vehicle_id?: string | null
          vehicle_type?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          interval_km?: number | null
          interval_months?: number | null
          is_active?: boolean
          service_type?: string
          updated_at?: string
          updated_by?: string | null
          vehicle_id?: string | null
          vehicle_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "service_rules_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "v_vehicle_summary"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "service_rules_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      service_status: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          last_done_date: string | null
          last_done_km: number | null
          level: Database["public"]["Enums"]["alert_level"]
          next_due_date: string | null
          next_due_km: number | null
          service_rule_id: string
          updated_at: string
          updated_by: string | null
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          last_done_date?: string | null
          last_done_km?: number | null
          level?: Database["public"]["Enums"]["alert_level"]
          next_due_date?: string | null
          next_due_km?: number | null
          service_rule_id: string
          updated_at?: string
          updated_by?: string | null
          vehicle_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          last_done_date?: string | null
          last_done_km?: number | null
          level?: Database["public"]["Enums"]["alert_level"]
          next_due_date?: string | null
          next_due_km?: number | null
          service_rule_id?: string
          updated_at?: string
          updated_by?: string | null
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_status_service_rule_id_fkey"
            columns: ["service_rule_id"]
            isOneToOne: false
            referencedRelation: "service_rules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_status_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "v_vehicle_summary"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "service_status_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      stock_movements: {
        Row: {
          at: string
          created_at: string
          created_by: string | null
          id: string
          maintenance_record_id: string | null
          movement_type: Database["public"]["Enums"]["movement_type"]
          part_id: string
          quantity: number
          reason: string | null
          source: Database["public"]["Enums"]["movement_source"]
          source_id: string | null
          supplier: string | null
          unit_cost: number | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          at?: string
          created_at?: string
          created_by?: string | null
          id?: string
          maintenance_record_id?: string | null
          movement_type: Database["public"]["Enums"]["movement_type"]
          part_id: string
          quantity: number
          reason?: string | null
          source: Database["public"]["Enums"]["movement_source"]
          source_id?: string | null
          supplier?: string | null
          unit_cost?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          at?: string
          created_at?: string
          created_by?: string | null
          id?: string
          maintenance_record_id?: string | null
          movement_type?: Database["public"]["Enums"]["movement_type"]
          part_id?: string
          quantity?: number
          reason?: string | null
          source?: Database["public"]["Enums"]["movement_source"]
          source_id?: string | null
          supplier?: string | null
          unit_cost?: number | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_maintenance_record_id_fkey"
            columns: ["maintenance_record_id"]
            isOneToOne: false
            referencedRelation: "maintenance_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_maintenance_record_id_fkey"
            columns: ["maintenance_record_id"]
            isOneToOne: false
            referencedRelation: "v_part_usage"
            referencedColumns: ["maintenance_record_id"]
          },
          {
            foreignKeyName: "stock_movements_maintenance_record_id_fkey"
            columns: ["maintenance_record_id"]
            isOneToOne: false
            referencedRelation: "v_vehicle_parts_used"
            referencedColumns: ["maintenance_record_id"]
          },
          {
            foreignKeyName: "stock_movements_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
        ]
      }
      trip_checks: {
        Row: {
          comment: string | null
          created_at: string
          created_by: string | null
          id: string
          item: Database["public"]["Enums"]["check_item"]
          result: Database["public"]["Enums"]["check_result"]
          trip_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          item: Database["public"]["Enums"]["check_item"]
          result: Database["public"]["Enums"]["check_result"]
          trip_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          comment?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          item?: Database["public"]["Enums"]["check_item"]
          result?: Database["public"]["Enums"]["check_result"]
          trip_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "trip_checks_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "trips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trip_checks_trip_id_fkey"
            columns: ["trip_id"]
            isOneToOne: false
            referencedRelation: "v_trip_metrics"
            referencedColumns: ["trip_id"]
          },
        ]
      }
      trips: {
        Row: {
          created_at: string
          created_by: string | null
          driver_id: string
          end_at: string | null
          end_fuel_level: number | null
          end_odometer_km: number | null
          id: string
          order_id: string | null
          remarks: string | null
          start_at: string
          start_fuel_level: number | null
          start_odometer_km: number
          status: Database["public"]["Enums"]["trip_status"]
          updated_at: string
          updated_by: string | null
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          driver_id: string
          end_at?: string | null
          end_fuel_level?: number | null
          end_odometer_km?: number | null
          id?: string
          order_id?: string | null
          remarks?: string | null
          start_at?: string
          start_fuel_level?: number | null
          start_odometer_km: number
          status?: Database["public"]["Enums"]["trip_status"]
          updated_at?: string
          updated_by?: string | null
          vehicle_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          driver_id?: string
          end_at?: string | null
          end_fuel_level?: number | null
          end_odometer_km?: number | null
          id?: string
          order_id?: string | null
          remarks?: string | null
          start_at?: string
          start_fuel_level?: number | null
          start_odometer_km?: number
          status?: Database["public"]["Enums"]["trip_status"]
          updated_at?: string
          updated_by?: string | null
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trips_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "v_vehicle_summary"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "trips_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_documents: {
        Row: {
          created_at: string
          created_by: string | null
          doc_type: Database["public"]["Enums"]["doc_type"]
          expiry_date: string | null
          id: string
          import_run_id: string | null
          issue_date: string | null
          notes: string | null
          provider: string | null
          reference_no: string | null
          updated_at: string
          updated_by: string | null
          vehicle_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          doc_type: Database["public"]["Enums"]["doc_type"]
          expiry_date?: string | null
          id?: string
          import_run_id?: string | null
          issue_date?: string | null
          notes?: string | null
          provider?: string | null
          reference_no?: string | null
          updated_at?: string
          updated_by?: string | null
          vehicle_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          doc_type?: Database["public"]["Enums"]["doc_type"]
          expiry_date?: string | null
          id?: string
          import_run_id?: string | null
          issue_date?: string | null
          notes?: string | null
          provider?: string | null
          reference_no?: string | null
          updated_at?: string
          updated_by?: string | null
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_documents_import_run_id_fkey"
            columns: ["import_run_id"]
            isOneToOne: false
            referencedRelation: "import_runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicle_documents_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "v_vehicle_summary"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_documents_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicles: {
        Row: {
          created_at: string
          created_by: string | null
          current_odometer_km: number
          engine_no: string | null
          fuel_type: string
          id: string
          import_run_id: string | null
          make: string
          model: string
          notes: string | null
          purchase_date: string | null
          registration_no: string
          status: Database["public"]["Enums"]["vehicle_status"]
          tank_capacity_l: number | null
          updated_at: string
          updated_by: string | null
          vehicle_type: string
          vin: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          current_odometer_km?: number
          engine_no?: string | null
          fuel_type: string
          id?: string
          import_run_id?: string | null
          make: string
          model: string
          notes?: string | null
          purchase_date?: string | null
          registration_no: string
          status?: Database["public"]["Enums"]["vehicle_status"]
          tank_capacity_l?: number | null
          updated_at?: string
          updated_by?: string | null
          vehicle_type: string
          vin?: string | null
          year?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          current_odometer_km?: number
          engine_no?: string | null
          fuel_type?: string
          id?: string
          import_run_id?: string | null
          make?: string
          model?: string
          notes?: string | null
          purchase_date?: string | null
          registration_no?: string
          status?: Database["public"]["Enums"]["vehicle_status"]
          tank_capacity_l?: number | null
          updated_at?: string
          updated_by?: string | null
          vehicle_type?: string
          vin?: string | null
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_import_run_id_fkey"
            columns: ["import_run_id"]
            isOneToOne: false
            referencedRelation: "import_runs"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      v_fleet_kpis: {
        Row: {
          alerts_due: number | null
          alerts_open: number | null
          alerts_overdue: number | null
          alerts_upcoming: number | null
          distance_km_this_month: number | null
          fuel_cost_this_month: number | null
          maintenance_cost_this_month: number | null
          parts_below_minimum: number | null
          parts_stock_value: number | null
          vehicles_active: number | null
          vehicles_broken_down: number | null
          vehicles_in_maintenance: number | null
          vehicles_inactive: number | null
          vehicles_on_trip: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_part_usage: {
        Row: {
          created_at: string | null
          date: string | null
          id: string | null
          line_total: number | null
          maintenance_record_id: string | null
          part_id: string | null
          quantity: number | null
          registration_no: string | null
          unit_cost: number | null
          vehicle_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "maintenance_parts_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "maintenance_records_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "v_vehicle_summary"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "maintenance_records_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      v_trip_metrics: {
        Row: {
          distance_km: number | null
          driver_id: string | null
          end_at: string | null
          end_odometer_km: number | null
          fuel_cost: number | null
          litres_per_100km: number | null
          litres_refuelled: number | null
          start_at: string | null
          start_odometer_km: number | null
          status: Database["public"]["Enums"]["trip_status"] | null
          trip_id: string | null
          vehicle_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "trips_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_driver_id_fkey"
            columns: ["driver_id"]
            isOneToOne: false
            referencedRelation: "v_user_names"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "trips_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "v_vehicle_summary"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "trips_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      v_user_names: {
        Row: {
          full_name: string | null
          id: string | null
        }
        ComputedFields: never
        Insert: {
          full_name?: string | null
          id?: string | null
        }
        Update: {
          full_name?: string | null
          id?: string | null
        }
        Relationships: []
      }
      v_vehicle_costs_monthly: {
        Row: {
          category: Database["public"]["Enums"]["maintenance_category"] | null
          labour_cost: number | null
          month: string | null
          parts_cost: number | null
          performed_by: Database["public"]["Enums"]["performed_by"] | null
          record_count: number | null
          record_type:
            | Database["public"]["Enums"]["maintenance_record_type"]
            | null
          total_cost: number | null
          vehicle_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "maintenance_records_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "v_vehicle_summary"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "maintenance_records_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      v_vehicle_documents: {
        Row: {
          created_at: string | null
          created_by: string | null
          doc_type: Database["public"]["Enums"]["doc_type"] | null
          expiry_date: string | null
          id: string | null
          is_current: boolean | null
          issue_date: string | null
          level: Database["public"]["Enums"]["alert_level"] | null
          notes: string | null
          provider: string | null
          reference_no: string | null
          updated_at: string | null
          updated_by: string | null
          vehicle_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "vehicle_documents_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "v_vehicle_summary"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "vehicle_documents_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      v_vehicle_parts_used: {
        Row: {
          created_at: string | null
          date: string | null
          id: string | null
          line_total: number | null
          maintenance_record_id: string | null
          part_name: string | null
          part_no: string | null
          quantity: number | null
          record_type:
            | Database["public"]["Enums"]["maintenance_record_type"]
            | null
          unit: string | null
          unit_cost: number | null
          vehicle_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "maintenance_records_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "v_vehicle_summary"
            referencedColumns: ["vehicle_id"]
          },
          {
            foreignKeyName: "maintenance_records_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      v_vehicle_summary: {
        Row: {
          alerts_computed_at: string | null
          breakdown_count: number | null
          cost_per_km: number | null
          current_odometer_km: number | null
          distance_km: number | null
          downtime_days: number | null
          fuel_cost: number | null
          litres_per_100km: number | null
          litres_refuelled: number | null
          maintenance_count: number | null
          make: string | null
          model: string | null
          open_alert_count: number | null
          open_issue_count: number | null
          registration_no: string | null
          status: Database["public"]["Enums"]["vehicle_status"] | null
          total_maintenance_cost: number | null
          vehicle_id: string | null
          vehicle_type: string | null
          worst_alert_level: Database["public"]["Enums"]["alert_level"] | null
          worst_alert_rank: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      auth_driver_vehicle: { Args: { p_vehicle_id: string }; Returns: boolean }
      auth_is_active: { Args: Record<PropertyKey, never>; Returns: boolean }
      auth_issue_trip_ok: {
        Args: { p_issue_id: string; p_trip_id: string; p_vehicle_id: string }
        Returns: boolean
      }
      auth_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["user_role"]
      }
      auth_vehicle_startable: {
        Args: { p_trip_id: string; p_vehicle_id: string }
        Returns: boolean
      }
      fn_acknowledge_alerts: { Args: { p_ids: string[] }; Returns: number }
      fn_add_profile: {
        Args: {
          p_email: string
          p_full_name: string
          p_phone?: string
          p_role: Database["public"]["Enums"]["user_role"]
        }
        Returns: string
      }
      fn_alert_level: {
        Args: {
          p_current_km: number
          p_next_due_date: string
          p_next_due_km: number
          p_today?: string
        }
        Returns: Database["public"]["Enums"]["alert_level"]
      }
      fn_alert_level_rank: {
        Args: { p_level: Database["public"]["Enums"]["alert_level"] }
        Returns: number
      }
      fn_clear_alerts_for_source: {
        Args: {
          p_alert_type: Database["public"]["Enums"]["alert_type"]
          p_source_id: string
          p_source_table: string
        }
        Returns: undefined
      }
      fn_current_document_id: {
        Args: {
          p_doc_type: Database["public"]["Enums"]["doc_type"]
          p_vehicle_id: string
        }
        Returns: string
      }
      fn_document_level: {
        Args: { p_expiry_date: string; p_today?: string }
        Returns: Database["public"]["Enums"]["alert_level"]
      }
      fn_driver_trip_history: {
        Args: { p_limit?: number }
        Returns: {
          distance_km: number
          end_at: string
          litres_per_100km: number
          litres_refuelled: number
          registration_no: string
          start_at: string
          status: Database["public"]["Enums"]["trip_status"]
          trip_id: string
        }[]
      }
      fn_driver_trip_options: {
        Args: Record<PropertyKey, never>
        Returns: {
          current_odometer_km: number
          make: string
          model: string
          registration_no: string
          tank_capacity_l: number
          vehicle_id: string
          warnings: Json
        }[]
      }
      fn_fleet_dashboard: {
        Args: { p_from: string; p_to: string; p_vehicle_id?: string }
        Returns: Json
      }
      fn_import: {
        Args: { p_dry_run: boolean; p_file_name: string; p_sheets: Json }
        Returns: Json
      }
      fn_import_check_rows: {
        Args: { p_rows: Json; p_sheet: string; p_spec: Json }
        Returns: Json
      }
      fn_import_norm_service_type: { Args: { p: string }; Returns: string }
      fn_import_rownum: {
        Args: { p_ord: number; p_row: Json }
        Returns: number
      }
      fn_nightly_alert_sweep: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      fn_raise_alert: {
        Args: {
          p_alert_type: Database["public"]["Enums"]["alert_type"]
          p_level: Database["public"]["Enums"]["alert_level"]
          p_message?: string
          p_source_id: string
          p_source_table: string
          p_title: string
          p_vehicle_id: string
        }
        Returns: string
      }
      fn_recalc_rule_scope: {
        Args: { p_vehicle_id: string; p_vehicle_type: string }
        Returns: undefined
      }
      fn_report_breakdowns: {
        Args: {
          p_from: string
          p_severity?: Database["public"]["Enums"]["issue_severity"]
          p_status?: Database["public"]["Enums"]["issue_status"]
          p_to: string
          p_vehicle_id?: string
        }
        Returns: {
          category: string
          description: string
          driver_cost: number
          fixed_by_driver: boolean
          id: string
          location_text: string
          odometer_km: number
          registration_no: string
          reported_at: string
          reporter_name: string
          severity: string
          status: string
          total_count: number
          total_driver_cost: number
          vehicle_id: string
        }[]
      }
      fn_report_expiry: {
        Args: {
          p_from: string
          p_kind?: string
          p_to: string
          p_vehicle_id?: string
        }
        Returns: {
          days_left: number
          due_date: string
          item: string
          kind: string
          level: string
          ref_id: string
          reference: string
          registration_no: string
          total_count: number
          vehicle_id: string
        }[]
      }
      fn_report_fuel: {
        Args: { p_from: string; p_to: string; p_vehicle_id?: string }
        Returns: {
          at: string
          cost: number
          cost_per_litre: number
          driver_name: string
          id: string
          litres: number
          location_text: string
          odometer_km: number
          registration_no: string
          total_cost: number
          total_litres: number
          vehicle_id: string
        }[]
      }
      fn_report_guard: {
        Args: { p_from: string; p_to: string }
        Returns: string
      }
      fn_report_maintenance: {
        Args: {
          p_category?: Database["public"]["Enums"]["maintenance_category"]
          p_from: string
          p_performed_by?: Database["public"]["Enums"]["performed_by"]
          p_record_type?: Database["public"]["Enums"]["maintenance_record_type"]
          p_to: string
          p_vehicle_id?: string
        }
        Returns: {
          category: string
          date: string
          downtime_days: number
          garage_name: string
          id: string
          labour_cost: number
          parts_cost: number
          performed_by: string
          problem: string
          record_type: string
          registration_no: string
          service_type: string
          total_cost: number
          total_downtime_days: number
          total_labour_cost: number
          total_parts_cost: number
          total_total_cost: number
          vehicle_id: string
          work_done: string
        }[]
      }
      fn_report_parts_usage: {
        Args: {
          p_category?: Database["public"]["Enums"]["maintenance_category"]
          p_from: string
          p_part_id?: string
          p_to: string
          p_vehicle_id?: string
        }
        Returns: {
          date: string
          id: string
          line_cost: number
          maintenance_record_id: string
          part_category: string
          part_id: string
          part_name: string
          part_no: string
          quantity: number
          registration_no: string
          total_line_cost: number
          unit: string
          unit_cost: number
          vehicle_id: string
        }[]
      }
      fn_report_trips: {
        Args: {
          p_driver_id?: string
          p_from: string
          p_to: string
          p_vehicle_id?: string
        }
        Returns: {
          distance_km: number
          driver_id: string
          driver_name: string
          end_at: string
          end_odometer_km: number
          fuel_cost: number
          id: string
          litres: number
          litres_per_100km: number
          registration_no: string
          start_at: string
          start_odometer_km: number
          total_distance_km: number
          total_fuel_cost: number
          total_litres: number
          total_litres_per_100km: number
          vehicle_id: string
        }[]
      }
      fn_run_scheduled_jobs: { Args: { p_now?: string }; Returns: Json }
      fn_save_maintenance: {
        Args: { p_lines: Json; p_record: Json }
        Returns: string
      }
      fn_setting_int: {
        Args: { p_default: number; p_key: string }
        Returns: number
      }
      fn_stocktake: {
        Args: {
          p_counted: number
          p_expected: number
          p_part_id: string
          p_reason: string
        }
        Returns: number
      }
      fn_sync_document_alerts: {
        Args: {
          p_doc_type: Database["public"]["Enums"]["doc_type"]
          p_vehicle_id: string
        }
        Returns: undefined
      }
      fn_sync_low_stock_alert: {
        Args: { p_part_id: string }
        Returns: undefined
      }
      fn_undo_import: { Args: { p_run_id: string }; Returns: Json }
      fn_vehicle_timeline: {
        Args: { p_from: string; p_to: string; p_vehicle_id: string }
        Returns: {
          amount: number
          at: string
          detail: string
          kind: string
          ref_id: string
          title: string
        }[]
      }
      fn_weekly_stale_trip_sweep: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      issue_status_rank: {
        Args: { p_status: Database["public"]["Enums"]["issue_status"] }
        Returns: number
      }
      movement_sign: {
        Args: { p_type: Database["public"]["Enums"]["movement_type"] }
        Returns: number
      }
      recalc_service_status: {
        Args: { p_vehicle_id: string }
        Returns: undefined
      }
    }
    Enums: {
      alert_level: "ok" | "upcoming" | "due" | "overdue" | "expired"
      alert_type:
        | "service_due"
        | "document_expiry"
        | "low_stock"
        | "issue_reported"
        | "data_quality"
        | "fuel_anomaly"
        | "open_trip_stale"
      check_item: "tyres" | "lights" | "oil" | "brakes" | "warning_lights"
      check_result: "ok" | "not_ok"
      doc_type: "insurance" | "road_tax" | "inspection" | "permit" | "other"
      issue_severity: "minor" | "major" | "vehicle_stopped"
      issue_status: "reported" | "acknowledged" | "in_progress" | "resolved"
      maintenance_category:
        | "engine"
        | "brakes"
        | "tyres"
        | "electrical"
        | "suspension"
        | "transmission"
        | "body"
        | "other"
      maintenance_record_type: "service" | "repair"
      movement_source:
        | "opening_balance"
        | "stock_in"
        | "stocktake"
        | "maintenance"
        | "reversal"
        | "import"
      movement_type: "in" | "out" | "adjust" | "adjust_in" | "adjust_out"
      performed_by: "in_house" | "driver" | "external"
      trip_status: "open" | "closed"
      user_role: "owner" | "fleet_manager" | "editor" | "driver"
      vehicle_status:
        | "active"
        | "on_trip"
        | "in_maintenance"
        | "broken_down"
        | "inactive"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      alert_level: ["ok", "upcoming", "due", "overdue", "expired"],
      alert_type: [
        "service_due",
        "document_expiry",
        "low_stock",
        "issue_reported",
        "data_quality",
        "fuel_anomaly",
        "open_trip_stale",
      ],
      check_item: ["tyres", "lights", "oil", "brakes", "warning_lights"],
      check_result: ["ok", "not_ok"],
      doc_type: ["insurance", "road_tax", "inspection", "permit", "other"],
      issue_severity: ["minor", "major", "vehicle_stopped"],
      issue_status: ["reported", "acknowledged", "in_progress", "resolved"],
      maintenance_category: [
        "engine",
        "brakes",
        "tyres",
        "electrical",
        "suspension",
        "transmission",
        "body",
        "other",
      ],
      maintenance_record_type: ["service", "repair"],
      movement_source: [
        "opening_balance",
        "stock_in",
        "stocktake",
        "maintenance",
        "reversal",
        "import",
      ],
      movement_type: ["in", "out", "adjust", "adjust_in", "adjust_out"],
      performed_by: ["in_house", "driver", "external"],
      trip_status: ["open", "closed"],
      user_role: ["owner", "fleet_manager", "editor", "driver"],
      vehicle_status: [
        "active",
        "on_trip",
        "in_maintenance",
        "broken_down",
        "inactive",
      ],
    },
  },
} as const
