import 'server-only';

import { CONSOLE_ROLES } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { loadSection, type SectionResult } from '@/features/shared/section-result';
import { userNames } from '@/features/shared/user-names';
import type { AlertLevel, AlertType } from '@/lib/db';

import type { AlertFilters } from './schema';

/**
 * A vehicle's open alerts.
 *
 * Change 002-vehicles-documents-detail / T13. Spec FR-25. Decisions D4, D6.
 *
 * Owned here because change 005 owns the alert engine.
 *
 * Only open alerts: a cleared alert is history, and the section is answering
 * "what is wrong with this truck now". The ordering is by severity first, so
 * the worst thing is the first thing read — and because fn_alert_level_rank
 * is a database function, the ordering is done in SQL rather than by sorting
 * the level names here (CLAUDE.md rule 3).
 */

export const ALERTS_PAGE_SIZE = 20;

export interface AlertSummary {
  id: string;
  alert_type: string;
  level: AlertLevel;
  title: string;
  message: string | null;
  created_at: string;
  acknowledged_at: string | null;
}

export async function openAlerts(vehicleId: string): Promise<SectionResult<AlertSummary>> {
  return loadSection(CONSOLE_ROLES, async () => {
    const supabase = await createClient();

    const { data, error, count } = await supabase
      .from('alerts')
      .select('id, alert_type, level, title, message, created_at, acknowledged_at', {
        count: 'exact',
      })
      .eq('vehicle_id', vehicleId)
      .is('cleared_at', null)
      .order('created_at', { ascending: false })
      .limit(ALERTS_PAGE_SIZE);

    if (error !== null) throw error;

    return { rows: data ?? [], total: count ?? (data?.length ?? 0) };
  });
}

// ---------------------------------------------------------------------------
// Change 007-service-rules-alerts / T4. Spec FR-8, FR-11, FR-12. Design D10.
// ---------------------------------------------------------------------------

/** Rows per inbox page (FR-8); the header shows the true count. */
export const INBOX_PAGE_SIZE = 50;

export interface InboxAlert {
  id: string;
  alert_type: AlertType;
  level: AlertLevel;
  title: string;
  message: string | null;
  created_at: string;
  vehicle_id: string | null;
  registration_no: string | null;
  source_table: string;
  source_id: string | null;
  acknowledged_at: string | null;
  acknowledger: string | null;
}

/**
 * Open alerts, worst first (level desc is enum order reversed: expired and
 * overdue lead), then newest. Every filter runs in the query.
 */
export async function alertInbox(
  filters: AlertFilters
): Promise<{ rows: InboxAlert[]; total: number }> {
  const supabase = await createClient();

  let query = supabase
    .from('alerts')
    .select(
      'id, alert_type, level, title, message, created_at, vehicle_id, source_table, source_id, acknowledged_at, acknowledged_by, vehicle:vehicles(registration_no)',
      { count: 'exact' }
    )
    .is('cleared_at', null);

  if (filters.type !== undefined) query = query.eq('alert_type', filters.type);
  if (filters.level !== undefined) query = query.eq('level', filters.level);
  if (filters.vehicle !== undefined) query = query.eq('vehicle_id', filters.vehicle);
  if (filters.ack === 'open') query = query.is('acknowledged_at', null);

  const { data, error, count } = await query
    .order('level', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(INBOX_PAGE_SIZE);

  if (error !== null) throw error;

  const rows = data ?? [];
  const names = await userNames(rows.map((r) => r.acknowledged_by));

  return {
    total: count ?? rows.length,
    rows: rows.map(({ vehicle, acknowledged_by, ...r }) => ({
      ...r,
      registration_no: vehicle?.registration_no ?? null,
      acknowledger: acknowledged_by === null ? null : (names.get(acknowledged_by) ?? null),
    })),
  };
}

export interface BellCounts {
  unacknowledged: number;
  urgent: number;
}

/** The header bell (FR-12): open unacknowledged alerts, and how many are red. */
export async function bellCounts(): Promise<BellCounts> {
  const supabase = await createClient();

  const base = () =>
    supabase
      .from('alerts')
      .select('id', { count: 'exact', head: true })
      .is('cleared_at', null)
      .is('acknowledged_at', null);

  const [all, urgent] = await Promise.all([
    base(),
    base().in('level', ['overdue', 'expired']),
  ]);

  // The bell is decoration on every page; a failed count hides it rather than
  // breaking the console.
  return {
    unacknowledged: all.error === null ? (all.count ?? 0) : 0,
    urgent: urgent.error === null ? (urgent.count ?? 0) : 0,
  };
}

/** When the nightly sweep last ran (FR-11), or null if it never has. */
export async function lastChecked(): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('settings')
    .select('value')
    .eq('key', 'jobs.nightly_last_run')
    .maybeSingle();

  if (error !== null || data === null) return null;
  return typeof data.value === 'string' ? data.value : null;
}

export interface AlertVehicleOption {
  id: string;
  registration_no: string;
}

/** Every vehicle, for the inbox's vehicle filter. */
export async function alertVehicleOptions(): Promise<AlertVehicleOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('vehicles')
    .select('id, registration_no')
    .order('registration_no', { ascending: true });

  if (error !== null) throw error;
  return data ?? [];
}
