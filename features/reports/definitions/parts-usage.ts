import type { PartCategory } from '@/lib/db';
import { strings } from '@/lib/strings';

import { DEFAULT_PRESET, RANGE_PRESETS } from '../schema';
import { baseArgs, optionsFrom, settle, type ReportDefinition } from './types';

/** Parts usage. Spec FR-1, FR-2. Function fn_report_parts_usage (0021). */

const s = strings.reports.lists.partsUsage;

export const partsUsageReport: ReportDefinition = {
  slug: 'parts-usage',
  title: s.title,
  description: s.description,
  defaultPreset: DEFAULT_PRESET,
  presets: RANGE_PRESETS,
  filters: [
    { key: 'part', label: s.filters.part, options: 'parts' },
    { key: 'category', label: s.filters.category, options: optionsFrom(strings.parts.categories) },
  ],
  columns: [
    { key: 'date', header: s.columns.date, kind: 'date', href: (r) => `/app/maintenance/${String(r.maintenance_record_id)}` },
    { key: 'registration_no', header: s.columns.vehicle, kind: 'text', href: (r) => `/app/vehicles/${String(r.vehicle_id)}` },
    { key: 'part_no', header: s.columns.partNo, kind: 'text' },
    { key: 'part_name', header: s.columns.part, kind: 'text', href: (r) => `/app/parts/${String(r.part_id)}` },
    { key: 'part_category', header: s.columns.category, kind: 'enum', labels: strings.parts.categories },
    { key: 'quantity', header: s.columns.quantity, kind: 'qty' },
    { key: 'unit', header: s.columns.unit, kind: 'text' },
    { key: 'unit_cost', header: s.columns.unitCost, kind: 'eur' },
    { key: 'line_cost', header: s.columns.lineCost, kind: 'eur' },
  ],
  totals: [{ column: 'line_cost', field: 'total_line_cost' }],
  run: async (client, params, from, to) =>
    settle(
      await client
        .rpc(
          'fn_report_parts_usage',
          {
            ...baseArgs(params),
            ...(params.filters.part !== undefined ? { p_part_id: params.filters.part } : {}),
            p_category: params.filters.category as PartCategory | undefined,
          },
          { count: 'exact' }
        )
        .range(from, to)
    ),
};
