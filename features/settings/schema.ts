import { z } from 'zod';

import { THRESHOLD_SETTING_KEYS, type Thresholds } from '@/lib/domain/thresholds';

/**
 * The alert thresholds form.
 *
 * Change 007-service-rules-alerts / T4. Spec FR-17, AC-11, EC-3.
 *
 * One schema for the form and the action (CLAUDE.md rule 4). Field names are
 * the Thresholds keys; THRESHOLD_SETTING_KEYS maps them to settings rows, so
 * the key strings live in one place.
 */

const positiveInt = (max: number, unit: string) =>
  z.coerce
    .number({ error: `Enter whole ${unit}.` })
    .finite(`Enter whole ${unit}.`)
    .int(`Enter whole ${unit}.`)
    .min(1, `Enter at least 1.`)
    .max(max, `Enter at most ${max.toLocaleString('en-GB')}.`);

export const thresholdsSchema = z.object({
  upcomingKm: positiveInt(100_000, 'kilometres'),
  upcomingDays: positiveInt(365, 'days'),
  documentUpcomingDays: positiveInt(365, 'days'),
  staleTripDays: positiveInt(365, 'days'),
  fuelAnomalyPct: positiveInt(500, 'percent'),
  fuelAnomalyWindowDays: positiveInt(365, 'days'),
}) satisfies z.ZodType<Thresholds>;

export type ThresholdField = keyof Thresholds;
export type ThresholdFieldErrors = Partial<Record<ThresholdField, string>>;

export const THRESHOLD_FIELDS = Object.keys(THRESHOLD_SETTING_KEYS) as ThresholdField[];

export function thresholdsFromFormData(fd: FormData): Record<string, unknown> {
  return Object.fromEntries(THRESHOLD_FIELDS.map((f) => [f, fd.get(f) ?? undefined]));
}

/** Only the rows whose value changed, so a save re-sweeps once per real change. */
export function changedThresholds(
  current: Thresholds,
  next: Thresholds
): { key: string; value: number }[] {
  return THRESHOLD_FIELDS.filter((f) => current[f] !== next[f]).map((f) => ({
    key: THRESHOLD_SETTING_KEYS[f],
    value: next[f],
  }));
}

export interface ThresholdsFormState {
  ok?: boolean;
  unchanged?: boolean;
  error?: string;
  fieldErrors?: ThresholdFieldErrors;
}
