import 'server-only';

import { CONSOLE_ROLES } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { loadSection, type SectionResult } from '@/features/shared/section-result';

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
