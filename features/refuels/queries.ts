import 'server-only';

import { CONSOLE_ROLES } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { loadSection, type SectionResult } from '@/features/shared/section-result';

/**
 * A vehicle's recent refuels.
 *
 * Change 002-vehicles-documents-detail / T14. Spec FR-22, FR-24. Decisions
 * D3, D6, D7.
 *
 * Owned here because change 004 owns refuels.
 *
 * This query returns rows and nothing else. Fuel economy and cost per km come
 * from v_vehicle_summary, which aggregates the vehicle's whole history --
 * computing l/100km from the twenty rows shown here would produce a number
 * that looks like the one on the dashboard and means something different
 * (CLAUDE.md rule 3, decision D3).
 */

export const REFUELS_PAGE_SIZE = 20;

export interface RefuelSummary {
  id: string;
  at: string;
  odometer_km: number;
  litres: number;
  cost: number | null;
  location_text: string | null;
}

export async function recentRefuels(vehicleId: string): Promise<SectionResult<RefuelSummary>> {
  return loadSection(CONSOLE_ROLES, async () => {
    const supabase = await createClient();

    const { data, error, count } = await supabase
      .from('refuels')
      .select('id, at, odometer_km, litres, cost, location_text', { count: 'exact' })
      .eq('vehicle_id', vehicleId)
      .order('at', { ascending: false })
      .limit(REFUELS_PAGE_SIZE);

    if (error !== null) throw error;

    return { rows: data ?? [], total: count ?? (data?.length ?? 0) };
  });
}
