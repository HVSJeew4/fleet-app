import 'server-only';

import { createClient } from '@/lib/supabase/server';
import { partOptions } from '@/features/maintenance/queries';

import type { ReportDefinition, ReportFilterOption, ReportParams, ReportRow } from './definitions/types';

/**
 * Reading a list report (spec FR-4, FR-9). Design D1, D7.
 *
 * Always through the caller's session: the report functions are security
 * invoker, so RLS and fn_report_guard apply exactly as for any read, and no
 * service role is involved (CLAUDE.md rule 6).
 */

export const REPORT_PAGE_SIZE = 50;
/** Above this, an export is refused rather than cut short (FR-9, EC-1). */
export const EXPORT_CAP = 10_000;

export type ReportPageResult =
  | { status: 'ok'; rows: ReportRow[]; total: number }
  | { status: 'failed' };

export async function reportPage(def: ReportDefinition, params: ReportParams): Promise<ReportPageResult> {
  try {
    const client = await createClient();
    const start = (params.page - 1) * REPORT_PAGE_SIZE;
    const { rows, total } = await def.run(client, params, start, start + REPORT_PAGE_SIZE - 1);
    return { status: 'ok', rows, total };
  } catch (error) {
    console.error(`[report:${def.slug}] query failed`, error);
    return { status: 'failed' };
  }
}

export type ReportExportResult =
  | { status: 'ok'; rows: ReportRow[] }
  | { status: 'too_many'; total: number };

/** Every row for an export, or `too_many`. Errors propagate to the route. */
export async function reportAll(def: ReportDefinition, params: ReportParams): Promise<ReportExportResult> {
  const client = await createClient();
  // One row past the cap is enough to know the cap is exceeded.
  const { rows, total } = await def.run(client, params, 0, EXPORT_CAP);
  if (total > EXPORT_CAP || rows.length > EXPORT_CAP) return { status: 'too_many', total };
  return { status: 'ok', rows };
}

/** Options for filters whose values are loaded at request time. */
export async function dynamicFilterOptions(
  def: ReportDefinition
): Promise<Record<string, ReportFilterOption[]>> {
  const out: Record<string, ReportFilterOption[]> = {};
  for (const f of def.filters) {
    if (f.options === 'drivers') out[f.key] = await driverOptions();
    if (f.options === 'parts') {
      out[f.key] = (await partOptions()).map((p) => ({
        value: p.id,
        label: p.part_no === null ? p.name : `${p.name} (${p.part_no})`,
      }));
    }
  }
  return out;
}

async function driverOptions(): Promise<ReportFilterOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name')
    .eq('role', 'driver')
    .order('full_name', { ascending: true });
  if (error !== null) throw error;
  return (data ?? []).map((d) => ({ value: d.id, label: d.full_name }));
}
