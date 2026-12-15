import 'server-only';

import { CONSOLE_ROLES } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { loadSection, type SectionResult } from '@/features/shared/section-result';
import { userNames } from '@/features/shared/user-names';
import type { IssueRow, IssueStatus, MaintenanceRow } from '@/lib/db';

import { ISSUE_STATUSES, type IssueBoardFilters } from './schema';

/** Only a well-formed id reaches the query; anything else is "not found". */
const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A vehicle's reported issues and breakdowns.
 *
 * Change 002-vehicles-documents-detail / T13. Spec FR-20, FR-24. Decisions
 * D5, D6, D7.
 *
 * Owned here because change 004 owns issues. The empty state of this section
 * is the one that matters most on the page: "no open issues" is a claim about
 * whether a truck is safe to send out, so a query that failed must never
 * render as an empty list (D5). That is what loadSection's three states are
 * for.
 */

export const ISSUES_PAGE_SIZE = 20;

export interface IssueSummary {
  id: string;
  reported_at: string;
  severity: string;
  status: string;
  category: string;
  description: string;
  odometer_km: number | null;
  fixed_by_driver: boolean;
}

export async function recentIssues(vehicleId: string): Promise<SectionResult<IssueSummary>> {
  return loadSection(CONSOLE_ROLES, async () => {
    const supabase = await createClient();

    const { data, error, count } = await supabase
      .from('issues')
      .select(
        'id, reported_at, severity, status, category, description, odometer_km, fixed_by_driver',
        { count: 'exact' }
      )
      .eq('vehicle_id', vehicleId)
      .order('reported_at', { ascending: false })
      .limit(ISSUES_PAGE_SIZE);

    if (error !== null) throw error;

    return { rows: data ?? [], total: count ?? (data?.length ?? 0) };
  });
}

// ---------------------------------------------------------------------------
// Change 006-issue-reporting / T4 (console). Spec FR-9, FR-10, FR-12.
// Design D7, D10.
//
// Everything reads under the caller's session, so RLS decides. Every filter
// and every sort runs in the query; nothing here decides a status.
// ---------------------------------------------------------------------------

/** Cards per board column (FR-9); the header shows the true count. */
export const ISSUE_BOARD_LIMIT = 50;

/** Resolved issues older than this leave the board (FR-9). */
export const RESOLVED_WINDOW_DAYS = 30;

export type IssueCard = Pick<
  IssueRow,
  'id' | 'vehicle_id' | 'reported_at' | 'severity' | 'status' | 'category' | 'description'
> & { registration_no: string | null; reporter: string | null };

export interface IssueColumn {
  status: IssueStatus;
  cards: IssueCard[];
  total: number;
}

/**
 * The four board columns (D7): one query per status, run together. Severity
 * descending is enum order reversed, so vehicle_stopped comes first.
 */
export async function issueBoard(filters: IssueBoardFilters): Promise<IssueColumn[]> {
  const supabase = await createClient();
  const resolvedSince = new Date(
    Date.now() - RESOLVED_WINDOW_DAYS * 24 * 60 * 60 * 1000
  ).toISOString();

  const columns = await Promise.all(
    ISSUE_STATUSES.map(async (status) => {
      let query = supabase
        .from('issues')
        .select(
          'id, vehicle_id, reported_at, severity, status, category, description, reported_by, vehicle:vehicles(registration_no)',
          { count: 'exact' }
        )
        .eq('status', status);

      if (filters.vehicle !== undefined) query = query.eq('vehicle_id', filters.vehicle);
      if (filters.severity !== undefined) query = query.eq('severity', filters.severity);
      if (status === 'resolved') query = query.gte('reported_at', resolvedSince);

      const { data, error, count } = await query
        .order('severity', { ascending: false })
        .order('reported_at', { ascending: false })
        .limit(ISSUE_BOARD_LIMIT);

      if (error !== null) throw error;
      return { status, rows: data ?? [], total: count ?? (data?.length ?? 0) };
    })
  );

  const names = await userNames(columns.flatMap((c) => c.rows.map((r) => r.reported_by)));

  return columns.map(({ status, rows, total }) => ({
    status,
    total,
    cards: rows.map(({ vehicle, reported_by, ...r }) => ({
      ...r,
      registration_no: vehicle?.registration_no ?? null,
      reporter: names.get(reported_by) ?? null,
    })),
  }));
}

export type IssueRepair = Pick<MaintenanceRow, 'id' | 'date' | 'record_type' | 'total_cost'>;

export interface IssueDetail {
  issue: IssueRow;
  registration_no: string | null;
  /** Null when the name is hidden; the UI shows strings.common.unknownUser. */
  reporter: string | null;
  trip_start_at: string | null;
  repairs: IssueRepair[];
}

/** One issue with its vehicle, reporter, trip and linked repairs (FR-10). */
export async function getIssue(id: string): Promise<IssueDetail | null> {
  if (!ID_PATTERN.test(id)) return null;
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('issues')
    .select(
      '*, vehicle:vehicles(registration_no), trip:trips(start_at), repairs:maintenance_records(id, date, record_type, total_cost)'
    )
    .eq('id', id)
    .maybeSingle();

  if (error !== null) throw error;
  if (data === null) return null;

  const { vehicle, trip, repairs, ...issue } = data;
  const names = await userNames([issue.reported_by]);

  return {
    issue,
    registration_no: vehicle?.registration_no ?? null,
    reporter: names.get(issue.reported_by) ?? null,
    trip_start_at: trip?.start_at ?? null,
    repairs: [...repairs].sort((a, b) => b.date.localeCompare(a.date)),
  };
}

export interface IssueVehicleOption {
  id: string;
  registration_no: string;
}

/** The vehicles New issue offers: every one that is not inactive (D10, EC-4). */
export async function issueVehicleOptions(): Promise<IssueVehicleOption[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('vehicles')
    .select('id, registration_no')
    .neq('status', 'inactive')
    .order('registration_no', { ascending: true });

  if (error !== null) throw error;
  return data ?? [];
}
