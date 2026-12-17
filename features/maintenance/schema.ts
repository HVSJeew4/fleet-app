import { z } from 'zod';

import { PART_CATEGORIES } from '@/features/parts/schema';

/**
 * The schemas for the maintenance form and the list filters.
 *
 * Change 004-maintenance-records / T4. Spec FR-4, FR-6, NFR-2, AC-12.
 *
 * One schema per form, used by the form AND the server action (CLAUDE.md
 * rule 4). Blank number boxes are errors, never 0 (learning L6). Parts lines
 * travel as one JSON hidden field named `lines` (design key decision 1); the
 * same lineSchema validates them in the browser and on the server.
 *
 * Nothing here computes stock or total_cost. partsCostDifference is a hint for
 * the form only (FR-6); the database keeps every figure that matters.
 */

const blankToUndefined = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

/** Optional free text: trimmed, and null when blank so the record is cleared. */
const optionalText = (max: number) =>
  z.preprocess(
    (v) => (v === undefined || v === null || (typeof v === 'string' && v.trim() === '') ? null : v),
    z.string().trim().max(max).nullable()
  );

/** A required number from a FormData box. Blank is an error, not zero. */
const requiredNumber = (message: string) =>
  z.preprocess(blankToUndefined, z.coerce.number({ error: message }).finite(message));

const DATETIME_LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

/** An optional datetime-local box: null when blank. */
const optionalDateTime = z.preprocess(
  (v) => (v === undefined || v === null || (typeof v === 'string' && v.trim() === '') ? null : v),
  z.string().trim().regex(DATETIME_LOCAL, 'Enter a valid date and time.').nullable()
);

export const MAINTENANCE_CATEGORIES = PART_CATEGORIES;
export const RECORD_TYPES = ['service', 'repair'] as const;
export const PERFORMED_BY = ['in_house', 'driver', 'external'] as const;

// ---------------------------------------------------------------------------
// Parts lines
// ---------------------------------------------------------------------------

export const lineSchema = z.object({
  id: z.guid().optional(),
  part_id: z.guid('Choose a part.'),
  quantity: z.coerce
    .number({ error: 'Enter the quantity.' })
    .finite()
    .positive('Quantity must be more than zero.')
    .max(1_000_000),
  unit_cost: z.coerce
    .number({ error: 'Enter the unit cost.' })
    .finite()
    .min(0, 'Unit cost cannot be negative.')
    .max(1_000_000),
});

export type LineInput = z.infer<typeof lineSchema>;

// ---------------------------------------------------------------------------
// Record (create and edit)
// ---------------------------------------------------------------------------

export const maintenanceSchema = z
  .object({
    id: z.preprocess(blankToUndefined, z.guid().optional()),
    vehicle_id: z.guid('Choose a vehicle.'),
    issue_id: z.preprocess(
      (v) => (v === undefined || v === null || (typeof v === 'string' && v.trim() === '') ? null : v),
      z.guid('Choose a valid issue.').nullable()
    ),
    record_type: z.enum(RECORD_TYPES, { error: 'Choose service or repair.' }),
    category: z.enum(MAINTENANCE_CATEGORIES, { error: 'Choose a category.' }),
    service_type: optionalText(120),
    date: z.iso.date('Enter a valid date.'),
    odometer_km: requiredNumber('Enter the odometer reading.').pipe(
      z
        .number()
        .int('Enter the odometer in whole kilometres.')
        .min(0, 'The odometer cannot be negative.')
        .max(10_000_000)
    ),
    problem: optionalText(2000),
    work_done: optionalText(2000),
    fault_codes: optionalText(500),
    performed_by: z.enum(PERFORMED_BY, { error: 'Choose who did the work.' }),
    garage_name: optionalText(200),
    garage_location: optionalText(200),
    labour_hours: z.preprocess(
      (v) => (v === undefined || v === null || (typeof v === 'string' && v.trim() === '') ? null : v),
      z.coerce
        .number({ error: 'Enter the labour hours as a number.' })
        .finite('Enter the labour hours as a number.')
        .min(0, 'Labour hours cannot be negative.')
        .max(10_000)
        .nullable()
    ),
    labour_cost: requiredNumber('Enter the labour cost.').pipe(
      z.number().min(0, 'Labour cost cannot be negative.').max(10_000_000)
    ),
    parts_cost: requiredNumber('Enter the parts cost.').pipe(
      z.number().min(0, 'Parts cost cannot be negative.').max(10_000_000)
    ),
    downtime_start: optionalDateTime,
    downtime_end: optionalDateTime,
    notes: optionalText(2000),
    lines: z.array(lineSchema, { error: 'The parts lines could not be read.' }).max(200),
  })
  .superRefine((v, ctx) => {
    if (v.record_type === 'service' && (v.service_type === null || v.service_type === '')) {
      ctx.addIssue({
        code: 'custom',
        path: ['service_type'],
        message: 'Choose the service type.',
      });
    }
    if (
      v.downtime_start !== null &&
      v.downtime_end !== null &&
      v.downtime_end < v.downtime_start
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['downtime_end'],
        message: 'Downtime cannot end before it starts.',
      });
    }
  });

