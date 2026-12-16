import type { Enums } from '@/lib/db';
import { strings } from '@/lib/strings';

import { DEFAULT_PRESET, RANGE_PRESETS } from '../schema';
import { baseArgs, optionsFrom, settle, type ReportDefinition } from './types';

/** Maintenance history. Spec FR-1, FR-2. Function fn_report_maintenance (0021). */

const s = strings.reports.lists.maintenance;

export const maintenanceReport: ReportDefinition = {
  slug: 'maintenance',
  title: s.title,
  description: s.description,
  defaultPreset: DEFAULT_PRESET,
  presets: RANGE_PRESETS,
  filters: [
    { key: 'type', label: s.filters.type, options: optionsFrom(strings.maintenance.recordTypes) },
    { key: 'category', label: s.filters.category, options: optionsFrom(strings.parts.categories) },
    { key: 'performed_by', label: s.filters.performedBy, options: optionsFrom(strings.maintenance.performedBy) },
  ],
  columns: [
    { key: 'date', header: s.columns.date, kind: 'date', href: (r) => `/app/maintenance/${String(r.id)}` },
    { key: 'registration_no', header: s.columns.vehicle, kind: 'text', href: (r) => `/app/vehicles/${String(r.vehicle_id)}` },
    { key: 'record_type', header: s.columns.type, kind: 'enum', labels: strings.maintenance.recordTypes },
    { key: 'category', header: s.columns.category, kind: 'enum', labels: strings.parts.categories },
    { key: 'service_type', header: s.columns.serviceType, kind: 'service_type' },
    { key: 'problem', header: s.columns.problem, kind: 'text' },
    { key: 'work_done', header: s.columns.workDone, kind: 'text' },
    { key: 'performed_by', header: s.columns.performedBy, kind: 'enum', labels: strings.maintenance.performedBy },
    { key: 'garage_name', header: s.columns.garage, kind: 'text' },
    { key: 'labour_cost', header: s.columns.labourCost, kind: 'eur' },
    { key: 'parts_cost', header: s.columns.partsCost, kind: 'eur' },
    { key: 'total_cost', header: s.columns.totalCost, kind: 'eur' },
    { key: 'downtime_days', header: s.columns.downtime, kind: 'days' },
  ],
  totals: [
    { column: 'labour_cost', field: 'total_labour_cost' },
    { column: 'parts_cost', field: 'total_parts_cost' },
    { column: 'total_cost', field: 'total_total_cost' },
    { column: 'downtime_days', field: 'total_downtime_days' },
  ],
  run: async (client, params, from, to) =>
    settle(
      await client
        .rpc(
          'fn_report_maintenance',
          {
            ...baseArgs(params),
            p_record_type: params.filters.type as Enums<'maintenance_record_type'> | undefined,
            p_category: params.filters.category as Enums<'maintenance_category'> | undefined,
            p_performed_by: params.filters.performed_by as Enums<'performed_by'> | undefined,
          },
          { count: 'exact' }
        )
        .range(from, to)
    ),
};
