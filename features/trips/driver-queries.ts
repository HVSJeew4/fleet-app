import 'server-only';

import { alertTitle } from '@/lib/domain/alert-text';
import { createClient } from '@/lib/supabase/server';

import { DRIVER_WARNING_LEVELS, type DriverOpenTrip, type DriverSnapshot } from './types';

/**
 * The driver snapshot for the /driver page.
 *
 * Change 005-driver-trips-offline / T4. Spec FR-12, FR-18. Design D8.
 *
 * Every read runs under the driver's session:
 * - the open trip and its vehicle registration through trips_driver_select
 *   and vehicles_driver_select (a driver sees the vehicle of their open trip);
 * - its warnings through alerts_driver_select;
 * - the start options and the history through the 0016 functions, because
 *   RLS hides every other vehicle from a driver (D1);
 * - the driver's own issues through issues_driver_select (change 006, D6).
 *
 * A failed read throws: the page must not pass off "could not load" as "no
 * open trip" — the client keeps the last snapshot it stored instead.
 */

export const DRIVER_HISTORY_LIMIT = 20;
export const DRIVER_ISSUES_LIMIT = 20;

export async function driverSnapshot(driverId: string): Promise<DriverSnapshot> {
  const supabase = await createClient();

  const [trip, options, history, issues] = await Promise.all([
    supabase
      .from('trips')
      .select(
        'id, vehicle_id, start_at, start_odometer_km, vehicle:vehicles!trips_vehicle_id_fkey(registration_no)'
      )
      .eq('status', 'open')
      .order('start_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.rpc('fn_driver_trip_options'),
    supabase.rpc('fn_driver_trip_history', { p_limit: DRIVER_HISTORY_LIMIT }),
    // Change 006, design D6. issues_driver_select already limits a driver to
    // their own issues; the filter keeps the intent readable.
    supabase
      .from('issues')
      .select('id, reported_at, severity, status, category, description')
      .eq('reported_by', driverId)
      .order('reported_at', { ascending: false })
      .limit(DRIVER_ISSUES_LIMIT),
  ]);

  if (trip.error !== null) throw trip.error;
  if (options.error !== null) throw options.error;
  if (history.error !== null) throw history.error;
  if (issues.error !== null) throw issues.error;

  // trips_driver_select returns only the caller's trips, and at most one of
  // them is open (trips_one_open_per_driver_uidx).
  const openTrip: DriverOpenTrip | null =
    trip.data === null
      ? null
      : {
          id: trip.data.id,
          vehicle_id: trip.data.vehicle_id,
          registration_no: trip.data.vehicle?.registration_no ?? '',
          start_at: trip.data.start_at,
          start_odometer_km: trip.data.start_odometer_km,
        };

  let openTripWarnings: DriverSnapshot['openTripWarnings'] = [];
  if (openTrip !== null) {
    const alerts = await supabase
      .from('alerts')
      .select('alert_type, level, title')
      .eq('vehicle_id', openTrip.vehicle_id)
      .is('cleared_at', null)
      .in('level', DRIVER_WARNING_LEVELS)
      // Enum order is ok < upcoming < due < overdue < expired: worst first.
      .order('level', { ascending: false });
    if (alerts.error !== null) throw alerts.error;
    openTripWarnings = alerts.data.map((a) => ({ level: a.level, title: alertTitle(a) }));
  }

  return {
    driverId,
    openTrip,
    openTripWarnings,
    options: options.data,
    history: history.data,
    issues: issues.data,
  };
}
