'use server';

import { revalidatePath } from 'next/cache';

import { DRIVER_PATH, driverActionInput } from '@/features/trips/driver-action';
import type { ActionResult } from '@/features/trips/schema';
import { createClient } from '@/lib/supabase/server';

import { reportIssueSchema } from './driver-schema';

/**
 * The driver's issue report, sent from the outbox (kind `issue`).
 *
 * Change 006-issue-reporting / T4. Spec FR-5, NFR-1, AC-10. Design D5.
 *
 * Same order as the 005 actions: the driver role, then Zod, then the write.
 * The vehicle comes from the trip, read under the driver's session, and never
 * from the client; reported_by comes from the session. issues_driver_insert
 * (0017, FR-1) enforces both in the database. The status is never sent:
 * fn_guard_issue_insert sets it (FR-2).
 */
export async function reportIssue(payload: unknown): Promise<ActionResult> {
  const input = await driverActionInput(reportIssueSchema, payload);
  if ('refused' in input) return input.refused;
  const { user, data } = input;

  const supabase = await createClient();

  // RLS shows a driver only their own trips: missing means gone or not theirs.
  const trip = await supabase
    .from('trips')
    .select('id, vehicle_id, status')
    .eq('id', data.trip_id)
    .maybeSingle();
  if (trip.error !== null) return { ok: false, code: 'unexpected' };
  // A closed trip is not refused here: the database decides (0017 FR-1). It
  // accepts a replay of this driver's own issue id, so a report whose response
  // was lost before the trip ended still syncs (spec EC-3), and refuses a new
  // report with 42501, which maps to tripClosed below.
  if (trip.data === null) return { ok: false, code: 'tripClosed' };

  const written = await supabase.from('issues').upsert(
    {
      id: data.id,
      trip_id: trip.data.id,
      vehicle_id: trip.data.vehicle_id,
      reported_by: user.id,
      reported_at: data.reported_at,
      category: data.category,
      severity: data.severity,
      description: data.description,
      location_text: data.location_text ?? null,
      odometer_km: data.odometer_km ?? null,
      fixed_by_driver: data.fixed_by_driver,
      // Notes and cost describe the driver's fix; without one they are dropped.
      driver_fix_notes: data.fixed_by_driver ? (data.driver_fix_notes ?? null) : null,
      driver_cost: data.fixed_by_driver ? (data.driver_cost ?? null) : null,
    },
    { onConflict: 'id', ignoreDuplicates: true }
  );
  if (written.error !== null) {
    if (written.error.code === '42501') return { ok: false, code: 'tripClosed' };
    if (written.error.code === '22023') return { ok: false, code: 'invalid' };
    return { ok: false, code: 'unexpected' };
  }

  revalidatePath(DRIVER_PATH);
  return { ok: true };
}
