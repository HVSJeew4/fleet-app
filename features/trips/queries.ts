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
 * Reads v_trip_metrics, not trips: the view already computes distance_km, and
 * a component subtracting one odometer reading from another is the same class
 * of duplication as computing a cost (CLAUDE.md rule 3, spec AC-16). The view
 * also carries litres_per_100km per trip, which change 004 will want and need
 * not recompute.
 *
 * The driver's name is embedded from `profiles`, and it will be missing for
 * an editor: the matrix gives an editor no reach into other people's profile
 * rows (ARCHITECTURE 6.2, "Users: None"), so RLS filters the embed away and
 * the column renders as a dash. That is the policy working, not a bug — an
 * editor may see that the truck was driven, not by whom.
 */

export const TRIPS_PAGE_SIZE = 20;

export interface TripSummary {
  trip_id: string | null;
  start_at: string | null;
  end_at: string | null;
  status: string | null;
  distance_km: number | null;
  driver: { full_name: string } | null;
}

export async function recentTrips(vehicleId: string): Promise<SectionResult<TripSummary>> {
  return loadSection(CONSOLE_ROLES, async () => {
    const supabase = await createClient();

    const { data, error, count } = await supabase
      .from('v_trip_metrics')
      .select(
        'trip_id, start_at, end_at, status, distance_km, driver:profiles!trips_driver_id_fkey(full_name)',
        { count: 'exact' }
      )
      .eq('vehicle_id', vehicleId)
      .order('start_at', { ascending: false })
      .limit(TRIPS_PAGE_SIZE);

    if (error !== null) throw error;

    return { rows: data ?? [], total: count ?? (data?.length ?? 0) };
  });
}

export interface TripCheckSummary {
  /** Number of check rows on the trip; 0 means no pre-trip check was logged. */
  total: number;
  /** The items marked Not OK, in enum order as stored. */
  notOk: string[];
}

/**
 * Pre-trip check summary per trip, for the trips shown on a vehicle page.
 *
 * Change 005-driver-trips-offline / T7. Spec FR-20, design D9. One query for
 * at most TRIPS_PAGE_SIZE x 5 rows. Errors return an empty map: the summary
 * is a hint beside the trip, and the section must still render without it.
 */
export async function tripCheckSummaries(
  tripIds: string[]
): Promise<Map<string, TripCheckSummary>> {
  const out = new Map<string, TripCheckSummary>();
  if (tripIds.length === 0) return out;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('trip_checks')
    .select('trip_id, item, result')
    .in('trip_id', tripIds);

  if (error !== null || data === null) return out;

  for (const row of data) {
    const s = out.get(row.trip_id) ?? { total: 0, notOk: [] };
    s.total += 1;
    if (row.result === 'not_ok') s.notOk.push(row.item);
    out.set(row.trip_id, s);
  }
  return out;
}
