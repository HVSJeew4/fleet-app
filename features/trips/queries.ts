import 'server-only';

import { CONSOLE_ROLES } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { loadSection, type SectionResult } from '@/features/shared/section-result';

/**
 * A vehicle's recent trips.
 *
 * Change 002-vehicles-documents-detail / T14. Spec FR-21, FR-24. Decisions
 * D6, D7.
 *
 * Owned here because change 004 owns trips and the driver PWA.
 *
 * The driver's name is embedded from `profiles`, and it will be missing for
 * an editor: the matrix gives an editor no reach into other people's profile
 * rows (ARCHITECTURE 6.2, "Users: None"), so RLS filters the embed away and
 * the column renders as a dash. That is the policy working, not a bug — an
 * editor may see that the truck was driven, not by whom.
 */

export const TRIPS_PAGE_SIZE = 20;

export interface TripSummary {
  id: string;
  start_at: string;
  end_at: string | null;
  status: string;
  start_odometer_km: number;
  end_odometer_km: number | null;
  driver: { full_name: string } | null;
}

export async function recentTrips(vehicleId: string): Promise<SectionResult<TripSummary>> {
  return loadSection(CONSOLE_ROLES, async () => {
    const supabase = await createClient();

    const { data, error, count } = await supabase
      .from('trips')
      .select(
        'id, start_at, end_at, status, start_odometer_km, end_odometer_km, driver:profiles!trips_driver_id_fkey(full_name)',
        { count: 'exact' }
      )
      .eq('vehicle_id', vehicleId)
      .order('start_at', { ascending: false })
      .limit(TRIPS_PAGE_SIZE);

    if (error !== null) throw error;

    return { rows: data ?? [], total: count ?? (data?.length ?? 0) };
  });
}
