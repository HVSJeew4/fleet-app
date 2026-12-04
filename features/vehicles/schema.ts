import { z } from 'zod';

/**
 * The one schema for the vehicle form.
 *
 * Change 002-vehicles-documents-detail / T7. Spec FR-10.
 *
 * CLAUDE.md rule 4: "One Zod schema per form in `schema.ts`, used by the form
 * AND the server action." The browser copy catches typing mistakes; the server
 * copy is the one that counts, because a server action is a public POST
 * endpoint and nothing stops a caller skipping the form entirely.
 *
 * Fields follow BRD FR-VEH-02: "registration number, make, model, year, VIN or
 * chassis number, engine number, vehicle type, fuel type, tank capacity,
 * purchase date and current odometer."
 */

// ---------------------------------------------------------------------------
// FormData coercion
// ---------------------------------------------------------------------------
// An untouched optional input arrives as '' rather than absent, and '' is not
// null — it is a value, and it would be written to the column as one. These
// turn a blank box back into "nothing was entered".

const blankToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

const optionalText = z.preprocess(
  blankToUndefined,
  z.string().trim().max(200).optional()
);

const optionalLongText = z.preprocess(
  blankToUndefined,
  z.string().trim().max(2000).optional()
);

// ---------------------------------------------------------------------------
// Suggestions, not a taxonomy
// ---------------------------------------------------------------------------
// vehicle_type and fuel_type are `text` in the schema, not enums, and that is
// deliberate: BRD open question 234 asks "Are trailers tracked separately from
// tractor units?" and has no answer yet. Closing the list here would decide
// that question in code rather than with the client, so these drive a datalist
// — the form suggests, the schema accepts anything non-empty, and the column
// stays as wide as the BRD left it.
export const VEHICLE_TYPE_SUGGESTIONS = [
  'tractor',
  'rigid',
  'trailer',
  'van',
] as const;

export const FUEL_TYPE_SUGGESTIONS = [
  'diesel',
  'lng',
  'cng',
  'electric',
] as const;

export const VEHICLE_STATUSES = [
  'active',
  'on_trip',
  'in_maintenance',
  'broken_down',
  'inactive',
] as const;

// ---------------------------------------------------------------------------
// The schema
// ---------------------------------------------------------------------------

export const vehicleSchema = z.object({
  registration_no: z
    .string()
    .trim()
    .min(1, 'Enter the registration number.')
    .max(32, 'That registration number is too long.')
    // Stored as typed, matched case-insensitively elsewhere. Italian plates
    // are upper case, but a POC that rejects a lower-case plate helps nobody.
    .transform((v) => v.toUpperCase()),

  make: z.string().trim().min(1, 'Enter the make.').max(64),
  model: z.string().trim().min(1, 'Enter the model.').max(64),

  year: z.preprocess(
    blankToUndefined,
    z.coerce
      .number()
      .int('Enter a whole year.')
      .min(1950, 'Enter a year from 1950 onwards.')
      .max(2100, 'That year is too far ahead.')
      .optional()
  ),

  vin: optionalText,
  engine_no: optionalText,

  vehicle_type: z.string().trim().min(1, 'Enter the vehicle type.').max(32),
  fuel_type: z.string().trim().min(1, 'Enter the fuel type.').max(32),

  tank_capacity_l: z.preprocess(
    blankToUndefined,
    z.coerce
      .number()
      .positive('Tank capacity must be more than zero.')
      .max(10000, 'That tank capacity is not plausible.')
      .optional()
  ),

  purchase_date: z.preprocess(
    blankToUndefined,
    z.iso.date('Enter a valid date.').optional()
  ),

  // Spec FR-09: km, whole numbers, never negative — the same check the column
  // carries, so a bad value is refused before it reaches the constraint.
  //
  // The blank guard is not decoration. z.coerce.number() runs Number(''),
  // which is 0, so a cleared odometer box would post a reading of zero rather
  // than failing — and zero is a legitimate reading for a new truck, so
  // nothing downstream would question it.
  current_odometer_km: z.preprocess(
    blankToUndefined,
    z.coerce
      .number({ error: 'Enter the odometer reading in kilometres.' })
      .int('Enter the odometer reading in whole kilometres.')
      .min(0, 'An odometer reading cannot be negative.')
      .max(10_000_000, 'That odometer reading is not plausible.')
  ),

  notes: optionalLongText,
});

export type VehicleInput = z.infer<typeof vehicleSchema>;

/**
 * Status on its own.
 *
 * Status is not part of the vehicle form. Triggers own it — a trip opening
 * sets `on_trip`, a breakdown sets `broken_down` (CLAUDE.md rule 3) — so a
 * free status field in the edit form would let a person overwrite what the
 * database just worked out. Deactivation and reactivation are the two
 * transitions a human makes, and they get their own action (FR-12).
 */
export const vehicleActiveSchema = z.object({
  // z.guid(), not z.uuid(): Zod 4's uuid() enforces the RFC version and
  // variant nibbles, and Postgres's uuid type does not. Rejecting an id the
  // database accepts would make the two disagree about what a key is.
  id: z.guid(),
  // Not z.coerce.boolean(): FormData carries strings, and Boolean('false') is
  // true -- which would turn every attempt to deactivate into a reactivation.
  active: z.enum(['true', 'false']).transform((v) => v === 'true'),
});

export type VehicleActiveInput = z.infer<typeof vehicleActiveSchema>;

/** Field-level error messages, keyed by field name. */
export type VehicleFieldErrors = Partial<Record<keyof VehicleInput, string>>;

/** What a vehicle action returns to the form. */
export interface VehicleFormState {
  error?: string;
  fieldErrors?: VehicleFieldErrors;
  /** Set once the write succeeded, for the "saved" message. */
  ok?: boolean;
}

/**
 * Pull the form's fields out of a FormData.
 *
 * Kept beside the schema so the field list has one home: adding a field to the
 * schema and forgetting it here would silently stop saving it, and nothing
 * would fail.
 */
export function vehicleFromFormData(formData: FormData): Record<string, unknown> {
  const fields = [
    'registration_no',
    'make',
    'model',
    'year',
    'vin',
    'engine_no',
    'vehicle_type',
    'fuel_type',
    'tank_capacity_l',
    'purchase_date',
    'current_odometer_km',
    'notes',
  ] as const;

  return Object.fromEntries(fields.map((f) => [f, formData.get(f) ?? undefined]));
}
