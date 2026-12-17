import 'server-only';

import { createClient } from '@/lib/supabase/server';

import type { ReportRange } from '@/features/reports/schema';

import { dashboardSchema, type Dashboard } from './schema';

/**
 * The whole dashboard in one round trip.
 *
 * Change 008-dashboards-reports / T4. Spec FR-1, FR-2, FR-6, NFR-2. Design D2, D8.
 *
 * Runs as the caller: fn_fleet_dashboard is security invoker and refuses a
 * driver itself (D3). Any failure — the RPC, or a document that does not
 * match the schema — is `failed`, logged on the server, and never becomes
 * zeros on the page.
 */
export type DashboardResult = { status: 'ok'; data: Dashboard } | { status: 'failed' };

export async function fleetDashboard(range: ReportRange): Promise<DashboardResult> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('fn_fleet_dashboard', {
      p_from: range.from,
      p_to: range.to,
      ...(range.vehicle !== undefined ? { p_vehicle_id: range.vehicle } : {}),
    });
    if (error !== null) throw error;

    const parsed = dashboardSchema.safeParse(data);
    if (!parsed.success) throw parsed.error;

    return { status: 'ok', data: parsed.data };
  } catch (error) {
    console.error('[dashboard] query failed', error);
    return { status: 'failed' };
  }
}
