import { z } from 'zod';

/**
 * Alerts inbox filters and the acknowledge form.
 *
 * Change 007-service-rules-alerts / T4. Spec FR-8, FR-9, AC-11. Design D10, D12.
 *
 * Nothing here decides a level or who may acknowledge: fn_acknowledge_alerts
 * does (CLAUDE.md rule 3).
 */

/** Mirrors the alert_type enum. */
export const ALERT_TYPES = [
  'service_due',
  'document_expiry',
  'low_stock',
  'issue_reported',
  'data_quality',
  'fuel_anomaly',
  'open_trip_stale',
] as const;

/** The levels an open alert can carry ('ok' is the absence of an alert). */
export const OPEN_ALERT_LEVELS = ['upcoming', 'due', 'overdue', 'expired'] as const;

export const ACK_FILTERS = ['open', 'all'] as const;

export const alertFiltersSchema = z.object({
  type: z.enum(ALERT_TYPES).optional(),
  level: z.enum(OPEN_ALERT_LEVELS).optional(),
  vehicle: z.guid().optional(),
  ack: z.enum(ACK_FILTERS).default('open'),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});

export type AlertFilters = z.infer<typeof alertFiltersSchema>;

/** URL params to filters. Invalid values are dropped, never thrown. */
export function parseAlertFilters(
  searchParams: Record<string, string | string[] | undefined>
): AlertFilters {
  const shape = alertFiltersSchema.shape;
  const out: Record<string, unknown> = {};

  for (const key of Object.keys(shape) as (keyof typeof shape)[]) {
    const value = searchParams[key];
    const first = Array.isArray(value) ? value[0] : value;
    if (first === undefined || first.trim() === '') continue;
    const parsed = shape[key].safeParse(first);
    if (parsed.success) out[key] = parsed.data;
  }

  return alertFiltersSchema.parse(out);
}

/** One or many alert ids, as checkboxes or a single hidden input (D12). */
export const ackIdsSchema = z.object({
  ids: z.array(z.guid()).min(1).max(200),
});

export function ackIdsFromFormData(fd: FormData): Record<string, unknown> {
  return { ids: fd.getAll('ids').filter((v): v is string => typeof v === 'string') };
}

export interface AckState {
  ok?: boolean;
  count?: number;
  error?: string;
}
