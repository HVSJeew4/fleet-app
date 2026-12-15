import { z } from 'zod';

import { MAINTENANCE_CATEGORIES } from '@/features/maintenance/schema';

/**
 * The console's issue schemas: New issue, the status actions and the board
 * filters.
 *
 * Change 006-issue-reporting / T4 (console). Spec FR-9, FR-11, FR-12, AC-9.
 * Design D7, D8, D10.
 *
 * One schema per form, used by the form AND the server action (CLAUDE.md
 * rule 4). The driver's report schema lives in driver-schema.ts. Nothing here
 * decides whether a status change is allowed: the database's forward-only
 * guard does (CLAUDE.md rule 3), and the action maps its refusal.
 */

/** issues.category is the maintenance_category enum. */
export const ISSUE_CATEGORIES = MAINTENANCE_CATEGORIES;

/** Enum order, mildest first: minor < major < vehicle_stopped. */
export const ISSUE_SEVERITIES = ['minor', 'major', 'vehicle_stopped'] as const;

/** Board column order, which is also the enum order. */
export const ISSUE_STATUSES = ['reported', 'acknowledged', 'in_progress', 'resolved'] as const;

/** The statuses an action may move an issue to (FR-11). */
export const ISSUE_STATUS_TARGETS = ['acknowledged', 'in_progress', 'resolved'] as const;

export type IssueStatusTarget = (typeof ISSUE_STATUS_TARGETS)[number];

const blankToUndefined = (v: unknown) =>
  v === null || (typeof v === 'string' && v.trim() === '') ? undefined : v;

const blankToNull = (v: unknown) =>
  v === undefined || v === null || (typeof v === 'string' && v.trim() === '') ? null : v;

const DATETIME_LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

// ---------------------------------------------------------------------------
// New issue (FR-12)
// ---------------------------------------------------------------------------

export const consoleIssueSchema = z.object({
  vehicle_id: z.guid('Choose a vehicle.'),
  category: z.enum(ISSUE_CATEGORIES, { error: 'Choose a category.' }),
  severity: z.enum(ISSUE_SEVERITIES, { error: 'Choose a severity.' }),
  description: z
    .string({ error: 'Describe the issue.' })
    .trim()
    .min(1, 'Describe the issue.')
    .max(1000, 'Keep the description under 1000 characters.'),
  location_text: z.preprocess(
    blankToNull,
    z.string().trim().max(120, 'Keep the location under 120 characters.').nullable()
  ),
  odometer_km: z.preprocess(
    blankToNull,
    z.coerce
      .number({ error: 'Enter the odometer as a number.' })
      .finite('Enter the odometer as a number.')
      .int('Enter the odometer in whole kilometres.')
      .min(0, 'The odometer cannot be negative.')
      .max(10_000_000)
      .nullable()
  ),
  // The form sends an ISO instant (with offset) so the browser's time zone is
  // kept; a bare datetime-local value is accepted too. Blank means now.
  reported_at: z
    .preprocess(
      blankToUndefined,
      z
        .union(
          [z.iso.datetime({ offset: true }), z.string().trim().regex(DATETIME_LOCAL)],
          { error: 'Enter a valid date and time.' }
        )
        .optional()
    )
    .transform((v) => v ?? new Date().toISOString()),
});

export type ConsoleIssueInput = z.infer<typeof consoleIssueSchema>;
export type ConsoleIssueFieldErrors = Partial<Record<keyof ConsoleIssueInput, string>>;

const CONSOLE_ISSUE_FIELDS = [
  'vehicle_id',
  'category',
  'severity',
  'description',
  'location_text',
  'odometer_km',
  'reported_at',
] as const;

/** The raw object for consoleIssueSchema. Unknown fields are never read. */
export function consoleIssueFromFormData(fd: FormData): Record<string, unknown> {
  return Object.fromEntries(CONSOLE_ISSUE_FIELDS.map((f) => [f, fd.get(f) ?? undefined]));
}

// ---------------------------------------------------------------------------
// Status actions (FR-11)
// ---------------------------------------------------------------------------

export const issueStatusTargetSchema = z.object({
  id: z.guid('That issue could not be found.'),
  status: z.enum(ISSUE_STATUS_TARGETS, { error: 'Choose a valid status.' }),
});

export function issueStatusFromFormData(fd: FormData): Record<string, unknown> {
  return { id: fd.get('id') ?? undefined, status: fd.get('status') ?? undefined };
}

export interface IssueFormState<E> {
  error?: string;
  fieldErrors?: E;
  ok?: boolean;
}

export type ConsoleIssueFormState = IssueFormState<ConsoleIssueFieldErrors>;
export type IssueStatusState = IssueFormState<never>;

/**
 * The status actions the detail page offers for a current status (FR-10).
 * Display only: the database is the guard (design D8).
 */
export function nextIssueActions(
  status: (typeof ISSUE_STATUSES)[number]
): IssueStatusTarget[] {
  switch (status) {
    case 'reported':
      return ['acknowledged', 'in_progress', 'resolved'];
    case 'acknowledged':
      return ['in_progress', 'resolved'];
    case 'in_progress':
      return ['resolved'];
    case 'resolved':
      return [];
  }
}

// ---------------------------------------------------------------------------
// Board filters (FR-9). Invalid values are dropped, never thrown.
// ---------------------------------------------------------------------------

export const issueBoardFiltersSchema = z.object({
  vehicle: z.guid().optional(),
  severity: z.enum(ISSUE_SEVERITIES).optional(),
});

export type IssueBoardFilters = z.infer<typeof issueBoardFiltersSchema>;

export function parseIssueBoardFilters(
  searchParams: Record<string, string | string[] | undefined>
): IssueBoardFilters {
  const shape = issueBoardFiltersSchema.shape;
  const out: Record<string, unknown> = {};

  for (const key of Object.keys(shape) as (keyof typeof shape)[]) {
    const value = searchParams[key];
    const first = Array.isArray(value) ? value[0] : value;
    if (first === undefined || first.trim() === '') continue;
    const parsed = shape[key].safeParse(first);
    if (parsed.success) out[key] = parsed.data;
  }

  return issueBoardFiltersSchema.parse(out);
}
