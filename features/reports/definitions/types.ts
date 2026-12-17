import type { createClient } from '@/lib/supabase/server';

import type { RangePreset, ReportRange } from '../schema';

/**
 * One list report, described once (design D4, spec NFR-2).
 *
 * The page renders a table from it and the export writes a file from it, so
 * the two cannot disagree on rows, columns or headers. Rows, filters and
 * totals come from the report's SQL function (D1); nothing here computes a
 * figure.
 */

export const REPORT_SLUGS = ['maintenance', 'breakdowns', 'trips', 'fuel', 'parts-usage', 'expiry'] as const;
export type ReportSlug = (typeof REPORT_SLUGS)[number];

export type ColumnKind =
  | 'date'
  | 'datetime'
  | 'text'
  | 'enum'
  /** A stored service type key shown as its label (`engine_oil` -> "Engine oil"); `labels` wins when it has the value. */
  | 'service_type'
  | 'bool'
  | 'eur'
  | 'eurPerLitre'
  | 'km'
  | 'l100'
  | 'litres'
  | 'qty'
  | 'count'
  | 'days';

export type ReportRow = Record<string, unknown>;

export interface ReportColumn {
  /** The field of the SQL row. */
  key: string;
  header: string;
  kind: ColumnKind;
  /** Display labels for an enum value; an unknown value shows as itself (a `service_type` one as its label). */
  labels?: Readonly<Record<string, string>>;
  /** Where the cell links on the page (never in the file). */
  href?: (row: ReportRow) => string | null;
}

export interface ReportFilterOption {
  value: string;
  label: string;
}

export interface ReportFilter {
  /** URL parameter. */
  key: string;
  label: string;
  /** A fixed list (enums), or the name of a list loaded at request time (its values are uuids). */
  options: readonly ReportFilterOption[] | 'drivers' | 'parts';
}

export interface ReportTotal {
  /** The column the total sits under. */
  column: string;
  /** The `total_*` field the SQL put on every row (D2). */
  field: string;
}

export interface ReportParams {
  range: ReportRange;
  /** Own filters that passed validation, by URL key. */
  filters: Record<string, string>;
  page: number;
}

export type ReportClient = Awaited<ReturnType<typeof createClient>>;

export interface ReportResult {
  rows: ReportRow[];
  total: number;
}

export interface ReportDefinition {
  slug: ReportSlug;
  title: string;
  description: string;
  defaultPreset: RangePreset;
  presets: readonly RangePreset[];
  filters: readonly ReportFilter[];
  columns: readonly ReportColumn[];
  totals: readonly ReportTotal[];
  /** Calls the report's function for rows [from, to] with an exact count. */
  run: (client: ReportClient, params: ReportParams, from: number, to: number) => Promise<ReportResult>;
}

/** The shape every typed rpc call settles into. */
export function settle(result: {
  data: unknown[] | null;
  error: { message: string } | null;
  count: number | null;
}): ReportResult {
  if (result.error !== null) throw new Error(result.error.message);
  const rows = (result.data ?? []) as ReportRow[];
  return { rows, total: result.count ?? rows.length };
}

/** The common RPC arguments. */
export function baseArgs(params: ReportParams): { p_from: string; p_to: string; p_vehicle_id?: string } {
  return {
    p_from: params.range.from,
    p_to: params.range.to,
    ...(params.range.vehicle !== undefined ? { p_vehicle_id: params.range.vehicle } : {}),
  };
}

/** Enum labels as filter options, in their declared order. */
export function optionsFrom(labels: Readonly<Record<string, string>>): ReportFilterOption[] {
  return Object.entries(labels).map(([value, label]) => ({ value, label }));
}
