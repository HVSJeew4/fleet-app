'use server';

import { revalidatePath } from 'next/cache';

import { DRIVER_PATH, driverActionInput } from '@/features/trips/driver-action';
import type { ActionResult } from '@/features/trips/schema';
import { createClient } from '@/lib/supabase/server';

import { refuelSchema } from './schema';

/**
 * The driver's refuel write.
 *
 * Change 005-driver-trips-offline / T4. Spec FR-7, NFR-1, AC-10. Design D5, D6.
 *
 * The vehicle comes from the trip, read under the driver's session, and never
 * from the client. refuels_driver_insert (0016, FR-3) enforces the same thing
 * in the database; reading it here means a well-formed request never trips
 * that policy.
 */
export async function logRefuel(payload: unknown): Promise<ActionResult> {
  const input = await driverActionInput(refuelSchema, payload);
  if ('refused' in input) return input.refused;
  const { data } = input;

  const supabase = await createClient();

  // RLS shows a driver only their own trips: missing means gone or not theirs.
  const trip = await supabase
    .from('trips')
    .select('id, vehicle_id, status')
    .eq('id', data.trip_id)
    .maybeSingle();
  if (trip.error !== null) return { ok: false, code: 'unexpected' };
  if (trip.data === null || trip.data.status !== 'open') return { ok: false, code: 'tripClosed' };

  const written = await supabase.from('refuels').upsert(
    {
      id: data.id,
      trip_id: trip.data.id,
      vehicle_id: trip.data.vehicle_id,
      at: data.at,
      odometer_km: data.odometer_km,
      litres: data.litres,
      cost: data.cost ?? null,
      location_text: data.location_text ?? null,
    },
    { onConflict: 'id', ignoreDuplicates: true }
  );
  if (written.error !== null) {
    if (written.error.code === '42501') return { ok: false, code: 'tripClosed' };
    return { ok: false, code: 'unexpected' };
  }

  revalidatePath(DRIVER_PATH);
  return { ok: true };
}
