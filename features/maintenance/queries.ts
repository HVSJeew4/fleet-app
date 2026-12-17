import 'server-only';

import { CONSOLE_ROLES } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { loadSection, type SectionResult } from '@/features/shared/section-result';
import { userNames } from '@/features/shared/user-names';
import type {
  IssueSeverity,
  IssueStatus,
  MaintenanceRow,
  PartRow,
  StockMovementRow,
} from '@/lib/db';

import type { MaintenanceFilters } from './schema';

/**
 * A vehicle's maintenance history, for the detail page.
 *
 * Change 002-vehicles-documents-detail / T13. Spec FR-19, FR-24. Decisions
 * D6, D7.
 *
 * This lives in features/maintenance/ rather than features/vehicles/ because
 * change 003 owns maintenance records and will add the routes, the form and
 * the actions here. Putting the read in the module that will own the table
 * means change 003 extends this folder instead of editing the vehicle module
 * and leaving a stray query behind.
 *
 * Bounded in the query, not in the component (D7). The two produce an
 * identical screen today, when a POC vehicle has a handful of records, and
 * diverge completely once a truck has three years of history: one asks
 * Postgres for twenty rows, the other asks for all of them and throws most
 * away. `count: 'exact'` returns the true total in the same round trip, so
 * the page can say how much it is not showing.
 */

export const MAINTENANCE_PAGE_SIZE = 20;

export interface MaintenanceSummary {
  id: string;
  date: string;
  record_type: string;
  category: string;
  service_type: string | null;
  odometer_km: number;
  total_cost: number | null;
  performed_by: string;
  garage_name: string | null;
  work_done: string | null;
}

export async function recentMaintenance(
  vehicleId: string
): Promise<SectionResult<MaintenanceSummary>> {
  return loadSection(CONSOLE_ROLES, async () => {
    const supabase = await createClient();

    const { data, error, count } = await supabase
      .from('maintenance_records')
      .select(
        'id, date, record_type, category, service_type, odometer_km, total_cost, performed_by, garage_name, work_done',
        { count: 'exact' }
      )
      .eq('vehicle_id', vehicleId)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(MAINTENANCE_PAGE_SIZE);

    if (error !== null) throw error;

    return { rows: data ?? [], total: count ?? (data?.length ?? 0) };
  });
}

// ---------------------------------------------------------------------------
// Change 004-maintenance-records / T4. Spec FR-1, FR-2, FR-4, FR-14.
//
// Everything reads under the caller's session, so RLS decides. Every list
// filter runs in the query (FR-MNT-05); nothing here computes a cost or a
// stock figure (CLAUDE.md rule 3).
// ---------------------------------------------------------------------------

export { userNames };

/** Ids go into PostgREST or-filter strings; only a well-formed id may. */
const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const MAINTENANCE_LIST_PAGE_SIZE = 50;

/** Upper bound on the line picker's part list. */
export const PART_OPTIONS_LIMIT = 1000;

export type MaintenanceListRow = Pick<
  MaintenanceRow,
  | 'id'
  | 'vehicle_id'
  | 'date'
  | 'record_type'
  | 'category'
  | 'service_type'
  | 'problem'
  | 'work_done'
  | 'performed_by'
  | 'garage_name'
  | 'total_cost'
> & { registration_no: string | null };

/** One page of records, newest first, and the true total for partialTotal. */
export async function listMaintenance(
  filters: MaintenanceFilters
): Promise<{ rows: MaintenanceListRow[]; total: number }> {
  const supabase = await createClient();

  let query = supabase
    .from('maintenance_records')
    .select(
      'id, vehicle_id, date, record_type, category, service_type, problem, work_done, performed_by, garage_name, total_cost, vehicle:vehicles(registration_no)',
      { count: 'exact' }
    );

  if (filters.vehicle !== undefined) query = query.eq('vehicle_id', filters.vehicle);
  if (filters.category !== undefined) query = query.eq('category', filters.category);
  if (filters.type !== undefined) query = query.eq('record_type', filters.type);
  if (filters.from !== undefined) query = query.gte('date', filters.from);
  if (filters.to !== undefined) query = query.lte('date', filters.to);
  if (filters.min !== undefined) query = query.gte('total_cost', filters.min);
  if (filters.max !== undefined) query = query.lte('total_cost', filters.max);

  const start = (filters.page - 1) * MAINTENANCE_LIST_PAGE_SIZE;
  const { data, error, count } = await query
    .order('date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(start, start + MAINTENANCE_LIST_PAGE_SIZE - 1);

  if (error !== null) throw error;

  const rows = (data ?? []).map(({ vehicle, ...r }) => ({
    ...r,
    registration_no: vehicle?.registration_no ?? null,
  }));
  return { rows, total: count ?? rows.length };
}

export interface MaintenanceLine {
  id: string;
  part_id: string;
  quantity: number;
  unit_cost: number;
  part_name: string | null;
  part_no: string | null;
}

export interface LinkedIssue {
  id: string;
  description: string;
  status: IssueStatus;
  severity: IssueSeverity;
}

export interface MaintenanceDetail {
  record: MaintenanceRow;
  registration_no: string | null;
  lines: MaintenanceLine[];
  issue: LinkedIssue | null;
}

/** One record with its vehicle, its lines and its linked issue (FR-2). */
export async function getMaintenance(id: string): Promise<MaintenanceDetail | null> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('maintenance_records')
    .select(
      '*, vehicle:vehicles(registration_no), lines:maintenance_parts(id, part_id, quantity, unit_cost, created_at, part:parts(name, part_no)), issue:issues(id, description, status, severity)'
    )
    .eq('id', id)
    .maybeSingle();

  if (error !== null) throw error;
  if (data === null) return null;

  const { vehicle, lines, issue, ...record } = data;
  return {
    record,
    registration_no: vehicle?.registration_no ?? null,
    lines: [...lines]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((l) => ({
        id: l.id,
        part_id: l.part_id,
        quantity: l.quantity,
        unit_cost: l.unit_cost,
        part_name: l.part?.name ?? null,
        part_no: l.part?.part_no ?? null,
      })),
    issue: issue ?? null,
  };
}

