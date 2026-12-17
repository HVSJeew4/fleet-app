import { strings } from '@/lib/strings';

import { FUTURE_PRESETS } from '../schema';
import { baseArgs, optionsFrom, settle, type ReportDefinition } from './types';

/**
 * Expiry calendar. Spec FR-1 … FR-3, FR-5. Function fn_report_expiry (0021).
 * Looks ahead (next 90 days by default); anything already past due is always
 * listed first — the SQL decides that, not this file.
 */

const s = strings.reports.lists.expiry;

/**
 * Document rows carry a doc type, which has a label; service rows carry a
 * service type key, which the `service_type` kind turns into its readable
 * label (change 010, design D7).
 */
const itemLabels: Readonly<Record<string, string>> = strings.documents.docType;

export const expiryReport: ReportDefinition = {
  slug: 'expiry',
  title: s.title,
  description: s.description,
  defaultPreset: 'next_90_days',
  presets: FUTURE_PRESETS,
  filters: [{ key: 'kind', label: s.filters.kind, options: optionsFrom(strings.reports.list.expiryKinds) }],
  columns: [
    { key: 'due_date', header: s.columns.due, kind: 'date' },
    { key: 'days_left', header: s.columns.daysLeft, kind: 'count' },
    { key: 'registration_no', header: s.columns.vehicle, kind: 'text', href: (r) => `/app/vehicles/${String(r.vehicle_id)}` },
    { key: 'kind', header: s.columns.kind, kind: 'enum', labels: strings.reports.list.expiryKinds },
    { key: 'item', header: s.columns.item, kind: 'service_type', labels: itemLabels },
    { key: 'level', header: s.columns.level, kind: 'enum', labels: strings.alertLevel },
    { key: 'reference', header: s.columns.reference, kind: 'text' },
  ],
  totals: [],
  run: async (client, params, from, to) =>
    settle(
      await client
        .rpc(
          'fn_report_expiry',
          {
            ...baseArgs(params),
            ...(params.filters.kind !== undefined ? { p_kind: params.filters.kind } : {}),
          },
          { count: 'exact' }
        )
        .range(from, to)
    ),
};
