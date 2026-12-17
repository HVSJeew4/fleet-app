import type { IssueSeverity, IssueStatus } from '@/lib/db';
import { strings } from '@/lib/strings';

import { DEFAULT_PRESET, RANGE_PRESETS } from '../schema';
import { baseArgs, optionsFrom, settle, type ReportDefinition } from './types';

/**
 * Breakdown log. Spec FR-1, FR-2. Function fn_report_breakdowns (0021).
 * A breakdown is a major or vehicle-stopped issue, so only those two
 * severities are offered.
 */

const s = strings.reports.lists.breakdowns;
const breakdownSeverities = {
  major: strings.issues.severities.major,
  vehicle_stopped: strings.issues.severities.vehicle_stopped,
};

export const breakdownsReport: ReportDefinition = {
  slug: 'breakdowns',
  title: s.title,
  description: s.description,
  defaultPreset: DEFAULT_PRESET,
  presets: RANGE_PRESETS,
  filters: [
    { key: 'severity', label: s.filters.severity, options: optionsFrom(breakdownSeverities) },
    { key: 'status', label: s.filters.status, options: optionsFrom(strings.issues.statuses) },
  ],
  columns: [
    { key: 'reported_at', header: s.columns.reportedAt, kind: 'datetime' },
    { key: 'registration_no', header: s.columns.vehicle, kind: 'text', href: (r) => `/app/vehicles/${String(r.vehicle_id)}` },
    { key: 'severity', header: s.columns.severity, kind: 'enum', labels: strings.issues.severities },
    { key: 'category', header: s.columns.category, kind: 'enum', labels: strings.parts.categories },
    { key: 'status', header: s.columns.status, kind: 'enum', labels: strings.issues.statuses },
    { key: 'description', header: s.columns.description, kind: 'text', href: (r) => `/app/issues/${String(r.id)}` },
    { key: 'location_text', header: s.columns.location, kind: 'text' },
    { key: 'odometer_km', header: s.columns.odometer, kind: 'km' },
    { key: 'reporter_name', header: s.columns.reporter, kind: 'text' },
    { key: 'fixed_by_driver', header: s.columns.fixedByDriver, kind: 'bool' },
    { key: 'driver_cost', header: s.columns.driverCost, kind: 'eur' },
  ],
  totals: [{ column: 'driver_cost', field: 'total_driver_cost' }],
  run: async (client, params, from, to) =>
    settle(
      await client
        .rpc(
          'fn_report_breakdowns',
          {
            ...baseArgs(params),
            p_severity: params.filters.severity as IssueSeverity | undefined,
            p_status: params.filters.status as IssueStatus | undefined,
          },
          { count: 'exact' }
        )
        .range(from, to)
    ),
};
