'use server';

import { revalidatePath } from 'next/cache';

import { createClient } from '@/lib/supabase/server';

import { DRIVER_PATH, driverActionInput } from './driver-action';
import { endTripSchema, startTripSchema, type ActionResult } from './schema';

/**
 * Driver writes for trips: start (with the pre-trip check) and end.
 *
 * Change 005-driver-trips-offline / T4. Spec FR-6, FR-8, NFR-1, AC-10.
 * Design D5 (idempotency), D6 (error mapping).
 *
 * Order: the driver role, then Zod, then the writes under the driver's own
 * session, so RLS decides (no service role). Every action is safe to replay
 * with the same client UUID (CLAUDE.md rule 7): the outbox resends an item
 * whose response was lost (EC-4). They return a result and never redirect.
 */

type DbError = { code?: string };

function startError(error: DbError): ActionResult {
  // trips_one_open_per_driver_uidx / trips_one_open_per_vehicle_uidx.
  if (error.code === '23505') return { ok: false, code: 'tripAlreadyOpen' };
  // trips_driver_insert: the vehicle is not active (0016, FR-2).
  if (error.code === '42501') return { ok: false, code: 'vehicleUnavailable' };
  return { ok: false, code: 'unexpected' };
}

export async function startTrip(payload: unknown): Promise<ActionResult> {
  const input = await driverActionInput(startTripSchema, payload);
  if ('refused' in input) return input.refused;
  const { user, data } = input;

  const supabase = await createClient();

  // ON CONFLICT (id) DO NOTHING: a replay adds nothing and changes nothing
  // (AC-6). The insert policy lets a replay through even though the vehicle
  // is now on_trip, because this trip id already exists for this driver.
  const trip = await supabase.from('trips').upsert(
    {
      id: data.id,
      vehicle_id: data.vehicle_id,
      driver_id: user.id,
      start_at: data.start_at,
      start_odometer_km: data.start_odometer_km,
      start_fuel_level: data.start_fuel_level,
    },
    { onConflict: 'id', ignoreDuplicates: true }
  );
  if (trip.error !== null) return startError(trip.error);

  // A failure between the two calls is safe: the replay skips the trip and
  // completes the checks.
  const checks = await supabase.from('trip_checks').upsert(
    data.checks.map((c) => ({
      trip_id: data.id,
      item: c.item,
      result: c.result,
      comment: c.comment ?? null,
    })),
    { onConflict: 'trip_id,item', ignoreDuplicates: true }
  );
  if (checks.error !== null) {
    // trip_checks_driver_insert needs the driver's own open trip; a refusal
    // here means the trip is no longer open, not that the vehicle is taken.
    if (checks.error.code === '42501') return { ok: false, code: 'tripClosed' };
    return { ok: false, code: 'unexpected' };
  }

  revalidatePath(DRIVER_PATH);
  return { ok: true };
}

export async function endTrip(payload: unknown): Promise<ActionResult> {
  const input = await driverActionInput(endTripSchema, payload);
  if ('refused' in input) return input.refused;
  const { data } = input;

  const supabase = await createClient();

  const updated = await supabase
    .from('trips')
    .update({
      end_at: data.end_at,
      end_odometer_km: data.end_odometer_km,
      end_fuel_level: data.end_fuel_level,
      remarks: data.remarks ?? null,
      status: 'closed',
    })
    .eq('id', data.trip_id)
    .eq('status', 'open')
    .select('id');

  if (updated.error !== null) {
    if (updated.error.code === '42501') return { ok: false, code: 'notFound' };
    return { ok: false, code: 'unexpected' };
  }

  if (updated.data.length === 0) {
    // Nothing open to close. trips_driver_select shows a driver only their
    // own trips, so a row read here is theirs. Closed means this end (or an
    // earlier one) already landed: the first closed version wins (D5).
    const current = await supabase
      .from('trips')
      .select('status')
      .eq('id', data.trip_id)
      .maybeSingle();
    if (current.error !== null) return { ok: false, code: 'unexpected' };
    if (current.data?.status !== 'closed') return { ok: false, code: 'notFound' };
  }

  revalidatePath(DRIVER_PATH);
  return { ok: true };
}
