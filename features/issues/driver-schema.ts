import { z } from 'zod';

import { MAINTENANCE_CATEGORIES } from '@/features/maintenance/schema';
import type { IssueSeverity, IssueStatus } from '@/lib/db';

/**
 * The schema for the driver's report-issue form.
 *
 * Change 006-issue-reporting / T4. Spec FR-6, AC-9.
 *
 * One schema, used by the form AND reportIssue (CLAUDE.md rule 4). Like the
 * 005 driver schemas the payload is a plain object replayed from the outbox,
 * so numbers arrive as numbers and nothing is coerced.
 *
 * There is no vehicle_id and no status here on purpose: reportIssue reads the
 * vehicle from the trip under the driver's session, and the database sets the
 * status (fn_guard_issue_insert, FR-2).
 */

/** Issue categories are the maintenance categories (one Postgres enum). */
export const ISSUE_CATEGORIES = MAINTENANCE_CATEGORIES;

/** Least to most serious, the order the form shows them. */
export const ISSUE_SEVERITIES = ['minor', 'major', 'vehicle_stopped'] as const satisfies readonly IssueSeverity[];

export const ISSUE_STATUSES = [
  'reported',
  'acknowledged',
  'in_progress',
  'resolved',
] as const satisfies readonly IssueStatus[];

/** Blank or null text becomes undefined, so an empty box is "not given". */
const optionalText = (max: number, message: string) =>
  z.preprocess(
    (v) => (v === null || (typeof v === 'string' && v.trim() === '') ? undefined : v),
    z.string().trim().max(max, message).optional()
  );

const optionalNumber = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === null ? undefined : v), schema.optional());

export const reportIssueSchema = z
  .object({
    id: z.guid(),
    trip_id: z.guid(),
    reported_at: z.iso.datetime({ offset: true, error: 'The report time is not valid.' }),
    category: z.enum(ISSUE_CATEGORIES, { error: 'Choose a category.' }),
    severity: z.enum(ISSUE_SEVERITIES, { error: 'Choose how serious it is.' }),
    description: z
      .string({ error: 'Describe the problem.' })
      .trim()
      .min(1, 'Describe the problem.')
      .max(1000, 'Keep the description under 1000 characters.'),
    location_text: optionalText(120, 'Keep the location under 120 characters.'),
    odometer_km: optionalNumber(
      z
        .number({ error: 'Enter the odometer as a number.' })
        .int('Enter the odometer in whole kilometres.')
        .min(0, 'The odometer cannot be negative.')
        .max(10_000_000)
    ),
    fixed_by_driver: z.boolean(),
    driver_fix_notes: optionalText(500, 'Keep the notes under 500 characters.'),
    driver_cost: optionalNumber(
      z
        .number({ error: 'Enter the cost as a number.' })
        .finite('Enter the cost as a number.')
        .min(0, 'Cost cannot be negative.')
        .max(1_000_000)
    ),
  })
  .superRefine((v, ctx) => {
    // FR-2: the database raises 22023 for the same case; the form never sends it.
    if (v.fixed_by_driver && v.severity !== 'minor') {
      ctx.addIssue({
        code: 'custom',
        path: ['fixed_by_driver'],
        message: 'Only a minor issue can be fixed by the driver.',
      });
    }
  });

export type ReportIssueInput = z.infer<typeof reportIssueSchema>;
