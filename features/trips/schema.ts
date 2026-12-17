import { z } from 'zod';

import type { CheckItem, CheckResult } from '@/lib/db';

/**
 * The schemas for the driver's start-trip and end-trip forms.
 *
 * Change 005-driver-trips-offline / T4. Spec FR-6, FR-8, FR-13, FR-15, AC-11.
 *
 * One schema per form, used by the form AND the server action (CLAUDE.md
 * rule 4). Unlike the console forms these payloads are plain objects, not
 * FormData: the outbox stores the payload as JSON and replays it later, so
 * numbers arrive as numbers and nothing is coerced from strings.
 *
 * Timestamps come from the phone at the moment the form is saved, not from
 * the moment it syncs (design, key decision "Client timestamps").
 */

/** The five pre-trip check items, in the order the form shows them. */
export const CHECK_ITEMS = ['tyres', 'lights', 'oil', 'brakes', 'warning_lights'] as const satisfies readonly CheckItem[];
export const CHECK_RESULTS = ['ok', 'not_ok'] as const satisfies readonly CheckResult[];

/** Blank or null text becomes undefined, so an empty box is "no comment". */
const optionalText = (max: number, message: string) =>
  z.preprocess(
    (v) => (v === null || (typeof v === 'string' && v.trim() === '') ? undefined : v),
    z.string().trim().max(max, message).optional()
  );

const isoDateTime = (message: string) => z.iso.datetime({ offset: true, error: message });

const odometer = z
  .number({ error: 'Enter the odometer reading.' })
  .int('Enter the odometer in whole kilometres.')
  .min(0, 'The odometer cannot be negative.')
  .max(10_000_000);

const fuelLevel = z
  .number({ error: 'Enter the fuel in litres.' })
  .finite('Enter the fuel in litres.')
  .min(0, 'Fuel cannot be negative.')
  .max(10_000);

// ---------------------------------------------------------------------------
// Start trip (FR-6, FR-13)
// ---------------------------------------------------------------------------

export const checkSchema = z.object({
  item: z.enum(CHECK_ITEMS, { error: 'Unknown check item.' }),
  result: z.enum(CHECK_RESULTS, { error: 'Choose OK or Not OK.' }),
  comment: optionalText(500, 'Keep the comment under 500 characters.'),
});

export type CheckInput = z.infer<typeof checkSchema>;

export const startTripSchema = z
  .object({
    id: z.guid(),
    vehicle_id: z.guid('Choose a vehicle.'),
    start_at: isoDateTime('The start time is not valid.'),
    start_odometer_km: odometer,
    start_fuel_level: fuelLevel,
    // Sent by the form from the FR-1 option so the server applies the same
    // limit. It is never written; the tank size in `vehicles` stays the truth.
    tank_capacity_l: z.number().finite().positive().nullish(),
    checks: z.array(checkSchema).length(CHECK_ITEMS.length, 'Answer all five checks.'),
  })
  .superRefine((v, ctx) => {
    if (
      v.tank_capacity_l !== undefined &&
      v.tank_capacity_l !== null &&
      v.start_fuel_level > v.tank_capacity_l
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['start_fuel_level'],
        message: `Fuel cannot be more than the tank capacity (${v.tank_capacity_l} l).`,
      });
    }
    const answered = new Set(v.checks.map((c) => c.item));
    if (answered.size !== CHECK_ITEMS.length || CHECK_ITEMS.some((i) => !answered.has(i))) {
      ctx.addIssue({ code: 'custom', path: ['checks'], message: 'Answer all five checks.' });
    }
  });

export type StartTripInput = z.infer<typeof startTripSchema>;

// ---------------------------------------------------------------------------
// End trip (FR-8, FR-15)
// ---------------------------------------------------------------------------

export const endTripSchema = z.object({
  trip_id: z.guid(),
  end_at: isoDateTime('The end time is not valid.'),
  end_odometer_km: odometer,
  end_fuel_level: fuelLevel,
  remarks: optionalText(1000, 'Keep the remarks under 1000 characters.'),
});

export type EndTripInput = z.infer<typeof endTripSchema>;

// ---------------------------------------------------------------------------
// Action results (design D6)
// ---------------------------------------------------------------------------

export const ACTION_ERROR_CODES = [
  'forbidden',
  'invalid',
  'tripAlreadyOpen',
  'vehicleUnavailable',
  'tripClosed',
  'notFound',
  'unexpected',
] as const;

export type ActionErrorCode = (typeof ACTION_ERROR_CODES)[number];

/**
 * What every driver write action returns. None of them redirects: the caller
 * is usually the outbox, not a form. A thrown error (the fetch failed) is the
 * client's signal that it is offline, and is never turned into a result here.
 */
export type ActionResult =
  | { ok: true }
  | { ok: false; code: ActionErrorCode; fieldErrors?: Record<string, string> };

/** Zod issues as `path.joined` → first message, e.g. `checks.3.comment`. */
export function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.length === 0 ? '_' : issue.path.map(String).join('.');
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}