export type RecordMovement = StockMovementRow & { author: string | null };

/**
 * The stock movements a record caused, oldest first, by source_id: reversal
 * rows have no maintenance_record_id (design D1). `author` is null when the
 * name is unknown; the UI shows strings.common.unknownUser.
 */
export async function recordMovements(recordId: string): Promise<SectionResult<RecordMovement>> {
  return loadSection(CONSOLE_ROLES, async () => {
    const supabase = await createClient();

    const { data, error, count } = await supabase
      .from('stock_movements')
      .select('*', { count: 'exact' })
      .eq('source_id', recordId)
      .order('created_at', { ascending: true })
      .limit(MAINTENANCE_LIST_PAGE_SIZE);

    if (error !== null) throw error;

    const movements = data ?? [];
    const names = await userNames(movements.map((m) => m.created_by));
    const rows = movements.map((m) => ({
      ...m,
      author: m.created_by === null ? null : (names.get(m.created_by) ?? null),
    }));
    return { rows, total: count ?? rows.length };
  });
}

/**
 * The service types offered for a vehicle: active rules for that vehicle or
 * its type, distinct and sorted (design key decision 4).
 */
export async function serviceTypesFor(vehicleId: string): Promise<string[]> {
  if (!ID_PATTERN.test(vehicleId)) return [];
  const supabase = await createClient();

  const { data: vehicle, error: vehicleError } = await supabase
    .from('vehicles')
    .select('vehicle_type')
    .eq('id', vehicleId)
    .maybeSingle();

  if (vehicleError !== null) throw vehicleError;
  if (vehicle === null) return [];

  const { data, error } = await supabase
    .from('service_rules')
    .select('service_type')
    .eq('is_active', true)
    // vehicle_type is quoted for PostgREST's or-filter grammar.
    .or(`vehicle_id.eq.${vehicleId},vehicle_type.eq.${JSON.stringify(vehicle.vehicle_type)}`);

  if (error !== null) throw error;
  return [...new Set((data ?? []).map((r) => r.service_type))].sort((a, b) => a.localeCompare(b));
}

export type IssueOption = LinkedIssue & { reported_at: string };

/**
 * Issues a record can fix: the vehicle's unresolved ones (EC-6), plus the one
 * already linked when editing, so a resolved link stays selectable.
 */
export async function openIssuesFor(
  vehicleId: string,
  includeIssueId?: string | null
): Promise<IssueOption[]> {
  if (!ID_PATTERN.test(vehicleId)) return [];
  const supabase = await createClient();

  const base = supabase
    .from('issues')
    .select('id, description, status, severity, reported_at')
    .eq('vehicle_id', vehicleId);

  const query =
    includeIssueId === undefined || includeIssueId === null || !ID_PATTERN.test(includeIssueId)
      ? base.neq('status', 'resolved')
      : base.or(`status.neq.resolved,id.eq.${includeIssueId}`);

  const { data, error } = await query.order('reported_at', { ascending: false }).limit(200);

  if (error !== null) throw error;
  return data ?? [];
}

export type PartOption = Pick<PartRow, 'id' | 'part_no' | 'name' | 'unit_cost' | 'unit'>;

/** The parts the line picker offers, by name, bounded. */
export async function partOptions(): Promise<PartOption[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('parts')
    .select('id, part_no, name, unit_cost, unit')
    .order('name', { ascending: true })
    .limit(PART_OPTIONS_LIMIT);

  if (error !== null) throw error;
  return data ?? [];
}