export type MaintenanceInput = z.infer<typeof maintenanceSchema>;
export type MaintenanceFieldErrors = Partial<Record<keyof MaintenanceInput, string>>;

export interface FormState<E> {
  error?: string;
  fieldErrors?: E;
  ok?: boolean;
}

export type MaintenanceFormState = FormState<MaintenanceFieldErrors>;
export type MaintenanceDeleteState = FormState<never>;

const MAINTENANCE_FIELDS = [
  'id',
  'vehicle_id',
  'issue_id',
  'record_type',
  'category',
  'service_type',
  'date',
  'odometer_km',
  'problem',
  'work_done',
  'fault_codes',
  'performed_by',
  'garage_name',
  'garage_location',
  'labour_hours',
  'labour_cost',
  'parts_cost',
  'downtime_start',
  'downtime_end',
  'notes',
] as const;

/** Sentinel for unreadable lines JSON: fails the array check with a lines error. */
const UNREADABLE_LINES = 'unreadable';

/**
 * The raw object for maintenanceSchema. `lines` is one hidden JSON field;
 * invalid JSON becomes a `lines` field error at parse time, never a throw.
 * A missing field means no lines (EC-1).
 */
export function maintenanceFromFormData(fd: FormData): Record<string, unknown> {
  const raw: Record<string, unknown> = Object.fromEntries(
    MAINTENANCE_FIELDS.map((f) => [f, fd.get(f) ?? undefined])
  );

  const lines = fd.get('lines');
  if (lines === null || (typeof lines === 'string' && lines.trim() === '')) {
    raw.lines = [];
  } else if (typeof lines !== 'string') {
    raw.lines = UNREADABLE_LINES;
  } else {
    try {
      raw.lines = JSON.parse(lines) as unknown;
    } catch {
      raw.lines = UNREADABLE_LINES;
    }
  }
  return raw;
}

/**
 * parts_cost minus the lines total, to 2 dp. The form shows it as a hint when
 * it is not 0 and never blocks saving (FR-6).
 */
export function partsCostDifference(
  partsCost: number,
  lines: readonly { quantity: number; unit_cost: number }[]
): number {
  const linesTotal = lines.reduce((sum, l) => sum + l.quantity * l.unit_cost, 0);
  return Math.round((partsCost - linesTotal) * 100) / 100;
}

// ---------------------------------------------------------------------------
// List filters (FR-1). Invalid values are dropped, never thrown.
// ---------------------------------------------------------------------------

export const maintenanceFiltersSchema = z.object({
  vehicle: z.guid().optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  category: z.enum(MAINTENANCE_CATEGORIES).optional(),
  type: z.enum(RECORD_TYPES).optional(),
  min: z.coerce.number().finite().min(0).optional(),
  max: z.coerce.number().finite().min(0).optional(),
  page: z.coerce.number().int().min(1).default(1),
});

export type MaintenanceFilters = z.infer<typeof maintenanceFiltersSchema>;

export function parseMaintenanceFilters(
  searchParams: Record<string, string | string[] | undefined>
): MaintenanceFilters {
  const shape = maintenanceFiltersSchema.shape;
  const out: Record<string, unknown> = {};

  for (const key of Object.keys(shape) as (keyof typeof shape)[]) {
    const value = searchParams[key];
    const first = Array.isArray(value) ? value[0] : value;
    if (first === undefined || first.trim() === '') continue;
    const parsed = shape[key].safeParse(first);
    if (parsed.success) out[key] = parsed.data;
  }

  return maintenanceFiltersSchema.parse(out);
}
