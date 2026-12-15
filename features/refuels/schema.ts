import { z } from 'zod';

/**
 * The schema for the driver's log-refuel form.
 *
 * Change 005-driver-trips-offline / T4. Spec FR-7, FR-14, AC-11.
 *
 * One schema, used by the form AND logRefuel (CLAUDE.md rule 4). The payload
 * is a plain object replayed from the outbox, so nothing is coerced.
 *
 * There is no vehicle_id here on purpose: logRefuel reads it from the trip
 * under the driver's session and never takes it from the client (FR-7).
 */

const optionalNumber = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === null ? undefined : v), schema.optional());

export const refuelSchema = z.object({
  id: z.guid(),
  trip_id: z.guid(),
  at: z.iso.datetime({ offset: true, error: 'The refuel time is not valid.' }),
  odometer_km: z
    .number({ error: 'Enter the odometer reading.' })
    .int('Enter the odometer in whole kilometres.')
    .min(0, 'The odometer cannot be negative.')
    .max(10_000_000),
  litres: z
    .number({ error: 'Enter the litres.' })
    .finite('Enter the litres.')
    .positive('Litres must be more than zero.')
    .max(2000, 'Litres cannot be more than 2000.'),
  cost: optionalNumber(
    z
      .number({ error: 'Enter the cost as a number.' })
      .finite('Enter the cost as a number.')
      .min(0, 'Cost cannot be negative.')
      .max(1_000_000)
  ),
  location_text: z.preprocess(
    (v) => (v === null || (typeof v === 'string' && v.trim() === '') ? undefined : v),
    z.string().trim().max(120, 'Keep the location under 120 characters.').optional()
  ),
});

export type RefuelInput = z.infer<typeof refuelSchema>;
